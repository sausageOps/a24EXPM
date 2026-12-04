#!/usr/bin/env node
// A disposable copy exercises the real build, server, runtime and browser.
// It never edits the working tree or its authoritative catalog.
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = mkdtempSync(path.join(tmpdir(), 'category-acceptance-'));
const excluded = new Set(['.git', 'node_modules', 'dist', 'test-results', 'playwright-report']);
function run(command, args) {
  const result = spawnSync(command, args, { cwd: temp, stdio: 'inherit', timeout: 600_000 });
  if (result.error || result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.error || result.status}`);
}
try {
  cpSync(root, temp, { recursive: true, filter: (src) => src === root || !excluded.has(path.relative(root, src).split(path.sep)[0]) });
  symlinkSync(path.join(root, 'node_modules'), path.join(temp, 'node_modules'), 'dir');
  const configPath = path.join(temp, 'src/data/siteConfig.ts');
  const dataPath = path.join(temp, 'src/data/productions.ts');
  const originalConfig = readFileSync(configPath, 'utf8');
  const originalData = readFileSync(dataPath, 'utf8');
  const replaceOnce = (text, before, after) => {
    if (text.split(before).length !== 2) throw new Error(`fixture anchor missing or ambiguous: ${before}`);
    return text.replace(before, after);
  };
  let fixtureConfig = replaceOnce(originalConfig, "brandName: 'A24',", "brandName: 'Test Studio',");
  fixtureConfig = replaceOnce(fixtureConfig, "homeCategoryId: 'films',", "homeCategoryId: 'shorts',");
  fixtureConfig = replaceOnce(fixtureConfig,
    "keyboardHelp: 'Use the left and right arrow keys to browse films. Press Enter to open the film in front, or Space to flip the disc over.'",
    "keyboardHelp: 'Use arrow keys to browse projects.'");
  fixtureConfig = replaceOnce(fixtureConfig, "positionAnnouncement: '{title}, {index} of {count}'", "positionAnnouncement: '{title} — {index} / {count}'");
  fixtureConfig = replaceOnce(fixtureConfig, "indexLabel: 'Index', ariaLabel: 'Main'", "indexLabel: 'Browse', ariaLabel: 'Site navigation'");
  fixtureConfig = replaceOnce(fixtureConfig, "starsLabel: '{rating} out of 5 stars'", "starsLabel: 'rating: {rating} of 5'");
  fixtureConfig = replaceOnce(fixtureConfig, "roleDescription: 'carousel'", "roleDescription: 'project carousel'");
  fixtureConfig = replaceOnce(fixtureConfig, "counterStart: '', captionTemplate: '{brand} {page}'", "counterStart: '37', captionTemplate: 'Welcome {brand} — {page}'");
  fixtureConfig = replaceOnce(fixtureConfig, "shelfBackLabel: 'Back to'", "shelfBackLabel: 'Return to'");
  fixtureConfig = replaceOnce(fixtureConfig, "dialogLabel: 'Trailer'", "dialogLabel: 'Preview player'");
  fixtureConfig = replaceOnce(fixtureConfig, "offline: 'OFFLINE',", "offline: 'NOT AVAILABLE',");
  fixtureConfig = replaceOnce(fixtureConfig, "offlineHeading: 'EXTERNAL STREAM UNAVAILABLE OFFLINE',", "offlineHeading: 'STREAM IS UNAVAILABLE',");
  fixtureConfig = replaceOnce(fixtureConfig, '  ] as CategoryDefinition[],',
    "    { id: 'shorts', contentCategory: 'Short', path: '/shorts', label: 'Shorts', navVisible: true, navOrder: 0.5, meta: { title: 'Shorts preview', description: 'A temporary category', ogImage: '/images/a24thumb.png' }, heading: 'Discover Shorts', namespace: 'films' },\n  ] as CategoryDefinition[],");
  writeFileSync(configPath, fixtureConfig);
  writeFileSync(dataPath, originalData + "\nPRODUCTIONS.push({ ...PRODUCTIONS[0], id: 'fixture-short', slug: 'fixture-short', title: 'Fixture Short', category: 'Short', metaDescription: 'A temporary project.' });\n");
  cpSync(path.join(temp, 'tests/acceptance/category-fixture.spec.ts'), path.join(temp, 'tests/e2e/category-fixture.spec.ts'));
  run('npm', ['run', 'validate:content']);
  run('node', ['tests/acceptance/dev-metadata.mjs']);
  run('npx', ['playwright', 'test', '--project=chromium-desktop', '--workers=1', 'tests/e2e/category-fixture.spec.ts']);
  writeFileSync(dataPath, originalData + `
const seed = PRODUCTIONS[0];
PRODUCTIONS.unshift({ id: 'bare-project', slug: 'bare-project', title: 'Bare Project', category: 'Short', releaseYear: '2026', synopsis: 'Bare fixture synopsis.', artwork: { disc: seed.artwork.disc } });
PRODUCTIONS.push({ ...seed, id: 'posterless', slug: 'posterless', title: 'Posterless', category: 'Short', artwork: { disc: seed.artwork.disc } });
`);
  cpSync(path.join(temp, 'tests/acceptance/optional-content.spec.ts'), path.join(temp, 'tests/e2e/optional-content.spec.ts'));
  run('npm', ['run', 'validate:content']);
  run('npx', ['playwright', 'test', '--project=chromium-desktop', '--workers=1', 'tests/e2e/optional-content.spec.ts']);
  // Replace, rather than extend, both defaults in an isolated copy.
  const categoryStart = originalConfig.indexOf('  categories: [');
  const categoryEnd = originalConfig.indexOf('  ] as CategoryDefinition[],', categoryStart);
  if (categoryStart < 0 || categoryEnd < 0) throw new Error('category registry fixture anchors missing');
  const replacement = `  categories: [
    { id: 'photography', contentCategory: 'Photo', path: '/photography', label: 'Photography', navVisible: true, navOrder: 2, meta: { title: 'Photo gallery', description: 'Photos', ogImage: '/images/a24thumb.png' }, heading: 'Discover Photography', namespace: 'films', nextLabel: 'Next photo', allLabel: 'All photos' },
    { id: 'journal', contentCategory: 'Journal', path: '/journal', label: 'Journal', navVisible: true, navOrder: 1, meta: { title: 'Journal gallery', description: 'Journal', ogImage: '/images/a24thumb.png' }, heading: 'Discover Journal', namespace: 'television', nextLabel: 'Next entry', allLabel: 'All entries' },
  ] as CategoryDefinition[],`;
  let replacementConfig = originalConfig.slice(0, categoryStart) + replacement + originalConfig.slice(categoryEnd + '  ] as CategoryDefinition[],'.length);
  replacementConfig = replaceOnce(replacementConfig, "homeCategoryId: 'films',", "homeCategoryId: 'journal',");
  writeFileSync(configPath, replacementConfig);
  writeFileSync(dataPath, originalData + `\nconst seed = [...PRODUCTIONS]; PRODUCTIONS.splice(0, PRODUCTIONS.length,
    { ...seed[0], id: 'photo-one', slug: 'photo-one', title: 'Photo One', category: 'Photo' },
    { ...seed[1], id: 'photo-two', slug: 'photo-two', title: 'Photo Two', category: 'Photo' },
    { ...seed[2], id: 'journal-one', slug: 'journal-one', title: 'Journal One', category: 'Journal' });\n`);
  cpSync(path.join(temp, 'tests/acceptance/category-replacement.spec.ts'), path.join(temp, 'tests/e2e/category-replacement.spec.ts'));
  run('npm', ['run', 'validate:content']);
  run('npx', ['playwright', 'test', '--project=chromium-desktop', '--workers=1', 'tests/e2e/category-replacement.spec.ts']);
  writeFileSync(configPath, originalConfig);
  writeFileSync(dataPath, originalData);
  if (readFileSync(configPath, 'utf8') !== originalConfig || readFileSync(dataPath, 'utf8') !== originalData) throw new Error('fixture restore mismatch');
  cpSync(path.join(temp, 'tests/acceptance/category-removal.spec.ts'), path.join(temp, 'tests/e2e/category-removal.spec.ts'));
  run('npx', ['playwright', 'test', '--project=chromium-desktop', '--workers=1', 'tests/e2e/category-removal.spec.ts']);
  console.log('Category fixture and removal checks passed; working-tree source files were never edited.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
