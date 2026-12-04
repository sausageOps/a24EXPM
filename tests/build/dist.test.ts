/**
 * Production build verification (reads the real ./dist produced by `npm run build`).
 *
 * scripts/check-assets.mjs proves that every asset the bundle references EXISTS.
 * It cannot see WHERE a reference resolves from. The shell document is served
 * unchanged at "/", "/television" and every "/production/<slug>", so any
 * relative URL inside it resolves against the route's directory and breaks on
 * nested routes. This file pins the build output's shape, including the
 * regression found while building the browser suite: vite-plugin-singlefile
 * rewrote CSS asset URLs to "./fonts/…", which 404'd on all 24 production pages.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRODUCTIONS } from '../../src/data/productions';
import { SITE_CONFIG } from '../../src/data/siteConfig';
import { productionPath } from '../../src/lib/productions';
import { ROUTE_PATHS, resolveRoute } from '../../src/lib/router';

const ROOT = path.resolve(__dirname, '../..');
const DIST = path.join(ROOT, 'dist');

function read(file: string): string {
  const full = path.join(DIST, file);
  if (!fs.existsSync(full)) {
    throw new Error(`dist/${file} is missing — run \`npm run build\` first (npm run test:build does).`);
  }
  return fs.readFileSync(full, 'utf8');
}

/** Every CSS url(...) target in a document, without quotes. */
function cssUrls(html: string): string[] {
  return Array.from(html.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g), (match) => match[2]);
}

