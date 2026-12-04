/**
 * Trailer lightbox E2E tests.
 *
 * Two layers:
 *   - Deterministic UI tests intercept YouTube so the lightbox takes its
 *     offline path. That path is the part of the application that must work
 *     without any third party, and it exposes the real control state machine
 *     (open/close, play/pause -> OFFLINE, sound, fullscreen, Escape, dedupe).
 *   - A real-integration smoke test (tagged @network) allows YouTube and only
 *     asserts that the lightbox opens with the configured source. It is skipped
 *     when the environment has no outbound internet.
 */
import { test, expect, gotoRoute } from './support/fixtures';

const PRODUCTION = '/production/tony';
const YOUTUBE_ID = 'k1MVnzd2aVc';

/** Block every YouTube/Google media host: deterministic offline lightbox. */
async function forceOfflineTrailers(page: import('@playwright/test').Page): Promise<void> {
  await page.route(
    /https?:\/\/(?:[a-z0-9-]+\.)*(?:youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com|gstatic\.com|google\.com|doubleclick\.net)\/.*/i,
    (route) => route.abort('internetdisconnected')
  );
}

async function openLightbox(page: import('@playwright/test').Page): Promise<void> {
  const trigger = page.locator('[data-trailer-src]');
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute(
    'data-trailer-status',
    'open'
  );
}

