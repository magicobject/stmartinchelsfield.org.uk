// Checks of what the parish has in its Google Calendar, not of our code. They are not part of
// `npm test` or `npm run test:unit`: `npm run check:calendar` runs them, and the merge gate posts
// a note (without holding the merge) when an import disagrees with what our pages say.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { commonWorshipSundayNames, ordinalWord } from '../src/church-year.mjs';
import { DAY_NAMES as PARISH_NAMES } from '../src/events.imported.mjs';
import { expandEvents } from '../src/events.config.mjs';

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

describe('Choir Practice', () => {
  const dates = expandEvents().filter((e) => e.title === 'Choir Practice').map((e) => e.date);
  test('skips Christmas Day 2026', () => assert.ok(!dates.includes('2026-12-25')));
});

describe('Bell Ringing Practice', () => {
  test('is still on Mondays', () => {
    for (const event of expandEvents().filter((e) => e.title === 'Bell Ringing Practice')) {
      assert.equal(new Date(`${event.date}T00:00:00`).getDay(), 1, event.date);
    }
  });
});
