#!/usr/bin/env node
/**
 * Route + asset regression tests (real HTTP requests, not code inspection).
 *
 *   node scripts/test-routes.mjs                      # builds nothing; starts server.mjs
 *   node scripts/test-routes.mjs --base http://127.0.0.1:3000   # test a running server (dev or prod)
 *   node scripts/test-routes.mjs --json               # machine-readable results
 *
 * Verifies, for every one of the 26 routes:
 *   - direct open -> 200 text/html app shell
 *   - query string -> 200
 *   - trailing slash -> 200
 *   - HEAD -> 200
 * and the negative cases:
 *   - unknown route / nested route / unknown production slug -> 404
 *   - missing image / script / stylesheet / font -> 404, never the app shell
 *   - every locally referenced asset -> 200 with the right MIME type
 *   - no route answers with a redirect
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanLocalAssets } from './check-assets.mjs';
import { createContentServer, loadContentModules } from './validate-content.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const argv = process.argv.slice(2);
const getArg = (name) => {
  const idx = argv.indexOf(name);
  return idx === -1 ? null : argv[idx + 1];
};
const BASE = getArg('--base');
const PORT = Number(getArg('--port') || 4174);
const JSON_OUT = argv.includes('--json');

/* ---------------------------------------------------------------- */
/* Expected routes: derived from the production data itself          */
/*                                                                  */
/* Loaded through Vite's SSR loader — the same modules the app       */
/* imports — so the expected slugs, titles and detail links come     */
/* from the authoritative catalog and its helpers, never from        */
/* regex-parsing the source file.                                   */
/* ---------------------------------------------------------------- */

const contentServer = await createContentServer();
let contentModules;
try {
  contentModules = await loadContentModules(contentServer);
} finally {
  await contentServer.close();
}
const { PRODUCTIONS: catalog, selectors, router } = contentModules;

const productions = catalog.map((production) => {
  const route = router.resolveRoute(selectors.productionPath(production));
  return { slug: production.slug, pageTitle: route.title, description: route.description, path: route.pathname };
});

/** Every internal production link the data generates (gallery entries, Index dropdown). */
const detailLinks = selectors.productionPaths();

const routes = [
  { path: '/', title: router.resolveRoute('/').title, kind: 'category' },
  { path: '/television', title: router.resolveRoute('/television').title, kind: 'category' },
  ...productions.map((p) => ({ path: p.path, title: p.pageTitle, kind: 'production' })),
];

/* ---------------------------------------------------------------- */
/* Harness                                                           */
/* ---------------------------------------------------------------- */

const results = [];
async function check(name, urlPath, expectation) {
  const {
    method = 'GET',
    accept = 'text/html,application/xhtml+xml',
    status,
    contentTypeIncludes,
    contentTypeExcludes,
    bodyIncludes,
    bodyExcludes,
  } = expectation;

  const record = { name, path: urlPath, method, ok: true, details: [] };
  let res;
  try {
    res = await fetch(urlPath, {
      method,
      redirect: 'manual',
      headers: { accept },
    });
  } catch (error) {
    record.ok = false;
    record.details.push(`request failed: ${error.message}`);
    results.push(record);
    return record;
  }

  const contentType = res.headers.get('content-type') || '';
  const body = method === 'HEAD' ? '' : await res.text();
  record.status = res.status;
  record.contentType = contentType;

  const fail = (message) => {
    record.ok = false;
    record.details.push(message);
  };

  if (status !== undefined && res.status !== status) fail(`expected ${status}, got ${res.status}`);
  if (contentTypeIncludes && !contentType.includes(contentTypeIncludes)) {
    fail(`expected content-type ~ ${contentTypeIncludes}, got "${contentType}"`);
  }
  if (contentTypeExcludes && contentType.includes(contentTypeExcludes)) {
    fail(`content-type must not be ${contentTypeExcludes}, got "${contentType}"`);
  }
  if (bodyIncludes && !body.includes(bodyIncludes)) fail(`body missing "${bodyIncludes}"`);
  if (bodyExcludes && body.includes(bodyExcludes)) fail(`body must not include "${bodyExcludes}"`);

  results.push(record);
  return record;
}

