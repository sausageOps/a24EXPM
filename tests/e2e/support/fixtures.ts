/**
 * Shared E2E fixtures and application-aware helpers.
 *
 * The expected content is derived from the authoritative production data at
 * test time (through the real TS modules), so the suite asserts the site matches
 * the dataset rather than duplicating titles/credits in test files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Page, type ConsoleMessage, type Response } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');

/** Playwright's request/response helpers only need a structural type here. */
export type { Response };

export interface ProductionSummary {
  id: string;
  slug: string;
  title: string;
  category: 'Film' | 'Television';
  releaseYear: string;
  metaDescription: string;
  directors: string[];
  writers: string[];
  cast: string[];
  genres: string[];
  languages: string[];
  runtime?: string;
  episodes?: string;
  synopsis: string;
  trailerQuote: string;
  youtubeId?: string;
  localVideo?: string;
  discSrc: string;
  discAlt: string;
  trailerPosterSrc: string;
  trailerPosterAlt: string;
  vectorSrc: string;
  reviews: Array<{ publication: string; testimonial: string; stars: number }>;
  awards: Array<{ category: string; winner: string }>;
  streaming?: string;
  purchase?: string;
  additionalLinks: Array<{ label: string; url: string }>;
}

export interface Catalog {
  productions: ProductionSummary[];
  films: ProductionSummary[];
  television: ProductionSummary[];
  routes: string[];
  bySlug: (slug: string) => ProductionSummary;
  siteConfig: {
    brandName: string;
    routes: { films: string; television: string; production: string };
    filmsMeta: { title: string; description: string; ogImage: string };
    televisionMeta: { title: string; description: string; ogImage: string };
    notFoundMeta: { title: string; description: string; ogImage: string };
    nav: { filmsLabel: string; televisionLabel: string; indexLabel: string };
    labels: Record<string, Record<string, string>>;
    notFound: { shelfTitle: string; spinAriaLabel: string };
  };
}

let contentServer: ViteDevServer | null = null;
let catalogPromise: Promise<Catalog> | null = null;

/** Load the real data modules once per worker through Vite's SSR loader. */
export async function loadCatalog(): Promise<Catalog> {
  if (!catalogPromise) {
    catalogPromise = (async () => {
      contentServer = await createServer({
        root: ROOT,
        server: { middlewareMode: true, hmr: false },
        optimizeDeps: { noDiscovery: true },
        appType: 'custom',
        logLevel: 'error',
      });
      const [data, site, router] = await Promise.all([
        contentServer.ssrLoadModule('/src/data/productions.ts'),
        contentServer.ssrLoadModule('/src/data/siteConfig.ts'),
        contentServer.ssrLoadModule('/src/lib/router.ts'),
      ]);
      const raw = data.PRODUCTIONS as Array<Record<string, any>>;
      const productions: ProductionSummary[] = raw.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        category: p.category,
        releaseYear: p.releaseYear,
        metaDescription: p.metaDescription,
        directors: [...p.credits.directors],
        writers: [...p.credits.writers],
        cast: [...p.credits.cast],
        genres: [...p.metadata.genres],
        languages: [...p.metadata.languages],
        runtime: p.metadata.runtime,
        episodes: p.metadata.episodes,
        synopsis: p.synopsis,
        trailerQuote: p.trailer.quote,
        youtubeId: p.trailer.youtubeId,
        localVideo: p.trailer.localVideo,
        discSrc: p.artwork.disc.src,
        discAlt: p.artwork.disc.alt,
        trailerPosterSrc: p.artwork.trailerPoster.src,
        trailerPosterAlt: p.artwork.trailerPoster.alt,
        vectorSrc: p.artwork.vector.src,
        reviews: p.reviews.map((r: Record<string, any>) => ({
          publication: r.publication,
          testimonial: r.testimonial,
          stars: r.stars,
        })),
        awards: p.awards.map((a: Record<string, any>) => ({
          category: a.category,
          winner: a.winner,
        })),
        streaming: p.links.streaming,
        purchase: p.links.purchase,
        additionalLinks: [...(p.links.additional ?? [])],
      }));
      const films = productions.filter((p) => p.category === 'Film');
      const television = productions.filter((p) => p.category === 'Television');
      return {
        productions,
        films,
        television,
        routes: [...(router.ROUTE_PATHS as string[])],
        bySlug: (slug: string) => {
          const found = productions.find((p) => p.slug === slug);
          if (!found) throw new Error(`unknown production slug in test fixture: ${slug}`);
          return found;
        },
        siteConfig: {
          brandName: site.SITE_CONFIG.brandName,
          routes: { ...site.SITE_CONFIG.routes },
          filmsMeta: { ...site.SITE_CONFIG.categories[0].meta },
          televisionMeta: { ...site.SITE_CONFIG.categories[1].meta },
          notFoundMeta: { ...site.SITE_CONFIG.notFoundMeta },
          nav: { ...site.SITE_CONFIG.nav },
          labels: JSON.parse(JSON.stringify(site.SITE_CONFIG.labels)),
          notFound: { ...site.SITE_CONFIG.notFound },
        },
      } satisfies Catalog;
    })();
  }
  return catalogPromise;
}

