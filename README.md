# Pictorial Alchemy

Production static site for [pictorialalchemy.com](https://pictorialalchemy.com), deployed on Cloudflare Pages from this repository.

## Cloudflare Pages

- **Build command:** none (static files)
- **Build output directory:** `public`
- **Functions:** `functions/` (inquiry endpoint at `/api/submit`)
- **Root directory:** repository root

Workers Builds on this repository also deploy a Worker from `wrangler.jsonc`. That Worker serves `public/` and handles `/api/submit` with the same inquiry fields. Keep `RESEND_API_KEY` on both the Pages project and the Worker.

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

## Homepage hero images

The homepage gallery rotates through Alex's curated WebP photographs, starting with `creative24.webp`. To change the slides, edit the `.hero-slide` images in `public/index.html`. If the first homepage photograph changes, also update `og:image`, `twitter:image`, and JSON-LD `image` in that file.

Wedding and Creative page galleries work the same way in `public/weddings/index.html` and `public/creative/index.html`.

Do not use preview banners or collages with overlaid words.

## Adding portfolio photos

1. Place Creative files in `public/assets/images/portfolio/creative/` and Wedding files in `public/assets/images/portfolio/wedding/`. Keep the original filenames when possible so they stay easy to recognize.
2. Add or remove an entry in `public/assets/js/portfolio-data.js` with `src`, `alt`, `category` (`creative` or `weddings`), and `title`.
3. To add a new category, add a matching filter button in `public/portfolio/index.html` and use that category value on the new photo objects.
4. Use clean photographs only. Do not add preview banners or collages with overlaid words.

## Local preview

Serve the `public/` directory with any static server. Pages Functions require Wrangler:

```bash
npx wrangler pages dev public
```
