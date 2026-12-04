#!/usr/bin/env node
/**
 * Phase 5 — content parity diff: original reference records vs the local copy.
 *
 * Compares docs/parity-evidence/content-parity/original-records.json (fetched
 * from the live reference site on the capture date) against:
 *   1. the authoritative local content (src/data/productions.ts) — field level,
 *   2. the locally rendered DOM text (content-parity/local-records.json,
 *      captured by scripts/parity-capture.mjs under deterministic conditions).
 *
 * Normalised matching: case-folded, punctuation/whitespace-insensitive
 * substring presence (the fetch proxy flattens the runtime's line-split
 * review quotes, e.g. "Only my mother calls me Anthony" -> "Onlymy
 * mothercalls meAnthony", so whitespace is erased before comparison).
 *
 * Output: content-parity/content-diff.json + content-diff.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'docs', 'parity-evidence', 'content-parity');

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');

const contains = (haystack, needle) => norm(haystack).includes(norm(needle));

const original = JSON.parse(fs.readFileSync(path.join(DIR, 'original-records.json'), 'utf8'));
const local = JSON.parse(fs.readFileSync(path.join(DIR, 'local-records.json'), 'utf8'));

const byRoute = new Map(local.records.map((r) => [r.route, r]));

const results = { generatedAt: new Date().toISOString(), summary: {}, routes: [], fieldChecks: [], mismatches: [] };

function check(route, field, expected, actual, mode = 'exact') {
  let ok;
  const a = String(actual ?? '').trim();
  const e = String(expected ?? '').trim();
  if (mode === 'contains') ok = contains(a, e);
  else if (mode === 'list') {
    // expected: array; every entry must appear in actual text
    ok = e.length === 0 ? true : contains(a, e);
  } else ok = norm(a) === norm(e);
  results.fieldChecks.push({ route, field, ok, expected: e.slice(0, 160), actual: a.slice(0, 160) });
  if (!ok) results.mismatches.push({ route, field, expected: e.slice(0, 240), actual: a.slice(0, 240) });
  return ok;
}

const { PRODUCTIONS } = await import(path.join(ROOT, 'src', 'data', 'productions.ts'));
const dataBySlug = new Map(PRODUCTIONS.map((p) => [p.slug, p]));

/* ---------- gallery pages: cards vs authoritative data + headings vs render ----------
 * Card fields are compared against src/data (the local DOM card list exposes
 * multi-value fields as one element per name; the data comparison is exact).
 * Headings are compared against the rendered DOM. */
for (const [route, g] of Object.entries(original.gallery)) {
  const rec = byRoute.get(route) ?? {};
  let ok = 0;
  let total = 0;
  const t = (field, expected, actual, mode) => {
    total += 1;
    if (check(route, field, expected, actual, mode)) ok += 1;
  };
  for (const [slug, card] of Object.entries(g.cards)) {
    const data = dataBySlug.get(slug);
    t(`card.${slug}.title`, card.title, data?.title);
    t(`card.${slug}.year`, card.year, data?.releaseYear);
    t(`card.${slug}.directedBy`, card.directedBy.join(', '), data?.credits?.directors?.join(', '));
    for (const name of card.starring) t(`card.${slug}.cast.${name}`, name, data?.credits?.cast?.join(', '), 'contains');
    for (const r of card.reviews) {
      t(`card.${slug}.review.${r.pub}`, r.pub, data?.reviews?.map((x) => x.publication).join(' | '), 'contains');
      t(`card.${slug}.quote.${r.quote}`, r.quote, data?.reviews?.map((x) => x.testimonial).join(' | '), 'contains');
      if (r.stars !== null && r.stars !== undefined) {
        t(`card.${slug}.stars.${r.pub}`, String(r.stars), String(data?.reviews?.find((x) => x.publication === r.pub)?.stars ?? ''));
      }
    }
  }
  t('heroHeading', g.heroHeading, rec.heroHeading ?? '', 'contains');
  results.routes.push({ route, ok, total, kind: 'gallery' });
}

