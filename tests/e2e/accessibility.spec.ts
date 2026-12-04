/**
 * Accessibility tests.
 *
 * Two layers:
 *   1. axe-core scans (WCAG 2.0–2.2 A/AA + best practices) of every page type
 *      and of the two overlay states, compared against the explicit known
 *      findings list in support/a11y.ts (see the policy there).
 *   2. Hand-written checks axe cannot make: document structure, accessible
 *      names, keyboard reachability and order, visible focus, modal focus
 *      management and live-region announcements.
 */
import type { Page } from '@playwright/test';
import { test, expect, gotoRoute } from './support/fixtures';
import { compareWithKnown, scan, type ScanState } from './support/a11y';

const PRODUCTION_ROUTE = '/production/tony';

async function expectScanMatchesKnown(page: Page, state: ScanState): Promise<void> {
  const findings = await scan(page, state);
  const { unexpected, resolved } = compareWithKnown(state, findings);
  expect(
    unexpected,
    `undocumented accessibility violations on "${state}":\n${JSON.stringify(unexpected, null, 2)}`
  ).toEqual([]);
  expect(
    resolved,
    `"${state}": these documented findings no longer occur — remove them from KNOWN_FINDINGS`
  ).toEqual([]);
}

/** Focus ring facts for the currently focused element. */
async function focusIndicator(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const style = getComputedStyle(el);
    const outlineWidth = parseFloat(style.outlineWidth) || 0;
    return {
      tag: el.tagName.toLowerCase(),
      text: (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: style.outlineStyle,
      outlineWidth,
      boxShadow: style.boxShadow,
      hasIndicator:
        (style.outlineStyle !== 'none' && outlineWidth > 0) || (style.boxShadow !== 'none' && style.boxShadow !== ''),
    };
  });
}

/**
 * The gallery's text (starring line, review quotes) animates in after the
 * intro. The runtime splits each paragraph into line elements for that
 * animation and restores the plain paragraph afterwards. Wait for the intro
 * overlay to release the gallery and for any SplitText-created `aria-label` to
 * be gone, so a scan always sees the settled state.
 */
async function waitForGalleryTextSettled(page: Page): Promise<void> {
  await expect(page.locator('[data-disc-preloading]')).toHaveCount(0, { timeout: 60_000 });
  await expect(
    page.locator('p[aria-label]'),
    'gallery text has finished animating (split text restored)'
  ).toHaveCount(0, { timeout: 60_000 });
}

