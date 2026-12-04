#!/usr/bin/env node
/**
 * Content-editing acceptance test — proves a change in the authoritative data
 * source visibly propagates to every consumer, then proves the original is
 * restored.
 *
 *   node scripts/test-content-edit.mjs
 *
 *   Test A  edit one production (title, synopsis, year, a credit, meta description)
 *           → gallery, Index dropdown, detail page, document title, share metadata,
 *             UP NEXT shelf all change; the slug / route does not.
 *   Test B  replace a record's disc + trailer artwork with another local file
 *           → gallery, detail page, shelf and og:image use the new asset.
 *   Test C  add a clearly-labelled test record → category filtering, route
 *           handling and component consumption pick it up; the reference-fixture validator flags
 *           the changed catalog size; after removal the 24-record set is back.
 *   Test D  remove a required field → validate:content fails with the exact
 *           record and field (in-memory fixtures AND the real CLI).
 *   Test E  edit SITE_CONFIG.routes.television → the inline preload script in the
 *           served index.html follows (real Vite pipeline in a child process;
 *           temporary on-disk edit restored and hash-verified).
 *
 * Edits are applied to an in-memory copy of src/data/productions.ts served
 * through a Vite plugin, so the real React tree, router and helpers see exactly
 * what they would see after a real file edit — while the file on disk is never
 * touched (verified by hash at the end). Test D additionally runs the real
 * `validate-content.mjs` CLI against a temporary on-disk edit, restored in a
 * `finally`.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { createContentServer, loadContentModules, validateRecords, validateContent, EXPECTED_COUNTS } from './validate-content.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'src/data/productions.ts');
const ORIGINAL_SOURCE = fs.readFileSync(DATA_FILE, 'utf8');
const CONFIG_FILE = path.join(ROOT, 'src/data/siteConfig.ts');
const ORIGINAL_CONFIG_SOURCE = fs.readFileSync(CONFIG_FILE, 'utf8');
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const ORIGINAL_HASH = sha(ORIGINAL_SOURCE);
const ORIGINAL_CONFIG_HASH = sha(ORIGINAL_CONFIG_SOURCE);

const results = [];
const record = (name, ok, details = []) => results.push({ name, ok, details });
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const count = (html, needle) => html.split(needle).length - 1;

/* ------------------------------------------------------------------ */
/* Fixture plumbing                                                    */
/* ------------------------------------------------------------------ */

const VIRTUAL_ID = '\0content-fixture/productions.js';

/** productions.ts uses exactly two TS-only constructs; strip them for the JS virtual module. */
function typescriptToJavaScript(source) {
  const js = source
    .replace(/^import type[^\n]*\n/m, '')
    .replace(/export const PRODUCTIONS: ProductionRecord\[\] =/, 'export const PRODUCTIONS =');
  if (/\bimport type\b|:\s*ProductionRecord\b|\binterface\b|\bsatisfies\b/.test(js)) {
    throw new Error('productions.ts gained TypeScript syntax this fixture loader does not handle');
  }
  return js;
}

function fixturePlugin(mutate) {
  let cached;
  return {
    name: 'content-edit-fixture',
    enforce: 'pre',
    resolveId(source) {
      return /data\/productions(\.ts)?$/.test(source) ? VIRTUAL_ID : null;
    },
    async load(id) {
      if (id !== VIRTUAL_ID) return null;
      if (cached === undefined) cached = typescriptToJavaScript(mutate(ORIGINAL_SOURCE));
      return cached;
    },
  };
}

/** [start, end) of one record's text inside the data file. */
function recordSpan(source, slug) {
  const start = source.indexOf(`    id: "${slug}",`);
  if (start === -1) throw new Error(`record "${slug}" not found`);
  const next = source.indexOf('\n    id: "', start + 1);
  const end = next === -1 ? source.indexOf('\n];', start) : next;
  return [start, end];
}

/** Apply single-line regex edits to one record only. */
function editRecord(source, slug, edits) {
  const [start, end] = recordSpan(source, slug);
  let span = source.slice(start, end);
  for (const [pattern, replacement] of edits) {
    if (!pattern.test(span)) throw new Error(`edit ${pattern} did not match inside "${slug}"`);
    span = span.replace(pattern, replacement);
  }
  return source.slice(0, start) + span + source.slice(end);
}

