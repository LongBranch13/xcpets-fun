#!/usr/bin/env node
/* HatchBot watchdog (Dec 2 2026, Jake: "I can't believe hatchbot keeps breaking after all the checks and work we've done").
 * Every quiet spell had the same shape: HatchBot itself was fine, but GitHub did not START it (cron throttled Nov 22, feed pushes made
 * with GITHUB_TOKEN start nothing Dec 1: the first Pantheon seat posted 5 hours late), and nothing checked that it ran.
 * This runs at the end of every api-feed run (the backup feed loop, every ~5 min, which keeps itself going with workflow_dispatch and so
 * does not depend on GitHub's cron). It compares HatchBot's memory (branch hatchbot-state, state.json { tip, at }, read with the GitHub API) with the feed's block
 * and starts the hatchbot workflow when HatchBot is behind and nothing is running or queued. The Cloudflare bot's server watch
 * (hatchbot/serverwatch.js, code 'hatchbot') alerts if it stays behind anyway.
 *   node tools/hatchbot-watchdog.js            (reads the GitHub API; starts hatchbot.yml when due)
 *   node tools/hatchbot-watchdog.js --dry      (says what it would do)
 * Pure decision: due(o). Test: node tools/hatchbot-watchdog-test.js */
'use strict';
const { execFileSync } = require('child_process');
const BEHIND = 2, RETRY_MIN = 20;
/** due({ hbTip, feedTip, busy, lastRunMs, now }): should HatchBot be started? { wake, why } */
function due(o) {
  const behind = (o.feedTip || 0) - (o.hbTip || 0);
  if (!o.feedTip) return { wake: false, why: 'no feed block' };
  if (o.hbTip == null) return { wake: !o.busy, why: 'HatchBot has no memory yet' };
  if (behind < BEHIND) return { wake: false, why: 'HatchBot is at block ' + o.hbTip + ' (feed ' + o.feedTip + ')' };
  if (o.busy) return { wake: false, why: 'HatchBot is behind by ' + behind + ' but a run is already queued or running' };
  if (o.lastRunMs && o.now - o.lastRunMs < RETRY_MIN * 60e3) return { wake: false, why: 'HatchBot is behind by ' + behind + ' but it last started ' + Math.round((o.now - o.lastRunMs) / 60e3) + ' min ago' };
  return { wake: true, why: 'HatchBot is ' + behind + ' blocks behind the feed (' + o.hbTip + ' vs ' + o.feedTip + ')' };
}
function sh(cmd, args) { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
function main() {
  const dry = process.argv.includes('--dry'), repo = process.env.GITHUB_REPOSITORY || 'LongBranch13/xcpets-fun';
  /* read through the GitHub API (no checkout needed: a watch-only api-feed run has none) */
  const file = (p, ref) => JSON.parse(Buffer.from(JSON.parse(sh('gh', ['api', 'repos/' + repo + '/contents/' + p + '?ref=' + ref])).content, 'base64').toString('utf8'));
  let hb = null, feedTip = 0;
  try { hb = file('state.json', 'hatchbot-state'); } catch (e) { console.log('::warning::HatchBot watchdog could not read HatchBot memory (' + String(e.message || e).split('\n')[0] + ')'); }
  /* Dec 2 2026: the feed lives on the `feed` branch (tools/feed-pull.js); main's copy only until the server stops pushing there. The newer wins. */
  ['feed', 'main'].forEach(ref => { try { feedTip = Math.max(feedTip, Number(file('api/meta.json', ref).blockHeight) || 0); } catch (e) { console.log('::warning::HatchBot watchdog could not read the feed block on ' + ref); } });
  let runs = [];
  try { runs = JSON.parse(sh('gh', ['api', 'repos/' + repo + '/actions/workflows/hatchbot.yml/runs?per_page=10'])).workflow_runs || []; } catch (e) { console.log('::warning::HatchBot watchdog could not list HatchBot runs, so it could not check HatchBot: ' + (e.message || e).split('\n')[0]); return; }
  const busy = runs.some(r => r.status !== 'completed'), last = runs.map(r => Date.parse(r.created_at)).filter(Boolean).sort((a, b) => b - a)[0] || 0;
  if (!feedTip) console.log('::warning::HatchBot watchdog: no feed block could be read on feed or main, so it could not check whether HatchBot is behind (Dec 3 2026 truth audit: this used to pass silently).');
  const d = due({ hbTip: hb ? hb.tip : null, feedTip, busy, lastRunMs: last, now: Date.now() });
  console.log('HatchBot watchdog: ' + d.why + (d.wake ? ': starting it' : ''));
  if (d.wake && !dry) { sh('gh', ['workflow', 'run', 'hatchbot.yml', '-R', repo, '--ref', 'main']); console.log('::notice::HatchBot watchdog started a HatchBot run: ' + d.why); }
}
module.exports = { due, BEHIND, RETRY_MIN };
if (require.main === module) { try { main(); } catch (e) { console.log('::warning::HatchBot watchdog failed: ' + (e && e.message)); } }
