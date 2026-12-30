# Showing private calendar entries

Point 8 of `2026-12-parish-updates.md`. Steve McCann asked for the calendar to show everything, including room
bookings and funerals. Greg agreed on 30 Dec 2026 to show them as "Funeral" or "Room booked", with no names.
**Later that day Greg asked for room bookings to show their title: see "Room bookings by name" at the end, which replaces
what this says about them.** Funerals are unchanged.

`security-architect` reviewed the design the same day (pass with conditions M1 to M8, all included below).

## What a visitor sees

A date, a start time, a place, and one of two fixed titles:

| Title | Comes from | Place shown |
|---|---|---|
| Funeral | An entry on the Church or Well Hill calendar whose whole title is plain wording, such as "Funeral", "Church: Funeral Service" or "Funeral followed by Burial" | That calendar's own church |
| Room booked | Any timed entry on the Crosby Room calendar whose title is not on the approved list | Brass Crosby Room |

Everything else private stays held back, as before: weddings, baptisms, rehearsals, contractors, staff absences, any
Church calendar title nobody has approved, and a funeral titled with a name, another place or "private".

## Rules

1. **The title is a constant.** Nothing from the entry's title, notes, organiser or location field is copied.
2. **The parish decides by how it titles a funeral** (M3). Plain "Funeral" shows. "Private funeral" and "Funeral of ..." do
   not. Repeating funerals never show, nor does one whose place field names somewhere else, such as a crematorium.
   "Funeral and private cremation" does show: there the funeral itself is not the private part.
3. **Room booked never says what for**, so a wake, a child's party and a counselling session all look the same. A regular
   booking is shown as separate entries, not marked as weekly.
4. Cancelled and all-day entries are left out. For the room, "cancelled" or "postponed" anywhere in the title counts.
5. A "Room booked" at the same time as a public event in that room is dropped. Several bookings starting together show once.
6. **Nothing from before the month of the import** (M4), so the site keeps no long record.
7. **The import's output only counts held-back titles** (M1). `--show-held-back` lists them, for a person at their own computer.
8. **Not promoted.** The kind is `private`: calendar grid and day view only, not the homepage, the event data for search
   engines or the no-JavaScript list. A search engine that runs the page's script could still read the grid.

## The merge gate

Calendar imports merge with nobody reading them, so the gate checks the result, and the importer applies the same checks
before it writes anything, because a pushed branch is already public (M2).

- Each fixed title is accepted only as an exact whole title, at its own place, without the weekly flag, and not from a past
  month (M4).
- The approved list and the block list are unchanged, so "Funeral of ..." and "Room booked by ..." are still refused.
- The "lost events" check counts public events only (M5): bookings cannot hide lost services, and removing a private entry
  never holds an import.
- The import's own date must be the day it was committed, so past entries cannot be let in by back-dating it.
- The first import with room bookings is held for a person, to check it is the right calendar (M6).

## Before this merges: the parish's agreement (M7)

A funeral with plain wording publishes at the next daily import after this merges. The parish, including whoever takes the
funerals, should agree in writing first, knowing that:

- a funeral can appear by the next morning, perhaps before the family has announced it, and local people may work out whose
  it is;
- taking it off the Google Calendar takes it off the site at the next import, but GitHub's public history keeps the date
  and time;
- it shows the date, time and church, even if the title goes on to mention a private burial or cremation;
- to keep one off the site, title it "Private funeral" or leave it off the calendar;
- room bookings show when the room is in use, and so when it probably is not.

Agreement: given by Greg Wright on 30 Dec 2026, acting for Steve McCann (Churchwarden) after reading the points above.
Steve and whoever takes the funerals have not confirmed it themselves; it can be changed later if they want something
different.

## Before adding the room calendar (M8)

No import so far has had the Crosby Room calendar's ID, so no bookings show yet. The importer can only read a calendar that
Google shares publicly. **Do not ask the parish to make it public with its details**: that would show hirers' names and notes
to anyone with the ID. Share it as "See only free/busy (hide details)", and check with a dummy entry that it arrives as
"Busy". Approved public titles on that calendar would then show as "Room booked" too. If it is already public with details,
tell the parish.

## Room bookings by name (30 Dec 2026)

Greg asked for each Crosby Room booking to show "the event name, and times with no other details", and accepted that a title
may hold a hirer's name. `security-architect` reviewed the design (pass with conditions C1 to C8).

**What shows:** the title as typed, without "Crosby Room:" at the start, plus the start time and the room. Notes, organisers,
end times and the location field are still never copied.

**What still says "Room booked"** (`roomBookingTitle`, C1 and C2): a title with contact details, money, keys or alarm codes, a
death, a family occasion, health or welfare, the word "private", unusual characters, or over 60 characters. The only numbers
shown are a year or a time, because any other could be a child's age, a door code or a house number. Family occasions are there mainly so that strangers cannot see where a named child will be. A false match
costs nothing, so the rules are strict.

**How it is kept safe:**
- The importer and the merge gate use the same function, and the gate refuses any title it would have changed (C1).
- Every booking carries `roomBooking: true`. Without the mark an entry is treated as public, and the gate refuses it unless its
  title is approved (C3). So a hire typed "Choir Practice" can never be promoted as a public event (C4).
- The tests that read the live data file apply the gate's own rules to it, so a named booking cannot jam the imports (C5).
- Output only counts bookings, never lists them (C6). If the room calendar is
  no longer shared, the rest still imports; after any other fault the import stops and tries again the next day.
- The room hire page and privacy policy say what is shown and how to ask for "Room booked" (C7).
- The first import with bookings is read by a person before its branch is pushed (C8). Until the site shows some, the importer
  leaves bookings out unless a person runs it with `--first-bookings`. The same applies if they ever disappear completely.

**Accepted by Greg:** hirers' names may show. **To know:**
- A published name stays in GitHub's public history after it leaves the calendar, so a request to erase it cannot be fully met.
- The site says who will be in the room and when, up to six months ahead.
- The rules catch patterns, not meaning. Whoever types the bookings should treat the title as public.
- **Names arrive only while Google shares that calendar with its details**, which also exposes notes and contact details to
  anyone with its ID. The parish has been asked to change it to free/busy, and this must not delay that. Every booking then
  arrives as "Busy" and shows as "Room booked". To keep names after that, make the calendar non-public and read Google's secret
  iCal address, kept like a password: a small change that needs its own design review first.
