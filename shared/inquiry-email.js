// Owner inquiry notification: HTML, plain text, and optional calendar hold.
// Client confirmation stays in inquiry.js and is not built here.

const STUDIO_NAME = "Pictorial Alchemy";
const STUDIO_URL = "https://pictorialalchemy.com";
const MONOGRAM_URL = "https://pictorialalchemy.com/apple-touch-icon.png";
const TIME_ZONE = "America/Chicago";

const COLORS = {
  page: "#f3eee6",
  card: "#fffdf9",
  ivory: "#f7f1e6",
  ink: "#2a241c",
  muted: "#6f6458",
  gold: "#d4a853",
  goldDeep: "#9a7438",
  line: "#e6dccb",
  buttonText: "#1c160e",
  white: "#ffffff",
};

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function asText(value) {
  if (value == null) return "";
  return String(value);
}

export function trimText(value) {
  return asText(value).trim();
}

export function parseDesiredDate(value) {
  const raw = trimText(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    iso: raw,
    year,
    month,
    day,
    ymd: `${match[1]}${match[2]}${match[3]}`,
  };
}

export function addCalendarDays(date, days) {
  const utc = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return {
    year,
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
    ymd: `${year}${month}${day}`,
    iso: `${year}-${month}-${day}`,
  };
}

export function formatDesiredDate(value) {
  const parsed = parseDesiredDate(value);
  if (!parsed) return trimText(value);
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(utc);
}

export function formatSubmittedAt(date = new Date()) {
  const when = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(when);
}

export function phoneDialValue(phone) {
  const raw = trimText(phone);
  if (!raw) return "";
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (hasPlus) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return digits;
}

export function encodeMailto(email, subject) {
  const address = trimText(email);
  if (!address) return "";
  const encodedAddress = encodeURIComponent(address).replace(/%40/g, "@");
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : "";
  return `mailto:${encodedAddress}${query}`;
}

export function encodeTel(phone) {
  const dial = phoneDialValue(phone);
  return dial ? `tel:${dial}` : "";
}

export function encodeSms(phone) {
  const dial = phoneDialValue(phone);
  return dial ? `sms:${dial}` : "";
}

export function calendarHoldTitle(session, name) {
  const sessionLabel = trimText(session) || "Session";
  const clientLabel = trimText(name) || "Client";
  return `Hold: ${sessionLabel} - ${clientLabel}`;
}

export function calendarHoldDescription(fields) {
  const lines = [
    `Client: ${trimText(fields.name) || "Not provided"}`,
    `Email: ${trimText(fields.email) || "Not provided"}`,
    `Phone: ${trimText(fields.phone) || "Not provided"}`,
    `Session: ${trimText(fields.session) || "Not provided"}`,
    `Desired date: ${trimText(fields.desireddate) || "Not provided"}`,
  ];
  const message = asText(fields.message).replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (message) {
    lines.push("", "Message:", message);
  }
  return lines.join("\n");
}

