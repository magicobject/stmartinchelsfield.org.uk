// What a Crosby Room booking may be called on the public calendar (conditions C1 and C2 in
// docs/plans/2026-12-private-calendar-entries.md). Everyone and everything named here is invented,
// except the kinds of title the parish really uses.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { roomBookingTitle } from '../scripts/room-booking-title.mjs';

const softHyphen = String.fromCharCode(0xad);
const cyrillicA = String.fromCharCode(0x430);

const SHOWN = [
  ['Crosby Room: Toddler Group', 'Toddler Group'],
  ['Crosby Room:Room Preparation', 'Room Preparation'],
  ['Crosby Room: Ringers AGM', 'Ringers AGM'],
  ['Crosby Room: CPRA booking', 'CPRA booking'],
  ['Crosby Room:in connection with concert.', 'In connection with concert'],
  ['Crosby Room: Crosby Room: Textile Studio', 'Textile Studio'],
  ['Piano lessons - Jane Doe', 'Piano lessons - Jane Doe'],
  ['Zebedee Quux', 'Zebedee Quux'],
  ['Zoë O’Quux & Co (AGM 2027)', 'Zoë O’Quux & Co (AGM 2027)'],
  [`Textile${softHyphen} Studio`, 'Textile Studio'],
  ['AGM 2027', 'AGM 2027'],
  ['Jo Smith 2pm-4pm', 'Jo Smith 2pm-4pm'],
  ['Jo Smith 14.30', 'Jo Smith 14.30'],
];

const HIDDEN = {
  'a phone number, however spaced': ['Jo 07700 900123', 'Jo 0 7 7 0 0 9', 'Jo 07-70-09', 'Jo +44 7700', 'Jo 07.70.09'],
  'an email or web address': ['jo@example.com', 'Jo example.com', 'www.example.org'],
  'an address': ['Jo, BR6 7SN', 'Jo br67sn', 'Jo, 14 Church Road', 'Jo 2a High St', 'Jo Smith, Flat 3 Orchard House', 'Jo Smith 14 Knoll Rise', 'Jo Smith 14 Station Approach'],
  'how to get in': ['Alarm code 1234', 'Jo has keys', 'Pin 4321', 'Padlock', 'Jo Smith door 1234', 'Jo Smith keysafe 1234', 'Jo key safe', 'Jo lock 1234', 'Jo Smith keyholder', 'Keypad'],
  'money': ['Jo £50', 'Jo unpaid', 'Jo owes 50', 'Jo - deposit due', 'Paid cash', 'Jo Smith balance due', 'Jo Smith fee 50', 'Jo Smith - deposits', 'Jo Smith cheques'],
  'a death': ['Funeral', 'Wake for Jo Smith', 'Burial of ashes', 'Cremation tea', 'In memory of Jo', 'Celebration of the life of Jo', 'Celebration of life - Jo Smith', 'Thanksgiving service for Jo Smith', 'Jo Smith RIP', 'Committal tea'],
  'a family occasion, most of all a child’s': ['Emma’s 5th birthday', 'Emma party', 'Parties', 'booking in connection church baptism', 'Emma christening', 'Smith wedding', 'Emma aged 5', 'Emma’s 5th', 'Olivia is 6', 'Emma turning five', 'Emma’s first b’day', 'Emma bday', 'Baby shower - Emma'],
  'health or welfare': ['Counselling - Jo', 'Bereavement group', 'Therapy', 'Medical', 'Alcoholics Anonymous', 'Parent support group', 'AA meeting', 'A.A. meeting', 'Contact visit - Smith family', 'Foster carers', 'Dementia cafe', 'Physio - Jo Smith'],
  'private': ['Private', 'Crosby Room:Private Booking', 'Jo Smith (private)', 'Confidential meeting'],
  'nothing useful': ['', '   ', 'Busy', 'booked', 'Hire', 'Crosby Room', 'Crosby Room:', 'Crosby Room: Crosby Room:', '...', '2027', 'room booked', 'Room booked'],
  'odd characters': ['<b>Jo</b>', 'Jo "Smith"', `J${cyrillicA}ne`, 'Jo \u202e htimS', 'Jo \u{1F382}', 'Jo;Smith', 'Jo_Smith', 'Jo\\Smith'],
  'too long': ['A'.repeat(61), '. '.repeat(100_000)],
};

describe('a booking title that is only a name is shown as typed', () => {
  for (const [typed, shown] of SHOWN) test(typed.replace(softHyphen, '(hidden)'), () => assert.equal(roomBookingTitle(typed), shown));
});

describe('a booking title that says more becomes "Room booked"', () => {
  for (const [why, titles] of Object.entries(HIDDEN)) {
    test(why, () => { for (const title of titles) assert.equal(roomBookingTitle(title), 'Room booked', title); });
  }
});

test('the result is always one the merge gate accepts: doing it twice changes nothing', () => {
  const awkward = ['Crosby Room: . Crosby Room: Jo', 'Crosby Room.Crosby Room - Jo..', ': Jo', '- Jo', 'ß', 'ﬁlm club', 'ñandu club', 'Crosby Room Crosby Room: Jo'];
  for (const title of [...SHOWN.flat(), ...Object.values(HIDDEN).flat(), ...awkward]) {
    const once = roomBookingTitle(title);
    assert.equal(roomBookingTitle(once), once, title);
  }
});

test('it never throws', () => {
  for (const value of [undefined, null, 0, 42, {}, [], '\ud800', '\u0000']) assert.equal(typeof roomBookingTitle(value), 'string');
});
