import { DEFAULT_MANIFEST, DEFAULT_PORTFOLIO_COVER } from "./default-manifest.js";
import { json } from "./http.js";

const MANIFEST_KEY = "manifest.json";
const MAX_PHOTOS = 400;
const MAX_CATEGORIES = 24;
const ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/;
const CATEGORY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STATIC_SRC_RE = /^\/assets\/images\/portfolio\/[a-z0-9/_-]+\.webp$/i;
const MEDIA_SRC_RE = /^\/api\/media\/photos\/[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png|gif)$/i;
const R2_KEY_RE = /^photos\/[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png|gif)$/i;

export function cloneDefaultManifest() {
  return JSON.parse(JSON.stringify(DEFAULT_MANIFEST));
}

export function cloneDefaultPortfolioCover() {
  return JSON.parse(JSON.stringify(DEFAULT_PORTFOLIO_COVER));
}

export function bucketOrError(env) {
  if (!env || !env.MEDIA_BUCKET) {
    return { error: json({ error: "Photo storage is not configured." }, 503) };
  }
  return { bucket: env.MEDIA_BUCKET };
}

export async function readManifest(env) {
  const ready = bucketOrError(env);
  if (ready.error) return { manifest: cloneDefaultManifest(), seeded: true, missingBucket: true };

  const object = await ready.bucket.get(MANIFEST_KEY);
  if (!object) {
    return { manifest: cloneDefaultManifest(), seeded: true };
  }

  try {
    const parsed = JSON.parse(await object.text());
    const validated = validateManifest(parsed);
    if (!validated.ok) {
      return { manifest: cloneDefaultManifest(), seeded: true, invalid: true };
    }
    return { manifest: validated.manifest, seeded: false };
  } catch (err) {
    return { manifest: cloneDefaultManifest(), seeded: true, invalid: true };
  }
}

export async function writeManifest(env, manifest) {
  const ready = bucketOrError(env);
  if (ready.error) throw new Error("Photo storage is not configured.");
  const next = {
    ...manifest,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  await ready.bucket.put(MANIFEST_KEY, JSON.stringify(next), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });
  return next;
}

export function validateManifest(input) {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Manifest must be an object." };
  }

  const categories = Array.isArray(input.categories) ? input.categories : [];
  if (!categories.length || categories.length > MAX_CATEGORIES) {
    return { ok: false, error: "Add between 1 and 24 categories." };
  }

  const cleanCategories = [];
  for (const raw of categories) {
    const category = String(raw || "").trim().toLowerCase();
    if (!CATEGORY_RE.test(category)) {
      return { ok: false, error: "Categories must use lowercase letters, numbers, and hyphens." };
    }
    if (!cleanCategories.includes(category)) cleanCategories.push(category);
  }

  const photos = Array.isArray(input.photos) ? input.photos : null;
  if (!photos) return { ok: false, error: "Manifest photos must be an array." };
  if (photos.length > MAX_PHOTOS) return { ok: false, error: "Too many photos." };

  const seen = new Set();
  const cleanPhotos = [];
  for (const photo of photos) {
    const cleaned = validatePhoto(photo, cleanCategories);
    if (!cleaned.ok) return cleaned;
    if (seen.has(cleaned.photo.id)) {
      return { ok: false, error: "Each photo needs a unique id." };
    }
    seen.add(cleaned.photo.id);
    cleanPhotos.push(cleaned.photo);
  }

  return {
    ok: true,
    manifest: {
      version: 1,
      updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : new Date().toISOString(),
      categories: cleanCategories,
      portfolioCover: normalizePortfolioCover(input.portfolioCover),
      photos: cleanPhotos,
    },
  };
}

export function normalizePortfolioCover(input) {
  const fallback = cloneDefaultPortfolioCover();
  if (!input || typeof input !== "object") return fallback;

  const src = String(input.src || "").trim();
  if (!src || (!STATIC_SRC_RE.test(src) && !MEDIA_SRC_RE.test(src))) return fallback;

  const r2Key = input.r2Key ? String(input.r2Key).trim() : "";
  if (r2Key && !R2_KEY_RE.test(r2Key)) return fallback;
  if (MEDIA_SRC_RE.test(src) && r2Key !== src.replace("/api/media/", "")) return fallback;

  return {
    src,
    alt: clip(input.alt, 240) || fallback.alt,
    r2Key,
  };
}

function validatePhoto(photo, categories) {
  if (!photo || typeof photo !== "object") {
    return { ok: false, error: "Each photo must be an object." };
  }

  const id = String(photo.id || "").trim();
  if (!ID_RE.test(id)) return { ok: false, error: "Photo id is invalid." };

  const src = String(photo.src || "").trim();
  if (!STATIC_SRC_RE.test(src) && !MEDIA_SRC_RE.test(src)) {
    return { ok: false, error: "Photo src must be a site image or uploaded media path." };
  }

  const r2Key = photo.r2Key ? String(photo.r2Key).trim() : "";
  if (r2Key && !R2_KEY_RE.test(r2Key)) {
    return { ok: false, error: "Photo storage key is invalid." };
  }
  if (MEDIA_SRC_RE.test(src) && r2Key !== src.replace("/api/media/", "")) {
    return { ok: false, error: "Uploaded photos must keep matching src and storage key." };
  }

  const category = String(photo.category || "").trim().toLowerCase();
  if (!categories.includes(category)) {
    return { ok: false, error: "Each photo must use an existing category." };
  }

  const featured = photo.featured && typeof photo.featured === "object" ? photo.featured : {};
  return {
    ok: true,
    photo: {
      id,
      src,
      r2Key,
      title: clip(photo.title, 120) || "Photograph",
      alt: clip(photo.alt, 240) || clip(photo.title, 120) || "Photograph",
      category,
      featured: {
        home: Boolean(featured.home),
        weddings: Boolean(featured.weddings),
        creative: Boolean(featured.creative),
        creativeStrip: Boolean(featured.creativeStrip),
      },
      hidden: Boolean(photo.hidden),
    },
  };
}

function clip(value, max) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function mediaKeyFromPath(pathname) {
  const prefix = "/api/media/";
  if (!pathname.startsWith(prefix)) return null;
  let key = pathname.slice(prefix.length);
  try {
    key = decodeURIComponent(key);
  } catch (err) {
    return null;
  }
  if (!key || key.includes("..") || key.includes("\\") || key.startsWith("/") || key.includes("//")) {
    return null;
  }
  if (!R2_KEY_RE.test(key)) return null;
  return key;
}

export async function serveMedia(request, env) {
  const ready = bucketOrError(env);
  if (ready.error) return ready.error;

  const key = mediaKeyFromPath(new URL(request.url).pathname);
  if (!key) return json({ error: "Not found." }, 404);

  const object = await ready.bucket.get(key);
  if (!object) return json({ error: "Not found." }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  if (!headers.get("Content-Type")) {
    headers.set("Content-Type", contentTypeForKey(key));
  }
  return new Response(object.body, { headers });
}

export function contentTypeForKey(key) {
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".gif")) return "image/gif";
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  return "image/webp";
}

export function extensionForType(type) {
  if (type === "image/png") return "png";
  if (type === "image/gif") return "gif";
  if (type === "image/jpeg") return "jpg";
  return "webp";
}

export function sniffImageType(bytes) {
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
  return "";
}
