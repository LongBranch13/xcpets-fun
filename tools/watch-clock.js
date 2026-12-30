#!/usr/bin/env node
/* Watch clock (Dec 3 2026, alerts audit; Jake: "catch problems before players do").
 * GitHub's cron is best effort, and for this repo it barely fires: from Nov 30 to Dec 3 2026 the 15-minute world watch ran on its
 * timer 4 times (about 288 were due), the 6-hourly site tour and fast check 3 times each, the daily main tests twice. Every
 * "checks every 15 minutes" promise was really "checks after a deploy". The api-feed loop (every ~5 min, keeps itself going with
 * workflow_dispatch) is the one clock on GitHub that really ticks, so each api-feed run calls this: any watch workflow whose last run on
 * main (timer, deploy follow-up or by hand, it doesn't matter which) is older than its period, with nothing queued or running, is
 * started by hand. The Cloudflare server watch (hatchbot/serverwatch.js) alerts if the api-feed loop itself stops (the feed falls behind).
 *   node tools/watch-clock.js          (reads the GitHub API; starts what is overdue)
 *   node tools/watch-clock.js --dry    (says what it would do)
 * Pure decision: due(). Test: node tools/watch-clock-test.js */
'use strict';
const { execFileSync } = require('child_process');
/* workflow file -> minutes between runs. Heavy ones keep their shared ci-lane job groups (PR 459), so a start here waits its turn
 * behind PR checks and never holds up the deploy, the feed or HatchBot. */
const CLOCK = [
  { wf: 'worldwatch.yml', every: 15, why: 'is the fast load working, is the server following the chain, did the newest change reach the site' },
  { wf: 'sitetour.yml', every: 6 * 60, why: 'every page and button as 7 kinds of player' },
  { wf: 'fastcheck.yml', every: 6 * 60, why: 'fast pages vs a full replay for real wallets' },
  { wf: 'tests.yml', every: 24 * 60, why: 'main\'s tests against the live chain (main-red issue)' },
  { wf: 'pr-watch.yml', every: 6 * 60, why: 'open PRs sitting unmerged 2+ days (stale-prs issue, tools/pr-watch.js)' },
];
const SLACK = 0.25; /* a run counts as on time up to 25% past its period, so a timer that does fire is not doubled */
/** due(runs, period minutes, now): runs = [{ created_at, status }] newest first, on main. { start, why } */
function due(runs, every, now) {
  runs = runs || [];
  if (runs.some(r => r.status && r.status !== 'completed')) return { start: false, why: 'a run is queued or running' };
  const last = runs.map(r => Date.parse(r.created_at)).filter(Boolean).sort((a, b) => b - a)[0] || 0;
  if (!last) return { start: true, why: 'it has never run' };
  const age = (now - last) / 60e3;
  if (age < every * (1 + SLACK)) return { start: false, why: 'last ran ' + Math.round(age) + ' min ago' };
  return { start: true, why: 'last ran ' + (age < 120 ? Math.round(age) + ' min' : (Math.round(age / 6) / 10) + ' h') + ' ago (due every ' + (every < 120 ? every + ' min' : every / 60 + ' h') + ')' };
}
function sh(cmd, args) { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
function main() {
  const dry = process.argv.includes('--dry'), repo = process.env.GITHUB_REPOSITORY || 'LongBranch13/xcpets-fun', now = Date.now();
  for (const c of CLOCK) {
    let runs;
    try { runs = JSON.parse(sh('gh', ['api', 'repos/' + repo + '/actions/workflows/' + c.wf + '/runs?branch=main&per_page=10'])).workflow_runs || []; }
    catch (e) { console.log('::warning::watch clock could not list ' + c.wf + ' runs: ' + String(e.message || e).split('\n')[0]); continue; }
    const d = due(runs, c.every, now);
    console.log('watch clock: ' + c.wf + ': ' + d.why + (d.start ? ': starting it' : ''));
    if (d.start && !dry) {
      try { sh('gh', ['workflow', 'run', c.wf, '-R', repo, '--ref', 'main']); console.log('::notice::Watch clock started ' + c.wf + ' (' + c.why + '): ' + d.why); }
      catch (e) { console.log('::warning::watch clock could not start ' + c.wf + ': ' + String(e.message || e).split('\n')[0]); }
    }
  }
}
module.exports = { due, CLOCK, SLACK };
if (require.main === module) { try { main(); } catch (e) { console.log('::warning::watch clock failed: ' + (e && e.message)); } }
