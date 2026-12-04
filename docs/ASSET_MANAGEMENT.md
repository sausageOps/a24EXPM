# Asset Management Guide

All runtime images, fonts, and textures are **self-hosted under `public/`** and served from the site root (`/`). At build time (`npm run build`), Vite copies `public/` directly into `dist/`.

Current default `public/` footprint: **~9.7 MB** total (`~252 KB` fonts, `~572 KB` shared images, `~8.9 MB` production artwork).

---

## Directory layout

```text
public/
├── fonts/
│   ├── PPEiko-Regular.woff2           (115 KB — default display font)
│   ├── PPMuseum-Regular.woff2         (50 KB  — default serif font)
│   └── PPNeueMontreal-Medium.woff2    (82 KB  — default sans font)
├── images/
│   ├── a24thumb.png                   (519 KB — default OG/social share image)
│   ├── favicon.png                    (746 B  — browser favicon)
│   ├── webclip.png                    (6.6 KB — Apple touch icon)
│   ├── grid-tile.svg                  (601 B  — subtle UI texture tile)
│   └── noise_1noise.avif              (35 KB  — film-grain overlay texture)
└── media/
    ├── films/<slug>/                  (per-film artwork: disc, trailer poster, vector mark, etc.)
    └── television/<slug>/             (per-show artwork)
```

> **Licensing note:** The bundled reference fonts and A24 artwork remain subject to the provenance notices in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Replace them with licensed or owned assets before publishing a different brand.

---

## 1. Fonts (centralized configuration — no manual CSS edits)

Font loading is managed **exclusively through `SITE_CONFIG.theme.fonts`** in `src/data/siteConfig.ts`.

When `vite dev`, `vite preview`, or `vite build` serves or builds HTML, `vite.routePlugin.ts` automatically:
1. Generates `@font-face` rules for `paragraph`, `eyebrow`, and `heading` inside `SITE_CONFIG.theme.fonts`.
2. Emits `<link rel="preload" as="font" type="font/woff2" crossorigin>` hints into `<head>` for fonts with `preload: true`.
3. Sets the CSS custom properties (`--brand-font-paragraph`, `--brand-font-eyebrow`, `--brand-font-heading`, `--brand-font-weight-medium`) on `:root`.

### How to swap fonts

1. Place your `.woff2` files in `public/fonts/` (for example `public/fonts/MySans-Medium.woff2`).
2. Update `SITE_CONFIG.theme.fonts` (`paragraph`, `eyebrow`, `heading`) in `src/data/siteConfig.ts` with the new `family`, `src`, `weight`, and `preload`.
3. Remove old unused `.woff2` files from `public/fonts/` once nothing references them.
4. Run `npm run validate:content && npm run test:assets && npm run build`.

> **Do NOT duplicate `@font-face` rules manually in `index.html` or `src/styles/site.css`.** Older documentation instructed editing CSS directly; that is obsolete and handled automatically by `vite.routePlugin.ts`.

---

## 2. Brand logo, footer credit logo, and icons

All shared brand asset paths are referenced in `src/data/siteConfig.ts`:

| Asset | Config key | Recommended format & dimensions |
| --- | --- | --- |
| Navbar brand logo (optional image) | `SITE_CONFIG.logoSrc` | Clean SVG or transparent PNG/WebP (`~240×92px` or crisp SVG). Leave `''` to render inline `SITE_CONFIG.svg.a24Path1` / `a24Path2`. |
| Production footer credit mark (optional image) | `SITE_CONFIG.credit.logoSrc` | Monochrome SVG or transparent PNG/WebP (`~232×248px` or similar aspect ratio). Leave `''` to render `SITE_CONFIG.credit.svg`, or set `svg: null` for text-only. |
| Favicon | `SITE_CONFIG.favicon` | PNG `32×32` or `64×64` |
| Apple touch icon | `SITE_CONFIG.appleTouchIcon` | PNG `180×180` or `256×256` |
| Category / 404 share image | `SITE_CONFIG.categories[].meta.ogImage`, `SITE_CONFIG.notFoundMeta.ogImage` | PNG/JPG/WebP `1200×630` |
| Grain & grid textures | `SITE_CONFIG.theme.textures.grain`, `SITE_CONFIG.theme.textures.grid` | AVIF/WebP grain texture and small repeatable SVG grid tile |

