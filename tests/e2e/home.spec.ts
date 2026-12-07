/**
 * Homepage and gallery interaction E2E tests.
 *
 * These run against the real application in Chromium with the real Three.js
 * runtime (WebGL via SwiftShader in CI/sandbox). They assert observable results:
 * canvas creation, active titles, data-attribute state, navigation and URLs —
 * not merely that events were dispatched.
 */
import { test, expect, activeGalleryIndex, gotoRoute, visibleLeadTitle, waitForLeadTitle } from './support/fixtures';

const FILMS_TITLE = 'A24 — Films';

test.describe('homepage', () => {
  test('loads with a WebGL disc gallery, correct lead film and metadata', async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    const lead = catalog.films[0];
    const status = await gotoRoute(page, '/');
    expect(status, 'home route must return HTTP 200').toBe(200);
    await expect(page).toHaveTitle(FILMS_TITLE);

    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('data-disc-ready', 'true');
    await expect(gallery).toHaveAttribute('data-active-film-index', '0');

    // The runtime must create a real WebGL canvas inside the mount point.
    const canvas = page.locator('[data-disc-canvas] canvas');
    await expect(canvas).toHaveCount(1);
    const box = await canvas.boundingBox();
    expect(box?.width ?? 0, 'canvas must fill the viewport width').toBeGreaterThan(1000);
    expect(box?.height ?? 0).toBeGreaterThan(600);

    // The renderer must have a live WebGL context (not a 2D fallback/no-op).
    const webgl = await canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext('webgl2') || el.getContext('webgl');
      return Boolean(gl && !gl.isContextLost());
    });
    expect(webgl, 'disc gallery canvas must have a live WebGL context').toBe(true);

    // Lead film content written by the runtime.
    await waitForLeadTitle(page, lead.title);
    expect(await visibleLeadTitle(page)).toBe(lead.title);
    await expect(page.locator('.experience_info')).toHaveCount(0);
    await expect(page.locator('[data-film-target="title"], [data-film-target="primary-credit"], [data-film-target="year"], [data-film-target="starring"]')).toHaveCount(0);
    await expect(page.locator('[data-optional-gallery-field]')).toHaveCount(0);

    // The runtime marks exactly one film-data item active.
    const activeItems = page.locator('[data-film-item][data-film-status="active"]');
    await expect(activeItems).toHaveCount(1);
    await expect(activeItems.locator('[data-film-field="title"]')).toHaveText(lead.title);

    // A11y state the runtime applies to the carousel.
    await expect(gallery).toHaveAttribute('role', 'group');
    await expect(gallery).toHaveAttribute('aria-roledescription', 'carousel');
    await expect(gallery).toHaveAttribute('aria-label', 'Film disc gallery');
    await expect(gallery).toHaveAttribute(
      'aria-keyshortcuts',
      'ArrowLeft ArrowRight Home End Enter Space'
    );

    // Shell/document metadata.
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      catalog.siteConfig.filmsMeta.description
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/$/);

    // All 12 films are in the DOM for the runtime.
    await expect(page.locator('[data-film-item]')).toHaveCount(12);
    for (const film of catalog.films) {
      await expect(
        page.locator(`[data-film-item] [data-film-field="title"]`, { hasText: film.title }).first()
      ).toBeAttached();
    }

    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.badResponses).toEqual([]);
  });

  test('only same-origin local resources are required to render', async ({ page, runtimeErrors }) => {
    await gotoRoute(page, '/');
    const external = runtimeErrors.failedRequests.filter(
      (entry) => !entry.includes('127.0.0.1') && !entry.includes('localhost')
    );
    expect(external, 'no external resource may be required for the homepage').toEqual([]);
    const externalResponses = runtimeErrors.badResponses.filter(
      (entry) => !entry.url.includes('127.0.0.1') && !entry.url.includes('localhost')
    );
    expect(externalResponses).toEqual([]);
  });
});

