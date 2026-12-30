import { test, expect } from './support/fixtures';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

// Funerals and room bookings show on the calendar under fixed titles, and nowhere else.
// The entries are made up, in the current month, so the calendar opens on them.
const isoDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const now = new Date();
const midMonth = isoDate(new Date(now.getFullYear(), now.getMonth(), 15));
const tomorrow = isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

const booking = (date: string, time: string) => ({ date, time, title: 'Room booked', location: 'Brass Crosby Room', kind: 'private', special: false });
const funeral = (date: string, time: string) => ({ date, time, title: 'Funeral', location: 'St Martin of Tours', kind: 'private', special: false });

async function serveEvents(page: Page, events: object[]) {
  await page.route(/\/js\/calendar-events\.js(\?|$)/, (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `window.CALENDAR_EVENTS = ${JSON.stringify(events)}; window.CALENDAR_DAY_NAMES = {};`,
  }));
}

test('a day box shows the public event before private entries, and the day view lists all in time order', async ({ page }) => {
  await serveEvents(page, [booking(midMonth, '09:00'), funeral(midMonth, '11:00'),
    { date: midMonth, time: '18:30', title: 'Choral Evensong', location: 'St Martin of Tours', kind: 'service', special: false }]);
  await page.goto('/calendar.html');
  const box = page.locator(`.cal-day[data-date="${midMonth}"]`);
  await expect(box.locator('.cal-chip')).toHaveText(['6:30pm Choral Evensong', '9am Room booked', '+1 more']);
  await expect(box).toHaveAttribute('aria-label', /15 6:30pm Choral Evensong 9am Room booked \+1 more, /);

  await box.click();
  await expect(page.locator('.cal-agenda-title')).toHaveText(['Room booked', 'Funeral', 'Choral Evensong']);
  await expect(page.locator('.cal-agenda-location')).toHaveText(['Brass Crosby Room', 'St Martin of Tours', 'St Martin of Tours']);
  const { violations } = await new AxeBuilder({ page }).include('#cal-root').analyze();
  expect(violations).toEqual([]);
});

test('a day with many bookings shows two and counts the rest', async ({ page }) => {
  await serveEvents(page, Array.from({ length: 14 }, (_, i) => booking(midMonth, `${String(i + 8).padStart(2, '0')}:00`)));
  await page.goto('/calendar.html');
  await expect(page.locator(`.cal-day[data-date="${midMonth}"] .cal-chip`)).toHaveText(['8am Room booked', '9am Room booked', '+12 more']);
});

test('the homepage never offers a funeral or a room booking as what is on next', async ({ page }) => {
  await serveEvents(page, [booking(tomorrow, '09:00'), funeral(tomorrow, '11:00')]);
  await page.goto('/');
  await expect(page.locator('[data-whats-next]')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/Room booked|Funeral/);
});
