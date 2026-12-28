// `npm run import:calendar` — reads the parish's public Google Calendars and rewrites
// src/events.imported.mjs (the site's calendar data). Read-only against Google; the only
// file it changes is that one. Rules: src/calendar-import.config.mjs. Review the diff, run
// `npm test`, and open a pull request; nothing is live until that merges.
//
//   npm run import:calendar                      (the rolling range for today, see importRange)
//   npm run import:calendar -- --from=2026-09-01 --until=2027-06-30
//
// The calendar IDs come from .calendar-sources.local.json (git-ignored; see the .example
// file). Set CALENDAR_SOURCES_FILE to read them from somewhere else.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { importFeed } from './calendar-import.mjs';
import { renderImportedModule } from './render-imported-events.mjs';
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
const ids = JSON.parse(readFileSync(sourcesFile, 'utf8'));

const all = [];
const seen = new Set();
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
    imported = importFeed(name, feedText, { from, until });
  } catch {
    // The parser's own message can quote a line of the feed, which may hold a name.
    throw new Error(`${name}: the calendar feed could not be read`);
  }
  const { events, left, unlisted, dayNames: names, unnamedSundays: unnamed } = imported;
  unlisted.forEach((t) => waiting.add(t));
  Object.assign(dayNames, names);
  unnamed.forEach((t) => unnamedSundays.add(t));
  let added = 0;
  for (const ev of events) {
    const key = `${ev.date}|${ev.time}|${ev.title}`;
    if (seen.has(key)) continue; // the same event on two calendars
    seen.add(key);
    all.push(ev);
    added += 1;
  }
  summary.push(`${name}: ${added} events kept; left out ${Object.entries(left).map(([why, n]) => `${n} ${why}`).join(', ') || 'none'}`);
}
all.sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)));

const body = renderImportedModule({ importedAt, from, until }, all, dayNames);
writeFileSync(join(root, 'src', 'events.imported.mjs'), body);
console.log(summary.join('\n'));
if (waiting.size) {
  console.log('\nHeld back because nobody has approved the title yet (add each genuinely public one to ALLOWED_TITLES in src/calendar-import.config.mjs, then run again):');
  [...waiting].sort().forEach((t) => console.log('  - ' + t));
}
if (unnamedSundays.size) {
  console.log('\nSundays with an all-day entry whose church-year name is not recognised, so no name is shown (read the entry on the Church Google Calendar, then add a rule to SUNDAY_NAME_RULES in src/calendar-import.config.mjs, then run again):');
  [...unnamedSundays].sort().forEach((t) => console.log('  - ' + t));
}
console.log(`\nWrote ${all.length} events (${from} to ${until}) to src/events.imported.mjs`);
