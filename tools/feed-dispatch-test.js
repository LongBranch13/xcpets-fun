#!/usr/bin/env node
/* Feed pushes must wake every workflow that follows the feed (Dec 2 2026). No network.
 *   node tools/feed-dispatch-test.js
 * Why: a push made with GITHUB_TOKEN never starts another workflow. The GitHub backup feed (api-feed.yml) writes nearly every
 * api/boot.json now, so hatchbot.yml (push on api/boot.json) ran 4 times on Dec 1 2026 and the first Pantheon seat (block 978,357)
 * reached Telegram 5 hours late. Every workflow that starts on a push touching api/ must also be started by hand in api-feed.yml
 * (or by pages.yml for the site itself), and must accept workflow_dispatch so that start works. */
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', '.github', 'workflows');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

/* the `on:` block of a workflow, as text (top-level key `on:` up to the next top-level key) */
function onBlock(src) { const m = src.match(/^on:[^\n]*\n((?:[ \t]+[^\n]*\n|\s*\n)*)/m); return m ? m[0] : ''; }
/* the push trigger's paths, or null when it has no push trigger; [] = push with no paths filter (any file) */
function pushPaths(on) {
  const i = on.search(/^\s+push:/m); if (i < 0) return null;
  const rest = on.slice(i).split('\n').slice(1), ind = (on.slice(i).match(/^(\s+)push:/) || [, '  '])[1].length, body = [];
  for (const l of rest) { if (l.trim() && (l.match(/^\s*/)[0].length <= ind)) break; body.push(l); }
  const inline = on.slice(i).split('\n')[0]; const all = inline + '\n' + body.join('\n');
  if (/branches-ignore:\s*\[?\s*main/.test(all)) return null;               /* never runs for a push to main */
  if (/branches:\s*\[/.test(all) && !/branches:\s*\[[^\]]*\bmain\b/.test(all)) return null;
  const p = all.match(/(?<!-)paths:\s*\[([^\]]*)\]/); if (!p) return /paths-ignore:[^\n]*api\/\*\*/.test(all) ? null : [];
  return p[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}
const feedFile = f => /^api\//.test(f) || f === 'api/**';

const files = fs.readdirSync(DIR).filter(f => /\.ya?ml$/.test(f));
const feed = fs.readFileSync(path.join(DIR, 'api-feed.yml'), 'utf8');
const wake = (feed.match(/name: Wake the workflows that follow the feed[\s\S]*?for wf in ([^;]+);/) || [])[1] || '';
const woken = new Set(wake.trim().split(/\s+/).filter(Boolean));
ok('api-feed.yml has a wake step that starts the feed followers', woken.size > 0);
ok('the wake step runs only after a real push', /name: Wake the workflows that follow the feed\s*\n\s*if: steps\.commit\.outputs\.pushed == '1'/.test(feed));
ok('api-feed.yml may start other workflows (actions: write)', /permissions:[^\n]*actions:\s*write/.test(feed));
ok('the Pages deploy is still started by hand', /gh workflow run pages\.yml/.test(feed));

let followers = 0;
for (const f of files) {
  if (f === 'api-feed.yml') continue;
  const src = fs.readFileSync(path.join(DIR, f), 'utf8'), on = onBlock(src), pp = pushPaths(on);
  if (pp == null || !pp.some(feedFile)) continue;                           /* a feed push does not start it anyway */
  followers++;
  ok(f + ' follows the feed and is woken by api-feed.yml', woken.has(f));
  ok(f + ' accepts workflow_dispatch', /^\s+workflow_dispatch:/m.test(on));
}
ok('hatchbot.yml is one of the feed followers', followers >= 1 && woken.has('hatchbot.yml'));
woken.forEach(f => ok(f + ' (woken) exists', files.includes(f)));

/* the parser itself */
ok('parser: paths list', JSON.stringify(pushPaths("on:\n  push:\n    branches: [main]\n    paths: ['api/boot.json']\n")) === '["api/boot.json"]');
ok('parser: branches-ignore main = never', pushPaths("on:\n  push:\n    branches-ignore: [main]\n    paths: ['api/x']\n") === null);
ok('parser: paths-ignore api = not a follower', pushPaths("on:\n  push:\n    paths-ignore: ['api/**']\n") === null);

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall passed (' + followers + ' feed followers, all woken)');
