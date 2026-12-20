#!/usr/bin/env node
/* Pantry XCPETS that feed no one (Dec 20 2026, a player: "came back to find all of my pets dead ... all the XCPETS are unused in the pantry.
 * none of the pets i put in there actually ate"). The Pantry feeds only listed pets: 18 wallets held ~2.06M XCPETS with nobody listed while
 * their pets starved. Runs js/v2-pantry.js with a stub world and checks the page now:
 *   - says on the Pantry line how many starving pets it won't feed (not listed), never counting a discarded pet, and one tap marks them;
 *   - says when picks are not saved yet (they live only in the page until a Save burn confirms);
 *   - refuses to put XCPETS in with nobody on the list, and opens the picker instead;
 *   - Autopay on a feed sheet no longer presses Cancel on the feed: it marks the pets and opens the Pantry once the sheet closes;
 *   - V2Pantry.needs() (Play's Today tab badge) counts both.
 *   node tools/pantry-idle-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const ME = 'bc1qme', store = {};
let clickL = null, intervals = [], toasts = [], cfNoClicks = 0, sheetOn = true, confirmCalls = [];
const el = id => {
  if (id === 'cfNo') return { disabled: false, click() { cfNoClicks++; } };
  if (id === 'confirmBox') return { classList: { contains: k => k === 'on' && sheetOn } };
  if (id === 'pantryCard') return card;
  return null; };
const card = { style: {}, firstChild: null, innerHTML: '', querySelectorAll: () => [], querySelector: () => null, setAttribute() {}, scrollIntoView() { card.shown = (card.shown || 0) + 1; } };
const split = { getAttribute: () => 'play' };
const ctx = { console, Set, Map, Math, JSON, Object, Array, String, Number, setInterval(f) { intervals.push(f); }, setTimeout() {},
  location: { search: '' }, document: { getElementById: el, querySelector: s => s === '[data-split]' ? split : null, querySelectorAll: () => [], addEventListener(k, f) { if (k === 'click') clickL = f; } },
  localStorage: { getItem: k => store[k] || null, setItem() {} } };
ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
/* pets: 1 starving + Pantry can feed, 2 starving on the list, 3 starving but discarded on chain, 4 fine, 5 starving Mythic (never eats), 6 starving zombie */
const pets = [
  { id: 1, owner: ME, stage: 2, neglected: true, deathBlock: 200 }, { id: 2, owner: ME, stage: 2, neglected: true, deathBlock: 200 },
  { id: 3, owner: ME, stage: 2, neglected: true, deathBlock: 200, hd: ME }, { id: 4, owner: ME, stage: 3, neglected: false, deathBlock: 900 },
  { id: 5, owner: ME, stage: 5, neglected: true, mythicCare: true, deathBlock: null }, { id: 6, owner: ME, stage: 2, neglected: true, deathBlock: 200, zombie: { end: null } }];
const w = { tip: 100, pets, byId: {}, pantry: { [ME]: { bal: 5000, paid: 5000, spent: 0, meals: 0, ids: [2], last: null } } }; pets.forEach(p => { w.byId[p.id] = p; });
const V = { pantryGate: () => 50, isZ: p => !!(p.zombie && !p.zombie.end), hdOn: () => true, refList: (W, me) => W.pets.filter(p => p.owner === me),
  pantryInfo: (W, me) => { const P = W.pantry[me]; return { on: true, bal: P.bal, ids: P.ids.slice(), eat: P.ids.slice(), daily: P.ids.length * 3, days: 9, last: null, nextFeed: 144 }; },
  pantryPlan: (W, me, o) => ({ plans: [{ tag: o.add && o.add.length ? 'pet:pp:x' : 'pet:pantry', amount: o.amount || 1e-8 }], skipped: [] }) };
