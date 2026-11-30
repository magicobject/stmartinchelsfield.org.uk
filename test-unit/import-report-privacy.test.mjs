// A calendar feed the parser cannot read must not make the import print a line of the feed
// (it could hold a hirer's name). Runs the real command against a stubbed Google.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('a malformed feed fails without quoting it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'import-privacy-'));
  try {
    const ids = join(dir, 'ids.json');
    writeFileSync(ids, JSON.stringify({ Church: 'a', 'Parish Events': 'b', 'Well Hill': 'c', 'Crosby Room': 'd' }));
    const stub = join(dir, 'stub.mjs');
    const feed = ['BEGIN:VCALENDAR', 'Hirer Zebedee Quux continued without a colon', 'END:VCALENDAR'].join('\r\n');
    writeFileSync(stub, `globalThis.fetch = async () => ({ ok: true, text: async () => ${JSON.stringify(feed)} });`);
    const run = spawnSync(process.execPath, ['--import', pathToFileURL(stub).href, 'scripts/import-calendar.mjs'], {
      env: { ...process.env, CALENDAR_SOURCES_FILE: ids }, encoding: 'utf8',
    });
    assert.notEqual(run.status, 0);
    assert.ok(!(run.stdout + run.stderr).includes('Zebedee'), run.stderr);
    assert.match(run.stderr, /could not be read/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
