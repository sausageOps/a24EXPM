# Content & Brand Editing Guide

All customer-facing text, branding, typography, palette colors, category galleries, routes, labels, preloader configuration, footer credit, optional console banner, and production entries live in **two TypeScript modules**:

1. **`src/data/siteConfig.ts`** — Site-wide identity, theme, categories, routes, labels, preloader, footer credit, and optional console banner.
2. **`src/data/productions.ts`** — The catalog array (`PRODUCTIONS`) driving every gallery, Index dropdown, detail page, next-item shelf, route manifest, and per-route metadata block.

Supporting module: `src/data/signatureSvg.ts` stores the default inline SVG path for the reference footer credit (`DEFAULT_CREDIT_SIGNATURE`).

After **any** edit, run:

```bash
npm run validate:content
```

---

## 1. Replacing brand identity (`src/data/siteConfig.ts`)

### Brand name, logo, and icons

```ts
brandName: 'Northstar Studio',
homeCategoryId: 'photography',
// Set logoSrc to a local image path (PNG/SVG/WebP under public/images/).
// Leave logoSrc empty ('') to render the inline SVG fallback in SITE_CONFIG.svg.
logoSrc: '/images/northstar-logo.svg',
favicon: '/images/favicon.png',
appleTouchIcon: '/images/webclip.png',
```

- Every path must start with `/` and point to an existing file in `public/`.
- `Navbar` uses `SITE_CONFIG.logoSrc` when non-empty (skipping the inline `SITE_CONFIG.svg.a24Path1`/`a24Path2` paths) and falls back to inline SVG when `logoSrc` is `''`.
- Gallery and 404 share images come from each category's `meta.ogImage` and `notFoundMeta.ogImage`; production routes use `artwork.trailerPoster.src` (falling back to the home category's `meta.ogImage` when omitted).

### Colors, typography, and textures (`SITE_CONFIG.theme`)

Fonts, colors, and textures are injected centrally into `<head>` by `vite.routePlugin.ts` during both `vite dev` and `vite build`. You do **not** need to hand-edit `index.html` or `@font-face` rules in `src/styles/site.css`.

```ts
theme: {
  colors: {
    black: '#0b0b0c',
    grey: '#d6d3d1',
    white: '#f4f4f0',
    brand: '#891a20',
  },
  fonts: {
    paragraph: { family: 'BrandSans', src: '/fonts/BrandSans-Medium.woff2', weight: 500, preload: true },
    eyebrow: { family: 'BrandMono', src: '/fonts/BrandMono-Regular.woff2', weight: 400, preload: false },
    heading: { family: 'BrandDisplay', src: '/fonts/BrandDisplay-Regular.woff2', weight: 400, preload: true },
  },
  textures: {
    grain: '/images/noise_1noise.avif',
    grid: '/images/grid-tile.svg',
  },
},
```

These map automatically to CSS custom properties `--brand-black`, `--brand-grey`, `--brand-white`, `--brand-accent`, `--brand-font-heading`, `--brand-font-paragraph`, `--brand-font-eyebrow`, `--brand-font-weight-medium`, `--brand-texture-grain`, and `--brand-texture-grid`. See [ASSET_MANAGEMENT.md](ASSET_MANAGEMENT.md) for font file rules and formats.

### Preloader settings (`SITE_CONFIG.preloader`)

```ts
preloader: {
  // Optional leading 'A' + 1–3 digits (e.g. 'A24', '0', '100'), or '' for automatic fallback.
  counterStart: '0',
  // '{brand}' is replaced with SITE_CONFIG.brandName.
  captionTemplate: '{brand}',
  // 4-digit integer (1000–9999). Default is 2012; animates up to the current year.
  startYear: 2019,
},
```

- `startYear` replaces the former hardcoded `2012` year inside `experienceCore.js`. If `startYear` is greater than or equal to the current year, the counter stays safely on `startYear`.
- The runtime emits `data-preloader-start-year="<year>"` on `[data-preloader]` for automated verification.
- `validate:content` requires `startYear` to be a 4-digit integer (`1000..9999`) and `counterStart` to match `/^(?:|A?\d{1,3})$/`.

### Optional console banner (`SITE_CONFIG.consoleBanner`)

```ts
consoleBanner: '', // default: silent (no startup console banner)
```

The original hardcoded A24/Ravi ASCII console banner has been removed from `experienceCore.js`. Set `consoleBanner` to any non-empty string if you want to print a custom developer greeting on startup; leave it `''` to keep the browser console clean.

### Production footer credit (`SITE_CONFIG.credit`)

The footer credit block at the bottom of each production detail page (`[data-scroll-next-credit]`) is fully configurable and optional (`CreditConfig | null | undefined`):

