# Runtime reliability (Phase 7)

Date: 2026-12-03. Scope: the offline trailer path, Barba/unknown-route
navigation, focus/visibility interaction, and the resource lifecycle of the
Three.js/GSAP experience. The original runtime and its ownership boundaries
are documented in [RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md).

## 6. Offline trailer notice and retry

**Defect.** When the YouTube iframe API request failed, the loader cleared its
promise but left the failed `<script>` in the document. The next open saw that
element, did not create a new request, and waited forever for the API callback.
The first open showed the offline notice; a second open in the same page load
showed an empty player and a PAUSE label.

**Correction.** `experienceCore.js` removes the failed script element in its
`onerror` handler. The next open makes a fresh request and, when that fails,
shows the same offline notice again. No player, iframe, or application code is
mocked in this test; only the third-party network is unavailable.

**Verification.** `trailer-lightbox.spec.ts` opens and closes the lightbox
three times. Every cycle has exactly one dialog, one offline notice containing
the configured video id, an OFFLINE control state and no iframe; closing
removes the notice. `runtimeErrors.pageErrors` is empty.

## 7. Unknown routes, history and unhandled rejections

**Defect.** Unknown in-app URLs were requested through Barba as HTML. The
local responder correctly returned HTTP 404, but Barba's page promises
rejected with plain objects. On history navigation this raced the
full-document fallback; depending on timing, 0–2 unhandled `Object` errors
were observed.

**Correction.** `localRouteResponder.tsx` installs capture-phase handlers
before Barba:

- a plain primary click on a same-origin link whose path resolves to
  `not-found` is left to the browser (Barba never sees the event);
- `popstate` to such a URL is also stopped before Barba and reloads the real
  document.

Modifier clicks, `target` other than `_self`, downloads, cross-origin links
and asset URLs are left alone. There is no global rejection suppression and
no new empty `catch`.

**Verification.** `not-found.spec.ts` observes a real HTTP 404 document
response for the unknown history entry and requires zero page errors. Unknown
route variants, query strings, direct loads, navigation away from the 404
page, and browser back/forward are covered.

## WebGL and animation lifecycle

- Gallery boot creates one WebGL canvas, marks the gallery ready and issues
  no third-party or failed requests. `home.spec.ts` and
  `television.spec.ts` cover keyboard, drag, wheel and click interaction.
- Repeated trailer open/close leaves one lightbox, one frame at most, one
  scripted player, and no duplicated listeners. Closing destroys the player.
- Repeated Films ↔ Television transitions leave exactly one navbar,
  lightbox, gallery and canvas; keyboard selection still works afterwards.
  The test passed in isolation and in the final one-worker 27/27 group run.
- Reduced motion skips the preloader, leaves content visible, keeps gallery
  and trailer interactions functional, and moves dialog focus correctly.
- Ten viewport/orientation checks and the live-resize test pass; the nine
  visual baselines are unchanged.

## Runtime integrity

The protected core was not reformatted or rewritten. Phase 7 makes three
textual changes to `src/runtime/experienceCore.js`:

1. two SplitText call sites gain `aria: "none"`;
2. the failed YouTube script is removed on error.

| | Bytes | SHA-256 |
| --- | ---: | --- |
| Phase 4 baseline | 267,527 | `c1b3d7b94b508bb05a0d5793b6e8e04dbec80abcaefb95b4d6340a0907009249` |
| Phase 7 | 267,562 | `d541e2d6f3d2b8107c49b8111ee703c95f15c0c71042fc594c4610cedc74b3b0` |

`docs/runtime-contract-inventory.json` and the expected digest in
`scripts/test-runtime.mjs` were regenerated/updated for exactly this delta.
Typecheck, runtime contracts, production build, all 26 route checks, and the
full browser suite pass with it.
