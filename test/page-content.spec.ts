import { test, expect } from './support/fixtures';
import { ALL_PAGES, HELP_PAGES, UPDATES_PAGE } from './support/pages';

const KEPT_OUT_OF_SEARCH = new Set([UPDATES_PAGE.path, ...HELP_PAGES.map((p) => p.path)]);

// What Cloudflare redirects /about.html to (and /index.html to /): the one
// URL a crawler should be told about.
function cleanUrl(path: string): string {
  const withoutExtension = path.replace(/\.html$/, '');
  return `https://www.stmartinchelsfield.org.uk${withoutExtension === '/index' ? '/' : withoutExtension}`;
}


for (const page of ALL_PAGES) {
  test(`${page.path} shows its own title and heading`, async ({ page: pw }) => {
    await pw.goto(page.path);
    await expect(pw).toHaveTitle(new RegExp(page.titleContains));
    await expect(pw.locator('h1')).toHaveText(page.heading);
  });

  test(`${page.path} carries a canonical link`, async ({ page: pw }) => {
    await pw.goto(page.path);
    await expect(pw.locator('link[rel="canonical"]')).toHaveCount(1);
  });

  test(`${page.path} has no unreplaced {{TOKEN}} placeholders`, async ({ page: pw }) => {
    await pw.goto(page.path);
    const html = await pw.content();
    expect(html).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });
}

test('real pages are indexable; only the changelog and help guide carry noindex,nofollow', async ({ page }) => {
  for (const p of ALL_PAGES) {
    await page.goto(p.path);
    const robots = page.locator('meta[name="robots"]');
    if (KEPT_OUT_OF_SEARCH.has(p.path)) {
      await expect(robots, p.path).toHaveAttribute('content', 'noindex, nofollow');
    } else {
      await expect(robots, p.path).toHaveCount(0);
    }
  }
});

test('every page names its clean URL as canonical and og:url, never a .html one that redirects', async ({ page }) => {
  for (const p of ALL_PAGES) {
    await page.goto(p.path);
    await expect(page.locator('link[rel="canonical"]'), p.path).toHaveAttribute('href', cleanUrl(p.path));
    await expect(page.locator('meta[property="og:url"]'), p.path).toHaveAttribute('content', cleanUrl(p.path));
  }
});
