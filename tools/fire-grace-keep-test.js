#!/usr/bin/env node
/* Fire Sale grace keep (Jake Nov 30 2026: "Shouldn't be blocking feeding"; gate ACTIVATE_GRACE_KEEP_BLOCK). Real chain: the Fire Sale of
 * blocks 978,091-978,126 and its grace 978,127-978,132. The world is replayed to 978,126 (the sale's last block) and burns land after it.
 *  gate off (as before): Feed plans pay the sale price and the check before signing refuses them ("press Feed again").
 *  gate on: Feed plans pay the full price and the check lets them through; landing in the grace, the pets are fed and the money above the
 *    sale price goes into the signer's Pantry; landing after the grace, the same burn pays exactly; a sale-priced burn signed during the sale
 *    is still taken in the grace; a full-price hatch in the grace keeps the discount in the Pantry; prize meals are worth a full meal.
 *   node tools/fire-grace-keep-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const TIP = 978126, END = 978127, rows = boot.rows.filter(r => r.block_index <= TIP).sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: ('9' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = TIP; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const gate0 = V.graceKeepGate();
ok(Number.isInteger(gate0) && gate0 > TIP, 'gate in the code: ' + gate0 + ' (after the sale this test replays)');
if (TIP > boot.tip) { console.log('feed tip ' + boot.tip + ' is before ' + TIP + ': nothing to check'); process.exit(0); }
const pick = w => { const nb = TIP + 1, owners = {}; w.pets.forEach(p => { if (p.owner && !p.community && V.frEats(p, nb)) (owners[p.owner] = owners[p.owner] || []).push(p); });
  return Object.keys(owners).filter(o => owners[o].length >= 3 && !V.firstMythicPets(w, o, owners[o], nb).length && V.feedQueue(w, o, null, nb).length).sort((a, b) => owners[a].length - owners[b].length || (a < b ? -1 : 1))[0]; };

/* 1. gate off: the sale price is planned and refused */
V._setGraceKeep(null);
let w = V.replay(rows, hashes, [], opts(TIP)); const me = pick(w);
const qOff = V.feedQueue(w, me, null, TIP + 1), why = qOff.length ? V.sendBlock(w, qOff[0], TIP, { me }) : 'no plan';
ok(!!me && qOff.length > 0, 'test wallet ' + (me || '').slice(0, 10) + '… has ' + qOff.reduce((n, q) => n + (q.petIds || [q.petId]).length, 0) + ' pets to feed');
ok(/too small for its meal|below its meal/.test(why || ''), 'gate off: the plan at the sale price is refused before signing (' + String(why).slice(0, 90) + '…)');
const salePlan = qOff[0]; w = null;

/* 2. gate on */
V._setGraceKeep(END);
w = V.replay(rows, hashes, [], Object.assign(opts(TIP), { _forkSave: true }));
const q = V.feedQueue(w, me, null, TIP + 1), plan = q[0], ids = plan.petIds || [plan.petId];
const full = ids.reduce((s, id) => s + V.mealCost(w, w.byId[id], V.mealFor(w.byId[id].care, w.byId[id].species, END, V.petThresholds(w, w.byId[id], END)), END, true), 0);
ok(Math.abs(plan.amount - full) < 1e-6 && plan.amount > salePlan.amount * 2, 'gate on: Feed plans the full price (' + plan.amount + ', sale plan was ' + salePlan.amount + ')');
ok(V.sendBlock(w, plan, TIP, { me }) === null, 'gate on: the check before signing lets it through');
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: TIP }));
const pbal = x => ((x.pantry || {})[me] || {}).bal || 0, bal0 = pbal(w);
{ const r1 = row(me, plan.tag, END, plan.amount), w1 = run([r1], END), lg = w1.log.filter(l => l.tx === r1.tx_hash), fed = lg.find(l => l.kind === 'feed'), keep = lg.find(l => l.graceKeep);
  const sale = ids.reduce((s, id) => s + V.mealCost(w, w.byId[id], V.mealFor(w.byId[id].care, w.byId[id].species, END, V.petThresholds(w, w.byId[id], END)), TIP), 0); /* the sale price (live at TIP; the page never prices the grace) */
  ok(fed && (fed.petIds || [fed.petId]).length === ids.length, 'lands in the grace (' + END + '): all ' + ids.length + ' pets fed');
  const P1 = (w1.pantry || {})[me] || {}; console.log('  pantry: balance ' + bal0 + ' -> ' + P1.bal + ', kept from the grace ' + P1.grace + ', spent ' + P1.spent);
  ok(keep && Math.abs((P1.grace || 0) - (plan.amount - sale)) < 2e-8 && P1.bal + 1e-9 >= Math.min(bal0, 0) && Math.abs(keep.graceKeep - (plan.amount - sale)) < 2e-8, 'the ' + (keep && keep.graceKeep) + ' XCPETS above the sale price went into the Pantry (nothing lost)'); }
{ const r2 = row(me, plan.tag, END + 6, plan.amount), w2 = run([r2], END + 6), lg = w2.log.filter(l => l.tx === r2.tx_hash), fed = lg.find(l => l.kind === 'feed');
  ok(fed && (fed.petIds || [fed.petId]).length === ids.length && !lg.some(l => l.graceKeep) && Math.abs(pbal(w2) - bal0) < 1e-9, 'lands after the grace (' + (END + 6) + '): the same burn pays exactly, nothing kept'); }
{ const r3 = row(me, salePlan.tag, END + 1, salePlan.amount), w3 = run([r3], END + 1), lg = w3.log.filter(l => l.tx === r3.tx_hash), fed = lg.find(l => l.kind === 'feed');
  ok(fed && (fed.petIds || [fed.petId]).length === (salePlan.petIds || [salePlan.petId]).length && !lg.some(l => l.graceKeep), 'a sale-priced feed signed during the sale is still taken in the grace'); }
{ const hp = V.costAt(w, 69, END), r4 = row(me, 'pet:hatch', END, hp), r5 = row(me, 'pet:hatch', END, V.costAt(w, 69, TIP)), w4 = run([r4, r5], END);
  const k4 = w4.log.filter(l => l.tx === r4.tx_hash && l.graceKeep)[0], k5 = w4.log.filter(l => l.tx === r5.tx_hash && l.graceKeep)[0];
  ok(hp === V.costAt(w, 69, END + 6) && k4 && Math.abs(k4.graceKeep - (hp - V.costAt(w, 69, TIP))) < 2e-8, 'a full-price hatch (' + hp + ') in the grace keeps ' + (k4 && k4.graceKeep) + ' in the Pantry');
  ok(!k5 && w4.log.some(l => l.tx === r5.tx_hash && l.kind !== 'rejected'), 'a sale-priced hatch in the grace is taken as before, nothing kept'); }
V._setGraceKeep(TIP - 30); ok(V.prizeMeal(w, TIP) === V.costAt(w, 69, END + 6) && V.prizeMeal(w, END) === V.costAt(w, 69, END + 6), 'Daily Loot / welcome meals are worth a full meal, in a live sale and its grace too (' + V.prizeMeal(w, TIP) + ')');
V._setGraceKeep(null); ok(V.prizeMeal(w, TIP) === V.costAt(w, 69, TIP), 'gate off: prize meals at the sale price as before');
V._setGraceKeep(gate0); w = null;
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
