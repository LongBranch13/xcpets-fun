#!/usr/bin/env node
/* SPECIAL CROSSES (Jake Dec 5 2026: Nephilim, Grigori, Lazarus, Ophan, Copium; chart https://claude.ai/artifact/9iLjSVyRXRruSm1VZ5h4Jf).
 * Dev tooling only. Never signs or broadcasts.   node tools/special-crosses-test.js
 * Checks: the gate is off (null) and nothing changes below it; from the gate the pair rule (a God + any Mythic, a God + a zombie; never a God
 * + a plain pet, two zombies or a zombie + a plain pet); which kind each pair's egg is (breed() writes p.xcross, Lazarus joins w.lazarus);
 * a dead Lazarus rises once by itself as a zombie (not when discarded); the Eternal War counts and sides of each kind. */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ME = 'bc1qspecialcrossowner000000000000000000000';
const G0 = 980000;

const GATE0 = V.crossesGate(); V._setCrossesActivation(null); /* every check below sets the gate it needs (the bundle sets the real block) */

/* 1. the pair rule */
const God = { id: 1, resurrected: { block: 974000 }, stage: 5, mythicCare: true }, Fallen = { id: 2, resurrected: { block: 974000 }, mythicGod: { seat: 0, fallen: { seat: 3, block: 978000 } }, stage: 5 },
  Myth = { id: 3, stage: 5 }, Plain = { id: 4, stage: 3 }, Zom = { id: 5, stage: 3, zombie: { raisedAt: 970000 } }, Zom2 = { id: 6, stage: 3, zombie: { raisedAt: 970000 } },
  SerA = { id: 7, stage: 3, art: { rareTier: 'seraph' } }, SerB = { id: 8, stage: 3, art: { rareTier: 'seraph' } };
const B = G0 + 10;
ok(V.resPairWhy(God, Myth, B) === V.RES_BREED_WHY && V.resPairWhy(God, Zom, B) === V.RES_BREED_WHY, 'gate off: a God + a Mythic or a zombie is still refused');
V._setCrossesActivation(G0);
ok(V.resPairWhy(God, Myth, G0 - 1) === V.RES_BREED_WHY, 'below the gate block: unchanged');
ok(V.resPairWhy(God, Myth, B) === null && V.resPairWhy(Myth, God, B) === null, 'a God + any Mythic: allowed (both orders)');
ok(V.resPairWhy(God, Plain, B) === 'a God breeds only with another God or a Mythic', 'a God + a plain pet: still refused');
ok(V.resPairWhy(God, Zom, B) === null && V.resPairWhy(Zom, God, B) === null, 'a God + a zombie: allowed (both orders)');
ok(V.resPairWhy(Zom, Plain, B) === 'a zombie breeds only with a God' && V.resPairWhy(Zom, Myth, B) === 'a zombie breeds only with a God', 'a zombie + a non-God: refused');
ok(V.resPairWhy(Zom, Zom2, B) === 'two zombies cannot breed', 'two zombies: refused');
ok(V.resPairWhy(God, Fallen, B) === null && V.resPairWhy(Plain, Myth, B) === null, 'God + God and two mortal pets: allowed as before');

/* 2. which kind each egg is */
const W = { byId: {}, war: null };
[God, Fallen, Myth, Plain, Zom, Zom2, SerA, SerB].forEach(p => { W.byId[p.id] = p; });
const xo = (a, b) => V.xcrossOf(W, a, b, B);
ok(xo(God, Myth) === 'nephilim' && xo(Myth, Fallen) === 'nephilim', 'God (Fallen too) x Mythic = Nephilim');
ok(xo(God, Zom) === 'lazarus' && xo(Zom, God) === 'lazarus', 'God x zombie = Lazarus');
ok(xo(God, Fallen) === 'grigori' && xo(Fallen, God) === 'grigori', 'God x Fallen God = Grigori');
const Fallen2 = Object.assign({}, Fallen, { id: 9 }); W.byId[9] = Fallen2;
ok(xo(Fallen, Fallen2) === null, 'two Fallen Gods: no new kind (their egg stays a Demon-born)');
ok(xo(SerA, SerB) === 'ophan', 'Seraph x Seraph = Ophan');
ok(xo(SerA, Plain) === null && xo(Plain, Myth) === null && xo(God, God) === null, 'every other pair: no new kind');
/* Copium: a Light-born (God-born or Seraph) x a Demon-born (egg of a Fallen God) */
const DB = { id: 10, stage: 3, parents: [2, 9], hatchBlock: 978500 }, GB = { id: 11, stage: 3, parents: [1, 12], hatchBlock: 978500 }, God2 = { id: 12, resurrected: { block: 974000 }, stage: 4 };
const GR = { id: 13, stage: 3, parents: [1, 2], hatchBlock: 978500, xcross: 'grigori' };
[DB, GB, God2, GR].forEach(p => { W.byId[p.id] = p; });
ok(xo(SerA, DB) === 'copium' && xo(DB, GB) === 'copium', 'Seraph or God-born x Demon-born = Copium');
ok(xo(SerA, GR) === null && xo(GR, DB) === null, 'a Grigori is neither Light-born nor Demon-born (no Copium)');
ok(V.xcrossOf(W, God, Myth, G0 - 1) === null, 'below the gate: no kind');

