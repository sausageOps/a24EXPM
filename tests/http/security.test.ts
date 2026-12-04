/**
 * Production-server security tests (real HTTP against the real server.mjs).
 *
 * scripts/test-routes.mjs already proves the Phase 1 guards (9 traversal
 * spellings -> 403, %00 and %zz -> 400, five methods -> 405, HEAD bodyless,
 * project files not served). That suite is kept unchanged and still runs.
 * This file EXTENDS it with cases it does not contain: more traversal
 * spellings, null bytes and malformed encodings inside real paths, hostile
 * Host headers, additional methods, response hardening headers, and the rule
 * that a missing asset of any type is never answered with an HTML 200.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIST, LEAK_MARKERS, startProductionServer, type RawResponse, type RunningServer } from './support/server';

/** Compare documents by digest so a failure never prints a megabyte of HTML. */
const digest = (body: string): string => createHash('sha256').update(body).digest('hex').slice(0, 16);

let server: RunningServer;

beforeAll(async () => {
  server = await startProductionServer();
});

afterAll(async () => {
  await server?.stop();
});

function expectNoLeak(res: RawResponse, context: string): void {
  expect(res.body.includes(LEAK_MARKERS.packageJson), `${context}: leaked package.json`).toBe(false);
  expect(LEAK_MARKERS.passwd.test(res.body), `${context}: leaked /etc/passwd`).toBe(false);
  expect(res.body.includes(LEAK_MARKERS.serverSource), `${context}: leaked server source`).toBe(false);
}

describe('path traversal', () => {
  // Every spelling below resolves (after decoding) to a ".." path segment.
  const forbidden = [
    ['literal backslash segments', '/..\\..\\package.json'],
    ['mixed-case percent encoding', '/%2E%2E/%2E%2E/package.json'],
    ['dot + encoded dot', '/.%2e/package.json'],
    ['encoded dot + dot', '/%2e./package.json'],
    ['encoded backslash', '/..%5cpackage.json'],
    ['upper-case encoded backslash', '/..%5C..%5Cpackage.json'],
    ['double-encoded backslash', '/..%255c..%255cpackage.json'],
    ['traversal out of a real asset directory', '/images/..%2f..%2fpackage.json'],
    ['deep traversal from the artwork tree', '/media/films/%2e%2e/%2e%2e/%2e%2e/package.json'],
    ['traversal behind a valid route', '/production/tony/../../../package.json'],
    ['traversal behind a valid route (encoded)', '/production/tony/%2e%2e/%2e%2e/%2e%2e/etc/passwd'],
    ['trailing parent segment', '/fonts/..'],
    ['triple-encoded dots', '/%25252e%25252e/package.json'],
    ['traversal to the server source', '/../server.mjs'],
    ['traversal to the app source', '/..%2fsrc%2fmain.tsx'],
  ] as const;

  it.each(forbidden)('%s is rejected with 403: %s', async (_label, target) => {
    const res = await server.request(target);
    expect(res.status, `GET ${target}`).toBe(403);
    expect(res.headers['content-type']).toContain('text/plain');
    expectNoLeak(res, target);
    expect(res.body.includes(LEAK_MARKERS.appShell)).toBe(false);
  });

  it.each(forbidden)('%s is rejected for HEAD too: %s', async (_label, target) => {
    const res = await server.request(target, { method: 'HEAD' });
    expect(res.status, `HEAD ${target}`).toBe(403);
    expect(res.body).toBe('');
  });

  it('never serves a file from outside dist/, however the target is spelled', async () => {
    // Property check over generated spellings: whatever status the server
    // chooses, the response must be an error and must not contain the file.
    const dots = ['..', '%2e%2e', '%2E%2E', '.%2e', '%2e.', '%252e%252e'];
    const slashes = ['/', '%2f', '%2F', '\\', '%5c', '%255c'];
    const prefixes = ['', '/images', '/fonts', '/media/films/backrooms', '/production/tony'];
    const targets: string[] = [];
    for (const prefix of prefixes) {
      for (const dot of dots) {
        for (const slash of slashes) {
          const hop = `${dot}${slash}`;
          const depth = prefix.split('/').filter(Boolean).length + 1;
          targets.push(`${prefix}/${hop.repeat(depth)}package.json`);
        }
      }
    }
    expect(targets.length).toBe(dots.length * slashes.length * prefixes.length);
    for (const target of targets) {
      const res = await server.request(target);
      expect([400, 403, 404], `status of GET ${target}`).toContain(res.status);
      expectNoLeak(res, target);
    }
  });

  it('ignores traversal text in the query string of a valid route', async () => {
    const res = await server.request('/television?file=../../etc/passwd&x=%2e%2e%2f');
    expect(res.status).toBe(200);
    expect(res.body.includes(LEAK_MARKERS.appShell)).toBe(true);
    expectNoLeak(res, 'query string');
  });
});

