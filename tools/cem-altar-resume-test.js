#!/usr/bin/env node
/* A saved altar offering never sends a burn twice (Dec 3 2026, play-replay audit: a burn approved in the wallet after Cancel, in a tab closed
 * while the wallet window was open, or in another tab never reached this tab's sent log, so the saved offering came back as unsent).
 * Harness copied from cem-altar-tap-test.js (real js/v2-cemetery-altar.js in a vm). Checks, on reopening a grave with a saved offering:
 *  1. nothing on its way: the offering comes back;
 *  2. a burn on its way (V2Mock.myPending) naming some of the pets: those pets stay out, the rest come back;
 *  3. a count / runs burn on its way for this grave (names no pet): the whole offering stays out;
 *  4. a burn on its way for another grave changes nothing;
 *  5. a run saved by another tab a minute ago is not offered here.
 *   node tools/cem-altar-resume-test.js */
/* (from cem-altar-tap-test) Quick taps on the Cemetery altar never freeze the page (Nov 28 2026, Jake: Chrome "Page Unresponsive" while tapping pets onto the altar
 * fast, 1,983 offerable pets).
 * Root cause: one tap redid all the screen's work. Every "+N POWER" guess (48 tiles + up to 300 "gets you there" candidates) re-ran the whole
 * offering, and each run re-read every chain row (heldParts -> pendParts -> confirmed); the burn plan (V2Rules.cemRunsPlan, which walks the
 * whole wallet) was rebuilt 4-5 times per tap. A real 17,843-pet wallet took 300-600 ms per tap on a fast PC, so quick taps queued up.
 * This runs the real js/v2-cemetery-altar.js in a vm with a small fake page and checks:
 *  1. a tap builds NO burn plan and reads the chain rows at most once; the plan is built once, 300 ms after the last tap;
 *  2. the quick "+N POWER" guess equals the full re-run (project(false, [pet])) for every pet, from 0 offered up to the ceiling;
 *  3. the plan the screen shows equals a fresh plans(), and Hold seance signs from a fresh plans() (never a kept copy);
 *  4. the zombie Feed / halo sheet (js/v2-cem-sacrifice.js) and the My Pets zombie card (js/v2.js) price their burns after the ticks stop.
 *   node tools/cem-altar-tap-test.js */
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
const win = { console, document: doc, localStorage: { _s: {}, getItem(k) { return k in this._s ? this._s[k] : null; }, setItem(k, v) { this._s[k] = String(v); }, removeItem(k) { delete this._s[k]; } }, sessionStorage: { getItem: () => 'thistab', setItem() {} }, matchMedia: () => ({ matches: true, addEventListener() {} }), requestAnimationFrame: () => 1, cancelAnimationFrame() {},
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
  cemView: () => ({ need: 0, grave: true }), cemCost: () => 8.625, parseTag: (tag) => { const p = tag.split(':'); if (p[1] === 'sr') return { action: 'cemr', kind: 'seance', target: +p[2], cnt: [1, 0, 0, 0] }; if (p[1] === 'seance') return { action: 'seance', grave: +p[2], ids: p[3].split('.').map(Number) }; return null; }, itemOf: () => null, wornOf: () => [],
  cemPreview: (w, G, ps, gear) => { let keep = 1; const list = []; ps.forEach(p => { const s = Math.min(0.6, SHARE[p.tier] * (p.neglected ? 1.5 : 1) * 0.8); keep *= 1 - s; list.push({ id: p.id, share: s, ripe: !!p.neglected }); });
    if (rest) keep = 1; const times = Math.round(Math.min(CAP, 1 + 2 * (1 - keep)) * 1e6) / 1e6, dp = Object.values(G.stats).reduce((a, b) => a + b, 0);
    return { times, milestone: 0, power: Math.round(dp * times), deathPower: dp, ceiling: dp * CAP, list, gf: 0.8 }; },
  cemPlan: (w, kind, id, ids) => ({ ok: true, tag: 'pet:' + kind + ':' + id + ':' + ids.join('.'), amount: 8.625 * ids.length, ids }),
  cemRunsPlan: (w, kind, id, ids) => { count.runs++; return [{ ok: true, tag: 'pet:sr:' + id + ':' + ids.length, amount: 8.625 * ids.length, ids: ids.slice(), runs: true }]; },
  cemPetAmount: (w, p) => p };
const rows = new Proxy([], { get: (t, k) => { if (k === 'forEach') count.rows++; return t[k]; } });
let PEND = []; const M = { state: () => ({ rows }), world: () => w, updating: () => false, myPending: () => PEND.map(tag => ({ tag })) };
win.V2Own = { isLiving: (p, who) => p.owner === who && !p.dead, discardSet: () => { const h = {}; pets.forEach(p => { if (p.hd === ME) h[p.id] = 1; }); return h; } };
win.xcpLivingFill = () => Promise.resolve();
const ctx = vm.createContext(win);
vm.runInContext(rd('js/v2-cemetery-altar.js'), ctx);
const X = ctx.V2CemeteryAltar, A = X._state();
const KEY = 'xcpets-cem-build-v1-' + ME, IDS = [1, 2, 3, 4, 5, 6];
function reopen(pend, extra) {
  try { X.close(); } catch (e) {} PEND = pend;
  win.localStorage._s[KEY] = JSON.stringify({ [G.id]: Object.assign({ name: G.name, offered: IDS, gear: [0, 0, 0, 0], sent: [], run: null, at: Date.now() }, extra || {}) });
  X.open({ id: G.id, name: G.name, tier: G.tier }, { w, V, M, R: { lazy() {}, framesWith: () => [] }, ME, b: tip + 1, shortAddr: a => a, fmt: n => String(n) }); advance(1000);
  return A.offered.filter(o => o.kind === 'pet').map(o => o.id).sort((a, b) => a - b); }
let got = reopen([]); ok(got.join() === IDS.join(), '1. nothing on its way: the saved offering comes back (' + got + ')');
got = reopen(['pet:seance:' + G.id + ':2.4']); ok(got.join() === '1,3,5,6', '2. a seance on its way naming #2 and #4: they stay out (' + got + ')');
got = reopen(['pet:sr:' + G.id + ':C1']); ok(got.length === 0 && A.wayNote === true, '3. a count burn on its way for this grave: the whole offering stays out (' + got + ')');
got = reopen(['pet:seance:4999:1.2', 'pet:sr:4999:C1']); ok(got.join() === IDS.join(), '4. burns on their way for another grave change nothing (' + got + ')');
got = reopen([], { run: { title: 'Hold seance', mode: 'seance', left: ['pet:seance:' + G.id + ':1.2'] }, tab: 'othertab', at: Date.now() - 60000 }); ok(got.length === 0 && A.wayNote === 'tab', '5. a run saved by another tab a minute ago is not offered here (' + got + ')');
got = reopen([], { run: { title: 'Hold seance', mode: 'seance', left: ['pet:seance:' + G.id + ':1.2'] }, tab: 'othertab', at: Date.now() - 6 * 60000 }); ok(got.join() === IDS.join(), '6. ... but after 5 minutes it comes back (' + got + ')');
got = reopen(['pet:seance:' + G.id + ':1.2'], { run: { title: 'Hold seance', mode: 'seance', left: ['pet:seance:' + G.id + ':1.2'] }, tab: 'thistab' }); ok(got.join() === '3,4,5,6' && !(A.restored && A.restored.run), '7. a saved run whose next burn is already on its way is not shown as unfinished (' + got + ')');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
