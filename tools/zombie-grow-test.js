#!/usr/bin/env node
/* ZOMBIES GROW UP (ACTIVATE_ZOMBIE_GROW_BLOCK, Jake Dec 31 2026: "Baby zombies should grow"). A zombie's care never moves, so a pet that died young
 * stayed a Juvenile zombie for good. This test raises a young grave through the real replay and checks the stage block by block:
 *   gate off            stays Juvenile, however old
 *   gate on             Adult after 2 game days, Elder after 4, never Mythic, whatever it ate; care does not move
 *   risen before gate   full age at the gate, nothing the block before
 *   cured (Mythic-fed)  grows too (it never eats again, so growth can't hang on meals)
 *   node tools/zombie-grow-test.js */
'use strict';
const L = require('./lib/load-rules'), S = L.snap('snap-972901.json');
const SB = 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n', FED = 975489, OFFER = 22051, GRAVE = 18845;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const row = (b, tag) => L.row(b, SB, 100000, tag);
const RISE = [row(974000, 'pet:feed:' + OFFER), row(975000, 'pet:feed:' + OFFER), row(FED, 'pet:seance:' + GRAVE + ':' + OFFER.toString(32).toUpperCase())];
const V0 = L.load().V2Rules, D = V0.ZOMBIE_GROW_BLOCKS, at = n => V0.spanAt(FED, n);
function W(gate, tip) { const c = L.load(), V = c.V2Rules; V.MG.HOLD = 0; V._setZombieGrowActivation(gate); const w = L.run(c, S, RISE, tip); return { V, w, Z: w.byId[GRAVE] }; }
ok(D === 288, 'one stage every 288 blocks (2 game days)');
const last = at(431), off = W(null, last);
ok(V0.isZ(off.Z) && !off.Z.dead && off.Z.care < V0.THRESHOLDS[3], 'grave #' + GRAVE + ' rose young (care ' + off.Z.care + ')');
ok(off.Z.stage === 2 && off.Z.stageName === 'Juvenile', 'gate off: still Juvenile after ' + 431 + ' blocks');
const on = W(FED, last);
ok(on.Z.stage === 3 && on.Z.stageName === 'Adult', 'gate on: Adult in its 3rd day (' + on.Z.stageName + ')');
ok(on.Z.care === off.Z.care && JSON.stringify(on.Z.stats) === JSON.stringify(off.Z.stats), 'care and stats do not move');
/* the exact blocks, on the same zombie; a cured zombie outlives the hunger clock, so it shows the top stage */
const { V, w, Z } = on, look = b => { V.cemOfferWhy(w, Z, Z.owner, b); return Z.stage; /* cemOfferWhy refreshes the pet at b */ };
ok(look(at(D - 1)) === 2 && look(at(D)) === 3, 'Juvenile at block ' + (D - 1) + ', Adult at block ' + D + ' of its unlife');
Z.zombie.mfed = { block: FED, mythic: 1 };
ok(look(at(2 * D - 1)) === 3 && look(at(2 * D)) === 4, 'cured zombie: Elder at block ' + 2 * D);
ok(look(at(400 * D)) === 4 && Z.stageName === 'Elder' && !Z.mythicCare, 'never Mythic, however old');
V._setZombieGrowActivation(at(3 * D));
ok(look(at(3 * D) - 1) === 2 && look(at(3 * D)) === 4, 'risen before the gate: Juvenile the block before, its full age at the gate');
V._setZombieGrowActivation(null); ok(look(at(3 * D)) === 2, 'gate off again: Juvenile');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