/** Append a record object before the closing `];` of the array. */
function appendRecord(source, recordObject) {
  const idx = source.lastIndexOf('\n];');
  if (idx === -1) throw new Error('could not find the end of the PRODUCTIONS array');
  const literal = JSON.stringify(recordObject, null, 2).split('\n').map((line, i) => (i === 0 ? line : `    ${line}`)).join('\n');
  return `${source.slice(0, idx)},\n  ${literal}${source.slice(idx)}`;
}

async function withFixture(mutate, fn) {
  const server = await createContentServer([fixturePlugin(mutate)]);
  try {
    const mods = await loadContentModules(server);
    const { PageShell } = await server.ssrLoadModule('/src/components/PageShell.tsx');
    const render = (routePath) => renderToStaticMarkup(createElement(PageShell, { route: mods.router.resolveRoute(routePath) }));
    return await fn({ ...mods, render });
  } finally {
    await server.close();
  }
}

async function withBaseline(fn) {
  const server = await createContentServer();
  try {
    const mods = await loadContentModules(server);
    const { PageShell } = await server.ssrLoadModule('/src/components/PageShell.tsx');
    const render = (routePath) => renderToStaticMarkup(createElement(PageShell, { route: mods.router.resolveRoute(routePath) }));
    return await fn({ ...mods, render });
  } finally {
    await server.close();
  }
}

/* ------------------------------------------------------------------ */
/* Minimal DOM stub for syncDocumentMetadata                           */
/* ------------------------------------------------------------------ */

function documentTitleFor(mods, routePath) {
  const makeEl = (attrs) => ({ attrs: { ...attrs }, setAttribute(k, v) { this.attrs[k] = v; } });
  const head = { children: [], appendChild(el) { this.children.push(el); } };
  // Mirrors index.html: og:* tags use property="", everything else uses name="".
  const metas = ['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description', 'og:image'].map((key) => makeEl(key.startsWith('og:') ? { property: key, content: '' } : { name: key, content: '' }));
  const doc = {
    title: '', head,
    createElement: (tag) => makeEl({ tag }),
    querySelector(sel) {
      const m = /^(meta|link)\[(name|property|rel)="([^"]+)"\]$/.exec(sel);
      return m ? ([...metas, ...head.children].find((el) => el.attrs[m[2]] === m[3]) ?? null) : null;
    },
  };
  const savedDoc = globalThis.document; const savedWin = globalThis.window;
  try {
    globalThis.document = doc; globalThis.window = { location: { origin: 'https://example.test' } };
    mods.router.syncDocumentMetadata(mods.router.resolveRoute(routePath));
    return {
      title: doc.title,
      meta: Object.fromEntries(metas.map((el) => [el.attrs.name ?? el.attrs.property, el.attrs.content])),
      canonical: head.children.find((el) => el.attrs.rel === 'canonical')?.attrs.href,
    };
  } finally {
    globalThis.document = savedDoc; globalThis.window = savedWin;
  }
}

/* ------------------------------------------------------------------ */
/* Tests                                                               */
/* ------------------------------------------------------------------ */

