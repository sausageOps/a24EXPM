import type { ProductionRecord } from '../types/production';
import { getCategories, SITE_CONFIG, type CategoryDefinition } from '../data/siteConfig';
import {
  buildProductionPageMeta,
  getProductionBySlug,
  productionPath,
  productionPaths,
} from './productions';

export type ResolvedRoute =
  | { kind: 'category'; category: CategoryDefinition; pathname: string; title: string; description: string; ogImage: string }
  | {
      kind: 'production';
      pathname: string;
      production: ProductionRecord;
      title: string;
      description: string;
      ogImage: string;
    }
  | { kind: 'not-found'; pathname: string; title: string; description: string; ogImage: string };

export function normalizePathname(input: string): string {
  try {
    const url = new URL(input, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    const clean = url.pathname.replace(/\/+$/, '') || '/';
    if (clean === '/index' || clean === '/index.html') return '/';
    return clean;
  } catch {
    const clean = (input.split('?')[0]?.split('#')[0] || '/').replace(/\/+$/, '') || '/';
    return clean === '/index' || clean === '/index.html' ? '/' : clean;
  }
}

/**
 * Map a pathname to the page it represents. Titles and descriptions for the
 * gallery and 404 pages come from SITE_CONFIG; production pages derive theirs
 * from the record (`buildProductionPageMeta`), so a title edit in the data is
 * the only place a document title ever changes.
 */
export function resolveRoute(input: string): ResolvedRoute {
  const pathname = normalizePathname(input);

  const category = getCategories().find((item) => item.path === pathname);
  if (category) {
    const meta = { pathname: category.path, title: category.meta.title,
      description: category.meta.description, ogImage: category.meta.ogImage };
    return { kind: 'category', category, ...meta };
  }

  const prefix = `${SITE_CONFIG.routes.production}/`;
  if (pathname.startsWith(prefix)) {
    let slug: string;
    try {
      slug = decodeURIComponent(pathname.slice(prefix.length));
    } catch {
      slug = '';
    }
    const production = getProductionBySlug(slug);
    if (production && production.slug === slug) {
      const meta = buildProductionPageMeta(production);
      return {
        kind: 'production',
        pathname: productionPath(production),
        production,
        title: meta.title,
        description: meta.description,
        ogImage: meta.ogImage,
      };
    }
  }

  return {
    kind: 'not-found',
    pathname,
    title: SITE_CONFIG.notFoundMeta.title,
    description: SITE_CONFIG.notFoundMeta.description,
    ogImage: SITE_CONFIG.notFoundMeta.ogImage,
  };
}

/**
 * Every addressable route in the application: both gallery routes ("/" and
 * "/television") plus one detail route per production (24). Kept next to
 * `resolveRoute` so the client, the dev/preview server middleware and the
 * build-time route manifest all share one source of truth.
 */
export const ROUTE_PATHS: readonly string[] = [
  ...getCategories().map((category) => category.path),
  ...productionPaths(),
];

/** Resolve every known route. Used by the build to emit `dist/routes.json`. */
export function listResolvedRoutes(): ResolvedRoute[] {
  return ROUTE_PATHS.map((path) => resolveRoute(path));
}

/**
 * Push a resolved route's metadata into the live document. Called on first
 * load and after every Barba / popstate navigation, so the browser tab and
 * the share tags always describe the record currently on screen.
 */
export function syncDocumentMetadata(route: ResolvedRoute): void {
  if (typeof document === 'undefined') return;
  document.title = route.title;

  const setMeta = (selector: string, content: string, createAs?: { attr: 'name' | 'property'; key: string }) => {
    let el = document.querySelector<HTMLMetaElement>(selector);
    if (!el && createAs) {
      el = document.createElement('meta');
      el.setAttribute(createAs.attr, createAs.key);
      document.head.appendChild(el);
    }
    if (el) el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', route.description);
  setMeta('meta[property="og:title"]', route.title);
  setMeta('meta[property="og:description"]', route.description);
  setMeta('meta[name="twitter:title"]', route.title);
  setMeta('meta[name="twitter:description"]', route.description);
  setMeta('meta[property="og:image"]', route.ogImage);
  setMeta('meta[name="twitter:image"]', route.ogImage, { attr: 'name', key: 'twitter:image' });

  if (typeof window !== 'undefined') {
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', `${window.location.origin}${route.pathname}`);
  }
}
