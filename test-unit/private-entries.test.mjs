// Funerals are shown under a fixed title only, and room bookings under a title that is only a name. These pin the conditions of the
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
const booking = { date: '2027-01-20', time: '11:00', title: 'Room booked', location: 'Brass Crosby Room', roomBooking: true };
const namedBooking = { ...booking, title: 'Jo Smith' };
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
  test('a booking shows its title and nothing else from the entry', () => {
    assert.deepEqual(importEntry('Crosby Room', 'Crosby Room: Jo Smith').events, [namedBooking]);
  });

  test('a title that says more than a name shows as "Room booked"', () => {
    for (const title of ['Wake for Jo Smith', '5th birthday party', 'Private', 'Busy', 'Funeral', 'Call 07700 900123']) {
      assert.deepEqual(importEntry('Crosby Room', title).events, [booking], title);
    }
  });

  test('an approved whole title still shows as itself', () => {
    const { roomBooking, ...publicEvent } = { ...booking, title: 'Mattins' };
    assert.deepEqual(importEntry('Crosby Room', 'mattins').events, [publicEvent]);
  });

  test('a hire typed like a public event is still a booking, never promoted', () => {
    for (const title of ['Choir Practice', 'Repair Cafe', 'Christmas Service', 'Crosby Room: Family Worship']) {
      const [event] = importEntry('Crosby Room', title).events;
      assert.equal(event.roomBooking, true, title);
      assert.deepEqual(classifyEvent(event), { kind: 'private', special: false }, title);
      assert.deepEqual(publicEvents([event]), [], title);
    }
  });

  test('cancelled or postponed bookings are left out, wherever the word is', () => {
    for (const title of ['CANCELLED - Jo Smith', 'Jo Smith (canceled)', 'Jo Smith postponed']) assert.deepEqual(importEntry('Crosby Room', title).events, [], title);
  });

  test('a repeating booking gives separate entries, not marked as weekly', () => {
    const { events } = importEntry('Crosby Room', 'Jo Smith', { extra: ['RRULE:FREQ=WEEKLY;COUNT=2'] });
    assert.deepEqual(events, [namedBooking, { ...namedBooking, date: '2027-01-27' }]);
  });

  test('a booking for a public event on another calendar is not shown twice', () => {
    const { roomBooking, ...publicEvent } = { ...booking, title: 'Mattins' };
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

  test('accepts funerals and bookings at their places', () => {
    for (const event of [funeral, { ...funeral, location: 'Well Hill Mission' }, booking, namedBooking]) assert.deepEqual(problems(event), []);
  });

  test('refuses anything else about them', () => {
    const refused = [
      ...['funeral', 'Funeral ', 'Funeral Service', 'Funeral of A Person', 'Room booked by A Person', 'room booked', 'Wedding'].map((title) => ({ ...funeral, title })),
      { ...funeral, location: 'Brass Crosby Room' }, { ...booking, location: 'St Martin of Tours' },
      ...['Jo 07700 900123', 'Emma birthday', 'Crosby Room: Jo Smith', 'jo Smith', 'Jo Smith.', 'Funeral', ''].map((title) => ({ ...booking, title })),
      { ...namedBooking, roomBooking: undefined }, { ...booking, roomBooking: undefined }, { ...funeral, roomBooking: true },
      { ...namedBooking, location: 'St Martin of Tours' }, { ...namedBooking, weekly: true }, { ...namedBooking, date: '2026-12-31' },
      { ...funeral, weekly: true }, { ...booking, weekly: true },
      { ...funeral, date: '2026-12-31' }, { ...booking, date: '2026-12-31' },
    ];
    for (const event of refused) assert.notDeepEqual(problems(event), [], JSON.stringify(event));
  });

  test('the importer applies the same rules before writing, without quoting the title', () => {
    assert.match(checkedImportedModule(META, [funeral, booking, namedBooking], {}), /"Jo Smith", location: "Brass Crosby Room", roomBooking: true }/);
    assert.throws(() => checkedImportedModule(META, [{ ...funeral, title: 'Funeral of Zebedee Quux' }], {}),
      (error) => /Nothing was written/.test(error.message) && !error.message.includes('Zebedee'));
  });

  test('new bookings cannot hide lost services, and removing private entries never holds an import', () => {
    const many = (event, count) => Array.from({ length: count }, () => event);
    const imported = (events) => ({ meta: META, events });
    assert.match(dropProblem(imported(many(service, 100)), imported([...many(service, 20), ...many(namedBooking, 80)]), '2027-01-15'), /100 to 20/);
    assert.equal(dropProblem(imported([...many(service, 10), ...many(booking, 50)]), imported(many(service, 10)), '2027-01-15'), null);
  });

  test('the first import with room bookings is held; later ones and funerals are not', () => {
    assert.ok(firstBookingsProblem([service], [service, booking]));
    assert.ok(firstBookingsProblem([service], [service, namedBooking]));
    assert.equal(firstBookingsProblem([namedBooking], [booking]), null); // the parish hides the details: all "Busy"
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
  for (const event of [funeral, booking, namedBooking, { ...funeral, kind: 'event', special: true }]) assert.deepEqual(classifyEvent(event), { kind: 'private', special: false });
  assert.deepEqual(publicEvents([funeral, service, booking, namedBooking]), [service]);
});
