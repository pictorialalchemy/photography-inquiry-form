import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calendarHoldUrl,
  handleCalendarHold,
  ownerCalendarAttachment,
} from "./inquiry-calendar.js";
import {
  escapeHtml,
  formatInquiryDate,
  phoneTelHref,
  buildOwnerNotification,
  buildVisitorConfirmation,
} from "./inquiry-email.js";

const sample = {
  name: "Maya Chen",
  email: "maya.chen@example.com",
  phone: "(956) 555-0148",
  session: "Wedding",
  desireddate: "2027-06-12",
  message: "Garden ceremony.\nWe would love golden hour portraits.",
};

describe("inquiry email escaping", () => {
  it("escapes HTML special characters", () => {
    assert.equal(
      escapeHtml(`<script>alert("x")</script> & 'quote'`),
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;quote&#39;"
    );
  });

  it("escapes visitor fields in the owner notification HTML", () => {
    const { html, text } = buildOwnerNotification({
      ...sample,
      name: `<img src=x onerror=alert(1)>`,
      email: `maya@example.com"><script>alert(1)</script>`,
      phone: `(956) 555-0148`,
      session: `Wedding`,
      message: `Hello <b>there</b>\nSecond line & more`,
    });

    assert.equal(html.includes("<img src=x"), false);
    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("<b>there</b>"), false);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(html, /Hello &lt;b&gt;there&lt;\/b&gt;<br>Second line &amp; more/);
    assert.match(text, /Hello <b>there<\/b>\nSecond line & more/);
  });

  it("escapes visitor fields in the confirmation HTML", () => {
    const { html } = buildVisitorConfirmation({
      name: `<script>alert(1)</script>`,
      session: "Wedding",
      desireddate: "2027-06-12",
    });
    assert.equal(html.includes("<script>"), false);
    assert.match(html, /Hi &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  });

  it("preserves message line breaks after escaping", () => {
    const { html } = buildOwnerNotification(sample);
    assert.match(html, /Garden ceremony\.<br>We would love golden hour portraits\./);
  });
});

describe("inquiry email content", () => {
  it("includes reply and tap-to-call actions for the owner", async () => {
    const calendarUrl = await calendarHoldUrl("https://pictorialalchemy.com", "session-secret", sample);
    const { html, text } = buildOwnerNotification(sample, calendarUrl);
    assert.match(html, /mailto:maya\.chen@example\.com/);
    assert.match(html, /tel:\+19565550148/);
    assert.match(html, />Reply</);
    assert.match(html, />Call</);
    assert.match(html, />Add to Calendar</);
    assert.match(html, /Tap to add this all-day hold to your calendar\./);
    assert.match(html, /\/api\/calendar\?/);
    assert.equal(html.includes("Google"), false);
    assert.equal(text.includes("Google"), false);
    assert.match(text, /Add to Calendar: https:\/\/pictorialalchemy\.com\/api\/calendar\?/);
    assert.match(html, /Maya Chen/);
    assert.match(html, /June 12, 2027/);
    assert.match(text, /Name: Maya Chen/);
    assert.match(text, /Reply: maya\.chen@example\.com/);
    assert.match(html, /South Texas and Beyond/);
    assert.match(text, /South Texas and Beyond/);
    assert.equal(html.includes("McAllen, Texas"), false);
    assert.equal(text.includes("McAllen, Texas"), false);
  });

  it("restates the session and date in the confirmation with studio links", () => {
    const { html, text } = buildVisitorConfirmation(sample);
    assert.match(html, /Wedding session on June 12, 2027/);
    assert.match(html, /within 48 hours/);
    assert.match(html, /https:\/\/pictorialalchemy\.com\/portfolio/);
    assert.match(html, /https:\/\/www\.instagram\.com\/pictorial\.alchemist/);
    assert.match(html, /@pictorial\.alchemist/);
    assert.match(html, /\(956\) 534-6057/);
    assert.match(html, /https:\/\/pictorialalchemy\.com\/apple-touch-icon\.png/);
    assert.match(text, /Thank you for reaching out!/);
    assert.match(text, /Wedding session on June 12, 2027/);
    assert.match(text, /within 48 hours/);
    assert.match(html, /South Texas and Beyond/);
    assert.match(text, /South Texas and Beyond/);
    assert.equal(html.includes("McAllen, Texas"), false);
    assert.equal(text.includes("McAllen, Texas"), false);
  });

  it("formats ISO dates and phone numbers for display", () => {
    assert.equal(formatInquiryDate("2027-06-12"), "June 12, 2027");
    assert.equal(phoneTelHref("(956) 555-0148"), "+19565550148");
  });

  it("hides the calendar section when no signed hold URL is available", () => {
    const { html, text } = buildOwnerNotification({ ...sample, desireddate: "" });
    assert.equal(html.includes("Add to Calendar"), false);
    assert.equal(html.includes("Tap to add this all-day hold"), false);
    assert.equal(text.includes("Add to Calendar"), false);
    assert.equal(ownerCalendarAttachment({ ...sample, desireddate: "soon" }), null);
  });

  it("keeps the confirmation email free of calendar actions", () => {
    const { html, text } = buildVisitorConfirmation(sample);
    assert.equal(html.includes("Add to Calendar"), false);
    assert.equal(text.includes("Add to Calendar"), false);
  });
});

describe("signed calendar holds", () => {
  it("returns an inline ics for a valid signature", async () => {
    const url = await calendarHoldUrl("https://pictorialalchemy.com", "session-secret", sample);
    const response = await handleCalendarHold(new Request(url), { ADMIN_SESSION_SECRET: "session-secret" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "text/calendar; charset=utf-8");
    assert.match(response.headers.get("Content-Disposition"), /^inline; filename="hold-wedding-maya-chen-2027-06-12\.ics"$/);
    const ics = await response.text();
    assert.match(ics, /BEGIN:VCALENDAR/);
    assert.match(ics, /DTSTART;VALUE=DATE:20270612/);
    assert.match(ics, /DTEND;VALUE=DATE:20270613/);
    assert.match(ics, /SUMMARY:Hold: Wedding - Maya Chen/);
    assert.match(ics, /maya.chen@example.com/);
    assert.equal(ics.includes("Google"), false);
  });

  it("rejects unsigned and tampered calendar links", async () => {
    const url = new URL(await calendarHoldUrl("https://pictorialalchemy.com", "session-secret", sample));
    url.searchParams.set("name", "Someone Else");
    const tampered = await handleCalendarHold(new Request(url), { ADMIN_SESSION_SECRET: "session-secret" });
    assert.equal(tampered.status, 403);

    const unsigned = await handleCalendarHold(
      new Request("https://pictorialalchemy.com/api/calendar?date=2027-06-12&name=Maya%20Chen"),
      { ADMIN_SESSION_SECRET: "session-secret" }
    );
    assert.equal(unsigned.status, 403);
  });
});
