# Development Guide

Everything needed to clone, run, test, debug, and maintain this repository on a standard local machine (macOS, Linux, or Windows/WSL) with zero Arena platform dependencies.

---

## 1. Prerequisites

- **Node.js** `20+` (CI uses **Node 22**; verified on `v22.22.3` with `npm 10.9.8`)
- **npm** `10+`
- **Git**

Check your environment:

```bash
node -v
npm -v
```

---

## 2. Fresh clone & first run

```bash
git clone https://github.com/sausageOps/a24.git
cd a24
npm ci
npm run dev
```

Open `http://localhost:3000` in your browser.

- Vite binds to `0.0.0.0:3000` (`strictPort: true`).
- Unknown routes (e.g. `http://localhost:3000/does-not-exist`) return a **real HTTP `404`** with the app's 404 view.
- Editing `src/data/siteConfig.ts` automatically triggers a Vite server restart so updated routes, fonts, and `:root` `--brand-*` theme variables re-inject into HTML immediately.

### Preview host allowlist (dev & preview only)

`vite.config.ts` does **not** use wildcard host rules. By default it allows:
- `localhost`, `127.0.0.1`, `[::1]`
- Exact E2B preview hosts if `E2B_SANDBOX_ID` is set (`3000-<id>.e2b.app`, `4173-<id>.e2b.app`)
- Any comma-separated hostnames passed in `PREVIEW_ALLOWED_HOSTS` (e.g. `PREVIEW_ALLOWED_HOSTS=staging.local npm run dev`)

Foreign `Host` headers are rejected with HTTP `403`.

---

## 3. Complete npm script reference

### Running & building

| Script | What it runs |
| --- | --- |
| `npm run dev` | Vite 7 dev server (`0.0.0.0:3000`) |
| `npm run build` | Production build → `dist/` (single-file bundle + per-route HTML, `404.html`, `routes.json`, `_redirects`) |
| `npm run build:static` | `npm run build` + `scripts/prerender-routes.mjs` (adds `a24-prerendered-route` meta tag and `.nojekyll`) |
| `npm run preview` | Vite preview server (`0.0.0.0:4173`) serving `dist/` |
| `npm start` | Zero-dependency Node server (`server.mjs`, default `0.0.0.0:3000`) |
| `npm run runtime:inventory` | Regenerates `docs/runtime-contract-inventory.json` from `src/runtime/experienceCore.js` |

### Static checks & validation

