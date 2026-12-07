#!/usr/bin/env node
/**
 * Phase 5 — desktop & responsive parity evidence capture.
 *
 * Captures the LOCAL implementation under the exact deterministic conditions
 * used for the nine approved visual baselines (see docs/VISUAL_REGRESSION.md
 * and tests/e2e/visual.spec.ts):
 *   • version-pinned @sparticuz/chromium + SwiftShader software WebGL,
 *   • prefers-reduced-motion: reduce,
 *   • seeded Math.random (mulberry32, seed 0x0a24, same PRNG source text),
 *   • Playwright controlled clock, frozen before every screenshot,
 *   • all third-party requests aborted (hermetic),
 *   • document.fonts.ready + visible images awaited,
 *   • deviceScaleFactor 1, viewport-sized screenshots.
 *
 * It reuses the project's own support modules (tests/e2e/support/) instead of
 * duplicating browser/fixture logic. It does NOT touch tests/visual-baselines/.
 *
 * Usage:
 *   node scripts/parity-capture.mjs                 # full capture plan
 *   node scripts/parity-capture.mjs --sets=A,E       # selected sets
 *   node scripts/parity-capture.mjs --routes=/,/production/tony
 *   node scripts/parity-capture.mjs --only=gallery-arrow-select-2
 *
 * Output: docs/parity-evidence/{desktop,responsive,interactions,metrics,
 * content-parity}/ + MANIFEST.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  BUNDLED_CHROMIUM_ARGS,
  bundledChromiumEnv,
  ensureBundledChromium,
} from '../tests/e2e/support/chromiumBinary.ts';
import { loadCatalog, closeCatalog, waitForAppReady } from '../tests/e2e/support/fixtures.ts';
import {
  VIEWPORTS,
  documentOverflow,
  elementsEscapingViewport,
  horizontallyClippedText,
  boxOf,
} from '../tests/e2e/support/layout.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'parity-evidence');
const BASE_URL = process.env.PARITY_BASE_URL || 'http://127.0.0.1:4175';

/* ------------------------------------------------------------------ */
/* Determinism — byte-identical to tests/e2e/visual.spec.ts            */
/* ------------------------------------------------------------------ */
const FROZEN_TIME = new Date('2026-01-01T12:00:00Z');
const SEED = 0x0a24;
const PRNG_SOURCE = `(function (seed) {
  var s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})`;
// eslint-disable-next-line no-new-func
const createPrngFactory = new Function(`return ${PRNG_SOURCE};`)();

async function prepare(page) {
  await page.addInitScript(
    ({ source, seed }) => {
      // eslint-disable-next-line no-new-func
      const create = new Function(`return ${source};`)();
      let next = create(seed);
      Math.random = () => next();
      const setAttribute = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function patched(name, value) {
        if (name === 'data-scroll-next-rolling') next = create(seed);
        return setAttribute.call(this, name, value);
      };
    },
    { source: PRNG_SOURCE, seed: SEED }
  );
  await page.clock.install({ time: FROZEN_TIME });
}

/** Wait for fonts and on-screen images, then freeze the clock. */
async function freeze(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => (document).fonts.ready.then(() => undefined));
  await page.waitForFunction(() =>
    Array.from(document.images)
      .filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
      })
      .every((img) => img.complete && img.naturalWidth > 0)
  );
  await page.clock.pauseAt(new Date(FROZEN_TIME.getTime() + 10 * 60_000));
  await page.clock.runFor(2_000);
}

