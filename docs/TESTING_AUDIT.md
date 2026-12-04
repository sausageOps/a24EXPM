# Testing audit (Phase 4, with Phase 7 repair record)

What the automated tests cover, what they do not, what was actually executed,
and what the tests found. How to run and write tests is in
[TESTING.md](TESTING.md); screenshots are in
[VISUAL_REGRESSION.md](VISUAL_REGRESSION.md).

## 1. Starting point

Before Phase 4 the repository had Node scripts only (`npm test` = assets → SSR
render → content → content-edit → routes → runtime contracts). They are
unchanged and still run (`npm run test:legacy`, and inside `npm test`). There
were no unit or component tests, no browser tests, no CI, and
`docs/MANUAL_QA.md` recorded that no browser could be installed.

## 2. What exists now

| Layer | Location | Tool | Tests |
| --- | --- | --- | --- |
| Unit | `tests/unit/` (3 files) | Vitest (node) | 58 |
| Component | `tests/components/` (3 files) | Vitest + Testing Library (jsdom) | 157 |
| HTTP security | `tests/http/` | Vitest against a spawned `server.mjs` | 100 |
| Build output | `tests/build/` | Vitest against `dist/` | 19 |
| Three servers | `scripts/test-servers.mjs` | Orchestrates the pre-existing route / host suites against production, dev and preview servers | 5 suites |
| Browser (functional, responsive, reduced motion, accessibility) | `tests/e2e/*.spec.ts` (11 files) | Playwright, Chromium, production build | 147 |
| Visual | `tests/e2e/visual.spec.ts` + `tests/visual-baselines/` | Playwright screenshots | 9 |
| Pre-existing Node suites | `scripts/*.mjs` | Node | content 112, content-edit 91, routes 226, plus assets / render / runtime |
| CI | `.github/workflows/ci.yml` | GitHub Actions | — |

Browser tests by file:

| Spec | Tests | Subject |
| --- | --- | --- |
| `home.spec.ts` | 11 | WebGL/Three.js initialisation (context, canvas, ready state, no failed or third-party requests), keyboard, drag, click, wheel |
| `television.spec.ts` | 3 | Second gallery: records, keyboard, disc interaction |
| `index-dropdown.spec.ts` | 6 | Index list: content, open/close, keyboard, navigation |
| `navigation.spec.ts` | 7 | Barba transitions without reload, back/forward, direct load and refresh, query strings, 404 exit, no duplicated singletons, gallery state |
| `production-pages.spec.ts` | 31 | All 24 production routes plus content, trailer quote, next-production shelf |
| `trailer-lightbox.spec.ts` | 9 | Lightbox without YouTube: dialog, close paths, inert controls, fullscreen layout, repeat cycles; plus 1 test against the real YouTube (skipped where YouTube is unreachable, runs in CI) |
| `trailer-controls.spec.ts` | 12 | Lightbox against a scripted YouTube player: embed URL, play/pause, mute, fullscreen, time, end, destroy, focus return |
| `not-found.spec.ts` | 8 | HTTP 404, app 404 page, random pick, keyboard / push / click paths into the picked production, history |
| `responsive.spec.ts` | 33 | 10 viewports (320–1920 px): overflow, navigation geometry and hit-testing, content inside viewport, canvas size, lightbox, live resize |
| `reduced-motion.spec.ts` | 8 | `prefers-reduced-motion`: preloader, CSS, gallery, transitions, content visibility, lightbox, plus a control without the preference |
| `accessibility.spec.ts` | 19 | axe-core scans of 6 states, document structure, tab order, focus visibility, dialog focus |
| `visual.spec.ts` | 9 | Screenshots (separate Playwright project) |

Principles the suite holds to:

- Browser tests run against the **production build** served by the real
  `server.mjs`, in a real Chromium with real WebGL (software-rendered). SSR
  and jsdom tests are additional layers, not substitutes.
- **Nothing inside the application is mocked.** The only replaced thing is the
  third party: `trailer-controls.spec.ts` serves a scripted stand-in for
  YouTube's `iframe_api` so that play/pause/mute/end can be driven and
  observed. It therefore proves what the application *asks the player to do*,
  not that YouTube does it.
- The browser network is **hermetic**: requests to any other host are aborted.
- Expected values come from the catalog and router, not from copies.
- `tests/http` *extends* `scripts/test-routes.mjs` (traversal encodings,
  malformed input, methods, host-header handling, headers); it does not
  replace it.

