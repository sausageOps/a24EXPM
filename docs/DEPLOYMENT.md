# Deployment Guide

This guide covers building the production artifact (`dist/`), running the bundled Node server (`server.mjs`), and hosting on static platforms (Netlify, Cloudflare Pages, Vercel, S3/CloudFront, GitHub Pages).

---

## 1. Build output (`npm run build`)

Running `npm run build` runs Vite 7 with `vite-plugin-singlefile` and `vite.routePlugin.ts`:

```bash
npm ci
npm run build
```

What `dist/` contains (default 24-record catalog = **26 routes**, **~63 MB total on disk**):

| Artifact | Size / Count | Purpose |
| --- | --- | --- |
| `dist/index.html` | `~2.06 MB` (`~627 KB` gzip / `~577 KB` Brotli) | Self-contained home route shell (JS + CSS inlined; fonts/images/media kept external) |
| `dist/<route>/index.html` | 25 non-root route files (`~2.06 MB` each) | Baked per-route HTML with route-specific `<title>`, description, `og:*`, and `twitter:*` tags (e.g. `dist/television/index.html`, `dist/production/tony/index.html`) |
| `dist/404.html` | `~2.06 MB` | Dedicated 404 shell with 404 metadata |
| `dist/routes.json` | Manifest of all 26 valid routes | Consumed by `server.mjs`, build tests, and `scripts/prerender-routes.mjs` |
| `dist/_redirects` | Netlify / Cloudflare Pages redirect rules | Maps valid routes to `200` and unknown paths to `/404.html` with `404` |
| `dist/fonts/`, `dist/images/`, `dist/media/` | `~9.7 MB` total | Static assets copied from `public/` |

> **Why is `dist/` ~63 MB?** Because `vite-plugin-singlefile` inlines JS + CSS into each emitted HTML file (~2.06 MB × 27 documents ≈ 55 MB) plus ~9.7 MB of `public/` media. Over the wire, a visitor only downloads **one** compressed HTML document (~577 KB Brotli / ~627 KB gzip) because subsequent client-side transitions are rendered in memory by `localRouteResponder.tsx` and Barba.

### Optional static helper (`npm run build:static`)

```bash
npm run build:static
```

Runs `npm run build` and then `scripts/prerender-routes.mjs`, which rewrites the per-route `dist/<route>/index.html` files with `<meta name="a24-prerendered-route" content="1" />` and adds `dist/.nojekyll` (required for GitHub Pages so files starting with `_` are not ignored by Jekyll).

---

## 2. Node hosting (recommended — `server.mjs`)

`server.mjs` is a **zero-dependency** Node HTTP server designed to run behind TLS termination (reverse proxy, load balancer, Fly.io, Render, Railway, Cloud Run, EC2, or a container).

```bash
npm ci
npm run build
npm start
```

### Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Interface to bind (`0.0.0.0` for containers/proxies, `127.0.0.1` for local reverse proxy) |
| `PORT` | `3000` | Listening TCP port |
| `DIST_DIR` | `./dist` | Path to built output directory |
| `CACHE_MODE` | `immutable` | Static asset caching policy. Default sets long-lived caching for `/fonts/`, `/images/`, `/media/`; set to `revalidate` if replacing assets in place under identical filenames without cache-busting query strings |

### Built-in server behavior & security guarantees

- **Genuine HTTP status codes:** Serves `200` for every route in `dist/routes.json` (with its route-specific `index.html`), `404` + `dist/404.html` for unknown routes, and `404` for missing static assets. Emits diagnostic header `X-A24-Route-Status` (`ok` / `not-found`).
- **HTTP methods:** `GET` and `HEAD` only; all other methods return **`405 Method Not Allowed`** with `Allow: GET, HEAD`.
- **Path & URI hardening:**
  - Confinement strictly inside `DIST_DIR` (repository sources, `.env`, `package.json` return `404` or `403`).
  - Raw and percent-encoded path traversal (`../`, `%2e%2e`, backslashes) return **`403 Forbidden`**.
  - Null bytes and malformed percent-encoding return **`400 Bad Request`**.
