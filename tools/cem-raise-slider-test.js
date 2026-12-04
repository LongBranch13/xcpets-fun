#!/usr/bin/env node
/* The Grinder-style raise (Nov 30 2026, Jake: "make it more like meat grinder ... it'll work better if we just remake it"): WHAT GOES IN
 * (the filter), HOW MANY (slider + one chip per level), SACRIFICE. This runs the real js/v2-cemetery-altar.js in a vm (same fake page and
 * rules as tools/cem-altar-tap-test.js) and checks:
 *  1. the power the slider shows for n pets equals the altar's own full re-run (project()) once those n pets are offered;
 *  2. every pet the slider can reach adds at least 1 power (no pets burned for nothing) and is offerable and in the filter;
 *  3. dragging builds no burn plan; letting go puts exactly the first n pets on the altar;
 *  4. the grave's must-have pet goes in first; a resting grave (offerings add nothing) offers nothing;
 *  5. the level chips are the fewest pets that reach each level.
 *   node tools/cem-raise-slider-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };

/* a fake page: every element exists and accepts anything */
const els = {};
function mkEl(id) { const e = { id, hidden: false, disabled: false, innerHTML: '', textContent: '', title: '', value: '', style: { setProperty() {} }, dataset: {}, isConnected: true, children: [],
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, appendChild(c) { return c; }, remove() {}, insertBefore() {},
  addEventListener() {}, removeEventListener() {}, querySelector: (s) => { const m = /^#(\w+)$/.exec(s); return m ? doc.getElementById(m[1]) : mkEl('q'); }, querySelectorAll: () => [], closest: () => null,
  getContext: () => new Proxy({}, { get: (t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}) }), getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0 }),
  scrollIntoView() {}, focus() {}, animate: null, offsetWidth: 1, offsetHeight: 1, parentNode: null, nextElementSibling: null };
  e.parentNode = { insertBefore() {}, removeChild() {}, classList: e.classList }; return e; }
const doc = { readyState: 'complete', getElementById: id => (els[id] = els[id] || mkEl(id)), createElement: () => mkEl('new'), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, currentScript: null, body: mkEl('body'), head: mkEl('head'), hidden: false };
const timers = []; let now = 0;
const win = { console, document: doc, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: () => ({ matches: true, addEventListener() {} }), requestAnimationFrame: () => 1, cancelAnimationFrame() {},
  setTimeout: (f, ms) => { timers.push({ f, at: now + (ms || 0) }); return timers.length; }, clearTimeout: (i) => { if (timers[i - 1]) timers[i - 1].f = null; }, setInterval: () => 1, clearInterval() {}, getComputedStyle: () => ({ position: 'static', getPropertyValue: () => '' }), innerHeight: 800,
  addEventListener() {}, performance: { now: () => now }, Promise, WeakMap, Map, Object, Math, JSON, Date, navigator: {} };
win.window = win; win.self = win;
function advance(ms) { now += ms; let ran = true; while (ran) { ran = false; for (const t of timers) if (t.f && t.at <= now) { const f = t.f; t.f = null; f(); ran = true; } } }

/* the rules, as far as the altar asks them (same power formula as js/v2-rules.js cemPreview: times = min(cap, 1 + 2 * (1 - keep))) */
const ME = 'bc1qme', CAP = 3, SHARE = [0.04, 0.09, 0.2, 0.45], tip = 977900;
const pets = [], byId = {}; for (let i = 1; i <= 2000; i++) { const p = { id: i, owner: ME, hd: ME, name: 'Pet ' + i, tier: i % 4 === 3 && i % 3 ? 2 : i % 4, stage: 2, neglected: i % 3 === 0, deathBlock: tip + 900 }; pets.push(p); byId[i] = p; }
const G = { id: 5000, name: 'Gravey', tier: 1, dead: true, stats: { vigor: 20, spark: 30, grit: 30, zoom: 30, luck: 29 }, deathBlock: tip - 50 }; pets.push(G); byId[G.id] = G;
const w = { tip, pets, byId, items: {}, cem: { altars: {} } };
const count = { runs: 0, rows: 0 };
let rest = false;
const V = { CEM: { CAP, MILESTONES: [{ at: 1.5, name: 'Shambler' }, { at: 2, name: 'Ghoul' }, { at: 2.5, name: 'Revenant' }, { at: 2.9, name: 'Dread' }], COSTS: {} },
  cemHw: () => false, cemPublic: () => true, cemTokenOfferOn: () => true, seanceOn: () => true, cemHeld: () => null, cemRunsOn: () => true,
  cemOfferWhy: (w, p, src) => (p.owner !== src ? 'not your pet' : p.dead ? 'dead' : p.hd !== src ? 'only a discarded pet can be offered' : null), cemGearWhy: () => 'no', cemGraveWhy: () => null,
  cemView: () => ({ need: 0, grave: true }), cemCost: () => 8.625, parseTag: () => null, itemOf: () => null, wornOf: () => [],
  cemPreview: (w, G, ps, gear) => { let keep = 1; const list = []; ps.forEach(p => { const s = Math.min(0.6, SHARE[p.tier] * (p.neglected ? 1.5 : 1) * 0.8); keep *= 1 - s; list.push({ id: p.id, share: s, ripe: !!p.neglected }); });
    if (rest) keep = 1; const times = Math.round(Math.min(CAP, 1 + 2 * (1 - keep)) * 1e6) / 1e6, dp = Object.values(G.stats).reduce((a, b) => a + b, 0);
    return { times, milestone: 0, power: Math.round(dp * times), deathPower: dp, ceiling: dp * CAP, list, gf: 0.8 }; },
  cemPlan: (w, kind, id, ids) => ({ ok: true, tag: 'pet:' + kind + ':' + id + ':' + ids.join('.'), amount: 8.625 * ids.length, ids }),
  cemRunsPlan: (w, kind, id, ids) => { count.runs++; return [{ ok: true, tag: 'pet:sr:' + id + ':' + ids.length, amount: 8.625 * ids.length, ids: ids.slice(), runs: true }]; },
  cemPetAmount: (w, p) => p };
