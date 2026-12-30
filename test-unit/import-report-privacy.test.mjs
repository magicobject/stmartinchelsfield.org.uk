// Runs the real import command against a stubbed Google, to check that nothing it prints can hold a
// name from the parish's calendars, and that a name is written only as a Crosby Room booking's title.
// All names are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderImportedModule } from '../scripts/render-imported-events.mjs';

const IDS = JSON.stringify({ Church: 'a', 'Parish Events': 'b', 'Well Hill': 'c', 'Crosby Room': 'd' });

// Every calendar gets the same feed. Writing is replaced too, so the real data file is untouched.
const room = { date: '2027-01-10', time: '10:00', title: 'Room booked', location: 'Brass Crosby Room', roomBooking: true };
const siteShowing = (events) => renderImportedModule({ importedAt: '2027-01-01', from: '2026-09-01', until: '2027-07-31' }, events, {});

function runImport({ feed, ids = IDS, args = [], refusedId = null, refusal = 404, previous = siteShowing([room]) }) {
  const dir = mkdtempSync(join(tmpdir(), 'import-privacy-'));
  try {
    const idsFile = join(dir, 'ids.json');
    const written = join(dir, 'written.mjs');
    const stub = join(dir, 'stub.mjs');
    writeFileSync(idsFile, ids);
    writeFileSync(written, '');
    writeFileSync(stub, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const write = fs.writeFileSync;
const read = fs.readFileSync;
fs.readFileSync = (file, ...rest) => (String(file).endsWith('events.imported.mjs') ? ${JSON.stringify(previous)} : read(file, ...rest));
fs.writeFileSync = (file, text) => write(${JSON.stringify(written)}, text);
syncBuiltinESMExports();
globalThis.fetch = async (url) => (url.includes('/ical/' + ${JSON.stringify(refusedId)} + '/') ? { ok: false, status: ${refusal} } : { ok: true, status: 200, text: async () => ${JSON.stringify(feed)} });`);
    const run = spawnSync(process.execPath, ['--import', pathToFileURL(stub).href, 'scripts/import-calendar.mjs', ...args], {
      env: { ...process.env, CALENDAR_SOURCES_FILE: idsFile }, encoding: 'utf8',
    });
    return { status: run.status, output: run.stdout + run.stderr, written: readFileSync(written, 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const nextMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 10)).toISOString().slice(0, 10).replaceAll('-', '');
const RANGE_ARGS = [`--from=2026-09-01`, `--until=${Number(nextMonth.slice(0, 4)) + 1}-12-31`];
const feedOf = (...titles) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...titles.flatMap((title, i) => [
  'BEGIN:VEVENT', `UID:${i}`, `DTSTART:${nextMonth}T1${i}0000Z`, `SUMMARY:${title}`, 'DESCRIPTION:Zebedee Quux 07700 900123',
  'LOCATION:Zebedee Room, St Martin of Tours, Well Hill', 'ORGANIZER;CN=Zebedee Quux:mailto:zebedee@example.com', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const PRIVATE_FEED = feedOf('Service for Zebedee Quux', 'Funeral of Zebedee Quux', 'Church: Zebedee Quux', 'Funeral');

test('a malformed feed fails without quoting it', () => {
  const { status, output, written } = runImport({ feed: ['BEGIN:VCALENDAR', 'Hirer Zebedee Quux continued without a colon', 'END:VCALENDAR'].join('\r\n') });
  assert.notEqual(status, 0);
  assert.ok(!output.includes('Zebedee'), output);
  assert.match(output, /could not be read/);
  assert.equal(written, '');
});

// The lines written for the other calendars: a Crosby Room booking is the one place a name may be.
const withoutBookings = (written) => written.split('\n').filter((line) => !line.includes('roomBooking: true')).join('\n');

test('a name is never printed, and is written only as a room booking\'s title', () => {
  const { status, output, written } = runImport({ feed: PRIVATE_FEED, args: RANGE_ARGS });
  assert.equal(status, 0, output);
  assert.ok(!output.includes('Zebedee'), output);
  assert.match(output, /\d titles held back/);
  assert.ok(!withoutBookings(written).includes('Zebedee'));
  for (const detail of ['07700', 'example.com', 'Zebedee Room', 'mailto']) assert.ok(!written.includes(detail), detail);
  assert.match(written, /title: "Funeral", location: "St Martin of Tours"/);
  assert.match(written, /title: "Service for Zebedee Quux", location: "Brass Crosby Room", roomBooking: true/);
  assert.match(written, /title: "Room booked", location: "Brass Crosby Room", roomBooking: true/);
  assert.match(output, /bookings: 2 by name, 2 as "Room booked"/);
});

test('a booking title that says too much is neither printed nor written, even when a person asks for held-back titles', () => {
  const { status, output, written } = runImport({ feed: feedOf('Zebedee Quux 07700 900123', 'Zebedee birthday'), args: [...RANGE_ARGS, '--show-held-back'] });
  assert.equal(status, 0, output);
  assert.ok(!written.includes('Zebedee'));
  // The same feed stands in for the Church calendar, which does list its held-back titles.
  assert.ok(!output.split('\n').filter((line) => line.startsWith('Crosby Room')).join().includes('Zebedee'));
});

test('a room calendar that hides its details still imports, with every booking as "Room booked"', () => {
  const { status, output, written } = runImport({ feed: feedOf('Busy', 'Busy'), args: RANGE_ARGS });
  assert.equal(status, 0, output);
  assert.match(output, /bookings: 0 by name, 2 as "Room booked"/);
  assert.ok(!written.includes('Busy'));
});

test('the first room bookings are only let in by a person', () => {
  const nothingYet = { feed: PRIVATE_FEED, previous: siteShowing([]) };
  const daily = runImport({ ...nothingYet, args: RANGE_ARGS });
  assert.equal(daily.status, 0, daily.output);
  assert.ok(!daily.written.includes('roomBooking'));
  assert.match(daily.written, /title: "Funeral"/);
  assert.match(daily.output, /WARNING Crosby Room: 4 bookings left out/);
  assert.match(runImport({ ...nothingYet, args: [...RANGE_ARGS, '--first-bookings'] }).written, /roomBooking: true/);
});

test('a passing fault at Google stops the import, so it does not drop every booking', () => {
  const { status, written } = runImport({ feed: PRIVATE_FEED, args: RANGE_ARGS, refusedId: 'd', refusal: 503 });
  assert.notEqual(status, 0);
  assert.equal(written, '');
});

test('losing the room calendar does not stop the others; losing a main one stops the import', () => {
  const withoutRoom = runImport({ feed: PRIVATE_FEED, args: RANGE_ARGS, refusedId: 'd' });
  assert.equal(withoutRoom.status, 0, withoutRoom.output);
  assert.match(withoutRoom.output, /WARNING Crosby Room: Google returned 404/);
  assert.match(withoutRoom.written, /title: "Funeral"/);
  assert.notEqual(runImport({ feed: PRIVATE_FEED, args: RANGE_ARGS, refusedId: 'a' }).status, 0);
});

test('titles waiting for approval are listed only when a person asks for them', () => {
  assert.match(runImport({ feed: PRIVATE_FEED, args: [...RANGE_ARGS, '--show-held-back'] }).output, /Service for Zebedee Quux/);
});

test('a mistake in the calendar IDs file is reported without quoting an ID', () => {
  const { status, output } = runImport({ feed: PRIVATE_FEED, ids: '{ "Church": secret-calendar-id }' });
  assert.notEqual(status, 0);
  assert.match(output, /not valid JSON/);
  assert.ok(!output.includes('secret-calendar-id'), output);
});
