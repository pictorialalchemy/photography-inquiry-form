// ==============================================================
// FILE: functions/api/submit.js
// Sends inquiry form submissions via Resend.
// Emails owner at Novalex1016@icloud.com and confirms to client.
// CORS enabled for all origins (proxied via Cloudflare Worker)
// ==============================================================

import { handleInquiry, inquiryOptionsResponse } from '../../shared/inquiry.js';

export async function onRequestOptions() {
  return inquiryOptionsResponse();
}

export async function onRequestPost(context) {
  return handleInquiry(context.request, context.env, context.waitUntil.bind(context));
}
