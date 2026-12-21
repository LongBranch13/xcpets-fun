#!/usr/bin/env node
/* Pool Dip (pet:dip:ID halves the breed cooldown left, once per cooldown; owner Nov 23 2026). Dev tooling only.
 *  1. gate off (below ACTIVATE_POOL_DIP_BLOCK): pet:dip reads as an unknown tag and changes nothing.
 *  2. gate on: a pet on cooldown dips, its cooldown left is halved, breedable() agrees, the dip is logged.
 *  3. a second dip in the same cooldown, a dip by someone else, an underpaid dip and a dip off cooldown are rejected.
 *  4. after the next breed the pet can dip again.
 *  --full: only the check that the shortcut (a replay forked from the live tip) gives the same world as a full replay. That
 *  full replay is about a third of this test's time, so it runs in its own file (tools/dip-full-test.js): the two together
 *  took 594 s on CI (Nov 29 2026), a few seconds under the 600 s limit, and the chain keeps growing.
 *   node tools/dip-test.js [--boot FILE] [--full] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), FULL = A.includes('--full'), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js'];
function load() { const store = {}; const ls = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const ctx = vm.createContext(win);
  for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext("window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};", ctx); continue; } vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); }
  return ctx; }
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
/* one live replay, then each scenario continues from a copy of it (tools/lib/fork-replay): 10 full replays ran ~600 s and hit the CI limit */
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, amount, b) => ({ tx_index: tx++, tx_hash: ('p' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const sig = w => JSON.stringify(w.pets.map(p => [p.id, p.owner, p.care, p.lastFed, p.dead ? 1 : 0]));

const LP = require('./lib/live-pick'); /* canBreed: the pair passes the rules' own pre-sign check */
const { last } = require('./lib/last-burn'); /* the burn's own row, never a Pantry note on the same burn (refused-burn credit, Fire Sale grace, halving keep) */

/* pick two adult pets of one owner that can breed each other now, breed them at nb, then dip at nb + 100 */
/* Each world is ~570 MB at 215k pets (Nov 28 2026): a world is dropped (set to null) once its checks are done, or the
 * heap fills, GC thrashes and the test crawls past the 600 s limit. */
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
/* Written before the gate was mined. Each case below sets its own activation block, so a mined gate (feed tip past it) is fine too. */
ok(Number.isFinite(V.dipGate()), 'ACTIVATE_POOL_DIP_BLOCK is set (' + V.dipGate() + (V.dipGate() > tip ? ', above' : ', mined before') + ' the feed tip ' + tip + ')');
ok(V.parseTag('pet:dip:12').action === 'dip' && V.parseTag('pet:dip:12').petId === 12 && V.parseTag('pet:dip').action !== 'dip', 'parseTag reads pet:dip:ID only');
const by = {}; w0.pets.forEach(p => { if (p.owner && !V.breedable(p, nb)) (by[p.owner] = by[p.owner] || []).push(p); });
let pair = null;
for (const o of Object.keys(by)) { const L = by[o].slice(0, 40); for (let i = 0; i < L.length && !pair; i++) for (let j = i + 1; j < L.length && !pair; j++) if (!(V.kinWhy && V.breedV2On(nb) && V.kinWhy(L[i], L[j])) && !V.resPairWhy(L[i], L[j], nb) && LP.canBreed(V, w0, L[i], L[j], nb)) pair = [L[i], L[j]]; if (pair) break; }
ok(!!pair, 'found a pair that can breed (' + (pair && pair.map(p => '#' + p.id).join(' x ')) + ')');
const PA = pair[0], PB = pair[1], o = PA.owner, b2 = nb + 100;
w0 = null;
const brd = row(o, 'pet:breed:' + PA.id + ':' + PB.id, 690, nb);

const gOff = V.dipGate();
/* 2. gate on. Once the real gate is mined (feed tip past it), keep it: the checkpoint above replayed the chain's real dips
 * (first ones at 977,465), and moving the gate up to nb would turn those into unknown tags in a full replay only, so forked and
 * full worlds would follow two different rule sets (red from block 977,843, where a real dip changed a later breed). */
const ON = gOff != null && gOff <= tip ? gOff : nb;
if (FULL) {
  /* the shortcut must not change the answer: the gate-on dip scenario, forked vs a full replay */
  V._setDipActivation(ON); const ex = rows.concat([brd, row(o, 'pet:dip:' + PA.id, 345, b2)]);
  let f = V.replay(ex, H(b2), [], Object.assign(opts(b2), { _forkUse: tip })); const fs0 = sig(f), fp = JSON.stringify(f.byId[PA.id]); f = null;
  const full = V.replay(ex, H(b2), [], Object.assign(opts(b2), { _forkEra: true })); /* from the newest era below the tip checkpoint (a replay from the first burn alone took 500+ s on CI, Dec 20 2026; tools/fork-era-test.js proves era = first burn) */
  ok(last(full).kind === 'dip', 'the full replay dipped too (' + last(full).msg + ')');
  ok(fs0 === sig(full) && fp === JSON.stringify(full.byId[PA.id]), 'forked replay = full replay (pets and the dipped pet)');
  V._setDipActivation(gOff);
  console.log(fails ? '\n' + fails + ' failed' : '\nall passed'); process.exit(fails ? 1 : 0);
}

/* 1. gate off */
V._setDipActivation(b2 + 1);
let wB = V.replay(rows.concat([brd]), H(b2), [], Object.assign(opts(b2), { _forkUse: tip })), a0 = wB.byId[PA.id];
ok(a0.lastBreed === nb, 'the breed landed (#' + PA.id + ' lastBreed ' + a0.lastBreed + ')');
let wOff = V.replay(rows.concat([brd, row(o, 'pet:dip:' + PA.id, 345, b2)]), H(b2), [], Object.assign(opts(b2), { _forkUse: tip }));
ok(last(wOff).kind === 'rejected' && /unknown pet: tag/.test(last(wOff).msg) && wOff.byId[PA.id].dipFor === PA.dipFor, 'gate off: pet:dip is an unknown tag, the pet\'s dip mark is unchanged (' + (PA.dipFor == null ? 'never dipped' : 'last real dip ' + PA.dipFor) + '; ' + last(wOff).msg + ')');
wOff = null;

/* 2. gate on (ON above) */
V._setDipActivation(ON);
const left0 = V.dipLeft(wB.byId[PA.id], b2);
let wOn = V.replay(rows.concat([brd, row(o, 'pet:dip:' + PA.id, 345, b2)]), H(b2), [], Object.assign(opts(b2), { _forkUse: tip })), a1 = wOn.byId[PA.id];
ok(last(wOn).kind === 'dip' && a1.dipFor === nb && a1.dipCut === Math.floor(left0 / 2), 'dip lands: ' + last(wOn).msg);
const left1 = V.dipLeft(a1, b2);
ok(left1 === left0 - Math.floor(left0 / 2), 'cooldown left ' + left0 + ' -> ' + left1);
const ready = nb + V.mgBreedCool(a1);
ok(/cooldown/.test(V.breedable(a1, ready - 1) || '') && !V.breedable(a1, ready), 'breedable() agrees: on cooldown at ' + (ready - 1) + ', ready at ' + ready);
/* the partner's own cooldown, not the dipped pet's: two parents can have different breed cooldowns (Dec 8 2026, the picked pair changed with the chain), and its dip mark is the one it already had */
const leftB = V.dipLeft(wB.byId[PB.id], b2);
ok(wOn.byId[PB.id].dipFor === wB.byId[PB.id].dipFor /* untouched: a partner can carry an older real dip (#2 dipped at 977,854) */ && V.dipLeft(wOn.byId[PB.id], b2) === leftB, 'the partner keeps its full cooldown (' + leftB + ' blocks)');
wOn = null;

/* 3. rejections */
/* all four in one block of one replay: a rejected burn changes nothing, so each is checked by its own log line */
/* the underpaid dip pays half the lowest price any Fire Sale allows (69% off): the made-up hashes past the feed tip can arm a sale, and a
 * replay also honours the sale price for FIRE_GRACE blocks after it ends (graceSale), which dipInfo outside a replay can't see (red at feed tip 978,623). */
const other = Object.keys(by).find(x => x !== o), fresh = by[other][0];
const REJ = [['pet:dip:' + PA.id, 345, o, /already dipped/], ['pet:dip:' + PB.id, V.dipInfo(wB, wB.byId[PB.id], b2 + 1).cost / 1000 /* far below: half the price was paid in full once a price cut (a Fire Sale or halving) landed in this block (Dec 3 2026, 978,725) */, o, /below dip cost/],
  ['pet:dip:' + PB.id, 345, other, /not your pet/], ['pet:dip:' + fresh.id, 345, fresh.owner, /not on breed cooldown/]].map(([tag, amt, src, why]) => ({ r: row(src, tag, amt, b2 + 1), why }));
{ let w = V.replay(rows.concat([brd, row(o, 'pet:dip:' + PA.id, 345, b2)], REJ.map(x => x.r)), H(b2 + 1), [], Object.assign(opts(b2 + 1), { _forkUse: tip }));
  REJ.forEach(x => { const e = w.log.find(l => l.tx === x.r.tx_hash); ok(!!e && e.kind === 'rejected' && x.why.test(e.msg), (e ? e.msg : 'no log line for ' + x.r.tx_hash)); });
  w = null; }

/* 4. the next breed opens a new dip */
const dips = [brd, row(o, 'pet:dip:' + PA.id, 345, b2), row(o, 'pet:dip:' + PB.id, 345, b2)];
let wD = V.replay(rows.concat(dips), H(b2), [], Object.assign(opts(b2), { _forkUse: tip }));
const b3 = nb + Math.max(V.mgBreedCool(wD.byId[PA.id]), V.mgBreedCool(wD.byId[PB.id])) + 5; wD = null;
let wR = V.replay(rows.concat(dips, [row(o, 'pet:breed:' + PA.id + ':' + PB.id, 690, b3), row(o, 'pet:dip:' + PA.id, 345, b3 + 10)]), H(b3 + 10), [], Object.assign(opts(b3 + 10), { _forkUse: tip }));
ok(wR.byId[PA.id].lastBreed === b3 && last(wR).kind === 'dip', 'both dipped, bred again at ' + b3 + ', and the pet can dip again (' + last(wR).msg + ')');
wR = null;
const info = V.dipInfo(wB, wB.byId[PA.id], b2);
ok(info && info.on && info.cost > 0 && info.after === left0 - Math.floor(left0 / 2) && info.why === null && info.tag === 'pet:dip:' + PA.id, 'dipInfo: cost ' + (info && info.cost) + ', ' + (info && info.left) + ' -> ' + (info && info.after));
wB = null;
/* forked vs full replay: tools/dip-full-test.js (this file with --full) */
V._setDipActivation(gOff);
console.log(fails ? '\n' + fails + ' failed' : '\nall passed'); process.exit(fails ? 1 : 0);
