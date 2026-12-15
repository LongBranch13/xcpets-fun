#!/usr/bin/env node
/* Rarity of pets newer than the published base (Dec 14 2026, a player: egg 357031 Chezumi showed "Rarity 35.3 · 1 in 42.8B" on its card
 * and "34.3 · 1 in 20.6B" on its pet page once it had hatched). Fast pages grade trait rarity against the whole game's counts (summary.psBase),
 * which the server makes at its own block every 6 blocks. A pet bred after that block was not in the counts: its Frosted tips throwback
 * counted the 2 older pets with it, not the 4 there really were (it and its twin), so it read twice as rare until the next base.
 * Checks, on a toy world:
 *   1. a wallet's fast world graded against an OLDER base gives the full world's rarity (bits and each trait's "1 in N") for its new pets
 *      (when the wallet holds every pet newer than the base), sync, async and rarityAll alike,
 *   2. a base made at the world's own block is unchanged by this (no pet is newer than it),
 *   3. a pet changed in place (js/v2-split.js diffInPlace bumps w._rev) is graded again: the cached answer is not reused.
 *   node tools/pet-score-fresh-test.js */
'use strict';
const PS = require('../js/pet-score.js');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; };
const V = { petThresholds: () => [0, 10, 100, 1000, 10000, 69069], itemView: () => ({}) };
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r = rng(11), pick = a => a[Math.floor(r() * a.length)];
const T0 = 980060, T1 = 980070;
const pets = [];
for (let id = 1; id <= 300; id++) {
  const st = {}; ['vigor', 'spark', 'grit', 'zoom', 'luck'].forEach(k => { st[k] = 1 + Math.floor(r() * 20); });
  pets.push({ id, name: 'P' + id, species: pick(['pepe', 'kek', 'bobo']), owner: id > 290 ? 'bc1qme' : pick(['bc1qa', 'bc1qb', 'bc1qme']), tier: 1, care: Math.floor(r() * 9000), stats: st,
    hatchBlock: id > 290 ? T0 + 1 + (id % 5) : 979000 + id, art: { eyes: pick(['big', 'small']), pattern: pick(['plain', 'stripes']), background: pick(['blue', 'xcp']), cheeks: pick([true, false, 'freckles']) } });
}
/* the throwback: 2 old pets have it, then two twins are bred after the base (like pets 357031 and 357032) */
pets[10].shows = 'frost'; pets[20].shows = 'frost'; pets[294].shows = 'frost'; pets[295].shows = 'frost';
const by = l => { const m = {}; l.forEach(p => { m[p.id] = p; }); return m; };
const FULL = { tip: T1, pets, byId: by(pets), items: {}, itemList: [], mythicOwners: {} };
const OLD = pets.filter(p => p.hatchBlock <= T0), OLDW = { tip: T0, pets: OLD, byId: by(OLD), items: {}, itemList: [], mythicOwners: {} };
const baseOld = JSON.parse(JSON.stringify(PS.basis(OLDW, { rules: V }))), baseNow = JSON.parse(JSON.stringify(PS.basis(FULL, { rules: V })));
const mine = pets.filter(p => p.owner === 'bc1qme').map(p => JSON.parse(JSON.stringify(p)));
const fast = base => ({ tip: T1, pets: mine.map(p => JSON.parse(JSON.stringify(p))), byId: null, items: {}, itemList: [], mythicOwners: {}, _view: true, _psBase: base });
const full = PS.compute(FULL, { rules: V });
const near = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
function check(name, res) {
  let bad = 0, ex = '';
  mine.forEach(p => { const a = full.byId[p.id], b = res.byId[p.id]; if (!a || !b) { bad++; ex = ex || '#' + p.id + ' missing'; return; }
    if (!near(a.rarityBits, b.rarityBits) || a.traitOneIn.some((x, i) => !near(x, b.traitOneIn[i]))) { bad++; ex = ex || '#' + p.id + ' full ' + a.rarityBits.toFixed(3) + ' fast ' + b.rarityBits.toFixed(3); } });
  ok(!bad, name + ': ' + mine.length + ' pets graded like the full world' + (bad ? ' (' + bad + ' differ, e.g. ' + ex + ')' : ''));
}
(async () => {
  const t = full.byId[296]; ok(t && near(t.traitOneIn[6], 300 / 4), 'the twin\'s throwback is 1 in 75 in the full world (4 of 300 pets)');
  const wOld = fast(baseOld); wOld.byId = by(wOld.pets);
  check('older base, sync', PS.compute(wOld, { rules: V }));
  const asy = await new Promise(res => PS.computeAsync(wOld, { rules: V }, res)); check('older base, async', asy);
  const ra = PS.rarityAll(wOld), rb = {}; ra.forEach(x => { rb[x.id] = x; });
  ok(mine.every(p => near(rb[p.id].bits, full.byId[p.id].rarityBits)), 'older base, rarityAll (trait board) matches the full world');
  const wNow = fast(baseNow); wNow.byId = by(wNow.pets);
  check('base at the world\'s own block', PS.compute(wNow, { rules: V }));
  /* 3: in-place change */
  const w = fast(baseNow); w.byId = by(w.pets); const g1 = PS.get(w), s1 = g1.byId[296].score;
  const p = w.byId[296]; p.care = 69069; p.ascended = true; w._rev = (w._rev | 0) + 1;
  const g2 = PS.get(w); ok(g2 !== g1 && g2.byId[296].score !== s1, 'a pet changed in place (w._rev) is graded again (' + s1 + ' -> ' + g2.byId[296].score + ')');
  ok(PS.get(w) === g2, 'nothing changed: the kept grading is reused');
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
