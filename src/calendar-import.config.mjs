// Rules for `npm run import:calendar` (scripts/import-calendar.mjs), which turns the
// parish's public Google Calendars into src/events.imported.mjs. Everything that decides
// what reaches the website lives here, so it can be read and changed in one place.
//
// WHAT IS PUBLISHED: a date, a time, a tidied title and a place. Never an event's notes
// (they hold names, phone numbers and email addresses) and never anything on the deny list.
// Agreed with Greg, 6 Nov 2026: the Parish Room calendar is left out, and so was the Crosby Room
// one until Greg asked for it on 30 Nov 2026 (only a whole title that is on the approved list publishes
// there as a public event). The Toddler Group is left out too: its
// calendar entry repeats every Tuesday with no school holidays, so it would show sessions that
// do not run; the Groups page describes it instead. Weddings, baptisms and memorial services for a
// named person are never published. Since 30 Dec 2026 (Greg, at the parish's request) a funeral and a
// Brass Crosby Room booking are shown: a funeral only as "Funeral", a booking by its title as typed
// if that is no more than a name (scripts/room-booking-title.mjs), otherwise as "Room booked". Every import comes as a pull request, checked by the merge gate.
//
// THE CALENDAR IDS are not in this repository (it is public, and these calendars hold
// private bookings). They live in `.calendar-sources.local.json`, which git ignores; see
// `.calendar-sources.example.json` for its shape.

// The range moves forward with the date of the import: to the end of the sixth month ahead,
// keeping the last twelve months of past events (never earlier than the first import). The
// merge gate requires an import's range to be exactly this for its date.
export const FIRST_IMPORT_DATE = '2026-09-01';
export const MONTHS_AHEAD = 6;
export const MONTHS_KEPT = 12;

export function importRange(today) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(today);
  if (!match) throw new RangeError('the import date must be YYYY-MM-DD');
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const isoDate = (month, day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  const kept = isoDate(monthIndex - MONTHS_KEPT, 1);
  return {
    from: kept > FIRST_IMPORT_DATE ? kept : FIRST_IMPORT_DATE,
    until: isoDate(monthIndex + MONTHS_AHEAD + 1, 0), // day 0: the last day of the month before
  };
}

