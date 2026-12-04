# Accessibility audit (Phase 7)

Date: 2026-12-03. Scope: the production build in Chromium 158, using
axe-core (WCAG 2.0/2.1/2.2 A/AA and best-practice rules), structural checks,
scripted keyboard operation and accessible-name assertions. The Phase 4
findings and their history are in [TESTING_AUDIT.md](TESTING_AUDIT.md); the
consolidated repair record is in [PHASE7_AUDIT.md](PHASE7_AUDIT.md).

## Result

The five accessibility defects carried over from Phase 4 are fixed. All six
axe scans are clean, and each former "known gap" now has a positive regression
test. No rule is disabled or excluded.

| State | URL / condition | Rules passed | Violations |
| --- | --- | ---: | ---: |
| Films gallery | `/` | 35 | 0 |
| Television gallery | `/television` | 35 | 0 |
| Production | `/production/tony`, lazy shelf built | 38 | 0 |
| 404 | `/definitely-not-a-route` | 26 | 0 |
| Films, Index open | `/` | 38 | 0 |
| Production, trailer open | `/production/tony` | 28 | 0 |

Raw output is written to `test-results/a11y-findings/` on every run.
`KNOWN_FINDINGS` in `tests/e2e/support/a11y.ts` is empty; the comparison still
fails on a new violation or on a previously documented violation that stops
occurring.

## Defects repaired

1. **Gallery focus indicator (WCAG 2.4.7).** The gallery suppressed
   `:focus-visible` with `outline: none` and had no replacement. It now has a
   2 px `currentColor` outline inside its frame. `bootstrapEngine.ts` records
   keyboard versus pointer modality in `html[data-keyboard-focus]`: keyboard
   focus shows the indicator, while the runtime's automatic focus on load does
   not leave a pointer/touch ring. The test asserts `:focus-visible`, a
   non-`none` outline and an outline width of at least 1 px.
2. **SplitText paragraph names (WCAG 4.1.2).** SplitText's default
   `aria: "auto"` wrote `aria-label` to `<p>` elements while text was split.
   Both runtime call sites now use `aria: "none"`. A MutationObserver records
   the whole intro: no paragraph receives `aria-label`, and exposed
   `.disc-line` elements are present.
3. **Credit name and next-production name (WCAG 2.5.3 / 4.1.2).**
   `ProductionMain.tsx` now supplies the category kickers the shelf runtime
   reads (`Next film` / `Next show`), so the runtime's hidden hit-target name
   is no longer `": Marty Supreme"`. The visible credit link no longer has a
   synthetic label that conflicts with its CSS-uppercased visible text, and a
   real space separates its two paragraphs. The accessible name is
   "An experiment by Ravi Klaassens"; film and television shelf names are
   asserted from the catalog.
4. **404 logo name (WCAG 2.4.4 / 4.1.2).** `Navbar.tsx` renders
   `aria-label="A24 home"` on every route, including the 404 page where the
   Index-dropdown enhancement does not exist.
5. **Reduced-motion dialog focus.** The global reduced-motion rule sets a
   non-zero `transition-duration` on every element, which activates the
   initial `transition-property: all`, including `visibility`. The lightbox
   changed status and called `focus()` in one task while `visibility` was
   still transitioning, so focus landed on `<body>`. The reduced-motion block
   now sets `[data-trailer-lightbox]{transition:none}`. Keyboard opening moves
   focus into the dialog, twelve Tab presses stay inside it, Escape returns
   focus to the trigger; the pointer-open path is asserted too.

Defects 6 (offline trailer) and 7 (history/unhandled rejections) are in
[RUNTIME_RELIABILITY.md](RUNTIME_RELIABILITY.md).

## Keyboard and screen-reader semantics covered

- Tab order: logo → Films → Television → Index and its 12 entries → gallery.
- Gallery: `tabindex="0"`, `role="group"`,
  `aria-roledescription="carousel"`, accessible name, `aria-describedby`
  instructions, and a polite live region that announces the active title and
  position.
- Index dropdown: focus opens it, arrows/Home/End move through entries,
  Escape closes it, and the toggle exposes the correct ARIA state.
- Trailer: `role="dialog"`, `aria-modal="true"`, an accessible name, the page
  behind made inert, a focus trap, and focus return to the invoking control.
- Every page has `lang`, one `main`, one `nav`, one `h1`, a unique title, and
  no image without `alt`.

## Limits

Chromium only, software WebGL, and no real screen reader. Axe and scripted
keyboard checks do not replace a VoiceOver/NVDA pass, Safari/Firefox testing,
or a real touch device. Those remain manual checks in
[MANUAL_QA.md](MANUAL_QA.md).
