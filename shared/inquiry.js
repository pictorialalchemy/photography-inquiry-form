// Shared inquiry handler for Pages Functions and the Worker.
// Field names must stay: session, desireddate, name, phone, email, message.
import { consumeLimit, limitKey, clientIp } from "./rate-limit.js";
import { calendarHoldUrl, calendarSigningSecret, ownerCalendarAttachment } from "./inquiry-calendar.js";
import { buildOwnerNotification, buildVisitorConfirmation } from "./inquiry-email.js";

const PRODUCTION_HOSTS = new Set(["pictorialalchemy.com", "www.pictorialalchemy.com"]);
const SESSIONS = new Set([
  "Wedding", "Engagement", "Elopement", "Portrait",
  "Headshots", "Private Party", "Special Event", "Other",
]);
const MAX_BODY_BYTES = 32 * 1024;
const LIMITS = {
  session: 40, desireddate: 10, name: 120, phone: 30,
  email: 254, message: 5000, company_website: 200,
  "cf-turnstile-response": 2048,
};

function isAllowedOrigin(request, origin) {
  try {
    const o = new URL(origin);
    if (o.origin !== origin) return false;
    if (o.origin === new URL(request.url).origin) return true;
    return o.protocol === "https:" && PRODUCTION_HOSTS.has(o.host);
  } catch {
    return false;
  }
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = { Vary: "Origin" };
  if (origin && isAllowedOrigin(request, origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return headers;
}

export function inquiryOptionsResponse(request) {
  const origin = request.headers.get("Origin");
  return new Response(null, {
    status: origin && !isAllowedOrigin(request, origin) ? 403 : 204,
    headers: corsHeaders(request),
  });
}

class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function readBody(request) {
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY_BYTES) {
    throw new InputError("Your inquiry is too large.", 413);
  }
  if (!request.body) throw new InputError("Send the inquiry form.");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new InputError("Your inquiry is too large.", 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const contentType = request.headers.get("Content-Type") || "";
  const type = contentType.split(";")[0].trim().toLowerCase();
  let get;
  try {
    if (type === "application/json") {
      const data = JSON.parse(new TextDecoder().decode(bytes));
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid body");
      get = key => data[key];
    } else if (type === "multipart/form-data" || type === "application/x-www-form-urlencoded") {
      const data = await new Response(bytes, { headers: { "Content-Type": contentType } }).formData();
      get = key => data.get(key);
    } else {
      throw new InputError("Unsupported form format.", 415);
    }
  } catch (err) {
    if (err instanceof InputError) throw err;
    throw new InputError("Could not read the inquiry form.");
  }

  const fields = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    const value = get(key);
    if (value == null) {
      fields[key] = "";
      continue;
    }
    if (typeof value !== "string") throw new InputError("Invalid form field: " + key + ".");
    fields[key] = value.trim();
    if (fields[key].length > max) throw new InputError("Form field is too long: " + key + ".");
    if (key !== "message" && /[\u0000-\u001f\u007f]/.test(fields[key])) {
      throw new InputError("Invalid form field: " + key + ".");
    }
  }
  return fields;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export async function handleInquiry(request, env, waitUntil) {
  const reply = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...corsHeaders(request),
      ...extra,
    },
  });
  const limited = result => reply(
    { error: "Too many inquiries. Please try again later or call (956) 534-6057." },
    429,
    { "Retry-After": String(result.retryAfter) }
  );

  try {
    const origin = request.headers.get("Origin");
    if (origin && !isAllowedOrigin(request, origin)) {
      return reply({ error: "Please submit your inquiry from pictorialalchemy.com." }, 403);
    }

    const fields = await readBody(request);
    if (fields.company_website) return reply({ ok: true });

    const { session, desireddate, name, phone, email, message } = fields;
    if (!name || !email || !phone || !session || !desireddate) {
      return reply({ error: "Missing required fields." }, 400);
    }
    if (!SESSIONS.has(session) || !validDate(desireddate)) {
      return reply({ error: "Choose a valid session type and date." }, 400);
    }
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
      return reply({ error: "Enter a valid email address." }, 400);
    }
    if (!/^[0-9+().\-\s]+$/.test(phone) || phone.replace(/\D/g, "").length < 7) {
      return reply({ error: "Enter a valid phone number." }, 400);
    }

    if (!env.TURNSTILE_SECRET_KEY) {
      return reply({ error: "The inquiry form is temporarily unavailable. Please call (956) 534-6057." }, 503);
    }

    const ip = clientIp(request);
    const token = fields["cf-turnstile-response"];
    const verificationError = "Please complete the security check and try again.";
    if (!token) return reply({ error: verificationError }, 403);

    let verified;
    try {
      const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: env.TURNSTILE_SECRET_KEY,
          response: token,
          remoteip: ip === "unknown" ? undefined : ip,
        }),
      });
      if (!response.ok) throw new Error("Verification unavailable");
      verified = await response.json();
    } catch {
      return reply({ error: "Could not complete the security check. Please try again." }, 503);
    }

    const host = new URL(request.url).hostname;
    const hostnameMatches = verified.hostname === host ||
      (PRODUCTION_HOSTS.has(host) && PRODUCTION_HOSTS.has(verified.hostname));
    if (verified.success !== true || verified.action !== "inquiry" || !hostnameMatches) {
      return reply({ error: verificationError }, 403);
    }

    if (!env.MEDIA_BUCKET || !env.ADMIN_SESSION_SECRET || !env.RESEND_API_KEY) {
      return reply({ error: "The inquiry form is temporarily unavailable. Please call (956) 534-6057." }, 503);
    }

    const ipLimit = await consumeLimit(env, request, await limitKey(env, "inquiry-ip", ip), 5, 600);
    if (!ipLimit.ok) return limited(ipLimit);

    const recipientLimit = await consumeLimit(
      env, request, await limitKey(env, "inquiry-email", email.toLowerCase()), 3, 3600
    );
    if (!recipientLimit.ok) return limited(recipientLimit);

    const sendEmail = (to, subject, text, html, replyTo, attachments) => fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Pictorial Alchemy <inquiries@pictorialalchemy.com>",
        to: [to],
        subject,
        text,
        html,
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(attachments && attachments.length ? { attachments } : {}),
      }),
    });

    const calendarUrl = await calendarHoldUrl(
      new URL(request.url).origin,
      calendarSigningSecret(env),
      { name, email, phone, session, desireddate, message }
    );
    const calendarAttachment = ownerCalendarAttachment({ name, email, phone, session, desireddate, message });
    const ownerEmail = buildOwnerNotification(
      { name, email, phone, session, desireddate, message },
      calendarUrl
    );
    const sent = await sendEmail(
      "Novalex1016@icloud.com",
      "New Inquiry - " + session + " - " + name,
      ownerEmail.text,
      ownerEmail.html,
      email,
      calendarAttachment ? [calendarAttachment] : undefined
    );
    if (!sent.ok) {
      return reply({ error: "Could not send your inquiry. Please try again or call (956) 534-6057." }, 502);
    }

    const visitorEmail = buildVisitorConfirmation({ name, session, desireddate });
    const confirmation = sendEmail(
      email,
      "Your inquiry has been received - Pictorial Alchemy",
      visitorEmail.text,
      visitorEmail.html
    ).catch(() => null);

    if (typeof waitUntil === "function") waitUntil(confirmation);
    else await confirmation;

    return reply({ ok: true });
  } catch (err) {
    if (err instanceof InputError) return reply({ error: err.message }, err.status);
    return reply({ error: "Server error. Please try again." }, 500);
  }
}
