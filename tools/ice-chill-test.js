#!/usr/bin/env node
/* Ice chill (ACTIVATE_ICE_CHILL_BLOCK; Jake Dec 15 2026, "make common pets and common ice pets more desirable").
 *  1. helpers on small pets: the Ice hunger line is 14 days only with the gate set and only for lines that end after the gate.
 *  2. live chain (forked replay): gate off = nothing changes; gate on = living Ice pets get the 14-day death line, nobody's stats move.
 *   node tools/ice-chill-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const K = ['vigor', 'spark', 'grit', 'zoom', 'luck'], pow = p => K.reduce((a, k) => a + (p.stats[k] || 0), 0);

/* 1. helpers */
const G0 = V.iceChillGate();
ok(G0 == null || typeof G0 === 'number', 'gate is null or a block (' + G0 + ')');
const BPD = V.BLOCKS_PER_DAY || 144, G = 980400, ice = { id: 1, season: 1 }, plain = { id: 2 };
V._setIceChillActivation(null);
ok(V.starveDays(ice, G + 10) === 7 && V.starveDays(plain, G + 10) === 7, 'gate off: every pet starves after 7 days');
V._setIceChillActivation(G);
ok(V.starveDays(ice, G + 10) === 14 && V.starveDays(plain, G + 10) === 7, 'gate on: an Ice pet lasts 14 days, a plain pet 7');
ok(V.starveDays(ice, G - 20 * BPD) === 7, 'an Ice pet whose 7-day line ended before the gate stays on 7 (no one comes back to life)');
ok(V.starveDays(ice, G - 3 * BPD) === 14, 'an Ice pet last fed 3 days before the gate (line not reached yet) moves to 14');
ok(V.starveLine(ice, G + 10) - V.starveLine(plain, G + 10) === 7 * BPD, 'the Ice line is exactly 7 game days later');
/* 2. live chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, end = nb + 2, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
V._setIceChillActivation(null);
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const live = p => !p.released && !p.community && !p.dead && !(p.zombie && !p.zombie.end);
const myth = w0.pets.filter(p => live(p) && p.stage === 5 && p.tier <= 3).map(p => ({ id: p.id, tier: p.tier, pw: pow(p) }));
const iceL = w0.pets.filter(p => live(p) && p.season === 1 && !p.mythicCare && p.deathBlock != null).map(p => ({ id: p.id, db: p.deathBlock }));
ok(iceL.length > 0, 'live world has ' + iceL.length + ' living Ice pets on a hunger line');
w0 = null;
const run = () => V.replay(rows, H(end), [], Object.assign(opts(end), { _forkUse: tip }));
let w = run();
/* play itself moves a Mythic's power at the next block now and then (a finished quest, Dec 25 2026: red at one tip, green at the next), so on is compared with off at the same block */
const pwOff = {}; myth.forEach(m => { pwOff[m.id] = w.byId[m.id] ? pow(w.byId[m.id]) : null; });
ok(myth.length > 0 && Object.keys(pwOff).some(k => pwOff[k] != null), 'gate off: ' + myth.length + ' living Mythics to compare');
/* the Pantry can feed an Ice pet inside the test's own blocks (Dec 28 2026: 981,917), which moves its line too: compare on with off, like the stats */
const dbOff = {}, fedOff = {}; iceL.forEach(x => { const p = w.byId[x.id]; dbOff[x.id] = p && !p.dead && p.deathBlock != null ? p.deathBlock : x.db;  fedOff[x.id] = p ? p.lastFed : null; });
V._setIceChillActivation(nb);
w = run();
ok(myth.every(m => (w.byId[m.id] ? pow(w.byId[m.id]) : null) === pwOff[m.id]), 'gate on: no stat moves (Ice chill is only a longer hunger line)');
const iceOk = iceL.filter(x => w.byId[x.id] && !w.byId[x.id].dead && w.byId[x.id].deathBlock != null
  && w.byId[x.id].lastFed === fedOff[x.id]); /* Dec 31 2026 (982,491, a day line two blocks on): pets the longer line keeps alive change whom the Pantry can afford to feed, and a meal moves the line by itself */
ok(iceOk.length > 0, 'Ice pets left to compare');
ok(iceOk.every(x => w.byId[x.id].deathBlock - dbOff[x.id] === 7 * BPD), iceOk.length + ' living Ice pets: death line moved 7 game days later');
V._setIceChillActivation(G0);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
