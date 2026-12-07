import { test, expect, gotoRoute, waitForAppReady } from './support/fixtures';

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
  { width: 375, height: 667 },
  { width: 375, height: 568 },
] as const;

const reviews = '.testimonial_wrap > .testimonial';
const publicationTarget = '[data-film-target="review-publication"]';
const quoteTarget = '[data-film-target="review-testimonial"]';

interface RevealCall {
  target: string;
  duration: number;
  ease: string;
  stagger?: number;
  yPercent?: number;
  position: number;
}

/** Observe native reveal timelines before bootstrap installs GSAP on window. */
async function addRevealProbe(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const calls: RevealCall[] = [];
    (window as unknown as { __reviewRevealProbe: RevealCall[] }).__reviewRevealProbe = calls;
    let gsapGlobal: unknown;
    Object.defineProperty(window, 'gsap', {
      configurable: true,
      get: () => gsapGlobal,
      set: (value: unknown) => {
        gsapGlobal = value;
        const gsap = value as {
          timeline: (vars?: Record<string, unknown>) => {
            to: (targets: unknown, properties: Record<string, any>, position?: unknown) => unknown;
          };
        };
        const timeline = gsap.timeline;
        gsap.timeline = function (vars) {
          const instance = timeline.call(gsap, vars);
          const to = instance.to;
          instance.to = function (targets, properties, position) {
            const entries = typeof targets === 'string'
              ? [targets]
              : Array.isArray(targets)
                ? targets
                : targets && typeof targets === 'object' && 'length' in targets
                  ? Array.from(targets as ArrayLike<unknown>)
                  : [targets];
            const names = entries.map((target) => {
              const element = typeof target === 'string' ? document.querySelector(target) : target;
              return element instanceof Element
                ? element.getAttribute('data-film-target') ?? element.closest('[data-film-target]')?.getAttribute('data-film-target')
                : null;
            });
            const name = names.find((entry) => entry === 'title' || entry?.startsWith('review-'));
            if (name && properties.yPercent === 0) {
              calls.push({
                target: name,
                duration: properties.duration,
                ease: properties.ease,
                stagger: properties.stagger,
                yPercent: properties.yPercent,
                position: typeof position === 'number' ? position : 0,
              });
            }
            return to.call(instance, targets, properties, position);
          };
          return instance;
        };
      },
    });
  });
}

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

