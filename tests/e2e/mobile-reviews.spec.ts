import { test, expect, gotoRoute, waitForAppReady } from './support/fixtures';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
] as const;

const reviewColumns = '[data-mobile-review]';

test.describe('mobile two-column production reviews', () => {
  test.use({ viewport: VIEWPORTS[0], isMobile: true, hasTouch: true });

  test('shows both source reviews together, ignores horizontal swipes, follows selection, and hides empty reviews', async ({ page, catalog, runtimeErrors }) => {
    test.setTimeout(360_000);
    await gotoRoute(page, '/');
    await waitForAppReady(page);
    await page.evaluate(() => document.fonts.ready);

    const firstFilm = catalog.films[0];
    const reviewRail = page.locator('[data-mobile-review-rail]');
    const columns = reviewRail.locator(reviewColumns);
    await expect(reviewRail).toBeVisible();
    await expect(columns).toHaveCount(2);
    for (const [index, review] of firstFilm.reviews.slice(0, 2).entries()) {
      const column = columns.nth(index);
      await expect(column.locator('.mobile-review__stars')).toHaveAttribute('aria-label', `${review.stars} out of 5 stars`);
      await expect(column.locator('.mobile-review__publication')).toHaveText(review.publication);
      await expect(column.locator('.mobile-review__quotation')).toHaveText(`“${review.testimonial}”`);
    }
    await expect(reviewRail.locator('[data-mobile-review-position], [data-mobile-review-index], .mobile-review__pagination, .mobile-review__dots')).toHaveCount(0);

    const originalText = await columns.locator('.mobile-review__quotation').allTextContents();
    await reviewRail.dispatchEvent('pointerdown', { pointerId: 91, pointerType: 'touch', isPrimary: true, button: 0, clientX: 320, clientY: 640 });
    await reviewRail.dispatchEvent('pointerup', { pointerId: 91, pointerType: 'touch', isPrimary: true, button: 0, clientX: 60, clientY: 640 });
    await expect(columns.locator('.mobile-review__quotation')).toHaveText(originalText);

    const gallery = page.locator('[data-disc-gallery]');
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(1));
    await expect.poll(() => page.locator('[data-active-film-index]').getAttribute('data-active-film-index')).toBe('1');
    const nextFilm = catalog.films[1];
    if (nextFilm.reviews.length) {
      await expect(reviewRail).toBeVisible();
      await expect(columns).toHaveCount(Math.min(2, nextFilm.reviews.length));
      await expect(columns.nth(0).locator('.mobile-review__publication')).toHaveText(nextFilm.reviews[0].publication);
      if (nextFilm.reviews[1]) await expect(columns.nth(1).locator('.mobile-review__publication')).toHaveText(nextFilm.reviews[1].publication);
    } else {
      await expect(reviewRail).toBeHidden();
    }

    // Empty-review data is sent as a test event only; source production data is untouched.
    await gallery.evaluate((element) => element.dispatchEvent(new CustomEvent('discgallerychange', {
      bubbles: true,
      detail: { index: 1, film: { reviews: [] } },
    })));
    await expect(reviewRail).toBeHidden();
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(2));
    await expect.poll(() => page.locator('[data-active-film-index]').getAttribute('data-active-film-index')).toBe('2');
    const nextAgain = catalog.films[2];
    if (nextAgain.reviews.length) {
      await expect(reviewRail).toBeVisible();
      await expect(columns).toHaveCount(Math.min(2, nextAgain.reviews.length));
      await expect(columns.nth(0).locator('.mobile-review__publication')).toHaveText(nextAgain.reviews[0].publication);
    }

    await page.locator('.nav a[href="/television"]').first().click();
    await expect(page).toHaveURL(/\/television\/?$/);
    await waitForAppReady(page);
    const televisionReviews = catalog.television[0].reviews.slice(0, 2);
    await expect(reviewRail).toBeVisible();
    await expect(columns).toHaveCount(televisionReviews.length);
    for (const [index, review] of televisionReviews.entries()) {
      await expect(columns.nth(index).locator('.mobile-review__publication')).toHaveText(review.publication);
      await expect(columns.nth(index).locator('.mobile-review__quotation')).toHaveText(`“${review.testimonial}”`);
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.consoleErrors).toEqual([]);
  });

  test('captures both reviews at the three approved phone sizes with unchanged mobile typography', async ({ page, catalog }) => {
    test.setTimeout(300_000);
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await gotoRoute(page, '/');
      await waitForAppReady(page);
      const rail = page.locator('[data-mobile-review-rail]');
      const columns = rail.locator(reviewColumns);
      await expect(rail).toBeVisible();
      await expect(columns).toHaveCount(2);
      await expect(columns.locator('.mobile-review__publication')).toHaveCount(2);
      await expect(columns.locator('.mobile-review__quotation')).toHaveCount(2);

      const geometry = await page.evaluate(() => {
        const rail = document.querySelector<HTMLElement>('[data-mobile-review-rail]')!;
        const columns = Array.from(document.querySelectorAll<HTMLElement>('[data-mobile-review]'));
        const quotes = columns.map((column) => column.querySelector<HTMLElement>('.mobile-review__quotation')!);
        const nav = document.querySelector<HTMLElement>('.nav-bg')!;
        const rect = (element: Element) => {
          const box = element.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width, height: box.height };
        };
        return {
          height: innerHeight,
          documentHeight: document.documentElement.scrollHeight,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          rail: rect(rail),
          columns: columns.map(rect),
          quotes: quotes.map((quote) => ({ ...rect(quote), fontSize: getComputedStyle(quote).fontSize, lineHeight: getComputedStyle(quote).lineHeight })),
          legacyQuoteFontSize: getComputedStyle(document.querySelector<HTMLElement>('[data-film-target="review-testimonial"]')!).fontSize,
          nav: rect(nav),
          controls: document.querySelectorAll('[data-mobile-review-position], [data-mobile-review-index], .mobile-review__pagination, .mobile-review__dots').length,
          animations: columns.map((column) => getComputedStyle(column).animationName),
        };
      });

      expect(geometry.documentHeight).toBeGreaterThanOrEqual(viewport.height);
      expect(geometry.scrollWidth).toBe(geometry.clientWidth);
      expect(geometry.rail.height).toBeGreaterThan(0);
      expect(geometry.columns[0].width).toBeGreaterThan(0);
      expect(geometry.columns[1].width).toBeGreaterThan(0);
      expect(geometry.columns[0].right).toBeLessThan(geometry.columns[1].left);
      expect(geometry.columns[0].left).toBeGreaterThanOrEqual(0);
      expect(geometry.columns[1].right).toBeLessThanOrEqual(viewport.width);
      for (const quote of geometry.quotes) {
        expect(quote.top).toBeGreaterThan(viewport.height * 0.5);
        expect(quote.bottom).toBeLessThan(geometry.nav.top);
        expect(quote.height).toBeGreaterThanOrEqual(Number.parseFloat(quote.lineHeight) * 1.9);
      }
      expect(geometry.controls).toBe(0);
      expect(geometry.animations.every((animation) => animation === 'none')).toBe(true);
      expect(geometry.quotes.map((quote) => quote.fontSize)).toEqual([
        geometry.legacyQuoteFontSize,
        geometry.legacyQuoteFontSize,
      ]);

      await page.screenshot({ path: `test-results/mobile-reviews-${viewport.width}x${viewport.height}.png` });
      expect(catalog.films[0].reviews.length).toBeGreaterThanOrEqual(2);
    }
  });
});

test.describe('mobile review presentation stays separate from Web and Tablet reviews', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('keeps the legacy review layout at desktop and tablet breakpoints', async ({ page }) => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }]) {
      await page.setViewportSize(viewport);
      await gotoRoute(page, '/');
      await waitForAppReady(page);
      await expect(page.locator('[data-mobile-review-rail]')).toHaveCSS('display', 'none');
      await expect(page.locator('.testimonial_wrap')).not.toHaveCSS('display', 'none');
      await expect(page.locator('.testimonial_wrap > .testimonial')).toHaveCount(2);
    }
  });
});
