// Calendar entries shown without saying whose they are: a funeral, or a booking of the Brass
// Crosby Room. The whole title is one of the fixed ones below, never anything typed on the
// Google Calendar. Used by the importer that writes them, the merge gate that checks them and
// the build that keeps them off everything but the calendar itself.
// Design and security review: docs/plans/2026-12-private-calendar-entries.md.
export const FUNERAL_TITLE = 'Funeral';
export const ROOM_BOOKED_TITLE = 'Room booked';

// The only places each may be shown at.
export const PRIVATE_TITLE_PLACES = new Map([
  [FUNERAL_TITLE, ['St Martin of Tours', 'Well Hill Mission']],
  [ROOM_BOOKED_TITLE, ['Brass Crosby Room']],
]);

export const isPrivateEntry = (event) => PRIVATE_TITLE_PLACES.has(event.title);
export const publicEvents = (events) => events.filter((event) => !isPrivateEntry(event));

// Two events with the same identity are one event entered twice. The place counts for a private entry,
// because its fixed title says nothing else: funerals at both churches at one time are two funerals.
export const eventIdentity = (event) => [event.date, event.time, event.title, ...(isPrivateEntry(event) ? [event.location] : [])].join('|');

// Private entries are published from the first day of the month the import ran in, so the site
// keeps no long record of past funerals and hires. A whole month, so they are not trimmed daily.
export const firstPrivateEntryDate = (importedAt) => `${importedAt.slice(0, 7)}-01`;
