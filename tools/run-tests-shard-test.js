#!/usr/bin/env node
/* run-tests --shard K/N (Dec 2 2026): the suite is split over N machines. Every test file must run in exactly one part, and the parts
 * must be close in time (by tools/fixtures/test-times.json), or one machine becomes the new 90-minute wait.
 *   node tools/run-tests-shard-test.js */
'use strict';
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const RT = path.join(__dirname, 'run-tests'), all = fs.readdirSync(__dirname).filter(f => /-test\.js$/.test(f)).sort();
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const list = (...a) => execFileSync(process.execPath, [RT, '--list', ...a], { encoding: 'utf8' }).split('\n').filter(l => /-test\.js$/.test(l));
const ct = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'test-times.json'), 'utf8'));
ok(JSON.stringify(list()) === JSON.stringify(all), '--list without --shard lists every test file (' + all.length + ')');
for (const n of [2, 3, 4]) { const parts = []; for (let k = 1; k <= n; k++) parts.push(list('--shard', k + '/' + n, '--replay-base', 'origin/main'));
  const flat = parts.flat(); ok(flat.length === all.length && new Set(flat).size === all.length && all.every(f => flat.includes(f)), n + ' parts: every test file in exactly one part');
  const t = parts.map((p, i) => p.reduce((s, f) => s + (ct[f] || 30), i === 0 ? 900 : 0)), max = Math.max(...t), min = Math.min(...t);
  ok(max - min <= 600, n + ' parts within 10 min of each other (' + t.map(x => Math.round(x / 60) + ' min').join(', ') + ')'); }
const missing = all.filter(f => !(f in ct));
ok(missing.length <= 20, 'test-times.json knows most tests (' + missing.length + ' new ones count as the median; refresh it from a CI log when many are new)');
/* the merge job: a missing part fails the suite */
const os = require('os'), { merge } = require('./run-tests-merge'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtm-'));
fs.writeFileSync(path.join(d, 'tests-report-1.json'), JSON.stringify({ bad: 0, failing: [], tests: 100 })); fs.writeFileSync(path.join(d, 'tests-report-2.json'), JSON.stringify({ bad: 1, failing: [{ test: 'x-test.js', lines: ['FAIL x'] }], tests: 120 }));
const m = merge(3, d); ok(m.bad === 2 && m.tests === 220 && m.failing.some(f => /part 3\/3/.test(f.test)) && m.failing.some(f => f.test === 'x-test.js'), 'merge: failures add up and a part with no report is a failure');
fs.writeFileSync(path.join(d, 'tests-report-2.json'), JSON.stringify({ bad: 0, failing: [], tests: 120 })); fs.writeFileSync(path.join(d, 'tests-report-3.json'), JSON.stringify({ bad: 0, failing: [], tests: 119 }));
ok(merge(3, d).bad === 0 && merge(3, d).tests === 339, 'merge: all parts green = green'); fs.rmSync(d, { recursive: true, force: true });
const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'tests.yml'), 'utf8'), N = (/shard: \[([^\]]*)\]/.exec(wf) || [, ''])[1].split(',').length;
ok(N >= 2 && new RegExp('--shard \\$\\{\\{ matrix.shard \\}\\}/' + N).test(wf) && new RegExp('run-tests-merge.js ' + N + ' ').test(wf), 'tests.yml: ' + N + ' parts, each told it is K/' + N + ', merged as ' + N);
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
