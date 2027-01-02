import { json } from "./http.js";
import { consumeLimit } from "./rate-limit.js";

const COOKIE = "pa_admin_session";
const CODE_KEY = "_auth/code.json";
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const SESSION_MAX_AGE = 604800; // 7 days
const ADMIN_EMAIL = "Novalex1016@icloud.com";
const encoder = new TextEncoder();

export function authMethods(env) {
  return {
    emailCode: Boolean(env && env.RESEND_API_KEY && env.ADMIN_SESSION_SECRET && env.MEDIA_BUCKET),
    password: Boolean(env && env.ADMIN_PASSWORD && env.ADMIN_SESSION_SECRET),
  };
}

export async function handleAuthGet(request, env) {
  const methods = authMethods(env);
  const authenticated = await isAuthenticated(request, env);
  const payload = { authenticated, methods };
  if (!methods.emailCode && !methods.password) {
    payload.message = "Email-code sign-in works automatically on Production, where RESEND_API_KEY is configured. This Preview can also use a password if ADMIN_PASSWORD is set.";
  }
  return json(payload);
}

export async function handleAuthPost(request, env) {
  let body = {};
  try {
    body = await request.json();
  } catch (err) {
    return json({ error: "Send a JSON body." }, 400);
  }

  const action = body && body.action;
  if (action === "logout") {
    return json({ ok: true }, 200, { "Set-Cookie": clearCookie(request) });
  }
  if (action === "request-code" || action === "verify-code" || action === "password") {
    try {
      const checks = [];
      if (action === "request-code") {
        checks.push(["auth-code-minute", 1, 60], ["auth-code-hour", 5, 3600]);
      } else {
        checks.push(["auth-verify-hour", 20, 3600]);
      }
      for (const [id, max, seconds] of checks) {
        const result = await consumeLimit(env, request, id, max, seconds);
        if (!result.ok) {
          return json(
            { error: "Too many sign-in attempts. Please try again later." },
            429,
            { "Retry-After": String(result.retryAfter) }
          );
        }
      }
    } catch {
      return json({ error: "Sign-in is temporarily unavailable. Please try again." }, 503);
    }
  }
  if (action === "request-code") return requestCode(env);
  if (action === "verify-code") return verifyCode(request, env, body.code);
  if (action === "password") return verifyPassword(request, env, body.password);
  return json({ error: "Unknown auth action." }, 400);
}

export async function requireAdmin(request, env) {
  if (await isAuthenticated(request, env)) return null;
  return json({ error: "Sign in required." }, 401);
}

export async function isAuthenticated(request, env) {
  if (!env || !env.ADMIN_SESSION_SECRET) return false;
  const token = readCookie(request, COOKIE);
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  const expected = await hmacSign(env.ADMIN_SESSION_SECRET, payload);
  if (!timingSafeEqual(signature, expected)) return false;
  const exp = Number(payload);
  return Number.isFinite(exp) && exp > Date.now();
}

async function requestCode(env) {
  const methods = authMethods(env);
  if (!methods.emailCode) {
    return json({
      error: "Email-code sign-in is not available here. It works automatically on Production, where RESEND_API_KEY is configured.",
    }, 503);
  }

  const code = sixDigitCode();
  const record = {
    hash: await sha256Hex(code),
    expiresAt: Date.now() + CODE_TTL_MS,
    attempts: 0,
  };
  await env.MEDIA_BUCKET.put(CODE_KEY, JSON.stringify(record), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Pictorial Alchemy <inquiries@pictorialalchemy.com>",
      to: [ADMIN_EMAIL],
      subject: "Your Pictorial Alchemy photo manager code",
      text: `Your photo manager sign-in code is ${code}. It expires in 10 minutes.\n\nIf you did not request this, you can ignore this email.`,
    }),
  });

  if (!sent.ok) {
    await env.MEDIA_BUCKET.delete(CODE_KEY);
    return json({ error: "Could not send the sign-in code. Please try again." }, 502);
  }

  return json({ ok: true, message: "A 6-digit code was sent to the studio email." });
}

async function verifyCode(request, env, rawCode) {
  if (!env.MEDIA_BUCKET || !env.ADMIN_SESSION_SECRET) {
    return json({ error: "Sign-in is not configured." }, 503);
  }

  const code = String(rawCode || "").trim();
  if (!/^\d{6}$/.test(code)) {
    return json({ error: "Enter the 6-digit code." }, 400);
  }

  const object = await env.MEDIA_BUCKET.get(CODE_KEY);
  if (!object) return json({ error: "Request a new code." }, 400);

  let record;
  try {
    record = JSON.parse(await object.text());
  } catch (err) {
    await env.MEDIA_BUCKET.delete(CODE_KEY);
    return json({ error: "Request a new code." }, 400);
  }

  if (!record || record.expiresAt < Date.now()) {
    await env.MEDIA_BUCKET.delete(CODE_KEY);
    return json({ error: "That code expired. Request a new one." }, 400);
  }

  const attempts = Number(record.attempts || 0) + 1;
  const matches = timingSafeEqual(await sha256Hex(code), String(record.hash || ""));
  if (!matches) {
    if (attempts >= MAX_ATTEMPTS) {
      await env.MEDIA_BUCKET.delete(CODE_KEY);
      return json({ error: "Too many attempts. Request a new code." }, 401);
    }
    record.attempts = attempts;
    await env.MEDIA_BUCKET.put(CODE_KEY, JSON.stringify(record), {
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    });
    return json({ error: "That code is not correct." }, 401);
  }

  await env.MEDIA_BUCKET.delete(CODE_KEY);
  return sessionResponse(request, env);
}

async function verifyPassword(request, env, rawPassword) {
  if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) {
    return json({ error: "Password sign-in is not enabled." }, 503);
  }
  const password = String(rawPassword || "");
  const left = await sha256Hex(password);
  const right = await sha256Hex(String(env.ADMIN_PASSWORD));
  if (!timingSafeEqual(left, right)) {
    return json({ error: "That password is not correct." }, 401);
  }
  return sessionResponse(request, env);
}

async function sessionResponse(request, env) {
  const exp = Date.now() + SESSION_MAX_AGE * 1000;
  const payload = String(exp);
  const signature = await hmacSign(env.ADMIN_SESSION_SECRET, payload);
  return json({ ok: true, authenticated: true }, 200, {
    "Set-Cookie": sessionCookie(request, `${payload}.${signature}`),
  });
}

function sessionCookie(request, value) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE}`;
}

function clearCookie(request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly${secure}; SameSite=Lax; Path=/; Max-Age=0`;
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  const parts = header.split(";");
  for (const part of parts) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

function sixDigitCode() {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1000000).padStart(6, "0");
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacSign(secret, payload) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return b64url(signature);
}

function b64url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function timingSafeEqual(a, b) {
  const left = encoder.encode(String(a));
  const right = encoder.encode(String(b));
  if (left.byteLength !== right.byteLength) return false;
  if (crypto.subtle.timingSafeEqual) {
    return crypto.subtle.timingSafeEqual(left, right);
  }
  let out = 0;
  for (let i = 0; i < left.byteLength; i++) out |= left[i] ^ right[i];
  return out === 0;
}
