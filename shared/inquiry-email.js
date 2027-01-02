// Branded inquiry emails for Pictorial Alchemy.
// Table layout and inline styles keep the messages readable in Apple Mail,
// Gmail, and dark mode. Visitor-supplied values are escaped before HTML.

const SITE_URL = "https://pictorialalchemy.com";
const PORTFOLIO_URL = "https://pictorialalchemy.com/portfolio";
const INSTAGRAM_URL = "https://www.instagram.com/pictorial.alchemist";
const INSTAGRAM_HANDLE = "@pictorial.alchemist";
const STUDIO_PHONE_DISPLAY = "(956) 534-6057";
const STUDIO_PHONE_TEL = "+19565346057";
const LOGO_URL = "https://pictorialalchemy.com/apple-touch-icon.png";

const COLOR = {
  bg: "#0d0d0d",
  card: "#111111",
  well: "#1a1a1a",
  gold: "#d4a853",
  goldSoft: "#e0b86a",
  cream: "#efe6d8",
  heading: "#f0e8dc",
  body: "#c0b4a4",
  muted: "#7a6e62",
  line: "#3a3228",
  ink: "#0d0d0d",
};

const FONT_SERIF = "Georgia, 'Times New Roman', Times, serif";
const FONT_SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatInquiryDate(value) {
  const raw = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const year = Number(raw.slice(0, 4));
  const month = Number(raw.slice(5, 7));
  const day = Number(raw.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return raw;
  return MONTHS[month - 1] + " " + day + ", " + year;
}

export function phoneTelHref(phone) {
  const raw = String(phone ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (raw.startsWith("+")) return "+" + digits;
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return digits;
}

function mailtoHref(email, subject) {
  const address = encodeURIComponent(String(email ?? "").trim()).replace(/%40/g, "@");
  if (!subject) return "mailto:" + address;
  return "mailto:" + address + "?subject=" + encodeURIComponent(subject);
}

function nl2br(escaped) {
  return escaped.replace(/\r\n|\r|\n/g, "<br>");
}

function firstName(name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return "";
  return trimmed.split(/\s+/)[0];
}

function button(href, label, { fill = true } = {}) {
  const bg = fill ? COLOR.gold : COLOR.card;
  const color = fill ? COLOR.ink : COLOR.gold;
  const border = fill ? COLOR.gold : COLOR.gold;
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">' +
      "<tr>" +
        '<td align="center" bgcolor="' + bg + '" style="background-color:' + bg + ";border:1px solid " + border + ';border-radius:2px;">' +
          '<a href="' + escapeHtml(href) + '" style="display:inline-block;padding:13px 22px;font-family:' + FONT_SANS + ";font-size:11px;font-weight:600;letter-spacing:2.4px;text-transform:uppercase;text-decoration:none;color:" + color + ';">' +
            escapeHtml(label) +
          "</a>" +
        "</td>" +
      "</tr>" +
    "</table>"
  );
}

function detailRow(label, valueHtml) {
  return (
    "<tr>" +
      '<td style="padding:12px 0;border-bottom:1px solid ' + COLOR.line + ';">' +
        '<div style="font-family:' + FONT_SANS + ";font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:" + COLOR.muted + ';padding-bottom:4px;">' +
          escapeHtml(label) +
        "</div>" +
        '<div class="email-cream" style="font-family:' + FONT_SANS + ";font-size:16px;line-height:1.5;color:" + COLOR.cream + ';">' +
          valueHtml +
        "</div>" +
      "</td>" +
    "</tr>"
  );
}

function wrapEmail({ title, preheader, inner }) {
  return (
    "<!DOCTYPE html>" +
    '<html lang="en" xmlns="http://www.w3.org/1999/xhtml">' +
    "<head>" +
      '<meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta http-equiv="X-UA-Compatible" content="IE=edge">' +
      '<meta name="x-apple-disable-message-reformatting">' +
      '<meta name="color-scheme" content="dark light">' +
      '<meta name="supported-color-schemes" content="dark light">' +
      "<title>" + escapeHtml(title) + "</title>" +
      "<!--[if mso]><style>table,td{font-family:Georgia,serif !important;}</style><![endif]-->" +
      "<style>" +
        ":root{color-scheme:dark light;supported-color-schemes:dark light;}" +
        "html,body{margin:0!important;padding:0!important;width:100%!important;background-color:" + COLOR.bg + "!important;}" +
        "img{border:0;outline:none;text-decoration:none;}" +
        "a{color:" + COLOR.gold + ";}" +
        "@media only screen and (max-width:620px){" +
          ".email-wrap{width:100%!important;}" +
          ".email-pad{padding-left:22px!important;padding-right:22px!important;}" +
          ".btn-gap{display:block!important;width:100%!important;height:10px!important;}" +
        "}" +
        "@media (prefers-color-scheme:dark){" +
          "html,body,.email-bg{background-color:" + COLOR.bg + "!important;}" +
          ".email-card{background-color:" + COLOR.card + "!important;}" +
          ".email-heading{color:" + COLOR.heading + "!important;}" +
          ".email-body{color:" + COLOR.body + "!important;}" +
          ".email-cream{color:" + COLOR.cream + "!important;}" +
          ".email-gold{color:" + COLOR.gold + "!important;}" +
        "}" +
        "[data-ogsc] .email-heading,[data-ogsc] .email-cream{color:" + COLOR.cream + "!important;}" +
        "[data-ogsc] .email-body{color:" + COLOR.body + "!important;}" +
        "[data-ogsb] .email-bg,[data-ogsb] body{background-color:" + COLOR.bg + "!important;}" +
        "[data-ogsb] .email-card{background-color:" + COLOR.card + "!important;}" +
      "</style>" +
    "</head>" +
    '<body class="email-bg" bgcolor="' + COLOR.bg + '" style="margin:0;padding:0;background-color:' + COLOR.bg + ";color:" + COLOR.cream + ';">' +
      '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">' + escapeHtml(preheader) + "</div>" +
      '<table role="presentation" class="email-bg" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="' + COLOR.bg + '" style="width:100%;background-color:' + COLOR.bg + ';">' +
        "<tr>" +
          '<td align="center" style="padding:28px 12px;">' +
            '<table role="presentation" class="email-wrap email-card" cellpadding="0" cellspacing="0" border="0" width="600" bgcolor="' + COLOR.card + '" style="width:600px;max-width:600px;background-color:' + COLOR.card + ";border:1px solid " + COLOR.line + ';">' +
              inner +
            "</table>" +
          "</td>" +
        "</tr>" +
      "</table>" +
    "</body>" +
    "</html>"
  );
}

function headerBlock(eyebrow) {
  return (
    "<tr>" +
      '<td class="email-pad" align="center" style="padding:36px 40px 8px;">' +
        '<a href="' + SITE_URL + '" style="text-decoration:none;">' +
          '<img src="' + LOGO_URL + '" width="72" height="72" alt="Pictorial Alchemy" style="display:block;margin:0 auto;width:72px;height:72px;border:0;">' +
        "</a>" +
        '<div class="email-gold" style="padding-top:16px;font-family:' + FONT_SERIF + ";font-size:18px;font-style:italic;letter-spacing:2px;color:" + COLOR.gold + ';">Pictorial Alchemy</div>' +
        '<div style="padding-top:8px;font-family:' + FONT_SANS + ";font-size:10px;letter-spacing:3px;text-transform:uppercase;color:" + COLOR.muted + ';">' + escapeHtml(eyebrow) + "</div>" +
        '<div style="width:72px;height:1px;margin:22px auto 0;background-color:' + COLOR.gold + ';line-height:1px;font-size:1px;">&nbsp;</div>' +
      "</td>" +
    "</tr>"
  );
}

function footerBlock() {
  return (
    "<tr>" +
      '<td class="email-pad" align="center" style="padding:8px 40px 36px;">' +
        '<div style="width:72px;height:1px;margin:0 auto 20px;background-color:' + COLOR.line + ';line-height:1px;font-size:1px;">&nbsp;</div>' +
        '<div class="email-gold" style="font-family:' + FONT_SERIF + ";font-size:15px;font-style:italic;color:" + COLOR.gold + ';">Pictorial Alchemy</div>' +
        '<div style="padding-top:8px;font-family:' + FONT_SANS + ";font-size:11px;letter-spacing:1.4px;color:" + COLOR.muted + ';">South Texas and Beyond</div>' +
        '<div style="padding-top:10px;font-family:' + FONT_SANS + ';font-size:12px;line-height:1.7;">' +
          '<a href="' + SITE_URL + '" class="email-gold" style="color:' + COLOR.gold + ';text-decoration:none;">pictorialalchemy.com</a>' +
          '<span style="color:' + COLOR.muted + ';"> · </span>' +
          '<a href="tel:' + STUDIO_PHONE_TEL + '" class="email-gold" style="color:' + COLOR.gold + ';text-decoration:none;">' + STUDIO_PHONE_DISPLAY + "</a>" +
        "</div>" +
      "</td>" +
    "</tr>"
  );
}

export function buildOwnerNotification({ name, email, phone, session, desireddate, message }, calendarUrl = "") {
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone);
  const safeSession = escapeHtml(session);
  const displayDate = formatInquiryDate(desireddate);
  const safeDate = escapeHtml(displayDate);
  const trimmedMessage = String(message ?? "").trim();
  const messageHtml = trimmedMessage
    ? nl2br(escapeHtml(trimmedMessage))
    : '<span style="color:' + COLOR.muted + ';font-style:italic;">No message provided.</span>';
  const replyHref = mailtoHref(email, "Re: Your Pictorial Alchemy inquiry");
  const callHref = "tel:" + phoneTelHref(phone);
  const emailLink = '<a href="' + escapeHtml(mailtoHref(email)) + '" class="email-gold" style="color:' + COLOR.gold + ';text-decoration:none;">' + safeEmail + "</a>";
  const phoneLink = phoneTelHref(phone)
    ? '<a href="' + escapeHtml(callHref) + '" class="email-gold" style="color:' + COLOR.gold + ';text-decoration:none;">' + safePhone + "</a>"
    : safePhone;

  const inner =
    headerBlock("New Inquiry") +
    "<tr>" +
      '<td class="email-pad" style="padding:28px 40px 8px;">' +
        '<div class="email-heading" style="font-family:' + FONT_SERIF + ";font-size:32px;line-height:1.15;font-weight:400;color:" + COLOR.heading + ';">' + safeSession + "</div>" +
        '<div class="email-body" style="padding-top:8px;font-family:' + FONT_SERIF + ";font-size:18px;font-style:italic;color:" + COLOR.body + ';">' + safeDate + "</div>" +
      "</td>" +
    "</tr>" +
    "<tr>" +
      '<td class="email-pad" style="padding:18px 40px 8px;">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">' +
          detailRow("Name", safeName) +
          detailRow("Email", emailLink) +
          detailRow("Phone", phoneLink) +
          detailRow("Session", safeSession) +
          detailRow("Date", safeDate) +
        "</table>" +
      "</td>" +
    "</tr>" +
    "<tr>" +
      '<td class="email-pad" style="padding:22px 40px 8px;">' +
        '<div style="font-family:' + FONT_SANS + ";font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:" + COLOR.muted + ';padding-bottom:10px;">Message</div>' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="' + COLOR.well + '" style="width:100%;background-color:' + COLOR.well + ";border:1px solid " + COLOR.line + ';">' +
          "<tr>" +
            '<td class="email-cream" style="padding:16px 18px;font-family:' + FONT_SANS + ";font-size:15px;line-height:1.7;color:" + COLOR.cream + ';">' + messageHtml + "</td>" +
          "</tr>" +
        "</table>" +
      "</td>" +
    "</tr>" +
    "<tr>" +
      '<td class="email-pad" style="padding:26px 40px 12px;">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">' +
          "<tr>" +
            '<td valign="middle">' + button(replyHref, "Reply") + "</td>" +
            '<td class="btn-gap" width="12" style="width:12px;font-size:1px;line-height:1px;">&nbsp;</td>' +
            '<td valign="middle">' + button(callHref, "Call", { fill: false }) + "</td>" +
          "</tr>" +
        "</table>" +
      "</td>" +
    "</tr>" +
    (calendarUrl
      ? "<tr>" +
          '<td class="email-pad" style="padding:18px 40px 8px;">' +
            '<div style="font-family:' + FONT_SANS + ";font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:" + COLOR.muted + ';padding-bottom:10px;">Calendar</div>' +
            '<div class="email-body" style="padding-bottom:14px;font-family:' + FONT_SANS + ";font-size:14px;line-height:1.7;color:" + COLOR.body + ';">Tap to add this all-day hold to your calendar.</div>' +
            button(calendarUrl, "Add to Calendar") +
          "</td>" +
        "</tr>"
      : "") +
    footerBlock();

  const html = wrapEmail({
    title: "New Inquiry - " + session + " - " + name,
    preheader: name + " sent a " + session + " inquiry for " + displayDate + ".",
    inner,
  });

  const text =
    "New inquiry from pictorialalchemy.com\n\n" +
    "Name: " + name + "\n" +
    "Email: " + email + "\n" +
    "Phone: " + phone + "\n" +
    "Session Type: " + session + "\n" +
    "Desired Date: " + desireddate + "\n\n" +
    "Message:\n" + (trimmedMessage || "(No message provided.)") + "\n\n" +
    "Reply: " + email + "\n" +
    "Call: " + phone + "\n" +
    (calendarUrl ? "Add to Calendar: " + calendarUrl + "\n" : "") +
    "\nSouth Texas and Beyond";

  return { html, text };
}