/** Advance the frozen clock deterministically (interaction states). */
function advance(page, ms) {
  return page.clock.runFor(ms);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Screenshot with a generous timeout and one retry.
 *
 * After gallery navigation (disc activation, flips, Barba transitions) the
 * software-rendered (SwiftShader) WebGL surface can take tens of seconds to
 * rasterize for capture, and async procedural-texture work continues in real
 * time even though the app clock is frozen. A short real-time settle plus a
 * long timeout makes captures reliable; the page state itself is frozen and
 * therefore deterministic.
 */
async function shot(page, outPath, realSettleMs = 0) {
  if (realSettleMs > 0) await sleep(realSettleMs);
  try {
    await page.screenshot({ path: outPath, animations: 'disabled', caret: 'hide', timeout: 120_000 });
  } catch (first) {
    await sleep(60_000);
    try {
      await page.screenshot({ path: outPath, animations: 'disabled', caret: 'hide', timeout: 180_000 });
    } catch (second) {
      // Last resort: raw CDP view-window raster (fromSurface:false). Some
      // post-navigation WebGL states never deliver a compositor surface to the
      // normal screenshot pipeline in this SwiftShader environment; the view
      // raster still completes. Documented in VISUAL_PARITY_AUDIT.md.
      const client = await page.context().newCDPSession(page);
      const result = await Promise.race([
        client.send('Page.captureScreenshot', { format: 'png', fromSurface: false }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('cdp-screenshot-timeout-300s')), 300_000)),
      ]);
      fs.writeFileSync(outPath, Buffer.from(result.data, 'base64'));
    }
  }
}

/**
 * waitForAppReady with one retry — SwiftShader gallery init can exceed the
 * 60 s fixture timeout when many pages load sequentially.
 */
async function waitReady(page, options) {
  try {
    await waitForAppReady(page, options);
  } catch (first) {
    await waitForAppReady(page, options);
  }
}

/* ------------------------------------------------------------------ */
/* Metrics extraction (facts, not opinions)                            */
/* ------------------------------------------------------------------ */
async function evaluateMetrics(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = {
      viewportWidth: doc.clientWidth,
      documentScrollWidth: doc.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
    };
    overflow.horizontalScroll = Math.max(0, overflow.documentScrollWidth - overflow.viewportWidth);

    const brokenImages = Array.from(document.images)
      .filter((img) => img.currentSrc || img.getAttribute('src'))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src'));

    const h1 = document.querySelector('h1');
    const bodyStyle = getComputedStyle(document.body);
    const h1Style = h1 ? getComputedStyle(h1) : null;
    const typography = {
      bodyFontFamily: bodyStyle.fontFamily,
      bodyFontSize: bodyStyle.fontSize,
      bodyColor: bodyStyle.color,
      bodyBackground: bodyStyle.backgroundColor,
      h1FontFamily: h1Style?.fontFamily ?? null,
      h1FontSize: h1Style?.fontSize ?? null,
      h1LineHeight: h1Style?.lineHeight ?? null,
      h1FontWeight: h1Style?.fontWeight ?? null,
      h1LetterSpacing: h1Style?.letterSpacing ?? null,
      h1Color: h1Style?.color ?? null,
      h1Text: (h1?.textContent ?? '').trim().slice(0, 120),
    };

    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    };
    const gallery = document.querySelector('[data-disc-gallery]');
    const boxes = {
      nav: box('nav'),
      discGallery: box('[data-disc-gallery]'),
      discCanvas: box('[data-disc-canvas]'),
      h1: box('h1'),
      productionHero: box('[data-production-hero]'),
      trailerSection: box('section.trailer'),
      productionDesc: box('#production_desc'),
      scrollNext: box('[data-scroll-next]'),
    };

    return {
      url: location.pathname,
      overflow,
      brokenImages,
      typography,
      boxes,
      galleryState: gallery
        ? {
            activeFilmIndex: gallery.getAttribute('data-active-film-index'),
            ready: gallery.getAttribute('data-disc-ready'),
            preloading: gallery.hasAttribute('data-disc-preloading'),
            flight: gallery.hasAttribute('data-disc-flight'),
          }
        : null,
      menuStatus: document.querySelector('nav')?.getAttribute('data-menu-status') ?? null,
    };
  });
}

async function evaluateEscapes(page) {
  const [escapees, clipped] = await Promise.all([
    elementsEscapingViewport(page, 'h1, h2, h3, p, a, button, img, li, section, header, nav, [class*="heading"]'),
    horizontallyClippedText(page, 'h1, h2, h3, p, a, button, span, li'),
  ]);
  return { escapees, clipped };
}

