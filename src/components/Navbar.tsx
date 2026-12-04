import { getCategories, getHomeCategory, SITE_CONFIG } from '../data/siteConfig';
import { getProductionsByCategory, productionPath } from '../lib/productions';

export type RouteKind = 'films' | 'television' | 'production' | 'not-found' | 'category';

interface NavbarProps {
  routeKind: RouteKind;
  categoryId?: string;
}

export function Navbar({ routeKind, categoryId }: NavbarProps) {
  const activeId = routeKind === 'category' ? categoryId : routeKind;
  const categories = getCategories();
  const activeCategory = categories.find((category) => category.id === (routeKind === 'production' ? categoryId : activeId));
  const home = getHomeCategory();
  const isHome = activeId === home.id;
  const dropdownItems = getProductionsByCategory((activeCategory ?? home).contentCategory);

  return (
    <nav data-theme-target="nav" data-menu-status="closed" className="nav theme-dark">
      <div className="nav-container">
        <div className="nav-bg"></div>
        <div className="nav-inner">
          <div className="nav-center">
            <ul className="nav-center__list">
              <li id="">
                <a
                  href={home.path}
                  aria-label={`${SITE_CONFIG.brandName} home`}
                  aria-current={isHome ? 'page' : undefined}
                  className={`nav-logo w-inline-block${isHome ? ' w--current' : ''}`}
                >
                  {SITE_CONFIG.logoSrc ? (
                    <img src={SITE_CONFIG.logoSrc} alt="" className="a24-logo" />
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="100%"
                      viewBox="0 0 30 12"
                      fill="none"
                      className="a24-logo"
                    >
                      <path d={SITE_CONFIG.svg.a24Path1} fill="currentColor" />
                      <path d={SITE_CONFIG.svg.a24Path2} fill="currentColor" />
                    </svg>
                  )}
                </a>
              </li>
              {categories.filter((category) => category.navVisible).sort((a, b) => a.navOrder - b.navOrder).map((category) => (
                <li key={category.id}>
                  <a
                    data-hover=""
                    data-barba-update=""
                    href={category.path}
                    aria-current={activeId === category.id ? 'page' : undefined}
                    className={`nav-link w-inline-block${activeId === category.id ? ' w--current' : ''}`}
                  >
                    <span data-hover-target="" className="nav-link__label">{category.label}</span>
                  </a>
                </li>
              ))}
              {routeKind !== 'not-found' && (
                <li>
                  <button data-dropdown-toggle="" className="nav-link" type="button">
                    <span className="nav-link__label">{SITE_CONFIG.nav.indexLabel}</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="100%"
                      viewBox="0 0 17 10"
                      fill="none"
                      className="nav-link__dropdown-icon"
                    >
                      <path
                        d={SITE_CONFIG.svg.dropdownChevronPath}
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeMiterlimit="10"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <div className="nav-dropdown">
                    <div className="nav-dropdown__overflow">
                      <div className="nav-dropdown__overflow-inner">
                        <div className="nav-dropdown__content w-dyn-list">
                          <div role="list" className="nav-dropdown__content-li w-dyn-items">
                            {dropdownItems.map((item) => (
                              <div key={item.id} role="listitem" className="w-dyn-item">
                                <a
                                  data-film-scroll={item.title}
                                  href={productionPath(item)}
                                  className="nav-dropdown__link w-inline-block"
                                  data-barba-prevent=""
                                >
                                  <div className="nav-dropdown__link-inner">
                                    <h2 className="nav-dropdown__link-label">{item.title}</h2>
                                    <span className="nav-dropdown__link-label">{item.releaseYear}</span>
                                  </div>
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="nav-dropdown__scrollbar">
                      <div className="nav-dropdown__scrollbar-progress"></div>
                    </div>
                  </div>
                </li>
              )}
            </ul>
          </div>
          <div></div>
        </div>
      </div>
      <div className="page-bg"></div>
    </nav>
  );
}
