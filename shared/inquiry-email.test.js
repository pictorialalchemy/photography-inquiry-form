import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calendarHoldUrl,
  handleCalendarHold,
  signCalendarPayload,
} from "./inquiry-calendar.js";
import {
  buildInquiryIcs,
  buildOwnerInquiryEmail,
  buildOwnerInquiryHtml,
  buildOwnerInquiryText,
  encodeMailto,
  encodeSms,
  encodeTel,
  escapeHtml,
  escapeIcsText,
  foldIcsLine,
  parseDesiredDate,
  phoneDialValue,
} from "./inquiry-email.js";

const sample = {
  session: "Wedding",
  desireddate: "2027-06-12",
  name: "Maya Chen",
  phone: "(956) 555-0148",
  email: "maya.chen@example.com",
  message: "We are planning a garden ceremony in McAllen.\n\nCould we include video coverage for the vows and first dance?",
};

const submittedAt = new Date("2026-12-31T23:12:00.000Z");
const secret = "test-calendar-secret";

describe("escapeHtml", () => {
  it("escapes markup in user input", () => {
    assert.equal(
      escapeHtml(`<script>alert("x")</script>`),
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
  });
});

describe("desired dates", () => {
  it("accepts real calendar dates only", () => {
    assert.equal(parseDesiredDate("2027-06-12").ymd, "20270612");
    assert.equal(parseDesiredDate("2027-02-29"), null);
    assert.equal(parseDesiredDate("June 12"), null);
    assert.equal(parseDesiredDate(""), null);
  });
});

describe("contact links", () => {
  it("encodes mailto, tel, and sms values", () => {
    assert.equal(
      encodeMailto("maya.chen@example.com", "Re: Wedding inquiry from Maya Chen"),
      "mailto:maya.chen@example.com?subject=Re%3A%20Wedding%20inquiry%20from%20Maya%20Chen"
    );
    assert.equal(phoneDialValue("(956) 555-0148"), "+19565550148");
    assert.equal(encodeTel("(956) 555-0148"), "tel:+19565550148");
    assert.equal(encodeSms("(956) 555-0148"), "sms:+19565550148");
  });
});

describe("owner html", () => {
  it("renders summary, actions, and escaped sample content", async () => {
    const calendarUrl = await calendarHoldUrl("https://pictorialalchemy.com", secret, sample);
    const html = buildOwnerInquiryHtml(sample, submittedAt, calendarUrl);
    assert.match(html, /Pictorial Alchemy/);
    assert.match(html, /https:\/\/pictorialalchemy.com\/apple-touch-icon.png/);
    assert.match(html, /Wedding/);
    assert.match(html, /Maya Chen/);
    assert.match(html, /Saturday, June 12, 2027/);
    assert.match(html, /Reply by email/);
    assert.match(html, /Call/);
    assert.match(html, />\s*Text\s*</);
    assert.match(html, /Add to Calendar/);
    assert.match(html, /Tap to add this all-day hold to your calendar/);
    assert.match(html, /\/api\/calendar\?/);
    assert.match(html, /garden ceremony in McAllen\.<br><br>Could we include video coverage/);
    assert.match(html, /America\/Chicago|CST|CDT/);
    assert.doesNotMatch(html, /Google/);
    assert.doesNotMatch(html, /—/);
    assert.doesNotMatch(html, /Film/);
  });

  it("escapes injected html and keeps line breaks", () => {
    const html = buildOwnerInquiryHtml({
      ...sample,
      name: `<img src=x onerror=alert(1)>`,
      message: `Hello\n<script>alert(1)</script>`,
      email: `maya@example.com" onclick="alert(1)`,
    }, submittedAt);
    assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(html, /Hello<br>&lt;script&gt;/);
    assert.match(html, /maya@example.com&quot; onclick=&quot;alert\(1\)/);
  });

  it("hides empty optional rows, phone actions, and calendar tools", () => {
    const html = buildOwnerInquiryHtml({
      session: "Portrait",
      desireddate: "",
      name: "Jordan Hale",
      phone: "",
      email: "jordan@example.com",
      message: "",
    }, submittedAt);
    assert.match(html, /Jordan Hale/);
    assert.doesNotMatch(html, /Desired date/);
    assert.doesNotMatch(html, />\s*Call\s*</);
    assert.doesNotMatch(html, />\s*Text\s*</);
    assert.doesNotMatch(html, /Message/);
    assert.doesNotMatch(html, /Add to Calendar/);
  });
});

describe("plain text", () => {
  it("includes the submitted fields and action links", async () => {
    const calendarUrl = await calendarHoldUrl("https://pictorialalchemy.com", secret, sample);
    const text = buildOwnerInquiryText(sample, submittedAt, calendarUrl);
    assert.match(text, /Name: Maya Chen/);
    assert.match(text, /Email: maya.chen@example.com/);
    assert.match(text, /Phone: \(956\) 555-0148/);
    assert.match(text, /Session Type: Wedding/);
    assert.match(text, /Desired Date: 2027-06-12/);
    assert.match(text, /video coverage/);
    assert.match(text, /mailto:maya.chen@example.com/);
    assert.match(text, /tel:\+19565550148/);
    assert.match(text, /sms:\+19565550148/);
    assert.match(text, /Add to Calendar: https:\/\/pictorialalchemy.com\/api\/calendar\?/);
    assert.doesNotMatch(text, /Google/);
    assert.doesNotMatch(text, /—/);
  });
});

describe("calendar hold", () => {
  it("builds a folded all-day ics with escaped details", () => {
    const ics = buildInquiryIcs({
      ...sample,
      name: "Maya; Chen, Jr.",
      message: "Line one\nLine two, with a comma",
    }, submittedAt);

    assert.match(ics, /BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /METHOD:PUBLISH/);
    assert.match(ics, /TZID:America\/Chicago/);
    assert.match(ics, /DTSTART;VALUE=DATE:20270612/);
    assert.match(ics, /DTEND;VALUE=DATE:20270613/);
    assert.match(ics, /SUMMARY:Hold: Wedding - Maya\\; Chen\\, Jr\./);
    const unfolded = ics.replace(/\r\n[ \t]/g, "");
    assert.match(unfolded, /Line one\\nLine two\\, with a comma/);
    assert.match(ics, /STATUS:TENTATIVE/);
    assert.ok(ics.endsWith("\r\n"));

    for (const line of ics.split("\r\n")) {
      assert.ok(new TextEncoder().encode(line).length <= 75, line);
    }
  });

  it("omits calendar output when the date is missing or invalid", async () => {
    assert.equal(buildInquiryIcs({ ...sample, desireddate: "" }, submittedAt), "");
    assert.equal(await calendarHoldUrl("https://pictorialalchemy.com", secret, { ...sample, desireddate: "soon" }), "");
    const email = buildOwnerInquiryEmail({ ...sample, desireddate: "not-a-date" }, submittedAt);
    assert.equal(email.attachments.length, 0);
    assert.doesNotMatch(email.html, /Add to Calendar/);
  });

  it("attaches a base64 ics for a valid date", async () => {
    const calendarUrl = await calendarHoldUrl("https://pictorialalchemy.com", secret, sample);
    const email = buildOwnerInquiryEmail(sample, submittedAt, calendarUrl);
    assert.equal(email.attachments.length, 1);
    assert.equal(email.attachments[0].filename, "hold-wedding-maya-chen-2027-06-12.ics");
    const decoded = Buffer.from(email.attachments[0].content, "base64").toString("utf8");
    assert.equal(decoded, email.ics);
    assert.match(email.html, /Add to Calendar/);
    assert.match(email.html, /sig=/);
  });
});

describe("signed calendar endpoint", () => {
  it("returns an inline ics for a valid signature", async () => {
    const url = await calendarHoldUrl("https://pictorialalchemy.com", secret, sample);
    const response = await handleCalendarHold(new Request(url), { ADMIN_SESSION_SECRET: secret });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "text/calendar; charset=utf-8");
    assert.match(response.headers.get("Content-Disposition"), /^inline; filename="hold-wedding-maya-chen-2027-06-12\.ics"$/);
    const ics = await response.text();
    assert.match(ics, /BEGIN:VCALENDAR/);
    assert.match(ics, /DTSTART;VALUE=DATE:20270612/);
    assert.match(ics, /SUMMARY:Hold: Wedding - Maya Chen/);
    assert.match(ics, /maya.chen@example.com/);
  });

  it("rejects tampered params and missing signatures", async () => {
    const url = new URL(await calendarHoldUrl("https://pictorialalchemy.com", secret, sample));
    url.searchParams.set("name", "Someone Else");
    const tampered = await handleCalendarHold(new Request(url), { ADMIN_SESSION_SECRET: secret });
    assert.equal(tampered.status, 403);

    const unsigned = await handleCalendarHold(
      new Request("https://pictorialalchemy.com/api/calendar?date=2027-06-12&name=Maya%20Chen"),
      { ADMIN_SESSION_SECRET: secret }
    );
    assert.equal(unsigned.status, 403);
  });

  it("signs a compact payload", async () => {
    const signature = await signCalendarPayload(secret, sample);
    assert.match(signature, /^[A-Za-z0-9_-]+$/);
  });
});

describe("ics helpers", () => {
  it("escapes and folds long unicode lines", () => {
    assert.equal(escapeIcsText("A; B, C\\D\nE"), "A\\; B\\, C\\\\D\\nE");
    const folded = foldIcsLine(`DESCRIPTION:${"Wedding inquiry ".repeat(12)}`);
    for (const line of folded.split("\r\n")) {
      assert.ok(new TextEncoder().encode(line).length <= 75);
    }
    assert.match(folded, /\r\n /);
  });
});
