import { requireAdmin } from "./admin-auth.js";
import { json } from "./http.js";
import {
  bucketOrError,
  cloneDefaultPortfolioCover,
  contentTypeForKey,
  extensionForType,
  readManifest,
  sniffImageType,
  writeManifest,
} from "./portfolio.js";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/gif"]);

export async function handleUpload(request, env) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  const ready = bucketOrError(env);
  if (ready.error) return ready.error;

  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > MAX_UPLOAD_BYTES) {
    return json({ error: "Images must be 15 MB or smaller." }, 413);
  }

  let bytes;
  let declaredType = "";
  const contentType = request.headers.get("Content-Type") || "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file") || form.get("photo") || form.get("image");
      if (!file || typeof file.arrayBuffer !== "function") {
        return json({ error: "Choose an image to upload." }, 400);
      }
      declaredType = file.type || "";
      bytes = new Uint8Array(await file.arrayBuffer());
    } else {
      declaredType = contentType.split(";")[0].trim();
      bytes = new Uint8Array(await request.arrayBuffer());
    }
  } catch (err) {
    return json({ error: "Could not read that upload." }, 400);
  }

  if (!bytes.length) return json({ error: "That file is empty." }, 400);
  if (bytes.length > MAX_UPLOAD_BYTES) {
    return json({ error: "Images must be 15 MB or smaller." }, 413);
  }

  const sniffed = sniffImageType(bytes);
  const type = sniffed || declaredType;
  if (!ALLOWED_TYPES.has(type)) {
    return json({ error: "Upload a WebP, JPEG, PNG, or GIF image." }, 415);
  }

  const id = crypto.randomUUID();
  const ext = extensionForType(type);
  const r2Key = `photos/${id}.${ext}`;
  await ready.bucket.put(r2Key, bytes, {
    httpMetadata: {
      contentType: type,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  return json({
    id,
    r2Key,
    src: `/api/media/${r2Key}`,
    contentType: type || contentTypeForKey(r2Key),
  });
}

export async function handleManifestPut(request, env) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return json({ error: "Send the photo list as JSON." }, 400);
  }

  if (!body || typeof body !== "object") {
    return json({ error: "Send the photo list as JSON." }, 400);
  }

  const { validateManifest } = await import("./portfolio.js");
  if (!body.portfolioCover) {
    const current = await readManifest(env);
    body = {
      ...body,
      portfolioCover: current.manifest.portfolioCover,
    };
  }
  const validated = validateManifest(body);
  if (!validated.ok) return json({ error: validated.error }, 400);

  try {
    const saved = await writeManifest(env, validated.manifest);
    return json(saved);
  } catch (err) {
    return json({ error: "Could not save the photo list." }, 500);
  }
}

export async function handlePhotoDelete(request, env) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  const ready = bucketOrError(env);
  if (ready.error) return ready.error;

  let body = {};
  try {
    body = await request.json();
  } catch (err) {
    const url = new URL(request.url);
    body = { id: url.searchParams.get("id") };
  }

  const id = String((body && body.id) || "").trim();
  if (!id) return json({ error: "Choose a photo to delete." }, 400);

  const current = await readManifest(env);
  const photo = current.manifest.photos.find((item) => item.id === id);
  if (!photo) return json({ error: "That photo is already gone." }, 404);

  const cover = current.manifest.portfolioCover || cloneDefaultPortfolioCover();
  const coverUsesPhoto = cover.src === photo.src || (photo.r2Key && cover.r2Key === photo.r2Key);
  const next = {
    ...current.manifest,
    photos: current.manifest.photos.filter((item) => item.id !== id),
    portfolioCover: coverUsesPhoto ? cloneDefaultPortfolioCover() : cover,
  };
  const saved = await writeManifest(env, next);

  const coverStillUsesUpload = saved.portfolioCover && saved.portfolioCover.r2Key === photo.r2Key;
  if (photo.r2Key && photo.r2Key.startsWith("photos/") && !photo.r2Key.includes("..") && !coverStillUsesUpload) {
    await ready.bucket.delete(photo.r2Key);
  }

  return json({ ok: true, manifest: saved });
}
