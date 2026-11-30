import { test, expect } from './support/fixtures';
import { ALL_PAGES } from './support/pages';

// The maintainers' "generated file" warnings live in the templates and build script,
// not in what visitors download: they name internal files and scripts. (The help pages
// may describe the build as ordinary visible content; only comments are checked.)
const GENERATOR_WORDS = /AUTO-GENERATED|DO NOT EDIT|build\.mjs/i;

test.describe('No internal build comments are published', () => {
  test('no HTML comment on any page, and nothing in the calendar script, mentions the generator', async ({ request }) => {
    for (const sitePage of ALL_PAGES) {
      const source = await (await request.get(sitePage.path)).text();
      const comments = source.match(/<!--[\s\S]*?-->/g) ?? [];
      for (const comment of comments) {
        expect(comment, `${sitePage.path} should not publish build comments`).not.toMatch(GENERATOR_WORDS);
      }
    }
    const calendarScript = await (await request.get('/js/calendar-events.js')).text();
    expect(calendarScript).not.toMatch(GENERATOR_WORDS);
    expect(calendarScript).toContain('window.CALENDAR_EVENTS');
  });
});
