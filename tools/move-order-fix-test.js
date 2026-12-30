/* MOVE + ORDER DATES gate (Dec 3 2026, Motel / Spam City audit, Jake: "Yes, fix both").
 * 1) A refused burn no longer uses up its pets' one move this block: an underpaid breed then the corrected breed in the same block
 *    (Evan at 978,109) -> the retry goes through from the gate, and is refused 'one move per pet per block' before it (gate off).
 * 2) A DEX order counts from the block it was placed (expire_index - expiration), not the block of its last change. Orders placed before
 *    the gate keep the old date; with the gate on from the shop's first block, a fresh replay keeps the closed shop orders it used to drop.
 * Gate value itself is checked by the rules pin / rebuild-bench (null = replay SAME). */
'use strict';
const path = require('path'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = require(path.join(ROOT, 'api/boot.json'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const G0 = V.moveOrderFixGate();
/* Dec 5 2026: the gate shipped in the Dec 4 rules bundle (978,830) and the chain passed it, so 'still ahead of the tip' stopped being true;
 * its value is the rules pin's business. Here it only has to be off or a real block. */
ok(G0 == null || (Number.isInteger(G0) && G0 > 978000), 'the gate is off or a real block (' + G0 + ', feed tip ' + tip + ')');

/* 2a) orderBlock: placed block only for orders placed at or after the gate */
V._setMoveOrderFixActivation(500);
ok(V.orderBlock({ block_index: 889, expire_index: 888, expiration: 288 }) === 600, 'an order placed after the gate counts from its placed block');
ok(V.orderBlock({ block_index: 789, expire_index: 787, expiration: 288 }) === 789, 'an order placed before the gate keeps the row block');
ok(V.orderBlock({ block_index: 889 }) === 889, 'a row without expiry fields keeps its block');
V._setMoveOrderFixActivation(null);
ok(V.orderBlock({ block_index: 889, expire_index: 888, expiration: 288 }) === 889, 'gate off: the row block as before');
V._setMoveOrderFixActivation(G0); /* Dec 29 2026: back to the rules file's own gate before the replay below. Left off, the chain's history from 978,830
 * became this file's own and it replayed thousands of blocks alone (362 s on CI) instead of reading the run's shared checkpoint. */

/* 1) the move given back (skipped by --full: that file has only the two full replays below, its own 600 s) */
if (!process.argv.includes('--full')) {
let w = V.replay(rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex, _forkSave: true });
/* Dec 6 2026: the breeds land in a calm stretch. Inside a Fire Sale's grace the replay takes the sale price, so the breed 0.001 under the
 * full price was accepted and 'the underpaid breed is refused' went red (a halving at tip + 1 moves the price the same way).
 * T0 = LP.calm: no sale, grace or halving from T0 to T0 + 6; the world is replayed to T0 and both breeds land at T0 + 1. */
const H = Object.assign({}, hashes), T0 = LP.calm(V, w, tip, 6), b = T0 + 1, owners = {};
for (let k = tip + 1; k <= b; k++) if (!H[k]) H[k] = '0'.repeat(56) + k.toString(16).padStart(8, '0');
if (T0 > tip) { console.log('     a Fire Sale / halving is near the tip ' + tip + ': the breeds land at ' + b); w = V.replay(rows, H, [], { tip: T0, live: E && E.RealCore, dex: boot.dex, _forkUse: tip }); }
for (const p of w.pets) if (!p.dead && !p.released && !V.breedable(p, b)) (owners[p.owner] = owners[p.owner] || []).push(p);
let src = null, A = null, C = null;
for (const o of Object.keys(owners)) { const R = owners[o]; if (R.length < 2) continue; const a = R.find(p => !V.saleListing(w, p.id, b)), c = a && R.find(q => LP.pairOk(V, w, a, q, b)); if (c) { src = o; A = a; C = c; break; } }
const cost = V.costsAt(w, b).breed; w = null;
ok(!!src, 'found a wallet with two pets that can breed (#' + (A && A.id) + ' x #' + (C && C.id) + ', cost ' + cost + ')');
const hex = s => Buffer.from(s).toString('hex'); let tx = rows[rows.length - 1].tx_index + 1;
const row = (tag, amt) => ({ tx_index: tx++, tx_hash: ('e' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
function run(gate) { V._setMoveOrderFixActivation(gate); const extra = [row('pet:breed:' + A.id + ':' + C.id, cost - 0.001), row('pet:breed:' + A.id + ':' + C.id, cost)];
  const w2 = V.replay(rows.concat(extra), H, [], { tip: b, live: E && E.RealCore, dex: boot.dex, _forkUse: tip });
  const k = extra.map(r => w2.log.filter(x => x.tx === r.tx_hash && x.kind !== 'pantry'));
  V._setMoveOrderFixActivation(G0); return k; }
const off = run(null), on = run(b);
ok(off[0][0] && off[0][0].kind === 'rejected', 'gate off: the underpaid breed is refused');
ok(off[1][0] && off[1][0].kind === 'rejected' && /one move per pet per block/.test(off[1][0].msg), 'gate off: the corrected retry is refused "one move" (the bug)');
ok(on[0][0] && on[0][0].kind === 'rejected', 'gate on: the underpaid breed is still refused');
ok(on[1].length && on[1].every(x => x.kind !== 'rejected'), 'gate on: the corrected retry in the same block goes through (' + (on[1][0] && on[1][0].kind) + ')');

}

/* 2b) real chain: with the gate on from the shop's first block, the orders a fresh replay dropped as already expired come back */
if (process.argv.includes('--full')) { /* two full replays (the gate moves into the past, no fork): tools/move-order-fix-full-test.js, its own 600 s */
  /* Dec 20 2026 (600 s on CI Dec 18-19): 'before' is the real gate (978,830), read from the run's shared default checkpoint, not a second
   * whole replay with the gate off: from the shop's first block the fix keeps the orders placed before 978,830 that the old date dropped */
  /* Dec 25 2026 (601 s on CI): both worlds stop at a fixed past block just before the real gate. The orders it checks were placed before that, that history
   * never changes, and the test no longer grows with the chain. 'Before' starts from the run's shared era when there is one. */
  const CUT = Math.min(978830, tip), old = rows.filter(r => r.block_index <= CUT); /* fixture-ok: fixed past block */
  const count = gate => { V._setMoveOrderFixActivation(gate); const W = V.replay(old, hashes, [], { tip: CUT, live: E && E.RealCore, dex: boot.dex }); V._setMoveOrderFixActivation(G0);
    const n = { listings: (W.listings || []).length, expired: W.log.filter(x => x.kind === 'rejected' && /already expired/.test(x.msg || '')).length + (W.shopSkips || []).filter(s => /already expired/.test(s.why || '')).length }; return n; };
  const before = count(G0), after = count(V.salesGate());
  console.log('     real gate ' + G0 + ':', before, ' gate on from the shop start:', after);
  ok(after.listings > before.listings, 'more real shop orders are kept as listings (' + before.listings + ' -> ' + after.listings + ')');
  ok(after.expired < before.expired || before.expired === 0, 'fewer orders dropped as "already expired" (' + before.expired + ' -> ' + after.expired + ')');
}
console.log('move-order-fix-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
