#!/usr/bin/env node
/* pet-filter-order (Dec 6 2026, sort + filter audit follow-up; display only, replay SAME). Three fixes in the shared pet filter:
 *  1. V2Rules.petFilterSort 'cost' / '-cost' groups listings by currency (XCPETS, then XCP, then any other asset by name) and sorts by price
 *     inside it: 1 XCP is not 1 XCPETS. Rows with no listing go last.
 *  2. The tier filter '0'-'3' matches a pet's base rarity (a Mythic Legendary and a Legendary God stay Legendary); 'M' / 'G' still pick
 *     Mythics / Gods. The 'rarity' sort follows XcFind.rank (js/xc-find.js): Mythic God 6, God 5, Mythic 4, then the tier.
 *  3. The Token Press picker's pets come from V2Own.ownerPets, kept per V2Own.stamp, so a filter change never walks every pet in the world.
 * Hand-made pets and listings; no chain, no replay. */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib/load-rules');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const c = L.load(), V = c.V2Rules;
const pm = (id, o) => Object.assign({ id, species: 'pepe', tier: 1, stage: 2, owner: 'bc1qme', stats: { vigor: 10, spark: 10, grit: 10, zoom: 10, luck: 10 }, hatchBlock: 900000 + id, parents: null }, o);

/* 1. cost sort by currency, then price */
{ const S = (id, asset, price) => ({ n: id, petId: id, seller: 'bc1qme', asset, price, expire: 1e7, status: 'open' });
  const rows = [[1, 'XCP', 5e8], [2, 'XCPETS', 100e8], [3, 'XCP', 1e8], [4, 'XCPETS', 2e8], [5, 'PEPECASH', 1e8], [6, 'BITCORN', 9e8]].map(r => ({ p: pm(r[0]), S: S(r[0], r[1], r[2]) }));
  rows.push({ p: pm(7) }); /* no listing */
  const w = { byId: {}, pets: rows.map(x => x.p), listings: rows.filter(x => x.S).map(x => x.S), items: {} };
  rows.forEach(x => { w.byId[x.p.id] = x.p; });
  const ids = s => V.petFilterSort(rows, s).map(x => x.p.id).join(',');
  ok(ids('cost') === '4,2,3,1,6,5,7', 'cost: XCPETS low->high, then XCP low->high, then other assets by name, no listing last (got ' + ids('cost') + ')');
  ok(ids('-cost') === '2,4,1,3,6,5,7', '-cost: same currency order, high price first inside each (got ' + ids('-cost') + ')');
  { const g = V.petFilter(w, rows.filter(x => x.S), { sort: 'cost', cur: 'XCP' }, 100).map(x => x.p.id).join(','); ok(g === '3,1', 'cost + currency filter: XCP only, low first (got ' + g + ')'); }
  /* the old number line put 1 XCP (#3) next to 2 XCPETS (#4): never mixed now */
  const cur = V.petFilterSort(rows, 'cost').filter(x => x.S).map(x => x.S.asset);
  ok(cur.every((a, i) => !i || a === cur[i - 1] || cur.indexOf(a) === i), 'cost: each currency is one block, never interleaved');
  ok(ids('nope') === rows.map(x => x.p.id).join(','), 'unknown sort keeps the order'); }

