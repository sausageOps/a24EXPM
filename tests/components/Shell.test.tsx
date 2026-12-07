/**
 * Navbar, TrailerLightbox, NotFoundMain and PageShell component tests.
 *
 * These render the real components. The Three.js / GSAP runtime is not started
 * here (App.tsx starts it, not these components), so nothing is mocked: the
 * assertions cover the React-owned markup, which is the contract the runtime
 * consumes. Real runtime behaviour is covered by the Playwright suite.
 */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Navbar, type RouteKind } from '../../src/components/Navbar';
import { NotFoundMain } from '../../src/components/NotFoundMain';
import { PageShell } from '../../src/components/PageShell';
import { TrailerLightbox } from '../../src/components/TrailerLightbox';
import { SITE_CONFIG } from '../../src/data/siteConfig';
import { PRODUCTIONS } from '../../src/data/productions';
import { FILMS, TELEVISION, productionPath } from '../../src/lib/productions';
import { ROUTE_PATHS, resolveRoute } from '../../src/lib/router';

const dropdownEntries = (root: ParentNode) =>
  Array.from(root.querySelectorAll('.nav-dropdown__link')).map((link) => ({
    href: link.getAttribute('href'),
    scroll: link.getAttribute('data-film-scroll'),
    labels: Array.from(link.querySelectorAll('.nav-dropdown__link-label')).map(
      (el) => el.textContent
    ),
    barbaPrevent: link.hasAttribute('data-barba-prevent'),
  }));

