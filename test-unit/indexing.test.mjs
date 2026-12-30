// Pins what keeps the right pages out of search engines now the site is live
// (30 Nov 2026): the Cloudflare _headers file and the Worker's robots.txt.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/worker/index.mjs';
import { CANONICAL_HOSTNAME, DISALLOW_ALL_ROBOTS_TXT } from '../src/worker/crawl-policy.mjs';

const headersText = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const NOINDEX_RULES = ['/updates*', '/404*', '/help*'];
const FORMS_RULE = '/docs/*'; // the room hire PDFs: noindex, pinned in headers.test.mjs

// Splits _headers into { rule: [header lines] } blocks.
function parseHeaderBlocks(text) {
  const blocks = {};
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) {
      current = line.trim();
      blocks[current] = [];
    } else if (current) {
      blocks[current].push(line.trim());
    }
  }
  return blocks;
}

describe('_headers', () => {
  const blocks = parseHeaderBlocks(headersText);

  test('the sitewide block does not send X-Robots-Tag', () => {
    assert.ok(blocks['/*'], 'has a /* block');
    assert.ok(!blocks['/*'].some((line) => /^x-robots-tag/i.test(line)));
  });

  test('the changelog, 404 page and help guide are noindex, nofollow, at both their URL forms', () => {
    for (const rule of NOINDEX_RULES) {
      assert.ok(blocks[rule]?.includes('X-Robots-Tag: noindex, nofollow'), `${rule} sends noindex`);
    }
  });

  test('no other path rule sends X-Robots-Tag', () => {
    for (const [rule, lines] of Object.entries(blocks)) {
      if (NOINDEX_RULES.includes(rule) || rule === FORMS_RULE) continue;
      assert.ok(!lines.some((line) => /^x-robots-tag/i.test(line)), `${rule} must not send X-Robots-Tag`);
    }
  });
});

describe('worker robots.txt', () => {
  const env = { ASSETS: { fetch: async () => new Response('Allow: /\nSitemap: x', { status: 200 }) } };

  test('the real domain gets the static robots.txt', async () => {
    const response = await worker.fetch(new Request(`https://${CANONICAL_HOSTNAME}/robots.txt`), env);
    assert.match(await response.text(), /Allow: \//);
  });

  for (const host of ['stmartinchelsfield-org-uk.magicobject.workers.dev', 'smc.mediawright.uk', 'localhost:8787']) {
    test(`${host} is told not to crawl`, async () => {
      const response = await worker.fetch(new Request(`https://${host}/robots.txt`), env);
      assert.equal(await response.text(), DISALLOW_ALL_ROBOTS_TXT);
      assert.match(response.headers.get('content-type'), /^text\/plain/);
    });
  }

  test('other paths on other hosts still come from the static assets', async () => {
    const response = await worker.fetch(new Request('https://smc.mediawright.uk/about'), env);
    assert.equal(await response.text(), 'Allow: /\nSitemap: x');
  });
});
