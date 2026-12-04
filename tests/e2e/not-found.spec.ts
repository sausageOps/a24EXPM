/**
 * 404 experience E2E tests.
 *
 * The 404 page is a runtime-driven random-production shelf. Tests verify the
 * original-style content, real HTTP status, random selection behavior, and
 * navigation back to valid pages. Randomness is asserted statistically (the
 * spin can land on more than one valid record), never by mocking Math.random.
 */
import type { Page } from '@playwright/test';
import { test, expect, gotoRoute, productionPath, waitForSingleContainer } from './support/fixtures';

const MISSING_PATHS = [
  '/this-route-does-not-exist',
  '/does-not-exist/nested/deep',
  '/production/not-a-real-film',
  '/production',
  '/television/extra',
];

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The shelf loads the film and television rosters, spins, and only then
 * settles on a production: `data-scroll-next-pick` is set and
 * `data-scroll-next-rolling` removed. Until that moment the link still points
 * at "/" — acting earlier would test nothing about the random pick.
 */
async function waitForShelfPick(page: Page): Promise<string> {
  const shelf = page.locator('[data-scroll-next]');
  await expect(shelf).toHaveAttribute('data-scroll-next-ready', 'true');
  await expect(shelf).toHaveAttribute('data-scroll-next-pick', /.+/, { timeout: 60_000 });
  await expect(shelf).not.toHaveAttribute('data-scroll-next-rolling', /.*/, { timeout: 60_000 });
  return (await shelf.getAttribute('data-scroll-next-pick')) as string;
}

