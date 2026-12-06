#!/usr/bin/env node
/* pantry-room (Dec 4 2026 flow audit): a Pantry deposit is checked against how much the listed pets can still eat (js/v2-pantry.js room /
 * roomNote). Pantry XCPETS can't be taken back out, and pets stop eating at Mythic care, so a 10,000 chip on two nearly grown pets used to
 * park most of it for good. Runs the real file in a vm with the rules' meal functions stubbed: a pet 3 meals from Mythic care at 10 XCPETS a
 * meal can eat 30 more; a Mythic, a dead pet and someone else's pet eat nothing. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const src = fs.readFileSync(path.join(__dirname, '../js/v2-pantry.js'), 'utf8');
const ctx = { V2Own: { onChain: () => false }, document: { getElementById: () => null, head: { appendChild() {} }, createElement: () => ({}), querySelector: () => null }, location: { search: '' }, setInterval: () => 0, setTimeout: () => 0, Set, Array, Math, Number, String };
ctx.window = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
const ME = 'me', TH = [0, 10, 20, 30, 40, 50];
const V = { mealFor: (care, sp, b, th) => (care >= th[5] ? 0 : Math.min(10, th[5] - care)), mealCost: (w, p, m) => m, petThresholds: () => TH };
const pets = [{ id: 1, owner: ME, care: 20, species: 'x' }, { id: 2, owner: ME, care: 45, species: 'x' }, { id: 3, owner: ME, care: 50, mythicCare: true, stage: 5 }, { id: 4, owner: ME, dead: true, care: 0 }, { id: 5, owner: 'other', care: 0 }];
const w = { byId: {} }; pets.forEach(p => { w.byId[p.id] = p; });
const c = { v: V, w, me: ME, nb: 100 }, I = { ids: [1, 2, 3, 4, 5], bal: 0 };
const R = ctx.V2Pantry.room(c, I);
ok(R === 35, 'the list can eat 30 (pet #1: 3 meals of 10) + 5 (pet #2: one last small meal) = 35 XCPETS; Mythic, dead and not-mine pets eat nothing (got ' + R + ')');
ok(ctx.V2Pantry.room(c, { ids: [3], bal: 0 }) === 0, 'a list of only a Mythic can eat nothing more');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
