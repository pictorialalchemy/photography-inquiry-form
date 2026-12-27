// Worker entry used by Cloudflare Workers Builds.
// Pages continues to serve the same site from public/ + functions/.

import { handleApi } from "../shared/api.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      const response = await handleApi(request, env, ctx);
      if (response) return response;
      return new Response("Not Found", { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
};
