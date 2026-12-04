# WEBSITE PARITY AUDIT

## 1. Visual Parity Comparison (Live Target vs. Local Master Copy)

Side-by-side headless Chromium screenshots at identical `1440x900` viewports and computed-style inspections were performed comparing `https://a24.raviklaassens.com/` against our local production build:

| Page / Visual System | Reference Observation | Local Master Copy Result | Status |
|---|---|---|---|
| **Preloader (`/` & `/television`)** | Pre-paint `html[data-preload]` hides nav & side copy; dual ticker animates A24 / catalog titles / rolling years; reveals 3D disc carousel & nav seamlessly. | Identical inline pre-paint `<script>`/`<style>` in `index.html` and ticker choreography; zero FOUC; `data-preload` cleanly removed upon reveal. | **Matched 1:1** |
| **Navbar & `Index` Dropdown** | Centered `A24` SVG mark, `Films`, `Television` (with active indicator dot & hover slide), expandable `Index` dropdown with title + year rows and custom scrollbar; `Index` collapses smoothly on `/production/*` and `404`. | Identical SVG paths, fluid spacing, active dot, hover slide, dynamic `Index` item swap between Films (12) and Television (12), custom scrollbar, and collapse on production/404 pages. | **Matched 1:1** |
| **Films (`/`) & Television (`/television`) 3D Disc Galleries** | Procedural 3D optical disc with circular artwork crop, frosted transmissive center hub (`hubIOR: 2`), clearcoat sheen, edge bevel, iridescent back, radial micro-scratches, left-rail metadata (`DIRECTED BY`, `YEAR`, `STARRING`), and bottom dual press review quotes with 5-star & 4.5-star fractional clip masks. | Bit-identical Three.js `r178` geometry, PMREM reflections, `RectAreaLightUniformsLib`, local `disc.webp` textures, `PPEiko` + `PPNeueMontreal` typography, and fractional star masks. | **Matched 1:1** |
| **Production Hero (`#production_hero`)** | Balanced 2-line `h1`, horizontal rule reveals, comma-separated balanced credits (`DIRECTED BY`, `WRITTEN BY`, `STARRING`), 4-row metadata (`YEAR`, `GENRE`, `LANGUAGES`, `RUNTIME` for Films / `EPISODES` for Television), and `+` corner-framed `WATCH ONLINE` / `GET IN BLU-RAY` CTAs. | Identical layout, line balancing, automatic credit commas, conditional `RUNTIME` vs `EPISODES`, 1-button vs 2-button CTAs, and `+` corner marks across all 24 productions. | **Matched 1:1** |
| **Organic Dissolve & Trailer Section (`.trailer`)** | Marching-squares cellular noise `clip-path: path(evenodd, ...)` melts `#production_hero` into full-bleed parallax `trailer.webp`, flips `<nav>` to light `theme-base`, and scatters the production quote across horizontal rules around `WATCH TRAILER`. | Identical cellular noise contour dissolve (`data-dissolve-ready="true"`), automatic `<nav>` `theme-base` switch over dark imagery, parallax `-10%..10%`, and deterministic quote scatter (`data-trailer-quote-ready="true"`). | **Matched 1:1** |
| **Description, Awards & Vector (`#production_desc`)** | Left `28ch` pretty-wrapped synopsis (`paragraph-xl`), right balanced awards flow (`0` to `7` slots including `+328 more` on *EEAAO*), and parallax editorial `vector.webp` artwork. | Identical grid placement, typography, award pairs, and local `vector.webp` parallax across all 24 pages. | **Matched 1:1** |
| **Scroll-To-Next (`[data-scroll-next]`) & Footer Signature** | 5 horizontal shelf rules, rolling 3D optical disc of the next catalog item, `UP NEXT` kicker + scattered next-production title, and bottom-right `An experiment by Ravi Klaassens` + vector signature SVG. | Identical 3D rolling disc (`data-scroll-next-ready="true"`), scattered title lines, wheel/touch/keyboard push-to-navigate, and exact 18.6KB inline vector signature SVG. | **Matched 1:1** |
| **Custom 404 Shelf (`not-found`)** | Full-viewport shelf (`scroll-to__vh is--full`), slot-machine roulette spin through all 24 film & TV disc artworks, settling into `404` / `Empty` / `Shelf` with downward scroll hint arrow and click-to-respin. | Identical roulette spin (`data-scroll-next-pick`), `404 | Empty | Shelf` line reveal, hint arrow, click-to-respin, and downward push into the picked production. | **Matched 1:1** |

