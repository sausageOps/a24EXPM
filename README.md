# A24 Showcase — Developer Master Copy

Interactive 3D disc-gallery showcase built with **React 19**, **TypeScript 5.9**, **Vite 7**, and a self-hosted interactive runtime (`Three.js`, `GSAP`, `Lenis`, `@barba/core`).

The default dataset preserves the full 24-record **A24 Films & Television** catalog (12 Film, 12 Television), visuals, fonts, media, routes, and animations. All brand identity, typography, palette tokens, categories, navigation labels, preloader settings, optional footer credit, optional console banner, and catalog entries are centralized so a developer can maintain or re-brand the site without Arena or edits to compiled runtime code.

> **Third-party provenance & licensing notice:** Default reference media, brand marks, and fonts retain their existing provenance notices in [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md). Licensing clearance is deferred and is not implied by this repository. When launching a new brand, replace all reference assets and metadata with licensed or owned material.

---

## Requirements

- **Node.js** `20+` (CI runs **Node 22**, tested on `v22.22.3` with `npm 10.9.8`)
- **npm** `10+`
- Standard local checkout (`git clone ... && npm ci`) — no Arena platform dependency or external API keys required

---

## Quick start

```bash
npm ci               # install exact locked dependencies
npm run dev          # Vite dev server on http://localhost:3000 (binds 0.0.0.0)
```

Production build and server:

```bash
npm run build        # outputs dist/ (per-route HTML, 404.html, routes.json, _redirects)
npm start            # zero-dependency Node server (server.mjs) on http://0.0.0.0:3000
```

Preview the compiled build with Vite instead of `server.mjs`:

```bash
npm run preview      # http://localhost:4173 (binds 0.0.0.0)
```

For `server.mjs` configuration (`PORT`, `HOST`, `DIST_DIR`, `CACHE_MODE`), see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Key scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite 7 development server on `0.0.0.0:3000` with MPA route status handling and per-route metadata |
| `npm run build` | Build production `dist/` (single-file bundle + per-route `dist/<route>/index.html`, `404.html`, `routes.json`, `_redirects`) |
| `npm run build:static` | Run `npm run build` plus `scripts/prerender-routes.mjs` (adds `a24-prerendered-route` meta tag and `.nojekyll` for GitHub Pages) |
| `npm start` | Start `server.mjs` serving `dist/` with real HTTP 404s, Brotli/gzip, weak ETags, and security hardening |
| `npm run typecheck` | Type-check application source (`tsc --noEmit`) |
| `npm run typecheck:tests` | Type-check test suites (`tsc --noEmit -p tsconfig.tests.json`) |
| `npm run validate:content` | Validate `SITE_CONFIG`, `PRODUCTIONS`, routes, labels, and local asset references |
| `npm test` / `npm run test:fast` | Full fast gate: typechecks, content validation, Vitest unit/component tests, asset audit, SSR render, content & content-edit acceptance, runtime contract & hash pin, production build, dist/route/security checks |
| `npm run test:servers` | Build and verify routes, assets, security, and Vite host allowlist across `server.mjs`, `vite dev`, and `vite preview` |
| `npm run test:servers:nobuild` | Same as `test:servers` against an existing `dist/` |
| `npm run test:e2e` | Full Playwright Chromium E2E suite across desktop/mobile/tablet |
| `npm run test:visual` | Visual regression check against the 9 committed baseline screenshots |
| `npm run test:visual:update` | Regenerate committed visual baselines (only after an intentional visual change) |
| `npm run test:brand-acceptance` | Temporary-copy browser verification of custom brand name, logo, palette, fonts, preloader `startYear`, custom credit logo, and silent console banner |
| `npm run test:category-acceptance` | Temporary-copy browser verification of dev metadata, third category, optional content (1440/820/390px), full category replacement, and category removal |
| `npm run test:runtime` | Verify `experienceCore.js` SHA-256 hash, contract inventory (`docs/runtime-contract-inventory.json`), DOM contracts, and bootstrap lifecycle invariants |
| `npm run runtime:inventory` | Regenerate `docs/runtime-contract-inventory.json` (only after an audited runtime edit) |
| `npm run test:all` | Run `test:fast`, `test:servers:nobuild`, `test:e2e`, and `test:visual` |
| `npm audit` | Check dependency advisories against `package-lock.json` |

> **Linux Chromium note:** If your environment lacks system Playwright browser libraries, install/use bundled `@sparticuz/chromium` via `PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1 npm run test:e2e` (the default in CI).

---

## Project structure

