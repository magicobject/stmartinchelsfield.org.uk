import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { namedDays, addNamedDays } from '../src/named-days.mjs';

const NOT_BANK_HOLIDAYS = ['Ash Wednesday', 'Maundy Thursday', 'Ascension Day'];
const bankHolidayDates = (year) => Object.entries(namedDays(`${year}-01-01`, `${year}-12-31`))
  .filter(([, name]) => !NOT_BANK_HOLIDAYS.includes(name))
  .map(([date]) => date)
  .sort();

describe('England’s bank holidays', () => {
  test('2026: Boxing Day is a Saturday, so Monday 28 December is a bank holiday', () => {
    assert.deepEqual(bankHolidayDates(2026), ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-26', '2026-12-28']);
  });
  test('2027: Christmas Day is a Saturday, so Monday 27 and Tuesday 28 December are bank holidays', () => {
    assert.deepEqual(bankHolidayDates(2027), ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28']);
  });
  test('when Christmas Day is a Sunday, Tuesday 27 December is the bank holiday (2022)', () => {
    const names = namedDays('2022-12-01', '2022-12-31');
    assert.equal(names['2022-12-26'], 'Boxing Day');
    assert.equal(names['2022-12-27'], 'Bank holiday');
    assert.equal(names['2022-12-28'], undefined);
  });
  test('when New Year’s Day is a Saturday, Monday 3 January is the bank holiday (2028)', () => {
    assert.equal(namedDays('2028-01-01', '2028-01-31')['2028-01-03'], 'Bank holiday');
  });
});

test('weekday church days in 2027 (Easter Day is 28 March)', () => {
  const names = namedDays('2027-01-01', '2027-12-31');
  assert.equal(names['2027-02-10'], 'Ash Wednesday');
  assert.equal(names['2027-03-25'], 'Maundy Thursday');
  assert.equal(names['2027-03-26'], 'Good Friday');
  assert.equal(names['2027-05-06'], 'Ascension Day');
});

test('only days inside the range are named, both ends included', () => {
  assert.deepEqual(namedDays('2026-12-26', '2027-01-01'), { '2026-12-26': 'Boxing Day', '2026-12-28': 'Bank holiday', '2027-01-01': 'New Year’s Day' });
});

test('a Sunday that is also a named day keeps both names, and nothing is named twice', () => {
  const merged = addNamedDays(
    { '2027-12-26': 'First Sunday of Christmas', '2022-12-25': 'Christmas Day' },
    { '2027-12-26': 'Boxing Day', '2022-12-25': 'Christmas Day', '2027-01-01': 'New Year’s Day' },
  );
  assert.deepEqual(merged, { '2022-12-25': 'Christmas Day', '2027-01-01': 'New Year’s Day', '2027-12-26': 'First Sunday of Christmas (Boxing Day)' });
});
