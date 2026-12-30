#!/usr/bin/env node
/* PANTRY SAVES (Jake Dec 20 2026, card "Save starving pets you fed"): from ACTIVATE_PANTRY_SAVE_BLOCK the Pantry also feeds, at each game day's
 * first block, the wallet's unlisted pets that would starve before the next serving and that have had a paid meal. Live chain (api/boot.json,
 * one replay + forks):
 *   - gate off: the day's first block feeds only listed pets, as before (no .saved anywhere);
 *   - gate on: every saved pet was off the list, had a paid meal, was going to starve at the next day line without it, is not discarded,
 *     a zombie or a Mythic, and is alive after; no egg-box hatchling (free hatch meal only) is fed; the balance drops by exactly the logged cost;
 *     listed pets still eat first and the same as with the gate off.
 *   node --max-old-space-size=9000 tools/pantry-save-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const G0 = V.pantrySaveGate();
ok(typeof V._setPantrySaveActivation === 'function' && typeof V.pantrySaveOn === 'function', 'V2Rules exports pantrySaveOn and its gate setter');
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true })); /* checkpoint at the tip (the shared one); each fork below sets the gate for its own blocks */
V._setPantrySaveActivation(null);
const fopts = t => Object.assign(opts(t), { _forkUse: tip });
const PD = (w, a) => (w.pantry && w.pantry[a]) || { bal: 0, ids: [] };
let found = 0, checked = 0;
for (let k = 1; k <= 3 && !found; k++) {
  const d = V.day(tip) + k, fb = V.dayStart(d), next = (d + 1) * 144;
  V._setPantrySaveActivation(null); let wOff = V.replay(rows, hashes, [], fopts(fb));
  V._setPantrySaveActivation(fb); let wOn = V.replay(rows, hashes, [], fopts(fb));
  const rOff = (wOff.pantryLog || []).filter(x => x.block === fb), rOn = (wOn.pantryLog || []).filter(x => x.block === fb);
  ok(rOff.every(x => !x.saved), 'day ' + d + ' (block ' + fb + ') gate off: the Pantry feeds only listed pets (' + rOff.length + ' wallets served)');
  const saved = []; rOn.forEach(x => (x.saved || []).forEach(id => saved.push([x.owner, id, x])));
  checked++; found = saved.length;
  console.log('  day ' + d + ': ' + saved.length + ' unlisted starving pets saved across ' + rOn.filter(x => x.saved).length + ' wallets');
  rOff.forEach(x => { const y = rOn.find(z => z.owner === x.owner); const listedOn = y ? y.petIds.filter(id => !(y.saved || []).includes(id)) : [];
    ok(JSON.stringify(listedOn) === JSON.stringify(x.petIds), 'listed pets of ' + x.owner.slice(0, 10) + '… eat the same with the gate on (' + x.petIds.length + ')'); });
  saved.forEach(([a, id]) => { const p0 = wOff.byId[id], p1 = wOn.byId[id];
    const why = !p0 ? 'missing' : PD(wOff, a).ids.includes(id) ? 'was listed' : !Object.keys(p0.feedDays || {}).length ? 'never had a paid meal' : p0.hd === a ? 'discarded' : p0.zombie ? 'zombie' : p0.mythicCare ? 'Mythic' : p0.owner !== a ? 'not theirs' : !(p0.deathBlock <= next) ? 'was not starving (death ' + p0.deathBlock + ' > ' + next + ')' : p1.dead || (p1.deathBlock != null && !(p1.deathBlock > next)) ? 'still starves' : '';
    ok(!why, 'saved #' + id + ' of ' + a.slice(0, 10) + '…: ' + (why || 'unlisted, fed before, would have starved at ' + next + ', now lives to ' + (p1.deathBlock == null ? 'Mythic (never starves)' : p1.deathBlock))); });
  rOn.filter(x => x.saved).forEach(x => { const b0 = PD(wOff, x.owner).bal, b1 = PD(wOn, x.owner).bal, offRow = rOff.find(z => z.owner === x.owner), c0 = offRow ? offRow.cost : 0;
    ok(Math.abs((b0 - b1) - (x.cost - c0)) < 1e-6, x.owner.slice(0, 10) + '…: the balance drops by exactly the extra logged cost (' + (b0 - b1).toFixed(8) + ')'); });
  /* no egg-box hatchling eats: any unlisted pet fed by the Pantry with the gate on had a paid meal before */
  const boxFed = saved.filter(([a, id]) => !Object.keys((wOff.byId[id] || {}).feedDays || {}).length).length;
  ok(boxFed === 0, 'no pet with only the free hatch meal is fed (' + boxFed + ')');
  wOff.pets = null; wOn.pets = null; wOff = wOn = null;
}
if (!found) console.log('  (no wallet with Pantry XCPETS had a starving fed pet in the next ' + checked + ' game days: rule checks above ran on 0 pets)');
V._setPantrySaveActivation(G0);
ok(V.pantrySaveGate() === G0, 'the gate is put back as shipped');
console.log('pantry-save: ' + (fails ? fails + ' failed' : 'all passed')); process.exit(fails ? 1 : 0);