const MIME_BY_EXT = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

/**
 * Raw HTTP request that sends the request target verbatim.
 * `fetch()` normalises "/../" before sending, so traversal tests need node:http.
 */
function rawHttp(baseUrl, rawPath, method = 'GET') {
  const { hostname, port } = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname, port, path: rawPath, method, headers: { accept: 'text/html' } },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

/** Production server security guards (server.mjs). */
async function runSecuritySuite(base) {
  const record = (name, ok, details = []) => results.push({ name, ok, details });

  const expectStatus = async (name, rawPath, method, expected) => {
    const res = await rawHttp(base, rawPath, method);
    const details = [];
    if (res.status !== expected) details.push(`expected ${expected}, got ${res.status}`);
    if (expected !== 200 && /root:[x*]?:/.test(res.body)) details.push('leaked /etc/passwd content');
    if (expected !== 200 && res.body.includes('"react-vite-tailwind"')) {
      details.push('leaked project package.json content');
    }
    if (expected === 405 && !String(res.headers.allow || '').includes('GET')) {
      details.push(`missing Allow header (got "${res.headers.allow ?? ''}")`);
    }
    record(`${name} (${method} ${rawPath})`, details.length === 0, details);
    return res;
  };

  // Path traversal: literal, encoded, double-encoded, backslash, ambiguous "//".
  const traversalCases = [
    '/../package.json',
    '/../../etc/passwd',
    '/..%2f..%2fpackage.json',
    '/%2e%2e/package.json',
    '/%2e%2e%2f%2e%2e%2fetc%2fpasswd',
    '/%252e%252e%252fpackage.json',
    '/fonts/../../package.json',
    '/..%5c..%5cwindows%5csystem32',
    '//etc/passwd',
  ];
  for (const traversalPath of traversalCases) {
    await expectStatus('traversal blocked', traversalPath, 'GET', 403);
  }

  // Malformed / hostile encodings.
  await expectStatus('null byte rejected', '/%00', 'GET', 400);
  await expectStatus('malformed encoding rejected', '/%zz', 'GET', 400);

  // Method restrictions.
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    await expectStatus('method rejected', '/', method, 405);
  }
  await expectStatus('method rejected on valid route', '/television', 'POST', 405);
  await expectStatus('method rejected on unknown route', '/nope', 'POST', 405);

  // Only ./dist is public: project sources and root metadata must not be served.
  await expectStatus('project root not exposed', '/package.json', 'GET', 404);
  await expectStatus('server source not exposed', '/server.mjs', 'GET', 404);
  await expectStatus('app source not exposed', '/src/main.tsx', 'GET', 404);

  // HEAD stays valid and bodyless.
  const headRes = await rawHttp(base, '/', 'HEAD');
  const headDetails = [];
  if (headRes.status !== 200) headDetails.push(`expected 200, got ${headRes.status}`);
  if (headRes.body !== '') headDetails.push('HEAD returned a body');
  record('HEAD / bodyless 200', headDetails.length === 0, headDetails);

  // The guards must not have broken normal traffic.
  const afterRes = await rawHttp(base, '/production/backrooms', 'GET');
  record(
    'valid route still 200 after security cases',
    afterRes.status === 200 && afterRes.body.includes('id="root"'),
    [`got ${afterRes.status}`]
  );
}

