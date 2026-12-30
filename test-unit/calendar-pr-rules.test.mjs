// The merge gate's "only the calendar changed" rules. These replace a person's review, so
// every way in that they close has a test here.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderImportedModule } from '../scripts/render-imported-events.mjs';
import {
  unexpectedFiles, parseImportedModule, dataProblems, rangeProblem, dropProblem, growthProblem, buildNumberProblem, importProblems,
} from '../scripts/calendar-pr-rules.mjs';
import { countChanges, withCalendarEntry, nextBuildNumber } from '../scripts/calendar-changelog.mjs';
import { canonicalDayName } from '../scripts/calendar-import.mjs';

const meta = { importedAt: '2026-12-28', from: '2026-09-01', until: '2027-06-30' };
const event = { date: '2026-12-24', time: '23:30', title: 'Midnight Mass', location: 'St Martin of Tours' };
const moduleWith = (events, dayNames = {}) => renderImportedModule(meta, events, dayNames);
const problemsIn = (events, dayNames) => dataProblems(parseImportedModule(moduleWith(events, dayNames)));

describe('which files an import may change', () => {
  test('the calendar data, the changelog, the build number and the built site', () => {
    assert.deepEqual(unexpectedFiles(['src/events.imported.mjs', 'src/pages/updates.html', 'build-number.json', 'public/calendar.html']), []);
  });
  test('anything else is refused', () => {
    const others = ['src/calendar-import.config.mjs', 'scripts/build.mjs', '.github/workflows/claude-pr-automerge.yml', 'test/calendar.spec.ts', 'package.json'];
    assert.deepEqual(unexpectedFiles(others), others);
  });
});

describe('the data file', () => {
  test('the committed one is exactly what the importer writes, and passes', () => {
    const text = readFileSync(new URL('../src/events.imported.mjs', import.meta.url), 'utf8');
    assert.deepEqual(dataProblems(parseImportedModule(text)), []);
  });
  test('round-trips events, weekly flags and Sunday names', () => {
    const parsed = parseImportedModule(moduleWith([{ ...event, weekly: true }], { '2026-12-06': '2nd Sunday of Advent' }));
    assert.equal(parsed.events[0].weekly, true);
    assert.equal(parsed.dayNames['2026-12-06'], '2nd Sunday of Advent');
  });
  test('code added anywhere in the file is refused', () => {
    const good = moduleWith([event]);
    for (const bad of [
      `${good}process.exit(0);\n`,
      good.replace('export const IMPORTED_EVENTS = [', 'export const IMPORTED_EVENTS = [ ...globalThis.x,'),
      good.replace('"Midnight Mass"', '"Midnight Mass" + process.env.HOME'),
      good.replace("until: '2027-06-30' };", "until: '2027-06-30' }; fetch('https://example.com');"),
    ]) assert.throws(() => parseImportedModule(bad));
  });
  test('a title nobody approved, contact details or an unknown place are refused', () => {
    for (const changed of [
      { title: 'Funeral of A Person' }, { title: 'Coffee with Jane 07700900123' }, { location: '1 Some Road' }, { date: 'soon' }, { date: '2027-02-30' }, { date: '2099-01-01' }, { time: '99:99' },
    ]) assert.notDeepEqual(problemsIn([{ ...event, ...changed }]), []);
  });
  test('an innocent-looking title is refused too: only the approved list decides', () => {
    // Nothing on the block list and no contact details, so only the approved list can catch these.
    for (const title of ['Coffee with Jane', 'Piano lesson', 'Meeting']) {
      assert.deepEqual(problemsIn([{ ...event, title }]), [`${event.date}: a title that is not on the approved list`], title);
    }
  });
  test('the same event twice is refused', () => {
    assert.notDeepEqual(problemsIn([event, event]), []);
  });
  test('a Sunday name must be one the naming rules can produce', () => {
    for (const raw of ['Trinity 14 Creation Sunday', '2nd of Advent', 'Christ the King', 'all saints', 'Ascension Day', '3rd Sunday before Advent']) {
      assert.deepEqual(problemsIn([event], { '2026-12-06': canonicalDayName(raw) }), [], raw);
    }
    assert.notDeepEqual(problemsIn([event], { '2026-12-06': 'In memory of A Person' }), []);
  });
});

