# EXTERNAL DEPENDENCY AUDIT

Every external resource, CDN asset, runtime library, embedded service, analytics script, and outbound destination discovered on `https://a24.raviklaassens.com/` is inventoried below.

## 1. Summary Dependency Matrix

| Resource | Original host | Purpose | Used by | Criticality | Migration status | Local replacement |
|---|---|---|---|---|---|---|
| `PPNeueMontreal-Medium.woff2` | `a24.raviklaassens.com` | Primary UI & body sans-serif font (500) | Global typography (`@font-face`, `<link rel="preload">`) | Essential visual asset | **Migrated locally** | `public/fonts/PPNeueMontreal-Medium.woff2` |
| `PPEiko-Regular.woff2` | `a24.raviklaassens.com` | Display serif heading font (400) | Headings & review quotes (`@font-face`, `<link rel="preload">`) | Essential visual asset | **Migrated locally** | `public/fonts/PPEiko-Regular.woff2` |
| `PPMuseum-Regular.woff2` | `a24.raviklaassens.com` | Secondary display font (400) | Typography system (`@font-face`) | Essential visual asset | **Migrated locally** | `public/fonts/PPMuseum-Regular.woff2` |
| `grid-tile.svg` | `a24.raviklaassens.com` | Structural background grid SVG tile | CSS layout backgrounds | Essential visual asset | **Migrated locally** | `public/images/grid-tile.svg` |
| `noise_1noise.avif` | `a24.raviklaassens.com` | Animated film-grain overlay texture | `.grain[data-grain-animate="true"]` | Essential visual asset | **Migrated locally** | `public/images/noise_1noise.avif` |
| `favicon.png`, `webclip.png`, `a24thumb.png` | `a24.raviklaassens.com` | Browser favicon, Apple touch icon, OpenGraph social preview | `index.html` `<head>` | Essential visual asset | **Migrated locally** | `public/images/favicon.png`, `public/images/webclip.png`, `public/images/a24thumb.png` |
| 12 Film Disc Artworks (`films/*/disc.webp`) | `raviklaassens.b-cdn.net` | 3D optical disc front artwork textures (12 films) | `/`, `/production/*` (`[data-scroll-next]`), `404` | Essential visual asset | **Migrated locally** | `public/media/films/<slug>/disc.webp` (12 files) |
| 12 Film Trailer Stills (`films/*/trailer.webp`) | `raviklaassens.b-cdn.net` | Full-bleed parallax trailer section photography (12 films) | `/production/<film-slug>` | Essential visual asset | **Migrated locally** | `public/media/films/<slug>/trailer.webp` (12 files) |
| 12 Film Vector Artworks (`films/*/vector.webp`) | `raviklaassens.b-cdn.net` | Synopsis/awards editorial vector illustrations (12 films) | `/production/<film-slug>` | Essential visual asset | **Migrated locally** | `public/media/films/<slug>/vector.webp` (12 files) |
| 12 TV Disc Artworks (`tv/*/disc.webp`) | `raviklaassens.b-cdn.net` | 3D optical disc front artwork textures (12 TV series) | `/television`, `/production/*` (`[data-scroll-next]`), `404` | Essential visual asset | **Migrated locally** | `public/media/tv/<slug>/disc.webp` (12 files) |
| 12 TV Trailer Stills (`tv/*/trailer.webp`) | `raviklaassens.b-cdn.net` | Full-bleed parallax trailer section photography (12 TV series) | `/production/<tv-slug>` | Essential visual asset | **Migrated locally** | `public/media/tv/<slug>/trailer.webp` (12 files) |
| 12 TV Vector Artworks (`tv/*/vector.webp`) | `raviklaassens.b-cdn.net` | Synopsis/awards editorial vector illustrations (12 TV series) | `/production/<tv-slug>` | Essential visual asset | **Migrated locally** | `public/media/tv/<slug>/vector.webp` (12 files) |
| `ExportPage.DV5vD961.css` | `a24.raviklaassens.com` | Global normalize, fluid tokens, component & responsive CSS | All routes | Essential runtime dependency | **Migrated locally** | `src/styles/site.css` (bundled by Vite) |
| Three.js `r178` + `RectAreaLightUniformsLib` | `a24.raviklaassens.com` | WebGL 3D rendering & area light shaders | Disc gallery, Scroll-next disc, 404 shelf | Essential runtime dependency | **Replaced via local npm** | `three@0.178.0` (`node_modules/three`) |
| GSAP `3.15.0` (`CustomEase`, `ScrollTrigger`, `SplitText`) | `a24.raviklaassens.com` | Timelines, custom easing, scroll triggers, line splitting | All animations & reveals | Essential runtime dependency | **Replaced via local npm** | `gsap@3.15.0` (`node_modules/gsap`) |
| Lenis | `a24.raviklaassens.com` | Smooth inertial page & dropdown scrolling | Global scroll & locked containers | Essential runtime dependency | **Replaced via local npm** | `lenis` (`node_modules/lenis`) |
| `@barba/core` `2.10.3` | `a24.raviklaassens.com` | SPA lifecycle hooks & transition orchestration | Internal route transitions | Essential runtime dependency | **Replaced via local npm** | `@barba/core@2.10.3` + `src/lib/localRouteResponder.tsx` |
| Custom Experience Controllers (`main.qdXy8l6N.js`) | `a24.raviklaassens.com` | Procedural disc textures, carousel physics, preloader, cellular dissolve, lightbox, scatter quotes | All routes | Essential runtime dependency | **Migrated & enhanced locally** | `src/runtime/experienceCore.js` + `src/runtime/bootstrapEngine.ts` |
| Static HTML route documents (`26` routes) | `a24.raviklaassens.com` | Barba XHR transition targets & 404 `/,/television` feed | SPA navigation & 404 roulette | Application data | **Replaced locally** | `src/data/productions.ts` + `src/lib/localRouteResponder.tsx` |
| `https://cloud.umami.is/script.js` | `cloud.umami.is` | Third-party analytics tracking | Original `<head>` | Analytics / nonessential | **Removed** | Removed completely (0 tracking requests) |
| YouTube IFrame Player API & Embeds (`youtube.com/iframe_api`, `youtube-nocookie.com/embed/*`) | `www.youtube.com` / `www.youtube-nocookie.com` | Official A24 trailer video streaming inside custom lightbox | Clicked `WATCH TRAILER` on `/production/:slug` | Functional integration (on-demand) | **On-demand + local MP4 option + offline fallback** | Deferred strictly to explicit user click when online; supports local HTML5 `<video>` via `trailerLocalVideoUrl` in `src/data/productions.ts`; displays honest offline status card when offline |
| Outbound Store / Streaming Links (`tv.apple.com`, `shop.a24films.com`, `amazon.com`, `criterion.com`, `netflix.com`, `primevideo.com`, `disneyplus.com`, `hbo.com`, `skyshowtime.com`, `raviklaassens.com`) | External third-party destinations | `WATCH ONLINE`, `GET IN BLU-RAY`, and creator credit outbound links | `/production/:slug` CTAs & footer credit | External navigation | **Preserved as outbound `<a target="_blank">` links** | Editable in `src/data/productions.ts` & `src/data/siteConfig.ts` |

---

## 2. Codebase & Bundle Search Verification
Searches across `index.html`, `src/**/*`, `public/**/*`, and compiled `dist/index.html` confirm:
- **`a24.raviklaassens.com` references:** `0`
- **`raviklaassens.b-cdn.net` references:** `0`
- **`cloud.umami.is` references:** `0`
- **Eager/idle external network requests on any route load, scroll, or SPA navigation:** `0`
