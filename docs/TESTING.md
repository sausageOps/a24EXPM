# Testing

How the test suite is organised, how to run it, and how to add to it.
The audit that motivated this layout is in [TESTING_AUDIT.md](TESTING_AUDIT.md);
screenshot baselines are covered in [VISUAL_REGRESSION.md](VISUAL_REGRESSION.md).
Phase 7 repair and baseline records:
[ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md),
[PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md),
[RUNTIME_RELIABILITY.md](RUNTIME_RELIABILITY.md), and the consolidated
[PHASE7_AUDIT.md](PHASE7_AUDIT.md).

## Quick reference

| Command | What it runs | Needs a browser | Typical time¹ |
| --- | --- | --- | --- |
| `npm test` | Alias of `npm run test:fast` | no | ~1 min |
| `npm run test:fast` | typecheck (app + tests) → content validation → unit → component → asset audit → SSR render → content + content-edit → runtime contracts → **build** → build-output → production routes → HTTP security | no | ~1 min |
| `npm run test:all` | `test:fast` + all three servers + every browser test (functional, responsive, reduced motion, accessibility, visual) | yes | see below |
| `npm run test:unit` | Pure logic: selectors, router, site configuration | no | seconds |
| `npm run test:components` | React components rendered in jsdom with Testing Library | no | seconds |
| `npm run test:watch` | Unit + component tests in watch mode | no | — |
| `npm run test:build` | Builds, then checks the shape of `dist/` | no | ~15 s |
| `npm run test:security` | Builds, then attacks the real `server.mjs` over HTTP | no | ~15 s |
| `npm run test:servers` | Builds, then runs the route/asset/host suites against the **production**, **dev** and **preview** servers (started automatically on their own ports) | no | ~30 s |
| `npm run test:e2e` | Browser tests: gallery, navigation, production pages, trailer, 404, responsive, reduced motion, accessibility | yes | long² |
| `npm run test:responsive` | Responsive + reduced-motion browser tests only | yes | long² |
| `npm run test:a11y` | Accessibility browser tests only (axe-core + keyboard/focus) | yes | minutes |
| `npm run test:visual` | Screenshot comparison against committed baselines | yes | minutes |
| `npm run test:visual:update` | Regenerates baselines — **review before committing** | yes | minutes |
| `npm run test:e2e:ui` | Playwright UI mode for debugging | yes | — |
| `npm run test:report` | Opens the last Playwright HTML report | — | — |
| `npm run typecheck` / `typecheck:tests` | TypeScript for the app / for tests and test configs | no | seconds |

The pre-existing scripts are unchanged and still available individually:
`validate:content`, `test:content`, `test:content-edit`, `test:assets`,
`test:render`, `test:runtime`, `test:routes`, `test:routes:dev`, `test:hosts`,
and `test:legacy` (the exact command `npm test` used to run).

¹ Measured in a 2-CPU sandbox. ² The Three.js scenes are rendered by a software
GL implementation when no GPU is present (CI, containers). One page load takes
10–40 s there, so the full browser suite takes a long time on small machines;
on a workstation with a GPU-less but faster CPU it is several times quicker.
CI splits it across shards.

Commands ending in `:nobuild` (`test:build:nobuild`, `test:security:nobuild`,
`test:servers:nobuild`) skip the build and test whatever is in `dist/`. Use
them only straight after a build of the same source.

## Verified Phase 7 baseline

Executed on 2026-12-03 against the production build on `127.0.0.1:4174`:

| Suite | Result |
| --- | --- |
| `npm run test:fast` | exit 0 — typechecks, validation, unit **58**, component **157**, assets, SSR **30**, content **112**, content-edit **91**, runtime contracts, build, build output **19**, routes **226**, HTTP security **100** |
| `npm run test:servers:nobuild` | **5/5** suites |
| Functional browser (`chromium-desktop`) | **148 passed, 1 skipped, 0 failed** of 149 (the skip is the `@network` real-YouTube test; the sandbox cannot reach YouTube) |
| Visual (`npm run test:visual`) | **9/9** |
| Accessibility scans | **0 violations** in all 6 states; all former known-gap tests now assert the corrected behaviour |

The browser suite is split into sequential groups in the sandbox because a
single invocation exceeds the 30-minute command limit. Every spec was run.
One repeated-navigation test timed out under two-worker software-WebGL load;
it passed alone and its complete group then passed **27/27** with
`--workers=1`, so it is recorded as a resource-sensitive test rather than
hidden.

## The layers and what each one is for

