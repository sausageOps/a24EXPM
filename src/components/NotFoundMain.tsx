import { getCategories, getHomeCategory, SITE_CONFIG } from '../data/siteConfig';

export function NotFoundMain() {
  return (
    <main data-barba-namespace="not-found" data-barba="container" className="main-wrapper">
      <section
        data-theme-change="nav:dark"
        data-scroll-next-source={getCategories().map((category) => category.path).join(',')}
        data-scroll-next=""
        data-scroll-next-random=""
        className="scroll-to is--base theme-base"
      >
        <div className="scroll-to__vh is--full">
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
            <h1 data-scroll-next-title="" className="heading-l">
              {SITE_CONFIG.notFound.shelfTitle}
            </h1>
          </div>
          <div aria-hidden="true" data-scroll-next-hint="" className="scroll-to__hint">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 44" fill="none">
              <line x1="6" y1="0" x2="6" y2="44" stroke="currentColor" strokeWidth="1" />
              <path
                data-scroll-next-hint-arrow=""
                d="M1 33 L6 38 L11 33"
                stroke="currentColor"
                strokeWidth="1"
                fill="none"
              />
            </svg>
          </div>
          <a
            aria-label={SITE_CONFIG.notFound.spinAriaLabel}
            data-scroll-next-link=""
            href={getHomeCategory().path}
            className="scroll-to__link w-inline-block"
          ></a>
        </div>
      </section>
    </main>
  );
}
