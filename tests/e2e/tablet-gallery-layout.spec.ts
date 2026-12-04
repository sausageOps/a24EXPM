/** Tablet-only desktop-composition regression checks for both infinite galleries. */
import { test, expect, gotoRoute, activeGalleryIndex, waitForAppReady, waitForLeadTitle } from './support/fixtures';

const VIEWPORTS = [
  { width: 820, height: 1180, kind: 'tablet-portrait' },
  { width: 1024, height: 768, kind: 'tablet-landscape' },
  { width: 768, height: 1024, kind: 'small-tablet-portrait' },
  { width: 1440, height: 900, kind: 'desktop' },
  { width: 390, height: 844, kind: 'mobile' },
] as const;

const CATEGORY_ROUTES = [
  { route: '/', name: 'Films', catalogKey: 'films' as const },
  { route: '/television', name: 'Television', catalogKey: 'television' as const },
];

async function waitForNavigationStable(page: import('@playwright/test').Page): Promise<void> {
  await page.waitForFunction(() => {
    const nav = document.querySelector('.nav');
    return (
      nav?.getAttribute('data-navigation-init') === 'true' &&
      !nav.hasAttribute('data-nav-revealing') &&
      document.querySelectorAll('.nav-center__list > li[aria-hidden="false"]').length === 0
    );
  });
  let previous = '';
  let unchanged = 0;
  await expect.poll(async () => {
    const state = await page.evaluate(() => ['.nav', '.nav-bg', '.nav-logo', '[data-dropdown-toggle]'].map((selector) => {
      const box = document.querySelector(selector)!.getBoundingClientRect();
      return [box.left, box.top, box.width, box.height].map((value) => Math.round(value * 10) / 10);
    }));
    const current = JSON.stringify(state);
    unchanged = current === previous ? unchanged + 1 : 0;
    previous = current;
    return unchanged;
  }, { intervals: [200], timeout: 45_000 }).toBeGreaterThanOrEqual(4);
}