export function googleCalendarUrl(fields) {
  const parsed = parseDesiredDate(fields.desireddate);
  if (!parsed) return "";
  const end = addCalendarDays(parsed, 1);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: calendarHoldTitle(fields.session, fields.name),
    dates: `${parsed.ymd}/${end.ymd}`,
    details: calendarHoldDescription(fields),
    ctz: TIME_ZONE,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function escapeIcsText(value) {
  return asText(value)
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function foldIcsLine(line) {
  const encoder = new TextEncoder();
  const chars = Array.from(asText(line));
  const folded = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;

  for (const char of chars) {
    const size = encoder.encode(char).length;
    if (current && currentBytes + size > limit) {
      folded.push(current);
      current = ` ${char}`;
      currentBytes = 1 + size;
      limit = 75;
    } else {
      current += char;
      currentBytes += size;
    }
  }

  folded.push(current);
  return folded.join("\r\n");
}

function utcStamp(date) {
  const when = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${when.getUTCFullYear()}${pad(when.getUTCMonth() + 1)}${pad(when.getUTCDate())}` +
    `T${pad(when.getUTCHours())}${pad(when.getUTCMinutes())}${pad(when.getUTCSeconds())}Z`
  );
}

function icsUid(fields, submittedAt) {
  const stamp = utcStamp(submittedAt).replace(/Z$/, "");
  const seed = `${trimText(fields.email)}|${trimText(fields.desireddate)}|${stamp}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `hold-${stamp}-${(hash >>> 0).toString(16)}@pictorialalchemy.com`;
}

export function buildInquiryIcs(fields, submittedAt = new Date()) {
  const parsed = parseDesiredDate(fields.desireddate);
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
    `UID:${icsUid(fields, submittedAt)}`,
    `DTSTAMP:${utcStamp(submittedAt)}`,
    `DTSTART;VALUE=DATE:${parsed.ymd}`,
    `DTEND;VALUE=DATE:${end.ymd}`,
    `SUMMARY:${escapeIcsText(calendarHoldTitle(fields.session, fields.name))}`,
    `DESCRIPTION:${escapeIcsText(calendarHoldDescription(fields))}`,
    "STATUS:TENTATIVE",
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

export function icsFilename(fields) {
  const session = trimText(fields.session).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "session";
  const name = trimText(fields.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "client";
  const date = parseDesiredDate(fields.desireddate);
  const stamp = date ? date.iso : "hold";
  return `hold-${session}-${name}-${stamp}.ics`;
}

export function utf8ToBase64(value) {
  const bytes = new TextEncoder().encode(asText(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function htmlMultiline(value) {
  return escapeHtml(asText(value).replace(/\r\n/g, "\n").replace(/\r/g, "\n")).replace(/\n/g, "<br>");
}

function present(value) {
  return trimText(value) !== "";
}

function detailRow(label, valueHtml) {
  return `
    <tr>
      <td class="pa-label" width="132" valign="top" style="width:132px;padding:11px 12px 11px 0;border-bottom:1px solid ${COLORS.line};font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;letter-spacing:1.4px;text-transform:uppercase;color:${COLORS.goldDeep};">
        ${escapeHtml(label)}
      </td>
      <td class="pa-value" valign="top" style="padding:11px 0;border-bottom:1px solid ${COLORS.line};font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:${COLORS.ink};">
        ${valueHtml}
      </td>
    </tr>`;
}

function actionButton(href, label, filled) {
  const background = filled ? COLORS.gold : COLORS.card;
  const color = filled ? COLORS.buttonText : COLORS.goldDeep;
  const border = filled ? COLORS.gold : COLORS.goldDeep;
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 10px 0;">
      <tr>
        <td class="${filled ? "pa-fill" : "pa-outline"}" align="center" bgcolor="${background}" style="background:${background};border:1px solid ${border};border-radius:2px;">
          <a href="${escapeHtml(href)}" style="display:block;padding:13px 18px;font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;letter-spacing:1.2px;text-transform:uppercase;text-decoration:none;color:${color};font-weight:700;">
            ${escapeHtml(label)}
          </a>
        </td>
      </tr>
    </table>`;
}

export function buildOwnerInquiryText(fields, submittedAt = new Date()) {
  const session = trimText(fields.session);
  const name = trimText(fields.name);
  const email = trimText(fields.email);
  const phone = trimText(fields.phone);
  const desireddate = trimText(fields.desireddate);
  const message = asText(fields.message).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const dateLabel = desireddate ? formatDesiredDate(desireddate) : "";
  const replySubject = session && name ? `Re: ${session} inquiry from ${name}` : "Re: Pictorial Alchemy inquiry";
  const lines = [
    "New inquiry from pictorialalchemy.com",
    "",
    session ? `Session: ${session}` : "",
    name ? `Name: ${name}` : "",
    dateLabel ? `Desired date: ${dateLabel}` : "",
    email ? `Email: ${email}` : "",
    phone ? `Phone: ${phone}` : "",
    session ? `Session Type: ${session}` : "",
    desireddate ? `Desired Date: ${desireddate}` : "",
  ].filter((line, index, all) => line !== "" || (index > 0 && all[index - 1] !== ""));

  if (trimText(message)) {
    lines.push("", "Message:", message.trimEnd());
  }

  lines.push("");
  if (email) lines.push(`Reply by email: ${encodeMailto(email, replySubject)}`);
  if (phone) {
    lines.push(`Call: ${encodeTel(phone)}`);
    lines.push(`Text: ${encodeSms(phone)}`);
  }

  const googleUrl = googleCalendarUrl(fields);
  if (googleUrl) {
    lines.push(`Add to Google Calendar: ${googleUrl}`);
    lines.push("Add to Calendar: open the attached .ics file in Apple Calendar.");
  }

  lines.push("", `Submitted: ${formatSubmittedAt(submittedAt)}`, STUDIO_URL);
  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

export function buildOwnerInquiryHtml(fields, submittedAt = new Date()) {
  const session = trimText(fields.session);
  const name = trimText(fields.name);
  const email = trimText(fields.email);
  const phone = trimText(fields.phone);
  const desireddate = trimText(fields.desireddate);
  const message = asText(fields.message);
  const dateLabel = desireddate ? formatDesiredDate(desireddate) : "";
  const replySubject = session && name ? `Re: ${session} inquiry from ${name}` : "Re: Pictorial Alchemy inquiry";
  const mailto = email ? encodeMailto(email, replySubject) : "";
  const tel = phone ? encodeTel(phone) : "";
  const sms = phone ? encodeSms(phone) : "";
  const googleUrl = googleCalendarUrl(fields);
  const submittedLabel = formatSubmittedAt(submittedAt);

  const summaryBits = [
    session ? `<div class="pa-session" style="font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:34px;line-height:40px;color:${COLORS.ink};">${escapeHtml(session)}</div>` : "",
    name ? `<div class="pa-name" style="padding-top:6px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:22px;line-height:28px;font-style:italic;color:${COLORS.goldDeep};">${escapeHtml(name)}</div>` : "",
    dateLabel ? `<div class="pa-date" style="padding-top:8px;font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:${COLORS.ink};">${escapeHtml(dateLabel)}</div>` : "",
  ].filter(Boolean).join("");

  const rows = [
    present(session) ? detailRow("Session", escapeHtml(session)) : "",
    present(name) ? detailRow("Name", escapeHtml(name)) : "",
    present(email)
      ? detailRow("Email", `<a href="${escapeHtml(mailto)}" style="color:${COLORS.goldDeep};text-decoration:underline;">${escapeHtml(email)}</a>`)
      : "",
    present(phone)
      ? detailRow("Phone", `<a href="${escapeHtml(tel)}" style="color:${COLORS.goldDeep};text-decoration:underline;">${escapeHtml(phone)}</a>`)
      : "",
    present(desireddate) ? detailRow("Desired date", escapeHtml(dateLabel || desireddate)) : "",
  ].join("");

  const messageBlock = present(message)
    ? `
      <tr>
        <td style="padding:26px 28px 8px 28px;">
          <div class="pa-kicker" style="font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;letter-spacing:1.8px;text-transform:uppercase;color:${COLORS.goldDeep};">Message</div>
        </td>
      </tr>
      <tr>
        <td style="padding:0 28px 8px 28px;">
          <table role="presentation" class="pa-ivory" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${COLORS.ivory}" style="background:${COLORS.ivory};border-left:3px solid ${COLORS.gold};">
            <tr>
              <td class="pa-message" style="padding:16px 18px;font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${COLORS.ink};">
                ${htmlMultiline(message)}
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : "";

  const actions = [
    mailto ? actionButton(mailto, "Reply by email", true) : "",
    tel ? actionButton(tel, "Call", false) : "",
    sms ? actionButton(sms, "Text", false) : "",
  ].join("");

  const calendarBlock = googleUrl
    ? `
      <tr>
        <td style="padding:26px 28px 8px 28px;">
          <div class="pa-kicker" style="font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;letter-spacing:1.8px;text-transform:uppercase;color:${COLORS.goldDeep};">Calendar</div>
          <div class="pa-copy" style="padding-top:8px;font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:${COLORS.muted};">
            Open the attached calendar file to add this all-day hold in Apple Calendar.
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 28px 8px 28px;">
          ${actionButton(googleUrl, "Add to Google Calendar", true)}
        </td>
      </tr>`
    : "";

  const preheader = [session, name, dateLabel].filter(Boolean).join(" · ") || "New Pictorial Alchemy inquiry";

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>New inquiry</title>
  <style>
    :root { color-scheme: light dark; }
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; outline: none; text-decoration: none; }
    @media (prefers-color-scheme: dark) {
      .pa-page { background: #16130f !important; }
      .pa-card { background: #221c16 !important; }
      .pa-ink, .pa-session, .pa-date, .pa-value, .pa-message, .pa-copy { color: #f4eadc !important; }
      .pa-muted, .pa-footer { color: #cbbba6 !important; }
      .pa-name, .pa-kicker, .pa-label, .pa-brand { color: #e0b86a !important; }
      .pa-ivory, .pa-message-wrap { background: #2b241c !important; }
      .pa-line { border-color: #3b3228 !important; }
      .pa-outline { background: #221c16 !important; border-color: #e0b86a !important; }
      .pa-outline a { color: #e0b86a !important; }
    }
    @media only screen and (max-width: 620px) {
      .pa-shell { width: 100% !important; }
      .pa-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .pa-session { font-size: 30px !important; line-height: 36px !important; }
    }
  </style>
</head>
<body class="pa-page" style="margin:0;padding:0;background:${COLORS.page};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
  <table role="presentation" class="pa-page" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${COLORS.page}" style="background:${COLORS.page};">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" class="pa-shell pa-card" cellpadding="0" cellspacing="0" border="0" width="600" bgcolor="${COLORS.card}" style="width:600px;max-width:600px;background:${COLORS.card};border:1px solid ${COLORS.line};">
          <tr>
            <td style="height:4px;background:${COLORS.gold};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td class="pa-pad" style="padding:26px 28px 18px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" style="padding-right:12px;">
                    <img src="${MONOGRAM_URL}" width="44" height="44" alt="PA" style="display:block;width:44px;height:44px;border:0;">
                  </td>
                  <td valign="middle">
                    <div class="pa-brand" style="font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:20px;line-height:24px;font-style:italic;letter-spacing:1.4px;color:${COLORS.goldDeep};">${STUDIO_NAME}</div>
                    <div class="pa-muted" style="padding-top:3px;font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;letter-spacing:1.6px;text-transform:uppercase;color:${COLORS.muted};">McAllen, Texas</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="pa-pad" style="padding:8px 28px 6px 28px;">
              <div class="pa-kicker" style="font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:${COLORS.goldDeep};">New inquiry</div>
              ${summaryBits}
            </td>
          </tr>
          ${actions ? `<tr><td class="pa-pad" style="padding:20px 28px 8px 28px;">${actions}</td></tr>` : ""}
          <tr>
            <td class="pa-pad" style="padding:18px 28px 8px 28px;">
              <div class="pa-kicker" style="font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;letter-spacing:1.8px;text-transform:uppercase;color:${COLORS.goldDeep};">Details</div>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:6px;">
                ${rows}
              </table>
            </td>
          </tr>
          ${messageBlock}
          ${calendarBlock}
          <tr>
            <td class="pa-pad pa-footer" style="padding:28px;font-family:'Montserrat',Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:${COLORS.muted};">
              Submitted ${escapeHtml(submittedLabel)}<br>
              <a href="${STUDIO_URL}" style="color:${COLORS.goldDeep};text-decoration:none;">pictorialalchemy.com</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildOwnerInquiryEmail(fields, submittedAt = new Date()) {
  const html = buildOwnerInquiryHtml(fields, submittedAt);
  const text = buildOwnerInquiryText(fields, submittedAt);
  const ics = buildInquiryIcs(fields, submittedAt);
  const attachments = ics
    ? [
        {
          filename: icsFilename(fields),
          content: utf8ToBase64(ics),
          content_type: 'text/calendar; charset="UTF-8"; method=PUBLISH',
        },
      ]
    : [];

  return { html, text, attachments, ics };
}
