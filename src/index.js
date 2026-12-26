// Worker entry used by Cloudflare Workers Builds.
// Pages continues to serve the same site from public/ + functions/.

import { handleInquiry, inquiryOptionsResponse } from '../shared/inquiry.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/submit') {
      if (request.method === 'OPTIONS') {
        return inquiryOptionsResponse();
      }
      if (request.method === 'POST') {
        return handleInquiry(request, env, ctx.waitUntil.bind(ctx));
      }
      return new Response('Method Not Allowed', { status: 405 });
    }

    return env.ASSETS.fetch(request);
  },
};
