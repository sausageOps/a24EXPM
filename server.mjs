#!/usr/bin/env node
/**
 * A24 master copy — production static server.
 *
 * Serves the `vite build` output from ./dist with honest HTTP status codes:
 *   - existing file                      -> 200
 *   - valid SPA route (/… known)         -> 200 + index.html
 *   - unknown route / missing asset      -> 404 (+ 404.html for navigations)
 *
 * No dependencies. Node 18+.
 *
 *   npm run build && npm start        # http://localhost:3000
 *   PORT=8080 npm start
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
};

function fail(message) {
  console.error(`[a24-server] ${message}`);
  process.exit(1);
}

function loadRoutes() {
  const manifestPath = path.join(ROOT, 'routes.json');
  if (!fs.existsSync(manifestPath)) {
    fail('dist/routes.json is missing. Run `npm run build` before `npm start`.');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const routes = Array.isArray(manifest.routes) ? manifest.routes : [];
  if (routes.length === 0) fail('dist/routes.json contains no routes; rebuild the project.');
  return new Set(routes.map((route) => route.path));
}

const VALID_ROUTES = loadRoutes();
const FILE_LIKE_RE = /\.[a-z0-9]{1,8}$/i;
const INDEX_HTML = path.join(ROOT, 'index.html');
const NOT_FOUND_HTML = path.join(ROOT, '404.html');

const MAX_DECODE_PASSES = 3;
const TRAVERSAL_SEGMENT_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/;

// The single-file application document is large but highly compressible. Keep
// compressed copies in memory after the first request so negotiated delivery
// does not repeatedly spend CPU on the same immutable build output. Media and
// font files are already compressed and are intentionally excluded.
const COMPRESSIBLE_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.xml',
]);
const MIN_COMPRESS_BYTES = 1024;
const compressedCache = new Map();

/**
 * Parse Accept-Encoding without treating `gzip;q=0` as permission to send
 * gzip. Unknown codings are ignored; identity remains the fallback.
 */
function negotiateEncoding(req) {
  const header = req.headers['accept-encoding'];
  if (!header) return null;
  const accepted = new Map();
  for (const part of String(header).split(',')) {
    const [rawName, ...params] = part.trim().toLowerCase().split(';');
    if (!rawName) continue;
    let quality = 1;
    for (const param of params) {
      const match = /^\s*q\s*=\s*([0-9.]+)\s*$/i.exec(param);
      if (match) quality = Number.parseFloat(match[1]);
    }
    if (Number.isFinite(quality) && quality > 0) accepted.set(rawName, quality);
  }
  if (accepted.has('br')) return 'br';
  if (accepted.has('gzip')) return 'gzip';
  return null;
}