| Script | What it checks |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` on application source |
| `npm run typecheck:tests` | `tsc --noEmit -p tsconfig.tests.json` on test suites |
| `npm run validate:content` | Schema, unique slugs, category integrity, route uniqueness, preloader (`counterStart`, `startYear`), optional `credit`, `consoleBanner`, local asset existence, alt text, and label sanity |
| `npm run test:assets` | Scans `src/**`, `index.html`, and CSS for `/images/`, `/fonts/`, `/media/`, `/assets/` paths and prints all external hostnames |

### Vitest suites (Vitest 4)

Configured in `vitest.config.ts` with four isolated projects:

| Script | Project | Environment | Scope |
| --- | --- | --- | --- |
| `npm run test:unit` | `unit` | `node` | `productions.ts`, `router.ts`, `siteConfig.ts`, `runtimeConfiguration.ts` |
| `npm run test:components` | `components` | `jsdom` | `ProductionMain`, `DiscGalleryMain`, `Navbar`/`PageShell`/`NotFoundMain` |
| `npm run test:build` / `test:build:nobuild` | `build` | `node` | Verifies `dist/` layout, `routes.json`, `_redirects`, `404.html`, injected tokens |
| `npm run test:security` / `test:security:nobuild` | `http` | `node` | HTTP method guards (`405`), path traversal (`403`), bad URIs (`400`), security headers, ETag/304, compression, `X-A24-Route-Status` |

Run a single Vitest file while developing:

```bash
npx vitest run --project unit tests/unit/siteConfig.test.ts
npx vitest run --project components tests/components/ProductionMain.test.tsx
```

### Node integration & acceptance suites

| Script | Scope |
| --- | --- |
| `npm run test:render` | SSR render check across all routes (30 checks) |
| `npm run test:content` | Authoritative dataset, lookups, routes, metadata, validator fixtures, inline preload script (139 checks) |
| `npm run test:content-edit` | Temporary on-disk mutation tests proving edits propagate everywhere and invalid edits fail cleanly (95 checks) |
| `npm run test:runtime` | `experienceCore.js` SHA-256 hash pin, selector contract inventory, static lifecycle invariants, stubbed bootstrap idempotence |
| `npm run test:routes` | Route/404/asset/security sweep against `server.mjs` (226 checks) |
| `npm run test:servers` / `test:servers:nobuild` | Full route/asset/host-allowlist checks across all 3 servers (`server.mjs`, `vite dev`, `vite preview`) |

### Playwright browser suites (Chromium)

| Script | Scope |
| --- | --- |
| `npm run test:e2e` | Full E2E suite (`chromium-desktop`, testing desktop/tablet/mobile viewports) covering 3D gallery controls, Barba navigation/history, Index dropdown, detail pages, lightbox, 404, responsive layout, accessibility, reduced motion |
| `npm run test:visual` | Pixel comparison against the 9 committed baseline screenshots in `tests/e2e/visual.spec.ts-snapshots/` |
| `npm run test:visual:update` | Update committed visual baselines (only after intentional visual changes) |
| `npm run test:brand-acceptance` | Copies repo to `/tmp`, applies custom brand/logo/palette/fonts/`startYear: 2019`/custom credit logo, verifies desktop/tablet/mobile rendering, 404 metadata, and zero A24/Ravi console banner |
| `npm run test:category-acceptance` | Copies repo to `/tmp`, runs dev metadata HTTP test, third-category gallery, optional content at 1440/820/390px, full replacement of both default categories (`Photography`/`Journal` including kicker attributes), and category removal 404s |

> **Choosing the Chromium binary:**
> - On Linux containers without OS Playwright dependencies (including GitHub Actions CI), prefix commands with `PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1` to use the `@sparticuz/chromium` devDependency automatically.
> - On local macOS/Windows/Linux desktops with Playwright browsers installed (`npx playwright install chromium`), run the scripts directly.

### Composite gates

- `npm test` (alias for `npm run test:fast`): runs `typecheck`, `typecheck:tests`, `validate:content`, `test:unit`, `test:components`, `test:assets`, `test:render`, `test:content`, `test:content-edit`, `test:runtime`, `build`, `test:build:nobuild`, `test:routes`, and `test:security:nobuild`.
- `npm run test:all`: runs `test:fast`, `test:servers:nobuild`, `test:e2e`, and `test:visual`.

---

## 4. Recommended daily workflow

1. **Pull latest `main` and create a feature branch.**
2. **Edit content/brand (`src/data/`) or UI (`src/components/`, `src/lib/`).**
3. **Run fast checks as you iterate:** `npm run validate:content && npm run typecheck && npm run test:unit && npm run test:components`.
4. **Before committing/pushing:**
   - Run `npm test` (must pass completely).
   - If you changed routing, headers, or `server.mjs`, run `npm run test:servers:nobuild`.
   - If you changed visual presentation, navigation, brand config, or categories, run `test:brand-acceptance`, `test:category-acceptance`, `test:e2e`, and `test:visual`.
   - Never commit `dist/`, `node_modules/`, `playwright-report/`, or `test-results/`.

---

## 5. GitHub Actions CI (`.github/workflows/ci.yml`)

Every push and pull request runs four jobs on `ubuntu-latest` with **Node 22** and `PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1`:

1. **`verify`** — `npm ci`, `npm run test:fast`, `npm run test:servers:nobuild`, `npm run test:brand-acceptance`, `npm run test:category-acceptance`, uploads `dist/` and JUnit reports.
2. **`e2e` (6 parallel shards)** — Downloads `dist/` artifact and runs sharded Playwright E2E tests (`--shard=1/6`..`6/6`).
3. **`visual`** — Downloads `dist/` artifact and runs `npm run test:visual` against the 9 committed baselines.
4. **`ci-passed`** — Aggregator gate that succeeds only when `verify`, all 6 `e2e` shards, and `visual` pass.

Always verify CI against the **current head commit** of a pull request before merging.

---

## 6. Dependency upgrades & security notes

- Keep exact pins on core tooling (`vite`, `vitest`, `typescript`, `@playwright/test`) where lockfile stability matters.
- Run `npm audit` after dependency changes and inspect advisories individually (severity, direct vs transitive, dev vs prod impact) — avoid blind `npm audit fix --force`.
- **npm 10.9 arborist note:** When updating `vitest` in npm 10.9.x, its optional peer dependency graph can occasionally trigger an upstream arborist `Cannot read properties of null (reading 'edgesOut')` error during in-place resolution. If hit, regenerate the lockfile with `npm install --package-lock-only --legacy-peer-deps`, then verify a plain `npm ci --no-audit --no-fund` and `npm ls --all` succeed cleanly with zero flags and zero unrelated version drift.

---

## 7. Common troubleshooting

| Symptom | Cause / Fix |
| --- | --- |
| `test:assets` reports a missing path inside a comment | `scripts/check-assets.mjs` scans all text in `src/**` including comments. Remove fake `/images/...` paths from code comments. |
| `test:runtime` fails on SHA-256 mismatch | `src/runtime/experienceCore.js` changed without updating `docs/runtime-contract-inventory.json` and `scripts/test-runtime.mjs`. Revert accidental edits or follow the edit policy in [RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md). |
| `validate:content` fails on `siteConfig.preloader.startYear` | Must be a 4-digit integer (`1000..9999`), e.g. `2012`. |
| `validate:content` fails on `siteConfig.credit.href` | When `credit` is enabled (`enabled !== false`), `href` must be an `https://` URL. To hide the credit completely, set `credit: null` or `credit: { enabled: false, ... }`. |
| `403 Forbidden` when visiting Vite dev server over a custom hostname | Add the exact hostname to `PREVIEW_ALLOWED_HOSTS` (e.g. `PREVIEW_ALLOWED_HOSTS=my-host.test npm run dev`). |
| Playwright fails to launch Chromium on Linux | Run with `PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1` or install system browser deps (`npx playwright install --with-deps chromium`). |
| `test:servers:nobuild` reports port conflict | Stop any running server on ports `4174–4177` (note `npm run dev` uses `3000` and does not conflict with `4175–4177`, though stopping background servers is safest before `npm ci`). |
