/**
 * Responsive regression tests.
 *
 * Each page is loaded fresh at representative mobile, tablet and desktop
 * viewports (the CSS breakpoints are 479, 767 and 991 px, so every band is
 * covered on both sides). Assertions are measured from real browser geometry:
 * the page must not scroll sideways, navigation and content must stay inside
 * the viewport, text must not be cut off, and the WebGL stage must fill its
 * container. Mobile and tablet contexts emulate touch devices so
 * `pointer: coarse` styles apply.
 *
 * Geometry is checked with soft assertions: a failing test lists every element
 * that escaped the viewport instead of stopping at the first one.
 */
import type { Page } from '@playwright/test';
import { test, expect, gotoRoute } from './support/fixtures';
import {
  VIEWPORTS,
  REPRESENTATIVE_VIEWPORTS,
  boxOf,
  documentOverflow,
  elementsEscapingViewport,
  horizontallyClippedText,
  type Viewport,
} from './support/layout';

const PRODUCTION_ROUTE = '/production/everything-everywhere-all-at-once';
const PRODUCTION_SLUG = 'everything-everywhere-all-at-once';

const contextFor = (viewport: Viewport) => ({
  viewport: { width: viewport.width, height: viewport.height },
  hasTouch: viewport.kind !== 'desktop',
  isMobile: viewport.kind === 'mobile',
});

/** Shared invariants that must hold on every page at every size. */
async function expectNoHorizontalOverflow(page: Page, viewport: Viewport): Promise<void> {
  const overflow = await documentOverflow(page);
  expect.soft(overflow.viewportWidth, 'layout viewport equals the device width').toBe(viewport.width);
  expect.soft(overflow.horizontalScroll, `page scrolls sideways: ${JSON.stringify(overflow)}`).toBe(0);
}

interface NavItem {
  name: string;
  link: string;
  /** The visible part of the link (text or logo). */
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { name: 'logo', link: 'a.nav-logo', label: 'a.nav-logo .a24-logo' },
  { name: 'Films', link: 'a.nav-link[href="/"]', label: 'a.nav-link[href="/"] .nav-link__label' },
  {
    name: 'Television',
    link: 'a.nav-link[href="/television"]',
    label: 'a.nav-link[href="/television"] .nav-link__label',
  },
];
const INDEX_ITEM: NavItem = {
  name: 'Index',
  link: '[data-dropdown-toggle]',
  label: '[data-dropdown-toggle] .nav-link__label',
};

interface NavMeasurement {
  name: string;
  link: { left: number; top: number; right: number; bottom: number } | null;
  label: { left: number; top: number; right: number; bottom: number } | null;
  /** Does a tap on the centre of the label reach this link? */
  hit: boolean;
}

async function measureNavigation(
  page: Page,
  items: NavItem[]
): Promise<{ revealing: boolean; diag: Record<string, unknown>; items: NavMeasurement[] }> {
  return page.evaluate((items) => {
    const round = (box: DOMRect) => ({
      left: Math.round(box.left),
      top: Math.round(box.top),
      right: Math.round(box.right),
      bottom: Math.round(box.bottom),
    });
    const nav = document.querySelector('nav');
    const list = document.querySelector('.nav-center__list');
    const diag = {
      dockVar: (nav as HTMLElement | null)?.style.getPropertyValue('--nav-dock-width') ?? '',
      navBox: nav ? round(nav.getBoundingClientRect()) : null,
      listBox: list ? round(list.getBoundingClientRect()) : null,
      dropdown: nav?.getAttribute('data-nav-dropdown') ?? '',
      li: Array.from(document.querySelectorAll('.nav-center__list > li')).map((li) => {
        const cs = getComputedStyle(li);
        return {
          w: (li as HTMLElement).offsetWidth,
          d: cs.display,
          v: cs.visibility,
          t: (li.textContent ?? '').trim().slice(0, 12),
        };
      }),
    };
    return {
      revealing: nav?.hasAttribute('data-nav-revealing') ?? true,
      diag,
      items: items.map((item) => {
        const link = document.querySelector(item.link);
        const label = document.querySelector(item.label);
        const labelBox = label?.getBoundingClientRect();
        let hit = false;
        if (link && labelBox && labelBox.width > 0) {
          const target = document.elementFromPoint(
            labelBox.left + labelBox.width / 2,
            labelBox.top + labelBox.height / 2
          );
          hit = !!target && (target === link || link.contains(target));
        }
        return {
          name: item.name,
          link: link ? round(link.getBoundingClientRect()) : null,
          label: labelBox ? round(labelBox) : null,
          hit,
        };
      }),
    };
  }, items);
}

