import { cloneDefaultContent } from "./default-content.js";
import { json } from "./http.js";
import { bucketOrError } from "./portfolio.js";

const CONTENT_KEY = "content.json";
const VERSION_PREFIX = "content-versions/";
const VERSION_INDEX_KEY = "content-versions/index.json";
const MAX_VERSIONS = 5;
const STATIC_SRC_RE = /^\/assets\/images\/(?:portfolio|home-hero|categories)\/[a-z0-9/_.-]+\.(webp|jpg|jpeg|png)$/i;
const MEDIA_SRC_RE = /^\/api\/media\/photos\/[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png|gif)$/i;
const R2_KEY_RE = /^photos\/[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png|gif)$/i;
const HTTPS_RE = /^https:\/\/[^\s]+$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export { cloneDefaultContent };

export async function readContent(env) {
  const ready = bucketOrError(env);
  if (ready.error) {
    return { content: cloneDefaultContent(), seeded: true, missingBucket: true };
  }

  const object = await ready.bucket.get(CONTENT_KEY);
  if (!object) return { content: cloneDefaultContent(), seeded: true };

  try {
    const parsed = JSON.parse(await object.text());
    const validated = validateContent(parsed);
    if (!validated.ok) return { content: cloneDefaultContent(), seeded: true, invalid: true };
    return { content: validated.content, seeded: false };
  } catch (err) {
    return { content: cloneDefaultContent(), seeded: true, invalid: true };
  }
}

export async function writeContent(env, input) {
  const ready = bucketOrError(env);
  if (ready.error) throw new Error("Photo storage is not configured.");

  const validated = validateContent(input);
  if (!validated.ok) {
    const error = new Error(validated.error);
    error.status = 400;
    throw error;
  }

  const current = await readContent(env);
  await snapshotVersion(ready.bucket, current.content);

  const next = {
    ...validated.content,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  await ready.bucket.put(CONTENT_KEY, JSON.stringify(next), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });
  return next;
}

export async function listContentVersions(env) {
  const ready = bucketOrError(env);
  if (ready.error) return [];
  const index = await readVersionIndex(ready.bucket);
  return index.versions;
}

export async function restoreContentVersion(env, versionId) {
  const ready = bucketOrError(env);
  if (ready.error) throw new Error("Photo storage is not configured.");

  const id = String(versionId || "").trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    const error = new Error("Choose a saved version to restore.");
    error.status = 400;
    throw error;
  }

  const object = await ready.bucket.get(VERSION_PREFIX + id + ".json");
  if (!object) {
    const error = new Error("That version is no longer available.");
    error.status = 404;
    throw error;
  }

  let parsed;
  try {
    parsed = JSON.parse(await object.text());
  } catch (err) {
    const error = new Error("That version could not be read.");
    error.status = 400;
    throw error;
  }

  return writeContent(env, parsed);
}

