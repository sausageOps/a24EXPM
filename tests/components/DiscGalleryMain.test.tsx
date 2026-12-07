/**
 * DiscGalleryMain component tests.
 *
 * Renders the real gallery component (the same markup the Three.js runtime
 * consumes) against authoritative production data. The runtime itself is a
 * browser/WebGL concern covered by the Playwright suite; here we verify the
 * React-owned markup contract: lead record, credits, metadata, reviews, the
 * hidden film-data list and navigation destinations.
 */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DiscGalleryMain } from '../../src/components/DiscGalleryMain';
import { FILMS, TELEVISION, getGalleryCast, productionPath } from '../../src/lib/productions';
import { SITE_CONFIG } from '../../src/data/siteConfig';

const lead = FILMS[0];
const tvLead = TELEVISION[0];

describe('DiscGalleryMain — films', () => {
  it('renders the films namespace, gallery mounts and sr-only heading', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={FILMS} />);
    const main = container.querySelector('main[data-barba-namespace="films"]');
    expect(main).not.toBeNull();
    expect(main).toHaveAttribute('data-barba', 'container');
    expect(container.querySelector('[data-disc-gallery]')).toHaveAttribute('data-disc-infinite', 'true');
    expect(container.querySelector('[data-disc-canvas]')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      SITE_CONFIG.categories[0].heading
    );
  });

  it('does not render the removed upper-left production-details feature', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={FILMS} />);
    expect(container.querySelector('.experience_info')).toBeNull();
    expect(container.querySelector('.info-content')).toBeNull();
    expect(container.querySelector('[data-film-target="title"]')).toBeNull();
    expect(container.querySelector('[data-film-target="primary-credit"]')).toBeNull();
    expect(container.querySelector('[data-film-target="year"]')).toBeNull();
    expect(container.querySelector('[data-film-target="starring"]')).toBeNull();
    expect(container.querySelector('[data-optional-gallery-field]')).toBeNull();
  });

  it('lists the lead cast up to the configured limit', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={FILMS} />);
    const starring = container.querySelector('[data-film-item]');
    const expected = getGalleryCast(lead);
    for (const actor of expected) {
      expect(starring).toHaveTextContent(actor);
    }
    expect(expected.length).toBeLessThanOrEqual(SITE_CONFIG.gallery.castLimit);
  });

  it('renders the lead reviews in both testimonial slots', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={FILMS} />);
    const slots = container.querySelectorAll('[data-review-target-item]');
    expect(slots).toHaveLength(2);
    lead.reviews!.slice(0, 2).forEach((review, index) => {
      const slot = slots[index] as HTMLElement;
      expect(within(slot).getByText(review.publication)).toBeInTheDocument();
      expect(within(slot).getByText(review.testimonial)).toBeInTheDocument();
      expect(slot.querySelectorAll('svg.star')).toHaveLength(5);
    });
  });

  it('renders one hidden data item per film with every runtime field', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={FILMS} />);
    const items = container.querySelectorAll('[data-film-item]');
    expect(items).toHaveLength(12);

    FILMS.forEach((film, index) => {
      const item = items[index] as HTMLElement;
      expect(item.querySelector('[data-film-field="title"]')).toHaveTextContent(film.title);
      expect(item.querySelector('[data-film-field="year"]')).toHaveTextContent(film.releaseYear);
      expect(item.querySelector('[data-film-field="disc-art-url"]')).toHaveTextContent(
        film.artwork.disc.src
      );
      expect(item.querySelector('[data-film-field="disc-art-alt"]')).toHaveTextContent(
        film.artwork.disc.alt
      );
      expect(item.querySelector('[data-film-field="detail-url"]')).toHaveAttribute(
        'href',
        productionPath(film)
      );
      const directors = Array.from(item.querySelectorAll('[data-film-field="directors"]')).map(
        (el) => el.textContent
      );
      expect(directors).toEqual(film.credits!.directors!);
      const cast = Array.from(item.querySelectorAll('[data-film-field="starring"]')).map(
        (el) => el.textContent
      );
      expect(cast).toEqual(getGalleryCast(film));
      const stars = Array.from(item.querySelectorAll('[data-film-field="review-stars"]')).map(
        (el) => el.textContent
      );
      expect(stars).toEqual(
        film.reviews!.map((review) =>
          Number.isInteger(review.stars) ? String(review.stars) : review.stars.toFixed(1)
        )
      );
    });
  });

  it('does not leak television records into the films gallery', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={FILMS} />);
    const titles = Array.from(container.querySelectorAll('[data-film-field="title"]')).map(
      (el) => el.textContent
    );
    for (const show of TELEVISION) {
      expect(titles).not.toContain(show.title);
    }
  });
});

describe('DiscGalleryMain — television', () => {
  it('uses the television heading and television records', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[1].heading} namespace="television" items={TELEVISION} />);
    expect(container.querySelector('main')).toHaveAttribute(
      'data-barba-namespace',
      'television'
    );
    expect(container.querySelector('[data-disc-gallery]')).toHaveAttribute('data-disc-infinite', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      SITE_CONFIG.categories[1].heading
    );
    expect(container.querySelector('.experience_info')).toBeNull();
    expect(container.querySelector('[data-film-target="title"]')).toBeNull();
    const records = Array.from(container.querySelectorAll('[data-film-field="title"]')).map((el) => el.textContent);
    expect(records).toEqual(TELEVISION.map((show) => show.title));
    expect(new Set(records).size).toBe(TELEVISION.length);
    expect(container.querySelectorAll('[data-film-item]')).toHaveLength(12);
    expect(container.querySelector('[data-film-item] [data-film-field="year"]')).toHaveTextContent(
      tvLead.releaseYear
    );
  });
});

describe('DiscGalleryMain — edge cases', () => {
  it('renders the empty state without crashing when there are no items', () => {
    const { container } = render(<DiscGalleryMain heading={SITE_CONFIG.categories[0].heading} namespace="films" items={[]} />);
    expect(container.querySelector('[data-disc-gallery]')).not.toBeNull();
    expect(container.querySelectorAll('[data-film-item]')).toHaveLength(0);
    expect(container.querySelector('.experience_info')).toBeNull();
    expect(container.querySelector('[data-film-target="title"]')).toBeNull();
  });
});