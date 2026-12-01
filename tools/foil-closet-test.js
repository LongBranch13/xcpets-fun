#!/usr/bin/env node
/* Foil to the closet (ACTIVATE_FOIL_CLOSET_BLOCK, owner Dec 1 2026 after Arvik: "can't get the holo foil off my viking crew"): from the gate the
 * Holo foil a pet earns by being tied to a pet token starts OFF (wallet copy at 0, in the Flex closet); a foil earned before the gate stays on
 * its pet; every other earned look and every quest look still starts on its pet. Runs the real lookSweep / lookPick on small worlds (no replay;
 * that the live replay is unchanged is rebuild-bench --compare origin/main = SAME, gate past the tip). */
'use strict';
const ctx = require('./lib/load-rules').load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const G = V.foilClosetGate(), A = '1FoilClosetTestHolderxxxxxxxxxxxx';
ok(Number.isInteger(G) && G > V.lookPickGate(), 'gate is a block after the look picker (' + G + ')');
const pet = (id, looks) => ({ id, owner: A, species: 'pepe', stats: {}, earn: { looks: looks.map(l => l[0]), log: looks.map(l => ({ look: l[0], block: l[1], why: 'test' })) } });
function sweep(pets, b) { const w = { pets, byId: {}, tip: b, log: [] }; pets.forEach(p => { w.byId[p.id] = p; }); V._lookSweep(w, b); return w; }
const b = G + 10;
const w = sweep([pet(1, [['holo-foil', G - 1]]), pet(2, [['holo-foil', G]]), pet(3, [['holo-foil', G + 5], ['laurels', G + 5]]), pet(4, [['halo', G + 2]])], b);
const at = k => w.lookCopies[k] && w.lookCopies[k].at;
ok(at('earn:holo-foil:1') === 1, 'foil earned one block before the gate: on its pet (unchanged)');
ok(at('earn:holo-foil:2') === 0 && at('earn:holo-foil:3') === 0, 'foil earned at / after the gate: in the closet (at 0)');
ok(at('earn:laurels:3') === 3 && at('earn:halo:4') === 4, 'other earned looks after the gate still start on their pet');
ok(w.lookCopies['earn:holo-foil:2'].holder === A, 'the closet foil is still the wallet\'s copy');
ok(!V.shownLooks(w, w.byId[2]).length && V.shownLooks(w, w.byId[1]).some(L => L.id === 'holo-foil'), 'pet #2 shows no foil, #1 still does');
ok(V.ownedLooks(w, A).filter(L => L.code === 'EF').length === 3, 'Flex Forge lists all 3 foil copies for the wallet');
const r = V._lookPick(w, w.byId[2], [{ code: 'EF', on: true }], b + 1);
ok(r.done.length === 1 && V.shownLooks(w, w.byId[2]).some(L => L.id === 'holo-foil'), 'pet:look:2:EF:on puts a closet foil on #2: ' + r.done.join('; '));
/* a later sweep never puts it back */
V._lookSweep(w, b + 2); ok(at('earn:holo-foil:3') === 0, 'a later sweep leaves the closet foil off');
/* gate cleared: same pets, every foil on its pet (what the replay did before) */
V._setFoilClosetActivation(null);
const w0 = sweep([pet(2, [['holo-foil', G]]), pet(3, [['holo-foil', G + 5]])], b);
ok(w0.lookCopies['earn:holo-foil:2'].at === 2 && w0.lookCopies['earn:holo-foil:3'].at === 3, 'gate off (null): foils start on their pet as before');
V._setFoilClosetActivation(G);
if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
