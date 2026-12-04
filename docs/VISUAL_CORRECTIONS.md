# Visual corrections — Phase 6

**Date:** 2026-12-03 · **Branch:** `arena/105f2b49-a24` · **Scope:** the Phase 5
visual evidence corpus, the nine approved baselines, and the application code
responsible for any demonstrated mismatch.

Phase 6 started from the accepted Phase 5 evidence. The original site and its
asset CDN still reject direct capture from this environment
(`SSL_ERROR_SYSCALL`, HTTP 000 on 2026-12-03), so **no original-versus-local
pixel claim is made here**. The work below concerns local evidence integrity
only; it does not establish, or pretend to establish, original-site pixel
parity.

## Outcome

- **Confirmed original-versus-local visual discrepancies:** none can be
  confirmed while the original cannot be captured (classification 5).
- **Confirmed application visual defects:** none found. No React component, CSS
  rule, runtime file, production record, artwork file, or responsive rule was
  changed.
- **One evidence-pipeline defect was confirmed and corrected:** the
  `nav-index-open` parity capture was not in the same state as the approved
  `films-index-open-desktop` baseline. The 267-pixel delta reported in Phase 5
  was misclassified as "dropdown-edge antialiasing"; it was a capture-state
  mismatch. The parity harness now uses the visual test's focus-before-freeze
  recipe, and the same comparison has **0 differing pixels** at the configured
  threshold.
- **All nine approved baselines are unchanged.** No baseline was regenerated,
  approved, or deleted.

## Discrepancy register

| Finding | Evidence | Root cause | Severity | Proposed correction | Classification |
|---|---|---|---|---|---|
| F-01 · `films-index-open-desktop` baseline ↔ fresh capture: 267 px (0.021 %), bbox `x=799, y=13, 78×145` | [`baseline-verification/results.json`](parity-evidence/baseline-verification/results.json) (before), `films-index-open-desktop__{sbs,overlay,diff}.png`, pixel-pair census below | The parity interaction recipe focused the Index toggle **after** `freeze()` and advanced only 300 ms of the 620 ms open transition. The scrollbar thumb was therefore measured while the scroller had zero height and stayed at its 20 % minimum clamp; the visual-test recipe measures the settled 63.51 % thumb. The two rasters also show different label states (word `Index` vs count `12`) for the same DOM end state, a bundled-Chromium/SwiftShader capture-path variation. | Low — evidence only; not an application defect | Capture the parity state with the visual test's focus-before-freeze recipe; keep the approved baseline unchanged | **3 — minor rendering variation**, with a **4 — browser/capture-specific** component. Not 1 (no original capture), not 2 (no app defect) |
| F-02 · Original-site pixels vs local pixels | [`original-access/access-log.md`](parity-evidence/original-access/access-log.md); direct re-test on 2026-12-03 (`curl` exit 35, HTTP 000 for both hosts) | Original host and CDN reject TLS/egress from the capture environment | Unverified | None available locally. Re-run `scripts/parity-capture.mjs` against the original if egress is restored | **5 — unverified because original reference capture is unavailable** |
| F-03 · Layout/geometry, typography, artwork, responsive proportions | 110 measured route/viewport cells in [`metrics/summary.json`](parity-evidence/metrics/summary.json); [`coverage-matrix.md`](parity-evidence/coverage-matrix.md); content parity 788/788 | No local overflow, escaping elements, broken images, non-200 routes, or content mismatch. Original pixels remain unavailable, so original equivalence is not asserted | No local finding | None | **5** for original equivalence; no local defect |
| F-04 · Other eight approved baselines | [`baseline-verification/results.json`](parity-evidence/baseline-verification/results.json) | 0 differing pixels at the configured threshold before and after the F-01 harness correction | None | None | No discrepancy |
| F-05 · Content and interaction states | [`content-diff.json`](parity-evidence/content-parity/content-diff.json) (788/788), [`MANIFEST.json`](parity-evidence/MANIFEST.json) interaction notes | All 26 routes, 24 production records, and 13 applicable interaction states verified; mobile menu is intentionally absent in the reference | None | None | No discrepancy |

## F-01 — investigation and correction

### Original observation

Phase 5 reported one non-zero baseline comparison:
`films-index-open-desktop` had MAE 0.049 and 267 differing pixels (0.021 %),
with a bounding box around the Index dropdown. It was described as
"dropdown-edge antialiasing".

### Local observation and evidence

The 267 pixels are not a uniform edge/AA effect. A pixel census of the two
captures shows two distinct state differences:

| Component | Visual-test baseline | Phase 5 parity capture | Pixel evidence |
|---|---|---|---|
| Index toggle label | Raster shows the word `Index` | Raster shows the count `12` | 180 px `0,0,0 → 214,211,209` and 45 px `0,0,0 → 255,255,255` around `x≈799–822, y≈13–24` |
| Dropdown scrollbar thumb | Settled height 63.51 % (66 px of a 104 px track) | 20 % minimum-clamp height (21 px) | Remaining changed pixels around `x≈871, y≈92–158` |

The DOM measurements explain the scrollbar half of the delta:

- `experienceCore.js` computes the thumb ratio from
  `scroller.clientHeight / scroller.scrollHeight`, clamped to
  `G.minThumbRatio = 0.2` (`D(e)`/`O(e)`).
- The Phase 5 parity recipe focused the toggle **after** `freeze()` and ran
  300 ms of virtual time. The dropdown's open transition is 620 ms, so the
  measurement ran while the scroller still had `clientHeight: 0`; the ratio was
  clamped to `0.2`. Playwright's `animations: 'disabled'` then fast-forwarded
  the CSS height to the final 288 px without re-running the runtime's
  measurement, leaving the 20 % thumb in the raster.
