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
const slideSelector = '[data-mobile-review-slide]';
const indexSelector = '[data-mobile-review-index]';
const starts = new Map<number, { root: HTMLElement; x: number; y: number }>();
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

function createSlide(review: MobileReview, index: number, total: number): HTMLElement {
  const slide = createElement('article', 'mobile-review__slide');
  slide.dataset.mobileReviewSlide = '';
  slide.dataset.reviewIndex = String(index);
  if (index === 0) slide.setAttribute('data-active', '');
  slide.hidden = index !== 0;
  slide.setAttribute('aria-label', `Review ${index + 1} of ${total}`);

  const publication = createElement('p', 'mobile-review__publication subheading-xs text-align-center');
  publication.textContent = review.publication;
  const quotation = createElement('p', 'mobile-review__quotation heading-xs text-align-center');
  const text = review.testimonial.trim().replace(/^[“”"'‘’]+/, '').replace(/[“”"'‘’]+$/, '');
  quotation.textContent = `“${text}”`;

  slide.append(createStars(review.rating), publication, quotation);
  return slide;
}

function formatPosition(index: number, total: number): string {
  return `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
}

function buildReviewContent(root: HTMLElement, reviews: MobileReview[]): void {
  root.replaceChildren();
  root.dataset.reviewCount = String(reviews.length);
  root.dataset.activeReviewIndex = '0';
  root.hidden = reviews.length === 0;
  if (!reviews.length) return;

  const inner = createElement('div', 'mobile-review__inner');
  const slides = createElement('div', 'mobile-review__slides');
  slides.setAttribute('aria-live', 'polite');
  slides.setAttribute('aria-atomic', 'true');
  reviews.forEach((review, index) => slides.append(createSlide(review, index, reviews.length)));

  const pagination = createElement('div', 'mobile-review__pagination');
  pagination.setAttribute('role', 'group');
  pagination.setAttribute('aria-label', 'Review pagination');
  const position = createElement('span', 'mobile-review__position');
  position.dataset.mobileReviewPosition = '';
  position.setAttribute('aria-live', 'polite');
  position.textContent = formatPosition(0, reviews.length);
  pagination.append(position);

  if (reviews.length > 1) {
    const dots = createElement('div', 'mobile-review__dots');
    dots.setAttribute('role', 'group');
    dots.setAttribute('aria-label', 'Choose a review');
    reviews.forEach((_, index) => {
      const dot = createElement('button', 'mobile-review__dot');
      dot.type = 'button';
      dot.dataset.mobileReviewIndex = String(index);
      dot.setAttribute('aria-label', `Show review ${index + 1} of ${reviews.length}`);
      if (index === 0) dot.setAttribute('aria-current', 'true');
      dots.append(dot);
    });
    pagination.append(dots);
  }

  inner.append(slides, pagination);
  root.append(inner);
}

function setActiveReview(root: HTMLElement, index: number): void {
  const slides = Array.from(root.querySelectorAll<HTMLElement>(slideSelector));
  if (!slides.length) return;
  const activeIndex = ((index % slides.length) + slides.length) % slides.length;
  root.dataset.activeReviewIndex = String(activeIndex);

  slides.forEach((slide, slideIndex) => {
    slide.hidden = slideIndex !== activeIndex;
    slide.toggleAttribute('data-active', slideIndex === activeIndex);
  });
  root.querySelectorAll<HTMLButtonElement>(indexSelector).forEach((button) => {
    if (Number(button.dataset.mobileReviewIndex) === activeIndex) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
  const position = root.querySelector<HTMLElement>('[data-mobile-review-position]');
  if (position) position.textContent = formatPosition(activeIndex, slides.length);
}

function rootForTarget(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>(rootSelector) : null;
}

/**
 * Install one delegated bridge so review updates survive Barba replacing a
 * gallery container. Input is handled only inside the review section, never
 * on the full-screen CD canvas.
 */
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
    buildReviewContent(root, reviews);
  });

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>(indexSelector);
    const root = button?.closest<HTMLElement>(rootSelector);
    const index = Number(button?.dataset.mobileReviewIndex);
    if (root && Number.isInteger(index)) setActiveReview(root, index);
  });

  document.addEventListener('pointerdown', (event) => {
    const root = rootForTarget(event.target);
    if (!root || !(event instanceof PointerEvent) || !event.isPrimary || event.button !== 0) return;
    if ((event.target as Element).closest(indexSelector)) return;
    starts.set(event.pointerId, { root, x: event.clientX, y: event.clientY });
  }, { passive: true });

  document.addEventListener('pointerup', (event) => {
    const start = starts.get(event.pointerId);
    starts.delete(event.pointerId);
    if (!start || !start.root.isConnected) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 44 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2) return;
    const activeIndex = Number(start.root.dataset.activeReviewIndex) || 0;
    setActiveReview(start.root, activeIndex + (deltaX < 0 ? 1 : -1));
  }, { passive: true });

  document.addEventListener('pointercancel', (event) => starts.delete(event.pointerId), { passive: true });
  window.addEventListener('blur', () => starts.clear());
}
