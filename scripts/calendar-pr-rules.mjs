// What makes a pull request "only a calendar update", so the merge gate may merge it with
// nobody looking. These checks stand in for the person who used to review the diff, so they
// fail closed: anything unexpected means "no". Pure functions; the git and build work is in
// scripts/check-calendar-pr.mjs, and the tests are test-unit/calendar-pr-rules.test.mjs.
import { renderImportedModule } from './render-imported-events.mjs';
import { countChanges, nextBuildNumber, withCalendarEntry } from './calendar-changelog.mjs';
import { roomBookingTitle } from './room-booking-title.mjs';
import { FUNERAL_PLACES, ROOM_BOOKING_PLACE, eventIdentity, firstPrivateEntryDate, isPrivateEntry, isRoomBooking, publicEvents } from '../src/private-entries.mjs';
import { SOURCE_RULES, ALLOWED_TITLES, CANONICAL_TITLES, TITLE_PREFIXES, DENY_TITLE, BLOCKED_TEXT, importRange } from '../src/calendar-import.config.mjs';

export const DATA_FILE = 'src/events.imported.mjs';
export const CHANGELOG_FILE = 'src/pages/updates.html';
export const BUILD_NUMBER_FILE = 'build-number.json';

// An import that loses more than this share of the upcoming events is held for a person:
// it is far more likely that a Google feed broke than that the parish cancelled them.
export const LARGEST_UPCOMING_DROP = 0.25;
// Likewise one that gains an implausible number (the largest honest one so far added 25), in
// the months already covered, or per month the range has newly reached (about 35 so far).
// Room bookings are counted separately, with the same limits.
export const MOST_EVENTS_ADDED = 100;

const APPROVED_TITLES = new Set([...ALLOWED_TITLES, ...CANONICAL_TITLES.map((entry) => entry.title)]);
const KNOWN_LOCATIONS = new Set([
  ...Object.values(SOURCE_RULES).map((rule) => rule.location),
  ...TITLE_PREFIXES.map((entry) => entry.location),
  ...CANONICAL_TITLES.flatMap((entry) => (entry.location ? [entry.location] : [])),
]);

// Every name SUNDAY_NAME_RULES can produce.
const DAY_NAME = /^(?:(?:[1-9]|[12]\d)(?:st|nd|rd|th) Sunday (?:after Trinity(?: \((?:Creation Sunday|Bible Sunday)\))?|(?:before|after) (?:Advent|Epiphany|Easter|Christmas|Trinity)|of (?:Advent|Lent|Easter|Christmas))|Christ the King|Advent Sunday|Harvest Festival|All Saints’ Day|Palm Sunday|Easter Day|Easter Sunday|Pentecost|Whitsun|Trinity Sunday|Mothering Sunday|Epiphany|Candlemas|Ash Wednesday|Good Friday|Maundy Thursday|Ascension Day|Remembrance Sunday)$/;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function unexpectedFiles(changedFiles) {
  return changedFiles.filter((file) => file !== DATA_FILE && file !== CHANGELOG_FILE && file !== BUILD_NUMBER_FILE && !file.startsWith('public/'));
}

// Reads the generated data file WITHOUT running it. Returns { meta, events, dayNames },
// or throws with a reason that never quotes the file.
export function parseImportedModule(text) {
  const meta = /^export const IMPORT_META = \{ importedAt: '(\d{4}-\d{2}-\d{2})', from: '(\d{4}-\d{2}-\d{2})', until: '(\d{4}-\d{2}-\d{2})' \};$/m.exec(text);
  if (!meta) throw new Error('the import details line is not in the generated form');
  const json = '("(?:[^"\\\\\\n]|\\\\.)*")';
  const eventLine = new RegExp(`^  \\{ date: ${json}, time: ${json}, title: ${json}, location: ${json}(, weekly: true)?(, roomBooking: true)? \\},$`, 'gm');
  const events = [...text.matchAll(eventLine)].map((match) => ({
    date: JSON.parse(match[1]),
    time: JSON.parse(match[2]),
    title: JSON.parse(match[3]),
    location: JSON.parse(match[4]),
    weekly: Boolean(match[5]),
    ...(match[6] ? { roomBooking: true } : {}),
  }));
  const dayLine = new RegExp(`^  ${json}: ${json},$`, 'gm');
  const dayNames = Object.fromEntries([...text.matchAll(dayLine)].map((match) => [JSON.parse(match[1]), JSON.parse(match[2])]));
  const parsed = { meta: { importedAt: meta[1], from: meta[2], until: meta[3] }, events, dayNames };
  if (renderImportedModule(parsed.meta, events, dayNames) !== text) {
    throw new Error('the data file holds something the importer does not write');
  }
  return parsed;
}