async function testA(baseline) {
  console.log('\nTest A — edit an existing production (tony): title, synopsis, year, a credit, meta description');
  const EDIT = {
    title: 'Tony — Edited Title',
    synopsis: 'Edited synopsis for the acceptance test.',
    year: '1999',
    director: 'Edited Director',
    metaDescription: 'Edited meta description for the acceptance test.',
  };
  const mutated = editRecord(ORIGINAL_SOURCE, 'tony', [
    [/title: "Tony",/, `title: ${JSON.stringify(EDIT.title)},`],
    [/^(\s*)synopsis: ".*",$/m, `$1synopsis: ${JSON.stringify(EDIT.synopsis)},`],
    [/releaseYear: "2026",/, `releaseYear: "${EDIT.year}",`],
    [/directors: \["Matt Johnson"\],/, `directors: ["Matt Johnson", ${JSON.stringify(EDIT.director)}],`],
    [/^(\s*)metaDescription: ".*",$/m, `$1metaDescription: ${JSON.stringify(EDIT.metaDescription)},`],
  ]);

  await withFixture(() => mutated, ({ PRODUCTIONS, selectors, router, render }) => {
    const tony = selectors.getProductionBySlug('tony');
    const uncut = selectors.getProductionBySlug('uncut-gems');
    record('A0 the edited record is the one resolved by slug', tony.title === EDIT.title && tony.synopsis === EDIT.synopsis && tony.releaseYear === EDIT.year && tony.credits.directors.includes(EDIT.director) && tony.metaDescription === EDIT.metaDescription);
    record('A0 an unrelated record is untouched', uncut.title === baseline.selectors.getProductionBySlug('uncut-gems').title && uncut.synopsis === baseline.selectors.getProductionBySlug('uncut-gems').synopsis);
    record('A0 the catalog still has 24 records', PRODUCTIONS.length === 24);

    // 1. Gallery
    const films = render('/');
    record('A1 gallery item shows the new title', films.includes(`<p data-film-field="title" class="paragraph-xxs">${esc(EDIT.title)}</p>`));
    record('A1 gallery item shows the new year', films.includes(`<p data-film-field="year" class="paragraph-xxs">${EDIT.year}</p>`));
    record('A1 gallery item lists the added director', films.includes(`<p data-film-field="directors" class="paragraph-xxs">${EDIT.director}</p>`));
    record('A1 gallery no longer shows the old title/year for tony', !films.includes('<p data-film-field="title" class="paragraph-xxs">Tony</p>') && count(films, '<p data-film-field="year" class="paragraph-xxs">2026</p>') === count(baseline.render('/'), '<p data-film-field="year" class="paragraph-xxs">2026</p>') - 1);
    record('A1 the gallery entry still links to the unchanged route', films.includes(`<a data-film-field="detail-url" href="/production/tony" class="w-inline-block"></a>`));

    // 2. Index dropdown (on both galleries and on a production page)
    const dropdownLink = `<a data-film-scroll="${esc(EDIT.title)}" href="/production/tony" class="nav-dropdown__link w-inline-block" data-barba-prevent=""><div class="nav-dropdown__link-inner"><h2 class="nav-dropdown__link-label">${esc(EDIT.title)}</h2><span class="nav-dropdown__link-label">${EDIT.year}</span></div></a>`;
    record('A2 Index dropdown on / shows the new title + year', render('/').includes(dropdownLink));
    record('A2 Index dropdown on a film page shows the new title + year', render('/production/uncut-gems').includes(dropdownLink));
    record('A2 Index dropdown on a television detail page uses television records rather than the edited film', !render('/production/mo').includes(dropdownLink) && render('/production/mo').includes('data-film-scroll="Mo"'));
    record('A2 Index dropdown on /television lists television records, so no tony entry', !render('/television').includes('data-film-scroll=') || !render('/television').includes('data-film-scroll="Tony'));
    record('A2 Index dropdown has no stale "Tony" entry', !render('/').includes('data-film-scroll="Tony"'));

    // 3. Detail page
    const detail = render('/production/tony');
    record('A3 detail page <h1> shows the new title', detail.includes(`class="custom-element heading-l text-align-center">${esc(EDIT.title)}</h1>`));
    record('A3 detail page shows the new synopsis', detail.includes(`${esc(EDIT.synopsis)}</p>`));
    record('A3 detail page YEAR row shows the new year', detail.includes(`<p space-top="" space-bottom="" data-film-target="" style="line-height:1" data-balance-lines="" data-reserve-lines="" data-reveal="text" class="custom-element paragraph-m">${EDIT.year}</p>`));
    record('A3 detail page DIRECTED BY lists the added director', detail.includes(`class="custom-element paragraph-m">${EDIT.director}</p>`));

    // 4. Document title
    const route = router.resolveRoute('/production/tony');
    record('A4 router derives the document title from the edited title', route.title === `A24 — ${EDIT.title}`, [route.title]);
    record('A4 document.title is set to it (syncDocumentMetadata)', documentTitleFor({ router }, '/production/tony').title === `A24 — ${EDIT.title}`);

    // 5. Metadata
    record('A5 route description comes from the edited meta description', route.description === EDIT.metaDescription);
    const doc = documentTitleFor({ router }, '/production/tony');
    record('A5 og:title / twitter:title / og:description / twitter:description follow', doc.meta['og:title'] === `A24 — ${EDIT.title}` && doc.meta['twitter:title'] === `A24 — ${EDIT.title}` && doc.meta['og:description'] === EDIT.metaDescription && doc.meta['twitter:description'] === EDIT.metaDescription && doc.meta.description === EDIT.metaDescription);
    record('A5 og:image is the record\'s trailer poster and canonical the unchanged route', doc.meta['og:image'] === tony.artwork.trailerPoster.src && doc.canonical === 'https://example.test/production/tony');

    // 6. Random-production shelf on another film page
    const shelf = render('/production/uncut-gems');
    record('A6 UP NEXT shelf shows the new title, year and route slug', shelf.includes(`<p data-scroll-next-field="title" class="">${esc(EDIT.title)}</p><p data-scroll-next-field="type" class="">Film</p>`) && shelf.includes(`<p data-scroll-next-field="slug" class="">tony</p><p data-scroll-next-field="year" class="">${EDIT.year}</p>`));
    record('A6 shelf has no stale entry', !shelf.includes('<p data-scroll-next-field="title" class="">Tony</p>'));

    // 7. Stable route
    record('A7 slug and route are unchanged by the title edit', tony.slug === 'tony' && selectors.productionPath(tony) === '/production/tony' && router.resolveRoute('/production/tony').production === tony);
    record('A7 the route set is identical to the baseline', JSON.stringify([...router.ROUTE_PATHS].sort()) === JSON.stringify([...baseline.router.ROUTE_PATHS].sort()));
    record('A7 only the production page title changed among all 26 document titles', router.ROUTE_PATHS.filter((p) => router.resolveRoute(p).title !== baseline.router.resolveRoute(p).title).join() === '/production/tony');

    record('A8 the edited catalog still passes content validation', validateContent({ PRODUCTIONS, SITE_CONFIG: baseline.SITE_CONFIG, selectors, router }).length === 0);
  });
}

