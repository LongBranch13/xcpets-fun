#!/usr/bin/env node
/* Slow taps on big wallets, root causes (Dec 4 2026, tap robot as a 100,000-pet wallet: presses froze 1-3 s, mostly from work that landed under
 * the press, not the press itself). Runs the real code with stubs:
 *  1. js/v2-split.js takeMine: the check worker's "nothing changed" answer no longer rebuilds the whole owner world (it took the wallet's
 *     side records in place, and repaints only when one of them changed); fights still go to their own places (fightsById).
 *  2. a block's changed pets updated in place change V2Own.stamp (V2Own.touch), so answers kept per stamp are worked out again.
 *  3. UXB.pendingMine(w) counts the same waiting gear rolls as pendingForIds(mine(w)), from the few waiting rolls (the Rare Room wheel asks
 *     it on every animation frame).
 *  4. V2Own.questState(p, b) gives the same away / Nap Time / free-quest answers as V2Rules.questInfo without its looks (questInfo sorts every
 *     look copy in the world; once per Mythic it froze Gooby's Motel "My cooldowns" 13 s on the places-perf stress wallet). The cooldowns list
 *     and the quest board ask questState, never questInfo per pet.
 *   node tools/tap-roots-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const stub = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : (typeof k === 'string' ? () => null : undefined) });
const me = 'bc1qme';

/* 1 + 2: takeMine */
{ const pets = [1, 2, 3].map(id => ({ id, owner: me, care: id, stage: 2, worn: [] })), byId = {}; pets.forEach(p => { byId[p.id] = p; });
  const shown = { _view: 1, _full: 1, byId, pets, items: {}, fights: [], deeds: {}, mythicOwners: {}, breedReqs: [], tip: 100 };
  let sets = 0;
  const win = { console, Date, JSON, Math, Set, Map, WeakMap, WeakSet, Object, Array, Promise, setTimeout, clearTimeout, setInterval: () => 0,
    location: { search: '', pathname: '/play.html', hash: '', origin: 'https://xcpets.fun' }, localStorage: { getItem: k => k === 'xcpets-v2-me' ? me : null, setItem() {} }, addEventListener() {}, navigator: {},
    document: stub({ readyState: 'complete', body: stub({ dataset: {} }), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }),
    V2Mock: { world: () => shown, setViewWorld: w => { sets++; ok(w === shown, 'the shown world object is kept (nothing rebuilt)'); } } };
  win.window = win.self = win; vm.createContext(win);
  vm.runInContext(rd('js/v2-own.js'), win); vm.runInContext(rd('js/v2-split.js'), win, { filename: 'js/v2-split.js' });
  const S = win.V2Split, O = win.V2Own;
  const st0 = O.stamp(shown, me);
  S._takeMine({ mode: 'diff', total: 1, last: true, pets: [], fights: [] });
  ok(sets === 0, 'an empty answer with nothing new repaints nothing');
  S._takeMine({ mode: 'diff', total: 1, last: true, pets: [], fights: [{ id: 3, a: 1, b: 2 }] });
  ok(sets === 1 && shown.fights.length === 3 && shown.fights[2] && shown.fights[2].id === 3 && !shown.fights[0], 'an empty answer with a new fight puts it in its own place and repaints once');
  S._takeMine({ mode: 'diff', total: 1, last: true, pets: [], fights: [{ id: 3, a: 1, b: 2 }] });
  ok(sets === 1, 'the same fight again repaints nothing');
  ok(O.stamp(shown, me) !== st0, 'a side record taken in place changes V2Own.stamp');
  const st1 = O.stamp(shown, me), before = shown.byId[2];
  S._takeMine({ mode: 'diff', total: 1, last: true, pets: [{ id: 2, owner: me, care: 99, stage: 3 }] });
  ok(shown.byId[2] === before && before.care === 99 && before.stage === 3, 'a changed pet is updated in place (same pet object)');
  ok(O.stamp(shown, me) !== st1, 'a pet changed in place changes V2Own.stamp (answers kept per stamp are worked out again; js/v2-split.js bumps w._rev)');
  const st2 = O.stamp(shown, me); ok(O.stamp(shown, me) === st2, 'the stamp stays the same while nothing changes'); }

