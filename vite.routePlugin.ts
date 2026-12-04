import fs from 'node:fs';
import path from 'node:path';
import type { ServerResponse } from 'node:http';
import type { Connect, Plugin, ResolvedConfig } from 'vite';
import { listResolvedRoutes, resolveRoute } from './src/lib/router';
import { getCategories, getHomeCategory, SITE_CONFIG } from './src/data/siteConfig';

/**
 * Route-status plugin.
 *
 * Why this exists
 * ---------------
 * Vite's default `appType: 'spa'` rewrites *every* HTML-accepting request to
 * `/index.html` with HTTP 200 — including unknown routes, missing images and
 * missing scripts. That makes invalid URLs look successful and hands HTML to
 * requests for `.js`/`.css`/`.png` files.
 *
 * The app is a client-rendered single page, so at the HTTP layer the only way
 * to be honest about status codes is to answer them in the server itself.
 * This plugin does exactly that for `vite` (dev) and `vite preview` (built
 * output), and emits the static-host artifacts (`404.html`, `routes.json`,
 * `_redirects`) during `vite build`.
 *
 * Behaviour:
 *   - GET/HEAD navigation for a valid route  -> `index.html`, 200 (SPA boots)
 *   - GET/HEAD navigation for an invalid one -> `index.html`, 404 (the app's
 *     own not-found experience renders, but the response status is truthful)
 *   - anything file-like (.js/.css/.png/...) never falls back to HTML, so a
 *     missing asset is a real 404 from the static layer
 */

const ASSET_PREFIX_RE = /^\/(?:@|__|src\/|node_modules\/|\.vite\/|assets\/)/;
const FILE_LIKE_RE = /\.[a-z0-9]{1,8}$/i;
const HTML_ACCEPT_RE = /text\/html|\*\/\*/i;

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** Pathname only — strips query string and hash, then percent-decodes. */
function requestPathname(url: string | undefined): string | null {
  if (!url) return null;
  const withoutHash = url.split('#')[0] ?? '';
  const queryIndex = withoutHash.indexOf('?');
  const rawPath = queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex);
  return safeDecodeURIComponent(rawPath);
}

function isHtmlNavigationRequest(req: Connect.IncomingMessage, pathname: string): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const accept = String(req.headers.accept ?? '');
  if (accept !== '' && !HTML_ACCEPT_RE.test(accept)) return false;
  // Explicit shell documents are navigations, not assets.
  if (pathname === '/index.html' || pathname === '/index') return true;
  // Vite internals, source files and build assets are never page navigations.
  if (FILE_LIKE_RE.test(pathname)) return false;
  return !ASSET_PREFIX_RE.test(pathname);
}

function sendHtmlWithStatus(
  req: Connect.IncomingMessage,
  res: ServerResponse,
  html: string,
  status: number
): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-A24-Route-Status', String(status));
  res.end(req.method === 'HEAD' ? undefined : html);
}

/**
 * Valid-route navigations are handed back to Vite so the normal HTML pipeline
 * (HMR injection in dev, static file serving in preview) stays untouched.
 */
function handleNavigation(
  req: Connect.IncomingMessage,
  res: ServerResponse,
  next: Connect.NextFunction,
  renderNotFoundShell: () => Promise<string>,
  useRouteDocuments = false,
  renderValidShell?: (route: ReturnType<typeof resolveRoute>) => Promise<string>
): void {
  const pathname = requestPathname(req.url);
  if (!pathname || !isHtmlNavigationRequest(req, pathname)) {
    next();
    return;
  }

  const route = resolveRoute(pathname);
  if (route.kind !== 'not-found') {
    if (renderValidShell) {
      renderValidShell(route).then((html) => sendHtmlWithStatus(req, res, html, 200)).catch(next);
      return;
    }
    // Reuse the real shell; keep the query string off the filesystem lookup.
    req.url = useRouteDocuments && route.pathname !== '/' ? `${route.pathname}/index.html` : '/index.html';
    next();
    return;
  }

  renderNotFoundShell()
    .then((html) => sendHtmlWithStatus(req, res, html, 404))
    .catch(next);
}

/* ------------------------------------------------------------------ */
/* Build artifacts                                                     */
/* ------------------------------------------------------------------ */

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Route tokens for the inline <head> preload script.
 *
 * That script runs synchronously before any module, so it cannot import
 * SITE_CONFIG. index.html therefore carries placeholder tokens for the two
 * gallery routes, and `transformIndexHtml` swaps in the authoritative values
 * from SITE_CONFIG.routes — both when the shell is served in dev/preview and
 * when it is built. The route value lives in exactly one place.
 */
const UNRESOLVED_ROUTE_TOKEN_RE = /__SITE_GALLERY_ROUTES__/;

