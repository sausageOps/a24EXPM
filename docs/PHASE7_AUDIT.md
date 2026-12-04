# Phase 7 audit — defect repair and production baselines

Date: 2026-12-03. Branch: `arena/f4ee4247-a24`. Base:
`9a76bc675584f4f972f1264d5681e65e37a0b3e8` (`main`).

Phase 4 recorded seven product defects in `TESTING_AUDIT.md` and deliberately
left them in the protected runtime/original markup. Phase 7 reproduced those
behaviours in Chromium, made the smallest source changes that correct them,
and converted every "known gap" pin into a positive regression test. The
external YouTube playback question (Phase 4 finding 8) remains a manual check
and is not presented as fixed.

Detailed records: [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md) (defects
1–5 and axe baseline), [RUNTIME_RELIABILITY.md](RUNTIME_RELIABILITY.md)
(defects 6–7, WebGL/animation lifecycle and runtime integrity), and
[PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) (lab measurements). The test
commands and suite organisation are in [TESTING.md](TESTING.md).

## 1. Defects and repairs

| # | Root cause reproduced in the browser | Source change | Regression coverage |
| --- | --- | --- | --- |
| 1 | The focusable gallery had `outline: none` on `:focus-visible` and no replacement indicator (WCAG 2.4.7). | `src/styles/site.css` no longer suppresses the gallery's focus-visible outline; it draws a 2 px `currentColor` outline inside the frame. `bootstrapEngine.ts` records keyboard versus pointer modality in `html[data-keyboard-focus]`, so the runtime's automatic focus on load does not draw a touch/pointer ring. | `accessibility.spec.ts` — "the focusable gallery shows a visible keyboard focus indicator". |
| 2 | GSAP SplitText's default `aria: "auto"` put a synthetic `aria-label` on paragraph elements while gallery/production text was split (axe `aria-prohibited-attr`). | Both SplitText call sites in `src/runtime/experienceCore.js` now pass `aria: "none"`; the real split line text stays exposed and no prohibited attribute is written. | `accessibility.spec.ts` records mutations throughout the intro and asserts no labelled paragraph and at least one exposed `.disc-line`. |
| 3 | The shelf runtime builds `aria-label="<kicker>: <title>"` from original markup. Production pages had no kicker attributes, producing `": Marty Supreme"`. The visible credit link also had a static label that did not match its CSS-uppercased text, and its two lines were joined without a space in the accessible name. | `ProductionMain.tsx` supplies `data-scroll-next-kicker-film="Next film"` / `data-scroll-next-kicker-television="Next show"`, removes the credit `aria-label`, and leaves a real space between the credit paragraphs. | `ProductionMain.test.tsx`; `accessibility.spec.ts` — "the production shelf link and credit expose their visible text as the accessible name" (film and television records). |
| 4 | The 404 logo link had no accessible name: only the runtime's Index-dropdown path added one (axe `link-name`). | `Navbar.tsx` renders `aria-label="A24 home"` on every route. | `Shell.test.tsx`; the 404 axe scan and `accessibility.spec.ts` logo-name assertion; `KNOWN_FINDINGS` entries for the credit and logo are removed. |
| 5 | Under reduced motion the global rule sets `transition-duration: .01ms` on `*`. Since the initial `transition-property` is `all`, `visibility` was still transitioning when the lightbox set `data-trailer-status="opening"` and immediately called `focus()`. Focus fell to `<body>` even though the dialog became visible. | The reduced-motion block now sets `[data-trailer-lightbox]{transition:none}`, making `visibility` change immediately before the focus call. | `accessibility.spec.ts` — "with reduced motion, opening the trailer moves focus into the dialog" (focus and 12 Tab stops); `reduced-motion.spec.ts` pointer-open focus assertion. Both were checked against the base build, where focus landed on `BODY`. |
| 6 | A failed YouTube script element stayed in the document. The loader cleared its promise but the next open saw the old script and waited for a callback that could never arrive, leaving an empty player. | The script's `onerror` removes the failed element, so the next open creates a fresh request; when it fails, the normal offline notice is shown. | `trailer-lightbox.spec.ts` — "the offline notice and state are correct on every open" (three open/close cycles, no iframe, no page errors). |
| 7 | Barba requested unknown in-app URLs, received HTTP 404, and its page promises rejected with plain objects; on history navigation this raced the full-document fallback. | `localRouteResponder.tsx` installs capture-phase click and `popstate` handlers that recognise a same-origin URL resolving to `not-found` and hand it to the browser before Barba can issue the request. No global rejection suppression and no new empty catches. | `not-found.spec.ts` — history test now requires zero page errors and observes a real 404 document response; `navigation.spec.ts` unknown-route path. |

