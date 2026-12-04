# External dependency audit — Phase 1

Scope: prove that the original website (`a24.raviklaassens.com`) is **not** an
asset host for this implementation, and document every remaining external
dependency with a decision.

Method: source scan + production-bundle scan (`scripts/check-assets.mjs`,
including `dist/index.html`), HTTP requests against dev, preview and production
servers, and runtime inspection of the minified `experienceCore.js`.

---

## 1. Rendering independence — result

| Category | Hosted locally | Verified by |
| --- | --- | --- |
| JavaScript / CSS | yes — bundled into `dist/index.html` | no external `<script>`/`<link>` in `index.html`; bundle scan |
| Fonts (3 × `woff2`) | yes — `public/fonts/` | 200 + `font/woff2` over HTTP |
| Artwork (72 × WebP: disc art, vector art, trailer stills) | yes — `public/media/` | 200 + `image/webp` over HTTP |
| UI images / textures (5 files + inline SVG/base64) | yes — `public/images/`, `src/data/signatureSvg.ts` | 200 + correct MIME |
| Procedural disc textures, shaders, Web Worker | generated in-browser from a Blob | `new Worker(URL.createObjectURL(new Blob(...)))` |
| Three.js, GSAP, Barba, Lenis | npm packages, bundled | `package.json` + bundle markers |
| Analytics / tracking | none exists | grep for gtag/GA/Sentry/PostHog/etc. → 0 hits |
| WebSockets / EventSource | none exists | grep → 0 hits |

**80/80 referenced local assets exist and load with the correct MIME type.**
No request to the original host is required to render or operate the site.

---

## 2. Remaining external dependencies

| Dependency | Host | Purpose | Runtime criticality | Decision | Verification |
| --- | --- | --- | --- | --- | --- |
| YouTube IFrame API | `www.youtube.com` | Loads `iframe_api` **only when a trailer is opened**; the lightbox builds a player through it | **Optional.** The galleries, production pages and transitions work without it; the trailer player cannot | Keep — intentional external integration (no trailer media is stored locally; `trailerLocalVideoUrl` count is 0) | Script injected on demand from `experienceCore.js`; no request on page load |
| YouTube embeds (privacy-enhanced) | `www.youtube-nocookie.com` | `<iframe>` source for the trailer player (`/embed/<id>`) | **Optional.** Only while the lightbox is open | Keep — intentional, third-party content | Built in `experienceCore.js`; requires network only on user action |
| Trailer links | `www.youtube.com` | `trailer.youtubeId` values in `src/data/productions.ts` (the runtime builds the player/embed URL from the id; no full URL is stored) | Not critical — navigation targets | Keep — content reference | Data audit: 24 ids, all inside production records |
| Streaming destinations | `tv.apple.com`, `www.primevideo.com`, `www.disneyplus.com`, `www.netflix.com`, `www.skyshowtime.com`, `www.hbo.com` | "WATCH ONLINE" CTAs | Not critical — **external navigation destination** | Keep — legitimate outbound links; do not treat as broken infrastructure | Rendered as `<a href>` in `ProductionMain`; no fetch |
| Commerce destinations | `shop.a24films.com`, `www.amazon.com`, `www.criterion.com` | "GET IN BLU-RAY" / physical-media CTAs | Not critical — external navigation destination | Keep | Same as above |
| Author credit | `www.raviklaassens.com` | Credit line in the footer / `siteConfig.credit` | Not critical — attribution | Keep — attribution of the original work | `<a href>` only |
| SVG namespaces | `www.w3.org` | `xmlns="http://www.w3.org/2000/svg"` attributes | None — identifiers, not URLs | Keep | No request is made for namespace URIs |
| Library documentation URLs | `gsap.com`, `react.dev` | Strings inside library error messages in the bundle | None | Keep — never fetched | Appear only in `dist/index.html` as message text |

Classification summary: 1× optional external service integration (YouTube),
1× external media embed host, ~14× external navigation destinations,
1× documentation/attribution, 0× analytics or tracking, 0× essential runtime
dependency.

---

## 3. Removed / avoided dependencies

- **No original-host assets.** Nothing loads from `a24.raviklaassens.com`;
  the only reference is the credit hyperlink.
- **No remote fonts, CSS, or scripts.** All typography and styling ship locally.
- **No analytics or tracking SDKs.** None were present; nothing to remove.
- **No iframes on load.** The trailer iframe is created on demand.

---

## 4. Verification commands

```bash
npm run test:assets     # existence of every referenced local asset + host list
npm run build && npm run test:routes   # 80 assets served 200 with correct MIME
```

`npm run test:assets` prints the external-host inventory with reference counts,
so drift is visible in CI. The root-level `EXTERNAL_DEPENDENCY_AUDIT.md` is the
earlier Phase-0 document and is kept for history; this file is authoritative for
Phase 1.
