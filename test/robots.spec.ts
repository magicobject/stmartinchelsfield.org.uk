import { test, expect } from './support/fixtures';

// robots.txt is served as plain text with no charset, so any non-ASCII character in its
// comments (an em dash) shows as garbage in a browser. It must stay ASCII-only.
test('robots.txt allows crawling, names the sitemap and is plain ASCII', async ({ request }) => {
  const body = await (await request.get('/robots.txt')).text();
  expect(body).toMatch(/User-agent: \*\s*\nAllow: \//);
  expect(body).not.toMatch(/^Disallow:/m);
  expect(body).toContain('Sitemap: https://www.stmartinchelsfield.org.uk/sitemap.xml');
  expect(body).not.toMatch(/[^\x00-\x7F]/);
});
