// Which host is the real site, and what every other host's robots.txt says.
// Kept out of index.mjs because Cloudflare rejects a Worker entry module that
// exports anything other than its handler.
export const CANONICAL_HOSTNAME = 'www.stmartinchelsfield.org.uk';

// The same site is also reachable at the workers.dev preview and at
// smc.mediawright.uk. Only the real domain should be crawled, so every other
// host gets a disallow-all robots.txt. (wrangler.jsonc's run_worker_first
// sends just /robots.txt through this Worker; everything else is served
// straight from the static assets.)
export const DISALLOW_ALL_ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';