function injectRouteTokens(html: string): string {
  const withCategoryRoutes = html.split('__SITE_GALLERY_ROUTES__').join(JSON.stringify(getCategories().map((category) => category.path)).replace(/</g, '\\u003c'));
  const identityTokens: ReadonlyArray<readonly [string, string]> = [
    ['__SITE_DEFAULT_TITLE__', getHomeCategory().meta.title],
    ['__SITE_DEFAULT_DESCRIPTION__', getHomeCategory().meta.description],
    ['__SITE_DEFAULT_IMAGE__', getHomeCategory().meta.ogImage],
    ['__SITE_FAVICON__', SITE_CONFIG.favicon],
    ['__SITE_TOUCH_ICON__', SITE_CONFIG.appleTouchIcon],
  ];
  const { colors, fonts, textures } = SITE_CONFIG.theme;
  const localPath = (value: string) => {
    if (!/^\/(?:fonts|images)\/[A-Za-z0-9._/-]+$/.test(value) || value.split('/').includes('..')) throw new Error(`Invalid theme asset path: ${value}`);
    return value;
  };
  const cssColor = (value: string) => {
    if (!/^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|black|white)$/i.test(value)) throw new Error(`Invalid theme color: ${value}`);
    return value;
  };
  const faces = Object.values(fonts).map((font) => {
    if (!/^[A-Za-z0-9 _-]+$/.test(font.family) || !Number.isInteger(font.weight) || font.weight < 1 || font.weight > 1000 || !font.src.endsWith('.woff2')) throw new Error('Invalid theme font');
    return `@font-face{font-family:${JSON.stringify(font.family)};src:url(${JSON.stringify(localPath(font.src))}) format("woff2");font-weight:${font.weight};font-style:normal;font-display:swap}`;
  }).join('');
  const css = `${faces}:root{--brand-black:${cssColor(colors.black)};--brand-grey:${cssColor(colors.grey)};--brand-white:${cssColor(colors.white)};--brand-accent:${cssColor(colors.brand)};--brand-font-heading:${JSON.stringify(fonts.heading.family)},Arial,sans-serif;--brand-font-paragraph:${JSON.stringify(fonts.paragraph.family)},Arial,sans-serif;--brand-font-eyebrow:${JSON.stringify(fonts.eyebrow.family)},Arial,sans-serif;--brand-font-weight-medium:${fonts.paragraph.weight};--brand-texture-grain:url(${JSON.stringify(localPath(textures.grain))});--brand-texture-grid:url(${JSON.stringify(localPath(textures.grid))})}`;
  const preloads = Object.values(fonts).filter((font) => font.preload).map((font) => `<link rel="preload" href="${escapeAttribute(localPath(font.src))}" as="font" type="font/woff2" crossorigin />`).join('\n    ');
  const withTheme = withCategoryRoutes.split('__SITE_THEME_CSS__').join(css).split('__SITE_FONT_PRELOADS__').join(preloads);
  return identityTokens.reduce((acc, [token, value]) => acc.split(token).join(escapeAttribute(value)), withTheme);
}

/**
 * Rewrite <title> and the description/og/twitter meta tags in a built HTML file.
 * `ogImage` is optional: when given, og:image / twitter:image follow the route
 * (production pages use the record's trailer poster; galleries use the site default).
 */
