/**
 * Prototype-only behaviour checks for independent circular category rails.
 * Production data remains unique; only logical positions repeat around each roster.
 */
import { test, expect, gotoRoute, activeGalleryIndex, waitForLeadTitle, waitForAppReady, waitForSingleContainer } from './support/fixtures';

test.describe('experimental infinite gallery rails', () => {
  test.beforeEach(async ({ page }) => {
    await gotoRoute(page, '/');
  });

  test('starts centered with both neighbors and crosses the first/last boundary both ways', async ({ page, catalog }) => {
    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('data-disc-infinite', 'true');
    await expect(page.locator('[data-film-item]')).toHaveCount(12);

    const initial = await gallery.evaluate((element) => {
      const debug = (element as HTMLElement & { discGalleryDebug: { state: () => { logicalSlots: number[]; visibleDiscs: number; poolSize: number } } }).discGalleryDebug.state();
      return {
        active: Number(element.getAttribute('data-active-film-index')),
        slots: debug.logicalSlots,
        visible: debug.visibleDiscs,
        pool: debug.poolSize,
      };
    });
    expect(initial.active).toBe(0);
    expect(initial.slots).toContain(-1); // last production is already left of the first
    expect(initial.slots).toContain(1); // second production is already on the right
    expect(initial.visible).toBe(initial.pool);

    // First -> last by one ordinary reverse move, then last -> first by one
    // ordinary forward move; public indices remain in the unique 0..11 roster.
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { prev: () => void } }).discGalleryNav.prev());
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
    await waitForLeadTitle(page, catalog.films[11].title);

    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { next: () => void } }).discGalleryNav.next());
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, catalog.films[0].title);

    // Cross two complete loops to ensure the visual pool recycles instead of
    // growing and the unique Index/data roster remains unchanged.
    for (let step = 1; step <= 24; step += 1) {
      await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { next: () => void } }).discGalleryNav.next());
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(step % 12);
      await expect.poll(() => gallery.evaluate((element) => {
        const state = (element as HTMLElement & { discGalleryDebug: { state: () => { visibleDiscs: number; poolSize: number } } }).discGalleryDebug.state();
        return state.visibleDiscs === state.poolSize;
      }), { timeout: 30_000 }).toBe(true);
    }
    await expect(page.locator('[data-film-item]')).toHaveCount(12);
  });

  test('supports wheel scrolling and maintains circular behavior at tablet and mobile sizes', async ({ page }) => {
    const sizes = [
      { width: 1440, height: 900 },
      { width: 820, height: 1180 },
      { width: 390, height: 844 },
    ];

    for (const viewport of sizes) {
      await page.setViewportSize(viewport);
      const canvas = page.locator('[data-disc-canvas] canvas');
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      if (!box) continue;
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.wheel(0, 900);
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBeGreaterThan(0);

      await expect.poll(() => page.locator('[data-disc-gallery]').evaluate((element) => {
        const state = (element as HTMLElement & { discGalleryDebug: { state: () => { visibleDiscs: number; poolSize: number } } }).discGalleryDebug.state();
        return state.visibleDiscs === state.poolSize;
      }), { timeout: 30_000 }).toBe(true);
      expect(await page.locator('[data-film-item]').count()).toBe(12);
    }
  });

  test('Television wraps its own roster through multiple loops in both directions', async ({ page, catalog }) => {
    await gotoRoute(page, '/television');
    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('data-disc-infinite', 'true');
    await expect(page.locator('[data-film-item]')).toHaveCount(12);

    const start = await gallery.evaluate((element) => {
      const node = element as HTMLElement & { discGalleryDebug: { state: () => { logicalSlots: number[]; visibleDiscs: number; poolSize: number } } };
      const state = node.discGalleryDebug.state();
      return { logical: state.logicalSlots, visible: state.visibleDiscs, pool: state.poolSize };
    });
    expect(start.logical).toContain(-1);
    expect(start.logical).toContain(1);
    expect(start.visible).toBe(start.pool);

    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { prev: () => void } }).discGalleryNav.prev());
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
    await waitForLeadTitle(page, catalog.television[11].title);
    await expect(page.locator('[data-film-item][data-film-status="active"] [data-film-field="title"]')).toHaveText(catalog.television[11].title);

    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { next: () => void } }).discGalleryNav.next());
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, catalog.television[0].title);

    for (let step = 1; step <= 24; step += 1) {
      await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { next: () => void } }).discGalleryNav.next());
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(step % 12);
    }
    for (let step = 1; step <= 24; step += 1) {
      await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { prev: () => void } }).discGalleryNav.prev());
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe((24 - step + 12) % 12);
    }

    const final = await gallery.evaluate((element) => {
      const node = element as HTMLElement & { discGalleryDebug: { state: () => { visibleDiscs: number; poolSize: number; logicalActiveIndex: number } } };
      return node.discGalleryDebug.state();
    });
    expect(final.logicalActiveIndex).toBe(0);
    expect(final.visibleDiscs).toBe(final.poolSize);
    const actualTitles = await page.locator('[data-film-field="title"]').allTextContents();
    expect(actualTitles).toEqual(catalog.television.map((show) => show.title));
    expect(new Set(actualTitles).size).toBe(12);
  });

  test('Television scrolls independently at desktop, tablet and mobile viewports', async ({ page }) => {
    await gotoRoute(page, '/television');
    const viewports = [
      { width: 1440, height: 900 },
      { width: 820, height: 1180 },
      { width: 390, height: 844 },
    ];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      const before = await activeGalleryIndex(page);
      const canvas = page.locator('[data-disc-canvas] canvas');
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      if (!box || before === null) continue;
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.wheel(0, 900);
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).not.toBe(before);
      const state = await page.locator('[data-disc-gallery]').evaluate((element) => {
        const node = element as HTMLElement & { discGalleryDebug: { state: () => { visibleDiscs: number; poolSize: number } } };
        return node.discGalleryDebug.state();
      });
      expect(state.visibleDiscs).toBe(state.poolSize);
      expect(await page.locator('[data-film-item]').count()).toBe(12);
    }
  });

  test('Television opens the selected production and browser history restores its rail', async ({ page, catalog, runtimeErrors }) => {
    await gotoRoute(page, '/television');
    const gallery = page.locator('[data-disc-gallery]');
    await gallery.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
    const selected = catalog.television[1];
    await waitForLeadTitle(page, selected.title);

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/production/${selected.slug}$`), { timeout: 45_000 });
    await waitForSingleContainer(page);
    await expect(page.locator('[data-production-hero] h1')).toHaveText(selected.title);

    await page.goBack();
    await expect(page).toHaveURL(/\/television$/);
    await waitForSingleContainer(page);
    await waitForAppReady(page);
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-infinite', 'true');
    await expect(page.locator('[data-film-item]')).toHaveCount(12);

    // Continue to the roster boundary after restoration, then verify Forward
    // returns to the exact production selected from the Television rail.
    await page.locator('[data-disc-gallery]').focus();
    await page.keyboard.press('End');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
    await waitForLeadTitle(page, catalog.television[11].title);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, catalog.television[0].title);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`/production/${selected.slug}$`));
    await waitForSingleContainer(page);
    await expect(page.locator('[data-production-hero] h1')).toHaveText(selected.title);
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('Barba switches between independent infinite Films and Television rails', async ({ page, catalog, runtimeErrors }) => {
    await page.locator('[data-disc-gallery]').evaluate((element) => (element as HTMLElement & { discGalleryNav: { prev: () => void } }).discGalleryNav.prev());
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);

    await page.locator('.nav-link', { hasText: 'Television' }).first().click();
    await expect(page).toHaveURL((url) => new URL(url.toString()).pathname === '/television');
    await waitForSingleContainer(page);
    await waitForAppReady(page);
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-infinite', 'true');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, catalog.television[0].title);
    await expect(page.locator('[data-film-item]')).toHaveCount(12);

    await page.locator('[data-disc-gallery]').evaluate((element) => (element as HTMLElement & { discGalleryNav: { prev: () => void } }).discGalleryNav.prev());
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
    await waitForLeadTitle(page, catalog.television[11].title);

    await page.locator('.nav-link', { hasText: 'Films' }).first().click();
    await expect(page).toHaveURL((url) => new URL(url.toString()).pathname === '/');
    await waitForSingleContainer(page);
    await waitForAppReady(page);
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-disc-infinite', 'true');
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
    await waitForLeadTitle(page, catalog.films[0].title);
    await expect(page.locator('[data-film-item]')).toHaveCount(12);
    expect(runtimeErrors.pageErrors).toEqual([]);
  });
});

test.describe('experimental infinite rail touch input', () => {
  test('touch dragging recycles slots through multiple loops without texture or object growth', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    try {
      await gotoRoute(page, '/');
      const initial = await page.locator('[data-disc-gallery]').evaluate((element) => {
        const gallery = element as HTMLElement & { discGalleryDebug: { renderer: { info: { memory: { textures: number; geometries: number } } }; state: () => { poolSize: number } } };
        return { ...gallery.discGalleryDebug.renderer.info.memory, pool: gallery.discGalleryDebug.state().poolSize };
      });

      await page.locator('[data-disc-gallery]').evaluate((element) => {
        const base = { pointerId: 23, pointerType: 'touch', isPrimary: true, button: 0, clientX: 320, clientY: 430, bubbles: true, cancelable: true };
        element.dispatchEvent(new PointerEvent('pointerdown', base));
        for (let step = 1; step <= 36; step += 1) {
          window.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: 320 - step * 250 }));
        }
        window.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: 320 - 36 * 250 }));
      });
      await expect.poll(() => page.locator('[data-disc-gallery]').evaluate((element) => {
        const gallery = element as HTMLElement & { discGalleryDebug: { state: () => { logicalActiveIndex: number } } };
        return gallery.discGalleryDebug.state().logicalActiveIndex;
      }), { timeout: 30_000 }).toBeGreaterThan(12);
      // Let the rail's touch-release flow and lazy GPU cleanup settle before
      // comparing resource counts; the drag may still be unwinding its inertial wave.
      await page.waitForTimeout(2_000);

      const final = await page.locator('[data-disc-gallery]').evaluate((element) => {
        const gallery = element as HTMLElement & { discGalleryNav: { index: () => number }; discGalleryDebug: { renderer: { info: { memory: { textures: number; geometries: number } } }; state: () => { logicalActiveIndex: number; visibleDiscs: number; poolSize: number } } };
        const state = gallery.discGalleryDebug.state();
        return { index: gallery.discGalleryNav.index(), ...gallery.discGalleryDebug.renderer.info.memory, ...state };
      });
      expect(final.index).toBeGreaterThanOrEqual(0);
      expect(final.index).toBeLessThan(12);
      expect(final.logicalActiveIndex).toBeGreaterThan(12);
      await expect.poll(() => page.locator('[data-disc-gallery]').evaluate((element) => {
        const gallery = element as HTMLElement & { discGalleryDebug: { state: () => { visibleDiscs: number; poolSize: number } } };
        const state = gallery.discGalleryDebug.state();
        return state.visibleDiscs === state.poolSize;
      }), { timeout: 30_000 }).toBe(true);
      expect(final.poolSize).toBe(initial.pool);
      expect(final.textures).toBe(initial.textures);
      expect(final.geometries).toBe(initial.geometries);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});

test.describe('experimental infinite Television touch input', () => {
  test('Television touch drags continue through its own circular roster', async ({ browser, catalog }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    try {
      await gotoRoute(page, '/television');
      await page.locator('[data-disc-gallery]').evaluate((element) => {
        const base = { pointerId: 29, pointerType: 'touch', isPrimary: true, button: 0, clientX: 320, clientY: 430, bubbles: true, cancelable: true };
        element.dispatchEvent(new PointerEvent('pointerdown', base));
        for (let step = 1; step <= 18; step += 1) {
          window.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: 320 - step * 250 }));
        }
        window.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: 320 - 18 * 250 }));
      });
      await expect.poll(() => page.locator('[data-disc-gallery]').evaluate((element) => {
        const node = element as HTMLElement & { discGalleryDebug: { state: () => { logicalActiveIndex: number } } };
        return node.discGalleryDebug.state().logicalActiveIndex;
      }), { timeout: 30_000 }).toBeGreaterThan(12);
      const selectedIndex = (await activeGalleryIndex(page)) ?? 0;
      await waitForLeadTitle(page, catalog.television[selectedIndex].title);
      const actualTitles = await page.locator('[data-film-field="title"]').allTextContents();
      expect(actualTitles).toEqual(catalog.television.map((show) => show.title));
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
