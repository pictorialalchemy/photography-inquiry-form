import { requireAdmin } from "./admin-auth.js";
import { json } from "./http.js";
import {
  listContentVersions,
  readContent,
  restoreContentVersion,
  writeContent,
} from "./site-content.js";

export async function handlePublicContent(env) {
  const { content, seeded } = await readContent(env);
  return json({ ...content, seeded: Boolean(seeded) });
}

export async function handleAdminContentGet(request, env) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  const { content, seeded } = await readContent(env);
  const versions = await listContentVersions(env);
  return json({ content, seeded: Boolean(seeded), versions });
}

export async function handleAdminContentPut(request, env) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return json({ error: "Send the site content as JSON." }, 400);
  }

  try {
    const saved = await writeContent(env, body);
    const versions = await listContentVersions(env);
    return json({ content: saved, seeded: false, versions });
  } catch (err) {
    return json({ error: err.message || "Could not save site content." }, err.status || 500);
  }
}

export async function handleAdminContentPost(request, env) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  let body = {};
  try {
    body = await request.json();
  } catch (err) {
    return json({ error: "Send a JSON body." }, 400);
  }

  if (!body || body.action !== "restore") {
    return json({ error: "Unknown content action." }, 400);
  }

  try {
    const saved = await restoreContentVersion(env, body.versionId);
    const versions = await listContentVersions(env);
    return json({ content: saved, seeded: false, versions });
  } catch (err) {
    return json({ error: err.message || "Could not restore that version." }, err.status || 500);
  }
}