test.describe('accessibility — automated scans (axe-core)', () => {
  test('films gallery', async ({ page }) => {
    await gotoRoute(page, '/');
    await waitForGalleryTextSettled(page);
    await expectScanMatchesKnown(page, 'films');
  });

  test('television gallery', async ({ page }) => {
    await gotoRoute(page, '/television');
    await waitForGalleryTextSettled(page);
    await expectScanMatchesKnown(page, 'television');
  });

  test('split gallery text stays readable without putting aria-label on paragraphs', async ({
    page,
  }) => {
    // `aria-label` is not allowed on an element with no role such as <p>
    // (axe: aria-prohibited-attr), and the old auto-generated labels also
    // joined separate lines without a space. The runtime now splits with
    // SplitText's `aria: "none"`: the real line text remains exposed, with
    // no prohibited attribute and no synthetic name.
    await page.addInitScript(() => {
      const state = { labelled: new Set<string>(), lines: new Set<string>() };
      (window as unknown as { __a24SplitText: typeof state }).__a24SplitText = state;
      new MutationObserver(() => {
        for (const element of Array.from(document.querySelectorAll('p[aria-label]'))) {
          state.labelled.add(element.getAttribute('data-film-target') ?? element.className);
        }
        for (const line of Array.from(document.querySelectorAll('.disc-line'))) {
          if (line.getAttribute('aria-hidden') !== 'true') {
            state.lines.add((line.textContent ?? '').replace(/\s+/g, ' ').trim());
          }
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-label'] });
    });
    await gotoRoute(page, '/');
    await waitForGalleryTextSettled(page);

    const split = await page.evaluate(() => {
      const state = (window as unknown as {
        __a24SplitText: { labelled: Set<string>; lines: Set<string> };
      }).__a24SplitText;
      return { labelled: [...state.labelled], lines: [...state.lines] };
    });
    expect(split.labelled).toEqual([]);
    expect(split.lines.length, 'the split lines were exposed to assistive technology').toBeGreaterThan(0);
    await expect(page.locator('p[aria-label]')).toHaveCount(0);
  });

  test('production page', async ({ page }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    // Scan the complete page: the next-production shelf at the bottom is built
    // lazily, so bring it on screen and wait for it before scanning.
    const shelf = page.locator('section[data-scroll-next]');
    await shelf.scrollIntoViewIfNeeded();
    await expect(shelf).toHaveAttribute('data-scroll-next-ready', 'true');
    await expect(page.locator('[data-scroll-next-link]')).toHaveAttribute('aria-label', /\S/);
    await expectScanMatchesKnown(page, 'production');
  });

  test('404 page', async ({ page }) => {
    await page.goto('/definitely-not-a-route', { waitUntil: 'load' });
    await expect(page.locator('[data-scroll-next]')).toHaveAttribute('data-scroll-next-ready', 'true');
    await expect(page.locator('a.nav-logo')).toHaveAccessibleName('A24 home');
    await expectScanMatchesKnown(page, 'not-found');
  });

  test('the production shelf link and credit expose their visible text as the accessible name', async ({
    page,
    catalog,
  }) => {
    for (const slug of ['tony', 'beef']) {
      const production = catalog.bySlug(slug);
      await gotoRoute(page, `/production/${slug}`, { gallery: false });
      const shelf = page.locator('section[data-scroll-next]');
      await shelf.scrollIntoViewIfNeeded();
      await expect(shelf).toHaveAttribute('data-scroll-next-ready', 'true');

      const link = shelf.locator('[data-scroll-next-link]');
      await expect(link).toHaveAttribute('aria-label', /^Next (film|show): \S/);
      const href = await link.getAttribute('href');
      const nextSlug = href?.split('/').filter(Boolean).pop() ?? '';
      const next = catalog.bySlug(nextSlug);
      const expectedKicker = production.category === 'Film' ? 'Next film' : 'Next show';
      // The production shelf link is a runtime hit target and is display:none
      // in this non-random layout; the attribute still has to be well formed
      // (it used to be ": Marty Supreme"). The visible, focusable credit link
      // below is the one whose accessible name a visitor actually encounters.
      await expect(link).toHaveAttribute('aria-label', `${expectedKicker}: ${next.title}`);

      const credit = shelf.locator('[data-scroll-next-credit]');
      await expect(credit).not.toHaveAttribute('aria-label', /.*/);
      const visible = (await credit.innerText()).replace(/\s+/g, ' ').trim();
      await expect(credit).toHaveAccessibleName(visible, { ignoreCase: true });
      expect(visible.toLowerCase()).toContain('by ravi');
    }
  });

  test('films gallery with the Index dropdown open', async ({ page }) => {
    await gotoRoute(page, '/');
    await page.locator('[data-dropdown-toggle]').click();
    await expect(page.locator('[data-nav-dropdown]')).toHaveAttribute('data-nav-dropdown', 'open');
    await expectScanMatchesKnown(page, 'films-dropdown-open');
  });

  test('production page with the trailer lightbox open', async ({ page }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute('data-trailer-status', 'open');
    await expectScanMatchesKnown(page, 'production-trailer-open');
  });
});

test.describe('accessibility — document structure', () => {
  for (const { route, gallery, kind } of [
    { route: '/', gallery: true, kind: 'films' },
    { route: PRODUCTION_ROUTE, gallery: false, kind: 'production' },
  ]) {
    test(`${kind}: language, title, landmarks and a single h1`, async ({ page }) => {
      await gotoRoute(page, route, { gallery });
      await expect(page.locator('html')).toHaveAttribute('lang', /^en/);
      expect((await page.title()).trim().length).toBeGreaterThan(0);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('nav')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveCount(1);
      expect((await page.locator('h1').innerText()).trim().length).toBeGreaterThan(0);

      // Every image has an alt attribute (empty is valid for decoration).
      const missingAlt = await page.locator('img:not([alt])').count();
      expect(missingAlt, 'images without an alt attribute').toBe(0);

      // Every link and button exposed to assistive technology has a name.
      const unnamed = await page.evaluate(() => {
        const hidden = (el: Element) => {
          for (let node: Element | null = el; node; node = node.parentElement) {
            if (node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('inert')) return true;
            const style = getComputedStyle(node);
            if (style.display === 'none' || style.visibility === 'hidden') return true;
          }
          return false;
        };
        return Array.from(document.querySelectorAll('a[href], button'))
          .filter((el) => !hidden(el))
          .filter((el) => {
            const name =
              el.getAttribute('aria-label') ||
              (el.getAttribute('aria-labelledby') &&
                document.getElementById(el.getAttribute('aria-labelledby') as string)?.textContent) ||
              el.textContent ||
              el.querySelector('img[alt]')?.getAttribute('alt') ||
              el.getAttribute('title') ||
              '';
            return name.replace(/\s+/g, ' ').trim().length === 0;
          })
          .map((el) => el.outerHTML.slice(0, 120));
      });
      expect(unnamed, 'links/buttons without an accessible name').toEqual([]);
    });
  }

  test('the current page is announced in the navigation', async ({ page }) => {
    await gotoRoute(page, '/');
    await expect(page.locator('a.nav-link[href="/"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('a.nav-link[href="/television"]')).not.toHaveAttribute('aria-current', /.*/);
    await gotoRoute(page, '/television');
    await expect(page.locator('a.nav-link[href="/television"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('a.nav-link[href="/"]')).not.toHaveAttribute('aria-current', /.*/);
  });
});

test.describe('accessibility — keyboard', () => {
  /** Press Tab `count` times and return the elements that received focus.
   *  (At the end of a cycle focus leaves the document for the browser UI;
   *  that stop has no element and is skipped.) */
  async function tabStops(page: Page, count: number) {
    const stops: NonNullable<Awaited<ReturnType<typeof focusIndicator>>>[] = [];
    for (let i = 0; i < count; i += 1) {
      await page.keyboard.press('Tab');
      const info = await focusIndicator(page);
      if (info) stops.push(info);
    }
    return stops;
  }

  test('Tab order: navigation, Index entries (opened by focus), then the gallery', async ({
    page,
    catalog,
  }) => {
    await gotoRoute(page, '/');
    const stops = await tabStops(page, 20);
    const labels = stops.map((stop) => `${stop.tag}:${stop.text}`);
    // Reaching the Index button with the keyboard opens its list, so its
    // entries follow it in the tab order, in catalog order; the gallery is next.
    const expected = [
      'a:A24 home',
      'a:Films',
      'a:Television',
      `button:Index${catalog.films.length}`,
      ...catalog.films.map((film) => `a:${`${film.title}${film.releaseYear}`.slice(0, 40)}`),
      'section:Film disc gallery',
    ];
    expect(labels.slice(0, expected.length)).toEqual(expected);
  });

  test('navigation links and the Index button show a visible focus indicator', async ({ page }) => {
    await gotoRoute(page, '/');
    const stops = await tabStops(page, 8);
    const navigation = stops.filter((stop) => stop.tag === 'a' || stop.tag === 'button');
    expect(navigation.length, 'navigation stops reached').toBeGreaterThanOrEqual(4);
    for (const stop of navigation) {
      expect(stop.focusVisible, `${stop.tag} "${stop.text}" matches :focus-visible`).toBe(true);
      expect(stop.hasIndicator, `${stop.tag} "${stop.text}" has an outline or shadow`).toBe(true);
      expect(stop.outlineWidth, `${stop.tag} "${stop.text}" outline width`).toBeGreaterThanOrEqual(1);
    }
  });

  test('the focusable gallery shows a visible keyboard focus indicator', async ({ page }) => {
    await gotoRoute(page, '/');
    const stops = await tabStops(page, 20);
    const gallery = stops.find((stop) => stop.tag === 'section');
    expect(gallery, 'the gallery is reachable with Tab').toBeDefined();
    expect(gallery!.focusVisible).toBe(true);
    expect(gallery!.hasIndicator).toBe(true);
    expect(gallery!.outlineStyle).not.toBe('none');
    expect(gallery!.outlineWidth).toBeGreaterThanOrEqual(1);
  });

  test('the gallery is a focusable, named carousel that announces the active film', async ({
    page,
    catalog,
  }) => {
    await gotoRoute(page, '/');
    const gallery = page.locator('[data-disc-gallery]');
    await expect(gallery).toHaveAttribute('tabindex', '0');
    await expect(gallery).toHaveAttribute('role', 'group');
    await expect(gallery).toHaveAttribute('aria-roledescription', 'carousel');
    await expect(gallery).toHaveAttribute('aria-label', /\S/);
    // The keyboard instructions it points to exist and are not empty.
    const describedBy = (await gallery.getAttribute('aria-describedby')) ?? '';
    expect(describedBy, 'aria-describedby is set').not.toBe('');
    const help = await page.evaluate(
      (id) => (document.getElementById(id)?.textContent ?? '').trim(),
      describedBy
    );
    expect(help.length, 'the described-by element has text').toBeGreaterThan(0);
    const shortcuts = (await gallery.getAttribute('aria-keyshortcuts')) ?? '';
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter']) {
      expect(shortcuts.split(/\s+/), `aria-keyshortcuts lists ${key}`).toContain(key);
    }

    const live = page.locator('[data-disc-gallery] p[aria-live="polite"][aria-atomic="true"]');
    await gallery.focus();
    await page.keyboard.press('ArrowRight');
    await expect(live).toHaveText(`${catalog.films[1].title}, 2 of ${catalog.films.length}`);
  });

  test('the Index dropdown is operable with the keyboard alone', async ({ page, catalog }) => {
    await gotoRoute(page, '/');
    const toggle = page.locator('[data-dropdown-toggle]');
    const panel = page.locator('.nav-dropdown');
    const focusableLinks = () =>
      page.evaluate(
        () =>
          Array.from(document.querySelectorAll<HTMLElement>('.nav-dropdown__link')).filter((el) => {
            if (el.closest('[inert]')) return false;
            if (getComputedStyle(el).visibility === 'hidden') return false;
            return el.tabIndex >= 0;
          }).length
      );

    // Closed: announced as collapsed and its entries are out of the tab order.
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toHaveAttribute('aria-hidden', 'true');
    await expect(toggle).toHaveAttribute('aria-controls', /\S/);
    expect(await focusableLinks(), 'links focusable while closed').toBe(0);

    await toggle.focus();
    await page.keyboard.press('ArrowDown');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toHaveAttribute('aria-hidden', 'false');
    await expect(page.locator('.nav-dropdown__link').first()).toBeFocused();
    expect(await focusableLinks(), 'links focusable while open').toBe(catalog.films.length);
    // The controlled element exists.
    const controls = (await toggle.getAttribute('aria-controls')) as string;
    expect(await page.evaluate((id) => !!document.getElementById(id), controls)).toBe(true);

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toHaveAttribute('aria-hidden', 'true');
    await expect(toggle).toBeFocused();
    await expect.poll(focusableLinks, { message: 'links leave the tab order again' }).toBe(0);
  });

  test('the Index button opens when reached with Tab, and Enter toggles it', async ({ page }) => {
    await gotoRoute(page, '/');
    const toggle = page.locator('[data-dropdown-toggle]');
    const panel = page.locator('.nav-dropdown');
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      if (await toggle.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(toggle).toBeFocused();
    const quick = { timeout: 10_000 };
    await expect.soft(toggle, 'opens on keyboard focus').toHaveAttribute('aria-expanded', 'true', quick);
    await expect.soft(panel).toHaveAttribute('aria-hidden', 'false', quick);

    await page.keyboard.press('Enter');
    await expect.soft(toggle, 'Enter collapses').toHaveAttribute('aria-expanded', 'false', quick);
    await expect.soft(panel).toHaveAttribute('aria-hidden', 'true', quick);

    await page.keyboard.press('Enter');
    await expect.soft(toggle, 'Enter expands again').toHaveAttribute('aria-expanded', 'true', quick);
    await expect.soft(panel).toHaveAttribute('aria-hidden', 'false', quick);
  });

  test('the trailer dialog keeps focus off the page behind it and restores it on close', async ({
    page,
  }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press('Enter');

    const dialog = page.locator('[data-trailer-lightbox]');
    await expect(dialog).toHaveAttribute('data-trailer-status', 'open');
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toHaveAttribute('aria-label', /Trailer/i);

    // Where is focus? 'dialog' = inside it, 'none' = on no element (document
    // body / browser UI), 'page' = on something behind the modal (a defect).
    const focusLocation = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el === document.documentElement) return 'none';
        return el.closest('[data-trailer-lightbox]')
          ? `dialog:${(el.textContent ?? '').replace(/\s+/g, ' ').trim()}`
          : `page:${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).slice(0, 30)}`;
      });

    const visited = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      const where = await focusLocation();
      expect(where.startsWith('page:'), `Tab #${i + 1} focused ${where}`).toBe(false);
      visited.add(where);
    }
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Shift+Tab');
      const where = await focusLocation();
      expect(where.startsWith('page:'), `Shift+Tab #${i + 1} focused ${where}`).toBe(false);
      visited.add(where);
    }
    // Every control of the dialog is reachable.
    for (const label of ['CLOSE', 'SOUND', 'MAXIMIZE']) {
      expect([...visited], `"${label}" reachable with Tab`).toContain(`dialog:${label}`);
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveAttribute('data-trailer-status', 'closed');
    await expect(trigger).toBeFocused();
  });

  test('opening the trailer moves focus into the dialog', async ({ page }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute('data-trailer-status', 'open');
    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-trailer-lightbox]')))
      .toBe(true);
    await expect(trigger).not.toBeFocused();
  });
});

test.describe('accessibility — keyboard with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('with reduced motion, opening the trailer moves focus into the dialog', async ({
    page,
  }) => {
    await gotoRoute(page, PRODUCTION_ROUTE, { gallery: false });
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.locator('[data-trailer-lightbox]');
    await expect(dialog).toHaveAttribute('data-trailer-status', 'open');

    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-trailer-lightbox]')))
      .toBe(true);
    await expect(trigger).not.toBeFocused();

    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body || el === document.documentElement) return 'none';
          return el.closest('[data-trailer-lightbox]') ? 'dialog' : `page:${el.tagName}`;
        }),
        `Tab #${i + 1} stays inside the dialog`
      ).not.toMatch(/^page:/);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveAttribute('data-trailer-status', 'closed');
    await expect(trigger).toBeFocused();
  });
});
