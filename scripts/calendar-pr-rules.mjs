// What makes a pull request "only a calendar update", so the merge gate may merge it with
// nobody looking. These checks stand in for the person who used to review the diff, so they
// fail closed: anything unexpected means "no". Pure functions; the git and build work is in
// scripts/check-calendar-pr.mjs, and the tests are test-unit/calendar-pr-rules.test.mjs.
import { renderImportedModule } from './render-imported-events.mjs';
import { nextBuildNumber } from './calendar-changelog.mjs';
import { SOURCE_RULES, ALLOWED_TITLES, CANONICAL_TITLES, TITLE_PREFIXES, DENY_TITLE, BLOCKED_TEXT, IMPORT_RANGE } from '../src/calendar-import.config.mjs';

export const DATA_FILE = 'src/events.imported.mjs';
export const CHANGELOG_FILE = 'src/pages/updates.html';
export const BUILD_NUMBER_FILE = 'build-number.json';

// An import that loses more than this share of the upcoming events is held for a person:
// it is far more likely that a Google feed broke than that the parish cancelled them.
export const LARGEST_UPCOMING_DROP = 0.25;
// Likewise one that gains an implausible number (the largest honest one so far added 25).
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
  const eventLine = new RegExp(`^  \\{ date: ${json}, time: ${json}, title: ${json}, location: ${json}(, weekly: true)? \\},$`, 'gm');
  const events = [...text.matchAll(eventLine)].map((match) => ({
    date: JSON.parse(match[1]),
    time: JSON.parse(match[2]),
    title: JSON.parse(match[3]),
    location: JSON.parse(match[4]),
    weekly: Boolean(match[5]),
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

export function dataProblems({ meta, events, dayNames }) {
  const problems = [];
  if (meta.from !== IMPORT_RANGE.from || meta.until !== IMPORT_RANGE.until || !isRealDate(meta.importedAt)) problems.push('the import details do not match the configured range');
  // The importer never writes an event twice, and copies would hide a mass removal from dropProblem.
  if (new Set(events.map((e) => JSON.stringify([e.date, e.time, e.title]))).size !== events.length) problems.push('the same event appears twice');
  for (const event of events) {
    const where = DATE.test(event.date) ? event.date : 'an event';
    if (!isRealDate(event.date) || !isRealTime(event.time)) problems.push(`${where}: not a real date and time`);
    if (event.date < meta.from || event.date > meta.until) problems.push(`${where}: outside the import range`);
    if (!APPROVED_TITLES.has(event.title) || DENY_TITLE.test(event.title) || BLOCKED_TEXT.test(event.title)) problems.push(`${where}: a title that is not on the approved list`);
    if (!KNOWN_LOCATIONS.has(event.location)) problems.push(`${where}: an unknown place`);
  }
  for (const [date, name] of Object.entries(dayNames)) {
    if (!isRealDate(date) || !DAY_NAME.test(name)) problems.push('a Sunday name that no naming rule produces');
  }
  return problems;
}

export function dropProblem(previousEvents, nextEvents, today) {
  const upcoming = (events) => events.filter((event) => event.date >= today).length;
  const before = upcoming(previousEvents);
  const after = upcoming(nextEvents);
  if (before > 0 && after < before * (1 - LARGEST_UPCOMING_DROP)) {
    return `upcoming events would fall from ${before} to ${after}`;
  }
  return null;
}

export function growthProblem(added, removed) {
  return added - removed > MOST_EVENTS_ADDED ? `${added - removed} more events than before` : null;
}

// The file must be exactly the next build number for the day the import was committed.
export function buildNumberProblem(text, previous, committedDate) {
  const expected = nextBuildNumber(previous, committedDate.replaceAll('-', '.'));
  return text === `${JSON.stringify(expected, null, 2)}\n` ? null : 'the build number is not the next one for that day';
}
