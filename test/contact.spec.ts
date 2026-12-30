import { test, expect } from './support/fixtures';
import { ALL_PAGES } from './support/pages';

// The Contact page was merged into Clergy & contacts (Philippa Rooke's mock-up, 30 Dec 2026).
// Its redirect is checked in test-unit/redirects.test.mjs.
test.describe('Contact details on the merged Clergy & contacts page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/people.html');
  });

  const section = (page: import('@playwright/test').Page, heading: string) =>
    page.locator('main section', { has: page.getByRole('heading', { level: 2, name: heading, exact: true }) });

  test('the Benefice office is the first port of call, with its phone number and email', async ({ page }) => {
    const office = section(page, 'Benefice office');
    await expect(office).toContainText('For enquiries about funerals, weddings, baptisms and general parish business please contact the Benefice office in the first instance:');
    await expect(office).toContainText('Mrs Suzanne Diamond');
    await expect(office.locator('a[href="mailto:office@smasch.org"]')).toHaveText('Email the Benefice office');
    await expect(office.locator('a[href="tel:+441689852905"]')).toHaveText('01689 852905');
  });

  test('Visit us gives the address and the directions link', async ({ page }) => {
    const visit = section(page, 'Visit us');
    await expect(visit).toContainText('Church Road, Chelsfield');
    await expect(visit).toContainText('BR6 7SN');
    await expect(visit.locator('a[href="visit-us.html"]')).toHaveCount(1);
  });

  test('the Gift Aid Secretary is gone, since the Treasurer now does that', async ({ page }) => {
    await expect(page.locator('main')).not.toContainText('Gift Aid Secretary');
    await expect(page.locator('main')).not.toContainText('Jim Rooke');
  });

  test('no page links to the old Contact page', async ({ request }) => {
    for (const { path } of ALL_PAGES) {
      expect(await (await request.get(path)).text(), path).not.toContain('contact.html');
    }
  });
});
