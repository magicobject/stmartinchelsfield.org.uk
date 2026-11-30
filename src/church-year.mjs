// The Common Worship name of every Sunday (and the festivals that fall on one), worked out from
// the date of Easter, so the calendar can show "Second Sunday of Advent" without anyone having
// to type it into the Google Calendar first. Pure functions, no file or network access.
//
// The rules (Common Worship: Calendar and Lectionary):
//   Advent Sunday is the fourth Sunday before Christmas Day; the Sundays of Advent and Christmas
//   follow; the Baptism of Christ is the Sunday after 6 January and later Sundays are "of
//   Epiphany" until the Third Sunday before Lent. Lent, Easter, Pentecost and Trinity Sunday
//   count from Easter Day, and "after Trinity" counts on until the Fourth Sunday before Advent.
//
// Deliberately not decided here (the parish's choice): whether the Epiphany is kept on 6 January
// or the Sunday between 2 and 8 January; this names the Sundays as they stand, so 3 January 2027
// is the Second Sunday of Christmas. Local extras such as "Harvest Festival" come from the
// parish's own calendar entries (see mergeParishExtras).

const MS_PER_DAY = 86_400_000;
const WEEK_DAYS = 7;

const ORDINAL_WORDS = [
  '', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth',
  'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth',
  'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty-first', 'Twenty-second', 'Twenty-third',
  'Twenty-fourth', 'Twenty-fifth', 'Twenty-sixth', 'Twenty-seventh', 'Twenty-eighth',
  'Twenty-ninth', 'Thirtieth',
];

/** "Second", "Fourteenth"... Throws for a number the church year cannot reach. */
export function ordinalWord(count) {
  const word = ORDINAL_WORDS[count];
  if (!Number.isInteger(count) || !word) throw new RangeError(`no ordinal word for ${count}`);
  return word;
}

const toUtcMs = (isoDate) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (isoDate, days) => toIso(toUtcMs(isoDate) + days * MS_PER_DAY);
const dayOfWeek = (isoDate) => new Date(toUtcMs(isoDate)).getUTCDay(); // 0 = Sunday
const daysBetween = (fromIso, toIsoDate) => Math.round((toUtcMs(toIsoDate) - toUtcMs(fromIso)) / MS_PER_DAY);

/** Easter Day (Western, Gregorian) as YYYY-MM-DD, by the anonymous Gregorian algorithm. */
export function easterSunday(year) {
  const goldenNumber = year % 19;
  const century = Math.floor(year / 100);
  const yearInCentury = year % 100;
  const centuryLeapCorrection = Math.floor(century / 4);
  const centuryRemainder = century % 4;
  const moonCorrection = Math.floor((century + 8) / 25);
  const moonOffset = Math.floor((century - moonCorrection + 1) / 3);
  const epact = (19 * goldenNumber + century - centuryLeapCorrection - moonOffset + 15) % 30;
  const leapCorrection = Math.floor(yearInCentury / 4);
  const yearRemainder = yearInCentury % 4;
  const weekdayOffset = (32 + 2 * centuryRemainder + 2 * leapCorrection - epact - yearRemainder) % 7;
  const monthCorrection = Math.floor((goldenNumber + 11 * epact + 22 * weekdayOffset) / 451);
  const month = Math.floor((epact + weekdayOffset - 7 * monthCorrection + 114) / 31);
  const day = ((epact + weekdayOffset - 7 * monthCorrection + 114) % 31) + 1;
  return toIso(Date.UTC(year, month - 1, day));
}

/** Advent Sunday: the fourth Sunday before Christmas Day (27 November to 3 December). */
export function adventSunday(year) {
  const christmasDay = `${year}-12-25`;
  const christmasWeekday = dayOfWeek(christmasDay);
  const daysBackToSundayBeforeChristmas = christmasWeekday === 0 ? 7 : christmasWeekday;
  return addDays(christmasDay, -(daysBackToSundayBeforeChristmas + 3 * WEEK_DAYS));
}

const withParenthesis = (name, extra) => (extra ? `${name} (${extra})` : name);

/** The Sunday nearest 11 November (8 to 14 November). */
const isRemembranceSunday = (isoDate) => {
  const [, month, day] = isoDate.split('-').map(Number);
  return month === 11 && day >= 8 && day <= 14;
};

// Sundays from the day after the last Advent-to-Christmas stretch until the Baptism of Christ.
function nameInChristmasSeason(isoDate, adventStart) {
  const weeksSinceAdvent = daysBetween(adventStart, isoDate) / WEEK_DAYS;
  if (weeksSinceAdvent === 0) return 'Advent Sunday';
  if (isoDate.slice(5) <= '12-24') return `${ordinalWord(weeksSinceAdvent + 1)} Sunday of Advent`;
  if (isoDate.slice(5) === '12-25') return 'Christmas Day';
  return null; // a Sunday after Christmas Day: named by the caller
}

/**
 * The Common Worship name of a Sunday, as YYYY-MM-DD in, a string out.
 * Throws if the date is not a Sunday, so a typo cannot silently name the wrong day.
 */
