/**
 * ProductionMain component tests.
 *
 * Renders the real production detail component for every record in the
 * authoritative catalog, plus cloned records with optional content removed or
 * added, and asserts the React-owned markup the runtime and the reader rely on.
 */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductionMain } from '../../src/components/ProductionMain';
import { PRODUCTIONS } from '../../src/data/productions';
import { SITE_CONFIG } from '../../src/data/siteConfig';
import {
  FILMS,
  TELEVISION,
  getCategoryRoster,
  getProductionBySlug,
} from '../../src/lib/productions';
import type { ProductionRecord } from '../../src/types/production';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const record = (slug: string): ProductionRecord => {
  const found = getProductionBySlug(slug);
  if (!found) throw new Error(`fixture record missing: ${slug}`);
  return found;
};
const labels = SITE_CONFIG.labels;

/** Text of every element matching a selector, in document order. */
const texts = (root: ParentNode, selector: string): string[] =>
  Array.from(root.querySelectorAll(selector)).map((el) => (el.textContent ?? '').trim());

describe.each(PRODUCTIONS.map((p) => [p.slug, p] as const))('ProductionMain — %s', (_slug, p) => {
  it('renders title, synopsis, trailer quote and both artwork images', () => {
    const { container } = render(<ProductionMain production={p} />);
    const main = container.querySelector('main');
    expect(main).toHaveAttribute('data-barba-namespace', 'production');
    expect(main).toHaveAttribute('data-barba', 'container');

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(p.title);

    expect(container.querySelector('.description__synopsis p')?.textContent).toBe(p.synopsis);
    expect(container.querySelector('[data-trailer-quote-text]')?.textContent).toBe(
      p.trailer!.quote
    );

    const poster = container.querySelector('section.trailer img');
    expect(poster).toHaveAttribute('src', p.artwork.trailerPoster!.src);
    expect(poster).toHaveAttribute('alt', p.artwork.trailerPoster!.alt);
    const vector = container.querySelector('.description__vector img');
    expect(vector).toHaveAttribute('src', p.artwork.vector!.src);
    expect(vector).toHaveAttribute('alt', p.artwork.vector!.alt);
  });

  it('renders every credit and metadata value in display order', () => {
    const { container } = render(<ProductionMain production={p} />);
    const credits = container.querySelector('.production__credits') as HTMLElement;
    expect(texts(credits, ':scope > p')).toEqual([
      labels.credits!.directedBy,
      labels.credits!.writtenBy,
      labels.credits!.starring,
    ]);
    const lists = credits.querySelectorAll('.credits-item__list');
    expect(texts(lists[0], '[role="listitem"]')).toEqual(p.credits!.directors!);
    expect(texts(lists[1], '[role="listitem"]')).toEqual(p.credits!.writers!);
    expect(texts(lists[2], '[role="listitem"]')).toEqual(p.credits!.cast!);

    const rows = Array.from(container.querySelectorAll('.production-metadata__item')).map((row) =>
      texts(row, 'p')
    );
    const expected: string[][] = [
      [labels.metadata!.year, p.releaseYear],
      [labels.metadata!.genre, p.metadata!.genres!.join(', ')],
      [labels.metadata!.languages!, p.metadata!.languages!.join(', ')],
    ];
    if (p.metadata!.runtime) expected.push([labels.metadata!.runtime, p.metadata!.runtime]);
    if (p.metadata!.episodes) expected.push([labels.metadata!.episodes, p.metadata!.episodes]);
    expect(rows).toEqual(expected);
  });

  it('wires the trailer control and external links to the record', () => {
    const { container } = render(<ProductionMain production={p} />);
    const trigger = container.querySelector('[data-trailer-src]');
    expect(trigger).toHaveAttribute('data-trailer-src', p.trailer!.youtubeId);
    expect(trigger).toHaveAttribute('data-trailer-still', p.artwork.trailerPoster!.src);
    expect(trigger).toHaveTextContent(labels.production.watchTrailer);

    const cta = Array.from(container.querySelectorAll('.production__cta a')).map((a) => ({
      label: (a.textContent ?? '').trim(),
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel'),
    }));
    const expected = [];
    if (p.links!.streaming) {
      expected.push({ label: labels.links!.streaming, href: p.links!.streaming });
    }
    if (p.links!.purchase) {
      expected.push({ label: labels.links!.purchase, href: p.links!.purchase });
    }
    expect(cta.map(({ label, href }) => ({ label, href }))).toEqual(expected);
    for (const link of cta) {
      expect(link.target).toBe('_blank');
      // External links must never hand the opener to a third-party page.
      expect(link.rel).toBe('noopener noreferrer');
    }
  });

  it('renders the UP NEXT shelf with the same-category roster only', () => {
    const { container } = render(<ProductionMain production={p} />);
    const shelf = container.querySelector('section[data-scroll-next]') as HTMLElement;
    expect(shelf).not.toHaveAttribute('data-scroll-next-random');
    expect(within(shelf).getByText(labels.production.shelfKicker)).toBeInTheDocument();
    expect(shelf.querySelector('[data-scroll-next-link]')).toHaveAttribute(
      'aria-label',
      labels.production.shelfLinkAriaLabel
    );
    // The runtime reads the category-specific kicker from the original
    // markup; without it the generated accessible name starts with ": ".
    expect(shelf).toHaveAttribute('data-scroll-next-kicker-film', 'Next film');
    expect(shelf).toHaveAttribute('data-scroll-next-kicker-television', 'Next show');
    // The visible credit lines provide the accessible name; a synthetic
    // aria-label here was the WCAG 2.5.3 mismatch.
    expect(shelf.querySelector('[data-scroll-next-credit]')).not.toHaveAttribute('aria-label');

    const roster = getCategoryRoster(p);
    expect(roster).toHaveLength(12);
    expect(texts(shelf, '[data-scroll-next-field="slug"]')).toEqual(roster.map((r) => r.slug));
    expect(texts(shelf, '[data-scroll-next-field="title"]')).toEqual(roster.map((r) => r.title));
    expect(texts(shelf, '[data-scroll-next-field="disc-art-url"]')).toEqual(
      roster.map((r) => r.artwork.disc.src)
    );
    expect(new Set(texts(shelf, '[data-scroll-next-field="type"]'))).toEqual(
      new Set([p.category])
    );
    // The runtime finds the current record in the roster by slug.
    expect(texts(shelf, '[data-scroll-next-field="slug"]')).toContain(p.slug);
  });
});

