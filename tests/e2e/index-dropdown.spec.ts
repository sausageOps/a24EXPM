/**
 * Index dropdown E2E tests.
 *
 * The Index is a runtime-enhanced disclosure. Assertions target the observable
 * ARIA state, the entries and the resulting navigation.
 */
import { test, expect, gotoRoute, activeGalleryIndex, waitForLeadTitle } from './support/fixtures';

async function openDropdown(page: import('@playwright/test').Page): Promise<void> {
  const toggle = page.locator('[data-dropdown-toggle]');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('[data-nav-dropdown]')).toHaveAttribute('data-nav-dropdown', 'open');
}

test.describe('Index dropdown', () => {
  test.beforeEach(async ({ page }) => {
    await gotoRoute(page, '/');
  });

  test('opens and closes with correct ARIA state', async ({ page }) => {
    const toggle = page.locator('[data-dropdown-toggle]');
    await expect(toggle).toHaveAttribute('aria-haspopup', 'true');
    await expect(toggle).toHaveAttribute('aria-controls', /navigation-dropdown/);
    await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'true');

    await openDropdown(page);

    // Escape closes the dropdown (runtime keyboard handler).
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'true');
  });

  test('lists all 12 films with correct titles and years', async ({ page, catalog }) => {
    await openDropdown(page);
    const links = page.locator('.nav-dropdown__link');
    await expect(links).toHaveCount(12);

    const rows = await links.evaluateAll((elements) =>
      elements.map((el) => ({
        title: el.getAttribute('data-film-scroll'),
        href: el.getAttribute('href'),
        text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
      }))
    );
    expect(rows.map((row) => row.title)).toEqual(catalog.films.map((film) => film.title));
    rows.forEach((row, index) => {
      expect(row.href).toBe(`/production/${catalog.films[index].slug}`);
      expect(row.text).toContain(catalog.films[index].releaseYear);
    });

    // The currently displayed film is marked active.
    await expect(
      page.locator('.nav-dropdown__link[data-film-status="active"]')
    ).toHaveAttribute('data-film-scroll', catalog.films[0].title);
  });

  test('keyboard opens the dropdown and moves focus through entries', async ({ page }) => {
    const toggle = page.locator('[data-dropdown-toggle]');
    await toggle.focus();
    await page.keyboard.press('ArrowDown');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-dropdown__link').first()).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.nav-dropdown__link').nth(1)).toBeFocused();

    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.nav-dropdown__link').first()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  });

  test('selecting an entry drives the gallery and closes the dropdown', async ({ page, catalog }) => {
    const target = catalog.films[2]; // Tony
    await openDropdown(page);
    await page.locator('.nav-dropdown__link', { hasText: target.title }).first().click();

    await expect(page.locator('[data-dropdown-toggle]')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'true');

    // Gallery selection follows the chosen title (runtime `discgallerynavigate`).
    await expect
      .poll(() => activeGalleryIndex(page), { timeout: 30_000 })
      .toBe(catalog.films.indexOf(target));
    await waitForLeadTitle(page, target.title);
    await expect(
      page.locator('[data-film-item][data-film-status="active"] [data-film-field="title"]')
    ).toHaveText(target.title);

    // The selected film opens on Enter via Barba.
    await page.locator('[data-disc-gallery]').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/production/${target.slug}$`), { timeout: 45_000 });
  });

  test('lists the television roster on the television page', async ({ page, catalog }) => {
    await gotoRoute(page, '/television');
    await openDropdown(page);
    const links = page.locator('.nav-dropdown__link');
    await expect(links).toHaveCount(12);
    const titles = await links.evaluateAll((elements) =>
      elements.map((el) => el.getAttribute('data-film-scroll'))
    );
    expect(titles).toEqual(catalog.television.map((show) => show.title));
    const years = await links.locator('.nav-dropdown__link-label').allTextContents();
    for (const show of catalog.television) {
      expect(years).toContain(show.releaseYear);
    }
  });

  test('is absent on the 404 page', async ({ page }) => {
    const response = await page.goto('/definitely-not-a-route', { waitUntil: 'load' });
    expect(response?.status()).toBe(404);
    await expect(page.locator('[data-dropdown-toggle]')).toHaveCount(0);
    await expect(page.locator('.nav-dropdown__link')).toHaveCount(0);
  });
});