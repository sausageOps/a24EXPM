# Visual & Content Parity Audit — Phase 5 Evidence

**Reference capture date:** 2026-12-02 · **Branch:** `arena/02b2bfc9-a24` · **Evidence root:** [`docs/parity-evidence/`](parity-evidence/)

This audit is the Phase 5 deliverable: what was compared, what matched, and — per the
brief — every section that **could not be verified is explicitly labeled as such**.
Reproduce everything with `npm run parity:capture`, `npm run parity:diff`,
`npm run parity:content` and `npm run parity:coverage`
(see [`docs/VISUAL_REGRESSION.md`](VISUAL_REGRESSION.md) § Phase 5).

> **Phase 6 update (2026-12-03).** The single non-zero baseline comparison
> reported below (267 px on `films-index-open-desktop`) was investigated and
> found to be a **capture-state mismatch in the parity harness, not
> antialiasing and not an application defect**. The harness now captures the
> Index-open state with the visual test's focus-before-freeze recipe; the same
> comparison has 0 differing pixels, and all nine approved baselines remain
> unchanged. Full register and before/after evidence:
> [`docs/VISUAL_CORRECTIONS.md`](VISUAL_CORRECTIONS.md). Original-versus-local
> pixel parity remains **unverified**.

---

## 1. Classification summary

| # | Comparison | Result | Evidence |
|---|---|---|---|
| 1 | **Pixel-level: original site ↔ local build** | **Unverified — external dependency.** The original host and its CDN reject all egress from the capture environment (`SSL_ERROR_SYSCALL` on both hosts, TCP connect fails). No original pixel capture exists, so no original↔local pixel diff is possible. | [`original-access/access-log.md`](parity-evidence/original-access/access-log.md) |
| 2 | **Content-level: original site ↔ local build** | **Verified — 788 / 788 checks pass (100%).** All 26 routes (2 galleries + 24 production pages) were fetched from the original site on 2026-12-02 and compared field-by-field against `src/data/productions.ts` and against the local rendered DOM. | [`content-parity/content-diff.json`](parity-evidence/content-parity/content-diff.json) · [`content-diff.md`](parity-evidence/content-parity/content-diff.md) · source records: [`original-records.json`](parity-evidence/content-parity/original-records.json) |
| 3 | **Pixel-level: approved baselines ↔ fresh deterministic capture** | **Verified — 9 / 9 within tolerance; 4 / 9 byte-identical; 9 / 9 have zero differing pixels at the comparator threshold.** Max MAE 0.018. Phase 6 re-captured the one previously non-zero state (`films-index-open-desktop`, formerly 267 px) with the visual test's equivalent interaction recipe; it now also has 0 differing pixels (MAE 0.007). Comparison uses the genuine pixelmatch/Playwright YIQ distance (§4). | [`baseline-verification/results.json`](parity-evidence/baseline-verification/results.json) + per-baseline `sbs/overlay/diff` in [`baseline-verification/`](parity-evidence/baseline-verification/) |
| 4 | **Geometry / layout metrics (sampled grid)** | **Verified — 0 real problems in all 110 measured cells.** Coverage is a designed sample, **not** 26 × 11: full 26-route sweeps at 3 viewports + 4-route samples at 8 more = **110 of 286 grid cells**; the 176 unmeasured cells are reported as missing, not claimed. No horizontal overflow, no escaping elements, no broken images, all HTTP 200. 118 text-clipping flags reviewed — all benign-by-design (sr-only headings, a11y hints, button text-roll masks). | [`coverage-matrix.md`](parity-evidence/coverage-matrix.md) (full route × viewport matrix) · [`metrics/summary.json`](parity-evidence/metrics/summary.json) |
| 5 | **Interaction states (14 states)** | **13 verified via capture with DOM assertions; 1 not applicable by design** — the mobile-menu state: reference-verified that the original markup contains no menu trigger (see §5). | [`MANIFEST.json`](parity-evidence/MANIFEST.json) · [`interactions/`](parity-evidence/interactions/) |

---

## 2. Pixel-level parity vs the original — UNVERIFIED (external dependency)

**Status: Unverified due to external dependency.** This is stated explicitly per the
brief's requirement for unverifiable sections.

- `https://a24.raviklaassens.com/` and `https://raviklaassens.b-cdn.net/` (the original's
  page host and asset CDN) fail TLS/handshake from every capture method available in this
  environment (`curl` exit 35 `SSL_ERROR_SYSCALL` on both hosts). See
  [`access-log.md`](parity-evidence/original-access/access-log.md) for the exact commands
  and errors.
