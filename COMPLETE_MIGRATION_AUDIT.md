# COMPLETE MIGRATION AUDIT — `https://a24.raviklaassens.com/`

## 1. Original Website Overview & Provenance
- **Target Reference:** `https://a24.raviklaassens.com/`
- **Project Nature:** An interactive, WebGL-driven filmography & television catalog experience celebrating A24 productions, designed and developed by Ravi Klaassens (exported from Webflow CMS into a static Astro build with custom Three.js, GSAP, Lenis, and Barba.js runtime controllers).
- **Local Master Copy Architecture:** Independently maintainable React 19 + TypeScript + Vite 7 application in the current project workspace, owning 100% of its fonts, UI textures, icons, 72 production artworks, stylesheets, editable catalog data (`src/data/productions.ts`, `src/data/siteConfig.ts`), modular React views (`src/components/*`), in-memory SPA route HTML responder (`src/lib/localRouteResponder.tsx`), and interactive WebGL/GSAP runtime (`src/runtime/*`).

---

## 2. Complete Route & Page Inventory (26 Sitemap Routes + Custom 404)

All publicly accessible routes discovered via `robots.txt`, `sitemap.xml`, JSON-LD `CollectionPage` item lists, `<nav>` Index dropdowns, and `data-scroll-next-list` elements:

### 2.1 Primary Catalog Galleries (2 Routes)
| Route | Barba Namespace | Page Title | Content Summary |
|---|---|---|---|
| `/` | `films` | `A24 — Films` | Interactive 3D optical disc carousel featuring 12 A24 films (`Backrooms` through `Ex Machina`), live left-rail metadata panel (`DIRECTED BY`, `YEAR`, `STARRING`), dual press review star ratings & quotes, and expandable `Index` dropdown. |
| `/television` | `television` | `A24 — Television` | Interactive 3D optical disc carousel featuring 12 A24 television series (`Hazbin Hotel` through `Random Acts of Flyness`), live left-rail metadata panel, dual press review quotes, and dynamically synchronized Television `Index` dropdown. |

### 2.2 Film Production Detail Pages (12 Routes)
1. `/production/backrooms` — *Backrooms* (2026, dir. Kane Parsons)
2. `/production/the-invite` — *The Invite* (2026, dir. Olivia Wilde)
3. `/production/tony` — *Tony* (2026, dir. Matt Johnson)
4. `/production/marty-supreme` — *Marty Supreme* (2025, dir. Josh Safdie)
5. `/production/the-smashing-machine` — *The Smashing Machine* (2025, dir. Benny Safdie)
6. `/production/the-brutalist` — *The Brutalist* (2024, dir. Brady Corbet)
7. `/production/the-zone-of-interest` — *The Zone of Interest* (2023, dir. Jonathan Glazer)
8. `/production/everything-everywhere-all-at-once` — *Everything Everywhere All at Once* (2022, dir. Daniel Kwan, Daniel Scheinert)
9. `/production/uncut-gems` — *Uncut Gems* (2019, dir. Josh Safdie, Benny Safdie)
10. `/production/hereditary` — *Hereditary* (2018, dir. Ari Aster)
11. `/production/lady-bird` — *Lady Bird* (2017, dir. Greta Gerwig)
12. `/production/ex-machina` — *Ex Machina* (2015, dir. Alex Garland)

### 2.3 Television Production Detail Pages (12 Routes)
13. `/production/hazbin-hotel` — *Hazbin Hotel* (2024–, dir. Vivienne Medrano)
14. `/production/the-sympathizer` — *The Sympathizer* (2024, dir. Park Chan-wook)
15. `/production/sunny` — *Sunny* (2024, dir. Lucy Tcherniak, Dearbhla Walsh)
16. `/production/beef` — *Beef* (2023–, dir. Lee Sung Jin)
17. `/production/the-curse` — *The Curse* (2023–2024, dir. Nathan Fielder, Benny Safdie)
18. `/production/such-brave-girls` — *Such Brave Girls* (2023–, dir. Simon Bird)
19. `/production/irma-vep` — *Irma Vep* (2022, dir. Olivier Assayas)
20. `/production/mo` — *Mo* (2022–2025, dir. Solvan "Slick" Naim, Samir Esmail)
21. `/production/dreaming-whilst-black` — *Dreaming Whilst Black* (2023–, dir. Adjani Salmon, Koby Adom, Sebastien Thiel, Joelle Mae David)
22. `/production/euphoria` — *Euphoria* (2019–2026, dir. Sam Levinson)
23. `/production/ramy` — *Ramy* (2019–2022, dir. Ramy Youssef)
24. `/production/random-acts-of-flyness` — *Random Acts of Flyness* (2018–2022, dir. Terence Nance)

