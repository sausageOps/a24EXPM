# Architecture Overview

This application combines a **typed React 19 / TypeScript data and presentation shell** with a **self-hosted interactive runtime** (`Three.js` 3D disc carousel, `GSAP` animations, `Lenis` smooth scroll, and `@barba/core` page transitions), bundled by **Vite 7** and served with strict HTTP status codes.

---

## High-level system diagram

```text
  src/data/siteConfig.ts ─────┬──► vite.routePlugin.ts ──► index.html tokens (@font-face, :root --brand-*, meta)
  src/data/signatureSvg.ts    │                             + dist/<route>/index.html, 404.html, routes.json, _redirects
  src/data/productions.ts ────┤
                              ├──► src/lib/productions.ts (pure selectors & formatters)
                              │    src/lib/router.ts      (route normalization, resolution, meta sync)
                              │
                              ├──► src/components/*       (React 19 markup implementing runtime DOM contract)
                              │    src/lib/localRouteResponder.tsx (in-memory Barba HTML synthesis)
                              │
                              └──► src/runtime/runtimeConfiguration.ts (typed RuntimeConfiguration bridge)
                                        │
                                        ▼
                                   src/runtime/bootstrapEngine.ts (idempotent startup + diagnostics)
                                        │
                                        ▼
                                   src/runtime/experienceCore.js  (compiled, SHA-256-pinned engine)
```

---

## Core layers and responsibilities

### 1. Authoritative Data Layer (`src/data/`, `src/types/`)

- **`src/types/production.ts`** — TypeScript contracts for `ProductionRecord`, `ProductionCategory` (`string`), `PageMetaConfig`, `ProductionArtwork`, `ProductionCredits`, `ProductionMetadata`, `ProductionTrailer`, `ProductionLinks`, `CreditGroup`, `MetadataItem`, `ReviewItem`, `AwardItem`, `ExternalLink`, and `ImageAsset`.
- **`src/data/siteConfig.ts`** — Single source of truth for:
  - `brandName`, `homeCategoryId`, `logoSrc` (or inline `svg.a24Path1` / `a24Path2`), `favicon`, `appleTouchIcon`
  - `theme` (`colors`: `{ black, grey, white, brand }`, `fonts`: `{ paragraph, eyebrow, heading }`, `textures`: `{ grain, grid }`)
  - `categories` (`CategoryDefinition[]` — ordered gallery routes; the entry matching `homeCategoryId` serves `'/'`)
  - `routes` (`{ production }`), `notFoundMeta`, `nav`, `gallery`, `notFound`
  - `preloader` (`counterStart`, `captionTemplate`, `startYear`)
  - `consoleBanner` (optional string; `''` by default so nothing is logged)
  - `labels` (`credits`, `metadata`, `links`, `production`, `lightbox`)
  - `credit` (optional `CreditConfig | null | undefined` for the production footer credit block)
- **`src/data/signatureSvg.ts`** — Exports `RAVI_SIGNATURE_PATH` and `DEFAULT_CREDIT_SIGNATURE` (`{ viewBox: '0 0 116 124', path: RAVI_SIGNATURE_PATH }`) referenced only by `SITE_CONFIG.credit` by default.
- **`src/data/productions.ts`** — Authoritative catalog array (`PRODUCTIONS`). Default contains 24 typed records (12 `Film`, 12 `Television`).

### 2. Pure Domain & Routing Helpers (`src/lib/`)

- **`src/lib/productions.ts`** — Pure selectors for filtering by category, looking up by slug, building same-category shelf rosters (`getCategoryRoster`), formatting optional sections (`getCreditGroups`, `getMetadataItems`, `getAwardSlots`, `getProductionLinks`, `getTrailerSource`), and deriving fallback titles/meta (`buildProductionTitle`, `buildProductionPageMeta`).
- **`src/lib/router.ts`** — Normalizes trailing slashes/query strings (`normalizePathname`), resolves paths dynamically from `getCategories()` and `PRODUCTIONS` (`resolveRoute`), exposes `ROUTE_PATHS`, lists all resolved routes (`listResolvedRoutes`), and updates live `document.title` and `<meta>`/`og:*`/`twitter:*` tags (`syncDocumentMetadata`).
- **`src/lib/localRouteResponder.tsx`** — Wraps `window.fetch` for Barba same-origin navigation requests (`X-Barba` / `x-barba`), rendering the target React `<PageShell>` via `renderToStaticMarkup` into a complete synthetic HTML document tagged `X-A24-Synthetic-Route: 1`. This avoids redundant network downloads of the ~2 MB single-file HTML on client-side transitions and ensures React and Barba always agree on markup.

### 3. React Presentation Layer (`src/components/`)

| Component | Responsibility |
| --- | --- |
| `PageShell.tsx` | Shared outer shell (`Navbar`, `[data-barba="wrapper"]` / `[data-barba="container"]`, `TrailerLightbox`). |
| `Navbar.tsx` | Renders the brand logo (`SITE_CONFIG.logoSrc` image when set, else inline `svg.a24Path1`/`a24Path2`), active links for `getCategories()` entries with `navVisible !== false`, and the Index dropdown (`[data-index-toggle]`) filtered to the current gallery/production category. |
| `DiscGalleryMain.tsx` | Renders the WebGL canvas mount, disc item DOM descriptors (`[data-disc-item]`), active title/meta HUD, and scroll/keyboard navigation instructions for any `CategoryDefinition`. |
| `ProductionMain.tsx` | Renders the production hero, synopsis, reviews, cast/credits, metadata (dynamically choosing `runtime` vs `episodes`), awards (6 pair slots + summary slot with arbitrary overflow), external links, poster/trailer trigger, same-category "Next" shelf (`[data-scroll-next]` with kicker attributes derived from `getRuntimeConfiguration().categories`), and conditional footer credit (`[data-scroll-next-credit]` from `SITE_CONFIG.credit`). |
| `NotFoundMain.tsx` | Renders the 404 view with a random catalog suggestion link and home link. |
| `TrailerLightbox.tsx` | Renders the dialog shell, controls (`data-lightbox-*`), and offline fallback container driven by `SITE_CONFIG.labels.lightbox`. |

