#!/usr/bin/env node
/**
 * Exact host-allowlist tests for the Vite dev/preview servers.
 *
 *   npm run test:hosts                     # against http://127.0.0.1:3000
 *   npm run test:hosts -- --port 4173      # against the preview server
 *
 * Servers must already be running (`npm run dev` / `npm run preview`).
 *
 * Expectations come from the real environment, never from guesses:
 *   - the two exact E2B preview hostnames are built from E2B_SANDBOX_ID
 *   - loopback / IP literals pass because Vite 7 allows them inherently
 *   - everything else — including other *.e2b.app subdomains and the apex —
 *     must be rejected with 403
 *   - any host listed in PREVIEW_ALLOWED_HOSTS must be accepted
 */
import http from 'node:http';

const argv = process.argv.slice(2);
const getArg = (name) => {
  const idx = argv.indexOf(name);
  return idx === -1 ? null : argv[idx + 1];
};

const PORT = Number(getArg('--port') || 3000);
const BASE = getArg('--base') || `http://127.0.0.1:${PORT}`;
const SANDBOX_ID = (process.env.E2B_SANDBOX_ID ?? '').trim();
const DEV_PREVIEW_PORT = 3000;
const PREVIEW_SERVER_PORT = 4173;

const previewHosts = SANDBOX_ID
  ? [
      `${DEV_PREVIEW_PORT}-${SANDBOX_ID}.e2b.app`,
      `${PREVIEW_SERVER_PORT}-${SANDBOX_ID}.e2b.app`,
    ]
  : [];

const customHosts = (process.env.PREVIEW_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

function requestWithHost(hostHeader) {
  const { hostname, port } = new URL(BASE);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname,
        port,
        path: '/',
        method: 'GET',
        headers: { host: hostHeader, accept: 'text/html' },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

const cases = [];

// 1. Exact preview hostnames (live preview must keep working).
for (const host of previewHosts) {
  cases.push({ host, expected: 200, why: 'exact E2B preview host' });
}

// 2. Loopback and IP literals – allowed by Vite itself.
cases.push(
  { host: `localhost:${PORT}`, expected: 200, why: 'localhost' },
  { host: `127.0.0.1:${PORT}`, expected: 200, why: 'IPv4 loopback' },
  { host: `[::1]:${PORT}`, expected: 200, why: 'IPv6 loopback' }
);

// 3. Explicit custom hosts from the environment.
for (const host of customHosts) {
  cases.push({ host, expected: 200, why: 'PREVIEW_ALLOWED_HOSTS entry' });
}

// 4. Unrelated *.e2b.app hostnames, apex and foreign hosts must be rejected.
if (SANDBOX_ID) {
  cases.push(
    { host: `9999-${SANDBOX_ID}.e2b.app`, expected: 403, why: 'wrong port prefix' },
    { host: `abc-${SANDBOX_ID}.e2b.app`, expected: 403, why: 'non-numeric port prefix' },
    { host: `${SANDBOX_ID}.e2b.app`, expected: 403, why: 'sandbox id without port prefix' },
    { host: `3000-other-sandbox.e2b.app`, expected: 403, why: 'different sandbox id' }
  );
}
cases.push(
  { host: 'e2b.app', expected: 403, why: 'apex domain (wildcard removed)' },
  { host: 'evil.e2b.app', expected: 403, why: 'arbitrary e2b.app subdomain' },
  { host: 'evil.example.com', expected: 403, why: 'unrelated host' },
  { host: `evil.example.com:${PORT}`, expected: 403, why: 'unrelated host with port' },
  { host: 'e2b.app.evil.example.com', expected: 403, why: 'lookalike suffix' },
  { host: 'not-e2b.app.example.org', expected: 403, why: 'lookalike substring' }
);

const results = [];
for (const testCase of cases) {
  let status;
  try {
    ({ status } = await requestWithHost(testCase.host));
  } catch (error) {
    results.push({ ...testCase, status: 'ERR', ok: false, detail: error.message });
    continue;
  }
  results.push({ ...testCase, status, ok: status === testCase.expected });
}

const failed = results.filter((result) => !result.ok);

console.log(`Host allowlist tests against ${BASE}`);
console.log(`  checks: ${results.length}   passed: ${results.length - failed.length}   failed: ${failed.length}`);
if (previewHosts.length === 0) {
  console.log('  note: E2B_SANDBOX_ID is not set — exact preview-host checks were skipped.');
}
for (const result of results) {
  const mark = result.ok ? '✓' : '✗';
  console.log(
    `  ${mark} ${String(result.status).padEnd(4)} (expected ${result.expected}) ${result.host.padEnd(44)} ${result.why}`
  );
}
if (failed.length) {
  console.error('\nHost allowlist FAILED: preview access or host rejection is incorrect.');
  process.exit(1);
}
console.log('\nHost allowlist passed: exact preview hosts allowed, all other hosts rejected with 403.');
