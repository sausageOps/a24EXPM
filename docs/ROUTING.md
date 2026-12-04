# Routing, navigation and 404 handling

Phase 1 infrastructure document. Describes how the A24 master copy resolves
routes, navigates between pages, and answers not-found requests — at the HTTP
layer *and* in the browser.

- App: React 19 + TypeScript + Vite 7, client-rendered single page
- Router: hand-written, in `src/lib/router.ts` (no react-router dependency)
- Transitions: Barba.js 2.10 driven by the original runtime (`src/runtime/experienceCore.js`)

---

## 1. Route inventory (26 routes)

| Path | Kind | Document title |
| --- | --- | --- |
| `/` | films | Films |
| `/television` | television | Television |
| `/production/backrooms` | production | Backrooms |
| `/production/the-invite` | production | The Invite |
| `/production/tony` | production | Tony |
| `/production/marty-supreme` | production | Marty Supreme |
| `/production/the-smashing-machine` | production | The Smashing Machine |
| `/production/the-brutalist` | production | The Brutalist |
| `/production/the-zone-of-interest` | production | The Zone of Interest |
| `/production/everything-everywhere-all-at-once` | production | Everything Everywhere All at Once |
| `/production/uncut-gems` | production | Uncut Gems |
| `/production/hereditary` | production | Hereditary |
| `/production/lady-bird` | production | Lady Bird |
| `/production/ex-machina` | production | Ex Machina |
| `/production/hazbin-hotel` | production | Hazbin Hotel |
| `/production/the-sympathizer` | production | The Sympathizer |
| `/production/sunny` | production | Sunny |
| `/production/beef` | production | Beef |
| `/production/the-curse` | production | The Curse |
| `/production/such-brave-girls` | production | Such Brave Girls |
| `/production/irma-vep` | production | Irma Vep |
| `/production/mo` | production | Mo |
| `/production/dreaming-whilst-black` | production | Dreaming Whilst Black |
| `/production/euphoria` | production | Euphoria |
| `/production/ramy` | production | Ramy |
| `/production/random-acts-of-flyness` | production | Random Acts of Flyness |

`ROUTE_PATHS` and `listResolvedRoutes()` in `src/lib/router.ts` are the single
source of truth. `npm run build` writes the same list to `dist/routes.json`,
which the production server and the test suite consume.

---

## 2. Path normalisation

`normalizePathname()` (client) and `normalizeRoute()` (`server.mjs`) apply the
same rules:

| Input | Normalised | Result |
| --- | --- | --- |
| `/television/` | `/television` | 200 |
| `/television///` | `/television` | 200 |
| `/index`, `/index.html` | `/` | 200 |
| `/production/backrooms?utm=x#top` | `/production/backrooms` | 200 |
| `/Production/Backrooms` | unchanged | 404 (paths are case-sensitive) |
| `/%74elevision` | `/television` | 200 (percent-decoding before matching) |

---

## 3. Browser navigation lifecycle

1. **First load.** `index.html` mounts `App`, which resolves the current
   `location.pathname` once (`resolveRoute`) and renders `PageShell`. The
   matching container carries `data-barba-namespace`
   (`films` | `television` | `production` | `not-found`).
2. **Runtime boot.** `bootstrapExperience()` installs the synthetic route
   responder, registers GSAP plugins, exposes the globals the original runtime
   expects (`window.THREE`, `window.gsap`, `window.barba`, `window.threeReady`, …)
   and starts `experienceCore.js`. Three.js, GSAP, Lenis and Barba are untouched
   by this phase.
3. **In-app link click.** Barba intercepts the click, requests the target
   document with `XMLHttpRequest`, runs the original `disc-flip` /
   `disc-detail-open` / `disc-detail-close` transitions, swaps the container and
   pushes history. All 24 detail links are produced from each record's `slug`
   through `productionPath()` (`src/lib/productions.ts`), and the test suite
   asserts every one of them is a real route.
4. **Back / forward.** Barba's `popstate` handler restores the cached page; a
   second `popstate` listener in `bootstrapExperience` re-syncs the document
   title and meta tags.
5. **Direct open / refresh.** The server answers the URL (§4) and step 1 runs,
   so a production URL never redirects to the homepage.

### The synthetic route responder (`src/lib/localRouteResponder.tsx`)

Barba needs the *rendered HTML of the target page* to transition into. This is
a client-rendered SPA, so the shell served by the web server contains only an
empty `<div id="root">`. The responder fills that gap: it patches `fetch` and
`XMLHttpRequest` for same-origin **page-type** URLs and answers with
`renderToStaticMarkup(<PageShell …/>)` for the requested route.

Important properties:

- It never intercepts asset requests (paths with a file extension or under
  `/fonts`, `/images`, `/media`, `/assets`, `/@vite`, `/src`, `/node_modules`).
- It is required by the 404 shelf, which `fetch`es `/` and `/television` to
  build its random-shelf data, and by Barba's prefetch.
- Its responses are **synthetic in-page `Response` objects, not HTTP responses**;
  they are invisible to the network and to crawlers.
- Phase 1 correction: a synthetic response now reports **200 only for known
  routes** and **404 for unknown ones** (previously every synthetic response
  claimed 200). A side effect: if an in-app link ever pointed at an unknown
  route, Barba would treat the request as failed and fall back to a real
  navigation, which lands on the server's 404 — the honest outcome.

