# Third-party notices and provenance

This project is a **technical reconstruction / study** of the A24 website
experience originally published at <https://a24.raviklaassens.com/>. It is not
an official A24 product.

Nothing below grants a licence. Items marked ⚠ require permission before any
public redistribution or commercial use.

---

## 1. Original work and compiled runtime

| Item | Provenance | Status |
| --- | --- | --- |
| Original website design, layout, copy and interaction system | <https://a24.raviklaassens.com/> — "An experiment by Ravi Klaassens" (credit link kept in `siteConfig.credit`) | ⚠ © the original author. Reuse/redistribution requires permission |
| `src/runtime/experienceCore.js` (disc gallery, disc-flip/flight transitions, dissolve, trailer lightbox, 404 shelf, debug HUD) | Ported from the original site's compiled runtime; adapted to a module entry point (`startExperienceCore`), otherwise unmodified in Phase 1 | ⚠ Derived work — same permission requirement |
| CSS (`src/styles/site.css`) and page markup | Reconstructed from the original design | ⚠ Same as above |

The credit link (`www.raviklaassens.com`) is user-visible and **must not be
removed** while the derived design remains in use.

---

## 2. JavaScript / TypeScript libraries

| Package | Version | Licence | Notes |
| --- | --- | --- | --- |
| three | 0.178.0 | MIT | WebGL renderer, disc rendering |
| react / react-dom | 19.2.6 | MIT | UI shell |
| @barba/core | 2.10.3 | MIT | Page transitions (© Luigi De Rosa, Thierry Michel, Xavier Foucrier) |
| lenis | 1.3.30 | MIT | Smooth scroll (not modified, no extra scroll controller added) |
| gsap | 3.15.0 | **GreenSock "Standard no-charge" licence** (`gsap.com/standard-license`), now maintained by Webflow | **Not MIT.** Free for most uses, but some commercial/bundled use requires a paid licence — verify for your distribution |
| clsx | 2.1.1 | MIT | class name helper |
| tailwind-merge | 3.4.0 | MIT | class merging |
| tailwindcss / @tailwindcss/vite | 4.1.17 | MIT | styling toolchain |
| vite / vite-plugin-singlefile | 7.3.7 / 2.3.0 | MIT | build tooling |
| @vitejs/plugin-react | 5.1.1 | MIT | React fast refresh |
| typescript | 5.9.3 | Apache-2.0 | type checking |

Licence texts remain in `node_modules/<package>/LICENSE*` and must be preserved
in any redistribution.

---

## 3. Fonts

| File | Foundry | Status |
| --- | --- | --- |
| `public/fonts/PPNeueMontreal-Medium.woff2` | Pangram Pangram (PP Neue Montreal) | ⚠ Commercial typeface. Self-hosting/redistribution requires a webfont licence from the foundry |
| `public/fonts/PPEiko-Regular.woff2` | Pangram Pangram (PP Eiko) | ⚠ Same |
| `public/fonts/PPMuseum-Regular.woff2` | Pangram Pangram (PP Museum) | ⚠ Same |

These are **not** open-source fonts. No licence file is present in the
repository, so the licence status is **unverified** — this is the highest-risk
rights item before public deployment.

---

## 4. Artwork and media

| Item | Provenance | Status |
| --- | --- | --- |
| 72 WebP files in `public/media/**` (disc artwork, vector/key art, trailer stills) | Captured from the original site, which serves A24's published artwork | ⚠ © A24 and the respective production companies. Permission required for public redistribution |
| `public/images/*` (social card, favicon, webclip, grain/grid tiles) | Same | ⚠ Same |
| A24 wordmark (SVG paths in `src/data/siteConfig.ts`) | A24 trademark | ⚠ Trademark use — not licensed by this repository |
| Author signature SVG (`src/data/signatureSvg.ts`) | From the original site (author's signature) | ⚠ © original author |

---

## 5. External integrations

| Integration | Terms | Note |
| --- | --- | --- |
| YouTube trailer embeds (`youtube.com/iframe_api`, `youtube-nocookie.com/embed/...`) | YouTube Terms of Service; trailer content © the studios | Loaded only when a visitor opens a trailer. `youtube-nocookie.com` is used for the embed |
| Streaming / retail links (Apple TV, Prime Video, Disney+, Netflix, SkyShowtime, HBO, Amazon, Criterion, shop.a24films.com) | Platform terms; names and marks belong to their owners | Plain outbound links, no embedding or scraping |
| Film titles, cast/crew credits, review quotes | © respective rights holders | Editorial metadata reproduced from the original catalogue |

No paywalls are bypassed, no protected media is copied, and no DRM-protected
stream is embedded.

---

## 6. Summary of unresolved rights items

Before making this repository public or deploying it commercially, resolve:

1. **Font licences** (Pangram Pangram) — no licence evidence in the repo.
2. **Artwork and stills** © A24 / production companies.
3. **Original site design and runtime** © Ravi Klaassens — permission required.
4. **A24 trademark** usage (wordmark, brand name).
5. **GSAP licence tier** for the intended distribution.

This document does not claim ownership of any third-party material and keeps
required attribution intact (author credit link, library licences, platform
links).

## Phase 3 runtime audit supplement

The existing compiled runtime is retained byte-identically to `ea1bbdc`; its
module wrapper predates this phase. Its console attribution explicitly says
© 2026 Ravi Klaassens and describes an unofficial, non-commercial passion
project. No original source/source map, upstream build recipe or permission to
redistribute the derived runtime was established by this audit. Minified-code
possession and this documentation do not confer rights. Dependency licences
must be reviewed independently of design, font and media permissions.

Development-only `linkedom` (version pinned in package-lock.json) is ISC-licensed;
its dependency notices remain in node_modules. It parses SSR markup for runtime
contract tests and is not imported into the browser application. No new
production runtime dependency was added. For runtime library roles, provenance,
configuration restrictions and maintenance boundaries see
[RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md).
The bootstrap test also declares the already-installed `esbuild` version as a
direct development dependency (MIT); instrumented bundling is test-only.
