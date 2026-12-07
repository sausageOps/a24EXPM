#!/usr/bin/env node
/**
 * Content-architecture regression tests.
 *
 *   node scripts/test-content.mjs
 *
 * Proves the Phase 2 contract through the real modules (Vite SSR loader):
 *   1. catalog shape        24 records / 12 films / 12 television, unique ids + slugs
 *   2. lookup helpers       by slug, by category, related, roster, paths
 *   3. route generation     productionPath / ROUTE_PATHS / resolveRoute (incl. edge cases)
 *   4. metadata generation  document titles, descriptions, og:image, canonical, syncDocumentMetadata
 *   5. asset existence      every referenced local file resolves inside public/
 *   6. validation guards    missing/invalid fixtures are reported with record + field
 *   7. consumers            gallery, Index dropdown, detail page and UP NEXT shelf render
 *                           exactly what the records say — nothing hardcoded
 *   8. shared labels        no label/route hardcoded in components, nothing production-specific in config
 *   9. inline preload       index.html's head script takes its routes from SITE_CONFIG.routes
 *                           (tokens resolved by vite.routePlugin.ts) with unchanged behaviour
 *
 * The live content-editing acceptance test (edits propagate, then restore) lives
 * in scripts/test-content-edit.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { createContentServer, loadContentModules, validateRecords, validateContent, validateSiteRoutes, EXPECTED_COUNTS } from './validate-content.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

const results = [];
const record = (name, ok, details = []) => results.push({ name, ok, details });
const section = (title) => console.log(`\n${title}`);

async function main() {
  const server = await createContentServer();
  let mods;
  try {
    mods = await loadContentModules(server);
    var { PageShell } = await server.ssrLoadModule('/src/components/PageShell.tsx');
  } finally {
    await server.close();
  }
  const { PRODUCTIONS, SITE_CONFIG, selectors, router } = mods;
  const { FILMS, TELEVISION, getProductionBySlug, getProductionsByCategory, getRelatedProductions, getCategoryRoster, productionPath, productionPaths, getGalleryCast, getMetadataItems, getCreditGroups, getProductionLinks, getTrailerSource, buildProductionTitle, buildProductionPageMeta, formatReviewStars, getAwardSlots } = selectors;
  const { resolveRoute, ROUTE_PATHS, syncDocumentMetadata } = router;

  const renderRoute = (routePath) => renderToStaticMarkup(createElement(PageShell, { route: resolveRoute(routePath) }));
  const count = (html, needle) => html.split(needle).length - 1;
  // React escapes text/attribute values exactly like this; expectations built from
  // record strings must be escaped the same way before comparing with markup.
  const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

  /* ---------------------------------------------------------------- */
  section('1. catalog shape');
  const films = PRODUCTIONS.filter((p) => p.category === 'Film');
  const television = PRODUCTIONS.filter((p) => p.category === 'Television');
  record('exactly 24 production records', PRODUCTIONS.length === EXPECTED_COUNTS.total, [`found ${PRODUCTIONS.length}`]);
  record('exactly 12 films', films.length === EXPECTED_COUNTS.films, [`found ${films.length}`]);
  record('exactly 12 television records', television.length === EXPECTED_COUNTS.television, [`found ${television.length}`]);
  record('unique ids', new Set(PRODUCTIONS.map((p) => p.id)).size === PRODUCTIONS.length);
  record('unique slugs', new Set(PRODUCTIONS.map((p) => p.slug)).size === PRODUCTIONS.length);
  record('every record has a stable kebab-case slug', PRODUCTIONS.every((p) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)));
  record('films come before television in catalog order', PRODUCTIONS.slice(0, 12).every((p) => p.category === 'Film') && PRODUCTIONS.slice(12).every((p) => p.category === 'Television'));
  record('no record carries legacy duplicated fields', PRODUCTIONS.every((p) => !('gallery' in p) && !('pageTitle' in p) && !('creditGroups' in p) && !('ctas' in p)));
  record('every record lists exactly the modelled fields', PRODUCTIONS.every((p) => Object.keys(p).sort().join() === ['artwork', 'awards', 'category', 'credits', 'id', 'links', 'metaDescription', 'metadata', 'releaseYear', 'reviews', 'slug', 'synopsis', 'title', 'trailer'].sort().join()));

  /* ---------------------------------------------------------------- */
  section('2. lookup helpers');
  record('FILMS selector equals the Film records', FILMS.length === 12 && FILMS.every((p) => p.category === 'Film'));
  record('TELEVISION selector equals the Television records', TELEVISION.length === 12 && TELEVISION.every((p) => p.category === 'Television'));
  record('getProductionsByCategory preserves catalog order', JSON.stringify(getProductionsByCategory('Film').map((p) => p.slug)) === JSON.stringify(PRODUCTIONS.filter((p) => p.category === 'Film').map((p) => p.slug)));
  record('getProductionBySlug resolves every slug', PRODUCTIONS.every((p) => getProductionBySlug(p.slug) === p));
  record('getProductionBySlug misses unknown / wrong-case slugs', getProductionBySlug('not-a-production') === undefined && getProductionBySlug('Tony') === undefined && getProductionBySlug('') === undefined);
  record('getRelatedProductions excludes self and other categories', PRODUCTIONS.every((p) => {
    const related = getRelatedProductions(p);
    return related.length === 11 && !related.some((r) => r.id === p.id) && related.every((r) => r.category === p.category);
  }));
  record('getCategoryRoster includes self and is category-pure', PRODUCTIONS.every((p) => getCategoryRoster(p).length === 12 && getCategoryRoster(p).includes(p) && getCategoryRoster(p).every((r) => r.category === p.category)));
  record('getGalleryCast = first N cast members', PRODUCTIONS.every((p) => JSON.stringify(getGalleryCast(p)) === JSON.stringify(p.credits.cast.slice(0, SITE_CONFIG.gallery.castLimit))));
  record('getGalleryCast keeps full cast for short lists', PRODUCTIONS.filter((p) => p.credits.cast.length <= SITE_CONFIG.gallery.castLimit).every((p) => getGalleryCast(p).length === p.credits.cast.length));
  record('getCreditGroups maps typed credits to labelled groups in order', PRODUCTIONS.every((p) => {
    const g = getCreditGroups(p);
    return g.length === 3 && g[0].label === SITE_CONFIG.labels.credits.directedBy && g[0].names === p.credits.directors && g[1].label === SITE_CONFIG.labels.credits.writtenBy && g[1].names === p.credits.writers && g[2].label === SITE_CONFIG.labels.credits.starring && g[2].names === p.credits.cast;
  }));
  record('getMetadataItems order: YEAR, GENRE, LANGUAGES, RUNTIME|EPISODES', PRODUCTIONS.every((p) => {
    const labels = getMetadataItems(p).map((m) => m.label);
    const expected = p.category === 'Film' ? ['YEAR', 'GENRE', 'LANGUAGES', 'RUNTIME'] : ['YEAR', 'GENRE', 'LANGUAGES', 'EPISODES'];
    return JSON.stringify(labels) === JSON.stringify(expected);
  }));
  record('getMetadataItems joins arrays with ", "', PRODUCTIONS.every((p) => getMetadataItems(p).find((m) => m.label === 'GENRE').value === p.metadata.genres.join(', ')));
  record('getProductionLinks labels streaming/purchase from config and preserves order', PRODUCTIONS.every((p) => {
    const links = getProductionLinks(p);
    const expected = [];
    if (p.links.streaming) expected.push({ label: SITE_CONFIG.labels.links.streaming, url: p.links.streaming });
    if (p.links.purchase) expected.push({ label: SITE_CONFIG.labels.links.purchase, url: p.links.purchase });
    return JSON.stringify(links) === JSON.stringify(expected);
  }));
  record('every production has a streaming destination', PRODUCTIONS.every((p) => typeof p.links.streaming === 'string'));
  record('getTrailerSource returns the YouTube id (or local video when set)', PRODUCTIONS.every((p) => getTrailerSource(p) === (p.trailer.localVideo || p.trailer.youtubeId)));
  record('formatReviewStars prints halves with one decimal', formatReviewStars(5) === '5' && formatReviewStars(4.5) === '4.5' && formatReviewStars(4) === '4');
  record('getAwardSlots pads to 6 pairs + 1 summary slot', PRODUCTIONS.every((p) => getAwardSlots(p).length >= 7 && getAwardSlots(p).slice(0, p.awards.length).every((a, i) => a === p.awards[i])));

  /* ---------------------------------------------------------------- */
  section('3. route generation');
  record('productionPath builds /production/<slug>', PRODUCTIONS.every((p) => productionPath(p) === `/production/${p.slug}`));
  record('productionPaths lists 24 unique routes in catalog order', productionPaths().length === 24 && new Set(productionPaths()).size === 24 && productionPaths()[0] === `/production/${PRODUCTIONS[0].slug}`);
  record('ROUTE_PATHS = / + /television + 24 productions', ROUTE_PATHS.length === 26 && ROUTE_PATHS[0] === '/' && ROUTE_PATHS[1] === '/television' && ROUTE_PATHS.slice(2).join() === productionPaths().join());
  record('every production route resolves to its own record', PRODUCTIONS.every((p) => resolveRoute(productionPath(p)).production === p));
  record('trailing slash resolves to the same record', PRODUCTIONS.every((p) => resolveRoute(`${productionPath(p)}/`).production === p));
  record('gallery routes resolve', resolveRoute('/').kind === 'category' && resolveRoute('/television').kind === 'category' && resolveRoute('/television/').kind === 'category');
  const badRoutes = ['/production', '/production/', '/production/not-a-production', '/production/Tony', '/production/tony/extra', '/production/%zz', '/production/tony%2Fextra', '/productions/tony', '/nope'];
  record('invalid production routes resolve to not-found (never throw)', badRoutes.every((r) => { try { return resolveRoute(r).kind === 'not-found'; } catch { return false; } }), badRoutes.filter((r) => { try { return resolveRoute(r).kind !== 'not-found'; } catch { return true; } }));
  record('unknown routes expose no production record', badRoutes.every((r) => !('production' in resolveRoute(r))));

  /* ---------------------------------------------------------------- */
  section('4. metadata generation');
  record('buildProductionTitle = "<brand> — <title>"', PRODUCTIONS.every((p) => buildProductionTitle(p) === `${SITE_CONFIG.brandName} — ${p.title}`));
  record('buildProductionPageMeta derives title, description and og:image from the record', PRODUCTIONS.every((p) => { const m = buildProductionPageMeta(p); return m.title === `${SITE_CONFIG.brandName} — ${p.title}` && m.description === p.metaDescription && m.ogImage === p.artwork.trailerPoster.src; }));
  record('document titles are unique across all 26 routes', new Set(ROUTE_PATHS.map((r) => resolveRoute(r).title)).size === 26);
  record('gallery / 404 titles come from SITE_CONFIG', resolveRoute('/').title === SITE_CONFIG.categories[0].meta.title && resolveRoute('/television').title === SITE_CONFIG.categories[1].meta.title && resolveRoute('/nope').title === SITE_CONFIG.notFoundMeta.title);
  record('every production route carries description + og:image', PRODUCTIONS.every((p) => { const r = resolveRoute(productionPath(p)); return r.description === p.metaDescription && r.ogImage === p.artwork.trailerPoster.src; }));

  // syncDocumentMetadata against a minimal DOM stub.
  const makeEl = (attrs) => ({ attrs: { ...attrs }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } });
  const stub = () => {
    const head = { children: [], appendChild(el) { this.children.push(el); } };
    const metas = [
      makeEl({ name: 'description', content: 'x' }), makeEl({ property: 'og:title', content: 'x' }), makeEl({ property: 'og:description', content: 'x' }),
      makeEl({ name: 'twitter:title', content: 'x' }), makeEl({ name: 'twitter:description', content: 'x' }), makeEl({ property: 'og:image', content: '/images/a24thumb.png' }),
    ];
    const doc = {
      title: 'untouched', head,
      createElement: (tag) => makeEl({ tag }),
      querySelector(sel) {
        const m = /^(meta|link)\[(name|property|rel)="([^"]+)"\]$/.exec(sel);
        if (!m) return null;
        return [...metas, ...head.children].find((el) => el.attrs[m[2]] === m[3]) ?? null;
      },
    };
    return { doc, metas, head };
  };
  const savedDoc = globalThis.document; const savedWin = globalThis.window;
  try {
    const tony = getProductionBySlug('tony');
    const { doc, head } = stub();
    globalThis.document = doc; globalThis.window = { location: { origin: 'https://example.test' } };
    syncDocumentMetadata(resolveRoute(productionPath(tony)));
    const by = (sel) => doc.querySelector(sel)?.getAttribute('content') ?? doc.querySelector(sel)?.getAttribute('href');
    record('syncDocumentMetadata sets document.title', doc.title === `${SITE_CONFIG.brandName} — ${tony.title}`);
    record('syncDocumentMetadata sets description / og / twitter title+description', by('meta[name="description"]') === tony.metaDescription && by('meta[property="og:title"]') === doc.title && by('meta[property="og:description"]') === tony.metaDescription && by('meta[name="twitter:title"]') === doc.title && by('meta[name="twitter:description"]') === tony.metaDescription);
    record('syncDocumentMetadata sets og:image + twitter:image from the record', by('meta[property="og:image"]') === tony.artwork.trailerPoster.src && by('meta[name="twitter:image"]') === tony.artwork.trailerPoster.src);
    record('syncDocumentMetadata sets a canonical link to the route', by('link[rel="canonical"]') === `https://example.test${productionPath(tony)}`);
    syncDocumentMetadata(resolveRoute('/'));
    record('syncDocumentMetadata resets to site defaults on the home route', doc.title === SITE_CONFIG.categories[0].meta.title && by('meta[property="og:image"]') === SITE_CONFIG.categories[0].meta.ogImage && by('link[rel="canonical"]') === 'https://example.test/');
    record('canonical link is reused, not duplicated', head.children.filter((el) => el.attrs.rel === 'canonical').length === 1);
  } finally {
    globalThis.document = savedDoc; globalThis.window = savedWin;
  }

  /* ---------------------------------------------------------------- */
  section('5. asset existence');
  const assetFields = [['artwork.disc', (p) => p.artwork.disc], ['artwork.trailerPoster', (p) => p.artwork.trailerPoster], ['artwork.vector', (p) => p.artwork.vector]];
  for (const [field, pick] of assetFields) {
    const missing = PRODUCTIONS.filter((p) => !fs.existsSync(path.join(PUBLIC_DIR, pick(p).src.slice(1)))).map((p) => p.slug);
    record(`${field} exists for all 24 records`, missing.length === 0, missing);
  }
  record('disc and trailer poster carry alt text; vector alt is decorative ""', PRODUCTIONS.every((p) => p.artwork.disc.alt && p.artwork.trailerPoster.alt && p.artwork.vector.alt === ''));
  record('asset paths follow the public/media/<films|tv>/<slug>/ convention', PRODUCTIONS.every((p) => p.artwork.disc.src === `/media/${p.category === 'Film' ? 'films' : 'tv'}/${p.slug}/disc.webp` && p.artwork.trailerPoster.src.endsWith('/trailer.webp') && p.artwork.vector.src.endsWith('/vector.webp')));
  record('no external CDN URLs are used as asset sources', PRODUCTIONS.every((p) => ![p.artwork.disc.src, p.artwork.trailerPoster.src, p.artwork.vector.src, p.trailer.localVideo].some((v) => typeof v === 'string' && /^https?:/.test(v))));
  record('siteConfig og images exist', [SITE_CONFIG.categories[0].meta, SITE_CONFIG.categories[1].meta, SITE_CONFIG.notFoundMeta].every((m) => fs.existsSync(path.join(PUBLIC_DIR, m.ogImage.slice(1)))));

  /* ---------------------------------------------------------------- */
  section('6. validation guards (fixtures)');
  const base = validateRecords(PRODUCTIONS);
  record('validator accepts the real catalog', base.length === 0, base.map((i) => `${i.scope} → ${i.field}: ${i.message}`));
  record('validateContent accepts the real wiring', validateContent(mods).length === 0, validateContent(mods).map((i) => `${i.scope} → ${i.field}: ${i.message}`));
  record('validator rejects a missing home category', validateContent({ ...mods, SITE_CONFIG: { ...SITE_CONFIG, homeCategoryId: 'missing' } }).some((issue) => issue.field === 'siteConfig.homeCategoryId'));
  const badTheme = structuredClone(SITE_CONFIG);
  badTheme.theme.fonts.heading.src = '/fonts/not-present.woff2';
  badTheme.theme.textures.grain = '/images/not-present.png';
  badTheme.theme.colors.brand = 'not a color';
  const themeIssues = validateContent({ ...mods, SITE_CONFIG: badTheme });
  for (const field of ['siteConfig.theme.fonts.heading.src', 'siteConfig.theme.textures.grain.src', 'siteConfig.theme.colors.brand']) record(`validator rejects invalid ${field}`, themeIssues.some((issue) => issue.field === field));
  const badTicker = structuredClone(SITE_CONFIG);
  badTicker.preloader.counterStart = 'BAD';
  record('validator rejects unsupported ticker text', validateContent({ ...mods, SITE_CONFIG: badTicker }).some((issue) => issue.field === 'siteConfig.preloader.counterStart'));
  const badStartYear = structuredClone(SITE_CONFIG);
  badStartYear.preloader.startYear = 99;
  record('validator rejects non-4-digit preloader startYear', validateContent({ ...mods, SITE_CONFIG: badStartYear }).some((issue) => issue.field === 'siteConfig.preloader.startYear'));
  const disabledCredit = structuredClone(SITE_CONFIG);
  disabledCredit.credit = { enabled: false, href: '', line1: '', line2: '' };
  record('validator accepts disabled credit without href', validateContent({ ...mods, SITE_CONFIG: disabledCredit }).length === 0);
  const nullCredit = structuredClone(SITE_CONFIG);
  nullCredit.credit = null;
  record('validator accepts null/absent credit', validateContent({ ...mods, SITE_CONFIG: nullCredit }).length === 0);
  const badCreditLogo = structuredClone(SITE_CONFIG);
  badCreditLogo.credit.logoSrc = '/images/missing-signature.png';
  record('validator rejects missing credit.logoSrc file', validateContent({ ...mods, SITE_CONFIG: badCreditLogo }).some((issue) => issue.field === 'siteConfig.credit.logoSrc.src'));
  const clone = () => JSON.parse(JSON.stringify(PRODUCTIONS));
  const tonyIdx = PRODUCTIONS.findIndex((p) => p.slug === 'tony');
  const expectIssue = (name, mutate, slug, field) => {
    const fixture = clone();
    mutate(fixture, fixture[tonyIdx]);
    const issues = validateRecords(fixture);
    const hit = issues.find((i) => i.scope.includes(`"${slug}"`) && i.field === field);
    record(`validator: ${name}`, Boolean(hit), hit ? [] : issues.map((i) => `${i.scope} → ${i.field}`));
    return hit;
  };
  const hit1 = expectIssue('missing title', (f, p) => { delete p.title; }, 'tony', 'title');
  record('  … with a precise message', hit1?.message === 'is required', [hit1?.message]);
  expectIssue('missing synopsis', (f, p) => { delete p.synopsis; }, 'tony', 'synopsis');
  expectIssue('empty metaDescription', (f, p) => { p.metaDescription = '  '; }, 'tony', 'metaDescription');
  expectIssue('bad year', (f, p) => { p.releaseYear = '26'; }, 'tony', 'releaseYear');
  expectIssue('bad runtime', (f, p) => { p.metadata.runtime = '110 min'; }, 'tony', 'metadata.runtime');
  expectIssue('episodes on a film', (f, p) => { p.metadata.episodes = '3'; }, 'tony', 'metadata.episodes');
  expectIssue('empty cast', (f, p) => { p.credits.cast = []; }, 'tony', 'credits.cast');
  expectIssue('cast not an array', (f, p) => { p.credits.cast = 'Dominic Sessa, Emilia Jones'; }, 'tony', 'credits.cast');
  expectIssue('bad star rating', (f, p) => { p.reviews[0].stars = 9; }, 'tony', 'reviews[0].stars');
  expectIssue('review missing publication', (f, p) => { delete p.reviews[1].publication; }, 'tony', 'reviews[1].publication');
  expectIssue('award with empty body but not a "+N more" line', (f, p) => { p.awards = [{ category: 'BEST ACTOR', winner: '' }]; }, 'tony', 'awards[0].winner');
  expectIssue('award after the "+N more" line', (f, p) => { p.awards = [{ category: '+2 more', winner: '' }, { category: 'BEST ACTOR', winner: 'X' }]; }, 'tony', 'awards[1]');
  expectIssue('youtube id given as a URL', (f, p) => { p.trailer.youtubeId = 'https://www.youtube.com/watch?v=k1MVnzd2aVc'; }, 'tony', 'trailer.youtubeId');
  expectIssue('no trailer source at all', (f, p) => { delete p.trailer.youtubeId; }, 'tony', 'trailer');
  expectIssue('missing trailer quote', (f, p) => { p.trailer.quote = ''; }, 'tony', 'trailer.quote');
  expectIssue('external link not https', (f, p) => { p.links.streaming = 'http://example.com/x'; }, 'tony', 'links.streaming');
  expectIssue('malformed additional link', (f, p) => { p.links.additional = [{ label: 'X', url: 'not a url' }]; }, 'tony', 'links.additional[0]');
  expectIssue('disc alt empty', (f, p) => { p.artwork.disc.alt = ''; }, 'tony', 'artwork.disc.alt');
  expectIssue('optional poster file missing', (f, p) => { p.artwork.trailerPoster.src = '/media/films/tony/missing.webp'; }, 'tony', 'artwork.trailerPoster.src');
  expectIssue('optional video file missing', (f, p) => { p.trailer.localVideo = '/media/films/tony/missing.mp4'; }, 'tony', 'trailer.localVideo');
  expectIssue('video path traversal', (f, p) => { p.trailer.localVideo = '/media/../package.mp4'; }, 'tony', 'trailer.localVideo');
  expectIssue('disc file missing', (f, p) => { p.artwork.disc.src = '/media/films/tony/missing.webp'; }, 'tony', 'artwork.disc.src');
  expectIssue('asset path outside public/', (f, p) => { p.artwork.vector.src = '/media/../package.json'; }, 'tony', 'artwork.vector.src');
  expectIssue('asset path pointing at a CDN', (f, p) => { p.artwork.disc.src = 'https://cdn.example.com/disc.webp'; }, 'tony', 'artwork.disc.src');
  expectIssue('invalid category', (f, p) => { p.category = 'Short'; }, 'tony', 'category');
  expectIssue('bad slug', (f, p) => { p.slug = 'Tony!';
    f.forEach((r) => { if (r.slug === 'Tony!') r.id = 'Tony!'; }); }, 'Tony!', 'slug');
  const dupe = clone(); dupe.push({ ...JSON.parse(JSON.stringify(dupe[tonyIdx])) });
  const dupeIssues = validateRecords(dupe);
  record('validator: duplicate slug/id reported for the cloned record', dupeIssues.some((i) => i.scope.includes('"tony"') && i.field === 'slug' && /duplicate slug/.test(i.message)) && dupeIssues.some((i) => i.field === 'id' && /duplicate id/.test(i.message)));
  record('validator: 25 records / 13 films reported as count problems', validateRecords(dupe, { expected: EXPECTED_COUNTS }).filter((i) => /expected exactly/.test(i.message)).length === 2);
  record('validator: default validation does not impose fixture counts', dupeIssues.every((i) => !/expected exactly/.test(i.message)));
  record('validator: 25 records accepted when the expected size is updated', validateRecords(dupe, { expected: { total: 25, films: 13, television: 12 } }).filter((i) => /expected exactly/.test(i.message)).length === 0);
  const unknownField = clone(); unknownField[tonyIdx].gallery = {};
  record('validator: unknown/legacy field reported', validateRecords(unknownField).some((i) => i.scope.includes('"tony"') && i.field === 'record' && /gallery/.test(i.message)));
  record('route validator accepts the configured routes', validateSiteRoutes(SITE_CONFIG.routes, SITE_CONFIG.categories).length === 0);
  for (const bad of ['/production/tony', '/images', '/index', '/series/', '/series?x=1']) {
    record(`route validator rejects unsafe television route ${bad}`, validateSiteRoutes(SITE_CONFIG.routes, [SITE_CONFIG.categories[0], { ...SITE_CONFIG.categories[1], path: bad }]).length > 0);
  }
  record('route validator accepts a moved films path', validateSiteRoutes(SITE_CONFIG.routes, [{ ...SITE_CONFIG.categories[0], path: '/films' }, SITE_CONFIG.categories[1]]).length === 0);
  const categoryFixture = { id: 'shorts', contentCategory: 'Short', path: '/shorts' };
  record('route validator accepts an additional distinct category', validateSiteRoutes(SITE_CONFIG.routes, [...SITE_CONFIG.categories, categoryFixture]).length === 0);
  for (const invalid of [
    { ...categoryFixture, id: 'films' }, { ...categoryFixture, contentCategory: 'Film' },
    { ...categoryFixture, path: '/television/shorts' }, { ...categoryFixture, path: '/production/shorts' },
    { ...categoryFixture, path: '/images/shorts' }, { ...categoryFixture, id: 'Bad ID' },
  ]) record(`route validator rejects category collision ${JSON.stringify(invalid)}`, validateSiteRoutes(SITE_CONFIG.routes, [...SITE_CONFIG.categories, invalid]).length > 0);
  const notArray = validateRecords('nope');
  record('validator: non-array catalog rejected', notArray.length === 1 && /must be an array/.test(notArray[0].message));

  /* ---------------------------------------------------------------- */
  section('7. consumers render the records (SSR)');
  const filmsHtml = renderRoute('/');
  const tvHtml = renderRoute('/television');
  record('films gallery renders 12 data-film-item entries, television 12', count(filmsHtml, 'data-film-item=""') === 12 && count(tvHtml, 'data-film-item=""') === 12);
  const galleryHas = (html, p) => {
    const cast = getGalleryCast(p);
    return html.includes(`<p data-film-field="title" class="paragraph-xxs">${esc(p.title)}</p>`) &&
      html.includes(`<p data-film-field="year" class="paragraph-xxs">${esc(p.releaseYear)}</p>`) &&
      p.credits.directors.every((d) => html.includes(`<p data-film-field="directors" class="paragraph-xxs">${esc(d)}</p>`)) &&
      cast.every((s) => html.includes(`<p data-film-field="starring" class="paragraph-xxs">${esc(s)}</p>`)) &&
      html.includes(`<p data-film-field="disc-art-url" class="paragraph-xxs">${esc(p.artwork.disc.src)}</p>`) &&
      html.includes(`<p data-film-field="disc-art-alt" class="paragraph-xxs">${esc(p.artwork.disc.alt)}</p>`) &&
      html.includes(`<a data-film-field="detail-url" href="${productionPath(p)}" class="w-inline-block"></a>`) &&
      p.reviews.every((r) => html.includes(`<p data-film-field="review-publication" class="paragraph-xxs">${esc(r.publication)}</p>`) && html.includes(`<p data-film-field="review-testimonial" class="paragraph-xxs">${esc(r.testimonial)}</p>`) && html.includes(`<p data-film-field="review-stars" class="paragraph-xxs">${formatReviewStars(r.stars)}</p>`));
  };
  record('films gallery shows every film record field', FILMS.every((p) => galleryHas(filmsHtml, p)), FILMS.filter((p) => !galleryHas(filmsHtml, p)).map((p) => p.slug));
  record('television gallery shows every television record field', TELEVISION.every((p) => galleryHas(tvHtml, p)), TELEVISION.filter((p) => !galleryHas(tvHtml, p)).map((p) => p.slug));
  record('films gallery contains no television titles and vice versa', TELEVISION.every((p) => !filmsHtml.includes(`<p data-film-field="title" class="paragraph-xxs">${esc(p.title)}</p>`)) && FILMS.every((p) => !tvHtml.includes(`<p data-film-field="title" class="paragraph-xxs">${esc(p.title)}</p>`)));
  record('gallery omits the removed upper-left production-details panel', !filmsHtml.includes('experience_info') && !filmsHtml.includes('data-film-target="title"') && !filmsHtml.includes('data-optional-gallery-field'));
  {
    const longCast = PRODUCTIONS.filter((p) => p.credits.cast.length > SITE_CONFIG.gallery.castLimit);
    const leaked = longCast.filter((p) => {
      const html = p.category === 'Film' ? filmsHtml : tvHtml;
      return p.credits.cast.slice(SITE_CONFIG.gallery.castLimit).some((name) => html.includes(`<p data-film-field="starring" class="paragraph-xxs">${esc(name)}</p>`));
    }).map((p) => p.slug);
    record(`gallery cast list stops at the configured limit (${longCast.length} records have longer casts)`, longCast.length > 0 && leaked.length === 0, leaked);
  }

  const dropdownHas = (html, items) => items.every((p) => html.includes(`<a data-film-scroll="${esc(p.title)}" href="${productionPath(p)}" class="nav-dropdown__link w-inline-block" data-barba-prevent=""><div class="nav-dropdown__link-inner"><h2 class="nav-dropdown__link-label">${esc(p.title)}</h2><span class="nav-dropdown__link-label">${esc(p.releaseYear)}</span></div></a>`));
  record('Index dropdown on / lists the 12 films with title, year and route', dropdownHas(filmsHtml, FILMS));
  record('Index dropdown on /television lists the 12 television records', dropdownHas(tvHtml, TELEVISION));
  const tonyRoute = resolveRoute('/production/tony');
  const tonyHtml = renderToStaticMarkup(createElement(PageShell, { route: tonyRoute }));
  record('Index dropdown on a production page lists the production\'s own category', dropdownHas(tonyHtml, FILMS) && !tonyHtml.includes(`data-film-scroll="${TELEVISION[0].title}"`));
  record('no Index dropdown on the 404 page', !renderRoute('/nope').includes('nav-dropdown__link'));
  record('dropdown only ever links to real routes', PRODUCTIONS.every((p) => ROUTE_PATHS.includes(productionPath(p))));

  const detailOk = (p) => {
    const html = renderToStaticMarkup(createElement(PageShell, { route: resolveRoute(productionPath(p)) }));
    const groups = getCreditGroups(p);
    const metas = getMetadataItems(p);
    const links = getProductionLinks(p);
    const trailerSource = getTrailerSource(p);
    const roster = getCategoryRoster(p);
    return {
      html,
      checks: [
        ['h1 title', html.includes(`<h1 space-top="" space-bottom="" data-film-target="" data-balance-lines="2" data-reserve-lines="2" data-reveal="lines" class="custom-element heading-l text-align-center">${esc(p.title)}</h1>`)],
        ['credits', groups.every((g) => html.includes(`class="custom-element subheading-xs">${esc(g.label)}</p>`) && g.names.every((n) => html.includes(`<p space-top="" space-bottom="" data-film-target="" style="line-height:1" data-balance-lines="" data-reserve-lines="" data-reveal="text" class="custom-element paragraph-m">${esc(n)}</p>`)))],
        ['metadata rows', metas.every((m) => html.includes(`class="custom-element subheading-xs">${esc(m.label)}</p>`) && html.includes(`class="custom-element paragraph-m">${esc(m.value)}</p>`))],
        ['synopsis', html.includes(`<p space-top="" space-bottom="" data-film-target="" style="max-width:28ch;text-wrap:pretty" data-balance-lines="" data-reserve-lines="" data-reveal="" class="custom-element paragraph-xl">${esc(p.synopsis)}</p>`)],
        ['awards', p.awards.every((a) => html.includes(`class="custom-element subheading-xs">${esc(a.category)}</p>`)) && p.awards.filter((a) => a.winner).every((a) => html.includes(`class="custom-element paragraph-m">${esc(a.winner)}</p>`))],
        ['trailer source', html.includes(`data-trailer-src="${trailerSource}"`)],
        ['trailer poster', html.includes(`src="${esc(p.artwork.trailerPoster.src)}"`) && html.includes(`alt="${esc(p.artwork.trailerPoster.alt)}"`) && html.includes(`data-trailer-still="${esc(p.artwork.trailerPoster.src)}"`)],
        ['trailer quote', html.includes(`<p space-top="" space-bottom="" data-trailer-quote-text="" class="custom-element heading-l">${esc(p.trailer.quote)}</p>`)],
        ['vector', html.includes(`src="${esc(p.artwork.vector.src)}"`) && html.includes(`alt="${esc(p.artwork.vector.alt)}"`)],
        ['external links', links.every((l) => html.includes(`<a data-reveal="btn" data-hover="" href="${esc(l.url)}" class="btn w-inline-block" target="_blank" rel="noopener noreferrer"><div class="btn__divider"></div><span class="btn__p-mask"><span space-top="" space-bottom="" class="btn__p heading-s">${esc(l.label)}</span></span><div class="btn__divider"></div></a>`))],
        ['no raw youtube url in markup', !html.includes('youtube.com')],
        ['shelf roster = same category incl. self', count(html, 'data-scroll-next-item=""') === roster.length && roster.every((r) => html.includes(`<p data-scroll-next-field="title" class="">${esc(r.title)}</p><p data-scroll-next-field="type" class="">${r.category}</p><p data-scroll-next-field="disc-art-url" class="">${esc(r.artwork.disc.src)}</p><p data-scroll-next-field="slug" class="">${r.slug}</p><p data-scroll-next-field="year" class="">${esc(r.releaseYear)}</p><p data-scroll-next-field="genre" class="">${esc(r.metadata.genres.join(', '))}</p><p data-scroll-next-field="runtime" class="">${r.metadata.runtime ?? r.metadata.episodes}</p>`))],
        ['shelf excludes other category', (p.category === 'Film' ? TELEVISION : FILMS).every((r) => !html.includes(`<p data-scroll-next-field="slug" class="">${r.slug}</p>`))],
      ],
    };
  };
  const detailFailures = [];
  for (const p of PRODUCTIONS) {
    const { checks } = detailOk(p);
    for (const [label, ok] of checks) if (!ok) detailFailures.push(`${p.slug}: ${label}`);
  }
  record('detail page renders every field of every record from the record itself', detailFailures.length === 0, detailFailures);

  // A record with no trailer must not offer a trailer control.
  record('every current record has a trailer source', PRODUCTIONS.every((p) => getTrailerSource(p) !== null));
  const noTrailerHtml = renderToStaticMarkup(createElement(PageShell, { route: { kind: 'production', pathname: '/production/tony', production: { ...getProductionBySlug('tony'), trailer: { quote: 'q' } }, title: 't', description: 'd', ogImage: '/images/a24thumb.png' } }));
  record('a record without trailer source renders no trailer control', !noTrailerHtml.includes('data-trailer-src=') && noTrailerHtml.includes('data-trailer-quote=""'));

  const notFoundHtml = renderRoute('/definitely-not-a-route');
  record('404 page keeps its shelf (random production source = both galleries)', notFoundHtml.includes('data-barba-namespace="not-found"') && notFoundHtml.includes('data-scroll-next-source="/,/television"') && notFoundHtml.includes('data-scroll-next-random=""'));
  record('404 shelf source lists both gallery routes from config', `/,${SITE_CONFIG.categories[1].path}` === '/,/television' && SITE_CONFIG.categories[0].path === '/');

  /* ---------------------------------------------------------------- */
  section('8. shared labels are not hardcoded in components');
  const componentDir = path.join(ROOT, 'src', 'components');
  const components = fs.readdirSync(componentDir).filter((f) => f.endsWith('.tsx')).map((f) => fs.readFileSync(path.join(componentDir, f), 'utf8')).join('\n');
  const hardcoded = ['WATCH TRAILER', 'UP NEXT', 'Next production', 'TAP FOR SOUND', 'MAXIMIZE', 'DIRECTED BY', 'WRITTEN BY', 'STARRING', 'href="/television"', 'youtube.com/watch'].filter((label) => components.includes(`>${label}<`) || components.includes(`"${label}"`));
  record('no production labels/routes hardcoded in components', hardcoded.length === 0, hardcoded);
  record('no component imports the raw catalog to filter it itself', !components.includes("from '../data/productions'"));
  {
    const configJson = JSON.stringify(SITE_CONFIG);
    const titlesInConfig = PRODUCTIONS.filter((p) => configJson.includes(`"${p.title}"`)).map((p) => p.title);
    const routesInConfig = PRODUCTIONS.filter((p) => configJson.includes(`/production/${p.slug}`)).map((p) => p.slug);
    record('siteConfig holds no production-specific content', titlesInConfig.length === 0 && routesInConfig.length === 0, [...titlesInConfig, ...routesInConfig]);
  }

  /* ---------------------------------------------------------------- */
  section('9. index.html inline preload script consumes SITE_CONFIG.routes');
  {
    // Run the real shell through the project's Vite pipeline (vite.config.ts -> vite.routePlugin.ts).
    const shellServer = await createContentServer();
    let transformed = '';
    try {
      transformed = await shellServer.transformIndexHtml('/index.html', fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
    } finally {
      await shellServer.close();
    }
    record('route tokens in the shell are resolved by the Vite pipeline (no raw token left)', !transformed.includes('__SITE_GALLERY_ROUTES__'));
    record('resolved values are exactly SITE_CONFIG.routes', transformed.includes(`var galleries = ${JSON.stringify(SITE_CONFIG.categories.map(c => c.path))};`));
    const inlineScripts = [...transformed.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const preloadScript = inlineScripts.find((code) => code.includes('data-preload'));
    record('inline preload script located and still synchronous (no module import)', Boolean(preloadScript) && !/\bimport\b/.test(preloadScript));
    if (preloadScript) {
      const vm = await import('node:vm');
      const run = (pathname, { reduce = false } = {}) => {
        const attrs = {};
        let timer = null;
        vm.runInNewContext(preloadScript, {
          location: { pathname },
          matchMedia: (query) => ({ matches: reduce && /reduce/.test(query) }),
          document: { documentElement: { setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } } },
          setTimeout: (fn, ms) => { timer = { fn, ms }; return 1; },
        });
        return { preloaded: Object.prototype.hasOwnProperty.call(attrs, 'data-preload'), timer, attrs };
      };
      // The exact acceptance regex the shell used before this change: behaviour must be identical.
      const legacyRegex = /^\/(television\/?)?$/;
      const candidates = ['/', '/television', '/television/', '//', '/television//', '/Television', '/televisionx', '/tv', '/series', '/production/tony', '/index.html', '/television/../television', '/television?x=1'];
      record('Films route (/) preloads', run('/').preloaded);
      record('Television route (/television and /television/) preloads', run('/television').preloaded && run('/television/').preloaded);
      const others = candidates.filter((p) => !legacyRegex.test(p));
      record('every other path is left alone (production routes, unknown, case/typo variants)', others.every((p) => !run(p).preloaded), others.filter((p) => run(p).preloaded));
      record('acceptance set identical to the previous hardcoded regex', candidates.every((p) => legacyRegex.test(p) === run(p).preloaded));
      record('reduced-motion users are never preloaded', !run('/', { reduce: true }).preloaded && !run('/television', { reduce: true }).preloaded);
      const first = run('/');
      record('preload is released by the same 20 s timer', first.timer?.ms === 20000);
      first.timer?.fn();
      record('timer callback removes the preload attribute', !Object.prototype.hasOwnProperty.call(first.attrs, 'data-preload'));
    }
  }

  /* ---------------------------------------------------------------- */
  const failed = results.filter((r) => !r.ok);
  console.log(`\nContent architecture tests: ${results.length} checks   passed: ${results.length - failed.length}   failed: ${failed.length}`);
  for (const r of failed) {
    console.log(`  ✗ ${r.name}`);
    for (const d of r.details.slice(0, 8)) console.log(`      ${d}`);
  }
  if (failed.length) {
    console.error('\nContent tests FAILED.');
    process.exit(1);
  }
  console.log('  ✓ one authoritative dataset drives gallery, Index, detail pages, shelf and metadata');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
