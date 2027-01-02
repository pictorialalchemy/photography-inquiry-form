import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleApi } from "./api.js";
import { handleInquiry } from "./inquiry.js";
import { handleAuthPost } from "./admin-auth.js";
import { handleUpload } from "./admin-media.js";
import { mediaKeyFromPath } from "./portfolio.js";
import { consumeLimit, limitKey, limitNamespace } from "./rate-limit.js";
import { withApiSecurityHeaders } from "./security-headers.js";

function memoryBucket() {
  const store = new Map();
  return {
    store,
    async get(key) {
      const item = store.get(key);
      if (!item) return null;
      return {
        etag: item.etag,
        async text() { return item.body; },
        body: item.body,
      };
    },
    async put(key, body, options = {}) {
      const existing = store.get(key);
      const onlyIf = options.onlyIf;
      if (onlyIf instanceof Headers) {
        if (onlyIf.get("If-None-Match") === "*" && existing) return null;
      } else if (onlyIf && onlyIf.etagMatches) {
        if (!existing || existing.etag !== onlyIf.etagMatches) return null;
      }
      const etag = "etag-" + store.size + "-" + Math.random().toString(16).slice(2);
      store.set(key, { body: String(body), etag });
      return { etag };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function inquiryEnv(overrides = {}) {
  return {
    TURNSTILE_SECRET_KEY: "turnstile-secret",
    ADMIN_SESSION_SECRET: "session-secret",
    RESEND_API_KEY: "resend-key",
    MEDIA_BUCKET: memoryBucket(),
    ...overrides,
  };
}

function inquiryBody(extra = {}) {
  return {
    session: "Wedding",
    desireddate: "2027-06-12",
    name: "Maya Chen",
    phone: "(956) 555-0148",
    email: "maya.chen@example.com",
    message: "Garden ceremony.",
    "cf-turnstile-response": "valid-token",
    ...extra,
  };
}

function jsonRequest(body, url = "https://pictorialalchemy.com/api/submit", headers = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: new URL(url).origin,
      "CF-Connecting-IP": "203.0.113.10",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function mockServices({ turnstile = { success: true, action: "inquiry", hostname: "pictorialalchemy.com" }, resendOk = true } = {}) {
  const calls = [];
  const fetchMock = mock.method(globalThis, "fetch", async (url, options = {}) => {
    const href = String(url);
    calls.push({ href, options, payload: options.body ? JSON.parse(options.body) : null });
    if (href.includes("siteverify")) {
      return new Response(JSON.stringify(turnstile), { status: 200 });
    }
    if (href.includes("api.resend.com")) {
      return new Response(JSON.stringify({ id: "email_123" }), { status: resendOk ? 200 : 500 });
    }
    throw new Error("Unexpected fetch: " + href);
  });
  return { calls, fetchMock };
}

async function signedSession(secret, maxAgeSeconds = 604800) {
  const exp = Date.now() + maxAgeSeconds * 1000;
  const payload = String(exp);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const bytes = new Uint8Array(signature);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const token = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `pa_admin_session=${payload}.${token}`;
}

describe("inquiry hardening", () => {
  afterEach(() => mock.restoreAll());

  it("rejects missing required fields", async () => {
    const response = await handleInquiry(jsonRequest({ name: "Maya" }), inquiryEnv());
    assert.equal(response.status, 400);
  });

  it("rejects invalid session, date, email, and phone", async () => {
    const env = inquiryEnv();
    assert.equal((await handleInquiry(jsonRequest(inquiryBody({ session: "Birthday" })), env)).status, 400);
    assert.equal((await handleInquiry(jsonRequest(inquiryBody({ desireddate: "06/12/2027" })), env)).status, 400);
    assert.equal((await handleInquiry(jsonRequest(inquiryBody({ email: "not-an-email" })), env)).status, 400);
    assert.equal((await handleInquiry(jsonRequest(inquiryBody({ phone: "abc" })), env)).status, 400);
  });

  it("rejects oversized fields", async () => {
    const response = await handleInquiry(jsonRequest(inquiryBody({ name: "A".repeat(121) })), inquiryEnv());
    assert.equal(response.status, 400);
  });

  it("silently accepts honeypot submissions without sending email", async () => {
    const { calls } = mockServices();
    const response = await handleInquiry(
      jsonRequest(inquiryBody({ company_website: "https://spam.example" })),
      inquiryEnv()
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(calls.length, 0);
  });

  it("rejects a missing Turnstile token before sending email", async () => {
    const { calls } = mockServices();
    const body = inquiryBody();
    delete body["cf-turnstile-response"];
    const response = await handleInquiry(jsonRequest(body), inquiryEnv());
    assert.equal(response.status, 403);
    assert.equal(calls.length, 0);
  });

  it("rejects a failed Turnstile check and does not email the submitter", async () => {
    const { calls } = mockServices({ turnstile: { success: false } });
    const response = await handleInquiry(jsonRequest(inquiryBody()), inquiryEnv());
    assert.equal(response.status, 403);
    assert.equal(calls.some((call) => call.href.includes("api.resend.com")), false);
  });

  it("returns 503 after Turnstile when Resend is not configured", async () => {
    mockServices();
    const response = await handleInquiry(
      jsonRequest(inquiryBody()),
      inquiryEnv({ RESEND_API_KEY: undefined })
    );
    assert.equal(response.status, 503);
  });

  it("sends the owner email, then the confirmation, only after Turnstile passes", async () => {
    const { calls } = mockServices();
    const pending = [];
    const response = await handleInquiry(
      jsonRequest(inquiryBody()),
      inquiryEnv(),
      (promise) => pending.push(promise)
    );
    assert.equal(response.status, 200);
    await Promise.all(pending);
    const emails = calls.filter((call) => call.href.includes("api.resend.com"));
    assert.equal(emails.length, 2);
    assert.deepEqual(emails[0].payload.to, ["Novalex1016@icloud.com"]);
    assert.equal(emails[0].payload.reply_to, "maya.chen@example.com");
    assert.equal(emails[0].payload.from, "Pictorial Alchemy <inquiries@pictorialalchemy.com>");
    assert.equal(emails[0].payload.subject, "New Inquiry - Wedding - Maya Chen");
    assert.equal(typeof emails[0].payload.html, "string");
    assert.equal(typeof emails[0].payload.text, "string");
    assert.match(emails[0].payload.html, /Maya Chen/);
    assert.match(emails[0].payload.html, /Add to Calendar/);
    assert.equal(emails[0].payload.html.includes("Google"), false);
    assert.equal(Array.isArray(emails[0].payload.attachments), true);
    assert.match(emails[0].payload.attachments[0].filename, /\.ics$/);
    assert.deepEqual(emails[1].payload.to, ["maya.chen@example.com"]);
    assert.equal(emails[1].payload.subject, "Your inquiry has been received - Pictorial Alchemy");
    assert.equal(typeof emails[1].payload.html, "string");
    assert.equal(typeof emails[1].payload.text, "string");
    assert.equal(emails[1].payload.attachments, undefined);
    assert.equal(emails[1].payload.html.includes("Add to Calendar"), false);
    assert.equal(calls[0].href.includes("siteverify"), true);
  });

  it("escapes visitor HTML in both inquiry emails", async () => {
    const { calls } = mockServices();
    const pending = [];
    const response = await handleInquiry(
      jsonRequest(inquiryBody({
        name: `Maya <img src=x onerror=alert(1)>`,
        message: `Line one\n<script>alert(1)</script>`,
      })),
      inquiryEnv(),
      (promise) => pending.push(promise)
    );
    assert.equal(response.status, 200);
    await Promise.all(pending);
    const emails = calls.filter((call) => call.href.includes("api.resend.com"));
    assert.equal(emails.length, 2);
    for (const email of emails) {
      assert.equal(email.payload.html.includes("<script>"), false);
      assert.equal(email.payload.html.includes("<img src=x"), false);
    }
    assert.match(emails[0].payload.html, /Maya &lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(emails[0].payload.html, /Line one<br>&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(emails[1].payload.html, /Hi Maya,/);
  });

  it("returns an error when the owner email fails", async () => {
    mockServices({ resendOk: false });
    const pending = [];
    const response = await handleInquiry(
      jsonRequest(inquiryBody()),
      inquiryEnv(),
      (promise) => pending.push(promise)
    );
    assert.equal(response.status, 502);
    assert.equal(pending.length, 0);
  });

  it("rejects foreign origins", async () => {
    const response = await handleInquiry(
      jsonRequest(inquiryBody(), "https://pictorialalchemy.com/api/submit", { Origin: "https://evil.example" }),
      inquiryEnv()
    );
    assert.equal(response.status, 403);
  });

  it("rate-limits a verified IP to 5 inquiries per 10 minutes", async () => {
    mockServices();
    const env = inquiryEnv();
    for (let i = 0; i < 5; i++) {
      const response = await handleInquiry(jsonRequest(inquiryBody({ email: `person${i}@example.com` })), env);
      assert.equal(response.status, 200);
    }
    const limited = await handleInquiry(jsonRequest(inquiryBody({ email: "person5@example.com" })), env);
    assert.equal(limited.status, 429);
  });

  it("rate-limits a recipient email to 3 inquiries per hour", async () => {
    mockServices();
    const env = inquiryEnv();
    for (let i = 0; i < 3; i++) {
      const response = await handleInquiry(
        jsonRequest(inquiryBody(), "https://pictorialalchemy.com/api/submit", { "CF-Connecting-IP": "203.0.113." + (20 + i) }),
        env
      );
      assert.equal(response.status, 200);
    }
    const limited = await handleInquiry(
      jsonRequest(inquiryBody(), "https://pictorialalchemy.com/api/submit", { "CF-Connecting-IP": "203.0.113.30" }),
      env
    );
    assert.equal(limited.status, 429);
  });
});

describe("rate-limit storage", () => {
  it("stores hashed keys under a private prefix that media serving rejects", async () => {
    const env = inquiryEnv();
    const request = new Request("https://pictorialalchemy.com/api/submit");
    const id = await limitKey(env, "inquiry-ip", "203.0.113.10");
    const result = await consumeLimit(env, request, id, 5, 600);
    assert.equal(result.ok, true);
    const keys = [...env.MEDIA_BUCKET.store.keys()];
    assert.equal(keys.length, 1);
    assert.equal(keys[0].startsWith("_rate-limits/production/inquiry-ip/"), true);
    assert.equal(keys[0].includes("203.0.113.10"), false);
    assert.equal(mediaKeyFromPath("/api/media/" + keys[0]), null);
    assert.equal(limitNamespace(new Request("https://preview.pages.dev/")), "_rate-limits/other/");
  });
});

describe("admin hardening", () => {
  afterEach(() => mock.restoreAll());

  it("blocks cross-origin admin writes", async () => {
    const response = await handleApi(
      new Request("https://pictorialalchemy.com/api/admin/content", {
        method: "PUT",
        headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
        body: "{}",
      }),
      inquiryEnv(),
      {}
    );
    assert.equal(response.status, 403);
  });

  it("limits login-code requests to 1 per minute", async () => {
    mock.method(globalThis, "fetch", async () => new Response("{}", { status: 200 }));
    const env = inquiryEnv();
    const request = () => new Request("https://pictorialalchemy.com/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://pictorialalchemy.com" },
      body: JSON.stringify({ action: "request-code" }),
    });
    const first = await handleAuthPost(request(), env);
    assert.equal(first.status, 200);
    const second = await handleAuthPost(request(), env);
    assert.equal(second.status, 429);
  });

  it("issues 7-day sessions", async () => {
    const env = inquiryEnv({ ADMIN_PASSWORD: "studio-password" });
    const response = await handleAuthPost(
      new Request("https://pictorialalchemy.com/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "password", password: "studio-password" }),
      }),
      env
    );
    assert.equal(response.status, 200);
    assert.match(response.headers.get("Set-Cookie"), /Max-Age=604800/);
  });

  it("rejects uploads that are not real images", async () => {
    const env = inquiryEnv();
    const cookie = await signedSession(env.ADMIN_SESSION_SECRET);
    const response = await handleUpload(
      new Request("https://pictorialalchemy.com/api/admin/upload", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "image/png",
        },
        body: "not-an-image",
      }),
      env
    );
    assert.equal(response.status, 415);
  });

  it("accepts a sniffed PNG upload", async () => {
    const env = inquiryEnv();
    const cookie = await signedSession(env.ADMIN_SESSION_SECRET);
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const response = await handleUpload(
      new Request("https://pictorialalchemy.com/api/admin/upload", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/octet-stream",
        },
        body: png,
      }),
      env
    );
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.contentType, "image/png");
  });
});

describe("API security headers", () => {
  it("adds nosniff, frame denial, HSTS, and a locked-down CSP", async () => {
    const response = withApiSecurityHeaders(
      new Request("https://pictorialalchemy.com/api/submit"),
      new Response("{}", { status: 200 })
    );
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(response.headers.get("X-Frame-Options"), "DENY");
    assert.equal(response.headers.get("Strict-Transport-Security"), "max-age=86400");
    assert.match(response.headers.get("Content-Security-Policy"), /default-src 'none'/);
  });
});