/**
 * The navigation bar animates into its docked position after a page becomes
 * interactive, and the runtime re-measures the dock once web fonts resolve
 * (experienceCore init: `re()` runs immediately, then again from the
 * `document.fonts.ready` callback). Two transient states can look "settled"
 * while being wrong:
 *   • the pre-font layout (fallback metrics squeeze the labels), and
 *   • a mid-reveal layout (the dock reveal is tween-driven; under software
 *     rendering its frame updates can stall longer than a stillness window).
 * So wait for the explicit readiness signals — fonts resolved, nav
 * initialised, and NO `data-nav-revealing` (the runtime removes it when the
 * reveal tween completes) — and only count stillness samples taken while the
 * reveal is finished.
 */
async function settledNavigation(
  page: Page,
  items: NavItem[]
): Promise<{ revealing: boolean; diag: Record<string, unknown>; items: NavMeasurement[] }> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForFunction(() => {
    const nav = document.querySelector('nav');
    return !!nav && nav.getAttribute('data-navigation-init') === 'true';
  });
  // The runtime's nav reveal/measure is deferred in 500 ms increments while its
  // internal busy flag is set, and `data-nav-revealing` only appears once that
  // deferred reveal actually starts. The nav's loading indicator li
  // (aria-hidden="false" while pending) is dismissed by the same reveal body
  // that performs the final dock measure, so its absence proves the final
  // measure has run — where it was ever shown. Together with a stillness window
  // longer than the 500 ms retry cadence this closes the "reveal hasn't
  // started yet" gap without loosening any assertion.
  await page.waitForFunction(() => document.querySelectorAll('.nav-center__list > li[aria-hidden="false"]').length === 0);
  let previous = '';
  let unchanged = 0;
  await expect
    .poll(
      async () => {
        const state = await measureNavigation(page, items);
        const current = JSON.stringify(state);
        unchanged = current === previous && !state.revealing ? unchanged + 1 : 0;
        previous = current;
        return unchanged;
      },
      // Software rendering can stall for several hundred milliseconds, so one
      // unchanged sample is not proof of rest: require 2.5 s of stillness —
      // longer than the runtime's own 500 ms deferred-reveal retry cadence.
      { message: 'navigation stops moving (and the reveal finished)', intervals: [250], timeout: 45_000 }
    )
    .toBeGreaterThanOrEqual(10);
  return JSON.parse(previous) as {
    revealing: boolean;
    diag: Record<string, unknown>;
    items: NavMeasurement[];
  };
}