React mounts **once** on initial page load (`src/main.tsx`). After handoff, the runtime owns animations, scroll state, WebGL canvas rendering, and Barba container swaps.

### 4. Runtime Bridge & Interactive Engine (`src/runtime/`)

- **`runtimeConfiguration.ts`** — Compiles a strictly typed, validated `RuntimeConfiguration` snapshot from `SITE_CONFIG`, including `counterStart`, `preloaderCaption`, `preloaderStartYear`, `consoleBanner`, navigation/gallery/shelf ARIA strings, normalized `categories` (each mapped to visual slot `'films'` or `'television'` plus `nextLabel` and `allLabel`), and `lightbox` labels.
- **`bootstrapEngine.ts`** — Calls `startExperienceCore(getRuntimeConfiguration())` idempotently, installs `localRouteResponder`, hooks metadata synchronization on navigation/popstate, and registers read-only diagnostics (`window.__A24_RUNTIME__` / `[A24 runtime]` warning prefix).
- **`experienceCore.js`** — Compiled interactive engine pinned by SHA-256 hash (`scripts/test-runtime.mjs`) and selector inventory (`docs/runtime-contract-inventory.json`). See [RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md) for full details and edit rules.

### 5. Build Plugin & Production Server

- **`vite.config.ts`** — Uses `appType: 'mpa'`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `vite-plugin-singlefile`, and the custom `routeStatusPlugin()`. Enforces exact preview host allowlists from `E2B_SANDBOX_ID` and optional `PREVIEW_ALLOWED_HOSTS`.
- **`vite.routePlugin.ts`** — Shared between `vite dev`, `vite preview`, and `vite build`:
  1. Injects `__SITE_*__` placeholder tokens into `index.html`: route configuration for the synchronous inline preloader script, `@font-face` declarations generated from `SITE_CONFIG.theme.fonts`, `<link rel="preload" as="font">` hints, `:root` `--brand-*` CSS custom properties generated from `SITE_CONFIG.theme.colors`, icons, default share image, and **route-specific** `<title>`, description, `og:*`, and `twitter:*` tags.
  2. In `dev` and `preview`, intercepts requests to return HTTP `200` for valid catalog routes and genuine HTTP `404` for unknown routes or missing static files (with header `X-A24-Route-Status`).
  3. On `closeBundle` during `npm run build`, emits:
     - `dist/index.html` (home route, single-file JS + CSS inlined)
     - `dist/<route>/index.html` for every non-root valid route, each with baked route-specific metadata
     - `dist/404.html` with 404 metadata
     - `dist/routes.json` manifest consumed by `server.mjs` and tests
     - `dist/_redirects` for Netlify/Cloudflare-style static hosts
- **`server.mjs`** — Zero-dependency Node HTTP server reading `dist/routes.json`. Serves static files from `dist/`, per-route HTML documents with `200`, `dist/404.html` with `404`, pre-negotiated Brotli/gzip compression, weak `ETag`/`304` revalidation, security headers, and strict path/method/URI validation.

---

## Styling model (`src/styles/site.css` + `--brand-*` tokens)

`src/styles/site.css` is the compiled visual stylesheet. Theme colors and typography are **not** manually duplicated in HTML or CSS when re-branding:

- `vite.routePlugin.ts` reads `SITE_CONFIG.theme.fonts` (`paragraph`, `eyebrow`, `heading`) and emits `@font-face` rules plus `<link rel="preload">` tags (when `preload: true`) into `<head>`.
- `vite.routePlugin.ts` reads `SITE_CONFIG.theme.colors` and `SITE_CONFIG.theme.textures` and emits `:root` variables (`--brand-black`, `--brand-grey`, `--brand-white`, `--brand-accent`, `--brand-font-heading`, `--brand-font-paragraph`, `--brand-font-eyebrow`, `--brand-font-weight-medium`, `--brand-texture-grain`, `--brand-texture-grid`).
- Structural CSS classes such as `.a24-logo` and layout/animation selectors are shared between `site.css`, React components, and `experienceCore.js` — treat them as internal contract identifiers rather than customer-facing branding.

---

## Authoritative boundary rules

1. **One data source:** Never hardcode brand copy, category names, route paths, or production fields inside React components or `index.html`.
2. **One DOM writer per concern:** React renders initial route HTML (and synthetic Barba responses). After boot, `experienceCore.js` owns runtime animations, active-disc states, scroll-next progression, and lightbox playback transitions.
3. **Internal technical identifiers stay stable:** Identifiers such as `.a24-logo`, `X-A24-Route-Status`, `X-A24-Synthetic-Route`, `a24-route-status`, `[a24-server]`, `[A24 runtime]`, `a24TrailerOpen`, and `__a24TrailerPopState` are internal implementation symbols pinned by automated tests or runtime hooks. They are not displayed to end users and do not need renaming during a re-brand.
4. **No unverified runtime edits:** Keep `experienceCore.js` untouched for content/brand work. Any necessary engine change requires updating `docs/runtime-contract-inventory.json`, updating the pinned SHA-256 in `scripts/test-runtime.mjs`, and passing the full verification matrix.