// One entry per calendar the importer may read. `location` is where its events are held
// unless the title says otherwise (see TITLE_PREFIXES); `only` keeps just matching titles.
export const SOURCE_RULES = {
  // `funerals`: a whole title matching FUNERAL_ENTRY, after this calendar's `ownPrefix`, is shown as "Funeral",
  // unless its place field names somewhere other than `ownPlace` (a crematorium, say).
  'Church': { location: 'St Martin of Tours', funerals: true, ownPrefix: /^(church|st\.?\s?martin['’]?s?)\s*:\s*/i, ownPlace: /\bst\.?\s?martin|\bBR6 7SN\b/i },
  'Parish Events': { location: 'St Martin of Tours' },
  'Well Hill': { location: 'Well Hill Mission', funerals: true, ownPrefix: /^well hill\s*:\s*/i, ownPlace: /\bwell hill\b/i },
  // Added 30 Nov 2026. `idOptional`: until its ID is in the sources file the import warns and
  // carries on without it, so the daily routine keeps working in the meantime.
  // `exactTitlesOnly`: this calendar holds private hires, so a title publishes only if the whole title
  // (any case) is on ALLOWED_TITLES. The looser CANONICAL_TITLES patterns are NOT applied here: they
  // match anywhere in a title, so "Piano lessons - Jane Doe" would have become a public event.
  // `showBookings`: every other timed entry is shown as a room booking (scripts/room-booking-title.mjs).
  'Crosby Room': { location: 'Brass Crosby Room', idOptional: true, exactTitlesOnly: true, showBookings: true },
};

// The only wording shown as "Funeral", and it must be the whole title. A title with a name or another
// place does not match, so the parish decides: "Funeral" shows, "Private funeral" does not. ("Funeral and
// private cremation" does show: there the funeral itself is not the private part.)
export const FUNERAL_ENTRY = /^funeral(?: service)?(?: (?:followed by|and|&) (?:private )?(?:burial|interment|committal|cremation))?$/i;

// Room bookings are often struck out by editing the title, and not always at the start of it.
export const BOOKING_OFF = /cancel|postpone/i;

// A title is published only if, once tidied, it is on this list or is the tidy spelling of a
// CANONICAL_TITLES entry below. Anything else is held back and reported when you run the
// import ("not yet approved"): if it is genuinely public, add its tidy title here. This is
// the main privacy protection, because a funeral can be written in endless ways ("Interment",
// "Thanksgiving for the life of ...", "Requiem") and no block list catches them all.
export const ALLOWED_TITLES = [
  'Bell Ringing in connection with District Meeting',
  'Benefice Holy Communion',
  'Chelsfield Evening WI Christmas Service',
  'Chelsfield Players ‘Christmas Carol’',
  'Choral Evensong with Advent Carols',
  'Christingle Service',
  'Christmas Holy Communion',
  'Family Worship',
  'Holy Communion Benefice Service',
  'Holy Communion Service with giving of gifts',
  'Mattins',
  'Midnight Mass',
  'Morning Worship',
  'Patronal Festival',
  'Police drop in surgery',
  'Remembrance Day Service',
  'Thanksgiving and Memorial Service',
  'Village School Christmas Service',
  'Well Hill: Holy Communion',
  'Well Hill: Morning Prayer',
  'Worlds End Music Concert',
];

// A second layer on top of the approved list: titles that are never published whatever the
// list says, and text that looks like contact details.
export const DENY_TITLE = /funeral|burial|interment|committal|requiem|cremat|\bwake\b|wedding|marriage|banns|\bvows\b|baptism|christening|\bnaming\b|confirmation|thanksgiving for the (life|birth)|celebration of life|private|booking|\bbooked\b|\bhire\b|reserved|rehears|unavailable|testing|preparation|preparing for|in use for|electrical|contractor|pastoral|home communion|flowers|\bpcc\b|safeguarding|\baway\b|birthday/i;
export const BLOCKED_TEXT = /\d{5,}|@|https?:|www\./i;

// The parish writes "Church:", "Village Hall:" and so on at the start of a title to say
// where it is. We use that as the place and drop it from the title. First match wins.
export const TITLE_PREFIXES = [
  { pattern: /^all souls church\s*:\s*/i, location: 'All Souls, Pratts Bottom' },
  { pattern: /^(church\s*&\s*crosby room|church|st\.?\s?martins?)\s*:\s*/i, location: 'St Martin of Tours' },
  { pattern: /^(chelsfield )?village hall\s*:\s*/i, location: 'Chelsfield Village Hall' },
  { pattern: /^st\.?\s?mary['’]?s\s*:\s*/i, location: "St Mary's" },
  { pattern: /^crosby room\s*[:.]\s*/i, location: 'Brass Crosby Room' },
];

// The parish's own wording varies ("Church:Taize service of prayers and readings", "Local
// history group"), so known events are given one spelling. First match wins.
export const CANONICAL_TITLES = [
  { pattern: /quiz night/i, title: "Annual St Martin's Quiz Night", location: 'Chelsfield Village Hall' },
  { pattern: /autumn walk/i, title: "Autumn Walk from St Martin's Church" },
  { pattern: /quarter pe[ae]l/i, title: 'Bells Quarter Peal' },
  { pattern: /evensong.*harvest/i, title: 'Choral Evensong (Harvest Festival)' },
  { pattern: /harvest festival holy communion/i, title: 'Holy Communion (Harvest Festival)' },
  { pattern: /lessons/i, title: 'Festival of 9 Lessons & Carols' },
  { pattern: /taiz/i, title: 'Taizé Service of Prayers and Readings' },
  { pattern: /visiting ringers/i, title: 'Visiting Ringers' },
  { pattern: /ringing practice/i, title: 'Bell Ringing Practice' },
  { pattern: /choir practice/i, title: 'Choir Practice' },
  { pattern: /^holy communion \(bcp\)/i, title: 'Holy Communion (BCP)' },
  { pattern: /^holy communion service$/i, title: 'Holy Communion' },
  { pattern: /^choral evensong( service)?$/i, title: 'Choral Evensong' },
  { pattern: /^sung eucharist \(bcp\)/i, title: 'Sung Eucharist (BCP)' },
  { pattern: /churchyard working party/i, title: 'Churchyard Working Party' },
  { pattern: /community cafe/i, title: 'Chelsfield Community Cafe' },
  { pattern: /local history/i, title: 'Local History Group' },
  { pattern: /repair cafe/i, title: 'Repair Cafe' },
  { pattern: /messy church/i, title: 'Messy Church (Benefice Event)' },
];

// The church-year name of a Sunday (or festival) is kept on the Google Calendar as an all-day
// entry with the parish's own shorthand ("Trinity 14 Creation Sunday", "2nd of Advent"). Only
// a name that matches a rule here is published, spelt the same way every time, and shown with
// the day on the calendar page. First match wins. A Sunday's name that matches nothing is held
// back and reported by the import, so a person can add a rule (same approach as ALLOWED_TITLES).
const ordinal = (n) => {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th';
  return `${n}${suffix}`;
};
export const SUNDAY_NAME_RULES = [
  { pattern: /^trinity ([1-9]|1\d|2[0-7])\s*[-–:]?\s*(creation sunday|bible sunday)?$/i, name: (m) => `${ordinal(Number(m[1]))} Sunday after Trinity${m[2] ? ` (${m[2].toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())})` : ''}` },
  { pattern: /^(\d{1,2})(?:st|nd|rd|th) sunday (before|after) (advent|trinity|epiphany|easter|christmas)$/i, name: (m) => `${ordinal(Number(m[1]))} Sunday ${m[2].toLowerCase()} ${m[3][0].toUpperCase()}${m[3].slice(1).toLowerCase()}` },
  { pattern: /^(\d{1,2})(?:st|nd|rd|th) (?:sunday )?of (advent|lent|easter|christmas)$/i, name: (m) => `${ordinal(Number(m[1]))} Sunday of ${m[2][0].toUpperCase()}${m[2].slice(1).toLowerCase()}` },
  { pattern: /^christ the king$/i, name: () => 'Christ the King' },
  { pattern: /^advent sunday$/i, name: () => 'Advent Sunday' },
  { pattern: /^harvest festival$/i, name: () => 'Harvest Festival' },
  { pattern: /^all saints(?: day)?$/i, name: () => 'All Saints’ Day' },
  { pattern: /^(palm sunday|easter day|easter sunday|pentecost|whitsun|trinity sunday|mothering sunday|epiphany|candlemas|ash wednesday|good friday|maundy thursday|ascension day|remembrance sunday)$/i, name: (m) => m[1].toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase()) },
];