describe('ProductionMain — awards layout', () => {
  it('keeps the 6-pair + summary slot layout for a record with no awards', () => {
    const noAwards = PRODUCTIONS.find((p) => p.awards!.length === 0);
    expect(noAwards, 'catalog should contain a record without awards').toBeDefined();
    const { container } = render(<ProductionMain production={noAwards!} />);
    const paragraphs = container.querySelectorAll('.description__awards > p');
    // 7 category slots + 6 winner slots (the trailing summary slot has no winner).
    expect(paragraphs).toHaveLength(13);
    expect(texts(container, '.description__awards > p').every((t) => t === '')).toBe(true);
  });

  it('renders every award category and winner for a decorated record', () => {
    const decorated = [...PRODUCTIONS].sort((a, b) => b.awards!.length - a.awards!.length)[0];
    expect(decorated.awards!.length).toBeGreaterThan(0);
    const { container } = render(<ProductionMain production={decorated} />);
    const rendered = texts(container, '.description__awards > p');
    for (const award of decorated.awards!) {
      expect(rendered).toContain(award.category);
      if (award.winner) expect(rendered).toContain(award.winner);
    }
  });

  it('grows beyond seven slots instead of dropping extra awards', () => {
    const many = clone(record('lady-bird'));
    many.awards! = Array.from({ length: 9 }, (_, i) => ({
      category: `Test Award ${i + 1}`,
      winner: `Winner ${i + 1}`,
    }));
    const { container } = render(<ProductionMain production={many} />);
    const rendered = texts(container, '.description__awards > p');
    for (let i = 1; i <= 9; i += 1) {
      expect(rendered).toContain(`Test Award ${i}`);
      expect(rendered).toContain(`Winner ${i}`);
    }
  });
});