function applyDocumentMetadata(html: string, title: string, description: string, ogImage?: string): string {
  const withTitle = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttribute(title)}</title>`);
  const metaReplacements: Array<[string, string, string]> = [
    ['name', 'description', description],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ...(ogImage
      ? ([
          ['property', 'og:image', ogImage],
          ['name', 'twitter:image', ogImage],
        ] as Array<[string, string, string]>)
      : []),
  ];
  return metaReplacements.reduce((acc, [attr, key, value]) => {
    const tagRe = new RegExp(`<meta[^>]*\\b${attr}="${escapeRegExp(key)}"[^>]*>`, 'i');
    return acc.replace(tagRe, (tag) =>
      tag.replace(/content="[^"]*"/i, `content="${escapeAttribute(value)}"`)
    );
  }, withTitle);
}

function buildRedirects(routes: Array<{ path: string }>): string {
  const lines = [
    '# Generated by vite.routePlugin.ts during `npm run build` - do not edit by hand.',
    '# Netlify-style rules: real files win, so existing assets are never rewritten.',
    '# Valid SPA routes are served the app shell with 200; everything else is 404.',
    '',
  ];
  for (const route of routes) {
    const document = route.path === '/' ? '/index.html' : `${route.path}/index.html`;
    lines.push(`${route.path.padEnd(34)} ${document}  200`);
    if (route.path !== '/') {
      lines.push(`${`${route.path}/`.padEnd(34)} ${document}  200`);
    }
  }
  lines.push('', `/*                                 /404.html    404`, '');
  return lines.join('\n');
}

async function writeBuildArtifacts(config: ResolvedConfig): Promise<void> {
  const outDir = path.resolve(config.root, config.build.outDir);
  const indexPath = path.join(outDir, 'index.html');
  if (!fs.existsSync(indexPath)) return;

  let indexHtml = await fs.promises.readFile(indexPath, 'utf8');
  if (UNRESOLVED_ROUTE_TOKEN_RE.test(indexHtml)) {
    // transformIndexHtml did not run for the entry shell: fail loudly rather
    // than ship a preload script referencing undefined variables.
    throw new Error(
      '[a24-route-status] dist/index.html still contains an unresolved route token ' +
        `(matched ${UNRESOLVED_ROUTE_TOKEN_RE.exec(indexHtml)?.[0]}); expected SITE_CONFIG.routes values.`
    );
  }

  // Resolve the manifest through the same resolver the client uses.
  const routes = listResolvedRoutes().map((route) => ({
    path: route.pathname,
    kind: route.kind,
    title: route.title,
    description: route.description,
    ogImage: route.ogImage,
  }));

  // The root is a real route, even when the configured home link points elsewhere.
  // Its initial document must describe that route, not the home destination.
  const rootRoute = routes.find((route) => route.path === '/');
  if (rootRoute) {
    indexHtml = applyDocumentMetadata(indexHtml, rootRoute.title, rootRoute.description, rootRoute.ogImage);
    await fs.promises.writeFile(indexPath, indexHtml);
  }

  const notFoundHtml = applyDocumentMetadata(
    indexHtml,
    SITE_CONFIG.notFoundMeta.title,
    SITE_CONFIG.notFoundMeta.description,
    SITE_CONFIG.notFoundMeta.ogImage
  ).replace('<head>', '<head>\n    <meta name="a24-route-status" content="404" />');

  // Route documents carry correct metadata even before client JavaScript runs.
  // They are build artifacts only; assets and the experience stay single-file.
  await Promise.all(routes.filter((route) => route.path !== '/').map(async (route) => {
    const directory = path.resolve(outDir, `.${route.path}`);
    if (!directory.startsWith(outDir + path.sep)) throw new Error(`Unsafe route output path: ${route.path}`);
    await fs.promises.mkdir(directory, { recursive: true });
    await fs.promises.writeFile(path.join(directory, 'index.html'), applyDocumentMetadata(indexHtml, route.title, route.description, route.ogImage));
  }));

  await Promise.all([
    fs.promises.writeFile(path.join(outDir, '404.html'), notFoundHtml),
    fs.promises.writeFile(
      path.join(outDir, 'routes.json'),
      `${JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          base: config.base,
          routes,
          notFound: { path: '404.html', status: 404 },
        },
        null,
        2
      )}\n`
    ),
    fs.promises.writeFile(path.join(outDir, '_redirects'), buildRedirects(routes)),
  ]);

  config.logger.info(
    `[a24-route-status] emitted 404.html, routes.json (${routes.length} routes) and _redirects`
  );
}

export function routeStatusPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig | null = null;

  return {
    name: 'a24-route-status',

    configResolved(config) {
      resolvedConfig = config;
    },

    transformIndexHtml(html) {
      return injectRouteTokens(html);
    },

    configureServer(server) {
      const indexPath = path.join(server.config.root, 'index.html');
      const renderShell = async () => {
        const html = await fs.promises.readFile(indexPath, 'utf8');
        const shell = applyDocumentMetadata(
          html,
          SITE_CONFIG.notFoundMeta.title,
          SITE_CONFIG.notFoundMeta.description,
          SITE_CONFIG.notFoundMeta.ogImage
        );
        return server.transformIndexHtml('/index.html', shell);
      };
      const renderValidShell = async (route: ReturnType<typeof resolveRoute>) => {
        const html = await fs.promises.readFile(indexPath, 'utf8');
        // Let Vite inject its HMR client and transform all configured tokens first.
        const transformed = await server.transformIndexHtml(route.pathname, html);
        return applyDocumentMetadata(transformed, route.title, route.description, route.ogImage);
      };
      server.middlewares.use((req, res, next) => {
        handleNavigation(req, res, next, renderShell, false, renderValidShell);
      });
    },

    configurePreviewServer(server) {
      const outDir = path.resolve(server.config.root, server.config.build.outDir);
      // Prefer the dedicated 404 document emitted by the build (it carries the
      // "A24 — 404" title/meta); fall back to the plain shell.
      const renderShell = () => {
        const notFoundPath = path.join(outDir, '404.html');
        const target = fs.existsSync(notFoundPath) ? notFoundPath : path.join(outDir, 'index.html');
        return fs.promises.readFile(target, 'utf8');
      };
      server.middlewares.use((req, res, next) => {
        handleNavigation(req, res, next, renderShell, true);
      });
    },

    async closeBundle() {
      if (!resolvedConfig || resolvedConfig.command !== 'build') return;
      await writeBuildArtifacts(resolvedConfig);
    },
  };
}
