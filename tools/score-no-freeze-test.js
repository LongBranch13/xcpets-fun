#!/usr/bin/env node
/* Never grade every pet in a tap (Dec 2 2026, Jake: "pet cemetery is still freezing for me. its unplayable").
 * PetScore.of / rarity / bitsOf / discardInfo graded every pet of the world in one go. On a page holding the whole game (~242,000 pets) a
 * grave tap froze 5.4 s at laptop speed. Now, on a page's own thread, a big world is graded in the background in ~12 ms slices, and every
 * step over the population is a slice-able loop (pctMap counts values instead of sorting every pet; ranks come from score buckets).
 * This checks, on a made-up world of 20,000 pets:
 *   - Node (server, tests) still grades at once, and the counted pctMap / bucketed ranks give exactly the numbers of the old sort-based
 *     ones (kept below as the reference);
 *   - in a page, of() on a big world answers at once (null the first time), grades in slices no longer than ~60 ms, then fires
 *     'xcpets-score-ready' with the same numbers as compute(); the next world gets the last grading until its own lands;
 *   - get(w, { now: true }) still grades at once; small worlds are graded at once as before.
 *   node tools/score-no-freeze-test.js */
'use strict';
const WC = require('./lib/work-clock'); /* time caps grow with this machine's load (tools/time-cap-guard-test.js) */
const path = require('path'), fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const SRC = fs.readFileSync(path.join(__dirname, '../js/pet-score.js'), 'utf8');
function world(n, seed) { let s = seed || 7; const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const SP = ['pepe', 'doge', 'wojak', 'chud', 'bobo', 'kek', 'mumu'], E = ['a', 'b', 'c', 'd'], pets = [];
  for (let i = 1; i <= n; i++) pets.push({ id: i, species: SP[Math.floor(r() * SP.length)], stats: { vigor: Math.floor(r() * 30), spark: Math.floor(r() * 30), grit: Math.floor(r() * 30) },
    art: { eyes: E[Math.floor(r() * 4)], pattern: E[Math.floor(r() * 4)], background: E[Math.floor(r() * 3)], crown: r() < 0.1 ? 'x' : '', cheeks: r() < 0.5 }, care: Math.floor(r() * 70000), wins: Math.floor(r() * 5), losses: Math.floor(r() * 5),
    dead: r() < 0.3, parents: r() < 0.2 ? [1, 2] : null, mutation: r() < 0.02 ? { kind: 'odd' } : null, feedDays: {} });
  return { tip: 978000, pets, items: {}, itemList: [{ wonBy: 3, tier: 2, item: 'x' }, { rolledOn: 9, tier: 3, item: 'y' }] }; }
/* the reference: the pre-Dec-2 pctMap (sort every pet) and rank order (one sort), to prove the counted / bucketed versions give the same */
function pctMapOld(vals) { var n = vals.length, idx = vals.map(function (v, i) { return i; }).sort(function (a, b) { return vals[a] - vals[b]; }), out = new Array(n), i = 0;
  while (i < n) { var j = i; while (j + 1 < n && vals[idx[j + 1]] === vals[idx[i]]) j++; var pc = n === 1 ? 0.5 : ((i + j) / 2) / (n - 1); for (var k = i; k <= j; k++) out[idx[k]] = pc; i = j + 1; } return out; }

/* 1. Node: graded at once, deterministic, rank order = sort by score then id */
const PS = require('../js/pet-score.js');
const w1 = world(20000), r1 = PS.compute(w1), g1 = PS.get(w1);
ok(g1 && g1.n === r1.n && JSON.stringify(g1.ranked.slice(0, 50)) === JSON.stringify(r1.ranked.slice(0, 50)), 'Node: get() grades at once, like compute()');
const sorted = r1.ranked.slice().sort((a, b) => b.score - a.score || a.id - b.id);
ok(sorted.every((x, i) => x === r1.ranked[i]), 'ranks are in score order, ties by id (bucketed, same as one big sort)');
ok(r1.ranked.every((x, i) => i === 0 || (r1.ranked[i - 1].score === x.score ? r1.ranked[i - 1].rank === x.rank : x.rank === i + 1)), 'tied scores share a rank, the next rank skips');
/* pctMap: counted == sorted, on values with many ties, floats and one-element lists (pctMap is internal: drive it through a sandbox copy) */
const box = { module: { exports: {} } }; box.globalThis = box; vm.createContext(box); vm.runInContext(SRC.replace("var api = {", "var api = { _pctMap: pctMap,"), box);
const pm = box.module.exports._pctMap; let same = true;
[[5], [], [3, 3, 3], [1, 2, 2, 3, 0.5, 0.5, 9], Array.from({ length: 5000 }, (_, i) => (i * 7919) % 97), Array.from({ length: 3000 }, (_, i) => Math.log(3000 / (1 + (i % 13))))].forEach(v => { if (JSON.stringify(pm(v)) !== JSON.stringify(pctMapOld(v))) same = false; });
ok(same, 'counted pctMap gives exactly the sorted mid-rank numbers (ties, floats, empty, one value)');

