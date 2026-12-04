# Content architecture

How content is modelled, where it lives, and how it reaches the page. For
step-by-step editing instructions see [CONTENT_EDITING.md](CONTENT_EDITING.md);
for what changed in Phase 2 see [CONTENT_AUDIT.md](CONTENT_AUDIT.md).

```
src/data/productions.ts   24 typed ProductionRecord  (the ONLY production content)
src/data/siteConfig.ts    SITE_CONFIG               (the ONLY site-wide content)
            │
            ▼
src/lib/productions.ts    selectors + helpers       (filters, lookups, routes, labels, page meta)
src/lib/router.ts         resolveRoute / syncDocumentMetadata / ROUTE_PATHS
            │
            ▼
src/components/*.tsx      PageShell · Navbar (Index) · DiscGalleryMain · ProductionMain ·
                          TrailerLightbox · NotFoundMain      — read through the helpers only
            │
            ▼
src/runtime/experienceCore.js   reads the DOM data-attributes the components emit (unchanged)
```

Rules that keep this true (and are enforced by `npm run validate:content` and
`npm run test:content`):

1. A component never imports `src/data/productions.ts` directly and never
   filters the catalog itself.
2. No production content appears in `SITE_CONFIG`, `index.html` or any
   component — labels and routes come from `SITE_CONFIG`, records from the
   catalog.
3. Nothing derivable is stored: the route, document title, gallery cast,
   metadata rows, CTA labels and share image are computed from the record.
4. Repeated values are arrays; optional facts are optional fields — never an
   empty placeholder on a required field.

## TypeScript data model (`src/types/production.ts`)

```ts
type ProductionCategory = 'Film' | 'Television';

interface ProductionRecord {
  id: string;                       // stable identity (keys, lookups); equals slug by convention
  slug: string;                     // stable route segment → /production/<slug>
  title: string;                    // display title — editing it never changes the route
  category: ProductionCategory;
  releaseYear: string;              // "2026" | "2024–" | "2019–2026"
  synopsis: string;                 // paragraph on the production page
  metaDescription: string;          // <meta name="description"> for the production route
  credits: {
    directors: string[];
    writers: string[];
    cast: string[];                 // full billing order; gallery shows the first castLimit
    additional?: CreditGroup[];     // { label, names[] } — any further credit blocks, in order
  };
  metadata: {
    genres: string[];               // display order
    languages: string[];            // display order
    runtime?: string;               // films: "1:50:00"
    episodes?: string;              // television: "26"
    additional?: MetadataItem[];    // { label, value } — any further rows, in order
  };
  reviews: ReviewItem[];            // order = display order; the gallery shows the first two
  awards: AwardItem[];              // order = display order; optional trailing "+N more"
  artwork: {
    disc: ImageAsset;               // { src, alt }  Three.js disc + shelf
    trailerPoster: ImageAsset;      // { src, alt }  trailer still + og:image
    vector: ImageAsset;             // { src, alt }  decorative (alt "")
  };
  trailer: {
    youtubeId?: string;             // 11-char id, not a URL
    localVideo?: string;            // "/media/…/trailer.mp4" — wins over youtubeId
    quote: string;                  // pull-quote beside the trailer control
  };
  links: {
    streaming?: string;             // https URL, label from SITE_CONFIG.labels.links.streaming
    purchase?: string;              // https URL, label from SITE_CONFIG.labels.links.purchase
    additional?: ExternalLink[];    // { label, url } with their own labels, in order
  };
}

interface ReviewItem  { publication: string; testimonial: string; stars: number; author?: string }
interface AwardItem   { category: string; winner: string }   // winner "" only for "+N more"
interface CreditGroup { label: string; names: string[] }
interface MetadataItem{ label: string; value: string }
interface ImageAsset  { src: string; alt: string }           // alt "" only when decorative
interface ExternalLink{ label: string; url: string }
interface PageMetaConfig { title: string; description: string; ogImage: string }
```

### Required vs optional

