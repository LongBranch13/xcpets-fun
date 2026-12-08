#!/usr/bin/env node
/* Pantry "Add all hungry" / "Add all" (Jake Dec 5 2026, "Can it feed all hungry?"). Runs js/v2-pantry.js lists / after with a stub world:
 * one tap adds only pets the Pantry will really feed, never a discarded pet (on chain, still confirming or this browser's pile; Jake Dec 4 2026:
 * discarded pets never show in hungry counts or to-dos), and the "After saving" line is priced by the rules' own pantryInfo on the new list. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const ME = 'bc1qme', store = { ['xcpets-hidden-mainnet-' + ME]: JSON.stringify([5]) };
const ctx = { console, Set, Map, Math, JSON, Object, Array, String, Number, setInterval() {}, setTimeout() {},
  location: { search: '' }, document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
  localStorage: { getItem: k => store[k] || null, setItem() {} } };
ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
['js/v2-own.js', 'js/v2-pantry.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const P = ctx.V2Pantry;
/* pets: 1 hungry, 2 hungry already listed, 3 fed, 4 Mythic (never eats), 5 hungry but in this browser's Discard pile,
 * 6 hungry but discarded on chain, 7 hungry zombie, 8 hungry, someone else's */
const pets = [
  { id: 1, owner: ME, hungry: true, stage: 2 }, { id: 2, owner: ME, hungry: true, stage: 2 }, { id: 3, owner: ME, hungry: false, stage: 3 },
  { id: 4, owner: ME, hungry: true, stage: 5 }, { id: 5, owner: ME, hungry: true, stage: 1 }, { id: 6, owner: ME, hungry: true, stage: 1, hd: ME },
  { id: 7, owner: ME, hungry: true, stage: 2, zombie: { end: null } }, { id: 8, owner: 'bc1qyou', hungry: true, stage: 1 }];
const w = { tip: 100, pets, byId: {}, pantry: { [ME]: { bal: 10, paid: 10, spent: 0, meals: 0, ids: [2], last: null } } }; pets.forEach(p => { w.byId[p.id] = p; });
let infoCalls = 0;
const V = { isZ: p => !!p.zombie, hdOn: () => true, refList: (W, me) => W.pets.filter(p => p.owner === me),
  pantryInfo: (W, me) => { infoCalls++; const ids = W.pantry[me].ids; return { daily: ids.length * 3, ids }; } };
const c = { u: {}, v: V, w, me: ME, nb: 101 }, I = { bal: 10, ids: [2], eat: [2], daily: 3 };
const st = P.state();
let L = P._lists(c, I);
ok(JSON.stringify(L.canHungry) === '[1]', 'Add all hungry = only #1 (not the listed, Mythic, discarded, zombie or other wallet\'s pets): ' + JSON.stringify(L.canHungry));
ok(JSON.stringify(L.canAll) === '[1,3]', 'Add all = #1 and the fed #3, nothing the Pantry skips: ' + JSON.stringify(L.canAll));
ok(L.hungry.every(x => x.p.id !== 5 && x.p.id !== 6), 'the Hungry now shelf leaves discarded pets out');
L.canAll.forEach(id => st.add.add(id)); st.ver = 1;
const A = P._after(c, I);
ok(A && A.n === 3 && A.daily === 9, 'After saving: 3 pets on the list, priced by pantryInfo on the new list (' + JSON.stringify(A) + ')');
ok(w.pantry[ME].ids.length === 1, 'pricing the new list leaves the real world untouched');
const n0 = infoCalls; P._after(c, I); ok(infoCalls === n0, 'the price is remembered until the picks change');
st.add.clear();
console.log('pantry-add-all: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
