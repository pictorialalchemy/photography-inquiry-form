// Shared inquiry handler for Pages Functions and the Worker.
// Field names must stay: session, desireddate, name, phone, email, message.

import { calendarHoldUrl, calendarSigningSecret } from "./inquiry-calendar.js";
import { buildOwnerInquiryEmail } from "./inquiry-email.js";

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const OWNER_EMAIL = 'Novalex1016@icloud.com';
const FROM_EMAIL = 'Pictorial Alchemy <inquiries@pictorialalchemy.com>';

export function inquiryOptionsResponse() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function handleInquiry(request, env, waitUntil) {
  try {
    const contentType = request.headers.get('Content-Type') || '';
    let session = '', desireddate = '', name = '', phone = '', email = '', message = '';

    if (contentType.includes('application/json')) {
      const json = await request.json();
      session     = json.session     || '';
      desireddate = json.desireddate || '';
      name        = json.name        || '';
      phone       = json.phone       || '';
      email       = json.email       || '';
      message     = json.message     || '';
    } else {
      const formData = await request.formData();
      session     = formData.get('session')     || '';
      desireddate = formData.get('desireddate') || '';
      name        = formData.get('name')        || '';
      phone       = formData.get('phone')       || '';
      email       = formData.get('email')       || '';
      message     = formData.get('message')     || '';
    }

    if (!name || !email || !phone || !session) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields.' }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
      );
    }

    const RESEND_API_KEY = env.RESEND_API_KEY;
    const submittedAt = new Date();
    const fields = { session, desireddate, name, phone, email, message };
    const calendarUrl = await calendarHoldUrl(
      new URL(request.url).origin,
      calendarSigningSecret(env),
      fields
    );
    const ownerEmail = buildOwnerInquiryEmail(fields, submittedAt, calendarUrl);

    const sendEmail = async (payload) => {
      return fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: FROM_EMAIL,
          ...payload,
        }),
      });
    };

    const ownerPayload = {
      to: [OWNER_EMAIL],
      reply_to: email,
      subject: `New Inquiry - ${session} - ${name}`,
      text: ownerEmail.text,
      html: ownerEmail.html,
    };
    if (ownerEmail.attachments.length) {
      ownerPayload.attachments = ownerEmail.attachments;
    }

    await sendEmail(ownerPayload);

    const confirmation = sendEmail({
      to: [email],
      subject: 'Your inquiry has been received - Pictorial Alchemy',
      text: `Hi ${name},\n\nThank you for reaching out! I received your inquiry for a ${session} session on ${desireddate} and will be in touch within 48 hours.\n\nLooking forward to connecting,\nPictorial Alchemy\npictorialalchemy.com`,
    });

    if (typeof waitUntil === 'function') {
      waitUntil(confirmation);
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: 'Server error. Please try again.' }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }
}
