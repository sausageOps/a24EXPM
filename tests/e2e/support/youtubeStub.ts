/**
 * Controlled stand-in for YouTube, installed with network interception.
 *
 * The trailer lightbox talks to exactly two third-party endpoints:
 *   https://www.youtube.com/iframe_api              (the IFrame Player API script)
 *   https://www.youtube-nocookie.com/embed/<id>?…   (the player document)
 * Both are fulfilled locally so tests are deterministic and need no internet.
 *
 * What is replaced is ONLY the third party. Everything under test is real: the
 * application's own lightbox state machine, its control labels, attributes,
 * keyboard handling, time display and teardown all run unmodified against a
 * player that behaves like the documented YT.Player contract (onReady,
 * onStateChange, playVideo/pauseVideo, mute/unMute, seekTo, getDuration …).
 * The stub records every call the application makes, so tests can assert that
 * a click on PAUSE really instructed the player to pause.
 *
 * This proves nothing about YouTube itself — the @network test in
 * trailer-lightbox.spec.ts covers the real integration when internet exists.
 */
import type { Page } from '@playwright/test';

export const STUB_DURATION_SECONDS = 125;

export interface PlayerCall {
  player: number;
  method: string;
  args: unknown[];
}

/** Runs in the page as the body of https://www.youtube.com/iframe_api. */
const IFRAME_API_SOURCE = `(() => {
  const PlayerState = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  const calls = (window.__ytCalls = window.__ytCalls || []);
  const players = (window.__ytPlayers = window.__ytPlayers || []);
  class Player {
    constructor(target, options) {
      this.id = players.length + 1;
      this.iframe = typeof target === 'string' ? document.getElementById(target) : target;
      this.events = (options && options.events) || {};
      this.state = PlayerState.UNSTARTED;
      this.muted = false;
      this.volume = 100;
      this.time = 0;
      this.destroyed = false;
      this.startedAt = 0;
      players.push(this);
      calls.push({ player: this.id, method: 'constructor', args: [this.iframe ? this.iframe.src : null] });
      setTimeout(() => {
        if (!this.destroyed && this.events.onReady) this.events.onReady({ target: this });
      }, 30);
    }
    _log(method, args) { calls.push({ player: this.id, method, args: Array.from(args) }); }
    _set(state) {
      if (this.destroyed) return;
      if (state === PlayerState.PLAYING && this.state !== PlayerState.PLAYING) this.startedAt = performance.now();
      if (state !== PlayerState.PLAYING && this.state === PlayerState.PLAYING) {
        this.time += (performance.now() - this.startedAt) / 1000;
      }
      this.state = state;
      setTimeout(() => {
        if (!this.destroyed && this.events.onStateChange) this.events.onStateChange({ target: this, data: state });
      }, 0);
    }
    playVideo() { this._log('playVideo', arguments); this._set(PlayerState.PLAYING); }
    pauseVideo() { this._log('pauseVideo', arguments); this._set(PlayerState.PAUSED); }
    stopVideo() { this._log('stopVideo', arguments); this._set(PlayerState.CUED); }
    mute() { this._log('mute', arguments); this.muted = true; }
    unMute() { this._log('unMute', arguments); this.muted = false; }
    isMuted() { return this.muted; }
    setVolume(value) { this._log('setVolume', arguments); this.volume = value; }
    getVolume() { return this.volume; }
    seekTo(seconds) { this._log('seekTo', arguments); this.time = seconds; this.startedAt = performance.now(); }
    getPlayerState() { return this.state; }
    getDuration() { return ${STUB_DURATION_SECONDS}; }
    getCurrentTime() {
      const running = this.state === PlayerState.PLAYING ? (performance.now() - this.startedAt) / 1000 : 0;
      return Math.min(${STUB_DURATION_SECONDS}, this.time + running);
    }
    getVideoLoadedFraction() { return 1; }
    getIframe() { return this.iframe; }
    destroy() { this._log('destroy', arguments); this.destroyed = true; }
    /** Test hook: simulate the video reaching its end. */
    __end() { this._set(PlayerState.ENDED); }
  }
  window.YT = { Player, PlayerState, loaded: 1, ready: (fn) => fn() };
  if (typeof window.onYouTubeIframeAPIReady === 'function') window.onYouTubeIframeAPIReady();
})();`;

const EMBED_DOCUMENT =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Stub player</title></head>' +
  '<body style="margin:0;background:#000"></body></html>';

export interface YoutubeStub {
  /** URLs of player documents the application requested. */
  embedRequests: string[];
  /** Number of times the IFrame API script was requested. */
  apiRequests: () => number;
  /** Every call the application made on a player, in order. */
  calls: () => Promise<PlayerCall[]>;
  /** Names of the methods called on a player (constructor excluded). */
  methods: (player?: number) => Promise<string[]>;
  /** Simulate the newest player reaching the end of the video. */
  endVideo: () => Promise<void>;
}

/**
 * Fulfil YouTube locally. Any other request to a Google/YouTube media host is
 * aborted, so an unexpected third-party dependency fails loudly instead of
 * silently reaching the internet.
 */
export async function installYoutubeStub(page: Page): Promise<YoutubeStub> {
  const embedRequests: string[] = [];
  let apiRequestCount = 0;

  await page.route(
    /https?:\/\/(?:[a-z0-9-]+\.)*(?:youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com|gstatic\.com|google\.com|doubleclick\.net|googlesyndication\.com|google-analytics\.com)\/.*/i,
    async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'www.youtube.com' && url.pathname === '/iframe_api') {
        apiRequestCount += 1;
        await route.fulfill({
          status: 200,
          contentType: 'text/javascript; charset=utf-8',
          body: IFRAME_API_SOURCE,
        });
        return;
      }
      if (url.hostname === 'www.youtube-nocookie.com' && url.pathname.startsWith('/embed/')) {
        embedRequests.push(url.toString());
        await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: EMBED_DOCUMENT });
        return;
      }
      await route.abort('blockedbyclient');
    }
  );

  const calls = () =>
    page.evaluate(
      () => ((window as unknown as { __ytCalls?: PlayerCall[] }).__ytCalls ?? []).map((call) => ({ ...call }))
    );

  return {
    embedRequests,
    apiRequests: () => apiRequestCount,
    calls,
    methods: async (player) =>
      (await calls())
        .filter((call) => call.method !== 'constructor' && (player === undefined || call.player === player))
        .map((call) => call.method),
    endVideo: () =>
      page.evaluate(() => {
        const players = (window as unknown as { __ytPlayers?: Array<{ __end: () => void }> }).__ytPlayers ?? [];
        players[players.length - 1]?.__end();
      }),
  };
}
