// Signed all-day calendar holds for the owner inquiry notification.
// /api/calendar verifies the HMAC before returning an inline text/calendar file.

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
  return String((env && (env.CALENDAR_LINK_SECRET || env.ADMIN_SESSION_SECRET)) || "").trim();
}

export function parseDesiredDate(value) {
  const raw = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(raw + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return null;
  return {
    iso: raw,
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    ymd: raw.replace(/-/g, ""),
  };
}

export function addCalendarDays(parsed, days) {
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return { ymd: `${year}${month}${day}` };
}

export function messageExcerpt(value) {
  const collapsed = String(value ?? "").trim().replace(/\s+/g, " ");
  if (collapsed.length <= MESSAGE_EXCERPT_LIMIT) return collapsed;
  return collapsed.slice(0, MESSAGE_EXCERPT_LIMIT - 3).trimEnd() + "...";
}

export function calendarHoldFields(fields) {
  return {
    date: String(fields.desireddate || fields.date || "").trim().slice(0, FIELD_LIMITS.date),
    session: String(fields.session || "").trim().slice(0, FIELD_LIMITS.session),
    name: String(fields.name || "").trim().slice(0, FIELD_LIMITS.name),
    email: String(fields.email || "").trim().slice(0, FIELD_LIMITS.email),
    phone: String(fields.phone || "").trim().slice(0, FIELD_LIMITS.phone),
    message: messageExcerpt(fields.message),
  };
}

export function canonicalCalendarPayload(fields) {
  const hold = calendarHoldFields(fields);
  return ["date", "email", "message", "name", "phone", "session"]
    .map((key) => key + "=" + hold[key])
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
  return base + "/api/calendar?" + params.toString();
}

export function calendarHoldTitle(session, name) {
  return "Hold: " + (String(session || "").trim() || "Session") + " - " + (String(name || "").trim() || "Client");
}

export function calendarHoldDescription(fields) {
  const hold = calendarHoldFields(fields);
  const lines = [
    "Client: " + (hold.name || "Not provided"),
    "Email: " + (hold.email || "Not provided"),
    "Phone: " + (hold.phone || "Not provided"),
    "Session: " + (hold.session || "Not provided"),
    "Desired date: " + (hold.date || "Not provided"),
  ];
  if (hold.message) lines.push("", "Message:", hold.message);
  return lines.join("\n");
}

export function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function foldIcsLine(line) {
  const chars = Array.from(String(line ?? ""));
  const folded = [];
  let current = "";
  let currentBytes = 0;

  for (const char of chars) {
    const size = encoder.encode(char).length;
    if (current && currentBytes + size > 75) {
      folded.push(current);
      current = " " + char;
      currentBytes = 1 + size;
    } else {
      current += char;
      currentBytes += size;
    }
  }

  folded.push(current);
  return folded.join("\r\n");
}

function utcStamp(date = new Date()) {
  const when = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    String(when.getUTCFullYear()) + pad(when.getUTCMonth() + 1) + pad(when.getUTCDate()) +
    "T" + pad(when.getUTCHours()) + pad(when.getUTCMinutes()) + pad(when.getUTCSeconds()) + "Z"
  );
}

function icsUid(fields, submittedAt) {
  const stamp = utcStamp(submittedAt).replace(/Z$/, "");
  const seed = String(fields.email || "") + "|" + String(fields.desireddate || fields.date || "") + "|" + stamp;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return "hold-" + stamp + "-" + (hash >>> 0).toString(16) + "@pictorialalchemy.com";
}

export function buildInquiryIcs(fields, submittedAt = new Date()) {
  const parsed = parseDesiredDate(fields.desireddate || fields.date);
  if (!parsed) return "";
  const end = addCalendarDays(parsed, 1);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pictorial Alchemy//Inquiry Hold//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:America/Chicago",
    "BEGIN:STANDARD",
    "DTSTART:19701101T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0600",
    "TZNAME:CST",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "DTSTART:19700308T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "TZOFFSETFROM:-0600",
    "TZOFFSETTO:-0500",
    "TZNAME:CDT",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    "UID:" + icsUid(fields, submittedAt),
    "DTSTAMP:" + utcStamp(submittedAt),
    "DTSTART;VALUE=DATE:" + parsed.ymd,
    "DTEND;VALUE=DATE:" + end.ymd,
    "SUMMARY:" + escapeIcsText(calendarHoldTitle(fields.session, fields.name)),
    "DESCRIPTION:" + escapeIcsText(calendarHoldDescription(fields)),
    "STATUS:TENTATIVE",
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function icsFilename(fields) {
  const session = String(fields.session || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "session";
  const name = String(fields.name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "client";
  const date = parseDesiredDate(fields.desireddate || fields.date);
  return "hold-" + session + "-" + name + "-" + (date ? date.iso : "hold") + ".ics";
}

export function utf8ToBase64(value) {
  const bytes = encoder.encode(String(value ?? ""));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function ownerCalendarAttachment(fields, submittedAt = new Date()) {
  const ics = buildInquiryIcs(fields, submittedAt);
  if (!ics) return null;
  return {
    filename: icsFilename(fields),
    content: utf8ToBase64(ics),
    content_type: 'text/calendar; charset="UTF-8"; method=PUBLISH',
  };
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
  const headers = {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": 'inline; filename="' + icsFilename(icsFields) + '"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  if (request.method === "HEAD") return new Response(null, { status: 200, headers });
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
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(left, right);
  let out = 0;
  for (let i = 0; i < left.byteLength; i += 1) out |= left[i] ^ right[i];
  return out === 0;
}
