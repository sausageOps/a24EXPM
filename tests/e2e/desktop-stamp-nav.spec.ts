import { test, expect, gotoRoute } from './support/fixtures';

test('desktop stamp dock stays centered and expands with the Index', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoRoute(page, '/');
  const nav = page.locator('.nav');
  const bg = page.locator('.nav-bg');
  const toggle = page.locator('[data-dropdown-toggle]');

  await expect.poll(() => nav.evaluate((el) =>
    el.getAttribute('data-navigation-init') === 'true' &&
    !el.hasAttribute('data-nav-revealing') &&
    Boolean((el as HTMLElement).style.getPropertyValue('--nav-dock-width'))
  ), { timeout: 45_000 }).toBe(true);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const closed = await bg.boundingBox();
  expect(closed).not.toBeNull();
  expect(closed!.y).toBeGreaterThan(0);
  expect(Math.abs(closed!.x + closed!.width / 2 - 720)).toBeLessThan(1);
  const logo = await page.locator('.nav-logo').boundingBox();
  const index = await toggle.boundingBox();
  expect(logo!.x).toBeGreaterThanOrEqual(closed!.x);
  expect(index!.x + index!.width).toBeLessThanOrEqual(closed!.x + closed!.width);
  const mask = await bg.evaluate((el) => getComputedStyle(el).maskImage);
  expect(mask).toContain('radial-gradient');

  await toggle.focus();
  await page.keyboard.press('ArrowDown');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(async () => (await bg.boundingBox())!.height, { timeout: 15_000 })
    .toBeGreaterThan(closed!.height * 2);
  const open = (await bg.boundingBox())!;
  expect(Math.abs(open.x + open.width / 2 - 720)).toBeLessThan(1);
  expect(Math.abs(open.y - closed!.y)).toBeLessThan(1);
  expect(await bg.evaluate((el) => getComputedStyle(el).maskImage)).toBe(mask);

  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => (await bg.boundingBox())!.height, { timeout: 15_000 })
    .toBeLessThan(closed!.height + 1);
});
