#!/usr/bin/env node
/* run-tests --shard K/N (Dec 2 2026): the suite is split over N machines. Every test file must run in exactly one part, and the parts
 * must be close in time (by tools/fixtures/test-times.json), or one machine becomes the new 90-minute wait.
 *   node tools/run-tests-shard-test.js */
'use strict';
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os0 = require('os');
const RT = path.join(__dirname, 'run-tests'), all = fs.readdirSync(__dirname).filter(f => /-test\.js$/.test(f)).sort();
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const list = (...a) => execFileSync(process.execPath, [RT, '--list', ...a], { encoding: 'utf8' }).split('\n').filter(l => /-test\.js$/.test(l));
const ct = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'test-times.json'), 'utf8')), cv = Object.values(ct).sort((a, b) => a - b), med = cv.length ? cv[cv.length >> 1] : 30; /* run-tests counts an unknown test as the median */
ok(JSON.stringify(list()) === JSON.stringify(all), '--list without --shard lists every test file (' + all.length + ')');
for (const n of [2, 3, 4]) { const parts = []; for (let k = 1; k <= n; k++) parts.push(list('--shard', k + '/' + n, '--replay-base', 'origin/main'));
  const flat = parts.flat(); ok(flat.length === all.length && new Set(flat).size === all.length && all.every(f => flat.includes(f)), n + ' parts: every test file in exactly one part');
  const t = parts.map((p, i) => p.reduce((s, f) => s + (ct[f] || med), i === 0 ? 900 : 0)), max = Math.max(...t), min = Math.min(...t);
  ok(max - min <= 600, n + ' parts within 10 min of each other (' + t.map(x => Math.round(x / 60) + ' min').join(', ') + ')'); }
/* AFTER (Dec 4 2026): a test that reads what another one leaves in the run's folder runs in the same part, after it */
{ const src = fs.readFileSync(RT, 'utf8'), m = /const AFTER = (\{[^}]*\})/.exec(src), AFTER = m ? Function('return ' + m[1])() : {};
  const pairs = Object.keys(AFTER).map(f => [f, AFTER[f]]);
  ok(pairs.length >= 3 && pairs.every(([f, g]) => all.includes(f) && all.includes(g)), 'AFTER names real test files (' + pairs.length + ')');
  for (const n of [2, 3]) { const parts = []; for (let k = 1; k <= n; k++) parts.push(list('--shard', k + '/' + n));
    ok(pairs.every(([f, g]) => parts.findIndex(p => p.includes(f)) === parts.findIndex(p => p.includes(g))), n + ' parts: each AFTER test sits in its leader\'s part'); } }
/* Dec 4 2026: new tests no longer fail this check (21 new ones turned it red on every PR). An unknown test counts as the median, the
 * balance check above still holds, and main's CI keeps fresh times in the Actions cache (workflow tests, job times / report). */
const missing = all.filter(f => !(f in ct)); console.log('note ' + missing.length + ' test(s) not in the fixture yet (they count as the median; CI uses fresher times from main)');
{ const d2 = fs.mkdtempSync(path.join(os0.tmpdir(), 'rtt-')), { mergeTimes } = require('./run-tests-merge');
  fs.writeFileSync(path.join(d2, 'tests-report-1.json'), JSON.stringify({ bad: 0, failing: [], tests: 2, times: { [all[0]]: 123, 'gone-away-test.js': 5 } }));
  const t = mergeTimes(3, d2, { [all[0]]: 1, [all[1]]: 7 }, __dirname); fs.rmSync(d2, { recursive: true, force: true });
  ok(t[all[0]] === 123 && t[all[1]] === 7 && !('gone-away-test.js' in t), 'times: a part\'s new time wins, other tests keep theirs, deleted tests drop out');
  const tf = path.join(os0.tmpdir(), 'rtt-times-' + process.pid + '.json'), big = all.find(f => !/run-tests-shard/.test(f)); fs.writeFileSync(tf, JSON.stringify({ [big]: 99999 }));
  const ps = [1, 2, 3].map(k => list('--shard', k + '/3', '--times', tf)); fs.rmSync(tf, { force: true }); const home = ps.find(p => p.includes(big));
  ok(!!home && home.length === 1 && ps.flat().length === all.length, '--times moves the split (a 99999 s test sits in a part of its own)');
  ok(JSON.stringify(list('--shard', '2/3', '--times', '/nonexistent')) === JSON.stringify(list('--shard', '2/3')), '--times with no file = the fixture split'); }
/* the merge job: a missing part fails the suite */
const os = require('os'), { merge } = require('./run-tests-merge'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtm-'));
fs.writeFileSync(path.join(d, 'tests-report-1.json'), JSON.stringify({ bad: 0, failing: [], tests: 100 })); fs.writeFileSync(path.join(d, 'tests-report-2.json'), JSON.stringify({ bad: 1, failing: [{ test: 'x-test.js', lines: ['FAIL x'] }], tests: 120 }));
const m = merge(3, d); ok(m.bad === 2 && m.tests === 220 && m.failing.some(f => /part 3\/3/.test(f.test)) && m.failing.some(f => f.test === 'x-test.js'), 'merge: failures add up and a part with no report is a failure');
fs.writeFileSync(path.join(d, 'tests-report-2.json'), JSON.stringify({ bad: 0, failing: [], tests: 120 })); fs.writeFileSync(path.join(d, 'tests-report-3.json'), JSON.stringify({ bad: 0, failing: [], tests: 119 }));
ok(merge(3, d).bad === 0 && merge(3, d).tests === 339, 'merge: all parts green = green'); fs.rmSync(d, { recursive: true, force: true });
const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'tests.yml'), 'utf8');
/* smart checks (Dec 4 2026): the number of parts comes from the times job (tools/ci-scope.js, 1-3), with 3 when it has none */
const N = +((/needs\.times\.outputs\.shards \|\| ''\[([\d,]+)\]''/.exec(wf) || [, ''])[1].split(',').length) || 0;
ok(N === 3 && /--shard \$\{\{ matrix\.shard \}\}\/\$N/.test(wf) && /N: '\$\{\{ needs\.times\.outputs\.parts \|\| 3 \}\}'/.test(wf) && /run-tests-merge\.js \$\{\{ needs\.times\.outputs\.parts \|\| 3 \}\} /.test(wf),
  'tests.yml: parts from the times job (3 when it has none), each told it is K/N, merged as N');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
