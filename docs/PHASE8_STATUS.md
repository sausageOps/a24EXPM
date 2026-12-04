# Phase 8 & Post-Phase-8 Status Matrix

This document reconciles the Phase 8 re-brandability work (merged in PR #8 at `44d94cb8333736f7a2b46e9e3888b8376fbef780`) with the **Post-Phase-8 Cleanup, Security Remediation, and Developer Handover** changes on the active branch.

No claim in this file exceeds what is implemented and verified by automated tests on the current repository state.

---

## Historical reconciliation summary

Earlier Phase 8 interim drafts tracked brand/category extraction while several items were still hardcoded or pending (e.g. hardcoded lightbox labels, hardcoded `2012` preloader year, hardcoded A24/Ravi ASCII console banner, hardcoded Ravi signature SVG import in `ProductionMain.tsx`, hardcoded `data-scroll-next-kicker-*` attributes, obsolete font CSS instructions, and 3 dev-only `vitest@3.2.7` advisories).

Those items are now resolved and reclassified accurately below.

---

## Verified capability matrix

### 1. Completed & verified

| Area | Implementation | Proof / Verification |
| --- | --- | --- |
| **Central brand configuration** | `SITE_CONFIG` (`brandName`, `homeCategoryId`, `logoSrc` / `svg`, `favicon`, `appleTouchIcon`, `notFoundMeta`) | `test:unit`, `test:components`, `test:brand-acceptance` (desktop/tablet/mobile) |
| **Central theme colors, fonts & textures** | `SITE_CONFIG.theme` (`colors`, `fonts.{paragraph,eyebrow,heading}`, `textures.{grain,grid}`) auto-injected by `vite.routePlugin.ts` (`@font-face`, `<link rel="preload">`, `:root --brand-*`) | `test:brand-acceptance`, `test:build`, `dev-metadata.mjs` |
| **Dynamic category registry** | `SITE_CONFIG.categories` (`CategoryDefinition[]`): add 3rd+ category, rename, remove, or replace **all** default categories (0 Film / 0 Television) | `test:category-acceptance` (`category-fixture`, `category-replacement`, `category-removal`) |
| **Derived shelf kicker attributes** | `ProductionMain.tsx` derives `data-scroll-next-kicker-film` & `-television` from `getRuntimeConfiguration().categories`; runtime reads `__runtimeConfig.categories[].nextLabel` | `ProductionMain.test.tsx`, `category-replacement.spec.ts` |
| **Configurable lightbox labels** | All dialog, play/pause/offline, maximize/minimize, and offline fallback labels read from `SITE_CONFIG.labels.lightbox` via `RuntimeConfiguration.lightbox` | `category-fixture.spec.ts`, `test:unit`, `test:components` |
| **Configurable preloader start year** | `SITE_CONFIG.preloader.startYear` (default `2012`, 4-digit integer `1000..9999`) wired through `runtimeConfiguration.ts` into `experienceCore.js` + `data-preloader-start-year` attribute | `siteConfig.test.ts`, `test:content`, `test:brand-acceptance` (`startYear: 2019`) |
| **Optional console banner (removed hardcoded A24/Ravi ASCII art)** | 5,428-char hardcoded banner removed from `experienceCore.js`; replaced with optional `SITE_CONFIG.consoleBanner` (default `''` — silent) | `siteConfig.test.ts`, `test:brand-acceptance` (asserts no Ravi/A24 banner logged) |
| **Configurable / optional footer credit** | `SITE_CONFIG.credit` (`CreditConfig \| null`): supports default Ravi signature SVG, custom local `logoSrc` image, custom inline `svg`, text-only (`svg: null`), or hidden (`enabled: false` / `null`) | `ProductionMain.test.tsx`, `test:content`, `test:brand-acceptance` (custom `logoSrc`) |
| **Optional production detail fields** | Synopsis, reviews, credits, runtime/episodes, awards, external links, trailer, and custom meta gracefully collapse/omit when absent | `optional-content.spec.ts` (1440px, 820px, 390px), `ProductionMain.test.tsx` |
| **Per-route HTTP status & metadata** | MPA mode across `vite dev`, `vite preview`, `vite build`, and `server.mjs`; genuine `200`/`404` status + route-specific `<title>`, `og:*`, `twitter:*` | `test:routes`, `test:servers`, `dev-metadata.mjs`, `test:security` |
| **Runtime integrity pin** | `experienceCore.js` SHA-256 (`080f17ea6c7bcd548488c02e40203f5eb04dd8187cf38243ded310b28ff4b9eb`, `263,891` bytes) + `docs/runtime-contract-inventory.json` | `test:runtime` |
| **Default A24 catalog & visual parity preserved** | All 24 records (12 Film, 12 Television), artwork, fonts, branding, layout, and animations preserved intact | `validate:content`, `test:visual` (9/9 baselines unchanged), `test:e2e` |
| **Dependency security remediation** | Upgraded `vitest` `3.2.7` → `4.1.12` (drops `tinypool@1.1.1`, updates `@vitest/mocker` to `4.1.12`); zero production dependency changes | `npm audit` (`0 vulnerabilities`), `npm ci`, full test suite |
| **Developer handover handbook** | `README.md` + 8 core docs under `docs/` updated, deduplicated, and aligned with current code/scripts | Direct repository inspection |

---

### 2. Partially supported

| Area | What works today | Current boundary |
| --- | --- | --- |
| **Multi-category styling presets** | Unlimited categories (`1`, `2`, `3+`), custom routes, custom labels, full replacement of defaults | Every category maps to one of two runtime visual/transition namespaces (`'films'` or `'television'`). |
| **Preloader ticker text** | Configurable via `SITE_CONFIG.preloader.counterStart` + `{brand}` caption + `startYear` | Counter drum accepts `''` or optional leading `A` + 1–3 digits (`/^A?\d{1,3}$/`); arbitrary words fall back to `'0'`. |
| **Offline media operation** | All UI, scripts, CSS, fonts, images, and disc/poster artwork are 100% self-hosted and work offline | YouTube trailer playback requires internet access (`TrailerLightbox` falls back to offline card when unreachable). |
| **Cross-browser verification** | Headless Chromium automated across desktop (`1440×900`), tablet (`820×1180`), and mobile (`390×844`) | Safari, Firefox, real GPU WebGL, physical touch hardware, and screen readers require manual QA ([MANUAL_QA.md](MANUAL_QA.md)). |

---

### 3. Still constrained (by design / architecture)

| Area | Constraint | Reference |
| --- | --- | --- |
| **Compiled runtime (`experienceCore.js`)** | Retained as a hash-pinned compiled bundle (`263,891` bytes); not rewritten from scratch. | [RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md) |
| **Single-file bundle duplication** | `vite-plugin-singlefile` produces `~2.06 MB` per route HTML (~63 MB total `dist/` for 26 routes). | [DEPLOYMENT.md](DEPLOYMENT.md), [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) |
| **Root-relative sub-path hosting** | Assumes deployment at domain root `/`; sub-path hosting requires configuring `base` in `vite.config.ts`. | [DEPLOYMENT.md](DEPLOYMENT.md) |
| **Internal `a24` technical symbols** | `.a24-logo`, `X-A24-Route-Status`, `X-A24-Synthetic-Route`, `[a24-server]`, `[A24 runtime]`, `a24TrailerOpen`, `__a24TrailerPopState` remain intentionally unchanged. | [RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md) |

---

### 4. Not implemented / explicitly deferred

| Item | Status | Notes |
| --- | --- | --- |
| **Replacing A24 dataset/branding with a new brand** | Deferred (out of scope) | Reference A24 catalog and visuals are intentionally kept intact as the default master copy. |
| **Legal / licensing review & asset clearance** | Deferred | Existing attribution/provenance notices in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) are preserved verbatim. No licenses have been purchased or claimed cleared. |
| **CMS / database backend or visual admin editor** | Not implemented | Content is managed in Git via typed TypeScript files (`src/data/siteConfig.ts`, `src/data/productions.ts`). |
| **Runtime rewrite from source** | Not implemented | Preserved compiled runtime with typed configuration bridge instead of risky rewrite. |
| **Non-Chromium CI runners (WebKit / Gecko)** | Not implemented | CI runs Chromium (`@sparticuz/chromium`) across 6 E2E shards + visual regression. |
| **Multi-locale / runtime language switcher (i18n)** | Not implemented | All labels are single-locale configurable via `SITE_CONFIG.labels`; multi-language routing is not built in. |
