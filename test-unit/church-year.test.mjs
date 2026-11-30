import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  easterSunday, adventSunday, ordinalWord, commonWorshipSundayName, commonWorshipSundayNames, mergeParishExtras,
} from '../src/church-year.mjs';
import { DAY_NAMES as PARISH_NAMES } from '../src/events.imported.mjs';

describe('dates the church year hangs on', () => {
  test('Easter Day, checked against the published dates', () => {
    const published = { 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2028: '2028-04-16' };
    for (const [year, date] of Object.entries(published)) assert.equal(easterSunday(Number(year)), date);
  });
  test('Advent Sunday is the Sunday from 27 November to 3 December', () => {
    assert.equal(adventSunday(2026), '2026-11-29');
    assert.equal(adventSunday(2027), '2027-11-28');
    assert.equal(adventSunday(2022), '2022-11-27'); // Christmas Day on a Sunday
  });
  test('ordinals are words, and a number out of range throws', () => {
    assert.equal(ordinalWord(2), 'Second');
    assert.equal(ordinalWord(21), 'Twenty-first');
    assert.throws(() => ordinalWord(0));
    assert.throws(() => ordinalWord(31));
  });
  test('a date that is not a Sunday is refused', () => {
    assert.throws(() => commonWorshipSundayName('2026-12-02'), /not a Sunday/);
  });
});

describe('Sunday names, 2026-27', () => {
  const expected = {
    '2026-11-08': 'Third Sunday before Advent (Remembrance Sunday)',
    '2026-11-29': 'Advent Sunday',
    '2026-12-06': 'Second Sunday of Advent',
    '2026-12-20': 'Fourth Sunday of Advent',
    '2026-12-27': 'First Sunday of Christmas',
    '2027-01-03': 'Second Sunday of Christmas',
    '2027-01-10': 'The Baptism of Christ (First Sunday of Epiphany)',
    '2027-01-17': 'Second Sunday of Epiphany',
    '2027-01-24': 'Third Sunday before Lent',
    '2027-01-31': 'Second Sunday before Lent',
    '2027-02-07': 'Sunday before Lent',
    '2027-02-14': 'First Sunday of Lent',
    '2027-03-07': 'Fourth Sunday of Lent (Mothering Sunday)',
    '2027-03-21': 'Palm Sunday',
    '2027-03-28': 'Easter Day',
    '2027-04-04': 'Second Sunday of Easter',
    '2027-05-09': 'Seventh Sunday of Easter',
    '2027-05-16': 'Pentecost (Whit Sunday)',
    '2027-05-23': 'Trinity Sunday',
    '2027-05-30': 'First Sunday after Trinity',
    '2027-10-31': 'Fourth Sunday before Advent (All Saints’ Sunday)',
    '2027-11-14': 'Second Sunday before Advent (Remembrance Sunday)',
    '2027-11-21': 'Christ the King (Sunday before Advent)',
    '2027-11-28': 'Advent Sunday',
    '2027-12-26': 'First Sunday of Christmas',
  };
  for (const [date, name] of Object.entries(expected)) {
    test(`${date} is ${name}`, () => assert.equal(commonWorshipSundayName(date), name));
  }
  test('Pentecost, Trinity and the Trinity count line up with the parish\'s own 2026 entries', () => {
    assert.equal(commonWorshipSundayName('2026-05-24'), 'Pentecost (Whit Sunday)');
    assert.equal(commonWorshipSundayName('2026-05-31'), 'Trinity Sunday');
    assert.equal(commonWorshipSundayName('2026-09-06'), 'Fourteenth Sunday after Trinity');
  });
});

describe('every Sunday in the published range gets exactly one name', () => {
  const names = commonWorshipSundayNames('2026-09-01', '2027-12-31');
  test('one name per Sunday from 6 Sep 2026 to 26 Dec 2027', () => {
    const dates = Object.keys(names);
    assert.equal(dates.length, 69);
    for (const date of dates) assert.equal(new Date(`${date}T00:00:00Z`).getUTCDay(), 0);
  });
});

describe('agreement with the parish\'s own calendar entries', () => {
  // The parish writes "14th Sunday after Trinity"; the computed names say "Fourteenth". The same
  // Sunday must get the same number whichever way it is written, or the church year has slipped.
  const numberOf = (name) => {
    const match = /^(\d+)(?:st|nd|rd|th) Sunday (before|after|of) (\w+)/.exec(name);
    return match && `${match[1]}|${match[2]}|${match[3]}`;
  };
  const computed = commonWorshipSundayNames('2026-09-01', '2027-12-31');
  for (const [date, parishName] of Object.entries(PARISH_NAMES)) {
    const key = numberOf(parishName);
    if (!key) continue;
    test(`${date}: "${parishName}" matches the computed name`, () => {
      const [count, direction, season] = key.split('|');
      assert.ok(
        computed[date].startsWith(`${ordinalWord(Number(count))} Sunday ${direction} ${season}`),
        `${parishName} vs ${computed[date]}`,
      );
    });
  }
});

describe('parish extras', () => {
  const computed = { '2026-09-06': 'Fourteenth Sunday after Trinity', '2026-10-04': 'Eighteenth Sunday after Trinity', '2026-11-08': 'Third Sunday before Advent (Remembrance Sunday)', '2026-11-29': 'Advent Sunday' };
  test('a bracketed theme and Harvest Festival are added; other parish wording is ignored', () => {
    const merged = mergeParishExtras(computed, {
      '2026-09-06': '14th Sunday after Trinity (Creation Sunday)',
      '2026-10-04': 'Harvest Festival',
      '2026-11-08': 'Remembrance Sunday (Local Service)',
      '2026-11-29': 'Advent Sunday',
    });
    assert.equal(merged['2026-09-06'], 'Fourteenth Sunday after Trinity (Creation Sunday)');
    assert.equal(merged['2026-10-04'], 'Eighteenth Sunday after Trinity (Harvest Festival)');
    assert.equal(merged['2026-11-08'], 'Third Sunday before Advent (Remembrance Sunday; Local Service)');
    assert.equal(merged['2026-11-29'], 'Advent Sunday');
  });
  test('the parish cannot add a date the church year has no Sunday for', () => {
    assert.deepEqual(mergeParishExtras(computed, { '2026-09-07': 'Harvest Festival' }), computed);
  });
});
