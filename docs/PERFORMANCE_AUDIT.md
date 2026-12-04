# Performance audit (Phase 7)

Date: 2026-12-03. Scope: production delivery and loading of `/`,
`/television`, `/production/tony` and the 404 route. The protected
Three.js/GSAP runtime is unchanged. All figures are lab diagnostics from this
sandbox, not field metrics or a performance budget.

## Method

`npm run perf:baseline` builds the production bundle and runs
`scripts/measure-performance.mjs`. `npm run perf:measure` reuses an existing
`dist/`; set `PERFORMANCE_OUTPUT=test-results/<name>.json` to retain separate
runs. The script starts the real `server.mjs`; the Vite development server is
never measured.

- Chromium **158.0.8127.0**, the repository's pinned `@sparticuz/chromium`
  binary and software-WebGL arguments, headless.
- **1440 × 900**, device scale factor **1**, locale en-US, UTC, light colour
  scheme, no reduced-motion preference.
- **Five samples per route per cache mode.** Cold samples use a fresh browser
  context. Warm samples prime one context, close the primed page, then measure
  five fresh pages in that context. This keeps the HTTP cache warm without
  measuring the previous page's teardown.
- Every sample waits for the application readiness contract (preloader removed,
  Barba container stable, and for gallery routes `data-disc-ready=true` with no
  preload/flight attribute), then settles for 2,000 ms.
- Metrics: Navigation Timing (DOMContentLoaded/response), Paint Timing (FCP),
  the last buffered LCP entry, Long Tasks, CDP Performance metrics
  (ScriptDuration/TaskDuration/LayoutDuration), Resource Timing transfer /
  encoded / decoded bytes, DOM node count, and Chromium
  `performance.memory` where available.
- Raw before/after samples and generated summaries are retained locally in
  `test-results/performance-before.json` and
  `test-results/performance-after.json` (the directory is Git-ignored). The
  tables below preserve the medians and ranges needed for review.

“Application ready” is the test helper's signal, not a standard web vital; it
includes the gallery intro. “Script” and “Task” are CDP duration deltas over
the sampling window, not a profile of any one function.

### LCP is bimodal in this environment

The gallery's large preloader text can be the final LCP element, or the
revealed heading can replace it later. Before this change, cold `/` LCP was
4,556–11,080 ms; after it was 4,584–11,708 ms. The two states overlap across
versions and are visible in the ranges below. The compression change does not
target the intro, and **no LCP improvement is claimed**.

## Bottlenecks found

1. **Every route transferred a 2.06 MB identity-coded HTML document.** The
   single-file build puts the application, runtime and CSS in that document
   (2,063,406 bytes for `index.html`; 2,063,040 for `404.html`).
   `server.mjs` did not negotiate a content coding, so document transfer was
   2,063,706 bytes including HTTP overhead on every route.
2. **Warm 200 navigations downloaded the shell again.** The shell was
   `Cache-Control: no-cache` but had no validator, so Chromium received a full
   200 response instead of a cheap 304 revalidation.
3. **Gallery artwork is the other large cold cost.** The films route loads
   seven disc images (1,345,714 resource bytes) and Television loads seven
   (1,380,120 bytes). The runtime preloads these as WebGL textures; this is
   required for the interactive carousel, not an accidental duplicate.
4. **The 404 roulette intentionally fetches a reel of artwork.** Its current
   disc plus up to ten reel candidates produced 1,928,986–2,169,148 resource
   bytes across these runs. The random titles explain the varying totals.
5. **Software-WebGL main-thread work dominates the gallery.** Cold
   `ScriptDuration` medians were about 2.2 s and long-task totals about
   2.2–2.4 s. A sampled CPU profile points into the minified runtime's
   Three.js uniform/texture upload and render work, not into React or
   document delivery. That code is protected and was not rewritten.
6. **No duplicate requests were recorded** on the measured routes. Three local
   font families load; the two above-the-fold families are preloaded. There
   are no third-party requests in the hermetic baseline.

## Optimizations implemented

Only `server.mjs` delivery behaviour changed:

- negotiate **Brotli (quality 5)** or **gzip (level 6)** for compressible text
  responses when the client accepts them, with correct `q=0` handling,
  `Vary: Accept-Encoding` and compressed `Content-Length`;
- cache compressed build output in a small bounded in-memory map keyed by
  path, size, mtime and encoding, so later requests do not recompress;
