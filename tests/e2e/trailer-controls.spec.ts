/**
 * Trailer lightbox controls against a controlled player.
 *
 * YouTube (and only YouTube) is replaced through network interception — see
 * support/youtubeStub.ts. The application's lightbox runs unmodified, so these
 * tests assert its real state machine: the source it requests, play/pause,
 * sound, maximize/minimize, keyboard shortcuts, the time display, closing, the
 * end of the video, and that repeated use leaves exactly one overlay and no
 * leaked players.
 */
import { test, expect, gotoRoute } from './support/fixtures';
import { installYoutubeStub, STUB_DURATION_SECONDS, type YoutubeStub } from './support/youtubeStub';

const SLUG = 'tony';
const ROUTE = `/production/${SLUG}`;

let youtube: YoutubeStub;

const lightbox = (page: import('@playwright/test').Page) => page.locator('[data-trailer-lightbox]');
const control = (page: import('@playwright/test').Page, name: 'playpause' | 'mute' | 'fullscreen') =>
  page.locator(`[data-trailer-control="${name}"]`);

async function openTrailer(page: import('@playwright/test').Page): Promise<void> {
  const trigger = page.locator('[data-trailer-src]');
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'open');
  // "Playing" is reported by the player, not assumed by the UI.
  await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'true');
}

async function closeTrailer(page: import('@playwright/test').Page): Promise<void> {
  await page.locator('[data-trailer-close]').click({ force: true });
  await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'closed');
}

