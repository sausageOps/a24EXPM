# LOCAL ASSET INVENTORY

All essential typography, UI graphics, surface textures, inline vector paths, and production media artworks have been migrated locally into the project workspace (`80` binary files in `public/` totaling `9,926,923` bytes / `9.47 MiB`, plus inline SVGs in `src/data/`). SHA-256 hash verification confirmed `0` duplicate files across all 80 migrated assets.

---

## 1. Local Fonts (`public/fonts/` — 3 files)

| Local Path | Format | Size (Bytes) | SHA-256 (12) | Used By |
|---|---|---:|---|---|
| `public/fonts/PPEiko-Regular.woff2` | `font/woff2` | 117,028 | `47ad778739bb` | `Ppeiko` display headings, review testimonials (`index.html` preload + `src/styles/site.css`) |
| `public/fonts/PPMuseum-Regular.woff2` | `font/woff2` | 50,500 | `33b5b280ef97` | `Ppmuseum` editorial typography (`src/styles/site.css`) |
| `public/fonts/PPNeueMontreal-Medium.woff2` | `font/woff2` | 83,616 | `4ded035b308f` | `Ppneuemontreal` UI, metadata, body & subheadings (`index.html` preload + `src/styles/site.css`) |

---

## 2. UI Textures, Icons & Social Graphics (`public/images/` & `src/data/` — 5 binary files + 5 inline SVG vectors)

| Local Path / Module | Type | Size (Bytes) | SHA-256 (12) | Used By |
|---|---|---:|---|---|
| `public/images/grid-tile.svg` | `image/svg+xml` | 601 | `55a29b0f2cae` | Structural background grid pattern (`src/styles/site.css`) |
| `public/images/noise_1noise.avif` | `image/avif` | 35,686 | `1403b6faefdc` | Animated film-grain overlay `.grain[data-grain-animate="true"]` |
| `public/images/favicon.png` | `image/png` | 746 | `87e369d527c4` | Browser shortcut icon (`index.html`) |
| `public/images/webclip.png` | `image/png` | 6,693 | `8c2eba3e37bc` | Apple touch icon (`index.html`) |
| `public/images/a24thumb.png` | `image/png` | 530,609 | `752ae5d401e0` | OpenGraph social preview (`index.html`, `src/data/siteConfig.ts`) |
| `src/data/siteConfig.ts` (`svg.a24Path1`, `svg.a24Path2`) | Inline SVG | — | — | Navbar A24 brand mark (`src/components/Navbar.tsx`) |
| `src/data/siteConfig.ts` (`svg.dropdownChevronPath`) | Inline SVG | — | — | Navbar `Index` dropdown chevron (`src/components/Navbar.tsx`) |
| `src/data/siteConfig.ts` (`svg.starPath`) | Inline SVG | — | — | Gallery press review 5-star & half-star icons (`src/components/DiscGalleryMain.tsx`) |
| `src/components/NotFoundMain.tsx` (`[data-scroll-next-hint]`) | Inline SVG | — | — | `404 | Empty | Shelf` downward scroll hint arrow |
| `src/data/signatureSvg.ts` (`RAVI_SIGNATURE_PATH`) | Inline SVG | 18,611 chars | — | Footer creator vector signature (`src/components/ProductionMain.tsx`) |

---

## 3. Film Production Artworks (`public/media/films/` — 36 WebP files across 12 films)

