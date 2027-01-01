# Showing private calendar entries without names

Point 8 of `2026-12-parish-updates.md`. Steve McCann asked for the calendar to show everything, including room
bookings and funerals. Greg agreed on 30 Dec 2026 to show them as "Funeral" or "Room booked", with no names.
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
4. Cancelled and all-day entries are left out. For the room, "cancelled" or "postponed" anywhere in the title counts,
   but only if the title is visible: while that calendar is free/busy only, a cancelled booking must be deleted.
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

**Done on 31 Dec 2026.** The parish changed the calendar to free/busy only on 30 Dec; the feed was checked the next day (268
entries, every title "Busy", no notes or places) and the first bookings were imported. Google sends a free/busy calendar's
repeating bookings one date at a time, without the entry they repeat, so `importFeed` treats each as its own date.

The importer can only read a calendar that
Google shares publicly. **Do not ask the parish to make it public with its details**: that would show hirers' names and notes
to anyone with the ID. Share it as "See only free/busy (hide details)", and check with a dummy entry that it arrives as
"Busy". Approved public titles on that calendar would then show as "Room booked" too. If it is already public with details,
tell the parish.