export function validateContent(input) {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Content must be an object." };
  }

  const defaults = cloneDefaultContent();
  const siteIn = objectOr(input.site);
  const pagesIn = objectOr(input.pages);
  const pricingIn = objectOr(input.pricing);
  const imagesIn = objectOr(input.images);

  const site = {
    serviceArea: line(siteIn.serviceArea, 80) || defaults.site.serviceArea,
    footerLine: line(siteIn.footerLine, 120) || defaults.site.footerLine,
    email: emailValue(siteIn.email),
    phoneDisplay: line(siteIn.phoneDisplay, 40) || defaults.site.phoneDisplay,
    locationHome: line(siteIn.locationHome, 140) || defaults.site.locationHome,
    locationShort: line(siteIn.locationShort, 140) || defaults.site.locationShort,
    locationNote: line(siteIn.locationNote, 160) || defaults.site.locationNote,
    instagramHandle: handleValue(siteIn.instagramHandle, defaults.site.instagramHandle),
    instagramUrl: urlValue(siteIn.instagramUrl, defaults.site.instagramUrl),
    tiktokHandle: handleValue(siteIn.tiktokHandle, defaults.site.tiktokHandle),
    tiktokUrl: urlValue(siteIn.tiktokUrl, defaults.site.tiktokUrl),
    facebookLabel: line(siteIn.facebookLabel, 80) || defaults.site.facebookLabel,
    facebookUrl: urlValue(siteIn.facebookUrl, defaults.site.facebookUrl),
  };

  const pages = {
    home: validateHome(pagesIn.home, defaults.pages.home),
    weddings: validateWeddings(pagesIn.weddings, defaults.pages.weddings),
    creative: validateCreative(pagesIn.creative, defaults.pages.creative),
    portfolio: validatePortfolio(pagesIn.portfolio, defaults.pages.portfolio),
    inquire: validateInquire(pagesIn.inquire, defaults.pages.inquire),
  };

  const pricing = validatePricing(pricingIn, defaults.pricing);
  if (!pricing.ok) return pricing;

  return {
    ok: true,
    content: {
      version: 1,
      updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : new Date().toISOString(),
      site,
      images: {
        homeHero: imageSlot(imagesIn.homeHero),
        weddingsHero: imageSlot(imagesIn.weddingsHero),
        creativeHero: imageSlot(imagesIn.creativeHero),
      },
      pages,
      pricing: pricing.pricing,
    },
  };
}

export function phoneTel(display) {
  const digits = String(display || "").replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  if (digits.length >= 10) return "+" + digits;
  return "";
}

function validateHome(input, fallback) {
  const src = objectOr(input);
  return {
    heroLabel: line(src.heroLabel, 80) || fallback.heroLabel,
    heroTitle: block(src.heroTitle, 160) || fallback.heroTitle,
    heroSub: block(src.heroSub, 320) || fallback.heroSub,
    heroTag: line(src.heroTag, 80) || fallback.heroTag,
    weddingPortalLabel: line(src.weddingPortalLabel, 60) || fallback.weddingPortalLabel,
    weddingPortalTitle: line(src.weddingPortalTitle, 80) || fallback.weddingPortalTitle,
    weddingPortalText: block(src.weddingPortalText, 280) || fallback.weddingPortalText,
    weddingPortalCta: line(src.weddingPortalCta, 60) || fallback.weddingPortalCta,
    creativePortalLabel: line(src.creativePortalLabel, 60) || fallback.creativePortalLabel,
    creativePortalTitle: line(src.creativePortalTitle, 80) || fallback.creativePortalTitle,
    creativePortalText: block(src.creativePortalText, 280) || fallback.creativePortalText,
    creativePortalCta: line(src.creativePortalCta, 60) || fallback.creativePortalCta,
    galleryLabel: line(src.galleryLabel, 80) || fallback.galleryLabel,
    categoryLabel: line(src.categoryLabel, 80) || fallback.categoryLabel,
    aboutHeading: line(src.aboutHeading, 80) || fallback.aboutHeading,
    aboutText: block(src.aboutText, 800),
    seoTitle: line(src.seoTitle, 80) || fallback.seoTitle,
    seoDescription: block(src.seoDescription, 200) || fallback.seoDescription,
  };
}

function validateWeddings(input, fallback) {
  const src = objectOr(input);
  return {
    heroLabel: line(src.heroLabel, 80) || fallback.heroLabel,
    heroTitle: block(src.heroTitle, 160) || fallback.heroTitle,
    heroSub: block(src.heroSub, 320) || fallback.heroSub,
    heroTag: line(src.heroTag, 80) || fallback.heroTag,
    galleryLabel: line(src.galleryLabel, 80) || fallback.galleryLabel,
    collectionsLabel: line(src.collectionsLabel, 60) || fallback.collectionsLabel,
    addonsTitle: line(src.addonsTitle, 80) || fallback.addonsTitle,
    addonsLabel: line(src.addonsLabel, 60) || fallback.addonsLabel,
    contactHeading: line(src.contactHeading, 60) || fallback.contactHeading,
    contactTitle: line(src.contactTitle, 80) || fallback.contactTitle,
    contactTagline: block(src.contactTagline, 240) || fallback.contactTagline,
    contactCta: line(src.contactCta, 40) || fallback.contactCta,
    seoTitle: line(src.seoTitle, 80) || fallback.seoTitle,
    seoDescription: block(src.seoDescription, 220) || fallback.seoDescription,
  };
}

