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
    const info = page.locator('.experience_info');
    await expect(info).toHaveCSS('visibility', 'hidden');
    const navTop = await page.locator('.nav').evaluate((nav) => nav.getBoundingClientRect().top);
    expect(navTop).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/review-text-restored-${viewport.width}x${viewport.height}.png`, fullPage: false });
  }
});
