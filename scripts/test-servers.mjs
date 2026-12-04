#!/usr/bin/env node
/**
 * Runs the HTTP suites against all three supported servers, starting each one
 * itself so nobody has to remember which server or port a suite needs.
 *
 *   npm run test:servers              # production + dev + preview
 *   npm run test:servers -- --only dev
 *   npm run test:servers -- --only preview,production
 *
 *   server       command                              port   suites
 *   production   node server.mjs (spawned by suite)   4177   test-routes.mjs (routes + assets + security)
 *   dev          vite                                 4175   test-routes.mjs --base, test-host-allowlist.mjs
 *   preview      vite preview                         4176   test-routes.mjs --base, test-host-allowlist.mjs
 *
 * Dedicated ports are used so the run never collides with `npm run dev`
 * (:3000), `npm run preview` (:4173) or the Playwright server (:4174).
 * The production and preview servers need ./dist: run `npm run build` first
 * (`npm run test:servers` in package.json does).
 *
 * This script adds no assertions of its own. It reuses the existing suites
 * unchanged and fails if any of them fails.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

const PORTS = { production: 4177, dev: 4175, preview: 4176 };

const argv = process.argv.slice(2);
const onlyIndex = argv.indexOf('--only');
const only = onlyIndex === -1 ? null : new Set(String(argv[onlyIndex + 1] ?? '').split(',').filter(Boolean));
const wanted = (name) => !only || only.has(name);
for (const name of only ?? []) {
  if (!(name in PORTS)) {
    console.error(`unknown server "${name}". Use: production, dev, preview.`);
    process.exit(2);
  }
}

/** Run a Node script to completion, streaming its output. Resolves with the exit code. */
function runNode(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
    child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
    child.on('error', () => resolve(1));
  });
}

async function waitForHttp(url, timeoutMs, child) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) return false;
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.status > 0) return true;
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

/** Start a Vite server, run `task(base)`, always stop the server. */
async function withViteServer(label, viteArgs, port, task) {
  const child = spawn(
    process.execPath,
    [VITE_BIN, ...viteArgs, '--port', String(port), '--strictPort', '--host', '127.0.0.1'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: process.env }
  );
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));

  const base = `http://127.0.0.1:${port}`;
  try {
    if (!(await waitForHttp(`${base}/`, 60_000, child))) {
      console.error(`\n✗ ${label} server did not start on ${base}\n${log}`);
      return 1;
    }
    return await task(base);
  } finally {
    if (child.exitCode === null) {
      await new Promise((resolve) => {
        child.once('exit', resolve);
        child.kill('SIGTERM');
        setTimeout(() => child.exitCode === null && child.kill('SIGKILL'), 5_000).unref();
      });
    }
  }
}

const results = [];
const record = (server, suite, code) => results.push({ server, suite, ok: code === 0 });
const heading = (text) => console.log(`\n━━ ${text} ${'━'.repeat(Math.max(0, 66 - text.length))}`);

const needsDist = wanted('production') || wanted('preview');
if (needsDist && !fs.existsSync(path.join(ROOT, 'dist', 'routes.json'))) {
  console.error('dist/ is missing. Run `npm run build` first (or use `npm run test:servers`).');
  process.exit(1);
}

if (wanted('production')) {
  heading(`production server (node server.mjs) :${PORTS.production}`);
  record(
    'production',
    'routes + assets + security',
    await runNode(['scripts/test-routes.mjs', '--port', String(PORTS.production)])
  );
}

if (wanted('dev')) {
  heading(`development server (vite) :${PORTS.dev}`);
  await withViteServer('development', [], PORTS.dev, async (base) => {
    record('dev', 'routes + assets', await runNode(['scripts/test-routes.mjs', '--base', base]));
    record('dev', 'host allowlist', await runNode(['scripts/test-host-allowlist.mjs', '--port', String(PORTS.dev)]));
    return 0;
  }).then((code) => code !== 0 && record('dev', 'server start', code));
}

if (wanted('preview')) {
  heading(`preview server (vite preview) :${PORTS.preview}`);
  await withViteServer('preview', ['preview'], PORTS.preview, async (base) => {
    record('preview', 'routes + assets', await runNode(['scripts/test-routes.mjs', '--base', base]));
    record('preview', 'host allowlist', await runNode(['scripts/test-host-allowlist.mjs', '--port', String(PORTS.preview)]));
    return 0;
  }).then((code) => code !== 0 && record('preview', 'server start', code));
}

heading('summary');
for (const result of results) {
  console.log(`  ${result.ok ? '✓' : '✗'} ${result.server.padEnd(11)} ${result.suite}`);
}
const failed = results.filter((result) => !result.ok);
if (results.length === 0) {
  console.error('no suites were run');
  process.exit(1);
}
if (failed.length) {
  console.error(`\n${failed.length} of ${results.length} server suites FAILED`);
  process.exit(1);
}
console.log(`\nall ${results.length} server suites passed`);
