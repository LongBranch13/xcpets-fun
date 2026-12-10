#!/usr/bin/env node
/* ONE SEAT PER WALLET (fairness check Dec 3 2026). From ACTIVATE_ONE_SEAT_BLOCK a wallet that holds a Pantheon seat gets its next God with no
 * seat, and its Gods can't challenge for a second seat. Seats from before the gate stay. Same in-memory seam as tools/seat-battles-test.js
 * (seats Gods at one block before the burns; never on disk). node tools/one-seat-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const L = require('./lib/load-rules'), ROOT = L.ROOT, S = L.snap('snap-972901.json');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const GATE = 972905, SEED = 973460;
function load() { const c = L.load(); const src = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8'), A = '  function mgSweep(w, b, H) { ';
  if (src.split(A).length !== 2) throw new Error('one-seat-test: mgSweep anchor not found exactly once');
  vm.runInContext(src.replace(A, A + 'if (window.__seatSeed) window.__seatSeed(w, b, cemW, mgW, mgAscend); '), c); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), c); return c; }
let PLAN = null;
/* 5 seats: wallet X in Seat 1 plus a seatless God of X; wallets Y.. in seats 2-5. After the burns at SEED + 3 (one block later) X raises another God. */
function world(rows, tip, one, off) { const c = load(), V = c.V2Rules; let asc = null;
  V._setCemeteryActivation(GATE); V._setCemeteryPublic(GATE); V._setMythicUnleashActivation(GATE); V._setSeatBattleActivation(GATE); V._setOneSeatActivation(one); V._setOneSeatOffActivation(off == null ? null : off);
  let seeded = false;
  c.__seatSeed = (w, b, cemW, mgW, mgAscend) => {
    if (!seeded && b >= SEED) { seeded = true;
      const live = w.pets.filter(p => !(p.dead || p.released || p.community || p.stage < 3 || !p.owner || p.zombie)), owners = [...new Set(live.map(p => p.owner))];
      const X = owners.find(o => live.filter(p => p.owner === o).length >= 3), xs = live.filter(p => p.owner === X), others = owners.filter(o => o !== X).slice(0, 4).map(o => live.find(p => p.owner === o));
      const M = mgW(w); M.gods = {}; const seat = (p, n) => { p.stage = 5; p.mythicCare = true; const rec = { n, petId: p.id, name: p.name || null, species: p.species, block: SEED - 5, tx: 'seed' + p.id, owner: p.owner, eatenBy: 1, eatenAt: SEED - 50 };
        p.mythicGod = { seat: n, block: SEED - 5, tx: rec.tx }; if (n) M.seats.push(rec); else { rec.oneSeat = 1; M.gods[p.id] = rec; } };
      seat(xs[0], 1); others.forEach((p, i) => seat(p, i + 2)); seat(xs[1], 0);
      PLAN = { X, seatedX: xs[0].id, freeX: xs[1].id, third: xs[2].id, Y: others[0].owner, seatedY: others[0].id }; }
    if (seeded && !asc && b >= SEED + 3) { const Z = w.byId[PLAN.third]; Z.mgDead = { block: SEED, by: 1, owner: Z.owner }; Z.zPast = []; asc = mgAscend(w, Z, b, 'asc-tx', 1, 2, { points: 100 }); } };
  const w = L.run(c, S, rows, tip); return { c, V, w, asc: () => asc };
}
const ON = SEED - 1;
/* pass 1: learn the plan */
const P0 = world([L.row(SEED, 'bc1qnobody', 1, 'pet:hatch')], SEED + 4, ON);
ok(PLAN && P0.w.cem.mg.seats.length === 5, 'seam seated 5 Gods (X in Seat 1) and gave X a seatless God');
ok(P0.V.mgWalletSeat(P0.w, PLAN.X, SEED + 4) === 1 && P0.V.mgWalletSeat(P0.w, 'bc1qnobody', SEED + 4) === 0, 'mgWalletSeat finds the seat a wallet holds');
const a1 = P0.asc(); ok(a1 && a1.seat.n === 0 && a1.seat.oneSeat === 1 && P0.w.cem.mg.seats.length === 5 && P0.w.cem.mg.gods[PLAN.third], 'gate on: X\'s next God rises with no seat although 16 are empty');
const price = P0.V.mgThronePlan(P0.w, PLAN.freeX, 2, SEED + 5).amount;
const why = P0.V.sendBlock(P0.w, { tag: 'pet:throne:' + PLAN.freeX + ':2', amount: price }, SEED + 4, { me: PLAN.X, pending: [] });
ok(/one seat per wallet/.test(why || ''), 'gate on: X\'s seatless God may not challenge for a second seat (' + why + ')');
const r2 = L.row(SEED + 5, PLAN.X, price, 'pet:throne:' + PLAN.freeX + ':2'), P1 = world([r2], SEED + 6, ON), l2 = P1.w.log.filter(e => e.tx === r2.tx_hash && !e.rejectBack).pop();
ok(l2 && l2.kind === 'rejected' && /one seat per wallet/.test(l2.msg), 'and the rules refuse the burn (' + (l2 && l2.msg) + ')');
ok(P1.w.cem.mg.seats[0].petId === PLAN.seatedX, 'the seat X held before the gate stays');
/* gate off: old behaviour */
const P2 = world([r2], SEED + 6, null), l3 = P2.w.log.filter(e => e.tx === r2.tx_hash && !e.rejectBack).pop(), a2 = P2.asc();
ok(a2 && a2.seat.n === 6, 'gate off: the next God takes Seat 6');
ok(l3 && l3.kind === 'throne', 'gate off: the seat challenge is fought (' + (l3 && l3.msg) + ')');
/* ONE SEAT OFF (Dec 10 2026, Jake chose "Remove it, seat both Gods"): at the off gate the seatless Gods of the rule take the next open seats, in rise order */
const OFF = SEED + 8, P3 = world([L.row(SEED, 'bc1qnobody', 1, 'pet:hatch'), L.row(SEED + 4, 'bc1qnobody', 1, 'pet:hatch'), L.row(OFF, 'bc1qnobody', 1, 'pet:hatch')], SEED + 10, ON, OFF), M3 = P3.w.cem.mg;
const seatOf = id => (P3.w.byId[id].mythicGod || {}).seat;
ok(M3.seats.length === 7 && M3.seats[5].petId === PLAN.freeX && M3.seats[6].petId === PLAN.third, 'off gate: both seatless Gods sit, older rise first (Seats 6 and 7)');
ok(seatOf(PLAN.freeX) === 6 && seatOf(PLAN.third) === 7 && !M3.gods[PLAN.freeX] && !M3.gods[PLAN.third], 'their pets carry the seat and leave the seatless list');
ok(M3.seats[6].late === OFF && M3.seats[6].oneSeat == null && M3.oneSeatOff === OFF, 'the seat record says when it was given');
ok(P3.w.log.filter(e => e.kind === 'mgseat' && e.block === OFF).length === 2, 'two mgseat log lines at the off gate');
ok(!P3.V.oneSeatOn(OFF) && P3.V.oneSeatOn(OFF - 1), 'the one-seat rule is off from the gate');
const P4 = world([L.row(SEED, 'bc1qnobody', 1, 'pet:hatch')], SEED + 4, ON, OFF);
ok(P4.w.cem.mg.seats.length === 5 && P4.w.cem.mg.oneSeatOff == null, 'before the off gate nothing moves');
console.log('one-seat: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
