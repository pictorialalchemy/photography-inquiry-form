// Signed calendar-hold links for the owner inquiry email.
// The /api/calendar endpoint verifies the HMAC before returning an ICS file.

import {
  buildInquiryIcs,
  icsFilename,
  parseDesiredDate,
  trimText,
} from "./inquiry-email.js";

const encoder = new TextEncoder();
const MESSAGE_EXCERPT_LIMIT = 160;
const FIELD_LIMITS = {
  date: 10,
  session: 40,
  name: 80,
  email: 120,
  phone: 32,
  message: MESSAGE_EXCERPT_LIMIT,
};

export function calendarSigningSecret(env) {
  return trimText(env && (env.CALENDAR_LINK_SECRET || env.ADMIN_SESSION_SECRET));
}

export function messageExcerpt(value) {
  const collapsed = trimText(value).replace(/\s+/g, " ");
  if (collapsed.length <= MESSAGE_EXCERPT_LIMIT) return collapsed;
  return `${collapsed.slice(0, MESSAGE_EXCERPT_LIMIT - 3).trimEnd()}...`;
}

export function calendarHoldFields(fields) {
  return {
    date: trimText(fields.desireddate || fields.date).slice(0, FIELD_LIMITS.date),
    session: trimText(fields.session).slice(0, FIELD_LIMITS.session),
    name: trimText(fields.name).slice(0, FIELD_LIMITS.name),
    email: trimText(fields.email).slice(0, FIELD_LIMITS.email),
    phone: trimText(fields.phone).slice(0, FIELD_LIMITS.phone),
    message: messageExcerpt(fields.message),
  };
}

export function canonicalCalendarPayload(fields) {
  const hold = calendarHoldFields(fields);
  return ["date", "email", "message", "name", "phone", "session"]
    .map((key) => `${key}=${hold[key]}`)
    .join("\n");
}

export async function signCalendarPayload(secret, fields) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(canonicalCalendarPayload(fields)));
  return b64url(signature);
}

export async function verifyCalendarSignature(secret, fields, signature) {
  if (!secret || !signature) return false;
  const expected = await signCalendarPayload(secret, fields);
  return timingSafeEqual(expected, signature);
}

export async function calendarHoldUrl(origin, secret, fields) {
  if (!secret || !parseDesiredDate(fields.desireddate || fields.date)) return "";
  const hold = calendarHoldFields(fields);
  const params = new URLSearchParams({
    date: hold.date,
    session: hold.session,
    name: hold.name,
    email: hold.email,
    phone: hold.phone,
    message: hold.message,
    sig: await signCalendarPayload(secret, hold),
  });
  const base = String(origin || "https://pictorialalchemy.com").replace(/\/+$/, "");
  return `${base}/api/calendar?${params.toString()}`;
}

export async function handleCalendarHold(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed.", {
      status: 405,
      headers: { Allow: "GET, HEAD", "Cache-Control": "no-store" },
    });
  }

  const secret = calendarSigningSecret(env);
  if (!secret) {
    return new Response("Calendar links are not configured.", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const url = new URL(request.url);
  const fields = {
    date: url.searchParams.get("date") || "",
    session: url.searchParams.get("session") || "",
    name: url.searchParams.get("name") || "",
    email: url.searchParams.get("email") || "",
    phone: url.searchParams.get("phone") || "",
    message: url.searchParams.get("message") || "",
  };
  const signature = url.searchParams.get("sig") || "";

  if (!(await verifyCalendarSignature(secret, fields, signature))) {
    return new Response("Invalid calendar link.", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (!parseDesiredDate(fields.date)) {
    return new Response("Invalid calendar date.", {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const icsFields = {
    desireddate: fields.date,
    session: fields.session,
    name: fields.name,
    email: fields.email,
    phone: fields.phone,
    message: fields.message,
  };
  const ics = buildInquiryIcs(icsFields);
  const filename = icsFilename(icsFields);
  const headers = {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers });
  }

  return new Response(ics, { status: 200, headers });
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
  for (let i = 0; i < left.byteLength; i += 1) out |= left[i] ^ right[i];
  return out === 0;
}