- **Compression & caching:**
  - Negotiates **Brotli** (`br`) and **gzip** via `Accept-Encoding` on compressible responses.
  - Emits weak `ETag` headers and serves **`304 Not Modified`** on matching `If-None-Match`.
  - HTML responses use `Cache-Control: no-cache` so deployments update immediately.
- **Security headers:** Includes `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and safe defaults verified by `tests/http/security.test.ts` (104 tests). Put TLS/HSTS at your edge proxy or load balancer.

### Minimal Dockerfile example

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /app/server.mjs ./server.mjs
COPY --from=build /app/dist ./dist
EXPOSE 3000
USER node
CMD ["node", "server.mjs"]
```

---

## 3. Static hosting options

Because `npm run build` already emits `dist/<route>/index.html`, `dist/404.html`, and `dist/_redirects`, every static host can serve genuine HTTP `200` / `404` responses **and** per-route social/SEO metadata without an SPA wildcard rewrite!

### Netlify / Cloudflare Pages

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Routing:** Uses generated `dist/_redirects` (and the emitted per-route HTML directories).
- **Compression:** Handled automatically by Netlify/Cloudflare edge.
- **Avoid:** Do **not** add a catch-all `/* /index.html 200` rule — that breaks real 404 status codes.

### Vercel

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Routing:** `cleanUrls: true` resolves `dist/<route>/index.html` cleanly with `200`, and Vercel serves `dist/404.html` with `404` for unknown routes.

### Amazon S3 + CloudFront / GCS / Azure Static Web Apps

- Upload `dist/` verbatim (`aws s3 sync dist/ s3://<bucket>/ --delete`).
- Configure custom error response `404 → /404.html` with HTTP status **`404`** (NOT `200`).
- Use a CloudFront Function or directory-index rule so `/television` resolves to `/television/index.html` and `/production/<slug>` resolves to `/production/<slug>/index.html`.
- Enable Brotli + gzip compression at the CDN (`Compress objects automatically`).
- Set `Cache-Control: no-cache` on `*.html` and long-lived caching (`public, max-age=31536000, immutable` or `max-age=86400`) on `fonts/`, `images/`, `media/`.

### GitHub Pages

- **Build command:** `npm run build:static` (writes `dist/.nojekyll`).
- **Root domain (`username.github.io` or custom domain):** Deploy `dist/` directly. Every valid route returns `200` via its `<route>/index.html`, and unknown paths return `404` via `dist/404.html`.
- **Project sub-path (`username.github.io/<repo>/`):** Requires configuring `base` in `vite.config.ts` and root-prefixing asset/route paths; see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

---

## 4. Content Security Policy (CSP) notes

If your edge proxy enforces a strict CSP:
- **Inline scripts/styles:** Because `vite-plugin-singlefile` inlines the app bundle/CSS and `index.html` has an inline preloader script, either permit the relevant hashes or keep `'unsafe-inline'` if hashes aren't wired into your build pipeline.
- **WebGL / shaders:** Three.js requires standard WebGL context creation (no `unsafe-eval` needed).
- **YouTube trailers (optional):** Allow `frame-src https://www.youtube-nocookie.com https://www.youtube.com` and `script-src https://www.youtube.com` if you use YouTube trailers. If blocked or offline, the trailer lightbox displays its built-in offline fallback cleanly.
- **Fonts, images, media:** All self-hosted (`'self'`). Check current external hosts anytime with `npm run test:assets`.

---

## 5. Production deployment checklist

- [ ] `npm ci` runs cleanly against `package-lock.json`
- [ ] `npm audit` reviewed (`0` vulnerabilities at handover)
- [ ] `npm run validate:content` passes with zero issues
- [ ] `npm test` and `npm run test:servers:nobuild` pass
- [ ] Verify a valid gallery route (`/` and secondary category) returns `200` with route-specific `<title>` and `og:image`
- [ ] Verify a valid detail route (`/production/<slug>`) returns `200` with its poster as `og:image`
- [ ] Verify an unknown route (`/does-not-exist`) returns **HTTP `404`** (not `200`)
- [ ] Verify Brotli or gzip compression is active on HTML responses
- [ ] Verify TLS/HTTPS and HSTS are configured at your edge proxy / CDN
- [ ] If publishing a new brand: confirm all reference A24 assets, fonts, metadata, and `SITE_CONFIG.credit` have been replaced with cleared/owned material (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md))