describe('malformed and hostile encodings', () => {
  it.each([
    ['bare null byte', '/%00'],
    ['null byte inside an asset path', '/images/a24thumb.png%00.html'],
    ['null byte after a valid route', '/production/tony%00'],
    ['null byte before an extension', '/fonts/x%00.woff2'],
    ['double-encoded null byte is not decoded into a path', '/%2500'],
  ])('%s: %s', async (label, target) => {
    const res = await server.request(target);
    if (label.startsWith('double-encoded')) {
      // "%2500" decodes once to the literal text "%00": an unknown route, not a null byte.
      expect(res.status).toBe(404);
    } else {
      expect(res.status, `GET ${target}`).toBe(400);
      expect(res.headers['content-type']).toContain('text/plain');
    }
    expect(res.body.includes(LEAK_MARKERS.appShell + ' data-ok')).toBe(false);
    expectNoLeak(res, target);
  });

  it.each([
    ['lone percent sign', '/%'],
    ['non-hex escape', '/%zz'],
    ['truncated escape', '/%2'],
    ['truncated UTF-8 sequence', '/%E0%A4%A'],
    ['invalid UTF-8 continuation', '/%C3%28'],
    ['malformed escape inside a valid route', '/production/%zz'],
    ['malformed escape inside an asset path', '/images/%E0%A4%A.png'],
  ])('%s is rejected with 400: %s', async (_label, target) => {
    const res = await server.request(target);
    expect(res.status, `GET ${target}`).toBe(400);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.body.includes(LEAK_MARKERS.appShell)).toBe(false);
  });

  it('answers an oversized request target with a client error, not a crash', async () => {
    const res = await server.request(`/${'a'.repeat(70_000)}`).catch((error: Error) => error);
    if (res instanceof Error) {
      // Node may close the socket after sending 431; either way it is not a 2xx/5xx.
      expect(res.message).toMatch(/ECONNRESET|socket hang up|EPIPE/);
    } else {
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    }
    // The server must still be alive afterwards.
    const after = await server.request('/');
    expect(after.status).toBe(200);
  });
});

describe('HTTP methods', () => {
  const targets = ['/', '/television', '/production/tony', '/images/a24thumb.png', '/nope', '/missing.js'];
  const methods = ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE', 'PROPFIND', 'LOCK', 'PURGE'];

  it.each(methods)('%s is rejected with 405 and an Allow header on every kind of target', async (method) => {
    for (const target of targets) {
      const res = await server.request(target, { method });
      expect(res.status, `${method} ${target}`).toBe(405);
      expect(res.headers.allow, `${method} ${target} Allow header`).toBe('GET, HEAD');
      expect(res.body.includes(LEAK_MARKERS.appShell)).toBe(false);
    }
  });

  it('checks the method before the path, so a blocked method cannot probe for files', async () => {
    const existing = await server.request('/images/a24thumb.png', { method: 'DELETE' });
    const missing = await server.request('/images/not-there.png', { method: 'DELETE' });
    const traversal = await server.request('/../package.json', { method: 'DELETE' });
    expect([existing.status, missing.status, traversal.status]).toEqual([405, 405, 405]);
    expect(existing.body).toBe('Method Not Allowed');
    expect(missing.body).toBe('Method Not Allowed');
  });

  it('HEAD mirrors GET status and headers without a body', async () => {
    for (const target of ['/', '/television', '/production/tony', '/images/a24thumb.png', '/nope', '/missing.css']) {
      const get = await server.request(target);
      const head = await server.request(target, { method: 'HEAD' });
      expect(head.status, `HEAD ${target}`).toBe(get.status);
      expect(head.headers['content-type'], `HEAD ${target} content-type`).toBe(get.headers['content-type']);
      expect(head.body, `HEAD ${target} body`).toBe('');
    }
  });
});

