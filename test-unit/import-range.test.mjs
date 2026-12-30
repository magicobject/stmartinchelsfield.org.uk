// The range `npm run import:calendar` covers moves forward with the date of the import.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { importRange } from '../src/calendar-import.config.mjs';

describe('the import range', () => {
  test('runs to the end of the sixth month ahead', () => {
    assert.deepEqual(importRange('2026-12-28'), { from: '2026-09-01', until: '2027-06-30' });
    assert.deepEqual(importRange('2027-01-01'), { from: '2026-09-01', until: '2027-07-31' });
    assert.deepEqual(importRange('2027-08-31'), { from: '2026-09-01', until: '2028-02-29' }); // a leap year
  });
  test('keeps a year of past events, and never goes back before the first import', () => {
    assert.equal(importRange('2027-09-30').from, '2026-09-01');
    assert.equal(importRange('2027-10-01').from, '2026-10-01');
    assert.deepEqual(importRange('2029-01-15'), { from: '2028-01-01', until: '2029-07-31' });
  });
  test('refuses a date that is not YYYY-MM-DD', () => {
    for (const bad of ['', 'today', '2027-1-1']) assert.throws(() => importRange(bad));
  });
});
