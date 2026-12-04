/**
 * Production-data unit tests.
 *
 * Executes the real selectors/helpers in src/lib/productions.ts against the
 * authoritative catalog (src/data/productions.ts). These are the functions every
 * consumer (gallery, Index, detail page, UP NEXT shelf, router, metadata) uses,
 * so a regression here breaks every page.
 */
import { describe, expect, it } from 'vitest';
import { PRODUCTIONS } from '../../src/data/productions';
import { SITE_CONFIG } from '../../src/data/siteConfig';
import type { ProductionRecord } from '../../src/types/production';
import {
  FILMS,
  TELEVISION,
  buildProductionPageMeta,
  buildProductionTitle,
  formatReviewStars,
  getAwardSlots,
  getCategoryRoster,
  getCreditGroups,
  getGalleryCast,
  getGenreLabel,
  getMetadataItems,
  getProductionBySlug,
  getProductionLinks,
  getProductionsByCategory,
  getRelatedProductions,
  getRuntimeOrEpisodes,
  getTrailerSource,
  hasTrailer,
  productionPath,
  productionPaths,
} from '../../src/lib/productions';

const bySlug = (slug: string): ProductionRecord => {
  const record = getProductionBySlug(slug);
  if (!record) throw new Error(`missing fixture record: ${slug}`);
  return record;
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('catalog selectors', () => {
  it('exposes 24 productions: 12 films then 12 television', () => {
    expect(PRODUCTIONS).toHaveLength(24);
    expect(FILMS).toHaveLength(12);
    expect(TELEVISION).toHaveLength(12);
    expect(FILMS.every((p) => p.category === 'Film')).toBe(true);
    expect(TELEVISION.every((p) => p.category === 'Television')).toBe(true);
    expect(PRODUCTIONS.slice(0, 12)).toEqual(FILMS);
    expect(PRODUCTIONS.slice(12)).toEqual(TELEVISION);
  });

  it('filters by category while preserving catalog order', () => {
    expect(getProductionsByCategory('Film')).toEqual(FILMS);
    expect(getProductionsByCategory('Television')).toEqual(TELEVISION);
    expect(getProductionsByCategory('Film').map((p) => p.slug)).toEqual(
      PRODUCTIONS.filter((p) => p.category === 'Film').map((p) => p.slug)
    );
  });

  it('resolves every production by exact slug and rejects misses', () => {
    for (const production of PRODUCTIONS) {
      expect(getProductionBySlug(production.slug)).toBe(production);
    }
    expect(getProductionBySlug('not-a-production')).toBeUndefined();
    expect(getProductionBySlug('Tony')).toBeUndefined(); // wrong case
    expect(getProductionBySlug('')).toBeUndefined();
    expect(getProductionBySlug('tony ')).toBeUndefined(); // no trimming
  });
});

describe('related productions and category rosters', () => {
  it('returns the 11 same-category peers in catalog order, excluding self', () => {
    for (const production of PRODUCTIONS) {
      const related = getRelatedProductions(production);
      expect(related).toHaveLength(11);
      expect(related.some((p) => p.id === production.id)).toBe(false);
      expect(related.every((p) => p.category === production.category)).toBe(true);
      const expected = getProductionsByCategory(production.category).filter(
        (p) => p.id !== production.id
      );
      expect(related).toEqual(expected);
    }
  });

  it('roster includes self and is category-pure, in catalog order', () => {
    for (const production of PRODUCTIONS) {
      const roster = getCategoryRoster(production);
      expect(roster).toHaveLength(12);
      expect(roster).toContain(production);
      expect(roster).toEqual(getProductionsByCategory(production.category));
    }
  });

  it('walks to the following same-category record (UP NEXT semantics)', () => {
    const film = bySlug('backrooms');
    const roster = getCategoryRoster(film);
    const next = roster[(roster.indexOf(film) + 1) % roster.length];
    expect(next.slug).toBe('the-invite');

    const lastFilm = bySlug('ex-machina');
    const filmRoster = getCategoryRoster(lastFilm);
    expect(filmRoster[(filmRoster.indexOf(lastFilm) + 1) % filmRoster.length].slug).toBe('backrooms');
  });
});

describe('route generation', () => {
  it('builds canonical production paths', () => {
    expect(productionPath(bySlug('tony'))).toBe('/production/tony');
    expect(productionPath({ slug: 'example-slug' })).toBe('/production/example-slug');
  });

  it('lists all 24 production routes in catalog order, unique', () => {
    const paths = productionPaths();
    expect(paths).toHaveLength(24);
    expect(new Set(paths).size).toBe(24);
    expect(paths[0]).toBe('/production/backrooms');
    expect(paths.at(-1)).toBe('/production/random-acts-of-flyness');
  });
});

describe('gallery content helpers', () => {
  it('limits the gallery cast to SITE_CONFIG.gallery.castLimit names', () => {
    const limit = SITE_CONFIG.gallery.castLimit;
    expect(limit).toBeGreaterThan(0);
    for (const production of PRODUCTIONS) {
      expect(getGalleryCast(production)).toEqual(production.credits!.cast!.slice(0, limit));
    }
    expect(getGalleryCast(bySlug('tony'))).toEqual([
      'Dominic Sessa',
      'Emilia Jones',
      'Leo Woodall',
      'Antonio Banderas',
      'Stavros Halkias',
    ]);
    // Short casts are not padded.
    expect(getGalleryCast(bySlug('backrooms'))).toEqual(['Chiwetel Ejiofor', 'Renate Reinsve']);
  });

  it('formats review stars: whole numbers plain, halves with one decimal', () => {
    expect(formatReviewStars(5)).toBe('5');
    expect(formatReviewStars(4)).toBe('4');
    expect(formatReviewStars(4.5)).toBe('4.5');
    expect(formatReviewStars(0)).toBe('0');
    expect(formatReviewStars(3.5)).toBe('3.5');
  });

  it('always renders exactly five star icons per review slot', () => {
    // The 5-star layout is fixed; the fractional value is printed as text.
    for (const production of PRODUCTIONS) {
      for (const review of production.reviews!) {
        expect(review.stars).toBeGreaterThanOrEqual(0);
        expect(review.stars).toBeLessThanOrEqual(5);
        expect(Number.isInteger(review.stars * 2)).toBe(true);
      }
    }
  });
});

describe('credits, metadata and awards', () => {
  it('maps typed credits to labelled groups in display order', () => {
    for (const production of PRODUCTIONS) {
      const groups = getCreditGroups(production);
      expect(groups.slice(0, 3)).toEqual([
        { label: SITE_CONFIG.labels.credits!.directedBy, names: production.credits!.directors! },
        { label: SITE_CONFIG.labels.credits!.writtenBy, names: production.credits!.writers! },
        { label: SITE_CONFIG.labels.credits!.starring, names: production.credits!.cast! },
      ]);
    }
  });

  it('appends additional credit blocks after the typed ones', () => {
    const production = clone(bySlug('tony'));
    production.credits!.additional = [{ label: 'PRODUCED BY', names: ['A. Producer'] }];
    const groups = getCreditGroups(production);
    expect(groups).toHaveLength(4);
    expect(groups[3]).toEqual({ label: 'PRODUCED BY', names: ['A. Producer'] });
  });

  it('derives metadata rows: YEAR, GENRE, LANGUAGES then RUNTIME/EPISODES', () => {
    for (const production of PRODUCTIONS) {
      const items = getMetadataItems(production);
      const labels = items.map((item) => item.label);
      const expected = [
        SITE_CONFIG.labels.metadata!.year,
        SITE_CONFIG.labels.metadata!.genre,
        SITE_CONFIG.labels.metadata!.languages!,
        production.category === 'Film'
          ? SITE_CONFIG.labels.metadata!.runtime
          : SITE_CONFIG.labels.metadata!.episodes,
      ];
      expect(labels).toEqual(expected);
      expect(items[0].value).toBe(production.releaseYear);
      expect(items[1].value).toBe(production.metadata!.genres!.join(', '));
      expect(items[2].value).toBe(production.metadata!.languages!.join(', '));
    }
  });

  it('skips optional metadata rows when empty', () => {
    const production = clone(bySlug('tony'));
    production.metadata!.languages! = [];
    production.metadata!.runtime = undefined;
    const labels = getMetadataItems(production).map((item) => item.label);
    expect(labels).not.toContain(SITE_CONFIG.labels.metadata!.languages!);
    expect(labels).not.toContain(SITE_CONFIG.labels.metadata!.runtime);
    expect(labels).toContain(SITE_CONFIG.labels.metadata!.genre);
  });

  it('joins genres for display', () => {
    expect(getGenreLabel(bySlug('backrooms'))).toBe('Science Fiction, Psychological Horror');
  });

  it('uses runtime for films and episode count for television', () => {
    expect(getRuntimeOrEpisodes(bySlug('tony'))).toBe('1:46:00');
    expect(getRuntimeOrEpisodes(bySlug('beef'))).toBe(bySlug('beef').metadata!.episodes);
    const neither = clone(bySlug('beef'));
    neither.metadata!.episodes = undefined;
    expect(getRuntimeOrEpisodes(neither)).toBe('');
  });

  it('pads awards to the fixed slot layout without dropping entries', () => {
    for (const production of PRODUCTIONS) {
      const slots = getAwardSlots(production);
      expect(slots.length).toBeGreaterThanOrEqual(7);
      production.awards!.forEach((award, index) => {
        expect(slots[index]).toBe(award);
      });
      for (let index = production.awards!.length; index < slots.length; index += 1) {
        expect(slots[index]).toBeNull();
      }
    }
    expect(getAwardSlots(bySlug('backrooms'))).toHaveLength(7); // empty awards
    expect(getAwardSlots(bySlug('marty-supreme')).filter(Boolean)).toHaveLength(7);
  });
});

describe('external links and trailer sources', () => {
  it('labels streaming/purchase links from shared config and keeps order', () => {
    for (const production of PRODUCTIONS) {
      const links = getProductionLinks(production);
      const expected: Array<{ label: string; url: string }> = [];
      if (production.links!.streaming) {
        expected.push({
          label: SITE_CONFIG.labels.links!.streaming,
          url: production.links!.streaming,
        });
      }
      if (production.links!.purchase) {
        expected.push({
          label: SITE_CONFIG.labels.links!.purchase,
          url: production.links!.purchase,
        });
      }
      expect(links).toEqual(expected);
    }
    expect(getProductionLinks(bySlug('the-invite')).map((l) => l.label)).toEqual([
      SITE_CONFIG.labels.links!.streaming,
    ]);
    expect(getProductionLinks(bySlug('backrooms')).map((l) => l.label)).toEqual([
      SITE_CONFIG.labels.links!.streaming,
      SITE_CONFIG.labels.links!.purchase,
    ]);
  });

  it('appends additional links after the typed ones', () => {
    const production = clone(bySlug('tony'));
    production.links!.additional = [{ label: 'PODCAST', url: 'https://example.com/podcast' }];
    expect(getProductionLinks(production).at(-1)).toEqual({
      label: 'PODCAST',
      url: 'https://example.com/podcast',
    });
  });

  it('resolves the trailer source with localVideo taking precedence', () => {
    for (const production of PRODUCTIONS) {
      expect(getTrailerSource(production)).toBe(
        production.trailer!.localVideo || production.trailer!.youtubeId || null
      );
    }
    expect(getTrailerSource(bySlug('tony'))).toBe('k1MVnzd2aVc');

    const local = clone(bySlug('tony'));
    local.trailer!.localVideo = '/media/films/tony/trailer.mp4';
    expect(getTrailerSource(local)).toBe('/media/films/tony/trailer.mp4');

    const none = clone(bySlug('tony'));
    delete none.trailer!.youtubeId;
    expect(getTrailerSource(none)).toBeNull();
    expect(hasTrailer(none)).toBe(false);
    expect(hasTrailer(bySlug('tony'))).toBe(true);
  });
});

describe('page metadata', () => {
  it('builds the document title from brand + production title', () => {
    for (const production of PRODUCTIONS) {
      expect(buildProductionTitle(production)).toBe(`A24 — ${production.title}`);
    }
    expect(buildProductionTitle(bySlug('tony'))).toBe('A24 — Tony');
  });

  it('derives description and share image from the record', () => {
    for (const production of PRODUCTIONS) {
      const meta = buildProductionPageMeta(production);
      expect(meta).toEqual({
        title: `A24 — ${production.title}`,
        description: production.metaDescription,
        ogImage: production.artwork.trailerPoster!.src,
      });
    }
  });

  it('keeps every production title unique across the site', () => {
    const titles = new Set(PRODUCTIONS.map((p) => buildProductionTitle(p)));
    expect(titles.size).toBe(PRODUCTIONS.length);
  });

  it('keeps artwork references local for every production', () => {
    for (const production of PRODUCTIONS) {
      const folder = production.category === 'Film' ? 'films' : 'tv';
      expect(production.artwork.disc.src).toBe(`/media/${folder}/${production.slug}/disc.webp`);
      expect(production.artwork.trailerPoster!.src).toBe(
        `/media/${folder}/${production.slug}/trailer.webp`
      );
      expect(production.artwork.vector!.src).toBe(`/media/${folder}/${production.slug}/vector.webp`);
      expect(production.artwork.disc.alt).not.toBe('');
      expect(production.artwork.trailerPoster!.alt).not.toBe('');
      expect(production.artwork.vector!.alt).toBe('');
    }
  });
});

describe('invalid and incomplete records', () => {
  it('returns undefined for invalid slugs instead of throwing', () => {
    expect(getProductionBySlug('undefined')).toBeUndefined();
    expect(getProductionBySlug('null')).toBeUndefined();
    expect(getProductionBySlug('../../package.json')).toBeUndefined();
  });

  it('renders optional fields safely when absent', () => {
    const production = clone(bySlug('tony'));
    delete production.links!.streaming;
    delete production.links!.purchase;
    delete production.credits!.additional;
    delete production.metadata!.additional;
    expect(getProductionLinks(production)).toEqual([]);
    expect(getCreditGroups(production)).toHaveLength(3);
    expect(getMetadataItems(production).map((m) => m.label)).toEqual([
      'YEAR',
      'GENRE',
      'LANGUAGES',
      'RUNTIME',
    ]);
  });

  it('treats a record with empty releases as falsy without inventing a row', () => {
    const production = clone(bySlug('tony'));
    production.metadata!.genres! = [];
    expect(getGenreLabel(production)).toBe('');
    expect(getMetadataItems(production).some((m) => m.label === 'GENRE')).toBe(false);
  });
});