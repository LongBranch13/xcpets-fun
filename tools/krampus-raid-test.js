#!/usr/bin/env node
/* KRAMPUS RAID + NAUGHTY LIST (Kekmas Season 1, Jake Dec 1 2026). node tools/krampus-raid-test.js
 * Checks: Krampus is the boss of the last non-event raid of a Kekmas season (Season 1: raid 9) and of no other raid; the random boss list is unchanged;
 * a real replay of a beaten Krampus gives every wallet that hit him a Santa hat (Rare) and the lucky drop + killing blow a Lump of Coal (Legendary),
 * all in the stash, never in a roll pool; wearing both = the Naughty List set; an escaped Krampus gives nothing; gate off = the usual random boss. */
'use strict';
const fs = require('fs'), path = require('path');
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

/* 1) schedule */
const S1 = V.SEASON.TABLE[0], kr = [];
for (let k = 1; k <= 60; k++) if (V.krampusAt(V.raidOpenOf(k))) kr.push(k);
ok(kr.length === 1 && kr[0] === 9 && V.raidOpenOf(9) === 981074 && S1.id === 'kekmas', 'Krampus = raid 9 only (opens 981,074, inside Season 1; raid 10 is Blockschild): ' + kr.join(', '));
ok(V.raidBossFor(V.raidOpenOf(9), fakeHash(1)).id === 'krampus' && V.raidBossFor(V.raidOpenOf(10), fakeHash(1)).id === 'blockschild', 'raid 9 boss Krampus, raid 10 still Lord Blockschild');
ok(V.RAID_BOSSES.length === 13 && !V.RAID_BOSSES.some(B => B.id === 'krampus'), 'the random boss list is unchanged (13, no Krampus)');
ok(V.raidBossById('krampus') === V.RAID_KRAMPUS && V.RAID_KRAMPUS.art === 'KRAMPUSPEPE', 'raidBossById finds Krampus');
ok(fs.existsSync(path.join(__dirname, '..', 'img', 'raids', 'KRAMPUSPEPE.png')), 'img/raids/KRAMPUSPEPE.png is there');
const set = V.GEAR_SETS.filter(s => s.key === 'naughty')[0];
ok(set && set.items.join() === 'kx-santa-hat,kx-coal' && set.need === 2, 'Naughty List set: Santa hat + Lump of Coal');
const hat = V.itemOf('kx-santa-hat'), coal = V.itemOf('kx-coal');
ok(hat && hat.slot === 'head' && hat.tier === 2 && hat.noRoll && coal && coal.slot === 'hand' && coal.tier === 3 && coal.legendary && coal.noRoll, 'Santa hat = Rare Headwear, Coal = Legendary Grip, neither rolls');
ok(ctx.V2Gear.KX_GEAR.every(x => ctx.BonusGear && true) && ctx.V2Gear.KX_GEAR.length === 2, 'V2Gear has both maps (render only)');

