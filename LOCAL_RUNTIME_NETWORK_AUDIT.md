# LOCAL RUNTIME NETWORK AUDIT

## 1. Automated Browser Network Inspection Methodology
Using Playwright + headless Chromium (`159.0.8154.6`) against the local production preview server (`vite preview`), every network request, HTTP status code, resource type, console message, and page error was recorded across:
1. Initial cold page load on `/`
2. Preloader sequence & preloader-to-home reveal
3. 3D disc wheel/drag interaction & `Index` dropdown selection (`Marty Supreme`)
4. Client-side SPA `disc-flip` transition `/` -> `/television`
5. Browser `Back` history navigation `/television` -> `/`
6. Direct navigation & full top-to-bottom scroll on `/production/everything-everywhere-all-at-once` (`#production_hero`, `.trailer` dissolve, `#production_desc`, and `[data-scroll-next]` `UP NEXT` 3D disc)
7. Direct navigation to all 26 sitemap routes + unmatched `404` route (`/404-empty-shelf-check`)
8. Viewport resizing across all 14 mobile, tablet, and desktop widths (`320px` .. `1920px`)

---

## 2. Recorded Network Requests Summary

| Metric | Count | Details |
|---|---:|---|
| **External network requests during full 27-route + interactive session** | **`0`** | Zero requests to `a24.raviklaassens.com`, `raviklaassens.b-cdn.net`, `cloud.umami.is`, `youtube.com`, Google Fonts, or any external CDN. |
| **Failed local or external requests (`requestfailed`)** | **`0`** | Every requested asset returned `200 OK`. |
| **Console errors (`console.error`)** | **`0`** | Clean console output across all routes and transitions. |
| **Uncaught runtime exceptions (`pageerror`)** | **`0`** | Clean execution across all lifecycles and cleanups. |

### Local Resource Categories Served from `127.0.0.1`
- `document`: `/`, `/television`, `/production/<slug>`, and fallback `404` routes (`200 OK`)
- `font`: `/fonts/PPNeueMontreal-Medium.woff2`, `/fonts/PPEiko-Regular.woff2`, `/fonts/PPMuseum-Regular.woff2` (`200 OK`)
- `image`: `/images/noise_1noise.avif`, `/images/favicon.png`, `/media/films/<slug>/{disc,trailer,vector}.webp`, `/media/tv/<slug>/{disc,trailer,vector}.webp` (`200 OK`)
- SPA transitions (`XMLHttpRequest` & `fetch()` for internal routes): Resolved in-memory in `<1ms` by `src/lib/localRouteResponder.tsx` using `renderToStaticMarkup(<PageShell />)` without external or static-HTML server dependencies.

---

## 3. Remaining Optional / On-Demand External Services

| Service | Host | When Triggered | Why It Exists & Local Alternative |
|---|---|---|---|
| YouTube IFrame Player API & Embed | `www.youtube.com/iframe_api`, `www.youtube-nocookie.com/embed/<id>` | **Strictly when the user explicitly clicks `WATCH TRAILER` while online** (never on page load, hover, or idle). | The reference website does not host MP4 trailer video files on its own servers or BunnyCDN (`raviklaassens.b-cdn.net` hosts only static `.webp` stills); all 24 trailers on the reference site stream from official YouTube uploads. To support complete self-hosting as well, `ProductionRecord` in `src/types/production.ts` includes `trailerLocalVideoUrl?: string` and `src/runtime/experienceCore.js` implements a full HTML5 `<video>` adapter driving the custom cinema lightbox controls (`PLAY`/`PAUSE`, scrubbable timeline, buffer bar, volume slider, mute, fullscreen, and organic dissolve close) from any local `.mp4`/`.webm` file. |

---

## 4. Controlled Offline Verification Results
A dedicated Playwright test ran in a **fresh, uncached `BrowserContext`** with:
- All non-localhost requests aborted at the network layer (`route.abort('internetdisconnected')`)
- `navigator.onLine` overridden to `false`

### Verified Offline Outcomes:
- **External requests attempted:** `0`
- **Uncaught page errors:** `0`
- **Homepage (`/`) 3D WebGL Disc Gallery, local fonts, and film grain:** Rendered completely (`canvas: 1`, all local textures & fonts loaded).
- **SPA Navigation (`/` -> `/television`) & Direct Route Reload (`/production/backrooms`):** Succeeded with `100%` of `<img>` elements (`trailer.webp`, `vector.webp`) reporting `complete === true` and `naturalWidth > 0`.
- **Offline `WATCH TRAILER` Click Behavior:** Opened the custom letterbox trailer modal cleanly without attempting a doomed cross-origin YouTube request, displayed `.trailer-lightbox__offline-notice` over the local `trailer.webp` still explaining that the YouTube stream is unavailable offline (and pointing to `trailerLocalVideoUrl` in `src/data/productions.ts`), and closed cleanly back to `data-trailer-status="closed"` when clicking `CLOSE`.