// A real calendar day or clock time, not just the right shape.
const isRealDate = (date) => DATE.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);
const isRealTime = (time) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);

// A private entry must be at one of its places, never linked to others by the weekly flag, and not
// left over from before the month of the import. A booking's title must be one the importer would
// have written, so an edit by hand cannot publish more than an import can.
function privateEntryProblems(event, meta) {
  const problems = [];
  const places = isRoomBooking(event) ? [ROOM_BOOKING_PLACE] : FUNERAL_PLACES;
  if (!places.includes(event.location)) problems.push('a private entry at a place it is not shown for');
  if (isRoomBooking(event) && roomBookingTitle(event.title) !== event.title) problems.push('a room booking title that should be "Room booked"');
  if (event.weekly) problems.push('a private entry marked as weekly');
  if (event.date < firstPrivateEntryDate(meta.importedAt)) problems.push('a private entry from a past month');
  return problems;
}

function publicEventProblems(event) {
  const problems = [];
  if (!APPROVED_TITLES.has(event.title) || DENY_TITLE.test(event.title) || BLOCKED_TEXT.test(event.title)) problems.push('a title that is not on the approved list');
  if (!KNOWN_LOCATIONS.has(event.location)) problems.push('an unknown place');
  return problems;
}

// The range must be the one for the import's own date, unless the caller gives another (an import
// run by hand with --from or --until). The problems never quote a title, so they are safe to print.
export function dataProblems({ meta, events, dayNames }, range = isRealDate(meta.importedAt) ? importRange(meta.importedAt) : null) {
  const problems = [];
  if (!isRealDate(meta.importedAt) || meta.from !== range?.from || meta.until !== range.until) problems.push('the import details do not match the range for that import date');
  // The importer never writes an event twice, and copies would hide a mass removal from dropProblem.
  if (new Set(events.map(eventIdentity)).size !== events.length) problems.push('the same event appears twice');
  for (const event of events) {
    const where = DATE.test(event.date) ? event.date : 'an event';
    if (!isRealDate(event.date) || !isRealTime(event.time)) problems.push(`${where}: not a real date and time`);
    if (event.date < meta.from || event.date > meta.until) problems.push(`${where}: outside the import range`);
    const found = isPrivateEntry(event) ? privateEntryProblems(event, meta) : publicEventProblems(event);
    problems.push(...found.map((problem) => `${where}: ${problem}`));
  }
  for (const [date, name] of Object.entries(dayNames)) {
    if (!isRealDate(date) || !DAY_NAME.test(name)) problems.push('a Sunday name that no naming rule produces');
  }
  return problems;
}

// The range is worked out from the import's own date, so that date must be a recent one.
export function rangeProblem(previousMeta, nextMeta, today) {
  const ageDays = (Date.parse(today) - Date.parse(nextMeta.importedAt)) / 86_400_000;
  if (!(ageDays >= -1 && ageDays <= 7)) return 'the import date is not a recent one';
  if (nextMeta.until < previousMeta.until) return 'the import covers less than the last one';
  return null;
}

// The data file's text, or an error (quoting no title) if the gate would refuse what is in it.
export function checkedImportedModule(meta, events, dayNames) {
  const text = renderImportedModule(meta, events, dayNames);
  const problems = dataProblems(parseImportedModule(text), { from: meta.from, until: meta.until });
  if (problems.length) throw new Error(`Nothing was written, because the import would not pass the merge gate: ${[...new Set(problems)].slice(0, 5).join('; ')}`);
  return text;
}

