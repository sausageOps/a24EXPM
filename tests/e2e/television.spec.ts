/**
 * Television gallery E2E tests.
 *
 * Verifies the television route renders the real TV records, uses the same
 * runtime interactions, and navigates to TV production pages.
 */
import { test, expect, activeGalleryIndex, gotoRoute, waitForLeadTitle } from './support/fixtures';

test.describe('television gallery', () => {
  test('loads the television records with a ready disc gallery', async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    const status = await gotoRoute(page, '/television');
    expect(status).toBe(200);
    await expect(page).toHaveTitle(catalog.siteConfig.televisionMeta.title);
    await expect(page).toHaveTitle('A24 — Television');

    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('data-disc-ready', 'true');
    await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);

    const lead = catalog.television[0];
    await waitForLeadTitle(page, lead.title);
    await expect(page.locator('.experience_info')).toHaveCount(0);
    await expect(page.locator('[data-film-target="title"], [data-film-target="primary-credit"], [data-film-target="year"], [data-film-target="starring"]')).toHaveCount(0);
    await expect(page.locator('[data-optional-gallery-field]')).toHaveCount(0);

    await expect(page.locator('[data-film-item]')).toHaveCount(12);
    const titles = await page.locator('[data-film-field="title"]').allTextContents();
    for (const show of catalog.television) {
      expect(titles).toContain(show.title);
    }
    for (const film of catalog.films) {
      expect(titles).not.toContain(film.title);
    }
    expect(runtimeErrors.badResponses).toEqual([]);
  });

  test('keyboard navigation works through the television roster', async ({ page, catalog }) => {
    await gotoRoute(page, '/television');
    const gallery = page.locator('[data-disc-gallery]');
    await gallery.focus();
    await waitForLeadTitle(page, catalog.television[0].title);

    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
    await waitForLeadTitle(page, catalog.television[1].title);

    await page.keyboard.press('End');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
    await waitForLeadTitle(page, catalog.television[11].title);

    await page.keyboard.press('Home');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, catalog.television[0].title);
  });

  test('disc interactions select and open a television production', async ({ page, catalog }) => {
    await gotoRoute(page, '/television');
    const gallery = page.locator('[data-disc-gallery]');
    await gallery.focus();

    // Select the second show by keyboard, then flip its disc.
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
    const selected = catalog.television[1];
    await waitForLeadTitle(page, selected.title);
    await expect(
      page.locator('[data-film-item][data-film-status="active"] [data-film-field="title"]')
    ).toHaveText(selected.title);

    // Space (flip) keeps the same show selected and stays on the page. The
    // flipped face itself is WebGL-only; see home.spec.ts for the key contract.
    await page.keyboard.press('Space');
    await page.keyboard.press('Space');
    expect(await activeGalleryIndex(page)).toBe(1);
    expect(new URL(page.url()).pathname).toBe('/television');

    // Enter opens the selected television production page.
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/production/${selected.slug}$`), { timeout: 45_000 });
    await expect(page).toHaveTitle(`A24 — ${selected.title}`);
    await expect(
      page.locator('[data-barba="container"][data-barba-namespace="production"]')
    ).toHaveCount(1);
    await expect(page.locator('h1').first()).toHaveText(selected.title);
  });
});