- leave already-compressed media and fonts untouched;
- emit weak `ETag` and `Last-Modified` validators and answer matching
  `If-None-Match` requests with **304 Not Modified** (including `*`);
- preserve status codes, MIME types, `Cache-Control`, security headers, HEAD
  semantics and the real 404 response.

The build remains a single self-contained document, and
`src/runtime/experienceCore.js` remains byte-identical at 267,562 bytes /
SHA-256 `d541e2d6f3d2b8107c49b8111ee703c95f15c0c71042fc594c4610cedc74b3b0`.
HTTP regression tests were added for negotiated encodings, `q=0`,
already-compressed media, 304 responses and compressed 404s.

## Results

Each cell is **median [minimum–maximum]**, with the five “before” samples
followed by the five “after” samples. Bytes are Resource Timing
`transferSize`; “resource” excludes the document. LCP and readiness values
are shown in full even when their medians move in different directions: they
are evidence, not a claim of a runtime optimization.

### Cold-cache: paint and readiness (ms)

| Route | FCP | LCP | DOMContentLoaded | Application ready |
| --- | ---: | ---: | ---: | ---: |
| `/` | 252 [248–304] → 252 [240–356] | 4,900 [4,556–11,080] → 10,252 [4,584–11,708] | 126 [120–140] → 116 [115–208] | 9,322 [8,789–10,858] → 9,231 [8,144–10,569] |
| `/television` | 252 [244–308] → 248 [232–264] | 4,980 [4,492–11,144] → 10,672 [4,368–11,360] | 123 [118–160] → 120 [112–129] | 9,270 [8,431–9,773] → 9,306 [8,645–10,274] |
| `/production/tony` | 184 [156–196] → 152 [144–172] | 344 [292–380] → 272 [260–292] | 140 [122–157] → 115 [113–127] | 348 [302–387] → 278 [263–298] |
| `/definitely-not-a-route` | 148 [136–176] → 136 [124–204] | 148 [136–176] → 136 [124–204] | 128 [116–140] → 114 [107–188] | 532 [518–604] → 543 [466–579] |

### Cold-cache: transfer and main-thread work

| Route | Document bytes | Resource bytes | Total bytes | Long tasks: total ms / max ms (count) | Script ms | Task ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 2,063,706 [2,063,706–2,063,706] → 576,828 [576,828–576,828] | 1,345,714 [1,345,714–1,345,714] → 1,345,714 [1,345,714–1,345,714] | 3,409,420 [3,409,420–3,409,420] → 1,922,542 [1,922,542–1,922,542] | 2,240 [1,993–2,337] → 2,180 [1,907–2,334] / 1,868 [989–1,955] → 1,667 [990–1,739] (6 [5–8] → 7 [6–9]) | 2,215 [1,331–2,290] → 2,134 [1,360–2,217] | 4,720 [3,864–5,064] → 4,578 [3,660–5,065] |
| `/television` | 2,063,706 [2,063,706–2,063,706] → 576,828 [576,828–576,828] | 1,380,120 [1,380,120–1,380,120] → 1,380,120 [1,380,120–1,380,120] | 3,443,826 [3,443,826–3,443,826] → 1,956,948 [1,956,948–1,956,948] | 2,366 [2,249–2,410] → 2,199 [2,030–2,399] / 1,859 [1,783–2,028] → 1,755 [1,519–1,928] (8 [5–8] → 6 [5–8]) | 2,156 [2,079–2,341] → 2,089 [1,954–2,245] | 4,854 [4,610–5,043] → 4,598 [4,273–4,989] |
| `/production/tony` | 2,063,706 [2,063,706–2,063,706] → 576,828 [576,828–576,828] | 576,514 [576,514–576,514] → 576,514 [576,514–576,514] | 2,640,220 [2,640,220–2,640,220] → 1,153,342 [1,153,342–1,153,342] | 188 [161–197] → 147 [141–159] / 121 [100–125] → 92 [85–98] (2 [2–2] → 2 [2–2]) | 116 [105–130] → 90 [87–94] | 2,542 [2,465–2,953] → 2,181 [2,108–2,257] |
| `/definitely-not-a-route` | 2,063,340 [2,063,340–2,063,340] → 576,846 [576,846–576,846] | 2,006,564 [1,928,986–2,080,440] → 2,090,352 [1,950,636–2,169,148] | 4,069,904 [3,992,326–4,143,780] → 2,667,198 [2,527,482–2,745,994] | 509 [451–537] → 459 [362–535] / 123 [117–146] → 119 [109–127] (5 [5–6] → 5 [4–6]) | 133 [120–458] → 141 [101–304] | 2,388 [2,272–2,438] → 2,327 [2,145–2,466] |

