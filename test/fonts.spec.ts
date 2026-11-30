import { test, expect } from './support/fixtures';
import { ALL_PAGES } from './support/pages';

// Fonts come from this site (public/fonts), not Google, so reading a page never
// sends the visitor's address to Google. The only Google request left is the
// map on the home and Visit Us pages.

test('no page asks Google Fonts for anything, and the page fonts really load', async ({ page }) => {
  const externalFontRequests: string[] = [];
  page.on('request', (request) => {
    // Only the site's own frame: Google's map embed loads its own fonts inside its iframe.
    if (request.frame() !== page.mainFrame()) return;
    if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) externalFontRequests.push(request.url());
  });

  for (const sitePage of ALL_PAGES) {
    await page.goto(sitePage.path);
  }
  expect(externalFontRequests).toEqual([]);

  await page.goto('/index.html');
  const fontsReady = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      body: document.fonts.check('16px Inter'),
      heading: document.fonts.check('600 32px Fraunces'),
    };
  });
  expect(fontsReady).toEqual({ body: true, heading: true });
});

test('the font files are served as woff2 from this site', async ({ request }) => {
  for (const fileName of ['fraunces-normal-latin', 'fraunces-italic-latin', 'inter-normal-latin']) {
    const response = await request.get(`/fonts/${fileName}.woff2`);
    expect(response.status(), fileName).toBe(200);
    const bytes = await response.body();
    expect(bytes.subarray(0, 4).toString('latin1'), `${fileName} is a woff2 file`).toBe('wOF2');
  }
});