// Public events only: new bookings must not hide lost services, and taking a private entry
// down must never be what holds an import. And only the months the last import covered, so
// newly reached ones cannot hide a loss either.
export function dropProblem(previous, next, today) {
  const upcoming = (events) => publicEvents(events).filter((event) => event.date >= today && event.date <= previous.meta.until).length;
  const before = upcoming(previous.events);
  const after = upcoming(next.events);
  if (before > 0 && after < before * (1 - LARGEST_UPCOMING_DROP)) {
    return `upcoming events would fall from ${before} to ${after}`;
  }
  return null;
}

const monthNumber = (date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));

// Room bookings are counted apart from everything else, each with its own allowance: a busy room must
// not hold an import, and cancelled bookings must not make room for a flood of services. Entries the
// new import leaves out only because of their age are not a loss that offsets a gain, either.
export function growthProblem(previous, next) {
  return growthIn('events', (event) => !isRoomBooking(event), previous, next) ?? growthIn('room bookings', isRoomBooking, previous, next);
}

function growthIn(name, isCounted, previous, next) {
  const firstPrivateDate = firstPrivateEntryDate(next.meta.importedAt);
  const stillShown = (event) => event.date >= next.meta.from && !(isPrivateEntry(event) && event.date < firstPrivateDate);
  const covered = (events) => events.filter((event) => isCounted(event) && stillShown(event) && event.date <= previous.meta.until).length;
  const gained = covered(next.events) - covered(previous.events);
  if (gained > MOST_EVENTS_ADDED) return `${gained} more ${name} than before`;
  const beyond = next.events.filter((event) => isCounted(event) && event.date > previous.meta.until).length;
  const newMonths = monthNumber(next.meta.until) - monthNumber(previous.meta.until);
  return beyond > MOST_EVENTS_ADDED * newMonths ? `${beyond} ${name} in the newly covered months` : null;
}

// The day the build is stamped with comes from the commit, so it must be a recent one.
function commitDateProblem(committedDate, today) {
  return Math.abs(Date.parse(today) - Date.parse(committedDate)) <= 7 * 86_400_000 ? null : 'the import is more than a week old';
}

// The import's own date decides which private entries are too old to show, so it must be the day the
// import was committed (or a day either side: one can run across midnight).
export function importDateProblem(importedAt, committedDate) {
  return Math.abs(Date.parse(importedAt) - Date.parse(committedDate)) <= 86_400_000 ? null : 'the import date is not the day it was committed';
}

// The first import that shows room bookings is held, so a person checks it is the right calendar.
export function firstBookingsProblem(previousEvents, nextEvents) {
  const hasBookings = (events) => events.some(isRoomBooking);
  return !hasBookings(previousEvents) && hasBookings(nextEvents) ? 'it is the first to show room bookings, so a person should check them' : null;
}

// The file must be exactly the next build number for the day the import was committed.
export function buildNumberProblem(text, previous, committedDate) {
  const expected = nextBuildNumber(previous, committedDate.replaceAll('-', '.'));
  return text === `${JSON.stringify(expected, null, 2)}\n` ? null : 'the build number is not the next one for that day';
}

// Everything wrong with an import, as reasons safe to print; none means it may be merged. The gate
// script only gathers what this needs, so a check left out of the list fails a unit test.
export function importProblems({ previous, next, previousBuild, previousChangelog, changelog, buildNumberText, committedDate, today }) {
  const changes = countChanges(previous.events, next.events, next.meta.from);
  const expectedChangelog = withCalendarEntry(previousChangelog, nextBuildNumber(previousBuild, committedDate.replaceAll('-', '.')), changes);
  return [
    commitDateProblem(committedDate, today),
    ...dataProblems(next),
    rangeProblem(previous.meta, next.meta, today),
    dropProblem(previous, next, today),
    growthProblem(previous, next),
    firstBookingsProblem(previous.events, next.events),
    importDateProblem(next.meta.importedAt, committedDate),
    changelog === expectedChangelog ? null : 'the changelog is not the standard entry (use npm run changelog:calendar)',
    buildNumberProblem(buildNumberText, previousBuild, committedDate),
  ].filter(Boolean);
}