async function testB(baseline) {
  console.log('\nTest B — replace artwork (lady-bird) with another valid local file');
  const NEW_DISC = '/media/films/ex-machina/disc.webp';
  const NEW_POSTER = '/media/films/ex-machina/trailer.webp';
  const mutated = editRecord(ORIGINAL_SOURCE, 'lady-bird', [
    [/src: "\/media\/films\/lady-bird\/disc\.webp"/, `src: "${NEW_DISC}"`],
    [/src: "\/media\/films\/lady-bird\/trailer\.webp"/, `src: "${NEW_POSTER}"`],
  ]);
  await withFixture(() => mutated, ({ selectors, router, render }) => {
    const ladyBird = selectors.getProductionBySlug('lady-bird');
    record('B0 record points at the new local files', ladyBird.artwork.disc.src === NEW_DISC && ladyBird.artwork.trailerPoster.src === NEW_POSTER);
    const films = render('/');
    record('B1 gallery disc field uses the new artwork (now 2 records share it)', count(films, `<p data-film-field="disc-art-url" class="paragraph-xxs">${NEW_DISC}</p>`) === 2 && !films.includes('/media/films/lady-bird/disc.webp'));
    const detail = render('/production/lady-bird');
    record('B1 detail page trailer poster <img> uses the new file', detail.includes(`<img src="${NEW_POSTER}"`) && detail.includes(`data-trailer-still="${NEW_POSTER}"`));
    record('B1 detail page keeps the record\'s alt text', detail.includes(`alt="${ladyBird.artwork.trailerPoster.alt}"`));
    const shelf = render('/production/tony');
    record('B1 shelf entry for lady-bird shows the new disc', shelf.includes(`<p data-scroll-next-field="disc-art-url" class="">${NEW_DISC}</p><p data-scroll-next-field="slug" class="">lady-bird</p>`));
    record('B1 og:image follows the new poster', router.resolveRoute('/production/lady-bird').ogImage === NEW_POSTER);
    record('B2 the borrowed record (ex-machina) is unchanged', JSON.stringify(selectors.getProductionBySlug('ex-machina')) === JSON.stringify(baseline.selectors.getProductionBySlug('ex-machina')));
    record('B3 validation accepts the replacement (file exists, alt kept)', validateContent({ PRODUCTIONS: selectors.FILMS.concat(selectors.TELEVISION), SITE_CONFIG: baseline.SITE_CONFIG, selectors, router }).length === 0);
  });
}