---

## 3. Production media (`public/media/`)

Organize new media by category and slug:

```text
public/media/<category-folder>/<slug>/
├── disc.webp          # 3D disc texture in the WebGL gallery
├── trailer.webp       # Detail hero, trailer poster, Index thumb, and route og:image
└── title.svg          # Vector title treatment (optional if omitted on a record)
```

Recommendations for performance and visual fidelity:
- **Prefer `.webp` or `.avif`** for photographic stills and disc covers (keep disc textures around `512–1024px` square and posters around `1200–1600px` wide so GPU texture upload stays fast and smooth).
- **Use `.svg`** for crisp monochrome vector marks/titles (`fill="currentColor"` adapts automatically to light/dark themes when inlined).
- **Always use lowercase, URL-safe filenames** (`a-z`, `0-9`, `-`, `_`, `.`) and root-relative paths starting with `/` (e.g. `/media/films/tony/trailer.webp`).
- **Never commit remote hotlinks** for artwork: `validate:content` requires local assets for production artwork and brand icons so the site functions completely offline (except optional YouTube trailers).

---

## 4. Trailers (YouTube vs local media)

- By default, reference trailers reference YouTube video IDs via `www.youtube-nocookie.com` / `www.youtube.com`. When offline or blocked by CSP/network, `TrailerLightbox` displays the configurable offline fallback message (`SITE_CONFIG.labels.lightbox.offlineHeading` / `offlineMessage`).
- A record with **no trailer** omits the trailer trigger and lightbox launch cleanly.
- If serving self-hosted videos instead of YouTube, keep video payloads optimized (MP4/H.264 or WebM) and consider hosting very large video files on a CDN rather than bloating Git history.

---

## 5. Automated asset verification (`test:assets` & `validate:content`)

Two scripts enforce asset integrity:

1. **`npm run validate:content`** (`scripts/validate-content.mjs`)
   - Validates every local asset referenced by `SITE_CONFIG` (`logoSrc`, `credit.logoSrc` when enabled, `favicon`, `appleTouchIcon`, `theme.fonts`, `theme.textures`, category `meta.ogImage`, `notFoundMeta.ogImage`) and every `ProductionRecord` (`artwork.disc`, optional `artwork.trailerPoster`, optional `artwork.vector`, optional `trailer.localVideo`).
   - Checks that non-decorative images include `alt` text where required.
2. **`npm run test:assets`** (`scripts/check-assets.mjs`)
   - Scans `src/**`, `index.html`, and stylesheets for any string matching `/(?:images|media|fonts|assets)/...` and verifies every referenced file exists under `public/`.
   - Prints a full inventory of every external hostname referenced in source code (useful for privacy/CSP reviews).

> **Gotcha:** `check-assets.mjs` matches asset-like paths inside **TypeScript comments** under `src/**`. Never write fictional example paths like `'/images/example.png'` in comments inside `src/` — keep examples in `docs/` instead.

### Caching headers for assets

In `server.mjs`:
- Static files under `/fonts/`, `/images/`, and `/media/` are served with `ETag` support and configurable caching (`CACHE_MODE`, default `public, max-age=31536000, immutable` for fingerprinted/static media or `revalidate` when updating assets in place under identical filenames). See [DEPLOYMENT.md](DEPLOYMENT.md) for header details.
- HTML documents always revalidate (`no-cache` with weak `ETag` → `304 Not Modified`) so metadata and bundle updates take effect immediately.
