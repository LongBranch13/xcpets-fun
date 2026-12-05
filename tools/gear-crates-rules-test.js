#!/usr/bin/env node
/* GEAR CRATES rules (Dec 4 2026, Jake: "Yes, after gear clean-up"; for the daily rules bundle). node tools/gear-crates-rules-test.js
 * Checks: off until ACTIVATE_GEAR_CRATE_BLOCK; a daily crate gives either a stash piece for the strongest pet's empty slot or Gear Dust
 * (x3 on a chest day), about CRATE_PIECE_PCT% pieces over many hashes, the same hash gives the same crate; a boss crate gives each top-3 pet's
 * owner one Rare-or-better stash piece, about BOSS_LEG_PCT% Legendary; dead pets get none; nothing is put on a pet. */
'use strict';
const { load } = require('./lib/load-rules');
const V = load().V2Rules, C = V.CRATE;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(V.crateGate() === null ? !V.crateOn(999999999) : Number.isInteger(V.crateGate()) && !V.crateOn(V.crateGate() - 1), 'the gate in the code: ' + V.crateGate() + ' (null until the bundle sets it; off below it)');
V._setGearCrateActivation(980000); ok(V.crateOn(980000) && !V.crateOn(979999), 'on from its block only');
const SL = ['head', 'hand', 'body', 'back', 'face', 'feet'];
const mkW = () => { const pets = [{ id: 1, owner: 'A', species: 'kek', tier: 1, stage: 3, stats: { vigor: 9, spark: 9, grit: 9, zoom: 9, luck: 9 }, openSlots: SL.slice() },
  { id: 2, owner: 'A', species: 'kek', tier: 2, stage: 4, stats: { vigor: 30, spark: 30, grit: 30, zoom: 30, luck: 30 }, openSlots: SL.slice() },
  { id: 3, owner: 'A', species: 'kek', tier: 3, stage: 5, dead: true, stats: { vigor: 99, spark: 99, grit: 99, zoom: 99, luck: 99 }, openSlots: SL.slice() },
  { id: 4, owner: 'B', species: 'wizard', tier: 1, stage: 3, stats: { vigor: 5, spark: 5, grit: 5, zoom: 5, luck: 5 }, openSlots: SL.slice() }];
  const w = { tip: 980100, pets, byId: {}, items: {}, nextItem: 1, dust: {}, log: [] }; pets.forEach(p => { w.byId[p.id] = p; }); return w; };
const hx = i => require('crypto').createHash('sha256').update('t' + i).digest('hex');
ok(V.cratePet(mkW(), 'A').id === 2, 'the strongest LIVING hatched pet gets the crate piece (the dead 99s pet does not)');
let pieces = 0, dust = 0, w0 = mkW(); const N = 600;
for (let i = 0; i < N; i++) { const w = mkW(), c = V._dailyCrate(w, 'A', 980101, hx(i), 'tx' + i, null);
  if (c.kind === 'piece') { pieces++; const g = w.items[c.gid]; if (!(g && g.owner === 'A' && g.stashed === 1 && g.on == null && c.petId === 2)) { ok(false, 'piece ' + i + ' in the stash for #2'); break; } }
  else { dust++; if (c.dust !== C.DUST || w.dust.A !== C.DUST) { ok(false, 'dust ' + i); break; } } }
ok(Math.abs(pieces / N * 100 - C.PIECE_PCT) < 4, 'about ' + C.PIECE_PCT + '% pieces: ' + pieces + ' of ' + N);
ok(pieces + dust === N, 'every crate is a piece or Dust');
const a1 = V._dailyCrate(mkW(), 'A', 980101, hx(5), 'tx5', null), a2 = V._dailyCrate(mkW(), 'A', 980101, hx(5), 'tx5', null); ok(JSON.stringify(a1) === JSON.stringify(a2), 'same hash, same crate');
let dd = null; for (let i = 0; i < 50 && !dd; i++) { const w = mkW(), c = V._dailyCrate(w, 'A', 980101, hx(i), 'tx' + i, 'gold'); if (c.kind === 'dust') dd = c; } ok(dd && dd.dust === C.DUST * C.CHEST_X, 'chest day: Dust x' + C.CHEST_X);
const noPets = { tip: 1, pets: [], byId: {}, items: {}, nextItem: 1, dust: {}, log: [] }; let allDust = true; for (let i = 0; i < 80; i++) { if (V._dailyCrate(noPets, 'Z', 980101, hx(i), 'tx' + i, null).kind !== 'dust') allDust = false; } ok(allDust, 'no hatched pet: always Dust');
let leg = 0, rare = 0, M = 300;
for (let i = 0; i < M; i++) { const w = mkW(), R = { n: 7, order: [2, 1, 4, 3], dmg: { 2: 50, 1: 40, 4: 30, 3: 20 } }, out = V._bossCrates(w, R, hx(i), 980200);
  out.forEach(c => { const g = w.items[c.gid]; if (g.tier >= 3) leg++; else if (g.tier === 2) rare++; else ok(false, 'boss crate below Rare: ' + g.item); if (g.on != null || g.stashed !== 1) ok(false, 'boss crate piece worn'); });
  if (i === 0) ok(out.length === 3 && out.map(c => c.petId).join(',') === '2,1,4' && out[2].owner === 'B' && w.log.some(l => /boss crates/.test(l.msg)), 'top 3 by damage get one each (the 4th does not), with a log line'); }
ok(leg + rare === M * 3 && leg / (M * 3) * 100 >= C.BOSS_LEG_PCT - 4, 'boss crates Rare or better; a ' + C.BOSS_LEG_PCT + '% roll is a sure Legendary, the rest use the lucky meter\'s Rare+ pool: ' + leg + ' of ' + (M * 3) + ' Legendary');
const wd = mkW(), Rd = { n: 8, order: [3, 2], dmg: { 3: 99, 2: 1 } }; const od = V._bossCrates(wd, Rd, hx(1), 980300); ok(od.length === 1 && od[0].petId === 2, 'a dead top pet gets no crate');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
