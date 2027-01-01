// Funerals and room bookings are shown under fixed titles only. These pin the conditions of the
// security design review (docs/plans/2026-12-private-calendar-entries.md). All names are invented.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { importFeed, mergeCalendars } from '../scripts/calendar-import.mjs';
import { checkedImportedModule, dataProblems, dropProblem, firstBookingsProblem, importDateProblem } from '../scripts/calendar-pr-rules.mjs';
import { importRange } from '../src/calendar-import.config.mjs';
import { classifyEvent } from '../src/event-kinds.mjs';
import { firstPrivateEntryDate, publicEvents } from '../src/private-entries.mjs';

const IMPORTED_AT = '2027-01-15';
const RANGE = importRange(IMPORTED_AT);
const META = { importedAt: IMPORTED_AT, ...RANGE };
const softHyphen = String.fromCharCode(0xad);
const entry = (title, { start = 'DTSTART:20270120T110000Z', place = 'Quux Hall, St Martin of Tours, Well Hill', extra = [] } = {}) => [
  'BEGIN:VEVENT', `UID:${title}${start}`, start, `SUMMARY:${title}`, 'DESCRIPTION:Zebedee Quux 07700 900123', `LOCATION:${place}`,
  'ORGANIZER;CN=Zebedee Quux:mailto:zebedee@example.com', ...extra, 'END:VEVENT'];
const importEntry = (calendar, title, options) => importFeed(calendar,
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...entry(title, options), 'END:VCALENDAR'].join('\r\n'),
  { ...RANGE, privateFrom: firstPrivateEntryDate(META.importedAt) });

const funeral = { date: '2027-01-20', time: '11:00', title: 'Funeral', location: 'St Martin of Tours' };
const booking = { date: '2027-01-20', time: '11:00', title: 'Room booked', location: 'Brass Crosby Room' };
const service = { date: '2027-01-24', time: '09:30', title: 'Holy Communion', location: 'St Martin of Tours' };

describe('funerals', () => {
  test('a plain funeral shows as "Funeral" at that calendar\'s church, and nothing else from it', () => {
    for (const title of ['Funeral', 'funeral.', 'Church: Funeral Service', 'Funeral followed by Burial', 'Funeral and private cremation', 'St Martin’s: Funeral', "St Martin's: Funeral", 'St Martins: Funeral', `Fun${softHyphen}eral`]) {
      assert.deepEqual(importEntry('Church', title).events, [funeral], title);
    }
    assert.deepEqual(importEntry('Well Hill', 'Well Hill: Funeral').events, [{ ...funeral, location: 'Well Hill Mission' }]);
  });

  test('any other wording stays off the site', () => {
    const titles = ['Private funeral', 'Funeral of Jo Smith', 'Church: Funeral - Jo Smith', 'Funeral rehearsal', 'Funeral tea', 'Funeral director visit',
      'Funeral at St Mary\'s', 'Funeral at crematorium', 'Well Hill: Funeral', 'Village Hall: Funeral', 'Church: Cancelled - Funeral', 'Cancelled: Funeral', 'Funeral cancelled', 'Funeral?', 'Funeral (tbc)', 'Burial', 'Interment of ashes', 'Wedding'];
    for (const title of titles) assert.deepEqual(importEntry('Church', title).events, [], title);
    assert.deepEqual(importEntry('Parish Events', 'Funeral').events, []);
  });

  test('one held somewhere else is not shown as being at our church', () => {
    for (const place of ['Eltham Crematorium', 'All Souls, Pratts Bottom']) assert.deepEqual(importEntry('Church', 'Funeral', { place }).events, [], place);
    assert.deepEqual(importEntry('Well Hill', 'Funeral', { place: 'St Martin of Tours' }).events, []);
    for (const place of ['', 'St. Martins Church', 'Church Road, BR6 7SN']) assert.deepEqual(importEntry('Church', 'Funeral', { place }).events, [funeral], place);
  });

  test('two at the same time in different churches are both shown, and pass the gate', () => {
    const both = [funeral, { ...funeral, location: 'Well Hill Mission' }];
    assert.deepEqual(mergeCalendars([[both[0]], [both[1]]]), both);
    assert.deepEqual(dataProblems({ meta: META, events: both, dayNames: {} }), []);
    assert.notDeepEqual(dataProblems({ meta: META, events: [funeral, funeral], dayNames: {} }), []);
  });

  test('cancelled, repeating and all-day ones stay off the site', () => {
    assert.deepEqual(importEntry('Church', 'Funeral', { extra: ['STATUS:CANCELLED'] }).events, []);
    assert.deepEqual(importEntry('Church', 'Funeral', { extra: ['RRULE:FREQ=WEEKLY;COUNT=3'] }).events, []);
    assert.deepEqual(importEntry('Church', 'Funeral', { start: 'DTSTART;VALUE=DATE:20270120' }).events, []);
  });
});

