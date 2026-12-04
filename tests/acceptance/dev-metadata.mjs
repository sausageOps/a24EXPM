// Run in the disposable modified copy. Fetch raw dev HTML: no browser JS executes.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { parseHTML } from 'linkedom';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error' });
try {
  await server.listen();
  const address = server.httpServer.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const { resolveRoute } = await server.ssrLoadModule('/src/lib/router.ts');
  const { SITE_CONFIG } = await server.ssrLoadModule('/src/data/siteConfig.ts');
  assert.equal(SITE_CONFIG.homeCategoryId, 'shorts');
  assert.equal(resolveRoute('/').title, 'A24 — Films');
  assert.equal(resolveRoute('/shorts').title, 'Shorts preview');
  let checked = 0;
  for (const url of ['/', '/index.html', '/shorts', '/shorts/', '/television', '/production/fixture-short', '/not-a-page']) {
    const expected = resolveRoute(url);
    const response = await fetch(`${base}${url}`, { headers: { accept: 'text/html' } });
    assert.equal(response.status, expected.kind === 'not-found' ? 404 : 200, url);
    const html = await response.text();
    const { document } = parseHTML(html);
    assert.equal(document.querySelector('title')?.textContent, expected.title, url);
    for (const [selector, value] of [
      ['meta[name="description"]', expected.description], ['meta[property="og:title"]', expected.title],
      ['meta[property="og:description"]', expected.description], ['meta[property="og:image"]', expected.ogImage],
      ['meta[name="twitter:title"]', expected.title], ['meta[name="twitter:description"]', expected.description],
      ['meta[name="twitter:image"]', expected.ogImage],
    ]) assert.equal(document.querySelector(selector)?.getAttribute('content'), value, `${url} ${selector}`);
    assert.match(html, /src="\/@vite\/client"/, `${url}: HMR client`);
    checked++;
  }
  assert.equal((await fetch(`${base}/@vite/client`)).status, 200, 'Vite HMR module');
  console.log(`Development metadata acceptance: ${checked} raw HTTP documents passed; Vite HMR client passed.`);
} finally {
  server.httpServer.closeAllConnections();
  await server.close();
}
