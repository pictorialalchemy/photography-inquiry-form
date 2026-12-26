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

## Adding portfolio photos

1. Place the image under `public/assets/images/`.
2. Add an entry to `public/assets/js/portfolio-data.js` with `src`, `alt`, `category` (`weddings`, `portraits`, or `creative`), and `title`.
3. Use clean photographs only. Do not add preview banners or collages with overlaid words.

## Local preview

Serve the `public/` directory with any static server. Pages Functions require Wrangler:

```bash
npx wrangler pages dev public
```
