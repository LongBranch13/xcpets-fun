#!/usr/bin/env node
/* One "hungry" answer + one chores button (Dec 4 2026, Jake: "do it all in one burn and daily chores are the same right?").
 * His Today card said "Do it all in one burn: 1,007 pets · about 11,739 XCPETS" while the Daily chores line said "feeds 8 pets": V2Own.canEat
 * (Today, My Pets) left out only on-chain discards, the chores plan also this browser's Discard pile and discard burns still confirming.
 * Checks, by running the real code with stubs:
 *  1. V2Own.canEat leaves out every kind of discard (chain, confirming, this browser's pile), with eatOpts read once or left out;
 *  2. the Today card no longer draws its own chores button (Daily chores on My Pets is the one button) and its hungry tile counts like canEat;
 *  3. the Daily chores line shows the plan's own pet count and price.
 *   node tools/one-hungry-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const me = 'bc1qme';

/* 1. canEat */
const store = { ['xcpets-hidden-mainnet-' + me]: JSON.stringify([3]) };
let pendHd = { 2: 1 };
const ctx = { self: {}, localStorage: { getItem: k => store[k] || null }, V2UI: { pendingFeedIds: () => ({ hd: pendHd }) } };
ctx.self = ctx; vm.createContext(ctx); vm.runInContext(rd('js/v2-own.js'), ctx);
const O = ctx.V2Own;
const pet = (id, x) => Object.assign({ id, owner: me, hungry: true, nextMeal: 10, stage: 2 }, x || {});
const P = [pet(1), pet(2), pet(3), pet(4, { hd: me }), pet(5, { zombie: {} }), pet(6, { hungry: false })];
const eo = O.eatOpts(me);
ok(P.filter(p => O.canEat(p, me, eo)).map(p => p.id).join() === '1', 'canEat with eatOpts: only #1 (left out: #2 discard confirming, #3 Discard pile, #4 on chain, #5 zombie, #6 fed)');
ok(P.filter(p => O.canEat(p, me)).map(p => p.id).join() === '1', 'canEat without options gives the same answer');
store['xcpets-hidden-mainnet-' + me] = JSON.stringify([]); O.pileTouched(); /* the page's one writer, v2.js setHidden, says so (Dec 7 2026: the stored pile is read once per task) */
ok(O.canEat(pet(3), me), 'a pet put back from the Discard pile counts as hungry again at once (the pile version changes the answer)');
pendHd = {};
const later = O.eatOpts(me); ok(later && typeof later === 'object', 'eatOpts reads the waiting discards again (kept at most a second)');

/* 2. Today card: no chores button; the hungry tile uses the one answer */
{ const els = {};
  /* any element: known fields, and every other method a no-op */
  const stub = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : (typeof k === 'string' ? () => null : undefined) });
  const el = id => els[id] || (els[id] = stub({ id, hidden: true, innerHTML: '', className: '', style: {}, dataset: {}, classList: stub({ contains: () => false }), querySelectorAll: () => [], parentNode: stub({}), getClientRects: () => [], children: [] }));
  const L = [pet(11), pet(12), pet(13), pet(14)]; /* #12 confirming a discard, #13 in this browser's pile */
  const world = { tip: 144 * 10 + 5, pets: L, byId: {} }; L.forEach(p => { world.byId[p.id] = p; });
  const s2 = { ['xcpets-hidden-mainnet-' + me]: JSON.stringify([13]) };
  const win = { console, Date, JSON, Math, Set, Object, Array, Number, String, setInterval: () => 0, setTimeout: () => 0, requestIdleCallback: () => 0,
    localStorage: { getItem: k => s2[k] || null, setItem() {} }, location: { search: '', pathname: '/play.html', hash: '' }, matchMedia: () => ({ matches: false }),
    V2UI: { pendingFeedIds: () => ({ hd: { 12: 1 } }), ME: me }, V2Mock: { world: () => world } };
  win.self = win.window = win;
  win.document = { readyState: 'complete', getElementById: id => id === 'todayCard' || id === 'dcBtn' || id === 'petsPanel' ? el(id) : (els[id] || null), createElement: () => el('x' + Object.keys(els).length),
    head: el('head'), body: Object.assign(el('body'), { getAttribute: k => k === 'data-split' ? 'play' : null }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: el('html') };
  vm.createContext(win); vm.runInContext(rd('js/v2-own.js'), win);
  win.localStorage.getItem = k => k === 'xcpets-v2-me' ? me : (s2[k] || null);
  let err = null; try { vm.runInContext(rd('js/v2-today.js'), win, { filename: 'js/v2-today.js' }); if (win.V2Today) win.V2Today.paint(); } catch (e) { err = e; }
  const html = Object.values(els).map(e => e.innerHTML || '').join('\n');
  ok(!err && !!win.V2Today, 'the Today card paints with the stubs' + (err ? ': ' + err.message : ''));
  ok(!!html && !/Do it all in one burn|td-chores/.test(html), 'the Today card has no chores button of its own');
  const m = html.match(/class="td-n">([\d,+]+) hungry</);
  ok(!!m && m[1] === '2', 'the hungry tile counts 2 (#11, #14), not the pets being discarded' + (m ? ' [' + m[1] + ']' : ' [no tile]')); }

/* 3. the chores line: the plan's own count and price */
{ const els = {};
  const el = id => els[id] || (els[id] = { id, style: {}, dataset: {}, disabled: false, innerHTML: '', parentNode: { insertBefore() {} }, querySelector: () => null, insertAdjacentHTML() {} });
  el('streakBar');
  const world = { tip: 100, pets: [pet(1), pet(2)] };
  const V2UI = { ME: me, world: () => world, S: () => ({ tip: 100 }), hiddenIds: () => [], pendingFeedIds: () => ({ hd: {} }), myPendingTags: () => [], sendWhy: () => '', toast() {}, render() {}, confirmPlans() {} };
  const V2Rules = { dailyChoresGate: () => 1, frEats: p => p.hungry, dailyChoresPlan: () => ({ plans: [{ tag: 'pet:dc:1:1', amount: 91.5, petIds: [1, 2] }], parts: { feed: 2, wagmi: true }, oldBurns: 2 }) };
  const V2Own = { ownerPets: (w, who) => w.pets.filter(p => p.owner === who), discarded: () => null };
  const win = { V2UI, V2Rules, V2Own, location: { search: '' }, localStorage: { getItem: () => null, setItem() {} }, setInterval: () => 0, setTimeout: () => 0, requestIdleCallback: () => 0, matchMedia: () => ({ matches: false }), console,
    document: { getElementById: id => els[id] || null, createElement: () => el('dcRow'), head: { appendChild() {} }, body: { appendChild() {} } } };
  win.window = win; vm.createContext(win); vm.runInContext(rd('js/v2-chores.js'), win); win.V2Chores.ensure();
  const line = (els.dcRow && els.dcRow.innerHTML) || '';
  ok(/feeds 2 pets · about 92 XCPETS · 1 burn instead of 2/.test(line), 'the Daily chores line shows the plan’s count and price: ' + line.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()); }

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
