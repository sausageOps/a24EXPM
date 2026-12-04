import { Fragment } from 'react';
import type { ProductionRecord } from '../types/production';
import { SITE_CONFIG } from '../data/siteConfig';
import {
  getCategoryRoster,
  getAwardSlots,
  getCreditGroups,
  getGenreLabel,
  getMetadataItems,
  getProductionLinks,
  getRuntimeOrEpisodes,
  getTrailerSource,
} from '../lib/productions';
import { getRuntimeConfiguration } from '../runtime/runtimeConfiguration';

interface ProductionMainProps {
  production: ProductionRecord;
}

export function ProductionMain({ production }: ProductionMainProps) {
  const trailerSource = getTrailerSource(production);
  const creditGroups = getCreditGroups(production);
  const metadataItems = getMetadataItems(production);
  const links = getProductionLinks(production);
  // Preserve the exact 6 pair + 1 summary slot layout while allowing unlimited custom awards
  const awardSlots = getAwardSlots(production);
  // Same-category roster (catalog order, includes this production) — the runtime
  // locates the current record by slug and walks to the next one.
  const roster = getCategoryRoster(production);
  const { production: productionLabels } = SITE_CONFIG.labels;
  const { trailerPoster, vector } = production.artwork;
  const runtimeCategories = getRuntimeConfiguration().categories;
  const activeCategory = runtimeCategories.find((item) => item.contentCategory === production.category);
  const kickerForNamespace = (namespace: 'films' | 'television'): string | undefined =>
    (activeCategory?.namespace === namespace ? activeCategory.nextLabel : undefined) ??
    runtimeCategories.find((item) => item.namespace === namespace)?.nextLabel;
  const credit = SITE_CONFIG.credit;
  const showCredit = Boolean(
    credit &&
      credit.enabled !== false &&
      (credit.line1 || credit.line2 || credit.logoSrc || credit.svg?.path)
  );

  return (
    <main data-barba-namespace="production" data-barba="container" className="main-wrapper">
      <div data-dissolve-track="" className="reveal-track">
        <section
          id="production_hero"
          data-dissolve=""
          data-production-hero=""
          data-theme-change="nav:dark"
          className="production-hero theme-base"
        >
          <div className="container">
            <div className="production-content">
              <div className="production__info">
                <div className="production__title">
                  <h1
                    space-top=""
                    space-bottom=""
                    data-film-target=""
                    data-balance-lines="2"
                    data-reserve-lines="2"
                    data-reveal="lines"
                    className="custom-element heading-l text-align-center"
                  >
                    {production.title}
                  </h1>
                </div>
                <div data-reveal="rule" className="divider-horizontal"></div>
                <div data-wrap-balance="2" data-wrap-flow="" className="production__credits" hidden={!creditGroups.length}>
                  {creditGroups.map((group, gIdx) => (
                    <Fragment key={group.label}>
                      <p
                        space-top=""
                        space-bottom=""
                        data-film-target=""
                        style={gIdx > 0 ? { marginLeft: '0.5em' } : undefined}
                        data-balance-lines=""
                        data-reserve-lines=""
                        data-reveal="text"
                        className="custom-element subheading-xs"
                      >
                        {group.label}
                      </p>
                      <div className="w-dyn-list">
                        <div role="list" className="credits-item__list w-dyn-items">
                          {group.names.map((person) => (
                            <div key={person} role="listitem" className="w-dyn-item">
                              <p
                                space-top=""
                                space-bottom=""
                                data-film-target=""
                                style={{ lineHeight: 1 }}
                                data-balance-lines=""
                                data-reserve-lines=""
                                data-reveal="text"
                                className="custom-element paragraph-m"
                              >
                                {person}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </Fragment>
                  ))}
                </div>
                <div className="production__metadata">
                  {metadataItems.map((meta) => (
                    <div key={meta.label} className="production-metadata__item">
                      <div data-reveal="rule" className="divider-horizontal"></div>
                      <div className="metadata-item__content">
                        <p
                          space-top=""
                          space-bottom=""
                          data-film-target=""
                          data-balance-lines=""
                          data-reserve-lines=""
                          data-reveal="text"
                          className="custom-element subheading-xs"
                        >
                          {meta.label}
                        </p>
                        <p
                          space-top=""
                          space-bottom=""
                          data-film-target=""
                          style={{ lineHeight: 1 }}
                          data-balance-lines=""
                          data-reserve-lines=""
                          data-reveal="text"
                          className="custom-element paragraph-m"
                        >
                          {meta.value}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="production__cta" hidden={!links.length}>
                {(['tl', 'tr', 'bl', 'br'] as const).map((pos) => (
                  <div key={pos} data-reveal="pop" className={`plus is--${pos}`}>
                    <div className="plus-stroke is--hor"></div>
                    <div className="plus-stroke is--ver"></div>
                  </div>
                ))}
                {links.map((cta) => (
                  <a
                    key={cta.label + cta.url}
                    data-reveal="btn"
                    data-hover=""
                    href={cta.url}
                    className="btn w-inline-block"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <div className="btn__divider"></div>
                    <span className="btn__p-mask">
                      <span space-top="" space-bottom="" className="btn__p heading-s">
                        {cta.label}
                      </span>
                    </span>
                    <div className="btn__divider"></div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        {(trailerPoster || trailerSource) && <section data-theme-change="nav:base" className="trailer theme-dark">
          <div data-dissolve-bleed="" data-parallax="trigger" className="trailer__vh">
            {trailerPoster && <img
              src={trailerPoster.src}
              style={{ objectFit: 'cover', position: 'absolute', height: '130%', top: '-15%' }}
              data-parallax="target"
              data-parallax-start="-10"
              data-parallax-end="10"
              draggable={false}
              className="img"
              alt={trailerPoster.alt}
              decoding="async"
            />}
            <div className="container">
              <div data-trailer-quote="" className="trailer__content">
                <div className="trailer-content__row">
                  <p space-top="" space-bottom="" data-trailer-quote-text="" hidden={!production.trailer?.quote} className="custom-element heading-l">
                    {production.trailer?.quote}
                  </p>
                  <div className="divider-horizontal"></div>
                </div>
                <div className="trailer-content__row">
                  <div className="divider-horizontal"></div>
                </div>
                <div className="trailer-content__row">
                  <div className="divider-horizontal"></div>
                  {trailerSource && (
                    <a
                      data-trailer-src={trailerSource}
                      data-trailer-still={trailerPoster?.src}
                      data-reveal="btn"
                      data-hover=""
                      data-trailer-quote-btn=""
                      href="#"
                      className="btn w-inline-block"
                    >
                      <div className="btn__divider"></div>
                      <span className="btn__p-mask">
                        <span space-top="" space-bottom="" className="btn__p heading-s">
                          {productionLabels.watchTrailer}
                        </span>
                      </span>
                      <div className="btn__divider"></div>
                    </a>
                  )}
                </div>
                <div className="trailer-content__row">
                  <div className="divider-horizontal"></div>
                </div>
                <div className="trailer-content__row">
                  <div className="divider-horizontal"></div>
                </div>
              </div>
            </div>
          </div>
        </section>}

        <section id="production_desc" data-theme-change="nav:dark" className="production-description theme-base">
          <div className="container">
            <div className="description-content">
              <div
                id="w-node-_28e13e63-cd44-5695-3fd7-f20cb3ebcc24-e764e596"
                className="description__synopsis"
              >
                <p
                  space-top=""
                  space-bottom=""
                  data-film-target=""
                  style={{ maxWidth: '28ch', textWrap: 'pretty' }}
                  data-balance-lines=""
                  data-reserve-lines=""
                  data-reveal=""
                  className="custom-element paragraph-xl"
                >
                  {production.synopsis}
                </p>
              </div>
              <div
                id="w-node-c2f429f7-1538-6d02-129e-f52c44ac5816-e764e596"
                className="description__awards-wrap"
                hidden={!production.awards?.length}
              >
                <div data-wrap-balance="2" data-wrap-flow="" data-wrap-group="0.75em" className="description__awards">
                  {awardSlots.map((award, idx) => {
                    const isLastSummarySlot = idx === awardSlots.length - 1 && (!award || !award.winner);
                    return (
                      <Fragment key={idx}>
                        <p
                          space-top=""
                          space-bottom=""
                          data-film-target=""
                          data-balance-lines=""
                          data-reserve-lines=""
                          data-reveal="text"
                          className="custom-element subheading-xs"
                        >
                          {award?.category ?? ''}
                        </p>
                        {!isLastSummarySlot && (
                          <p
                            space-top=""
                            space-bottom=""
                            data-film-target=""
                            style={{ lineHeight: 1 }}
                            data-balance-lines=""
                            data-reserve-lines=""
                            data-reveal="text"
                            className="custom-element paragraph-m"
                          >
                            {award?.winner ?? ''}
                          </p>
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              </div>
              {vector && <div
                id="w-node-_05dfb8df-ebcd-d7f6-d246-4565807035ae-e764e596"
                className="description__vector"
              >
                <div className="description-vector__img-wrap">
                  <img
                    src={vector.src}
                    style={{ width: '100%' }}
                    data-parallax="target"
                    data-parallax-start=""
                    data-parallax-end=""
                    draggable={false}
                    className="img"
                    alt={vector.alt}
                    decoding="async"
                  />
                </div>
              </div>}
            </div>
          </div>
        </section>

        <section
          data-scroll-next=""
          data-scroll-next-kicker-film={kickerForNamespace('films')}
          data-scroll-next-kicker-television={kickerForNamespace('television')}
          data-theme-change="nav:dark"
          className="scroll-to theme-base"
        >
          <div className="scroll-to__vh">
            <div className="container">
              <div className="scroll-to__content">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="scroll-to__row">
                    <div className="divider-horizontal"></div>
                  </div>
                ))}
              </div>
            </div>
            <div data-scroll-next-canvas="" className="scroll-to__canvas"></div>
            <div data-scroll-next-label="" className="scroll-to__label">
              <p data-scroll-next-kicker="" className="subheading-xs">
                {productionLabels.shelfKicker}
              </p>
              <h2 data-scroll-next-title="" className="heading-l">
                {productionLabels.shelfTitle}
              </h2>
            </div>
            <a
              aria-label={productionLabels.shelfLinkAriaLabel}
              data-scroll-next-link=""
              href="#"
              className="scroll-to__link w-inline-block"
            ></a>
            <div data-scroll-next-list="" className="film-data w-dyn-list">
              <div role="list" className="w-dyn-items">
                {roster.map((item) => (
                  <div key={item.id} data-scroll-next-item="" role="listitem" className="w-dyn-item">
                    <p data-scroll-next-field="title" className="">
                      {item.title}
                    </p>
                    <p data-scroll-next-field="type" className="">
                      {item.category}
                    </p>
                    <p data-scroll-next-field="disc-art-url" className="">
                      {item.artwork.disc.src}
                    </p>
                    <p data-scroll-next-field="slug" className="">
                      {item.slug}
                    </p>
                    <p data-scroll-next-field="year" className="">
                      {item.releaseYear}
                    </p>
                    <p data-scroll-next-field="genre" className="">
                      {getGenreLabel(item)}
                    </p>
                    <p data-scroll-next-field="runtime" className="">
                      {getRuntimeOrEpisodes(item)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            {showCredit && credit && (
              <a
                target="_blank"
                data-scroll-next-credit=""
                rel="noopener noreferrer"
                href={credit.href}
                className="scroll-to__credit w-inline-block"
              >
                <div className="scroll-to__credit-text">
                  <p data-reveal="credit" className="subheading-xs scroll-to__credit-line">
                    {credit.line1}
                  </p>{' '}
                  <p data-reveal="credit" className="subheading-xs scroll-to__credit-line">
                    {credit.line2}
                  </p>
                </div>
                {credit.logoSrc ? (
                  <div data-reveal="credit" className="scroll-to__credit-logo">
                    <img
                      src={credit.logoSrc}
                      alt={credit.logoAlt ?? ''}
                      aria-hidden={credit.logoAlt ? undefined : true}
                      style={{ width: '100%', height: 'auto', display: 'block' }}
                      className="inline-svg-0"
                      decoding="async"
                    />
                  </div>
                ) : credit.svg?.path ? (
                  <div data-reveal="credit" className="scroll-to__credit-logo">
                    <svg
                      style={{ width: '100%', height: 'auto', display: 'block' }}
                      aria-hidden="true"
                      fill="none"
                      viewBox={credit.svg.viewBox}
                      xmlns="http://www.w3.org/2000/svg"
                      className="inline-svg-0"
                    >
                      <path d={credit.svg.path} fill="currentColor" />
                    </svg>
                  </div>
                ) : null}
              </a>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
