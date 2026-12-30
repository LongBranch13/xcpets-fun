#!/usr/bin/env node
/* Breed mutants + Shiny Legendaries (Dec 3 2026, pet-type audit; Jake: "Looks only, no stats" and "1 in 200 hatch Shiny").
 * js/v2-rules.js ACTIVATE_BREED_MUTANT_BLOCK / ACTIVATE_SHINY_BLOCK (one gate value, _setLooksBundleGate).
 *  1. The gates are in the code, after the feed's tip when written; odds 1 in 25 / 1 in 200.
 *  2. The real chain replayed twice to the same block: gates off, and gates moved back to 977,990. LOOKS ONLY: every pet has the same id, owner,
 *     species, tier, stats, care, stage and life in both worlds, and the log has the same rows. The only differences are art.shiny on Legendaries
 *     born from the gate (about 1 in 200 of them) and rareHatch { origin: 'mutation' } on babies bred from the gate (about 1 in 25).
 *  replay-budget: 2 (gates off builds the shared eras when this file runs first; gates on starts from the 977,500 era, ~1,100 blocks)
 *  node tools/feed-pull.js && node --max-old-space-size=9000 tools/looks-bundle-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./lib/fork-replay');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = load(), V = ctx.V2Rules; /* Dec 20 2026: on-disk eras: each world starts from the newest era before the block its gates change (was two replays from the first burn) */
const G0 = V.shinyGate();
ok(Number.isInteger(G0) && G0 > 978637 && V.breedMutantGate() === G0, 'both gates in the code at ' + G0 + ' (after the tip when written)');
ok(V.SHINY_ODDS === 200 && V.BREED_MUTANT_ODDS === 25, 'odds: Shiny 1 in 200 Legendaries, mutant 1 in 25 breeds');
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
const G = 977990, CUT = Math.min(978630, boot.tip || 978630); /* fixture-ok: fixed past blocks, that history never changes */
const rows = boot.rows.filter(r => r.block_index <= CUT), hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const run = g => { V._setLooksBundleGate(g); const t0 = Date.now(), w = V.replay(rows, hashes, [], { tip: CUT, live: ctx.LiveEngine && ctx.LiveEngine.RealCore, dex: boot.dex }); console.log('  replayed to ' + CUT + ' (gate ' + g + ') in ' + ((Date.now() - t0) / 1000 | 0) + ' s'); return w; };
const off = run(null), sum = w => w.pets.map(p => [p.id, p.owner, p.species, p.tier, JSON.stringify(p.stats), p.care, p.stage, !!p.dead, !!p.mythicCare, p.findPower ? p.findPower.to : 0].join('|'));
const offSum = sum(off), offLog = off.log.length, offArt = {}; off.pets.forEach(p => { offArt[p.id] = { shiny: !!(p.art && p.art.shiny), rh: JSON.stringify((p.art && p.art.rareHatch) || null) }; });
const offN = off.pets.length; let offLegs = 0; off.pets.forEach(p => { if (p.hatchBlock >= G && p.tier === 3) offLegs++; });
const on = run(G), onSum = sum(on);
ok(offN === on.pets.length && offSum.every((s, i) => s === onSum[i]), 'looks only: same ' + offN + ' pets, same species, tier, stats, care, stage and life');
ok(offLog === on.log.length, 'same log (' + offLog + ' rows)');
ok(off.pets.every(p => !(p.art && p.art.shiny)) && off.pets.every(p => !(p.art && p.art.rareHatch && p.art.rareHatch.origin === 'mutation')), 'gates off: no Shiny, no mutant');
const shiny = on.pets.filter(p => p.art && p.art.shiny), legs = on.pets.filter(p => p.hatchBlock >= G && p.tier === 3 && !(offArt[p.id] && offArt[p.id].shiny));
ok(shiny.every(p => p.tier === 3 && p.hatchBlock >= G), 'every Shiny is a Legendary born from the gate (' + shiny.length + ')');
const exp = legs.length / 200, sd = Math.sqrt(legs.length * (1 / 200) * (199 / 200));
ok(legs.length > 1000 && Math.abs(shiny.length - exp) <= 4 * sd + 1, 'about 1 in 200: ' + shiny.length + ' Shiny of ' + legs.length + ' Legendaries (expected ' + exp.toFixed(1) + ')');
const bred = on.pets.filter(p => p.parents && p.parents.length === 2 && p.hatchBlock >= G), mut = bred.filter(p => p.art && p.art.rareHatch && p.art.rareHatch.origin === 'mutation');
ok(mut.every(p => offArt[p.id] && offArt[p.id].rh === 'null' && p.rareHatch && p.rareHatch.origin === 'mutation' && V.WEIRD_KINDS.indexOf(p.art.rareHatch.kind) >= 0), 'mutants: only babies with no weird look before, a real weird kind, carried on the pet (' + mut.map(p => '#' + p.id + ' ' + p.art.rareHatch.kind).join(', ') + ')');
const bexp = bred.length / 25, bsd = Math.sqrt(bred.length * (1 / 25) * (24 / 25));
ok(bred.length >= 20 && Math.abs(mut.length - bexp) <= 4 * bsd + 1, 'about 1 in 25 breeds: ' + mut.length + ' of ' + bred.length + ' (expected ' + bexp.toFixed(1) + ')');
let other = 0; on.pets.forEach(p => { const a = offArt[p.id], s = !!(p.art && p.art.shiny), rh = JSON.stringify((p.art && p.art.rareHatch) || null); if (s !== a.shiny && !s) other++; if (rh !== a.rh && !(p.art.rareHatch && p.art.rareHatch.origin === 'mutation')) other++; });
ok(other === 0, 'nothing else in any pet\'s look changed');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
