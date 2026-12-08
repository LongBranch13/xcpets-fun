#!/usr/bin/env node
/* RAID: BOSS HP + HIT CAP (Jake Dec 7 2026, card "Boss HP + 25% max per hit"). node tools/raid-hit-cap-test.js
 * Raid 7's Night King opened at 10,386 HP (sized to raid 6's feeding) and one 7,114 XCPETS hit killed it. The sizing reads the last raid's
 * chipTotal, which stops at the kill, so the next raid would open at the 1,000 HP floor. From ACTIVATE_RAID_FIXED_BLOCK:
 *  - gate off: the spiral (a raid after a raid with no feeding opens at the floor) still replays as before;
 *  - gate on: every raid that opens gets its boss's own HP (raidHpV2), Krampus too, with hitCap = 25% of it;
 *  - one huge attack takes exactly hitCap and the log says so; four capped hits kill it; a huge feed chips at most hitCap;
 *  - raidInfo shows hitCap (the raid page trims Attack to it). Synthetic chain from block 990,000 (Krampus season like krampus-raid-test). */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(V.raidFixedGate && typeof V._setRaidFixedActivation === 'function' && V.RAID_HIT_CAP_PCT === 25, 'gate + 25% cap exported');
const S = 990000, BIG = 9e6, W = i => 'bc1qraidcap' + String(i).padStart(4, '0') + 'x'.repeat(26), A = [0, 1, 2, 3, 4, 5].map(W);
const keep = { raid: V.raidGate(), fixed: V.raidFixedGate(), seasons: V.seasonsGate(), table: V.SEASON.TABLE.slice() };
V._setRaidActivation(S); V._setSeasonsActivation(null);
function play(rows, tip) { const h = {}; for (let b = S - 10; b <= tip + 10; b++) h[b] = fakeHash(b); return V.replay(rows, h, [], { tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
/* pets: hatch at S + 1, first meal at S + 2 (stage 1, may raid) */
const base = A.map(a => row(S + 1, a, 69, 'pet:hatch')); let w0 = play(base.slice(), S + 2); const id = {}; A.forEach(a => { id[a] = w0.pets.filter(p => p.owner === a)[0].id; }); w0 = null;
A.forEach(a => base.push(row(S + 2, a, 690, 'pet:feed:' + id[a])));
const sized = V.raidSizedGate && V.raidSizedGate(), O2 = V.raidOpenOf(2);
/* 1) gate off: raid 2 opens after a raid with almost no feeding -> the floor (the bug's spiral, history unchanged) */
V._setRaidFixedActivation(null);
let w = play(base.slice(), O2 + 1), R2 = w.raids.find(r => r.n === 2);
if (sized != null && sized <= O2) ok(R2 && R2.hp === Math.max(V.RAID_V2_MIN_HP || 1000, Math.floor((w.raids[0].chipTotal || 0) * V.RAID_SIZED_MULT)) && !R2.hitCap, 'gate off: raid 2 sized from raid 1\'s feeding = ' + (R2 && R2.hp) + ' HP, no cap (the spiral)');
ok(!w.raids[0].hitCap, 'gate off: no hitCap on any raid'); w = null;
/* 2) gate on at S: own boss HP + cap */
V._setRaidFixedActivation(S);
const atk = (b, a, amt) => row(b, a, amt, 'pet:raid:' + id[a]);
w = play(base.concat([atk(S + 4, A[0], BIG)]), S + 5);
const R = w.raids[0], B = V.raidBossById(R.boss);
ok(R.hp === V.raidHpAt(w, B, R.open) && R.hp >= Math.floor(B.hp / 20 / 16), 'raid 1 gets ' + B.name + '\'s own HP: ' + R.hp + ' (table ' + B.hp + ')');
ok(R.hitCap === Math.ceil(R.hp / 4), 'hitCap = a quarter of the HP: ' + R.hitCap);
const h0 = R.hits[0];
ok(h0 && h0.hit === R.hitCap && h0.dmg > R.hitCap && R.left === R.hp - R.hitCap - (R.chipTotal || 0) && R.killBlock == null, 'a ' + BIG + ' XCPETS hit takes only ' + R.hitCap + ' and the boss lives (left ' + R.left + ')');
const lg = w.log.find(l => l.tx === h0.tx && l.kind === 'raid');
ok(lg && /at most/.test(lg.msg), 'the log line says the hit was capped: ' + (lg && lg.msg));
const I = V.raidInfo(w, S + 5);
ok(I && I.raid && I.raid.hitCap === R.hitCap, 'raidInfo shows hitCap');
w = null;
/* 3) four capped hits kill it */
w = play(base.concat([0, 1, 2, 3, 4].map(i => atk(S + 4 + i, A[i], BIG))), S + 20);
const RK = w.raids[0];
ok(RK.killBlock != null && RK.hits.filter(x => x.hit > 0).length >= 4 && RK.hits.every(x => x.hit <= RK.hitCap), 'the boss falls on hit ' + RK.hits.filter(x => x.hit > 0).length + ', no hit over the cap');
ok(RK.settled && RK.result === 'won', 'won raid settles');
w = null;
/* 4) a huge feed chips at most hitCap */
w = play(base.slice(), S + 5); const c0 = w.raids[0].chip[A[5]] || 0; w = null; /* the first meal at S + 2 already chipped a little */
w = play(base.concat([row(S + 4, A[5], BIG, 'pet:feed:' + id[A[5]])]), S + 5);
const RC = w.raids[0], cd = (RC.chip[A[5]] || 0) - c0;
ok(cd === RC.hitCap && RC.killBlock == null, 'a ' + BIG + ' XCPETS feed chips ' + cd + ' (cap ' + RC.hitCap + ')');
w = null;
/* 5) Krampus at the gate gets his own HP, not the floor */
V._setRaidFixedActivation(981000); const KB = V.RAID_KRAMPUS, kh = V.raidHpAt({ raids: [{ n: 8, open: 980066, end: 980497, v2: 1, chipTotal: 3, hp: 1000 }], log: [], pets: [], byId: {} }, KB, 981074);
ok(kh > 1000 && kh <= Math.floor(KB.hp / 20), 'Krampus at the gate: ' + kh + ' HP (not the 1,000 floor)');
V._setRaidActivation(keep.raid); V._setRaidFixedActivation(keep.fixed); V._setSeasonsActivation(keep.seasons); V._setSeasonTable(keep.table);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