async function expectNavigationFits(page: Page, viewport: Viewport, hasIndex: boolean): Promise<void> {
  const items = hasIndex ? [...NAV_ITEMS, INDEX_ITEM] : NAV_ITEMS;
  for (const item of items) {
    await expect.soft(page.locator(item.link), `${item.name} is visible`).toBeVisible();
  }
  const settled = await settledNavigation(page, items);
  const measured = settled.items;
  const diag = `diag ${JSON.stringify(settled.diag)}`;

  for (const item of measured) {
    expect.soft(item.link, `${item.name} link exists`).not.toBeNull();
    expect.soft(item.label, `${item.name} label exists`).not.toBeNull();
    if (!item.link || !item.label) continue;
    const where = `${item.name} ${JSON.stringify(item.link)}`;
    expect.soft(item.link.left, `${where} left edge`).toBeGreaterThanOrEqual(0);
    expect.soft(item.link.right, `${where} right edge`).toBeLessThanOrEqual(viewport.width);
    expect.soft(item.link.top, `${where} top edge`).toBeGreaterThanOrEqual(0);
    expect.soft(item.link.bottom, `${where} is in the first screen`).toBeLessThanOrEqual(viewport.height);
    expect.soft(item.label.right - item.label.left, `${item.name} label width`).toBeGreaterThan(0);
    expect.soft(item.label.bottom - item.label.top, `${item.name} label height`).toBeGreaterThan(0);
    // Usable: tapping the visible label reaches this link, i.e. nothing covers it.
    expect.soft(item.hit, `${item.name}: a tap on its label reaches the link — ${diag}`).toBe(true);
  }

  // Readable: the visible labels never overlap each other.
  for (let i = 0; i < measured.length; i += 1) {
    for (let j = i + 1; j < measured.length; j += 1) {
      const a = measured[i].label;
      const b = measured[j].label;
      if (!a || !b) continue;
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      expect
        .soft(
          overlapX > 1 && overlapY > 1,
          `${measured[i].name} label ${JSON.stringify(a)} overlaps ${measured[j].name} label ` +
            `${JSON.stringify(b)} by ${overlapX}×${overlapY}px — ${diag}`
        )
        .toBe(false);
    }
  }
  const labels = await elementsEscapingViewport(page, '.nav-link__label, .a24-logo');
  expect.soft(labels, 'navigation labels inside the viewport').toEqual([]);
}

