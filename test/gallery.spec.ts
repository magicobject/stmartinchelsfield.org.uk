import { test, expect } from './support/fixtures';

// Parish requirement R11 (Steve McCann's item 24): "We'd like a button at the top
// for 'Gallery'... in Philippa's absence I can't yet provide the content." So: the
// menu item and a page that says plainly that photos are coming, built so photos
// can be added later by editing one config file (src/gallery.config.mjs).
test.describe('Gallery', () => {
  test('there is a Gallery item in the primary menu on every page, and it opens the Gallery page', async ({ page }) => {
    for (const path of ['/index.html', '/about.html', '/contact.html', '/safeguarding.html']) {
      await page.goto(path);
      await expect(page.locator('nav#primary-nav a[href="gallery.html"]')).toHaveText('Gallery');
    }
    await page.goto('/index.html');
    await page.locator('nav#primary-nav a[href="gallery.html"]').click();
    await expect(page).toHaveURL(/gallery\.html$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gallery');
  });

  test('the Gallery link is current on the Gallery page', async ({ page }) => {
    await page.goto('/gallery.html');
    await expect(page.locator('nav#primary-nav a[aria-current="page"]')).toHaveText('Gallery');
  });

  test('shows the parish photographs, each with alt text and no broken images, grouped into landscape and portrait rows', async ({ page }) => {
    await page.goto('/gallery.html');
    const main = page.locator('main');
    await expect(main.locator('.gallery-row--wide')).toHaveCount(1);
    await expect(main.locator('.gallery-row--tall')).toHaveCount(1);
    const images = main.locator('.gallery-item img');
    expect(await images.count()).toBeGreaterThan(0);
    await page.evaluate(() => document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')));
    await page.waitForLoadState('load');
    for (let i = 0; i < (await images.count()); i++) {
      const img = images.nth(i);
      await expect(img).toHaveAttribute('alt', /\S/);
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
    for (const kind of ['wide', 'tall']) {
      const row = main.locator(`.gallery-row--${kind}`);
      for (const f of await row.locator('img').evaluateAll((els) => els.map((e) => [Number(e.getAttribute('width')), Number(e.getAttribute('height'))]))) {
        expect(kind === 'wide' ? f[0] >= f[1] : f[0] < f[1]).toBe(true);
      }
    }
  });

  test('invites people with photos to get in touch with a clear button, without inventing a process', async ({ page }) => {
    await page.goto('/gallery.html');
    const button = page.locator('main a.btn-outline[href="contact.html"]');
    await expect(button).toHaveCount(1);
    await expect(button).toHaveText(/Share a photograph/);
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('is in the sitemap once and found by site search', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap.split('/gallery</loc>').length - 1).toBe(1);
    const index = await (await request.get('/search-index.json')).text();
    expect(index).toContain('gallery.html');
  });

  test('with thirteen items the menu still sits in one row at 1150px and fits inside the page', async ({ page }) => {
    await page.setViewportSize({ width: 1150, height: 800 });
    await page.goto('/index.html');
    const links = page.locator('nav#primary-nav a');
    expect(await links.count()).toBe(13);
    const tops = new Set<number>();
    for (let i = 0; i < (await links.count()); i++) {
      const box = (await links.nth(i).boundingBox())!;
      tops.add(Math.round(box.y));
      expect(box.x + box.width).toBeLessThanOrEqual(1150);
    }
    expect(tops.size).toBe(1);
  });
});