ctx.V2Rules = V;
ctx.V2UI = { world: () => w, ME, S: () => ({ tip: 100 }), toast: t => toasts.push(t), sendWhy: () => null, confirmPlans: (k, plans) => confirmCalls.push(plans) };
['js/v2-own.js', 'js/v2-pantry.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const P = ctx.V2Pantry, st = P.state();
ctx.V2UI.ME = ME; ctx.V2Mock = { ME };
const c = { u: ctx.V2UI, v: V, w, me: ME, nb: 101, live: true, gate: 50 };
const I = V.pantryInfo(w, ME);

/* 1. starving pets the Pantry won't feed */
ok(JSON.stringify(P.offList(c, I)) === '[1]', 'starving, not listed, the Pantry could feed it: only #1 (not the listed #2, discarded #3, Mythic #5, zombie #6): ' + JSON.stringify(P.offList(c, I)));
let line = P._line(c, I);
ok(/data-pp-starve="1"/.test(line) && /won't feed it/.test(line) && /data-pp="starve"/.test(line), 'the Pantry line says 1 starving pet is off the list, with the button that lists it');
ok(P.needs(c) === 1, 'the Today tab badge counts it (needs = 1)');
w.pantry[ME].bal = 0; ok(P.offList(c, V.pantryInfo(w, ME)).length === 0, 'no Pantry XCPETS: no "won\'t feed" line (the usual feed prompts own that)'); w.pantry[ME].bal = 5000;

/* 1b. from the Pantry-saves gate (rules): a starving pet that had a paid meal is saved by the rule, so it is not "won't feed" */
pets[0].feedDays = { 6800: 1 }; V.pantrySaveOn = () => true;
ok(P.offList(c, I).length === 0, 'Pantry saves on: a starving pet you fed before is not counted as "won\'t feed"');
pets[0].feedDays = {}; ok(JSON.stringify(P.offList(c, I)) === '[1]', 'Pantry saves on: a starving pet with no paid meal (box hatchling) still is');
delete V.pantrySaveOn;

/* 2. unsaved picks */
st.add.add(1); line = P._line(c, I);
ok(/data-pp-unsaved/.test(line) && /not saved yet/.test(line), 'a marked pet shows "not saved yet" on the line');
ok(!/data-pp-starve/.test(line), 'a pet marked to go on is no longer counted as off the list');
ok(P.needs(c) === 1, 'needs counts the unsaved pick');
st.add.clear();

/* 3. money with nobody to feed */
w.pantry[ME].ids = []; st.amount = '77777'; toasts = []; confirmCalls = [];
P._save();
ok(confirmCalls.length === 0 && toasts.some(t => /Pick pets for the list first/.test(t)), 'Save refuses XCPETS with nobody on the list (no sign sheet), and says why');
ok(st.open && st.shelf === 'hungry', '... and opens the picker on Hungry now');
st.add.add(1); P._save();
ok(confirmCalls.length === 1, 'with a pet picked the same Save opens the sign sheet');
st.add.clear(); st.amount = ''; w.pantry[ME].ids = [2];
st.amount = '500'; confirmCalls = []; P._save(); ok(confirmCalls.length === 1, 'a top-up with pets already on the list still works'); st.amount = '';

/* 4. Autopay keeps the feed */
const src = fs.readFileSync(path.join(ROOT, 'js/v2-pantry.js'), 'utf8');
ok(!/\$\('cfNo'\)/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'v2-pantry.js never presses the feed sheet\'s Cancel');
const note = P.cfNote([{ tag: 'pet:feed:1', petIds: [1] }], w);
ok(/data-ppauto/.test(note) && /Also set up autopay/.test(note), 'the feed sheet offers "Also set up autopay"');
const btn = { disabled: false, textContent: '', closest: s => s === '[data-ppauto]' ? btn : null };
sheetOn = true; cfNoClicks = 0; clickL({ target: btn });
ok(cfNoClicks === 0, 'pressing it does not cancel the feed');
ok(st.add.has(1) && btn.disabled, 'it marks the pet to go on the list and the button says so');
st.open = false; intervals.forEach(f => { try { f(); } catch (e) { } });
ok(!st.open, 'the Pantry waits while the feed sheet is open');
sheetOn = false; intervals.forEach(f => { try { f(); } catch (e) { } });
ok(st.open && card.shown > 0, 'once the sheet closes the Pantry opens (and scrolls into view, which switches Play to its tab) with the marked pet');
console.log('pantry-idle: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
