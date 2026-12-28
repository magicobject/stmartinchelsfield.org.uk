// The changelog entry for a calendar import. It is a fixed sentence with two counts, never
// free text: imports publish with nobody reading them, so nothing a person (or the routine)
// wrote may reach /updates. The merge gate builds the same entry itself and requires the
// changelog to be main's copy plus exactly this.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const AUTHOR = 'Greg Wright'; // the account the import routine runs as (users.json)
const LIST_START = '<div class="wrap" style="max-width:74ch;">';

const keyOf = (event) => JSON.stringify([event.date, event.time, event.title, event.location]);

// `from` is where the new import's range starts: past events that rolled out of it were not removed.
export function countChanges(previousEvents, nextEvents, from = '') {
  const before = new Set(previousEvents.filter((event) => event.date >= from).map(keyOf));
  const after = new Set(nextEvents.map(keyOf));
  return {
    added: [...after].filter((key) => !before.has(key)).length,
    removed: [...before].filter((key) => !after.has(key)).length,
  };
}

// The same rule as scripts/bump-build-number.mjs, which the pre-commit hook runs.
export function nextBuildNumber(previous, date) {
  return { date, build: previous.date === date ? previous.build + 1 : 1 };
}

export function withCalendarEntry(changelog, { date, build }, { added, removed }) {
  const [year, month, day] = date.split('.').map(Number);
  const entry = [
    '    <div class="changelog-entry">',
    '      <div class="changelog-meta">',
    `        <span class="changelog-build">Build ${date}.${String(build).padStart(3, '0')}</span>`,
    `        <span class="changelog-author">${AUTHOR}</span>`,
    `        <span class="changelog-date">${day} ${MONTHS[month - 1]} ${year}</span>`,
    '      </div>',
    `      <p>Calendar refreshed from the parish's Google Calendars: ${added} added, ${removed} removed. See <a href="calendar.html">the calendar page</a>.</p>`,
    '    </div>',
  ].join('\n');
  const start = changelog.indexOf(`${LIST_START}\n`);
  if (start === -1) throw new Error('the changelog has no list to add to');
  const at = start + LIST_START.length + 1;
  return `${changelog.slice(0, at)}${entry}\n${changelog.slice(at)}`;
}