export function buildVisitorConfirmation({ name, session, desireddate }) {
  const greetingName = firstName(name);
  const safeGreeting = greetingName ? escapeHtml(greetingName) : "";
  const safeSession = escapeHtml(session);
  const displayDate = formatInquiryDate(desireddate);
  const safeDate = escapeHtml(displayDate);
  const hello = safeGreeting ? "Hi " + safeGreeting + "," : "Hello,";

  const inner =
    headerBlock("Inquiry Received") +
    "<tr>" +
      '<td class="email-pad" style="padding:28px 40px 8px;">' +
        '<div class="email-heading" style="font-family:' + FONT_SERIF + ";font-size:32px;line-height:1.15;font-weight:400;color:" + COLOR.heading + ';">Thank you for reaching out</div>' +
        '<div class="email-body" style="padding-top:18px;font-family:' + FONT_SANS + ";font-size:15px;line-height:1.8;color:" + COLOR.body + ';">' +
          hello + "<br><br>" +
          "I received your inquiry for a " + safeSession + " session on " + safeDate + " and will be in touch within 48 hours." +
        "</div>" +
        '<div class="email-body" style="padding-top:16px;font-family:' + FONT_SERIF + ";font-size:18px;font-style:italic;line-height:1.6;color:" + COLOR.body + ';">Looking forward to connecting.</div>' +
      "</td>" +
    "</tr>" +
    "<tr>" +
      '<td class="email-pad" style="padding:22px 40px 8px;">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="' + COLOR.well + '" style="width:100%;background-color:' + COLOR.well + ";border:1px solid " + COLOR.line + ';">' +
          "<tr>" +
            '<td style="padding:18px 20px;">' +
              '<div style="font-family:' + FONT_SANS + ";font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:" + COLOR.muted + ';padding-bottom:10px;">Your inquiry</div>' +
              '<div class="email-cream" style="font-family:' + FONT_SERIF + ";font-size:22px;color:" + COLOR.cream + ';">' + safeSession + "</div>" +
              '<div class="email-body" style="padding-top:4px;font-family:' + FONT_SANS + ";font-size:14px;color:" + COLOR.body + ';">' + safeDate + "</div>" +
            "</td>" +
          "</tr>" +
        "</table>" +
      "</td>" +
    "</tr>" +
    "<tr>" +
      '<td class="email-pad" style="padding:26px 40px 8px;">' +
        button(PORTFOLIO_URL, "View the portfolio") +
      "</td>" +
    "</tr>" +
    "<tr>" +
      '<td class="email-pad" style="padding:18px 40px 8px;">' +
        '<div class="email-body" style="font-family:' + FONT_SANS + ";font-size:14px;line-height:1.9;color:" + COLOR.body + ';">' +
          'See recent work on <a href="' + INSTAGRAM_URL + '" class="email-gold" style="color:' + COLOR.gold + ';text-decoration:none;">Instagram ' + INSTAGRAM_HANDLE + "</a>" +
          '<br>Call the studio at <a href="tel:' + STUDIO_PHONE_TEL + '" class="email-gold" style="color:' + COLOR.gold + ';text-decoration:none;">' + STUDIO_PHONE_DISPLAY + "</a>" +
        "</div>" +
      "</td>" +
    "</tr>" +
    footerBlock();

  const html = wrapEmail({
    title: "Your inquiry has been received - Pictorial Alchemy",
    preheader: "I received your " + session + " inquiry and will be in touch within 48 hours.",
    inner,
  });

  const greetingLine = greetingName ? "Hi " + greetingName + "," : "Hello,";
  const text =
    greetingLine + "\n\n" +
    "Thank you for reaching out!\n\n" +
    "I received your inquiry for a " + session + " session on " + displayDate +
    " and will be in touch within 48 hours.\n\n" +
    "Looking forward to connecting,\n" +
    "Pictorial Alchemy\n" +
    "pictorialalchemy.com\n\n" +
    "Portfolio: " + PORTFOLIO_URL + "\n" +
    "Instagram: " + INSTAGRAM_HANDLE + "\n" +
    INSTAGRAM_URL + "\n" +
    "Phone: " + STUDIO_PHONE_DISPLAY + "\n" +
    "South Texas and Beyond";

  return { html, text };
}
