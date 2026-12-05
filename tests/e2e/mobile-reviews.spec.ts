import { test, expect, gotoRoute, waitForAppReady } from './support/fixtures';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
] as const;

test.describe('mobile swipeable production reviews', () => {
  test.use({ viewport: VIEWPORTS[0], isMobile: true, hasTouch: true });

  test('shows source reviews, swipes both directions, follows selection, and hides empty reviews', async ({ page, catalog, runtimeErrors }) => {
    test.setTimeout(360_000);
    await gotoRoute(page, '/');
    await waitForAppReady(page);
    await page.evaluate(() => document.fonts.ready);

    const firstFilm = catalog.films[0];
    const reviewRail = page.locator('[data-mobile-review-rail]');
    await expect(reviewRail).toBeVisible();
    await expect(reviewRail.locator('[data-mobile-review-slide]')).toHaveCount(firstFilm.reviews.length);
    await expect(reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__publication')).toHaveText(firstFilm.reviews[0].publication);
    await expect(reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__quotation')).toHaveText(`“${firstFilm.reviews[0].testimonial}”`);
    await expect(reviewRail.locator('[data-mobile-review-position]')).toHaveText(`01 / ${String(firstFilm.reviews.length).padStart(2, '0')}`);

    const bounds = await reviewRail.boundingBox();
    expect(bounds).not.toBeNull();
    if (!bounds) return;
    await reviewRail.evaluate((element, rect) => {
      element.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 81, pointerType: 'touch', isPrimary: true, button: 0,
        clientX: rect.x + rect.width * 0.8, clientY: rect.y + 40, bubbles: true,
      }));
    }, bounds);
    await page.evaluate((rect) => {
      document.dispatchEvent(new PointerEvent('pointerup', {
        pointerId: 81, pointerType: 'touch', isPrimary: true, button: 0,
        clientX: rect.x + rect.width * 0.2, clientY: rect.y + 40, bubbles: true,
      }));
    }, bounds);
    await expect(reviewRail.locator('[data-mobile-review-position]')).toHaveText(`02 / ${String(firstFilm.reviews.length).padStart(2, '0')}`);
    await expect(reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__publication')).toHaveText(firstFilm.reviews[1].publication);

    await reviewRail.locator('[data-mobile-review-index="0"]').click();
    await expect(reviewRail.locator('[data-mobile-review-position]')).toHaveText(`01 / ${String(firstFilm.reviews.length).padStart(2, '0')}`);
    await reviewRail.evaluate((element, rect) => {
      element.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 82, pointerType: 'touch', isPrimary: true, button: 0,
        clientX: rect.x + rect.width * 0.2, clientY: rect.y + 40, bubbles: true,
      }));
    }, bounds);
    await page.evaluate((rect) => {
      document.dispatchEvent(new PointerEvent('pointerup', {
        pointerId: 82, pointerType: 'touch', isPrimary: true, button: 0,
        clientX: rect.x + rect.width * 0.8, clientY: rect.y + 40, bubbles: true,
      }));
    }, bounds);
    await expect(reviewRail.locator('[data-mobile-review-position]')).toHaveText(`02 / ${String(firstFilm.reviews.length).padStart(2, '0')}`);

    const gallery = page.locator('[data-disc-gallery]');
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(1));
    await expect.poll(() => page.locator('[data-active-film-index]').getAttribute('data-active-film-index')).toBe('1');
    const nextFilm = catalog.films[1];
    if (nextFilm.reviews.length) {
      await expect(reviewRail).toBeVisible();
      await expect(reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__publication')).toHaveText(nextFilm.reviews[0].publication);
      await expect(reviewRail.locator('[data-mobile-review-position]')).toHaveText(`01 / ${String(nextFilm.reviews.length).padStart(2, '0')}`);
    } else {
      await expect(reviewRail).toBeHidden();
    }

    // Exercise the empty-review path even if the current catalog happens to
    // provide a quote for every production; this is an event-only fixture and
    // never mutates source content.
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
      await expect(reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__publication')).toHaveText(nextAgain.reviews[0].publication);
    }

    await page.locator('.nav a[href="/television"]').first().click();
    await expect(page).toHaveURL(/\/television\/?$/);
    await waitForAppReady(page);
    await expect(reviewRail).toBeVisible();
    await expect(reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__publication')).toHaveText(catalog.television[0].reviews[0].publication);

    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(horizontalOverflow).toBe(0);
    await reviewRail.scrollIntoViewIfNeeded();
    await expect(page.locator('.nav-bg')).toBeVisible();
    const navAndReview = await page.evaluate(() => ({
      height: innerHeight,
      navBottom: document.querySelector('.nav-bg')!.getBoundingClientRect().bottom,
      navTop: document.querySelector('.nav-bg')!.getBoundingClientRect().top,
      reviewBottom: document.querySelector('[data-mobile-review-rail]')!.getBoundingClientRect().bottom,
    }));
    expect(navAndReview.navBottom).toBeLessThanOrEqual(navAndReview.height);
    expect(navAndReview.navTop).toBeGreaterThan(navAndReview.height * 0.8);
    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.consoleErrors).toEqual([]);
  });

  test('captures the review section at the three approved phone sizes', async ({ page, catalog }) => {
    test.setTimeout(300_000);
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await gotoRoute(page, '/');
      await waitForAppReady(page);
      const reviewRail = page.locator('[data-mobile-review-rail]');
      await expect(reviewRail).toBeVisible();
      const firstQuote = reviewRail.locator('[data-mobile-review-slide]:visible .mobile-review__quotation');
      await expect(firstQuote).toBeVisible();
      const geometry = await page.evaluate(() => {
        const quoteElement = document.querySelector<HTMLElement>('[data-mobile-review-slide]:not([hidden]) .mobile-review__quotation')!;
        const rail = document.querySelector<HTMLElement>('[data-mobile-review-rail]')!;
        const nav = document.querySelector<HTMLElement>('.nav-bg')!;
        const quote = quoteElement.getBoundingClientRect();
        const navRect = nav.getBoundingClientRect();
        const quoteStyle = getComputedStyle(quoteElement);
        const railStyle = getComputedStyle(rail);
        const clippedBy: string[] = [];
        for (let ancestor = quoteElement.parentElement; ancestor; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor);
          if (!['hidden', 'clip'].includes(style.overflowX) && !['hidden', 'clip'].includes(style.overflowY)) continue;
          const bounds = ancestor.getBoundingClientRect();
          if (quote.left < bounds.left || quote.right > bounds.right || quote.top < bounds.top || quote.bottom > bounds.bottom) {
            clippedBy.push(`${ancestor.tagName}.${String(ancestor.className)}`);
          }
        }
        const hit = document.elementFromPoint((quote.left + quote.right) / 2, (quote.top + quote.bottom) / 2);
        return {
          height: innerHeight,
          quoteTop: quote.top,
          quoteBottom: quote.bottom,
          navTop: navRect.top,
          railDisplay: railStyle.display,
          railVisibility: railStyle.visibility,
          quoteDisplay: quoteStyle.display,
          quoteVisibility: quoteStyle.visibility,
          quoteOpacity: Number(quoteStyle.opacity),
          quoteReceivesHit: hit === quoteElement || quoteElement.contains(hit),
          clippedBy,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          scrollHeight: document.documentElement.scrollHeight,
        };
      });
      expect(geometry.quoteTop).toBeGreaterThan(geometry.height * 0.55);
      expect(geometry.quoteBottom).toBeLessThan(geometry.navTop);
      expect(geometry.navTop).toBeGreaterThan(geometry.height * 0.8);
      expect(geometry.railDisplay).toBe('flex');
      expect(geometry.railVisibility).toBe('visible');
      expect(geometry.quoteDisplay).not.toBe('none');
      expect(geometry.quoteVisibility).toBe('visible');
      expect(geometry.quoteOpacity).toBeGreaterThan(0);
      expect(geometry.quoteReceivesHit).toBe(true);
      expect(geometry.clippedBy).toEqual([]);
      expect(geometry.scrollWidth).toBe(geometry.clientWidth);
      expect(geometry.scrollHeight).toBeGreaterThanOrEqual(geometry.height);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `test-results/mobile-reviews-${viewport.width}x${viewport.height}.png` });
      await page.screenshot({
        path: `test-results/mobile-reviews-full-${viewport.width}x${viewport.height}.png`,
        fullPage: true,
      });
      expect(catalog.films[0].reviews.length).toBeGreaterThan(0);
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
