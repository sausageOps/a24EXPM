import { test, expect, gotoRoute, waitForAppReady } from './support/fixtures';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
] as const;

const reviews = '.testimonial_wrap > .testimonial';
const publicationTarget = '[data-film-target="review-publication"]';
const quoteTarget = '[data-film-target="review-testimonial"]';
const ORIGINAL_REVIEW_TOP: Record<number, number> = {
  375: 645.59375,
  390: 670.96875,
  430: 741.203125,
};

async function addReviewFlowProbe(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const state: { before?: { top: number; height: number }; after?: { top: number; height: number } } = {};
    (window as unknown as { __reviewFlowProbe: typeof state }).__reviewFlowProbe = state;
    let frames = 0;
    const record = () => {
      const section = document.querySelector<HTMLElement>('.testimonial_wrap');
      if (section && getComputedStyle(section).display !== 'none') {
        const box = { top: section.offsetTop, height: section.offsetHeight };
        if (document.documentElement.hasAttribute('data-preload')) state.before = box;
        else if (state.before && !state.after) state.after = box;
      }
      if (!state.after && frames++ < 1800) requestAnimationFrame(record);
    };
    requestAnimationFrame(record);
  });
}

test.describe('mobile reviews reuse the Web and Tablet gallery layout', () => {
  test.use({ viewport: VIEWPORTS[0], isMobile: true, hasTouch: true });

  test('preserves both native review slots, shared production updates, and empty state', async ({ page, catalog, runtimeErrors }) => {
    test.setTimeout(360_000);
    await gotoRoute(page, '/');
    await waitForAppReady(page);

    const firstFilm = catalog.films[0];
    const reviewColumns = page.locator(reviews);
    const wrapper = page.locator('.testimonial_wrap');
    await expect(wrapper).toBeVisible();
    await expect(reviewColumns).toHaveCount(2);
    for (const [index, review] of firstFilm.reviews.slice(0, 2).entries()) {
      const column = reviewColumns.nth(index);
      await expect(column.locator('.testimonial__stars')).toHaveAttribute('aria-label', `${review.stars} out of 5 stars`);
      await expect(column.locator(publicationTarget)).toHaveText(review.publication);
      await expect(column.locator(quoteTarget)).toHaveText(`“${review.testimonial}”`);
      await expect(column.locator(`${quoteTarget} [data-review-line]`)).toHaveCount(2);
    }

    const originalReviews = await reviewColumns.locator(`${publicationTarget}, ${quoteTarget}`).allTextContents();
    await wrapper.dispatchEvent('pointerdown', { pointerId: 91, pointerType: 'touch', isPrimary: true, button: 0, clientX: 320, clientY: 640 });
    await wrapper.dispatchEvent('pointerup', { pointerId: 91, pointerType: 'touch', isPrimary: true, button: 0, clientX: 60, clientY: 640 });
    await expect(reviewColumns.locator(`${publicationTarget}, ${quoteTarget}`)).toHaveText(originalReviews);

    const gallery = page.locator('[data-disc-gallery]');
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(1));
    await expect.poll(() => page.locator('[data-active-film-index]').getAttribute('data-active-film-index')).toBe('1');
    const nextFilm = catalog.films[1];
    if (nextFilm.reviews.length) {
      await expect(wrapper).toBeVisible();
      for (const [index, review] of nextFilm.reviews.slice(0, 2).entries()) {
        const column = reviewColumns.nth(index);
        await expect(column.locator(publicationTarget)).toHaveText(review.publication);
        await expect(column.locator(quoteTarget)).toHaveText(`“${review.testimonial}”`);
      }
    } else {
      await expect(wrapper).toBeHidden();
    }

    // Exercise the native empty-state hook without mutating production review data.
    await gallery.evaluate((element) => element.setAttribute('data-has-reviews', 'false'));
    await expect(wrapper).toBeHidden();
    await gallery.evaluate((element) => (element as HTMLElement & { discGalleryNav: { goTo: (index: number) => void } }).discGalleryNav.goTo(2));
    await expect.poll(() => page.locator('[data-active-film-index]').getAttribute('data-active-film-index')).toBe('2');
    const nextAgain = catalog.films[2];
    if (nextAgain.reviews.length) {
      await expect(wrapper).toBeVisible();
      for (const [index, review] of nextAgain.reviews.slice(0, 2).entries()) {
        await expect(reviewColumns.nth(index).locator(publicationTarget)).toHaveText(review.publication);
      }
    }

    await page.locator('.nav a[href="/television"]').first().click();
    await expect(page).toHaveURL(/\/television\/?$/);
    await waitForAppReady(page);
    const televisionReviews = catalog.television[0].reviews.slice(0, 2);
    await expect(page.locator('.testimonial_wrap')).toBeVisible();
    await expect(page.locator(reviews)).toHaveCount(televisionReviews.length);
    for (const [index, review] of televisionReviews.entries()) {
      await expect(page.locator(reviews).nth(index).locator(publicationTarget)).toHaveText(review.publication);
      await expect(page.locator(reviews).nth(index).locator(quoteTarget)).toHaveText(`“${review.testimonial}”`);
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.consoleErrors).toEqual([]);
  });

  test('captures native review flow, exact two-line quotes, and stable preloader placement at all phone sizes', async ({ page, catalog }) => {
    test.setTimeout(360_000);
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await addReviewFlowProbe(page);
      await gotoRoute(page, '/');
      await page.evaluate(() => document.fonts.ready);
      const wrapper = page.locator('.testimonial_wrap');
      const columns = page.locator(reviews);
      await expect(wrapper).toBeVisible();
      await expect(columns).toHaveCount(2);
      await expect(columns.locator(`${quoteTarget} [data-review-line]`)).toHaveCount(4);

      const geometry = await page.evaluate(() => {
        const wrap = document.querySelector<HTMLElement>('.testimonial_wrap')!;
        const columns = Array.from(wrap.querySelectorAll<HTMLElement>(':scope > .testimonial'));
        const quotes = columns.map((column) => column.querySelector<HTMLElement>(`${'[data-film-target="review-testimonial"]'}`)!);
        const nav = document.querySelector<HTMLElement>('.nav-bg')!;
        const box = (element: Element) => {
          const rect = element.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        };
        const quoteLines = quotes.map((quote) => Array.from(quote.querySelectorAll<HTMLElement>('[data-review-line]')).map(box));
        const state = (window as unknown as { __reviewFlowProbe?: { before?: { top: number; height: number }; after?: { top: number; height: number } } }).__reviewFlowProbe;
        return {
          viewport: { width: innerWidth, height: innerHeight },
          documentWidth: document.documentElement.scrollWidth,
          documentHeight: document.documentElement.scrollHeight,
          wrap: box(wrap),
          heroFrame: box(document.querySelector<HTMLElement>('.hero')!),
          experienceFrame: box(document.querySelector<HTMLElement>('.experience_wrap')!),
          canvasFrame: box(document.querySelector<HTMLElement>('[data-disc-canvas]')!),
          wrapPosition: getComputedStyle(wrap).position,
          wrapTransform: getComputedStyle(wrap).transform,
          columnBoxes: columns.map(box),
          quoteBoxes: quotes.map(box),
          quoteLines,
          quoteFontSizes: quotes.map((quote) => getComputedStyle(quote).fontSize),
          publicationFontSizes: columns.map((column) => getComputedStyle(column.querySelector<HTMLElement>(`[data-film-target="review-publication"]`)!).fontSize),
          quoteFamilies: quotes.map((quote) => getComputedStyle(quote).fontFamily),
          quoteWeights: quotes.map((quote) => getComputedStyle(quote).fontWeight),
          quoteLineHeights: quotes.map((quote) => getComputedStyle(quote).lineHeight),
          starFontSizes: columns.map((column) => getComputedStyle(column.querySelector<HTMLElement>('.testimonial__stars')!).fontSize),
          starLabels: columns.map((column) => column.querySelector('.testimonial__stars')!.getAttribute('aria-label')),
          nativeSpacing: {
            wrapperGap: Number.parseFloat(getComputedStyle(wrap).gap),
            wrapperFont: Number.parseFloat(getComputedStyle(wrap).fontSize),
            cardGap: Number.parseFloat(getComputedStyle(columns[0]).gap),
            cardFont: Number.parseFloat(getComputedStyle(columns[0]).fontSize),
            textGap: Number.parseFloat(getComputedStyle(columns[0].querySelector<HTMLElement>('.testimonial__text')!).gap),
            textFont: Number.parseFloat(getComputedStyle(columns[0].querySelector<HTMLElement>('.testimonial__text')!).fontSize),
          },
          nav: box(nav),
          flowProbe: state,
          overflow: Array.from(wrap.querySelectorAll<HTMLElement>('[data-review-line]')).some((line) => line.getBoundingClientRect().width > line.parentElement!.getBoundingClientRect().width + 1),
        };
      });

      expect(geometry.wrapPosition).toBe('static');
      expect(geometry.wrapTransform).toBe('none');
      expect(geometry.heroFrame.height).toBe(viewport.height);
      expect(geometry.canvasFrame.height).toBe(viewport.height);
      expect(geometry.experienceFrame.height).toBeCloseTo(viewport.height * 0.955, 0);
      expect(geometry.wrap.top).toBeCloseTo(ORIGINAL_REVIEW_TOP[viewport.width] - viewport.height * 0.045, 0);
      expect(geometry.documentWidth).toBe(viewport.width);
      expect(geometry.documentHeight).toBeGreaterThanOrEqual(viewport.height);
      expect(geometry.columnBoxes[0].right).toBeLessThan(geometry.columnBoxes[1].left);
      expect(geometry.columnBoxes[0].width).toBeGreaterThan(0);
      expect(geometry.columnBoxes[1].width).toBeGreaterThan(0);
      expect(geometry.quoteBoxes.every((quote) => quote.bottom < geometry.nav.top)).toBe(true);
      expect(geometry.overflow).toBe(false);
      expect(geometry.nativeSpacing.wrapperGap / geometry.nativeSpacing.wrapperFont).toBeCloseTo(0.5, 3);
      expect(geometry.nativeSpacing.cardGap / geometry.nativeSpacing.cardFont).toBeCloseTo(1.625, 3);
      expect(geometry.nativeSpacing.textGap / geometry.nativeSpacing.textFont).toBeCloseTo(0.325, 3);
      for (let index = 0; index < 2; index += 1) {
        expect(geometry.quoteLines[index]).toHaveLength(2);
        expect(geometry.quoteFontSizes[index]).toBe(geometry.quoteFontSizes[0]);
        expect(geometry.publicationFontSizes[index]).toBe(geometry.publicationFontSizes[0]);
        expect(geometry.quoteFamilies[index]).toBe(geometry.quoteFamilies[0]);
        expect(geometry.quoteWeights[index]).toBe(geometry.quoteWeights[0]);
        expect(geometry.quoteLines[index].every((line) => line.width <= geometry.quoteBoxes[index].width + 1)).toBe(true);
        expect(geometry.quoteBoxes[index].top).toBeGreaterThan(geometry.wrap.top);
        expect(geometry.quoteBoxes[index].bottom).toBeLessThan(geometry.nav.top);
      }
      expect(geometry.starLabels).toEqual(catalog.films[0].reviews.slice(0, 2).map((review) => `${review.stars} out of 5 stars`));
      expect(geometry.flowProbe?.before).toBeDefined();
      expect(geometry.flowProbe?.after).toBeDefined();
      expect(Math.abs(geometry.flowProbe!.before!.top - geometry.flowProbe!.after!.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.flowProbe!.before!.height - geometry.flowProbe!.after!.height)).toBeLessThanOrEqual(1);

      await page.screenshot({ path: `test-results/mobile-reviews-${viewport.width}x${viewport.height}.png` });
      expect(catalog.films[0].reviews.length).toBeGreaterThanOrEqual(2);
    }
  });
});

test.describe('mobile review presentation stays separate from Web and Tablet reviews', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('keeps Web and Tablet review layout and content unchanged', async ({ page, catalog }) => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }]) {
      await page.setViewportSize(viewport);
      await gotoRoute(page, '/');
      await waitForAppReady(page);
      await expect(page.locator('.testimonial_wrap')).not.toHaveCSS('display', 'none');
      await expect(page.locator(reviews)).toHaveCount(2);
      for (const [index, review] of catalog.films[0].reviews.slice(0, 2).entries()) {
        await expect(page.locator(reviews).nth(index).locator(publicationTarget)).toHaveText(review.publication);
        await expect(page.locator(reviews).nth(index).locator(quoteTarget)).toHaveText(`“${review.testimonial}”`);
      }
    }
  });
});