## 3. Executed results

### 3.1 Development sandbox

Environment: development sandbox, 2 CPUs, Node 22.22, Playwright 1.65.2,
Chromium 158 from `@sparticuz/chromium` 158.0.0, WebGL2 through SwiftShader
(no GPU). Date: 2026-12-02.

| Suite | Command | Result |
| --- | --- | --- |
| Fast suite | `npm test` (= `test:fast`) | exit 0 — app typecheck, test typecheck, content validation, unit **58 / 58**, component **157 / 157**, asset audit, SSR render **30 / 30**, content **112 / 112**, content-edit **91 / 91**, runtime contracts, production build, build output **19 / 19**, production routes **226 / 226**, HTTP security **100 / 100** |
| Three servers | `npm run test:servers:nobuild` | **5 / 5** suites (production: routes + assets + security; dev and preview: routes + assets, host allowlist) |
| Browser, per spec¹ | `playwright test --project=chromium-desktop <spec>` | see below |
| Visual | `playwright test --project=visual` | **9 / 9** in three comparison runs after the baselines were written (two against the long-lived server, one against a fresh build) |

| Spec | Result of the last run |
| --- | --- |
| `home` | 11 passed |
| `television` | 3 passed |
| `index-dropdown` | 6 passed |
| `navigation` | 7 passed |
| `production-pages` | 31 passed |
| `trailer-lightbox` | 8 passed, 1 skipped (`@network`: needs YouTube, unreachable here) |
| `trailer-controls` | 12 passed |
| `not-found` | 8 passed |
| `responsive` | 33 passed |
| `reduced-motion` | 8 passed |
| `accessibility` | 19 passed (18 in the full-file run; the two gallery scans and the new transient-state test were re-run after the CI finding in §3.2) |
| `visual` | 9 passed |

¹ **How the browser suite was run.** A page load takes 10–40 s with software
WebGL on two cores, so the functional tests take well over an hour here.
Each spec file was run on its own, sequentially, against one long-lived
`node server.mjs` serving the build of this commit (`PLAYWRIGHT_BASE_URL`).
The table lists each file's most recent run after its last edit. **The whole
suite was not executed in one single invocation**, and not with the CI
settings (2 workers, 6 shards, 1 retry). In addition, `television.spec.ts` (3 tests) and the visual project (9) were run
once through Playwright's own `webServer` (a fresh `npm run build` +
`server.mjs`, no `PLAYWRIGHT_BASE_URL`) — the path CI uses: 12 / 12 passed.
Totals for the functional project in the sandbox: **146 passed, 1 skipped, 0 failed** of 147.

### 3.2 GitHub Actions

The workflow first ran on pull request #4. The current result is the pull
request's checks; this section records what the first runs established and
changed. Job logs and artifacts could not be downloaded into the development
sandbox (their storage hosts are not reachable from it), so failures were read
from check-run annotations, which is why the Playwright `github` reporter is
part of the CI reporter list.

