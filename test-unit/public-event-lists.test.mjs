// The two lists of events written into the pages must never name a funeral or a room booking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventListItems, eventsForSearchEngines } from '../scripts/public-event-lists.mjs';

const service = { date: '2027-01-20', time: '09:30', title: 'Holy Communion', location: 'St Martin of Tours' };
const events = [
  service,
  { ...service, title: 'Funeral' },
  { ...service, title: 'Zebedee Quux', location: 'Brass Crosby Room', roomBooking: true },
  { ...service, title: 'Choir Practice', location: 'Brass Crosby Room', roomBooking: true },
];

test('the list for people without JavaScript holds public events only', () => {
  const html = eventListItems(events);
  assert.equal(html.match(/<li>/g).length, 1);
  assert.match(html, /Holy Communion/);
});

test('the event data for search engines holds public events only', () => {
  const found = eventsForSearchEngines(events, { from: '2027-01-01', pageUrl: 'https://example.org/calendar', organizer: {} });
  assert.deepEqual(found.map((event) => event.name), ['Holy Communion']);
});
