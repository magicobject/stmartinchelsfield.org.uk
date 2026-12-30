// Run by the merge gate for claude/calendar-import-* pull requests, from a checkout of main
// (never from the pull request's own code):
//
//   node scripts/check-calendar-pr.mjs <pull request head commit>
//
// Exit 0 means "only the calendar changed": the data is exactly what the importer writes, the
// changelog only gained an entry, and public/ is exactly what main's build makes from them.
// It overwrites files in the checkout it runs in, so use a throwaway one.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import {
  DATA_FILE, CHANGELOG_FILE, BUILD_NUMBER_FILE,
  unexpectedFiles, parseImportedModule, dataProblems, rangeProblem, dropProblem, growthProblem, firstBookingsProblem, importDateProblem, buildNumberProblem,
} from './calendar-pr-rules.mjs';
import { countChanges, nextBuildNumber, withCalendarEntry } from './calendar-changelog.mjs';

const head = process.argv[2];
if (!/^[0-9a-f]{40}$/.test(head ?? '')) throw new Error('give the pull request head commit as a full SHA');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const show = (ref, file) => git('show', `${ref}:${file}`);
const lines = (text) => text.split('\n').filter(Boolean);

function refuse(reasons) {
  console.log(`Not a calendar-only change: ${[...new Set(reasons)].slice(0, 5).join('; ')}`);
  process.exit(1);
}

const base = git('merge-base', 'HEAD', head).trim();

const changed = lines(git('diff', '--name-only', '--no-renames', base, head));
const unexpected = unexpectedFiles(changed);
if (unexpected.length) refuse([`it also changes ${unexpected.join(', ')}`]);

// If main has since changed anything the pages are built from, this branch's public/ is stale.
if (lines(git('diff', '--name-only', base, 'HEAD', '--', 'src', 'templates', 'scripts', 'public')).length) {
  refuse(['main has changed the site since this import branched from it']);
}

// Regular files only: a symlink here would let the build read or publish something else.
if (lines(git('ls-tree', '-r', head, '--', ...changed)).some((entry) => !entry.startsWith('100644 '))) {
  refuse(['a changed file is not an ordinary file']);
}

let next;
try {
  next = parseImportedModule(show(head, DATA_FILE));
} catch (error) {
  refuse([error.message]);
}
const previous = parseImportedModule(show(base, DATA_FILE));
// The day the build is stamped with comes from the commit, so it must be a recent one;
// the lost-events check uses the gate's own clock.
const committedDate = new Date(git('show', '-s', '--format=%cI', head).trim()).toISOString().slice(0, 10);
const today = new Date().toISOString().slice(0, 10);
if (Math.abs(Date.parse(today) - Date.parse(committedDate)) > 7 * 86_400_000) refuse(['the import is more than a week old']);

const previousBuild = JSON.parse(show(base, BUILD_NUMBER_FILE));
const changes = countChanges(previous.events, next.events, next.meta.from);
const expectedChangelog = withCalendarEntry(show(base, CHANGELOG_FILE), nextBuildNumber(previousBuild, committedDate.replaceAll('-', '.')), changes);
const problems = [
  ...dataProblems(next),
  rangeProblem(previous.meta, next.meta, today),
  dropProblem(previous, next, today),
  growthProblem(previous, next),
  firstBookingsProblem(previous.events, next.events),
  importDateProblem(next.meta.importedAt, committedDate),
  show(head, CHANGELOG_FILE) === expectedChangelog ? null : 'the changelog is not the standard entry (use npm run changelog:calendar)',
  buildNumberProblem(show(head, BUILD_NUMBER_FILE), previousBuild, committedDate),
].filter(Boolean);
if (problems.length) refuse(problems);

for (const file of [DATA_FILE, CHANGELOG_FILE, BUILD_NUMBER_FILE]) writeFileSync(file, show(head, file));
execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'ignore', env: { ...process.env, BUILD_DATE: committedDate } });
git('add', '--all', 'public');
const stale = lines(git('diff', '--cached', '--name-only', head, '--', 'public'));
if (stale.length) refuse([`these generated files are not what the build makes: ${stale.join(', ')}`]);

console.log('Calendar-only change: checked.');
