import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { handleInquiry } from "./inquiry.js";

function jsonRequest(body) {
  return new Request("https://pictorialalchemy.com/api/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("handleInquiry", () => {
  it("rejects missing required fields", async () => {
    const response = await handleInquiry(jsonRequest({ name: "Maya" }), { RESEND_API_KEY: "test" });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Missing required fields." });
  });

  it("sends a polished owner email and the original client confirmation", async () => {
    const calls = [];
    const fetchMock = mock.method(globalThis, "fetch", async (url, options) => {
      calls.push({ url, payload: JSON.parse(options.body) });
      return new Response(JSON.stringify({ id: "email_123" }), { status: 200 });
    });

    const pending = [];
    const response = await handleInquiry(
      jsonRequest({
        session: "Wedding",
        desireddate: "2027-06-12",
        name: "Maya Chen",
        phone: "(956) 555-0148",
        email: "maya.chen@example.com",
        message: "Garden ceremony.\nVideo for the vows.",
      }),
      { RESEND_API_KEY: "test", ADMIN_SESSION_SECRET: "test-calendar-secret" },
      (promise) => pending.push(promise)
    );

    await Promise.all(pending);
    fetchMock.mock.restore();

    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);

    const owner = calls[0].payload;
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    assert.equal(owner.from, "Pictorial Alchemy <inquiries@pictorialalchemy.com>");
    assert.deepEqual(owner.to, ["Novalex1016@icloud.com"]);
    assert.equal(owner.reply_to, "maya.chen@example.com");
    assert.equal(owner.subject, "New Inquiry - Wedding - Maya Chen");
    assert.match(owner.html, /Maya Chen/);
    assert.match(owner.html, /Add to Calendar/);
    assert.match(owner.html, /\/api\/calendar\?/);
    assert.doesNotMatch(owner.html, /Google/);
    assert.match(owner.text, /Garden ceremony/);
    assert.equal(owner.attachments.length, 1);
    assert.match(owner.attachments[0].filename, /\.ics$/);

    const client = calls[1].payload;
    assert.deepEqual(client.to, ["maya.chen@example.com"]);
    assert.equal(client.subject, "Your inquiry has been received - Pictorial Alchemy");
    assert.equal(
      client.text,
      "Hi Maya Chen,\n\nThank you for reaching out! I received your inquiry for a Wedding session on 2027-06-12 and will be in touch within 48 hours.\n\nLooking forward to connecting,\nPictorial Alchemy\npictorialalchemy.com"
    );
    assert.equal(client.html, undefined);
    assert.equal(client.reply_to, undefined);
    assert.equal(client.attachments, undefined);
  });

  it("still emails the owner when optional date and message are missing", async () => {
    const calls = [];
    const fetchMock = mock.method(globalThis, "fetch", async (_url, options) => {
      calls.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ id: "email_123" }), { status: 200 });
    });

    const pending = [];
    const response = await handleInquiry(
      jsonRequest({
        session: "Portrait",
        name: "Jordan Hale",
        phone: "9565550100",
        email: "jordan@example.com",
      }),
      { RESEND_API_KEY: "test", ADMIN_SESSION_SECRET: "test-calendar-secret" },
      (promise) => pending.push(promise)
    );

    await Promise.all(pending);
    fetchMock.mock.restore();

    assert.equal(response.status, 200);
    assert.equal(calls[0].attachments, undefined);
    assert.doesNotMatch(calls[0].html, /Add to Calendar/);
    assert.equal(
      calls[1].text,
      "Hi Jordan Hale,\n\nThank you for reaching out! I received your inquiry for a Portrait session on  and will be in touch within 48 hours.\n\nLooking forward to connecting,\nPictorial Alchemy\npictorialalchemy.com"
    );
  });
});
