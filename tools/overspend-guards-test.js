#!/usr/bin/env node
/* Overspend guards (Dec 3 2026 flow audit, after Evan's 8,625 XCPETS Resurrection pledge). Dev tooling only, no replay.
 *  1. V2Spend.big: a 1,000+ XCPETS burn that is 10%+ of the wallet (or any 1,000+ burn while the balance is unread) is "big" (the confirm sheet asks twice);
 *     a whale's routine burn under 10% and a burn larger than the balance (the not-enough warning speaks) are not.
 *  2. V2Spend.pick: best value per XCPETS first, stops when the next unit buys under stopAt x the first unit's value per XCPETS, at a cap, a budget, or
 *     when a capped curve adds nothing. Evan's case: 1,000 Commons/Uncommons/Rares vs Legendaries at the same price per pet.
 *  3. Pool Dip: a pet that used every lifetime breed is refused (a dip only shortens the breed cooldown), in the pool sheet and in dipGo (DIP ALL).
 *  4. Raid: V2Raid.need = XCPETS a plain hit needs to finish the boss (never below the raid minimum); the rules count no damage past the HP left.
 *   node tools/overspend-guards-test.js */
'use strict';
const L = require('./lib/load-rules');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const fs = require('fs'), path = require('path'), vm = require('vm');
const c = L.load(['js/v2-spend.js', 'js/v2-quest-clarity.js', 'js/v2-motel-match.js']), V = c.V2Rules, S = c.V2Spend;
c.document.head = { appendChild() {} }; c.document.readyState = 'complete'; /* v2-raid.js adds its style tag and boots at load */
vm.runInContext(fs.readFileSync(path.join(L.ROOT, 'js/v2-raid.js'), 'utf8'), c, { filename: 'js/v2-raid.js' });

/* 1. big */
ok(S.big(999, 0) === null, 'under 1,000 XCPETS is never big');
ok(S.big(8625, 0) && S.big(8625, 0).pct === 0, 'balance unread: a 1,000+ burn is big');
ok(S.big(8625, 40000) && S.big(8625, 40000).pct === 22, '8,625 of a 40,000 wallet is big (22%)');
ok(S.big(8625, 1000000) === null, 'a whale burning under 10% of the wallet signs with one tap');
ok(S.big(8625, 5000) === null, 'more than the balance: the not-enough warning speaks instead');

/* 2. pick: Evan's halo, each pet the same 8.625 XCPETS, a Common 1 point, an Uncommon 3, a Rare 8, a Legendary 33; chance 0.05 + 0.6·P/(P+100) */
const pets = []; for (let i = 0; i < 690; i++) pets.push({ t: 0, pts: 1 }); for (let i = 0; i < 197; i++) pets.push({ t: 1, pts: 3 }); for (let i = 0; i < 113; i++) pets.push({ t: 2, pts: 8 }); for (let i = 0; i < 70; i++) pets.push({ t: 3, pts: 33 });
const chance = P => 0.05 + 0.6 * P / (P + 100);
const r = S.pick(pets, { cost: () => 8.625, points: u => u.pts, value: chance });
ok(r.take.length > 0 && r.take.slice(0, 70).every(u => u.t === 3), 'Legendaries go first (most chance per XCPETS)');
ok(r.stop === 'ratio' && r.take.length < 200, 'stops once the next pet buys under a tenth of the average chance per XCPETS so far (took ' + r.take.length + ', ' + r.cost + ' XCPETS)');
ok(chance(r.points) > 0.55, 'still reaches most of the chance (' + (chance(r.points) * 100).toFixed(1) + '%)');
const all = S.pick(pets, { cost: () => 8.625, points: u => u.pts, value: chance, stopAt: 0, flatAt: 0 });
ok(all.take.length === pets.length && r.cost < all.cost / 5, 'taking everything costs ' + all.cost + ' XCPETS vs ' + r.cost + ' for the value-first pick');
ok(S.pick(pets, { cost: () => 8.625, points: u => u.pts, cap: 10 }).stop === 'cap', 'cap stops the pick');
ok(S.pick(pets, { cost: () => 8.625, points: u => u.pts, budget: 100 }).cost <= 100, 'budget stops the pick');
ok(S.pick(pets, { cost: () => 1, points: u => u.pts, value: P => Math.min(P, 100), stopAt: 0, flatAt: 0 }).stop === 'zero', 'a capped curve stops when a unit adds nothing');
ok(/^3 pets · /.test(S.label({ take: [1, 2, 3], cost: 25.875 }, 'pet')) && /25\.875 XCPETS/.test(S.label({ take: [1, 2, 3], cost: 25.875 }, 'pet')), 'label shows count and XCPETS');

/* 3. Pool Dip at the breed cap */
const ME = 'bc1qme', b = Math.max(V.dipGate(), V.ACTIVATE_BREEDING_V2_BLOCK || 0) + 5000, tip = b - 1;
const pet = (id, o) => Object.assign({ id, owner: ME, species: 'pepe', tier: 1, stage: 3, care: 500, lastFed: tip, born: tip - 5000, stats: { vigor: 5, spark: 5, grit: 5, zoom: 5, luck: 5 }, name: 'P' + id, feedDays: {}, hatchBlock: tip - 5000 }, o);
const dp = [pet(1, { lastBreed: b - 10, breedsV2: 2 }), pet(2, { lastBreed: b - 10, breedsV2: V.BREED_CAP_V2 })], w = { tip, pets: dp, byId: { 1: dp[0], 2: dp[1] } };
let sent = null; const toasts = [];
c.V2UI = { ME, S: () => ({ tip }), mine: ww => ww.pets.filter(p => p.owner === ME), myPendingTags: () => [], confirmPlans: (t, plans) => { sent = plans; }, toast: m => toasts.push(m) };
c.V2Mock = { world: () => w, state: () => ({ tip }), ME };
const rows = c.V2Matchmaker.dipRows(w), st = {}; rows.forEach(x => { st[x.p.id] = x.st; });
ok(st[1] === 'go' && st[2] === 'no', 'pool sheet: a pet at its breed cap can’t dip (got ' + JSON.stringify(st) + ')');
c.V2QuestClarity.dipGo([1, 2]); ok(sent && sent.map(p => p.tag).join() === 'pet:dip:1', 'DIP ALL sends only the pet that can still breed');
sent = null; c.V2QuestClarity.dipGo(2); ok(!sent && /breeding cap/.test(toasts[toasts.length - 1] || ''), 'a capped pet alone is refused before the sheet');

/* 4. Raid overkill */
const rw = { tip, pets: [], byId: {} }, rb = tip + 1, hp = { boss: { name: 'Boss' }, left: 1200 }, rp = { id: 9, stage: 3, tier: 2 }, m = V.raidMult(rp);
const nd = c.V2Raid.need(rw, rb, hp, rp), min = V.raidPlan(0, rw, rb, 0).amount;
ok(nd >= min && Math.floor(nd * m / 100) >= 1200 && Math.floor((nd - 1) * m / 100) < 1200 + m / 100, 'need = the smallest whole burn whose plain hit finishes 1,200 HP (got ' + nd + ' at ×' + m / 100 + ')');
ok(c.V2Raid.need(rw, rb, { left: 1, boss: {} }, rp) === min, 'never below the raid minimum');
ok(c.V2Raid.need(rw, rb, { left: 0, boss: {} }, rp) === null, 'a beaten boss needs nothing');
console.log(`overspend-guards: ${fails ? fails + ' failed' : 'ok'}`); process.exit(fails ? 1 : 0);