function validateCreative(input, fallback) {
  const src = objectOr(input);
  const cardsIn = Array.isArray(src.rangeCards) ? src.rangeCards : fallback.rangeCards;
  const rangeCards = fallback.rangeCards.map(function (card, index) {
    const next = objectOr(cardsIn[index]);
    return {
      title: line(next.title, 60) || card.title,
      text: block(next.text, 240) || card.text,
    };
  });
  return {
    heroLabel: line(src.heroLabel, 80) || fallback.heroLabel,
    heroTitle: block(src.heroTitle, 160) || fallback.heroTitle,
    heroSub: block(src.heroSub, 360) || fallback.heroSub,
    heroTag: line(src.heroTag, 80) || fallback.heroTag,
    galleryLabel: line(src.galleryLabel, 80) || fallback.galleryLabel,
    rangeLabel: line(src.rangeLabel, 60) || fallback.rangeLabel,
    rangeCards,
    stripLabel: line(src.stripLabel, 80) || fallback.stripLabel,
    stripCta: line(src.stripCta, 60) || fallback.stripCta,
    seoTitle: line(src.seoTitle, 80) || fallback.seoTitle,
    seoDescription: block(src.seoDescription, 220) || fallback.seoDescription,
  };
}

function validatePortfolio(input, fallback) {
  const src = objectOr(input);
  return {
    heroLabel: line(src.heroLabel, 80) || fallback.heroLabel,
    heroTitle: line(src.heroTitle, 80) || fallback.heroTitle,
    heroSub: block(src.heroSub, 280) || fallback.heroSub,
    heroTag: line(src.heroTag, 80) || fallback.heroTag,
    inquireCta: line(src.inquireCta, 60) || fallback.inquireCta,
    seoTitle: line(src.seoTitle, 80) || fallback.seoTitle,
    seoDescription: block(src.seoDescription, 220) || fallback.seoDescription,
  };
}

function validateInquire(input, fallback) {
  const src = objectOr(input);
  return {
    contactHeading: line(src.contactHeading, 60) || fallback.contactHeading,
    contactTitle: line(src.contactTitle, 80) || fallback.contactTitle,
    contactTagline: block(src.contactTagline, 240) || fallback.contactTagline,
    contactNote: line(src.contactNote, 120) || fallback.contactNote,
    seoTitle: line(src.seoTitle, 80) || fallback.seoTitle,
    seoDescription: block(src.seoDescription, 220) || fallback.seoDescription,
  };
}

