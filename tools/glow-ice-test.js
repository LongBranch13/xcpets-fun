#!/usr/bin/env node
/* Glow-up + Ice chill (ACTIVATE_GLOW_ICE_BLOCK; Jake Dec 15 2026, "make common pets and common ice pets more desirable").
 *  1. helpers on small pets: the Ice hunger line is 14 days only with the gate set and only for lines that end after the gate;
 *     glowUp adds GLOW_UP[tier] to every stat once, never to a Rare/Legendary, a zombie or the community pet.
 *  2. live chain (forked replay): gate off = nothing changes; gate on = every Common / Uncommon that was Mythic gets its glow-up at the
 *     gate (logged, once), Rares / Legendaries keep their stats, and living Ice pets get the 14-day death line.
 *   node tools/glow-ice-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const K = ['vigor', 'spark', 'grit', 'zoom', 'luck'], pow = p => K.reduce((a, k) => a + (p.stats[k] || 0), 0);

/* 1. helpers */
const G0 = V.glowIceGate();
ok(G0 == null || typeof G0 === 'number', 'gate is null or a block (' + G0 + ')');
ok(V.GLOW_UP[0] === 10 && V.GLOW_UP[1] === 7 && !V.GLOW_UP[2] && !V.GLOW_UP[3], 'glow-up: Common +10, Uncommon +7, Rare / Legendary nothing');
const BPD = V.BLOCKS_PER_DAY || 144, G = 980400, ice = { id: 1, season: 1 }, plain = { id: 2 };
V._setGlowIceActivation(null);
ok(V.starveDays(ice, G + 10) === 7 && V.starveDays(plain, G + 10) === 7, 'gate off: every pet starves after 7 days');
V._setGlowIceActivation(G);
ok(V.starveDays(ice, G + 10) === 14 && V.starveDays(plain, G + 10) === 7, 'gate on: an Ice pet lasts 14 days, a plain pet 7');
ok(V.starveDays(ice, G - 20 * BPD) === 7, 'an Ice pet whose 7-day line ended before the gate stays on 7 (no one comes back to life)');
ok(V.starveDays(ice, G - 3 * BPD) === 14, 'an Ice pet last fed 3 days before the gate (line not reached yet) moves to 14');
ok(V.starveLine(ice, G + 10) - V.starveLine(plain, G + 10) === 7 * BPD, 'the Ice line is exactly 7 game days later');
const mk = (id, tier, x) => Object.assign({ id, tier, owner: 'a', stats: { vigor: 5, spark: 5, grit: 5, zoom: 5, luck: 5 }, stage: 5 }, x || {});
const fw = { pets: [mk(1, 0), mk(2, 1), mk(3, 2), mk(4, 3), mk(5, 0, { community: true }), mk(6, 0, { zombie: { block: 1 } }), mk(7, 0, { stage: 3, care: 10 })], log: [] };
fw.byId = {}; fw.pets.forEach(p => { fw.byId[p.id] = p; });
V._glowSweep(fw, G - 1);
ok(!fw.glowUp && pow(fw.byId[1]) === 25, 'before the gate block the sweep does nothing');
V._glowSweep(fw, G + 3);
ok(pow(fw.byId[1]) === 75 && pow(fw.byId[2]) === 60, 'sweep: Common Mythic 25 -> 75, Uncommon Mythic 25 -> 60');
ok(pow(fw.byId[3]) === 25 && pow(fw.byId[4]) === 25, 'Rare and Legendary Mythics keep their stats');
ok(pow(fw.byId[5]) === 25 && pow(fw.byId[6]) === 25 && pow(fw.byId[7]) === 25, 'community pet, zombie and a not-yet-Mythic Common: unchanged');
ok(fw.glowUp[1] === G && fw.glowUp[2] === G && fw.log.filter(l => l.kind === 'glow').length === 2, 'logged twice at the gate block ' + G + ': ' + (fw.log[0] && fw.log[0].msg));
V._glowSweep(fw, G + 9); ok(pow(fw.byId[1]) === 75, 'the sweep runs once');
ok(V._glowUp(fw, fw.byId[1], G + 9) === false && pow(fw.byId[1]) === 75, 'a pet never glows up twice');
fw.byId[7].stage = 5; ok(V._glowUp(fw, fw.byId[7], G + 20) === true && pow(fw.byId[7]) === 75 && fw.glowUp[7] === G + 20, 'a Common turning Mythic later glows up at that block');

/* 2. live chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, end = nb + 2, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
V._setGlowIceActivation(null);
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const live = p => !p.released && !p.community && !p.dead && !(p.zombie && !p.zombie.end);
const myth = w0.pets.filter(p => live(p) && p.stage === 5 && p.tier <= 3).map(p => ({ id: p.id, tier: p.tier, pw: pow(p) }));
const iceL = w0.pets.filter(p => live(p) && p.season === 1 && !p.mythicCare && p.deathBlock != null).map(p => ({ id: p.id, db: p.deathBlock }));
ok(myth.some(m => m.tier === 0) && myth.some(m => m.tier === 1), 'live world has Common (' + myth.filter(m => m.tier === 0).length + ') and Uncommon (' + myth.filter(m => m.tier === 1).length + ') Mythics');
w0 = null;
const run = () => V.replay(rows, H(end), [], Object.assign(opts(end), { _forkUse: tip }));
let w = run();
ok(!w.glowUp && myth.every(m => pow(w.byId[m.id]) === m.pw), 'gate off: no glow-ups, every Mythic keeps its power');
V._setGlowIceActivation(nb);
w = run();
const bad = myth.filter(m => { const p = w.byId[m.id], d = pow(p) - m.pw; return d !== 5 * (V.GLOW_UP[m.tier] || 0); });
ok(!bad.length, 'gate on: every Common Mythic +50 power, Uncommon +35, Rare / Legendary +0' + (bad.length ? ' (off: ' + bad.slice(0, 5).map(m => '#' + m.id + ' t' + m.tier + ' ' + m.pw + '->' + pow(w.byId[m.id])).join(', ') + ')' : ''));
const gl = w.log.filter(l => l.kind === 'glow');
ok(gl.length >= myth.filter(m => m.tier <= 1).length && gl.every(l => l.block === nb), gl.length + ' glow-up log lines, all at the gate block ' + nb);
const iceOk = iceL.filter(x => w.byId[x.id] && !w.byId[x.id].dead && w.byId[x.id].deathBlock != null);
ok(iceOk.every(x => w.byId[x.id].deathBlock - x.db === 7 * BPD), iceOk.length + ' living Ice pets: death line moved 7 game days later');
V._setGlowIceActivation(G0);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
