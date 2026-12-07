#!/usr/bin/env node
/* Gear shown in fights (Dec 4 2026, gear audit). node tools/fight-gear-show-test.js
 * A fight replay used to draw each pet in the gear it wears today. js/v2-arena-scene.js now draws the rules' fight snapshot
 * (F.snapA / F.snapB gear) and says "+N per hit" the way the rules' hitGear counts it (1 + 2 x tier per piece, + set bonus).
 * Checks: withSnap puts the fight's pieces on a copy (the world's pet is untouched), a pet with no snapshot is unchanged, and gearPw
 * matches a real simulated fight: same seed, same stats, the only difference being the gear, moves every hit by exactly that amount. */
'use strict';
const { load } = require('./lib/load-rules');
const V = load().V2Rules;
global.window = { V2Rules: V }; global.document = { getElementById() { return null; }, readyState: 'complete', addEventListener() {}, body: null };
require('../js/v2-arena-scene.js'); const A = window.V2ArenaScene;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const items = Object.keys(V.GEAR_BY_ID || {}).map(k => V.GEAR_BY_ID[k]).filter(it => it && it.slot && it.tier != null);
const hat = items.find(it => it.slot === 'head' && it.tier === 3) || items[0], grip = items.find(it => it.slot === 'hand' && it.tier === 1) || items[1];
const pet = { id: 7, name: 'Kek', gear: [] }, f = { a: 7, b: 8, snapA: { id: 7, gear: [{ gid: 'g1', item: hat.id, slot: hat.slot }, { gid: 'g2', item: grip.id, slot: grip.slot }] }, snapB: { id: 8, gear: [] } };
const s = A.withSnap(pet, f);
ok(s !== pet && !pet._fightGear && s._fightGear.length === 2 && s._fightGear[0].item === hat.id && s._fightGear[0].on === 7, 'withSnap: the fight\'s pieces on a copy');
ok(A.withSnap({ id: 99 }, f)._fightGear === undefined, 'no snapshot for that pet: unchanged');
const pw = A.gearPw(f.snapA), want = (1 + 2 * V.itemView(hat.id).tier) + (1 + 2 * V.itemView(grip.id).tier);
ok(pw === want, 'gearPw: 1 + 2 x tier per piece (' + pw + ')');
ok(A.gearPw({ gear: [], setBonus: 4 }) === 4, 'set bonus counts');
if (V.simulateFight) { /* the rules' hit: max(1, 4 + spark/3 + hitGear + d8 - grit/6) x crit. With spark 30 and grit 0 every landed hit is 14 + gear + (0..7) */
  const st = { vigor: 30, spark: 30, grit: 0, zoom: 0, luck: 0 }, foe = { id: 2, stage: 3, stats: Object.assign({}, st, { vigor: 400 }), gear: [] };
  const inRange = (snap, g) => { let n = 0, good = true; for (let k = 0; k < 6; k++) { const r = V.simulateFight('seed-' + k, Object.assign({ id: 1, stage: 3, stats: st }, snap), foe);
    r.turns.filter(t => t.by === 'a' && !t.dodge).forEach(t => { n++; const base = t.dmg / (t.crit ? 2 : 1) - 14 - g; if (base < 0 || base > 7) good = false; }); } return n > 5 && good; };
  ok(inRange({ gear: [] }, 0), 'the rules\' hit with no gear is 14 + 0..7 (the formula this test reads)');
  ok(inRange({ gear: f.snapA.gear }, pw), 'with the fight\'s gear every hit is 14 + the shown +' + pw + ' + 0..7');
}
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