/* 2. tier filter keeps Mythics / Gods of that tier; rarity sort = XcFind.rank */
{ const leg = pm(10, { tier: 3, stage: 4 }), mythLeg = pm(11, { tier: 3, stage: 5, mythicCare: 1 }), godLeg = pm(12, { tier: 3, stage: 5, resurrected: 1 }),
    mgLeg = pm(13, { tier: 3, stage: 5, resurrected: 1, mythicGod: { seat: 1 } }), mythCom = pm(14, { tier: 0, stage: 5 }), com = pm(15, { tier: 0, stage: 3 }),
    rare = pm(16, { tier: 2 }), artTier = pm(17, { tier: 1, art: { tierIndex: 3 } });
  const all = [leg, mythLeg, godLeg, mgLeg, mythCom, com, rare, artTier], xs = all.map(p => ({ p })), w = { byId: {}, pets: all, listings: [], items: {} };
  all.forEach(p => { w.byId[p.id] = p; });
  const F = f => V.petFilter(w, xs, f, 100).map(x => x.p.id).join(',');
  ok(F({ tier: '3' }) === '10,11,12,13,17', 'Legendary keeps Mythic Legendaries, Legendary Gods and Mythic Gods (got ' + F({ tier: '3' }) + ')');
  ok(F({ tier: '0' }) === '14,15', 'Common keeps a Mythic Common (got ' + F({ tier: '0' }) + ')');
  ok(F({ tier: '2' }) === '16' && F({ tier: '1' }) === '', 'Rare / Uncommon match the base rarity (art.tierIndex first, like XcFind.baseTier)');
  ok(F({ tier: 'M' }) === '11,14', 'Mythic = Mythics that are not Gods (got ' + F({ tier: 'M' }) + ')');
  ok(F({ tier: 'G' }) === '12,13', 'Gods = every God, Mythic Gods too (got ' + F({ tier: 'G' }) + ')');
  ok(F({ sort: 'rarity' }) === '13,12,11,14,10,17,16,15', 'rarity: Mythic God, God, Mythics, Legendary, Rare, Common (got ' + F({ sort: 'rarity' }) + ')');
  /* same order as the pages' XcFind.rank (loaded after the rules, so it reads V2Rules.isRes / isMythic like on a page) */
  const vm = require('vm'); vm.runInContext(fs.readFileSync(path.join(L.ROOT, 'js', 'xc-find.js'), 'utf8'), c, { filename: 'js/xc-find.js' });
  const X = c.XcFind, byX = all.slice().sort(X.rarer).map(p => p.id).join(',');
  ok(byX === F({ sort: 'rarity' }), 'rarity sort = XcFind.rarer (' + byX + ')');
  ok(all.every(p => X.rank(p) === (p.mythicGod ? 6 : V.isRes(p) ? 5 : V.isMythic(p) ? 4 : X.baseTier(p))), 'XcFind God = V2Rules.isRes, Mythic = V2Rules.isMythic');
  /* the tier drawer still offers Common..Legendary + Mythic + Gods */
  const pf = fs.readFileSync(path.join(L.ROOT, 'js', 'v2-pet-filter.js'), 'utf8');
  ok(/\['M', 'Mythic'\]/.test(pf) && /\['G', V\.GOD_PLURAL/.test(pf), 'filter drawer still offers Mythic and Gods'); }

/* 3. Token Press picker: the wallet's own pets, kept per stamp (run the real pressFree / pressable with stubs) */
{ const src = fs.readFileSync(path.join(L.ROOT, 'js', 'v2-sales.js'), 'utf8');
  const fn = name => { const i = src.indexOf('  function ' + name + '('); return i < 0 ? '' : src.slice(i, src.indexOf('\n', i)); };
  const now = (() => { const i = src.indexOf('  function pressPickNow('); return i < 0 ? '' : src.slice(i, src.indexOf('\n  function ', i + 10)); })();
  ok(fn('pressFree') && fn('pressable'), 'pressFree / pressable found');
  ok(now && !/\bW\.pets\b/.test(now) && /pressFree\(\)/.test(now), 'pressPickNow reads pressFree(), never W.pets');
  const Own = require('../js/v2-own.js');
  const me = 'bc1qme', other = 'bc1qother', pets = [];
  for (let i = 1; i <= 2000; i++) pets.push(pm(i, { owner: i % 100 ? other : me }));
  pets[199].dead = 1; /* #200 is mine but dead */
  let reads = 0; const W = { pets: new Proxy(pets, { get(t, k) { if (/^\d+$/.test(String(k))) reads++; return t[k]; } }), byId: {}, tip: 980000 };
  pets.forEach(p => { W.byId[p.id] = p; });
  let asked = 0; const Vs = { sellStep: () => { asked++; return 'mint'; }, deedWhy: () => '', giveLocks: () => '' };
  const mk = new Function('V2Own', 'V', 'W', 'ME', 'TIP', fn('pressable') + '\n' + fn('pressFree') + '\nreturn pressFree;');
  const pressFree = mk(Own, Vs, W, me, 979999);
  const a = pressFree(), r1 = reads, q1 = asked;
  ok(a.length === 19 && a.every(p => p.owner === me && !p.dead), 'press list = my living pets (' + a.length + ')');
  ok(q1 === 19, 'rules checks asked only for my living pets (' + q1 + ' of 2000)');
  for (let k = 0; k < 5; k++) pressFree(); /* five filter changes */
  ok(reads === r1 && asked === q1, 'filter changes reuse the list: no pet read again (' + (reads - r1) + ' reads, ' + (asked - q1) + ' checks)');
  W.tip++; const b = pressFree();
  ok(asked > q1 && b.length === 19, 'a new block rebuilds the list'); }

console.log('pet-filter-order-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