- The visual-test recipe focuses **before** `freeze()`, so the dropdown reaches
  its final layout (`scrollerClient: 228`, `scrollerScroll: 359`) and the
  runtime writes `height: 63.51%`.

The label half is a capture-path variation in the bundled
Chromium/SwiftShader environment: the visual-test recipe's DOM has the count
state applied (`word` at `translate(0%, -130%)`, `count` at `translate(0,0)`,
count hit-testable via `elementsFromPoint`), while its raster still shows the
word `Index`. The parity recipe's raster shows the count `12` for the same DOM
end state. This is not an application logic difference and is not reproducible
as a user-facing defect in normal real-time use; it is specific to the frozen
capture path. It is therefore classified as a browser/capture-specific
rendering variation, not a confirmed local visual defect.

### Correction

Only the evidence harness was changed:

- `scripts/parity-capture.mjs` gained an optional `beforeFreeze(page)` hook for
  interaction states.
- `nav-index-open` now performs the same focus/open steps as
  `tests/e2e/visual.spec.ts` **before** `freeze()` and then records the open
  state. The generic interaction loop still freezes first for all other states.
- No application file, stylesheet, runtime file, test assertion, tolerance, or
  baseline was modified.

### Before/after evidence

The Phase 5 before-images remain available in Git history; the after-images
are the committed `docs/parity-evidence/interactions/nav-index-open.png` and
`docs/parity-evidence/baseline-verification/films-index-open-desktop/`.

| Metric | Before (Phase 5) | After (Phase 6) |
|---|---|---|
| MAE (0–255 RGB, informational) | 0.049 | **0.007** |
| Differing pixels at YIQ threshold 0.2 | 267 | **0** |
| Differing ratio | 0.000206 (0.021 %) | **0** |
| Difference bounding box | `x=799, y=13, 78×145` | **none** |
| Within 1 % suite budget | yes | **yes** |

The remaining non-zero MAE (0.007) is sub-threshold raster noise; no pixel
exceeds the configured YIQ distance. The other eight comparisons are unchanged
and also report 0 differing pixels.

### Regression result

- `npm run test:visual`: **9 / 9 passed**, baselines unchanged.
- `node scripts/parity-diff.mjs`: **9 / 9 within tolerance, 9 / 9 with 0
  differing pixels** (4 byte-identical: `production-desktop`,
  `production-trailer-desktop`, `not-found-desktop`, `production-mobile`).
- Full Phase 1–5 regression suite: see below.

## Areas checked with no correction

- **Layout and geometry:** header/nav position, gallery and disc geometry,
  production hero, section spacing, and image positioning were covered by the
  110 measured cells and the nine baselines. No overflow, escaping elements,
  broken images, or non-200 responses were found.
- **Typography:** the local licensed fonts (PP Eiko, PP Museum, PP Neue
  Montreal) and their metrics are unchanged; no subjective font edits were
  made. The only text-state difference found was the F-01 capture artifact.
- **Artwork and image presentation:** all 24 production records and 72 artwork
  references remain validated by the existing content/asset suites; no artwork
  was replaced or recompressed.
- **Navigation and interactive states:** Index dropdown, gallery selection and
  disc flip, Barba transitions, UP NEXT, trailer lightbox, and 404 were
  re-checked through the existing functional and visual suites. The mobile
  menu remains intentionally absent, matching the reference markup.
- **Responsive behaviour:** the ten-viewport matrix and the owner-accepted
  mobile/tablet baselines were preserved; no responsive CSS was changed.

## Remaining unverified differences

Original-versus-local pixel parity remains **unverified** for every route and
state because the original host/CDN cannot be captured from this environment.
This includes all original typography, artwork, animation, and responsive pixel
comparisons. The 788/788 content parity result and the local geometry/baseline
evidence must not be read as proof of original pixel parity. No "100% pixel
parity" claim is made.

## Regression results (local, 2026-12-03)

| Command | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run validate:content` | Pass — 24 records, 72 local asset references + 26 routes |
| `npm test` | Pass — both typechecks, content validation, unit/component tests, legacy Node suites, production build, build-output tests, 226 route checks, 100 HTTP security checks |
| `npm run test:e2e` | **147 / 147 passed** (Chromium; gallery, navigation/history, dropdown, production pages, trailer lightbox, 404, responsive, reduced motion, accessibility) |
| `npm run test:visual` | **9 / 9 passed**; all nine baseline files unchanged |
| `npm run build` | Pass — `dist/index.html` + `404.html`, `routes.json`, `_redirects` |
| `node scripts/parity-diff.mjs` | **9 / 9 within tolerance, 9 / 9 with 0 differing pixels** |
| GitHub Actions (PR #6) | **Pass** — typecheck/validation/unit/component/build/HTTP, visual regression, browser shards 1–6, and the required-checks gate |

The CI run is linked from the pull request for this branch.

## Files changed

- `scripts/parity-capture.mjs` — targeted `beforeFreeze` hook and the
  `nav-index-open` recipe.
- `docs/parity-evidence/interactions/nav-index-open.png` — recaptured in the
  baseline-equivalent state.
- `docs/parity-evidence/baseline-verification/results.json` and
  `films-index-open-desktop/{sbs,overlay,diff}.png` — regenerated comparator
  evidence.
- `docs/VISUAL_CORRECTIONS.md` — this record.
- `docs/VISUAL_PARITY_AUDIT.md`, `docs/VISUAL_REGRESSION.md`, `README.md` —
  Phase 6 status and corrected interpretation of the former 267 px finding.