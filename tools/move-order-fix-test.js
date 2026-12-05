/* MOVE + ORDER DATES gate (Dec 3 2026, Motel / Spam City audit, Jake: "Yes, fix both").
 * 1) A refused burn no longer uses up its pets' one move this block: an underpaid breed then the corrected breed in the same block
 *    (Evan at 978,109) -> the retry goes through from the gate, and is refused 'one move per pet per block' before it (gate off).
 * 2) A DEX order counts from the block it was placed (expire_index - expiration), not the block of its last change. Orders placed before
 *    the gate keep the old date; with the gate on from the shop's first block, a fresh replay keeps the closed shop orders it used to drop.
 * Gate value itself is checked by the rules pin / rebuild-bench (null = replay SAME). */
'use strict';
const path = require('path'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = require(path.join(ROOT, 'api/boot.json'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const G0 = V.moveOrderFixGate();
/* Dec 5 2026: the gate went live at 978,830 (Dec 4 rules bundle) and the feed tip passed it, so "still ahead of the tip" aged out. Every
 * scenario below sets the gate itself; the base replay runs with it off when it is already behind the tip, so the gate-off and gate-on
 * branches share the same past (the gate-on branch turns it on at tip + 1). */
ok(G0 == null || Number.isSafeInteger(G0), 'the gate is off or a block (' + G0 + (G0 != null && G0 <= tip ? ', live' : '') + ')');
const GT = G0 != null && G0 <= tip ? null : G0; V._setMoveOrderFixActivation(GT);

/* 2a) orderBlock: placed block only for orders placed at or after the gate */
V._setMoveOrderFixActivation(500);
ok(V.orderBlock({ block_index: 889, expire_index: 888, expiration: 288 }) === 600, 'an order placed after the gate counts from its placed block');
ok(V.orderBlock({ block_index: 789, expire_index: 787, expiration: 288 }) === 789, 'an order placed before the gate keeps the row block');
ok(V.orderBlock({ block_index: 889 }) === 889, 'a row without expiry fields keeps its block');
V._setMoveOrderFixActivation(null);
ok(V.orderBlock({ block_index: 889, expire_index: 888, expiration: 288 }) === 889, 'gate off: the row block as before');

/* 1) the move given back (skipped by --full: that file has only the two full replays below, its own 600 s) */
if (!process.argv.includes('--full')) {
let w = V.replay(rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex, _forkSave: true });
const b = tip + 1, owners = {};
for (const p of w.pets) if (!p.dead && !p.released && !V.breedable(p, b)) (owners[p.owner] = owners[p.owner] || []).push(p);
let src = null, A = null, C = null;
for (const o of Object.keys(owners)) { const R = owners[o]; if (R.length < 2) continue; const a = R[0], c = R.find(q => q.id !== a.id && !V.kinWhy(a, q) && !(V.resPairWhy && V.resPairWhy(a, q, b))); if (c) { src = o; A = a; C = c; break; } }
const cost = V.costsAt(w, b).breed; w = null;
ok(!!src, 'found a wallet with two pets that can breed (#' + (A && A.id) + ' x #' + (C && C.id) + ', cost ' + cost + ')');
const hex = s => Buffer.from(s).toString('hex'); let tx = rows[rows.length - 1].tx_index + 1;
const row = (tag, amt) => ({ tx_index: tx++, tx_hash: ('e' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
const H = Object.assign({}, hashes); H[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0');
function run(gate) { V._setMoveOrderFixActivation(gate); const extra = [row('pet:breed:' + A.id + ':' + C.id, cost - 0.001), row('pet:breed:' + A.id + ':' + C.id, cost)];
  const w2 = V.replay(rows.concat(extra), H, [], { tip: b, live: E && E.RealCore, dex: boot.dex, _forkUse: tip });
  const k = extra.map(r => w2.log.filter(x => x.tx === r.tx_hash && x.kind !== 'pantry'));
  V._setMoveOrderFixActivation(GT); return k; }
const off = run(null), on = run(b);
ok(off[0][0] && off[0][0].kind === 'rejected', 'gate off: the underpaid breed is refused');
ok(off[1][0] && off[1][0].kind === 'rejected' && /one move per pet per block/.test(off[1][0].msg), 'gate off: the corrected retry is refused "one move" (the bug)');
ok(on[0][0] && on[0][0].kind === 'rejected', 'gate on: the underpaid breed is still refused');
ok(on[1].length && on[1].every(x => x.kind !== 'rejected'), 'gate on: the corrected retry in the same block goes through (' + (on[1][0] && on[1][0].kind) + ')');

}

/* 2b) real chain: with the gate on from the shop's first block, the orders a fresh replay dropped as already expired come back */
if (process.argv.includes('--full')) { /* two full replays (the gate moves into the past, no fork): tools/move-order-fix-full-test.js, its own 600 s */
  const count = gate => { V._setMoveOrderFixActivation(gate); const W = V.replay(rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex }); V._setMoveOrderFixActivation(GT);
    const n = { listings: (W.listings || []).length, expired: W.log.filter(x => x.kind === 'rejected' && /already expired/.test(x.msg || '')).length + (W.shopSkips || []).filter(s => /already expired/.test(s.why || '')).length }; return n; };
  const before = count(null), after = count(V.salesGate());
  console.log('     gate off:', before, ' gate on from the shop start:', after);
  ok(after.listings > before.listings, 'more real shop orders are kept as listings (' + before.listings + ' -> ' + after.listings + ')');
  ok(after.expired < before.expired || before.expired === 0, 'fewer orders dropped as "already expired" (' + before.expired + ' -> ' + after.expired + ')');
}
console.log('move-order-fix-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