/* 3: pendingMine */
{ const w = { byId: {} }; [[1, me], [2, me], [3, 'other'], [4, me]].forEach(([id, owner]) => { w.byId[id] = { id, owner }; }); w.byId[4].released = true; w.byId[2].hd = me;
  w.pets = Object.values(w.byId);
  const pend = [{ tx: 'a', tag: 'pet:roll:1' }, { tx: 'b', tag: 'pet:roll:1' }, { tx: 'c', tag: 'pet:roll:2' }, { tx: 'd', tag: 'pet:roll:3' }, { tx: 'e', tag: 'pet:roll:4' }, { tx: 'f', tag: 'pet:spin' }, { tx: 'g', tag: 'pet:fr:1' }, { tx: 'h', tag: 'pet:roll:1' }];
  const U = { ME: me, S: () => ({ rows: [{ tx_hash: 'h' }] }), mine: w2 => w2.pets.filter(p => p.owner === me && !p.released && p.hd !== me), world: () => w };
  const UXB = {};
  const win = { console, JSON, Math, Object, Array, Set, Map, WeakMap, Date, setTimeout: () => 0, clearTimeout() {}, localStorage: { getItem: () => null, setItem() {} }, location: { search: '' },
    V2Mock: { myPending: () => pend }, V2UI: U, V2Rules: stub({}), V2Render: stub({}), Intl, UXB, document: stub({ getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: stub({}), head: stub({}) }), addEventListener() {} };
  win.window = win.self = win; vm.createContext(win); vm.runInContext(rd('js/v2-own.js'), win);
  let err = null; try { vm.runInContext(rd('js/ux-batch.js'), win, { filename: 'js/ux-batch.js' }); } catch (e) { err = e; }
  const X = win.UXB;
  ok(!!(X && X.pendingMine), 'UXB.pendingMine is there' + (err && !(X && X.pendingMine) ? ' (load: ' + err.message + ')' : ''));
  if (X && X.pendingMine) {
    const want = X.pendingForIds(U.mine(w).map(p => p.id));
    ok(want === 3 && X.pendingMine(w) === want, 'pendingMine = pendingForIds(mine): ' + X.pendingMine(w) + ' vs ' + want + ' (#1 twice + its free roll; #2 discarded, #3 not mine, #4 released, the spin and a confirmed roll left out)'); } }

/* 4: questState = questInfo's quest part, and the per-pet lists use it */
{ const ctx = require('./lib/fork-replay').load(), R = ctx.V2Rules, win = { V2Rules: R }; win.window = win; vm.createContext(win);
  vm.runInContext(rd('js/v2-own.js'), win); const O = win.V2Own, code = R.QUEST_CODES[0], len = R.QUESTS[code].len, b0 = 978900;
  const pets = [
    { id: 1, owner: me, quest: { code, start: b0 - 5, end: b0 - 5 + len, free: true } },
    { id: 2, owner: me, quest: { code, start: b0 - len - 3, end: b0 - 3 }, napUntil: b0 - 3 + len / 2, napBlocks: len / 2, questHist: [{ code }] },
    { id: 3, owner: me, freeQuest: true },
    { id: 4, owner: me, freeQuest: true, questHist: [{ code }] },
    { id: 5, owner: me } ];
  const w = { pets, byId: {}, tip: b0, lookCopies: {} }; pets.forEach(p => { w.byId[p.id] = p; });
  let same = 0, n = 0;
  pets.forEach(p => [b0, b0 + 1, b0 + len, b0 + 2 * len].forEach(b => { const I = R.questInfo(w, p, b), S = O.questState(p, b); n++;
    if (JSON.stringify([I.away, I.napUntil, I.freeQuest]) === JSON.stringify([S.away, S.napUntil, S.freeQuest])) same++; else console.log('     differs #' + p.id + ' at ' + b, JSON.stringify(I.away), I.napUntil, I.freeQuest, '|', JSON.stringify(S)); }));
  ok(same === n, 'questState answers like questInfo (away, Nap Time, free quest): ' + same + ' of ' + n);
  ['js/v2-quest-clarity.js', 'js/v2-quest-board.js'].forEach(f => { const bad = rd(f).split('\n').filter(l => /questInfo\(/.test(l) && !/V2Own\.questState/.test(l));
    ok(!bad.length, f + ' never asks questInfo per pet in its list (' + bad.length + ')'); }); }

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