export function commonWorshipSundayName(isoDate) {
  if (dayOfWeek(isoDate) !== 0) throw new RangeError(`${isoDate} is not a Sunday`);
  const year = Number(isoDate.slice(0, 4));
  const adventThisYear = adventSunday(year);

  // From Advent Sunday to the end of the year.
  if (isoDate >= adventThisYear) {
    const advent = nameInChristmasSeason(isoDate, adventThisYear);
    if (advent) return advent;
    const firstSundayAfterChristmasDay = addDays(`${year}-12-25`, 7 - dayOfWeek(`${year}-12-25`));
    const weeksAfterChristmas = daysBetween(firstSundayAfterChristmasDay, isoDate) / WEEK_DAYS;
    return `${ordinalWord(weeksAfterChristmas + 1)} Sunday of Christmas`;
  }

  // The first days of January (the Sunday between 1 and 5 January).
  const dayInJanuary = isoDate.startsWith(`${year}-01-`) ? Number(isoDate.slice(8)) : 99;
  const sundayAfterChristmas = addDays(`${year - 1}-12-25`, 7 - dayOfWeek(`${year - 1}-12-25`));
  const weeksSinceFirstSundayOfChristmas = daysBetween(sundayAfterChristmas, isoDate) / WEEK_DAYS;
  if (dayInJanuary <= 5) return `${ordinalWord(weeksSinceFirstSundayOfChristmas + 1)} Sunday of Christmas`;
  if (isoDate === `${year}-01-06`) return 'The Epiphany';

  const easter = easterSunday(year);
  const daysFromEaster = daysBetween(easter, isoDate);
  const weeksFromEaster = daysFromEaster / WEEK_DAYS;

  // Epiphany Sundays: after the Baptism of Christ, until the Third Sunday before Lent.
  const baptismOfChrist = addDays(`${year}-01-06`, 7 - dayOfWeek(`${year}-01-06`) || 7);
  const thirdSundayBeforeLent = addDays(easter, -9 * WEEK_DAYS);
  if (isoDate < thirdSundayBeforeLent) {
    if (isoDate === baptismOfChrist) return 'The Baptism of Christ (First Sunday of Epiphany)';
    const weeksSinceBaptism = daysBetween(baptismOfChrist, isoDate) / WEEK_DAYS;
    return `${ordinalWord(weeksSinceBaptism + 1)} Sunday of Epiphany`;
  }

  // Before Lent, Lent, Holy Week and Easter-tide, counted from Easter Day.
  if (weeksFromEaster === -9) return 'Third Sunday before Lent';
  if (weeksFromEaster === -8) return 'Second Sunday before Lent';
  if (weeksFromEaster === -7) return 'Sunday before Lent';
  if (weeksFromEaster >= -6 && weeksFromEaster <= -2) {
    const lentSunday = weeksFromEaster + 7;
    return withParenthesis(`${ordinalWord(lentSunday)} Sunday of Lent`, lentSunday === 4 ? 'Mothering Sunday' : '');
  }
  if (weeksFromEaster === -1) return 'Palm Sunday';
  if (weeksFromEaster === 0) return 'Easter Day';
  if (weeksFromEaster >= 1 && weeksFromEaster <= 6) return `${ordinalWord(weeksFromEaster + 1)} Sunday of Easter`;
  if (weeksFromEaster === 7) return 'Pentecost (Whit Sunday)';
  if (weeksFromEaster === 8) return 'Trinity Sunday';

  // After Trinity, then the Sundays before Advent (counted back from this year's Advent Sunday).
  const weeksBeforeAdvent = daysBetween(isoDate, adventThisYear) / WEEK_DAYS;
  if (weeksBeforeAdvent === 1) return 'Christ the King (Sunday before Advent)';
  if (weeksBeforeAdvent === 2) return withParenthesis('Second Sunday before Advent', isRemembranceSunday(isoDate) ? 'Remembrance Sunday' : '');
  if (weeksBeforeAdvent === 3) return withParenthesis('Third Sunday before Advent', isRemembranceSunday(isoDate) ? 'Remembrance Sunday' : '');
  if (weeksBeforeAdvent === 4) {
    const allSaints = isoDate.endsWith('-11-01') ? 'All Saints’ Day' : 'All Saints’ Sunday';
    return withParenthesis('Fourth Sunday before Advent', allSaints);
  }
  const weeksAfterTrinity = weeksFromEaster - 8;
  return `${ordinalWord(weeksAfterTrinity)} Sunday after Trinity`;
}

/** Every Sunday from `from` to `until` (both YYYY-MM-DD, inclusive) mapped to its name. */
export function commonWorshipSundayNames(from, until) {
  const names = {};
  let day = dayOfWeek(from) === 0 ? from : addDays(from, 7 - dayOfWeek(from));
  for (; day <= until; day = addDays(day, WEEK_DAYS)) names[day] = commonWorshipSundayName(day);
  return names;
}

// What the parish's own all-day calendar entries add to a computed name: a bracketed theme
// ("Creation Sunday", "Bible Sunday") or "Harvest Festival". Anything else the parish wrote is
// ignored here (the computed name is the authority for the Sunday's place in the church year).
const EXTRA_IN_BRACKETS = /\(([^)]+)\)\s*$/;

/** Add the parish's local extras (from the imported names) to the computed names. */
export function mergeParishExtras(computedNames, parishNames) {
  const merged = { ...computedNames };
  for (const [date, computed] of Object.entries(computedNames)) {
    const parishName = parishNames[date];
    if (!parishName) continue;
    const bracketed = EXTRA_IN_BRACKETS.exec(parishName);
    const extra = bracketed ? bracketed[1] : parishName === 'Harvest Festival' ? 'Harvest Festival' : '';
    if (extra && !computed.includes(extra)) merged[date] = computed.endsWith(')')
      ? `${computed.slice(0, -1)}; ${extra})`
      : `${computed} (${extra})`;
  }
  return merged;
}
