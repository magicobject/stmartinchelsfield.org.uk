// Calendar entries that are shown but never promoted: a funeral, or a booking of the Brass Crosby
// Room. A funeral is only ever the fixed word below. A booking shows its title as typed, or "Room
// booked" when that says too much (scripts/room-booking-title.mjs), and always carries
// `roomBooking: true`: never work out that something is a booking from its title, because a hire can
// be typed with the same words as a public event. Used by the importer that writes them, the merge
// gate that checks them and the build that keeps them off everything but the calendar itself.
// Design and security review: docs/plans/2026-12-private-calendar-entries.md.
export const FUNERAL_TITLE = 'Funeral';
export const ROOM_BOOKED_TITLE = 'Room booked';

// The only places each may be shown at.
export const FUNERAL_PLACES = ['St Martin of Tours', 'Well Hill Mission'];
export const ROOM_BOOKING_PLACE = 'Brass Crosby Room';

export const isRoomBooking = (event) => event.roomBooking === true;
export const isPrivateEntry = (event) => isRoomBooking(event) || event.title === FUNERAL_TITLE;
export const publicEvents = (events) => events.filter((event) => !isPrivateEntry(event));

// Two events with the same identity are one event entered twice. The place counts for a private entry,
// because its title may say nothing else: funerals at both churches at one time are two funerals.
export const eventIdentity = (event) => [event.date, event.time, event.title, ...(isPrivateEntry(event) ? [event.location] : [])].join('|');

// Private entries are published from the first day of the month the import ran in, so the site
// keeps no long record of past funerals and hires. A whole month, so they are not trimmed daily.
export const firstPrivateEntryDate = (importedAt) => `${importedAt.slice(0, 7)}-01`;
