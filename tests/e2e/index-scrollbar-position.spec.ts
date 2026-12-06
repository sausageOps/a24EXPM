import { test, expect, gotoRoute } from './support/fixtures';

for (const viewport of [
  { width: 320, height: 720 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
]) {
  test(`Index scrollbar clears the stamp and menu content at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await gotoRoute(page, '/');
    const toggle = page.locator('[data-dropdown-toggle]');
    await toggle.focus();
    await page.keyboard.press('ArrowDown');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const bg = page.locator('.nav-bg');
    const track = page.locator('.nav-dropdown__scrollbar');
    const item = page.locator('.nav-dropdown__link').first();
    await expect.poll(async () => (await bg.boundingBox())!.height, { timeout: 30_000 }).toBeGreaterThan(150);
    await expect.poll(async () => {
      const [surface, scrollbar, link] = await Promise.all([bg.boundingBox(), track.boundingBox(), item.boundingBox()]);
      if (!surface || !scrollbar || !link) return false;
      const edgeGap = scrollbar.x - surface.x;
      const contentGap = link.x - scrollbar.x - scrollbar.width;
      return edgeGap >= 6 && contentGap > 0 && Math.abs(edgeGap - contentGap) < 1;
    }, { timeout: 15_000 }).toBe(true);
    const before = await page.locator('.nav-dropdown__scrollbar-progress').evaluate((el) => getComputedStyle(el).transform);
    await page.locator('.nav-dropdown__content').evaluate((el) => { el.scrollTop = 80; el.dispatchEvent(new Event('scroll')); });
    await expect.poll(() => page.locator('.nav-dropdown__scrollbar-progress').evaluate((el) => getComputedStyle(el).transform), { timeout: 15_000 }).not.toBe(before);
  });
}
