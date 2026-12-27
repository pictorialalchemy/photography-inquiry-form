// ==============================================================
// FILE: functions/api/submit.js
// Sends inquiry form submissions via Resend.
// Emails owner at Novalex1016@icloud.com and confirms to client.
// CORS enabled for all origins (proxied via Cloudflare Worker)
// ==============================================================

import { handleApi } from '../../shared/api.js';

export async function onRequest(context) {
  return handleApi(context.request, context.env, context);
}
