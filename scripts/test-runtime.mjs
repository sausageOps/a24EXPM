#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { build } from 'esbuild';
import { createServer } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { parseHTML } from 'linkedom';
import { inventory, inventoryPath } from './runtime-contract-inventory.mjs';

const core = readFileSync('src/runtime/experienceCore.js', 'utf8');
assert.equal(createHash('sha256').update(core).digest('hex'), 'a4c5275f64e00cb4c9df4570e45908ec475c570b121200950ba8f8c08232e189');
assert.deepEqual(JSON.parse(readFileSync(inventoryPath, 'utf8')), inventory());
// Static forensic invariants, not execution of compiled animation lifecycle.
for (const fragment of ['siteOldPageCleanups', 'barba.hooks.beforeEnter', 'barba.hooks.afterLeave', 'barba.hooks.afterEnter', 'preventRunning:!0', '__experienceStarted']) {
  assert.ok(core.includes(fragment), `Core lifecycle source invariant: ${fragment}`);
}

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let routes = 0, records = 0;
try {
  const { PageShell } = await server.ssrLoadModule('/src/components/PageShell.tsx');
  const { resolveRoute, ROUTE_PATHS } = await server.ssrLoadModule('/src/lib/router.ts');
  const { inspectRuntimeContract } = await server.ssrLoadModule('/src/runtime/runtimeDiagnostics.ts');
  const { PRODUCTIONS } = await server.ssrLoadModule('/src/data/productions.ts');
  for (const path of [...ROUTE_PATHS, '/missing-runtime-test']) {
    const route = resolveRoute(path);
    const html = renderToStaticMarkup(createElement(PageShell, { route }));
    const { document } = parseHTML(`<html><body>${html}</body></html>`);
    assert.deepEqual(inspectRuntimeContract(document), [], path);
    assert.equal(document.querySelectorAll('[data-barba="container"]').length, 1, path);
    assert.equal(document.querySelector('[data-barba-namespace]').getAttribute('data-barba-namespace'), route.kind === 'category' ? route.category.namespace : route.kind);
    const lightbox = document.querySelector('[data-trailer-lightbox]');
    assert.ok(!lightbox.closest('[data-barba="container"]'));
    for (const control of ['playpause', 'mute', 'fullscreen']) assert.ok(lightbox.querySelector(`[data-trailer-control="${control}"]`));
    for (const item of document.querySelectorAll('[data-film-item]')) {
      records++;
      for (const field of ['title', 'directors', 'year', 'starring', 'disc-art-url', 'disc-art-alt', 'detail-url']) assert.ok(item.querySelector(`[data-film-field="${field}"]`), `${path}: ${field}`);
      const url = item.querySelector('[data-film-field="detail-url"]').getAttribute('href');
      assert.ok(PRODUCTIONS.some(p => url === `/production/${p.slug}`));
      for (const review of item.querySelectorAll('[data-review-source-item]')) {
        for (const field of ['review-publication', 'review-testimonial', 'review-stars']) assert.ok(review.querySelector(`[data-film-field="${field}"]`));
        assert.ok(Number.isFinite(Number(review.querySelector('[data-film-field="review-stars"]').textContent)));
      }
    }
    for (const trigger of document.querySelectorAll('[data-trailer-src]')) {
      const src = trigger.getAttribute('data-trailer-src');
      assert.match(src, /^(?:[\w-]{11}|https?:\/\/(?:www\.)?(?:youtu\.be|youtube(?:-nocookie)?\.com)\/\S+|\S+\.(?:mp4|webm|ogg|mov)(?:\?.*)?)$/i);
    }
    if (route.kind === 'production') {
      assert.ok(document.querySelector('[data-production-hero]'));
      assert.ok(document.querySelector('[data-trailer-src]'));
    }
    if (['production', 'not-found'].includes(route.kind)) {
      const shelf = document.querySelector('[data-scroll-next]');
      for (const suffix of ['canvas', 'title', 'link']) assert.ok(shelf.querySelector(`[data-scroll-next-${suffix}]`));
      assert.ok(shelf.hasAttribute('data-scroll-next-source') || shelf.querySelector('[data-scroll-next-list]'));
    }
    assert.equal(renderToStaticMarkup(createElement(PageShell, { route })), html, 'diagnostic must not mutate rendered content');
    const before = document.toString();
    inspectRuntimeContract(document);
    assert.equal(document.toString(), before, 'diagnostic must not write DOM');
    routes++;
  }
  const { document } = parseHTML('<html><body><section data-disc-gallery><div data-film-item></div></section><a data-trailer-src=""></a><div data-trailer-lightbox></div></body></html>');
  const issues = inspectRuntimeContract(document);
  for (const expected of ['Missing [data-disc-canvas]', 'Empty gallery field title', 'Empty trailer source', 'Missing [data-trailer-frame]']) assert.ok(issues.includes(expected));
} finally { await server.close(); }

