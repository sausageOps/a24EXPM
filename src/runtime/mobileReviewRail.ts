import { SITE_CONFIG } from '../data/siteConfig';

interface MobileReview {
  publication: string;
  testimonial: string;
  rating: number;
}

interface GalleryChangeDetail {
  film?: {
    reviews?: MobileReview[];
  };
}

const rootSelector = '[data-mobile-review-rail]';
let installed = false;

function createElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function createStars(rating: number): HTMLDivElement {
  const stars = createElement('div', 'mobile-review__stars');
  const normalized = Math.max(0, Math.min(5, Number(rating) || 0));
  stars.setAttribute('role', 'img');
  stars.setAttribute('aria-label', `${Number.isInteger(normalized) ? normalized : normalized.toFixed(1)} out of 5 stars`);

  for (let index = 0; index < 5; index += 1) {
    const remaining = normalized - index;
    const status = remaining >= 1 ? 'full' : remaining >= 0.5 ? 'half' : 'empty';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 11 10');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    icon.classList.add('mobile-review__star');
    icon.dataset.starStatus = status;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', SITE_CONFIG.svg.starPath);
    path.setAttribute('fill', 'currentColor');
    icon.append(path);
    stars.append(icon);
  }

  return stars;
}

function createReview(review: MobileReview, index: number): HTMLElement {
  const column = createElement('article', 'mobile-review__column');
  column.dataset.mobileReview = '';
  column.dataset.reviewIndex = String(index);

  const publication = createElement('p', 'mobile-review__publication subheading-xs text-align-center');
  publication.textContent = review.publication;
  const quotation = createElement('p', 'mobile-review__quotation heading-xs text-align-center');
  const text = review.testimonial.trim().replace(/^[“”"'‘’]+/, '').replace(/[“”"'‘’]+$/, '');
  quotation.textContent = `“${text}”`;

  column.append(createStars(review.rating), publication, quotation);
  return column;
}

function renderReviews(root: HTMLElement, reviews: MobileReview[]): void {
  const visibleReviews = reviews.slice(0, 2);
  root.replaceChildren();
  root.dataset.reviewCount = String(visibleReviews.length);
  root.hidden = visibleReviews.length === 0;
  if (!visibleReviews.length) return;

  const columns = createElement('div', 'mobile-review__columns');
  visibleReviews.forEach((review, index) => columns.append(createReview(review, index)));
  root.append(columns);
}

/** Keep the two mobile review columns in sync when the gallery changes production. */
export function installMobileReviewRail(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  document.addEventListener('discgallerychange', (event) => {
    const gallery = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-disc-gallery]') : null;
    const container = gallery?.closest<HTMLElement>('[data-barba="container"]') ?? document;
    const root = container.querySelector<HTMLElement>(rootSelector);
    if (!root) return;

    const detail = (event as CustomEvent<GalleryChangeDetail>).detail;
    const reviews = (Array.isArray(detail?.film?.reviews) ? detail.film.reviews : []).map((review) => ({
      publication: String(review.publication ?? ''),
      testimonial: String(review.testimonial ?? ''),
      rating: Number(review.rating) || 0,
    }));
    renderReviews(root, reviews);
  });
}