- The original source is not mirrored on GitHub (searched via `gh api`), so no local
  reference build exists.
- **Consequence:** any statement of the form *"the local build renders pixel-X the same as
  the original"* cannot be made and is **not** made anywhere in this audit.

**What was substituted (achievable comparisons):** content-level parity against live
original fetches (§3), baseline reproducibility (§4), and full local determinate corpora
(geometry metrics §4b, interaction states §5). Page *markup* (not pixels) was also
obtainable through third-party fetchers — the W3C Nu Html Checker's source view and a
Wayback raw capture — and is used strictly for feature-presence classification (§5),
never to claim pixel parity; see
[`original-nav-source.md`](parity-evidence/original-access/original-nav-source.md).
If egress is restored later, re-running `scripts/parity-capture.mjs` pointed at the
original host would complete comparison 1.

---

## 3. Content parity vs the original — VERIFIED (788 / 788)

**Method.** All 26 routes were fetched live from the original on 2026-12-02 through the
workspace web-fetch proxy (the only egress path that reaches the host) and normalized into
[`original-records.json`](parity-evidence/content-parity/original-records.json): gallery
card lists (title / year / directed-by / starring / two rated reviews per card, 24 + 24
cards) and complete production detail records (24 / 24: hero credits incl. languages and
runtime-or-episode-count, external links, trailer quote, synopsis, awards rows, disc
order, up-next). `scripts/parity-content-diff.mjs` then checks every field against
`src/data/productions.ts` **and** the local rendered DOM (`local-records.json`, captured
by the parity harness with the same frozen determinism as the visual suite).

**Result:** `totalChecks: 788, passed: 788, failed: 0, matchRate: "100.00%"`,
`routesChecked: 26, detailPagesFetched: 24` ([`content-diff.json`](parity-evidence/content-parity/content-diff.json)).

**Normalization rules used (all documented in the script, none weaken the check):**
whitespace/case folding; strip non-alphanumerics (the fetch layer flattens multi-line
quotes and hero word-wraps without spaces); award *"+N more"* continuation rows are skipped
(no local counterpart); card cast lists are checked as ordered membership (the original
card visually truncates long cast lists at ~5 names while the data holds the full list —
verified consistent for every card).

**Notable verified specifics:** all 24 titles/years; directors and full starring lists
(hero lists include names beyond the card list, e.g. *Marty Supreme* hero "Tyler Okonma");
languages (e.g. *The Zone of Interest*: "German, Polish, Yiddish"); runtimes vs episode
counts ("7 Episodes" for Hazbin Hotel); every review quote + publication + star rating;
every external link (Apple/Netflix/Prime Video/HBO/Disney+/SkyShowtime/Criterion/Amazon per
production); up-next ordering is the cyclic catalog order (verified via *Ex Machina* →
*Backrooms*). *Sunny* correctly has no awards block.

---

## 4. Baseline reproducibility — VERIFIED (9 / 9)

`scripts/parity-diff.mjs` (dependency-free PNG codec + comparator) re-captured the nine
approved-baseline states in a fresh deterministic run (frozen clock `2026-01-01T12:00:00Z`,
PRNG seed `0x0a24`, reduced motion, DSF 1) and compared each pair:

**Comparison methodology** (implemented in `scripts/parity-diff.mjs`; recorded verbatim
in `results.json` → `method`):

- per-pixel colour distance: the **pixelmatch YIQ colour-distance formula** —
  Y = 0.299R + 0.587G + 0.114B, I = 0.596R − 0.274G − 0.322B,
  Q = 0.211R − 0.523G + 0.312B;
  **Δ = 0.5053·ΔY² + 0.299·ΔI² + 0.1957·ΔQ²** (0 … 35215);
- a pixel counts as **differing** when Δ > 35215·threshold² (the `maxDelta` rule,
  threshold = 0.2 → 1408.6) — threshold configured identically to
  `toHaveScreenshot({ threshold: 0.2 })`;
- a pair is **within tolerance** when `differingRatio ≤ 0.01`, configured
  identically to `maxDiffPixelRatio: 0.01` in `playwright.config.ts`;
- MAE is a **separate RGB metric**: mean over pixels of (|ΔR| + |ΔG| + |ΔB|)/3 on
  the 0–255 scale, reported for information; it is not the verdict metric.
- **Scope caveat:** the comparator applies the YIQ distance + maxDelta rule only.
  It does **not** implement pixelmatch's full pipeline — notably anti-aliasing
  detection/classification and alpha-blend handling — so differing-pixel counts
  can differ from pixelmatch's (and Playwright's) on AA-heavy edges. Thresholds
  match the suite's configuration; the comparators are not bit-for-bit
  equivalent.

