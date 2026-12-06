/**
 * Mobile review-composition alignment.
 *
 * `mobile-reviews.css` lays the upper review, the CD-rail slot
 * (`.disc-slot`) and the lower review out as one flex column that the browser
 * centres in the viewport, so the outer gaps and the two internal gaps are
 * equal by construction. The WebGL rail, however, paints its active disc a
 * fraction of a pixel above the optical centre (camera / rail fit), which
 * would skew the two internal gaps on screen.
 *
 * This module measures the rail's actual painted disc bounds straight from
 * the canvas alpha channel and shifts the canvas by the difference between
 * the slot's centre and the disc's centre, so the disc lands exactly in its
 * slot. The correction is recomputed whenever the viewport, fonts, review
 * content or gallery state change — no fixed pixel offsets, no device
 * guesses. Mobile only: everything is gated on `(max-width: 767px)`.
 */

const MOBILE_QUERY = '(max-width: 767px)';
const DEBOUNCE_MS = 120;
/** Re-read after an empty buffer (renderer may still be allocating). */
const RETRY_DELAY_MS = 300;
/** Re-read after a large correction so a mid-refit frame cannot stick. */
const CONFIRM_DELAY_MS = 400;
/** Corrections below this are accepted without a confirmation pass. */
const CONVERGED_EPSILON = 0.5;
/** Reads closer than this to the anchor count as a static rail (px). */
const STABLE_EPSILON = 0.35;
/** Consecutive anchored reads required before any write (a slow spring can
 *  hold two equal samples; three quantized-equal reads of moving chaos are
 *  vanishingly rare). */
const STABLE_SAMPLES = 3;
/** Gap between stability samples (ms). */
const STABLE_SAMPLE_MS = 250;
/** Safety valve for pathological oscillation; external triggers re-arm it. */
const MAX_UNSTABLE_PASSES = 12;
const PROBE_WIDTH = 240;
const ALPHA_THRESHOLD = 24;
/** Disc rows cover at least this many probe pixels; filters stray alpha. */
const MIN_ROW_COVERAGE = 0.04;
/** The active disc always sits at the horizontal centre of the rail, while
 *  neighbouring discs stay outside this column band — restricting the alpha
 *  scan to it isolates the active disc from its neighbours. */
const BAND_START = 0.3;
const BAND_END = 0.7;
const MAX_FRAME_RETRIES = 90; // ~1.5s of frames while the gallery idles at rest

interface CompositionQuery {
  wrap: HTMLElement | null;
  slot: HTMLElement | null;
  canvas: HTMLElement | null;
  gallery: HTMLElement | null;
}

let installed = false;
/** Monotonic id so a superseded read never writes a stale correction. */
let runId = 0;
/** Consecutive self-passes without convergence; external triggers re-arm it. */
let unstablePasses = 0;
/** Anchor of the current stability trio; a rail in motion never reaches
 *  three consecutive reads within epsilon of it. */
let firstRead: number | null = null;
let stableCount = 0;
let timer: number | null = null;

function schedulePass(delay: number): void {
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = null;
    void align();
  }, delay);
}

function query(): CompositionQuery {
  const wrap = document.querySelector<HTMLElement>('.testimonial_wrap');
  const gallery = document.querySelector<HTMLElement>('[data-disc-gallery]');
  return {
    wrap,
    slot: wrap?.querySelector<HTMLElement>('.disc-slot') ?? null,
    canvas: gallery?.querySelector<HTMLElement>('[data-disc-canvas]') ?? null,
    gallery,
  };
}

/** True while the rail is mid-flight or the preloader owns the composition. */
function isSettled(gallery: HTMLElement | null): boolean {
  if (document.documentElement.hasAttribute('data-preload')) return false;
  if (!gallery) return false;
  if (gallery.getAttribute('data-disc-ready') !== 'true') return false;
  if (gallery.hasAttribute('data-disc-flight')) return false;
  if (gallery.hasAttribute('data-disc-preloading')) return false;
  return true;
}

/**
 * Vertical centre of the painted disc geometry (viewport coordinates), read
 * from the WebGL canvas alpha channel. The buffer is cleared on composite and
 * the gallery renders on demand, so this polls frames until a fresh render
 * exists (the render loop's rAF always runs before ours) before sampling.
 */
