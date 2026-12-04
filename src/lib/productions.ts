/**
 * Production selectors and helpers.
 *
 *   productions.ts  ->  typed records  ->  THESE HELPERS  ->  React components
 *
 * Components never filter, search or re-derive production content themselves;
 * they call these functions so that "which cast does the gallery show", "what is
 * the route of a production" and "what is the document title" are each decided
 * in exactly one place.
 */
import { PRODUCTIONS } from '../data/productions';
import { SITE_CONFIG } from '../data/siteConfig';
import type {
  AwardItem,
  CreditGroup,
  ExternalLink,
  MetadataItem,
  PageMetaConfig,
  ProductionCategory,
  ProductionRecord,
  ProductionMetadata,
} from '../types/production';

/* ------------------------------------------------------------------ */
/* Collections                                                         */
/* ------------------------------------------------------------------ */

export function getProductionsByCategory(category: ProductionCategory): ProductionRecord[] {
  return PRODUCTIONS.filter((production) => production.category === category);
}

/** All 12 films in catalog (gallery) order. */
export const FILMS: ProductionRecord[] = getProductionsByCategory('Film');

/** All 12 television productions in catalog (gallery) order. */
export const TELEVISION: ProductionRecord[] = getProductionsByCategory('Television');

const BY_SLUG = new Map(PRODUCTIONS.map((production) => [production.slug, production]));

/** Resolve a record by its stable route slug. */
export function getProductionBySlug(slug: string): ProductionRecord | undefined {
  return BY_SLUG.get(slug);
}

/**
 * The other productions of the same category, in catalog order. This is the
 * site's "related content" relationship: the UP NEXT shelf draws from the same
 * category roster (see getCategoryRoster) and the runtime walks it in order.
 */
export function getRelatedProductions(production: ProductionRecord): ProductionRecord[] {
  return getProductionsByCategory(production.category).filter((item) => item.id !== production.id);
}

/**
 * Every production of the same category *including* the given one, in catalog
 * order. The shelf needs the current record in the list: the runtime locates it
 * by slug and picks the following (or a random) entry.
 */
export function getCategoryRoster(production: ProductionRecord): ProductionRecord[] {
  return getProductionsByCategory(production.category);
}

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

/** Canonical path of a production page, e.g. "/production/tony". */
export function productionPath(production: Pick<ProductionRecord, 'slug'>): string {
  return `${SITE_CONFIG.routes.production}/${production.slug}`;
}

/** Every production route in catalog order. */
export function productionPaths(): string[] {
  return PRODUCTIONS.map(productionPath);
}

/* ------------------------------------------------------------------ */
/* Credits                                                             */
/* ------------------------------------------------------------------ */

/**
 * Credit blocks in display order with their display labels. The three typed
 * credits always come first; any `credits.additional` blocks follow.
 */
export function getCreditGroups(production: ProductionRecord): CreditGroup[] {
  const { labels } = SITE_CONFIG;
  const groups: CreditGroup[] = [
    { label: labels.credits.directedBy, names: production.credits?.directors ?? [] },
    { label: labels.credits.writtenBy, names: production.credits?.writers ?? [] },
    { label: labels.credits.starring, names: production.credits?.cast ?? [] },
  ];
  if (production.credits?.additional) groups.push(...production.credits.additional);
  return groups.filter((group) => group.names.length > 0);
}

/** The cast list shown in the gallery panel: the first N names, in billing order. */
export function getGalleryCast(production: ProductionRecord): string[] {
  return (production.credits?.cast ?? []).slice(0, SITE_CONFIG.gallery.castLimit);
}

/* ------------------------------------------------------------------ */
/* Metadata rows                                                       */
/* ------------------------------------------------------------------ */

/** The shelf's length label: runtime for films, episode count for series. */
export function getRuntimeOrEpisodes(production: ProductionRecord): string {
  return production.metadata?.runtime ?? production.metadata?.episodes ?? '';
}

/**
 * Metadata rows in display order with their display labels — the same list the
 * production page renders and the UP NEXT shelf reads individual values from.
 * Empty values are skipped so an optional field never renders an empty row.
 */
export function getMetadataItems(production: ProductionRecord): MetadataItem[] {
  const { labels } = SITE_CONFIG;
  const meta: ProductionMetadata = production.metadata ?? {};
  const items: MetadataItem[] = [{ label: labels.metadata.year, value: production.releaseYear }];

  const push = (label: string, value: string | string[] | undefined) => {
    const text = Array.isArray(value) ? value.join(', ') : value;
    if (text) items.push({ label, value: text });
  };

  push(labels.metadata.genre, meta.genres);
  push(labels.metadata.languages, meta.languages);
  push(labels.metadata.runtime, meta.runtime);
  push(labels.metadata.episodes, meta.episodes);
  if (meta.additional) items.push(...meta.additional);
  return items;
}

/** Genre list as displayed text ("Comedy, Drama"). */
export function getGenreLabel(production: ProductionRecord): string {
  return production.metadata?.genres?.join(', ') ?? '';
}

/* ------------------------------------------------------------------ */
/* Reviews, awards, links                                              */
/* ------------------------------------------------------------------ */

/** Stars as the gallery data list prints them: whole numbers plain, halves with one decimal. */
export function formatReviewStars(stars: number): string {
  return Number.isInteger(stars) ? String(stars) : stars.toFixed(1);
}

/**
 * Awards padded to the fixed 6-pair + 1-summary slot layout of the production
 * page, so the section keeps its shape whether a record has 0 or 7 awards.
 * `null` marks an empty slot.
 */
export function getAwardSlots(production: ProductionRecord): Array<AwardItem | null> {
  const slotCount = Math.max(7, (production.awards?.length ?? 0));
  return Array.from({ length: slotCount }, (_, idx) => production.awards?.[idx] ?? null);
}

/** External calls to action in display order (streaming, purchase, then any additional). */
export function getProductionLinks(production: ProductionRecord): ExternalLink[] {
  const { labels } = SITE_CONFIG;
  const links: ExternalLink[] = [];
  if (production.links?.streaming) {
    links.push({ label: labels.links.streaming, url: production.links?.streaming });
  }
  if (production.links?.purchase) {
    links.push({ label: labels.links.purchase, url: production.links?.purchase });
  }
  if (production.links?.additional) links.push(...production.links?.additional);
  return links;
}

/**
 * The value handed to the runtime as `data-trailer-src`: a project-owned video
 * path wins, otherwise the YouTube id. `null` when no trailer exists — callers
 * must then not offer a trailer control.
 */
export function getTrailerSource(production: ProductionRecord): string | null {
  return production.trailer?.localVideo || production.trailer?.youtubeId || null;
}

export function hasTrailer(production: ProductionRecord): boolean {
  return getTrailerSource(production) !== null;
}

/* ------------------------------------------------------------------ */
/* Page metadata                                                       */
/* ------------------------------------------------------------------ */

/** Document title of a production page: "<brand> — <title>". */
export function buildProductionTitle(production: ProductionRecord): string {
  return `${SITE_CONFIG.brandName} — ${production.title}`;
}

/**
 * Search / share metadata for a production page. The title is derived from the
 * record so it can never drift from the displayed title; the description is the
 * hand-written `metaDescription`; the share image is the trailer poster.
 */
export function buildProductionPageMeta(production: ProductionRecord): PageMetaConfig {
  return {
    title: buildProductionTitle(production),
    description: production.metaDescription ?? production.synopsis,
    ogImage: production.artwork.trailerPoster?.src ?? production.artwork.disc.src,
  };
}
