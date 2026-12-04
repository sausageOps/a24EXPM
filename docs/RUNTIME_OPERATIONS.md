# Runtime operations

Start with [architecture](RUNTIME_ARCHITECTURE.md) and the
[DOM contract](RUNTIME_DOM_CONTRACT.md). Do not start a second renderer,
animation loop, Lenis instance or Barba router in React.

## Working safely

* `npm ci`, then `npm run dev` (binds to the configured preview host).
  Bootstrap runs from App's post-commit effect; both startup layers are guarded.
  There is no extra init call needed on navigation.
* Integration changes belong in `bootstrapEngine.ts`; optional diagnostics in
  `runtimeDiagnostics.ts`. No new adapter is needed for the existing interface.
* Keep the core file in place and byte-identical except for the reviewed
  Phase 7 SplitText accessibility and failed-YouTube-script retry changes.
  Check with
  `sha256sum src/runtime/experienceCore.js` and
  `git diff ea1bbdc -- src/runtime/experienceCore.js`. Expected hash is in
  RUNTIME_ARCHITECTURE. Do not format, split, run a fixer against the file, or
  add further runtime changes without a new audited defect and regression
  test.
* For analysis only, make a readable copy outside tracked source (e.g. use the
  locally installed esbuild transform with minify false). Never copy it back.
  `node scripts/runtime-contract-inventory.mjs --write` regenerates the lexical
  index directly from the unchanged artifact, without a formatter dependency.
* Use full browser reload after runtime/integration hot edits. There is no
  global destroy/restart contract; effect cleanup must not destroy shared
  resources while Barba is about to initialize the next page.

## Content/configuration and new pages