test.describe('trailer lightbox — deterministic (offline path)', () => {
  test.beforeEach(async ({ page }) => {
    await forceOfflineTrailers(page);
    await gotoRoute(page, PRODUCTION, { gallery: false });
    await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute(
      'data-trailer-status',
      'not-active'
    );
  });

  test('opens as an accessible dialog with the configured trailer source', async ({
    page,
    catalog,
  }) => {
    const production = catalog.bySlug('tony');
    const trigger = page.locator('[data-trailer-src]');
    await expect(trigger).toHaveAttribute('data-trailer-src', YOUTUBE_ID);
    await expect(trigger).toHaveAttribute('data-trailer-still', production.trailerPosterSrc);
    await expect(trigger).toContainText(catalog.siteConfig.labels.production.watchTrailer);

    await openLightbox(page);

    const lightbox = page.locator('[data-trailer-lightbox]');
    await expect(lightbox).toHaveAttribute('role', 'dialog');
    await expect(lightbox).toHaveAttribute('aria-modal', 'true');
    await expect(lightbox).toHaveAttribute('aria-label', /Trailer/i);

    // Offline fallback explains the missing stream and references the video id.
    await expect(page.locator('.trailer-lightbox__offline-notice')).toContainText(
      'EXTERNAL STREAM UNAVAILABLE OFFLINE'
    );
    await expect(page.locator('.trailer-lightbox__offline-notice')).toContainText(YOUTUBE_ID);
    await expect(page.locator('.trailer-lightbox__offline-notice img')).toHaveAttribute(
      'src',
      production.trailerPosterSrc
    );

    // Production metadata is shown inside the lightbox.
    const meta = (await page.locator('[data-trailer-meta]').innerText()).replace(/\s+/g, ' ');
    for (const name of [...production.directors, ...production.writers, ...production.cast]) {
      expect(meta).toContain(name);
    }

    // Controls reflect the offline state.
    await expect(page.locator('[data-trailer-control="playpause"]')).toHaveText('OFFLINE');
    await expect(page.locator('[data-trailer-control="mute"]')).toHaveText('SOUND');
    await expect(page.locator('[data-trailer-control="fullscreen"]')).toHaveText('MAXIMIZE');
    await expect(page.locator('[data-trailer-time]')).toHaveText('00:00 / 00:00');
    await expect(page.locator('[data-trailer-unmute]')).toHaveText('TAP FOR SOUND');
  });

  test('closes via the CLOSE control and restores page interactivity', async ({ page }) => {
    await openLightbox(page);
    const lightbox = page.locator('[data-trailer-lightbox]');

    await page.locator('[data-trailer-close]').click({ force: true });
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
    await expect(page.locator('html')).not.toHaveAttribute('data-trailer-open', 'true');
    await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(0);

    // The page can scroll/interact again (the runtime releases the lock).
    await expect(page.locator('[data-trailer-lightbox]')).not.toBeFocused();
  });

  test('closes with Escape', async ({ page }) => {
    await openLightbox(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute(
      'data-trailer-status',
      'closed'
    );
  });

  test('play/pause and sound controls are inert-but-stable when offline', async ({
    page,
    runtimeErrors,
  }) => {
    await openLightbox(page);
    const lightbox = page.locator('[data-trailer-lightbox]');
    const playPause = page.locator('[data-trailer-control="playpause"]');
    const mute = page.locator('[data-trailer-control="mute"]');

    // There is no player to drive: the control says so and activating it
    // changes nothing and breaks nothing.
    await expect(playPause).toHaveText('OFFLINE');
    await expect(lightbox).toHaveAttribute('data-trailer-muted', 'false');
    await playPause.click({ force: true });
    await mute.click({ force: true });
    await page.keyboard.press('k');
    await page.keyboard.press('m');

    await expect(playPause).toHaveText('OFFLINE');
    await expect(mute).toHaveText('SOUND');
    await expect(lightbox).toHaveAttribute('data-trailer-muted', 'false');
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'open');
    await expect(page.locator('.trailer-lightbox__offline-notice')).toHaveCount(1);
    expect(runtimeErrors.pageErrors).toEqual([]);

    // The overlay is still fully functional afterwards.
    await page.keyboard.press('Escape');
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
  });

  test('maximize toggles the fullscreen layout state and restores it', async ({ page }) => {
    await openLightbox(page);
    const lightbox = page.locator('[data-trailer-lightbox]');
    const fullscreen = page.locator('[data-trailer-control="fullscreen"]');

    await expect(lightbox).toHaveAttribute('data-trailer-fullscreen', 'false');
    await expect(fullscreen).toHaveText('MAXIMIZE');

    await fullscreen.click({ force: true });
    await expect(lightbox).toHaveAttribute('data-trailer-fullscreen', 'true');
    await expect(fullscreen).toHaveText('MINIMIZE');

    await fullscreen.click({ force: true });
    await expect(lightbox).toHaveAttribute('data-trailer-fullscreen', 'false');
    await expect(fullscreen).toHaveText('MAXIMIZE');
  });

  test('repeated open/close does not duplicate overlays, listeners or frames', async ({
    page,
    runtimeErrors,
  }) => {
    for (let cycle = 0; cycle < 3; cycle += 1) {
      await openLightbox(page);
      await expect(page.locator('[data-trailer-lightbox]')).toHaveCount(1);
      await expect(page.locator('[data-trailer-frame]')).toHaveCount(1);
      await page.locator('[data-trailer-close]').click({ force: true });
      await expect(page.locator('[data-trailer-lightbox]')).toHaveAttribute(
        'data-trailer-status',
        'closed'
      );
    }

    await openLightbox(page);
    await expect(page.locator('[data-trailer-lightbox]')).toHaveCount(1);
    // Exactly one keyboard/popstate-owned overlay remains after all cycles.
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const w = window as unknown as { __a24TrailerPopState?: unknown };
          return typeof w.__a24TrailerPopState;
        })
      )
      .toBe('function');
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('a click on the trigger while the lightbox is closing never creates a second overlay', async ({
    page,
    runtimeErrors,
  }) => {
    await openLightbox(page);
    const lightbox = page.locator('[data-trailer-lightbox]');

    // Close and click the trigger again at once, before the close has finished.
    await page.locator('[data-trailer-close]').click({ force: true });
    await page.locator('[data-trailer-src]').click({ force: true });

    // The in-flight close wins and the state machine ends in a clean state…
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
    await expect(lightbox).toHaveCount(1);
    await expect(page.locator('[data-trailer-frame]')).toHaveCount(1);
    await expect(page.locator('.trailer-lightbox__offline-notice')).toHaveCount(0);

    // …from which the trigger works normally again.
    await openLightbox(page);
    await expect(lightbox).toHaveCount(1);
    await expect(page.locator('[role="dialog"]')).toHaveCount(1);
    await expect(lightbox).toHaveAttribute('aria-modal', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-trailer-open', 'true');
    await page.keyboard.press('Escape');
    await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('the offline notice and state are correct on every open', async ({ page, runtimeErrors }) => {
    const notice = page.locator('.trailer-lightbox__offline-notice');
    const lightbox = page.locator('[data-trailer-lightbox]');
    const playPause = page.locator('[data-trailer-control="playpause"]');

    for (let cycle = 0; cycle < 3; cycle += 1) {
      await openLightbox(page);
      await expect(notice, `open #${cycle + 1}`).toHaveCount(1);
      await expect(notice).toContainText('EXTERNAL STREAM UNAVAILABLE OFFLINE');
      await expect(notice).toContainText(YOUTUBE_ID);
      await expect(playPause).toHaveText('OFFLINE');
      // The failed embed is removed when the offline notice replaces it.
      await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(0);
      await expect(page.locator('[role="dialog"]')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
      await expect(notice).toHaveCount(0);
    }
    expect(runtimeErrors.pageErrors).toEqual([]);
  });
});

test.describe('trailer lightbox — real integration (@network)', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Chromium-only real-network smoke test'
  );

  /**
   * The only test that talks to the real YouTube. What YouTube then does is
   * outside the application's control: from a data-centre address and a
   * headless browser it may refuse to play (the first CI run did exactly
   * that). The runtime's documented reaction to a player error, or to a video
   * that does not start in time, is to close the lightbox again.
   *
   * So this test asserts the application's side of the integration exactly —
   * the real API script loads, the configured video is requested with the
   * right parameters, the lightbox starts opening — and then requires one of
   * the two legitimate outcomes, each with its own consistency checks. Which
   * one happened is recorded (test annotation, and a notice in GitHub
   * Actions); it is never silently assumed to be "played".
   */
  test('opens against the real YouTube embed when network is available', async ({
    page,
    runtimeErrors,
  }, testInfo) => {
    test.setTimeout(180_000);
    let reachable = true;
    try {
      const probe = await page.request.get('https://www.youtube.com/generate_204', {
        timeout: 30_000,
      });
      reachable = probe.status() < 500;
    } catch {
      reachable = false;
    }
    test.skip(!reachable, 'outbound internet to YouTube is not available in this environment');

    // Record what the real player tells the page (its postMessage protocol)
    // and every status the lightbox goes through.
    await page.addInitScript(() => {
      const record = {
        player: [] as Array<{ event: string; info: unknown }>,
        statuses: [] as string[],
      };
      (window as unknown as { __a24Integration: typeof record }).__a24Integration = record;
      window.addEventListener('message', (event) => {
        if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(event.origin)) return;
        try {
          const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (data && ['onReady', 'onError', 'onStateChange'].includes(data.event)) {
            record.player.push({ event: data.event, info: data.info ?? null });
          }
        } catch {
          /* not a player message */
        }
      });
      document.addEventListener('DOMContentLoaded', () => {
        new MutationObserver(() => {
          const status = document
            .querySelector('[data-trailer-lightbox]')
            ?.getAttribute('data-trailer-status');
          if (status && record.statuses[record.statuses.length - 1] !== status) {
            record.statuses.push(status);
          }
        }).observe(document.documentElement, {
          subtree: true,
          attributes: true,
          attributeFilter: ['data-trailer-status'],
        });
      });
    });
    const integration = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __a24Integration: {
                player: Array<{ event: string; info: unknown }>;
                statuses: string[];
              };
            }
          ).__a24Integration
      );

    await gotoRoute(page, PRODUCTION, { gallery: false });
    const lightbox = page.locator('[data-trailer-lightbox]');
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();

    const apiResponse = page.waitForResponse(
      (response) => response.url().startsWith('https://www.youtube.com/iframe_api'),
      { timeout: 60_000 }
    );
    const embedRequest = page.waitForRequest(
      (request) =>
        request.url().startsWith(`https://www.youtube-nocookie.com/embed/${YOUTUBE_ID}`),
      { timeout: 60_000 }
    );
    await trigger.click();

    // 1. The application's side of the contract, against the real service.
    expect((await apiResponse).status(), 'the real IFrame API script loads').toBe(200);
    const embed = new URL((await embedRequest).url());
    expect(embed.pathname).toBe(`/embed/${YOUTUBE_ID}`);
    expect(embed.searchParams.get('enablejsapi')).toBe('1');
    expect(embed.searchParams.get('autoplay')).toBe('1');
    expect(embed.searchParams.get('controls')).toBe('0');
    expect(embed.searchParams.get('origin')).toBe(new URL(page.url()).origin);
    await expect
      .poll(async () => (await integration()).statuses, {
        message: 'the click starts opening the lightbox',
      })
      .toContain('opening');

    // 2. What YouTube made of it: the trailer plays, or the app backs out.
    let outcome = '';
    await expect
      .poll(
        async () => {
          if ((await lightbox.getAttribute('data-trailer-playing')) === 'true') outcome = 'playing';
          else if ((await lightbox.getAttribute('data-trailer-status')) === 'closed')
            outcome = 'closed';
          return outcome;
        },
        { timeout: 90_000, message: 'the trailer plays or the lightbox closes itself' }
      )
      .toMatch(/^(playing|closed)$/);

    const seen = await integration();
    const playerErrors = seen.player.filter((message) => message.event === 'onError');
    const started = seen.player.some(
      (message) => message.event === 'onStateChange' && message.info === 1
    );
    const summary =
      `outcome=${outcome}; lightbox statuses=${seen.statuses.join('>')}; ` +
      `player messages=${JSON.stringify(seen.player)}`;
    testInfo.annotations.push({ type: 'real-youtube', description: summary });
    if (process.env.GITHUB_ACTIONS) {
      // Workflow command: surfaces the outcome on the run without failing it.
      console.log(`::notice title=Real YouTube integration::${summary}`);
    }

    if (outcome === 'playing') {
      expect(started, 'the player reported PLAYING').toBe(true);
      expect(playerErrors, 'a playing trailer reported no player error').toEqual([]);
      await expect(lightbox).toHaveAttribute('data-trailer-status', 'open');
      await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(lightbox).toHaveAttribute('data-trailer-status', 'closed');
    } else {
      // The app closed the lightbox on its own. That is only correct if the
      // trailer never started: it must not close a playing video.
      expect(started, 'the lightbox did not close a trailer that was playing').toBe(false);
      expect(seen.statuses).toEqual(expect.arrayContaining(['opening', 'closing', 'closed']));
    }

    // 3. Either way the page is left clean and usable.
    await expect(lightbox).toHaveCount(1);
    await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-trailer-open', 'true');
    await expect(trigger).toBeVisible();
    expect(runtimeErrors.pageErrors).toEqual([]);
  });
});
