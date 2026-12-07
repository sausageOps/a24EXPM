import { test, expect, gotoRoute, waitForAppReady } from './support/fixtures';

const MOBILE_SIZES = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
] as const;

test.describe('mobile uses the shared infinite disc ribbon composition', () => {
  test.use({ viewport: MOBILE_SIZES[0], isMobile: true, hasTouch: true });

  test('captures centered discs and preserves the compact bottom dock at phone sizes', async ({ page }) => {
    test.setTimeout(300_000);
    const runtimeErrors: string[] = [];
    page.on('pageerror', (error) => runtimeErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') runtimeErrors.push(message.text());
    });
    for (const size of MOBILE_SIZES) {
      await page.setViewportSize(size);
      await gotoRoute(page, '/');
      await waitForAppReady(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(900);
      await expect(page.locator('.experience_info')).toHaveCount(0);
      await expect(page.locator('[data-film-target="title"], [data-optional-gallery-field]')).toHaveCount(0);
      await expect(page.locator('.testimonial_wrap')).toHaveCSS('display', 'flex');
      const layout = await page.evaluate(() => {
        const gallery = document.querySelector('[data-disc-gallery]') as HTMLElement & {
          discGalleryDebug: { state: () => { logicalSlots: number[]; visibleDiscs: number; poolSize: number } };
        };
        const rect = (selector: string) => {
          const node = document.querySelector(selector);
          if (!node) return null;
          const box = node.getBoundingClientRect();
          return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
        };
        return {
          width: innerWidth,
          height: innerHeight,
          scrollWidth: document.documentElement.scrollWidth,
          nav: rect('.nav'),
          dock: rect('.nav-bg'),
          canvas: rect('[data-disc-canvas] canvas'),
          state: gallery.discGalleryDebug.state(),
        };
      });
      expect(layout.width).toBe(size.width);
      expect(layout.scrollWidth).toBe(size.width);
      expect(layout.canvas?.width).toBe(size.width);
      expect(layout.canvas?.height).toBe(size.height);
      expect(layout.nav?.top).toBeGreaterThan(size.height * 0.8);
      expect(layout.dock?.bottom).toBeLessThanOrEqual(size.height);
      await expect(page.locator('.nav-link', { hasText: 'Films' }).first()).toBeVisible();
      await expect(page.locator('.nav-link', { hasText: 'Television' }).first()).toBeVisible();
      expect(layout.state.logicalSlots).toContain(-1);
      expect(layout.state.logicalSlots).toContain(1);
      expect(layout.state.visibleDiscs).toBeLessThanOrEqual(layout.state.poolSize);
      await page.screenshot({ path: `test-results/mobile-ribbon-${size.width}x${size.height}.png` });
    }
    expect(runtimeErrors).toEqual([]);
  });
});

test.describe('desktop and tablet viewport regression captures', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('captures the existing Web and Tablet layouts at regression sizes', async ({ page, runtimeErrors }) => {
    test.setTimeout(180_000);
    const viewports = [
      { width: 1440, height: 900, name: 'desktop' },
      { width: 820, height: 1180, name: 'tablet' },
    ];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await gotoRoute(page, '/');
      await waitForAppReady(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1200);
      const layout = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        canvas: document.querySelector('[data-disc-canvas] canvas')?.getBoundingClientRect().width ?? 0,
        mobile: matchMedia('(max-width: 767px)').matches,
      }));
      expect(layout.width).toBe(viewport.width);
      expect(layout.scrollWidth).toBe(viewport.width);
      expect(layout.canvas).toBeGreaterThan(viewport.width * 0.9);
      expect(layout.mobile).toBe(false);
      await page.screenshot({ path: `test-results/ribbon-regression-${viewport.name}-${viewport.width}x${viewport.height}.png` });
    }
    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.consoleErrors).toEqual([]);
  });
});
