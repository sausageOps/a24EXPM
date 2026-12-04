# A24 × DISCOGRAPHY — Single Jewel Case Integration Audit

**Date:** 2026-12-04
**Status:** READ-ONLY AUDIT — awaiting approval. No implementation performed.
**Scope:** Feasibility of adding exactly ONE Discography-inspired 3D jewel case as the final visual item of the existing A24 CD rail, preserving every existing disc, record and interaction.

**Compliance statement.** Both codebases were inspected in place (`/home/user/a24EXPM`, `/home/user/discography`). No source, config, data, asset or test file was modified. No dependencies were installed. No source files or assets were copied. Both previews were verified unchanged and still running (A24 :3000 → HTTP 200, Discography :4000 → HTTP 200). `git status` in A24 was clean before this document; the only workspace addition is this audit report itself (a new, untracked file following the repository's existing `*_AUDIT.md` convention). Short Discography excerpts below are analysis citations only — **not for reuse**.

---

## 1. Audit of the A24 CD rail

### 1.1 Architecture and data flow

| Layer | File | Role |
|---|---|---|
| DOM scaffold | `src/components/DiscGalleryMain.tsx` (273 lines) | Renders `[data-disc-gallery]` section, `[data-disc-canvas]` mount, info panel (`data-film-target`), reviews, and a hidden `[data-film-list]` of `[data-film-item]` entries carrying `data-film-field` values (title, directors, year, starring, `disc-art-url`, `disc-art-alt`, `detail-url`, reviews). |
| Page wiring | `src/components/PageShell.tsx:27` | `items={getProductionsByCategory(category.contentCategory)}` — **two separate rails**: Films (12) and Television (12). |
| Data | `src/data/productions.ts` | Single authoritative catalog: **exactly 24 records, 12 films then 12 television**. Array order = gallery order. Artwork: `artwork.disc.src` → `/media/<films|tv>/<slug>/disc.webp`. |
| Bootstrap | `src/runtime/bootstrapEngine.ts` (100 lines) | Imports `three@0.178.0`, GSAP (+CustomEase/ScrollTrigger/SplitText), Lenis, Barba; assigns them to `window`; resolves `window.threeReady`; calls `startExperienceCore(getRuntimeConfiguration())`. **Not hash-pinned.** |
| Runtime | `src/runtime/experienceCore.js` (278 lines, ~264 KB single file) | The entire 3D experience: gallery, disc-flip/detail flights, preloader, dissolve, scroll-next, 404 shelf, lightbox, nav, debug HUD. **SHA-256 pinned** (see 1.8). |
| Config | `src/runtime/runtimeConfiguration.ts` | Labels/aria/categories passed into the core. No geometry settings. |

The runtime is **DOM-driven**: `he()` parses `[data-film-item]` elements into the item array `m` (index, title, year, credits, artwork URL, detail URL, reviews). Everything downstream — pool size, navigation clamps, counters, keyboard `End`, nav-disabled states — derives from `m.length`. No `data-disc-*` tuning overrides exist in the DOM, so **all defaults apply**.

### 1.2 Gallery construction (inside `experienceCore.js`, init `be()`)

- **Renderer** `X = se(THREE)`: pooled `WebGLRenderer` (`alpha`, `antialias`, `high-performance`); pixel ratio `min(dpr, mobile ? 1.5 : 2)`; `SRGBColorSpace`, `ACESFilmicToneMapping`, exposure `0.86`; clear alpha 0; `transmissionResolutionScale = 0.5` when supported. **Shadow maps are OFF.**
- **Scene** `Lt`: `Fog(#FFFFFF, 7, 14)`.
- **Camera** `Rt`: `PerspectiveCamera(40°, aspect, 0.1, 100)` at `(0, 0, 4.4)`, looking at origin.
- **Gallery group** `zt`: `rotation.x = −30°`, `rotation.y = −30°`, `scale = 1.08`. All discs are children.
- **Lights** (world space): Ambient `0.25`; key DirectionalLight `#FFF9E8 @ 0.75` at `(3.5, −8, 6)`; fill `0.3` at `(−5, −2, 4)`; rim `#499FF5 @ 0.75` at `(0, 3, −6)`; RectAreaLight strip `1.9`, `6 × 0.4` at `(0, 3.2, 3)` aimed at origin.
- **Environment** `Ut()/Wt()`: a procedural 1024×512 canvas (vertical gradient `#25282f → #0e0f13 → #020203` + four soft horizontal light strips) → `CanvasTexture` (equirect) → `PMREMGenerator` → `scene.environment`, `environmentIntensity = 1`. Cached per-renderer in a `WeakMap`.

### 1.3 Disc geometry and materials

Shared, session-cached singleton `ie` (built once, reused across galleries, **not disposed per page**):

- Front/back: `RingGeometry(hubSize 0.24, 1 − edgeBleed 0.026, 220, 1)` with planar UV remap (`an()`).
- Edge: `LatheGeometry` bevel profile (`en()`, 256 segments), thickness `discThickness = 0.01`.
- Hub / matrix / frost: lathed profiles (`tn()`); pick: invisible `CircleGeometry(1, 24)`.
- Procedural normal/roughness maps (1024/512) generated in a Blob worker, cached on `window.siteDiscCanvasCache`.
- Materials: front `MeshPhysicalMaterial` (art map, rough 0.42, metal 0.48, clearcoat 0.8, normal+roughness maps, envMapIntensity 0.85); back iridescent metal (`iridescence 1`, IOR 1.86, thickness range [140, 900]); edge white metal; hub/frost **transmission** (transparent); matrix metallic.

Per-disc assembly `zn()`: `group → spin → {front, back, edge, hub, matrix, frost}` + pick mesh. A **pool** of `Tn = min(m.length, renderRadius×2 + 3) = 12` discs is created; `Dn` maps item index → pooled disc; `er()` assigns/recycles within `|index − L| ≤ renderRadius + 1` (6). Front materials are pooled separately (`ne`).

**Artwork pipeline** `Un()/Gt()`: image → square canvas (`artResolution` clamped 512–1536, default 1024) with centre-hole punch (evenodd clip), brightness/contrast/saturate, rotation/scale → `CanvasTexture` (sRGB, max anisotropy). LRU texture cache `re` keyed `url@res`, max 16 orphan textures, preload radius around active index.

### 1.4 Layout math and how the final position is determined (`br()`)

Rail position is a **continuous fractional index** `L`, clamped to `[−0.05, m.length − 0.95]`. For each pooled disc at index `p`, with offset `o = p − L`:

```
angle = o × 0.35
x     = sin(angle) × hGap × 2.4          (hGap 2.3 → ×5.52)
y     = activeDiscY (0.06) if active else 0, minus flow dip
z     = 2.4 × v × (1 − cos(angle))       (v = max(thickness×3, 0.12, depthGap) = 1)
rotY  = −angle + flowLean
rotZ  = −flowLean × flowBank
scale = active ? G.active : max(0.8, 1 − |o| × 0.2 × 0.6) × G.others-envelope
renderOrder = round(500 + z × 10 − p × 0.01)
```

This is a **sine-arc fan**: discs spread in x, recede in z, yaw outward, shrink with distance — the overlapping floating rail. There is **no special end-of-rail geometry**: the last disc is simply index `m.length − 1` (11 on each page). When `L = 11` (End key / last snap) it centres exactly like any active disc (`x=0, y=0.06, z=0, scale=1`). The rail never scrolls past it.

**Therefore the natural slot for one extra object is virtual index `m.length` (12).** At `L = 11` it occupies the standard neighbour slot `o = 1`:

- Desktop: `x ≈ 1.893`, `z ≈ 0.145`, `yaw ≈ −20.1°`, `scale ≈ 0.88`.
- Touch (`st()`): `x = o × touchGap 2.2`, `y = −|o| × touchDropY 1`, `z = −|o| × touchDepth 0.5`, inactive scale `0.6`.

**Non-overlap check (desktop):** active disc half-width `1.0`; a case of width `142/60 × caseScale 0.78 × 0.88 ≈ 1.62` → half-width `≈ 0.81`, yaw-reduced to `≈ 0.77` projected. Separation `1.893` vs summed half-widths `≈ 1.77` → **clears by ~0.12 units**, plus z-stagger. Margin is modest: recommend a small end-gap multiplier (≈1.05–1.1× on the case's x) or `caseScale ≈ 0.72` for guaranteed clearance, verified visually. **Touch:** separation `2.2` vs `1.5 (active disc) + 0.55 (case) = 2.05` → clears, with the −1 y-drop and −0.5 z-recede.

### 1.5 Selection, navigation, keyboard

- Continuous `L` with inertia (`friction 0.89`), snap spring (`snapFreq 9.5`, `snapDamping 12`), GSAP index tweens (`mr()`), wheel envelope/threshold logic, pointer drag with capture, touch flick.
- Raycast `Tr()` against **only** the pooled discs' invisible pick meshes (`jn`). Click on non-active disc → snap to it; click on active disc → `Ar()` → `barba.go(detailUrl)` (ctrl/meta → new tab).
- Keyboard (window-level, focus-contained): `←/→` step, `Home/End` jump, `Enter` open, `Space` flip (`kr()` toggles `spinY 0 ↔ π`).
- `ur()` writes the info panel/reviews, sets `data-active-film-index`, announces via aria-live, updates `[data-film-counter]` current/total, dispatches `discgallerychange`, prefetches the detail route, and `ei()` disables prev at index 0 / next at `m.length − 1`.
- Public APIs on the section element: `discGalleryNav {prev,next,goTo,index,count}`, `discGalleryPanel`, `discGalleryFlip`, `discGalleryDetail`, `discGalleryHover`, `discGalleryPreloader`, `discGalleryDebug` (exposes **renderer only — not the scene or gallery group**).

### 1.6 Animation and transition lifecycle

- **On-demand render loop** `yi()`: renders only while motion/residual/force-frames exist, then **parks**. `IntersectionObserver` (200px margin) and `visibilitychange` gate it. Adaptive resolution: pixel budget `12e6`, scale steps `[1, .85, .7, .55]`, frame-time monitor.
- **Flights**: gallery↔gallery (`hr/gr`) and gallery↔production (`_r/vr`) use `G.others/G.active` scale envelopes + stagger + spin to ±π/2, flagged by `data-disc-flight`. Barba custom transitions (`disc-flip`, `disc-detail-open`, `disc-detail-close`) coordinate via `discTransitionsFlow` and promises; detail-open **reparents the live canvas** into a fixed carry div (`Vn()`).
- **Preloader** integration: `discGalleryPreloader` (anchor/floor/cover/pose/fan/abort) and `discgalleryreveal` event.
- Hover **scribble** overlay (`Pn`, renderOrder 900) draws only around the active disc when it has a detail URL.

### 1.7 Responsive / mobile

- `C() = matchMedia('(max-width: 991px)')` switches to the touch layout `st()` (linear x, drop y, recede z) and touch scales (`active 1.5`, `inactive 0.6`).
- `oi()` (touchFit) binary-searches `galleryScale` so neighbours peek within `touchPeek`, bounded by `touchMinScale 0.3 / touchMaxScale 3` and `touchLeadMaxHeight`; it projects **±1 disc radius** — a case of half-width ≈0.92 units fits this heuristic approximately.
- Pixel ratio capped 1.5 on ≤767px; adaptive downscale under load; `prefers-reduced-motion` collapses tweens and idle motion.

### 1.8 Renderer ownership, cleanup, and the protected-core constraint

- Renderers are **pooled** (`se/ce`, max 2 idle) with a warm-up renderer (`Bi()`); env targets cached per renderer. The gallery **owns** its renderer and RAF loop.
- Cleanup `r()` (registered in `window.siteCleanups`, run by Barba `afterLeave` via `siteOldPageCleanups`): kills tweens/timers, removes all listeners, disposes scribble geometry/material, returns front materials to pool, removes disc groups, `scene.environment = null`, `scene.clear()`, pools/disposes the renderer (`forceContextLoss` when not pooled). **Shared `ie` geometries/maps intentionally survive** for the session.
- **CRITICAL CONSTRAINT:** `scripts/test-runtime.mjs:14` asserts `sha256(experienceCore.js) = 080f17ea…b9eb`, and line 15 asserts `docs/runtime-contract-inventory.json` equals the lexical inventory. `npm run test:runtime` (part of `npm test`) **fails on any core edit** unless the pin and inventory are regenerated through the audited process (`node scripts/runtime-contract-inventory.mjs --write` + updating the pinned hash). The README documents this as the only sanctioned path for runtime edits.
- Other guards: `test-content.mjs:268` asserts **exactly 12 `data-film-item` entries per gallery**; `validate-content.mjs` `EXPECTED_COUNTS` pins **24 / 12 / 12**; 9 committed visual baselines (films desktop/mobile/tablet, television desktop, production, 404, index-open, trailer).

### 1.9 Safest integration point

**A child of the gallery group `zt`, at virtual index `m.length`, updated at the end of `br()` and disposed in `r()` — reached through a minimal extension hook, not a DOM film-item.**

Reasons:
- Inherits camera, perspective, fog, lights, environment, `galleryScale`, flow lean and flight envelopes **automatically** → exact visual match.
- Outside `m`, `Dn`, `jn`, counters, clamps → **zero impact** on selection, navigation, keyboard, prefetch, aria.
- No second renderer, no loop ownership change.
- The core exposes no scene accessor today, so a **small, audited core edit is unavoidable** (see §7.8). The cleanest shape: registration in the *unpinned* `bootstrapEngine.ts` (`window.siteJewelCaseExtension = …`), and a ~10–20-line hook in the core that calls `create({THREE, scene, gallery, camera, renderer, settings, count})`, `update(…)` inside `br()`, and `dispose()` inside `r()`. All case logic lives in a **new, unprotected module**.

---

## 2. Audit of Discography's jewel case

Source: `/home/user/discography/src/scene.ts` (5185 lines), `src/procedural.ts` (189), `src/procedural.worker.ts`. three `0.186.1`; booklet library `leafthrough@0.1.8` (**MIT**, © Dmytro Barylo). App is SolidJS; scene is a single `GalleryScene` class owning its own renderer.

### 2.1 Units, proportions, stack

`MM = 1/60` (line 428): **one disc radius (60 mm) = 1 unit** — the same unit as A24's disc. Case constants (lines 36–50), in mm:

- Standard case **142 × 125 × 10.4**, hinged left. In units: **2.367 × 2.083 × 0.173**; × `caseScale 0.78` → **1.846 × 1.625 × 0.135**. Against A24's disc (Ø2, thickness 0.01): ~92% width, ~81% height, ~13.5× thickness — naturally rail-compatible.
- `CASE` (line 432) z-stack back→front: base plate 1 mm → back insert → black tray 5 mm → disc (rests on a 0.8 mm rosette platform, offset x +6 mm, turned ±25° per seed) → booklet 1.2 mm → lid plate 1.5 mm. Lid flanges 8 mm; walls 1 mm; hinge at x = −70 mm; insert 138 × 118 with 6.5 mm spine folds; tray 136 × 121; booklet 120 mm, inset 5 mm.
- Moulded details: lid half-round booklet tabs (r5) + stop ribs; tray hinge strip 14 mm with **18 ribs**, disc-well ring (r60.8–62.4), **4 half-ring clips**, rosette (r17), spindle (r2.6), **12 grip teeth**.

### 2.2 Geometry functions (all merged + scaled by MM)

| Function | Line | Construction |
|---|---|---|
| `makeInsertGeometry` | 635 | 3 `quad()`s: back panel + two spine folds; UVs laid out flat (spine│panel│spine) so one texture reads correctly from outside. |
| `makeBaseShellGeometry` | 651 | Back plate box (140×123×1), two side walls, hinge **knuckles** (boxes + 16-seg cylinder pins r1.6). |
| `makeLidShellGeometry` | 679 | Front plate 142×125×1.5, top/bottom flanges, 4 half-disc tabs (`halfDisc`, 24-seg half-cylinders), 2 stop ribs; **all translated by −hingeX so the lid group rotates about the hinge at its origin**. |
| `makeTrayGeometry` | 705 | Tray box + ribbed hinge strip + lathed well arcs + 4 clips + rosette + spindle + 12 teeth. |
| `sheet()` | 614 | Marks cut-through faces with a **`plasticEdge` vertex attribute** (|normal·thinAxis| < 0.5 → 1) so edges render as thicker plastic. |
| `mergeParts()` | 603 | `mergeGeometries` then `.scale(MM, MM, MM)`; `latheParts` keeps crisp corners (avoids `computeVertexNormals` seam splits). |

All are **procedural Three.js primitives** (Box/Cylinder/Lathe/quad) — no imported models.

### 2.3 Materials and transparency

- **Case plastic** `makeCasePlastic` (865): `MeshPhysicalMaterial` — tint `#b9bcc0`, roughness 0.04, metalness 0, **transparent, opacity 0.04**, `depthWrite: false`, clearcoat 1 / clearcoatRoughness 0.04, **DoubleSide + `forceSinglePass: true`** (one pass, not two). Custom `onBeforeCompile`:
  - `softReflection()` (766): **replaces the direct lights' specular** with one soft strip-light band (direction `[0, 0.75, 0.66]`, Gaussian half-width 0.1 rad) — avoids mirroring the RectAreaLight's exact rectangle on the flat lid.
  - **Fresnel** edge opacity (`pow(1 − |N·V|, 3) × 0.45`) + environment glint keep rims/glints opaque while the faces stay near-clear.
  - **Wear map** (shared 1024² canvas, R = scratches, G = smudges; `makeCaseWearCanvas` 1065) sampled with a per-case seed offset; scratches show mostly inside the sheen band, smudges make the band patchy.
  - `plasticEdge` attribute adds `caseEdgeAlpha 0.15` opacity on cut faces.
  - **No transmission** — deliberate (comment: real refraction would blur the artwork and render the scene twice). This is important for A24 performance.
- **Tray** (in `makeSharedResources`, 1122): satin black polystyrene `#151518`, roughness 1 with **stipple normal + roughness maps** (512², repeat 3×3, worker-generated), clearcoat 0.15, envMapIntensity 1.8, soft-shadow hook.
- **Insert / cover prints**: `MeshStandardMaterial`, roughness 0.5; insert DoubleSide; cover art drawn to canvas (`makeInsertCanvas` 1488, `makeArtTexture` 1290 with disc-scan crop detection).
- **Booklet**: not a simple mesh — a **LeafThrough** formed paper stack (wrinkles, bulge, sheet gap, per-sheet tuck/loft uniforms, custom deform shader). Even closed, the visible "cover" is LeafThrough's page 0.
- Disc inside: `makeDisc` (1824) with diffraction data-side shader (`makeBackMaterial` 908, after Alan Zucconi's CD-ROM grating shader) and a `shade` uniform (`discClosedShade 0.1` → 1 as lid opens).

### 2.4 Positioning, lighting, reflections, shadows

- `GalleryScene` (2496), constructor (2684): own renderer (MSAA when dpr<2 or coarse), ACES, exposure 0.86, `Fog(#ebe3d4, 7, 14)`, camera FOV 40 / near **1** / distance 4.4, gallery group rot **−22°/−22°**.
- `addLights()` (2957): **identical values to A24** — ambient 0.25, key `#fff9e8` 0.75 @ (3.5,−8,6), fill 0.3 @ (−5,−2,4), rim `#499ff5` 0.75 @ (0,3,−6), strip 1.9 6×0.4 @ (0,3.2,3). Environment canvas (`makeEnvironmentCanvas` 552) is **the same gradient + 4 strips as A24's `Wt()`**. → A case placed in A24's scene receives essentially the same lighting/reflections it has in Discography.
- **Shadows**: enabled **only for the booklet** (a dedicated `bookletSun` DirectionalLight, 2048² map, `autoUpdate=false`, soft-basic-shadow shader workaround for iOS). Tray/insert `receiveShadow`. **A closed static case needs none of this.**
- Row `layout()` (4996): **the same sine-arc math as A24** (`angle = offset×0.35`, `x = sin×rowGap×2.4`, `z = depth−cos×depth`, `rotY = −angle+lean`, `renderOrder = 500+z×10−index×0.01`), with `hGap 2.8` (A24: 2.3), `caseScale 0.78` multiplier, intro stagger, hover tilt, and open-room spreading (`openSpread 5`, `openRecede 1.6`).

### 2.5 Opening animation and pointer interaction

- `animateOpen` (3315) tweens `item.open 0→1` (1.3 s, linear; 0.15 s reduced-motion). `layout()` derives two phases: **face** (0–0.6: case turns square to camera via `facing` Euler, tips back `openTilt 24°`, comes forward `openForward 0.3`, settles to `openScale 0.62 × openFit`) and **swing** (0.3–1: `lid.rotation.y = −swing × lidAngle`, 180° desktop / 110° narrow; on phones both halves rise from the hinge into a V — `body.rotation.y = −rise`, hinge re-centred). Neighbours spread aside/back; disc `shade` brightens; `envMapRotation` counter-turns disc reflections on narrow screens.
- Pointer: invisible **`casePick` plane** (142×125 mm) per case, raycast in `pick()` (3937) → `userData.index`; press depth/tilt impulses; drag spins the case; flip on release past halfway / flick / hold; open case answers disc/booklet clicks only when `fullyOpen`. `viewBusy()` gates state changes during tweens.

### 2.6 Disposal

- Per case (`setAlbums`, 3006–3031): disc materials + art texture, `plastic.dispose()`, print materials + maps, `bookletModel.dispose()`, booklet textures; `disposed` flag guards async art callbacks.
- Whole scene `destroy()` (5149): timers/RAF/observers/listeners removed, `setAlbums([])`, player resources, **all shared textures/geometries/materials**, booklet floor + sun shadow, environment target, `renderer.dispose()` + `forceContextLoss()` + DOM removal. Clean, explicit ownership.

### 2.7 Minimal subset for ONE static / subtly animated closed case

**Necessary (independently reimplemented):**
1. Base shell + lid shell + tray (merged primitive geometry; hinge knuckles/ribs/teeth can be simplified).
2. Clear plastic material: transparent physical material, low opacity, clearcoat, DoubleSide + forceSinglePass, Fresnel-style edge opacity, optional own wear canvas. **No transmission.**
3. Tray material: dark satin physical material (+ optional own stipple maps).
4. Front cover artwork quad behind the lid (replaces LeafThrough for a closed case) + back insert (optional, only if the case can be seen from behind).
5. Placement in A24's gallery group using A24's own layout math at virtual index `m.length`; visibility gated by the same render-window rule; renderOrder from the same formula.
6. Dispose hook in the gallery cleanup.

**Explicitly NOT needed:** `GalleryScene`, second renderer, top-loader player, audio previews, collection system, SolidJS UI, LeafThrough/booklet, diffraction disc shader, shadow maps, open/lid animation, `casePick`/pointer handling, `envMapRotation`, narrow-screen book-rise math, Discography artwork/scans.

---

## 3. Integration options — comparison and recommendation

| | **A. Decorative non-production object** | **B. Special final interactive gallery item** | **C. Final object opening a booklet / experience** |
|---|---|---|---|
| What it is | One THREE.Group child of `zt` at virtual index 12; not in `m`, not pickable, not counted | A 13th `data-film-item` (DOM and/or pseudo-record) that the runtime renders as a case and treats as a navigable item | Case at rail end that opens (lid swing) into a booklet/overlay or separate route |
| Existing discs/records | Untouched | Untouched records, but **gallery semantics change** (count 13, End→case, panel writes) | Untouched discs; new interaction surface |
| Test impact | Core hash pin + inventory only (audited regen). `test-content` 12-item assertion **passes** (no DOM change). Baselines unchanged at rest | **Fails** `test-content` (12-item), `EXPECTED_COUNTS` validator (24/12/12), counters; needs test edits + a real `detail-url` route or `Ar()` breaks | All of B's risks if DOM-based, plus new route/overlay, LeafThrough dependency, shadow maps, camera/lens math, mobile fit |
| Core edit size | ~10–20-line hook + new module | Deep: item parsing, pool, layout special-case, panel/review handling, navigation, flights | Largest: open animation, lens/fit, booklet rig, shadows, cleanup |
| Renderer/loop | Gallery owns both; case parks with the rail | Same, but case enters flight envelopes as an item | Same + shadow-map state changes |
| Mobile | Rides existing touch layout; fit heuristic approximately valid | Touch layout + counters + panel must handle a non-film | Booklet fit on 390px is a project in itself |
| Licensing | Independent implementation only; no Discography code/assets | Same, but more surface to accidentally mirror | LeafThrough is MIT (OK), but Discography's booklet choreography/deform code is PolyForm — must be independently designed |
| Risk | **Low** | Medium–High | High |
| Reversibility | Remove module + revert hook | Entangled with data/tests | Entangled |

**Recommendation: Option A** — a decorative, non-interactive case that is *subtly animated only while the rail moves* (flow lean/yaw + one-shot reveal settle), with **no perpetual idle animation** (preserves park-when-idle). Do not assume an intended interaction: ship it inert first; an interaction (B/C) can be layered later as a separate approved phase. Note LeafThrough's MIT license makes a future booklet phase *legally* easier, but it remains technically the largest option.

**Decision points to confirm before implementation:**
1. **Both rails or one?** Films and Television are separate galleries. "Once at the end of the rail" naturally means one case per gallery instance (end of each). If it should appear only on Films, gate the hook by namespace.
2. **Cover artwork:** must not use Discography's album art. Options: an original A24-branded canvas cover (zero new binary assets, zero licensing risk — recommended), or reuse an existing A24 production's poster/vector art already on-site.
3. **Static vs rail-following motion** (recommended: rail-following only).

---

## 4. Visual & technical comparison

| Property | A24 CD | Discography jewel case | Integration requirement |
|---|---|---|---|
| Geometry | Ring faces (220 seg), lathed edge/hub/matrix/frost, invisible circle pick | Merged boxes/cylinders/lathes/quad: base shell, lid shell (hinge-origin), tray (ribs/teeth/clips/well), folded insert; `plasticEdge` attribute | Independently build a simplified merged case from Three primitives in A24 units (MM = 1/60); hinge-origin lid only if opening is ever added |
| Materials | MeshPhysical: art front, iridescent back, metal edge, **transmission** hub/frost | Case: transparent physical, opacity 0.04, clearcoat 1, DoubleSide+forceSinglePass, custom sheen/Fresnel/wear shader; tray: satin stipple; prints: Standard | Own transparent physical material (no transmission); optional own wear/stipple canvases; reuse A24 env/lights |
| Thickness/depth | Disc Ø2, thickness 0.01 | Case 2.367×2.083×0.173 units × caseScale 0.78 → 1.846×1.625×0.135 | ~92% disc width; depth 0.135 vs disc 0.01 — reads as a substantial object; verify z-clearance |
| Artwork | Circular hole-punched disc print, 1024 canvas, LRU cache | Square cover/insert/booklet scans (AVIF/WebP), per-edition sources | Square cover quad behind lid; original A24-branded canvas or existing on-site art; **no Discography assets** |
| Lighting | Ambient .25 / key .75 / fill .3 / rim .75 / strip 1.9; PMREM env; fog #FFF 7–14; ACES .86 | **Identical values**; fog #ebe3d4; booklet-only shadows | Place inside A24 scene → automatic match; keep shadows OFF |
| Positioning | Sine arc: x=sin(o·.35)·5.52, z=2.4(1−cos), yaw=−o·.35, scale falloff; group rot −30/−30, scale 1.08 | Same arc math; hGap 2.8; group rot −22/−22; caseScale .78; open-room spread | Use **A24's** math at virtual index `m.length`; add small end-gap; gate visibility by render window |
| Animation | On-demand loop, snap spring, flow lean, flight envelopes, flip, scribble | Same DNA + intro stagger, lid open (face/swing), disc shade, envTurn | Rail-following lean + reveal settle only; multiply scale by `G.others` so flights recede it; no idle loop |
| Interaction | Raycast pick → snap/open/flip; keyboard; wheel/drag | casePick plane → open/flip/disc/booklet/player | **None** (no pick mesh) → zero event conflict |
| Responsive | Touch layout (2.2/−1/−0.5), touchFit scale search, dpr≤1.5, adaptive res | Narrow hGap, lid 110° book-rise, openFit, short-landscape rules | Ride A24 touch layout; case half-width ≈0.92 ≈ disc radius keeps touchFit valid; verify 390px |
| Cleanup | Pool renderers, session-shared `ie`, per-page dispose in `r()` via Barba | Explicit per-case + shared + renderer dispose, forceContextLoss | Module-owned resources disposed in `r()`; never touch gallery renderer/env/`ie` |

**Independently recreatable with A24's existing Three.js (r178) architecture:** merged-primitive case geometry; transparent clearcoat plastic with Fresnel edge opacity (standard material features or an original shader); procedural wear/stipple canvases; square cover artwork via the existing canvas→CanvasTexture pattern; placement via A24's own layout math; cleanup via the existing chain. r178 supports everything needed (`forceSinglePass`, clearcoat, `onBeforeCompile`); the case deliberately avoids transmission and shadows, so **no renderer state changes** and no r186-only features are required.

---

## 5. Licensing and reuse classification

Discography original source: **PolyForm Noncommercial 1.0.0** (README + LICENSE.md). Album artwork/scans/disc designs/logos belong to rights holders (Cover Art Archive / MusicBrainz / Apple Music). Fonts: SIL OFL. `leafthrough@0.1.8`: **MIT**. `three`: MIT.

| Proposed element | Classification | Verdict |
|---|---|---|
| `makeBaseShellGeometry` / `makeLidShellGeometry` / `makeTrayGeometry` / `makeInsertGeometry` / `sheet()` / `halfDisc()` code | **Direct source reuse** | Permission required — **not cleared**. Do not copy. |
| `makeCasePlastic` / `softReflection` / `makePlastic` GLSL, `makeCaseWearCanvas` / `makeScratchCanvas`, `procedural.ts` maps | **Direct source reuse** | Permission required — **not cleared**. Reimplement the *ideas* (edge opacity, strip sheen, wear) with original code. |
| `makeCase` assembly, `layout()` open/choreography, `GalleryScene` lifecycle code | **Direct source reuse** | Permission required — **not cleared**. |
| A case built from Three.js Box/Cylinder/Lathe/Plane primitives with original proportions & code | **Independent implementation** | Technically feasible; no copying. Proportions of a *real-world jewel case* (142×125×10.4 mm) are factual, not expression. |
| Transparent plastic + clearcoat + Fresnel edges + procedural wear, implemented originally | **Independent implementation** | Feasible on r178; general techniques. |
| Placement using **A24's own** `br()` math (user-owned runtime) | **Independent implementation** | Feasible; A24's own code, not Discography's. |
| Discography album covers, booklet scans, disc prints, logos | **Third-party asset** | Separate permission required — **not cleared**. Use original A24-branded art or existing on-site A24 art. |
| Discography fonts (DM Sans/Mono, Instrument Serif) | Third-party asset (OFL) | OFL permits use, but unnecessary — A24 has its own fonts. |
| LeafThrough library (future booklet phase) | Third-party library, **MIT** | License permits use; Discography's *usage/choreography code* around it remains PolyForm. |
| General ideas: jewel-case presentation, hinged lid, clear shell with thicker edges, strip-light sheen, angled row, "case at the end of the rail" | **General visual/interaction idea** | Can be independently explored. |

**Observation (not a clearance):** the two projects share extensive tuning DNA (identical light/camera/motion constants and the same environment canvas), suggesting common ancestry. This makes visual matching easy, but it does **not** change the licensing posture: treat all Discography-origin code/assets as not cleared, per instruction.

---

## 6. Performance and regression risks

| Risk | Assessment | Mitigation |
|---|---|---|
| **Draw calls** | +5–8 (base, lid, tray, insert, cover; optional 3-mesh disc). A24 rail ≈ up to 72 disc draws → <10% increase | Merge geometry; skip internal disc or reuse shared A24 disc geometries; simplify ribs/teeth |
| **Transparent rendering** | 2 double-sided plastic meshes over artwork = overdraw; sorting vs A24's transparent hub/frost + scribble (renderOrder 900) | `forceSinglePass: true`, `depthWrite: false`, renderOrder from A24's `500+z·10` formula; **no transmission** (avoids a second scene pass) |
| **Texture memory** | +~8–13 MiB GPU: wear 1024² (~5.3 w/ mips), tray maps 2×512² (~2.7), cover 1024² (~5.3). Skip scratches canvas | Generate at 512 where acceptable; cache module-level like `ie`; dispose cover texture per page |
| **WebGL resource ownership** | Case must never create/dispose the gallery renderer or env | Module receives renderer/scene by reference; disposes only its own geometries/materials/textures |
| **Render-loop impact** | A24 parks when idle. A perpetual idle animation would keep it awake (CPU/battery) | **No idle loop.** Rail-following lean + one-shot settle → residual 0 at rest → loop still parks |
| **Animation conflicts** | Flights (`G.others/G.active`), preloader rise, detail-carry reparent canvas | Multiply case scale by `G.others`; hide until `data-disc-ready`; case rides `zt` so carry/flights transform it naturally |
| **Pointer/keyboard conflicts** | None if no pick mesh: `jn` unchanged, `Tr()` returns −1 over the case, counters/End/nav untouched | No pick mesh, no listeners; cursor stays `grab` |
| **Mobile GPU** | Extra transparent fill at dpr≤1.5; touchFit projects ±1 unit (case half-width ≈0.92 ≈ OK) | Verify 390px baseline; adaptive resolution already downshifts under load; keep case culled outside render window |
| **Barba cleanup** | Leak if case resources survive page swap; double-dispose if shared | Dispose in `r()` chain; `disposed` flag guards async; never dispose `ie`/renderer/env |
| **Visual regression** | 9 baselines shot at index 0; case at virtual index 12 is outside the pool window (|12−0|>6) → **invisible at rest → baselines unchanged** if visibility is gated exactly like discs. End-of-rail view changes by design (not baseline-covered) | Gate visibility by render window; manual QA at End on desktop/tablet/mobile; optional new baseline only after approval |
| **Protected-core / test gate** | Any core edit fails `test:runtime` until pin+inventory regenerated | Single minimal audited edit; regenerate via `node scripts/runtime-contract-inventory.mjs --write` + update pinned hash; run full `npm test` |
| **Content guards** | `test-content` 12-item assertion, `EXPECTED_COUNTS` 24/12/12, `validate:content`, `test:assets` | Option A changes no DOM/records/assets → all pass untouched |

**Not assumed harmless:** although "one object", it adds transparent overdraw, texture memory, a protected-core edit, and end-of-rail visual change. Each is bounded and mitigated above, but all require the verification pass in §7.8 before merge.

---

## 7. Final verdict

**7.1 Can we technically add exactly one jewel case to the end of the existing A24 CD rail?**
**Yes.** The rail is index-driven with no special end geometry. A single `THREE.Group` child of the gallery group at virtual index `m.length` occupies the standard neighbour slot after the last disc (desktop x≈1.89, z≈0.15, yaw≈−20°, scale≈0.88; touch x=2.2, y=−1, z=−0.5, scale 0.6). Clearance math shows no overlap with the preceding disc, with a modest margin best widened slightly. It appears once per gallery instance, only when the rail approaches the end (render-window gated).

**7.2 Can we build it without replacing the gallery renderer?**
**Yes — and we must.** The case lives in the existing scene, uses the existing renderer, camera, lights, PMREM environment and on-demand loop. No second renderer, no shadow maps, no transmission pass, no loop-ownership change. Discography's case plastic deliberately avoids transmission, so it is compatible with A24's r178 renderer state as-is.

**7.3 Which Discography geometry/material ideas should we independently recreate?**
Recreate the *ideas*, not the code: (a) a merged-primitive clear **base + hinged lid + black tray** stack at real jewel-case proportions (142×125×10.4 mm, disc-radius units); (b) **near-clear plastic** — low opacity, clearcoat, DoubleSide + forceSinglePass, Fresnel-thickened cut edges, soft strip sheen, subtle procedural wear; (c) **satin stippled tray**; (d) **square cover artwork behind the lid** (a plain quad replaces LeafThrough for a closed case); (e) optional folded back insert. Skip: player, audio, booklet, diffraction shader, shadows, open choreography, collection/Solid UI.

**7.4 How should the object be positioned after the final A24 CD?**
Compute its slot with **A24's own layout function** at virtual index `m.length` (offset `o = m.length − L`), inheriting `galleryScale`, group rotation, flow lean, fog and flight envelopes; apply a small end-gap multiplier (~1.05–1.1× x) or `caseScale ≈ 0.72` for guaranteed clearance; gate visibility by the same render-window rule (`|o| ≤ renderRadius + 0.5`) so it is absent at rest and during early rail positions; set `renderOrder` from the existing formula. On mobile it rides the existing touch layout unchanged.

**7.5 Should it be decorative, interactive, or open a separate experience?**
**Decorative first (Option A).** Non-pickable, non-counted, inert; subtle motion only while the rail moves. This preserves every existing interaction and test. An interactive item (B) or booklet experience (C) is a larger, separate phase requiring explicit approval, test changes, and (for C) new choreography — LeafThrough's MIT license helps legally, but the technical surface is much larger. Do not assume the intended interaction.

**7.6 What A24 files would need modification?**
Minimal Option A set:
1. `src/runtime/experienceCore.js` — **protected**; ~10–20-line additive extension hook (create/update/dispose). Requires audited pin regeneration.
2. `scripts/test-runtime.mjs` — update the pinned SHA-256 (line 14) to the new core hash.
3. `docs/runtime-contract-inventory.json` — regenerate via `node scripts/runtime-contract-inventory.mjs --write`.
4. **NEW** `src/runtime/jewelCase.ts` (unprotected) — all case geometry, materials, layout, disposal.
5. `src/runtime/bootstrapEngine.ts` (unpinned) — import + register the extension on `window` before `startExperienceCore`.
6. Optional **new** tests (additive).
**Unchanged:** `productions.ts` (all 24 records), `DiscGalleryMain.tsx`, `siteConfig.ts`, `PageShell.tsx`, CSS, `vite.config.ts`, all public assets, all existing tests except the pin, all 9 visual baselines.

**7.7 What are the licensing and technical restrictions?**
Licensing: Discography source is PolyForm Noncommercial 1.0.0 → **no copying** of its geometry/shader/texture-generation code; its album artwork/scans are third-party → **not cleared**. Only independent implementation + general ideas + A24's own code/assets are usable. LeafThrough (MIT) and three (MIT) are permissive. Technical: protected-core hash/inventory gate; 12-item and 24/12/12 content guards; no second renderer; no transmission/shadows; preserve park-when-idle; dispose in the Barba cleanup chain; keep baselines pixel-identical at rest.

**7.8 What is the safest implementation plan? (awaiting approval)**
1. **Approve Option A** + decision points (both rails vs films-only; cover artwork source; rail-following motion).
2. Create `src/runtime/jewelCase.ts`: original merged-primitive case (base/lid/tray/cover, optional insert), own transparent plastic + tray materials, optional own wear/stipple canvases, square cover from an original A24-branded canvas (no new binary assets). Expose `create/update/dispose`.
3. Register it in `bootstrapEngine.ts` (`window.siteJewelCaseExtension`).
4. Make the **single minimal audited edit** to `experienceCore.js`: after scene/pool setup call `create({THREE, scene, gallery, camera, renderer, settings, count})`; at the end of `br()` call `update(dt, {L, G, q, …})`; in `r()` call `dispose()`.
5. Regenerate the pin: `node scripts/runtime-contract-inventory.mjs --write`; update the hash in `scripts/test-runtime.mjs`.
6. Verify (read-only until this point): `npm run typecheck && npm run validate:content && npm run test:content && npm run test:runtime && npm run test:assets && npm run test:render && npm run test:routes && npm run build && npm run test:build:nobuild && npm run test:security:nobuild`; then `npm run test:visual` (must match all 9 baselines at rest); manual QA at rail End on desktop/tablet/390px mobile, reduced-motion, Barba films↔TV↔production round-trips (no leaks: renderer/texture counts via `discGalleryDebug`), idle parking (loop parks with case present).
7. Only after QA: consider a new end-of-rail baseline and/or a later interactive phase as a separate approval.

**Bottom line:** one independently built, decorative jewel case at virtual index `m.length`, riding the existing gallery group and layout math, reached through a minimal audited core hook — is **technically feasible, visually compatible, license-clean, and low-risk**. It preserves all 24 records, all existing discs and interactions, the gallery's renderer/loop ownership, and every existing test except the sanctioned hash-pin regeneration. **No implementation has been performed; awaiting approval.**

---

### Appendix A — Key source references (inspection only)

**A24** (`/home/user/a24EXPM`): `src/components/DiscGalleryMain.tsx`; `src/components/PageShell.tsx:27`; `src/data/productions.ts` (24 records); `src/runtime/bootstrapEngine.ts`; `src/runtime/experienceCore.js` (gallery init `be`, layout `br`, pool `er`, nav `ur/mr`, keyboard `Zr`, click `Yr`, flip `kr`, flights `hr/gr/_r/vr`, cleanup `r`, renderer pool `se/ce`, env `Ut/Wt`, shared cache `ie`, config `c`/override map `l`); `src/runtime/runtimeConfiguration.ts`; `src/runtime/runtimeDiagnostics.ts`; `scripts/test-runtime.mjs:14–15` (hash + inventory pin); `scripts/runtime-contract-inventory.mjs` (`--write`); `scripts/test-content.mjs:268` (12-item assertion); `scripts/validate-content.mjs` (`EXPECTED_COUNTS`); `tests/visual-baselines/` (9 PNGs).

**Discography** (`/home/user/discography`, `src/scene.ts` unless noted): `C` 20 (case mm 36–50, caseScale 57, camera/lights 76–80); `MM` 428; `CASE` 432; `quad` 623; `makeInsertGeometry` 635; `makeBaseShellGeometry` 651; `halfDisc` 671; `makeLidShellGeometry` 679; `makeTrayGeometry` 705; `sheet` 614; `softReflection` 766; `makePlastic` 826; `makeCasePlastic` 865; `makeCaseWearCanvas` 1065; `makeSharedResources` 1122 (`TRAY_MAP_SIZE` 512 @1118); `makeCase` 1883; `GalleryScene` 2496, constructor 2684, `addLights` 2957, `setAlbums`/per-case dispose 3006–3031, `animateOpen` 3315, `pick` 3937, `layout` 4996, `destroy` 5149; `src/procedural.ts` (worker maps, `GRAIN_SIZE` 384); `node_modules/leafthrough` (MIT).

### Appendix B — Read-only verification performed

- A24 preview :3000 → HTTP 200; Discography preview :4000 → HTTP 200 (both unchanged).
- A24 `git status --porcelain` → clean before this report; only this new audit document added.
- No installs, no builds, no file edits to either project's source/config/data/assets/tests.

---

## Implementation record — Task 4 (approved Option A, Films-only)

The user approved Option A. One decorative, non-pickable jewel case was implemented at the
end of the **Films** rail only, in `a24EXPM` on branch `arena/ac040f1e-a24expm`. The main A24
repository, its visual baselines, and the 24-record dataset are untouched. No PR against main.

### Files changed
- **`src/runtime/jewelCase.ts`** (new) — independent Three.js implementation. Merged-primitive
  closed case (clear base + lid + dark satin tray + cover quad), near-clear Fresnel plastic via
  `onBeforeCompile` (`vViewPosition`, no transmission, `forceSinglePass`), own materials. Cover
  drawn from the existing A24 artwork of the final Film (Ex Machina `disc.webp`) into a canvas —
  no new binary assets, no Discography source/shaders/textures copied. Films-only gate
  (`namespace !== 'films' → null`). Rides the gallery group `zt` at virtual index `m.length`,
  using the rail's own sine-arc layout + a small end clearance (`END_GAP = 1.08`, `CASE_SCALE = 0.78`).
  Invisible outside the render window so the initial gallery is unchanged. Motion only while the
  rail moves; snaps under reduced-motion. Full `dispose()` of every geometry/material/texture.
- **`src/runtime/bootstrapEngine.ts`** — side-effect `import './jewelCase'` registers
  `window.siteJewelCaseExtension` before the core starts (default/side-effect import keeps the
  stubbed-bootstrap runtime test green).
- **`src/runtime/experienceCore.js`** — three minimal hooks: `create(...)` after scene/pool setup;
  `f += __jewel.update(e, L, G, q, t)` at the end of `br()` (adds layout residual only while settling);
  `__jewel.dispose()` in the Barba cleanup `r()`. No new DOM/data tokens.
- **`scripts/test-runtime.mjs`** — sanctioned SHA pin regenerated.
- **`docs/runtime-contract-inventory.json`** — regenerated via `runtime-contract-inventory.mjs --write`.

### Verification (all green)
- `typecheck`, `typecheck:tests`, `test:runtime` (27 routes / 24 records, hash + inventory + lifecycle
  + stubbed bootstrap), `validate:content`, `test:content` (139), `test:assets`, `test:render` (30),
  `test:routes` (226), `build`, `test:build:nobuild` (19), `test:security:nobuild` (104),
  `test:unit` (60), `test:components` (163).
- **`test:visual` — 9/9 baselines PASS UNCHANGED** (desktop / mobile / tablet, frozen clock, seeded
  RNG, reduced motion). Baselines were never updated.
- Live Chromium QA (desktop 1440×900, mobile 390×844, tablet 820×1180), case vs. suppressed baseline:
  - Case visible at the Films rail end; **Television identical to baseline** (geometries 7, textures 19
    in both) — nothing added to TV.
  - Case cost when visible: **+4 geometries, +1 texture, +6 draw calls**; `visibleDiscs` stays 7
    (the case is not a disc). Raycaster picks only the registered disc list `jn` — case is **non-pickable**.
  - **Barba Films→TV→Films round-trip:** geometries stable (11→11), case texture freed on leave and
    re-created on return (net +1 only). The +8 texture growth across navigation is **pre-existing core
    cache behaviour** (present in the suppressed baseline too), not the case.
  - **Idle rendering unchanged:** the core already keeps a residual/scribble loop at the rail end with
    or without the case (`running`/`residual` identical in both runs); the case adds no new continuous
    rAF loop and settles its residual to zero.
  - No console or page errors in any run.

**Status:** visual experiment complete and committed in `a24EXPM` only. Preview provided for
appearance evaluation. **Awaiting the user's approval of the appearance before any further features.**

---

## Terminal spacing & visibility improvement (follow-up, approved)

The first pass left the case partly off-frame on desktop and a sliver on tablet/mobile. The rail
now gains **one extra terminal scroll slot** so the case can be brought fully into frame, Films-only.

### What changed
- **`src/runtime/jewelCase.ts`** — exposes `reach: 1` (extra terminal scroll slots). The case is
  positioned a touch beyond the terminal slot (`TERMINAL_CLEARANCE = 0.13`) so it keeps a comfortable
  gap from the final CD (which remains the active disc at full scale). It fades in only as the rail
  nears its end (`VISIBILITY_WINDOW = 3.5`) and slides into frame. Proportions, transparent materials
  and curved perspective are unchanged.
- **`src/runtime/experienceCore.js`** — a single Films-only `__jewelReach` value (read from the
  extension; `0` when no case, e.g. Television) is added to the **position/scroll** clamps only:
  the per-frame rail clamp, drag, wheel, flick, `goTo` (`mr`) and the `End` key. The **index** clamps
  (`yr`, `ur`, `fr`, nav-disabled, pool) stay at `m.length - 1`, so the active film, metadata, the
  12-item nav count and the Index dropdown are unchanged. The rail rests cleanly at the integer slot
  `count` (12) and snaps/parks there; the case is stationary at the final scroll position.
- SHA pin + contract inventory regenerated. No new DOM/data tokens.

### Why this preserves everything
- The 12 discs' layout/spacing/animation are a function of the rail position and are **unchanged**;
  they simply scroll normally as the user advances into the new terminal slot.
- Television gets `__jewelReach = 0` → every clamp identical to before (verified: TV e2e green,
  geometries/textures identical to baseline).
- No production record: the active index stays `11` (Ex Machina) at the terminal; `data-active-film-index`
  remains `11`, so the existing "End clamps at the last film" contract holds.
- The case stays non-pickable (not in the raycast list) and decorative.

### Verification (all green)
- `typecheck`, `typecheck:tests`, `test:runtime`, `validate:content`, `test:content` (139),
  `test:assets`, `test:render` (30), `build`, `test:unit` (60), `test:components` (163).
- **`test:visual` — 9/9 baselines PASS UNCHANGED.**
- **`home.spec` (11)** — ArrowRight / Home / End / Space / Enter, drag-scrub, disc-spin, neighbour
  click, wheel: all pass. **`television.spec` + `reduced-motion.spec` (11)** — all pass.
- Live Chromium QA at **1440×900, 820×1180, 390×844**: the **complete case is fully framed** with a
  comfortable gap after the final CD and no clipping/overlap; it appears naturally on approach and is
  stationary at the final scroll position.
- **Barba Films→TV→Films ×3 round-trips:** geometries stable (11 films / 7 TV every visit), the case
  texture freed on every leave; the only texture growth is the **pre-existing core cache** (Television
  grows identically with no case present). No console/page errors.

**Status:** spacing/visibility improvement committed in `a24EXPM` only. Preview updated for appearance
evaluation. **Awaiting approval before any further features.**

---

## Full CD-rail interaction (follow-up, approved)

The approved position, scale and spacing are unchanged. The case is now a physical object in the
rail: it hovers, can be picked up and rotated right around, and glides to a stop on release.

### Behavioural reference — the discs' own constants
Rather than inventing motion, the case reads the gallery's live configuration and reuses the exact
values the CDs use: `hoverTiltStrength .21`, `dragSensitivity .95` (per-pixel factor `.95 × .0045`),
`dragVelocitySmoothing .32`, `pushDamping 4.5`, `pushReturn 3.4`, `pressDepth .55`, `pressTilt 1.5`,
and the wipe constants. Hover uses the discs' law verbatim — `rotX = hover × strength × ndcY`,
`rotY = railYaw + hover × strength × ndcX`, with `hover` eased at `min(1, dt × 10)`.

### Interaction identity without a production record
The case is **never** added to the disc pick list `jn`. The gallery's raycaster tests discs first;
only on a miss does it ask the case (`hitTest`), which raycasts one invisible volume proxy box.
A press on the case sets a private `__jewelPress` claim, so:
- dragging rotates the case instead of scrubbing the rail;
- release never runs the disc reset, flick or `goTo` paths;
- `Tr()` still returns `-1`, so the click handler cannot select a film or start Barba;
- the release also sets the discs' click-suppression window, so a drag ending over a disc is inert.
Touch follows the discs' rule exactly: a horizontal-dominant drag start releases the claim and
scrubs the rail; once claimed, all movement rotates the case. Pointer capture, `pointercancel`
and window blur are handled by the gallery's existing pipeline.

### Rotation model
User rotation lives on its own `spin` node under the rail-transformed group, mirroring a disc's
`group`/`spin` split. Rail state is tracked separately so hover tilt and press push are pure offsets
and cannot feed back into the approved framing.
- **Yaw is unbounded** — the case can be turned right around to its back and back again.
- **Pitch is limited to ±75°** so it can be inspected without flipping upside down.
- **Release keeps momentum**: velocity is low-passed with the discs' smoothing, then integrated with
  `exp(-pushDamping × dt)` — a glide, never a snap back.
- Press feedback and fast-hover nudges use the discs' damped return spring.

### Backside, spine and coherence
Asset audit: every film ships exactly `disc.webp`, `trailer.webp`, `vector.webp` — there is **no**
rear-cover asset. `vector.webp` is the film's title wordmark (1270×167, alpha). So a restrained rear
insert is composed from existing assets only: the wordmark blitted as light ink via its own alpha,
one trailer still, the existing release year, and the A24 studio mark — no barcode, no invented
production information, no external assets. A matching spine label carries the wordmark and year.
The rear insert sits behind the tray and is read through the clear back plate; the spine label faces
out of the hinge edge. Front, spine, clear lid, tray and back read as one physical case.

### Keyboard accessibility
Additive only — the gallery's `role`, `aria-label`, `aria-roledescription` and `aria-keyshortcuts`
are untouched. When the case is in view and the gallery is engaged:
`Shift+←/→` yaw, `↑/↓` pitch, `Backspace` glides back to the nearest front orientation. The hook wakes
the on-demand loop, so a keypress works even from a parked state.

### Verification (all green)
- `typecheck`, `typecheck:tests`, `test:runtime`, `validate:content`, `test:content` (139),
  `test:render` (30), `build`, `test:unit` (60), `test:components` (163). **No new DOM/data tokens.**
- **`test:visual` — 9/9 baselines PASS UNCHANGED.**
- **`home.spec` + `television.spec` + `reduced-motion.spec` — 22/22 pass**, including disc drag-spin,
  neighbour click, active-disc open, wheel scrub, ArrowRight/Home/End/Space/Enter and the TV roster.
- Live Chromium QA at **1440×900, 820×1180, 390×844**, reading the case's real rotation from the scene:
  - Hover tilt responds immediately and matches the disc law; rest framing unchanged (rail yaw −2.61°).
  - A 760 px drag produced **185.2°** of yaw — exactly the discs' per-pixel sensitivity — showing the
    rear insert; dragging back returned it to the front.
  - Release **glided ~28° with decaying per-frame increments** (exponential damping), never snapping.
  - Touch drag rotated the case on both mobile (66.6° → 71.3° glide) and tablet; a swipe elsewhere
    still scrubbed the rail.
  - Keyboard yaw advanced 120.7° → 202.6°; `Backspace` homed to 360° (≡ front).
  - Throughout every case interaction the URL stayed `/` and the active index stayed `11` — no
    accidental selection or navigation. Normal CD navigation worked afterwards (11 → 10 → 11).
  - **Barba Films→TV→Films ×3:** case node count 2 → **0** on Television and back to 2; geometries
    stable at **13 films / 7 TV** every visit; shader programs stable at 19/13. Texture growth is the
    pre-existing core cache (Television grows identically with zero case nodes).
  - **Idle parking:** after touch interaction settled, the mobile gallery reached `running = false` —
    the case adds no continuous idle rendering. No console or page errors in any run.

**Status:** interaction work committed in `a24EXPM` only. Preview updated for hands-on evaluation.

---

## Matching the existing CD interaction system (Task 7, approved)

Three gaps were reported against the CDs: no scroll-wave, the case was not selectable as its own
rail object, and orientation appeared to ease back toward the front after release. Each was traced
to a specific state transition in `experienceCore.js` rather than patched with new motion.

### 1. Scroll-wave — the rail's own flow law, not a new oscillation

The discs' wave lives in `br(e, t = false)` and is driven by one shared, already-smoothed rail
velocity `Ce`:

```
r    = !y && !dt                                   // off under reduced motion / disc flight
lean = r ? clamp(sign(Ce) * sqrt(|Ce|) * flowLean, ±flowLeanMax) : 0
dip  = r ? min(flowDipMax, |Ce| * flowDip) : 0
bank = -lean * flowBank
follow = Ie ? followTight : clamp(followBase - |offset| * followFalloff, followMin, followTight)
```

`Ce` itself is smoothed by the rail (`|e| > |Ce| ? 14 : 6` attack/decay, snapped to 0 below `.01`),
which is why the wave settles on its own when scrolling stops. The case now receives that exact
state — `{ flow: Ce, flowOn: !y && !dt, railDrag: Ie }` — through the existing sixth argument of
`__jewel.update()`, and applies the identical formula with the discs' **non-active** multipliers
(lean ×1.12, dip ×1, bank ×1). Constants are read from the gallery's live settings
(`flowLean .055`, `flowLeanMax .3`, `flowBank .32`, `flowDip .014`, `flowDipMax .09`), never hardcoded
copies. Lean joins the existing curved-rail yaw, dip joins the rail's Y, bank is the rail's Z roll.

All three are **pure rail offsets** accumulated in `railX/railY/railYaw/railBank`, so they can never
feed back into user rotation (`spinX/spinY`) — rail positioning, scroll-wave and user rotation stay
independent. `railBank` is part of the residual that keeps the on-demand loop alive, so the wave
decays to exactly zero before the gallery parks. No new oscillator, timer or idle animation.

### 2. Selection — a special rail object, with the discs' press/click split

Reading the pointer pipeline corrected two assumptions:

- Discs are only grabbable near the active slot (`Le = n` requires `|n − L| < .6`). The case has **no
  such gate**: `__jewelHit` is independent of the active index, so it stays interactive at its
  terminal slot even though the rail's active *film* is 11.
- The press impulse `Dr` (`pressDepth`, `pressTilt`) is applied on **click**, never on drag start.
  It had been wired into `dragStart`, which injected a decaying rotation offset into every drag —
  the residual "easing back" that was reported. It now lives in `tap()` only.

`tap()` selects the case (`data-jewel-case="selected"` on the gallery mount), focuses the mount, and
returns `true` so the rail travels to the case's terminal slot via the existing `mr()` — the same
call a neighbour disc click makes, including its `Ce` kick. It never calls a production route.
Selection clears itself when the rail moves away (`distance > .5`) and on disposal, exactly as a
disc's active state follows the rail.

The click-suppression window was also corrected: the discs set `Re = now + 140` **only when a drag
actually started** (`Ie`), because `Ie` is set in `Hr` after `dragStartDistance` is exceeded — not on
pointerdown. The jewel branch had set it unconditionally, which swallowed every tap. It is now
`n && (Re = …)`, so a tap reaches the click handler and a drag still cannot fire a stray click.

### 3. Rotation persistence — no homing rule was added

Instrumented sampling showed yaw was already retained (90°/180°/360° held stable across driven
frames, and a second drag continued from the retained angle). The only post-release motion was the
misplaced press impulse. With it moved to `tap()`, release now produces **momentum only**: the
discs' exponential glide (`exp(-pushDamping · dt)`), decaying to a stop at the chosen orientation.
`homing` remains reachable solely through the explicit `Backspace` key. Notably the discs *do* tween
back to front on drag release (`jr` → `resetDuration`); the case deliberately does not, per the
requirement to preserve the chosen orientation.

### Verification (all green)

- `typecheck`, `typecheck:tests`, `test:runtime` (27 routes / 24 records), `validate:content`,
  `test:content` (139), `test:render` (30), `test:unit` (60), `test:components` (163), `build`.
  **No new DOM/data tokens.**
- **`test:visual` — 9/9 baselines PASS UNCHANGED** (appearance, geometry, spacing preserved).
- **`home.spec` + `television.spec` + `reduced-motion.spec` — 22/22 pass.**
- Live Chromium QA at **1440×900, 820×1180, 390×844**, sampling the rail's `flowVelocity` and every
  visible disc on the *same frame* as the case:
  - **Wave:** slow and fast wheel scrub both produce lean/dip/bank; peak case bank 3.36–4.99° against
    disc peaks 4.98–5.28°, and dip reaches exactly `flowDipMax` (0.09). The case's smaller peak is the
    discs' own `followFalloff` — it is the furthest item from the active slot. After scrolling stops,
    bank → **0**, `Ce` → **0**, `running` → **false** at all three viewports.
  - **Selection:** hover tilt returns exactly to the rest angle on leave; tap selects with the URL
    staying `/` at every viewport; a non-active neighbour disc still travels the rail (6 → 7) and the
    active disc still opens its production page.
  - **Persistence:** 90° → 90.44°, 180° → 294.06°, 360° → 680.73° held stable; second drag continued
    to 111.79° / 317.22° / 701.63°. Rail yaw stayed constant throughout, proving independence.
  - **Reduced motion:** `Ce` and case bank both remain **0** through wheel scrub; tap still selects.
  - **Barba Films→TV→Films ×3:** case nodes 2 → **0** → 2; geometries stable 13/7, programs 19/13;
    selection flag cleared on every return. Texture growth is the pre-existing core cache.
  - **Parking:** after interaction, every `busy` flag returns false and `running` is false.
  - No console or page errors in any run.

### Known limitation

The approved end-of-rail placement (`END_GAP 1.04`) puts the case off-viewport as soon as the rail
scrolls to an integer slot below its terminal slot (at 1440×900: slot 12 → x 790 px, slot 11 → x
1477 px). The rail's settle spring snaps to integers, so the case is interactable at its terminal
slot — where it is a non-active rail object — and during the scroll while it is still on-screen.
This is the same visibility rule the discs follow; changing it would mean redesigning the approved
spacing, which was explicitly out of scope.

**Status:** Task 7 committed in `a24EXPM` only, on the same experimental branch. Preview updated.
