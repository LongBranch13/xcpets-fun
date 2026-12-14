#!/usr/bin/env node
/* Foil goes home (ACTIVATE_FOIL_HOME_BLOCK, owner Dec 3 2026 after Arvik again: "holofoil on his tokenized pets"): once, at the gate, every Holo foil
 * still on the pet that earned it goes to the wallet's Flex closet (at 0). A foil a player moved to another pet stays; other looks never move; a foil
 * put back on after the gate stays on (once per world, w.foilHome). Runs the real lookSweep / lookPick on small worlds (no replay; that the live
 * replay is unchanged is rebuild-bench --compare origin/main = SAME, gate past the tip). */
'use strict';
const ctx = require('./lib/load-rules').load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const OFF = V.foilHomeGate() == null, G = V.foilHomeGate() || V.lookAllGate(); if (OFF) V._setFoilHomeActivation(G); /* the sweep ships off (null) until the owner picks it */
const A = '1FoilHomeTestHolderxxxxxxxxxxxxxx', B = '1FoilHomeTestOtherxxxxxxxxxxxxxxx';
ok(Number.isInteger(G) && G > V.foilClosetGate(), 'gate is after the foil closet gate (' + G + (OFF ? ', test only: shipped off' : '') + ')');
const early = V.foilClosetGate() - 50;
const pet = (id, looks, owner) => ({ id, owner: owner || A, species: 'pepe', stats: {}, earn: { looks: looks.map(l => l[0]), log: looks.map(l => ({ look: l[0], block: l[1], why: 'test' })) } });
function world(pets, b) { const w = { pets, byId: {}, tip: b, log: [] }; pets.forEach(p => { w.byId[p.id] = p; }); V._lookSweep(w, b); return w; }
/* before the gate: old foils on their pets, #3's foil moved onto #4 by its player */
const w = world([pet(1, [['holo-foil', early]]), pet(2, [['holo-foil', early], ['laurels', early]]), pet(3, [['holo-foil', early]]), pet(4, [['halo', early]]), pet(5, [['holo-foil', early]], B)], G - 5);
const at = k => w.lookCopies[k] && w.lookCopies[k].at;
ok(at('earn:holo-foil:1') === 1 && at('earn:holo-foil:2') === 2, 'before the gate: old foils sit on their own pets');
V._lookPick(w, w.byId[3], [{ code: 'EF', on: false }], G - 4); V._lookPick(w, w.byId[4], [{ code: 'EF', on: true }], G - 3);
const moved = Object.values(w.lookCopies).filter(c => c.id === 'holo-foil' && c.at === 4)[0];
ok(!!moved, 'player moved a foil onto #4 (copy from #' + (moved && moved.src) + ')');
V._lookSweep(w, G - 1); ok(at('earn:holo-foil:1') === 1 && !w.foilHome, 'a sweep one block before the gate changes nothing');
V._lookSweep(w, G);
ok(at('earn:holo-foil:1') === 0 && at('earn:holo-foil:2') === 0 && at('earn:holo-foil:5') === 0, 'at the gate: every foil on its own pet goes to the closet (at 0)');
ok(moved.at === 4, 'the foil the player moved onto #4 stays on #4');
ok(at('earn:laurels:2') === 2 && at('earn:halo:4') === 4, 'other earned looks stay on');
ok(w.lookCopies['earn:holo-foil:1'].holder === A && w.lookCopies['earn:holo-foil:5'].holder === B, 'each closet foil is still its wallet\'s copy');
ok(w.foilHome === G && w.foilHomeN === 3, 'once-per-world mark set, 3 foils went home');
ok(!V.shownLooks(w, w.byId[1]).some(L => L.id === 'holo-foil') && V.shownLooks(w, w.byId[4]).some(L => L.id === 'holo-foil'), '#1 shows no foil, #4 still does');
const r = V._lookPick(w, w.byId[1], [{ code: 'EF', on: true }], G + 1);
ok(r.done.length === 1 && V.shownLooks(w, w.byId[1]).some(L => L.id === 'holo-foil'), 'pet:look:1:EF:on puts a foil back on: ' + r.done.join('; '));
V._lookSweep(w, G + 2); ok(V.shownLooks(w, w.byId[1]).some(L => L.id === 'holo-foil'), 'a later sweep never takes it off again');
/* a pet tied after the gate: closet rule already puts it off */
const w2 = world([pet(9, [['holo-foil', G + 3]])], G + 4); ok(w2.lookCopies['earn:holo-foil:9'].at === 0, 'a tie after the gate: foil in the closet');
/* Dec 14 2026: a world resumed from a checkpoint is a new object, so its first lookSweep is the full pass. That pass returned before the one-time
 * move, and a world resumed across the gate moved the foils one sweep late (resume-equiv DIFF at 980,085). The first sweep at the gate moves them too. */
{ const w3 = world([pet(1, [['holo-foil', early]]), pet(2, [['holo-foil', early]])], G - 5);
  const w3r = JSON.parse(JSON.stringify(w3)); w3r.byId = {}; w3r.pets.forEach(p => { w3r.byId[p.id] = p; });
  V._lookSweep(w3r, G); ok(w3r.lookCopies['earn:holo-foil:1'].at === 0 && w3r.lookCopies['earn:holo-foil:2'].at === 0 && w3r.foilHome === G && w3r.foilHomeN === 2, 'a resumed world (first sweep at the gate) moves the foils at the gate too');
  V._lookSweep(w3, G); ok(JSON.stringify(w3.lookCopies) === JSON.stringify(w3r.lookCopies) && w3.foilHome === w3r.foilHome, 'resumed world == the one swept all along'); }
/* gate off */
V._setFoilHomeActivation(null);
const w0 = world([pet(1, [['holo-foil', early]])], G + 10); ok(w0.lookCopies['earn:holo-foil:1'].at === 1 && !w0.foilHome, 'gate off (null): old foils stay on as before');
V._setFoilHomeActivation(OFF ? null : G);
if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