test.describe('mobile reviews frame the active disc without changing the rail', () => {
  test.use({ viewport: VIEWPORTS[0], isMobile: true, hasTouch: true });

  test('reveals both review blocks together on mobile', async ({ page, runtimeErrors }) => {
    test.setTimeout(180_000);
    await addRevealProbe(page);
    await gotoRoute(page, '/');
    await waitForAppReady(page);

    await expect.poll(() => page.evaluate(() => {
      const calls = (window as unknown as { __reviewRevealProbe?: RevealCall[] }).__reviewRevealProbe ?? [];
      return calls.filter((call) => call.target.startsWith('review-')).length;
    })).toBe(6);

    const calls = await page.evaluate(() => (window as unknown as { __reviewRevealProbe: RevealCall[] }).__reviewRevealProbe);
    const reviewCalls = calls.filter((call) => call.target.startsWith('review-'));

    expect(calls.some((call) => call.target === 'title')).toBe(false);
    expect(reviewCalls.map((call) => call.target)).toEqual([
      'review-stars',
      'review-publication',
      'review-testimonial',
      'review-stars',
      'review-publication',
      'review-testimonial',
    ]);
    for (const call of reviewCalls) {
      expect(call).toMatchObject({ duration: 0.7, ease: 'energy', position: 0, stagger: 0 });
    }
    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.consoleErrors).toEqual([]);
  });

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

  test('matches the distinct reference order with balanced spacing and no overlap at phone sizes', async ({ page, catalog }) => {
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

      // Let the existing review entrance transition finish before comparing the composition.
      await page.waitForTimeout(1_400);

      const geometry = await page.evaluate(() => {
        const wrap = document.querySelector<HTMLElement>('.testimonial_wrap')!;
        const cards = Array.from(wrap.querySelectorAll<HTMLElement>(':scope > .testimonial'));
        const nav = document.querySelector<HTMLElement>('.nav-bg')!;
        const box = (element: Element) => {
          const rect = element.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        };
        const reviews = cards.map((card) => {
          const quote = card.querySelector<HTMLElement>('[data-film-target="review-testimonial"]')!;
          const publication = card.querySelector<HTMLElement>('[data-film-target="review-publication"]')!;
          const stars = card.querySelector<HTMLElement>('.testimonial__stars')!;
          return {
            card: box(card),
            quote: box(quote),
            publication: box(publication),
            stars: box(stars),
            quoteLines: Array.from(quote.querySelectorAll<HTMLElement>('[data-review-line]')).map(box),
            quoteFontSize: getComputedStyle(quote).fontSize,
            publicationFontSize: getComputedStyle(publication).fontSize,
            quoteFamily: getComputedStyle(quote).fontFamily,
            quoteWeight: getComputedStyle(quote).fontWeight,
            quoteLineHeight: getComputedStyle(quote).lineHeight,
            starFontSize: getComputedStyle(stars).fontSize,
            starLabel: stars.getAttribute('aria-label'),
          };
        });
        const discCenterY = innerHeight / 2;
        // Conservative mobile disc envelope; the rail itself remains untouched.
        const discHalfHeight = innerWidth * 0.36;
        const discBounds = { top: discCenterY - discHalfHeight, bottom: discCenterY + discHalfHeight };
        const state = (window as unknown as { __reviewFlowProbe?: { before?: { top: number; height: number }; after?: { top: number; height: number } } }).__reviewFlowProbe;
        const textStyle = getComputedStyle(cards[0].querySelector<HTMLElement>('.testimonial__text')!);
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
          reviews,
          discBounds,
          reviewGaps: {
            upper: discBounds.top - reviews[0].card.bottom,
            lower: reviews[1].card.top - discBounds.bottom,
          },
          nav: box(nav),
          flowProbe: state,
          nativeSpacing: {
            cardGap: Number.parseFloat(getComputedStyle(cards[0]).gap),
            cardFont: Number.parseFloat(getComputedStyle(cards[0]).fontSize),
            textGap: Number.parseFloat(textStyle.gap),
            textFont: Number.parseFloat(textStyle.fontSize),
          },
          overflow: Array.from(wrap.querySelectorAll<HTMLElement>('[data-review-line]')).some(
            (line) => line.getBoundingClientRect().width > line.parentElement!.getBoundingClientRect().width + 1
          ),
        };
      });

      expect(geometry.wrapPosition).toBe('absolute');
      expect(geometry.wrapTransform).toBe('none');
      expect(geometry.wrap.top).toBe(0);
      expect(geometry.wrap.height).toBe(viewport.height);
      expect(geometry.heroFrame.height).toBe(viewport.height);
      expect(geometry.canvasFrame.height).toBe(viewport.height);
      expect(geometry.experienceFrame.height).toBeCloseTo(viewport.height * 0.955, 0);
      expect(geometry.documentWidth).toBe(viewport.width);
      expect(geometry.documentHeight).toBeGreaterThanOrEqual(viewport.height);
      expect(geometry.reviews[0].card.width).toBeGreaterThan(0);
      expect(geometry.reviews[1].card.width).toBeGreaterThan(0);
      expect(Math.abs((geometry.reviews[0].card.left + geometry.reviews[0].card.right) / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
      expect(Math.abs((geometry.reviews[1].card.left + geometry.reviews[1].card.right) / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
      expect(geometry.reviews[0].quote.bottom).toBeLessThanOrEqual(geometry.reviews[0].publication.top + 1);
      expect(geometry.reviews[0].publication.bottom).toBeLessThanOrEqual(geometry.reviews[0].stars.top + 1);
      expect(geometry.reviews[1].stars.bottom).toBeLessThanOrEqual(geometry.reviews[1].publication.top + 1);
      expect(geometry.reviews[1].publication.bottom).toBeLessThanOrEqual(geometry.reviews[1].quote.top + 1);
      expect(geometry.reviews[0].card.bottom).toBeLessThanOrEqual(geometry.reviews[1].card.top);
      expect(geometry.reviewGaps.upper).toBeGreaterThanOrEqual(-1);
      expect(geometry.reviewGaps.lower).toBeGreaterThanOrEqual(-1);
      expect(Math.abs(geometry.reviewGaps.upper - geometry.reviewGaps.lower)).toBeLessThanOrEqual(1);
      expect(geometry.reviews[1].card.bottom).toBeLessThan(geometry.nav.top);
      expect(geometry.overflow).toBe(false);
      expect(geometry.nativeSpacing.cardGap / geometry.nativeSpacing.cardFont).toBeCloseTo(1.625, 3);
      expect(geometry.nativeSpacing.textGap / geometry.nativeSpacing.textFont).toBeCloseTo(0.325, 3);
      for (const review of geometry.reviews) {
        expect(review.quoteLines).toHaveLength(2);
        expect(review.quoteLines.every((line) => line.width <= review.quote.width + 1)).toBe(true);
        expect(review.quote.top).toBeGreaterThanOrEqual(geometry.wrap.top);
        expect(review.quote.bottom).toBeLessThan(geometry.nav.top);
      }
      expect(geometry.reviews[0].quoteFontSize).toBe(geometry.reviews[1].quoteFontSize);
      expect(geometry.reviews[0].publicationFontSize).toBe(geometry.reviews[1].publicationFontSize);
      expect(geometry.reviews[0].quoteFamily).toBe(geometry.reviews[1].quoteFamily);
      expect(geometry.reviews[0].quoteWeight).toBe(geometry.reviews[1].quoteWeight);
      expect(geometry.reviews[0].quoteLineHeight).toBe(geometry.reviews[1].quoteLineHeight);
      expect(geometry.reviews[0].starFontSize).toBe(geometry.reviews[1].starFontSize);
      expect(geometry.reviews.map((review) => review.starLabel)).toEqual(
        catalog.films[0].reviews.slice(0, 2).map((review) => `${review.stars} out of 5 stars`)
      );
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
