#!/usr/bin/env node
/* Zombie meal "Select all discarded" must not tick pets that add nothing (Nov 28 2026, wasted burns are top severity).
 *   node tools/zombie-meal-alld-test.js
 * Every pet in a zombie meal is paid for (one meal fee per pet), but a zombie's power stops at its ceiling. The real zAllD / zMealGain / zPowAt
 * / zF from js/v2.js run against the real rules (cemExact, CEM shares): a fresh zombie takes pets only while each adds 1+ power, a zombie at
 * its ceiling takes one pet (hunger) and no more, halo pledges tick best value first and stop when one more pet adds under 0.1 points of chance (zombie audit Dec 3 2026), and the toast says how many were kept. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js'];
function load() { const store = {}, ls = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const ctx = vm.createContext(win);
  for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext("window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};", ctx); continue; } const p = path.join(ROOT, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: f }); }
  return ctx; }
/* pull one top-level function out of js/v2.js by brace matching (no source pin: the real function body runs) */
const SRC = fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8');
function fn(name) { const i = SRC.indexOf('function ' + name + '('); if (i < 0) throw new Error('js/v2.js has no function ' + name); let d = 0, j = SRC.indexOf('{', i);
  for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; } return SRC.slice(i, j + 1); }
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

const ctx = load(), V = ctx.V2Rules; ok(!!(V && V.cemExact && V.CEM && V.CEM.MEAL_SHARE), 'rules loaded (cemExact, CEM.MEAL_SHARE)');
const toasts = []; ctx.__V = V; ctx.__toast = s => toasts.push(String(s));
vm.runInContext('var V = __V, S = { tip: 978600 }, toast = __toast, fmt = function (n) { return String(n); }, W = null, world = function () { return W; };\n' + ['zPowAt', 'zMealGain', 'zF', 'zResInfo', 'zAllD'].map(fn).join('\n') + '\nthis.__z = { zAllD: zAllD, zMealGain: zMealGain, setW: function (w) { W = w; } };', ctx);
const Z = ctx.__z;
function zombie(keep) { return { id: 9, tier: 1, owner: 'me', zombie: { keep: keep, cap: 3, death: { vigor: 40, spark: 40, grit: 40, zoom: 40, luck: 40 }, bonus: {}, rpl: [] } }; }
function setup(keep, nPile, tier) { const pets = [], byId = {}, H = {}; const Zp = zombie(keep); byId[Zp.id] = Zp;
  for (let i = 0; i < nPile; i++) { const p = { id: 100 + i, tier: Array.isArray(tier) ? tier[i % tier.length] : tier, neglected: true, owner: 'me', hd: 'me', stage: 2, stats: {}, feedDays: {}, fightDays: {}, hatchBlock: 978000, lastFed: 978590, clockFrom: 978590 }; pets.push(p); byId[p.id] = p; H[p.id] = 1; }
  const w = { byId: byId, pets: pets, fights: [], listings: [], items: {}, cem: { altars: {} } }; Z.setW(w); return { w, Zp, R: { gear: false, H: H, items: pets.map(p => ({ id: p.id, tier: p.tier })), cemDbg: 0, sel: new Set() } }; }

/* fresh zombie, 300 ripe Legendaries in the pile */
toasts.length = 0; let S = setup(1, 300, 3); Z.zAllD(S.R, false, S.Zp.id); const n1 = S.R.sel.size;
ok(n1 > 1 && n1 < 300, 'fresh zombie: ticks ' + n1 + ' of 300 Legendaries, not all');
const all = S.w.pets.map(p => p), gIn = Z.zMealGain(S.w, S.Zp, all.slice(0, n1)), gNext = Z.zMealGain(S.w, S.Zp, all.slice(0, n1 + 1)) - gIn;
ok(gNext < 1, 'the first pet left out would add under 1 power (' + gNext + ')');
ok(Z.zMealGain(S.w, S.Zp, all.slice(0, n1)) - Z.zMealGain(S.w, S.Zp, all.slice(0, n1 - 1)) >= 1, 'the last pet ticked still adds 1+ power');
ok(toasts.length === 1 && /kept/.test(toasts[0]) && toasts[0].indexOf(String(300 - n1)) >= 0, 'toast says how many were kept: ' + toasts[0]);

/* zombie already at its ceiling: one pet for the hunger, no more */
toasts.length = 0; S = setup(0.000001, 50, 0); Z.zAllD(S.R, false, S.Zp.id);
ok(S.R.sel.size === 1, 'zombie at its ceiling: one pet ticked (refills hunger), not 50 (' + S.R.sel.size + ')');

/* small pile that all counts: every pet ticked, no toast */
toasts.length = 0; S = setup(1, 3, 3); Z.zAllD(S.R, false, S.Zp.id);
ok(S.R.sel.size === 3 && !toasts.length, 'small pile (3 Legendaries) that all add power: all 3 ticked, no toast');

/* halo pledges (zombie audit Dec 3 2026, Evan's 1,070 pets for 1.2% more chance): the odds flatten, so best value first and stop when one
 * more pet adds under 0.1 points of chance */
toasts.length = 0; S = setup(1, 40, 0); const r0 = V.cemResInfo(S.w, S.Zp, 978601); Z.zAllD(S.R, true, S.Zp.id);
ok(r0.points === 0 && S.R.sel.size === 40, 'halo, 40 Commons that all still move the odds: all 40 ticked (' + S.R.sel.size + ')');
toasts.length = 0; S = setup(1, 1200, [0, 1, 2, 3]); Z.zAllD(S.R, true, S.Zp.id);
const picked = Array.from(S.R.sel).map(id => S.w.byId[id]), leg = picked.filter(p => p.tier === 3).length, com = picked.filter(p => p.tier === 0).length;
ok(picked.length > 0 && picked.length < 300 && leg === picked.length, 'halo, 1,200 mixed pets: Legendaries only (' + leg + ' of 300), stops when the odds flatten, not 1,200');
ok(com === 0, 'no Common is paid for when it adds under 0.1 points of chance (' + com + ')');
ok(toasts.length === 1 && /kept/.test(toasts[0]), 'toast says the rest were kept: ' + toasts[0]);

console.log(fail ? fail + ' failed' : 'all passed'); process.exit(fail ? 1 : 0);
