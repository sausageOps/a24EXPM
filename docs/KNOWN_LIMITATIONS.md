# Known Limitations & Constraints

This register lists **only** current, verified constraints. Issues that have already been resolved (such as hardcoded trailer-lightbox labels, hardcoded `2012` preloader year, hardcoded A24/Ravi console banner, hardcoded Ravi footer signature SVG, hardcoded `data-scroll-next-kicker-*` strings, manual duplicate `@font-face` edits, fixed 2-category routing, and `vitest@3.2.7` security advisories) have been removed.

---

## 1. Interactive runtime (`src/runtime/experienceCore.js`)

- **Compiled, hash-pinned bundle without upstream source map:** `experienceCore.js` (`263,891` bytes, minified) is preserved from the self-hosted runtime rather than rewritten from scratch. Standard content, category, typography, color, label, preloader, credit, and console-banner changes require **no** edits to it. Deep behavioral changes (e.g. changing 3D disc geometry, transition choreography, or adding a third distinct transition preset beyond `'films'` / `'television'`) require careful audited runtime edits or a future ground-up runtime replacement.
- **Two visual/transition namespaces:** `SITE_CONFIG.categories` supports adding, removing, renaming, or replacing **any** number of categories (`1`, `2`, `3+`), and multiple categories can coexist freely. However, each category maps onto one of two runtime styling/transition presets: `'films'` or `'television'`.
- **Preloader counter format:** The rolling drum ticker in the preloader (`SITE_CONFIG.preloader.counterStart`) supports an empty string `''` or an optional leading `A` followed by 1–3 digits (`/^A?\d{1,3}$/`). Longer words or arbitrary prefixes fall back to `'0'` (and are rejected by `validate:content`).
- **Minor internal identifiers contain `a24`:** Technical symbols not shown to users — `.a24-logo`, `X-A24-Route-Status`, `X-A24-Synthetic-Route`, `a24-route-status`, `[a24-server]`, `[A24 runtime]`, `a24TrailerOpen`, `__a24TrailerPopState`, plus the unreached no-config fallback literals inside `experienceCore.js` — are intentionally kept for stability and automated test contracts (`responsive.spec.ts`, `security.test.ts`).

---

## 2. Build packaging & disk footprint

- **Single-file HTML bundle size:** `vite-plugin-singlefile` inlines the compiled JS (including Three.js, GSAP, Lenis, Barba, React) and CSS into `dist/index.html` (`~2.06 MB` uncompressed; `~627 KB` gzip; `~577 KB` Brotli).
- **Per-route HTML duplication on disk:** `vite.routePlugin.ts` emits a complete copy of the single-file document for every route (`dist/<route>/index.html` + `dist/404.html`) so static hosts and crawlers get genuine `200`/`404` status codes and baked route-specific metadata without JS execution. With 26 routes, `dist/` is **~63 MB** on disk (including `~9.7 MB` of `public/` media). For very large catalogs (hundreds of items), switch away from `vite-plugin-singlefile` to external hashed JS/CSS chunks so per-route HTML files shrink to a few kilobytes each.
- **Sub-path hosting not preconfigured:** Default routes and asset URLs assume deployment at a domain root (`/`). Hosting under a sub-path (e.g. `https://user.github.io/repo/`) requires configuring `base` in `vite.config.ts` and adjusting root-relative `/images/`, `/fonts/`, `/media/` references.

---

## 3. External trailer dependency

- **YouTube requires outbound internet access:** Every default visual asset, font, texture, and script is self-hosted and works offline. Only playing YouTube trailers connects to `www.youtube-nocookie.com` / `www.youtube.com`. When offline or blocked by CSP, `TrailerLightbox` gracefully shows its configurable offline fallback state.
- **No built-in video transcoding or streaming server:** If replacing YouTube trailers with local video files, optimize/encode files externally or host large media on a CDN.

---

## 4. Browser testing & QA boundaries

- **Chromium-only automation with software WebGL:** Automated E2E (`test:e2e`), visual regression (`test:visual` — 9 baselines), brand acceptance (`test:brand-acceptance`), and category acceptance (`test:category-acceptance`) run in headless Chromium (`@sparticuz/chromium` in CI) with SwiftShader software WebGL.
- **Not automated in CI:**
  - Safari (macOS/iOS WebKit) and Firefox (Gecko) rendering & scroll behavior
  - Real discrete/integrated/mobile GPU WebGL performance and shader compilation
  - Physical touch gestures (pinch, momentum flick, trackpad inertia)
  - Screen-reader voice output (VoiceOver, NVDA, JAWS)
  - Subjective motion/animation smoothness between frames
  - See [MANUAL_QA.md](MANUAL_QA.md) and [TESTING_AUDIT.md](TESTING_AUDIT.md) for the manual verification checklist.

---

## 5. Third-party licensing & provenance (deferred)

- **Reference A24 materials are not cleared for redistribution or commercial reuse:** Bundled A24 logos, film/TV stills, vector title marks, default fonts (`PPEiko`, `PPMuseum`, `PPNeueMontreal`), and upstream runtime design provenance remain unresolved and deferred to a separate legal/licensing review. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **GSAP license:** `gsap` (including `CustomEase`, `ScrollTrigger`, `SplitText`) uses the **GSAP standard license** (not MIT). Verify compliance for your intended deployment model.

---

## 6. Package manager note (npm 10.9 arborist)

- `npm ci` runs cleanly with zero flags on Node 20/22 (`npm 10.9.8`).
- When upgrading `vitest` directly under `npm 10.9.x`, npm's arborist can encounter an upstream peer-resolution crash (`Cannot read properties of null (reading 'edgesOut')`) while walking optional peer dependencies. Regenerating the lockfile with `npm install --package-lock-only --legacy-peer-deps` followed by standard `npm ci` works around the bug cleanly with zero peer mismatches (`npm ls --all` exits `0`).
