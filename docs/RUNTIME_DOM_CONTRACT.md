# Runtime DOM contract

Read with [architecture](RUNTIME_ARCHITECTURE.md). Derived from the protected
core's actual queries/readers/writers and the React components, not an assumed
adapter. Empty presence attributes are intentional. Required below means required
for the named feature, not that every page must contain every feature.

## Structural and content interface

| Contract | Purpose / consumer | Required? | Expected value / structure |
| --- | --- | --- | --- |
| body `data-barba="wrapper"` | Barba document boundary, set by bootstrap | Yes | One persistent wrapper |
| `main[data-barba="container"][data-barba-namespace]` | Barba replacement and transition selection | Yes | One current container; `films`, `television`, `production`, `not-found`; temporary old+new containers during transition |
| `data-barba-container` | Core fallback ancestor lookup for trailer credits | Optional alias | Presence; current app uses `data-barba="container"` |
| `data-barba-update` | Persistent nav class/aria-current synchronization from next HTML | Nav | Same ordered nav slots on each route |
| `data-disc-gallery` | `be` gallery / `De` transition panels | Gallery | Section containing mount, records and display targets |
| `data-disc-canvas` | WebGL canvas insertion | Gallery | Empty mount div, not a precreated canvas |
| `data-film-list` | `he` record scope | Optional | Descendant collection; otherwise gallery itself |
| `data-film-item` | `he` source record | Gallery, nonempty collection | Outer records only; nested records excluded |
| `data-film-field` | `he`/`me` field reader | Per record | Names below; textContent normally, img currentSrc/src/data-src, link href for url/link/art names |
| `data-film-trigger` | Gallery selection | Optional | In its own record; click selects it |
| `data-review-source-item` | Review record nested under film | Optional, repeated | Fields review-publication, review-testimonial, review-stars; excluded from film-level field reader |
| `data-film-target` | `M`/`ge` active film DOM writer | Display feature | Field name outside source records; empty name ignored; anchors get href, images src/alt, repeated values become text with br |
| `data-review-target-item` | Active review slots | Optional | Runtime uses these or `.testimonial_wrap > .testimonial`; nested targets and `.star, [data-review-star]` |
| `data-film-counter` | Global counter writer | Optional | `current` (1-based) or `total` |
| `data-film-scroll` | Nav index selection | Index feature | Nonempty film title; normalized title match, not a URL or numeric ID |
| `data-disc-prev`, `data-disc-next` | Gallery buttons | Optional | Presence |
| `data-disc-no-drag`, `data-disc-no-open` | Interaction exclusion | Optional | Presence on excluded element/ancestor |
| `data-production-hero` | Hero reveal and touch layout | Production hero | Presence on hero; retain `.production-content`, `.production__cta`, `.production__metadata`, `.description__synopsis`, `.production__credits` and `data-reveal` descendants |
| `data-scroll-next` | `zt` shelf/next-production scene | Shelf | Section containing canvas, label/title/link and divider rows |
| `data-scroll-next-canvas`, `-label`, `-title`, `-link` | Shelf renderer and target UI | Shelf | Empty canvas mount; heading text; anchor href; `.scroll-to__row > .divider-horizontal` controls layout |
| `data-scroll-next-list` / `data-scroll-next-item` | `It` local shelf records | Unless sources supplied | Repeated source records; `.w-dyn-item` fallback exists |
| `data-scroll-next-field` | Shelf metadata reader | Per record | title/name, type/category, disc-art-url/artwork, slug, detail-url, year, genre, runtime, director/directors; anchor href, img src, otherwise text |
| `data-scroll-next-source` | `Rt` fetch/DOMParser catalogue conversion | Source-backed shelf | Comma-separated same-origin HTML routes (`/,/television` currently); converts film fields to shelf records |
| `data-scroll-next-random` | Roulette mode, including 404 | Optional | Presence; no need to hardcode catalogue in runtime |
| `data-scroll-next-credit`, `-hint`, `-kicker` | Additional shelf UI | Optional | Credit reveals, scroll hint, kicker text |
| `data-trailer-src` | Delegated lightbox opening | Trailer trigger | 11-character YouTube ID, supported YouTube URL, or local mp4/webm/ogg/mov URL (query suffix allowed). Parser is permissive; do not rely on its loose fallback matching |
| `data-trailer-title`, `data-trailer-still` | Explicit title/still | Optional | Text / image URL; otherwise credits/h1/document.title used |
| `data-trailer-lightbox` | `Yt` persistent player/control root | Trailer feature | Outside Barba container, exactly one |
| `data-trailer-canvas`, `data-trailer-frame` | Lightbox animation/player host | Required by `Yt` guard | Descendants of lightbox |
| `data-trailer-strip` | Opening strips | Preserve full lightbox | Two, values `top`, `bottom` |
| `data-trailer-plate`, `-stage`, `-player`, `-ui`, `-meta` | Lightbox animation/credits | Preserve full lightbox | Presence; meta contents runtime-created |
| `data-trailer-control` | Delegated transport | Optional controls | `playpause`, `mute`, `fullscreen`; runtime owns text/icons/state |
| `data-trailer-close`, `-unmute`, `-shield`, `-paused` | Close/sound/play gesture areas | Optional controls | Presence |
| `data-trailer-time`, `-timeline`, `-progress`, `-buffer`, `-handle` | Time/seek UI | Optional | Text and transform/left targets; timeline receives pointerdown |
| `data-trailer-volume`, `-volume-level`, `-volume-handle` | Volume drag UI | Optional | Presence; runtime writes scaleY/top |
| `data-trailer-iframe` | Initial placeholder | Optional runtime-managed | Removed/replaced when player is created |
| `data-menu-status`, `data-menu-button`, `data-dropdown-toggle`, `data-nav-dropdown` | Persistent navigation/menu controller | Nav feature | Current React Navbar structure; preserve classes below; values/status owned by core |
| `data-hover` | Hover wrapper initializer | Optional | Empty for text, `icon` skips wrapping; optional `data-hover-target`, `-inner`, `-text`; `-menu`/`-bg` excluded |
| `data-balance-lines`, `data-reserve-lines` | Explicit text line balance/reserve | Optional | Integer >=2 enables; empty/invalid disables; runtime creates line spans/min-height |
| `data-wrap-flow` + `data-wrap-balance` | Flow balancing | Optional | Balance value parsed by core; retain current markup/CSS |
| `data-wrap-flow` + `data-wrap-group` | Group spacing/wrap | Optional | Group gap CSS length, `data-wrap-group-size` optional; start/end markers group children |
| `data-reveal` | Hero/panel/SplitText animation | Optional | Keep current modes (including `lines`); empty is intentionally used by some consumers |
| `data-dissolve` | Dissolve controller | Optional | Preserve track/bleed descendants; data-dissolve-safe protects interactive region; data-dissolve-scroll-start overrides trigger start |
| `data-theme-change`, `data-theme-target` | Theme ScrollTrigger | Optional | Map such as `nav:dark`, target `nav`; wildcard/default mapping supported; `data-theme-probe` top/center/bottom |
| `data-parallax="trigger"` / `data-parallax="target"` | Parallax ScrollTrigger | Optional | Trigger containing target; optional direction horizontal/vertical, scrub, start/end percentages and scroll-start/end trigger expressions; disable media condition |
| `data-trailer-quote` | Quote layout/reveal | Optional | quote-text/quote-btn descendants, source/seed controls; generated line/rule nodes |
| `data-scroll-content` / `data-scroll-content-inner` | Nested Lenis under scroll lock | Optional | Inner must be direct child of scroll wrapper |

