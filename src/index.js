// Worker entry used by Cloudflare Workers Builds.
// Pages continues to serve the same site from public/ + functions/.

import { handleApi } from "../shared/api.js";
import { withApiSecurityHeaders } from "../shared/security-headers.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      const response = withApiSecurityHeaders(request, await handleApi(request, env, ctx));
      if (response) return response;
      return withApiSecurityHeaders(request, new Response("Not Found", { status: 404 }));
    }

    return env.ASSETS.fetch(request);
  },
};
