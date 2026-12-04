/**
 * Production detail page E2E tests.
 *
 * Route-based coverage of all 24 production pages plus deep content checks on
 * representative records. Expected values are derived from the authoritative
 * catalog, never hardcoded.
 */
import { test, expect, gotoRoute, productionPath, PRODUCTION_SLUGS } from './support/fixtures';

const REPRESENTATIVE = [
  'backrooms',
  'marty-supreme',
  'the-brutalist',
  'lady-bird',
  'beef',
  'euphoria',
];

for (const slug of REPRESENTATIVE) {
  test(`production page renders authoritative content: ${slug}`, async ({
    page,
    catalog,
    runtimeErrors,
  }) => {
    const production = catalog.bySlug(slug);
    const status = await gotoRoute(page, productionPath(slug), { gallery: false });
    expect(status).toBe(200);
    await expect(page).toHaveTitle(`A24 — ${production.title}`);

    // Title
    await expect(page.locator('[data-production-hero] h1')).toHaveText(production.title);

    // Credits (label + every name, in billing order)
    const creditText = await page.locator('.production__credits').innerText();
    const normalizedCredits = creditText.replace(/\s+/g, ' ').trim();
    for (const label of [
      catalog.siteConfig.labels.credits.directedBy,
      catalog.siteConfig.labels.credits.writtenBy,
      catalog.siteConfig.labels.credits.starring,
    ]) {
      expect(normalizedCredits).toContain(label);
    }
    for (const name of [
      ...production.directors,
      ...production.writers,
      ...production.cast,
    ]) {
      expect(normalizedCredits, `credit "${name}" on ${slug}`).toContain(name);
    }

    // Metadata rows
    const metadataText = (await page.locator('.production__metadata').innerText()).replace(
      /\s+/g,
      ' '
    );
    expect(metadataText).toContain(production.releaseYear);
    expect(metadataText).toContain(production.genres.join(', '));
    if (production.languages.length > 0) {
      expect(metadataText).toContain(production.languages.join(', '));
    }
    if (production.runtime) expect(metadataText).toContain(production.runtime);
    if (production.episodes) expect(metadataText).toContain(production.episodes);

    // Synopsis
    await expect(page.locator('.description__synopsis')).toContainText(production.synopsis);

    // Artwork: local and actually decoded.
    const poster = page.locator('.trailer img');
    await expect(poster).toHaveAttribute('src', production.trailerPosterSrc);
    await expect(poster).toHaveAttribute('alt', production.trailerPosterAlt);
    await expect
      .poll(() => poster.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
        message: 'trailer poster must load',
      })
      .toBe(true);
    await expect(page.locator('.description__vector img')).toHaveAttribute(
      'src',
      production.vectorSrc
    );

    // Trailer contract
    // The runtime splits the quote into per-word/per-line elements for its
    // reveal animation, so raw textContent has no stable whitespace. The
    // contract is: the same characters in the same order, the original string
    // preserved on the element, and the accessibility tree exposing the quote
    // as normal readable text.
    const quote = page.locator('[data-trailer-quote-text]');
    await expect(quote).toHaveAttribute('data-trailer-quote-source', production.trailerQuote);
    await expect
      .poll(async () => ((await quote.textContent()) ?? '').replace(/\s+/g, ''))
      .toBe(production.trailerQuote.replace(/\s+/g, ''));
    await expect(quote).toMatchAriaSnapshot(`- paragraph: ${JSON.stringify(production.trailerQuote)}`);
    const trailerTrigger = page.locator('[data-trailer-src]');
    await expect(trailerTrigger).toHaveCount(1);
    await expect(trailerTrigger).toHaveAttribute(
      'data-trailer-src',
      (production.localVideo || production.youtubeId) as string
    );
    await expect(trailerTrigger).toHaveAttribute('data-trailer-still', production.trailerPosterSrc);
    await expect(trailerTrigger).toHaveText(
      new RegExp(catalog.siteConfig.labels.production.watchTrailer)
    );

    // External destinations
    const ctaLinks = await page
      .locator('.production__cta a')
      .evaluateAll((els) => els.map((el) => ({ href: el.getAttribute('href'), text: (el.textContent ?? '').trim() })));
    const expectedLinks = [
      ...(production.streaming
        ? [{ url: production.streaming, label: catalog.siteConfig.labels.links.streaming }]
        : []),
      ...(production.purchase
        ? [{ url: production.purchase, label: catalog.siteConfig.labels.links.purchase }]
        : []),
      ...production.additionalLinks,
    ];
    expect(ctaLinks.map((link) => link.href)).toEqual(expectedLinks.map((link) => link.url));
    for (const link of ctaLinks) {
      expect(link.href?.startsWith('https://')).toBe(true);
    }

    // UP NEXT shelf: same category, includes self, 12 items, correct fields.
    const roster = catalog.productions.filter((p) => p.category === production.category);
    const shelfItems = page.locator('[data-scroll-next-item]');
    await expect(shelfItems).toHaveCount(roster.length);
    const shelfSlugs = await shelfItems
      .locator('[data-scroll-next-field="slug"]')
      .allTextContents();
    expect(shelfSlugs).toEqual(roster.map((p) => p.slug));
    for (const [index, item] of roster.entries()) {
      const row = shelfItems.nth(index);
      await expect(row.locator('[data-scroll-next-field="slug"]')).toHaveText(item.slug);
      await expect(row.locator('[data-scroll-next-field="title"]')).toHaveText(item.title);
      await expect(row.locator('[data-scroll-next-field="year"]')).toHaveText(item.releaseYear);
      await expect(row.locator('[data-scroll-next-field="type"]')).toHaveText(item.category);
      await expect(row.locator('[data-scroll-next-field="disc-art-url"]')).toHaveText(item.discSrc);
      await expect(row.locator('[data-scroll-next-field="genre"]')).toHaveText(
        item.genres.join(', ')
      );
      await expect(row.locator('[data-scroll-next-field="runtime"]')).toHaveText(
        (item.runtime ?? item.episodes) as string
      );
    }

    // Metadata for sharing.
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      production.metaDescription
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      `A24 — ${production.title}`
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      production.trailerPosterSrc
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`/production/${production.slug}$`)
    );

    expect(runtimeErrors.pageErrors).toEqual([]);
    expect(runtimeErrors.badResponses, 'no missing local asset on a production page').toEqual([]);
  });
}

