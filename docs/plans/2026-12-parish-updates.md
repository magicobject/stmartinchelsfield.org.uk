# Parish updates (Steve McCann and Philippa Rooke, 29 Dec 2026)

Steve's list of 14 points, using his numbers. This is the tracker: update it in the same PR that delivers a point.

| # | Request | Status |
|---|---|---|
| 1 | Charity number 1131573 at the bottom of the page | Done (PR 80) |
| 2 | Menu: add Room Hire and Well Hill | Done (this file's PR) |
| 2 | Menu: merge Contact into Clergy & Contacts | **Waiting** for Philippa's mock-up |
| 3 | "Next services" box shows three services | Done (PR 80) |
| 4 | Special events page, linked from the "Next special event" box | **Waiting** for Philippa's message about it |
| 5 | Room Hire page with text, photos, booking form and hirer agreement | Done (this file's PR) |
| 6 | Well Hill page like the one on A Church Near You | Done (this file's PR) |
| 7 | 9:30am: 2nd and 4th Sundays together as Morning Worship | Done (PR 80) |
| 8 | Calendar: show everything on Barry's calendar, including room bookings and funerals | **Needs Greg's decision** (see below) |
| 9 | Sunday names in the calendar boxes | Done (its own PR, before this one) |
| 10 | New Year's Day, bank holidays and so on in the boxes | Done (with 9) |
| 11 | Ladies Group link goes to its own email address | Done: the parish sent addresses for five groups and the Archivist (30 Dec 2026) |
| 12 | Newsletter sign-up not working | Done (PR 79). Cloudflare was refusing every sign-up. Failures now point to the Churchwarden |
| 13 | New wording about the toilets | Done (PR 80) |
| 14 | Bromley link on Safeguarding | Done (PR 80) |

## Point 8 needs a decision

The importer publishes only approved titles, because entries on the parish's calendars can hold the names of
people who have died, and of people hiring the room. Greg agreed that rule on 6 Nov 2026, and a security review
tightened it on 30 Nov 2026. Publishing everything would put those names on a public website.

Suggested middle way: show the time and place of every entry, but give private ones a fixed title, "Funeral" or
"Room booked", with no name. Visitors can then see when the church or room is in use. This needs a design review by
`security-architect` before it is built, because imports merge without a person reading them.

## Questions for the parish

1. **Well Hill service times:** the parish calendar and this website say 11am; A Church Near You says 10am. Which is right?
2. **2nd Sunday, 9:30am:** Services now says Morning Worship, but the Google Calendar still calls it "Family Worship", so
   the calendar and the homepage do too. Please rename it on the Google Calendar.
3. **Room details:** the page follows the 2027 forms (£17 an extra hour, about 40 seated, 6.9m by 7.65m). A Church Near You
   says £16, 45 seated or 60 standing, and 7.7m by 7.15m, so it needs updating if the forms are right.
