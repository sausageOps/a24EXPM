#!/usr/bin/env node
/**
 * Phase 5 — pixel comparison evidence.
 *
 * Dependency-free PNG codec (Chromium screenshots are 8-bit RGBA,
 * non-interlaced) + quantitative comparison and evidence images:
 *   • side-by-side composition
 *   • 50/50 semi-transparent overlay
 *   • amplified pixel-difference image
 *   • mean absolute error (MAE), % differing pixels, and the bounding box of
 *     differing pixels.
 *
 * Comparison methodology (read precisely; implemented in compare() below):
 *   • Per-pixel colour distance is the pixelmatch YIQ colour-distance FORMULA:
 *       Y = 0.299R + 0.587G + 0.114B
 *       I = 0.596R − 0.274G − 0.322B
 *       Q = 0.211R − 0.523G + 0.312B
 *       Δ = 0.5053·ΔY² + 0.299·ΔI² + 0.1957·ΔQ²   (range 0…35215)
 *     A pixel counts as DIFFERENT when Δ > 35215·threshold² (the `maxDelta`
 *     rule), with threshold = 0.2 — the same `threshold` value the visual
 *     suite passes to toHaveScreenshot (playwright.config.ts).
 *   • MAE is a SEPARATE RGB metric: the mean over pixels of
 *     (|ΔR| + |ΔG| + |ΔB|) / 3 on the 0–255 scale. It is reported for
 *     information only and is not the verdict metric.
 *   • A pair is within tolerance when differingRatio ≤ 0.01, mirroring the
 *     suite's `maxDiffPixelRatio: 0.01`.
 *   • Scope caveat: this comparator applies the YIQ distance + maxDelta rule
 *     only. It does NOT implement pixelmatch's full pipeline — notably its
 *     anti-aliasing detection/classification and alpha-blend handling — so
 *     differing-pixel counts can differ from pixelmatch's (and from
 *     Playwright's screenshot comparator) on AA-heavy edges. Thresholds are
 *     configured identically to the visual suite; the two comparators are not
 *     bit-for-bit equivalent.
 *
 * Default comparisons: the nine approved baselines (tests/visual-baselines/)
 * against the fresh deterministic captures in docs/parity-evidence/, proving
 * the owner-accepted appearance is preserved. Baselines are READ ONLY.
 *
 * Usage: node scripts/parity-diff.mjs [left.png right.png outDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EV = path.join(ROOT, 'docs', 'parity-evidence');

/* ---------------- minimal PNG codec ---------------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function decodePng(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`not a PNG: ${file}`);
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
        throw new Error(`unsupported PNG format (depth=${bitDepth} color=${colorType}) in ${file}`);
      }
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      cur[x] = v;
    }
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4;
      out[o] = cur[x * bpp];
      out[o + 1] = cur[x * bpp + 1];
      out[o + 2] = cur[x * bpp + 2];
      out[o + 3] = bpp === 4 ? cur[x * bpp + 3] : 255;
    }
    prev = cur;
  }
  return { width, height, data: out };
}
function encodePng(file, width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
}

/* ---------------- comparison ----------------
 * Per-pixel colour distance: pixelmatch's YIQ perceptual distance (see the
 * header for the exact transform and threshold semantics). */
function yiqDelta(r1, g1, b1, r2, g2, b2) {
  const y = 0.299 * r1 + 0.587 * g1 + 0.114 * b1 - (0.299 * r2 + 0.587 * g2 + 0.114 * b2);
  const i = 0.596 * r1 - 0.274 * g1 - 0.322 * b1 - (0.596 * r2 - 0.274 * g2 - 0.322 * b2);
  const q = 0.211 * r1 - 0.523 * g1 + 0.312 * b1 - (0.211 * r2 - 0.523 * g2 + 0.312 * b2);
  return 0.5053 * y * y + 0.299 * i * i + 0.1957 * q * q;
}

const THRESHOLD = 0.2; // Playwright toHaveScreenshot `threshold` (pixelmatch semantics)
const MAX_DELTA = 35215 * THRESHOLD * THRESHOLD; // pixelmatch `maxDelta`
const MAX_DIFF_PIXEL_RATIO = 0.01; // Playwright `maxDiffPixelRatio`

