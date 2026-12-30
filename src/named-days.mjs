// The named days that are not Sundays, worked out from the date so nobody has to type them into
// the Google Calendar: England's bank holidays, and the main weekday days of the church year.
// Asked for by the parish (Steve McCann, 29 Dec 2026): "New Year's Day, Bank Holiday etc."
// Pure functions, no file or network access. Sundays are named by src/church-year.mjs.
//
// Not covered: a one-off bank holiday (a coronation, say), which no rule can predict.
// The Epiphany is left out on purpose: whether it is kept on 6 January or the nearest Sunday is
// the parish's choice (see src/church-year.mjs).
import { easterSunday } from './church-year.mjs';

const MS_PER_DAY = 86_400_000;
const SUNDAY = 0;
const MONDAY = 1;
const SATURDAY = 6;

const toUtcMs = (isoDate) => Date.parse(`${isoDate}T00:00:00Z`);
const addDays = (isoDate, days) => new Date(toUtcMs(isoDate) + days * MS_PER_DAY).toISOString().slice(0, 10);
const weekday = (isoDate) => new Date(toUtcMs(isoDate)).getUTCDay();
const isWeekend = (isoDate) => [SATURDAY, SUNDAY].includes(weekday(isoDate));

const firstMondayFrom = (isoDate) => addDays(isoDate, (MONDAY - weekday(isoDate) + 7) % 7);
const lastMondayUpTo = (isoDate) => addDays(isoDate, -((weekday(isoDate) - MONDAY + 7) % 7));

/** Every named day of one year, date to name. */
function namedDaysOfYear(year) {
  const easter = easterSunday(year);
  const names = {
    [`${year}-01-01`]: 'New Year’s Day',
    [addDays(easter, -46)]: 'Ash Wednesday',
    [addDays(easter, -3)]: 'Maundy Thursday',
    [addDays(easter, -2)]: 'Good Friday',
    [addDays(easter, 1)]: 'Easter Monday',
    [addDays(easter, 39)]: 'Ascension Day',
    [firstMondayFrom(`${year}-05-01`)]: 'Early May bank holiday',
    [lastMondayUpTo(`${year}-05-31`)]: 'Spring bank holiday',
    [lastMondayUpTo(`${year}-08-31`)]: 'Summer bank holiday',
    [`${year}-12-25`]: 'Christmas Day',
    [`${year}-12-26`]: 'Boxing Day',
  };
  // A bank holiday that falls at a weekend moves to the next weekday that is not one already.
  for (const date of [`${year}-01-01`, `${year}-12-25`, `${year}-12-26`]) {
    if (!isWeekend(date)) continue;
    let substitute = addDays(date, 1);
    while (isWeekend(substitute) || names[substitute]) substitute = addDays(substitute, 1);
    names[substitute] = 'Bank holiday';
  }
  return names;
}

/** Every named day from `from` to `until` (both YYYY-MM-DD, inclusive). */
export function namedDays(from, until) {
  const names = {};
  for (let year = Number(from.slice(0, 4)); year <= Number(until.slice(0, 4)); year++) {
    for (const [date, name] of Object.entries(namedDaysOfYear(year))) {
      if (date >= from && date <= until) names[date] = name;
    }
  }
  return names;
}

/** Sunday names plus the other named days; a day that is both keeps both names. */
export function addNamedDays(sundayNames, otherNames) {
  const merged = { ...sundayNames };
  for (const [date, name] of Object.entries(otherNames)) {
    const sundayName = merged[date];
    if (!sundayName) merged[date] = name;
    else if (!sundayName.includes(name)) merged[date] = `${sundayName} (${name})`;
  }
  return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
}