function weakEtag(stat) {
  return `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
}

function ifNoneMatchMatches(header, etag) {
  if (!header) return false;
  const normalize = (value) => value.trim().replace(/^W\//i, '');
  const expected = normalize(etag);
  return String(header)
    .split(',')
    .some((value) => value.trim() === '*' || normalize(value) === expected);
}

function compressedFile(filePath, stat, encoding) {
  const key = `${filePath}\0${stat.size}\0${stat.mtimeMs}\0${encoding}`;
  const cached = compressedCache.get(key);
  if (cached) return cached;

  const source = fs.readFileSync(filePath);
  const body =
    encoding === 'br'
      ? zlib.brotliCompressSync(source, {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
            [zlib.constants.BROTLI_PARAM_SIZE_HINT]: source.length,
          },
        })
      : zlib.gzipSync(source, { level: 6 });

  // One entry per served text document/encoding. The map is bounded so a
  // long-running server cannot grow it without limit if dist/ is replaced.
  if (compressedCache.size >= 16) compressedCache.clear();
  compressedCache.set(key, body);
  return body;
}

/**
 * Decode percent-encoding repeatedly so double-encoded traversal
 * (`%252e%252e%252f`) is caught as well as single-encoded (`%2e%2e%2f`).
 * Throws on malformed encoding, which the caller reports as 400.
 */
function decodePathRepeatedly(rawPath) {
  let value = rawPath;
  for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
    const next = decodeURIComponent(value);
    if (next === value) return value;
    value = next;
  }
  return value;
}

function hasTraversalSegment(value) {
  return TRAVERSAL_SEGMENT_RE.test(value);
}

/** Mirrors the client-side `normalizePathname` in src/lib/router.ts. */
function normalizeRoute(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/index' || clean === '/index.html') return '/';
  return clean;
}

function sendText(res, status, message, method) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(method === 'HEAD' ? undefined : message);
}

async function sendFile(req, res, filePath, status) {
  const stat = await fsp.stat(filePath);
  if (!stat.isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const isShell = ext === '.html';
  const cacheControl = status === 404 || isShell ? 'no-cache' : 'public, max-age=86400';
  const etag = weakEtag(stat);
  const compressible =
    COMPRESSIBLE_EXTENSIONS.has(ext) && stat.size >= MIN_COMPRESS_BYTES;
  const encoding = compressible ? negotiateEncoding(req) : null;

  if (ifNoneMatchMatches(req.headers['if-none-match'], etag)) {
    res.statusCode = 304;
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('ETag', etag);
    res.setHeader('Last-Modified', stat.mtime.toUTCString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (compressible) res.setHeader('Vary', 'Accept-Encoding');
    if (status !== 200) res.setHeader('X-A24-Route-Status', String(status));
    res.end();
    return true;
  }

  const body = encoding ? compressedFile(filePath, stat, encoding) : null;
  res.statusCode = status;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Content-Length', body ? body.length : stat.size);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', stat.mtime.toUTCString());
  if (compressible) res.setHeader('Vary', 'Accept-Encoding');
  if (encoding && body) res.setHeader('Content-Encoding', encoding);
  if (status !== 200) res.setHeader('X-A24-Route-Status', String(status));

  if (req.method === 'HEAD') {
    res.end();
    return true;
  }

  if (body) {
    res.end(body);
    return true;
  }

  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    res.on('close', resolve);
    res.on('finish', resolve);
    stream.pipe(res);
  });
  return true;
}

async function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendText(res, 405, 'Method Not Allowed', req.method);
    return;
  }

  const url = new URL(req.url || '/', 'http://localhost');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendText(res, 400, 'Bad Request', req.method);
    return;
  }
  if (pathname.includes('\0')) {
    sendText(res, 400, 'Bad Request', req.method);
    return;
  }

  // Reject path traversal before URL normalisation can hide it. WHATWG URL
  // parsing collapses literal "/../" segments, so check the raw request target
  // and its repeatedly-decoded form; a leading "//" is treated as ambiguous.
  const rawPath = (req.url || '/').split('?')[0].split('#')[0];
  let decodedForSafety;
  try {
    decodedForSafety = decodePathRepeatedly(rawPath);
  } catch {
    sendText(res, 400, 'Bad Request', req.method);
    return;
  }
  if (
    hasTraversalSegment(rawPath) ||
    hasTraversalSegment(decodedForSafety) ||
    rawPath.startsWith('//')
  ) {
    sendText(res, 403, 'Forbidden', req.method);
    return;
  }

  // 1. Real files (assets, prerendered route documents, index.html).
  const resolved = path.resolve(ROOT, `.${pathname}`);
  if (resolved === ROOT || resolved.startsWith(ROOT + path.sep)) {
    if (fs.existsSync(resolved)) {
      const stat = fs.statSync(resolved);
      if (stat.isFile()) {
        await sendFile(req, res, resolved, 200);
        return;
      }
      // The root directory is the SPA shell, not an implicit valid category.
      if (stat.isDirectory() && resolved !== ROOT) {
        const dirIndex = path.join(resolved, 'index.html');
        if (fs.existsSync(dirIndex)) {
          await sendFile(req, res, dirIndex, 200);
          return;
        }
      }
    }
  } else {
    sendText(res, 403, 'Forbidden', req.method);
    return;
  }

  // 2. Valid application routes boot the SPA shell with HTTP 200.
  if (VALID_ROUTES.has(normalizeRoute(pathname))) {
    await sendFile(req, res, INDEX_HTML, 200);
    return;
  }

  // 3. Anything else is a genuine 404. Asset-like misses (missing .js/.css/
  //    image/font) get a plain-text 404 - never an HTML document. Page
  //    navigations get 404.html so the React not-found experience renders
  //    while the response status stays truthful.
  if (FILE_LIKE_RE.test(pathname)) {
    sendText(res, 404, 'Not Found', req.method);
    return;
  }
  if (fs.existsSync(NOT_FOUND_HTML)) {
    await sendFile(req, res, NOT_FOUND_HTML, 404);
    return;
  }
  sendText(res, 404, 'Not Found', req.method);
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error('[a24-server] request failed:', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    }
    res.end('Internal Server Error');
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[a24-server] serving ${ROOT}`);
  console.log(`[a24-server] ${VALID_ROUTES.size} valid routes, 404 document: ${
    fs.existsSync(NOT_FOUND_HTML) ? '404.html' : 'plain text'
  }`);
  console.log(`[a24-server] listening on http://${HOST}:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