test.describe('tablet gallery uses desktop web composition', () => {
  // Keep a fine pointer so this tablet-width pass can exercise hover/rotation too.
  test.use({ viewport: { width: 820, height: 1180 } });

  for (const category of CATEGORY_ROUTES) {
    test(`${category.name}: layout, Index and selection stay correct at target and regression sizes`, async ({
      page,
      catalog,
      runtimeErrors,
    }) => {
      test.setTimeout(300_000);
      await gotoRoute(page, category.route);
      const gallery = page.locator('[data-disc-gallery]');
      const records = catalog[category.catalogKey];
      await expect(gallery).toHaveAttribute('data-disc-infinite', 'true');
      await expect(page.locator('[data-film-item]')).toHaveCount(12);
      await waitForLeadTitle(page, records[0].title);

      // The tablet Index retains its category-specific unique 12-record roster.
      const indexToggle = page.locator('[data-dropdown-toggle]');
      await indexToggle.click();
      await expect(indexToggle).toHaveAttribute('aria-expanded', 'true');
      const indexTitles = await page.locator('.nav-dropdown__link').evaluateAll((links) =>
        links.map((link) => link.getAttribute('data-film-scroll'))
      );
      expect(indexTitles).toEqual(records.map((record) => record.title));
      await indexToggle.click();
      await expect(indexToggle).toHaveAttribute('aria-expanded', 'false');
      await waitForNavigationStable(page);

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.keyboard.press('Escape');
        await indexToggle.evaluate((element) => (element as HTMLElement).blur());
        await page.mouse.move(viewport.width / 2, viewport.height - 12);
        await expect(indexToggle).toHaveAttribute('aria-expanded', 'false');
        await waitForNavigationStable(page);
        if (viewport.width === 1024) {
          await indexToggle.click();
          await expect(indexToggle).toHaveAttribute('aria-expanded', 'true');
          await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'false');
          await indexToggle.click();
          await expect(indexToggle).toHaveAttribute('aria-expanded', 'false');
          await waitForNavigationStable(page);
        }
        await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(viewport.width);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);

        const geometry = await page.evaluate(() => {
          const rect = (selector: string) => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const box = element.getBoundingClientRect();
            return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
          };
          const gallery = document.querySelector('[data-disc-gallery]') as HTMLElement & {
            discGalleryDebug: { state: () => { logicalSlots: number[]; visibleDiscs: number; poolSize: number } };
          };
          const state = gallery.discGalleryDebug.state();
          return {
            viewport: { width: innerWidth, height: innerHeight },
            documentHeight: document.documentElement.scrollHeight,
            nav: rect('.nav'),
            navBg: rect('.nav-bg'),
            navLogo: rect('.nav-logo'),
            navStyles: (() => {
              const nav = document.querySelector('.nav')!;
              const style = getComputedStyle(nav);
              const dock = getComputedStyle(document.querySelector('.nav-bg')!);
              return {
                position: style.position,
                top: style.top,
                bottom: style.bottom,
                dockHeight: style.getPropertyValue('--nav-dock-height').trim(),
                dockInset: style.getPropertyValue('--nav-dock-inset').trim(),
                dockTop: dock.top,
                dockBottom: dock.bottom,
                dockRadius: dock.borderRadius,
              };
            })(),
            filmNav: rect('.nav .nav-link[href="/"]'),
            televisionNav: rect('.nav a[href="/television"]'),
            indexToggle: rect('[data-dropdown-toggle]'),
            info: rect('.experience_info'),
            infoVisibility: getComputedStyle(document.querySelector('.experience_info')!).visibility,
            title: rect('[data-film-target="title"]'),
            reviews: rect('.testimonial_wrap'),
            testimonialCards: Array.from(document.querySelectorAll('.testimonial')).map((element) => {
              const box = element.getBoundingClientRect();
              return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
            }),
            reviewType: {
              star: Number.parseFloat(getComputedStyle(document.querySelector('.testimonial__stars')!).fontSize),
              publication: Number.parseFloat(getComputedStyle(document.querySelector('[data-film-target="review-publication"]')!).fontSize),
              quotation: Number.parseFloat(getComputedStyle(document.querySelector('[data-film-target="review-testimonial"]')!).fontSize),
            },
            reviewContent: Array.from(document.querySelectorAll('.testimonial_wrap .testimonial__text, .testimonial_wrap .testimonial__stars')).map((element) => {
              const box = element.getBoundingClientRect();
              return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
            }),
            reviewPaddingBottom: getComputedStyle(document.querySelector('.testimonial_wrap')!).paddingBottom,
            canvas: rect('[data-disc-canvas] canvas'),
            slots: state.logicalSlots,
            visible: state.visibleDiscs,
            pool: state.poolSize,
          };
        });

        expect(geometry.documentHeight, `${category.name} ${viewport.kind} should not add vertical page scrolling`).toBeLessThanOrEqual(viewport.height);
        expect(geometry.nav).not.toBeNull();
        expect(geometry.info).not.toBeNull();
        expect(geometry.infoVisibility).toBe('hidden');
        expect(geometry.title).not.toBeNull();
        expect(geometry.canvas).not.toBeNull();
        expect(geometry.canvas!.left).toBeGreaterThanOrEqual(-1);
        expect(geometry.canvas!.right).toBeLessThanOrEqual(viewport.width + 1);
        expect(geometry.canvas!.width).toBeGreaterThan(viewport.width * 0.9);
        expect(geometry.slots).toContain(-1);
        expect(geometry.slots).toContain(1);
        expect(geometry.visible).toBeLessThanOrEqual(geometry.pool);
        expect(geometry.visible).toBeGreaterThanOrEqual(geometry.pool - 1);

        if (viewport.width >= 768 && viewport.width <= 1024) {
          expect(geometry.navStyles).toMatchObject({
            position: 'fixed',
            top: '0px',
            dockHeight: '3.5em',
            dockInset: '1em',
            dockRadius: '0px',
          });
          expect(geometry.nav!.top).toBeLessThanOrEqual(1);
          expect(geometry.nav!.bottom).toBeLessThan(100);
          expect(geometry.nav!.bottom).toBeLessThan(viewport.height * 0.2);
          expect(geometry.navBg!.height).toBeGreaterThan(0);
          expect(geometry.navBg!.width).toBeLessThan(viewport.width * 0.65);
          expect(Math.abs((geometry.navBg!.left + geometry.navBg!.right) / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
          const logoCenterY = (geometry.navLogo!.top + geometry.navLogo!.bottom) / 2;
          for (const item of [geometry.filmNav!, geometry.televisionNav!, geometry.indexToggle!]) {
            expect(Math.abs((item.top + item.bottom) / 2 - logoCenterY)).toBeLessThanOrEqual(4);
          }
          expect(geometry.navLogo!.height).toBeGreaterThan(10);
          expect(geometry.navLogo!.height).toBeLessThan(30);
          expect(geometry.filmNav!.top).toBeGreaterThanOrEqual(geometry.nav!.top);
          expect(geometry.televisionNav!.top).toBeGreaterThanOrEqual(geometry.nav!.top);
          expect(geometry.indexToggle!.top).toBeGreaterThanOrEqual(geometry.nav!.top);
          expect(geometry.indexToggle!.bottom).toBeLessThanOrEqual(viewport.height + 1);
          expect(geometry.reviews).not.toBeNull();
          expect(geometry.reviews!.bottom).toBeLessThanOrEqual(viewport.height + 1);
          expect(geometry.reviews!.bottom).toBeGreaterThan(viewport.height - 100);
          expect(Number.parseFloat(geometry.reviewPaddingBottom)).toBeGreaterThanOrEqual(viewport.width >= 992 ? 24 : 48);
          expect(geometry.reviewContent.every((content) => content.top > geometry.nav!.bottom)).toBe(true);
          expect(geometry.testimonialCards).toHaveLength(2);
          expect(geometry.testimonialCards[0].right).toBeLessThanOrEqual(geometry.testimonialCards[1].left + 1);
          expect(geometry.testimonialCards.every((card) => card.left >= -1 && card.right <= viewport.width + 1)).toBe(true);
          expect(geometry.reviewType.star).toBeGreaterThanOrEqual(17);
          expect(geometry.reviewType.publication).toBeGreaterThan(24.5);
          expect(geometry.reviewType.quotation).toBeGreaterThan(27);
        } else if (viewport.width >= 1025) {
          // Desktop retains its original top navigation and desktop gallery composition.
          expect(geometry.nav!.top).toBeLessThanOrEqual(1);
          expect(geometry.reviews).not.toBeNull();
          expect(geometry.reviews!.bottom).toBeLessThanOrEqual(viewport.height + 1);
          expect(geometry.reviews!.bottom).toBeGreaterThan(viewport.height - 100);
        } else {
          // Mobile remains on its existing bottom-docked navigation and review-free composition.
          expect(geometry.nav!.top).toBeGreaterThan(viewport.height * 0.8);
          await expect(page.locator('.testimonial_wrap')).toHaveCSS('display', 'none');
        }

        if ([390, 820, 1024, 1440].includes(viewport.width)) {
          await page.screenshot({
            path: `test-results/tablet-gallery-${category.catalogKey}-${viewport.width}x${viewport.height}.png`,
            fullPage: false,
            timeout: 120_000,
          });
        }

        if (viewport.width === 768 || viewport.width === 820 || viewport.width === 1024) {
          const beforeWheel = await activeGalleryIndex(page);
          const canvasBox = await page.locator('[data-disc-canvas] canvas').boundingBox();
          expect(canvasBox).not.toBeNull();
          if (canvasBox && beforeWheel !== null) {
            await page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);
            await page.mouse.wheel(0, 900);
            await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).not.toBe(beforeWheel);
            const selectedIndex = (await activeGalleryIndex(page)) ?? 0;
            await waitForLeadTitle(page, records[selectedIndex].title);
            await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(0));
            await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
            await waitForLeadTitle(page, records[0].title);
          }
        }
      }

      // Keyboard selection still updates the unique production record and the rail remains circular.
      await page.setViewportSize({ width: 820, height: 1180 });
      await waitForAppReady(page);
      await gallery.focus();
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(1);
      await waitForLeadTitle(page, records[1].title);
      await page.keyboard.press('End');
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(11);
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
      await waitForLeadTitle(page, records[0].title);

      const activeDiscPoint = { x: 820 * 0.6, y: 1180 * 0.47 };
      await page.mouse.move(activeDiscPoint.x, activeDiscPoint.y, { steps: 2 });
      await expect.poll(() => gallery.evaluate((element) => (element as HTMLElement).style.cursor)).toBe('pointer');
      await page.mouse.down();
      await page.mouse.move(activeDiscPoint.x - 120, activeDiscPoint.y - 20, { steps: 5 });
      await expect(gallery).toHaveAttribute('data-disc-dragging', 'true');
      await page.mouse.up();
      await expect(gallery).not.toHaveAttribute('data-disc-dragging', 'true');
      expect(await activeGalleryIndex(page)).toBe(0);

      await page.mouse.move(410, 900, { steps: 2 });
      await expect.poll(() => gallery.evaluate((element) => (element as HTMLElement).style.cursor)).toBe('grab');
      await page.mouse.down();
      await page.mouse.move(170, 900, { steps: 8 });
      await page.mouse.up();
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBeGreaterThan(0);
      const draggedIndex = (await activeGalleryIndex(page)) ?? 0;
      await waitForLeadTitle(page, records[draggedIndex].title);
      await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(0));
      await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).toBe(0);
      await waitForLeadTitle(page, records[0].title);

      expect(runtimeErrors.pageErrors).toEqual([]);
      expect(runtimeErrors.consoleErrors).toEqual([]);
    });
  }
});