// Execute the real typed bootstrap bundled with instrumented dependency stubs.
// This verifies integration behavior, not the compiled runtime or real Barba.
const events = [], hooks = {};
const result = await build({
  entryPoints: ['src/runtime/bootstrapEngine.ts'], bundle: true, write: false,
  platform: 'node', format: 'cjs', define: { 'import.meta.env.DEV': 'false' },
  plugins: [{ name: 'bootstrap-test-dependencies', setup(b) {
    b.onResolve({ filter: /.*/ }, args => args.kind === 'entry-point' ? undefined : ({ path: args.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, args => {
      const path = args.path;
      if (path === 'gsap') return { contents: 'export const gsap={registerPlugin(){record("plugins")}};' };
      if (path === '@barba/core') return { contents: 'export default {hooks:{afterEnter(fn){captureHook("afterEnter",fn)}}};' };
      if (path.includes('localRouteResponder')) return { contents: 'export function installLocalRouteResponder(){record("responder")} export function installUnknownRouteFallback(){record("unknown-route-fallback")}' };
      if (path.includes('/router')) return { contents: 'export function resolveRoute(path){return path} export function syncDocumentMetadata(route){record("metadata:"+route)}' };
      if (path.includes('runtimeConfiguration')) return { contents: 'export function getRuntimeConfiguration(){return {brandName:"Test"}}' };
      if (path.includes('experienceCore')) return { contents: 'export function startExperienceCore(){record("core"); if(!window.THREE || !window.threeReady)throw Error("globals missing")}' };
      if (path.includes('runtimeDiagnostics')) return { contents: 'export function inspectRuntimeContract(){throw Error("production diagnostics executed")}' };
      const named = path.includes('RectArea') ? 'RectAreaLightUniformsLib' : path.split('/').pop();
      return { contents: path.startsWith('gsap/') || path.includes('RectArea') ? `export const ${named}={};` : 'export default {}; export const stub=true;' };
    });
  } }],
});
const attributes = {}, listeners = {};
const context = { module: { exports: {} }, record: e => events.push(e), captureHook: (name, fn) => (hooks[name] ||= []).push(fn),
  window: { location: { pathname: '/television' }, addEventListener: (name, fn) => { (listeners[name] ||= []).push(fn); } },
  document: {
    body: { setAttribute: (key, value) => { attributes[key] = value; } },
    documentElement: { toggleAttribute: (key, force) => { attributes[key] = Boolean(force); } },
  },
};
vm.runInNewContext(result.outputFiles[0].text, context);
const browserWindow = context.window;
delete context.window;
context.module.exports.bootstrapExperience();
assert.deepEqual(events, [], 'SSR call must not latch initialization');
context.window = browserWindow;
context.module.exports.bootstrapExperience();
context.module.exports.bootstrapExperience();
assert.deepEqual(events, ['responder', 'unknown-route-fallback', 'plugins', 'core']);
assert.equal(attributes['data-barba'], 'wrapper');
assert.equal(hooks.afterEnter.length, 1);
assert.equal(listeners.popstate.length, 1);
hooks.afterEnter[0](); listeners.popstate[0]();
assert.deepEqual(events.slice(-2), ['metadata:/television', 'metadata:/television']);
console.log(`Runtime contracts: ${routes} route documents, ${records} gallery records; malformed fixtures and read-only diagnostics passed.`);
console.log('Runtime hash/inventory, static lifecycle invariants, and executable stubbed bootstrap idempotence/order/metadata hooks passed. Not a browser test.');
