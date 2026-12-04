import { test, expect, gotoRoute, waitForLeadTitle, waitForSingleContainer, activeGalleryIndex, waitForAppReady } from './support/fixtures';

const MOBILE_SIZES = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
];

async function waitForCompactDock(page: import('@playwright/test').Page): Promise<void> {
  await expect.poll(
    () => page.locator('.nav-bg').evaluate((element) => element.getBoundingClientRect().height),
    { timeout: 15_000, message: 'Index panel returns to the original compact pill height' }
  ).toBeLessThan(60);
}

test.describe('mobile infinite rail composition', () => {
  test.use({ viewport: MOBILE_SIZES[0], isMobile: true, hasTouch: true });

  test('Films and Television remain legible, centered and navigable across phone sizes', async ({ page, catalog, runtimeErrors }) => {
    test.setTimeout(600_000);
    await gotoRoute(page, '/');
    await waitForLeadTitle(page, catalog.films[0].title);
    await page.evaluate(() => document.fonts.ready);

    // The existing compact dock remains bottom-fixed and its navigation targets
    // stay isolated from the gallery's pointer/touch gesture handler.
    const toggle = page.locator('[data-dropdown-toggle]');
    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('data-disc-infinite', 'true');
    await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);
    const initial = await activeGalleryIndex(page);
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'false');
    await expect.poll(() => activeGalleryIndex(page)).toBe(initial);
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => activeGalleryIndex(page)).toBe(initial);
    // Wait for the compact pill's close animation to return to its original height.
    await waitForCompactDock(page);

    for (const size of MOBILE_SIZES) {
      await page.setViewportSize(size);
      await page.waitForTimeout(350);
      await waitForLeadTitle(page, catalog.films[0].title);
      const layout = await page.evaluate(() => {
        const box = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element) return null;
          const rect = element.getBoundingClientRect();
          return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
        };
        const nav = box('.nav');
        const canvas = box('[data-disc-canvas] canvas');
        const info = box('.experience_info');
        const reviewText = box('.testimonial_wrap .testimonial__text');
        const dock = box('.nav-center__list');
        return {
          width: innerWidth,
          height: innerHeight,
          scrollWidth: document.documentElement.scrollWidth,
          nav,
          canvas,
          info,
          reviewText,
          reviewDisplay: getComputedStyle(document.querySelector('.testimonial_wrap')!).display,
          dock,
          title: box('[data-film-target="title"]'),
          active: document.querySelector('[data-film-item][data-film-status="active"] [data-film-field="title"]')?.textContent?.trim(),
        };
      });
      expect(layout.width).toBe(size.width);
      expect(layout.scrollWidth).toBe(size.width);
      expect(layout.nav, 'original dock remains mounted').not.toBeNull();
      expect(layout.canvas, 'existing Three.js canvas fills the mobile viewport').not.toBeNull();
      expect(layout.canvas!.width).toBe(size.width);
      expect(layout.canvas!.height).toBe(size.height);
      expect(layout.dock, 'compact dock is fixed within the bottom safe region').not.toBeNull();
      expect(layout.dock!.bottom).toBeLessThanOrEqual(size.height);
      expect(layout.dock!.top).toBeGreaterThan(size.height - 100);
      expect(layout.info!.left).toBeGreaterThanOrEqual(0);
      expect(layout.info!.right).toBeLessThanOrEqual(size.width);
      expect(layout.title!.right).toBeLessThanOrEqual(size.width);
      expect(layout.reviewDisplay).toBe('none');
      expect(layout.active).toBe(catalog.films[0].title);
      await page.screenshot({ path: `test-results/mobile-films-${size.width}x${size.height}.png`, timeout: 120_000 });
    }

    // Verify the usual touch-driven rail path (including circular wrap in both
    // directions) leaves the unique production roster and renderer pool stable.
    const memoryBefore = await gallery.evaluate((element) => {
      const debug = (element as HTMLElement & { discGalleryDebug: { renderer: { info: { memory: { textures: number; geometries: number } } }; state: () => { poolSize: number } } }).discGalleryDebug;
      return { ...debug.renderer.info.memory, poolSize: debug.state().poolSize };
    });
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { prev: () => void } }).discGalleryNav.prev());
    await expect.poll(() => activeGalleryIndex(page)).toBe(catalog.films.length - 1);
    await waitForLeadTitle(page, catalog.films.at(-1)!.title);
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { next: () => void } }).discGalleryNav.next());
    await expect.poll(() => activeGalleryIndex(page)).toBe(0);
    await waitForLeadTitle(page, catalog.films[0].title);
    const memoryAfter = await gallery.evaluate((element) => {
      const debug = (element as HTMLElement & { discGalleryDebug: { renderer: { info: { memory: { textures: number; geometries: number } } }; state: () => { poolSize: number } } }).discGalleryDebug;
      return { ...debug.renderer.info.memory, poolSize: debug.state().poolSize };
    });
    expect(memoryAfter).toEqual(memoryBefore);
    expect(await page.locator('[data-film-item]').count()).toBe(12);

    // Barba navigation via the compact Television label; it must not be read as
    // a gallery drag and must activate the separate Television infinite rail.
    await page.locator('.nav .nav-link[href="/television"]').tap();
    await expect(page).toHaveURL(/\/television$/);
    await waitForSingleContainer(page);
    await waitForAppReady(page);
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-infinite', 'true');
    await expect.poll(() => activeGalleryIndex(page)).toBe(0);
    await waitForLeadTitle(page, catalog.television[0].title);

    for (const size of MOBILE_SIZES) {
      await page.setViewportSize(size);
      await page.waitForTimeout(350);
      await waitForLeadTitle(page, catalog.television[0].title);
      const indexToggle = page.locator('[data-dropdown-toggle]');
      await indexToggle.tap();
      await expect(indexToggle).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'false');
      await expect.poll(() => activeGalleryIndex(page)).toBe(0);
      await indexToggle.tap();
      await expect(indexToggle).toHaveAttribute('aria-expanded', 'false');
      await expect.poll(() => activeGalleryIndex(page)).toBe(0);
      await waitForCompactDock(page);
      const layout = await page.evaluate(() => {
        const get = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element) return null;
          const rect = element.getBoundingClientRect();
          return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
        };
        return {
          width: innerWidth,
          height: innerHeight,
          scrollWidth: document.documentElement.scrollWidth,
          nav: get('.nav'),
          canvas: get('[data-disc-canvas] canvas'),
          dock: get('.nav-center__list'),
          review: get('.testimonial_wrap .testimonial__text'),
          reviewDisplay: getComputedStyle(document.querySelector('.testimonial_wrap')!).display,
          active: document.querySelector('[data-film-item][data-film-status="active"] [data-film-field="title"]')?.textContent?.trim(),
        };
      });
      expect(layout.width).toBe(size.width);
      expect(layout.scrollWidth).toBe(size.width);
      expect(layout.canvas?.width).toBe(size.width);
      expect(layout.canvas?.height).toBe(size.height);
      expect(layout.nav).not.toBeNull();
      expect(layout.dock!.bottom).toBeLessThanOrEqual(size.height);
      expect(layout.reviewDisplay).toBe('none');
      expect(layout.active).toBe(catalog.television[0].title);
      await page.screenshot({ path: `test-results/mobile-television-${size.width}x${size.height}.png`, timeout: 120_000 });
    }
    expect(await page.locator('[data-film-item]').count()).toBe(12);
    const railState = await page.locator('[data-disc-gallery]').evaluate((element) => {
      const debug = (element as HTMLElement & { discGalleryDebug: { state: () => { logicalSlots: number[]; visibleDiscs: number; poolSize: number } } }).discGalleryDebug;
      return debug.state();
    });
    expect(railState.logicalSlots).toContain(-1);
    expect(railState.logicalSlots).toContain(1);
    expect(railState.visibleDiscs).toBe(railState.poolSize);
    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.consoleErrors).toEqual([]);
    expect(runtimeErrors.badResponses).toEqual([]);
  });
});
