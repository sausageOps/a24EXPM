# Visual regression

Screenshot comparison of the real application against committed baselines.
The tests are in `tests/e2e/visual.spec.ts` (Playwright project `visual`); the
baselines are in `tests/visual-baselines/`.

```bash
npm run test:visual          # compare; never writes a baseline
npm run test:visual:update   # regenerate baselines (review before committing!)
npm run test:report          # open the report with expected / actual / diff
```

## What is covered

| Baseline | Route | Viewport | State |
| --- | --- | --- | --- |
| `films-desktop.png` | `/` | 1440×900 | Gallery settled on the first film |
| `films-index-open-desktop.png` | `/` | 1440×900 | Index dropdown open |
| `television-desktop.png` | `/television` | 1440×900 | Gallery settled on the first series |
| `production-desktop.png` | `/production/tony` | 1440×900 | Top of the page |
| `production-trailer-desktop.png` | `/production/tony` | 1440×900 | Trailer lightbox open, offline fallback |
| `not-found-desktop.png` | unknown URL | 1440×900 | 404 page after its (seeded) pick has landed |
| `films-tablet.png` | `/` | 820×1180 | Gallery |
| `films-mobile.png` | `/` | 390×844 | Gallery |
| `production-mobile.png` | `/production/tony` | 390×844 | Top of the page |

Nine screenshots, viewport-sized (not full page).

## What is **not** covered

- **Motion.** Every screenshot is a settled state under
  `prefers-reduced-motion: reduce`. Intro, page transitions, disc flight, the
  Space-key flip and scroll-driven animation are not compared. Their behaviour
  (not appearance) is covered by the functional tests.
- **The animated appearance of a page** (what a visitor without the
  reduced-motion preference sees mid-animation).
- **The other 23 production pages**, lower sections of the production page,
  and viewports other than the three above. Layout at ten viewports is checked
  geometrically by `responsive.spec.ts`, not by pixels.
- **A playing trailer.** Third-party requests are blocked, so the lightbox
  shows its offline notice instead of a YouTube frame.
- **Other browsers and real GPUs.** Baselines come from one Chromium build with
  software WebGL; they say nothing about Safari, Firefox or GPU drivers.

A green visual run therefore means "these nine states did not change", not
"the site looks right".

## How the screenshots are made deterministic

The application is full of deliberate randomness and continuous animation.
Each source is pinned before the screenshot, without altering the application
under test:

