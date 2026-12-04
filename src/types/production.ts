/**
 * Production content model — the single authoritative shape of a film or
 * television record in `src/data/productions.ts`.
 *
 * Design rules (see docs/CONTENT_ARCHITECTURE.md):
 *   - Every value the website displays for a production lives here exactly once.
 *     Nothing in this shape is derivable from another field of the same record
 *     (routes, page titles, gallery cast and metadata rows are derived by the
 *     helpers in `src/lib/productions.ts`).
 *   - Repeated values are arrays, never comma-joined strings.
 *   - Optional fields are optional because the reference source does not always
 *     provide them — never leave a *required* field empty to "pass".
 */

export type ProductionCategory = string;

/** A press review shown in the gallery testimonial slots (order = array order). */
export interface ReviewItem {
  /** Publication the quote is taken from, e.g. "The New Yorker". */
  publication: string;
  /** The original review quotation, verbatim. */
  testimonial: string;
  /** Star rating, 0–5 in half-star steps. */
  stars: number;
  /** Review author, when the source attributes one. Not present in the reference content. */
  author?: string;
}

/**
 * One award line on the production page.
 *
 * The reference site renders these as a pair: what was won, then the awarding
 * body. A trailing summary such as `{ category: '+39 more', winner: '' }` is
 * rendered as a single line (no body).
 */
export interface AwardItem {
  /** What was won, e.g. "BEST ACTOR" — uppercase exactly as displayed. */
  category: string;
  /** Awarding body, e.g. "GOLDEN GLOBES". Empty only for the "+N more" summary line. */
  winner: string;
}

/** A labelled block of names. Used for any credit beyond the three typed ones. */
export interface CreditGroup {
  label: string;
  names: string[];
}

/** A labelled metadata row, e.g. `{ label: 'RUNTIME', value: '1:50:00' }`. */
export interface MetadataItem {
  label: string;
  value: string;
}

/** A project-owned image: a path under `public/` plus its alternative text. */
export interface ImageAsset {
  /** Absolute web path served from public/, e.g. "/media/<films|tv>/<slug>/disc.webp". */
  src: string;
  /** Alternative text. Required; may be "" only for purely decorative images. */
  alt: string;
}

/** An external call to action, e.g. a shop or a custom destination. */
export interface ExternalLink {
  /** Button text, uppercase exactly as displayed. */
  label: string;
  /** Absolute https:// URL. */
  url: string;
}

export interface ProductionCredits {
  directors?: string[];
  writers?: string[];
  /** Full cast, in billing order. The gallery shows the first `SITE_CONFIG.gallery.castLimit`. */
  cast?: string[];
  /** Any further credit blocks displayed after the three above, in order. */
  additional?: CreditGroup[];
}

export interface ProductionMetadata {
  /** Genres in display order, e.g. ["Science Fiction", "Psychological Horror"]. */
  genres?: string[];
  /** Languages in display order. */
  languages?: string[];
  /** Film runtime as H:MM:SS, e.g. "1:50:00". Films only. */
  runtime?: string;
  /** Episode count, e.g. "26". Television only. */
  episodes?: string;
  /** Any further metadata rows displayed after the typed ones, in order. */
  additional?: MetadataItem[];
}

export interface ProductionArtwork {
  /** Disc face used by the Three.js gallery and the random-production shelf. */
  disc: ImageAsset;
  /** Landscape still behind the "WATCH TRAILER" control; also the Open Graph image. */
  trailerPoster?: ImageAsset;
  /** Decorative vector graphic on the production page (alt "" — decorative). */
  vector?: ImageAsset;
}

export interface ProductionTrailer {
  /** 11-character YouTube video id, e.g. "0HjdiohVOik". Omit when no trailer exists. */
  youtubeId?: string;
  /** Optional project-owned video path, e.g. "/media/<films|tv>/<slug>/trailer.mp4". Preferred over YouTube when set. */
  localVideo?: string;
  /** Pull-quote displayed next to the trailer control. */
  quote?: string;
}

export interface ProductionLinks {
  /** Streaming destination (label from SITE_CONFIG.links.streamingLabel). */
  streaming?: string;
  /** Blu-ray / purchase destination (label from SITE_CONFIG.links.purchaseLabel). */
  purchase?: string;
  /** Any further call to action with its own label, displayed after the two above. */
  additional?: ExternalLink[];
}

export interface ProductionRecord {
  /** Stable record identity used for lookups and React keys. Equals the slug by convention. */
  id: string;
  /** Stable URL segment: `/production/<slug>`. Change only together with a redirect. */
  slug: string;
  /** Display title. Editing it never changes the route. */
  title: string;
  category: ProductionCategory;
  /** Release year, or a run range for series: "2026", "2019–2026", "2024–". */
  releaseYear: string;
  /** Synopsis paragraph on the production page. */
  synopsis: string;
  /** Search-engine description for the production route (hand-written, not the synopsis). */
  metaDescription?: string;
  credits?: ProductionCredits;
  metadata?: ProductionMetadata;
  reviews?: ReviewItem[];
  awards?: AwardItem[];
  artwork: ProductionArtwork;
  trailer?: ProductionTrailer;
  links?: ProductionLinks;
}

export interface PageMetaConfig {
  title: string;
  description: string;
  ogImage: string;
}