export async function closeCatalog(): Promise<void> {
  if (contentServer) {
    await contentServer.close();
    contentServer = null;
    catalogPromise = null;
  }
}

/* ------------------------------------------------------------------ */
/* Page helpers                                                        */
/* ------------------------------------------------------------------ */

export interface RuntimeErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  failedRequests: string[];
  badResponses: Array<{ status: number; url: string }>;
  reset: () => void;
}

/** Collects uncaught errors and failed network requests for a page. */
export function collectRuntimeErrors(page: Page): RuntimeErrorCollector {
  const state: RuntimeErrorCollector = {
    pageErrors: [],
    consoleErrors: [],
    failedRequests: [],
    badResponses: [],
    reset() {
      state.pageErrors.length = 0;
      state.consoleErrors.length = 0;
      state.failedRequests.length = 0;
      state.badResponses.length = 0;
    },
  };
  page.on('pageerror', (error) => state.pageErrors.push(String(error)));
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error') state.consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    state.failedRequests.push(`${request.failure()?.errorText ?? 'failed'} ${request.url()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      state.badResponses.push({ status: response.status(), url: response.url() });
    }
  });
  return state;
}

/**
 * Waits until the application is genuinely interactive, not merely parsed.
 *
 * The runtime exposes several independent "busy" signals and ignores input
 * while any of them is set (measured in a real browser, in load order):
 *   html[data-preload]            head preloader still covering the page
 *   window.siteNavLoading         navigation/preload in progress — the gallery
 *                                 keydown handler returns early while true
 *   [data-disc-ready="true"]      Three.js scene built
 *   [data-disc-preloading]        intro animation still owns the discs
 *   [data-disc-flight]            intro/flip flight animation in progress
 * `data-disc-ready` alone is NOT sufficient: it is set several seconds before
 * the intro finishes, and key/drag input sent in that window is discarded.
 */
export async function waitForAppReady(page: Page, options: { gallery?: boolean } = {}): Promise<void> {
  const { gallery = true } = options;
  await page.waitForFunction(
    (expectGallery) => {
      if (document.documentElement.hasAttribute('data-preload')) return false;
      if ((window as unknown as { siteNavLoading?: boolean }).siteNavLoading === true) return false;
      const containers = document.querySelectorAll('[data-barba="container"]');
      if (containers.length !== 1) return false;
      if (!expectGallery) return true;
      const galleryEl = containers[0].querySelector('[data-disc-gallery]');
      if (!galleryEl) return false;
      return (
        galleryEl.getAttribute('data-disc-ready') === 'true' &&
        !galleryEl.hasAttribute('data-disc-preloading') &&
        !galleryEl.hasAttribute('data-disc-flight')
      );
    },
    gallery,
    { timeout: 60_000 }
  );
}

/** Navigates directly (full document load) and waits for the app to be ready. */
export async function gotoRoute(
  page: Page,
  route: string,
  options: { gallery?: boolean } = {}
): Promise<number> {
  const response = await page.goto(route, { waitUntil: 'load', timeout: 45_000 });
  await waitForAppReady(page, options);
  return response?.status() ?? 0;
}

/** Active gallery index as written by the runtime, or null. */
export async function activeGalleryIndex(page: Page): Promise<number | null> {
  const value = await page
    .locator('[data-barba="container"] [data-disc-gallery]')
    .first()
    .getAttribute('data-active-film-index');
  return value === null ? null : Number(value);
}

