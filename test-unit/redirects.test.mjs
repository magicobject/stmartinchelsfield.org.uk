// public/_redirects is applied by Cloudflare only, so the browser tests (a plain
// static server) can't see it. These checks catch a missing rule or a dead target.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const publicUrl = new URL('../public/', import.meta.url);
const rules = readFileSync(new URL('_redirects', publicUrl), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.split(' '));

test('the old Contact page redirects permanently, with or without .html or a trailing slash', () => {
  for (const from of ['/contact', '/contact/', '/contact.html']) {
    assert.deepEqual(rules.find(([source]) => source === from), [from, '/people', '301']);
  }
});

test('every redirect goes to a page that exists, from one that does not', () => {
  for (const [source, target] of rules) {
    assert.ok(existsSync(new URL(`.${target}.html`, publicUrl)), target);
    const pagePath = source.replace('.html', '').replace(/\/$/, '');
    assert.ok(!existsSync(new URL(`.${pagePath}.html`, publicUrl)), source);
  }
});
