import { handleAuthGet, handleAuthPost } from "./admin-auth.js";
import {
  handleAdminContentGet,
  handleAdminContentPost,
  handleAdminContentPut,
  handlePublicContent,
} from "./admin-content.js";
import { handleManifestPut, handlePhotoDelete, handleUpload } from "./admin-media.js";
import { handleCalendarHold } from "./inquiry-calendar.js";
import { handleInquiry, inquiryOptionsResponse } from "./inquiry.js";
import { json, methodNotAllowed } from "./http.js";
import { readManifest, serveMedia } from "./portfolio.js";

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path.startsWith("/api/admin/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("Origin");
    const fetchSite = request.headers.get("Sec-Fetch-Site");
    if ((origin && origin !== url.origin) || (!origin && fetchSite && fetchSite !== "same-origin" && fetchSite !== "none")) {
      return json({ error: "Cross-site request blocked." }, 403);
    }
  }

  if (path === "/api/submit") {
    if (request.method === "OPTIONS") return inquiryOptionsResponse(request);
    if (request.method === "POST") {
      const waitUntil = ctx && typeof ctx.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined;
      return handleInquiry(request, env, waitUntil);
    }
    return methodNotAllowed("POST, OPTIONS");
  }

  if (path === "/api/calendar") {
    return handleCalendarHold(request, env);
  }

  if (path === "/api/portfolio") {
    if (request.method !== "GET") return methodNotAllowed("GET");
    const { manifest } = await readManifest(env);
    return json(manifest);
  }

  if (path === "/api/content") {
    if (request.method !== "GET") return methodNotAllowed("GET");
    return handlePublicContent(env);
  }

  if (path.startsWith("/api/media/")) {
    if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
    const response = await serveMedia(request, env);
    if (request.method === "HEAD") {
      return new Response(null, { status: response.status, headers: response.headers });
    }
    return response;
  }

  if (path === "/api/admin/auth") {
    if (request.method === "GET") return handleAuthGet(request, env);
    if (request.method === "POST") return handleAuthPost(request, env);
    return methodNotAllowed("GET, POST");
  }

  if (path === "/api/admin/upload") {
    if (request.method !== "POST") return methodNotAllowed("POST");
    return handleUpload(request, env);
  }

  if (path === "/api/admin/manifest") {
    if (request.method !== "PUT") return methodNotAllowed("PUT");
    return handleManifestPut(request, env);
  }

  if (path === "/api/admin/photo") {
    if (request.method !== "DELETE") return methodNotAllowed("DELETE");
    return handlePhotoDelete(request, env);
  }

  if (path === "/api/admin/content") {
    if (request.method === "GET") return handleAdminContentGet(request, env);
    if (request.method === "PUT") return handleAdminContentPut(request, env);
    if (request.method === "POST") return handleAdminContentPost(request, env);
    return methodNotAllowed("GET, PUT, POST");
  }

  return null;
}