### Cold-cache: DOM, memory and layout

| Route | DOM nodes | JS heap used bytes | Layout ms | CLS | Canvases / WebGL contexts |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 656 [656–656] → 656 [656–656] | 16,100,000 [15,200,000–16,100,000] → 16,100,000 [13,400,000–24,500,000] | 26 [22–37] → 19 [18–27] | 0.0059 [0.0052–0.0076] → 0.0064 [0.0047–0.0094] | 1 / 1 |
| `/television` | 665 [665–665] → 665 [665–665] | 16,100,000 [15,200,000–24,500,000] → 16,100,000 [14,300,000–17,100,000] | 23 [21–28] → 22 [20–23] | 0.0075 [0.0061–0.0079] → 0.0068 [0.0060–0.0093] | 1 / 1 |
| `/production/tony` | 482 [482–482] → 482 [482–482] | 13,400,000 [12,700,000–14,300,000] → 13,400,000 [12,700,000–14,300,000] | 23 [20–25] → 16 [16–18] | 0.0500 [0.0500–0.0500] → 0.0500 [0.0500–0.0500] | 0 / 0 |
| `/definitely-not-a-route` | 318 [318–318] → 318 [318–318] | 15,200,000 [13,400,000–17,100,000] → 17,100,000 [14,300,000–18,200,000] | 5 [5–6] → 4 [4–5] | 0.0000 [0.0000–0.0000] → 0.0000 [0.0000–0.0000] | 1 / 1 |

### Warm-cache: paint and readiness (ms)

| Route | FCP | LCP | DOMContentLoaded | Application ready |
| --- | ---: | ---: | ---: | ---: |
| `/` | 280 [240–296] → 240 [236–252] | 9,488 [4,416–11,888] → 8,748 [4,112–11,264] | 131 [117–153] → 115 [110–119] | 9,770 [9,067–11,269] → 9,160 [8,244–9,956] |
| `/television` | 280 [256–412] → 252 [216–260] | 4,956 [4,336–10,876] → 4,236 [3,964–10,428] | 136 [118–205] → 114 [110–122] | 9,457 [8,572–9,812] → 8,466 [8,031–8,567] |
| `/production/tony` | 148 [148–172] → 136 [128–148] | 280 [276–340] → 260 [256–288] | 119 [111–139] → 106 [104–116] | 288 [270–349] → 263 [255–281] |
| `/definitely-not-a-route` | 152 [148–160] → 132 [120–224] | 152 [148–160] → 132 [120–224] | 128 [124–135] → 112 [105–117] | 588 [549–639] → 476 [460–512] |

### Warm-cache: transfer and main-thread work

| Route | Document bytes | Resource bytes | Total bytes | Long tasks: total ms / max ms (count) | Script ms | Task ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 2,063,706 [2,063,706–2,063,706] → 300 [300–300] | 0 [0–0] → 0 [0–0] | 2,063,706 [2,063,706–2,063,706] → 300 [300–300] | 2,253 [2,129–2,367] → 2,082 [2,010–2,303] / 1,844 [1,723–1,891] → 1,703 [1,605–1,768] (7 [5–8] → 7 [5–7]) | 2,151 [2,013–2,228] → 2,031 [1,842–2,261] | 4,668 [4,579–5,129] → 4,597 [4,207–4,706] |
| `/television` | 2,063,706 [2,063,706–2,063,706] → 300 [300–300] | 0 [0–0] → 0 [0–0] | 2,063,706 [2,063,706–2,063,706] → 300 [300–300] | 2,417 [2,298–2,685] → 2,077 [1,776–2,422] / 1,968 [1,800–2,047] → 1,599 [1,486–1,878] (8 [5–10] → 6 [5–8]) | 2,318 [2,142–2,409] → 1,939 [1,823–2,181] | 4,800 [4,610–5,290] → 4,401 [4,080–4,661] |
| `/production/tony` | 2,063,706 [2,063,706–2,063,706] → 300 [300–300] | 0 [0–0] → 0 [0–0] | 2,063,706 [2,063,706–2,063,706] → 300 [300–300] | 157 [152–201] → 150 [144–151] / 97 [96–127] → 93 [91–98] (2 [2–2] → 2 [2–2]) | 103 [100–110] → 93 [83–105] | 2,768 [2,235–2,900] → 2,158 [2,106–2,903] |
| `/definitely-not-a-route` | 2,063,340 [2,063,340–2,063,340] → 576,846 [576,846–576,846] | 157,318 [0–1,141,012] → 491,538 [133,128–1,648,084] | 2,220,658 [2,063,340–3,204,352] → 1,068,384 [709,974–2,224,930] | 602 [484–643] → 438 [402–492] / 133 [123–158] → 112 [107–122] (6 [5–6] → 5 [5–6]) | 464 [286–631] → 99 [96–248] | 2,485 [2,446–2,614] → 2,223 [2,181–2,292] |

