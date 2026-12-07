#!/usr/bin/env node
/* Breeding endgame (Dec 4 2026, display only): js/v2-breed-endgame.js. node tools/breed-endgame-test.js
 * Checks the pure parts: ancestors() walks parents (0 = mint, null = not loaded), purebred() counts full same-species generations,
 * descendants() walks children with a cap and finds the strongest living one, dream() gives the rules' own baby for a hash
 * (same hash = same baby, species from the parents, no baby for a special 1 of 1 pair), the 👑 Best Legendaries sort puts Legendaries first. */
'use strict';
const { load } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
globalThis.V2Rules = V;
const BE = require('../js/v2-breed-endgame.js'), PS = require('../js/v2-pet-sort.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const st = (n) => ({ vigor: n, spark: n, grit: n, zoom: n, luck: n });
const pet = (id, sp, par, kids, o) => Object.assign({ id, species: sp, tier: 1, stage: 3, stats: st(10), parents: par, children: kids || [] }, o || {});
const pets = [pet(1, 'kek', [], [3]), pet(2, 'kek', [], [3]), pet(3, 'kek', [1, 2], [5, 6]), pet(4, 'kek', [], [5]), pet(5, 'kek', [3, 4], [7]), pet(6, 'kek', [3, 9], [], { stats: st(40) }),
  pet(7, 'kek', [5, 5], [], { dead: true, stats: st(90) }), pet(8, 'wizard', [], [])];
const w = { pets, byId: {} }; pets.forEach(p => { w.byId[p.id] = p; });
const L = BE.ancestors(w, 5, 3);
ok(JSON.stringify(L[1]) === '[3,4]' && JSON.stringify(L[2]) === '[1,2,0,0]', 'ancestors: parents, then grandparents (0 = minted, no parents)');
ok(JSON.stringify(BE.ancestors(w, 6, 2)[2]) === '[1,2,null,null]', 'ancestors: a parent not loaded yet shows as null (fetched later)');
ok(BE.purebred(w, BE.ancestors(w, 5, 1)) === 1, 'purebred: one full kek generation');
ok(BE.purebred(w, L) === 1, 'purebred: stops where a minted (missing) grandparent breaks the line');
w.byId[8].species = 'wizard'; pets[3].species = 'wizard';
ok(BE.purebred(w, BE.ancestors(w, 5, 1)) === 0, 'purebred: a wizard parent makes it 0');
pets[3].species = 'kek';
const D = BE.descendants(w, 3, 50);
ok(D.n === 3 && D.gens.length === 2 && D.best && D.best.id === 6, 'descendants: 3 over 2 generations, strongest LIVING one (the dead 90s pet is skipped)');
ok(BE.descendants(w, 3, 1).n === 1, 'descendants: capped');
const A = pet(11, 'kek', [], [], { tier: 2 }), B = pet(12, 'kek', [], [], { tier: 3 }), b = 980000, hx = 'ab'.repeat(32);
const d1 = BE.dream(A, B, b, hx), d2 = BE.dream(A, B, b, hx), d3 = BE.dream(A, B, b, 'cd'.repeat(32));
ok(d1 && JSON.stringify(d1) === JSON.stringify(d2), 'dream: the same hash gives the same baby');
ok(d1.species === 'kek' && d1.tier >= 2 && d1.tier <= 3 && d1.power > 0, 'dream: a kek pair makes a kek between the parents\' tiers');
const c = V.breedChild(hx, A, B, b); ok(c.tier === d1.tier && c.species === d1.species, 'dream: the rules\' own breedChild decides it');
ok(d3 != null, 'dream: another hash also gives a baby');
const sp = (V.CONTEST_SPECIES || []).concat(Object.keys(V.CONTEST || {}))[0];
if (V.isContestSp && sp && V.isContestSp(sp)) ok(BE.dream(pet(13, sp, []), A, b, hx) === null, 'dream: no preview for a special 1 of 1 pair');
const legs = [pet(21, 'kek', [], [], { tier: 3, stats: st(5) }), pet(22, 'kek', [], [], { tier: 1, stats: st(99) }), pet(23, 'kek', [], [], { tier: 3, stats: st(50) })];
if (PS && PS.comparator) { const s = legs.slice().sort(PS.comparator('bestleg')); ok(s[0].id === 23 && s[1].id === 21 && s[2].id === 22, '👑 Best Legendaries: strongest Legendary first, then other Legendaries, then the rest'); }
else ok(!!PS, 'v2-pet-sort loads in node');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