/* 2. a page: of() never grades a big world in the tap */
function page() { const ev = []; const doc = { createElement: () => ({ style: {} }), head: null, dispatchEvent: e => ev.push(e.type), addEventListener() {} };
  const T = []; const ctx = { document: doc, CustomEvent: function (t) { this.type = t; }, setTimeout: (f) => { T.push(f); return T.length; }, Date, Math, JSON, Object, Array, Map, WeakMap, Number, String, isFinite, Error };
  ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(SRC, ctx); return { PS: ctx.PetScore, ev, T, run() { let longest = 0, n = 0; while (T.length && n < 1e6) { const f = T.shift(); const t = Date.now(); f(); longest = Math.max(longest, Date.now() - t); n++; } return { longest, n }; } }; }
const P = page(), wb = world(20000);
let t = Date.now(); const first = P.PS.of(wb, wb.pets[10]); const tapMs = Date.now() - t;
ok(first === null && tapMs < WC.cap(50), 'page: of() on a 20,000-pet world answers at once (' + tapMs + ' ms, null until graded)');
ok(P.PS.rarity(wb, wb.pets[10]) === null && P.PS.bitsOf(wb, wb.pets[10]) === -1, 'page: rarity()/bitsOf() wait for the grading too (no grading in the tap)');
const run = P.run();
ok(run.n > 10, 'page: graded in ' + run.n + ' slices');
ok(run.longest < WC.cap(80), 'page: longest slice ' + run.longest + ' ms (each step over every pet is cut into ~12 ms pieces)');
ok(P.ev.indexOf('xcpets-score-ready') >= 0, "page: 'xcpets-score-ready' fires when the grading lands");
const ref = PS.compute(wb), got = P.PS.get(wb);
ok(got && JSON.stringify(got.ranked.map(x => [x.id, x.score, x.rank, x.rarityBits, x.top])) === JSON.stringify(ref.ranked.map(x => [x.id, x.score, x.rank, x.rarityBits, x.top])), 'page: the background grading has exactly the numbers compute() gives');
ok(P.PS.of(wb, wb.pets[10]) && P.PS.of(wb, wb.pets[10]).score === ref.byId[wb.pets[10].id].score, 'page: of() answers from the finished grading');
/* the next block: a new world object gets the last grading at once (display only, same pets by id) while its own is made */
const wb2 = Object.assign({}, wb, { tip: wb.tip + 1, pets: wb.pets.slice() });
const stale = P.PS.of(wb2, wb2.pets[10]);
ok(stale && stale.score === ref.byId[wb.pets[10].id].score, 'page: a new world shows the last grading until its own lands (no blank, no freeze)');
P.run(); ok(P.PS.get(wb2) && P.PS.get(wb2).tip === wb2.tip, "page: then the new world's own grading lands");
t = Date.now(); const now = P.PS.get(world(20000, 9), { now: true }); ok(now && now.n > 0, 'page: get(w, { now: true }) still grades at once when asked (' + (Date.now() - t) + ' ms)');
const ws = world(500), small = P.PS.of(ws, ws.pets[3]); ok(small && small.score === PS.compute(ws).byId[ws.pets[3].id].score, 'page: a small world (a normal fast load) is graded at once, as before');
const wE = { tip: 1, pets: [{ id: 1, community: true }], items: {} }; P.PS.computeAsync(wE, null, r => { ok(r && r.n === 0, 'page: a world with nothing to grade finishes empty'); }); P.run();

/* 3. the callers that used to grade in a tap */
const CEM = fs.readFileSync(path.join(__dirname, '../js/v2-cemetery-scene.js'), 'utf8'), PAP = fs.readFileSync(path.join(__dirname, '../js/v2-papers.js'), 'utf8');
ok(/xcpets-score-ready[\s\S]{0,200}showDetail/.test(CEM), 'cemetery: the open grave line is drawn again when the grading lands');
ok(!/PetScore\.compute\(/.test(PAP), 'papers: no whole-world compute() per world change (uses of())');
console.log('\nscore-no-freeze: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