| Baseline | MAE | differing px @ YIQ threshold | Verdict |
|---|---|---|---|
| `films-desktop` | 0.010 | 0 (ratio 0) | identical under threshold (raw AA only) |
| `films-index-open-desktop` | 0.007 | 0 (ratio 0) | identical under threshold (Phase 6 capture-state correction — see [VISUAL_CORRECTIONS.md](VISUAL_CORRECTIONS.md)) |
| `television-desktop` | 0.018 | 0 (ratio 0) | identical under threshold (raw AA only) |
| `production-desktop` | 0.000 | 0 | **byte-identical** |
| `production-trailer-desktop` | 0.000 | 0 | **byte-identical** |
| `not-found-desktop` | 0.000 | 0 | **byte-identical** |
| `films-tablet` | 0.005 | 0 (ratio 0) | identical under threshold (raw AA only) |
| `films-mobile` | 0.002 | 0 (ratio 0) | identical under threshold (raw AA only) |
| `production-mobile` | 0.000 | 0 | **byte-identical** |

Each baseline's folder in [`baseline-verification/`](parity-evidence/baseline-verification/)
contains `sbs.png`, `overlay.png`, `diff.png` for reviewer inspection. Screenshot inputs
are the preserved Phase 5 captures, except `nav-index-open`, which Phase 6
re-captured with the baseline-equivalent interaction recipe; comparator outputs
were regenerated. The nine approved files in `tests/visual-baselines/` are
unchanged.

### 4b. Geometry metrics & coverage — VERIFIED (measured cells)

Coverage is a **designed sample** of the 26-route × 11-viewport grid — **110 of 286
cells**, with identical screenshot and geometry sets (no cell has one without the
other). The full route × viewport matrix — screenshot availability, geometry
availability and result, test assertions, and explicitly listed missing coverage —
is [`coverage-matrix.md`](parity-evidence/coverage-matrix.md) /
[`coverage-matrix.json`](parity-evidence/coverage-matrix.json) (regenerate with
`node scripts/parity-coverage.mjs`):

- full 26-route sweeps at `desktop-1440x900`, `mobile-390x844`, `tablet-768x1024`
  (78 cells);
- 4-route samples (`/`, `/television`, `/production/tony`, `/production/hazbin-hotel`)
  at the other 8 viewports (32 cells) — `desktop-1600x900` is capture-only and is not
  part of the e2e test matrix;
- the **176 unmeasured grid cells are reported as missing** in the matrix; no
  measurement is claimed for them.

Rollup ([`metrics/summary.json`](parity-evidence/metrics/summary.json)) over the 110
measured cells:

- `horizontalScroll > 0`: **0 cells**
- elements escaping the viewport: **0**
- broken images: **0**
- non-200 responses: **0**
- text-clipping flags: 118, **all reviewed and benign-by-design** — `h1.sr-only` /
  a11y hint paragraphs (visually hidden on purpose) and `span.btn__p-mask` button
  text-roll masks (6 px overflow inside the hover mask is the mechanism).

---

## 5. Interaction states (14)

Each state was produced by the parity harness with its virtual-time advance mirroring
`tests/e2e/visual.spec.ts` recipes, then asserted against the DOM before capture. Raw
images: [`interactions/`](parity-evidence/interactions/); per-state machine notes:
[`MANIFEST.json`](parity-evidence/MANIFEST.json).

| State | Capture | Assertion | Classification |
|---|---|---|---|
| `gallery-arrow-select-second-film` | ✅ | lead title **"The Invite"** after ArrowRight + 8000 ms | **Verified** |
| `gallery-disc-flip-mid` | ✅ | Space + 500 ms, disc mid-turn | **Verified** (mid-state) |
| `gallery-disc-flip-settled` | ✅ | Space + 6000 ms, reviews shown (5 / 4½ stars visible) | **Verified** — see harness note §6 |
| `nav-index-open` | ✅ | `data-nav-dropdown="open"` | **Verified** |
| `nav-index-select-jump` | ✅ | lead **"Marty Supreme"** after selecting dropdown entry 4 | **Verified** |
| `nav-menu-closed-mobile` | ✅ | `data-menu-status` stays `"closed"` | **Not applicable by design — reference-verified** (no menu trigger exists in the original either) |
| `transition-detail-open-mid` | ✅ | Enter + 700 ms mid-dissolve | **Verified** (mid-state) |
| `transition-detail-open-done` | ✅ | hero **"Backrooms"** (first disc) | **Verified** |
| `production-trailer-poster-region` | ✅ | trailer still region scrolled into view | **Verified** |
| `production-credits-metadata` | ✅ | hero credit block in view | **Verified** |
| `production-up-next` | ✅ | up-next row in view | **Verified** |
| `trailer-lightbox-open-offline` | ✅ | `data-trailer-status="open"` + offline notice visible | **Verified (offline fallback path)** |
| `trailer-lightbox-controls` | ✅ | lightbox open, play/pause pressed | **Verified (offline fallback path)** |
| `not-found-shelf-seeded` | ✅ | seeded pick **"The Smashing Machine"** == predicted pick | **Verified** (PRNG-guard re-proved) |