```text
├── index.html                           # Static HTML shell with __SITE_*__ tokens
├── vite.config.ts                       # Vite 7 MPA config (singlefile, host allowlist)
├── vite.routePlugin.ts                  # Route status (200/404), @font-face/theme token injection, per-route HTML output
├── vitest.config.ts                     # Vitest 4 projects: unit, components, http, build
├── playwright.config.ts                 # Playwright projects: chromium-desktop, visual
├── server.mjs                           # Zero-dependency Node production HTTP server
├── public/
│   ├── fonts/                           # Local WOFF2 fonts referenced by SITE_CONFIG.theme.fonts
│   ├── images/                          # Shared brand, OG, favicon, webclip, texture assets
│   └── media/                           # Per-production artwork (films/<slug>/, television/<slug>/)
├── src/
│   ├── main.tsx                         # Client entrypoint: mounts React and bootstraps runtime
│   ├── App.tsx                          # Top-level route shell wrapper
│   ├── types/production.ts              # ProductionRecord, PageMetaConfig, artwork/credit/link types
│   ├── data/
│   │   ├── siteConfig.ts                # Authoritative brand, theme, fonts, categories, routes, labels, preloader, credit, consoleBanner
│   │   ├── productions.ts               # Authoritative 24-record catalog (12 Film, 12 Television)
│   │   └── signatureSvg.ts              # Default inline footer credit signature SVG data
│   ├── lib/
│   │   ├── productions.ts               # Pure selectors, filters, formatters, fallback metadata builders
│   │   ├── router.ts                    # Route normalisation, resolution, ROUTE_PATHS, document meta sync
│   │   └── localRouteResponder.tsx      # Intercepts Barba same-origin fetches to render live React routes
│   ├── components/
│   │   ├── PageShell.tsx                # Shared layout: Navbar, Barba container, TrailerLightbox
│   │   ├── Navbar.tsx                   # Brand logo (image or inline SVG), dynamic category nav, Index dropdown
│   │   ├── DiscGalleryMain.tsx          # Gallery view markup consumed by the 3D disc-carousel runtime
│   │   ├── ProductionMain.tsx           # Detail page view, optional sections, category shelf, optional footer credit
│   │   ├── NotFoundMain.tsx             # 404 view with random catalog pick
│   │   └── TrailerLightbox.tsx          # Offline-resilient YouTube/local video lightbox shell
│   ├── runtime/
│   │   ├── runtimeConfiguration.ts      # Typed bridge from SITE_CONFIG to experienceCore.js
│   │   ├── bootstrapEngine.ts           # Idempotent runtime startup, lifecycle hooks, diagnostics
│   │   ├── experienceCore.js            # Hash-pinned compiled interactive runtime (Three.js/GSAP/Lenis/Barba)
│   │   └── experienceCore.d.ts          # TypeScript signature for startExperienceCore
│   └── styles/site.css                  # Compiled stylesheet driven by :root --brand-* tokens
├── scripts/                             # Validators, asset scanner, server/runtime/acceptance test runners
├── tests/                               # Vitest (unit, components, http, build) & Playwright (e2e, acceptance)
└── docs/                                # Complete developer handbook & historical phase audits
```

---

## Replacing brand & content (overview)

You do **not** need to edit React components or `experienceCore.js` for a standard re-brand:

1. **Brand, theme, fonts, categories, labels, preloader, footer credit, console banner:** edit `src/data/siteConfig.ts`.
   - Set `brandName`, `logoSrc` (for a local raster/SVG image; leave `''` to render `SITE_CONFIG.svg.a24Path1` / `a24Path2`), `favicon`, `appleTouchIcon`, and `homeCategoryId`.
   - Set `theme.fonts` (`paragraph`, `eyebrow`, `heading` files under `public/fonts/`), `theme.colors` (`black`, `grey`, `white`, `brand`), and `theme.textures` (`grain`, `grid`) — injected automatically as `@font-face`, preload hints, and `:root` `--brand-*` variables at dev/build time by `vite.routePlugin.ts`.
   - Edit `categories` to rename, add, remove, or fully replace galleries (matching `homeCategoryId` to the category whose `path` is `'/'`).
   - Set `preloader.counterStart` (`''` or optional `A` + 1–3 digits), `preloader.captionTemplate`, and `preloader.startYear` (4-digit integer, default `2012`).
   - Configure `credit` (`enabled: false` or `null` to hide, `logoSrc` for a custom local logo, `svg` for inline SVG, or `svg: null` for text-only).
   - Optionally set `consoleBanner` (empty string `''` by default — no banner is logged).
2. **Catalog items:** edit `src/data/productions.ts` and drop local artwork into `public/media/`.
3. **Verify:** run `npm run validate:content && npm test`.

See [docs/CONTENT_EDITING.md](docs/CONTENT_EDITING.md) and [docs/ASSET_MANAGEMENT.md](docs/ASSET_MANAGEMENT.md) for step-by-step TypeScript examples.

