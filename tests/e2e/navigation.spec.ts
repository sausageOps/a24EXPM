/**
 * Page navigation E2E tests: Barba transitions, history, direct loads,
 * query strings, trailing slashes, 404 navigation and repeated transitions.
 */
import { test, expect, gotoRoute, waitForSingleContainer } from './support/fixtures';

async function currentNamespace(page: import('@playwright/test').Page): Promise<string | null> {
  return page
    .locator('[data-barba="container"]')
    .first()
    .getAttribute('data-barba-namespace');
}

test.describe('Barba navigation', () => {
  test('navigates Films → Television without a document reload', async ({ page, runtimeErrors }) => {
    await gotoRoute(page, '/');
    const initialDocumentId = await page.evaluate(() => {
      const w = window as unknown as { __probeId?: number };
      w.__probeId = Math.random();
      return w.__probeId;
    });

    await page.locator('.nav-link', { hasText: 'Television' }).first().click();
    await expect(page).toHaveURL(/\/television$/, { timeout: 45_000 });
    await expect(page).toHaveTitle('A24 — Television');
    await waitForSingleContainer(page);

    // No full reload: the JS realm survives.
    expect(
      await page.evaluate(
        () => (window as unknown as { __probeId?: number }).__probeId
      )
    ).toBe(initialDocumentId);

    expect(await currentNamespace(page)).toBe('television');
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');
    await expect(page.locator('[data-film-item]')).toHaveCount(12);
    await expect(page.locator('[data-barba="container"] [data-film-target="title"]')).toHaveText(
      'Hazbin Hotel'
    );
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('browser back and forward restore the correct pages', async ({ page }) => {
    await gotoRoute(page, '/');
    await page.locator('.nav-link', { hasText: 'Television' }).first().click();
    await expect(page).toHaveURL(/\/television$/);
    await waitForSingleContainer(page);

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page).toHaveTitle('A24 — Films');
    await waitForSingleContainer(page);
    expect(await currentNamespace(page)).toBe('films');
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');

    await page.goForward();
    await expect(page).toHaveURL(/\/television$/);
    await expect(page).toHaveTitle('A24 — Television');
    await waitForSingleContainer(page);
    expect(await currentNamespace(page)).toBe('television');
  });

  test('direct production route loads, refreshes and keeps clean URLs', async ({ page }) => {
    const response = await page.goto('/production/tony/', { waitUntil: 'load' });
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/production\/tony\/$/);
    await expect(page).toHaveTitle('A24 — Tony');

    await page.reload({ waitUntil: 'load' });
    await expect(page).toHaveTitle('A24 — Tony');
    await expect(page.locator('[data-production-hero] h1')).toHaveText('Tony');
  });

  test('query strings are preserved and do not break rendering', async ({ page }) => {
    const response = await page.goto('/production/lady-bird?utm_source=test&lang=en', {
      waitUntil: 'load',
    });
    expect(response?.status()).toBe(200);
    expect(page.url()).toContain('?utm_source=test&lang=en');
    await expect(page).toHaveTitle('A24 — Lady Bird');
    await expect(page.locator('[data-production-hero] h1')).toHaveText('Lady Bird');
  });

  test('unknown route renders the app 404 with a real HTTP 404, then navigates away', async ({
    page,
    runtimeErrors,
  }) => {
    const response = await page.goto('/does-not-exist/deep/path', { waitUntil: 'load' });
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle('A24 — 404');
    await expect(page.locator('main')).toHaveAttribute('data-barba-namespace', 'not-found');
    await expect(page.locator('[data-scroll-next-title]')).toContainText('404');

    // Leave the 404 page through the navigation bar. (The random shelf, the
    // page's other exit, is covered in not-found.spec.ts.)
    await page.locator('a.nav-link[href="/"]').click();
    await expect(page).toHaveURL(/\/$/, { timeout: 60_000 });
    await waitForSingleContainer(page);
    await expect(page.locator('main')).toHaveAttribute('data-barba-namespace', 'films');
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');
    await expect(page).not.toHaveTitle('A24 — 404');
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('repeated transitions keep exactly one navbar, lightbox and gallery', async ({
    page,
    runtimeErrors,
  }) => {
    await gotoRoute(page, '/');
    for (let cycle = 0; cycle < 3; cycle += 1) {
      await page.locator('.nav-link', { hasText: 'Television' }).first().click();
      await expect(page).toHaveURL(/\/television$/);
      await waitForSingleContainer(page);
      await page.locator('.nav-link', { hasText: 'Films' }).first().click();
      await expect(page).toHaveURL(/\/$/);
      await waitForSingleContainer(page);
    }

    await expect(page.locator('nav')).toHaveCount(1);
    await expect(page.locator('[data-trailer-lightbox]')).toHaveCount(1);
    await expect(page.locator('[data-disc-gallery]')).toHaveCount(1);
    await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');

    // Interaction still works after repeated transitions (no duplicated or
    // lost listeners): keyboard selection must still advance the gallery.
    await page.locator('[data-disc-gallery]').focus();
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() => page.locator('[data-disc-gallery]').getAttribute('data-active-film-index'), {
        timeout: 30_000,
      })
      .toBe('1');
    await expect(page.locator('[data-barba="container"] [data-film-target="title"]')).toHaveText(
      'The Invite'
    );
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('Barba navigates to a production page and back without losing gallery state', async ({
    page,
  }) => {
    await gotoRoute(page, '/');
    await page.locator('[data-disc-gallery]').focus();
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() => page.locator('[data-disc-gallery]').getAttribute('data-active-film-index'), {
        timeout: 30_000,
      })
      .toBe('1');
    await expect(page.locator('[data-barba="container"] [data-film-target="title"]')).toHaveText(
      'The Invite'
    );

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/production\/the-invite$/, { timeout: 45_000 });
    await waitForSingleContainer(page);
    await expect(page.locator('[data-production-hero] h1')).toHaveText('The Invite');

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await waitForSingleContainer(page);
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-ready', 'true');
    await expect(page.locator('[data-barba="container"] [data-film-target="title"]')).toHaveText(
      'Backrooms'
    );
  });
});