| Field | Required | Validated as |
| --- | --- | --- |
| `id`, `slug` | ✓, unique | kebab-case `[a-z0-9-]+`, unique across the catalog |
| `title`, `synopsis`, `metaDescription`, `trailer.quote` | ✓ | non-empty |
| `category` | ✓ | `Film` or `Television` |
| `releaseYear` | ✓ | `YYYY`, `YYYY–` or `YYYY–YYYY` |
| `credits.directors / writers / cast` | ✓ | non-empty arrays of non-empty strings |
| `credits.additional` | optional | array of `{ label, names[] }` |
| `metadata.genres` | ✓ | non-empty array |
| `metadata.languages` | ✓ (may be empty) | array of strings |
| `metadata.runtime` | films ✓ / television forbidden | `H:MM:SS` |
| `metadata.episodes` | television ✓ / films forbidden | digits |
| `reviews` | ✓, ≥ 2 (two testimonial slots) | `publication`, `testimonial` non-empty, `stars` 0–5 in ½ steps |
| `awards` | ✓ (may be empty) | `category` non-empty; `winner` "" only on a final `+N more` line |
| `artwork.disc`, `artwork.trailerPoster` | ✓ | file exists under `public/`, non-empty alt |
| `artwork.vector` | ✓ | file exists, alt may be `""` (decorative) |
| `trailer.youtubeId` **or** `trailer.localVideo` | at least one | id `^[\w-]{11}$` / existing local video file |
| `links.streaming`, `links.purchase`, `links.additional` | optional | absolute `https://` URLs |

Catalog size: exactly **24** records — **12** films then **12** television
productions, in gallery order. The expected counts live in
`EXPECTED_COUNTS` in `scripts/validate-content.mjs` (override per run with
`--expect-total/--expect-films/--expect-television`) and must be updated
deliberately when a production is added or removed.

## Site-wide configuration (`src/data/siteConfig.ts`)

| Key | Purpose |
| --- | --- |
| `brandName` | used in every document title (`"<brand> — <title>"`) |
| `routes.films / .television / .production` | the three route roots |
| `filmsMeta`, `televisionMeta`, `notFoundMeta` | `{ title, description, ogImage }` for the non-production routes |
| `nav.*` | `Films`, `Television`, `Index` |
| `galleryHeadings.*` | screen-reader headings of the two galleries |
| `gallery.castLimit` | how many cast members the gallery lists (5) |
| `labels.credits.*`, `labels.metadata.*` | row labels on the detail page and the gallery hero |
| `labels.links.*` | CTA button labels |
| `labels.production.*` | `WATCH TRAILER`, `UP NEXT`, `Next production`, shelf aria-label |
| `labels.lightbox.*` | trailer lightbox control labels (initial render). state labels are passed to the runtime — see *Runtime-owned UI text* |
| `notFound.*`, `credit.*`, `svg.*` | 404 shelf text, credit line, inline SVG paths |

`index.html` is the static SPA shell and necessarily hardcodes the home route's
`<title>`/description/og tags. It is treated as a copy of `filmsMeta`:
`validate:content` fails if the two ever differ.

The shell's **inline preload script** (the synchronous `<head>` script that sets
`data-preload` on the gallery pages) cannot import `SITE_CONFIG`, so it contains
the placeholder tokens `__A24_ROUTE_FILMS__` / `__A24_ROUTE_TELEVISION__`.
`vite.routePlugin.ts` → `transformIndexHtml` replaces them with
`SITE_CONFIG.routes.films` / `.television` whenever the shell is served (dev,
preview, the 404 shell) and when it is built; the build fails if a token
survives into `dist/index.html`, and `validate:content` fails if `index.html`
ever contains a literal copy of a route instead of the token. The script's
acceptance set (`/`, `/television`, `/television/`; nothing else; skipped for
reduced-motion users; cleared after 20 s) is identical to the regex it used
before and is executed in a sandbox by `npm run test:content`.

## Lookup helpers (`src/lib/productions.ts`)

| Helper | Returns |
| --- | --- |
| `FILMS`, `TELEVISION` | the two category lists in catalog order |
| `getProductionsByCategory(category)` | list for a category |
| `getProductionBySlug(slug)` | record or `undefined` (router) |
| `getRelatedProductions(record)` | the other 11 records of the same category — the site's "related" relationship |
| `getCategoryRoster(record)` | all 12 of the category *including* the record (the UP NEXT shelf needs the current one to compute "next") |
| `productionPath(record)`, `productionPaths()` | `/production/<slug>`; all 24 |
| `getCreditGroups(record)` | `[{label: 'DIRECTED BY', names: directors}, …, additional…]` with labels from config |
| `getGalleryCast(record)` | `cast.slice(0, castLimit)` |
| `getMetadataItems(record)` | rows in display order: YEAR, GENRE, LANGUAGES, RUNTIME \| EPISODES, additional — empty values skipped |
| `getGenreLabel(record)` | `genres.join(', ')` (shelf) |
| `getRuntimeOrEpisodes(record)` | runtime or episode count (shelf) |
| `formatReviewStars(stars)` | `5` / `4.5` |
| `getAwardSlots(record)` | awards padded to the fixed 6-pair + 1-summary layout |
| `getProductionLinks(record)` | CTAs in display order with labels from config |
| `getTrailerSource(record)`, `hasTrailer(record)` | `localVideo ?? youtubeId ?? null` — the `data-trailer-src` value |
| `buildProductionTitle(record)` | `"<brand> — <title>"` |
| `buildProductionPageMeta(record)` | `{ title, description, ogImage }` for the route |

