// Rate limits stored in the existing private R2 bucket.
// /api/media only serves photos/, so these objects are not public.
const encoder = new TextEncoder();

export async function limitKey(env, scope, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.ADMIN_SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(scope + ":" + value));
  const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  return scope + "/" + hex;
}

export function limitNamespace(request) {
  const host = new URL(request.url).hostname;
  return host === "pictorialalchemy.com" || host === "www.pictorialalchemy.com"
    ? "_rate-limits/production/"
    : "_rate-limits/other/";
}

// Returns { ok: true } or { ok: false, retryAfter }.
export async function consumeLimit(env, request, id, max, windowSeconds) {
  const bucket = env.MEDIA_BUCKET;
  if (!bucket || !env.ADMIN_SESSION_SECRET) throw new Error("Rate limiting is not configured.");
  const key = limitNamespace(request) + id;

  for (let i = 0; i < 3; i++) {
    const now = Date.now();
    const object = await bucket.get(key);
    let state = null;
    if (object) {
      try {
        state = JSON.parse(await object.text());
      } catch {
        state = null;
      }
    }
    if (!state || typeof state !== "object" || !Number.isFinite(state.resetAt) || state.resetAt <= now) {
      state = { count: 0, resetAt: now + windowSeconds * 1000 };
    }
    state.count = Number(state.count) || 0;
    const retryAfter = Math.max(1, Math.ceil((state.resetAt - now) / 1000));
    if (state.count >= max) return { ok: false, retryAfter };

    state.count += 1;
    const saved = await bucket.put(key, JSON.stringify(state), {
      onlyIf: object
        ? { etagMatches: object.etag }
        : new Headers({ "If-None-Match": "*" }),
      httpMetadata: { contentType: "application/json; charset=utf-8" },
    });
    if (saved) return { ok: true };
  }
  return { ok: false, retryAfter: 2 };
}

export function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}