for (const viewport of VIEWPORTS) {
  test.describe(`responsive — ${viewport.name}`, () => {
    test.use(contextFor(viewport));

    test('films gallery fits the viewport', async ({ page, runtimeErrors }) => {
      await gotoRoute(page, '/');
      await expectNoHorizontalOverflow(page, viewport);
      await expectNavigationFits(page, viewport, true);

      // The WebGL stage exists once and fills the gallery without overflowing.
      const canvas = page.locator('[data-disc-canvas] canvas');
      await expect(canvas).toHaveCount(1);
      const canvasBox = await boxOf(page, '[data-disc-canvas] canvas');
      expect.soft(canvasBox).not.toBeNull();
      expect.soft(canvasBox!.left).toBeGreaterThanOrEqual(-1);
      expect.soft(canvasBox!.right).toBeLessThanOrEqual(viewport.width + 1);
      expect.soft(canvasBox!.width).toBeGreaterThan(viewport.width * 0.9);
      expect.soft(canvasBox!.height).toBeGreaterThan(viewport.height * 0.5);
      // The drawing buffer keeps the element's aspect ratio (no stretching).
      const buffer = await canvas.evaluate((el) => {
        const c = el as HTMLCanvasElement;
        return { width: c.width, height: c.height };
      });
      expect.soft(buffer.width).toBeGreaterThan(0);
      expect.soft(buffer.height).toBeGreaterThan(0);
      expect.soft(Math.abs(buffer.width / buffer.height - canvasBox!.width / canvasBox!.height)).toBeLessThan(
        0.02
      );

      // The active film's title and the live status are readable on screen.
      const activeItem = page.locator('[data-film-item][data-film-status="active"]');
      await expect(activeItem).toHaveCount(1);
      const escaping = await elementsEscapingViewport(
        page,
        '[data-film-item][data-film-status="active"] [data-film-target], [data-disc-prev], [data-disc-next]'
      );
      expect.soft(escaping, 'gallery text and controls inside the viewport').toEqual([]);

      // Keyboard navigation still works at this size.
      await page.locator('[data-disc-gallery]').focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-active-film-index', '1');
      await expectNoHorizontalOverflow(page, viewport);
      expect.soft(runtimeErrors.pageErrors).toEqual([]);
    });

    test('production page content fits the viewport', async ({ page, catalog, runtimeErrors }) => {
      const production = catalog.bySlug(PRODUCTION_SLUG);
      await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
      await expectNoHorizontalOverflow(page, viewport);
      // Production pages show logo, Films and Television; the Index list is a
      // gallery feature and its button is not displayed here at any size.
      await expectNavigationFits(page, viewport, false);
      await expect.soft(page.locator('[data-dropdown-toggle]')).toBeHidden();

      // The (long) title is fully inside the viewport and not cut off.
      const title = page.locator('section[data-production-hero] h1');
      await expect(title).toHaveText(production.title);
      const titleBox = await boxOf(page, 'section[data-production-hero] h1');
      expect.soft(titleBox!.left).toBeGreaterThanOrEqual(0);
      expect.soft(titleBox!.right).toBeLessThanOrEqual(viewport.width);
      expect.soft(titleBox!.width).toBeGreaterThan(0);

      const textSelectors = [
        'section[data-production-hero] h1',
        '.production__credits *',
        '.production-metadata__item',
        '.production__cta a',
        '[data-trailer-src]',
        '.description__synopsis p',
        '.description__awards > p',
        '[data-scroll-next-title]',
      ].join(', ');
      expect.soft(
        await elementsEscapingViewport(page, textSelectors),
        'production content inside the viewport'
      ).toEqual([]);
      expect.soft(
        await horizontallyClippedText(
          page,
          'section[data-production-hero] h1, .description__synopsis p, .production-metadata__item'
        ),
        'no text is cut off horizontally'
      ).toEqual([]);

      // Images never exceed the viewport width.
      expect.soft(await elementsEscapingViewport(page, 'main img'), 'images inside the viewport').toEqual([]);

      // Primary actions are reachable: in the page and tall enough to tap.
      // Up to 991px the runtime moves the "watch" links out of the hero into
      // a touch-friendly row (`.production__cta-touch`) and hides the original,
      // so the reachable call to action is whichever of the two is displayed.
      const callToAction = page
        .locator('.production__cta a, .production__cta-touch a')
        .filter({ visible: true });
      await expect(callToAction.first(), 'a visible call to action exists').toBeVisible();
      for (const target of [callToAction.first(), page.locator('[data-trailer-src]').first()]) {
        const selector = await target.evaluate(
          (element) => `${element.tagName.toLowerCase()}.${element.className}`
        );
        await target.scrollIntoViewIfNeeded();
        await expect(target).toBeVisible();
        const box = await target.boundingBox();
        expect.soft(box, selector).not.toBeNull();
        expect.soft(box!.x).toBeGreaterThanOrEqual(0);
        expect.soft(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
        expect.soft(box!.height, `${selector} tap height`).toBeGreaterThanOrEqual(24);
      }

      // Scrolling to the end keeps the layout intact (next-production shelf).
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expectNoHorizontalOverflow(page, viewport);
      expect.soft(runtimeErrors.pageErrors).toEqual([]);
    });
  });
}

for (const viewport of REPRESENTATIVE_VIEWPORTS) {
  test.describe(`responsive — ${viewport.name} (secondary pages and overlays)`, () => {
    test.use(contextFor(viewport));

    test('television gallery fits the viewport', async ({ page }) => {
      await gotoRoute(page, '/television');
      await expectNoHorizontalOverflow(page, viewport);
      await expectNavigationFits(page, viewport, true);
      await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);
      const canvasBox = await boxOf(page, '[data-disc-canvas] canvas');
      expect.soft(canvasBox!.right).toBeLessThanOrEqual(viewport.width + 1);
      expect.soft(canvasBox!.width).toBeGreaterThan(viewport.width * 0.9);
    });

    test('404 page fits the viewport', async ({ page }) => {
      const response = await page.goto('/definitely-not-a-route', { waitUntil: 'load' });
      expect.soft(response?.status()).toBe(404);
      await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-ready', 'true');
      await expectNoHorizontalOverflow(page, viewport);
      await expectNavigationFits(page, viewport, false);
      await expect(page.locator('[data-scroll-next-title]')).toBeVisible();
      expect.soft(
        await elementsEscapingViewport(page, '[data-scroll-next-title], [data-scroll-next-title] *'),
        '404 title inside the viewport'
      ).toEqual([]);
    });

    test('Index dropdown opens inside the viewport and every entry is reachable', async ({
      page,
      catalog,
    }) => {
      await gotoRoute(page, '/');
      const toggle = page.locator('[data-dropdown-toggle]');
      await toggle.click();
      await expect(page.locator('[data-nav-dropdown]')).toHaveAttribute('data-nav-dropdown', 'open');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');

      const panel = await boxOf(page, '.nav-dropdown');
      expect.soft(panel).not.toBeNull();
      expect.soft(panel!.left).toBeGreaterThanOrEqual(-1);
      expect.soft(panel!.right).toBeLessThanOrEqual(viewport.width + 1);
      expect.soft(panel!.width).toBeGreaterThan(0);
      await expectNoHorizontalOverflow(page, viewport);

      const links = page.locator('.nav-dropdown__link');
      await expect(links).toHaveCount(catalog.films.length);
      expect.soft(
        await elementsEscapingViewport(page, '.nav-dropdown__link, .nav-dropdown__link-label'),
        'dropdown entries inside the viewport'
      ).toEqual([]);

      // The last entry can be brought on screen (the list scrolls if needed).
      const last = links.last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeVisible();
      const lastBox = await last.boundingBox();
      expect.soft(lastBox!.y).toBeGreaterThanOrEqual(0);
      expect.soft(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(viewport.height + 1);
    });

    test('trailer lightbox covers the viewport and keeps its controls on screen', async ({ page }) => {
      await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
      const trigger = page.locator('[data-trailer-src]');
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      const lightbox = page.locator('[data-trailer-lightbox]');
      await expect(lightbox).toHaveAttribute('data-trailer-status', 'open');

      const box = await boxOf(page, '[data-trailer-lightbox]');
      expect.soft(box!.left).toBeLessThanOrEqual(1);
      expect.soft(box!.top).toBeLessThanOrEqual(1);
      expect.soft(box!.right).toBeGreaterThanOrEqual(viewport.width - 1);
      expect.soft(box!.bottom).toBeGreaterThanOrEqual(viewport.height - 1);
      expect.soft(box!.right).toBeLessThanOrEqual(viewport.width + 1);

      for (const selector of [
        '[data-trailer-close]',
        '[data-trailer-control="playpause"]',
        '[data-trailer-control="mute"]',
        '[data-trailer-control="fullscreen"]',
      ]) {
        const controlBox = await boxOf(page, selector);
        expect.soft(controlBox, selector).not.toBeNull();
        expect.soft(controlBox!.width, `${selector} width`).toBeGreaterThan(0);
        expect.soft(controlBox!.left, `${selector} left`).toBeGreaterThanOrEqual(0);
        expect.soft(controlBox!.right, `${selector} right`).toBeLessThanOrEqual(viewport.width);
        expect.soft(controlBox!.top, `${selector} top`).toBeGreaterThanOrEqual(0);
        expect.soft(controlBox!.bottom, `${selector} bottom`).toBeLessThanOrEqual(viewport.height);
      }
      await expectNoHorizontalOverflow(page, viewport);

      await page.keyboard.press('Escape');
      await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
    });
  });
}

test.describe('responsive — live resize and orientation change', () => {
  test('the gallery adapts when the window is resized without reloading', async ({
    page,
    runtimeErrors,
  }) => {
    await gotoRoute(page, '/');
    const sizes = [
      { width: 1440, height: 900 },
      { width: 820, height: 1180 },
      { width: 390, height: 844 },
      { width: 844, height: 390 }, // phone rotated to landscape
      { width: 1440, height: 900 },
    ];
    for (const size of sizes) {
      await page.setViewportSize(size);
      // The renderer resizes on the next frames; wait for the buffer to follow.
      await expect
        .poll(
          async () => {
            const box = await boxOf(page, '[data-disc-canvas] canvas');
            return box ? Math.round(box.width) : 0;
          },
          { message: `canvas follows a ${size.width}px wide window` }
        )
        .toBeGreaterThan(size.width * 0.9);
      const box = await boxOf(page, '[data-disc-canvas] canvas');
      expect.soft(box!.right).toBeLessThanOrEqual(size.width + 1);
      const overflow = await documentOverflow(page);
      expect.soft(overflow.horizontalScroll, `${size.width}x${size.height}`).toBe(0);
      await expect(page.locator('[data-disc-canvas] canvas')).toHaveCount(1);
    }
    // Still interactive after the resizes, with a single scene.
    await page.locator('[data-disc-gallery]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-disc-gallery]')).toHaveAttribute('data-active-film-index', '1');
    expect.soft(runtimeErrors.pageErrors).toEqual([]);
  });
});