### Warm-cache: DOM, memory and layout

| Route | DOM nodes | JS heap used bytes | Layout ms | CLS | Canvases / WebGL contexts |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 656 [656–656] → 656 [656–656] | 15,200,000 [14,300,000–17,100,000] → 17,100,000 [13,400,000–17,100,000] | 24 [19–33] → 20 [17–31] | 0.0072 [0.0050–0.0081] → 0.0062 [0.0048–0.0070] | 1 / 1 |
| `/television` | 665 [665–665] → 665 [665–665] | 16,100,000 [13,400,000–16,100,000] → 16,100,000 [14,300,000–18,200,000] | 23 [21–31] → 25 [17–33] | 0.0083 [0.0072–0.0089] → 0.0070 [0.0066–0.0093] | 1 / 1 |
| `/production/tony` | 482 [482–482] → 482 [482–482] | 13,400,000 [12,700,000–14,300,000] → 14,300,000 [12,700,000–14,300,000] | 17 [17–21] → 17 [16–21] | 0.0500 [0.0500–0.0500] → 0.0500 [0.0500–0.0500] | 0 / 0 |
| `/definitely-not-a-route` | 318 [318–318] → 318 [318–318] | 16,100,000 [13,400,000–16,100,000] → 15,200,000 [13,400,000–17,100,000] | 5 [5–10] → 4 [4–11] | 0.0000 [0.0000–0.0000] → 0.0000 [0.0000–0.0000] | 1 / 1 |

## What the measurements support

- **Cold document transfer fell 72.06%**: 2,063,706 → 576,828 bytes on 200
  routes (576,528 bytes Brotli body plus HTTP overhead). The 404 document
  fell from 2,063,340 to 576,846 bytes.
- **Warm 200 document transfer fell to 300 bytes** through 304 revalidation,
  from 2,063,706 bytes. In this Chromium run the 404 navigation was fetched
  again rather than revalidated, so its warm document remained the compressed
  576,846 bytes; the 304 result is not claimed for 404s.
- **Cold total transfer fell** 43.61% on `/`, 43.18%
  on `/television`, 56.32% on
  `/production/tony` and 34.47% on the
  randomised 404 route. The 404 comparison is noisy because each visit picks
  different artwork.
- Production-page FCP/DOMContentLoaded and warm gallery FCP improved in every
  or nearly every sample. These are the only timing improvements treated as
  meaningful. Gallery readiness, long tasks, LCP and heap stayed in the same
  broad software-WebGL ranges; no percentage improvement is claimed for them.
- DOM node counts and one-canvas/one-WebGL-context counts are unchanged.
  Production has no canvas. No duplicate resource requests were introduced.

## Remaining opportunities and limits

- **The 2.06 MB decoded shell is architectural.** Splitting the single-file
  bundle into cacheable chunks could reduce per-route delivery but changes the
  build/deployment contract and the tests that pin a self-contained document.
  It was not attempted in this pass.
- **Three.js/uniform/texture work and the intro drive the gallery's timing.**
  Changing texture resolution, preloads, renderer settings, GSAP choreography
  or the runtime would risk the approved visual result and is explicitly out
  of scope.
- **404 reel preloads and gallery texture preloads are functional.** Reducing
  them would alter the roulette/carousel behaviour; they need source-level
  design work and visual evidence, not a blind `loading=lazy` change.
- Compression is implemented in the optional Node production server.
  Netlify/Vercel/CDNs normally compress at the edge; a static host that does
  not must be configured separately.
- These results use **software WebGL, one Chromium build, one viewport and a
  loopback network**. They do not represent a real GPU, mobile hardware,
  throttled network, Safari/Firefox, field users or a long-session memory
  profile. Real YouTube playback still requires manual verification.