/* ------------------------------------------------------------------ */
/* Content records (local side of the content-parity comparison)       */
/* ------------------------------------------------------------------ */
async function evaluateContentRecord(page, route) {
  return page.evaluate((route) => {
    const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
    const texts = (sel) => Array.from(document.querySelectorAll(sel)).map((el) => clean(el.textContent));
    if (route.startsWith('/production/')) {
      return {
        route,
        title: clean(document.querySelector('[data-production-hero] h1')?.textContent),
        trailerQuote: clean(document.querySelector('[data-trailer-quote-text]')?.textContent),
        heroText: clean(document.querySelector('[data-production-hero]')?.innerText).slice(0, 4000),
        descText: clean(document.querySelector('#production_desc')?.innerText).slice(0, 8000),
        upNextTitle: clean(document.querySelector('[data-scroll-next-title]')?.textContent),
        filmFieldValues: Array.from(document.querySelectorAll('[data-film-field]')).map((el) => ({
          field: el.getAttribute('data-film-field'),
          value: clean(el.textContent).slice(0, 600),
        })),
      };
    }
    return {
      route,
      leadTitle: clean(document.querySelector('[data-film-item][data-film-status="active"] [data-film-field="title"]')?.textContent),
      heroHeading: clean(document.querySelector('h1')?.textContent),
      filmItems: Array.from(document.querySelectorAll('[data-film-item]')).map((el) => {
        const field = (name) =>
          clean(el.querySelector(`[data-film-field="${name}"]`)?.textContent);
        return {
          title: field('title'),
          year: field('year'),
          primaryCredit: field('primary-credit'),
          starring: field('starring'),
        };
      }),
      navLabels: texts('.nav-link__label'),
    };
  }, route);
}

/* ------------------------------------------------------------------ */
/* Capture plan                                                        */
/* ------------------------------------------------------------------ */
const MATRIX_VIEWPORTS = VIEWPORTS; // exactly the 10 required viewports
const EXTRA_DESKTOP = { name: 'desktop-1600x900', width: 1600, height: 900, kind: 'desktop' };
const VP_1440 = MATRIX_VIEWPORTS.find((v) => v.name === 'desktop-1440x900');
const VP_1280 = MATRIX_VIEWPORTS.find((v) => v.name === 'desktop-1280x900');
const VP_1920 = MATRIX_VIEWPORTS.find((v) => v.name === 'desktop-1920x1080');
const VP_390 = MATRIX_VIEWPORTS.find((v) => v.name === 'mobile-390x844');
const VP_768 = MATRIX_VIEWPORTS.find((v) => v.name === 'tablet-768x1024');

function routeName(route) {
  if (route === '/') return 'home';
  if (route === '/television') return 'television';
  return `production__${route.split('/').pop()}`;
}

function contextOptions(viewport) {
  return {
    baseURL: BASE_URL,
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    hasTouch: viewport.kind !== 'desktop',
    isMobile: viewport.kind === 'mobile',
  };
}

