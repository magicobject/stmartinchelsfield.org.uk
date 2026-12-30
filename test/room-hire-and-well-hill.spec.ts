import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './support/fixtures';

// Steve McCann's requests (29 Dec 2026): a Room Hire page and a Well Hill page, both in the menu.
const publicDir = join(__dirname, '..', 'public');

test.describe('Room hire', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/room-hire.html');
  });

  test('gives the 2027 price, as on the booking form', async ({ page }) => {
    await expect(page.locator('main')).toContainText('First 2 hours £42');
    await expect(page.locator('main')).toContainText('After that £17 for each extra hour');
    await expect(page.locator('main')).toContainText('deposit of at least a third');
  });

  test('both forms download as PDFs', async ({ page, request }) => {
    const links = page.locator('main a[href$=".pdf"]');
    await expect(links).toHaveCount(2);
    for (const link of await links.all()) {
      const response = await request.get((await link.getAttribute('href'))!);
      expect(response.status()).toBe(200);
      expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
    }
  });

  test('bookings go to the Bookings Manager, and no address is shown as text', async ({ page }) => {
    await expect(page.locator('main a[href="mailto:bookings@stmartinchelsfield.org.uk"]').first()).toBeVisible();
    expect(await page.locator('main').innerText()).not.toContain('@');
  });

  test('Groups & Activities sends hirers here', async ({ page }) => {
    await page.goto('/get-involved.html');
    await expect(page.getByRole('link', { name: /Hiring the room/ })).toHaveAttribute('href', 'room-hire.html');
  });
});

test.describe('Well Hill', () => {
  test('its service times agree with the Services page', async ({ page }) => {
    await page.goto('/services.html');
    const servicesSection = page.locator('main div', { has: page.getByRole('heading', { name: 'Well Hill Mission Church' }) }).last();
    await expect(servicesSection).toContainText('11am');
    await expect(servicesSection).toContainText('2nd Sunday Morning Prayer');
    await expect(servicesSection).toContainText('4th Sunday Holy Communion');
    await expect(servicesSection.locator('a[href="well-hill.html"]')).toHaveCount(1);
    await page.goto('/well-hill.html');
    await expect(page.locator('main')).toContainText('2nd Sunday 11am Morning Prayer');
    await expect(page.locator('main')).toContainText('4th Sunday 11am Holy Communion');
  });

  test('has the address, directions and no address or personal number as text', async ({ page }) => {
    await page.goto('/well-hill.html');
    const main = page.locator('main');
    await expect(main).toContainText('BR6 7PR');
    await expect(main).toContainText('itself.maps.mason');
    const text = await main.innerText();
    expect(text).not.toContain('@');
    expect(text.match(/\b0\d{4} ?\d{6}\b/g)).toEqual(['01689 852905']); // the Benefice office only
  });
});

test('the new photos carry no hidden metadata (two of the originals held a GPS position)', () => {
  for (const folder of ['room-hire', 'well-hill']) {
    for (const file of readdirSync(join(publicDir, 'img', folder))) {
      const bytes = readFileSync(join(publicDir, 'img', folder, file));
      expect(bytes.length, file).toBeLessThan(300 * 1024);
      for (const marker of ['Exif\0', 'http://ns.adobe.com/xap', 'Photoshop 3.0']) {
        expect(bytes.includes(Buffer.from(marker, 'latin1')), `${file} contains ${marker}`).toBe(false);
      }
    }
  }
});

test('the forms do not carry an author\'s name in their hidden properties', () => {
  for (const file of readdirSync(join(publicDir, 'docs'))) {
    const pdf = readFileSync(join(publicDir, 'docs', file)).toString('latin1');
    const authors = [...pdf.matchAll(/\/Author\s?\(([^)]*)\)|<dc:creator>([\s\S]*?)<\/dc:creator>/g)]
      .map((match) => (match[1] ?? match[2]).replace(/<[^>]*>/g, '').trim());
    expect(authors.filter((author) => author !== ''), file).toEqual([]);
  }
});