describe('ProductionMain — optional content', () => {
  it('omits the trailer control when a record has no trailer source', () => {
    const noTrailer = clone(record('tony'));
    delete noTrailer.trailer!.youtubeId;
    delete noTrailer.trailer!.localVideo;
    const { container } = render(<ProductionMain production={noTrailer} />);
    expect(container.querySelector('[data-trailer-src]')).toBeNull();
    expect(screen.queryByText(labels.production.watchTrailer)).toBeNull();
    // The quote and poster still render: only the control is optional.
    expect(container.querySelector('[data-trailer-quote-text]')?.textContent).toBe(
      noTrailer.trailer!.quote
    );
  });

  it('prefers a project-owned local video over the YouTube id', () => {
    const local = clone(record('tony'));
    local.trailer!.localVideo = '/media/trailers/tony.mp4';
    const { container } = render(<ProductionMain production={local} />);
    expect(container.querySelector('[data-trailer-src]')).toHaveAttribute(
      'data-trailer-src',
      '/media/trailers/tony.mp4'
    );
  });

  it('renders no call-to-action links when a record has none', () => {
    const bare = clone(record('tony'));
    bare.links! = {};
    const { container } = render(<ProductionMain production={bare} />);
    expect(container.querySelectorAll('.production__cta a')).toHaveLength(0);
    // The decorative corner marks stay, so the block keeps its layout.
    expect(container.querySelectorAll('.production__cta .plus')).toHaveLength(4);
  });

  it('appends additional credits, metadata and links after the typed ones', () => {
    const extended = clone(record('tony'));
    extended.credits!.additional = [{ label: 'MUSIC BY', names: ['Test Composer'] }];
    extended.metadata!.additional = [{ label: 'RATING', value: 'R' }];
    extended.links!.additional = [{ label: 'SOUNDTRACK', url: 'https://example.com/ost' }];
    const { container } = render(<ProductionMain production={extended} />);

    const creditLabels = texts(container, '.production__credits > p');
    expect(creditLabels[creditLabels.length - 1]).toBe('MUSIC BY');
    expect(screen.getByText('Test Composer')).toBeInTheDocument();

    const rows = Array.from(container.querySelectorAll('.production-metadata__item')).map((row) =>
      texts(row, 'p')
    );
    expect(rows[rows.length - 1]).toEqual(['RATING', 'R']);

    const cta = Array.from(container.querySelectorAll('.production__cta a'));
    expect(cta[cta.length - 1]).toHaveAttribute('href', 'https://example.com/ost');
    expect(cta[cta.length - 1]).toHaveTextContent('SOUNDTRACK');
  });

  it('shows RUNTIME for films and EPISODES for television, never both', () => {
    for (const film of FILMS) {
      const { container, unmount } = render(<ProductionMain production={film} />);
      const metaLabels = texts(container, '.production-metadata__item p:first-of-type');
      expect(metaLabels, film.slug).toContain(labels.metadata!.runtime);
      expect(metaLabels, film.slug).not.toContain(labels.metadata!.episodes);
      unmount();
    }
    for (const show of TELEVISION) {
      const { container, unmount } = render(<ProductionMain production={show} />);
      const metaLabels = texts(container, '.production-metadata__item p:first-of-type');
      expect(metaLabels, show.slug).toContain(labels.metadata!.episodes);
      expect(metaLabels, show.slug).not.toContain(labels.metadata!.runtime);
      unmount();
    }
  });
});

