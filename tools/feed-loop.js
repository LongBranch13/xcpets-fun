#!/usr/bin/env node
/* The GitHub feed loop's "start the next run" step (api-feed.yml, Dec 9 2026).
 *   node tools/feed-loop.js            (in the workflow: GH_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID set)
 *
 * Why: the burn feed sat 21+ blocks behind for ~5 hours (Dec 8 21:56 UTC to Dec 9 03:00). The loop's rule was "start the next run
 * unless ANY other api-feed run is waiting". At 21:56 GitHub's backstop cron started a run while the loop's own run was going.
 * The loop run saw it waiting and stepped aside, but the cron run was not allowed to start a next run (the step only ran for
 * workflow_dispatch), so both ended and nothing started another. GitHub's cron then did not fire again for 5 hours.
 *
 * The rule now, for every run however it was started: the NEWEST unfinished run carries the loop. A run steps aside only for a
 * run newer than itself (that one reaches this same step later); the newest starts the next one and then checks that the start
 * really took (Dec 7 2026: a started run died at startup with zero jobs and ended the chain), starting again if not.
 * Two chains at once are harmless (the next round the older steps aside); no chain at all is the outage, so every doubt starts one. */
'use strict';
const { execFileSync } = require('child_process');

const DEAD = new Set(['startup_failure', 'cancelled', 'skipped']);

/* should run `me` start the next run? runs = [{ id, status, conclusion }] of api-feed.yml */
function decide(me, runs) {
  const newer = (runs || []).filter(r => +r.id > +me && r.status !== 'completed');
  return newer.length ? { start: false, why: 'run ' + newer[0].id + ' is newer and still going: it carries the loop on' } : { start: true };
}

/* after starting: did a newer run appear that is alive (or finished normally)? null = not visible yet */
function took(me, runs) {
  const newer = (runs || []).filter(r => +r.id > +me);
  if (!newer.length) return null;
  return newer.some(r => r.status !== 'completed' || !DEAD.has(r.conclusion));
}

function gh(args) { return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }); }
function listRuns(repo) {
  const j = JSON.parse(gh(['api', 'repos/' + repo + '/actions/workflows/api-feed.yml/runs?per_page=20']));
  return (j.workflow_runs || []).map(r => ({ id: r.id, status: r.status, conclusion: r.conclusion }));
}
function startRun(repo) { gh(['api', '-X', 'POST', 'repos/' + repo + '/actions/workflows/api-feed.yml/dispatches', '-f', 'ref=main']); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main(io) {
  const repo = io.repo, me = +io.me, log = io.log || console.log;
  let runs = [];
  try { runs = await io.list(repo); } catch (e) { log('could not list api-feed runs (' + e.message.split('\n')[0] + '): starting the next run anyway'); }
  const d = decide(me, runs);
  if (!d.start) { log('Another api-feed ' + d.why + '.'); return 'defer'; }
  for (let tryNo = 1; tryNo <= 3; tryNo++) {
    try { await io.start(repo); log('Started the next feed check' + (tryNo > 1 ? ' (try ' + tryNo + ')' : '') + '.'); }
    catch (e) { log('::warning::starting the next feed check failed: ' + e.message.split('\n')[0]); await io.sleep(20000); continue; }
    for (let look = 0; look < 6; look++) {
      await io.sleep(15000);
      let t = null; try { t = took(me, await io.list(repo)); } catch (e) { t = null; }
      if (t === true) { log('The next feed check is running.'); return 'started'; }
      if (t === false) { log('::warning::the next feed check died at startup: starting it again.'); break; }
    }
  }
  log('::warning::could not confirm the next feed check started; the backstop cron and world watch restart the loop.');
  return 'unsure';
}

if (require.main === module) {
  main({ repo: process.env.GITHUB_REPOSITORY, me: process.env.GITHUB_RUN_ID, list: listRuns, start: startRun, sleep })
    .then(() => process.exit(0), e => { console.log('feed-loop error: ' + e.message); process.exit(1); });
}
module.exports = { decide, took, main };