test.describe('404 experience', () => {
  test('direct navigation returns a real HTTP 404 and the app 404 page', async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    const response = await page.goto('/definitely-not-a-route', { waitUntil: 'load' });
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(catalog.siteConfig.notFoundMeta.title);
    await expect(page).toHaveTitle('A24 — 404');

    // Original-style shelf content.
    await expect(page.locator('main')).toHaveAttribute('data-barba-namespace', 'not-found');
    const shelf = page.locator('[data-scroll-next]');
    await expect(shelf).toHaveAttribute('data-scroll-next-random', '');
    await expect(shelf).toHaveAttribute('data-scroll-next-source', '/,/television');
    await expect(shelf).toHaveAttribute('data-scroll-next-ready', 'true');
    await expect(page.locator('[data-scroll-next-title]')).toContainText('404');
    await expect(page.locator('[data-scroll-next-title]')).toContainText('Empty');
    await expect(page.locator('[data-scroll-next-title]')).toContainText('Shelf');

    // Runtime-created disc scene.
    await expect(shelf).toHaveAttribute('data-scroll-next-scene', 'ready');
    await expect(page.locator('[data-scroll-next-canvas] canvas')).toHaveCount(1);

    // The escape control is a real link. It is server-rendered pointing at "/"
    // (covered by the component tests); once the shelf is ready the runtime
    // retargets it at the randomly chosen production and names that production
    // in the accessible name.
    const pick = await waitForShelfPick(page);
    const chosen = catalog.productions.find((production) => production.title === pick);
    expect(chosen, `"${pick}" is a catalog production`).toBeDefined();
    const link = page.locator('[data-scroll-next-link]');
    await expect(link).toHaveAttribute('href', productionPath(chosen!.slug));
    await expect(link).toHaveAttribute('aria-label', new RegExp(`${escapeRegExp(chosen!.title)}$`));
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('unknown route variants all return HTTP 404', async ({ page }) => {
    for (const path of MISSING_PATHS) {
      const response = await page.goto(path, { waitUntil: 'load' });
      expect(response?.status(), path).toBe(404);
      await expect(page).toHaveTitle('A24 — 404');
    }
  });

  test('an in-app link to an unknown route is a real 404 document, not a Barba request', async ({
    page,
    runtimeErrors,
  }) => {
    await gotoRoute(page, '/');
    // Add a same-origin unknown destination to the live page. The app has no
    // route for it, so the browser must perform the navigation and receive
    // the real 404 document rather than Barba issuing a page request.
    await page.evaluate(() => {
      const anchor = document.createElement('a');
      anchor.id = 'unknown-route-probe';
      anchor.href = '/missing-from-click';
      anchor.textContent = 'Missing route';
      document.body.appendChild(anchor);
    });
    const documentResponse = page.waitForResponse(
      (response) =>
        response.request().resourceType() === 'document' &&
        new URL(response.url()).pathname === '/missing-from-click',
      { timeout: 60_000 }
    );
    // A real document navigation can spend longer than the action timeout
    // loading the next WebGL experience. Observe its HTTP response and DOM
    // explicitly rather than coupling the click action to the load event.
    await page.click('#unknown-route-probe', { noWaitAfter: true });
    expect((await documentResponse).status()).toBe(404);
    await expect(page).toHaveURL(/\/missing-from-click$/, { timeout: 60_000 });
    await expect(page).toHaveTitle('A24 — 404');
    await expect(page.locator('[data-barba-namespace="not-found"]')).toHaveCount(1);
    await expect(page.locator('[data-scroll-next-title]')).toContainText('404');
    await expect(page.locator('[data-scroll-next-title]')).toContainText('Empty');
    await expect(page.locator('[data-scroll-next-title]')).toContainText('Shelf');
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('404 shell never serves a missing asset with HTML 200', async ({ page }) => {
    for (const asset of [
      '/images/definitely-missing.png',
      '/media/films/nope/disc.webp',
      '/assets/missing-chunk.js',
      '/fonts/missing.woff2',
    ]) {
      const response = await page.goto(asset);
      expect(response?.status(), asset).toBe(404);
      const body = (await response?.text()) ?? '';
      expect(body).not.toContain('id="root"');
    }
  });

  test('the shelf picks a production and its link opens exactly that production', async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    await page.goto('/random-route-for-shelf', { waitUntil: 'load' });
    const pick = await waitForShelfPick(page);
    const chosen = catalog.productions.find((production) => production.title === pick);
    expect(chosen, `"${pick}" is a catalog production`).toBeDefined();

    const link = page.locator('[data-scroll-next-link]');
    await expect(link).toHaveAttribute('href', productionPath(chosen!.slug));

    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${productionPath(chosen!.slug)}$`), { timeout: 60_000 });
    await waitForSingleContainer(page);
    await expect(page).not.toHaveTitle('A24 — 404');
    await expect(page.locator('section[data-production-hero] h1')).toHaveText(chosen!.title);
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('independent visits pick different productions (the selection is random)', async ({
    page,
    catalog,
  }) => {
    test.setTimeout(5 * 60_000);
    const titles = new Set(catalog.productions.map((production) => production.title));
    const picks: string[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await page.goto(`/random-shelf-probe-${attempt}`, { waitUntil: 'load' });
      const pick = await waitForShelfPick(page);
      expect(titles.has(pick), `"${pick}" is a catalog production`).toBe(true);
      picks.push(pick);
    }
    // Uniform choice over 24 productions: four identical picks in a row has a
    // probability of (1/24)^3 ≈ 0.007 %. A fixed or seeded pick always fails.
    expect(new Set(picks).size, `picks: ${picks.join(', ')}`).toBeGreaterThan(1);
  });

  test('pushing with the keyboard (Space) opens exactly the picked production', async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    await page.goto('/random-route-for-push', { waitUntil: 'load' });
    const pick = await waitForShelfPick(page);
    const chosen = catalog.productions.find((production) => production.title === pick);
    expect(chosen, `"${pick}" is a catalog production`).toBeDefined();
    // The "keep scrolling" hint appears when the disc has landed; pushes are
    // ignored before that.
    await expect(page.locator('[data-scroll-next-hint]')).toBeVisible({ timeout: 60_000 });

    // One press is a nudge that drains away again: the page must stay put.
    await page.keyboard.press('Space');
    await expect(page).toHaveTitle('A24 — 404');
    await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-pick', pick);

    // Repeated presses push the disc all the way through.
    const target = new RegExp(`${escapeRegExp(productionPath(chosen!.slug))}$`);
    await expect(async () => {
      for (let press = 0; press < 4; press += 1) await page.keyboard.press('Space');
      await expect(page).toHaveURL(target, { timeout: 5_000 });
    }).toPass({ timeout: 90_000 });

    await waitForSingleContainer(page);
    await expect(page.locator('section[data-production-hero] h1')).toHaveText(chosen!.title);
    await expect(page).not.toHaveTitle('A24 — 404');
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('clicking the disc opens exactly the picked production', async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    await page.goto('/random-route-for-click', { waitUntil: 'load' });
    const shelf = page.locator('[data-scroll-next]');
    const pick = await waitForShelfPick(page);
    const chosen = catalog.productions.find((production) => production.title === pick);
    expect(chosen, `"${pick}" is a catalog production`).toBeDefined();
    await expect(page.locator('[data-scroll-next-hint]')).toBeVisible({ timeout: 60_000 });

    // Find the disc: the runtime flags the shelf while the pointer is over it
    // (and only then shows a pointer cursor on the link).
    const viewport = page.viewportSize()!;
    const x = Math.round(viewport.width / 2);
    let discY = -1;
    for (const fraction of [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.6, 0.5]) {
      const y = Math.round(viewport.height * fraction);
      await page.mouse.move(x, y - 3);
      await page.mouse.move(x, y);
      if (await shelf.evaluate((element) => element.hasAttribute('data-scroll-next-over'))) {
        discY = y;
        break;
      }
    }
    expect(discY, 'the pointer can be placed over the 404 disc').toBeGreaterThan(0);
    await expect(page.locator('[data-scroll-next-link]')).toHaveCSS('cursor', 'pointer');

    await page.mouse.click(x, discY);
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(productionPath(chosen!.slug))}$`), {
      timeout: 60_000,
    });
    await waitForSingleContainer(page);
    await expect(page.locator('section[data-production-hero] h1')).toHaveText(chosen!.title);
    await expect(page).not.toHaveTitle('A24 — 404');
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('navigating away from 404 and back keeps a single healthy page', async ({
    page,
    runtimeErrors,
  }) => {
    await page.goto('/another-missing-route', { waitUntil: 'load' });
    await expect(page).toHaveTitle('A24 — 404');
    await waitForShelfPick(page);

    await page.locator('[data-scroll-next-link]').focus();
    await page.keyboard.press('Enter');
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 60_000 })
      .not.toBe('/another-missing-route');
    await waitForSingleContainer(page);

    // Nothing went wrong on the way out of the 404 page.
    expect(runtimeErrors.pageErrors).toEqual([]);

    // Going back to a URL that does not exist cannot be an in-app transition:
    // the router's request for it gets HTTP 404 and it falls back to a real
    // page load, which must again be a real 404 document.
    const document404 = page.waitForResponse(
      (response) =>
        response.request().resourceType() === 'document' &&
        new URL(response.url()).pathname === '/another-missing-route',
      { timeout: 60_000 }
    );
    await page.goBack();
    expect((await document404).status()).toBe(404);
    await expect(page).toHaveURL(/\/another-missing-route$/, { timeout: 60_000 });
    await expect(page).toHaveTitle('A24 — 404');
    await expect(page.locator('[data-scroll-next]')).toHaveAttribute(
      'data-scroll-next-ready',
      'true'
    );
    await waitForSingleContainer(page);
    await waitForShelfPick(page);

    // Forward is a known production URL again, so Barba may handle it. The
    // capture-phase fallback must let that navigation through untouched.
    await page.goForward();
    await expect(page).toHaveURL(/\/production\/[^/]+$/, { timeout: 60_000 });
    await waitForSingleContainer(page);
    await expect(page.locator('section[data-production-hero] h1')).toBeVisible();

    // Unknown history entries are handed to the browser before Barba can
    // issue a failing page request, so the fallback must be clean: no
    // unhandled rejections (previously 0–2 "Object" errors depending on the
    // navigation/unload race).
    expect(runtimeErrors.pageErrors).toEqual([]);
    runtimeErrors.reset();
  });
});