/* 3. breed() writes the kind on the egg (twins too); a Lazarus joins w.lazarus */
function play(list, tip) { const hashes = {}; list.forEach(r => { hashes[r.block_index] = fakeHash(r.block_index); }); for (let b = G0 - 200; b <= tip + 2; b++) hashes[b] = hashes[b] || fakeHash(b); return { w: V.replay(list, hashes, [], { tip: tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }), hashes }; }
const rows = [row(G0 - 100, ME, 0.00000001, 'pet:hi')];
for (let i = 0; i < 4; i++) rows.push(row(G0 - 90, ME, 69, 'pet:hatch'));
let { w } = play(rows, G0 + 1);
const mine = w.pets.filter(p => p.owner === ME);
ok(mine.length === 4, 'test world: 4 pets');
const [A, Bp, C, D] = mine;
A.resurrected = { block: G0 - 50 }; Bp.stage = 5; C.zombie = { raisedAt: G0 - 40 }; C.stage = 3;
const n0 = w.pets.length, k1 = V.breed(w, A, Bp, fakeHash(G0 + 1), 'cross-tx-1', G0 + 1, ME);
ok(k1.xcross === 'nephilim' && w.pets.length >= n0 + 1, 'breed(God, Mythic) -> egg #' + k1.id + ' is a Nephilim');
const tw = k1.twinOf && w.byId[k1.twinOf];
ok(!tw || tw.xcross === 'nephilim', 'a twin is the same kind');
const k2 = V.breed(w, A, C, fakeHash(G0 + 1), 'cross-tx-2', G0 + 1, ME);
ok(k2.xcross === 'lazarus' && (w.lazarus || []).indexOf(k2.id) >= 0, 'breed(God, zombie) -> egg #' + k2.id + ' is a Lazarus, on the rise list');
const k3 = V.breed(w, D, Bp, fakeHash(G0 + 1), 'cross-tx-3', G0 + 1, ME);
ok(!k3.xcross, 'breed(plain, Mythic) -> a normal egg');

/* 4. a dead Lazarus rises once by itself; a discarded one does not */
w.lazarus = [k2.id];
const far = G0 + 1 + 6 * 1008; /* the egg was never fed: well past any care window, so liveAt finds it dead */
V._crossSweep(w, far);
const L2 = w.byId[k2.id];
ok(L2.dead === false && L2.zombie && L2.zombie.lazarus === true && !L2.zombie.end, 'a Lazarus that starved rose by itself as a zombie (#' + k2.id + ')');
ok(w.cem.zombies.indexOf(k2.id) >= 0 && w.log.some(e => e.kind === 'lazarus' && e.petId === k2.id), 'it is on the zombie list and in the log');
ok(!(w.lazarus || []).length, 'it rose once: off the rise list');
V._crossSweep(w, far + 10);
ok(w.log.filter(e => e.kind === 'lazarus').length === 1, 'the sweep never raises it twice');

/* 5. Eternal War sides and counts */
if (V.warLock && V.WAR) {
  const Wd = { byId: {}, war: null }, mk = (id, x) => (Wd.byId[id] = { id, stage: 3, xcross: x });
  const rk = (x, s) => { const p = mk(100 + Object.keys(Wd.byId).length, x); const r = V.warRank ? V.warRank(Wd, p) : null; return { s: V.warLock(Wd, p), r }; };
  const o = rk('ophan'), l = rk('lazarus'), ne = rk('nephilim'), g = rk('grigori'), c = rk('copium');
  ok(o.s === 'L' && l.s === 'L', 'war: Ophan and Lazarus fight for the Light');
  ok(ne.s === null && g.s === null && c.s === null, 'war: Nephilim, Grigori and Copium are free (the owner picks the side)');
  ok(V.WAR.RANK_N.ophan === 7 && V.WAR.RANK_N.grigori === 7 && V.WAR.RANK_N.nephilim === 5 && V.WAR.RANK_N.lazarus === 5 && V.WAR.RANK_N.copium === 3, 'war counts: Ophan x7, Grigori x7, Nephilim x5, Lazarus x5, Copium x3');
  if (o.r) ok(o.r.k === 'ophan' && l.r.k === 'lazarus' && ne.r.k === 'nephilim' && g.r.k === 'grigori' && c.r.k === 'copium', 'war ranks name each kind');
}
V._setCrossesActivation(GATE0);
console.log(fails ? fails + ' FAILED' : 'special-crosses-test: all passed');
process.exit(fails ? 1 : 0);
