// Cloudflare _headers applies to static assets, not responses from Pages Functions.
export function withApiSecurityHeaders(request, response) {
  if (!response) return response;
  const result = new Response(response.body, response);
  const url = new URL(request.url);
  result.headers.set("X-Content-Type-Options", "nosniff");
  result.headers.set("X-Frame-Options", "DENY");
  result.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  result.headers.set("Strict-Transport-Security", "max-age=86400");
  if (url.pathname.replace(/\/+$/, "") === "/api/calendar") {
    result.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  } else {
    result.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; sandbox");
  }
  if (url.pathname.startsWith("/api/admin")) {
    result.headers.set("X-Robots-Tag", "noindex, nofollow");
    result.headers.set("Cache-Control", "no-store");
  }
  return result;
}
