#!/usr/bin/env node
/* odd-rules (Jake Dec 5 2026: "I like all the suggestions from the rules that don't make sense"): ONE gate, ACTIVATE_ODD_RULES_BLOCK, for
 * AMBUSH EACH (each quest rolls its own FUNTRUMP Ambush), CHIP MIN (every chipping burn hits the raid boss for at least 1), HALO TOP (a Mythic
 * zombie's halo bar stops where its odds reach the top, 694), ONE SACRIFICE ORDER (rr takes ripe pets first like zr), CAPTURE KEEPS THE HALO
 * and NO UNLEASH HOLD (the 30-day hold before a Mythic can be eaten). Before the gate nothing changes (replay SAME, rebuild-bench).
 *   node tools/rules-fixes-1205-test.js */
'use strict';
const L = require('./lib/load-rules'), c = require('./lib/fork-replay').load(), V = c.V2Rules;
let fail = 0; const ok = (k, m) => { if (!k) fail++; console.log((k ? 'PASS ' : 'FAIL ') + m); };
const B = 99e6, MZ = { mgDead: true, zombie: {} }, Z = { zombie: {} }, g0 = V.oddRulesGate();
const top = (P) => Math.min(V.MG.RES_TOP, V.MG.RES_BASE + V.MG.RES_SPAN * P / (P + V.MG.RES_K));
ok(g0 === null || g0 > 978887, 'gate is off or ahead of the chip (' + g0 + ')');
V._setOddRulesActivation(null);
ok(V.oneSacFull(MZ, B) === V.ONE_SAC_FULL_MG && V.oneSacFull(Z, B) === V.ONE_SAC_FULL && !V.ambushEachOn(B) && !V.chipMinOn(B), 'gate off: bars ' + V.ONE_SAC_FULL_MG + '/' + V.ONE_SAC_FULL + ', Ambush global, chip floors');
const T = V.haloTopPts();
ok(top(T) >= V.MG.RES_TOP - 1e-12 && top(T - 1) < V.MG.RES_TOP && T < V.ONE_SAC_FULL_MG, 'HALO TOP ' + T + ' is the first point at the top (' + top(T - 1).toFixed(5) + ' at ' + (T - 1) + '), under the old ' + V.ONE_SAC_FULL_MG);
V._setOddRulesActivation(1000);
ok(V.oneSacFull(MZ, 999) === V.ONE_SAC_FULL_MG && V.oneSacFull(MZ, 1000) === T && V.oneSacFull(Z, 1000) === V.ONE_SAC_FULL, 'gate on: Mythic bar ' + T + ', zombies stay at ' + V.ONE_SAC_FULL);
ok(!V.ambushEachOn(999) && V.ambushEachOn(1000) && !V.chipMinOn(999) && V.chipMinOn(1000), 'Ambush and chip switch at the gate');
ok(V.AMBUSH_1_IN === 69, 'Ambush odds stay 1 in 69 (2 in 69 on a FUNTRUMP quest)');
/* real chain (read-only checks on one replay of api/boot.json): sacrifice order and the unleash hold */
const fs = require('fs'), path = require('path'), boot = JSON.parse(fs.readFileSync(path.join(L.ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((x, y) => x.block_index - y.block_index || x.tx_index - y.tx_index), tip = boot.tip || rows[rows.length - 1].block_index, nb = tip + 1;
/* Dec 29 2026: the rules file's own gate for this replay (the run's shared checkpoint); the checks below set the gate around their planner calls.
 * Off for the replay, the chain's history from 979,185 became this file's own and it replayed thousands of blocks alone. */
V._setOddRulesActivation(g0);
const w = V.replay(rows, Object.assign({}, c.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), [], { tip, live: c.LiveEngine && c.LiveEngine.RealCore, dex: boot.dex, _forkSave: true });
V._setOddRulesActivation(null);
const ripeBy = {}; w.pets.forEach((p) => { if (p.neglected && !p.dead && !p.released && p.hd === p.owner) ripeBy[p.owner] = (ripeBy[p.owner] || 0) + 1; });
const mixed = (by) => by.findIndex((L2) => L2.some((p) => p.neglected) && L2.some((p) => !p.neglected));
let src = null, off, on, meal, i = -1;
for (const s2 of Object.keys(ripeBy).sort((x, y) => ripeBy[y] - ripeBy[x]).slice(0, 40)) { V._setOddRulesActivation(nb); const o2 = V.cemCountPick(w, s2, -1, nb, 'rpl'), j = mixed(o2);
  if (j >= 0) { src = s2; on = o2; i = j; meal = V.cemCountPick(w, s2, -1, nb, 'zfeed'); V._setOddRulesActivation(null); off = V.cemCountPick(w, s2, -1, nb, 'rpl'); break; } }
if (src) { { ok(!!on[i][0].neglected && on[i][0].id === meal[i][0].id, 'gate on: rr takes ripe first, same first pet as a meal (#' + on[i][0].id + ')');
    ok(!off[i][0].neglected, 'gate off: rr still takes ripe last (#' + off[i][0].id + ')'); } }
else console.log('skip order check: no wallet has a tier with ripe and fresh pets');
const young = w.pets.filter((p) => p.stage === 5 && !p.dead && !p.community && !p.zombie && !p.released && !p.mgDead && !p.resurrected && !p.cold && !p.deed && !V.isOneOfOne(p) && nb - (p.lastGot != null ? p.lastGot : p.hatchBlock) < V.MG.HOLD); // fixture-ok: read-only, Mythics held under 30 days at the tip
/* The hold must be what stops the pet: owners also mark Mythics safe, list them or send them on quests, and those reasons come first (#210435 was marked safe, Dec 25 2026). */
V._setOddRulesActivation(null); const my = young.find((p) => /held/.test(V.mgEdibleWhy(w, p, p.owner, nb) || ''));
if (young.length) { const w0 = my && V.mgEdibleWhy(w, my, my.owner, nb); V._setOddRulesActivation(nb); const w1 = my && V.mgEdibleWhy(w, my, my.owner, nb);
  ok(!!my && !/held/.test(w1 || ''), 'NO UNLEASH HOLD: ' + (my ? '#' + my.id + ' gate off "' + w0 + '", gate on "' + (w1 || 'edible') + '"' : 'gate off, the hold stops none of ' + young.length + ' young Mythics')); }
else console.log('skip hold check: no Mythic held under 30 days');
V._setOddRulesActivation(g0);
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