describe('ProductionMain — configurable credit and category kickers', () => {
  it('renders the default inline signature SVG when credit uses the reference defaults', () => {
    const { container } = render(<ProductionMain production={record('tony')} />);
    const credit = container.querySelector('[data-scroll-next-credit]');
    expect(credit).not.toBeNull();
    expect(credit).toHaveAttribute('href', SITE_CONFIG.credit!.href);
    expect(credit?.querySelector('.scroll-to__credit-logo svg path')).toHaveAttribute(
      'd',
      SITE_CONFIG.credit!.svg!.path
    );
    expect(credit?.querySelector('.scroll-to__credit-logo img')).toBeNull();
  });

  it('supports a custom local credit logo image, text-only credit, and hiding the credit', () => {
    const originalCredit = SITE_CONFIG.credit;
    try {
      SITE_CONFIG.credit = {
        enabled: true,
        href: 'https://example.com/',
        line1: 'Built by',
        line2: 'Custom Studio',
        logoSrc: '/images/webclip.png',
        logoAlt: '',
      };
      const custom = render(<ProductionMain production={record('tony')} />);
      const img = custom.container.querySelector('[data-scroll-next-credit] .scroll-to__credit-logo img');
      expect(img).toHaveAttribute('src', '/images/webclip.png');
      expect(img).toHaveAttribute('aria-hidden', 'true');
      expect(custom.container.querySelector('[data-scroll-next-credit] svg')).toBeNull();
      custom.unmount();

      SITE_CONFIG.credit = {
        enabled: true,
        href: 'https://example.com/',
        line1: 'Built by',
        line2: 'Text Only',
        svg: null,
      };
      const textOnly = render(<ProductionMain production={record('tony')} />);
      expect(textOnly.container.querySelector('[data-scroll-next-credit]')).toHaveTextContent('Text Only');
      expect(textOnly.container.querySelector('.scroll-to__credit-logo')).toBeNull();
      textOnly.unmount();

      SITE_CONFIG.credit = { ...originalCredit!, enabled: false };
      const disabled = render(<ProductionMain production={record('tony')} />);
      expect(disabled.container.querySelector('[data-scroll-next-credit]')).toBeNull();
      disabled.unmount();

      SITE_CONFIG.credit = null;
      const absent = render(<ProductionMain production={record('tony')} />);
      expect(absent.container.querySelector('[data-scroll-next-credit]')).toBeNull();
      absent.unmount();
    } finally {
      SITE_CONFIG.credit = originalCredit;
    }
  });

  it('derives shelf kicker attributes from SITE_CONFIG.categories rather than hardcoded strings', () => {
    const originalCategories = SITE_CONFIG.categories;
    try {
      SITE_CONFIG.categories = [
        { ...originalCategories[0], nextLabel: 'Next photo' },
        { ...originalCategories[1], nextLabel: undefined, label: 'Journal' },
      ];
      const { container, unmount } = render(<ProductionMain production={record('tony')} />);
      const shelf = container.querySelector('section[data-scroll-next]') as HTMLElement;
      expect(shelf).toHaveAttribute('data-scroll-next-kicker-film', 'Next photo');
      expect(shelf).toHaveAttribute('data-scroll-next-kicker-television', 'Next Journal');
      unmount();

      SITE_CONFIG.categories = [{ ...originalCategories[0], nextLabel: 'Next reel' }];
      const single = render(<ProductionMain production={record('tony')} />);
      const singleShelf = single.container.querySelector('section[data-scroll-next]') as HTMLElement;
      expect(singleShelf).toHaveAttribute('data-scroll-next-kicker-film', 'Next reel');
      expect(singleShelf).not.toHaveAttribute('data-scroll-next-kicker-television');
      single.unmount();
    } finally {
      SITE_CONFIG.categories = originalCategories;
    }
  });
});