```
tests/
  unit/                 Vitest, node         pure functions and data rules
  components/           Vitest, jsdom        React markup the runtime depends on
  build/                Vitest, node         the real dist/ output
  http/                 Vitest, node         real HTTP against a spawned server.mjs
  e2e/                  Playwright, Chromium the real app in a real browser
    support/            fixtures, readiness, layout + a11y helpers, YouTube stub
  visual-baselines/     committed screenshots (reviewed)
scripts/                pre-existing Node suites (content, routes, SSR, assets, runtime)
```

| Layer | Runs against | Catches | Does **not** prove |
| --- | --- | --- | --- |
| Unit | TypeScript modules | Wrong selector/route/metadata logic, catalog rule violations | Anything about the DOM or browser |
| Component | Components in jsdom | Missing/renamed attributes and hooks the runtime reads, wrong content wiring, ARIA attributes in markup | Layout, CSS, WebGL, runtime behaviour (jsdom has none of them) |
| Legacy scripts | Source, SSR output, `server.mjs` | Content schema, asset existence, SSR of all 26 routes, route status codes, runtime contract inventory | Browser behaviour |
| Build | Files in `dist/` | Broken asset paths, missing artwork, stray chunks, wrong `routes.json` / `_redirects` | That the page works when loaded |
| HTTP security | Spawned `server.mjs` | Path traversal, malformed encodings, method handling, host-header reflection, HTML-for-missing-asset, header regressions | Hosting-platform behaviour (CDN, proxy) |
| Servers | `node server.mjs`, `vite`, `vite preview` | A route or asset that works on one server and not another; host allowlist regressions | — |
| E2E | Production build in Chromium | Real interaction: gallery input, Barba navigation, history, trailer lightbox, 404 shelf, dropdown | Visual appearance; other browser engines |
| Responsive | Same, at 10 viewports | Horizontal overflow, clipped or off-screen content and controls, canvas sizing, live resize | Pixel-level appearance |
| Reduced motion | Same, with the preference emulated | The preference being ignored; content left hidden when animation is skipped | Subjective smoothness |
| Accessibility | Same, axe-core + scripted keyboard | WCAG A/AA rule violations, focus order, focus visibility, dialog focus management, live region | Screen-reader experience; needs manual review. Phase 7: 6 states, 0 violations; see [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md) |
| Visual | Same, screenshots | Unintended visual change to the covered states | See [VISUAL_REGRESSION.md](VISUAL_REGRESSION.md) for exact coverage and limits |

## Running the browser tests

```bash
npm run test:e2e                                   # everything except screenshots
npx playwright test tests/e2e/home.spec.ts         # one file
npx playwright test -g "Index dropdown"            # by title
npx playwright test tests/e2e/home.spec.ts:100     # one test by line
npm run test:e2e:ui                                # interactive debugging
```

Playwright builds the production bundle and starts `server.mjs` on port 4174
itself. To test a server that is already running:

```bash
PORT=4174 HOST=127.0.0.1 node server.mjs &
PLAYWRIGHT_BASE_URL=http://127.0.0.1:4174 npx playwright test
```

### Which browser is used

`tests/e2e/support/browser.ts` picks, in order:

1. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if set;
2. Playwright's own Chromium if you ran `npx playwright install chromium`;
3. otherwise the Chromium that comes with the `@sparticuz/chromium` dev
   dependency — nothing to download, works where the Playwright CDN is blocked.

CI sets `PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1` so option 3 is always used, and the
`visual` project always uses option 3 so screenshots come from the binary that
produced the baselines. The run prints the browser it chose.

Only Chromium is tested. Firefox and WebKit are not covered — see the audit.

### Ports

| Port | Used by |
| --- | --- |
| 3000 | `npm run dev` (yours — tests never touch it) |
| 4173 | `npm run preview` (yours) |
| 4174 | Playwright's production server |
| 4175 / 4176 / 4177 | `test:servers` dev / preview / production |
| random free port | each HTTP security test file |

## When a test fails

**Vitest (unit, component, build, HTTP)** prints the assertion, a diff and the
source line. HTTP and build tests never print whole HTML documents: bodies are
compared by marker or SHA-256 digest so a failure stays readable.

**Playwright** keeps, for every failed test, under `test-results/playwright/<test>/`:

| File | Use |
| --- | --- |
| `error-context.md` | The error, the locator call log and an accessibility snapshot of the page |
| `test-failed-1.png` | Screenshot at the moment of failure |
| `trace.zip` | Full trace: `npx playwright show-trace <path>` (DOM snapshots per step, console, network) |
| `*-actual.png`, `*-expected.png`, `*-diff.png` | Visual tests only |