describe('Host header', () => {
  // server.mjs is a static file server with no virtual hosts and no redirects.
  // The security property is therefore that a hostile Host header can change
  // nothing: same status, same document, never reflected, never a redirect.
  const hostile = [
    'evil.example.com',
    'evil.example.com:80',
    'localhost.evil.example.com',
    '127.0.0.1.evil.example.com',
    'a24.raviklaassens.com.evil.example.com',
    '[::ffff:7f00:1]',
    'xn--80ak6aa92e.com',
    "evil.example.com'\"><script>alert(1)</script>",
  ];

  it.each(hostile)('"%s" neither changes the response nor is reflected', async (host) => {
    const baseline = await server.request('/');
    const res = await server.request('/', { headers: { host } });
    expect(res.status).toBe(200);
    expect(digest(res.body), 'document served for a hostile Host').toBe(digest(baseline.body));
    expect(res.headers.location, 'no redirect may be derived from Host').toBeUndefined();
    expect(JSON.stringify(res.headers)).not.toContain('evil.example.com');
    expect(res.body.includes('evil.example.com')).toBe(false);
  });

  it.each(hostile)('"%s" does not turn an unknown route or a missing asset into a 200', async (host) => {
    const page = await server.request('/not-a-route', { headers: { host } });
    expect(page.status).toBe(404);
    expect(page.headers.location).toBeUndefined();
    expect(page.body.includes('evil.example.com')).toBe(false);
    const asset = await server.request('/images/missing.png', { headers: { host } });
    expect(asset.status).toBe(404);
    expect(asset.headers['content-type']).toContain('text/plain');
  });

  it('forwarding headers are ignored as well', async () => {
    const res = await server.request('/production/tony', {
      headers: {
        'x-forwarded-host': 'evil.example.com',
        'x-forwarded-proto': 'http',
        'x-original-url': '/../package.json',
        'x-rewrite-url': '/server.mjs',
      },
    });
    expect(res.status).toBe(200);
    expect(res.headers.location).toBeUndefined();
    expect(res.body.includes(LEAK_MARKERS.appShell)).toBe(true);
    expectNoLeak(res, 'forwarding headers');
  });
});

describe('missing assets are never answered with an HTML document', () => {
  const directories = ['', '/images', '/fonts', '/assets', '/media/films/backrooms', '/production'];
  const extensions = [
    'png', 'jpg', 'webp', 'avif', 'svg', 'ico', 'gif',
    'css', 'js', 'mjs', 'map', 'json',
    'woff', 'woff2', 'ttf', 'otf',
    'mp4', 'webm', 'wasm', 'txt', 'xml',
  ];

  it.each(extensions)('missing .%s -> 404 text/plain in every directory', async (extension) => {
    for (const directory of directories) {
      const target = `${directory}/definitely-missing-${extension}.${extension}`;
      // A navigating browser sends Accept: text/html. That must not earn the shell.
      const res = await server.request(target, { headers: { accept: 'text/html,*/*' } });
      expect(res.status, `GET ${target}`).toBe(404);
      expect(res.headers['content-type'], `GET ${target} content-type`).toContain('text/plain');
      expect(res.headers['content-type']).not.toContain('text/html');
      expect(res.body.includes(LEAK_MARKERS.appShell), `GET ${target} must not be the app shell`).toBe(false);
      expect(/<html/i.test(res.body), `GET ${target} must not be an HTML document`).toBe(false);
    }
  });

  it('a real asset name with the wrong extension or case is still a 404', async () => {
    for (const target of ['/images/a24thumb.PNG', '/images/a24thumb.jpg', '/images/a24thumb.png.bak', '/IMAGES/a24thumb.png']) {
      const res = await server.request(target);
      expect(res.status, target).toBe(404);
      expect(res.headers['content-type']).toContain('text/plain');
    }
  });

  it('directories and dotfiles are not listed or served', async () => {
    // A directory is answered exactly like any other unknown route: the 404
    // document, byte for byte — never a generated file index.
    const notFoundDocument = digest((await server.request('/definitely-not-a-route')).body);
    for (const target of ['/images/', '/images', '/fonts/', '/media/', '/media/films/', '/media/films/backrooms/']) {
      const res = await server.request(target);
      expect(res.status, target).toBe(404);
      expect(digest(res.body), `${target} must be the plain 404 document`).toBe(notFoundDocument);
    }
    for (const target of ['/.env', '/.git/config', '/.gitignore', '/.npmrc', '/node_modules/react/package.json', '/vite.config.ts', '/tsconfig.json', '/package-lock.json']) {
      const res = await server.request(target);
      expect(res.status, target).toBe(404);
      expectNoLeak(res, target);
    }
  });

  it('every file that actually exists in dist/ is served with a non-HTML type unless it is HTML', async () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else files.push(`/${path.relative(DIST, full).split(path.sep).join('/')}`);
      }
    };
    walk(DIST);
    expect(files.length).toBeGreaterThan(72); // at least the 72 artwork files
    for (const file of files) {
      const res = await server.request(encodeURI(file), { method: 'HEAD' });
      expect(res.status, `HEAD ${file}`).toBe(200);
      const type = String(res.headers['content-type']);
      if (file.endsWith('.html')) expect(type, file).toContain('text/html');
      else expect(type, file).not.toContain('text/html');
    }
  });
});

