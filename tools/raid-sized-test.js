#!/usr/bin/env node
/* RAID BOSSES SIZED TO THE PLAYERS (Jake Dec 3 2026: "Size bosses to the players"; raids 1-6 all escaped). From ACTIVATE_RAID_SIZED_BLOCK a
 * raid that opens gets HP = RAID_SIZED_MULT x the feeding damage (chipTotal) of the raid before it, at least RAID_V2_MIN_HP, never more than
 * before the gate. Real chain (api/boot.json), forked to the next raid's opening with stand-in block hashes:
 *  - gate on: the next raid opens with 1.5 x the last raid's chip; the raid before it is unchanged;
 *  - gate off: the next raid opens with the HP it always had (raidHpV2);
 *   node --max-old-space-size=9000 tools/raid-sized-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
// The checkpoint is replayed with the REAL gate: once a sized raid has opened on the chain (raid 7 onward), replaying it with the gate
// off changes that raid, so 'the raid before it' must be the chain's own raid (Dec 6 2026, the test aged red).
const gate = V.raidSizedGate();
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const last = (w0.raids || []).slice(-1)[0];
if (!last || !last.v2) { console.log('skip: no rebalanced raid on the chain yet'); process.exit(0); }
const next = last.open + 1008, at = next + 1;
console.log('last raid ' + last.n + ' (open ' + last.open + ', chip ' + last.chipTotal + ', HP ' + last.hp + '), next opens at ' + next);
const run = () => V.replay(rows, H(at), [], Object.assign(opts(at), { _forkUse: tip }));
/* Dec 9 2026: from ACTIVATE_RAID_FIXED_BLOCK every boss opens with its own HP again (tools/raid-hit-cap-test.js). This test checks the
 * sizing rule, so it runs with that gate off, then checks once that the fix wins over sizing for the next raid. */
const fixedGate = V.raidFixedGate ? V.raidFixedGate() : null; if (V._setRaidFixedActivation) V._setRaidFixedActivation(null);
V._setRaidSizedActivation(null);
let w = run(), R = w.raids.find(x => x.n === last.n + 1);
const before = R && R.hp;
ok(R && R.open === next && R.hp > 0, 'gate off: raid ' + (last.n + 1) + ' opens with HP ' + before + ' (as always)');
w = null;
V._setRaidSizedActivation(gate != null && gate <= next ? gate : tip + 1);
w = run(); R = w.raids.find(x => x.n === last.n + 1);
const want = Math.min(before, Math.max(V.RAID_V2_MIN_HP || 1000, Math.floor((last.chipTotal || 0) * V.RAID_SIZED_MULT)));
ok(R && R.hp === want && R.left === want, 'gate on: raid ' + (last.n + 1) + ' opens with ' + V.RAID_SIZED_MULT + ' x ' + last.chipTotal + ' = ' + want + ' HP (got ' + (R && R.hp) + ')');
const L2 = w.raids.find(x => x.n === last.n);
ok(L2 && L2.hp === last.hp && L2.chipTotal === last.chipTotal, 'the raid before it is unchanged');
ok(R && R.hp <= before, 'never more HP than before the gate');
w = null;
if (fixedGate != null && fixedGate <= next) { V._setRaidFixedActivation(fixedGate); w = run(); R = w.raids.find(x => x.n === last.n + 1);
  ok(R && R.hp === before, 'raid fix on (block ' + fixedGate + '): raid ' + (last.n + 1) + ' opens with its own HP ' + before + ', not sized (got ' + (R && R.hp) + ')'); w = null; }
if (V._setRaidFixedActivation) V._setRaidFixedActivation(fixedGate);
console.log(fails ? fails + ' FAILED' : 'all ok'); V._setRaidSizedActivation(gate); process.exit(fails ? 1 : 0);