| Local Path | Type | Size (Bytes) | SHA-256 (12) | Page / Component Usage |
|---|---|---:|---|---|
| `public/media/films/backrooms/disc.webp` | `image/webp` | 184,422 | `ae0e4b8fb8d5` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/backrooms/trailer.webp` | `image/webp` | 333,172 | `afbeb67ae929` | `/production/backrooms` trailer parallax & offline lightbox still |
| `public/media/films/backrooms/vector.webp` | `image/webp` | 26,328 | `823b1cee8bc9` | `/production/backrooms` description vector illustration |
| `public/media/films/the-invite/disc.webp` | `image/webp` | 138,864 | `1963b549d87d` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/the-invite/trailer.webp` | `image/webp` | 165,140 | `65fa72836682` | `/production/the-invite` trailer parallax & offline lightbox still |
| `public/media/films/the-invite/vector.webp` | `image/webp` | 12,704 | `4385811ea753` | `/production/the-invite` description vector illustration |
| `public/media/films/tony/disc.webp` | `image/webp` | 168,126 | `a46edac3159c` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/tony/trailer.webp` | `image/webp` | 114,130 | `d25248adfb30` | `/production/tony` trailer parallax & offline lightbox still |
| `public/media/films/tony/vector.webp` | `image/webp` | 6,276 | `f8e785c300e9` | `/production/tony` description vector illustration |
| `public/media/films/marty-supreme/disc.webp` | `image/webp` | 167,178 | `e1819547ff4f` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/marty-supreme/trailer.webp` | `image/webp` | 191,574 | `b0774f64a674` | `/production/marty-supreme` trailer parallax & offline lightbox still |
| `public/media/films/marty-supreme/vector.webp` | `image/webp` | 21,000 | `761a72d62f21` | `/production/marty-supreme` description vector illustration |
| `public/media/films/the-smashing-machine/disc.webp` | `image/webp` | 85,820 | `4210f5b28d0c` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/the-smashing-machine/trailer.webp` | `image/webp` | 158,042 | `4e11d7474421` | `/production/the-smashing-machine` trailer parallax & offline lightbox still |
| `public/media/films/the-smashing-machine/vector.webp` | `image/webp` | 25,978 | `8399fec3ff55` | `/production/the-smashing-machine` description vector illustration |
| `public/media/films/the-brutalist/disc.webp` | `image/webp` | 178,346 | `51da99e273eb` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/the-brutalist/trailer.webp` | `image/webp` | 174,278 | `239b708e1ab8` | `/production/the-brutalist` trailer parallax & offline lightbox still |
| `public/media/films/the-brutalist/vector.webp` | `image/webp` | 35,384 | `cc815995c2df` | `/production/the-brutalist` description vector illustration |
| `public/media/films/the-zone-of-interest/disc.webp` | `image/webp` | 132,828 | `fa4111392dd5` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/the-zone-of-interest/trailer.webp` | `image/webp` | 367,528 | `e10f4616b09e` | `/production/the-zone-of-interest` trailer parallax & offline lightbox still |
| `public/media/films/the-zone-of-interest/vector.webp` | `image/webp` | 23,876 | `87b5fb9fef28` | `/production/the-zone-of-interest` description vector illustration |
| `public/media/films/everything-everywhere-all-at-once/disc.webp` | `image/webp` | 164,254 | `d57facd72e09` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/everything-everywhere-all-at-once/trailer.webp` | `image/webp` | 190,512 | `889f79f414c7` | `/production/everything-everywhere-all-at-once` trailer parallax & offline still |
| `public/media/films/everything-everywhere-all-at-once/vector.webp` | `image/webp` | 40,186 | `a9fddb9f9906` | `/production/everything-everywhere-all-at-once` description vector |
| `public/media/films/uncut-gems/disc.webp` | `image/webp` | 180,928 | `633be432a5a5` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/uncut-gems/trailer.webp` | `image/webp` | 355,774 | `79e99f4a335f` | `/production/uncut-gems` trailer parallax & offline lightbox still |
| `public/media/films/uncut-gems/vector.webp` | `image/webp` | 15,740 | `ca452759c18b` | `/production/uncut-gems` description vector illustration |
| `public/media/films/hereditary/disc.webp` | `image/webp` | 161,744 | `203a47cdc777` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/hereditary/trailer.webp` | `image/webp` | 180,928 | `da410b74cb9d` | `/production/hereditary` trailer parallax & offline lightbox still |
| `public/media/films/hereditary/vector.webp` | `image/webp` | 13,178 | `9278159356d0` | `/production/hereditary` description vector illustration |
| `public/media/films/lady-bird/disc.webp` | `image/webp` | 142,980 | `b05356470d39` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/lady-bird/trailer.webp` | `image/webp` | 132,510 | `f2cfaef10024` | `/production/lady-bird` trailer parallax & offline lightbox still |
| `public/media/films/lady-bird/vector.webp` | `image/webp` | 80,330 | `078ea3845b9f` | `/production/lady-bird` description vector illustration |
| `public/media/films/ex-machina/disc.webp` | `image/webp` | 132,892 | `7722c0586fc7` | `/` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/films/ex-machina/trailer.webp` | `image/webp` | 190,338 | `4750d718b238` | `/production/ex-machina` trailer parallax & offline lightbox still |
| `public/media/films/ex-machina/vector.webp` | `image/webp` | 10,634 | `10cfb936338e` | `/production/ex-machina` description vector illustration |

---

## 4. Television Production Artworks (`public/media/tv/` — 36 WebP files across 12 series)

