#!/usr/bin/env node
/* The GitHub feed loop never ends by itself (Dec 9 2026). No network.
 *   node tools/feed-loop-test.js
 * Why: Dec 8 2026 21:56 UTC the backstop cron started an api-feed run while the loop's run was going. The loop run stepped aside
 * for it ("another run is waiting"), but cron runs never started a next run, so the chain ended and the burn feed fell 21+ blocks
 * behind for ~5 hours. Runs the real decide / took / main from tools/feed-loop.js with stubbed GitHub calls, and checks that the
 * workflow runs the helper for every kind of start. */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./feed-loop.js');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
const R = (id, status, conclusion) => ({ id, status, conclusion: conclusion || null });

(async () => {
  /* the Dec 8 case: loop run 100 (dispatch) sees cron run 101 waiting -> steps aside; 101 must carry the loop */
  ok('an older run steps aside for a newer waiting run', L.decide(100, [R(101, 'queued'), R(100, 'in_progress')]).start === false);
  ok('the newest run starts the next one even when an older run is still going', L.decide(101, [R(101, 'in_progress'), R(100, 'in_progress')]).start === true);
  ok('finished newer runs do not make a run step aside', L.decide(100, [R(101, 'completed', 'success'), R(100, 'in_progress')]).start === true);
  ok('no list (API error) still starts', L.decide(100, []).start === true);

  ok('a started run that is going counts', L.took(100, [R(102, 'queued')]) === true);
  ok('a started run that died at startup does not count', L.took(100, [R(102, 'completed', 'startup_failure')]) === false);
  ok('nothing newer yet = not known', L.took(100, [R(100, 'in_progress')]) === null);

  /* main: start, see it die at startup (Dec 7 2026), start again, see it going */
  let starts = 0, lists = 0;
  const io = { repo: 'o/r', me: 100, log: () => {}, sleep: async () => {},
    start: async () => { starts++; },
    list: async () => { lists++; if (starts === 0) return [R(100, 'in_progress')]; if (starts === 1) return [R(102, 'completed', 'startup_failure'), R(100, 'in_progress')]; return [R(103, 'queued'), R(102, 'completed', 'startup_failure')]; } };
  ok('a start that dies at startup is started again', await L.main(io) === 'started' && starts === 2);

  let s2 = 0; const io2 = Object.assign({}, io, { start: async () => { s2++; }, list: async () => [R(105, 'queued'), R(100, 'in_progress')] });
  ok('main steps aside (starts nothing) when a newer run is waiting', await L.main(io2) === 'defer' && s2 === 0);

  let s3 = 0; const io3 = Object.assign({}, io, { start: async () => { s3++; }, list: async () => { throw new Error('502'); } });
  ok('a failing list still starts the next run', (await L.main(io3)) === 'unsure' && s3 >= 1);

  /* the workflow: the loop step runs for every start (cron included) and uses the helper */
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'api-feed.yml'), 'utf8');
  const step = (wf.match(/- name: Keep the backup going[\s\S]*?(?=\n      - |\s*$)/) || [''])[0];
  ok('the loop step exists', !!step);
  ok('the loop step runs for every kind of start (not only workflow_dispatch)', /\n\s+if: always\(\)\s*\n/.test(step) && !/event_name/.test(step.replace(/^\s*#.*$/gm, '')));
  ok('the loop step uses tools/feed-loop.js', /node tools\/feed-loop\.js/.test(step));
  ok('the loop step falls back to a plain start', /gh workflow run api-feed\.yml/.test(step));
  ok('the watch-only checkout brings tools/feed-loop.js', /sparse-checkout:[^\n]*tools\/feed-loop\.js/.test(wf));
  ok('the build has its own time limit so the loop step still runs', /timeout-minutes: \d+[^\n]*\n\s+run: node tools\/api-feed\.js/.test(wf));
  ok('the backstop cron is still there', /schedule:\s*\n\s*- cron:/.test(wf));

  if (fails.length) { console.log(fails.length + ' failed'); process.exit(1); }
  console.log('feed-loop ok');
})();