function fixtureRecord() {
  return {
    id: 'zz-content-test-fixture', slug: 'zz-content-test-fixture', title: 'Content Test Fixture', category: 'Film', releaseYear: '2000',
    synopsis: 'Test-only fixture synopsis.', metaDescription: 'Test-only fixture meta description.',
    credits: { directors: ['Fixture Director'], writers: ['Fixture Writer'], cast: ['Fixture Actor', 'Second Fixture Actor'] },
    metadata: { genres: ['Comedy'], languages: ['English'], runtime: '1:00:00' },
    reviews: [{ publication: 'Fixture Press', testimonial: 'Fixture quote one', stars: 4 }, { publication: 'Second Fixture Press', testimonial: 'Fixture quote two', stars: 4.5 }],
    awards: [{ category: 'BEST FIXTURE', winner: 'TEST AWARDS' }],
    artwork: {
      disc: { src: '/media/films/ex-machina/disc.webp', alt: 'Content Test Fixture disc artwork' },
      trailerPoster: { src: '/media/films/ex-machina/trailer.webp', alt: 'Content Test Fixture — trailer still' },
      vector: { src: '/media/films/ex-machina/vector.webp', alt: '' },
    },
    trailer: { quote: 'Fixture trailer quote.', youtubeId: 's-HiQ9K2uf4' },
    links: { streaming: 'https://example.com/fixture-streaming' },
  };
}

async function testC(baseline) {
  console.log('\nTest C — add a temporary test record, verify filtering/routes/consumption/validation, remove it');
  const FIX = fixtureRecord();
  const mutated = appendRecord(ORIGINAL_SOURCE, FIX);
  const expectedBumped = { total: 25, films: 13, television: 12 };

  await withFixture(() => mutated, ({ PRODUCTIONS, SITE_CONFIG, selectors, router, render }) => {
    record('C1 catalog counts include the fixture (25 / 13 films / 12 television)', PRODUCTIONS.length === 25 && selectors.FILMS.length === 13 && selectors.TELEVISION.length === 12);
    record('C1 category filtering places the fixture in FILMS only', selectors.FILMS.some((p) => p.slug === FIX.slug) && !selectors.TELEVISION.some((p) => p.slug === FIX.slug));
    const route = router.resolveRoute('/production/zz-content-test-fixture');
    record('C2 its route resolves to the fixture record with a derived title', route.kind === 'production' && route.production.slug === FIX.slug && route.title === 'A24 — Content Test Fixture');
    record('C2 ROUTE_PATHS grew to 27 and contains the fixture route', router.ROUTE_PATHS.length === 27 && router.ROUTE_PATHS.includes('/production/zz-content-test-fixture'));
    const films = render('/');
    const tv = render('/television');
    record('C3 films gallery renders 13 items including the fixture', count(films, 'data-film-item=""') === 13 && films.includes('<p data-film-field="title" class="paragraph-xxs">Content Test Fixture</p>'));
    record('C3 television gallery is unaffected (12 items, no fixture)', count(tv, 'data-film-item=""') === 12 && !tv.includes('data-film-field="title" class="paragraph-xxs">Content Test Fixture'));
    record('C3 Index dropdown lists the fixture with its year and route', films.includes('<a data-film-scroll="Content Test Fixture" href="/production/zz-content-test-fixture" class="nav-dropdown__link w-inline-block" data-barba-prevent=""><div class="nav-dropdown__link-inner"><h2 class="nav-dropdown__link-label">Content Test Fixture</h2><span class="nav-dropdown__link-label">2000</span></div></a>'));
    const detail = render('/production/zz-content-test-fixture');
    record('C3 detail page renders the fixture from its record', detail.includes('class="custom-element heading-l text-align-center">Content Test Fixture</h1>') && detail.includes('Test-only fixture synopsis.</p>') && detail.includes('data-trailer-src="s-HiQ9K2uf4"') && detail.includes('href="https://example.com/fixture-streaming"'));
    const shelf = render('/production/tony');
    record('C3 UP NEXT shelf on a film page now has 13 same-category entries including the fixture', count(shelf, 'data-scroll-next-item=""') === 13 && shelf.includes('<p data-scroll-next-field="slug" class="">zz-content-test-fixture</p>'));
    const shelfTv = render('/production/mo');
    record('C3 UP NEXT shelf on a television page is unaffected (12 entries, no fixture)', count(shelfTv, 'data-scroll-next-item=""') === 12 && !shelfTv.includes('<p data-scroll-next-field="slug" class="">zz-content-test-fixture</p>'));

    const issues = validateRecords(PRODUCTIONS, { expected: EXPECTED_COUNTS });
    record('C4 normal validation accepts a different catalog size', validateContent({ PRODUCTIONS, SITE_CONFIG, selectors, router }).length === 0);
    const countIssues = issues.filter((i) => /expected exactly/.test(i.message));
    record('C4 reference-fixture validation rejects the changed catalog size', issues.length === 2 && countIssues.length === 2 && countIssues.some((i) => /expected exactly 24 production records, found 25/.test(i.message)) && countIssues.some((i) => /expected exactly 12 films, found 13/.test(i.message)), issues.map((i) => i.message));
    record('C4 the fixture itself has no field-level problems', issues.every((i) => !i.scope.includes('zz-content-test-fixture')));
    record('C4 validator accepts the fixture when the expected size is updated deliberately', validateRecords(PRODUCTIONS, { expected: expectedBumped }).length === 0 && validateContent({ PRODUCTIONS, SITE_CONFIG, selectors, router }, { expected: expectedBumped }).length === 0);
  });

  await withBaseline(({ PRODUCTIONS, selectors, router, render }) => {
    record('C5 after removal the original 24 / 12 / 12 dataset is restored', PRODUCTIONS.length === 24 && selectors.FILMS.length === 12 && selectors.TELEVISION.length === 12 && !PRODUCTIONS.some((p) => p.slug === FIX.slug));
    record('C5 its route is gone again (26 routes, unknown slug → 404)', router.ROUTE_PATHS.length === 26 && router.resolveRoute('/production/zz-content-test-fixture').kind === 'not-found');
    record('C5 gallery and dropdown no longer contain the fixture', count(render('/'), 'data-film-item=""') === 12 && !render('/').includes('Content Test Fixture') && count(render('/production/tony'), 'data-scroll-next-item=""') === 12);
  });
}