```ts
// Option A: Custom local logo/signature image (hides default inline SVG)
credit: {
  enabled: true,
  href: 'https://example.com/',
  line1: 'Designed by',
  line2: 'Northstar Studio',
  logoSrc: '/images/studio-mark.svg',
  logoAlt: '', // leave '' for decorative mark (aria-hidden="true")
},

// Option B: Custom inline monochrome SVG path
credit: {
  enabled: true,
  href: 'https://example.com/',
  line1: 'Designed by',
  line2: 'Northstar Studio',
  logoSrc: '',
  svg: {
    viewBox: '0 0 120 40',
    path: 'M0 20 L120 20 ...',
  },
},

// Option C: Text-only credit (no logo or SVG)
credit: {
  enabled: true,
  href: 'https://example.com/',
  line1: 'Archive by',
  line2: 'Northstar Studio',
  svg: null,
},

// Option D: Hide credit block completely
credit: {
  enabled: false,
  href: '',
  line1: '',
  line2: '',
},
// or simply:
credit: null,
```

- When `credit` is `null`, `undefined`, or `enabled: false`, `ProductionMain` omits `[data-scroll-next-credit]` cleanly (the runtime checks for the node before animating) and `validate:content` skips `credit.href` validation.
- When enabled, `href` must be an `https://` URL, `logoSrc` (if non-empty) must exist in `public/`, and `svg` (if non-null) must define non-empty `viewBox` and `path`.

---

## 2. Managing categories (`SITE_CONFIG.categories`)

`SITE_CONFIG.categories` is an ordered array of `CategoryDefinition` objects. You can **rename**, **add** (3+ galleries), **remove** (down to 1 gallery), or **replace** every default category (e.g. removing both `Film` and `Television`).

```ts
export interface CategoryDefinition {
  /** Machine-friendly unique key (e.g. 'films', 'photography'). */
  id: string;
  /** Exact value stored in ProductionRecord.category. */
  contentCategory: string;
  /** Navigation & page heading label. */
  label: string;
  /** URL path; the category referenced by SITE_CONFIG.homeCategoryId serves '/'. */
  path: string;
  /** Per-route document title, description, and OG image. */
  meta: PageMetaConfig;
  /** Accessible gallery page heading. */
  heading: string;
  /** Whether to show in top navigation (optional; defaults visible). */
  navVisible?: boolean;
  /** Optional sort order in top navigation. */
  navOrder?: number;
  /** Shelf kicker label (defaults to `Next ${label}`). */
  nextLabel?: string;
  /** Shelf fallback back-link label (defaults to `All ${label}`). */
  allLabel?: string;
  /** Runtime visual namespace: 'films' or 'television'. */
  namespace?: 'films' | 'television';
}
```

### Example: replacing both default categories

```ts
homeCategoryId: 'photography',
categories: [
  {
    id: 'photography',
    contentCategory: 'Photography',
    path: '/',
    label: 'Photography',
    navVisible: true,
    navOrder: 0,
    meta: {
      title: 'Northstar — Photography',
      description: 'Selected photographic series and monographs.',
      ogImage: '/images/share-default.png',
    },
    heading: 'Discover Northstar Photography',
    nextLabel: 'Next photo',
    allLabel: 'All photography',
    namespace: 'films',
  },
  {
    id: 'journal',
    contentCategory: 'Journal',
    path: '/journal',
    label: 'Journal',
    navVisible: true,
    navOrder: 1,
    meta: {
      title: 'Northstar — Journal',
      description: 'Essays and behind-the-scenes process notes.',
      ogImage: '/images/share-default.png',
    },
    heading: 'Discover Northstar Journal',
    nextLabel: 'Next entry',
    allLabel: 'All journal entries',
    namespace: 'television',
  },
],
```

What updates automatically from `SITE_CONFIG.categories`:
- Navbar links and Index dropdown filtering
- Valid route list (`ROUTE_PATHS`, `dist/routes.json`, `dist/_redirects`, per-route `dist/<route>/index.html`)
- Removed routes immediately return genuine HTTP `404`
- Detail-page shelf kicker attributes (`data-scroll-next-kicker-film`, `data-scroll-next-kicker-television`) and runtime `nextLabel` / `allLabel` strings
- Preloader left-side caption and per-route `<title>`/`og:*` tags

> **Important:** Match every record's `category` field in `src/data/productions.ts` to a valid `contentCategory` in `SITE_CONFIG.categories`. `namespace` maps each category onto one of the runtime's two styling/transition presets (`'films'` or `'television'`); multiple categories may share a namespace.

---

## 3. Editing shared UI & lightbox labels (`SITE_CONFIG`)

Shared interface copy lives in four sections of `SITE_CONFIG`:
- `SITE_CONFIG.nav`: `indexLabel`, `ariaLabel`
- `SITE_CONFIG.gallery`: `castLimit`, `keyboardHelp`, `ariaLabel`, `positionAnnouncement`, `starsLabel`, `roleDescription`
- `SITE_CONFIG.notFound`: `shelfTitle`, `spinAriaLabel`
- `SITE_CONFIG.labels`:
  - `credits`: `directedBy`, `writtenBy`, `starring`
  - `metadata`: `year`, `genre`, `languages`, `runtime`, `episodes`
  - `links`: `streaming`, `purchase`
  - `production`: `watchTrailer`, `shelfKicker`, `shelfTitle`, `shelfLinkAriaLabel`, `shelfBackLabel`
  - `lightbox`: `dialogLabel`, `tapForSound`, `close`, `pause`, `play`, `offline`, `sound`, `maximize`, `minimize`, `offlineHeading`, `offlineMessage`, `timePlaceholder`

