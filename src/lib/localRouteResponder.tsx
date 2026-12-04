import { renderToStaticMarkup } from 'react-dom/server';
import { PageShell } from '../components/PageShell';
import { resolveRoute } from './router';

const ASSET_OR_DEV_PATH_RE =
  /^\/(fonts|images|media|assets|_astro|src|node_modules|@vite|@react-refresh|@fs|@id)\b|\.(webp|png|jpg|jpeg|svg|avif|gif|ico|woff2?|ttf|otf|css|m?js|tsx?|mp4|webm|mp3|wav|ogg|json|xml|txt|wasm|map)$/i;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isInternalPageRouteRequest(rawUrl: string): { matched: boolean; fullUrl: string; pathname: string } {
  if (typeof window === 'undefined' || !rawUrl) {
    return { matched: false, fullUrl: '', pathname: '/' };
  }
  try {
    const parsed = new URL(rawUrl, window.location.href);
    if (parsed.origin !== window.location.origin) {
      return { matched: false, fullUrl: parsed.href, pathname: parsed.pathname };
    }
    if (ASSET_OR_DEV_PATH_RE.test(parsed.pathname)) {
      return { matched: false, fullUrl: parsed.href, pathname: parsed.pathname };
    }
    return { matched: true, fullUrl: parsed.href, pathname: parsed.pathname };
  } catch {
    return { matched: false, fullUrl: rawUrl, pathname: '/' };
  }
}

export function renderFullDocumentHtml(pathnameOrUrl: string): string {
  const route = resolveRoute(pathnameOrUrl);
  const bodyMarkup = renderToStaticMarkup(<PageShell route={route} />);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(route.title)}</title><meta name="description" content="${escapeHtml(route.description)}"></head><body color-mode data-barba="wrapper">${bodyMarkup}</body></html>`;
}

let responderInstalled = false;

export function installLocalRouteResponder(): void {
  if (responderInstalled || typeof window === 'undefined') return;
  responderInstalled = true;

  // 1. Intercept same-origin fetch() for internal HTML routes (e.g. 404 shelf source "/,/television")
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (method === 'GET') {
      const check = isInternalPageRouteRequest(rawUrl);
      if (check.matched) {
        const html = renderFullDocumentHtml(check.pathname);
        // Only a genuinely known route may report 200. Unknown in-app routes
        // stay 404 so in-page code never mistakes a miss for a hit.
        const status = resolveRoute(check.pathname).kind === 'not-found' ? 404 : 200;
        return new Response(html, {
          status,
          statusText: status === 404 ? 'Not Found' : 'OK',
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'X-A24-Synthetic-Route': '1',
          },
        });
      }
    }
    return nativeFetch(input, init);
  };

  // 2. Intercept same-origin XMLHttpRequest for Barba SPA page transitions & prefetch
  const NativeXHR = window.XMLHttpRequest;
  const origOpen = NativeXHR.prototype.open;
  const origSend = NativeXHR.prototype.send;
  const origSetHeader = NativeXHR.prototype.setRequestHeader;

  interface AugmentedXHR extends XMLHttpRequest {
    __localRoute?: { fullUrl: string; pathname: string } | null;
    __localHeaders?: Record<string, string>;
  }

  NativeXHR.prototype.open = function (
    this: AugmentedXHR,
    method: string,
    url: string | URL,
    async: boolean = true,
    username?: string | null,
    password?: string | null
  ) {
    const urlStr = String(url);
    if (method.toUpperCase() === 'GET') {
      const check = isInternalPageRouteRequest(urlStr);
      this.__localRoute = check.matched ? { fullUrl: check.fullUrl, pathname: check.pathname } : null;
    } else {
      this.__localRoute = null;
    }
    this.__localHeaders = {};
    return origOpen.call(this, method, url, async, username ?? undefined, password ?? undefined);
  };

  NativeXHR.prototype.setRequestHeader = function (this: AugmentedXHR, name: string, value: string) {
    if (this.__localRoute) {
      this.__localHeaders = this.__localHeaders || {};
      this.__localHeaders[name.toLowerCase()] = value;
      return;
    }
    return origSetHeader.call(this, name, value);
  };

  NativeXHR.prototype.send = function (this: AugmentedXHR, body?: Document | XMLHttpRequestBodyInit | null) {
    const routeTarget = this.__localRoute;
    if (!routeTarget) {
      return origSend.call(this, body);
    }

    queueMicrotask(() => {
      try {
        const html = renderFullDocumentHtml(routeTarget.pathname);
        const status = resolveRoute(routeTarget.pathname).kind === 'not-found' ? 404 : 200;
        Object.defineProperty(this, 'readyState', { configurable: true, value: 4 });
        Object.defineProperty(this, 'status', { configurable: true, value: status });
        Object.defineProperty(this, 'statusText', {
          configurable: true,
          value: status === 404 ? 'Not Found' : 'OK',
        });
        Object.defineProperty(this, 'responseText', { configurable: true, value: html });
        Object.defineProperty(this, 'response', { configurable: true, value: html });
        Object.defineProperty(this, 'responseURL', { configurable: true, value: routeTarget.fullUrl });

        this.onreadystatechange?.(new Event('readystatechange'));
        this.dispatchEvent(new Event('readystatechange'));
        this.onload?.(new ProgressEvent('load'));
        this.dispatchEvent(new ProgressEvent('load'));
        this.onloadend?.(new ProgressEvent('loadend'));
        this.dispatchEvent(new ProgressEvent('loadend'));
      } catch (err) {
        console.error('[localRouteResponder] Failed rendering route HTML:', err);
      }
    });
  };
}

/**
 * Unknown in-app URLs are real HTTP 404 documents, not Barba pages. Letting
 * Barba request one creates rejected page promises (and, on history
 * navigation, a race with the fallback document load). Hand those navigations
 * back to the browser before Barba sees them so the server can answer with
 * the real 404 document.
 */
function isUnknownPageRoute(rawUrl: string): boolean {
  const check = isInternalPageRouteRequest(rawUrl);
  return check.matched && resolveRoute(check.pathname).kind === 'not-found';
}

function isPlainPrimaryClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

let fallbackInstalled = false;

export function installUnknownRouteFallback(): void {
  if (fallbackInstalled || typeof window === 'undefined') return;
  fallbackInstalled = true;

  // Capture phase: run before Barba's document-level click handler. The
  // default action is intentionally left alone so the browser navigates.
  document.addEventListener(
    'click',
    (event) => {
      if (event.defaultPrevented || !isPlainPrimaryClick(event)) return;
      const anchor = event
        .composedPath()
        .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
      if (!anchor || anchor.hasAttribute('download')) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.origin !== window.location.origin) return;
      if (!isUnknownPageRoute(anchor.href)) return;
      event.stopImmediatePropagation();
    },
    true
  );

  // Barba also owns popstate. For an unknown destination, reload the real
  // document instead of issuing an XHR that must fail with HTTP 404.
  window.addEventListener(
    'popstate',
    (event) => {
      if (!isUnknownPageRoute(window.location.href)) return;
      event.stopImmediatePropagation();
      window.location.reload();
    },
    true
  );
}