describe('the range moves forward with the import date', () => {
  const later = { importedAt: '2027-08-02', from: '2026-09-01', until: '2028-02-29' };
  test('a later import covers later months', () => {
    const events = [{ ...event, date: '2028-02-13' }];
    assert.deepEqual(dataProblems({ meta: later, events, dayNames: {} }), []);
  });
  test('the range must be the one that goes with the import date', () => {
    for (const changed of [{ until: '2028-12-31' }, { from: '2027-08-01' }, { importedAt: '2027-09-02' }, { importedAt: '2027-99-99' }]) {
      assert.notDeepEqual(dataProblems({ meta: { ...later, ...changed }, events: [], dayNames: {} }), []);
    }
  });
  test('the import date must be recent, and the range may not shrink', () => {
    assert.equal(rangeProblem(meta, later, '2027-08-03'), null);
    assert.ok(rangeProblem(meta, later, '2027-07-01')); // dated in the future
    assert.ok(rangeProblem(meta, later, '2027-09-20')); // stale
    assert.ok(rangeProblem(later, meta, '2026-12-28'));
  });
});

describe('losing events', () => {
  const upcoming = (count) => Array.from({ length: count }, () => event);
  const before = (count) => ({ meta, events: upcoming(count) });
  const after = (events) => ({ meta, events });
  test('a few cancellations are fine; past events do not count', () => {
    assert.equal(dropProblem(before(100), after(upcoming(80)), '2026-12-01'), null);
    assert.equal(dropProblem(before(100), after([]), '2027-01-01'), null);
  });
  test('a feed that has mostly vanished is held', () => {
    assert.match(dropProblem(before(100), after(upcoming(60)), '2026-12-01'), /100 to 60/);
  });
  test('events in newly covered months do not hide a loss', () => {
    const newMonth = Array.from({ length: 50 }, () => ({ ...event, date: '2027-07-04' }));
    assert.match(dropProblem(before(100), after([...upcoming(60), ...newMonth]), '2026-12-01'), /100 to 60/);
  });
});

describe('a flood of events', () => {
  const on = (date, count) => Array.from({ length: count }, () => ({ ...event, date }));
  const longer = { ...meta, until: '2027-08-31' };
  const growth = (added, nextMeta = meta) => growthProblem({ meta, events: on('2027-01-03', 200) }, { meta: nextMeta, events: [...on('2027-01-03', 200), ...added] });
  test('in months already covered, is held', () => {
    assert.equal(growth(on('2027-01-10', 25)), null);
    assert.ok(growth(on('2027-01-10', 101)));
  });
  test('newly covered months are allowed a hundred events each', () => {
    assert.equal(growth([...on('2027-07-04', 90), ...on('2027-08-01', 90)], longer), null);
    assert.ok(growth(on('2027-07-04', 201), longer));
    assert.ok(growth([...on('2027-01-10', 101), ...on('2027-07-04', 1)], longer));
  });

  const bookings = (date, count) => on(date, count).map((entry) => ({ ...entry, title: 'Zebedee Quux', location: 'Brass Crosby Room', roomBooking: true }));
  test('room bookings have their own allowance, so a busy room does not hold an import', () => {
    assert.equal(growth([...on('2027-07-04', 90), ...bookings('2027-07-04', 100), ...bookings('2027-08-01', 100)], longer), null);
    assert.ok(growth(bookings('2027-07-04', 201), longer));
    assert.ok(growth(bookings('2027-01-10', 101)));
  });
  test('bookings cancelled do not make room for a flood of services', () => {
    const previous = { meta, events: bookings('2027-01-10', 90) };
    assert.ok(growthProblem(previous, { meta, events: on('2027-01-10', 101) }));
  });
  test('entries that dropped off by age do not make room for a flood', () => {
    // Private entries go at the end of their month; everything goes when the range moves past it.
    const nextMonth = { ...meta, importedAt: '2027-01-02' };
    const lastMonth = [
      ...bookings('2026-12-10', 90),
      ...on('2026-12-10', 90).map((entry) => ({ ...entry, title: 'Funeral', location: 'St Martin of Tours' })),
    ];
    assert.ok(growthProblem({ meta, events: lastMonth }, { meta: nextMonth, events: on('2027-01-10', 101) }));
    assert.ok(growthProblem({ meta, events: lastMonth }, { meta: nextMonth, events: bookings('2027-01-10', 101) }));
    const laterStart = { ...meta, from: '2026-10-01' };
    assert.ok(growthProblem({ meta, events: on('2026-09-06', 90) }, { meta: laterStart, events: on('2027-01-10', 101) }));
  });
});