function readDiscCenterY(container: HTMLElement): Promise<number | null> {
  const source =
    container instanceof HTMLCanvasElement
      ? container
      : container.querySelector<HTMLCanvasElement>('canvas');
  if (!source) return Promise.resolve(null);

  return new Promise((resolve) => {
    let attempts = 0;

    const finish = (value: number | null) => resolve(value);

    const attempt = () => {
      attempts += 1;
      let center: number | null = null;
      try {
        const rect = source.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const probeHeight = Math.max(1, Math.round((PROBE_WIDTH * rect.height) / rect.width));
          const probe = document.createElement('canvas');
          probe.width = PROBE_WIDTH;
          probe.height = probeHeight;
          const context = probe.getContext('2d', { willReadFrequently: true });
          if (context) {
            context.clearRect(0, 0, PROBE_WIDTH, probeHeight);
            context.drawImage(source, 0, 0, PROBE_WIDTH, probeHeight);
            const pixels = context.getImageData(0, 0, PROBE_WIDTH, probeHeight).data;
            const bandStart = Math.floor(PROBE_WIDTH * BAND_START);
            const bandEnd = Math.ceil(PROBE_WIDTH * BAND_END);
            const bandWidth = bandEnd - bandStart;
            const minRow = Math.max(2, Math.ceil(bandWidth * MIN_ROW_COVERAGE));
            let top = -1;
            let bottom = -1;
            for (let y = 0; y < probeHeight; y += 1) {
              let covered = 0;
              const rowStart = y * PROBE_WIDTH;
              for (let x = bandStart; x < bandEnd && covered <= minRow; x += 1) {
                if (pixels[(rowStart + x) * 4 + 3] > ALPHA_THRESHOLD) covered += 1;
              }
              if (covered > minRow) {
                if (top < 0) top = y;
                bottom = y;
              }
            }
            if (top >= 0 && bottom >= top) {
              const scale = rect.height / probeHeight;
              // Row centres: (top + bottom) / 2 + 0.5, mapped to viewport space.
              center = rect.top + ((top + bottom + 1) / 2) * scale;
            }
          }
        }
      } catch {
        center = null;
      }

      if (center !== null || attempts >= MAX_FRAME_RETRIES) {
        finish(center);
        return;
      }
      // Re-enter through a timeout so this callback is registered after the
      // render loop's own rAF for the next frame: the loop draws first, then
      // we sample the fresh buffer.
      window.setTimeout(() => requestAnimationFrame(attempt), 0);
    };

    // Single frame wait: in this frame the render loop (registered earlier)
    // has already drawn before our callback runs.
    requestAnimationFrame(attempt);
  });
}

function currentShift(canvas: HTMLElement): number {
  const value = Number.parseFloat(canvas.style.getPropertyValue('--mc-disc-shift'));
  return Number.isFinite(value) ? value : 0;
}