| Source of variation | How it is pinned |
| --- | --- |
| Continuous render loop, GSAP timelines | Playwright's controlled clock (`page.clock`) is advanced and then frozen, so no frame runs during capture |
| Entrance animations | `prefers-reduced-motion: reduce` — the app's own settled state |
| `Math.random` (procedural textures, the 404 page's random pick) | Replaced by a seeded generator before any app code runs; restarted at the start of the 404 roll so the pick does not depend on earlier, timing-dependent consumption |
| Wall-clock time | Fixed date |
| Third-party content | All non-local requests are aborted |
| Fonts and images | `document.fonts.ready` and visible images are awaited |
| Browser build | The version-pinned Chromium from `@sparticuz/chromium` (exact version in `package-lock.json`), forced for this project even when a system Chrome exists |
| GPU | SwiftShader software WebGL, identical on every machine |

Nothing is hidden, masked or restyled for the screenshot.

The 404 test also asserts that the production on the disc is the one the seed
predicts, so a baseline can never silently "match" a different pick.

### Tolerance

`maxDiffPixelRatio: 0.01` (1 % of pixels) with Playwright's default per-pixel
colour threshold; set in `playwright.config.ts`. It absorbs sub-pixel
anti-aliasing noise from software rendering. A moved, missing, resized or
recoloured element changes far more than 1 % in practice, but a change smaller
than that — for example a one-word text edit in small type — can pass. That is
a limit of screenshot testing; content is asserted exactly by the unit,
component and functional tests.

There are **no retries** for the visual project, locally or in CI: a
screenshot that only matches on the second attempt is a failure.

## When the visual test fails

1. Open the report: `npm run test:report` (in CI download the
   `visual-regression-report` artifact). Each failure has *expected*, *actual*
   and *diff* images, also under `test-results/playwright/`.
2. Decide which it is:
   - **Unintended change** → fix the code. Do not touch the baseline.
   - **Intended change** → update the baseline (below) in the same pull
     request as the change that caused it.
   - **Nothing visibly different, tiny scattered diff** → environment drift
     (different Chromium build or a changed dependency). Find the cause before
     updating anything; do not raise the tolerance to make it pass.

## Updating baselines

```bash
npm run test:visual:update
git status tests/visual-baselines      # exactly the files you expected?
```

Then **look at every changed PNG** (the pull-request image diff is the review
surface) and run `npm run test:visual` once more to confirm the new baselines
are reproducible. Commit them with the code change and say in the PR why the
appearance changed.

Rules:

- CI never updates baselines. The `visual` job additionally fails if a run
  created or modified anything in `tests/visual-baselines/`, so a missing
  baseline cannot pass by being generated on the fly.
- Update only the baselines affected by your change. If unrelated ones change,
  stop and investigate.
- Upgrading `@sparticuz/chromium`, `three`, `gsap` or fonts can legitimately
  shift pixels. Do the upgrade in its own PR with regenerated baselines.

## Adding a screenshot

Add a test to `visual.spec.ts` using the existing `prepare` / `settle` helpers,
bring the page into a state identified by an assertion (not by a delay), then
`await expect(page).toHaveScreenshot('name.png')`. Generate the baseline, run
the comparison at least twice, and add the row to the table above. Prefer few,
stable, meaningful states: each one costs review time on every visual change.

## Phase 5 parity evidence (docs/parity-evidence/)

Phase 5 added a separate, non-regression evidence pipeline alongside the nine
baselines. It never writes to `tests/visual-baselines/`:

```bash
# 1. serve the production build (dedicated port so :3000/:4174 stay free)
npm run build && PORT=4175 HOST=127.0.0.1 node server.mjs &

# 2. capture local evidence (26-route sweeps at 3 viewports, 4-route samples at 8 more, + interaction states)
npm run parity:capture            # or: node scripts/parity-capture.mjs --sets=A --routes=/
npm run parity:diff               # baseline-verification: sbs/overlay/diff + pixelmatch-YIQ metrics per baseline
npm run parity:content            # content parity vs the reference-site records
npm run parity:coverage           # route x viewport coverage matrix of the corpus
```

`parity-capture.mjs` reuses the exact determinism of `visual.spec.ts` (same
seeded `Math.random`, same frozen clock, reduced motion, bundled Chromium +
SwiftShader, hermetic network, fonts/images awaited) and writes:

- `docs/parity-evidence/desktop/` — per-route screenshots at 1280/1440/1600/1920 widths
- `docs/parity-evidence/responsive/` — the ten-viewport matrix + per-route mobile/tablet sweeps
- `docs/parity-evidence/interactions/` — gallery, navigation, transition, trailer and 404 states
- `docs/parity-evidence/metrics/` — per-route geometry/overflow/typography facts (JSON)
- `docs/parity-evidence/content-parity/` — reference-site records + diff report
- `docs/parity-evidence/coverage-matrix.{json,md}` — route × viewport coverage matrix (what is actually captured, asserted and missing)
- `docs/parity-evidence/baseline-verification/` — baseline ↔ capture comparisons (pixelmatch-YIQ)

### Phase 6 capture-state correction

The `nav-index-open` interaction state now uses an optional `beforeFreeze`
recipe so it is captured under the same conditions as the
`films-index-open-desktop` baseline (the visual test focuses the Index toggle
before `freeze()`; the generic interaction loop freezes first). The Phase 5
267-pixel "dropdown-edge antialiasing" delta was a mid-transition scrollbar
measurement plus a frozen-capture label-raster variation, not an application
defect. After the correction, `baseline-verification/results.json` reports
**9 / 9 within tolerance and 9 / 9 with 0 differing pixels** (4 byte-identical);
the nine files in `tests/visual-baselines/` are unchanged. Full investigation,
classification and before/after measurements:
[VISUAL_CORRECTIONS.md](VISUAL_CORRECTIONS.md).

How to review these: they are **evidence for the parity audit**
([VISUAL_PARITY_AUDIT.md](VISUAL_PARITY_AUDIT.md)), not pass/fail snapshots.
`metrics/summary.json` lists every route/viewport with horizontal overflow,
escaped elements, clipped text or broken images — those rows are the actionable
findings. `baseline-verification/results.json` quantifies how close the fresh
captures are to the nine approved baselines (MAE — a separate RGB metric — plus
% differing pixels at the pixelmatch-YIQ colour-distance threshold; the
comparator uses the distance + maxDelta rule only, not pixelmatch's full
anti-alias pipeline — see the `parity-diff.mjs` header). After Phase 6 all nine
comparisons have 0 differing pixels at the threshold; the maximum MAE is
0.018. A change to the accepted appearance still goes through the baseline
process above; the parity corpus is regenerated deliberately with
`npm run parity:capture` and reviewed in the PR.

## Verified in this repository

The baselines were generated in the development sandbox (bundled Chromium 158,
SwiftShader) and then compared again in three separate runs (9 / 9 each, one
of them against a fresh production build); see
[TESTING_AUDIT.md](TESTING_AUDIT.md) for the exact runs. They were then
compared on GitHub Actions runners (`ubuntu-24.04`) in the pull request's CI
runs and matched unchanged, 9 / 9 each time. The browser binary and the
software renderer are the same in both places. If a future run reports
differences without a code change (for example after a runner image update
that changes font fallback), regenerate the baselines deliberately and review
them rather than loosening the tolerance.
