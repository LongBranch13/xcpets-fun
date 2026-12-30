#!/usr/bin/env node
/* GOD SEAL (Jake Dec 20 2026, thread "Stop God stat inflation through breeding"; ACTIVATE_GOD_SEAL_BLOCK in js/v2-rules.js).
 * Dev tooling only. Never signs or broadcasts.   node tools/god-seal-test.js
 * Pure checks: the gate is off and nothing changes below it; from the gate a God-born pet (p.godBlood) breeds only with a God or another
 * God-born pet, a Mythic God breeds with any never-died pet, ordinary Gods keep their old pairs; the gate sweep marks every egg bred from an
 * ordinary God (only one that was already a God when the egg was bred), down the line, never from a Mythic God, and changes no stats.
 * The live chain (real breed burns, before signing and in the replay): tools/god-seal-live-test.js. */
'use strict';
const { load } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const G0 = V.godSealGate(), C0 = V.crossesGate();
ok(G0 == null || Number.isInteger(G0), 'gate in the code: ' + (G0 == null ? 'off' : G0));
V._setGodSealActivation(null);
const B = (C0 || 979185) + 5000;

const God = { id: 1, resurrected: { block: 974000 }, stage: 5 }, MG = { id: 2, resurrected: { block: 974000 }, mythicGod: { seat: 4 }, stage: 5 },
  Myth = { id: 3, stage: 5 }, Plain = { id: 4, stage: 3 }, Zom = { id: 5, stage: 2, zombie: { raisedAt: 970000 } },
  Sealed = { id: 6, stage: 3, godBlood: 1 }, Sealed2 = { id: 7, stage: 5, godBlood: 1 };
const both = (a, b) => [V.resPairWhy(a, b, B), V.resPairWhy(b, a, B)];
const same = (a, b, want) => both(a, b).every(x => x === want);

/* 1. gate off: every pair as before (special crosses rule) */
ok(same(MG, Plain, 'a God breeds only with another God or a Mythic'), 'gate off: a Mythic God x a plain pet is refused as before');
ok(same(Sealed, Plain, null) && same(Sealed2, Myth, null), 'gate off: a God-born mark changes nothing');

/* 2. gate on */
V._setGodSealActivation(B);
ok(V.resPairWhy(Sealed, Plain, B - 1) === null && V.resPairWhy(MG, Plain, B - 1) === 'a God breeds only with another God or a Mythic', 'gate on: one block below the gate is unchanged');
ok(same(Sealed, Plain, V.GOD_SEAL_WHY), 'God-born x a plain pet: refused (' + V.GOD_SEAL_WHY + ')');
ok(same(Sealed2, Myth, V.GOD_SEAL_WHY), 'God-born x a non-God Mythic: refused');
ok(same(Sealed, Zom, 'a zombie breeds only with a God'), 'God-born x a zombie: refused (zombies breed only with Gods)');
ok(same(Sealed, God, null) && same(Sealed, MG, null) && same(Sealed, Sealed2, null), 'God-born x a God, a Mythic God or another God-born pet: allowed');
ok(same(MG, Plain, null) && same(MG, Myth, null), 'a Mythic God x any never-died pet (plain or Mythic): allowed');
ok(same(God, Plain, 'a God breeds only with another God or a Mythic'), 'an ordinary God x a plain pet: still refused');
ok(same(God, Myth, null) && same(God, Zom, null) && same(God, MG, null), 'an ordinary God x a Mythic (Nephilim), a zombie (Lazarus) or a Mythic God: allowed as before');
ok(same(Plain, Myth, null), 'two never-died pets: allowed');
ok(V.godSealed(Sealed) && !V.godSealed(Plain) && !V.godSealed(Object.assign({}, Sealed, { resurrected: { block: 1 } })), 'godSealed: a marked pet that is not itself a God');
ok(V.godBornOf({ byId: {} }, Sealed) && !V.godBornOf({ byId: {} }, Plain), 'a sealed pet shows as God-born');

/* 3. the gate sweep */
const mkW = () => { const P = [
    { id: 10, resurrected: { block: 975000 }, stats: { vigor: 90 } },               /* ordinary God from 975,000 */
    { id: 11, resurrected: { block: 975000 }, mythicGod: { seat: 1 }, stats: { vigor: 40 } }, /* Mythic God */
    { id: 12, stats: { vigor: 20 } }, { id: 13, stats: { vigor: 20 } },
    { id: 20, parents: [10, 12], hatchBlock: 976000, stats: { vigor: 55 } },        /* God x Mythic after it rose: sealed */
    { id: 21, parents: [10, 13], hatchBlock: 974000, stats: { vigor: 20 } },        /* bred BEFORE #10 rose: not sealed */
    { id: 22, parents: [11, 12], hatchBlock: 976000, stats: { vigor: 30 } },        /* Mythic God x pet: not sealed */
    { id: 23, parents: [20, 13], hatchBlock: 977000, stats: { vigor: 38 } },        /* child of a sealed pet: sealed */
    { id: 24, parents: [23, 22], hatchBlock: 978000, stats: { vigor: 34 } },        /* grandchild: sealed */
    { id: 25, parents: [12, 13], hatchBlock: 978000, stats: { vigor: 20 } }];      /* plain: not sealed */
  const w = { pets: P.slice().reverse(), byId: {}, log: [] }; P.forEach(p => { w.byId[p.id] = p; }); return w; };
{ const w = mkW(), st = JSON.stringify(w.pets.map(p => p.stats));
  V._godSealSweep(w, B - 1); ok(!w.godSeal && !w.pets.some(p => p.godBlood), 'sweep below the gate: nothing marked');
  V._godSealSweep(w, B); const got = w.pets.filter(p => p.godBlood).map(p => p.id).sort((a, b) => a - b).join(',');
  ok(got === '20,23,24', 'sweep at the gate marks the God line only: ' + got + ' (want 20,23,24)');
  ok(w.godSeal === B && w.log.length === 1 && w.log[0].kind === 'godseal', 'it runs once and writes one log line: ' + (w.log[0] || {}).msg);
  V._godSealSweep(w, B + 1); ok(w.log.length === 1, 'never again after the gate block');
  ok(JSON.stringify(w.pets.map(p => p.stats)) === st, 'no stat changes'); }

V._setGodSealActivation(G0);
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