async function main() {
  const args = process.argv.slice(2);
  const argVal = (name) => {
    const hit = args.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.split('=').slice(1).join('=').split(',') : null;
  };
  const onlyInteractions = argVal('only');
  const setFilter = argVal('sets');
  const routeFilter = argVal('routes');

  const wantSet = (id) => !setFilter || setFilter.includes(id);
  const wantRoute = (route) => !routeFilter || routeFilter.includes(route);

  const catalog = await loadCatalog();
  const routes = catalog.routes; // 26 paths: /, /television, /production/<slug>…
  const films = catalog.films;

  const info = ensureBundledChromium();
  const browser = await chromium.launch({
    executablePath: info.executablePath,
    args: BUNDLED_CHROMIUM_ARGS,
    env: bundledChromiumEnv(),
    headless: true,
  });

  const manifestPath = path.join(OUT, 'MANIFEST.json');
  const previous = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : null;
  const manifest = {
    generatedAt: new Date().toISOString(),
    originalReference: {
      url: 'https://a24.raviklaassens.com/',
      captureDate: new Date().toISOString().slice(0, 10),
      renderedCapture: 'unavailable-from-sandbox — see docs/parity-evidence/original-access/',
      contentCapture: 'fetch-proxy markdown snapshots — see content-parity/',
    },
    conditions: {
      browser: `@sparticuz/chromium (bundled, ${info.executablePath})`,
      webgl: 'SwiftShader software rendering',
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      seededMathRandom: `mulberry32(0x${SEED.toString(16)})`,
      frozenClock: FROZEN_TIME.toISOString(),
      thirdPartyRequests: 'aborted (hermetic)',
      screenshot: 'viewport-sized PNG, animations disabled, caret hidden',
      server: `${BASE_URL} (production build served by server.mjs)`,
    },
    counts: { screenshots: 0, metricSets: 0, contentRecords: 0 },
    files: [],
    interactions: [],
    failures: [],
  };
  if (previous) {
    manifest.files = [...(previous.files ?? [])];
    manifest.interactions = [...(previous.interactions ?? [])];
    manifest.counts.screenshots = 0;
    manifest.counts.metricSets = 0;
    manifest.counts.contentRecords = 0;
  }

  const shots = [];
  const addShot = (file, route, viewportName, note) => {
    shots.push({ file, route, viewport: viewportName, note: note ?? null });
    manifest.files.push(file);
    manifest.counts.screenshots += 1;
  };

  /* ---- plan: Set A/B/C/D static captures ---- */
  const plan = []; // {viewport, route, out, setName}
  const seen = new Set();
  const push = (viewport, route, file) => {
    const key = `${viewport.name}__${routeName(route)}`;
    if (seen.has(key)) return;
    seen.add(key);
    plan.push({ viewport, route, file });
  };

  if (!onlyInteractions) {
    if (wantSet('A')) {
      for (const route of routes) if (wantRoute(route)) push(VP_1440, route, `desktop/${VP_1440.name}__${routeName(route)}.png`);
    }
    if (wantSet('B')) {
      const keyPages = ['/', '/television', `/production/${films[2]?.slug ?? 'tony'}`, '/production/hazbin-hotel'];
      for (const viewport of [VP_1280, EXTRA_DESKTOP, VP_1920]) {
        for (const route of keyPages) if (wantRoute(route)) push(viewport, route, `desktop/${viewport.name}__${routeName(route)}.png`);
      }
    }
    if (wantSet('C')) {
      const matrix = MATRIX_VIEWPORTS.filter((v) => ![VP_1440, VP_1280, VP_1920].includes(v));
      const keyPages = ['/', '/television', `/production/${films[2]?.slug ?? 'tony'}`, '/production/hazbin-hotel'];
      for (const viewport of matrix) {
        for (const route of keyPages) if (wantRoute(route)) push(viewport, route, `responsive/${viewport.name}__${routeName(route)}.png`);
      }
    }
    if (wantSet('D')) {
      const keyPages = new Set(['/', '/television', `/production/${films[2]?.slug ?? 'tony'}`, '/production/hazbin-hotel']);
      for (const route of routes) {
        if (keyPages.has(route) || !wantRoute(route)) continue;
        push(VP_390, route, `responsive/${VP_390.name}__${routeName(route)}.png`);
        push(VP_768, route, `responsive/${VP_768.name}__${routeName(route)}.png`);
      }
    }
  }

  const metricsStore = new Map(); // viewportName -> { route -> metrics }
  const contentRecords = [];
  const failures = [];

  /* ---- capture one static state ---- */
  async function captureState(context, { viewport, route, file }) {
    const page = await context.newPage();
    try {
      await page.route(
        (url) => /^https?:$/.test(url.protocol) && !url.href.startsWith(BASE_URL),
        (r) => r.abort('internetdisconnected')
      );
      await prepare(page);
      const response = await page.goto(route, { waitUntil: 'load', timeout: 60_000 });
      await waitReady(page, { gallery: !route.startsWith('/production/') });
      if (route.startsWith('/production/')) {
        await page
          .locator('section[data-production-hero] h1')
          .waitFor({ state: 'visible', timeout: 30_000 });
      }
      await freeze(page);

      // facts before the screenshot (screenshot is the frozen visual state)
      const metrics = await evaluateMetrics(page);
      const escapes = await evaluateEscapes(page);
      const status = response?.status() ?? 0;
      const record = {
        ...metrics,
        status,
        escapes: escapes.escapees,
        clippedText: escapes.clipped,
      };
      if (!metricsStore.has(viewport.name)) metricsStore.set(viewport.name, {});
      metricsStore.get(viewport.name)[route] = record;

      if (viewport.name === VP_1440.name) {
        contentRecords.push(await evaluateContentRecord(page, route));
        manifest.counts.contentRecords += 1;
      }

      const outPath = path.join(OUT, file);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      await shot(page, outPath);
      addShot(file, route, viewport.name);
      process.stdout.write(`[capture] ${viewport.name} ${route} -> ${file}\n`);
    } catch (error) {
      failures.push({ file, route, viewport: viewport.name, error: String(error).slice(0, 300) });
      process.stdout.write(`[FAIL] ${viewport.name} ${route}: ${String(error).slice(0, 200)}\n`);
    } finally {
      await page.close();
    }
  }

  // A fresh context per capture: a reused context retains SwiftShader/WebGL
  // resources from the previous page and the next gallery build can stall for
  // minutes. Playwright's own suite opens one context per test; mirror that.
  for (const item of plan) {
    const context = await browser.newContext(contextOptions(item.viewport));
    await captureState(context, item);
    await context.close();
  }

  /* ---- interaction states ---- */
  const interactionPlan = [
    {
      name: 'gallery-arrow-select-second-film',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      realSettleMs: 45_000,
      async run(page) {
        await page.keyboard.press('ArrowRight');
        await advance(page, 8_000);
        const title = await page
          .locator('[data-film-item][data-film-status="active"] [data-film-field="title"]')
          .first()
          .textContent();
        return { leadTitle: (title ?? '').trim() };
      },
    },
    {
      name: 'gallery-disc-flip-mid',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      realSettleMs: 45_000,
      async run(page) {
        await page.keyboard.press('Space');
        await advance(page, 500);
        return {};
      },
    },
    {
      name: 'gallery-disc-flip-settled',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      realSettleMs: 90_000,
      async run(page) {
        await page.keyboard.press('Space');
        await advance(page, 6_000);
        return {};
      },
    },
    {
      name: 'nav-index-open',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      // Capture-state equivalence: visual.spec.ts focuses the Index toggle
      // BEFORE freeze(), while the generic interaction loop below freezes
      // first. Opening after the freeze advanced only 300 ms of a 620 ms
      // transition, leaving the scrollbar thumb at its 20% minimum clamp and
      // producing the 267 px baseline delta investigated in Phase 6. Run the
      // focus/open step before the freeze so this state is captured under the
      // same conditions as the approved baseline.
      async beforeFreeze(page) {
        await page.locator('[data-dropdown-toggle]').focus();
        await page.waitForFunction(
          () => document.querySelector('[data-nav-dropdown]')?.getAttribute('data-nav-dropdown') === 'open'
        );
        await page.locator('.nav-dropdown__link').first().waitFor({ state: 'visible' });
      },
      async run(page) {
        const state = await page
          .locator('[data-nav-dropdown]')
          .getAttribute('data-nav-dropdown');
        return { dropdownState: state };
      },
    },
    {
      name: 'nav-index-select-jump',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      realSettleMs: 45_000,
      async run(page) {
        await page.evaluate(() => {
          const links = document.querySelectorAll('.nav-dropdown__link');
          (links[3])?.click();
        });
        await advance(page, 3200);
        const title = await page
          .locator('[data-film-item][data-film-status="active"] [data-film-field="title"]')
          .first()
          .textContent();
        return { leadTitle: (title ?? '').trim() };
      },
    },
    {
      name: 'nav-menu-closed-mobile',
      viewport: VP_390,
      route: '/',
      gallery: true,
      async run(page) {
        await page.evaluate(() => (document.querySelector('[data-menu-button]'))?.click());
        await advance(page, 400);
        const status = await page.locator('nav').getAttribute('data-menu-status');
        return { menuStatus: status };
      },
    },
    {
      name: 'transition-detail-open-mid',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      realSettleMs: 45_000,
      async run(page) {
        await page.keyboard.press('Enter');
        await advance(page, 700);
        return {};
      },
    },
    {
      name: 'transition-detail-open-done',
      viewport: VP_1440,
      route: '/',
      gallery: true,
      realSettleMs: 45_000,
      async run(page) {
        await page.keyboard.press('Enter');
        for (let i = 0; i < 12; i += 1) {
          await advance(page, 1500);
          const ok = await page.evaluate(
            () => !!document.querySelector('section[data-production-hero] h1')
          );
          if (ok) break;
        }
        const title = await page
          .locator('section[data-production-hero] h1')
          .first()
          .textContent();
        return { heroTitle: (title ?? '').trim() };
      },
    },
    {
      name: 'production-trailer-poster-region',
      viewport: VP_1440,
      route: `/production/${films[2]?.slug ?? 'tony'}`,
      gallery: false,
      async run(page) {
        await page.evaluate(() => (document.querySelector('section.trailer'))?.scrollIntoView({ block: 'center' }));
        await advance(page, 800);
        return {};
      },
    },
    {
      name: 'production-credits-metadata',
      viewport: VP_1440,
      route: `/production/${films[2]?.slug ?? 'tony'}`,
      gallery: false,
      async run(page) {
        await page.evaluate(() => (document.querySelector('#production_desc'))?.scrollIntoView({ block: 'start' }));
        await advance(page, 800);
        return {};
      },
    },
    {
      name: 'production-up-next',
      viewport: VP_1440,
      route: `/production/${films[2]?.slug ?? 'tony'}`,
      gallery: false,
      async run(page) {
        await page.evaluate(() => (document.querySelector('[data-scroll-next]'))?.scrollIntoView({ block: 'center' }));
        await advance(page, 1500);
        return {};
      },
    },
    {
      name: 'trailer-lightbox-open-offline',
      viewport: VP_1440,
      route: `/production/${films[2]?.slug ?? 'tony'}`,
      gallery: false,
      async run(page) {
        await page.evaluate(() => (document.querySelector('[data-trailer-src]'))?.scrollIntoView({ block: 'center' }));
        await advance(page, 400);
        await page.evaluate(() => document.querySelector('[data-trailer-src]')?.click());
        await advance(page, 1500);
        // The offline notice appears when the (aborted) embed request fails —
        // real-time, so wait for it like visual.spec.ts does before capture.
        await page
          .locator('.trailer-lightbox__offline-notice')
          .waitFor({ state: 'visible', timeout: 30_000 })
          .catch(() => undefined);
        const status = await page
          .locator('[data-trailer-lightbox]')
          .getAttribute('data-trailer-status');
        const offline = await page
          .locator('.trailer-lightbox__offline-notice')
          .count()
          .then((n) => n > 0);
        return { trailerStatus: status, offlineNotice: offline };
      },
    },
    {
      name: 'trailer-lightbox-controls',
      viewport: VP_1440,
      route: `/production/${films[2]?.slug ?? 'tony'}`,
      gallery: false,
      async run(page) {
        await page.evaluate(() => (document.querySelector('[data-trailer-src]'))?.scrollIntoView({ block: 'center' }));
        await advance(page, 400);
        await page.evaluate(() => (document.querySelector('[data-trailer-src]'))?.click());
        await advance(page, 1200);
        await page.evaluate(() => (document.querySelector('[data-trailer-control="playpause"]'))?.click());
        await advance(page, 600);
        const paused = await page
          .locator('[data-trailer-lightbox]')
          .getAttribute('data-trailer-status');
        return { trailerStatus: paused };
      },
    },
    {
      name: 'not-found-shelf-seeded',
      viewport: VP_1440,
      route: '/definitely-not-a-route',
      gallery: false,
      realSettleMs: 20_000,
      async run(page, ctx) {
        const roster = [...catalog.films, ...catalog.television];
        // Same prediction the visual suite asserts: a fresh generator with SEED
        // restarted at the roll start (see the setAttribute patch in prepare()).
        const predicted = roster[Math.floor(createPrngFactory(SEED)() * roster.length)];
        const shelf = page.locator('[data-scroll-next]');
        for (let i = 0; i < 40; i += 1) {
          await advance(page, 300);
          const pick = await shelf.getAttribute('data-scroll-next-pick');
          const rolling = await shelf.getAttribute('data-scroll-next-rolling');
          if (pick && rolling === null) {
            return { predictedPick: predicted.title, actualPick: pick };
          }
        }
        return { predictedPick: predicted.title, actualPick: '(timeout)' };
      },
    },
  ];

  if (!setFilter || wantSet('E')) {
    for (const spec of interactionPlan) {
      if (onlyInteractions && !onlyInteractions.includes(spec.name)) continue;
      const context = await browser.newContext(contextOptions(spec.viewport));
      const page = await context.newPage();
      process.stdout.write(`[start] ${spec.name}\n`);
      try {
        await page.route(
          (url) => /^https?:$/.test(url.protocol) && !url.href.startsWith(BASE_URL),
          (r) => r.abort('internetdisconnected')
        );
        await prepare(page);
        await page.goto(spec.route, { waitUntil: 'load', timeout: 60_000 });
        await waitReady(page, { gallery: spec.gallery });
        process.stdout.write(`[ready] ${spec.name}\n`);
        if (spec.beforeFreeze) await spec.beforeFreeze(page);
        await freeze(page); // settled + clock paused
        const note = await spec.run(page);
        process.stdout.write(`[ran] ${spec.name} ${JSON.stringify(note)}\n`);
        const file = `interactions/${spec.name}.png`;
        const outPath = path.join(OUT, file);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        await shot(page, outPath, spec.realSettleMs ?? 0);
        addShot(file, spec.route, spec.viewport.name, JSON.stringify(note));
        manifest.interactions.push({ name: spec.name, route: spec.route, viewport: spec.viewport.name, ...note });
        process.stdout.write(`[interaction] ${spec.name} ${JSON.stringify(note)}\n`);
      } catch (error) {
        failures.push({ file: `interactions/${spec.name}.png`, route: spec.route, viewport: spec.viewport.name, error: String(error).slice(0, 300) });
        process.stdout.write(`[FAIL] ${spec.name}: ${String(error).slice(0, 200)}\n`);
      } finally {
        await page.close();
        await context.close();
      }
    }
  }

  /* ---- persist metrics + content records + manifest ---- */
  fs.mkdirSync(path.join(OUT, 'metrics'), { recursive: true });
  const rollup = { generatedAt: manifest.generatedAt, viewports: {}, problems: [] };
  for (const [vpName, perRoute] of metricsStore) {
    fs.writeFileSync(
      path.join(OUT, 'metrics', `${vpName}.json`),
      JSON.stringify({ generatedAt: manifest.generatedAt, viewport: vpName, routes: perRoute }, null, 1)
    );
    manifest.counts.metricSets += Object.keys(perRoute).length;
    for (const [route, rec] of Object.entries(perRoute)) {
      rollup.viewports[vpName] = rollup.viewports[vpName] ?? {};
      rollup.viewports[vpName][route] = {
        horizontalScroll: rec.overflow.horizontalScroll,
        escapees: rec.escapes.length,
        clippedText: rec.clippedText.length,
        brokenImages: rec.brokenImages.length,
        status: rec.status,
      };
      if (
        rec.overflow.horizontalScroll > 0 ||
        rec.escapes.length > 0 ||
        rec.clippedText.length > 0 ||
        rec.brokenImages.length > 0 ||
        rec.status !== 200
      ) {
        rollup.problems.push({
          viewport: vpName,
          route,
          horizontalScroll: rec.overflow.horizontalScroll,
          escapees: rec.escapes.slice(0, 5),
          clippedText: rec.clippedText.slice(0, 5),
          brokenImages: rec.brokenImages.slice(0, 5),
          status: rec.status,
        });
      }
    }
  }
  fs.writeFileSync(path.join(OUT, 'metrics', 'summary.json'), JSON.stringify(rollup, null, 1));

  fs.mkdirSync(path.join(OUT, 'content-parity'), { recursive: true });
  fs.writeFileSync(
    path.join(OUT, 'content-parity', 'local-records.json'),
    JSON.stringify({ generatedAt: manifest.generatedAt, server: BASE_URL, records: contentRecords }, null, 1)
  );

  const okFiles = new Set(manifest.files);
  manifest.interactions = manifest.interactions.filter((i) =>
    okFiles.has(`interactions/${i.name}.png`)
  );
  manifest.failures = failures;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  process.stdout.write(
    `\n[done] screenshots=${manifest.counts.screenshots} metricSets=${manifest.counts.metricSets} ` +
      `contentRecords=${manifest.counts.contentRecords} failures=${failures.length}\n`
  );

  await closeCatalog();
  await browser.close();
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
