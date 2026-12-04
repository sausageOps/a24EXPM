import { test, expect } from '@playwright/test';

test('two replacement galleries, navigation and direct access', async ({ page, request }) => {
  const shell = await (await request.get('/index.html')).text();
  expect(shell).toContain('<title>Journal gallery</title>');
  expect(shell).toContain('var galleries = ["/photography","/journal"];');
  for (const [path, title, heading, count] of [['/photography', 'Photo gallery', 'Discover Photography', 2], ['/journal', 'Journal gallery', 'Discover Journal', 1]] as const) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('main h1')).toHaveText(heading);
    await expect(page.locator('[data-film-item]')).toHaveCount(count);
    await expect(page.locator('nav a[data-barba-update]')).toHaveText(['Journal', 'Photography']);
    await expect(page.getByRole('link', { name: 'A24 home' })).toHaveAttribute('href', '/journal');
    expect((await page.reload())?.status()).toBe(200);
  }
});

test('category-specific detail index and shelf next and fallback', async ({ page }) => {
  await page.goto('/production/photo-one');
  await expect(page.locator('main h1')).toHaveText('Photo One');
  await expect(page.locator('.nav-dropdown__link')).toHaveCount(2);
  await expect(page.locator('.nav-dropdown__link').nth(0)).toHaveAttribute('data-film-scroll', 'Photo One');
  await expect(page.locator('.nav-dropdown__link').nth(1)).toHaveAttribute('data-film-scroll', 'Photo Two');
  await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-ready', 'true');
  await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-kicker-film', 'Next photo');
  await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-kicker-television', 'Next entry');
  await expect(page.locator('[data-scroll-next-link]')).toHaveAttribute('href', '/production/photo-two');
  await page.goto('/production/journal-one');
  await expect(page.locator('main h1')).toHaveText('Journal One');
  await expect(page.locator('.nav-dropdown__link')).toHaveCount(1);
  await expect(page.locator('.nav-dropdown__link')).toHaveAttribute('data-film-scroll', 'Journal One');
  await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-ready', 'true');
  await expect(page.locator('[data-scroll-next-link]')).toHaveAttribute('href', '/journal');
  await expect(page.locator('[data-scroll-next-title]')).toHaveAttribute('aria-label', 'All entries');
  await page.getByRole('link', { name: 'A24 home' }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.locator('[data-barba="container"]')).toHaveCount(1);
  await expect(page.locator('main h1')).toHaveText('Discover Journal');
  await page.goBack();
  await expect(page).toHaveURL(/\/production\/journal-one$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/journal$/);
});

test('removed routes return genuine 404 without stale category links', async ({ page }) => {
  for (const path of ['/', '/television', '/production/tony', '/unknown']) {
    expect((await page.goto(path))?.status(), path).toBe(404);
    await expect(page.locator('[data-scroll-next-source]')).toHaveAttribute('data-scroll-next-source', '/photography,/journal');
    await expect(page.locator('nav a[data-barba-update]')).toHaveText(['Journal', 'Photography']);
    await expect(page.locator('nav a[href="/television"]')).toHaveCount(0);
    if (path === '/unknown') {
      await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-ready', 'true');
      await expect(page.locator('[data-scroll-next-link]')).toHaveAttribute('href', /\/production\/(photo-one|photo-two|journal-one)/);
    }
  }
});

test('navigate between replacement profiles and restore history', async ({ page }) => {
  await page.goto('/journal');
  await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');
  await page.locator('nav a[data-barba-update][href="/photography"]').click();
  await expect(page).toHaveURL(/\/photography$/);
  await expect(page.locator('[data-barba="container"]')).toHaveCount(1);
  await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');
  await expect(page.locator('.nav-dropdown__link')).toHaveCount(2);
  await page.goBack();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.locator('[data-barba="container"]')).toHaveCount(1);
  await expect(page.locator('.nav-dropdown__link')).toHaveCount(1);
  await page.goForward();
  await expect(page).toHaveURL(/\/photography$/);
});
