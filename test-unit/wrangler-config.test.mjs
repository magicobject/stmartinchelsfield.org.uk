// Pins the Cloudflare settings that no local test can see. Until 30 Dec 2026 /api/* was missing from
// run_worker_first, so Cloudflare answered every newsletter signup with "405 Method Not Allowed"
// before our code ran, while every test here passed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const jsonc = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
const config = JSON.parse(jsonc.replace(/^\s*\/\/.*$/gm, ''));

test('newsletter signups (/api/*) and robots.txt reach the Worker before the static files', () => {
  assert.deepEqual(config.assets.run_worker_first, ['/robots.txt', '/api/*']);
});

test('unknown pages still get the 404 page', () => {
  assert.equal(config.assets.not_found_handling, '404-page');
});