| Local Path | Type | Size (Bytes) | SHA-256 (12) | Page / Component Usage |
|---|---|---:|---|---|
| `public/media/tv/hazbin-hotel/disc.webp` | `image/webp` | 157,018 | `d83e37896136` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/hazbin-hotel/trailer.webp` | `image/webp` | 194,708 | `805c56979f39` | `/production/hazbin-hotel` trailer parallax & offline lightbox still |
| `public/media/tv/hazbin-hotel/vector.webp` | `image/webp` | 21,820 | `633edc532119` | `/production/hazbin-hotel` description vector illustration |
| `public/media/tv/the-sympathizer/disc.webp` | `image/webp` | 158,258 | `51d153a32b35` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/the-sympathizer/trailer.webp` | `image/webp` | 148,710 | `2c243958a02e` | `/production/the-sympathizer` trailer parallax & offline lightbox still |
| `public/media/tv/the-sympathizer/vector.webp` | `image/webp` | 23,680 | `d2db2729ef59` | `/production/the-sympathizer` description vector illustration |
| `public/media/tv/sunny/disc.webp` | `image/webp` | 147,560 | `7431f916f319` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/sunny/trailer.webp` | `image/webp` | 162,504 | `f0891ddb0376` | `/production/sunny` trailer parallax & offline lightbox still |
| `public/media/tv/sunny/vector.webp` | `image/webp` | 13,332 | `78060caa6027` | `/production/sunny` description vector illustration |
| `public/media/tv/beef/disc.webp` | `image/webp` | 170,256 | `ee8f88709cd2` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/beef/trailer.webp` | `image/webp` | 189,478 | `b6603e754752` | `/production/beef` trailer parallax & offline lightbox still |
| `public/media/tv/beef/vector.webp` | `image/webp` | 25,592 | `1650adbb9e1a` | `/production/beef` description vector illustration |
| `public/media/tv/the-curse/disc.webp` | `image/webp` | 154,116 | `a8a7332b22ab` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/the-curse/trailer.webp` | `image/webp` | 166,516 | `ee4d27aadcbc` | `/production/the-curse` trailer parallax & offline lightbox still |
| `public/media/tv/the-curse/vector.webp` | `image/webp` | 25,556 | `4e6f5c24a716` | `/production/the-curse` description vector illustration |
| `public/media/tv/such-brave-girls/disc.webp` | `image/webp` | 150,704 | `fbf114b6406f` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/such-brave-girls/trailer.webp` | `image/webp` | 225,468 | `ed87c10581e7` | `/production/such-brave-girls` trailer parallax & offline lightbox still |
| `public/media/tv/such-brave-girls/vector.webp` | `image/webp` | 21,538 | `b0d8dc7c42c0` | `/production/such-brave-girls` description vector illustration |
| `public/media/tv/irma-vep/disc.webp` | `image/webp` | 152,078 | `683443f99014` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/irma-vep/trailer.webp` | `image/webp` | 133,446 | `5c9a4aa3bd1e` | `/production/irma-vep` trailer parallax & offline lightbox still |
| `public/media/tv/irma-vep/vector.webp` | `image/webp` | 35,568 | `7f76c5b7f53b` | `/production/irma-vep` description vector illustration |
| `public/media/tv/mo/disc.webp` | `image/webp` | 153,442 | `01b9ef9f686d` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/mo/trailer.webp` | `image/webp` | 148,492 | `167f5d3a92bf` | `/production/mo` trailer parallax & offline lightbox still |
| `public/media/tv/mo/vector.webp` | `image/webp` | 4,842 | `5e9155c43bc4` | `/production/mo` description vector illustration |
| `public/media/tv/dreaming-whilst-black/disc.webp` | `image/webp` | 173,804 | `2cdf727c10fe` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/dreaming-whilst-black/trailer.webp` | `image/webp` | 155,146 | `d5281db3d134` | `/production/dreaming-whilst-black` trailer parallax & offline still |
| `public/media/tv/dreaming-whilst-black/vector.webp` | `image/webp` | 15,126 | `3ff542e6a5e0` | `/production/dreaming-whilst-black` description vector illustration |
| `public/media/tv/euphoria/disc.webp` | `image/webp` | 170,746 | `f0c4ab26bd8d` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/euphoria/trailer.webp` | `image/webp` | 140,432 | `e564e4f9faf7` | `/production/euphoria` trailer parallax & offline lightbox still |
| `public/media/tv/euphoria/vector.webp` | `image/webp` | 32,620 | `f813604d77e5` | `/production/euphoria` description vector illustration |
| `public/media/tv/ramy/disc.webp` | `image/webp` | 172,782 | `7f8b6f5e84ed` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/ramy/trailer.webp` | `image/webp` | 183,154 | `0a2e1f2132fa` | `/production/ramy` trailer parallax & offline lightbox still |
| `public/media/tv/ramy/vector.webp` | `image/webp` | 27,104 | `0ae313aabd35` | `/production/ramy` description vector illustration |
| `public/media/tv/random-acts-of-flyness/disc.webp` | `image/webp` | 165,778 | `192522e2f5b3` | `/television` 3D disc, `UP NEXT` disc, `404` roulette |
| `public/media/tv/random-acts-of-flyness/trailer.webp` | `image/webp` | 351,514 | `d36788ac1d7d` | `/production/random-acts-of-flyness` trailer parallax & offline still |
| `public/media/tv/random-acts-of-flyness/vector.webp` | `image/webp` | 24,634 | `5401ed5e829a` | `/production/random-acts-of-flyness` description vector illustration |

---

## 5. Procedural Runtime Textures (Generated Locally in Memory)
In addition to the 80 files in `public/`, `src/runtime/experienceCore.js` generates procedural 2D `<canvas>` and Three.js `PMREMGenerator` textures locally in browser memory with zero network IO:
- Procedural optical disc hub matrix concentric rings (`512x512`)
- Procedural disc surface grain, print halftone, and radial micro-scratches roughness/bump map (`1024x1024`)
- Procedural studio softbox equirectangular reflection environment (`1024x512` PMREM)
