#!/usr/bin/env node
/**
 * Reproducible production performance baseline.
 *
 * Builds nothing itself; run against a production `dist/` via `npm run
 * perf:baseline` (which builds first) or point PERFORMANCE_BASE_URL at an
 * already-running `server.mjs`.
 *
 * Defaults: five cold-cache samples (fresh browser context) and five
 * warm-cache samples (same context, primed then reloaded) for each route,
 * Chromium with the repository's pinned software-WebGL configuration,
 * 1440x900 viewport and device scale factor 1.
 *
 * Raw samples and summary statistics are written to test-results/. These are
 * lab diagnostics, not a performance budget or real-GPU benchmark.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  DEVICE_SCALE_FACTOR,
  TEST_VIEWPORT,
  resolveBrowser,
} from '../tests/e2e/support/browser.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ROUTES = (process.env.PERFORMANCE_ROUTES || '/,/television,/production/tony,/definitely-not-a-route')
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean);
const RUNS = Math.max(1, Number(process.env.PERFORMANCE_RUNS || 5));
const SETTLING_MS = Math.max(0, Number(process.env.PERFORMANCE_SETTLING_MS || 2000));
const OUTPUT = process.env.PERFORMANCE_OUTPUT
  ? path.resolve(process.env.PERFORMANCE_OUTPUT)
  : path.join(ROOT, 'test-results', 'performance-baseline.json');
const EXTERNAL_BASE = (process.env.PERFORMANCE_BASE_URL || '').replace(/\/$/, '');

const browserInfo = resolveBrowser({ forceBundled: true });

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function rangeSummary(values) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return null;
  return {
    median: median(finite),
    min: Math.min(...finite),
    max: Math.max(...finite),
    values: finite,
  };
}

async function startServer() {
  if (EXTERNAL_BASE) return { base: EXTERNAL_BASE, stop: async () => {} };

  const port = 4300 + Math.floor(Math.random() * 500);
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  child.stderr.on('data', (chunk) => { log += chunk; });

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`server.mjs exited early:\n${log}`);
    try {
      const response = await fetch(`${base}/`, { method: 'HEAD' });
      if (response.status === 200) {
        return {
          base,
          stop: () => new Promise((resolve) => {
            if (child.exitCode !== null) return resolve();
            child.once('exit', resolve);
            child.kill('SIGTERM');
          }),
        };
      }
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill('SIGTERM');
  throw new Error(`server.mjs did not start:\n${log}`);
}

async function waitForAppReady(page, route) {
  const gallery = route === '/' || route === '/television';
  await page.waitForFunction(
    (expectGallery) => {
      if (document.documentElement.hasAttribute('data-preload')) return false;
      if (window.siteNavLoading === true) return false;
      const containers = document.querySelectorAll('[data-barba="container"]');
      if (containers.length !== 1) return false;
      if (!expectGallery) return true;
      const galleryEl = containers[0].querySelector('[data-disc-gallery]');
      if (!galleryEl) return false;
      return (
        galleryEl.getAttribute('data-disc-ready') === 'true' &&
        !galleryEl.hasAttribute('data-disc-preloading') &&
        !galleryEl.hasAttribute('data-disc-flight')
      );
    },
    gallery,
    { timeout: 90_000 },
  );
}

async function installObservers(page) {
  await page.addInitScript(() => {
    const state = {
      longTasks: [],
      lcp: [],
      cls: 0,
    };
    window.__a24Performance = state;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          state.longTasks.push({ startTime: entry.startTime, duration: entry.duration });
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      // Long Task API is Chromium-specific; other browsers leave it empty.
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const element = entry.element;
          state.lcp.push({
            startTime: entry.startTime,
            size: entry.size,
            url: entry.url || '',
            element: element
              ? {
                  tag: element.tagName,
                  id: element.id || '',
                  className: typeof element.className === 'string' ? element.className.slice(0, 160) : '',
                  text: (element.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100),
                }
              : null,
          });
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      // LCP is not available in every browser.
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) state.cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {
      // Layout Instability API is Chromium-specific.
    }
  });
}

function metricMap(metrics) {
  return Object.fromEntries(metrics.map((metric) => [metric.name, metric.value]));
}

function metricDelta(before, after, name) {
  const end = after[name];
  if (!Number.isFinite(end)) return null;
  const start = before[name];
  const delta = Number.isFinite(start) ? end - start : end;
  return (delta >= 0 ? delta : end) * 1000;
}

async function measurePage(page, cdp, route, base) {
  const responses = [];
  const onResponse = (response) => {
    const headers = response.headers();
    responses.push({
      url: response.url(),
      status: response.status(),
      resourceType: response.request().resourceType(),
      contentEncoding: headers['content-encoding'] || 'identity',
      contentLength: headers['content-length'] ? Number(headers['content-length']) : null,
      cacheControl: headers['cache-control'] || '',
    });
  };
  page.on('response', onResponse);
  const before = metricMap((await cdp.send('Performance.getMetrics')).metrics);
  let navigationResponse;
  try {
    navigationResponse = await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 90_000 });
    await waitForAppReady(page, route);
  } finally {
    // The response listener is removed after the settling window below.
  }
  const appReadyMs = await page.evaluate(() => performance.now());
  await page.waitForTimeout(SETTLING_MS);
  const after = metricMap((await cdp.send('Performance.getMetrics')).metrics);
  const browserData = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource').map((entry) => ({
      name: entry.name,
      initiatorType: entry.initiatorType,
      startTime: entry.startTime,
      duration: entry.duration,
      transferSize: entry.transferSize,
      encodedBodySize: entry.encodedBodySize,
      decodedBodySize: entry.decodedBodySize,
    }));
    const state = window.__a24Performance || { longTasks: [], lcp: [], cls: 0 };
    const memory = performance.memory
      ? {
          usedJSHeapSize: performance.memory.usedJSHeapSize,
          totalJSHeapSize: performance.memory.totalJSHeapSize,
          jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
        }
      : null;
    return {
      navigation: navigation ? navigation.toJSON() : null,
      paints: performance.getEntriesByType('paint').map((entry) => ({
        name: entry.name,
        startTime: entry.startTime,
      })),
      resources,
      longTasks: state.longTasks,
      lcpEntries: state.lcp,
      cls: state.cls,
      memory,
      domNodes: document.querySelectorAll('*').length,
      canvases: document.querySelectorAll('canvas').length,
      webglContexts: (() => {
        let contexts = 0;
        for (const canvas of document.querySelectorAll('canvas')) {
          try {
            if (canvas.getContext('webgl2') || canvas.getContext('webgl')) contexts += 1;
          } catch {
            // Ignore canvases owned by a different context type.
          }
        }
        return contexts;
      })(),
    };
  });
  page.off('response', onResponse);

  const navigation = browserData.navigation || {};
  const fcp = browserData.paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null;
  const lastLcp = browserData.lcpEntries.at(-1) || null;
  const longTaskTotal = browserData.longTasks.reduce((sum, entry) => sum + entry.duration, 0);
  const resourceTransfer = browserData.resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
  const resourceDecoded = browserData.resources.reduce((sum, entry) => sum + (entry.decodedBodySize || 0), 0);
  const byUrl = new Map();
  for (const entry of browserData.resources) {
    const entries = byUrl.get(entry.name) || [];
    entries.push(entry);
    byUrl.set(entry.name, entries);
  }
  const duplicateResources = [...byUrl.entries()]
    .filter(([, entries]) => entries.length > 1)
    .map(([url, entries]) => ({
      url,
      count: entries.length,
      transferSizes: entries.map((entry) => entry.transferSize),
    }));

  return {
    route,
    status: navigationResponse?.status() ?? null,
    contentEncoding: navigationResponse?.headers()['content-encoding'] || 'identity',
    appReadyMs,
    fcpMs: fcp,
    lcpMs: lastLcp?.startTime ?? null,
    lcpElement: lastLcp?.element ?? null,
    lcpUrl: lastLcp?.url ?? '',
    cls: browserData.cls,
    domContentLoadedMs: navigation.domContentLoadedEventEnd ?? null,
    domInteractiveMs: navigation.domInteractive ?? null,
    responseEndMs: navigation.responseEnd ?? null,
    loadMs: navigation.loadEventEnd ?? null,
    document: {
      transferSize: navigation.transferSize ?? null,
      encodedBodySize: navigation.encodedBodySize ?? null,
      decodedBodySize: navigation.decodedBodySize ?? null,
    },
    resourceTransferSize: resourceTransfer,
    resourceDecodedSize: resourceDecoded,
    totalTransferSize: (navigation.transferSize || 0) + resourceTransfer,
    resourceCount: browserData.resources.length,
    duplicateResources,
    longTasks: {
      count: browserData.longTasks.length,
      totalMs: longTaskTotal,
      maxMs: browserData.longTasks.reduce((max, entry) => Math.max(max, entry.duration), 0),
      entries: browserData.longTasks,
    },
    jsMetrics: {
      scriptMs: metricDelta(before, after, 'ScriptDuration'),
      taskMs: metricDelta(before, after, 'TaskDuration'),
      layoutMs: metricDelta(before, after, 'LayoutDuration'),
      recalcStyleMs: metricDelta(before, after, 'RecalcStyleDuration'),
    },
    domNodes: browserData.domNodes,
    jsHeap: browserData.memory,
    canvases: browserData.canvases,
    webglContexts: browserData.webglContexts,
    resources: browserData.resources,
    responses,
  };
}

function summarizeSample(sample) {
  return {
    appReadyMs: sample.appReadyMs,
    fcpMs: sample.fcpMs,
    lcpMs: sample.lcpMs,
    domContentLoadedMs: sample.domContentLoadedMs,
    domInteractiveMs: sample.domInteractiveMs,
    responseEndMs: sample.responseEndMs,
    documentTransfer: sample.document.transferSize,
    documentEncoded: sample.document.encodedBodySize,
    documentDecoded: sample.document.decodedBodySize,
    resourceTransfer: sample.resourceTransferSize,
    totalTransfer: sample.totalTransferSize,
    longTaskCount: sample.longTasks.count,
    longTaskTotalMs: sample.longTasks.totalMs,
    longTaskMaxMs: sample.longTasks.maxMs,
    scriptMs: sample.jsMetrics.scriptMs,
    taskMs: sample.jsMetrics.taskMs,
    layoutMs: sample.jsMetrics.layoutMs,
    recalcStyleMs: sample.jsMetrics.recalcStyleMs,
    domNodes: sample.domNodes,
    heapUsed: sample.jsHeap?.usedJSHeapSize ?? null,
    canvases: sample.canvases,
    webglContexts: sample.webglContexts,
    cls: sample.cls,
  };
}

const METRIC_KEYS = [
  'appReadyMs', 'fcpMs', 'lcpMs', 'domContentLoadedMs', 'domInteractiveMs',
  'responseEndMs', 'documentTransfer', 'documentEncoded', 'documentDecoded',
  'resourceTransfer', 'totalTransfer', 'longTaskCount', 'longTaskTotalMs',
  'longTaskMaxMs', 'scriptMs', 'taskMs', 'layoutMs', 'recalcStyleMs',
  'domNodes', 'heapUsed', 'canvases', 'webglContexts', 'cls',
];

function buildSummary(samples) {
  const result = {};
  for (const key of METRIC_KEYS) {
    result[key] = rangeSummary(samples.map((sample) => summarizeSample(sample)[key]));
  }
  return result;
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: browserInfo.executablePath,
  args: browserInfo.args,
  env: browserInfo.env,
  headless: true,
});

const metadata = {
  capturedAt: new Date().toISOString(),
  base: server.base,
  browserVersion: browser.version(),
  browserSource: browserInfo.source,
  browserArgs: browserInfo.args,
  viewport: TEST_VIEWPORT,
  deviceScaleFactor: DEVICE_SCALE_FACTOR,
  softwareWebGL: true,
  runsPerMode: RUNS,
  settlingMs: SETTLING_MS,
  routes: ROUTES,
  routeOrder: 'route-major: cold samples, then warm-cache samples in one primed context per route',
  warmCacheMethod: 'prime a page, close it, then measure fresh pages in the same browser context (HTTP cache warm, no old-page teardown in the measurement)'
};
const samples = [];

try {
  const contextOptions = {
    viewport: { ...TEST_VIEWPORT },
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  };

  for (const route of ROUTES) {
    for (let run = 0; run < RUNS; run += 1) {
      const context = await browser.newContext(contextOptions);
      const page = await context.newPage();
      await installObservers(page);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Performance.enable');
      const measured = await measurePage(page, cdp, route, server.base);
      samples.push({ mode: 'cold', route, run: run + 1, ...measured });
      console.log(`cold ${route} #${run + 1}: ready=${measured.appReadyMs.toFixed(0)}ms LCP=${measured.lcpMs?.toFixed(0) ?? 'n/a'}ms doc=${measured.document.transferSize}`);
      await context.close();
    }

    const context = await browser.newContext(contextOptions);
    const prime = await context.newPage();
    await prime.goto(`${server.base}${route}`, { waitUntil: 'load', timeout: 90_000 });
    await waitForAppReady(prime, route);
    await prime.waitForTimeout(SETTLING_MS);
    await prime.close();
    for (let run = 0; run < RUNS; run += 1) {
      const page = await context.newPage();
      await installObservers(page);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Performance.enable');
      const measured = await measurePage(page, cdp, route, server.base);
      samples.push({ mode: 'warm', route, run: run + 1, ...measured });
      console.log(`warm ${route} #${run + 1}: ready=${measured.appReadyMs.toFixed(0)}ms LCP=${measured.lcpMs?.toFixed(0) ?? 'n/a'}ms doc=${measured.document.transferSize}`);
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.stop();
}

const summaries = {};
for (const route of ROUTES) {
  summaries[route] = {};
  for (const mode of ['cold', 'warm']) {
    const selected = samples.filter((sample) => sample.route === route && sample.mode === mode);
    summaries[route][mode] = buildSummary(selected);
  }
}

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, JSON.stringify({ metadata, summaries, samples }, null, 2));
const summaryPath = OUTPUT.replace(/\.json$/, '-summary.json');
fs.writeFileSync(summaryPath, JSON.stringify({ metadata, summaries }, null, 2));
console.log(`\nRaw samples: ${OUTPUT}\nSummary: ${summaryPath}`);
