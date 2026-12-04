#!/usr/bin/env node
/**
 * Optional static-host helper: turn every valid route into a real file.
 *
 *   npm run build:static     # build, then write dist/<route>/index.html
 *
 * Why: hosts such as GitHub Pages, S3/CloudFront and plain object storage
 * cannot run redirect rules and cannot answer a dynamic route with 200. If a
 * real `dist/television/index.html` exists, those hosts serve it with 200 and
 * serve `dist/404.html` (with a real 404) for everything else.
 *
 * Trade-off: the build is a single self-contained `index.html` (~2 MB), so each
 * prerendered route is a copy of it. The default `npm run build` does NOT do
 * this; the Node server (`npm start`) and Netlify-style hosts do not need it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const manifestPath = path.join(DIST, 'routes.json');
const indexPath = path.join(DIST, 'index.html');

if (!fs.existsSync(manifestPath) || !fs.existsSync(indexPath)) {
  console.error('dist/routes.json or dist/index.html missing. Run `npm run build` first.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const indexHtml = fs.readFileSync(indexPath, 'utf8');

function escapeAttribute(value) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function applyMetadata(html, title, description, ogImage) {
  const withTitle = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttribute(title)}</title>`);
  const metas = [
    ['name', 'description', description],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    // Per-route share image (routes.json ogImage, from the production record); the
    // twitter:image tag does not exist in the shell, so that replace is a no-op.
    ...(ogImage
      ? [
          ['property', 'og:image', ogImage],
          ['name', 'twitter:image', ogImage],
        ]
      : []),
  ];
  return metas.reduce((acc, [attr, key, value]) => {
    const tagRe = new RegExp(`<meta[^>]*\\b${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'i');
    return acc.replace(tagRe, (tag) => tag.replace(/content="[^"]*"/i, `content="${escapeAttribute(value)}"`));
  }, withTitle);
}

let written = 0;
let bytes = 0;

for (const route of manifest.routes) {
  if (route.path === '/') continue; // dist/index.html already is the home page
  const dir = path.join(DIST, route.path);
  fs.mkdirSync(dir, { recursive: true });
  const html = applyMetadata(indexHtml, route.title, route.description, route.ogImage).replace(
    '<head>',
    '<head>\n    <meta name="a24-prerendered-route" content="1" />'
  );
  const target = path.join(dir, 'index.html');
  fs.writeFileSync(target, html);
  written += 1;
  bytes += Buffer.byteLength(html);
}

// GitHub Pages runs Jekyll by default, which drops files starting with "_".
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

const fourOhFour = path.join(DIST, '404.html');
if (!fs.existsSync(fourOhFour)) {
  console.warn('warning: dist/404.html is missing; static hosts will use their default 404 page.');
}

console.log(`Prerendered ${written} route documents (${(bytes / 1024 / 1024).toFixed(1)} MB).`);
console.log('Static hosts: serve dist/ as-is; unknown paths return dist/404.html with status 404.');
console.log('Note: for a project site under a sub-path (e.g. GitHub Pages /repo/), set `base` in vite.config.ts.');