async function runSuite(base) {
  const url = (p) => `${base}${p}`;
  const shellMarker = 'id="root"';

  // 1. Every valid route: direct, query, trailing slash, HEAD.
  for (const route of routes) {
    await check(`route ${route.path}`, url(route.path), {
      status: 200,
      contentTypeIncludes: 'text/html',
      bodyIncludes: shellMarker,
    });
    const withQuery = route.path === '/' ? '/?utm_source=test' : `${route.path}?utm_source=test&lang=en`;
    await check(`route ${withQuery}`, url(withQuery), {
      status: 200,
      contentTypeIncludes: 'text/html',
      bodyIncludes: shellMarker,
    });
    if (route.path !== '/') {
      await check(`route ${route.path}/`, url(`${route.path}/`), {
        status: 200,
        contentTypeIncludes: 'text/html',
        bodyIncludes: shellMarker,
      });
    }
    await check(`HEAD ${route.path}`, url(route.path), { method: 'HEAD', status: 200 });
  }

  // 2. Shell aliases.
  for (const alias of ['/index', '/index.html']) {
    await check(`alias ${alias}`, url(alias), {
      status: 200,
      contentTypeIncludes: 'text/html',
      bodyIncludes: shellMarker,
    });
  }

  // 2b. The shell's inline preload script must carry the configured gallery routes
  //     (tokens resolved from SITE_CONFIG.routes by vite.routePlugin.ts): never a
  //     hardcoded copy and never an unresolved token.
  {
    const shellRes = await fetch(url('/index.html'), { redirect: 'manual', headers: { accept: 'text/html' } });
    const shell = await shellRes.text();
    const shellRecord = { name: 'shell preload script uses SITE_CONFIG.routes', ok: true, details: [], status: shellRes.status };
    if (shellRes.status !== 200) shellRecord.details.push(`expected 200, got ${shellRes.status}`);
    if (shell.includes('__SITE_GALLERY_ROUTES__')) shellRecord.details.push('unresolved route token in the served shell');
    const literal = `var galleries = ${JSON.stringify(contentModules.SITE_CONFIG.categories.map((category) => category.path))};`;
    if (!shell.includes(literal)) shellRecord.details.push(`missing "${literal}"`);
    shellRecord.ok = shellRecord.details.length === 0;
    results.push(shellRecord);
  }

  // 3. Unknown routes must be genuine 404s, still able to render the 404 page.
  const unknownRoutes = [
    '/this-route-does-not-exist',
    '/does-not-exist/nested/deep',
    '/production/not-a-real-film',
    '/production',
    '/television/extra',
    '/television-films',
    '/PRODUCTION/backrooms',
  ];
  for (const unknown of unknownRoutes) {
    await check(`404 ${unknown}`, url(unknown), {
      status: 404,
      contentTypeIncludes: 'text/html',
      bodyIncludes: shellMarker,
    });
  }
  await check('404 unknown route with query', url('/nope?x=1'), { status: 404 });
  await check('404 unknown route with trailing slash', url('/nope/'), { status: 404 });

  // 4. Missing assets must be 404 and must never receive the app shell.
  const missingAssets = [
    ['/images/definitely-missing.png', 'image/*'],
    ['/assets/missing-chunk.js', 'text/javascript'],
    ['/scripts/missing.js', 'text/javascript'],
    ['/styles/missing.css', 'text/css'],
    ['/fonts/missing-font.woff2', 'font/woff2'],
    ['/media/films/nope/disc.webp', 'image/webp'],
  ];
  for (const [assetPath, accept] of missingAssets) {
    const record = await check(`missing asset ${assetPath}`, url(assetPath), {
      status: 404,
      accept,
      bodyExcludes: shellMarker,
    });
    if (record.contentType && record.contentType.includes('text/html') && !record.ok) {
      record.details.push('HTML document served for a missing asset');
    }
  }

  // 5. Every locally referenced asset loads with the correct MIME type.
  const assets = [...scanLocalAssets().keys()].sort();
  for (const assetPath of assets) {
    const ext = path.extname(assetPath).toLowerCase();
    await check(`asset ${assetPath}`, url(assetPath), {
      status: 200,
      accept: '*/*',
      contentTypeIncludes: MIME_BY_EXT[ext] ?? '',
    });
  }

  // 6. Every internal navigation target in the data must be a real route, so
  //    client-side navigation can never land on a 404 through a broken link.
  //    (Links are generated by productionPath() for every record — the same helper the
  //    gallery and Index dropdown use.)
  const detailUrls = detailLinks;
  const linkRecord = { name: 'internal links', ok: true, details: [] };
  if (detailUrls.length !== productions.length) {
    linkRecord.ok = false;
    linkRecord.details.push(
      `found ${detailUrls.length} gallery detail links for ${productions.length} productions`
    );
  }
  for (const href of [...new Set(detailUrls)]) {
    if (!routes.some((route) => route.path === href)) {
      linkRecord.ok = false;
      linkRecord.details.push(`${href} is linked but is not a valid route`);
      continue;
    }
    const res = await fetch(url(href), { redirect: 'manual', headers: { accept: 'text/html' } });
    if (res.status !== 200) {
      linkRecord.ok = false;
      linkRecord.details.push(`${href} -> ${res.status}`);
    }
  }
  results.push(linkRecord);

  // 7. Production manifest, when present, must match the source data.
  const manifestPath = path.join(DIST, 'routes.json');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const manifestRoutes = new Map(manifest.routes.map((r) => [r.path, r]));
    const record = { name: 'routes.json manifest', ok: true, details: [] };
    if (manifestRoutes.size !== routes.length) {
      record.ok = false;
      record.details.push(`manifest has ${manifestRoutes.size} routes, expected ${routes.length}`);
    }
    for (const route of routes) {
      const entry = manifestRoutes.get(route.path);
      if (!entry) {
        record.ok = false;
        record.details.push(`missing ${route.path}`);
        continue;
      }
      if (entry.title !== route.title) {
        record.ok = false;
        record.details.push(`${route.path}: title "${entry.title}" != "${route.title}"`);
      }
    }
    results.push(record);
  }
}

