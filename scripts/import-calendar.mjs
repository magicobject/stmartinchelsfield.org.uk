// `npm run import:calendar` — reads the parish's public Google Calendars and rewrites
// src/events.imported.mjs (the site's calendar data). Read-only against Google; the only
// file it changes is that one. Rules: src/calendar-import.config.mjs. Review the diff, run
// `npm test`, and open a pull request; nothing is live until that merges.
//
//   npm run import:calendar                      (the rolling range for today, see importRange)
//   npm run import:calendar -- --from=2026-09-01 --until=2027-06-30
//   npm run import:calendar -- --show-held-back  (also lists the titles waiting for approval)
//
// Held-back titles can carry a name, so they are only counted unless you ask. Never use
// --show-held-back where the output is kept or shared, and never in the daily routine.
//
// The calendar IDs come from .calendar-sources.local.json (git-ignored; see the .example
// file). Set CALENDAR_SOURCES_FILE to read them from somewhere else.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { importFeed, mergeCalendars } from './calendar-import.mjs';
import { checkedImportedModule } from './calendar-pr-rules.mjs';
import { firstPrivateEntryDate } from '../src/private-entries.mjs';
import { importRange, SOURCE_RULES } from '../src/calendar-import.config.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const importedAt = new Date().toISOString().slice(0, 10);
const range = importRange(importedAt);
const from = args.from || range.from;
const until = args.until || range.until;
for (const d of [from, until]) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`dates must be YYYY-MM-DD, got "${d}"`);
}

const sourcesFile = process.env.CALENDAR_SOURCES_FILE || join(root, '.calendar-sources.local.json');
if (!existsSync(sourcesFile)) {
  throw new Error(`No calendar IDs found at ${sourcesFile}. Copy .calendar-sources.example.json to .calendar-sources.local.json and fill in the IDs.`);
}
let ids;
try {
  ids = JSON.parse(readFileSync(sourcesFile, 'utf8'));
} catch {
  // The parser's own message can quote part of the file, which holds the calendar IDs.
  throw new Error('The calendar IDs file is not valid JSON');
}

const calendars = [];
const summary = [];
const waiting = new Set();
const dayNames = {};
const unnamedSundays = new Set();
for (const name of Object.keys(SOURCE_RULES)) {
  const id = ids[name];
  if (!id && SOURCE_RULES[name].idOptional) {
    summary.push(`WARNING ${name}: no calendar ID in the sources file, so it was NOT imported. Add its ID to import it.`);
    continue;
  }
  if (!id) throw new Error(`${sourcesFile} has no ID for "${name}"`);
  const url = `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: Google returned ${res.status} (is the calendar still public?)`);
  const feedText = await res.text();
  let imported;
  try {
    imported = importFeed(name, feedText, { from, until, privateFrom: firstPrivateEntryDate(importedAt) });
  } catch {
    // The parser's own message can quote a line of the feed, which may hold a name.
    throw new Error(`${name}: the calendar feed could not be read`);
  }
  const { events, left, unlisted, dayNames: names, unnamedSundays: unnamed } = imported;
  unlisted.forEach((t) => waiting.add(t));
  Object.assign(dayNames, names);
  unnamed.forEach((t) => unnamedSundays.add(t));
  calendars.push(events);
  summary.push(`${name}: ${events.length} events kept; left out ${Object.entries(left).map(([why, n]) => `${n} ${why}`).join(', ') || 'none'}`);
}
const all = mergeCalendars(calendars);

// Checked by the gate's own rules before anything is written: a pushed branch is public at once.
const body = checkedImportedModule({ importedAt, from, until }, all, dayNames);
writeFileSync(join(root, 'src', 'events.imported.mjs'), body);
console.log(summary.join('\n'));
if (waiting.size) {
  console.log(`\n${waiting.size} titles held back because nobody has approved them yet. To read them, run again on your own computer with --show-held-back, then add each genuinely public one to ALLOWED_TITLES in src/calendar-import.config.mjs.`);
  if ('show-held-back' in args) [...waiting].sort().forEach((t) => console.log('  - ' + t));
}
if (unnamedSundays.size) {
  console.log('\nSundays with an all-day entry whose church-year name is not recognised, so no name is shown (read the entry on the Church Google Calendar, then add a rule to SUNDAY_NAME_RULES in src/calendar-import.config.mjs, then run again):');
  [...unnamedSundays].sort().forEach((t) => console.log('  - ' + t));
}
console.log(`\nWrote ${all.length} events (${from} to ${until}) to src/events.imported.mjs`);