## Consumers

| Consumer | Reads (through helpers) | Emits for the runtime |
| --- | --- | --- |
| `PageShell` | `FILMS`, `TELEVISION`, `route.kind` | — |
| `Navbar` (Index dropdown) | `title`, `releaseYear`, `productionPath`, `SITE_CONFIG.nav/routes/svg` | `data-film-scroll="<title>"` |
| `DiscGalleryMain` | lead: `title`, `credits.directors`, `releaseYear`, `getGalleryCast`, `reviews`; items: the same plus `artwork.disc`, `productionPath` | `data-film-item` / `data-film-field` / `data-review-source-item` / `data-film-target` |
| `ProductionMain` | `title`, `getCreditGroups`, `getMetadataItems`, `getProductionLinks`, `artwork.*`, `getTrailerSource`, `trailer.quote`, `synopsis`, `getAwardSlots`, `getCategoryRoster` (+ `releaseYear`, `getGenreLabel`, `getRuntimeOrEpisodes`) | `data-trailer-src/-still`, `data-scroll-next-list/-item/-field` |
| `TrailerLightbox` | `SITE_CONFIG.labels.lightbox` | lightbox controls |
| `NotFoundMain` | `SITE_CONFIG.routes`, `notFound`, `svg` | `data-scroll-next-source="/,/television"` (the runtime builds the random shelf from both galleries' rendered HTML) |
| `router.ts` | `getProductionBySlug`, `productionPath(s)`, `buildProductionPageMeta`, `SITE_CONFIG.*Meta` | `resolveRoute()` → `{ kind, pathname, title, description, ogImage, production? }`; `syncDocumentMetadata()` → `document.title`, description, `og:*`, `twitter:*`, `<link rel="canonical">` |
| `vite.routePlugin.ts` | `listResolvedRoutes()`, `SITE_CONFIG.routes`, `SITE_CONFIG.notFoundMeta` | `dist/routes.json` (+ `ogImage`), `404.html`, `_redirects`; `transformIndexHtml` resolves the preload-script route tokens in `index.html` |
| `scripts/prerender-routes.mjs` | `dist/routes.json` | per-route static HTML with title/description/og:image |

## Runtime-owned UI text

`bootstrapEngine.ts` supplies `runtimeConfiguration.ts` to the compiled runtime.
The runtime now reads configured preloader side text, gallery help and lightbox
state/offline labels. Defaults preserve the reference strings. The original
counter supports only an optional A and three digits, so other brand names use
a neutral numeric counter while the side caption displays the brand. See
[RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md) and
[KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for the remaining constraints.

React supplies initial markup and synthetic route HTML; Barba owns later
container replacement. Full reload is required for reliable runtime changes.

## Asset conventions

- All artwork is project-owned and lives under `public/`:
  `public/media/films/<slug>/{disc,trailer,vector}.webp` and
  `public/media/tv/<slug>/{disc,trailer,vector}.webp`.
- Records reference assets by absolute web path (`"/media/films/tony/disc.webp"`);
  the path is validated to exist and to stay inside `public/`.
- No CDN URL is used as a rendering source. The only external URLs in a record
  are the trailer id and the CTA destinations.
- `alt` is required on `disc` and `trailerPoster`; `vector` is decorative (`""`).
- YouTube thumbnails/posters are never fetched; the trailer still is local.

## Data flow for one edit

```
edit src/data/productions.ts (e.g. title)
  → Vite HMR reloads the module (dev) / next build (prod)
  → FILMS / TELEVISION / getProductionBySlug see the new record
  → DiscGalleryMain renders it into the gallery DOM (Three.js gallery + Index + 404 shelf read that DOM)
  → Navbar renders the Index entry (title + year + /production/<slug>)
  → ProductionMain renders the detail page + UP NEXT roster
  → router.resolveRoute('/production/<slug>').title = "<brand> — <new title>"
  → syncDocumentMetadata sets document.title, og:title, twitter:title, canonical
```

`node scripts/test-content-edit.mjs` performs exactly this flow for a title,
synopsis, year, credit, artwork swap, an added test record and a removed field,
and checks every consumer above.