async function testD(baseline) {
  console.log('\nTest D — missing required data is detected with a precise error');
  const cases = [
    ['synopsis removed', [/^(\s*)synopsis: ".*",\n/m, ''], 'synopsis', 'is required'],
    ['title removed', [/^(\s*)title: ".*",\n/m, ''], 'title', 'is required'],
    ['releaseYear malformed', [/releaseYear: "2026",/, 'releaseYear: "26",'], 'releaseYear', 'must be "YYYY"'],
    ['cast emptied', [/cast: \[[^\]]*\]/, 'cast: []'], 'credits.cast', 'at least one name'],
    ['star rating out of range', [/stars: 4\.5/, 'stars: 9'], 'reviews[0].stars', '0–5 in half-star steps'],
    ['trailer id replaced by a URL', [/youtubeId: "k1MVnzd2aVc"/, 'youtubeId: "https://www.youtube.com/watch?v=k1MVnzd2aVc"'], 'trailer.youtubeId', '11-character YouTube id'],
    ['disc alt cleared', [/alt: "Tony disc artwork"/, 'alt: ""'], 'artwork.disc.alt', 'alternative text is required'],
    ['disc file missing', [/src: "\/media\/films\/tony\/disc\.webp"/, 'src: "/media/films/tony/missing.webp"'], 'artwork.disc.src', 'file does not exist: public/media/films/tony/missing.webp'],
    ['streaming link not https', [/streaming: "https:\/\/tv\.apple\.com\/movie\/tony[^"]*"/, 'streaming: "http://example.com/tony"'], 'links.streaming', 'absolute https:// URL'],
  ];

  for (const [label, [pattern, replacement], field, messagePart] of cases) {
    const mutated = editRecord(ORIGINAL_SOURCE, 'tony', [[pattern, replacement]]);
    let caught = null; let threw = null;
    try {
      await withFixture(() => mutated, ({ PRODUCTIONS, render }) => {
        const issues = validateRecords(PRODUCTIONS);
        caught = issues.find((i) => i.scope.includes('"tony"') && i.field === field) ?? null;
        // The application must still not crash while rendering an invalid record; the validator is the safety net.
        try { render('/production/tony'); } catch (error) { threw = error.message; }
      });
    } catch (error) {
      threw = `fixture failed: ${error.message}`;
    }
    record(`D1 ${label} → validator names record + field`, Boolean(caught) && caught.message.includes(messagePart), caught ? [caught.message] : ['no matching issue']);
    if (caught) record(`D1 ${label} → message is precise`, caught.scope === 'productions.ts → "tony" (Film)', [caught.scope]);
    record(`D1 ${label} → the page still renders (validator is the gate)`, threw === null, threw ? [threw] : []);
  }

  // Real CLI run: temporarily remove the synopsis on disk, run `validate-content.mjs`, restore, verify.
  console.log('  … running the real validate-content CLI against a temporary on-disk edit');
  const onDisk = editRecord(ORIGINAL_SOURCE, 'tony', [[/^(\s*)synopsis: ".*",\n/m, '']]);
  let cli;
  try {
    fs.writeFileSync(DATA_FILE, onDisk);
    cli = spawnSync(process.execPath, [path.join(ROOT, 'scripts/validate-content.mjs')], { cwd: ROOT, encoding: 'utf8' });
  } finally {
    fs.writeFileSync(DATA_FILE, ORIGINAL_SOURCE);
  }
  record('D2 CLI exits non-zero for the missing field', cli.status !== 0, [`exit ${cli.status}`]);
  record('D2 CLI prints the exact record, field and problem', (cli.stdout + cli.stderr).includes('productions.ts → "tony" (Film) → synopsis: is required'), [(cli.stdout + cli.stderr).split('\n').filter((l) => l.includes('→'))]);
  record('D3 productions.ts on disk is byte-identical to the original after the test', sha(fs.readFileSync(DATA_FILE, 'utf8')) === ORIGINAL_HASH);

  // Duplicate slug: two records claiming one route.
  const dupSource = appendRecord(ORIGINAL_SOURCE, { ...baseline.PRODUCTIONS.find((p) => p.slug === 'tony'), id: 'tony-duplicate' });
  await withFixture(() => dupSource, ({ PRODUCTIONS }) => {
    const issues = validateRecords(PRODUCTIONS);
    const dup = issues.find((i) => i.field === 'slug' && /duplicate slug "tony"/.test(i.message));
    record('D4 duplicate slug is reported with the conflicting route', Boolean(dup) && dup.message.includes('/production/tony'), dup ? [dup.message] : []);
  });
  record('D4 baseline (untouched) catalog validates clean', validateRecords(baseline.PRODUCTIONS).length === 0);
}

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Test E: site-wide route configuration -> inline preload script      */
/* ------------------------------------------------------------------ */

