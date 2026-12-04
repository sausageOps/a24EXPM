/**
 * Self-contained Chromium binary resolution for restricted sandboxes.
 *
 * `@sparticuz/chromium` ships a headless Chromium as a Brotli blob in the npm
 * package and a bundle of the shared libraries it needs (al2023.tar.br). The
 * Arena sandbox has no system browser and blocks the Playwright CDN, so the
 * E2E suite extracts both into a temp directory and launches that binary.
 *
 * On CI and developer machines with a Playwright-managed browser this module
 * is not used at all — playwright.config.ts prefers `chromium.executablePath()`
 * when the managed browser exists.
 *
 * NOTE: this file is intentionally dependency-free (node:zlib + a minimal tar
 * reader) so it can be imported from playwright.config.ts before any fixture
 * code runs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';

const require = createRequire(import.meta.url);

export const CHROMIUM_CACHE_DIR = path.join(os.tmpdir(), 'a24-playwright-chromium');

interface ExtractedChromium {
  executablePath: string;
  libDirs: string[];
  fontDir?: string;
}

function readTar(archivePath: string): Array<{ name: string; body: Buffer; mode: number; type: string }> {
  const raw = zlib.brotliDecompressSync(fs.readFileSync(archivePath));
  const entries: Array<{ name: string; body: Buffer; mode: number; type: string }> = [];
  let offset = 0;
  while (offset + 512 <= raw.length) {
    const header = raw.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const sizeText = header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
    const modeText = header.subarray(100, 108).toString('utf8').replace(/\0.*$/, '').trim();
    const size = Number.parseInt(sizeText || '0', 8) || 0;
    const mode = Number.parseInt(modeText || '644', 8) || 0o644;
    const type = String.fromCharCode(header[156] || 48);
    const bodyStart = offset + 512;
    if (name) entries.push({ name, body: raw.subarray(bodyStart, bodyStart + size), mode, type });
    offset = bodyStart + Math.ceil(size / 512) * 512;
  }
  return entries;
}

function extractTarBr(archivePath: string, destDir: string): void {
  for (const entry of readTar(archivePath)) {
    const target = path.join(destDir, entry.name);
    if (entry.type === '5') {
      fs.mkdirSync(target, { recursive: true });
    } else if (entry.type === '0' || entry.type === '\0') {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, entry.body);
      try {
        fs.chmodSync(target, entry.mode);
      } catch {
        /* non-POSIX filesystem — executable bits are set explicitly below */
      }
    }
  }
}

function writeBrotliFile(archivePath: string, destFile: string, mode = 0o755): void {
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  fs.writeFileSync(destFile, zlib.brotliDecompressSync(fs.readFileSync(archivePath)));
  fs.chmodSync(destFile, mode);
}

let cached: ExtractedChromium | null = null;

/** Extract (once) and return the bundled Chromium paths. */
export function ensureBundledChromium(): ExtractedChromium {
  if (cached) return cached;

  // The package's `exports` map does not expose ./package.json, so resolve the
// main entry and walk up to the package root instead.
const entry = require.resolve('@sparticuz/chromium');
const pkgRoot = path.resolve(path.dirname(entry), '..');
const binDir = path.join(pkgRoot, 'bin');
  const dest = CHROMIUM_CACHE_DIR;

  const executablePath = path.join(dest, 'chromium');
  const libDir = path.join(dest, 'al2023', 'lib');
  const lib64Dir = path.join(dest, 'al2023', 'lib64');
  const fontDir = path.join(dest, 'fonts');

  if (!fs.existsSync(executablePath) && fs.existsSync(path.join(binDir, 'chromium.br'))) {
    writeBrotliFile(path.join(binDir, 'chromium.br'), executablePath);
  }
  if (!fs.existsSync(path.join(libDir, 'libnspr4.so')) && fs.existsSync(path.join(binDir, 'al2023.tar.br'))) {
    extractTarBr(path.join(binDir, 'al2023.tar.br'), path.join(dest, 'al2023'));
  }
  if (!fs.existsSync(path.join(fontDir, 'fonts.conf')) && fs.existsSync(path.join(binDir, 'fonts.tar.br'))) {
    extractTarBr(path.join(binDir, 'fonts.tar.br'), dest);
  }
  // Upstream @sparticuz/chromium extracts swiftshader into the same directory
// as the Chromium binary (os.tmpdir()). ANGLE/Vulkan look for
// libvk_swiftshader.so and vk_swiftshader_icd.json beside the executable, so we
// replicate that layout rather than isolating it in a subdirectory.
const swiftshaderDir = dest;
  if (!fs.existsSync(path.join(swiftshaderDir, 'libGLESv2.so')) && fs.existsSync(path.join(binDir, 'swiftshader.tar.br'))) {
    extractTarBr(path.join(binDir, 'swiftshader.tar.br'), swiftshaderDir);
  }

  cached = {
    executablePath,
    // SwiftShader libs live beside the executable, so the executable's own
    // directory must be on the loader path as well.
    libDirs: [dest, libDir, lib64Dir].filter((dir) => fs.existsSync(dir)),
    fontDir: fs.existsSync(fontDir) ? fontDir : undefined,
  };
  return cached;
}

/** Environment for the browser child process (shared libs + fontconfig). */
export function bundledChromiumEnv(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const { libDirs, fontDir } = ensureBundledChromium();
  const env: NodeJS.ProcessEnv = { ...base };
  if (libDirs.length) {
    env.LD_LIBRARY_PATH = [...libDirs, env.LD_LIBRARY_PATH ?? ''].filter(Boolean).join(':');
  }
  if (fontDir) env.FONTCONFIG_PATH = env.FONTCONFIG_PATH ?? fontDir;
  return env;
}

/**
 * Flags required to run the serverless build of Chromium as a normal headless
 * browser. Mirrors @sparticuz/chromium's own default args (minus Lambda-only
 * switches that are harmless locally) and adds sandbox-safe flags.
 */
export const BUNDLED_CHROMIUM_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu-sandbox',
  '--disable-software-rasterizer',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--disable-features=IsolateOrigins,site-per-process',
  '--disable-site-isolation-trials',
  '--mute-audio',
  '--hide-scrollbars',
  '--force-color-profile=srgb',
  '--font-render-hinting=none',
];