/** The active film title from the runtime-owned hidden metadata record. */
export async function visibleLeadTitle(page: Page): Promise<string> {
  return (
    (await page
      .locator('[data-barba="container"] [data-film-item][data-film-status="active"] [data-film-field="title"]')
      .first()
      .textContent()) ?? ''
  ).trim();
}

/**
 * Wait until the runtime marks the selected metadata record active. Keyboard,
 * drag and wheel selection all update this state; the separate polite live
 * region announces the title to assistive technology.
 */
export async function waitForLeadTitle(page: Page, expected: string): Promise<void> {
  await expect
    .poll(async () => visibleLeadTitle(page), {
      message: `gallery runtime should select "${expected}"`,
      timeout: 45_000,
    })
    .toBe(expected);
}

/** Wait until the Barba transition has removed the previous container. */
export async function waitForSingleContainer(page: Page): Promise<void> {
  await expect
    .poll(async () => page.locator('[data-barba="container"]').count(), {
      message: 'Barba should leave exactly one page container after the transition',
      timeout: 60_000,
    })
    .toBe(1);
}

/** All same-origin local asset URLs requested while loading a page. */
export async function collectLocalAssetResponses(
  page: Page,
  route: string
): Promise<Array<{ url: string; status: number }>> {
  const responses: Array<{ url: string; status: number }> = [];
  const base = new URL(page.url() || 'http://127.0.0.1');
  const handler = (response: Response) => {
    const url = new URL(response.url());
    if (url.origin === base.origin) responses.push({ url: url.pathname, status: response.status() });
  };
  page.on('response', handler);
  try {
    await gotoRoute(page, route);
  } finally {
    page.off('response', handler);
  }
  return responses;
}

const baseTest = base.extend<{
  catalog: Catalog;
  runtimeErrors: RuntimeErrorCollector;
}>({
  // Worker-scoped data is loaded lazily by tests that need it.
  catalog: async ({}, use) => {
    await use(await loadCatalog());
  },
  runtimeErrors: async ({ page }, use) => {
    const collector = collectRuntimeErrors(page);
    await use(collector);
    expect(
      collector.pageErrors,
      `uncaught page errors:\n${collector.pageErrors.join('\n')}`
    ).toEqual([]);
  },
});

export { expect };
export const ROOT_DIR = ROOT;
export const ARTWORK_COUNT = 72;
export const PRODUCTION_COUNT = 24;
export const FILM_COUNT = 12;
export const TELEVISION_COUNT = 12;
export const ROUTE_COUNT = 26;
export const ARTWORK_FILES = fs
  .readdirSync(path.join(ROOT, 'public', 'media', 'films'))
  .length;

/**
 * Production slugs in catalog order, read from the data file's text so they are
 * available while Playwright collects tests (fixtures have not run yet). Used
 * only to name per-route tests; production-pages.spec.ts asserts this list is
 * identical to the real catalog loaded through the application modules.
 */
export const PRODUCTION_SLUGS: string[] = Array.from(
  fs
    .readFileSync(path.join(ROOT, 'src', 'data', 'productions.ts'), 'utf8')
    .matchAll(/^ {4}slug:\s*["']([^"']+)["']/gm),
  (match) => match[1]
);

/** Resolves the expected production path the same way the app does. */
export function productionPath(slug: string): string {
  return `/production/${slug}`;
}

/**
 * Hermetic by default: every request that does not go to the application's own
 * origin is aborted, so results never depend on the internet (a developer
 * laptop, CI and an offline sandbox behave identically) and an accidental new
 * third-party dependency shows up as a failed request instead of silently
 * working. Tests that need a third party either stub it with network
 * interception registered later (support/youtubeStub.ts — later routes win) or
 * opt out by carrying `@network` in their title path.
 */
export const test = baseTest.extend<{ hermeticNetwork: void }>({
  hermeticNetwork: [
    async ({ page, baseURL }, use, testInfo) => {
      const allowNetwork = testInfo.titlePath.join(' ').includes('@network');
      if (!allowNetwork && baseURL) {
        const origin = new URL(baseURL).origin;
        await page.route(
          (url) => /^https?:$/.test(url.protocol) && url.origin !== origin,
          (route) => route.abort('internetdisconnected')
        );
      }
      await use();
    },
    { auto: true },
  ],
});
