#!/usr/bin/env node
/**
 * Render-level regression tests for every route.
 *
 *   node scripts/test-render.mjs
 *
 * Loads the real React components through Vite's SSR module loader and renders
 * `PageShell` for all 26 routes plus one unknown route, asserting the expected
 * DOM structure. This is NOT a browser test: it cannot observe WebGL, GSAP,
 * Barba transitions or animation timing. It proves that each route resolves to
 * the correct React tree and markup (nav, gallery, production detail, 404).
 */
import { createServer } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

const results = [];
const record = (name, ok, details = []) => results.push({ name, ok, details });

try {
  const { PageShell } = await server.ssrLoadModule('/src/components/PageShell.tsx');
  const { resolveRoute, ROUTE_PATHS } = await server.ssrLoadModule('/src/lib/router.ts');
  const { PRODUCTIONS } = await server.ssrLoadModule('/src/data/productions.ts');
  const { getTrailerSource } = await server.ssrLoadModule('/src/lib/productions.ts');

  const bySlug = new Map(PRODUCTIONS.map((production) => [production.slug, production]));

  for (const routePath of ROUTE_PATHS) {
    const route = resolveRoute(routePath);
    let html = '';
    try {
      html = renderToStaticMarkup(createElement(PageShell, { route }));
    } catch (error) {
      record(`render ${routePath}`, false, [error.message]);
      continue;
    }

    const details = [];
    if (!html.includes('data-barba="wrapper"') && !html.includes('page-wrapper')) {
      details.push('missing page wrapper');
    }
    if (!html.includes('href="/"') || !html.includes('href="/television"')) {
      details.push('missing navbar links');
    }
    if (!html.includes('trailer-lightbox')) details.push('missing trailer lightbox');

    if (route.kind === 'category') {
      if (!html.includes(`data-barba-namespace="${route.category.namespace}"`)) {
        details.push(`missing ${route.kind} namespace`);
      }
      if (!html.includes('data-disc-gallery')) details.push('missing disc gallery container');
      if (!html.includes('data-disc-canvas')) details.push('missing disc canvas mount');
      if (!html.includes('data-film-item')) details.push('missing film data items');
    }

    if (route.kind === 'production') {
      const production = bySlug.get(route.pathname.split('/').pop());
      if (!html.includes('data-barba-namespace="production"')) {
        details.push('missing production namespace');
      }
      if (!html.includes('production-hero')) details.push('missing production hero');
      if (!html.includes(production?.title ?? '___')) details.push('missing production title');
      const trailerSource = production ? getTrailerSource(production) : null;
      if (!trailerSource || !html.includes(`data-trailer-src="${trailerSource}"`)) {
        details.push('missing trailer source');
      }
    }

    record(`render ${routePath} (${route.kind})`, details.length === 0, details);
  }

  // Unknown route must render the app's 404 experience.
  const notFoundRoute = resolveRoute('/definitely-not-a-route');
  const notFoundHtml = renderToStaticMarkup(createElement(PageShell, { route: notFoundRoute }));
  const notFoundDetails = [];
  if (!notFoundHtml.includes('data-barba-namespace="not-found"')) {
    notFoundDetails.push('missing not-found namespace');
  }
  if (!notFoundHtml.includes('404 | Empty | Shelf')) notFoundDetails.push('missing 404 shelf title');
  if (!notFoundHtml.includes('data-scroll-next')) notFoundDetails.push('missing 404 shelf interaction');
  if (!notFoundHtml.includes('href="/"')) notFoundDetails.push('missing escape link');
  record('render /definitely-not-a-route (not-found)', notFoundDetails.length === 0, notFoundDetails);

  // Route metadata used for document.title.
  const titleChecks = [
    ['/', 'A24 — Films'],
    ['/television', 'A24 — Television'],
    ['/definitely-not-a-route', 'A24 — 404'],
  ];
  for (const [routePath, expectedTitle] of titleChecks) {
    const actual = resolveRoute(routePath).title;
    record(`title ${routePath}`, actual === expectedTitle, [`expected "${expectedTitle}", got "${actual}"`]);
  }
} finally {
  await server.close();
}

const failed = results.filter((result) => !result.ok);
console.log(`Render tests (SSR, not a browser): ${results.length} checks`);
console.log(`  passed: ${results.length - failed.length}   failed: ${failed.length}`);
for (const result of failed) {
  console.log(`  ✗ ${result.name}`);
  for (const detail of result.details) console.log(`      ${detail}`);
}
if (failed.length) {
  console.error('\nRender tests FAILED.');
  process.exit(1);
}
console.log('  ✓ every route resolves to the expected React tree');