function validatePricing(input, fallback) {
  const collectionsIn = Array.isArray(input.collections) ? input.collections : fallback.collections;
  if (collectionsIn.length < 1 || collectionsIn.length > 6) {
    return { ok: false, error: "Keep between 1 and 6 wedding collections." };
  }
  const addonsIn = Array.isArray(input.addons) ? input.addons : fallback.addons;
  if (addonsIn.length > 12) {
    return { ok: false, error: "Keep 12 add-ons or fewer." };
  }

  const collections = collectionsIn.map(function (item, index) {
    const src = objectOr(item);
    const fallbackItem = fallback.collections[index] || fallback.collections[0];
    const inclusions = Array.isArray(src.inclusions)
      ? src.inclusions.map(function (lineItem) { return line(lineItem, 140); }).filter(Boolean).slice(0, 8)
      : fallbackItem.inclusions;
    return {
      number: line(src.number, 40) || fallbackItem.number,
      name: line(src.name, 80) || fallbackItem.name,
      subtitle: line(src.subtitle, 120) || fallbackItem.subtitle,
      inclusions: inclusions.length ? inclusions : fallbackItem.inclusions,
      price: line(src.price, 24) || fallbackItem.price,
      payment: line(src.payment, 120) || fallbackItem.payment,
      showVideoLink: src.showVideoLink == null ? Boolean(fallbackItem.showVideoLink) : Boolean(src.showVideoLink),
    };
  });

  const addons = addonsIn.map(function (item, index) {
    const src = objectOr(item);
    const fallbackItem = fallback.addons[index] || { name: "Add-on", description: "", price: "" };
    return {
      name: line(src.name, 80) || fallbackItem.name,
      description: block(src.description, 320) || fallbackItem.description,
      price: line(src.price, 24) || fallbackItem.price,
    };
  }).filter(function (item) { return item.name; });

  return {
    ok: true,
    pricing: {
      guideYear: line(input.guideYear, 8) || fallback.guideYear,
      collections,
      addons: addons.length ? addons : fallback.addons,
      note: block(input.note, 600) || fallback.note,
      paymentNote: line(input.paymentNote, 200) || fallback.paymentNote,
    },
  };
}

function imageSlot(input) {
  const empty = { src: "", alt: "", r2Key: "" };
  if (!input || typeof input !== "object") return empty;
  const src = String(input.src || "").trim();
  if (!src) return empty;
  if (!STATIC_SRC_RE.test(src) && !MEDIA_SRC_RE.test(src)) return empty;
  const r2Key = input.r2Key ? String(input.r2Key).trim() : "";
  if (r2Key && !R2_KEY_RE.test(r2Key)) return empty;
  if (MEDIA_SRC_RE.test(src) && r2Key !== src.replace("/api/media/", "")) return empty;
  return {
    src,
    alt: line(input.alt, 240) || "Photograph",
    r2Key,
  };
}

async function snapshotVersion(bucket, content) {
  const id = new Date().toISOString().replace(/[:.]/g, "-");
  await bucket.put(VERSION_PREFIX + id + ".json", JSON.stringify(content), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  const index = await readVersionIndex(bucket);
  index.versions.unshift({ id, updatedAt: content.updatedAt || new Date().toISOString() });
  const extra = index.versions.splice(MAX_VERSIONS);
  await bucket.put(VERSION_INDEX_KEY, JSON.stringify(index), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });
  for (const item of extra) {
    if (item && item.id) await bucket.delete(VERSION_PREFIX + item.id + ".json");
  }
}

async function readVersionIndex(bucket) {
  const object = await bucket.get(VERSION_INDEX_KEY);
  if (!object) return { versions: [] };
  try {
    const parsed = JSON.parse(await object.text());
    const versions = Array.isArray(parsed.versions) ? parsed.versions.filter(function (item) {
      return item && typeof item.id === "string";
    }).slice(0, MAX_VERSIONS) : [];
    return { versions };
  } catch (err) {
    return { versions: [] };
  }
}

function objectOr(value) {
  return value && typeof value === "object" ? value : {};
}

function stripTags(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function line(value, max) {
  return stripTags(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function block(value, max) {
  return stripTags(value).replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

function emailValue(value) {
  const email = line(value, 120);
  if (!email) return "";
  return EMAIL_RE.test(email) ? email : "";
}

function handleValue(value, fallback) {
  const handle = line(value, 60);
  if (!handle) return fallback;
  return handle.startsWith("@") ? handle : "@" + handle.replace(/^@+/, "");
}

function urlValue(value, fallback) {
  const url = line(value, 240);
  if (!url) return fallback;
  return HTTPS_RE.test(url) ? url : fallback;
}

export function contentUnavailable() {
  return json({ error: "Site content is not available." }, 503);
}