/** src/href/poster attribute values of real markup tags in the document head/body shell. */
function attributeUrls(html: string): string[] {
  // Only the hand-written shell is scanned (everything before the inlined
  // module script); the minified bundle contains attribute-like text in strings.
  const shell = html.split('<script type="module"')[0];
  return Array.from(shell.matchAll(/\s(?:src|href|poster)=(["'])([^"']+)\1/g), (match) => match[2]);
}

const isExternal = (url: string) => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url);

describe.each(['index.html', '404.html'])('dist/%s', (file) => {
  const html = read(file);

  it('contains no relative CSS asset URL (would break on nested routes)', () => {
    const relative = cssUrls(html).filter(
      (url) => !url.startsWith('/') && !url.startsWith('#') && !isExternal(url)
    );
    expect(relative, 'CSS url() targets that are not root-absolute').toEqual([]);
  });

  it('references every local CSS asset by a root-absolute path that exists in dist/', () => {
    const local = [...new Set(cssUrls(html).filter((url) => url.startsWith('/') && !url.startsWith('//')))];
    // The three font families and the grain texture are always referenced.
    expect(local).toEqual(
      expect.arrayContaining([
        '/fonts/PPNeueMontreal-Medium.woff2',
        '/fonts/PPEiko-Regular.woff2',
        '/fonts/PPMuseum-Regular.woff2',
        '/images/noise_1noise.avif',
      ])
    );
    const missing = local.filter((url) => !fs.existsSync(path.join(DIST, url.split(/[?#]/)[0])));
    expect(missing, 'CSS assets missing from dist/').toEqual([]);
  });

  it('references every shell asset (icons, font preloads) by an existing root-absolute path', () => {
    const urls = attributeUrls(html).filter((url) => !isExternal(url) && !url.startsWith('#'));
    expect(urls.length).toBeGreaterThan(0);
    const relative = urls.filter((url) => !url.startsWith('/'));
    expect(relative, 'shell src/href values that are not root-absolute').toEqual([]);
    const missing = urls.filter((url) => !fs.existsSync(path.join(DIST, url.split(/[?#]/)[0])));
    expect(missing, 'shell assets missing from dist/').toEqual([]);
  });

  it('is a single self-contained document: no external script or stylesheet chunks', () => {
    // Scan the hand-written shell only: the inlined bundle legitimately
    // contains "<script src=" inside string literals.
    const shell = html.split('<script type="module"')[0];
    expect(Array.from(shell.matchAll(/<script[^>]*\ssrc=/g))).toHaveLength(0);
    expect(Array.from(shell.matchAll(/<link[^>]*rel=["']stylesheet["']/g))).toHaveLength(0);
    // The application entry is the first module script and it is inline.
    // (Later matches are string literals inside the bundle, e.g. react-dom/server.)
    const entryTag = html.match(/<script type="module"[^>]*>/)?.[0] ?? '';
    expect(entryTag).toBe('<script type="module" crossorigin>');
    expect(html.includes('id="root"')).toBe(true);
    expect(fs.existsSync(path.join(DIST, 'assets'))).toBe(false);
  });

  it('has the gallery routes injected into the head preload script (no unresolved token)', () => {
    expect(html.includes(`var galleries = ${JSON.stringify(SITE_CONFIG.categories.map(c => c.path))};`)).toBe(true);
    expect(/__[A-Z_]+_ROUTE__|%[A-Z_]+%/.test(html.split('<script type="module"')[0])).toBe(false);
  });
});

describe('dist document metadata', () => {
  it('index.html carries the films metadata and 404.html the not-found metadata', () => {
    const index = read('index.html');
    const notFound = read('404.html');
    expect(index.includes(`<title>${SITE_CONFIG.categories[0].meta.title}</title>`)).toBe(true);
    expect(notFound.includes(`<title>${SITE_CONFIG.notFoundMeta.title}</title>`)).toBe(true);
    expect(notFound.includes(`<title>${SITE_CONFIG.categories[0].meta.title}</title>`)).toBe(false);
  });
});

describe('dist/routes.json', () => {
  const manifest = JSON.parse(read('routes.json')) as {
    base: string;
    routes: Array<{ path: string; kind: string; title: string; description: string; ogImage: string }>;
  };

  it('lists exactly the 26 application routes, in router order, served from the site root', () => {
    expect(manifest.base).toBe('/');
    expect(manifest.routes.map((route) => route.path)).toEqual([...ROUTE_PATHS]);
    expect(manifest.routes).toHaveLength(26);
  });

  it('matches what the router resolves for every route', () => {
    for (const entry of manifest.routes) {
      const resolved = resolveRoute(entry.path);
      expect(entry, entry.path).toMatchObject({
        kind: resolved.kind,
        title: resolved.title,
        description: resolved.description,
        ogImage: resolved.ogImage,
      });
    }
  });
});

describe('dist/_redirects', () => {
  const rules = read('_redirects')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/));

  it('rewrites every valid route (with and without trailing slash) to the shell with 200', () => {
    const shellRules = new Map(rules.map((rule) => [rule[0], { target: rule[1], status: rule[2] }]));
    for (const route of ROUTE_PATHS) {
      const target = route === '/' ? '/index.html' : `${route}/index.html`;
      expect(shellRules.get(route), `rule for ${route}`).toEqual({ target, status: '200' });
      if (route !== '/') expect(shellRules.get(`${route}/`), `rule for ${route}/`).toEqual({ target, status: '200' });
      const resolved = resolveRoute(route);
      const document = read(target.slice(1));
      expect(document).toContain(`<title>${resolved.title.replace(/&/g, '&amp;')}</title>`);
      expect(document).toContain(`content="${resolved.ogImage}" property="og:image"`);
    }
  });

  it('never rewrites unknown paths to the shell with 200', () => {
    const catchAll = rules.filter((rule) => rule[0].includes('*'));
    expect(catchAll.length).toBeGreaterThan(0);
    for (const rule of catchAll) {
      expect(rule[2], `catch-all rule "${rule.join(' ')}" must be a 404`).toBe('404');
    }
  });
});

describe('dist assets', () => {
  it('ships all 72 artwork files referenced by the catalog, non-empty', () => {
    const references = PRODUCTIONS.flatMap((production) => [
      production.artwork.disc.src,
      production.artwork.trailerPoster!.src,
      production.artwork.vector!.src,
    ]);
    expect(references).toHaveLength(72);
    expect(new Set(references).size).toBe(72);
    for (const reference of references) {
      const file = path.join(DIST, reference);
      expect(fs.existsSync(file), `dist${reference}`).toBe(true);
      expect(fs.statSync(file).size, `dist${reference} size`).toBeGreaterThan(0);
    }
  });

  it('ships the share image and icons named in the configuration', () => {
    for (const reference of [
      SITE_CONFIG.categories[0].meta.ogImage,
      SITE_CONFIG.categories[1].meta.ogImage,
      SITE_CONFIG.notFoundMeta.ogImage,
      '/images/favicon.png',
      '/images/webclip.png',
    ]) {
      expect(fs.existsSync(path.join(DIST, reference)), `dist${reference}`).toBe(true);
    }
  });

  it('does not ship project sources, configuration or test files', () => {
    const entries = fs.readdirSync(DIST).sort();
    expect(entries).toEqual(['404.html', '_redirects', 'fonts', 'images', 'index.html', 'media', 'production', 'routes.json', 'television']);
  });

  it('every production has a route a visitor can open', () => {
    const manifestPaths = new Set(
      (JSON.parse(read('routes.json')) as { routes: Array<{ path: string }> }).routes.map((r) => r.path)
    );
    for (const production of PRODUCTIONS) {
      expect(manifestPaths.has(productionPath(production)), production.slug).toBe(true);
    }
  });
});