/**
 * Runs the project's real Vite pipeline (vite.config.ts -> vite.routePlugin.ts)
 * in a child process and reports which route literals the served shell's inline
 * preload script contains. A child process is used so the config bundle is loaded
 * fresh after an edit (Vite caches the bundled config per process).
 */
const SHELL_PROBE = `
import fs from 'node:fs';
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
try {
  const html = await server.transformIndexHtml('/index.html', fs.readFileSync('index.html', 'utf8'));
  const routeText = html.split('var galleries = ')[1]?.split(';')[0] ?? '[]';
  const routes = JSON.parse(routeText);
  console.log(JSON.stringify({ films: routes[0], television: routes[1], unresolved: /__SITE_GALLERY_ROUTES__/.test(html), title: /<title>([^<]*)<\\/title>/.exec(html)?.[1], favicon: /<link href="([^"]*)" rel="shortcut icon"/.exec(html)?.[1], html }));
} finally { await server.close(); }
`;

function probeServedShell() {
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', SHELL_PROBE], { cwd: ROOT, encoding: 'utf8' });
  try {
    return JSON.parse(run.stdout.trim().split('\n').pop());
  } catch {
    return { error: `${run.stdout}${run.stderr}`.slice(-600) };
  }
}

async function testE() {
  console.log('\nTest E — edit SITE_CONFIG.routes.television: the index.html preload script follows (real Vite pipeline; temporary on-disk edit restored)');
  const before = probeServedShell();
  record('E0 untouched pipeline serves the configured routes in the preload script', before.films === '/' && before.television === '/television', [JSON.stringify(before)]);

  let during;
  try {
    const pattern = "path: '/television',";
    if (!ORIGINAL_CONFIG_SOURCE.includes(pattern)) throw new Error(`"${pattern}" not found in siteConfig.ts`);
    fs.writeFileSync(CONFIG_FILE, ORIGINAL_CONFIG_SOURCE.replace(pattern, "path: '/series',"));
    during = probeServedShell();
  } finally {
    fs.writeFileSync(CONFIG_FILE, ORIGINAL_CONFIG_SOURCE);
  }
  record('E1 after the edit the preload script names the new television route; films unchanged; no raw token', during?.television === '/series' && during?.films === '/' && during?.unresolved === false, [JSON.stringify(during)]);
  record('E2 siteConfig.ts restored byte-for-byte', sha(fs.readFileSync(CONFIG_FILE, 'utf8')) === ORIGINAL_CONFIG_HASH);
  const after = probeServedShell();
  record('E2 restored pipeline serves "/television" again', after.television === '/television' && after.films === '/', [JSON.stringify(after)]);
  const staticShell = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  record('E3 the static shell carries only the token (no literal copy of the route)', staticShell.includes('__SITE_GALLERY_ROUTES__') && !staticShell.includes('/television'));
}