### 2.4 Custom 404 Shelf Route
- `/*` (any unmatched route) — Namespace `not-found` (`A24 — 404`), rendering the interactive `404 | Empty | Shelf` 3D slot-roulette optical disc experience that pulls all 24 productions from `/,/television`, spins through artworks on arrival or disc click, and pushes into the randomly selected production on downward scroll/wheel/key input.

---

## 3. Core Rendering & Interactive Systems Audited & Reconstructed

1. **Fluid Typography & Responsive Scaling (`src/styles/site.css`):**
   - Exact CSS custom property fluid root calculation (`--size-unit: 16`, `--size-container-ideal: 1920` desktop / `991` tablet / `767` mobile landscape / `479` mobile portrait) with local WOFF2 fonts: `PPEiko-Regular`, `PPMuseum-Regular`, and `PPNeueMontreal-Medium`.
2. **Preloader Sequence (`[data-preload]`, `[data-preloader]`):**
   - Pre-paint inline `<script>` & `<style>` in `index.html` prevent flash of unstyled/unrevealed content on `/` and `/television`, running the dual-side A24 / film-title / year-roll counter animation synchronized with initial 3D disc texture readiness.
3. **Procedural Three.js (`r178`) 3D Optical Disc Carousel (`[data-disc-gallery]`):**
   - Multi-material Blu-ray/DVD optical disc geometry with procedural canvas hub grooves, procedural surface grain/print/scratches roughness-bump map, frosted transmissive polycarbonate center ring (`hubTransmission: 0.68`, `hubIOR: 2.0`), iridescent optical data layer (`backIridescence: 1`, `backIridIOR: 1.86`, `backIridThickness: 900`), `RectAreaLightUniformsLib` studio reflections, and PMREM equirectangular environment lighting.
   - Supports pointer drag, mouse wheel step/flick, touch swipe, keyboard arrow navigation, hover tilt, and raycasted click-to-open.
4. **Custom Barba.js Transitions (`disc-flip`, `disc-detail-open`, `disc-detail-close`):**
   - `disc-flip`: Synchronized 3D carousel flip between `/` (`Films`) and `/television` (`Television`).
   - `disc-detail-open`: Carries the live WebGL canvas (`[data-disc-carry]`) across route swap while flying the selected disc into `/production/:slug`.
   - `disc-detail-close`: Smooth return from `/production/:slug` back into the 3D carousel.
5. **Organic Cellular Noise Dissolve (`[data-dissolve]`):**
   - Real-time marching-squares contour extraction over multi-octave warped value noise converted into smoothed quadratic Bézier `clip-path: path(evenodd, ...)` masks as `#production_hero` dissolves into the full-bleed `.trailer` section on scroll (and also used when melting away the Trailer Lightbox on close).
6. **Deterministic Scatter Quote Layout (`[data-trailer-quote]`):**
   - Splits each production's signature quote across horizontal divider rows around the centered `WATCH TRAILER` button using seeded spacing (`Ie`), paired with vertical image parallax (`[data-parallax="trigger"]`).
7. **Custom Cinema Trailer Lightbox (`[data-trailer-lightbox]`):**
   - Expands the `WATCH TRAILER` button's top/bottom `.btn__divider` bars into letterbox strips, populates production credits into the top chrome, provides custom `PAUSE`/`PLAY`, `00:00 / 00:00` timecode, scrubbable timeline + buffer bar, `TAP FOR SOUND`, `SOUND` + vertical volume slider, `MAXIMIZE` fullscreen, browser history `popstate` integration, optional local HTML5 `<video>` MP4/WebM playback (`trailerLocalVideoUrl`), and honest offline status handling for YouTube streams.
8. **Scroll-To-Next 3D Rolling Disc (`[data-scroll-next]`):**
   - At the bottom of every `/production/:slug` page, rolls in the next production's 3D optical disc with `UP NEXT` kicker, scattered next-title lines, Ravi Klaassens vector signature credit, and wheel/touch/keyboard push-to-navigate physics.

---

## 4. Architectural Decisions for Maintainability & Independence
- **Editable Source of Truth (`src/data/productions.ts`, `src/data/siteConfig.ts`):** All 24 productions (credits, metadata, reviews, awards, synopses, trailer quotes, local media paths, outbound links) are stored in typed, human-editable TypeScript modules rather than hardcoded HTML blobs.
- **Unified React + Barba Architecture (`src/components/*` + `src/lib/localRouteResponder.tsx`):** Initial page loads render directly via React (`<App />` -> `<PageShell />`). Client-side SPA transitions (`XMLHttpRequest` in Barba and `fetch()` on the 404 shelf) are fulfilled in-memory via `renderToStaticMarkup(<PageShell />)` using the exact same React components and `src/data/productions.ts` data — guaranteeing zero drift between initial renders and SPA transitions, zero static-server dependency, and 100% offline operation.
