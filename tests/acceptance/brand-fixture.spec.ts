import { test, expect } from '@playwright/test';

for (const [label, width, height] of [['desktop', 1440, 900], ['tablet', 820, 1180], ['mobile', 390, 844]] as const) {
  test(`configured identity and resources render on ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const fontResponses = new Map<string, number>();
    const consoleMessages: string[] = [];
    page.on('console', (msg) => consoleMessages.push(msg.text()));
    page.on('response', (response) => { if (response.url().includes('/fonts/fixture-')) fontResponses.set(new URL(response.url()).pathname, response.status()); });
    expect((await page.goto('/'))?.status()).toBe(200);
    await expect(page).toHaveTitle('Fixture Home');
    const logo = page.getByRole('link', { name: 'Fixture Studio home' }).locator('img');
    await expect(logo).toHaveAttribute('src', '/images/webclip.png');
    await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await expect(page.locator('[data-preloader] .preloader__side--left')).toContainText('Fixture Studio Films');
    await expect(page.locator('[data-preloader]')).toHaveAttribute('data-preloader-start-year', '2019');
    expect(consoleMessages.join('\n')).not.toMatch(/Ravi Klaassens|passion project|celebrating A24/i);
    await expect(page.locator('link[rel="shortcut icon"]')).toHaveAttribute('href', '/images/webclip.png');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/images/favicon.png');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'A changed home description for this fixture.');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', '/images/webclip.png');
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', '/images/webclip.png');
    await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(2);
    await expect(page.locator('link[rel="preload"][href="/fonts/fixture-body.woff2"]')).toHaveCount(1);
    await expect(page.locator('link[rel="preload"][href="/fonts/fixture-heading.woff2"]')).toHaveCount(1);
    const styles = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const theme = getComputedStyle(document.querySelector('.theme-base')!);
      return { black: root.getPropertyValue('--_colors---swatch--black').trim(), grey: root.getPropertyValue('--_colors---swatch--grey').trim(), white: root.getPropertyValue('--_colors---swatch--white').trim(), brand: root.getPropertyValue('--_colors---swatch--brand').trim(), background: theme.backgroundColor, grain: getComputedStyle(document.querySelector('.grain')!).backgroundImage };
    });
    expect(styles).toMatchObject({ black: '#102030', grey: '#aabbcc', white: '#eeddcc', brand: '#123456' });
    expect(styles.background).toBe('rgb(238, 221, 204)');
    expect(styles.grain).toContain('/images/webclip.png');
    const loaded = await page.evaluate(async () => {
      const faces = ['500 16px FixtureBody', '400 16px FixtureEyebrow', '400 16px FixtureHeading'];
      return Promise.all(faces.map(async (face) => (await document.fonts.load(face)).length));
    });
    expect(loaded).toEqual([1, 1, 1]);
    for (const name of ['fixture-body', 'fixture-eyebrow', 'fixture-heading']) expect(fontResponses.get(`/fonts/${name}.woff2`)).toBe(200);
    await expect(page.locator('main h1')).toHaveCSS('font-family', /FixtureHeading/);
  });
}

test('direct routes, refresh and 404 retain route-specific metadata', async ({ page, request }) => {
  const tvHtml = await (await request.get('/television')).text();
  expect(tvHtml).toContain('<title>A24 — Television</title>');
  expect(tvHtml).toContain('content="A24 — Television" property="og:title"');
  const productionHtml = await (await request.get('/production/tony')).text();
  expect(productionHtml).toContain('<title>Fixture Studio — Tony</title>');
  expect(productionHtml).toContain('content="/media/films/tony/trailer.webp" name="twitter:image"');
  const missing = await request.get('/no-such-page');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('<title>A24 — 404</title>');
  await page.goto('/television');
  await expect(page).toHaveTitle('A24 — Television');
  await page.reload();
  await expect(page).toHaveTitle('A24 — Television');
  await page.goto('/production/tony');
  await expect(page).toHaveTitle('Fixture Studio — Tony');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/media\/films\/tony\/trailer\.webp$/);
  await expect(page.locator('[data-scroll-next-credit]')).toContainText('Fixture Studio');
  await expect(page.locator('[data-scroll-next-credit] .scroll-to__credit-logo img')).toHaveAttribute('src', '/images/webclip.png');
  await expect(page.locator('[data-scroll-next-credit] svg')).toHaveCount(0);
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle('A24 — 404');
});
