interface DeferredPanelGallery extends HTMLElement {
  discGalleryPanel?: {
    defer: (deferred: boolean) => void;
    write: () => void;
  };
  discTransitionsFlow?: {
    release: () => void;
  };
}

const gallerySelector = '[data-disc-gallery]';
let installed = false;

/**
 * Mobile starts with the gallery's native panel write deferred so the preloader
 * can own the first composition. Seed the native targets and release their
 * existing review reveal transition once both the gallery and preloader settle.
 */
export function installMobileGalleryPanelFlow(): void {
  if (installed || typeof document === 'undefined' || !window.matchMedia('(max-width: 767px)').matches) return;
  installed = true;

  const prepared = new WeakSet<HTMLElement>();
  const released = new WeakSet<HTMLElement>();

  const settleGallery = (gallery: DeferredPanelGallery) => {
    if (prepared.has(gallery)) {
      if (
        !released.has(gallery) &&
        !document.documentElement.hasAttribute('data-preload') &&
        (window as Window & { sitePreloader?: { active?: boolean } }).sitePreloader?.active !== true &&
        !gallery.hasAttribute('data-disc-flight')
      ) {
        gallery.discTransitionsFlow?.release();
        released.add(gallery);
      }
      return;
    }

    if (
      gallery.getAttribute('data-disc-ready') !== 'true' ||
      gallery.hasAttribute('data-disc-flight') ||
      Number(gallery.getAttribute('data-active-film-index')) < 0
    ) return;

    const panel = gallery.discGalleryPanel;
    if (!panel) return;

    panel.defer(false);
    panel.write();
    prepared.add(gallery);
    settleGallery(gallery);
  };

  const scan = () => {
    document.querySelectorAll<DeferredPanelGallery>(gallerySelector).forEach(settleGallery);
  };

  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-preload', 'data-disc-ready', 'data-disc-flight', 'data-active-film-index'],
    childList: true,
    subtree: true,
  });
  scan();
}