describe('room bookings', () => {
  test('every booking looks the same, whatever it is for', () => {
    for (const title of ['Piano lessons - Jane Doe', 'Wake for Jo Smith', '5th birthday party', 'Private', 'Busy', 'Funeral', 'Choir practice - Smith family', 'Call 07700 900123']) {
      assert.deepEqual(importEntry('Crosby Room', title).events, [booking], title);
    }
  });

  test('an approved whole title still shows as itself', () => {
    assert.deepEqual(importEntry('Crosby Room', 'mattins').events, [{ ...booking, title: 'Mattins' }]);
  });

  test('cancelled or postponed bookings are left out, wherever the word is', () => {
    for (const title of ['CANCELLED - Jo Smith', 'Jo Smith (canceled)', 'Jo Smith postponed']) assert.deepEqual(importEntry('Crosby Room', title).events, [], title);
  });

  test('a repeating booking gives separate entries, not marked as weekly', () => {
    const { events } = importEntry('Crosby Room', 'Jo Smith', { extra: ['RRULE:FREQ=WEEKLY;COUNT=2'] });
    assert.deepEqual(events, [booking, { ...booking, date: '2027-01-27' }]);
  });

  // A calendar shared as free/busy only sends each date of a repeating booking by itself, marked as a
  // change to an entry that is not in the feed. Google really sent 249 of 268 bookings this way.
  const loneOccurrence = (start) => ({ start: `DTSTART:${start}`, extra: [`RECURRENCE-ID:${start}`] });

  test('repeat bookings sent one date at a time, without the entry they repeat, all show', () => {
    const entries = ['20270120T110000Z', '20270127T110000Z'].flatMap((start) => entry('Busy', loneOccurrence(start)).map((line) => (line.startsWith('UID:') ? 'UID:same-booking' : line)));
    const { events } = importFeed('Crosby Room', ['BEGIN:VCALENDAR', 'VERSION:2.0', ...entries, 'END:VCALENDAR'].join('\r\n'), { ...RANGE, privateFrom: firstPrivateEntryDate(IMPORTED_AT) });
    assert.deepEqual(events, [booking, { ...booking, date: '2027-01-27' }]);
  });

  test('a date sent by itself follows the same privacy rules as any other entry', () => {
    const lone = loneOccurrence('20270120T110000Z');
    assert.deepEqual(importEntry('Church', 'Funeral', lone).events, [], 'a repeating funeral never shows');
    assert.deepEqual(importEntry('Church', 'Jo Smith', lone).events, []);
    assert.deepEqual(importEntry('Crosby Room', 'CANCELLED - Jo Smith', lone).events, []);
    assert.deepEqual(importEntry('Crosby Room', 'Busy', { ...lone, extra: [...lone.extra, 'STATUS:CANCELLED'] }).events, []);
    assert.deepEqual(importEntry('Crosby Room', 'Busy', loneOccurrence('20261231T110000Z')).events, []);
  });

  test('a booking for a public event on another calendar is not shown twice', () => {
    const publicEvent = { ...booking, title: 'Mattins' };
    assert.deepEqual(mergeCalendars([[publicEvent], [booking, { ...booking, time: '15:00' }]]), [publicEvent, { ...booking, time: '15:00' }]);
  });
});

test('private entries from before this month are left out, and none are read unless asked for', () => {
  const past = { start: 'DTSTART:20261231T110000Z' };
  assert.deepEqual(importEntry('Church', 'Funeral', past).events, []);
  assert.deepEqual(importEntry('Crosby Room', 'Jo Smith', past).events, []);
  const feed = ['BEGIN:VCALENDAR', 'VERSION:2.0', ...entry('Funeral'), 'END:VCALENDAR'].join('\r\n');
  assert.deepEqual(importFeed('Church', feed, RANGE).events, []);
});

describe('the merge gate', () => {
  const problems = (event) => dataProblems({ meta: META, events: [event], dayNames: {} });

  test('accepts the fixed titles at their places', () => {
    for (const event of [funeral, { ...funeral, location: 'Well Hill Mission' }, booking]) assert.deepEqual(problems(event), []);
  });

  test('refuses anything else about them', () => {
    const refused = [
      ...['funeral', 'Funeral ', 'Funeral Service', 'Funeral of A Person', 'Room booked by A Person', 'room booked', 'Wedding'].map((title) => ({ ...funeral, title })),
      { ...funeral, location: 'Brass Crosby Room' }, { ...booking, location: 'St Martin of Tours' },
      { ...funeral, weekly: true }, { ...booking, weekly: true },
      { ...funeral, date: '2026-12-31' }, { ...booking, date: '2026-12-31' },
    ];
    for (const event of refused) assert.notDeepEqual(problems(event), [], JSON.stringify(event));
  });

  test('the importer applies the same rules before writing, without quoting the title', () => {
    assert.match(checkedImportedModule(META, [funeral, booking], {}), /"Room booked"/);
    assert.throws(() => checkedImportedModule(META, [{ ...funeral, title: 'Funeral of Zebedee Quux' }], {}),
      (error) => /Nothing was written/.test(error.message) && !error.message.includes('Zebedee'));
  });

  test('new bookings cannot hide lost services, and removing private entries never holds an import', () => {
    const many = (event, count) => Array.from({ length: count }, () => event);
    const imported = (events) => ({ meta: META, events });
    assert.match(dropProblem(imported(many(service, 100)), imported([...many(service, 20), ...many(booking, 80)]), '2027-01-15'), /100 to 20/);
    assert.equal(dropProblem(imported([...many(service, 10), ...many(booking, 50)]), imported(many(service, 10)), '2027-01-15'), null);
  });

  test('the first import with room bookings is held; later ones and funerals are not', () => {
    assert.ok(firstBookingsProblem([service], [service, booking]));
    assert.equal(firstBookingsProblem([booking], [booking, { ...booking, time: '15:00' }]), null);
    assert.equal(firstBookingsProblem([service], [service, funeral]), null);
  });
});

test('an import cannot be back-dated to let past entries in', () => {
  assert.equal(importDateProblem('2027-01-15', '2027-01-15'), null);
  assert.equal(importDateProblem('2027-01-15', '2027-01-16'), null);
  assert.ok(importDateProblem('2026-09-01', '2027-01-15'));
});

test('private entries are never promoted', () => {
  for (const event of [funeral, booking, { ...funeral, kind: 'event', special: true }]) assert.deepEqual(classifyEvent(event), { kind: 'private', special: false });
  assert.deepEqual(publicEvents([funeral, service, booking]), [service]);
});
