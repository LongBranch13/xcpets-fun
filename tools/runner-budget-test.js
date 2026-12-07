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
const PER_WF = 3, PER_PR = 11, SCHED = 3; /* PER_PR 8 -> 10 (Dec 2 2026): tests runs in 3 parts (~35 min) instead of 1 machine for ~90 min: the same machine-minutes, held a third as long. 10 -> 11 (Dec 7 2026): the type check (types.yml), one ~1-minute job with no matrix */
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
/* CI lanes (Dec 3 2026). The per-PR caps above did not stop the queue: on Dec 2-3 ~10 PR threads were busy at once, every one started its
 * checks, and the site deploy waited 53 min, HatchBot 63 min and the feed 50 min behind them (GitHub has no priority). Now every heavy
 * check job (a matrix, or 40+ minutes) in a workflow that starts by itself waits for one of 25 shared lanes (job concurrency group
 * slot-N, queue: max), so checks never hold more than 25 of the 40 machines (GitHub Pro), whatever the number of PRs. The urgent workflows
 * never wait for a lane. */
/* lane numbers in a group expression, minus the PR-number parity test (endsWith(format('{0}', ...), '1')) */
const laneNums = g => g.replace(/endsWith\(format\([^)]*\),\s*'\d'\)/g, '');
const URGENT = ['pages.yml', 'api-feed.yml', 'hatchbot.yml', 'hatchbot-worker.yml', 'world-copy.yml', 'worldwatch.yml', 'server-repair.yml', 'server-restart.yml', 'server-rescale.yml'];
/* the groups are named slot-N (Dec 3 2026, second rename): PR 469 renumbered the lanes but kept the lane-N names, so the new tests lanes 7-12
 * inherited the old lane-7..12 queues (~20 playtest runs in the old lane-10 alone) and new PR tests waited hours. A renumbering renames. */
const LANES = 25, lanesUsed = new Set(); /* 25 (Dec 3 2026, GitHub Pro = 40 machines at once, was 20 / 12 lanes): 12 for tests (four PRs at once),
 * 13 for the rest; ~15 machines stay free for the deploy, the feed, HatchBot and the short world jobs */
const auto = s => /\n  (push|pull_request|schedule|workflow_run):/.test(s.slice(0, s.search(/^jobs:/m)));
const jobsOf = s => { const at = s.search(/^jobs:/m); return (at >= 0 ? s.slice(at) : '').split(/\n  (?=[A-Za-z_-]+:\s*\n)/).slice(1); };
wfs.forEach(({ f, s }) => {
  const urgent = URGENT.includes(f);
  if (urgent) { ok(f + ': urgent work never waits for a CI lane', !/group:\s*["'](lane|slot)-/.test(s)); return; }
  if (!auto(s)) return;
  jobsOf(s).forEach(j => {
    const name = /^([A-Za-z_-]+):/.exec(j)[1], to = /timeout-minutes:\s*(\d+)/.exec(j), heavy = /matrix:/.test(j) || (to && +to[1] >= 40);
    const lane = /\n    concurrency:\s*\{\s*group:\s*(?:"slot-([^"]*)"|'slot-([^']*)'),\s*queue:\s*max\s*\}/.exec(j);
    if (lane) (laneNums(lane[1] || lane[2]).match(/\d+/g) || []).forEach(n => lanesUsed.add(+n));
    if (heavy) ok(f + ' job ' + name + ': a heavy check waits for a shared CI lane (slot-N, queue: max)', !!lane);
  });
  /* a PR check that cancels per PR must also hear 'closed', or a merged PR's run keeps its machines for up to an hour */
  const pr = /\n  pull_request:([\s\S]*?)\n  [a-z_]+:/.exec(s.slice(0, s.search(/^jobs:/m)) + '\n  end:');
  if (pr && /cancel-in-progress:\s*true/.test(s)) ok(f + ': a merged or closed PR cancels its running check', /types:\s*\[[^\]]*closed/.test(pr[1]) && /github\.event\.action != 'closed'/.test(s));
  /* Dec 6 2026: on a MERGED pull request's 'closed' event github.ref is the base branch (refs/heads/main), not refs/pull/N/merge. With a
   * group of '<name>-${{ github.ref }}' every merge's closed run joined main's group with cancel-in-progress and cancelled main's playtest
   * and wallet-ladder runs (none finished from Dec 5 11:41 to Dec 6 22:00). A PR check groups by the PR number first. */
  if (pr && /types:\s*\[[^\]]*closed/.test(pr[1])) { const g = /\nconcurrency:[\s\S]*?group:\s*([^\n,}]+)/.exec(s);
    ok(f + ': a closed PR run never joins main\'s concurrency group (group by github.event.pull_request.number first)',
      !!g && (!/github\.ref\b/.test(g[1]) || /github\.event\.pull_request\.number\s*\|\|/.test(g[1]))); }
});
/* Dec 3 2026: right after the lanes merged, every branch that merged main had touched cemprobe.yml, loadprobe.yml and sitetour.yml,
 * whose push triggers listed their own file: 28 probe runs (loadprobe up to 2 h each) sat in lanes 1-3 and PR 445's tests did not
 * start for 3+ hours. A push trigger runs on main only (a branch merging main must start nothing extra); the tests' lanes are theirs. */
const PUSH_OK = { 'world-copy.yml': 'its branch runs end in seconds since PR 455 (no world built unless the copy code changed)' };
wfs.forEach(({ f, s }) => { const head = s.slice(0, s.search(/^jobs:/m)), m = /\n  push:([\s\S]*?)(?=\n  [a-z_]+:|\n[a-z]|$)/.exec(head);
  if (m && !PUSH_OK[f]) ok(f + ': a push trigger runs on main only', /branches:\s*\[\s*main\s*\]/.test(m[1])); });
const TEST_LANES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
wfs.forEach(({ f, s }) => { if (f === 'tests.yml') return; const used = [];
  s.replace(/group:\s*(?:"slot-([^"]*)"|'slot-([^']*)')/g, (a, x, y) => { (laneNums(x || y).match(/\d+/g) || []).forEach(n => used.push(+n)); });
  if (used.length) ok(f + ': stays off the tests lanes 1-12 (uses ' + [...new Set(used)].join(',') + ')', !used.some(n => TEST_LANES.includes(n))); });
ok('heavy checks share at most ' + LANES + ' lanes, numbered 1..' + LANES + ' (now ' + [...lanesUsed].sort((a, b) => a - b).join(',') + ')', lanesUsed.size > 0 && [...lanesUsed].every(n => n >= 1 && n <= LANES));
ok('one PR that touches the pages starts at most ' + PER_PR + ' jobs at once (now ' + pr + ')', pr <= PER_PR);
ok('a rules-only check is not counted against page PRs', !onPagePR("on:\n  pull_request:\n    paths: ['js/v2-rules.js']\n  schedule:\n") && onPagePR("on:\n  pull_request:\n    paths: ['**.html', 'js/**']\n") && onPagePR("on:\n  pull_request:\n  push:\n"));
ok('width() reads a plain matrix: 4 sizes = 4', width('jobs:\n  a:\n    strategy:\n      matrix: { size: [phone, tablet, laptop, desktop] }\n    steps:\n') === 4);
ok('width() reads include rows and max-parallel', width('jobs:\n  a:\n    strategy:\n      matrix:\n        include:\n          - { n: 1 }\n          - { n: 2 }\n    steps:\n') === 2 &&
  width('jobs:\n  a:\n    strategy:\n      max-parallel: 2\n      matrix: { x: [1, 2, 3] }\n') === 2);
if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall passed');
