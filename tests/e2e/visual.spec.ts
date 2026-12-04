/**
 * Visual regression tests (Playwright project "visual").
 *
 * Read docs/VISUAL_REGRESSION.md before changing anything here. In short:
 *   • Baselines live in tests/visual-baselines/ and are committed. A run never
 *     creates or updates them unless `npm run test:visual:update` is used.
 *   • Every source of non-determinism is pinned BEFORE the screenshot:
 *       – the clock is controlled and then frozen (no animation frame runs
 *         while the screenshot is taken),
 *       – `prefers-reduced-motion: reduce` is emulated, so pages are captured
 *         in their settled state instead of mid-animation,
 *       – Math.random is replaced by a seeded generator (the runtime uses it
 *         for procedural textures and for the 404 page's random pick),
 *       – third-party requests are blocked (the trailer shows its offline
 *         fallback instead of a live YouTube frame),
 *       – fonts and visible images are awaited,
 *       – the browser is the version-pinned bundled Chromium.
 *   • What is compared is the real application: no element is hidden, masked
 *     or restyled for the screenshot.
 */
import type { Page } from '@playwright/test';
import { test, expect, waitForAppReady } from './support/fixtures';

const FROZEN_TIME = new Date('2026-01-01T12:00:00Z');
const SEED = 0x0a24;

/** mulberry32 — tiny deterministic PRNG. Kept as source text so the page and
 *  the test (which predicts the 404 pick) use the identical implementation. */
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
const createPrng = new Function(`return ${PRNG_SOURCE};`)() as (seed: number) => () => number;

test.use({ reducedMotion: 'reduce' });

async function prepare(page: Page): Promise<void> {
  await page.addInitScript(
    ({ source, seed }) => {
      // eslint-disable-next-line no-new-func
      const create = new Function(`return ${source};`)() as (seed: number) => () => number;
      let next = create(seed);
      Math.random = () => next();
      // The 404 shelf marks the start of a roll with this attribute and picks
      // synchronously afterwards. Restarting the sequence here makes the pick
      // independent of how many random numbers earlier, timing-dependent code
      // (texture generation, asset loading order) happened to consume.
      const setAttribute = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function patched(name: string, value: string) {
        if (name === 'data-scroll-next-rolling') next = create(seed);
        return setAttribute.call(this, name, value);
      };
    },
    { source: PRNG_SOURCE, seed: SEED }
  );
  await page.clock.install({ time: FROZEN_TIME });
}

/** Wait for fonts and on-screen images, then stop time. */
async function freeze(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(() =>
    Array.from(document.images)
      .filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
      })
      .every((img) => img.complete && img.naturalWidth > 0)
  );
  // Jump well past every pending timer/tween, let the queue drain, then keep
  // the clock paused: nothing can repaint between the stability captures.
  await page.clock.pauseAt(new Date(FROZEN_TIME.getTime() + 10 * 60_000));
  await page.clock.runFor(2_000);
}

async function open(page: Page, route: string, options: { gallery: boolean }): Promise<void> {
  await prepare(page);
  await page.goto(route, { waitUntil: 'load' });
  await waitForAppReady(page, options);
}

const SHOT = { timeout: 90_000 } as const;

test.describe('visual — desktop 1440×900', () => {
  test('films gallery', async ({ page }) => {
    await open(page, '/', { gallery: true });
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-active-film-index', '0');
    await freeze(page);
    await expect(page).toHaveScreenshot('films-desktop.png', SHOT);
  });

  test('television gallery', async ({ page }) => {
    await open(page, '/television', { gallery: true });
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-active-film-index', '0');
    await freeze(page);
    await expect(page).toHaveScreenshot('television-desktop.png', SHOT);
  });

  test('films gallery with the Index dropdown open', async ({ page }) => {
    await open(page, '/', { gallery: true });
    // Keyboard focus on the Index button opens its list (same as hovering it).
    const toggle = page.locator('[data-dropdown-toggle]');
    await toggle.focus();
    await expect(page.locator('[data-nav-dropdown]')).toHaveAttribute('data-nav-dropdown', 'open');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-dropdown__link').first()).toBeVisible();
    await freeze(page);
    await expect(page).toHaveScreenshot('films-index-open-desktop.png', SHOT);
  });

  test('production page (top)', async ({ page, catalog }) => {
    await open(page, '/production/tony', { gallery: false });
    await expect(page.locator('section[data-production-hero] h1')).toHaveText(
      catalog.bySlug('tony').title
    );
    await freeze(page);
    await expect(page).toHaveScreenshot('production-desktop.png', SHOT);
  });

  test('production page with the trailer lightbox open (offline fallback)', async ({ page }) => {
    await open(page, '/production/tony', { gallery: false });
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute('data-trailer-status', 'open');
    await expect(page.locator('.trailer-lightbox__offline-notice')).toContainText(
      'EXTERNAL STREAM UNAVAILABLE OFFLINE'
    );
    await freeze(page);
    await expect(page).toHaveScreenshot('production-trailer-desktop.png', SHOT);
  });

  test('404 page with its (seeded) random pick', async ({ page, catalog }) => {
    await prepare(page);
    const response = await page.goto('/definitely-not-a-route', { waitUntil: 'load' });
    expect(response?.status()).toBe(404);

    // Guard: the seeded generator must produce the predicted pick. If this
    // fails the screenshot would show a different disc for a reason unrelated
    // to appearance, so stop here with a clear message instead of a pixel diff.
    const roster = [...catalog.films, ...catalog.television];
    const predicted = roster[Math.floor(createPrng(SEED)() * roster.length)];
    const shelf = page.locator('[data-scroll-next]');
    await expect(shelf).toHaveAttribute('data-scroll-next-pick', predicted.title, { timeout: 60_000 });
    await expect(shelf).not.toHaveAttribute('data-scroll-next-rolling', /.*/);
    await freeze(page);
    await expect(page).toHaveScreenshot('not-found-desktop.png', SHOT);
  });
});

test.describe('visual — mobile 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('films gallery', async ({ page }) => {
    await open(page, '/', { gallery: true });
    await freeze(page);
    await expect(page).toHaveScreenshot('films-mobile.png', SHOT);
  });

  test('production page (top)', async ({ page }) => {
    await open(page, '/production/tony', { gallery: false });
    await freeze(page);
    await expect(page).toHaveScreenshot('production-mobile.png', SHOT);
  });
});

test.describe('visual — tablet 820×1180', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test('films gallery', async ({ page }) => {
    await open(page, '/', { gallery: true });
    await freeze(page);
    await expect(page).toHaveScreenshot('films-tablet.png', SHOT);
  });
});
