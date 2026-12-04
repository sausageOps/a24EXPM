/**
 * Portable Chromium launcher for the Playwright suite.
 *
 * Resolution order:
 *   1. PLAYWRIGHT_CHROMIUM_EXECUTABLE — an explicit binary.
 *   2. Playwright's own managed browser, when installed
 *      (`npx playwright install chromium`) and neither `forceBundled` nor
 *      PLAYWRIGHT_USE_BUNDLED_CHROMIUM=1 is set.
 *   3. The npm-delivered, version-pinned `@sparticuz/chromium` binary. It
 *      needs no browser download (works where the Playwright CDN is blocked)
 *      and is the same binary on every machine, which is why CI and the visual
 *      project use it. Shared libraries and SwiftShader are extracted from the
 *      package into a temp directory.
 *
 * The resolver is synchronous so playwright.config.ts can use it directly.
 */
import fs from 'node:fs';
import { chromium as playwrightChromium } from '@playwright/test';
import {
  BUNDLED_CHROMIUM_ARGS,
  bundledChromiumEnv,
  ensureBundledChromium,
} from './chromiumBinary.ts';

export const TEST_VIEWPORT = { width: 1440, height: 900 } as const;
export const DEVICE_SCALE_FACTOR = 1;

export interface ResolvedBrowser {
  /** Omitted when Playwright's own managed browser should be used. */
  executablePath?: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
  /** Human-readable description used in reports. */
  source: 'env-override' | 'playwright-managed' | 'sparticuz-bundled';
}

function playwrightManagedExecutable(): string | undefined {
  try {
    const candidate = playwrightChromium.executablePath();
    return candidate && fs.existsSync(candidate) ? candidate : undefined;
  } catch {
    return undefined;
  }
}

export interface ResolveOptions {
  /**
   * Always use the version-pinned npm-delivered Chromium, even when a
   * Playwright-managed browser is installed. Used by the visual project so
   * screenshots are produced by the exact binary that produced the baselines.
   */
  forceBundled?: boolean;
}

export function resolveBrowser(options: ResolveOptions = {}): ResolvedBrowser {
  const forced = (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? '').trim();
  if (forced) {
    return {
      executablePath: forced,
      args: BUNDLED_CHROMIUM_ARGS,
      env: bundledChromiumEnv(),
      source: 'env-override',
    };
  }

  const preferBundled =
    options.forceBundled === true || process.env.PLAYWRIGHT_USE_BUNDLED_CHROMIUM === '1';
  const managed = preferBundled ? undefined : playwrightManagedExecutable();
  if (managed) {
    return { args: [], source: 'playwright-managed' };
  }

  const info = ensureBundledChromium();
  if (!fs.existsSync(info.executablePath)) {
    throw new Error(
      'No Chromium browser is available. Run `npx playwright install chromium` ' +
        'or install the @sparticuz/chromium dev dependency for restricted environments.'
    );
  }
  return {
    executablePath: info.executablePath,
    args: BUNDLED_CHROMIUM_ARGS,
    env: bundledChromiumEnv(),
    source: 'sparticuz-bundled',
  };
}

/** True when any Chromium can be launched in this environment. */
export function browserAvailable(): boolean {
  try {
    const resolved = resolveBrowser();
    return resolved.source === 'playwright-managed' || Boolean(resolved.executablePath);
  } catch {
    return false;
  }
}