/* ---------------------------------------------------------------- */
/* Server lifecycle                                                  */
/* ---------------------------------------------------------------- */

let child = null;

async function waitForServer(base, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(base, { redirect: 'manual' });
      if (res.status > 0) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return false;
}

async function main() {
  let base = BASE;
  if (!base) {
    if (!fs.existsSync(path.join(DIST, 'index.html'))) {
      console.error('dist/index.html not found. Run `npm run build` first, or pass --base <url>.');
      process.exit(1);
    }
    child = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let serverLog = '';
    child.stdout.on('data', (chunk) => {
      serverLog += chunk;
    });
    child.stderr.on('data', (chunk) => {
      serverLog += chunk;
    });
    base = `http://127.0.0.1:${PORT}`;
    const ready = await waitForServer(base);
    if (!ready) {
      console.error(`server did not start on ${base}\n${serverLog}`);
      child.kill('SIGTERM');
      process.exit(1);
    }
  }

  await runSuite(base);

  // Security guards live in server.mjs; run them when we spawned it ourselves
  // (or explicitly with --security against another production server).
  const securityRan = !BASE || argv.includes('--security');
  if (securityRan) await runSecuritySuite(base);

  const failed = results.filter((r) => !r.ok);
  if (JSON_OUT) {
    console.log(JSON.stringify({ base, total: results.length, failed: failed.length, results }, null, 2));
  } else {
    console.log(`Route + asset tests against ${base}`);
    console.log(`  checks: ${results.length}   passed: ${results.length - failed.length}   failed: ${failed.length}`);
    const routeChecks = results.filter((r) => r.name.startsWith('route /') && r.method !== 'HEAD');
    console.log(`  valid routes verified: ${new Set(routeChecks.map((r) => r.path.split('?')[0].replace(/\/$/, ''))).size}`);
    console.log(`  production server security checks: ${securityRan ? 'run' : 'skipped (--base without --security)'}`);
    if (failed.length) {
      console.log('\nFAILURES');
      for (const record of failed) {
        console.log(`  ✗ ${record.name} -> ${record.status ?? 'n/a'} ${record.contentType ?? ''}`);
        for (const detail of record.details) console.log(`      ${detail}`);
      }
    } else {
      console.log('  ✓ all route, 404 and asset checks passed');
    }
  }

  if (child) child.kill('SIGTERM');
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  if (child) child.kill('SIGTERM');
  process.exit(1);
});
