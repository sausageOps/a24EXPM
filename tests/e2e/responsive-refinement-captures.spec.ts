import { test, expect, gotoRoute, waitForAppReady } from './support/fixtures';

const captures = [
  { width: 1440, height: 900 },
  { width: 820, height: 1180 },
] as const;

test('capture restored review typography at Web and Tablet sizes', async ({ page }) => {
  test.setTimeout(300_000);
  for (const viewport of captures) {
    await page.setViewportSize(viewport);
    await gotoRoute(page, '/');
    await waitForAppReady(page);
    await page.waitForFunction(() => {
      const nav = document.querySelector('.nav');
      return nav?.getAttribute('data-navigation-init') === 'true' && !nav.hasAttribute('data-nav-revealing');
    });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.experience_info')).toHaveCount(0);
    await expect(page.locator('[data-film-target="title"], [data-optional-gallery-field]')).toHaveCount(0);
    if (viewport.width <= 1024) {
      const navBox = await page.locator('.nav').boundingBox();
      expect(navBox).not.toBeNull();
      expect(navBox!.y).toBeGreaterThan(viewport.height * 0.8);
      expect(navBox!.y + navBox!.height).toBeLessThanOrEqual(viewport.height + 1);
    } else {
      await expect.poll(() => page.locator('.nav').evaluate((nav) => nav.getBoundingClientRect().top), {
        timeout: 45_000,
      }).toBeLessThanOrEqual(1);
    }
    await page.screenshot({ path: `test-results/review-text-restored-${viewport.width}x${viewport.height}.png`, fullPage: false });
  }
});
