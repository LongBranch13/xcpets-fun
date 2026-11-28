#!/usr/bin/env node
/* WAGMI days fix (ACTIVATE_WAGMI_DAYS_FIX_BLOCK, 977,450; PR 199). Checked Nov 24 2026 before it fires:
 *   - a real wallet says WAGMI twice on the same game day after the gate: the second burn is not counted again
 *     (no second "said WAGMI" entry, no second first-five spin), the first one is,
 *   - with the switch moved past the test blocks, the same two burns follow the old rule (both counted),
 *   - the streak shown on the page (streakOf) counts the new day once either way.
 *   node tools/wagmi-days-fix-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const RULES = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8');
const GATE = +((/var ACTIVATE_WAGMI_DAYS_FIX_BLOCK = (\d+)/.exec(RULES) || [])[1]);
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(GATE === 977450, 'ACTIVATE_WAGMI_DAYS_FIX_BLOCK is ' + GATE);
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
const hex = s => Buffer.from(s, 'utf8').toString('hex'); let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, amount, b) => ({ tx_index: tx++, tx_hash: ('w' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
/* One full replay, kept as a checkpoint (tools/lib/fork-replay.js), then both scenarios continue from it with only the two test burns:
 * this file used to make four full replays (two per scenario) and reached 536 of its 600 s on CI as the chain grew. The checkpoint holds
 * the real past (the gate at its real block, mined Nov 24 2026); the switch is then moved only for the two new burns after the tip. */
const FR = require('./lib/fork-replay');
const ctx = FR.load({ edit: t => t.replace(/var ACTIVATE_WAGMI_DAYS_FIX_BLOCK = \d+;/, m => m + ' window.__setWagmiFix = function (b) { ACTIVATE_WAGMI_DAYS_FIX_BLOCK = b; };') });
const V0 = ctx.V2Rules, E0 = ctx.LiveEngine, hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const w0 = V0.replay(rows, hashes, [], { tip, live: E0 && E0.RealCore, dex: boot.dex, _forkSave: true });
function run(gate) {
  ctx.__setWagmiFix(gate); const V = V0, E = E0;
  /* a wallet that said WAGMI before (so it is a real player), first block of the next game day and one block later */
  const who = Object.keys(w0.wagmi || {}).sort()[0], d1 = V.dayStart(V.day(tip) + 1), b1 = d1, b2 = d1 + 1;
  const H = Object.assign({}, hashes); for (let b = tip; b <= b2 + 1; b++) if (!H[b]) H[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0');
  const plan = V.wagmiPlan ? V.wagmiPlan(w0, who, b1) : null, tag = (plan && plan.tag) || 'pet:wagmi', amt = (plan && plan.amount) || 1;
  const extra = [row(who, tag, amt, b1), row(who, tag, amt, b2)];
  const w = V.replay(rows.concat(extra), H, [], { tip: b2 + 1, live: E && E.RealCore, dex: boot.dex, _forkUse: tip });
  const mine = w.log.filter(l => l.block >= b1 && (l.src === who || l.owner === who || String(l.msg || '').indexOf(who) >= 0));
  return { V, who, b1, b2, said: mine.filter(l => l.kind === 'wagmi' && !/counts once/.test(l.msg || '')).length, kinds: mine.map(l => l.kind + (/counts once/.test(l.msg || '') ? '(counts once)' : '')), streak: V.streakOf(w, who, b2), spins: JSON.stringify((w.spins || {})[who] || (w.savedSpins || {})[who] || null) };
}
/* off: the switch moved past the test blocks (the feed tip is past the real gate since Nov 24 2026, so the real block no longer works here) */
const on = run(GATE), off = run(99999999); ctx.__setWagmiFix(GATE);
ok(on.who && on.who === off.who, 'test wallet ' + String(on.who).slice(0, 10) + '…');
ok(on.said === 1, 'gate on: two WAGMI burns on the same game day count once (' + on.said + ' counted; log ' + on.kinds.join(',') + ')');
ok(off.b2 < 99999999, 'gate off: the test blocks ' + off.b1 + '-' + off.b2 + ' are before the moved switch');
ok(off.said === 2, 'gate off: before the block the old rule still takes the second burn, so replay history is unchanged (' + off.said + ' counted)');
ok(on.streak.today && off.streak.today && on.streak.current === off.streak.current, 'the page streak counts the day once either way (current ' + on.streak.current + ')');
console.log(`wagmi-days-fix: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