test.describe('gallery keyboard navigation', () => {
  test.beforeEach(async ({ page }) => {
    await gotoRoute(page, '/');
    await page.locator('[data-disc-gallery]').focus();
    await expect(page.locator('[data-disc-gallery]')).toBeFocused();
    // Start on a clean, fully written first slide.
    await waitForLeadTitle(page, 'Backrooms');
  });

  test('ArrowRight advances to the next film and updates the active runtime record', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
    await waitForLeadTitle(page, 'The Invite');

    // The active data item follows the visible title.
    await expect(
      page.locator('[data-film-item][data-film-status="active"] [data-film-field="title"]')
    ).toHaveText('The Invite');
    // Live region announces position for assistive technology.
    await expect(page.locator('[data-disc-gallery] p[aria-live="polite"][aria-atomic="true"]')).toHaveText(
      'The Invite, 2 of 12'
    );
  });

  test('Home returns to the first film after navigating away', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
    await page.keyboard.press('Home');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, 'Backrooms');
  });

  test('End selects the last film and ArrowRight wraps back to the first film', async ({ page }) => {
    await page.keyboard.press('End');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
    await waitForLeadTitle(page, 'Ex Machina');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, 'Backrooms');
  });

  test('Space is handled as the flip command only while the gallery has focus', async ({
    page,
    runtimeErrors,
  }) => {
    // The flip itself is drawn only in WebGL: the runtime exposes no DOM state
    // for the flipped face (see docs/TESTING_AUDIT.md, "Remaining gaps"). What
    // IS observable is the command contract: with focus in the gallery the
    // runtime consumes Space (preventDefault) and stays on the same film and
    // page; with focus elsewhere it leaves the key alone.
    test.setTimeout(240_000);
    await page.evaluate(() => {
      const w = window as unknown as { __spaceEvents: boolean[] };
      w.__spaceEvents = [];
      // Registered after the runtime's own window listener, so it observes the
      // final defaultPrevented state of each Space keydown.
      window.addEventListener('keydown', (event) => {
        if (event.key === ' ') w.__spaceEvents.push(event.defaultPrevented);
      });
    });
    const spaceEvents = () =>
      page.evaluate(() => (window as unknown as { __spaceEvents: boolean[] }).__spaceEvents);

    await page.keyboard.press('Space');
    await expect.poll(spaceEvents, { timeout: 90_000 }).toEqual([true]);
    expect(new URL(page.url()).pathname).toBe('/');
    expect(await activeGalleryIndex(page)).toBe(0);
    expect(await visibleLeadTitle(page)).toBe('Backrooms');

    // Flip back, then prove the gallery still responds to navigation keys.
    await page.keyboard.press('Space');
    await expect.poll(spaceEvents, { timeout: 90_000 }).toEqual([true, true]);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 90_000 }).toBe(1);

    // Negative control: focus outside the gallery, Space is not a flip command.
    await page.locator('a.nav-link').first().focus();
    await page.keyboard.press('Space');
    await expect.poll(spaceEvents, { timeout: 90_000 }).toEqual([true, true, false]);
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('Enter opens the active film through Barba', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
    await waitForLeadTitle(page, 'The Invite');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/production\/the-invite$/, { timeout: 30_000 });
    await expect(page).toHaveTitle('A24 — The Invite');
    await expect(
      page.locator('[data-barba="container"][data-barba-namespace="production"]')
    ).toHaveCount(1);
    await expect(page.locator('h1').first()).toHaveText('The Invite');
  });
});