test.describe('trailer lightbox — controlled player', () => {
  test.beforeEach(async ({ page }) => {
    youtube = await installYoutubeStub(page);
    await gotoRoute(page, ROUTE, { gallery: false });
    await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'not-active');
  });

  test('requests the configured video with the privacy-enhanced embed parameters', async ({
    page,
    catalog,
    baseURL,
  }) => {
    const production = catalog.bySlug(SLUG);
    expect(production.youtubeId, 'fixture record must have a YouTube trailer').toBeTruthy();
    await openTrailer(page);

    const frame = page.locator('[data-trailer-frame] iframe');
    await expect(frame).toHaveCount(1);
    const src = new URL((await frame.getAttribute('src')) as string);
    expect(src.origin).toBe('https://www.youtube-nocookie.com');
    expect(src.pathname).toBe(`/embed/${production.youtubeId}`);
    expect(Object.fromEntries(src.searchParams)).toMatchObject({
      autoplay: '1',
      controls: '0',
      rel: '0',
      playsinline: '1',
      disablekb: '1',
      fs: '0',
      enablejsapi: '1',
      origin: new URL(baseURL as string).origin,
    });
    await expect(frame).toHaveAttribute('title', 'Trailer');
    await expect(frame).toHaveAttribute('allow', /autoplay/);
    await expect(frame).toHaveAttribute('tabindex', '-1');

    // Exactly one player document and one API script were requested.
    expect(youtube.embedRequests).toHaveLength(1);
    expect(youtube.embedRequests[0]).toContain(`/embed/${production.youtubeId}?`);
    expect(youtube.apiRequests()).toBe(1);

    // Dialog semantics and the production's credits inside the overlay.
    await expect(lightbox(page)).toHaveAttribute('role', 'dialog');
    await expect(lightbox(page)).toHaveAttribute('aria-modal', 'true');
    await expect(lightbox(page)).toHaveAttribute('aria-label', /Trailer/i);
    const meta = (await page.locator('[data-trailer-meta]').innerText()).replace(/\s+/g, ' ');
    for (const name of production.directors) expect(meta).toContain(name);
  });

  test('PAUSE pauses the player and PLAY resumes it', async ({ page }) => {
    await openTrailer(page);
    const playPause = control(page, 'playpause');
    await expect(playPause).toHaveText('PAUSE');

    await playPause.click({ force: true });
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'false');
    await expect(playPause).toHaveText('PLAY');
    expect((await youtube.methods()).filter((m) => m === 'pauseVideo')).toHaveLength(1);

    const playsBefore = (await youtube.methods()).filter((m) => m === 'playVideo').length;
    await playPause.click({ force: true });
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'true');
    await expect(playPause).toHaveText('PAUSE');
    expect((await youtube.methods()).filter((m) => m === 'playVideo')).toHaveLength(playsBefore + 1);
  });

  test('Space and K toggle playback from the keyboard', async ({ page }) => {
    await openTrailer(page);
    await page.keyboard.press('Space');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'false');
    await expect(control(page, 'playpause')).toHaveText('PLAY');
    await page.keyboard.press('k');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'true');
    await expect(control(page, 'playpause')).toHaveText('PAUSE');
    // Space must not have scrolled the page behind the modal.
    expect(await lightbox(page).getAttribute('data-trailer-status')).toBe('open');
  });

  test('SOUND mutes and unmutes the player (button and M key)', async ({ page }) => {
    await openTrailer(page);
    await expect(lightbox(page)).toHaveAttribute('data-trailer-muted', 'false');
    // Opening starts with sound: the app unmutes and sets its volume first.
    expect(await youtube.methods()).toEqual(expect.arrayContaining(['unMute', 'setVolume', 'playVideo']));

    const mutesBefore = (await youtube.methods()).filter((m) => m === 'mute').length;
    await control(page, 'mute').click({ force: true });
    await expect(lightbox(page)).toHaveAttribute('data-trailer-muted', 'true');
    expect((await youtube.methods()).filter((m) => m === 'mute')).toHaveLength(mutesBefore + 1);

    const unmutesBefore = (await youtube.methods()).filter((m) => m === 'unMute').length;
    await page.keyboard.press('m');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-muted', 'false');
    expect((await youtube.methods()).filter((m) => m === 'unMute')).toHaveLength(unmutesBefore + 1);
  });

  test('MAXIMIZE / MINIMIZE toggle the fullscreen layout (button and F key)', async ({ page }) => {
    await openTrailer(page);
    const fullscreen = control(page, 'fullscreen');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-fullscreen', 'false');
    await expect(fullscreen).toHaveText('MAXIMIZE');

    await fullscreen.click({ force: true });
    await expect(lightbox(page)).toHaveAttribute('data-trailer-fullscreen', 'true');
    await expect(fullscreen).toHaveText('MINIMIZE');
    // Playback is not interrupted by a layout change.
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'true');

    await page.keyboard.press('f');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-fullscreen', 'false');
    await expect(fullscreen).toHaveText('MAXIMIZE');
  });

  test('shows elapsed time against the duration reported by the player', async ({ page }) => {
    await openTrailer(page);
    const minutes = String(Math.floor(STUB_DURATION_SECONDS / 60)).padStart(2, '0');
    const seconds = String(STUB_DURATION_SECONDS % 60).padStart(2, '0');
    const time = page.locator('[data-trailer-time]');
    await expect(time).toHaveText(new RegExp(`^\\d{2}:\\d{2} / ${minutes}:${seconds}$`));

    // Seeking forward with the keyboard asks the player to seek.
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await youtube.methods()).includes('seekTo')).toBe(true);
    const seek = (await youtube.calls()).find((call) => call.method === 'seekTo');
    expect(Number(seek?.args[0])).toBeGreaterThan(0);
    expect(Number(seek?.args[0])).toBeLessThanOrEqual(STUB_DURATION_SECONDS);
  });

  test('CLOSE destroys the player and removes the frame', async ({ page }) => {
    await openTrailer(page);
    await expect(page.locator('html')).toHaveAttribute('data-trailer-open', 'true');
    await closeTrailer(page);

    await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-trailer-open', 'true');
    const methods = await youtube.methods(1);
    expect(methods.filter((m) => m === 'destroy')).toHaveLength(1);
    // The player is silenced and stopped before it is torn down.
    expect(methods.indexOf('pauseVideo')).toBeGreaterThan(-1);
    expect(methods.lastIndexOf('pauseVideo')).toBeLessThan(methods.indexOf('destroy'));
  });

  test('opened from the keyboard, closing returns focus to the trigger', async ({ page }) => {
    const trigger = page.locator('[data-trailer-src]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'open');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'true');

    await page.keyboard.press('Escape');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'closed');
    await expect(trigger).toBeFocused();
  });

  test('Escape closes the lightbox and destroys the player', async ({ page }) => {
    await openTrailer(page);
    await page.keyboard.press('Escape');
    await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'closed');
    await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(0);
    expect((await youtube.methods(1)).filter((m) => m === 'destroy')).toHaveLength(1);
  });

  test('the lightbox closes itself when the video ends', async ({ page }) => {
    await openTrailer(page);
    await youtube.endVideo();
    await expect(lightbox(page)).toHaveAttribute('data-trailer-status', 'closed');
    await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(0);
  });

  test('repeated opening and closing never duplicates overlays, frames or players', async ({
    page,
    runtimeErrors,
  }) => {
    const cycles = 4;
    for (let cycle = 1; cycle <= cycles; cycle += 1) {
      await openTrailer(page);
      await expect(lightbox(page)).toHaveCount(1);
      await expect(page.locator('[role="dialog"]')).toHaveCount(1);
      await expect(page.locator('[data-trailer-frame] iframe')).toHaveCount(1);
      await expect(page.locator('iframe')).toHaveCount(1);
      await closeTrailer(page);
      await expect(page.locator('iframe')).toHaveCount(0);
    }

    const calls = await youtube.calls();
    const created = calls.filter((call) => call.method === 'constructor');
    const destroyed = calls.filter((call) => call.method === 'destroy');
    expect(created, 'one player per opening').toHaveLength(cycles);
    expect(destroyed.map((call) => call.player).sort(), 'every player destroyed exactly once').toEqual(
      created.map((call) => call.player).sort()
    );
    // The API script is loaded once and reused, the player document once per opening.
    expect(youtube.apiRequests()).toBe(1);
    expect(youtube.embedRequests).toHaveLength(cycles);

    // After all cycles one click still produces exactly one state change:
    // a duplicated listener would toggle twice and leave the player playing.
    await openTrailer(page);
    await control(page, 'playpause').click({ force: true });
    await expect(lightbox(page)).toHaveAttribute('data-trailer-playing', 'false');
    await expect(control(page, 'playpause')).toHaveText('PLAY');
    const last = cycles + 1;
    expect((await youtube.methods(last)).filter((m) => m === 'pauseVideo')).toHaveLength(1);
    expect(runtimeErrors.pageErrors).toEqual([]);
  });

  test('needs no third-party request other than the two YouTube endpoints', async ({
    page,
    runtimeErrors,
    baseURL,
  }) => {
    await openTrailer(page);
    await closeTrailer(page);
    const origin = new URL(baseURL as string).origin;
    const aborted = runtimeErrors.failedRequests.filter((entry) => !entry.includes(origin));
    expect(aborted, 'no advertising/analytics/extra media request may be required').toEqual([]);
  });
});