/**
 * Route-level coverage: one test per production page so a failure names the
 * route. Slugs are needed at collection time (before fixtures run), so they are
 * read from the data file's text; the first test proves that list is exactly
 * the authoritative catalog, so a parsing drift can never hide a route.
 */
test.describe('all 24 production routes', () => {
  test('route list under test equals the authoritative catalog', async ({ catalog }) => {
    expect(PRODUCTION_SLUGS).toEqual(catalog.productions.map((p) => p.slug));
    expect(PRODUCTION_SLUGS).toHaveLength(24);
    expect(new Set(PRODUCTION_SLUGS).size).toBe(24);
  });

  for (const slug of PRODUCTION_SLUGS) {
    test(`/production/${slug} loads with its title, shelf and local assets`, async ({
      page,
      catalog,
      runtimeErrors,
    }) => {
      const production = catalog.bySlug(slug);
      const status = await gotoRoute(page, productionPath(slug), { gallery: false });
      expect(status, `HTTP status of /production/${slug}`).toBe(200);
      await expect(page).toHaveTitle(`A24 — ${production.title}`);
      await expect(page.locator('[data-production-hero] h1')).toHaveText(production.title);
      await expect(page.locator('[data-barba="container"]')).toHaveAttribute(
        'data-barba-namespace',
        'production'
      );

      // Both artwork images decode (a 200 with a broken image would still fail).
      for (const selector of ['.trailer img', '.description__vector img']) {
        await expect
          .poll(
            () =>
              page
                .locator(selector)
                .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
            { message: `${selector} on /production/${slug} must decode` }
          )
          .toBe(true);
      }

      // The UP NEXT shelf scene is built by the runtime from the roster.
      const shelf = page.locator('[data-scroll-next]');
      await expect(shelf).toHaveAttribute('data-scroll-next-ready', 'true');
      await expect(page.locator('[data-scroll-next-canvas] canvas')).toHaveCount(1);

      expect(
        runtimeErrors.pageErrors,
        `/production/${slug} must not throw uncaught JS errors`
      ).toEqual([]);
      expect(
        runtimeErrors.badResponses,
        `/production/${slug} must not request a missing asset`
      ).toEqual([]);
      expect(runtimeErrors.failedRequests, `/production/${slug} failed requests`).toEqual([]);
    });
  }
});
