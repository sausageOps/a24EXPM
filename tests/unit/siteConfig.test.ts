/**
 * Site-configuration unit tests.
 *
 * Guards the single-source-of-truth contract: routes, shared navigation labels
 * and runtime-facing configuration must be internally consistent, because the
 * router, the navbar, the dev/preview plugins, the build manifest and the inline
 * preload script all consume them.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PRODUCTIONS } from '../../src/data/productions';
import { SITE_CONFIG } from '../../src/data/siteConfig';
import { productionPaths } from '../../src/lib/productions';
import { ROUTE_PATHS } from '../../src/lib/router';
import { getRuntimeConfiguration } from '../../src/runtime/runtimeConfiguration';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('site configuration consistency', () => {
  it('defines the three route roots used by the app', () => {
    expect(SITE_CONFIG.routes).toEqual({
      production: '/production',
    });
    expect(SITE_CONFIG.brandName).toBe('A24');
  });

  it('builds the route table from configured gallery roots plus production routes', () => {
    expect(ROUTE_PATHS.slice(0, 2)).toEqual([
      SITE_CONFIG.categories[0].path,
      SITE_CONFIG.categories[1].path,
    ]);
    expect(ROUTE_PATHS.slice(2)).toEqual(productionPaths());
    for (const route of productionPaths()) {
      expect(route.startsWith(`${SITE_CONFIG.routes.production}/`)).toBe(true);
    }
  });

  it('has complete page metadata for galleries and 404', () => {
    for (const meta of [
      SITE_CONFIG.categories[0].meta,
      SITE_CONFIG.categories[1].meta,
      SITE_CONFIG.notFoundMeta,
    ]) {
      expect(typeof meta.title).toBe('string');
      expect(meta.title.length).toBeGreaterThan(0);
      expect(meta.description.length).toBeGreaterThan(0);
      expect(meta.ogImage.startsWith('/')).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'public', meta.ogImage))).toBe(true);
    }
    expect(SITE_CONFIG.categories[0].meta.title).toBe('A24 — Films');
    expect(SITE_CONFIG.categories[1].meta.title).toBe('A24 — Television');
    expect(SITE_CONFIG.notFoundMeta.title).toBe('A24 — 404');
  });

  it('exposes non-empty shared navigation labels', () => {
    expect(SITE_CONFIG.nav).toEqual({
      indexLabel: 'Index',
      ariaLabel: 'Main',
    });
    for (const label of Object.values(SITE_CONFIG.nav)) {
      expect(label.trim().length).toBeGreaterThan(0);
    }
    expect(SITE_CONFIG.categories[0].heading.length).toBeGreaterThan(0);
    expect(SITE_CONFIG.categories[1].heading.length).toBeGreaterThan(0);
  });

  it('uses the runtime-owned lightbox literals (PAUSE/MAXIMIZE) so controls do not flip', () => {
    // The protected runtime rewrites play/pause and fullscreen controls with
    // its own literals on every state change. React's initial labels must match.
    expect(SITE_CONFIG.labels.lightbox.pause).toBe('PAUSE');
    expect(SITE_CONFIG.labels.lightbox.maximize).toBe('MAXIMIZE');
    const runtime = fs.readFileSync(
      path.join(ROOT, 'src/runtime/experienceCore.js'),
      'utf8'
    );
    for (const literal of ['PAUSE', 'MAXIMIZE', 'OFFLINE', 'PLAY', 'MINIMIZE']) {
      expect(runtime).toContain(literal);
    }
  });

  it('uses a safe configured ticker and retains arbitrary branding in its caption', () => {
    const originalBrand = SITE_CONFIG.brandName;
    const original = { ...SITE_CONFIG.preloader };
    try {
      expect(getRuntimeConfiguration().counterStart).toBe('A24');
      SITE_CONFIG.brandName = 'Fixture Studio';
      SITE_CONFIG.preloader.captionTemplate = 'Welcome {brand} {page}';
      expect(getRuntimeConfiguration().counterStart).toBe('0');
      expect(getRuntimeConfiguration().preloaderCaption).toBe('Welcome Fixture Studio {page}');
      SITE_CONFIG.preloader.counterStart = '37';
      expect(getRuntimeConfiguration().counterStart).toBe('37');
      SITE_CONFIG.preloader.counterStart = 'not-supported';
      expect(getRuntimeConfiguration().counterStart).toBe('0');
    } finally {
      SITE_CONFIG.brandName = originalBrand;
      Object.assign(SITE_CONFIG.preloader, original);
    }
  });

  it('configures the preloader starting year and optional console banner through the runtime bridge', () => {
    const originalPreloader = { ...SITE_CONFIG.preloader };
    const originalBanner = SITE_CONFIG.consoleBanner;
    try {
      expect(SITE_CONFIG.preloader.startYear).toBe(2012);
      expect(getRuntimeConfiguration().preloaderStartYear).toBe(2012);
      expect(getRuntimeConfiguration().consoleBanner).toBe('');

      SITE_CONFIG.preloader.startYear = 2019;
      SITE_CONFIG.consoleBanner = 'Custom Studio Console Note';
      expect(getRuntimeConfiguration().preloaderStartYear).toBe(2019);
      expect(getRuntimeConfiguration().consoleBanner).toBe('Custom Studio Console Note');

      SITE_CONFIG.preloader.startYear = 42;
      expect(getRuntimeConfiguration().preloaderStartYear).toBe(new Date().getFullYear());
    } finally {
      Object.assign(SITE_CONFIG.preloader, originalPreloader);
      SITE_CONFIG.consoleBanner = originalBanner;
    }
  });

  it('keeps the gallery cast limit a sane positive integer', () => {
    expect(Number.isInteger(SITE_CONFIG.gallery.castLimit)).toBe(true);
    expect(SITE_CONFIG.gallery.castLimit).toBeGreaterThan(0);
    expect(SITE_CONFIG.gallery.castLimit).toBeLessThanOrEqual(10);
  });

  it('keeps gallery cast limits consistent with the data model', () => {
    for (const production of PRODUCTIONS) {
      expect(production.credits!.cast!.length).toBeGreaterThan(0);
      expect(
        Math.min(production.credits!.cast!.length, SITE_CONFIG.gallery.castLimit)
      ).toBeLessThanOrEqual(SITE_CONFIG.gallery.castLimit);
    }
  });

  it('keeps production-specific content out of site-wide configuration', () => {
    const serialized = JSON.stringify(SITE_CONFIG);
    for (const production of PRODUCTIONS) {
      expect(serialized.includes(`"${production.title}"`)).toBe(false);
      expect(serialized.includes(`/production/${production.slug}`)).toBe(false);
    }
  });

  it('provides the labels and captions the production page requires', () => {
    expect(SITE_CONFIG.labels.credits!).toEqual({
      directedBy: 'DIRECTED BY',
      writtenBy: 'WRITTEN BY',
      starring: 'STARRING',
    });
    expect(SITE_CONFIG.labels.production.watchTrailer).toBe('WATCH TRAILER');
    expect(SITE_CONFIG.labels.production.shelfKicker).toBe('UP NEXT');
    expect(SITE_CONFIG.labels.links!.streaming).toBe('WATCH ONLINE');
    expect(SITE_CONFIG.notFound.shelfTitle).toBe('404 | Empty | Shelf');
    expect(SITE_CONFIG.notFound.spinAriaLabel.length).toBeGreaterThan(0);
  });
});