test.describe('original tablet navigation touch behavior', () => {
  test.use({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true });

  test('Index, category links, and gallery touch input remain reachable', async ({ page, catalog }) => {
    await gotoRoute(page, '/');
    const nav = page.locator('.nav');
    const toggle = page.locator('[data-dropdown-toggle]');
    await expect(nav).toHaveAttribute('data-navigation-init', 'true');
    await expect(nav).toHaveAttribute('data-nav-dropdown', 'closed');

    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-dropdown')).toHaveAttribute('aria-hidden', 'false');
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await page.locator('.nav a[href="/television"]').tap();
    await expect(page).toHaveURL(/\/television\/?$/);
    await waitForLeadTitle(page, catalog.television[0].title);
    await expect.poll(() => page.locator('.nav a[href="/television"]').getAttribute('aria-current')).toBe('page');
    await page.locator('.nav .nav-link[href="/"]').tap();
    await expect(page).toHaveURL(/\/$/);
    await waitForLeadTitle(page, catalog.films[0].title);

    const gallery = page.locator('[data-disc-gallery]');
    const before = await activeGalleryIndex(page);
    await gallery.evaluate((element) => {
      const base = { pointerId: 73, pointerType: 'touch', isPrimary: true, button: 0, clientX: 560, clientY: 500, bubbles: true, cancelable: true };
      element.dispatchEvent(new PointerEvent('pointerdown', base));
      for (let step = 1; step <= 10; step += 1) {
        window.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: 560 - step * 80 }));
      }
      window.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: 560 - 10 * 80 }));
    });
    await expect.poll(() => activeGalleryIndex(page), { timeout: 30_000 }).not.toBe(before);
  });
});