All `lightbox` labels — including runtime-toggled `pause`/`play`/`offline`/`maximize`/`minimize` states and offline fallback copy — are passed into `experienceCore.js` via `RuntimeConfiguration.lightbox` and can be freely localized or customized.

---

## 4. Editing productions (`src/data/productions.ts`)

Each entry in `PRODUCTIONS` conforms to `ProductionRecord` (`src/types/production.ts`).

### Required fields

| Field | Notes |
| --- | --- |
| `id` | Stable unique record identifier (equals `slug` by convention). |
| `slug` | Unique lowercase URL-safe slug (`^[a-z0-9-]+$`). The route is `${SITE_CONFIG.routes.production}/${slug}` (default `/production/<slug>`). Changing `title` does **not** change the URL. |
| `title` | Display title rendered in the gallery HUD, Index dropdown, detail hero, shelf, and `<title>`. |
| `category` | Must match a `contentCategory` defined in `SITE_CONFIG.categories`. |
| `releaseYear` | Display year or run range string (`"2026"`, `"2019–2026"`, `"2024–"`). |
| `synopsis` | Synopsis paragraph on the production page. |
| `artwork.disc` | Local `ImageAsset` (`{ src, alt }`) for the 3D gallery disc texture and 404 random-pick shelf. |

### Optional fields (gracefully omitted when absent/empty)

Production detail pages cleanly collapse/omit optional sections across desktop, tablet, and mobile:
- `metaDescription` (hand-written search/OG description; falls back when omitted)
- `artwork.trailerPoster` (landscape still behind trailer CTA + Open Graph image) and `artwork.vector` (decorative vector graphic, `alt: ""`)
- `reviews` (`Array<{ publication, testimonial, stars, author? }>`)
- `credits` (`{ directors?, writers?, cast?, additional?: CreditGroup[] }`)
- `metadata` (`{ genres?, languages?, runtime?, episodes?, additional?: MetadataItem[] }`)
- `awards` (`Array<{ category, winner }>` — rendered into 6 pair slots + 1 summary slot; extra awards continue cleanly)
- `links` (`{ streaming?, purchase?, additional?: Array<{ label, url }> }`)
- `trailer` (`{ youtubeId?, localVideo?, quote? }` — `localVideo` preferred over YouTube when set; omitting hides the trailer CTA and lightbox trigger)

### Example: adding a minimal new record

```ts
{
  id: 'northern-light',
  slug: 'northern-light',
  title: 'Northern Light',
  category: 'Photography', // matches SITE_CONFIG.categories[].contentCategory
  releaseYear: '2026',
  synopsis: 'Long-exposure coastal studies captured across winter tides.',
  metaDescription: 'Northern Light — coastal monograph by Northstar Studio.',
  credits: {
    additional: [{ label: 'PHOTOGRAPHER', names: ['Alex Rivera'] }],
  },
  metadata: {
    genres: ['Monograph'],
    languages: ['English'],
  },
  artwork: {
    disc: { src: '/media/photography/northern-light/disc.webp', alt: 'Northern Light disc cover' },
    trailerPoster: { src: '/media/photography/northern-light/poster.webp', alt: 'Northern Light cover photograph' },
    vector: { src: '/media/photography/northern-light/title.svg', alt: '' },
  },
  links: {
    additional: [{ label: 'ORDER BOOK', url: 'https://example.com/northern-light' }],
  },
}
```

### Removing or reordering records

- **Reorder:** Move items inside `PRODUCTIONS`. Gallery disc order, Index dropdown order, and the detail-page "Next" shelf order all follow array order within each category.
- **Remove:** Delete the record from `PRODUCTIONS` and remove its unused folder under `public/media/`. Its old `/production/<slug>` route immediately returns HTTP `404` in dev, preview, and production builds.

---

## 5. Verification workflow after edits

```bash
npm run validate:content   # checks schema, routes, categories, preloader, credit, and asset files
npm run test:assets        # confirms every referenced /images, /fonts, /media path exists on disk
npm run typecheck          # confirms TypeScript types compile cleanly
npm run build              # rebuilds dist/ including per-route HTML, routes.json, and _redirects
```

For full verification (including unit, component, content-edit, runtime, route, and security suites):

```bash
npm test
```

> **Note for `test:assets`:** `scripts/check-assets.mjs` scans all text in `src/**` (including comments) for paths matching `/(?:images|media|fonts|assets)/...`. Do **not** leave placeholder/example asset paths inside TypeScript comments in `src/`.
