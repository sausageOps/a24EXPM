#!/usr/bin/env node
// A real production build and browser in a disposable copy; no catalog changes.
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = mkdtempSync(path.join(tmpdir(), 'brand-acceptance-'));
const excluded = new Set(['.git', 'node_modules', 'dist', 'test-results', 'playwright-report']);
function run(command, args) {
  const result = spawnSync(command, args, { cwd: temp, stdio: 'inherit', timeout: 600_000 });
  if (result.error || result.status !== 0) throw new Error(`${command} failed: ${result.error || result.status}`);
}
try {
  cpSync(root, temp, { recursive: true, filter: (src) => src === root || !excluded.has(path.relative(root, src).split(path.sep)[0]) });
  symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'dir');
  const configPath = path.join(temp, 'src/data/siteConfig.ts');
  const dataPath = path.join(temp, 'src/data/productions.ts');
  const original = readFileSync(configPath, 'utf8');
  const originalData = readFileSync(dataPath, 'utf8');
  const replaceOnce = (text, before, after) => {
    if (text.split(before).length !== 2) throw new Error(`fixture anchor missing or ambiguous: ${before}`);
    return text.replace(before, after);
  };
  let fixture = original;
  const edits = [
    ["brandName: 'A24'", "brandName: 'Fixture Studio'"],
    ["logoSrc: '' as string", "logoSrc: '/images/webclip.png' as string"],
    ["favicon: '/images/favicon.png'", "favicon: '/images/webclip.png'"],
    ["appleTouchIcon: '/images/webclip.png'", "appleTouchIcon: '/images/favicon.png'"],
    ["black: 'black', grey: '#d6d3d1', white: '#f2f2f2', brand: '#891a20'", "black: '#102030', grey: '#aabbcc', white: '#eeddcc', brand: '#123456'"],
    ["family: 'Ppneuemontreal', src: '/fonts/PPNeueMontreal-Medium.woff2'", "family: 'FixtureBody', src: '/fonts/fixture-body.woff2'"],
    ["family: 'Ppmuseum', src: '/fonts/PPMuseum-Regular.woff2'", "family: 'FixtureEyebrow', src: '/fonts/fixture-eyebrow.woff2'"],
    ["family: 'Ppeiko', src: '/fonts/PPEiko-Regular.woff2'", "family: 'FixtureHeading', src: '/fonts/fixture-heading.woff2'"],
    ["grain: '/images/noise_1noise.avif'", "grain: '/images/webclip.png'"],
    ["title: 'A24 — Films'", "title: 'Fixture Home'"],
    ["startYear: 2012", "startYear: 2019"],
    ["line1: 'An experiment by',\n    line2: 'Ravi Klaassens',\n    logoSrc: '',", "line1: 'Built by',\n    line2: 'Fixture Studio',\n    logoSrc: '/images/webclip.png',"],
    ["Explore A24's acclaimed film catalog featuring award-winning independent cinema from visionary directors. Discover upcoming releases and praised movies.", "A changed home description for this fixture."],
    ["A changed home description for this fixture.\", ogImage: '/images/a24thumb.png'", "A changed home description for this fixture.\", ogImage: '/images/webclip.png'"],
  ];
  for (const [from, to] of edits) fixture = replaceOnce(fixture, from, to);
  for (const [from, to] of [['PPMuseum-Regular.woff2', 'fixture-body.woff2'], ['PPEiko-Regular.woff2', 'fixture-eyebrow.woff2'], ['PPNeueMontreal-Medium.woff2', 'fixture-heading.woff2']]) cpSync(path.join(temp, 'public/fonts', from), path.join(temp, 'public/fonts', to));
  writeFileSync(configPath, fixture);
  cpSync(path.join(temp, 'tests/acceptance/brand-fixture.spec.ts'), path.join(temp, 'tests/e2e/brand-fixture.spec.ts'));
  run('npm', ['run', 'validate:content']);
  run('npx', ['playwright', 'test', '--project=chromium-desktop', '--workers=1', 'tests/e2e/brand-fixture.spec.ts']);
  writeFileSync(configPath, original);
  if (readFileSync(configPath, 'utf8') !== original || readFileSync(dataPath, 'utf8') !== originalData) throw new Error('configuration or catalog restoration failed');
  console.log('Brand fixture passed; original configuration and catalog match byte-for-byte.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