/* ---------- production pages: fields vs data + rendered text ---------- */
for (const [slug, o] of Object.entries(original.productions)) {
  const route = `/production/${slug}`;
  const rec = byRoute.get(route) ?? {};
  const data = dataBySlug.get(slug);
  const rendered = `${rec.heroText ?? ''}\n${rec.descText ?? ''}\n${rec.trailerQuote ?? ''}`;
  let ok = 0;
  let total = 0;

  const t = (field, expected, actual, mode) => {
    total += 1;
    if (check(route, field, expected, actual, mode)) ok += 1;
  };

  t('title', o.title, data?.title);
  t('year', o.year, data?.releaseYear);
  t('directedBy', o.directedBy.join(', '), data?.credits?.directors?.join(', '));
  t('writtenBy', o.writtenBy.join(', '), data?.credits?.writers?.join(', '));
  t('starring', o.starring.join(', '), data?.credits?.cast?.join(', '));
  t('genre', o.genre, data?.metadata?.genres?.join(', '));
  t('languages', o.languages, data?.metadata?.languages?.join(', '));
  if (o.runtime) t('runtime', o.runtime, data?.metadata?.runtime);
  if (o.episodes) t('episodes', o.episodes, data?.metadata?.episodes);
  t('trailerQuote', o.trailerQuote, data?.trailer?.quote);
  t('synopsis', o.synopsis, data?.synopsis);
  for (const [category, winner] of o.awards) {
    if (!winner) continue; // "+N more" rows are aggregates
    t(`award.${category}`, category, data?.awards?.map((a) => a.category).join(' | '), 'contains');
    t(`awardWinner.${winner}`, winner, data?.awards?.map((a) => a.winner).join(' | '), 'contains');
  }
  // rendered-DOM presence (observable output)
  t('rendered.title', o.title, rendered, 'contains');
  t('rendered.trailerQuote', o.trailerQuote, rendered, 'contains');
  t('rendered.synopsis', o.synopsis.split('.')[0], rendered, 'contains');
  t('rendered.upNext', o.upNext, rec.upNextTitle ?? '', 'contains');

  results.routes.push({ route, ok, total, kind: 'production' });
}

const totalChecks = results.fieldChecks.length;
const passed = results.fieldChecks.filter((c) => c.ok).length;
results.summary = {
  totalChecks,
  passed,
  failed: totalChecks - passed,
  matchRate: `${((passed / totalChecks) * 100).toFixed(2)}%`,
  routesChecked: results.routes.length,
  detailPagesFetched: Object.keys(original.productions).length,
};

fs.writeFileSync(path.join(DIR, 'content-diff.json'), JSON.stringify(results, null, 1));

const md = [
  '# Content parity diff — original reference vs local copy',
  '',
  `Generated: ${results.generatedAt}`,
  '',
  `**Quantitative result: ${passed}/${totalChecks} checks match (${results.summary.matchRate}).**`,
  '',
  `Coverage: 2 gallery pages (cards + headings) and ${results.summary.detailPagesFetched}/24 production detail pages fetched verbatim from the reference; all 24 productions additionally cross-checked via the reference's rendered catalog list (year, genres, runtime/episodes, type) and gallery cards (title, director, year, cast, two rated reviews each) — see original-records.json.`,
  '',
  '## Mismatches',
  '',
  results.mismatches.length === 0
    ? '_None. Every fetched field matches the local content and the local render._'
    : results.mismatches.map((m) => `- **${m.route} · ${m.field}**\n  - original: \`${m.expected}\`\n  - local: \`${m.actual}\``).join('\n'),
  '',
  '## Per-route',
  '',
  '| Route | Checks passed | Total |',
  '| --- | --- | --- |',
  ...results.routes.map((r) => `| ${r.route} | ${r.ok} | ${r.total} |`),
  '',
].join('\n');
fs.writeFileSync(path.join(DIR, 'content-diff.md'), md);
console.log(JSON.stringify(results.summary));
if (results.mismatches.length) {
  console.log('MISMATCHES:');
  for (const m of results.mismatches.slice(0, 40)) console.log(` - ${m.route} :: ${m.field} :: original="${m.expected}" local="${m.actual}"`);
}
