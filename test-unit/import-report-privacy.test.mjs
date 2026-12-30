// Runs the real import command against a stubbed Google, to check that nothing it prints or
// writes can hold a name from the parish's calendars. All names are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const IDS = JSON.stringify({ Church: 'a', 'Parish Events': 'b', 'Well Hill': 'c', 'Crosby Room': 'd' });

// Every calendar gets the same feed. Writing is replaced too, so the real data file is untouched.
function runImport({ feed, ids = IDS, args = [] }) {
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
fs.writeFileSync = (file, text) => write(${JSON.stringify(written)}, text);
syncBuiltinESMExports();
globalThis.fetch = async () => ({ ok: true, text: async () => ${JSON.stringify(feed)} });`);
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

test('a name in a title, note, place or organiser is neither printed nor written', () => {
  const { status, output, written } = runImport({ feed: PRIVATE_FEED, args: RANGE_ARGS });
  assert.equal(status, 0, output);
  assert.ok(!output.includes('Zebedee'), output);
  assert.match(output, /\d titles held back/);
  assert.ok(!written.includes('Zebedee'));
  assert.match(written, /title: "Funeral", location: "St Martin of Tours"/);
  assert.match(written, /title: "Room booked", location: "Brass Crosby Room"/);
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
