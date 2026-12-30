// Pins the response headers set in public/_headers: the CSP no longer allows
// Google Fonts, the opener policy is on, and static files get the cache
// lifetimes that suit them. (The Playwright static server does not apply
// _headers, so this reads the file directly.)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const headersText = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');

// Splits _headers into { rule: { 'header-name-lowercase': value } }.
function parseHeaderBlocks(text) {
  const blocks = {};
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) {
      current = line.trim();
      blocks[current] = {};
    } else if (current) {
      const separatorIndex = line.indexOf(':');
      blocks[current][line.slice(0, separatorIndex).trim().toLowerCase()] = line.slice(separatorIndex + 1).trim();
    }
  }
  return blocks;
}

const blocks = parseHeaderBlocks(headersText);
const sitewide = blocks['/*'];

describe('sitewide headers', () => {
  test('the CSP allows no third-party style or font hosts', () => {
    const csp = sitewide['content-security-policy'];
    assert.ok(csp, 'has a CSP');
    assert.doesNotMatch(csp, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
    assert.match(csp, /font-src 'self';/);
    assert.match(csp, /style-src 'self' 'unsafe-inline';/);
  });

  test('keeps the other protections', () => {
    assert.equal(sitewide['cross-origin-opener-policy'], 'same-origin');
    assert.equal(sitewide['x-content-type-options'], 'nosniff');
    assert.match(sitewide['strict-transport-security'], /max-age=31536000; includeSubDomains/);
    assert.match(sitewide['content-security-policy'], /frame-ancestors 'none'/);
  });
});

describe('cache lifetimes', () => {
  for (const rule of ['/css/*', '/js/*', '/fonts/*']) {
    test(`${rule} is cached for a year and marked immutable`, () => {
      assert.equal(blocks[rule]?.['cache-control'], 'public, max-age=31536000, immutable');
    });
  }

  test('/img/* is cached for a day only, because image URLs are not hashed', () => {
    assert.equal(blocks['/img/*']?.['cache-control'], 'public, max-age=86400');
  });

  test('the room hire forms, which carry personal contact details, are kept out of search engines', () => {
    assert.equal(blocks['/docs/*']?.['x-robots-tag'], 'noindex');
  });

  test('HTML pages are not given a long lifetime', () => {
    assert.equal(sitewide['cache-control'], undefined);
  });
});