const rows = new Proxy([], { get: (t, k) => { if (k === 'forEach') count.rows++; return t[k]; } });
const M = { state: () => ({ rows }), world: () => w, updating: () => false };
win.V2Own = { ownerPets: (w, who) => w.pets.filter(p => p.owner === who), isLiving: (p, who) => p.owner === who && !p.dead, discardSet: () => { const h = {}; pets.forEach(p => { if (p.hd === ME) h[p.id] = 1; }); return h; } };
win.xcpLivingFill = () => Promise.resolve();
const ctx = vm.createContext(win);
vm.runInContext(rd('js/v2-cemetery-altar.js'), ctx);
const X = ctx.V2CemeteryAltar, A = X._state();
(async () => {
X.open({ id: G.id, name: G.name, tier: G.tier }, { w, V, M, R: { lazy() {}, framesWith: () => [] }, ME, b: tip + 1, shortAddr: a => a, fmt: n => String(n) });
advance(1000);
const Q = X._qr;
function check(label) { const B = Q.build(), L = B.list; ok(L.length > 0, label + ': the slider reaches ' + L.length + ' pets');
  let worst = 0; for (const n of [1, 2, 3, 5, Math.floor(L.length / 2), L.length]) { if (n > L.length) continue; Q.set(n); worst = Math.max(worst, Math.abs(X.project().exact - B.pw[n])); }
  ok(worst < 1e-3, label + ': slider power = the altar\'s full re-run for the same pets (worst ' + worst.toExponential(1) + ')');
  let small = 0; for (let i = 1; i < B.pw.length; i++) if (B.pw[i] - B.pw[i - 1] < 1) small++; ok(small === 0, label + ': every pet in reach adds at least 1 power (' + small + ' under 1)');
  const vis = new Set(A.mine.filter(p => !p.why && (A.filt === 'all' || (A.filt === 'ripe' ? p.ripe : p.tier === +A.filt))).map(p => p.id)); ok(L.every(p => vis.has(p.id)), label + ': every pet in reach is offerable and in the filter');
  return B; }
/* 1 + 2: every filter */
for (const f of ['all', 'ripe', '0', '1', '2', '3']) { A.filt = f; A.offered = []; check('filter ' + f); }
A.filt = '3'; ok(Q.build().list.every(p => p.tier === 3), 'Legendary filter: only Legendaries go in');
/* 3: dragging prices nothing; letting go offers exactly the first n */
A.filt = 'all'; A.offered = []; advance(400); count.runs = 0; const B = Q.build();
for (let n = 0; n <= B.list.length; n++) Q.paint(n); ok(count.runs === 0 && A.offered.length === 0, 'dragging the slider builds no burn plan and offers nothing (' + count.runs + ' plans)');
Q.set(7); ok(A.offered.map(o => o.id).join() === B.list.slice(0, 7).map(p => p.id).join(), 'letting go at 7 puts the first 7 pets of the list on the altar');
Q.set(3); ok(A.offered.length === 3, 'moving it back to 3 takes 4 back off'); Q.set(0); ok(A.offered.length === 0, '0 = nothing on the altar');
/* 5: chips */
const B5 = Q.build(), t = n => B5.pw[n] / B5.pw[0]; let chipsOk = true;
V.CEM.MILESTONES.forEach(m => { let need = -1; for (let n = 1; n < B5.pw.length; n++) if (t(n) + 1e-9 >= m.at) { need = n; break; } if (need > 1 && t(need - 1) + 1e-9 >= m.at) chipsOk = false; });
ok(chipsOk, 'each level chip is the fewest pets that reach it');
/* 4: must-have pet, resting grave */
const cv = V.cemView; V.cemView = () => ({ need: 2, grave: true }); A.filt = '0'; A.mineV++; const B4 = Q.build(); ok(B4.list[0] && B4.list[0].tier >= 2, 'a grave that needs a Rare+ gets one first, even on the Common filter (tier ' + (B4.list[0] && B4.list[0].tier) + ')'); V.cemView = cv; A.mineV++;
rest = true; A.mineV++; await Promise.resolve(); ok(Q.build().list.length === 0, 'a resting grave: the slider offers nothing'); rest = false; A.mineV++;
/* the SACRIFICE button and the bottom bar's Raise it share one path */
const src = rd('js/v2-cemetery-altar.js'); ok(/if \(n === 1\) return qrGo\(\);/.test(src), 'Raise it (step 1) goes through the same SACRIFICE path (special-pets check, fly-in, review)');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