---

## 4. HTTP 404 handling (the part a React component cannot do)

Vite's default `appType: 'spa'` rewrites every HTML-accepting request to
`/index.html` with status **200** — including `/does-not-exist`, and even
requests for missing `.js`/`.css`/`.png` files. A React 404 screen alone can
never produce a real 404 status. The fix is at the server layer:

### 4.1 Dev server and `vite preview`

`vite.config.ts` sets `appType: 'mpa'` (this removes the blanket 200 rewrite)
and registers `routeStatusPlugin()` (`vite.routePlugin.ts`):

| Request | Response |
| --- | --- |
| `GET /`, `/television`, `/production/<known>` (+ query, trailing slash) | `index.html`, **200** |
| `GET /unknown`, `/unknown/nested`, `/production/<unknown>` | `index.html` (so the React 404 experience renders), **404** |
| `GET /missing.png`, `/missing.js`, `/missing.css`, `/fonts/missing.woff2` | **404**, never HTML |
| `GET /@vite/client`, `/src/*.tsx` | untouched dev pipeline |

The 404 shell even carries the `A24 — 404` title in dev and preview.

### 4.2 Production Node server (`server.mjs`, `npm start`)

| Request | Response |
| --- | --- |
| Existing file | file, 200, correct `Content-Type` |
| Valid route (from `dist/routes.json`), incl. query/trailing slash | `index.html`, 200 |
| Unknown route (navigation) | `dist/404.html`, **404** |
| Missing asset (anything with a file extension) | plain text, **404**, `nosniff` |

Path traversal is rejected (403), non-GET/HEAD gets 405, HEAD is supported.

### 4.3 Static hosting

`npm run build` emits `dist/404.html`, `dist/routes.json` and `dist/_redirects`.
`npm run build:static` additionally writes real `dist/<route>/index.html` files.
See `docs/DEPLOYMENT.md` for platform-specific requirements and limitations.

### 4.4 Document metadata

`syncDocumentMetadata()` updates `<title>`, `description`, `og:*` and
`twitter:*` on first load, after every Barba transition (`barba.hooks.afterEnter`)
and on `popstate`. `dist/404.html` ships the 404 title; prerendered route
documents (`build:static`) carry their own titles.

---

## 5. Verified behaviour

Static-host-independent suites were executed against three environments:
`npm run dev` (:3000), `vite preview` (:4173) and `server.mjs` (:4174).

| Suite | Checks | Environments | Result |
| --- | --- | --- | --- |
| `test:routes` — routing + assets | 202 | dev, preview, production | **202/202 in each** |
| `test:routes` — production security guards | +23 | production only | **225/225 total** |
| `test:render` — React tree per route (SSR) | 30 | — | **30/30** |
| `test:hosts` — exact Vite host allowlist | 15 | dev, preview | **15/15 in each** |
| `test:assets` — local assets + external hosts | 80 assets | — | **80/80 present** |

Routing coverage: all 26 routes (direct, query string, trailing slash, HEAD),
`/index` and `/index.html` aliases, 7 unknown-route shapes (404 + shell), 6
missing-asset shapes (404, no shell), 80 local assets (200 + MIME), internal-link
integrity, and the route manifest matching the source data.

Security coverage (`server.mjs`): 9 path-traversal shapes → **403**
(literal, single-encoded, double-encoded, backslash, leading `//`), null byte and
malformed encoding → **400**, `POST`/`PUT`/`DELETE`/`PATCH`/`OPTIONS` → **405**
with `Allow: GET, HEAD`, project root/source files → **404**, HEAD bodyless 200,
and normal routes still 200 afterwards. The suite was meta-tested against a copy
of the server with the traversal guard removed: it reported 7 failures, proving
the assertions are not vacuous.

Host allowlist coverage: the two exact E2B preview hostnames → 200,
`localhost`/IPv4/IPv6 → 200, and the `e2b.app` apex, other `*.e2b.app`
subdomains, other sandbox ids, foreign and lookalike hosts → **403**.

```bash
npm run build
npm test                            # assets + render + production routes/security
npm run test:routes:dev             # routing against a running dev server on :3000
npm run test:hosts                  # host allowlist on :3000 (or --port 4173)
```


---

## 6. Known limitations (honest list)

1. **No browser automation in this environment.** No Chromium/Playwright binary
   exists and browser-binary downloads are blocked, so WebGL rendering, keyboard
   navigation, the trailer lightbox and Barba transition *animations* could not be
   executed here. Compensating evidence: unchanged runtime code, all 20 source
   modules and 80 assets verified over HTTP, bundle markers (`data-barba`,
   `discGalleryFlip`, `RectAreaLight`, …) present in `dist/index.html`, and
   `test:render` server-rendering the real React tree for all 26 routes + the 404
   page. **The exact remaining manual checks are listed in
   `docs/MANUAL_QA.md`.**
2. **Synthetic responder.** Documented in §3; it only fakes page HTML for
   in-page JS, never for the network.
3. **404 body size.** The 404 page is the full app shell (~2 MB inlined), because
   the build is a single self-contained `index.html`. Status codes are correct;
   this is a payload-size trade-off of the existing single-file build.
4. **`vite preview` serves `dist/`**, so a previously deleted `404.html` will
   fall back to the plain shell (status still 404).
