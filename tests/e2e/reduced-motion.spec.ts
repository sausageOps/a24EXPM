/**
 * Reduced-motion behaviour (`prefers-reduced-motion: reduce`).
 *
 * The site honours the preference in three places, all exercised here in a
 * real browser with the media feature emulated:
 *   1. index.html's head script never arms the intro preloader,
 *   2. the stylesheet collapses every CSS transition/animation to ~0,
 *   3. the runtime (gallery, page transitions, trailer lightbox) switches to
 *      immediate state changes.
 * The contract is "less motion, same functionality": every interaction must
 * still work and no content may be left in its hidden pre-animation state.
 * A control test with the default preference proves the checks discriminate.
 */
import type { Page } from '@playwright/test';
import { test, expect, gotoRoute, waitForSingleContainer } from './support/fixtures';

const PRODUCTION_ROUTE = '/production/tony';

/** Record, from before any page script runs, whether the preloader was ever armed. */
async function trackPreloader(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const state = { everSet: false };
    (window as unknown as { __preloadSeen: typeof state }).__preloadSeen = state;
    const check = () => {
      if (document.documentElement?.hasAttribute('data-preload')) state.everSet = true;
    };
    // Init scripts run before <html> exists, so observe the document itself.
    new MutationObserver(check).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ['data-preload'],
    });
  });
}

const preloaderWasArmed = (page: Page) =>
  page.evaluate(() => (window as unknown as { __preloadSeen: { everSet: boolean } }).__preloadSeen.everSet);