/* 2) a real replay: a small Kekmas season whose Krampus raid opens 3,024 blocks in */
const S = 990000, BIG = 9e6, A = 'bc1qkrampusaaaa' + 'x'.repeat(26), B = 'bc1qkrampusbbbb' + 'x'.repeat(26), C = 'bc1qkrampuscccc' + 'x'.repeat(26);
const keep = { raid: V.raidGate(), seasons: V.seasonsGate(), table: V.SEASON.TABLE.slice(), kx: V.kekmasGate() };
V._setRaidActivation(S); V._setSeasonsActivation(S); V._setSeasonTable([{ n: 1, id: 'kekmas', start: S }]);
const KO = [1, 2, 3, 4].map(V.raidOpenOf).filter(o => V.krampusAt(o));
ok(KO.length === 1 && KO[0] === S + 3024, 'test season: Krampus opens at ' + KO[0]);
const K = S + 3024;
function play(rows, tip) { const hashes = {}; for (let b = S - 10; b <= tip + 10; b++) hashes[b] = fakeHash(b); return V.replay(rows, hashes, [], { tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
function world(kill) {
  const r = [row(K + 1, A, 69, 'pet:hatch'), row(K + 1, B, 69, 'pet:hatch'), row(K + 1, C, 69, 'pet:hatch')];
  let w = play(r.slice(), K + 2), idOf = a => w.pets.filter(p => p.owner === a)[0].id; const ia = idOf(A), ib = idOf(B), ic = idOf(C); w = null;
  r.push(row(K + 2, A, 690, 'pet:feed:' + ia), row(K + 2, B, 690, 'pet:feed:' + ib), row(K + 2, C, 690, 'pet:feed:' + ic));
  r.push(row(K + 4, A, 100, 'pet:raid:' + ia), row(K + 5, B, 100, 'pet:raid:' + ib));
  if (kill) r.push(row(K + 6, C, BIG, 'pet:raid:' + ic));
  return { w: play(r, K + 460), ia, ib, ic };
}
V._setKekmasActivation(S);
let { w, ic } = world(true), R = w.raids.filter(x => x.open === K)[0];
if (process.env.DBG) console.log(JSON.stringify(R && { hp: R.hp, left: R.left, order: R.order, chip: R.chip, kill: R.killPet }), w.log.filter(x => x.block > K).map(x => x.kind + ': ' + x.msg).slice(0, 14));
ok(R && R.boss === 'krampus' && R.result === 'won', 'Krampus raid opens and is won (' + (R && R.result) + ', HP ' + (R && R.hp) + ')');
const kx = Object.values(w.items).filter(g => g.src === 'krampus');
const hats = kx.filter(g => g.item === 'kx-santa-hat'), coals = kx.filter(g => g.item === 'kx-coal');
ok(hats.length === 3 && [A, B, C].every(a => hats.some(g => g.owner === a)), 'every wallet that hit him gets a Santa hat (' + hats.length + ')');
const want = new Set([w.byId[R.lucky] && w.byId[R.lucky].owner, w.byId[ic].owner]);
ok(coals.length === 2 && coals.every(g => want.has(g.owner) && g.tier === 3), 'lucky drop + killing blow get a Lump of Coal (' + coals.map(g => g.owner.slice(0, 15)).join(', ') + ')');
ok(R.killPet === ic, 'killing blow #' + ic);
ok(kx.every(g => g.on == null && g.stashed), 'new pieces wait in the stash');
ok(w.log.some(x => /Krampus is beaten/.test(x.msg) && /booty hole/.test(x.msg)), 'log: ' + (w.log.filter(x => /Krampus is beaten/.test(x.msg))[0] || {}).msg);
ok(V.setsIn([{ item: 'kx-santa-hat' }, { item: 'kx-coal' }]).indexOf('naughty') >= 0 && V.setsIn([{ item: 'kx-coal' }]).indexOf('naughty') < 0, 'both worn = Naughty List, coal alone is not');
w = null;
({ w } = world(false)); R = w.raids.filter(x => x.open === K)[0];
ok(R && R.boss === 'krampus' && R.result === 'escaped' && !Object.values(w.items).some(g => g.src === 'krampus'), 'Krampus escapes: nobody gets anything (' + (R && R.result) + ')');
w = null;
V._setKekmasActivation(null);
({ w } = world(true)); R = w.raids.filter(x => x.open === K)[0];
ok(R && R.boss !== 'krampus' && !Object.values(w.items).some(g => g.src === 'krampus'), 'gate off: a normal random boss (' + (R && R.boss) + ')');
w = null;
V._setRaidActivation(keep.raid); V._setSeasonsActivation(keep.seasons); V._setSeasonTable(keep.table); V._setKekmasActivation(keep.kx);
console.log(fails ? fails + ' failed' : 'krampus-raid: all passed'); if (fails) process.exit(1);