describe('response hardening headers', () => {
  it('sends X-Content-Type-Options: nosniff on every kind of response', async () => {
    const targets: Array<[string, string, number]> = [
      ['GET', '/', 200],
      ['GET', '/production/tony', 200],
      ['GET', '/images/a24thumb.png', 200],
      ['GET', '/nope', 404],
      ['GET', '/missing.js', 404],
      ['GET', '/../package.json', 403],
      ['GET', '/%zz', 400],
      ['POST', '/', 405],
    ];
    for (const [method, target, status] of targets) {
      const res = await server.request(target, { method });
      expect(res.status, `${method} ${target}`).toBe(status);
      expect(res.headers['x-content-type-options'], `${method} ${target}`).toBe('nosniff');
    }
  });

  it('never lets an error page or the app shell be cached as a long-lived asset', async () => {
    const shell = await server.request('/');
    expect(shell.headers['cache-control']).toBe('no-cache');
    const notFound = await server.request('/nope');
    expect(notFound.status).toBe(404);
    expect(notFound.headers['cache-control']).toBe('no-cache');
    expect(notFound.headers['x-a24-route-status']).toBe('404');
    const asset = await server.request('/images/a24thumb.png');
    expect(asset.headers['cache-control']).toBe('public, max-age=86400');
    expect(asset.headers['x-a24-route-status']).toBeUndefined();
  });

  it('unknown routes return the 404 document, valid routes the app document', async () => {
    const notFound = await server.request('/production/not-a-real-film');
    expect(notFound.status).toBe(404);
    expect(notFound.headers['content-type']).toContain('text/html');
    expect(notFound.body.includes(LEAK_MARKERS.appShell)).toBe(true);
    expect(notFound.body.includes('<title>A24 — 404</title>')).toBe(true);
    const valid = await server.request('/production/tony');
    expect(valid.status).toBe(200);
    expect(valid.body.includes('<title>A24 — 404</title>')).toBe(false);
  });
});

describe('negotiated compression and conditional delivery', () => {
  it('serves the single-file shell compressed only when the client accepts it', async () => {
    const identity = await server.request('/production/tony', { method: 'HEAD' });
    const brotli = await server.request('/production/tony', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'gzip, deflate, br' },
    });
    const gzip = await server.request('/production/tony', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'gzip' },
    });

    expect(identity.headers['content-encoding']).toBeUndefined();
    expect(String(identity.headers.vary)).toContain('Accept-Encoding');
    const identityBytes = Number(identity.headers['content-length']);
    expect(identityBytes).toBeGreaterThan(2_000_000);

    expect(brotli.headers['content-encoding']).toBe('br');
    expect(String(brotli.headers.vary)).toContain('Accept-Encoding');
    expect(Number(brotli.headers['content-length'])).toBeLessThan(identityBytes / 2);
    expect(brotli.headers.etag).toBe(identity.headers.etag);

    expect(gzip.headers['content-encoding']).toBe('gzip');
    expect(Number(gzip.headers['content-length'])).toBeLessThan(identityBytes / 2);
  });

  it('does not compress a coding the client refused with q=0', async () => {
    const refused = await server.request('/', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'gzip;q=0, br;q=0' },
    });
    expect(refused.headers['content-encoding']).toBeUndefined();
    expect(Number(refused.headers['content-length'])).toBeGreaterThan(2_000_000);
    expect(String(refused.headers.vary)).toContain('Accept-Encoding');
  });

  it('leaves already-compressed media bytes untouched', async () => {
    const image = await server.request('/media/films/backrooms/disc.webp', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'gzip, br' },
    });
    expect(image.status).toBe(200);
    expect(image.headers['content-encoding']).toBeUndefined();
    expect(image.headers['content-type']).toContain('image/webp');
  });

  it('revalidates the shell with a 304 and keeps the 404 status on compressed errors', async () => {
    const shell = await server.request('/', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'br' },
    });
    const etag = String(shell.headers.etag);
    expect(etag).toMatch(/^W\/"/);

    const notModified = await server.request('/', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'br', 'if-none-match': etag },
    });
    expect(notModified.status).toBe(304);
    expect(notModified.headers.etag).toBe(etag);
    expect(notModified.headers['cache-control']).toBe('no-cache');
    expect(notModified.body).toBe('');

    const wildcard = await server.request('/', {
      method: 'HEAD',
      headers: { 'if-none-match': '*' },
    });
    expect(wildcard.status).toBe(304);

    const missing = await server.request('/definitely-not-a-route', {
      method: 'HEAD',
      headers: { 'accept-encoding': 'br' },
    });
    expect(missing.status).toBe(404);
    expect(missing.headers['x-a24-route-status']).toBe('404');
    expect(missing.headers['content-encoding']).toBe('br');
    expect(Number(missing.headers['content-length'])).toBeLessThan(1_000_000);
  });
});