Edit `src/data/productions.ts`, not hidden film records or compiled strings.
Follow CONTENT_EDITING for assets/metadata/route propagation. `SITE_CONFIG`
controls React's initial UI; core-owned playback/fullscreen labels are not
configurable (see architecture's investigation). Existing numeric DOM tuning
and CSS custom properties are the only applicable configuration for those
features; preserve accepted values unless a separately approved visual change.

For a new page, add a typed route in the existing router, render through
PageShell and localRouteResponder, keep one namespaced Barba container, keep
persistent nav/lightbox outside it, and preserve feature DOM contracts. Add
route/render/contract tests and direct-load plus transition checks. Do not
assume a new namespace gets a specialized disc-flight transition; default fade
is the fallback. Never mount a second React root into runtime-owned content.

## Diagnostics / failure investigation

Development bootstrap checks required container, gallery mount/records/key
fields, nonempty trailer sources and minimum lightbox hosts on initial load and
after entry. Warnings have `[A24 runtime]` prefix. They are synchronous read-only
checks, not comprehensive validation, readiness events or auto-repair. Production
builds remove this branch. All-route tests provide deeper validation offline.

1. Reproduce with full reload and console open; capture the first error, URL,
   route, viewport, motion preference, browser/GPU, and steps.
2. Inspect document for one current container and correct namespace. During
   a transition old and new containers intentionally coexist. Check catalogue
   fields with inventory and DOM contract. Compare local responder's HTML with
   React render output; do not patch resulting nodes to hide missing content.
3. Verify globals (`window.THREE`, `gsap`, `barba`, `Lenis`, `threeReady`).
   `threeReady` only proves dependencies were assigned, **not WebGL readiness**.
4. Gallery should eventually have a canvas in `[data-disc-canvas]`,
   `data-disc-ready` and `discGalleryNav`. Core catches gallery initialization
   errors (`Disc Gallery failed to initialize`) and invokes its cleanup.
   Missing mounts/records/dependencies have explicit core errors. Synchronous
   bootstrap failures propagate; the started guard stays set. Reload after fix.
5. For WebGL check context availability/loss, canvas dimensions, asset requests,
   texture decode/CORS, GPU/browser support and console errors. `?debug` enables
   existing shader diagnostics/HUD; `discDebug.help()` and `discDebug.report()`
   expose existing debug tools. Do not change camera/material defaults to hide
   device failures. Context restoration and renderer/cache reuse need browser
   testing, not a DOM-parser assertion.
6. Worker creation uses a blob URL: deployment CSP needs appropriate worker-src
   allowance (or exercise the built-in fallback). Inline bundled JS and YouTube
   scripts/frames also need compatible CSP; see external-dependency audit.
7. Trailer: inspect `data-trailer-src`, online status, API/frame requests,
   autoplay permissions and fullscreen support. Offline/error closes or shows
   the original fallback; local media uses the same controller surface. This
   environment cannot verify network playback to YouTube.
8. For suspected leaks, repeatedly cycle gallery → production → gallery →
   television → 404, checking listener/RAF activity, `siteCleanups` and renderer
   memory/heap snapshots. Expect shared worker/canvas/renderer caches and
   persistent nav/hover/lightbox/Lenis; do not mistake them alone for a leak.

## Reproducible automated checks

```sh
npm run typecheck
npm run validate:content
npm run test:content
npm run test:content-edit
npm run test:assets
npm run test:render
npm run test:routes
npm run test:hosts
npm run test:runtime
npm test
npm run build
```

`test:runtime` parses real all-route React output using development-only
LinkeDOM, exercises diagnostics including malformed fixtures, checks provenance
hash/inventory, executes bootstrap with instrumented dependency stubs to verify
one-shot startup/order/hooks, and asserts protected lifecycle source invariants.
The bootstrap test does not execute GSAP/Three/Barba. Lifecycle source assertions
are deliberately labeled static, not proof that transitions render correctly.
No DOM parser simulates layout, WebGL, animation timing or actual history.

## Browser acceptance checklist (still required)

No Chromium/Chrome binary is installed here; outbound browser-download and
YouTube hosts are unavailable to sandbox commands. Automated functional/visual
browser verification was not performed. HTTP/SSR checks are not substitutes.
Use a WebGL-capable desktop and touch device, comparing the accepted baseline:

1. Direct-load all 26 ROUTE_PATHS and an unknown URL; verify title/status/layout,
   404 escape path and no console errors. Verify changed content through gallery,
   production, index, trailer, shelf and direct-load HTML.
2. On both galleries wait for art/canvas; exercise prev/next, arrow keys, drag,
   wheel (mouse and trackpad), focus, disc flip/open and index dropdown selection.
   Compare geometry/light/camera/typography/colors/responsive layout unchanged.
3. Navigate films ↔ television ↔ production, repeat rapidly, back/forward several
   times; confirm single transitions, metadata, loading and no frozen scroll or
   duplicate input. Test reduced motion and viewport/orientation resize.
4. Open trailer by pointer and keyboard; verify playback/pause, mute/volume,
   seeking, fullscreen/fallback and labels, Escape/close, focus return, history
   back, visibility pause, offline/API failure and navigation while open.
5. Scroll production shelf and 404 random shelf, push/activate to navigate;
   confirm valid destinations and artwork on repeated trips. Test recovery
   after WebGL context loss and profile repeated navigation for resource growth.

Record browser/device, baseline comparison and remaining failures before claiming
visual parity or declaring the interactive acceptance gate complete.

## Phase 3 validation record

On 2026-12-02: typecheck, content validation, 112 content assertions, 91
content-edit assertions, 80 local assets (including production-bundle references),
30 SSR render checks, 226 production route/security/asset checks across all 26
routes, 15 development-host checks, runtime contracts (27 documents including
404, 24 gallery records, malformed fixtures, read-only checks, hash/inventory,
static lifecycle invariants and stubbed bootstrap SSR/idempotence/order/metadata)
and the aggregate `npm test` passed. Vite production build passed. Development
diagnostic strings were confirmed absent from the production HTML. The first
route-test attempt correctly required a build; it passed after building.
The existing port-3000 preview responded HTTP 200; no new preview was started.
No browser/visual acceptance pass was performed; the checklist above remains open.
Runtime SHA-256 equals `git show ea1bbdc:src/runtime/experienceCore.js` exactly.

## Phase 7 runtime delta

The seven Phase 4 product defects were repaired. The only changes to the
protected core are the two SplitText `aria: "none"` options and removal of the
failed YouTube script element, documented in RUNTIME_ARCHITECTURE and
PHASE7_AUDIT.md; its new SHA-256 is
`d541e2d6f3d2b8107c49b8111ee703c95f15c0c71042fc594c4610cedc74b3b0`.
The runtime hash/inventory test and all lifecycle invariants still pass.