/* Identity fixture uses the actual Vite config pipeline and restores the file. */
async function testIdentityShell() {
  let during;
  try {
    const changed = ORIGINAL_CONFIG_SOURCE
      .replace("title: 'A24 — Films'", "title: 'Test & Studio'")
      .replace("favicon: '/images/favicon.png'", "favicon: '/images/webclip.png'");
    if (changed === ORIGINAL_CONFIG_SOURCE) throw new Error('identity fixture did not apply');
    fs.writeFileSync(CONFIG_FILE, changed);
    during = probeServedShell();
  } finally {
    fs.writeFileSync(CONFIG_FILE, ORIGINAL_CONFIG_SOURCE);
  }
  record('identity: configured home title is escaped into the shell', during?.title === 'Test &amp; Studio', [JSON.stringify(during?.error)]);
  record('identity: configured favicon is injected into the shell', during?.favicon === '/images/webclip.png');
  record('identity: no unresolved identity tokens', !/__SITE_(DEFAULT|FAVICON|TOUCH)/.test(during?.html ?? ''));
}

/* ------------------------------------------------------------------ */

async function main() {
  // PageShell is already loaded, so baseline.render stays usable after this server closes.
  const baseline = await withBaseline((mods) => mods);
  await testA(baseline);
  await testB(baseline);
  await testC(baseline);
  await testD(baseline);
  await testE();
  await testIdentityShell();

  // Final restore proof: the authoritative file was never changed by the in-memory fixtures.
  const finalHash = sha(fs.readFileSync(DATA_FILE, 'utf8'));
  record('RESTORE productions.ts is unchanged on disk (sha256 matches the pre-test original)', finalHash === ORIGINAL_HASH);
  record('RESTORE siteConfig.ts is unchanged on disk (sha256 matches the pre-test original)', sha(fs.readFileSync(CONFIG_FILE, 'utf8')) === ORIGINAL_CONFIG_HASH);

  const failed = results.filter((r) => !r.ok);
  console.log(`\nContent-editing acceptance test: ${results.length} checks   passed: ${results.length - failed.length}   failed: ${failed.length}`);
  for (const r of failed) {
    console.log(`  ✗ ${r.name}`);
    for (const d of r.details.slice(0, 6)) console.log(`      ${d}`);
  }
  if (failed.length) {
    console.error('\nContent-editing acceptance test FAILED.');
    process.exit(1);
  }
  console.log('  ✓ edits in productions.ts propagate to gallery, Index, detail page, document title, metadata and shelf');
  console.log('  ✓ the stable slug/route is independent of the display title');
  console.log('  ✓ invalid or missing content is rejected with record + field');
  console.log('  ✓ original 24-record dataset restored / never modified');
}

main().catch((error) => {
  console.error(error);
  // Never leave a temporary on-disk edit behind.
  try { if (sha(fs.readFileSync(DATA_FILE, 'utf8')) !== ORIGINAL_HASH) fs.writeFileSync(DATA_FILE, ORIGINAL_SOURCE); } catch { /* ignore */ }
  try { if (sha(fs.readFileSync(CONFIG_FILE, 'utf8')) !== ORIGINAL_CONFIG_HASH) fs.writeFileSync(CONFIG_FILE, ORIGINAL_CONFIG_SOURCE); } catch { /* ignore */ }
  process.exit(1);
});
