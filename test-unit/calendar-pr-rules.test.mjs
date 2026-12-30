// The merge gate's "only the calendar changed" rules. These replace a person's review, so
// every way in that they close has a test here.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderImportedModule } from '../scripts/render-imported-events.mjs';
import {
  unexpectedFiles, parseImportedModule, dataProblems, rangeProblem, dropProblem, growthProblem, buildNumberProblem,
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
