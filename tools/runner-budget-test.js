#!/usr/bin/env node
/* Runner budget (Dec 2 2026). GitHub runs at most ~20 jobs at once for the whole repo, and HatchBot's posts and the site's deploy
 * wait in the same line as every check. The approved FIRST GOD post sat queued for 30+ minutes behind ~20 check jobs: one web PR
 * started 14 machines at once (wallet ladder 5, layout check 4, playtest 4, tests 1) and the site tour 8. With a few PR threads busy,
 * nothing else got a machine. Each matrix check now runs at most a few jobs at a time (max-parallel): slower checks, never a
 * silent game.
 *   node tools/runner-budget-test.js
 * Fails when a PR-triggered workflow can run more than PER_WF jobs at once, when one web PR can start more than PER_PR in total, or when a
 * scheduled/push matrix can take more than SCHED. Lines are read from the workflow files (no YAML library needed: the matrices here
 * are small and written the same way). */
'use strict';
const fs = require('fs'), path = require('path'), DIR = path.join(__dirname, '..', '.github', 'workflows');
const PER_WF = 3, PER_PR = 10, SCHED = 3; /* PER_PR 8 -> 10 (Dec 2 2026): tests runs in 3 parts (~35 min) instead of 1 machine for ~90 min: the same machine-minutes, held a third as long */
const fails = []; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails.push(n); };
/* jobs a workflow can run at once: per job, max-parallel if set, else the matrix size (combinations + include rows), else 1 */
function width(s) {
  const at = s.search(/^jobs:/m), js = at >= 0 ? s.slice(at) : s, jobs = js.split(/\n  (?=[A-Za-z_-]+:\s*\n)/).slice(1); let total = 0;
  if (!jobs.length) return 1;
  /* jobs that run one after another (needs:) never overlap: count the widest, not the sum */
  let widest = 0;
  jobs.forEach(j => { const before = total; one(j); widest = Math.max(widest, total - before); });
  return /needs:/.test(js) ? widest : total;
  function one(j) { const mp = /max-parallel:\s*(\d+)/.exec(j); if (mp) { total += +mp[1]; return; }
    const m = /matrix:([\s\S]*?)(?:\n    \S|\n    steps:|$)/.exec(j); if (!m) { total += 1; return; }
    const body = m[1]; let combos = 1, any = false;
    body.replace(/(\w+):\s*\[([^\]]*)\]/g, (a, k, v) => { if (k === 'include' || k === 'exclude') return; any = true; combos *= v.split(',').filter(x => x.trim()).length; });
    const inc = (body.match(/^\s*- \{/gm) || []).length;
    total += (any ? combos : 0) + inc || 1; }
}
const wfs = fs.readdirSync(DIR).filter(f => /\.ya?ml$/.test(f)).map(f => ({ f, s: fs.readFileSync(path.join(DIR, f), 'utf8') }));
let pr = 0;
/* does a PR that changes a page (an .html file) start this workflow? (rules-only checks such as rules-rollover list their own paths) */
function onPagePR(s) { const m = /\n  pull_request:([\s\S]*?)\n  [a-z_]+:/.exec(s + '\n  end:'); if (!m) return false;
  const pm = /paths:\s*\[([\s\S]*?)\]/.exec(m[1]); if (!pm) return true; return /\*\*\.html|'\*\.html'|'js\/\*\*'/.test(pm[1]); }
wfs.forEach(({ f, s }) => { const w = width(s), onPR = /\n\s+pull_request:/.test(s), page = onPR && onPagePR(s), heavy = /matrix:/.test(s);
  if (!heavy) { if (page) pr += 1; return; }
  if (onPR) { if (page) pr += w; ok(f + ': a PR runs at most ' + PER_WF + ' of its jobs at once (now ' + w + ')', w <= PER_WF); }
  else ok(f + ': at most ' + SCHED + ' jobs at once (now ' + w + ')', w <= SCHED); });
ok('one PR that touches the pages starts at most ' + PER_PR + ' jobs at once (now ' + pr + ')', pr <= PER_PR);
ok('a rules-only check is not counted against page PRs', !onPagePR("on:\n  pull_request:\n    paths: ['js/v2-rules.js']\n  schedule:\n") && onPagePR("on:\n  pull_request:\n    paths: ['**.html', 'js/**']\n") && onPagePR("on:\n  pull_request:\n  push:\n"));
ok('width() reads a plain matrix: 4 sizes = 4', width('jobs:\n  a:\n    strategy:\n      matrix: { size: [phone, tablet, laptop, desktop] }\n    steps:\n') === 4);
ok('width() reads include rows and max-parallel', width('jobs:\n  a:\n    strategy:\n      matrix:\n        include:\n          - { n: 1 }\n          - { n: 2 }\n    steps:\n') === 2 &&
  width('jobs:\n  a:\n    strategy:\n      max-parallel: 2\n      matrix: { x: [1, 2, 3] }\n') === 2);
if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall passed');
