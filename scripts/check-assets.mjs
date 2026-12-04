#!/usr/bin/env node
/**
 * Local asset + external dependency audit.
 *
 *   node scripts/check-assets.mjs            # verify public/ has every referenced asset
 *   node scripts/check-assets.mjs --json     # machine-readable output
 *
 * Checks:
 *   1. Every local path referenced from src/**, index.html and the built bundle
 *      (if dist/ exists) resolves to a real file in public/ (or dist/).
 *   2. Reports every external host referenced by source and by the production
 *      bundle, so runtime-critical remote hosts cannot hide in minified code.
 *
 * Exits non-zero when a referenced local asset is missing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');

const ASSET_EXTENSIONS = [
  'webp',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'svg',
  'avif',
  'ico',
  'woff',
  'woff2',
  'ttf',
  'otf',
  'mp4',
  'webm',
  'mp3',
  'wav',
  'ogg',
  'json',
  'xml',
  'txt',
];

// Longest extensions first so ".woff2" is never truncated to ".woff".
const ASSET_EXT_ALTERNATION = [...ASSET_EXTENSIONS].sort((a, b) => b.length - a.length).join('|');
const LOCAL_ASSET_RE = new RegExp(
  `/(?:images|media|fonts|assets)/[A-Za-z0-9._\\-/]+\\.(?:${ASSET_EXT_ALTERNATION})`,
  'g'
);
const EXTERNAL_HOST_RE = /https?:\/\/([a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,})/g;

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function readTextSources() {
  const files = [
    path.join(ROOT, 'index.html'),
    ...walk(path.join(ROOT, 'src')).filter((file) => /\.(tsx?|jsx?|css|html)$/.test(file)),
  ];
  return files
    .filter((file) => fs.existsSync(file))
    .map((file) => ({ file, text: fs.readFileSync(file, 'utf8') }));
}

/** All distinct local asset paths referenced by the app source. */
export function scanLocalAssets() {
  const found = new Map(); // assetPath -> Set(source files)
  for (const { file, text } of readTextSources()) {
    for (const match of text.matchAll(LOCAL_ASSET_RE)) {
      const assetPath = match[0];
      if (assetPath.includes('${')) continue; // dynamic, verified through data instead
      if (!found.has(assetPath)) found.set(assetPath, new Set());
      found.get(assetPath).add(path.relative(ROOT, file));
    }
  }
  return found;
}

/** Every asset path referenced by the production bundle (if built). */
export function scanBuiltAssets() {
  const found = new Set();
  const bundlePath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(bundlePath)) return found;
  const text = fs.readFileSync(bundlePath, 'utf8');
  for (const match of text.matchAll(LOCAL_ASSET_RE)) {
    if (!match[0].includes('${')) found.add(match[0]);
  }
  return found;
}

export function scanExternalHosts() {
  const hosts = new Map(); // host -> Set(contexts)
  for (const { file, text } of readTextSources()) {
    const rel = path.relative(ROOT, file);
    for (const match of text.matchAll(EXTERNAL_HOST_RE)) {
      if (!hosts.has(match[1])) hosts.set(match[1], new Set());
      hosts.get(match[1]).add(rel);
    }
  }
  const distBundle = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(distBundle)) {
    for (const match of fs.readFileSync(distBundle, 'utf8').matchAll(EXTERNAL_HOST_RE)) {
      if (!hosts.has(match[1])) hosts.set(match[1], new Set());
      hosts.get(match[1]).add('dist/index.html (bundle)');
    }
  }
  return hosts;
}

function audit() {
  const assets = scanLocalAssets();
  const missing = [];
  const present = [];

  for (const [assetPath, sources] of [...assets].sort(([a], [b]) => a.localeCompare(b))) {
    const publicFile = path.join(PUBLIC_DIR, assetPath.replace(/^\//, ''));
    if (fs.existsSync(publicFile)) {
      present.push({ assetPath, size: fs.statSync(publicFile).size });
    } else {
      missing.push({ assetPath, sources: [...sources] });
    }
  }

  const builtAssets = scanBuiltAssets();
  const missingInBundle = [...builtAssets].filter(
    (assetPath) => !fs.existsSync(path.join(DIST_DIR, assetPath.replace(/^\//, '')))
  );

  return {
    referenced: assets.size,
    present,
    missing,
    bundleScanned: fs.existsSync(path.join(DIST_DIR, 'index.html')),
    bundleReferenced: builtAssets.size,
    missingInBundle,
    externalHosts: [...scanExternalHosts()]
      .map(([host, contexts]) => ({ host, references: contexts.size, contexts: [...contexts].sort() }))
      .sort((a, b) => a.host.localeCompare(b.host)),
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
const report = audit();

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('LOCAL ASSET AUDIT');
  console.log(`  referenced: ${report.referenced}   present: ${report.present.length}   missing: ${report.missing.length}`);
  if (report.bundleScanned) {
    console.log(
      `  production bundle: ${report.bundleReferenced} asset references, ${report.missingInBundle.length} missing in dist/`
    );
  }
  for (const item of report.missing) console.log(`  MISSING ${item.assetPath}  <- ${item.sources.join(', ')}`);
  for (const item of report.missingInBundle) console.log(`  MISSING IN DIST ${item}`);
  console.log('\nEXTERNAL HOSTS REFERENCED');
  for (const entry of report.externalHosts) {
    console.log(`  ${entry.host.padEnd(30)} ${String(entry.references).padStart(2)} ref(s)  ${entry.contexts.join(', ')}`);
  }
}

if (report.missing.length > 0 || report.missingInBundle.length > 0) {
  console.error('\nAsset audit FAILED: referenced local assets are missing.');
  process.exit(1);
}
console.log('\nAsset audit passed: every referenced local asset exists.');
}
