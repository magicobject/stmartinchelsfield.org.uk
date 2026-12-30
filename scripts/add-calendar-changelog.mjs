// `npm run changelog:calendar` — run after `npm run import:calendar` and before committing.
// Writes the one changelog entry the merge gate accepts for an import.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { countChanges, nextBuildNumber, withCalendarEntry } from './calendar-changelog.mjs';
import { parseImportedModule, DATA_FILE, CHANGELOG_FILE, BUILD_NUMBER_FILE } from './calendar-pr-rules.mjs';

const committed = (file) => execFileSync('git', ['show', `HEAD:${file}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const now = new Date();
const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('.');
const next = parseImportedModule(readFileSync(DATA_FILE, 'utf8'));
const changes = countChanges(parseImportedModule(committed(DATA_FILE)).events, next.events, next.meta.from);
const build = nextBuildNumber(JSON.parse(readFileSync(BUILD_NUMBER_FILE, 'utf8')), date);
writeFileSync(CHANGELOG_FILE, withCalendarEntry(committed(CHANGELOG_FILE), build, changes));
console.log(`Changelog entry added for build ${date}.${String(build.build).padStart(3, '0')}: ${changes.added} added, ${changes.removed} removed.`);