test.describe('gallery pointer interaction', () => {
  // Fractions of the 1440x900 test viewport, verified in a real browser:
  // the runtime reports what is under the pointer through the gallery cursor
  // ("pointer" over a disc, "grab" over empty gallery background).
  const ACTIVE_DISC = { x: 0.5, y: 0.5 };
  const NEIGHBOUR_DISC = { x: 0.764, y: 0.5 };
  const BACKGROUND = { x: 0.5, y: 0.93 };

  const point = (page: import('@playwright/test').Page, at: { x: number; y: number }) => {
    const size = page.viewportSize();
    if (!size) throw new Error('viewport size unavailable');
    return { x: size.width * at.x, y: size.height * at.y };
  };
  const galleryCursor = (page: import('@playwright/test').Page) =>
    page.locator('[data-disc-gallery]').evaluate((el) => (el as HTMLElement).style.cursor);

  test('dragging the gallery background scrubs to another film', async ({ page, catalog }) => {
    await gotoRoute(page, '/');
    const gallery = page.locator('[data-disc-gallery]');
    const from = point(page, BACKGROUND);
    await page.mouse.move(from.x, from.y, { steps: 2 });
    await expect.poll(() => galleryCursor(page), { timeout: 30_000 }).toBe('grab');

    await page.mouse.down();
    await page.mouse.move(from.x - 400, from.y, { steps: 8 });
    await expect(gallery).toHaveAttribute('data-disc-dragging', 'true');
    await page.mouse.up();
    await expect(gallery).not.toHaveAttribute('data-disc-dragging', 'true');

    // 400px of a 1440px gallery is ~1.6 films of travel: the gallery must
    // settle on a later film and mark its runtime record active.
    await expect
      .poll(() => activeGalleryIndex(page), {
        message: 'a leftward background drag should advance the gallery',
        timeout: 30_000,
      })
      .toBeGreaterThan(0);
    const index = (await activeGalleryIndex(page)) ?? 0;
    expect(index).toBeLessThan(catalog.films.length);
    await waitForLeadTitle(page, catalog.films[index].title);
  });

  test('dragging the active disc spins it without changing the film', async ({ page }) => {
    await gotoRoute(page, '/');
    const gallery = page.locator('[data-disc-gallery]');
    const from = point(page, ACTIVE_DISC);
    await page.mouse.move(from.x, from.y, { steps: 2 });
    await expect.poll(() => galleryCursor(page), { timeout: 30_000 }).toBe('pointer');

    await page.mouse.down();
    await page.mouse.move(from.x - 400, from.y, { steps: 8 });
    await expect(gallery).toHaveAttribute('data-disc-dragging', 'true');
    expect(await activeGalleryIndex(page)).toBe(0);
    await page.mouse.up();
    await expect(gallery).not.toHaveAttribute('data-disc-dragging', 'true');

    // A drag that starts on the active disc is a spin gesture, not a scrub and
    // not a click: same film, same page.
    await page.waitForTimeout(1500);
    expect(await activeGalleryIndex(page)).toBe(0);
    expect(await visibleLeadTitle(page)).toBe('Backrooms');
    expect(new URL(page.url()).pathname).toBe('/');
  });

  test('clicking a neighbouring disc selects it; clicking the active disc opens it', async ({
    page,
    catalog,
  }) => {
    await gotoRoute(page, '/');
    const neighbour = point(page, NEIGHBOUR_DISC);
    await page.mouse.move(neighbour.x, neighbour.y, { steps: 2 });
    // Keep the pointer moving (by one pixel) while waiting, as a hand does:
    // if the discs are still settling when the pointer arrives, a pointer
    // that then stays perfectly still may never be re-evaluated. (Seen once
    // in CI as a stale "grab"; the retry passed.)
    let nudge = 0;
    await expect
      .poll(
        async () => {
          nudge = nudge === 0 ? 1 : 0;
          await page.mouse.move(neighbour.x + nudge, neighbour.y);
          return galleryCursor(page);
        },
        {
          message: 'a disc should be under the pointer right of the active disc',
          timeout: 30_000,
        }
      )
      .toBe('pointer');
    await page.mouse.click(neighbour.x, neighbour.y);

    // Selection: the clicked disc becomes the active film, without navigating.
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBeGreaterThan(0);
    const index = (await activeGalleryIndex(page)) ?? 0;
    const selected = catalog.films[index];
    await waitForLeadTitle(page, selected.title);
    expect(new URL(page.url()).pathname).toBe('/');

    // Opening: the selected disc now sits in the active position.
    const active = point(page, ACTIVE_DISC);
    await page.mouse.click(active.x, active.y);
    await expect(page).toHaveURL(new RegExp(`/production/${selected.slug}$`), { timeout: 60_000 });
    await expect(page).toHaveTitle(`A24 — ${selected.title}`);
  });

  test('wheel interaction advances the gallery', async ({ page, catalog }) => {
    await gotoRoute(page, '/');
    const canvas = page.locator('[data-disc-canvas] canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.wheel(0, 900);
    await expect
      .poll(() => activeGalleryIndex(page), {
        message: 'a vertical wheel gesture over the gallery should advance it',
        timeout: 30_000,
      })
      .toBeGreaterThan(0);
    const index = (await activeGalleryIndex(page)) ?? 0;
    await waitForLeadTitle(page, catalog.films[index].title);
  });
});