### Gallery fields and authoritative content

`he` normalizes field names: trim/collapse whitespace, lower case, underscores
and spaces to hyphens. Repeated values aggregate/deduplicate. Title fallback:
title, name, trigger text, generated Film N. Credit fallback: primary-credit,
directors, director, writers, writer. Artwork fallback: disc-art-url, disc-art,
artwork, image. URL fallback: detail-url, explore-link. year/starring/disc-art-alt
are read directly; alt defaults to title + disc artwork. Reviews parse stars as
float, default 0; missing reviews are filtered.

`DiscGalleryMain` emits title, directors, year, starring, disc-art-url,
disc-art-alt, detail-url and review fields from `PRODUCTIONS` and helpers.
`ProductionMain` emits hero/credits/trailer/still and shelf fields from the same
authoritative data. 404 fetches the two catalogue routes, which are rendered from
that data through the existing responder. Do not add a runtime catalogue.

## Supported optional tuning versus generated state

The gallery's closure mapping `l` reads numeric `data-disc-*` tuning attributes
using parseFloat with internal defaults. The inventory below lists every mapped
key and its internal parameter. These are genuine existing inputs, **not** a
reason to change geometry/timing in this phase. `data-disc-autofocus="false"`
disables autofocus; `data-disc-panel-defer="true"` defers panel reveal;
`data-disc-touch-action` and `data-disc-scribble-color` are optional styles.
Shelf numeric tuning includes kicker-rule, label-rule, disc-top (row positions),
disc-vh/vw (percentages) and push, prefixed `data-scroll-next-`; optional seed,
kicker-film/television and kicker-align control layout/text. Trailer reveal
accepts origin/start; quote accepts source/seed. Dissolve tuning is primarily
CSS custom properties `--dissolve-*`, not an exported JS configuration object.