| Run | Commit | Result | What it showed |
| --- | --- | --- | --- |
| 46886279388 | `aace577` | failed | `verify` and `visual` passed on the first attempt. Browser shard 6 failed. Shard 5 "passed" in 34 s: with whole files as the sharding unit it contained **no test**. |
| 46888654332 | `249a624` | failed | Shards rebalanced per test (25/25/24/24/24/24). Failure identified: the real-YouTube test — the lightbox closed itself about two seconds after opening. One test flaky (neighbouring-disc click; passed on retry). |
| 46891285989 | `ac78c32` | failed | Real-YouTube test passes and reports why: **YouTube answered with player error 150**. New failure: the television axe scan no longer found a documented finding — the finding turned out to be a transient state (§4.2 #2), so the scan was timing-dependent. |

Changes made because of these runs (tests and configuration only — no
application code): per-test sharding for the functional project; the `github`
reporter; the real-YouTube test rewritten around the application's contract
and both real outcomes; gallery scans wait for the text animation to finish,
and the transient finding is pinned by its own deterministic test; the pointer
keeps moving while the neighbouring-disc test waits for the hover state.

The visual baselines generated in the sandbox matched on GitHub's runners
unchanged (9 / 9 in every run).

### 3.3 Not executed

- Any browser other than Chromium; any real GPU; any touch device.
- Real trailer **playback**: YouTube refused it on the CI runner (§4.2 #8).

## 4. Findings

### 4.1 Defect fixed

**Relative asset URLs in the build broke nested routes.** The single-file build
emitted relative `url(./assets/…)` references, which resolve against
`/production/<slug>/…` on production routes and returned 404 for fonts and
images there. Found by the first browser test on a production page (failed
requests are asserted). Fixed in `vite.config.ts`
(`viteSingleFile({ overrideConfig: { base: '/' } })`) and pinned by
`tests/build/dist.test.ts` and by the "no failed requests" assertions. This is
the only application-side change in Phase 4; the runtime, CSS, data and assets
are untouched.

### 4.2 Defects found in Phase 4 and repaired in Phase 7

Each defect was originally pinned by a negative test or an explicit allow-list.
Phase 7 replaced those pins with positive regression assertions; none was
hidden by disabling a rule or weakening an assertion. The table below keeps
the Phase 4 findings and names the current coverage. Finding 8 is external and
remains open.

| # | Finding | Severity | Where it is pinned |
| --- | --- | --- | --- |
| 1 | **Gallery has no visible focus indicator** (WCAG 2.4.7). The focusable gallery region has `outline: none` on `:focus-visible` and nothing replaces it. Links and the Index button do have outlines. | Accessibility, serious | `accessibility.spec.ts` — "the focusable gallery shows a visible keyboard focus indicator" |
| 2 | **`aria-label` on `<p>` elements while gallery text animates** (axe `aria-prohibited-attr`, 3 nodes: starring line and review quotes). The runtime's text splitter adds the label for the duration of each text animation (about 1.5 s after the intro) and restores the paragraph afterwards; absent under reduced motion. The settled galleries scan clean. | Accessibility, minor (transient; axe rates the rule serious) | `accessibility.spec.ts` — "split gallery text stays readable without putting aria-label on paragraphs" |
| 3 | **Next-production credit: accessible name does not contain its visible text** (axe `label-content-name-mismatch`, `.scroll-to__credit`), once the lazy shelf is built. | Accessibility, serious (axe) | `KNOWN_FINDINGS` entry removed; production axe scan plus the shelf/credit accessible-name test |
| 4 | **404 page: logo link has no accessible name** (axe `link-name`, `.nav-logo`). The runtime adds `aria-label="A24 home"` only on pages that have the Index dropdown. | Accessibility, serious (axe) | 404 axe scan plus `Shell.test.tsx` and the 404 logo-name assertion |
| 5 | **Trailer dialog and focus under reduced motion.** With animations, opening the trailer moves focus into the dialog. With `prefers-reduced-motion`, focus is left on no element (the next Tab does enter the dialog, and focus is trapped correctly afterwards). | Accessibility, moderate | `accessibility.spec.ts` — "with reduced motion, opening the trailer moves focus into the dialog"; reduced-motion pointer-open check |
| 6 | **Offline notice only on the first open.** Without YouTube the first open shows "EXTERNAL STREAM UNAVAILABLE OFFLINE". A second open in the same page load shows an empty player with a PAUSE label instead, because the runtime waits for a YouTube script that already failed. | Functional, minor (offline only) | `trailer-lightbox.spec.ts` — "the offline notice and state are correct on every open" |
| 7 | **Unhandled promise rejections on history-back to an unknown URL.** The router requests the URL, gets HTTP 404 and correctly falls back to a full page load, but its rejected page promises (plain objects) are not handled. Seen intermittently as two "Object" page errors; the cause is inferred from the sequence, not captured in detail. No user-visible effect. | Hygiene, minor | `not-found.spec.ts` — history test requires a real 404 document response and zero page errors |
| 8 | **Real YouTube refused to play the trailer in CI.** From a GitHub runner the real player loaded, reported ready and then raised **error 150** (documented by YouTube as "the owner of the requested video does not allow it to be played in embedded players") for the `tony` trailer; the runtime reacted as designed and closed the lightbox. Whether this is specific to data-centre addresses and a headless browser, or also affects visitors of the deployed site, **cannot be decided from CI** and needs a check in a normal browser on the real domain. Only this one trailer was requested. | Unknown — potentially functional, major | `trailer-lightbox.spec.ts` (`@network`) records the outcome as a notice on every CI run; it does not fail on it |

The axe allow-list is exact: a scan fails on any violation that is not listed
**and** on a listed violation that no longer occurs, so the list cannot go
stale silently. Raw results are written to `test-results/a11y-findings/`.

Observed behaviour that looks unintended but is not classed as a defect:

- **Clicking the 404 disc** opens the picked production. The runtime's click
  handler on the same element also starts a new spin (and calls
  `preventDefault`), but the router's own click handling navigates anyway, so
  the re-spin is never seen. The test pins what a visitor gets (navigation).
- **A click on the trailer trigger while the lightbox is closing is ignored**;
  the lightbox ends closed and works normally afterwards (pinned).
- **Keyboard focus on the Index button opens its list**; Enter then toggles it.

### 4.3 Clean results worth recording

- After Phase 7, axe (WCAG 2.0–2.2 A/AA + best practice) reports **no
  violations** on any of the six scanned states: both settled galleries, the
  films gallery with the Index open, the production page with its shelf built,
  the production page with the trailer open, and the 404 page.
- Every page has `lang`, exactly one `main`, one `nav`, one `h1`, a unique
  title, and no image without `alt`.
- Tab order on the gallery is logical (logo → Films → Television → Index and
  its 12 entries → gallery); the trailer dialog traps focus and returns it to
  the trigger when it was opened from the keyboard.
- No horizontal overflow, clipped text, off-screen control or overlapping
  navigation label at any of the 10 viewports; a tap on each navigation label
  reaches its link.
- No uncaught exception and no failed or third-party request during normal
  use of any page (asserted in most functional tests).
- `server.mjs` withstood 100 hostile-input checks (traversal → 403, malformed
  encodings → 400, methods → 405 with `Allow`, missing assets → `text/plain`
  404, `nosniff` everywhere).

## 5. Coverage gaps (known, not hidden)

| Gap | Why | Mitigation today |
| --- | --- | --- |
| **Chromium only** | Only a Chromium binary can be installed through npm here; the same setup is used in CI for one reproducible browser | Manual pass in Safari and Firefox (`MANUAL_QA.md`) |
| **Software WebGL only** | No GPU in the sandbox or on standard CI runners | Manual check on real hardware; shader/driver issues would not be caught |
| **The disc flip (Space) is not verified visually** | It changes only WebGL pixels and exposes no DOM state; pixel-probing it was not reliable | The keyboard contract is tested (handled only with gallery focus, no navigation, index unchanged); the animation itself is manual |
| **Appearance of animations and transitions** | Screenshots are taken in settled, reduced-motion states | Behavioural outcomes are tested; look-and-feel is manual |
| **Visual coverage is 9 states** | Each baseline costs review time and run time | Geometry at 10 viewports is asserted without pixels |
| **Real YouTube playback** | Third party; unreachable in the sandbox, and it refused playback on the CI runner (error 150) | Scripted player proves the app's side of the contract; the `@network` test proves the real API loads and the right video is requested, and reports what YouTube answered. Actual playback is a manual check |
| **Touch input, pinch, real mobile browsers** | Emulated viewports are desktop Chromium at a small size | Manual |
| **Screen-reader output** | Not automatable with these tools | axe + structural + focus tests; manual VoiceOver/NVDA pass still required |
| **Performance, memory over long sessions** | Software rendering makes absolute timings unrepresentative; Phase 7 records a lab baseline rather than a budget | `PHASE7_AUDIT.md` §4 has per-route FCP/LCP/long-task/transfer/heap measurements; repeated open/close and navigation tests still check for duplicated nodes and players |
| **Hosting-platform behaviour** (Netlify/Vercel redirects, CDN headers) | Only `server.mjs`, `vite` and `vite preview` are exercised | `_redirects` and `routes.json` content is asserted in the build tests |
| **Timing sensitivity** | The suite is slow under software rendering; timeouts are generous upper bounds | CI allows one retry for functional tests (reported as *flaky*), none for visual |

## 6. Phase 1–3 tests

All pre-existing suites are preserved without modification and are part of
`npm test`: asset audit, SSR render of 26 routes + 404, content (112),
content-edit (91), production routes (226), runtime contracts. `npm run
test:legacy` runs exactly the former `npm test`.

## 7. Phase 7 repair and baseline record

The seven Phase 4 product findings were fixed and their tests inverted to
assert the corrected behaviour. Production accessibility scans now report
zero violations in all six states. The full fast suite, all five server
suites, all 149 functional browser tests (148 passed, 1 network-only skipped)
and all nine visual comparisons were executed. A per-route production
performance baseline and the exact repair/verification details are in
[PHASE7_AUDIT.md](PHASE7_AUDIT.md).
