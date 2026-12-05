import { Fragment } from 'react';
import type { ProductionRecord, ReviewItem } from '../types/production';
import { SITE_CONFIG } from '../data/siteConfig';
import { formatReviewStars, getGalleryCast, productionPath } from '../lib/productions';

interface DiscGalleryMainProps {
  namespace: 'films' | 'television';
  items: ProductionRecord[];
  heading: string;
  caption?: string;
}

function StarIcons() {
  return (
    <>
      {[0, 1, 2, 3, 4].map((idx) => (
        <svg
          key={idx}
          xmlns="http://www.w3.org/2000/svg"
          width="100%"
          viewBox="0 0 11 10"
          fill="none"
          className="star"
        >
          <path d={SITE_CONFIG.svg.starPath} fill="currentColor" />
        </svg>
      ))}
    </>
  );
}

function MobileReviewStars({ stars }: { stars: number }) {
  const rating = Math.max(0, Math.min(5, stars));
  const accessibleRating = Number.isInteger(rating) ? rating : rating.toFixed(1);
  return (
    <div className="mobile-review__stars" role="img" aria-label={`${accessibleRating} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((idx) => {
        const remaining = rating - idx;
        const status = remaining >= 1 ? 'full' : remaining >= 0.5 ? 'half' : 'empty';
        return (
          <svg
            key={idx}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 11 10"
            aria-hidden="true"
            focusable="false"
            data-star-status={status}
            className="mobile-review__star"
          >
            <path d={SITE_CONFIG.svg.starPath} fill="currentColor" />
          </svg>
        );
      })}
    </div>
  );
}

function formatReviewPosition(index: number, total: number) {
  return `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
}

function MobileReviewRail({ items }: { items: ProductionRecord[] }) {
  const reviews: ReviewItem[] = items[0]?.reviews ?? [];
  return (
    <section
      data-mobile-review-rail=""
      data-review-count={reviews.length}
      data-active-review-index="0"
      aria-label="Production reviews"
      hidden={!reviews.length}
      className="mobile-review-rail"
    >
      <div className="mobile-review__inner">
        <div className="mobile-review__slides" aria-live="polite" aria-atomic="true">
          {reviews.map((review, index) => {
            const text = review.testimonial.trim().replace(/^[“”\"'‘’]+/, '').replace(/[“”\"'‘’]+$/, '');
            return (
              <article
                key={`${review.publication}-${index}`}
                data-mobile-review-slide=""
                data-review-index={index}
                data-active={index === 0 ? '' : undefined}
                aria-label={`Review ${index + 1} of ${reviews.length}`}
                hidden={index !== 0}
                className="mobile-review__slide"
              >
                <MobileReviewStars stars={review.stars} />
                <p className="mobile-review__publication subheading-xs text-align-center">{review.publication}</p>
                <p className="mobile-review__quotation heading-xs text-align-center">“{text}”</p>
              </article>
            );
          })}
        </div>
        <div className="mobile-review__pagination" role="group" aria-label="Review pagination">
          <span data-mobile-review-position="" aria-live="polite" className="mobile-review__position">
            {formatReviewPosition(0, reviews.length)}
          </span>
          {reviews.length > 1 && (
            <div className="mobile-review__dots" role="group" aria-label="Choose a review">
              {reviews.map((review, index) => (
                <button
                  key={`${review.publication}-${index}`}
                  type="button"
                  data-mobile-review-index={index}
                  aria-label={`Show review ${index + 1} of ${reviews.length}`}
                  aria-current={index === 0 ? 'true' : undefined}
                  className="mobile-review__dot"
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function DiscGalleryMain({ namespace, items, heading, caption }: DiscGalleryMainProps) {
  const lead = items[0];
  const srTitle = heading;
  const rev0 = lead?.reviews?.[0];
  const rev1 = lead?.reviews?.[1];
  const leadCast = lead ? getGalleryCast(lead) : [];
  const { credits: creditLabels, metadata: metadataLabels } = SITE_CONFIG.labels;

  return (
    <main data-gallery-caption={caption} data-barba-namespace={namespace} data-barba="container" className="main-wrapper">
      <section
        id="section_hero"
        data-theme-change="nav:dark"
        data-disc-gallery=""
        data-disc-infinite="true"
        data-disc-touch-peek="1.05"
        data-disc-touch-active="1"
        data-disc-touch-inactive="0.8"
        data-disc-touch-lead-max-height="0.9"
        className="hero theme-base"
      >
        <div className="container">
          <div className="experience_wrap">
            <h1 className="sr-only">{srTitle}</h1>
            <div className="experience_info">
              <p
                space-top=""
                space-bottom=""
                data-film-target="title"
                data-balance-lines=""
                data-reserve-lines=""
                data-reveal=""
                className="custom-element heading-s"
              >
                {lead?.title}
              </p>
              <div className="info-content">
                <div className="info-content_panel" data-optional-gallery-field="primary-credit" hidden={!lead?.credits?.directors?.length}>
                  <div className="divider-horizontal top"></div>
                  <div className="info-content_label-wrap">
                    <p
                      space-top=""
                      space-bottom=""
                      data-film-target=""
                      data-balance-lines=""
                      data-reserve-lines=""
                      data-reveal=""
                      className="custom-element subheading-xs"
                    >
                      {creditLabels.directedBy}
                    </p>
                  </div>
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="primary-credit"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element paragraph-m text-align-right"
                  >
                    {lead?.credits?.directors?.join(', ')}
                  </p>
                </div>
                <div className="info-content_panel">
                  <div className="divider-horizontal top"></div>
                  <div className="info-content_label-wrap">
                    <p
                      space-top=""
                      space-bottom=""
                      data-film-target=""
                      data-balance-lines=""
                      data-reserve-lines=""
                      data-reveal=""
                      className="custom-element subheading-xs"
                    >
                      {metadataLabels.year}
                    </p>
                  </div>
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="year"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element paragraph-m text-align-right"
                  >
                    {lead?.releaseYear}
                  </p>
                </div>
                <div className="info-content_panel" data-optional-gallery-field="starring" hidden={!leadCast.length}>
                  <div className="divider-horizontal top"></div>
                  <div className="info-content_label-wrap">
                    <p
                      space-top="x"
                      space-bottom=""
                      data-film-target=""
                      data-balance-lines=""
                      data-reserve-lines=""
                      data-reveal=""
                      className="custom-element subheading-xs"
                    >
                      {creditLabels.starring}
                    </p>
                  </div>
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="starring"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element paragraph-m text-align-right"
                  >
                    {leadCast.map((actor, idx) => (
                      <Fragment key={actor}>
                        {idx > 0 && <br />}
                        {actor}
                      </Fragment>
                    ))}
                  </p>
                </div>
              </div>
            </div>
            <div className="testimonial_wrap">
              <div data-review-target-item="" data-review-status={rev0 ? undefined : 'empty'} className="testimonial">
                <div data-film-target="review-stars" className="testimonial__stars">
                  <StarIcons />
                </div>
                <div className="testimonial__text">
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="review-publication"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element subheading-xs text-align-center"
                  >
                    {rev0?.publication}
                  </p>
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="review-testimonial"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element heading-xs text-align-center"
                  >
                    {rev0?.testimonial}
                  </p>
                </div>
              </div>
              <div data-review-target-item="" data-review-status={rev1 ? undefined : 'empty'} className="testimonial">
                <div data-film-target="review-stars" className="testimonial__stars">
                  <StarIcons />
                </div>
                <div className="testimonial__text">
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="review-publication"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element subheading-xs text-align-center"
                  >
                    {rev1?.publication}
                  </p>
                  <p
                    space-top=""
                    space-bottom=""
                    data-film-target="review-testimonial"
                    data-balance-lines=""
                    data-reserve-lines=""
                    data-reveal=""
                    className="custom-element heading-xs text-align-center"
                  >
                    {rev1?.testimonial}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div data-disc-canvas="" className="experience-canvas"></div>
        <div data-film-list="" className="film-data w-dyn-list">
          <div role="list" className="w-dyn-items">
            {items.map((item) => (
              <div key={item.id} data-film-item="" role="listitem" className="collection-item w-dyn-item">
                <p data-film-field="title" className="paragraph-xxs">
                  {item.title}
                </p>
                <div className="w-dyn-list">
                  <div role="list" className="w-dyn-items">
                    {(item.credits?.directors ?? []).map((dir) => (
                      <div key={dir} role="listitem" className="w-dyn-item">
                        <p data-film-field="directors" className="paragraph-xxs">
                          {dir}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <p data-film-field="year" className="paragraph-xxs">
                  {item.releaseYear}
                </p>
                <div className="w-dyn-list">
                  <div role="list" className="w-dyn-items">
                    {getGalleryCast(item).map((star) => (
                      <div key={star} role="listitem" className="w-dyn-item">
                        <p data-film-field="starring" className="paragraph-xxs">
                          {star}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <p data-film-field="disc-art-url" className="paragraph-xxs">
                  {item.artwork.disc.src}
                </p>
                <p data-film-field="disc-art-alt" className="paragraph-xxs">
                  {item.artwork.disc.alt}
                </p>
                <a data-film-field="detail-url" href={productionPath(item)} className="w-inline-block"></a>
                <div className="w-dyn-list">
                  <div role="list" className="w-dyn-items">
                    {(item.reviews ?? []).map((rev, rIdx) => (
                      <div key={rIdx} data-review-source-item="" role="listitem" className="w-dyn-item">
                        <p data-film-field="review-publication" className="paragraph-xxs">
                          {rev.publication}
                        </p>
                        <p data-film-field="review-testimonial" className="paragraph-xxs">
                          {rev.testimonial}
                        </p>
                        <p data-film-field="review-stars" className="paragraph-xxs">
                          {formatReviewStars(rev.stars)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <MobileReviewRail items={items} />
    </main>
  );
}
