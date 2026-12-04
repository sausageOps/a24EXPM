/**
 * Layout measurements for responsive regression tests.
 *
 * Everything is measured in the real browser from computed geometry. The
 * helpers report facts (with selectors and numbers) so a failure says which
 * element escaped the viewport and by how much.
 */
import type { Page } from '@playwright/test';

export interface Viewport {
  name: string;
  width: number;
  height: number;
  kind: 'mobile' | 'tablet' | 'desktop';
}

/** The representative viewports required for responsive regression testing. */
export const VIEWPORTS: Viewport[] = [
  { name: 'mobile-320x720', width: 320, height: 720, kind: 'mobile' },
  { name: 'mobile-390x844', width: 390, height: 844, kind: 'mobile' },
  { name: 'mobile-430x932', width: 430, height: 932, kind: 'mobile' },
  { name: 'tablet-650x900', width: 650, height: 900, kind: 'tablet' },
  { name: 'tablet-768x1024', width: 768, height: 1024, kind: 'tablet' },
  { name: 'tablet-820x1180', width: 820, height: 1180, kind: 'tablet' },
  { name: 'tablet-1024x768', width: 1024, height: 768, kind: 'tablet' },
  { name: 'desktop-1280x900', width: 1280, height: 900, kind: 'desktop' },
  { name: 'desktop-1440x900', width: 1440, height: 900, kind: 'desktop' },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, kind: 'desktop' },
];

/** One viewport per class for checks that do not need all ten. */
export const REPRESENTATIVE_VIEWPORTS: Viewport[] = VIEWPORTS.filter((viewport) =>
  ['mobile-390x844', 'tablet-820x1180', 'desktop-1440x900'].includes(viewport.name)
);

export interface DocumentOverflow {
  viewportWidth: number;
  documentScrollWidth: number;
  bodyScrollWidth: number;
  /** Pixels the page can be scrolled sideways (0 when it cannot). */
  horizontalScroll: number;
}

/** Can the page be scrolled horizontally? */
export async function documentOverflow(page: Page): Promise<DocumentOverflow> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const before = { x: window.scrollX, y: window.scrollY };
    // Ask the browser directly instead of inferring from scrollWidth alone.
    window.scrollTo(100_000, before.y);
    const reached = window.scrollX;
    window.scrollTo(before.x, before.y);
    return {
      viewportWidth: root.clientWidth,
      documentScrollWidth: root.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      horizontalScroll: reached,
    };
  });
}

export interface Escapee {
  selector: string;
  text: string;
  left: number;
  right: number;
  width: number;
}

/**
 * Visible elements matching `selector` that extend past the left or right edge
 * of the viewport and are NOT clipped by an ancestor. An element inside an
 * `overflow: hidden|clip` ancestor that itself fits the viewport cannot be
 * seen outside it, so it is not an overflow; neither is anything invisible.
 */
export async function elementsEscapingViewport(
  page: Page,
  selector: string,
  tolerance = 1
): Promise<Escapee[]> {
  return page.evaluate(
    ({ selector, tolerance }) => {
      const viewportWidth = document.documentElement.clientWidth;
      const describe = (el: Element): string => {
        const id = el.id ? `#${el.id}` : '';
        const cls = typeof el.className === 'string' && el.className.trim()
          ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
          : '';
        return `${el.tagName.toLowerCase()}${id}${cls}`;
      };
      const isRendered = (el: Element): boolean => {
        for (let node: Element | null = el; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          if (Number(style.opacity) === 0) return false;
        }
        return true;
      };
      const clippedInsideViewport = (el: Element): boolean => {
        for (let node = el.parentElement; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (/(hidden|clip|auto|scroll)/.test(style.overflowX)) {
            const box = node.getBoundingClientRect();
            if (box.left >= -tolerance && box.right <= viewportWidth + tolerance) return true;
            if (box.width === 0 || box.height === 0) return true;
          }
        }
        return false;
      };
      const escapees: Escapee[] = [];
      for (const el of Array.from(document.querySelectorAll(selector))) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) continue;
        if (box.left >= -tolerance && box.right <= viewportWidth + tolerance) continue;
        if (!isRendered(el) || clippedInsideViewport(el)) continue;
        escapees.push({
          selector: describe(el),
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
          left: Math.round(box.left),
          right: Math.round(box.right),
          width: Math.round(box.width),
        });
      }
      return escapees;
    },
    { selector, tolerance }
  );
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/** Bounding box of the first match in viewport coordinates, or null. */
export async function boxOf(page: Page, selector: string): Promise<Box | null> {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return {
      left: box.left,
      top: box.top,
      right: box.right,
      bottom: box.bottom,
      width: box.width,
      height: box.height,
    };
  }, selector);
}

/** Text elements whose own content is wider than their box and gets cut off. */
export async function horizontallyClippedText(page: Page, selector: string): Promise<Escapee[]> {
  return page.evaluate((selector) => {
    const out: Escapee[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.clientWidth === 0 || el.offsetParent === null) continue;
      const cuts = /(hidden|clip)/.test(style.overflowX);
      if (cuts && el.scrollWidth > el.clientWidth + 1) {
        const box = el.getBoundingClientRect();
        out.push({
          selector: `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/)[0] ?? ''}`,
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
          left: Math.round(box.left),
          right: Math.round(box.right),
          width: el.scrollWidth - el.clientWidth,
        });
      }
    }
    return out;
  }, selector);
}