`npm run test:report` opens the HTML report. In CI the same files are uploaded
as artifacts for every shard, whether it passed or failed.

Rules of thumb for diagnosing a browser failure:

- *Element not found / attribute never appeared* — open the trace and look at
  the DOM snapshot of the failing step before assuming a timing problem.
- *Timeout in `waitForAppReady`* — the page did not finish booting. The trace's
  console tab shows runtime errors; `runtimeErrors` fixtures report them too.
- *Passes alone, fails in a full run* — the machine is overloaded. Run with
  `--workers=1`. Do not raise a timeout to hide a real hang.

## Writing tests

### Choose the cheapest layer that can actually fail for the bug

- Logic with no DOM → `tests/unit`.
- "This element/attribute must be rendered" → `tests/components`.
- "This URL must answer with this status/header/body" → `tests/http`.
- "This file must exist in the build" → `tests/build`.
- Anything involving the runtime, CSS, layout, focus or navigation → `tests/e2e`.

A component test cannot prove the gallery works: jsdom has no layout, no WebGL
and does not run the runtime. Do not add jsdom tests that claim otherwise.

### Take expectations from the source of truth

Import from `src/data` and `src/lib` (or use the `catalog` fixture in E2E)
instead of copying titles, counts or routes into tests. A handful of literal
anchors (`'A24 — 404'`, 12 films, 26 routes) exist on purpose so that a
catalog-wide accident is still noticed.

### E2E essentials

```ts
import { test, expect, gotoRoute } from './support/fixtures';

test('…', async ({ page, catalog, runtimeErrors }) => {
  await gotoRoute(page, '/');                    // loads AND waits until input is accepted
  await page.locator('[data-disc-gallery]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-disc-gallery]'))
    .toHaveAttribute('data-active-film-index', '1');
  expect(runtimeErrors.pageErrors).toEqual([]);
});
```

- **Always go through `gotoRoute` / `waitForAppReady`.** The runtime discards
  input until the intro has finished; `data-disc-ready` alone is not enough.
- **After an in-app navigation call `waitForSingleContainer`.** Two Barba
  containers exist during a transition by design.
- **Assert state, never sleep.** Use web-first assertions and `expect.poll`.
  The only fixed waits in the suite (two in `home.spec.ts`) precede an
  assertion that something did *not* happen; never add one to wait for
  something that should happen.
- **Select by the runtime's own hooks** (`data-*` attributes, roles, labels) —
  they are the contract documented in `docs/RUNTIME_DOM_CONTRACT.md`.
- **Do not scan whole HTML documents with regular expressions.** The shell
  inlines a 2 MB bundle containing markup-like string literals.
- **The network is hermetic.** The `test` exported by `support/fixtures.ts`
  aborts every request that does not go to the server under test, so a run
  never depends on a third party. A test that really needs the internet puts
  `@network` in its title and is skipped when the network is unreachable.
- **Third parties are stubbed, the app is not.** Only YouTube is replaced
  (`support/youtubeStub.ts`, used by `trailer-controls.spec.ts`); nothing
  inside the application may be mocked.

### Known constraints of the environment

- WebGL is software-rendered without a GPU: page loads are slow and timeouts
  are generous. They are upper bounds; assertions return as soon as they pass.
- The gallery's Space-key disc flip changes only WebGL pixels. Tests assert the
  keyboard contract, not the rendered flip (recorded as a gap in the audit).

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

| Job | Contents | Fails the build |
| --- | --- | --- |
| `verify` | Both typechecks, content validation, unit, component, assets, SSR, content, content-edit, runtime contracts, build, build-output, production routes, HTTP security, all three servers | on any failing step |
| `e2e` (6 shards) | Every browser test except screenshots, distributed per test so the shards are equal in size | on any failing test |
| `visual` | Screenshot comparison; also fails if the run would create or change a baseline | on any difference |
| `ci-passed` | Single required status that is green only if all of the above succeeded | — |

The check to require on `main` is the `ci-passed` job, whose name on GitHub is
**`All required checks passed`**.

Failed tests appear as annotations on the pull request (Playwright's `github`
reporter); reports, traces and screenshots are uploaded as artifacts.

There is no `continue-on-error` and no retried-until-green visual test.
Functional browser tests get one retry in CI; a test that needs it is reported
as *flaky* in the report and should be fixed, not ignored.
