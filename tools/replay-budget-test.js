#!/usr/bin/env node
/* Replay budget (tools/lib/replay-budget.js, Dec 20 2026): every test file run-tests starts may run one heavy replay of the live chain of its
 * own; a second one is a FAIL line unless the file says `replay-budget: 2 (why)`. Checks, in seconds (made-up burns, no real chain):
 *   - what counts as heavy: 1,000+ blocks above 976,000 with 300+ burns in them, from the first burn or a checkpoint that far back
 *   - a child started like run-tests starts a test: two heavy replays fail it, one passes, a declared budget of 2 passes, a fork does not count
 *   - every declared budget in tools/ says why and is at most 2
 *   node tools/replay-budget-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const RB = require('./lib/replay-budget');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const rows = (from, to, n) => Array.from({ length: n }, (_, i) => ({ block_index: from + Math.floor(i * (to - from) / n) + 1 }));
ok(RB.heavy(rows(976000, 977500, 400), 977500, null), '1,500 blocks with 400 burns from the first burn: heavy');
ok(!RB.heavy(rows(976000, 977500, 400), 977500, 977000), 'the same, continued from block 977,000: not heavy');
ok(!RB.heavy(rows(976000, 977500, 100), 977500, null), 'only 100 burns in those blocks (a hand-made world): not heavy');
ok(!RB.heavy(rows(971000, 975900, 3000), 975900, null), 'all below 976,000 (the old snapshots): not heavy');
ok(RB.budgetOf('x') === 1 && RB.budgetOf('/* replay-budget: 2 (why) */') === 2 && RB.budgetOf('replay-budget: 5') === 2, 'budget: 1 by default, a declared 2, never more than 2');

/* a child started the way tools/run-tests starts a test file */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-budget-'));
function child(body) {
  const f = path.join(dir, 'probe-' + Math.random().toString(36).slice(2) + '.js');
  fs.writeFileSync(f, "'use strict';\nconst L = require(" + JSON.stringify(path.join(__dirname, 'lib', 'load-rules.js')) + ");\nconst FR = require(" + JSON.stringify(path.join(__dirname, 'lib', 'fork-replay.js')) + ");\n" +
    "const R = []; for (let i = 0; i < 400; i++) R.push(L.row(976001 + i * 4, 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', 0.00000001, 'pet:nothing' + i));\n" +
    "const plain = () => { const c = L.load(); return c.V2Rules.replay(R, {}, [], { tip: 977700, live: null }); };\n" + body + '\n');
  const env = Object.assign({}, process.env, { XP_REPLAY_BUDGET: '1', XP_RUN_TESTS_PID: String(process.pid), XP_FORK_DISK: path.join(dir, 'disk'),
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--require ' + JSON.stringify(path.join(__dirname, 'lib', 'replay-budget.js'))].filter(Boolean).join(' ') });
  return cp.spawnSync(process.execPath, [f], { env, encoding: 'utf8' }).stdout || '';
}
const two = child('plain(); plain();');
ok(/FAIL replay budget: 2 heavy replays of the live chain in this file, budget 1/.test(two), 'two heavy replays in one file: FAIL line naming them [' + two.trim().split('\n').pop().slice(0, 120) + ']');
ok(!/FAIL/.test(child('plain();')), 'one heavy replay: no FAIL');
ok(!/FAIL/.test(child('/* replay-budget: 2 (proof needs two) */ plain(); plain();')), 'two with `replay-budget: 2 (why)` in the file: no FAIL');
const fk = child("const c = FR.load({ disk: false }), V = c.V2Rules; V.replay(R, {}, [], { tip: 977700, live: null, _forkSave: true }); V.replay(R, {}, [], { tip: 977700, live: null, _forkUse: 977700 }); V.replay(R, {}, [], { tip: 977700, live: null, _forkUse: 977700 });");
ok(!/FAIL/.test(fk) && /replay budget: 1 of 1/.test(fk), 'one replay plus two forks of it: one heavy replay, no FAIL');
fs.rmSync(dir, { recursive: true, force: true });

/* every declared budget says why */
const bad = fs.readdirSync(__dirname).filter(f => /\.js$/.test(f) && f !== 'replay-budget-test.js').filter(f => { const s = fs.readFileSync(path.join(__dirname, f), 'utf8'), m = /replay-budget:\s*(\d+)(.*)/.exec(s); return m && (+m[1] > RB.MAX_DECLARED || !/\(\s*\S/.test(m[2])); });
ok(!bad.length, 'every `replay-budget: N` in tools/ is at most ' + RB.MAX_DECLARED + ' and gives its reason in brackets' + (bad.length ? ': ' + bad.join(', ') : ''));
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
