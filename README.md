# Pictorial Alchemy

Production static site for [pictorialalchemy.com](https://pictorialalchemy.com), deployed on Cloudflare Pages from this repository.

## Cloudflare Pages

- **Build command:** none (static files)
- **Build output directory:** `public`
- **Functions:** `functions/` (inquiry endpoint at `/api/submit`, signed calendar holds at `/api/calendar`, portfolio API, and private photo manager)
- **Root directory:** repository root

Workers Builds on this repository also deploy a Worker from `wrangler.jsonc`. That Worker serves `public/` and handles the same `/api/*` routes. Keep `RESEND_API_KEY` on both the Pages project and the Worker.

`functions/api/submit.js` expects these form fields:

- `session` (required)
- `desireddate`
- `name` (required)
- `phone` (required)
- `email` (required)
- `message`

Set the `RESEND_API_KEY` and `TURNSTILE_SECRET_KEY` secrets on the Pages project so inquiries can be verified and emailed.

Run the inquiry and admin hardening tests with:

```bash
node --experimental-detect-module --test shared/security.test.js shared/inquiry-email.test.js
```

Inquiry emails are sent as HTML with a plain-text fallback. Visitor-supplied values are escaped in the HTML templates in `shared/inquiry-email.js`. When an inquiry includes a valid date, the owner notification also attaches an all-day `.ics` hold and an Add to Calendar button that opens `/api/calendar`. That endpoint returns the hold as `text/calendar` after checking an HMAC signed with `CALENDAR_LINK_SECRET` or `ADMIN_SESSION_SECRET`.

## Theme

The site keeps the original pictorialalchemy.com dark theme, typography, spacing, and lens mouse effect. Shared styles live in `public/assets/css/site.css`. The lens effect and rotating galleries live in `public/assets/js/site.js`.

## Live photographs

The live site reads `GET /api/portfolio` and `GET /api/content`. Those endpoints return `manifest.json` and `content.json` from the `MEDIA_BUCKET` R2 bucket. If the manifest does not exist yet, the API returns the built-in 46-photo seed.

Homepage, Wedding, and Creative carousels use published photographs marked for those carousels. Hidden photographs stay in `manifest.json` for `/admin` and are omitted from public views. The Creative page 3-box strip uses photographs marked `creativeStrip` when at least three published photos have that placement; otherwise it falls back to published Creative photographs. `/portfolio` uses the published ordered list and category filters. The framed banner at the top of `/portfolio` and the homepage Portfolio category card read `manifest.portfolioCover`, and fall back to `/assets/images/portfolio/portfolio-cover.webp` when an older manifest does not include a cover yet.

If `/api/portfolio` is unavailable, the pages keep their static photographs and `public/assets/js/portfolio-data.js`.

## Studio editor

Alex can manage photographs and site copy at `/admin` without editing GitHub or code.

1. Open `/admin`.
2. Sign in with the 6-digit email code sent to the studio inbox, or with `ADMIN_PASSWORD` if that secret is set.
3. Use **Photos** to browse the gallery grid, tap a photograph to edit its caption, category, visibility, and placements (including Home Slideshow, Weddings Slideshow, Creative Hero Slideshow, and Creative 3-Box Strip), set the Portfolio Cover, hide a draft, or delete a photo. Filter tabs show All, Creative, Weddings, Home Slideshow, Creative Strip, and Hidden with counts. Use Select for bulk edits, and drag tiles on desktop or Move Earlier / Move Later on a phone to reorder.
4. Use **Pages**, **Pricing**, **Contact**, and **SEO** to edit headlines, wedding collections, studio details, and search listings. Choose a hero photograph from the library when a page should open on a specific image. **Preview** shows unsaved copy on the public page. **History** restores one of the last five saved versions.
5. Tap **Save** to write the library and site content to R2. Saved changes appear on the live site immediately. Delete still publishes at once after confirmation.

Public pages read `GET /api/content`. If `content.json` is missing or the request fails, the static HTML copy stays in place.

`/admin` is disallowed in `robots.txt` and is not listed in the sitemap.

Required Cloudflare bindings and secrets:

- R2 binding `MEDIA_BUCKET` → `pictorial-alchemy-media`
- `ADMIN_SESSION_SECRET`
- `RESEND_API_KEY` for email-code sign-in
- `TURNSTILE_SECRET_KEY` for inquiry form verification
- optional `ADMIN_PASSWORD`

## Manual fallback edits

The static files remain a fallback:

1. Place Creative files in `public/assets/images/portfolio/creative/` and Wedding files in `public/assets/images/portfolio/wedding/`.
2. Keep `public/assets/js/portfolio-data.js` aligned with the current seed if you change the built-in defaults.
3. Use clean photographs only. Do not add preview banners or collages with overlaid words.

## Local preview

Serve the Pages Functions with Wrangler so `/api/portfolio` and `/admin` work:

```bash
npx wrangler pages dev public --r2 MEDIA_BUCKET=pictorial-alchemy-media
```

Put local secrets in `.dev.vars`:

```
ADMIN_SESSION_SECRET=replace-with-a-long-random-string
ADMIN_PASSWORD=replace-with-a-local-password
```
