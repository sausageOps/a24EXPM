# Runtime Architecture

This document defines the boundary between the maintainable React/TypeScript application and the self-hosted compiled interactive runtime (`src/runtime/experienceCore.js`), including its typed configuration bridge, startup sequence, ownership rules, SHA-256 hash chain, and maintenance policy.

For selector-level DOM details, see [RUNTIME_DOM_CONTRACT.md](RUNTIME_DOM_CONTRACT.md). For diagnostic commands and inventory regeneration, see [RUNTIME_OPERATIONS.md](RUNTIME_OPERATIONS.md).

---

## Module layout (`src/runtime/`)

| File | Role |
| --- | --- |
| `runtimeConfiguration.ts` | Builds the typed `RuntimeConfiguration` snapshot from `SITE_CONFIG` (with bounds validation and safe fallbacks). |
| `bootstrapEngine.ts` | Idempotent browser boot wrapper: registers `localRouteResponder`, starts `experienceCore.js`, binds metadata sync on navigation/popstate, and installs read-only diagnostics. |
| `experienceCore.js` | Hash-pinned compiled interactive engine (`263,891` bytes; current SHA-256 `080f17ea6c7bcd548488c02e40203f5eb04dd8187cf38243ded310b28ff4b9eb`). Drives the preloader, Three.js 3D disc carousel, GSAP reveals, Lenis smooth scroll, Barba transitions, next-item shelf, and YouTube trailer lightbox. |
| `experienceCore.d.ts` | TypeScript declaration exporting `startExperienceCore(config?: Partial<RuntimeConfiguration>): void`. |

---

## Typed runtime configuration bridge (`RuntimeConfiguration`)

All customer-facing text and branding that the runtime renders or logs flows through `getRuntimeConfiguration()` in `src/runtime/runtimeConfiguration.ts`:

```ts
export interface RuntimeConfiguration {
  counterStart: string;               // '' / '0' / optional 'A' + 1–3 digits
  preloaderCaption: string;           // SITE_CONFIG.preloader.captionTemplate with {brand} expanded
  preloaderStartYear: number;         // 4-digit integer (1000–9999); fallback: current year; default: 2012
  consoleBanner: string;              // optional startup console banner; default: '' (silent)
  homeAriaLabel: string;              // `${brandName} home`
  indexLabel: string;                 // Index button / fallback label
  navigationAriaLabel: string;        // Primary nav accessible name
  galleryStarsLabel: string;          // Review rating accessible label
  galleryRoleDescription: string;     // Carousel ARIA roledescription
  shelfBackLabel: string;             // Next-item shelf fallback back label
  galleryHelp: string;                // Screen-reader / keyboard gallery instruction
  galleryAriaLabel: string;           // Gallery region accessible name
  galleryPositionAnnouncement: string;// Live-region template on active disc change
  categories: Array<{
    contentCategory: string;
    path: string;
    namespace: 'films' | 'television';
    nextLabel: string;
    allLabel: string;
  }>;
  lightbox: {
    dialogLabel: string;
    pause: string;
    play: string;
    offline: string;
    maximize: string;
    minimize: string;
    offlineHeading: string;
    offlineMessage: string;
  };
}
```

### Key behaviors

- **Lightbox labels are configurable:** Initial markup in `TrailerLightbox.tsx` and runtime state toggles (`pause`, `play`, `offline`, `maximize`, `minimize`, `offlineHeading`, `offlineMessage`, `dialogLabel`) all read from `SITE_CONFIG.labels.lightbox` via `RuntimeConfiguration.lightbox`. *(Earlier Phase 3 notes claiming lightbox labels were hardcoded are obsolete.)*
- **Preloader start year is configurable:** `experienceCore.js` reads `__runtimeConfig.preloaderStartYear` (validated 4-digit integer, defaulting to `2012` in `SITE_CONFIG.preloader.startYear`) and sets `data-preloader-start-year` on `[data-preloader]` alongside `data-preloader-start`. When `startYear >= currentYear`, the rolling drum counter safely displays `startYear` without throwing.
- **Console banner is silent by default:** The original ~5.4 KB hardcoded A24/Ravi ASCII console banner has been removed from `experienceCore.js`. It is replaced by `if (__runtimeConfig.consoleBanner) console.log(__runtimeConfig.consoleBanner);`. Default `SITE_CONFIG.consoleBanner` is `''`.
- **Category mapping fails closed:** Unknown categories do not guess routes from string heuristics. Every configured category maps explicitly onto one of the runtime's two transition/styling namespaces (`'films'` or `'television'`).
- **Shelf kickers come from config:** Both `experienceCore.js` (`__runtimeConfig.categories[].nextLabel`) and `ProductionMain.tsx` (`data-scroll-next-kicker-film` / `data-scroll-next-kicker-television`) derive kicker labels from `getRuntimeConfiguration().categories` with zero duplicated JSX strings.
- **Footer credit is null-safe:** `experienceCore.js` guards `[data-scroll-next-credit]` lookups before animating, so disabling or omitting `SITE_CONFIG.credit` removes the element without console errors.

---

## Startup lifecycle and ownership

1. **`index.html` inline preload script (synchronous):** Reads route metadata injected by `vite.routePlugin.ts` (`__SITE_*__` tokens) before first paint so initial preloader gating and theme/font variables exist immediately.
2. **React initial render (`src/main.tsx`):** Resolves `window.location.pathname` via `resolveRoute()`, syncs `document.title` and `<meta>` tags via `syncDocumentMetadata()`, and mounts `<App />` (`<PageShell />`).
3. **Runtime bootstrap (`bootstrapEngine.ts`):**
   - Guards against double initialization (idempotent even if called twice in tests or HMR).
   - Installs `localRouteResponder.tsx` so Barba same-origin fetches (`X-Barba` header) are rendered synchronously in memory by React (`renderToStaticMarkup`, tagged `X-A24-Synthetic-Route: 1`) instead of re-fetching the ~2 MB HTML shell over HTTP.
   - Calls `startExperienceCore(getRuntimeConfiguration())`.
   - Keeps `syncDocumentMetadata()` hooked across Barba view switches and browser `popstate` events.
