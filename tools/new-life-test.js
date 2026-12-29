#!/usr/bin/env node
/* New life (ACTIVATE_NEW_LIFE_BLOCK, Nov 24 2026, root-cause cleanup): a raised or Resurrected pet drops the discard (hd) and
 * feed-skip (skipBy) flags of its old life. Checks on real history (api/boot.json):
 *   - with the gate at its real block, the replay is unchanged (the block is ahead of the feed),
 *   - with the gate switched on early, the ONLY differences are hd/skipBy dropped on pets that rose or were Resurrected after
 *     the early block, and every such pet that is alive is feedable again for its owner (not 'discarded').
 *   node tools/new-life-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js'];
function load() {
  const store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const ctx = vm.createContext(win);
  for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', ctx); continue; } vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); }
  return ctx; }
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
/* Dec 29 2026: two replays to the feed tip grew to 570 of the 600 s on main and timed out on a slower machine. From the real gate on the rule is on in BOTH worlds,
 * so every difference is born before it: once mined, both worlds stop at the last block before the gate (END). That history is fixed, so this file no longer grows. */
let END = tip;
function run(gate) { const ctx = load(), V = ctx.V2Rules, E = ctx.LiveEngine; if (gate !== undefined) V._setNewLifeActivation(gate);
  const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
  return { V, w: V.replay(rows.filter(r => r.block_index <= END), hashes, [], { tip: END, live: E && E.RealCore, dex: boot.dex }) }; }
const V = load().V2Rules; /* read the gate without a replay */
/* The gate was ahead of the feed when this was written; the feed passed it at 977,504 (Nov 25 2026). Once mined, "the real gate
 * changes nothing" no longer holds by design, so the same check runs with the gate just past the feed tip (no history after it). */
/* Once mined, a full replay with the gate just past the tip only repeats the switched-off replay (it was a third full replay of the
 * chain and pushed this file to 556 of its 600 s on CI). The same fact is checked below without it: switched on early, every pet that
 * differs rose or was Resurrected after the switch, so with the switch past the tip nothing can differ. Not mined: the real gate is replayed. */
const GATE = V.ACTIVATE_NEW_LIFE_BLOCK, mined = GATE <= tip; if (mined) END = GATE - 1;
ok(GATE === 977500, 'gate is 977500 (' + (mined ? 'mined before' : 'ahead of') + ' the feed tip ' + tip + ')');
/* Dec 4 2026: two whole replays took up to 597 of the 600 s on CI. "Off" is now the world under the real gates (977,500, mined), read
 * from fork-replay's shared disk checkpoint that other tests in the run already built (~1 s on a hit; a miss is one replay, as before).
 * The early switch still differs from it only on pets that rose or were Resurrected after EARLY, which is what is checked below. */
const FR = require('./lib/fork-replay'), ctxF = FR.load(), VF = ctxF.V2Rules, EF = ctxF.LiveEngine;
const off = VF.replay(rows.filter(r => r.block_index <= END), Object.assign({}, ctxF.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), [], { tip: END, live: EF && EF.RealCore, dex: boot.dex, _forkSave: true });
const strip = p => { const o = Object.assign({}, p); delete o.hd; delete o.skipBy; delete o.hdH; /* hdH = the discard flag's history (anchored discards, 977,550): it records the same hd change */ return JSON.stringify(o); };
if (!mined) { const at = run().w, off0 = run(null).w;
  ok(JSON.stringify(at.pets) === JSON.stringify(off0.pets) && JSON.stringify(at.log) === JSON.stringify(off0.log), 'gate at its real block: replay identical to the gate switched off'); }
const EARLY = 973772; /* the cemetery opened here: every raise and Resurrection in history comes after it */
const on = run(EARLY).w;
const rose = p => (p.zombie && p.zombie.raisedAt >= EARLY) || (p.zPast || []).some(z => z.raisedAt >= EARLY) || (p.resurrected && p.resurrected.block >= EARLY);
let diff = 0, flagOnly = true, notRisen = [], fixed = [];
off.pets.forEach((p, i) => { const q = on.pets[i]; if (JSON.stringify(p) === JSON.stringify(q)) return; diff++;
  if (strip(p) !== strip(q)) flagOnly = false; if (!rose(p)) notRisen.push(p.id);
  if ((p.hd && p.hd === p.owner) || (p.skipBy && p.skipBy === p.owner)) fixed.push(p.id); });
ok(flagOnly, 'switched on early (' + EARLY + '): ' + diff + ' pets differ, and only in hd/skipBy (+ its history hdH)');
ok(notRisen.length === 0, 'every changed pet rose or was Resurrected after the early block' + (notRisen.length ? ' (not: ' + notRisen.slice(0, 5).join(', ') + ')' : ''));
if (mined) { V._setNewLifeActivation(tip + 1); ok(notRisen.length === 0 && !V.newLifeOn(tip), 'so with the switch just past the feed tip no pet can differ (no block of history is past it)'); V._setNewLifeActivation(GATE); }
const stillHidden = fixed.filter(id => { const q = on.byId[id]; return (q.hd && q.hd === q.owner) || (q.skipBy && q.skipBy === q.owner); });
ok(stillHidden.length === 0, fixed.length + ' pets in history kept their own owner\'s old discard/skip flag after rising (e.g. #' + fixed.slice(0, 6).join(', #') + '); with the rule none do');
const alive = fixed.map(id => on.byId[id]).filter(q => !q.dead && !q.released && !V.isZ(q)); /* fixture-ok: checks what the rule wrote on these pets */
ok(alive.every(q => V.breedable(q, END) !== 'discarded'), alive.length + ' of them are living (Resurrected) pets: none is treated as discarded any more');
console.log(`new-life: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
