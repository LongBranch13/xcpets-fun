#!/usr/bin/env node
/* Slot words match (Dec 4 2026, gear audit): the rules keep "Outfits" / "Footwear", the page says "Armor" / "Ride". js/slot-names.js now
 * rewrites every rules answer a page shows (why / label / msg / reason / note of *Why, *Preview, *Plan(s), *Check and sendBlock).
 * Checks: refusals and labels say Armor / Ride, tags (OUTFITS / FOOTWEAR codes) never change, answers without those words are untouched,
 * and a real rules refusal for a closed body slot reads Armor. node tools/slot-words-test.js */
'use strict';
const { load } = require('./lib/load-rules');
const V = load().V2Rules, raw = Object.assign({}, V);
global.window = { V2Rules: V }; require('../js/slot-names.js');
const X = window.XcpSlots;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(X.words('Footwear slot not open') === 'Ride slot not open', 'a refusal string');
const r = X.words({ ok: false, why: 'two pieces for the Outfits slot', tag: 'pet:c:roll:OUTFITS', amount: 5 });
ok(r.why === 'two pieces for the Armor slot' && r.tag === 'pet:c:roll:OUTFITS' && r.amount === 5, 'an answer object: words change, the tag code and amount do not');
const L = X.words([{ label: 'Dust roll (Footwear)', tag: 'pet:dust:FOOTWEAR' }]);
ok(L[0].label === 'Dust roll (Ride)' && L[0].tag === 'pet:dust:FOOTWEAR', 'a list of plans');
const n = X.words({ plans: [{ label: 'x (Outfits)' }] }); ok(n.plans[0].label === 'x (Armor)', 'plans one level down');
ok(X.words('👗 Outfits are saved looks') !== undefined, 'a string with no rules slot word is returned');
ok(JSON.stringify(V.raidPlan(5, {}, 980000, 0)) === JSON.stringify(raw.raidPlan(5, {}, 980000, 0)), 'an answer without slot words is unchanged');
ok(typeof V.sendBlock === 'function' && V.sendBlock.__slot0 === raw.sendBlock, 'sendBlock is wrapped (refusals in the sign gate read the same words)');
ok(!V.hybridPlan.__slot0, 'hybridPlan (parts, not words) is left alone');
const slotWhy = (raw.slotLabel('body') + ' slot not open'); ok(/Outfits/.test(slotWhy) && /Armor/.test(X.words(slotWhy)), 'the rules\' own label still says Outfits (replay unchanged), the page says Armor');
ok(V.slotLabel('feet') === 'Ride' && V.slotLabel('body') === 'Armor', 'slotLabel for pages');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
