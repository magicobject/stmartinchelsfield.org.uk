// What a Crosby Room booking is called on the public calendar: its title as typed, unless the title
// holds something more than a name, when it is just "Room booked". Imports publish with nobody
// reading them, so any doubt means "Room booked". Used by the importer, which writes the title, and
// by the merge gate, which refuses one that this function would have changed.
// Design and security review: docs/plans/2026-12-private-calendar-entries.md.
import { ROOM_BOOKED_TITLE } from '../src/private-entries.mjs';
import { normaliseText } from './normalise-text.mjs';

const LONGEST_TITLE = 60;
const LONGEST_INPUT = 500; // far longer than any real title: not worth tidying
const MOST_DIGITS = 4; // a year, or one time to the minute
// The only numbers shown. Any other could be a child's age, a door code, a house or phone number.
const YEAR_OR_TIME = /\b(?:20\d\d|(?:1[0-2]|0?[1-9])(?:[.:][0-5]\d)? ?[ap]m|(?:[01]?\d|2[0-3])[.:][0-5]\d)\b/gi;

const ROOM_PREFIX = /^(?:brass\s+)?crosby room\s*[:.-]\s*/i;
// Letters used in English and other European names, digits, spaces and simple punctuation. This alone
// keeps out email addresses, prices, web page code and look-alike letters from other alphabets.
const PLAIN_CHARACTERS = /^[\p{Script=Latin}0-9 '‘’&(),.:/+–-]+$/u;

// Patterns, not meaning: whoever types a booking must still treat its title as public. Don't keep adding
// words to chase new variants (agreed at the security review); the word "private" is always there.
const SAYS_TOO_MUCH = [
  /\.\p{L}/u, // example.com
  /\b(?:keys?|key ?(?:safe|pad|holder)s?|codes?|combination|locks?|alarm|pin|passwords?|padlock)\b/i, // how to get in
  /\b(?:paid|unpaid|pays?|payments?|owes?|owed|owing|balance|fees?|deposits?|invoice[ds]?|cash|cheques?|refund(?:s|ed)?)\b/i,
  /\b(?:funerals?|wake|burial|interment|committal|requiem|ashes|cremat\p{L}*|memorial|life of|celebration of|thanksgiving|in memory|remembering|rip)\b/iu,
  // A child's party or christening would tell strangers where a named child will be.
  /\b(?:baptisms?|christening|naming|weddings?|marriage|birthdays?|b['’ -]?day|part(?:y|ies)|baby|turning|aged?)\b/i,
  /\b(?:counsel\p{L}*|bereave\p{L}*|grief|therap\p{L}*|physio\p{L}*|medical|clinic|dementia|support group|foster\p{L}*|contact (?:visit|session|centre)s?|safeguarding|pastoral|alcoholics|narcotics|a\.?a|n\.?a|addiction|mental health)\b/iu,
  /\b(?:private|confidential)\b/i, // the parish's way to ask for "Room booked"
];
const SAYS_NOTHING = /^(?:busy|booked|booking|hire|hired|reserved|room|(?:brass )?crosby room|room (?:booked|booking|hire))$/i;

function tidyTitle(rawTitle) {
  let title = normaliseText(rawTitle);
  for (let before = null; before !== title;) {
    before = title;
    title = title.replace(ROOM_PREFIX, '').replace(/[.\s]+$/, '');
  }
  return title.replace(/^[a-z]/, (letter) => letter.toUpperCase());
}

export function roomBookingTitle(rawTitle) {
  if (String(rawTitle ?? '').length > LONGEST_INPUT) return ROOM_BOOKED_TITLE;
  const title = tidyTitle(rawTitle);
  const isShowable = title.length <= LONGEST_TITLE
    && /\p{L}/u.test(title)
    && PLAIN_CHARACTERS.test(title)
    && title.replace(/\D/g, '').length <= MOST_DIGITS
    && !/\d/.test(title.replace(YEAR_OR_TIME, ''))
    && !SAYS_NOTHING.test(title)
    && !SAYS_TOO_MUCH.some((pattern) => pattern.test(title));
  return isShowable ? title : ROOM_BOOKED_TITLE;
}