Runtime outputs (never treat as authoritative React state) include active/written
film indices, film index/status, review/star status/count, disc ready/flight/
dragging/preloading flags, nav labels/masks/page/loading/dragging, theme-current,
reveal masks/lines, balance-source/line, reserve-active, credit comma markers,
scroll-lock and shelf scene/ready/rolling/leaving/pick flags, trailer status/open/
playing/muted/buffering/fullscreen/native-fs/idle/volume/scrubbing flags, and
initialization dataset flags. The source inventory distinguishes literal reads
and writes but a read may consume the runtime's **own output**.

## Class/semantic dependencies

Classes are also API: preserve `.credits-item__list` with `.w-dyn-item p`,
`.testimonial_wrap > .testimonial`, `.star`, `.btn__divider`, `.btn__p`,
`.production__credits`, `.production-content`, `.production__metadata`,
`.production__cta`, `.description__synopsis`, `.trailer-content__row >
.divider-horizontal`, `.scroll-to__row > .divider-horizontal`, `.grain` and
navigation `.nav`, `.nav-bg`, `.nav-container`, `.nav-center__list`, `.nav-logo`,
`.nav-link`, `.nav-link__label`, `.nav-dropdown__content`, `__content-li`,
`__link`, `__link-inner`, `__link-label`, `__link-bg`, `__scrollbar`,
`__scrollbar-progress`, `.nav-loading__spinner` (expand `__` with
`.nav-dropdown`). Trailer metadata reads headings and direct credit grouping;
buttons/links, focusable controls, tabindex, aria-current, inert, img src/alt,
href and inline styles are also consumed/changed. Do not rename styling classes
without checking the core. `data-transition-wrap/dark` exist in React markup but
are not literal core data-token dependencies; they must not be invented as
runtime requirements.

## Complete literal source inventory

The generated reference [runtime-contract-inventory.json](runtime-contract-inventory.json)
contains all 226 literal `data-*` tokens plus their source excerpts, all literal
DOM-method selector/attribute arguments (including aliases), dataset member names,
CSS custom properties and gallery numeric mapping. Regenerate with
`node scripts/runtime-contract-inventory.mjs --write`; `test:runtime` checks it
against the protected bytes. This is a **lexical forensic index**, not a claim
that every token is required input: it includes outputs, fallback selectors and
internal generated nodes. Dynamic selector templates are retained literally;
read them with the semantic tables above. Source excerpts let maintainers locate
exact consumers in the four-line bundle without checking in a reformatted copy.