4. **Ownership rule (single DOM writer):**
   - **React owns** initial route markup and synthetic Barba HTML documents.
   - **Runtime owns** WebGL canvas rendering, active-disc HUD updates, GSAP animations, Lenis scroll, Barba container swaps, shelf scroll progression, and lightbox playback controls after startup.
   - Never attach React state/effects that mutate the same live DOM attributes owned by `experienceCore.js` after boot.

---

## Internal identifiers vs. user-facing branding

A small number of technical identifiers inside `experienceCore.js` and the surrounding shell still contain `a24` or `A24` for stability and test compatibility:

| Identifier | Location | Why kept |
| --- | --- | --- |
| Default inline fallback literals (`'A24 home'`, `'A24'`, `'A24 {page}'`) | `src/runtime/experienceCore.js` | Only reached if `startExperienceCore()` is invoked with no config object; normal boot always supplies `getRuntimeConfiguration()`. |
| Provenance comment header | `src/runtime/experienceCore.js` line 1 | Preserves compiled bundle provenance notice. |
| Window/history keys (`a24TrailerOpen`, `__a24TrailerPopState`) | `src/runtime/experienceCore.js` | Internal trailer popstate flags; invisible to users. |
| CSS class `.a24-logo` | `src/styles/site.css`, `src/components/Navbar.tsx` | Layout hook asserted by `tests/e2e/responsive.spec.ts`. |
| Diagnostic/header tags (`[A24 runtime]`, `X-A24-Route-Status`, `X-A24-Synthetic-Route`, `a24-route-status`, `[a24-server]`) | `bootstrapEngine.ts`, `server.mjs`, `vite.routePlugin.ts`, `localRouteResponder.tsx` | Internal ops/test signals (`X-A24-Route-Status` is asserted by `tests/http/security.test.ts`). |

---

## Runtime dependencies and licensing notice

Check installed versions and licenses against `package-lock.json` and each package's `LICENSE` file:
- `three` (MIT), `@barba/core` (MIT), `lenis` (MIT), `react` / `react-dom` (MIT)
- `gsap` including `CustomEase`, `ScrollTrigger`, `SplitText` (**GSAP standard license — not MIT**)
- `linkedom` (ISC, dev-only DOM parser used by contract tests; does not test WebGL or layout)

npm package licenses do **not** clear original reference artwork, fonts, brand marks, or upstream interactive design. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## SHA-256 hash pin and audited change log

`scripts/test-runtime.mjs` pins the exact SHA-256 digest of `src/runtime/experienceCore.js`, and `docs/runtime-contract-inventory.json` records every DOM selector/attribute referenced by the runtime.

| Change | Before SHA-256 | After SHA-256 | Bytes (after) | Summary |
| --- | --- | --- | --- | --- |
| Category fallback fail-closed | `e84197b094f9eb692161871ace5b08e8d7baca148f5ee933728d432d347519b1` | `25a96797a90c9ae64cb16913d52bcad0ac963573da7bf5ac50dccd49d1b1aff9` | — | Unknown categories fail closed instead of guessing routes from words. |
| Runtime label hook | `25a96797a90c9ae64cb16913d52bcad0ac963573da7bf5ac50dccd49d1b1aff9` | `6f283f4c53bfd32dc5aa5323e2eaa64ed4132a53db74c8c339d1e26cfec20718` | — | Passed configured accessible names, Index fallback, shelf fallback, gallery announcement, lightbox labels, and preloader counter start into existing paths. |
| Optional gallery fields & ARIA labels | `6f283f4c53bfd32dc5aa5323e2eaa64ed4132a53db74c8c339d1e26cfec20718` | `41e2672f02bb37d47341eb2ef05f8cf30625ab5a880509624b7123893b595ddd` | `269,071` | Toggled empty credit panels cleanly and consumed configured navigation, carousel, and rating names. |
| Post-Phase-8 branding cleanup | `41e2672f02bb37d47341eb2ef05f8cf30625ab5a880509624b7123893b595ddd` | `080f17ea6c7bcd548488c02e40203f5eb04dd8187cf38243ded310b28ff4b9eb` | `263,891` | (1) Replaced hardcoded `from:2012` preloader year with `__runtimeConfig.preloaderStartYear` (fallback: current year); (2) emitted `data-preloader-start-year` alongside `data-preloader-start`; (3) replaced the 5,428-char hardcoded A24/Ravi ASCII console banner with `if(__runtimeConfig.consoleBanner)console.log(__runtimeConfig.consoleBanner);`. |

### Edit policy for `experienceCore.js`

Do **not** edit `experienceCore.js` for normal content, styling, font, or branding updates. If a targeted engine edit is strictly unavoidable:
1. Keep the diff surgical and verify `node --check src/runtime/experienceCore.js`.
2. Record before/after byte sizes and SHA-256 hashes (`sha256sum src/runtime/experienceCore.js`).
3. Regenerate the contract inventory (`npm run runtime:inventory`).
4. Update the pinned SHA-256 in `scripts/test-runtime.mjs`.
5. Run `npm test`, `npm run test:brand-acceptance`, `npm run test:category-acceptance`, `npm run test:e2e`, and `npm run test:visual` to confirm zero regressions.
6. Append a row to the change log table above.
