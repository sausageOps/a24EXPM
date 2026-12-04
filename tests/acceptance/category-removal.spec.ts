import { test, expect } from '@playwright/test';

test('removed category and production routes return 404 without stale links', async ({ page }) => {
  const category = await page.goto('/shorts');
  expect(category?.status()).toBe(404);
  await expect(page.locator('nav a[href="/shorts"]')).toHaveCount(0);
  const detail = await page.goto('/production/fixture-short');
  expect(detail?.status()).toBe(404);
  const home = await page.goto('/');
  expect(home?.status()).toBe(200);
  await expect(page.locator('nav a[href="/shorts"]')).toHaveCount(0);
});