describe('the whole decision on an import', () => {
  // One honest import, then one fault at a time, so a check dropped from the list fails here.
  const service = { date: '2027-01-03', time: '09:30', title: 'Holy Communion', location: 'St Martin of Tours', weekly: false };
  const booking = { ...service, title: 'Zebedee Quux', location: 'Brass Crosby Room', roomBooking: true };
  const daily = (count, sample = service) => Array.from({ length: count }, (_, i) => ({ ...sample, date: new Date(Date.UTC(2027, 0, 3 + i)).toISOString().slice(0, 10) }));
  const listStart = '<div class="wrap" style="max-width:74ch;">\n    <p>older</p>\n</div>\n';
  const previous = { meta, events: daily(40), dayNames: {} };
  const previousBuild = { date: '2026.12.28', build: 1 };

  function decide({ events = daily(41), meta: nextMeta = {}, committedDate = '2026-12-29', today = '2026-12-29', changelogNote = '', buildNumberText } = {}) {
    const next = { meta: { ...meta, importedAt: '2026-12-29', ...nextMeta }, events, dayNames: {} };
    const build = nextBuildNumber(previousBuild, committedDate.replaceAll('-', '.'));
    return importProblems({
      previous, next, previousBuild, committedDate, today,
      previousChangelog: listStart,
      changelog: withCalendarEntry(listStart, build, countChanges(previous.events, events, next.meta.from)) + changelogNote,
      buildNumberText: buildNumberText ?? `${JSON.stringify(build, null, 2)}\n`,
    });
  }

  test('an honest import has nothing against it', () => assert.deepEqual(decide(), []));

  const faults = [
    ['a booking title with more than a name', { events: [...daily(40), { ...booking, title: 'Jo 07700 900123' }] }, /should be "Room booked"/],
    ['an unapproved title', { events: [...daily(40), { ...service, title: 'Coffee with Jane' }] }, /not on the approved list/],
    ['a stale import', { committedDate: '2026-12-29', today: '2027-01-08' }, /more than a week old/],
    ['an import date that is not recent', { meta: { importedAt: '2026-12-30' }, committedDate: '2026-12-30', today: '2026-12-28' }, /not a recent one/],
    ['a back-dated import', { meta: { importedAt: '2026-12-25' } }, /not the day it was committed/],
    ['lost services', { events: daily(20) }, /would fall from 40 to 20/],
    ['a flood of services', { events: daily(150) }, /110 more events/],
    ['the first room bookings', { events: [...daily(40), booking] }, /first to show room bookings/],
    ['anything extra in the changelog', { changelogNote: '<p>Hello</p>' }, /changelog is not the standard entry/],
    ['a wrong build number', { buildNumberText: '{}' }, /build number is not the next one/],
  ];
  for (const [name, fault, reason] of faults) {
    test(`${name} is refused, for that reason`, () => {
      const problems = decide(fault);
      assert.ok(problems.some((problem) => reason.test(problem)), problems.join('; ') || 'nothing was refused');
    });
  }
});

describe('the changelog and build number', () => {
  const changelog = '<div class="wrap" style="max-width:74ch;">\n    <p>older</p>\n</div>\n';
  test('the entry is a fixed sentence with counts, added above the older ones', () => {
    const changes = countChanges([event], [{ ...event, time: '23:00' }]);
    assert.deepEqual(changes, { added: 1, removed: 1 });
    const updated = withCalendarEntry(changelog, { date: '2026.12.28', build: 2 }, changes);
    assert.match(updated, /Build 2026\.12\.28\.002[\s\S]*28 December 2026[\s\S]*1 added, 1 removed[\s\S]*<p>older<\/p>/);
  });
  test('past events that have rolled out of the range are not counted as removed', () => {
    const old = { ...event, date: '2026-09-02' };
    assert.deepEqual(countChanges([old, event], [event], '2026-10-01'), { added: 0, removed: 0 });
  });
  test('the build number must be exactly the next one', () => {
    const previous = { date: '2026.12.28', build: 1 };
    assert.deepEqual(nextBuildNumber(previous, '2026.12.29'), { date: '2026.12.29', build: 1 });
    assert.equal(buildNumberProblem('{\n  "date": "2026.12.28",\n  "build": 2\n}\n', previous, '2026-12-28'), null);
    for (const bad of ['{ "date": "Jane Example", "build": 2 }', '{\n  "date": "2026.12.28",\n  "build": 9\n}\n', 'nonsense']) {
      assert.ok(buildNumberProblem(bad, previous, '2026-12-28'), bad);
    }
  });
});
