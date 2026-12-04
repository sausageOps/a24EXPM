import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { DEVICE_SCALE_FACTOR, resolveBrowser, TEST_VIEWPORT } from './tests/e2e/support/browser';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * End-to-end / visual / accessibility suite.
 *
 * The suite always runs against the real application. The webServer block
 * builds the production bundle and starts `server.mjs` on :4174 (a dedicated
 * test port so it never collides with a developer's `npm run dev` on :3000).
 * Set PLAYWRIGHT_BASE_URL to test an already-running server instead.
 *
 * Browser selection is delegated to tests/e2e/support/browser.ts:
 *   - Playwright-managed Chromium when installed (developer machines).
 *   - the version-pinned npm-delivered Chromium otherwise, and always in CI
 *     (PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1) and for the `visual` project.
 */
const PORT = Number(process.env.PLAYWRIGHT_PORT || 4174);
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${PORT}`;
const browser = resolveBrowser();
const visualBrowser = resolveBrowser({ forceBundled: true });
const isCI = Boolean(process.env.CI);

export const TEST_ARTIFACT_DIR = path.join(__dirname, 'test-results');
export const VISUAL_BASELINE_DIR = path.join(__dirname, 'tests', 'visual-baselines');

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.spec\.ts/,
  outputDir: path.join(TEST_ARTIFACT_DIR, 'playwright'),
  snapshotDir: VISUAL_BASELINE_DIR,
  // One flat, reviewable directory: tests/visual-baselines/<name>.png
  snapshotPathTemplate: '{snapshotDir}/{arg}{ext}',
  fullyParallel: false,
  workers: isCI ? 2 : 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // Generous limits: the Three.js scenes render through a software GL
  // implementation (SwiftShader) in CI and sandboxes, where a single frame of
  // the disc gallery can take seconds. Assertions poll, so a fast machine
  // never waits this long.
  timeout: 180_000,
  expect: {
    timeout: 30_000,
    toHaveScreenshot: {
      // Small tolerance for software-renderer and font-hinting differences.
      // Baselines are only updated deliberately via `npm run test:visual:update`.
      maxDiffPixelRatio: 0.01,
      threshold: 0.2,
      animations: 'disabled',
    },
  },
  reporter: isCI
    ? [
        ['list'],
        // Failed tests become check-run annotations (title, location, error),
        // so a red run can be diagnosed from the pull request and the GitHub
        // API without downloading logs or artifacts.
        ['github'],
        ['junit', { outputFile: path.join(TEST_ARTIFACT_DIR, 'playwright', 'junit.xml') }],
        ['html', { outputFolder: path.join(TEST_ARTIFACT_DIR, 'playwright-report'), open: 'never' }],
      ]
    : [
        ['list'],
        ['html', { outputFolder: path.join(TEST_ARTIFACT_DIR, 'playwright-report'), open: 'never' }],
      ],
  use: {
    baseURL: BASE_URL,
    viewport: { ...TEST_VIEWPORT },
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
    // Deterministic locale/time/motion. Individual specs override these only
    // where the behaviour under test demands it (responsive, reduced motion).
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'no-preference',
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    // Failure diagnostics: every failing test keeps a trace (DOM snapshots,
    // console, network, sources — open with `npx playwright show-trace`) and a
    // screenshot of the page at the moment of failure. The trace's continuous
    // screencast is disabled: capturing frames of a software-rendered WebGL
    // scene costs seconds per frame and made every test several times slower.
    trace: { mode: 'retain-on-failure', screenshots: false, snapshots: true, sources: true },
    screenshot: 'only-on-failure',
    video: 'off',
    launchOptions: {
      executablePath: browser.executablePath,
      args: browser.args,
      env: browser.env,
      headless: true,
    },
  },
  projects: [
    {
      // Functional, responsive, reduced-motion and accessibility tests.
      name: 'chromium-desktop',
      testIgnore: /visual\.spec\.ts$/,
      // Every test opens its own page and shares no state, so tests may be
      // distributed individually. This matters for CI sharding: with whole
      // files as the unit, 11 files of very different sizes left one of the
      // six shards without any test (it "passed" having run nothing).
      fullyParallel: true,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { ...TEST_VIEWPORT },
        deviceScaleFactor: DEVICE_SCALE_FACTOR,
      },
    },
    {
      // Screenshot comparisons. Always the version-pinned bundled Chromium, so
      // pixels come from the same binary that produced the committed baselines
      // regardless of which browser the machine has installed.
      name: 'visual',
      testMatch: /visual\.spec\.ts$/,
      // A screenshot comparison either matches or it does not: never retry.
      retries: 0,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { ...TEST_VIEWPORT },
        deviceScaleFactor: DEVICE_SCALE_FACTOR,
        launchOptions: {
          executablePath: visualBrowser.executablePath,
          args: visualBrowser.args,
          env: visualBrowser.env,
          headless: true,
        },
      },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'npm run build && node server.mjs',
        cwd: __dirname,
        url: `${BASE_URL}/`,
        timeout: 180_000,
        reuseExistingServer: !isCI,
        env: {
          ...process.env,
          PORT: String(PORT),
          HOST: '127.0.0.1',
        },
        stdout: 'pipe',
        stderr: 'pipe',
      },
});

/** Console-visible note so a run never silently uses an unexpected browser. */
if (!isCI) {
  // eslint-disable-next-line no-console
  console.log(
    `[playwright] baseURL=${BASE_URL} browser=${browser.source}` +
      (browser.executablePath ? ` (${browser.executablePath})` : '')
  );
}
