import { test, expect } from './support/fixtures';
import { ALL_PAGES } from './support/pages';

// A partially sighted visitor can hover over any photo and get its description
// (the tooltip is also what some magnifier and speech tools read out). The hover
// text is the same sentence as the screen-reader description, so the two never drift apart.
test.describe('Photo hover descriptions', () => {
  test('every photo with a description also shows it as hover text, on every page', async ({ page }) => {
    let photosChecked = 0;
    for (const sitePage of ALL_PAGES) {
      await page.goto(sitePage.path);
      const photos = await page.locator('main img').evaluateAll((images) =>
        images.map((image) => ({
          src: image.getAttribute('src') ?? '',
          alt: image.getAttribute('alt') ?? '',
          title: image.getAttribute('title') ?? '',
        })),
      );
      for (const photo of photos) {
        photosChecked += 1;
        if (photo.alt.trim() !== '') {
          expect(photo.title, `${sitePage.path}: ${photo.src} needs hover text matching its alt text`).toBe(photo.alt);
        }
      }
    }
    expect(photosChecked).toBeGreaterThan(10);
  });
});