/** True when the element and all its ancestors are rendered and opaque. */
async function fullyShown(page: Page, selector: string): Promise<{ shown: boolean; reason: string }> {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return { shown: false, reason: 'not found' };
    for (let node: Element | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none') return { shown: false, reason: `display:none on ${node.tagName}` };
      if (style.visibility === 'hidden') return { shown: false, reason: `visibility:hidden on ${node.tagName}` };
      if (Number(style.opacity) < 0.99) {
        return { shown: false, reason: `opacity ${style.opacity} on ${node.tagName}.${node.className}` };
      }
    }
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return { shown: false, reason: 'zero size' };
    return { shown: true, reason: '' };
  }, selector);
}

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the preference is visible to the page and the runtime adopts it', async ({ page }) => {
    await gotoRoute(page, '/');
    const state = await page.evaluate(() => ({
      media: matchMedia('(prefers-reduced-motion: reduce)').matches,
      runtime: (window as unknown as { siteState?: { reducedMotion?: boolean } }).siteState?.reducedMotion,
    }));
    expect(state).toEqual({ media: true, runtime: true });
  });

  test('the intro preloader is never armed and the gallery is usable immediately', async ({
    page,
    runtimeErrors,
  }) => {
    await trackPreloader(page);
    await gotoRoute(page, '/');
    expect(await preloaderWasArmed(page), 'html[data-preload] must never be set').toBe(false);

    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('data-disc-ready', 'true');
    await expect(gallery).not.toHaveAttribute('data-disc-preloading', /.*/);
    await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);
    // Navigation is not hidden behind the skipped intro.
    await expect(page.locator('a.nav-logo')).toBeVisible();
    await expect(page.locator('[data-dropdown-toggle]')).toBeVisible();
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('CSS transitions and animations are collapsed by the stylesheet', async ({ page }) => {
    await gotoRoute(page, '/');
    const durations = await page.evaluate(() => {
      const toMs = (value: string) =>
        Math.max(
          ...value.split(',').map((part) => {
            const text = part.trim();
            return text.endsWith('ms') ? parseFloat(text) : parseFloat(text) * 1000;
          })
        );
      const elements = Array.from(document.querySelectorAll('body, body *')).slice(0, 4000);
      let maxTransition = 0;
      let maxAnimation = 0;
      let infinite = 0;
      for (const el of elements) {
        for (const pseudo of [null, '::before', '::after']) {
          const style = getComputedStyle(el, pseudo);
          maxTransition = Math.max(maxTransition, toMs(style.transitionDuration));
          if (style.animationName !== 'none') {
            maxAnimation = Math.max(maxAnimation, toMs(style.animationDuration));
            if (style.animationIterationCount.includes('infinite')) infinite += 1;
          }
        }
      }
      return {
        inspected: elements.length,
        maxTransition,
        maxAnimation,
        infinite,
        scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      };
    });
    expect(durations.inspected).toBeGreaterThan(50);
    expect(durations.maxTransition, 'longest CSS transition (ms)').toBeLessThanOrEqual(0.011);
    expect(durations.maxAnimation, 'longest CSS animation (ms)').toBeLessThanOrEqual(0.011);
    expect(durations.infinite, 'no endlessly looping CSS animation').toBe(0);
    expect(durations.scrollBehavior).toBe('auto');
  });

  test('gallery keyboard navigation still works and settles at once', async ({ page, catalog }) => {
    await gotoRoute(page, '/');
    const gallery = page.locator('[data-disc-gallery]');
    await gallery.focus();

    await page.keyboard.press('ArrowRight');
    await expect(gallery).toHaveAttribute('data-active-film-index', '1');
    await expect(
      page.locator('[data-disc-gallery] p[aria-live="polite"][aria-atomic="true"]')
    ).toHaveText(`${catalog.films[1].title}, 2 of ${catalog.films.length}`);

    await page.keyboard.press('End');
    await expect(gallery).toHaveAttribute('data-active-film-index', String(catalog.films.length - 1));
    await page.keyboard.press('Home');
    await expect(gallery).toHaveAttribute('data-active-film-index', '0');
    // Exactly one item is active: nothing is stranded mid-transition.
    await expect(page.locator('[data-film-item][data-film-status="active"]')).toHaveCount(1);
  });

  test('page transitions still navigate and leave a single page', async ({ page, runtimeErrors }) => {
    await gotoRoute(page, '/');
    await page.locator('a.nav-link[href="/television"]').click();
    await expect(page).toHaveURL(/\/television$/);
    await waitForSingleContainer(page);
    await expect(page.locator('main')).toHaveAttribute('data-barba-namespace', 'television');
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');
    await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('production content is fully shown, not left in a pre-animation state', async ({
    page,
    catalog,
  }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    const production = catalog.bySlug('tony');
    await expect(page.locator('section[data-production-hero] h1')).toHaveText(production.title);
    for (const selector of [
      'section[data-production-hero] h1',
      '.production__credits',
      '.production__cta a',
      '[data-trailer-src]',
    ]) {
      expect(await fullyShown(page, selector), selector).toEqual({ shown: true, reason: '' });
    }
    const synopsis = page.locator('.description__synopsis p').first();
    await synopsis.scrollIntoViewIfNeeded();
    await expect(synopsis).toBeVisible();
    await expect
      .poll(() => fullyShown(page, '.description__synopsis p'), {
        message: 'synopsis must be revealed without a scroll animation',
      })
      .toEqual({ shown: true, reason: '' });
  });

  test('the trailer lightbox opens and closes without animation dependencies', async ({ page }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const lightbox = page.locator('[data-trailer-lightbox]');
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'open');
    await expect(lightbox).toHaveAttribute('aria-modal', 'true');
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await expect(page.locator('[data-trailer-close]')).toBeVisible();
    // The lightbox must be focusable at the moment the runtime calls focus():
    // reduced motion used to leave `visibility` in a one-frame transition, so
    // the call landed on <body> even though the dialog was visibly open.
    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-trailer-lightbox]')))
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
    await expect(page.locator('html')).not.toHaveAttribute('data-trailer-open', 'true');
    await expect(page.locator('[data-trailer-lightbox]')).toHaveCount(1);
    // It can be opened again: the immediate (non-animated) close left no stale state.
    await trigger.click();
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'open');
  });
});

test.describe('reduced motion — control (default preference)', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('without the preference the intro preloader IS armed', async ({ page }) => {
    await trackPreloader(page);
    await gotoRoute(page, '/');
    const state = await page.evaluate(() => ({
      media: matchMedia('(prefers-reduced-motion: reduce)').matches,
      runtime: (window as unknown as { siteState?: { reducedMotion?: boolean } }).siteState?.reducedMotion,
    }));
    expect(state).toEqual({ media: false, runtime: false });
    expect(await preloaderWasArmed(page)).toBe(true);
    // …and it has been released again by the time the app reports ready.
    await expect(page.locator('html')).not.toHaveAttribute('data-preload', /.*/);
  });
});