---

## Routing, 404s, and security

With the default catalog, there are **26 valid routes**: `/`, `/television`, and 24 `/production/<slug>` pages. All three server modes disable silent SPA fallback (`appType: 'mpa'`) and return genuine HTTP status codes:

| Server | Valid route | Unknown route | Missing asset |
| --- | --- | --- | --- |
| `npm run dev` (`:3000`) | `200` + route-specific `<title>`/OG meta | `404` + app 404 shell | `404` |
| `npm run preview` (`:4173`) | `200` + route-specific `<title>`/OG meta | `404` + app 404 shell | `404` |
| `npm start` (`server.mjs`, `:3000`) | `200` + route-specific `<title>`/OG meta | `404` + `dist/404.html` | `404` |

Security controls include:
- Exact Vite host allowlist (`vite.config.ts`) driven by `E2B_SANDBOX_ID` and optional `PREVIEW_ALLOWED_HOSTS` (rejects foreign hosts and wildcards with `403`).
- `server.mjs` enforces `GET`/`HEAD` only (`405`), encoded/raw path traversal blocking (`403`), null-byte/malformed URI rejection (`400`), confinement to `dist/`, and baseline security headers.

---

## Developer documentation handbook

### Core handbook (start here)

| Document | Contents |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System boundaries, data flow, routing layers, React vs runtime ownership, build pipeline |
| [docs/CONTENT_EDITING.md](docs/CONTENT_EDITING.md) | Editing/replacing brand identity, categories, labels, preloader, footer credit, console banner, and productions |
| [docs/ASSET_MANAGEMENT.md](docs/ASSET_MANAGEMENT.md) | Managing `public/media/`, `public/images/`, central font configuration, `check-assets`, and optimization |
| [docs/RUNTIME_ARCHITECTURE.md](docs/RUNTIME_ARCHITECTURE.md) | `experienceCore.js` boundaries, `RuntimeConfiguration` bridge, hash pinning, lifecycle, and edit policy |
| [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md) | Local setup, daily workflow, full command reference, debugging, and CI overview |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Node (`server.mjs`), Netlify, Vercel, S3/CloudFront, and GitHub Pages deployment & production checklist |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | Accurate register of current constraints, browser test boundaries, bundle size, and third-party trailers |
| [docs/PHASE8_STATUS.md](docs/PHASE8_STATUS.md) | Verified Phase 8 + post-Phase-8 status matrix: Completed vs Partially supported vs Still constrained vs Not implemented |

### Supporting references & historical audits

| Document | Contents |
| --- | --- |
| [docs/CONTENT_ARCHITECTURE.md](docs/CONTENT_ARCHITECTURE.md) | Detailed schema, selector helpers, and consumer map |
| [docs/RUNTIME_DOM_CONTRACT.md](docs/RUNTIME_DOM_CONTRACT.md) | Selector-level DOM contract between React and `experienceCore.js` |
| [docs/RUNTIME_OPERATIONS.md](docs/RUNTIME_OPERATIONS.md) | Runtime diagnostics, contract inventory generation, and maintenance procedures |
| [docs/ROUTING.md](docs/ROUTING.md) | Route normalisation, Barba interception, trailing slash handling, and 404 layers |
| [docs/TESTING.md](docs/TESTING.md) | Test pyramid, debugging failures, adding tests, and GitHub Actions workflow |
| [docs/VISUAL_REGRESSION.md](docs/VISUAL_REGRESSION.md) | The 9 Playwright visual baselines, determinism controls, and update policy |
| [docs/EXTERNAL_DEPENDENCY_AUDIT.md](docs/EXTERNAL_DEPENDENCY_AUDIT.md) | Inventory of all outbound host references in source |
| [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) | Third-party attribution, provenance, and unresolved licensing status |
| [docs/TESTING_AUDIT.md](docs/TESTING_AUDIT.md), [docs/MANUAL_QA.md](docs/MANUAL_QA.md), [docs/ACCESSIBILITY_AUDIT.md](docs/ACCESSIBILITY_AUDIT.md), [docs/PERFORMANCE_AUDIT.md](docs/PERFORMANCE_AUDIT.md), [docs/VISUAL_PARITY_AUDIT.md](docs/VISUAL_PARITY_AUDIT.md), [docs/VISUAL_CORRECTIONS.md](docs/VISUAL_CORRECTIONS.md), [docs/CONTENT_AUDIT.md](docs/CONTENT_AUDIT.md), [docs/PHASE7_AUDIT.md](docs/PHASE7_AUDIT.md) | Historical phase audit records and remaining manual QA items |