describe('Navbar', () => {
  it('links the logo, Films and Television to the configured routes', () => {
    const { container } = render(<Navbar routeKind="films" />);
    expect(container.querySelector('a.nav-logo')).toHaveAttribute(
      'href',
      SITE_CONFIG.categories[0].path
    );
    // The logo has a static accessible name on every route, including the 404
    // page where the runtime's Index-dropdown enhancement is not present.
    expect(container.querySelector('a.nav-logo')).toHaveAttribute('aria-label', 'A24 home');
    expect(screen.getByRole('link', { name: SITE_CONFIG.categories[0].label })).toHaveAttribute(
      'href',
      '/'
    );
    expect(screen.getByRole('link', { name: SITE_CONFIG.categories[1].label })).toHaveAttribute(
      'href',
      '/television'
    );
    expect(container.querySelector('nav')).toHaveAttribute('data-menu-status', 'closed');
  });

  it('uses configured identity and optional local logo', () => {
    const oldBrand = SITE_CONFIG.brandName;
    const oldLogo = SITE_CONFIG.logoSrc;
    try {
      SITE_CONFIG.brandName = 'Example Studio';
      SITE_CONFIG.logoSrc = '/images/webclip.png';
      const { container } = render(<Navbar routeKind="films" />);
      const logo = screen.getByRole('link', { name: 'Example Studio home' });
      expect(logo.querySelector('img')).toHaveAttribute('src', '/images/webclip.png');
      expect(container.querySelector('.nav-logo svg')).toBeNull();
    } finally {
      SITE_CONFIG.brandName = oldBrand;
      SITE_CONFIG.logoSrc = oldLogo;
    }
  });

  it('renders a configured additional gallery, index and ordered navigation and removes it cleanly', () => {
    const fixture = { id: 'shorts', contentCategory: 'Short', path: '/shorts', label: 'Shorts',
      navVisible: true, navOrder: 0.5, meta: { title: 'Shorts', description: 'Short works', ogImage: '/images/a24thumb.png' },
      heading: 'Discover Shorts', namespace: 'films' as const };
    const record = PRODUCTIONS[0];
    const originalCategory = record.category;
    try {
      SITE_CONFIG.categories.push(fixture);
      record.category = 'Short';
      const route = resolveRoute('/shorts');
      expect(route.kind).toBe('category');
      const { container, unmount } = render(<PageShell route={route} />);
      expect(container.querySelector('main h1')).toHaveTextContent('Discover Shorts');
      expect(container.querySelectorAll('[data-film-item]')).toHaveLength(1);
      expect(container.querySelector('.nav-dropdown__link')).toHaveAttribute('data-film-scroll', record.title);
      const links = Array.from(container.querySelectorAll('nav a[data-barba-update]'));
      expect(links.map((link) => link.textContent)).toEqual(['Films', 'Shorts', 'Television']);
      expect(links[1]).toHaveAttribute('aria-current', 'page');
      unmount();
      fixture.navVisible = false;
      const hidden = render(<Navbar routeKind="films" />);
      expect(hidden.container.querySelector('a[href="/shorts"]')).toBeNull();
      hidden.unmount();
    } finally {
      record.category = originalCategory;
      SITE_CONFIG.categories.pop();
    }
    expect(resolveRoute('/shorts').kind).toBe('not-found');
  });

  it.each([
    ['films', 'Films'],
    ['television', 'Television'],
  ] as Array<[RouteKind, string]>)('marks only the %s link as the current page', (kind, label) => {
    render(<Navbar routeKind={kind} />);
    const current = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page' && link.textContent !== '');
    expect(current.map((link) => link.textContent)).toEqual([label]);
    expect(current[0]).toHaveClass('w--current');
  });

  it('marks no link current on production and 404 pages', () => {
    for (const kind of ['production', 'not-found'] as RouteKind[]) {
      const { container, unmount } = render(<Navbar routeKind={kind} />);
      expect(container.querySelectorAll('[aria-current]'), kind).toHaveLength(0);
      expect(container.querySelectorAll('.w--current'), kind).toHaveLength(0);
      unmount();
    }
  });

  it('lists the 12 films, in catalog order, in the Index dropdown on films pages', () => {
    const { container } = render(<Navbar routeKind="films" />);
    expect(screen.getByRole('button', { name: SITE_CONFIG.nav.indexLabel })).toHaveAttribute(
      'data-dropdown-toggle'
    );
    expect(dropdownEntries(container)).toEqual(
      FILMS.map((film) => ({
        href: productionPath(film),
        scroll: film.title,
        labels: [film.title, film.releaseYear],
        barbaPrevent: true,
      }))
    );
  });

  it('lists the 12 television productions on the television page', () => {
    const { container } = render(<Navbar routeKind="television" />);
    expect(dropdownEntries(container)).toEqual(
      TELEVISION.map((show) => ({
        href: productionPath(show),
        scroll: show.title,
        labels: [show.title, show.releaseYear],
        barbaPrevent: true,
      }))
    );
  });

  it('falls back to the film roster on production pages', () => {
    const { container } = render(<Navbar routeKind="production" />);
    expect(dropdownEntries(container).map((entry) => entry.href)).toEqual(
      FILMS.map(productionPath)
    );
  });

  it('omits the Index control and dropdown on the 404 page', () => {
    const { container } = render(<Navbar routeKind="not-found" />);
    expect(container.querySelector('[data-dropdown-toggle]')).toBeNull();
    expect(container.querySelector('.nav-dropdown')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link', { name: 'A24 home' })).toHaveAttribute('href', '/');
    // Primary navigation stays available so the visitor can leave the 404 page.
    expect(screen.getByRole('link', { name: 'Films' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Television' })).toBeInTheDocument();
  });
});

describe('TrailerLightbox', () => {
  it('renders one inactive lightbox with every runtime mount point', () => {
    const { container } = render(<TrailerLightbox />);
    const lightboxes = container.querySelectorAll('[data-trailer-lightbox]');
    expect(lightboxes).toHaveLength(1);
    expect(lightboxes[0]).toHaveAttribute('data-trailer-status', 'not-active');
    for (const hook of [
      '[data-trailer-strip="top"]',
      '[data-trailer-strip="bottom"]',
      '[data-trailer-canvas]',
      '[data-trailer-plate]',
      '[data-trailer-stage]',
      '[data-trailer-player]',
      '[data-trailer-frame]',
      '[data-trailer-iframe]',
      '[data-trailer-shield]',
      '[data-trailer-paused]',
      '[data-trailer-ui]',
      '[data-trailer-meta]',
      '[data-trailer-time]',
      '[data-trailer-timeline]',
      '[data-trailer-buffer]',
      '[data-trailer-progress]',
      '[data-trailer-handle]',
      '[data-trailer-sound]',
      '[data-trailer-volume]',
      '[data-trailer-volume-level]',
      '[data-trailer-volume-handle]',
    ]) {
      expect(container.querySelectorAll(hook), hook).toHaveLength(1);
    }
  });

  it('renders the controls with the configured labels', () => {
    const { container } = render(<TrailerLightbox />);
    const labels = SITE_CONFIG.labels.lightbox;
    expect(container.querySelector('[data-trailer-close]')).toHaveTextContent(labels.close);
    expect(container.querySelector('[data-trailer-control="playpause"]')).toHaveTextContent(
      labels.pause
    );
    expect(container.querySelector('[data-trailer-control="mute"]')).toHaveTextContent(
      labels.sound
    );
    expect(container.querySelector('[data-trailer-control="fullscreen"]')).toHaveTextContent(
      labels.maximize
    );
    expect(container.querySelector('[data-trailer-unmute]')).toHaveTextContent(
      labels.tapForSound
    );
    expect(container.querySelector('[data-trailer-time]')).toHaveTextContent(
      labels.timePlaceholder
    );
  });

  it('keeps the runtime-owned literals the protected runtime rewrites', () => {
    // experienceCore.js writes PAUSE/PLAY and MAXIMIZE/MINIMIZE itself. If the
    // initial labels differ, the control text flips after the first toggle.
    expect(SITE_CONFIG.labels.lightbox.pause).toBe('PAUSE');
    expect(SITE_CONFIG.labels.lightbox.maximize).toBe('MAXIMIZE');
  });

  it('ships no iframe or media element before a trailer is opened', () => {
    const { container } = render(<TrailerLightbox />);
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('video')).toBeNull();
  });
});

describe('NotFoundMain', () => {
  it('derives shelf sources from configured routes', () => {
    const previous = SITE_CONFIG.categories[1].path;
    try {
      SITE_CONFIG.categories[1].path = '/series';
      const { container } = render(<NotFoundMain />);
      expect(container.querySelector('[data-scroll-next-source]')).toHaveAttribute(
        'data-scroll-next-source', `${SITE_CONFIG.categories[0].path},/series`
      );
    } finally {
      SITE_CONFIG.categories[1].path = previous;
    }
  });

  it('renders the 404 heading and the random-production shelf contract', () => {
    const { container } = render(<NotFoundMain />);
    const main = container.querySelector('main');
    expect(main).toHaveAttribute('data-barba-namespace', 'not-found');
    expect(main).toHaveAttribute('data-barba', 'container');

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(SITE_CONFIG.notFound.shelfTitle);
    expect(heading).toHaveAttribute('data-scroll-next-title');

    const shelf = container.querySelector('[data-scroll-next]') as HTMLElement;
    expect(shelf).toHaveAttribute('data-scroll-next-random');
    // The random shelf draws from both gallery routes.
    expect(shelf.getAttribute('data-scroll-next-source')?.split(',')).toEqual([
      SITE_CONFIG.categories[0].path,
      SITE_CONFIG.categories[1].path,
    ]);
    expect(shelf.querySelectorAll('[data-scroll-next-canvas]')).toHaveLength(1);
    expect(shelf.querySelector('[data-scroll-next-hint]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('exposes an accessible link back to the films page', () => {
    render(<NotFoundMain />);
    const link = screen.getByRole('link', { name: SITE_CONFIG.notFound.spinAriaLabel });
    expect(link).toHaveAttribute('href', SITE_CONFIG.categories[0].path);
    expect(link).toHaveAttribute('data-scroll-next-link');
  });

  it('ships no production roster: the runtime fetches it from the source routes', () => {
    const { container } = render(<NotFoundMain />);
    expect(container.querySelectorAll('[data-scroll-next-item]')).toHaveLength(0);
  });
});

describe('PageShell', () => {
  it.each(ROUTE_PATHS.map((path) => [path] as const))('renders %s with one page container', (path) => {
    const route = resolveRoute(path);
    const { container } = render(<PageShell route={route} />);

    // Persistent chrome exists exactly once on every route.
    expect(container.querySelectorAll('.page-wrapper')).toHaveLength(1);
    expect(container.querySelectorAll('nav')).toHaveLength(1);
    expect(container.querySelectorAll('[data-trailer-lightbox]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-transition-wrap]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-grain-animate="true"]')).toHaveLength(1);

    const containers = container.querySelectorAll('[data-barba="container"]');
    expect(containers).toHaveLength(1);
    const expectedNamespace = route.kind === 'category' ? route.category.namespace : route.kind;
    expect(containers[0]).toHaveAttribute('data-barba-namespace', expectedNamespace);

    // One and only one top-level heading per page.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('renders the films gallery with the film roster at "/"', () => {
    const { container } = render(<PageShell route={resolveRoute('/')} />);
    expect(container.querySelectorAll('[data-film-item]')).toHaveLength(12);
    expect(container.querySelector('[data-film-item] [data-film-field="title"]')).toHaveTextContent(
      FILMS[0].title
    );
    expect(container.querySelector('.experience_info')).toBeNull();
    expect(container.querySelector('[data-scroll-next]')).toBeNull();
  });

  it('renders the television gallery with the television roster', () => {
    const { container } = render(<PageShell route={resolveRoute('/television')} />);
    expect(container.querySelector('[data-film-item] [data-film-field="title"]')).toHaveTextContent(
      TELEVISION[0].title
    );
    expect(container.querySelector('.experience_info')).toBeNull();
    const nav = container.querySelector('nav') as HTMLElement;
    expect(within(nav).getByRole('link', { name: 'Television' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('renders the resolved production on a production route', () => {
    const route = resolveRoute('/production/lady-bird');
    expect(route.kind).toBe('production');
    const { container } = render(<PageShell route={route} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Lady Bird');
    expect(container.querySelector('[data-disc-gallery]')).toBeNull();
    expect(container.querySelector('[data-production-hero]')).not.toBeNull();
  });

  it('renders the 404 page for an unknown route and for an unknown slug', () => {
    for (const path of ['/nope', '/production/not-a-film', '/television/extra']) {
      const route = resolveRoute(path);
      expect(route.kind, path).toBe('not-found');
      const { container, unmount } = render(<PageShell route={route} />);
      expect(container.querySelector('main'), path).toHaveAttribute(
        'data-barba-namespace',
        'not-found'
      );
      expect(container.querySelector('[data-dropdown-toggle]'), path).toBeNull();
      unmount();
    }
  });
});
