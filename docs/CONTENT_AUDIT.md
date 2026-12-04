# Content origin audit (Phase 1 → Phase 2)

Where every piece of content on the site came from **before** Phase 2, where it
was consumed, which problems that caused, and what the authoritative source is
**now**. Baseline commit for the audit: `746d8242` (`main`).

Reading the audit: **Origin** is classified as *central* (one data module),
*duplicated* (the same fact stored more than once), *hardcoded* (written into a
component / HTML / the runtime), *config* (`siteConfig.ts`) or *derived*
(computed from other content). **Now** always points at the single Phase 2
source — see [CONTENT_ARCHITECTURE.md](CONTENT_ARCHITECTURE.md).

## 1. Production content (per record)

| Content | Origin before Phase 2 | Consumed by | Problem | Now |
| --- | --- | --- | --- | --- |
| Title | **duplicated** — `title`, `gallery.title`, embedded in `pageTitle` (`"A24 — <title>"`) | `ProductionMain` (h1), `DiscGalleryMain` (`data-film-field="title"` + hero), `Navbar` (`data-film-scroll`, label), `router` (`pageTitle`) | 3 copies per record; a title edit needed 3 changes or the gallery/Index/tab disagreed | `title` — one field; `pageTitle` derived by `buildProductionTitle()` |
| Slug / route | **duplicated** — `slug` and `gallery.detailUrl` (`/production/<slug>`) | `router` (`PRODUCTIONS_BY_SLUG`), `Navbar` href, `DiscGalleryMain` `data-film-field="detail-url"`, `test-routes.mjs` (regex on `"detailUrl"`) | hand-written URL per record could drift from the slug | `slug`; route derived by `productionPath()` |
| Category | **central** — `category` | `FILMS`/`TELEVISION` filters, `PageShell`, `ProductionMain` shelf `type` | — | `category` (unchanged) |
| Release year / run | **duplicated** — `metadata[{YEAR}]`, `gallery.year` | `ProductionMain` metadata row, `DiscGalleryMain` year field + hero, `Navbar` label, shelf `year` (`metadata.find(label === 'YEAR')` with `gallery.year` fallback) | two copies; shelf looked labels up by **display text** | `releaseYear`; `getMetadataItems()` produces the YEAR row |
| Directors | **duplicated** — `creditGroups[{DIRECTED BY}].names`, `gallery.directors` | `ProductionMain` credits, `DiscGalleryMain` directors field + hero, 404 shelf (`director`) via gallery HTML | two copies | `credits.directors` |
| Writers | **central** — `creditGroups[{WRITTEN BY}]` | `ProductionMain` credits | label stored per record (24×) | `credits.writers`; label from `SITE_CONFIG.labels.credits.writtenBy` |
| Cast | **duplicated + inconsistent** — `creditGroups[{STARRING}]` (full list) vs `gallery.starring` (first 5 for 7 records) | `ProductionMain` credits, `DiscGalleryMain` starring field + hero, 404 shelf | two different lists for the same record | `credits.cast` (full); gallery shows `getGalleryCast()` = first `SITE_CONFIG.gallery.castLimit` |
| Genre | **central, comma-joined** — `metadata[{GENRE}]` | `ProductionMain` row, shelf `genre` (label lookup) | string, label lookup | `metadata.genres: string[]`; `getGenreLabel()` joins for display |
| Languages | **central, comma-joined** — `metadata[{LANGUAGES}]` | `ProductionMain` row | string | `metadata.languages: string[]` |
| Runtime / episodes | **central** — `metadata[{RUNTIME}]` / `metadata[{EPISODES}]` | `ProductionMain` row, shelf `runtime` (label lookup `RUNTIME \|\| EPISODES`) | label lookup | `metadata.runtime?` / `metadata.episodes?`; `getRuntimeOrEpisodes()` |
| Synopsis | **central** — `synopsis` | `ProductionMain` | — | `synopsis` (unchanged) |
| Reviews (publication, quote, stars) | **central but nested** — `gallery.reviews[]` | `DiscGalleryMain` (`data-review-source-item` → `review-publication/testimonial/stars`), hero testimonials, 404 shelf via gallery HTML | lived under `gallery`, implying it was gallery-only; star formatting inline in component | `reviews[]`; `formatReviewStars()` |
| Review author | not present in the reference content | — | — | optional `reviews[].author?` (never populated) |
| Awards | **central** — `awards[{category, winner}]`, trailing `+N more` with empty `winner` | `ProductionMain` (slot padding computed in component) | padding logic in component | `awards[]`; `getAwardSlots()` |
| Disc artwork + alt | **central** — `gallery.discArtUrl`, `gallery.discArtAlt` | `DiscGalleryMain` `disc-art-url/alt` (→ Three.js gallery + 404 shelf), `ProductionMain` shelf `disc-art-url` | nested under `gallery` although the shelf uses it too | `artwork.disc {src, alt}` |
| Trailer poster + alt | **central** — `trailerStillUrl`, `trailerStillAlt` | `ProductionMain` `<img>` + `data-trailer-still` | flat fields | `artwork.trailerPoster {src, alt}` (also the route's `og:image`) |
| Vector graphic + alt | **central** — `vectorUrl`, `vectorAlt` (`""` everywhere — decorative) | `ProductionMain` `<img>` | flat fields | `artwork.vector {src, alt}` |
| Trailer quote | **central** — `trailerQuote` | `ProductionMain` | flat field | `trailer.quote` |
| Trailer source | **central** — `trailerYoutubeUrl` (full watch URL); `trailerLocalVideoUrl?` (never set) | `ProductionMain` `data-trailer-src` → runtime parses URL / id / local path | URL stored where only the id is content | `trailer.youtubeId` (11 chars) / `trailer.localVideo?`; `getTrailerSource()` |
| Streaming destination | **central** — `ctas[{label: 'WATCH ONLINE', href}]` | `ProductionMain` CTA buttons | label repeated per record | `links.streaming` (URL); label from `SITE_CONFIG.labels.links.streaming` |
| Blu-ray / purchase destination | **central** — `ctas[{label: 'GET IN BLU-RAY', href}]` | `ProductionMain` | as above | `links.purchase`; label from config |
| Other CTAs | none in the reference content | — | — | optional `links.additional[] {label, url}` |
| Meta description | **central** — `metaDescription` (hand-written) | `router` → `document.title` companions, `localRouteResponder`, `routes.json`, `404.html`/prerender | — | `metaDescription` (unchanged) via `buildProductionPageMeta()` |
| Page title | **duplicated** — `pageTitle` | `router`, `test-routes.mjs` (regex on `"pageTitle"`) | derived data stored by hand | derived: `${SITE_CONFIG.brandName} — ${title}` |
| Record identity | none — only `slug` | — | — | `id` (equals slug by convention) |
| Related productions | **derived in the runtime** — same `type` as the current record, catalog order, next/random | `experienceCore.js` (`data-scroll-next-*`) | list rendered from *all* 24 records, runtime filtered | `getCategoryRoster()` / `getRelatedProductions()`; shelf renders the 12-record roster |
| Open Graph image (per route) | **not present** — site default only | `index.html` | — | `ogImage` on every resolved route (record's trailer poster) |

## 2. Site-wide content

| Content | Origin before Phase 2 | Consumed by | Now |
| --- | --- | --- | --- |
| Brand / default titles / descriptions / og image | **config** — `SITE_CONFIG.filmsMeta`, `televisionMeta`, `notFoundMeta` | `router`, `vite.routePlugin.ts` | unchanged; `brandName` added and used by `buildProductionTitle()` |
| Static shell `<title>` + description + og tags | **hardcoded in HTML** — `index.html` (duplicates `filmsMeta`) | served for `/` (and as the SPA shell) | still static HTML (it *is* the shell) — `validate:content` fails if it drifts from `SITE_CONFIG.filmsMeta` |
| Nav labels (`Films`, `Television`, `Index`) | **config** | `Navbar` | unchanged |
| Nav route paths (`/`, `/television`) | **hardcoded** — `Navbar`, `NotFoundMain`, `router`, and the `index.html` preload script's regex `/^\/(television\/?)?$/` | links, route resolution, gallery preload | `SITE_CONFIG.routes.*`; the shell's inline script carries `__A24_ROUTE_*__` tokens that `vite.routePlugin.ts` replaces from the same config (closure item 1) |
| Detail route prefix (`/production`) | **hardcoded** in each `gallery.detailUrl` | every record | `SITE_CONFIG.routes.production` via `productionPath()` |
| Gallery screen-reader headings | **config** | `DiscGalleryMain` | unchanged |
| Gallery cast limit (5) | **implicit** — hidden in the shorter `gallery.starring` lists | gallery | `SITE_CONFIG.gallery.castLimit` |
| Credit / metadata labels (`DIRECTED BY`, `WRITTEN BY`, `STARRING`, `YEAR`, `GENRE`, `LANGUAGES`, `RUNTIME`, `EPISODES`) | **hardcoded** — in every record (`creditGroups[].label`, `metadata[].label`) *and* in `DiscGalleryMain` JSX (`DIRECTED BY`, `YEAR`, `STARRING`) | detail page, gallery hero | `SITE_CONFIG.labels.credits.*` / `labels.metadata.*` |
| CTA labels (`WATCH ONLINE`, `GET IN BLU-RAY`) | **hardcoded per record** (24×) | detail page | `SITE_CONFIG.labels.links.*` |
| Production-page labels (`WATCH TRAILER`, `UP NEXT`, `Next production`, shelf link aria-label) | **hardcoded in JSX** | `ProductionMain` | `SITE_CONFIG.labels.production.*` |
| Lightbox labels (`TAP FOR SOUND`, `CLOSE`, `PAUSE`, `SOUND`, `MAXIMIZE`, `00:00 / 00:00`) | **hardcoded in JSX**; `PAUSE`/`PLAY`/`OFFLINE` and `MAXIMIZE`/`MINIMIZE` additionally **hardcoded inside the runtime** | `TrailerLightbox`, `experienceCore.js` | initial labels from `SITE_CONFIG.labels.lightbox.*`; the runtime-owned five stay literals in the runtime — `validate:content` guards against drift (closure item 2, Phase 3 limitation) |
| 404 shelf title / aria-label | **config** | `NotFoundMain` | unchanged |
| Credit line (`An experiment by …`), signature SVG, logo + star + chevron paths | **config** (`SITE_CONFIG.credit`, `.svg`) / `data/signatureSvg.ts` | `Navbar`, `ProductionMain`, `NotFoundMain`, `DiscGalleryMain` | unchanged |

## 3. Content inside the original runtime (`experienceCore.js`)

The runtime contains **no production content** — a search for every title,
director and external host confirms it. It is entirely data-driven through the
DOM contract the React components emit:

| Runtime reads | Emitted by | Driven by |
| --- | --- | --- |
| `[data-film-item]` → `[data-film-field="title \| directors \| year \| starring \| disc-art-url \| disc-art-alt \| detail-url"]`, `[data-review-source-item]` → `review-publication \| review-testimonial \| review-stars` | `DiscGalleryMain` | `PRODUCTIONS` filtered by category |
| `[data-film-target="title \| primary-credit \| year \| starring \| review-*"]` (hero panel, rewritten as the gallery rotates) | `DiscGalleryMain` | lead record |
| `[data-film-scroll]` (Index dropdown → scroll gallery to that title) | `Navbar` | `title` |
| `[data-trailer-src]`, `[data-trailer-still]`, `[data-trailer-quote-btn]` | `ProductionMain` | `getTrailerSource()`, `artwork.trailerPoster` |
| `[data-scroll-next-list]` → `[data-scroll-next-item]` → `data-scroll-next-field="title \| type \| disc-art-url \| slug \| year \| genre \| runtime"` | `ProductionMain` | `getCategoryRoster()` |
| 404 shelf: fetches `/` and `/television`, parses their `[data-film-item]` HTML (`localRouteResponder` renders it from `PageShell`) | `DiscGalleryMain` via SSR | both galleries |

The runtime was **not modified** in Phase 2.

## 4. Test-side duplicate parsers removed

| Script | Before | After |
| --- | --- | --- |
| `scripts/test-routes.mjs` | regex over `productions.ts` for `"slug"`, `"pageTitle"`, `"metaDescription"` and `"detailUrl"` | loads the real modules (`PRODUCTIONS`, `productionPath`, `resolveRoute`) through Vite's SSR loader; identical assertions |
| `scripts/test-render.mjs` | looked for `trailerYoutubeUrl` in the detail markup | looks for the record's `getTrailerSource()` value in `data-trailer-src` |

## 5. Verification that nothing visible changed

Before the refactor all 27 routes (26 + 404) were server-rendered to files;
after the refactor they were rendered again and compared:

- `/`, `/television`, 404: **byte-identical**.
- 24 production pages: identical except (a) `data-trailer-src` carries the
  YouTube *id* instead of the watch URL (the runtime parses both to the same
  id) and (b) the UP NEXT list contains the 12 same-category records instead of
  all 24 (the runtime already filtered to the same `type`, so the next/random
  pick is unchanged). Every other byte — titles, credits, metadata, synopsis,
  awards, artwork paths, links, shelf fields — is identical.

The comparison was repeated after the Phase 2 closure changes with the same
result (27/27 outside the two intended differences). The only shell change,
the preload script, was checked separately: executed in a `node:vm` sandbox
against 13 paths, its accept/reject decisions are identical to the previous
regex, reduced-motion users are still excluded and the 20 s release timer is
unchanged (`npm run test:content` §9); the served and built shells contain the
resolved `SITE_CONFIG.routes` values and no raw token (`test:routes`, prod and
dev); and a temporary edit of `SITE_CONFIG.routes.television` changes the
served script through the real Vite pipeline (`test:content-edit`, Test E).

## 6. Phase 2 closure

| Item | Status |
| --- | --- |
| Hardcoded `/television` in the `index.html` preload script | **Fixed** — tokens resolved from `SITE_CONFIG.routes` by `vite.routePlugin.ts` (`transformIndexHtml`), build-time and validation guards, behaviour proven identical. |
| Lightbox labels written by the runtime | **Documented limitation, not fixed** — the runtime has no label hook; `pause`/`maximize` are locked to its literals by `validate:content`; see CONTENT_ARCHITECTURE.md › *Runtime-owned UI text* for the exact call sites and the Phase 3 option. |