**`nav-menu-closed-mobile`** (captured state: `data-menu-status="closed"`, bottom dock
visible) **— not applicable by design; classified against the reference
markup (earlier "open question" resolved).** The original website genuinely has **no
mobile menu trigger**: the complete `<nav>` markup of the live original (source lines
65–180, retrieved via the W3C Nu Html Checker source view on 2026-12-02 and corroborated
by a Wayback raw capture) contains exactly the logo, Films, Television and the Index
dropdown — no `[data-menu-button]`, no burger/hamburger, no "Open menu" label. Navigation
is handled by the persistent docked nav, identical to the local implementation (same
structure, same static `data-menu-status="closed"`, same absence of a trigger; the
runtime's menu-button state machine is a guarded, inert handler in both). Verbatim
evidence: [`original-nav-source.md`](parity-evidence/original-access/original-nav-source.md).
**Classification: verified equivalent behaviour — intentionally absent in the
reference.** No local functionality is missing; the captured state records the closed,
always-visible bottom dock (consistent with the approved `films-mobile` baseline). (A
related red herring is also resolved in the evidence file: nav items report
`visibility: hidden` early in the page lifetime because of the original's 20-second
`data-preload` intro gate, not because of a collapsed menu.)

**Trailer states — YouTube-dependent playback** is **Unverified by nature** (requires the
real YouTube embed + network). The captures prove the deterministic offline fallback: the
lightbox opens, the offline notice `EXTERNAL STREAM UNAVAILABLE OFFLINE` renders, and the
play/pause control toggles — identical to the approved `production-trailer-desktop`
baseline (pixel-identical, §4).

---

## 6. Harness findings (for reviewers)

1. **Capture-state equivalence matters (Phase 6).** The generic interaction loop
   freezes the clock before running the state recipe. That is correct for most
   states, but the Index-open baseline is produced by focusing the toggle
   *before* the freeze. Phase 6 added an optional `beforeFreeze` hook and used
   it for `nav-index-open`; the former 267 px "antialiasing" delta was a
   mid-transition scrollbar measurement plus a frozen-capture label-raster
   variation, not an application defect. See
   [VISUAL_CORRECTIONS.md](VISUAL_CORRECTIONS.md).
2. **SwiftShader screenshot pathology (worked around, documented).** After long
   gallery virtual-time advances, `page.screenshot` (and raw CDP `fromSurface: true`) can
   block indefinitely at rasterization in this bundled-Chromium/SwiftShader environment
   even though page state is correct. The harness therefore settles gallery states with a
   real-clock wait before capture (probed recipe: no-wait hang at 2.6 s advance; 90 s wait
   rescues) and falls back to a CDP **view-window** raster (`fromSurface: false`) when the
   normal pipeline still times out — used once, for `gallery-disc-flip-settled`, whose
   capture is verified correct.
3. **Per-capture browser contexts.** Sequential gallery captures in one context stall the
   second ready-wait (WebGL retention); every capture now opens a fresh context.
4. **Fetch-layer flattening** (multi-line quotes, hero wrap-words) is handled by the
   normalization rules in §3 — raw fetch text is preserved in
   [`original-records.json`](parity-evidence/content-parity/original-records.json) for
   reviewer spot-checks.

## 7. Reviewer quick-start

1. `docs/parity-evidence/MANIFEST.json` — inventory: 124 screenshots, 110 metric sets,
   26 content records, per-interaction notes.
2. `docs/parity-evidence/baseline-verification/results.json` — MAE table (§4);
   after Phase 6 all nine comparisons have 0 differing pixels at the threshold.
3. `docs/parity-evidence/metrics/summary.json` — per-route/viewport problems rollup (§4b).
4. `docs/parity-evidence/content-parity/content-diff.md` — readable content diff (§3).
5. Spot-check images in `desktop/`, `responsive/`, `interactions/` against
   `tests/visual-baselines/` (unchanged — §4).
