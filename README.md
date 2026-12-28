# Pictorial Alchemy

Production static site for [pictorialalchemy.com](https://pictorialalchemy.com), deployed on Cloudflare Pages from this repository.

## Cloudflare Pages

- **Build command:** none (static files)
- **Build output directory:** `public`
- **Functions:** `functions/` (inquiry endpoint at `/api/submit`, portfolio API, and private photo manager)
- **Root directory:** repository root

Workers Builds on this repository also deploy a Worker from `wrangler.jsonc`. That Worker serves `public/` and handles the same `/api/*` routes. Keep `RESEND_API_KEY` on both the Pages project and the Worker.

`functions/api/submit.js` expects these form fields:

- `session` (required)
- `desireddate`
- `name` (required)
- `phone` (required)
- `email` (required)
- `message`

Set the `RESEND_API_KEY` secret on the Pages project so inquiries can be emailed.

## Theme

The site keeps the original pictorialalchemy.com dark theme, typography, spacing, and lens mouse effect. Shared styles live in `public/assets/css/site.css`. The lens effect and rotating galleries live in `public/assets/js/site.js`.

## Live photographs

The live site reads `GET /api/portfolio`. That endpoint returns `manifest.json` from the `MEDIA_BUCKET` R2 bucket. If the manifest does not exist yet, the API returns the built-in 46-photo seed.

Homepage, Wedding, and Creative carousels use photographs marked for those carousels. `/portfolio` uses the full ordered list and category filters. The framed banner at the top of `/portfolio` and the homepage Portfolio category card read `manifest.portfolioCover`, and fall back to `/assets/images/portfolio/portfolio-cover.webp` when an older manifest does not include a cover yet.

If `/api/portfolio` is unavailable, the pages keep their static photographs and `public/assets/js/portfolio-data.js`.

## Photo Manager

Alex can manage photographs at `/admin` without editing GitHub or code.

1. Open `/admin`.
2. Sign in with the 6-digit email code sent to the studio inbox, or with `ADMIN_PASSWORD` if that secret is set.
3. Upload photographs, drag or use the arrow buttons to reorder, tap a category badge to switch Creative and Weddings, toggle Home / Weddings / Creative / Cover pills, set the Portfolio Cover, edit title and alt text, or delete a photo. Filter pills show All, Creative, Weddings, and Home Slideshow with counts. The compact Portfolio Cover bar can upload a new banner or reset to the default outdoor portrait.
4. Tap **Save Changes** to write the library to R2. Saved photographs appear on the live site immediately. Delete still publishes at once after confirmation.

`/admin` is disallowed in `robots.txt` and is not listed in the sitemap.

Required Cloudflare bindings and secrets:

- R2 binding `MEDIA_BUCKET` → `pictorial-alchemy-media`
- `ADMIN_SESSION_SECRET`
- `RESEND_API_KEY` for email-code sign-in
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