## 2. Executed regression results

All commands ran against the production build served by `server.mjs` on
`127.0.0.1:4174`, Chromium 158 from `@sparticuz/chromium`, software WebGL on
two CPUs. Browser specs were run in four sequential groups because a single
invocation exceeds the sandbox's 30-minute command limit; every functional
spec was executed, and the one failure seen with two workers was rerun with
one worker and passed.

| Layer | Result |
| --- | --- |
| `npm run test:fast` | exit 0 — app and test typecheck, content validation, unit **58/58**, component **157/157**, assets **80/80**, SSR render **30/30**, content **112/112**, content-edit **91/91**, runtime contracts, build, build output **19/19**, production routes **226/226**, HTTP security **100/100** |
| `npm run test:servers:nobuild` | **5/5** suites (production routes/assets/security; dev routes/assets/host allowlist; preview routes/assets/host allowlist) |
| Functional browser (`chromium-desktop`) | **148 passed, 1 skipped, 0 failed** of 149. Skipped: the `@network` real-YouTube test, because YouTube is unreachable from the sandbox. |
| Visual (`visual`) | **9/9** |
| Runtime integrity | New `experienceCore.js` SHA-256 `d541e2d6f3d2b8107c49b8111ee703c95f15c0c71042fc594c4610cedc74b3b0`, 267,562 bytes; lexical inventory regenerated; bootstrap idempotence/order/metadata checks pass. |

The repeated-navigation test timed out once while two browser workers were
competing for software WebGL; the same test passed alone and the complete
navigation/home/index/television group then passed **27/27** with one worker.
This is recorded rather than hidden.

## 3. Production accessibility baseline

Axe (WCAG 2.0/2.1/2.2 A/AA plus best practice) ran against the production
build for all six states. Raw reports are in `test-results/a11y-findings/`.

| State | Rules passed | Violations |
| --- | ---: | ---: |
| Films gallery | 35 | 0 |
| Television gallery | 35 | 0 |
| Production (`/production/tony`, shelf built) | 38 | 0 |
| 404 (`/definitely-not-a-route`) | 26 | 0 |
| Films with Index open | 38 | 0 |
| Production with trailer open | 28 | 0 |

`KNOWN_FINDINGS` is intentionally empty now. The scan still fails on any new
violation and on any documented finding that stops occurring.

## 4. Production performance baseline

Measured with Chromium's Performance API after the production build had
loaded, then waiting two seconds for the scene. `ready` is the test helper's
application-ready signal (it includes the gallery intro); LCP/long tasks are
browser-reported. These are lab diagnostics on software WebGL, not field
metrics or a pass/fail budget.

| Route | Ready | FCP | LCP | Long tasks (count / total / max) | Resource transfer | DOM nodes | JS heap used |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| `/` | 6,834 ms | 292 ms | 5,936 ms | 7 / 1,635 ms / 811 ms | 1.35 MB + 2.06 MB document | 656 | 19.3 MB |
| `/television` | 7,413 ms | 304 ms | 9,556 ms | 6 / 1,901 ms / 1,528 ms | 1.38 MB + 2.06 MB document | 665 | 16.1 MB |
| `/production/tony` | 405 ms | 208 ms | 364 ms | 8 / 653 ms / 111 ms | 0.58 MB + 2.06 MB document | 483 | 21.7 MB |
| `/definitely-not-a-route` | 688 ms | 184 ms | 184 ms | 7 / 2,010 ms / 1,470 ms | 0.39 MB + 2.06 MB document | 318 | 12.7 MB |

The document is the single-file application bundle (2,063,406 bytes at the
time of measurement). Gallery routes preload their disc artwork, which
dominates resource transfer. No performance optimization is claimed here;
this is the comparison point for future changes.

## 5. Remaining limits

- Real YouTube playback: CI previously received player error 150. The
  sandbox cannot reach YouTube, so only the scripted player contract and the
  offline failure path are verified. A normal browser on the deployed origin
  must confirm actual playback.
- Chromium only; software WebGL only; no real touch device and no screen
  reader. Axe plus structural/focus checks do not replace a VoiceOver/NVDA
  pass.
- The performance figures are a single-run lab baseline, not a budget or a
  memory-leak test.
