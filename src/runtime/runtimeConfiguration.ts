import { getCategories, SITE_CONFIG } from '../data/siteConfig';

/** Explicit inputs to the protected runtime's preloader and gallery labels. */
export interface RuntimeConfiguration {
  counterStart: string;
  preloaderCaption: string;
  preloaderStartYear: number;
  consoleBanner: string;
  homeAriaLabel: string;
  indexLabel: string;
  navigationAriaLabel: string;
  galleryStarsLabel: string;
  galleryRoleDescription: string;
  shelfBackLabel: string;
  galleryHelp: string;
  galleryAriaLabel: string;
  galleryPositionAnnouncement: string;
  categories: Array<{ contentCategory: string; path: string; namespace: 'films' | 'television'; nextLabel: string; allLabel: string }>;
  lightbox: { dialogLabel: string; pause: string; play: string; offline: string; maximize: string; minimize: string; offlineHeading: string; offlineMessage: string };
}

export function getRuntimeConfiguration(): RuntimeConfiguration {
  const configuredStartYear = SITE_CONFIG.preloader.startYear;
  const preloaderStartYear =
    Number.isInteger(configuredStartYear) && configuredStartYear >= 1000 && configuredStartYear <= 9999
      ? configuredStartYear
      : new Date().getFullYear();

  return {
    // The original ticker supports an optional A followed by up to three digits.
    // Use a neutral numeric start for other brand names rather than showing A24.
    counterStart: /^(?:A?\d{1,3})$/.test(SITE_CONFIG.preloader.counterStart) ? SITE_CONFIG.preloader.counterStart : /^A\d{1,3}$/.test(SITE_CONFIG.brandName) ? SITE_CONFIG.brandName : '0',
    preloaderCaption: SITE_CONFIG.preloader.captionTemplate.replace(/\{brand\}/gi, () => SITE_CONFIG.brandName),
    preloaderStartYear,
    consoleBanner: typeof SITE_CONFIG.consoleBanner === 'string' ? SITE_CONFIG.consoleBanner : '',
    homeAriaLabel: `${SITE_CONFIG.brandName} home`,
    indexLabel: SITE_CONFIG.nav.indexLabel,
    navigationAriaLabel: SITE_CONFIG.nav.ariaLabel,
    galleryStarsLabel: SITE_CONFIG.gallery.starsLabel,
    galleryRoleDescription: SITE_CONFIG.gallery.roleDescription,
    shelfBackLabel: SITE_CONFIG.labels.production.shelfBackLabel,
    galleryHelp: SITE_CONFIG.gallery.keyboardHelp,
    galleryAriaLabel: SITE_CONFIG.gallery.ariaLabel,
    galleryPositionAnnouncement: SITE_CONFIG.gallery.positionAnnouncement,
    lightbox: SITE_CONFIG.labels.lightbox,
    categories: getCategories().map((category) => ({
      contentCategory: category.contentCategory, path: category.path, namespace: category.namespace,
      nextLabel: category.nextLabel ?? `Next ${category.label}`, allLabel: category.allLabel ?? `All ${category.label}`,
    })),
  };
}