function compare(leftFile, rightFile, outDir, name) {
  const a = decodePng(leftFile);
  const b = decodePng(rightFile);
  if (a.width !== b.width || a.height !== b.height) {
    return {
      name,
      left: leftFile,
      right: rightFile,
      error: `dimension mismatch: ${a.width}x${a.height} vs ${b.width}x${b.height}`,
    };
  }
  const { width: w, height: h } = a;
  const diff = Buffer.alloc(w * h * 4);
  const overlay = Buffer.alloc(w * h * 4);
  let absErr = 0;
  let differing = 0;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let i = 0; i < w * h; i += 1) {
    const o = i * 4;
    const dr = Math.abs(a.data[o] - b.data[o]);
    const dg = Math.abs(a.data[o + 1] - b.data[o + 1]);
    const db = Math.abs(a.data[o + 2] - b.data[o + 2]);
    absErr += (dr + dg + db) / 3;
    // pixelmatch YIQ perceptual distance vs `maxDelta` (see header)
    const isDiff =
      yiqDelta(a.data[o], a.data[o + 1], a.data[o + 2], b.data[o], b.data[o + 1], b.data[o + 2]) >
      MAX_DELTA;
    if (isDiff) {
      differing += 1;
      const x = i % w;
      const yy = Math.floor(i / w);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (yy < minY) minY = yy;
      if (yy > maxY) maxY = yy;
      diff[o] = 255;
      diff[o + 1] = 40;
      diff[o + 2] = 40;
      diff[o + 3] = 255;
    } else {
      const gray = 235 + ((dr + dg + db) % 20);
      diff[o] = gray;
      diff[o + 1] = gray;
      diff[o + 2] = gray;
      diff[o + 3] = 255;
    }
    // overlay: 50/50
    overlay[o] = (a.data[o] + b.data[o]) / 2;
    overlay[o + 1] = (a.data[o + 1] + b.data[o + 1]) / 2;
    overlay[o + 2] = (a.data[o + 2] + b.data[o + 2]) / 2;
    overlay[o + 3] = 255;
  }
  // sbs row-wise (fix layout: two images side by side, width*2)
  const sbsBuf = Buffer.alloc(w * 2 * h * 4);
  for (let y = 0; y < h; y += 1) {
    a.data.copy(sbsBuf, (y * w * 2) * 4, y * w * 4, (y + 1) * w * 4);
    b.data.copy(sbsBuf, (y * w * 2 + w) * 4, y * w * 4, (y + 1) * w * 4);
  }
  encodePng(path.join(outDir, `${name}__diff.png`), w, h, diff);
  encodePng(path.join(outDir, `${name}__overlay.png`), w, h, overlay);
  encodePng(path.join(outDir, `${name}__sbs.png`), w * 2, h, sbsBuf);
  return {
    name,
    left: path.relative(ROOT, leftFile),
    right: path.relative(ROOT, rightFile),
    dimensions: `${w}x${h}`,
    meanAbsoluteError: Number((absErr / (w * h)).toFixed(3)),
    differingPixels: differing,
    differingRatio: Number((differing / (w * h)).toFixed(6)),
    differingPercent: Number(((differing / (w * h)) * 100).toFixed(3)),
    diffBoundingBox: maxX >= 0 ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
    withinTolerance: differing / (w * h) <= MAX_DIFF_PIXEL_RATIO,
  };
}

/* ---------------- baseline verification set ---------------- */
const PAIRS = [
  ['films-desktop', 'tests/visual-baselines/films-desktop.png', 'docs/parity-evidence/desktop/desktop-1440x900__home.png'],
  ['films-index-open-desktop', 'tests/visual-baselines/films-index-open-desktop.png', 'docs/parity-evidence/interactions/nav-index-open.png'],
  ['television-desktop', 'tests/visual-baselines/television-desktop.png', 'docs/parity-evidence/desktop/desktop-1440x900__television.png'],
  ['production-desktop', 'tests/visual-baselines/production-desktop.png', 'docs/parity-evidence/desktop/desktop-1440x900__production__tony.png'],
  ['production-trailer-desktop', 'tests/visual-baselines/production-trailer-desktop.png', 'docs/parity-evidence/interactions/trailer-lightbox-open-offline.png'],
  ['not-found-desktop', 'tests/visual-baselines/not-found-desktop.png', 'docs/parity-evidence/interactions/not-found-shelf-seeded.png'],
  ['films-tablet', 'tests/visual-baselines/films-tablet.png', 'docs/parity-evidence/responsive/tablet-820x1180__home.png'],
  ['films-mobile', 'tests/visual-baselines/films-mobile.png', 'docs/parity-evidence/responsive/mobile-390x844__home.png'],
  ['production-mobile', 'tests/visual-baselines/production-mobile.png', 'docs/parity-evidence/responsive/mobile-390x844__production__tony.png'],
];

async function main() {
  let pairs = PAIRS;
  if (process.argv.length >= 5) {
    pairs = [[path.basename(process.argv[2], '.png'), process.argv[2], process.argv[3]]];
  }
  const outRoot = process.argv.length >= 5 ? process.argv[4] : path.join(EV, 'baseline-verification');
  const results = [];
  for (const [name, left, right] of pairs) {
    const l = path.resolve(ROOT, left);
    const r = path.resolve(ROOT, right);
    if (!fs.existsSync(l) || !fs.existsSync(r)) {
      results.push({ name, error: `missing input (${fs.existsSync(l) ? '' : l} ${fs.existsSync(r) ? '' : r})` });
      continue;
    }
    const outDir = path.join(outRoot, name);
    fs.mkdirSync(outDir, { recursive: true });
    const res = compare(l, r, outDir, name);
    results.push(res);
    console.log(
      res.error
        ? `${name}: ERROR ${res.error}`
        : `${name}: MAE=${res.meanAbsoluteError} differing=${res.differingPercent}% ` +
            `(ratio ${res.differingRatio}, ${res.withinTolerance ? 'within' : 'OVER'}) ` +
            `bbox=${JSON.stringify(res.diffBoundingBox)}`
    );
  }
  fs.writeFileSync(
    path.join(outRoot, 'results.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        method: {
          distance: 'pixelmatch YIQ colour-distance formula: Δ = 0.5053·ΔY² + 0.299·ΔI² + 0.1957·ΔQ², YIQ from RGB',
          pixelThreshold: `Δ > 35215·${THRESHOLD}² (${MAX_DELTA}) counts as differing (pixelmatch maxDelta rule, threshold=${THRESHOLD} = the suite's toHaveScreenshot threshold)`,
          pairTolerance: `differingRatio ≤ ${MAX_DIFF_PIXEL_RATIO} (the suite's maxDiffPixelRatio)`,
          mae: 'separate RGB metric: mean over pixels of (|ΔR|+|ΔG|+|ΔB|)/3, 0–255 scale (informational, not the verdict metric)',
          pipelineScope: 'distance + maxDelta rule only; pixelmatch\'s anti-alias detection/classification and alpha handling are NOT implemented — counts may differ from pixelmatch/Playwright on AA-heavy edges',
        },
        results,
      },
      null,
      1
    )
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
