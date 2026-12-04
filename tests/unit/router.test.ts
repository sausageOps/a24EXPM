/**
 * Routing unit tests — executes src/lib/router.ts and src/lib/productions.ts.
 *
 * Covers route resolution, normalization, document-title resolution and
 * canonical route generation for valid, invalid, malformed and decorated URLs.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PRODUCTIONS } from '../../src/data/productions';
import { SITE_CONFIG } from '../../src/data/siteConfig';
import { productionPath, productionPaths } from '../../src/lib/productions';
import {
  ROUTE_PATHS,
  listResolvedRoutes,
  normalizePathname,
  resolveRoute,
  syncDocumentMetadata,
} from '../../src/lib/router';

describe('normalizePathname', () => {
  it('keeps canonical paths unchanged', () => {
    expect(normalizePathname('/')).toBe('/');
    expect(normalizePathname('/television')).toBe('/television');
    expect(normalizePathname('/production/tony')).toBe('/production/tony');
  });

  it('removes trailing slashes', () => {
    expect(normalizePathname('/television/')).toBe('/television');
    expect(normalizePathname('/television///')).toBe('/television');
    expect(normalizePathname('/production/tony/')).toBe('/production/tony');
  });

  it('treats empty and slash-only input as the home route', () => {
    expect(normalizePathname('')).toBe('/');
    expect(normalizePathname('////')).toBe('/');
  });

  it('ignores query strings and hashes', () => {
    expect(normalizePathname('/television?utm=1')).toBe('/television');
    expect(normalizePathname('/production/tony?x=1#top')).toBe('/production/tony');
    expect(normalizePathname('/?q=1')).toBe('/');
  });

  it('maps the static shell aliases to the home route', () => {
    expect(normalizePathname('/index')).toBe('/');
    expect(normalizePathname('/index.html')).toBe('/');
  });

  it('preserves case and unknown segments (routing decides, not normalization)', () => {
    expect(normalizePathname('/Television')).toBe('/Television');
    expect(normalizePathname('/production/Tony')).toBe('/production/Tony');
  });
});

describe('resolveRoute', () => {
  it('resolves the films gallery with configured metadata', () => {
    const route = resolveRoute('/');
    expect(route.kind).toBe('category');
    expect(route).toMatchObject({
      pathname: '/',
      title: SITE_CONFIG.categories[0].meta.title,
      description: SITE_CONFIG.categories[0].meta.description,
      ogImage: SITE_CONFIG.categories[0].meta.ogImage,
    });
  });

  it('resolves the television gallery with configured metadata', () => {
    for (const input of ['/television', '/television/', '/television?x=1']) {
      const route = resolveRoute(input);
      expect(route.kind).toBe('category');
      expect(route).toMatchObject({
        pathname: '/television',
        title: SITE_CONFIG.categories[1].meta.title,
      });
    }
  });

  it('resolves every production route to its own record and derived metadata', () => {
    for (const production of PRODUCTIONS) {
      const route = resolveRoute(productionPath(production));
      expect(route.kind).toBe('production');
      if (route.kind !== 'production') throw new Error('narrowing');
      expect(route.production).toBe(production);
      expect(route.pathname).toBe(`/production/${production.slug}`);
      expect(route.title).toBe(`A24 — ${production.title}`);
      expect(route.description).toBe(production.metaDescription);
      expect(route.ogImage).toBe(production.artwork.trailerPoster!.src);
    }
  });

  it('resolves trailing-slash, query and hash variants to the same record', () => {
    for (const production of PRODUCTIONS) {
      const canonical = productionPath(production);
      for (const variant of [`${canonical}/`, `${canonical}?utm=1`, `${canonical}/?utm=1#x`]) {
        const route = resolveRoute(variant);
        expect(route.kind).toBe('production');
        if (route.kind !== 'production') throw new Error('narrowing');
        expect(route.production).toBe(production);
        expect(route.pathname).toBe(canonical);
      }
    }
  });

  it('resolves encoded slug forms that decode to a real slug', () => {
    // %74%6F%6E%79 -> "tony"; the router decodes the slug segment once.
    const route = resolveRoute('/production/%74%6F%6E%79');
    expect(route.kind).toBe('production');
    if (route.kind !== 'production') throw new Error('narrowing');
    expect(route.production.slug).toBe('tony');
    expect(route.pathname).toBe('/production/tony');
  });

  it('returns not-found for unknown routes', () => {
    const unknowns = [
      '/nope',
      '/does-not-exist/nested/deep',
      '/production',
      '/production/',
      '/production/not-a-real-film',
      '/production/Tony',
      '/production/tony/extra',
      '/productions/tony',
      '/television/extra',
      '/television-films',
      '/Television',
      '/PRODUCTION/backrooms',
    ];
    for (const input of unknowns) {
      const route = resolveRoute(input);
      expect(route.kind, input).toBe('not-found');
      expect(route).toMatchObject({
        title: SITE_CONFIG.notFoundMeta.title,
        description: SITE_CONFIG.notFoundMeta.description,
        ogImage: SITE_CONFIG.notFoundMeta.ogImage,
      });
      expect('production' in route).toBe(false);
    }
  });

  it('never throws on malformed URL encoding', () => {
    const malformed = [
      '/production/%zz',
      '/production/%E0%A4%A',
      '/production/%',
      '/%',
      '/%zz?x=1',
      '/production/tony%2Fextra',
      '/production/\u0000',
    ];
    for (const input of malformed) {
      expect(() => resolveRoute(input)).not.toThrow();
      expect(resolveRoute(input).kind, input).toBe('not-found');
    }
  });

  it('handles encoded dot-segments exactly as the browser URL parser does', () => {
    // WHATWG URL parsing removes literal and percent-encoded dot segments
    // (`..`, `%2e%2e`) before the router sees them. `/production/%2e%2e`
    // therefore normalizes to the home route — the same result Chrome, Firefox
    // and Safari produce for the address bar. Encoded *slashes* are not
    // normalized, so an encoded traversal attempt stays an unmatched path.
    expect(normalizePathname('/production/%2e%2e')).toBe('/');
    expect(resolveRoute('/production/%2e%2e').kind).toBe('category');
    expect(normalizePathname('/production/%2E%2E')).toBe('/');
    expect(resolveRoute('/production/%2e%2e%2fpackage.json').kind).toBe('not-found');
    expect(resolveRoute('/%2e%2e/%2e%2e/etc/passwd').kind).toBe('not-found');
  });

  it('does not treat encoded separators as a valid slug', () => {
    // "tony/extra" decoded would contain a slash and cannot be a slug.
    expect(resolveRoute('/production/tony%2Fextra').kind).toBe('not-found');
  });

  it('keeps route titles unique across all 26 routes', () => {
    const titles = ROUTE_PATHS.map((path) => resolveRoute(path).title);
    expect(new Set(titles).size).toBe(26);
  });
});

describe('route table', () => {
  it('contains exactly 26 canonical routes in a stable order', () => {
    expect(ROUTE_PATHS).toHaveLength(26);
    expect(ROUTE_PATHS[0]).toBe('/');
    expect(ROUTE_PATHS[1]).toBe('/television');
    expect(ROUTE_PATHS.slice(2)).toEqual(productionPaths());
    expect(new Set(ROUTE_PATHS).size).toBe(26);
  });

  it('resolves every declared route to a real (non-404) page', () => {
    for (const route of listResolvedRoutes()) {
      expect(route.kind).not.toBe('not-found');
    }
    expect(listResolvedRoutes()).toHaveLength(26);
  });
});

describe('syncDocumentMetadata', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;

  afterEach(() => {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  });

  function installDomStub() {
    const makeEl = (attrs: Record<string, string>) => ({
      attrs: { ...attrs },
      setAttribute(key: string, value: string) {
        this.attrs[key] = value;
      },
      getAttribute(key: string) {
        return this.attrs[key];
      },
    });
    const head = {
      children: [] as Array<ReturnType<typeof makeEl>>,
      appendChild(el: ReturnType<typeof makeEl>) {
        this.children.push(el);
      },
    };
    const metas = [
      makeEl({ name: 'description', content: 'x' }),
      makeEl({ property: 'og:title', content: 'x' }),
      makeEl({ property: 'og:description', content: 'x' }),
      makeEl({ name: 'twitter:title', content: 'x' }),
      makeEl({ name: 'twitter:description', content: 'x' }),
      makeEl({ property: 'og:image', content: 'x' }),
    ];
    const doc = {
      title: 'untouched',
      head,
      createElement: () => makeEl({}),
      querySelector(selector: string) {
        const match = /^(meta|link)\[(name|property|rel)="([^"]+)"\]$/.exec(selector);
        if (!match) return null;
        return (
          [...metas, ...head.children].find((el) => el.attrs[match[2]] === match[3]) ?? null
        );
      },
    };
    globalThis.document = doc as unknown as Document;
    globalThis.window = { location: { origin: 'https://a24.test' } } as unknown as Window & typeof globalThis;
    return { doc, head };
  }

  it('writes title, description, OpenGraph, Twitter and canonical metadata', () => {
    const { doc, head } = installDomStub();
    const route = resolveRoute('/production/tony');
    syncDocumentMetadata(route);

    expect(doc.title).toBe('A24 — Tony');
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      route.description
    );
    expect(doc.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      route.title
    );
    expect(doc.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(
      route.description
    );
    expect(doc.querySelector('meta[name="twitter:title"]')?.getAttribute('content')).toBe(
      route.title
    );
    expect(doc.querySelector('meta[name="twitter:description"]')?.getAttribute('content')).toBe(
      route.description
    );
    expect(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      '/media/films/tony/trailer.webp'
    );
    expect(doc.querySelector('meta[name="twitter:image"]')?.getAttribute('content')).toBe(
      '/media/films/tony/trailer.webp'
    );
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://a24.test/production/tony'
    );
    expect(head.children.filter((el) => el.attrs.rel === 'canonical')).toHaveLength(1);
  });

  it('resets metadata to site defaults on gallery routes and reuses canonical', () => {
    const { doc, head } = installDomStub();
    syncDocumentMetadata(resolveRoute('/production/tony'));
    syncDocumentMetadata(resolveRoute('/'));

    expect(doc.title).toBe(SITE_CONFIG.categories[0].meta.title);
    expect(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      SITE_CONFIG.categories[0].meta.ogImage
    );
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://a24.test/'
    );
    expect(head.children.filter((el) => el.attrs.rel === 'canonical')).toHaveLength(1);

    syncDocumentMetadata(resolveRoute('/television'));
    expect(doc.title).toBe(SITE_CONFIG.categories[1].meta.title);
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://a24.test/television'
    );
  });

  it('writes 404 metadata for an unknown route', () => {
    const { doc } = installDomStub();
    syncDocumentMetadata(resolveRoute('/missing'));
    expect(doc.title).toBe('A24 — 404');
  });
});