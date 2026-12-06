#!/usr/bin/env node
/* MEAT ZOMBIE (pet:mz, Jake Dec 5 2026). Dev tooling only. Never signs or broadcasts.
 *   node tools/meat-zombie-test.js
 * Checks: below the gate pet:mz is community food and grinds keep no spare meat; meat ground before the gate never counts; from the gate a
 * grind adds spare meat while the lifetime meter (spins, Sausage Eggs) is unchanged; pet:mz spends 1,000 spare meat for one new zombie
 * (never Common, 3 parts, 2 times its power, an ordinary zombie that crumbles unfed); the send check (cost, spare meat, pending burns). */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ME = 'bc1qmeatzombieowner00000000000000000000000';
const G = 980000;
function play(list, tip) { const hashes = {}; list.forEach(r => { hashes[r.block_index] = fakeHash(r.block_index); }); return V.replay(list, hashes, [], { tip: tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
const RAISE = w => V.cemCost ? V.cemCost(w, 'raise', G) : 270;

ok(V.meatzGate() === null || Number.isInteger(V.meatzGate()), 'ACTIVATE_MEATZ_BLOCK: ' + (V.meatzGate() == null ? 'off' : V.meatzGate()) + ' (the test sets its own gate below)');
ok(V.parseTag('pet:mz').action === 'mz' && V.parseTag('pet:mz:1').action === 'invalid', 'pet:mz parses (and only pet:mz)');

let rows = [row(G - 60, ME, 0.00000001, 'pet:hi')];
for (let i = 0; i < 900; i++) rows.push(row(G - 50, ME, 69, 'pet:hatch'));
rows.push(row(G - 40, ME, 0.00000001, 'pet:hd:ALL'));
rows.push(row(G - 30, ME, 69, 'pet:grind'));
rows.push(row(G - 20, ME, 270, 'pet:mz'));
let w = play(rows, G - 20);
const oldMeat = w.grind[ME].meat;
ok(oldMeat > 0 && !('spare' in w.grind[ME]), 'gate off: a grind keeps no spare meat (meter ' + oldMeat + ')');
ok(w.log.some(e => e.block === G - 20 && /community food/.test(e.msg)) && !w.pets.some(p => p.meatz), 'gate off: pet:mz is community food and raises nothing');

V._setMeatzActivation(G);
rows = rows.filter(r => r.tag !== 'pet:mz' && r.block_index < G);
w = play(rows, G);
ok(V.meatzSpare(w, ME) === 0, 'meat ground before the gate never counts as spare meat');
ok(/1000 spare meat/.test(V.sendBlock(w, { tag: 'pet:mz', amount: 270 }, G + 1, { me: ME }) || ''), 'the send check refuses pet:mz with no spare meat');

for (let i = 0; i < 1100; i++) rows.push(row(G + 1, ME, 69, 'pet:hatch'));
rows.push(row(G + 2, ME, 0.00000001, 'pet:hd:ALL'));
rows.push(row(G + 3, ME, 69, 'pet:grind'));
w = play(rows, G + 3);
const gl = w.log.filter(e => e.kind === 'grind' && e.block === G + 3)[0];
ok(gl && V.meatzSpare(w, ME) === gl.meat && w.grind[ME].meat === oldMeat + gl.meat, 'from the gate a grind adds its meat to spare meat (' + V.meatzSpare(w, ME) + ') and the meter keeps counting');
const spare = V.meatzSpare(w, ME), cost = RAISE(w);
ok(spare >= 1000, 'enough spare meat for one Meat Zombie');
const plan = V.meatzPlan(w, ME, G + 4);
ok(plan.ok && plan.tag === 'pet:mz' && plan.amount === cost, 'plan: pet:mz for the raise fee ' + cost);
ok(V.sendBlock(w, { tag: 'pet:mz', amount: cost }, G + 4, { me: ME }) === null, 'the send check passes');
ok(/below Meat Zombie cost/.test(V.sendBlock(w, { tag: 'pet:mz', amount: 1 }, G + 4, { me: ME }) || ''), 'the send check refuses a burn below the raise fee');

rows.push(row(G + 4, ME, cost, 'pet:mz'));
w = play(rows, G + 4);
const ml = w.log.filter(e => e.kind === 'mz');
const Z = ml[0] && w.byId[ml[0].petId];
ok(ml.length === 1 && Z && Z.owner === ME && Z.meatz && Z.meatz.parts.length === 3, 'one Meat Zombie rose: #' + (Z && Z.id) + ', parts ' + (Z && Z.meatz.parts.join('+')));
ok(Z && Z.zombie && !Z.zombie.end && !Z.dead && Z.zombie.meat === true, 'it is a living zombie');
ok(Z && Z.tier >= 1 && Z.tier <= 3, 'never Common (' + (Z && ['Common', 'Uncommon', 'Rare', 'Legendary'][Z.tier]) + ')');
const times = Z ? Object.keys(Z.zDeath).reduce((a, k) => a + Z.stats[k], 0) / Object.keys(Z.zDeath).reduce((a, k) => a + Z.zDeath[k], 0) : 0;
ok(Math.abs(times - 2) < 0.1, 'starts at about 2 times its power (' + times.toFixed(2) + ')');
ok(V.meatzSpare(w, ME) === spare - 1000 && w.grind[ME].meat === oldMeat + gl.meat, 'it used 1,000 spare meat; the lifetime meter is unchanged');
ok(w.cem.zombies.indexOf(Z.id) >= 0, 'it is on the zombie list');

const left = V.meatzSpare(w, ME), more = Math.floor(left / 1000);
ok(/spare meat/.test(V.sendBlock(w, { tag: 'pet:mz', amount: cost }, G + 5, { me: ME, pending: Array(more).fill('pet:mz') }) || ''), 'with ' + more + ' pet:mz on its way the send check counts their meat as spent');
for (let i = 0; i <= more; i++) rows.push(row(G + 5, ME, cost, 'pet:mz'));
w = play(rows, G + 5);
ok(w.log.filter(e => e.kind === 'mz').length === 1 + more && w.log.some(e => e.block === G + 5 && e.kind === 'rejected' && /spare meat/.test(e.msg)), (1 + more) + ' Meat Zombies in all; the next pet:mz without 1,000 spare meat is rejected');
w = play(rows, G + 1000);
const Z2 = w.byId[Z.id];
ok(!Z2 || Z2.dead || (Z2.zombie && Z2.zombie.end), 'unfed, it crumbles like any zombie (' + (!Z2 ? 'gone' : Z2.dead ? 'dead' : 'ended') + ')');

V._setMeatzActivation(null);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exitCode = fails ? 1 : 0;
