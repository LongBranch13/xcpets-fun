#!/usr/bin/env node
/* Puts the newest game feed into this checkout (Dec 2 2026, fix 2 of the back-end audit).
 * The feed (api/boot.json, meta.json, pets.json, recent-events.json, ties.json, token-meta-state.json and the pet token files t/) used to
 * be committed to main every ~20 minutes: 5,300 commits, a 1.9 GB repository, and a full site deploy each time. It now lives on the
 * branch `feed` as ONE commit that is replaced each run (no history). Workflows and local checkouts call this to get it:
 *   node tools/feed-pull.js            overlay feed's api/ and t/ files when the feed is newer than this checkout's copy
 *   node tools/feed-pull.js --check    only say which copy is newer
 * Only files are written (nothing staged or committed). A missing branch or a failed fetch leaves the checkout as it is. */
'use strict';
const cp = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), BRANCH = process.env.XCPETS_FEED_BRANCH || 'feed';
const FEED_FILES = ['api/boot.json', 'api/meta.json', 'api/pets.json', 'api/recent-events.json', 'api/ties.json', 'api/token-meta-state.json'];
const git = (args, opt) => cp.execFileSync('git', args, Object.assign({ cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 30 }, opt || {}));
const heightOf = text => { try { return +(JSON.parse(text).blockHeight) || 0; } catch (e) { return 0; } };
function main() {
  let here = 0; try { here = heightOf(fs.readFileSync(path.join(ROOT, 'api/meta.json'), 'utf8')); } catch (e) { }
  try { git(['fetch', '-q', '--depth=1', 'origin', '+refs/heads/' + BRANCH + ':refs/remotes/origin/' + BRANCH]); }
  catch (e) { console.log('feed-pull: no ' + BRANCH + ' branch to read (' + String(e.stderr || e.message).trim().split('\n')[0] + '); keeping this checkout\'s feed (block ' + here + ')'); return 0; }
  const ref = 'origin/' + BRANCH;
  let there = 0; try { there = heightOf(String(git(['show', ref + ':api/meta.json']))); } catch (e) { }
  if (!(there > here)) { console.log('feed-pull: this checkout\'s feed (block ' + here + ') is as new as ' + BRANCH + ' (block ' + there + ')'); return 0; }
  if (process.argv.includes('--check')) { console.log('feed-pull: ' + BRANCH + ' is newer (block ' + there + ' vs ' + here + ')'); return 0; }
  /* write the files only: `git archive` of the feed commit's api/ and t/ trees, unpacked over the checkout */
  const tar = git(['archive', '--format=tar', ref, '--', 'api', 't']);
  cp.execFileSync('tar', ['-x', '-C', ROOT], { input: tar, maxBuffer: 1 << 30 });
  for (const f of FEED_FILES) if (fs.existsSync(path.join(ROOT, f))) JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  console.log('feed-pull: feed block ' + here + ' -> ' + there + ' from ' + BRANCH);
  return 0;
}
module.exports = { FEED_FILES, BRANCH };
if (require.main === module) process.exit(main());