---

## 2. Functional Parity Verification

All interactive controls were verified via automated Playwright browser sessions:
- **3D Carousel Navigation:** Pointer drag, wheel flick/step, keyboard arrows, and `Index` item click (`Marty Supreme` -> `activeIndex: "3"`, `director: "Josh Safdie"`).
- **3D Disc Raycast Click-to-Open:** Clicking the active 3D disc (`Hazbin Hotel` at viewport center) triggers `disc-detail-open` with `[data-disc-carry]` handover into `/production/hazbin-hotel`.
- **SPA Route Transitions:** `disc-flip` (`/` <-> `/television`), `disc-detail-open`, `disc-detail-close`, and `UP NEXT` push transitions complete cleanly with `containers: 1`, `canvases: 1`, and zero leaked ScrollTriggers.
- **Browser History & Direct Deep Links:** `page.goBack()`, `page.goForward()`, direct URL loads, and hard reloads verified across all 26 sitemap routes + `404`.
- **Custom Cinema Trailer Lightbox:** Button divider aperture expansion, top-bar credit population, custom timeline/volume/fullscreen controls, organic cellular dissolve close animation, HTML5 local `<video>` adapter, and offline fallback verified.

---

## 3. Complete 14-Viewport Responsive Verification

Tested across `/` (`Films`) and `/production/marty-supreme` (plus dynamic resize transitions `1440 -> 768 -> 375`):

| Category | Viewport Widths Tested | Horizontal Overflow (`scrollWidth > innerWidth`) | Fluid Root Typography & Breakpoint Layout | Status |
|---|---|---|---|---|
| **Mobile** | `320px`, `360px`, `375px`, `390px`, `414px`, `430px` | `0` overflows (`scrollWidth === innerWidth`) | Scales cleanly via `--size-container-ideal: 479`; touch carousel scale/peek active; CTA relocated cleanly on touch viewports. | **Pass (6/6)** |
| **Tablet** | `650px`, `768px`, `820px`, `1024px` | `0` overflows (`scrollWidth === innerWidth`) | Transitions smoothly across `767px` and `991px` breakpoints (`--size-container-ideal: 767` / `991` / `1920`). | **Pass (4/4)** |
| **Desktop** | `1280px`, `1440px`, `1600px`, `1920px` | `0` overflows (`scrollWidth === innerWidth`) | Exact proportional scaling (`12px` at `1440px`, `16px` at `1920px`) matching Webflow fluid `em` system. | **Pass (4/4)** |

---

## 4. Discrepancies Found & Resolved During Migration
1. **Tailwind v4 Preflight Cascade Risk:** Removed `@import "tailwindcss";` from `src/index.css` so Tailwind's reset would not override `ExportPage.css`'s `normalize.css` and fluid `body { font-size: var(--size-font) }` `em` inheritance.
2. **Eager Idle YouTube Script Injection:** The original runtime called `requestIdleCallback(Ut)` on every production page load even when the user never clicked `WATCH TRAILER`, causing unsolicited background requests to `www.youtube.com/iframe_api`. Replaced idle preloading so `youtube.com` is contacted **only** upon explicit `WATCH TRAILER` click while online, achieving `0` external requests across all page loads and scrolling.
3. **Offline Trailer Modal Hang:** Added `<script onerror>` resolution, `navigator.onLine` detection, an honest offline status overlay using the local `trailer.webp` still, and native local `.mp4`/`.webm` `<video>` playback support via `trailerLocalVideoUrl`.
