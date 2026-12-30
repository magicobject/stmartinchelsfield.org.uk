// The lists of events that the build writes into the pages themselves: one for people without
// JavaScript, one for search engines. Funerals and room bookings are left out of both
// (src/private-entries.mjs). Pure functions, tested in test-unit/public-event-lists.test.mjs.
import { publicEvents } from '../src/private-entries.mjs';
import { formatEventDate, formatTime12h, placeFor } from '../src/events.config.mjs';

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function eventListItems(events) {
  return publicEvents(events).filter((event) => !event.weekly).map((event) => {
    const place = event.location ? ` — ${escapeHtml(event.location)}` : '';
    return `          <li>${formatEventDate(event.date)}, ${formatTime12h(event.time)} — ${escapeHtml(event.title)}${place}</li>`;
  }).join('\n');
}

export function eventsForSearchEngines(events, { from, pageUrl, organizer }) {
  return publicEvents(events)
    .filter((event) => event.date >= from)
    .map((event) => ({
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: event.title,
      startDate: `${event.date}T${event.time}:00`,
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      eventStatus: 'https://schema.org/EventScheduled',
      location: placeFor(event.location),
      organizer,
      url: pageUrl,
    }));
}