async function align(): Promise<void> {
  const id = ++runId;
  if (!window.matchMedia(MOBILE_QUERY).matches) {
    const { canvas } = query();
    if (canvas && canvas.style.getPropertyValue('--mc-disc-shift')) {
      canvas.style.removeProperty('--mc-disc-shift');
    }
    unstablePasses = 0;
    firstRead = null;
    stableCount = 0;
    return;
  }

  const { wrap, slot, canvas, gallery } = query();
  if (!wrap || !slot || !canvas) {
    // Barba swaps and non-gallery pages: probe briefly, then stop.
    if (unstablePasses < MAX_UNSTABLE_PASSES) {
      unstablePasses += 1;
      schedulePass(RETRY_DELAY_MS);
    }
    return;
  }

  if (getComputedStyle(wrap).display === 'none') {
    if (canvas.style.getPropertyValue('--mc-disc-shift')) {
      canvas.style.removeProperty('--mc-disc-shift');
    }
    unstablePasses = 0;
    firstRead = null;
    stableCount = 0;
    return;
  }

  if (!isSettled(gallery)) {
    // Keep probing until the flight/preload settles so the chain never dies.
    if (unstablePasses < MAX_UNSTABLE_PASSES) {
      unstablePasses += 1;
      schedulePass(RETRY_DELAY_MS);
    }
    return;
  }

  const slotRect = slot.getBoundingClientRect();
  if (slotRect.height <= 0) {
    if (unstablePasses < MAX_UNSTABLE_PASSES) {
      unstablePasses += 1;
      schedulePass(RETRY_DELAY_MS);
    }
    return;
  }
  const slotCenterY = slotRect.top + slotRect.height / 2;

  const discCenterY = await readDiscCenterY(canvas);
  if (id !== runId) return; // A newer pass superseded this read.

  if (discCenterY === null) {
    // The renderer may still be reallocating after a resize; try again.
    if (unstablePasses < MAX_UNSTABLE_PASSES) {
      unstablePasses += 1;
      schedulePass(RETRY_DELAY_MS);
    }
    return;
  }
  // A successful read re-arms the safety valve: blank stretches are
  // environmental, not oscillation.
  unstablePasses = 0;

  // Film swaps, drags and rail refits move the disc for a while (and a slow
  // spring can pause long enough to fake one equal sample). Only act once
  // three consecutive reads agree with the anchor, so a transient frame can
  // never be captured.
  if (firstRead === null || Math.abs(discCenterY - firstRead) >= STABLE_EPSILON) {
    firstRead = discCenterY;
    stableCount = 1;
    schedulePass(STABLE_SAMPLE_MS);
    return;
  }
  stableCount += 1;
  if (stableCount < STABLE_SAMPLES) {
    schedulePass(STABLE_SAMPLE_MS);
    return;
  }
  firstRead = null;
  stableCount = 0;

  // The measured disc already includes the currently applied shift, so the
  // correction is incremental: move by whatever is still missing.
  const previous = currentShift(canvas);
  const missing = slotCenterY - discCenterY;
  if (Math.abs(missing) < 0.05) {
    unstablePasses = 0;
    return;
  }
  canvas.style.setProperty('--mc-disc-shift', `${(previous + missing).toFixed(2)}px`);
  // A large correction may have caught the rail mid-refit; verify it sticks
  // once the disc settles. Small corrections are accepted as final.
  if (Math.abs(missing) >= CONVERGED_EPSILON && unstablePasses < MAX_UNSTABLE_PASSES) {
    unstablePasses += 1;
    schedulePass(CONFIRM_DELAY_MS);
  } else if (Math.abs(missing) < CONVERGED_EPSILON) {
    unstablePasses = 0;
  }
}

export function installMobileCompositionLayout(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  // Barba swaps replace the wrap element; keep the resize observer on
  // whichever node is current, re-querying cheaply on every scheduled pass.
  const resizeObserver = new ResizeObserver(() => schedule());
  let observedWrap: HTMLElement | null = null;
  const syncResizeObserver = () => {
    const { wrap } = query();
    if (wrap !== observedWrap) {
      resizeObserver.disconnect();
      if (wrap) resizeObserver.observe(wrap);
      observedWrap = wrap;
    }
  };

  function schedule(): void {
    syncResizeObserver();
    // An external trigger re-arms the safety valve for self-passes.
    unstablePasses = 0;
    schedulePass(DEBOUNCE_MS);
  }

  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener('change', schedule);

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });

  // Review text, pin states, `--testimonial-width`, preloader/disc-flight
  // flags and Barba container swaps all surface as mutations.
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [
      'style',
      'data-review-status',
      'data-review-pin',
      'data-disc-ready',
      'data-disc-flight',
      'data-disc-preloading',
      'data-preload',
      'data-has-reviews',
      'data-active-film-index',
    ],
    childList: true,
    subtree: true,
    characterData: true,
  });

  document.fonts?.ready.then(schedule).catch(() => undefined);

  // Low-frequency heartbeat: if a retry chain ever exhausts its valve (a
  // long blank stretch, a flight that never signals its end), the next beat
  // re-arms it, so alignment always resumes once the rail is calm.
  window.setInterval(() => {
    if (!window.matchMedia(MOBILE_QUERY).matches) return;
    const { wrap } = query();
    if (!wrap || getComputedStyle(wrap).display === 'none') return;
    schedule();
  }, 4000);

  schedule();
}
