#!/usr/bin/env node
/* RARE FIND POWER (Nov 29 2026, Evan opened 40 Electric Egg boxes and got 2 Star-Lord Keks, one at power 86; Jake: a pet that rare should be
 * powerful). Dev tooling only. Before the gate a rare find was a normal egg roll plus the tier bonus, so its species' rarity never reached its stats.
 *  1. gate off: the live chain has rare finds below their band (the bug) and nothing carries p.findPower.
 *  2. gate on: every rare find is at or above its band's low end (stats never go down, per-stat cap kept), and no other pet's stats move.
 *  3. gate on: a new Electric Egg box's rare finds are raised before the next burn; bred pets and other eggs are untouched.
 *   node tools/find-power-test.js [--boot FILE]   (one live replay, then forks) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: ('f' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = 'f'.repeat(8) + require('crypto').createHash('sha256').update('find-power:' + b).digest('hex').slice(8); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const pow = p => ['vigor', 'spark', 'grit', 'zoom', 'luck'].reduce((a, k) => a + (p.stats[k] || 0), 0);
const F = V.FIND_POWER, G0 = V.findPowerGate();
ok(G0 === 978120, 'ACTIVATE_FIND_POWER_BLOCK is 978120');
ok(F.star.lo === 150 && F.top.lo === 125 && F.slot.lo === 110, 'bands: Star-Lord 150+, Wizard/Lord Kek/DJ Pepe 125+, slot pets and weird hatches 110+');
/* band picks on plain objects */
ok(V.findPowerBand({ species: 'starlordkek' }) === 'star' && V.findPowerBand({ species: 'djpepe' }) === 'top' && V.findPowerBand({ species: 'homer' }) === 'slot', 'band by species');
ok(V.findPowerBand({ species: 'starlordkek', parents: [1, 2] }) === null && V.findPowerBand({ species: 'homer', community: true }) === null && V.findPowerBand({ species: 'wizard', resurrected: { block: 1 } }) === null && V.findPowerBand({ species: 'pepe' }) === null,
  'no band for bred pets, the community pet, resurrected Gods or ordinary species');
ok(V.findPowerBand({ species: 'snibby', art: { rareHatch: { version: 1, kind: 'giant' } } }) === 'slot' && V.findPowerBand({ species: 'snibby', art: { rareHatch: { version: 1, kind: 'giant', origin: 'breed' } } }) === null, 'weird hatch = slot band; an inherited weird look is not a find');

V._setFindPowerActivation(null); /* fixtures age past the real gate: the "before" checks run with the gate cleared */
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const finds = w0.pets.filter(p => V.findPowerBand(p)), before = {}; w0.pets.forEach(p => { before[p.id] = JSON.stringify(p.stats); });
const low = finds.filter(p => pow(p) < F[V.findPowerBand(p)].lo), stars = finds.filter(p => p.species === 'starlordkek');
console.log('     rare finds at ' + tip + ': ' + finds.length + ' (' + low.length + ' below their band), Star-Lord Keks: ' + stars.map(p => '#' + p.id + ' ' + pow(p)).join(', '));
ok(low.length > 0 && stars.length > 0, 'gate off: rare finds sit below their band (the bug), e.g. Star-Lord Kek at ' + Math.min.apply(null, stars.map(pow)));
ok(!w0.pets.some(p => p.findPower), 'gate off: no pet carries findPower (replay unchanged)');

/* 2. gate on at nb: the tip sweep raises every find once */
V._setFindPowerActivation(nb);
let w1 = run([], nb);
/* the same block replayed with the gate off: other sweeps at nb can move a pet's stats too (live play: Dec 2 2026 #174924 at 978,445 with no
 * find involved; Dec 3 2026 #211430 came home from a quest in the same tail as the find sweep and got +2 shard points AFTER it was raised).
 * Gains like that are the same in both worlds, so the record is checked net of them: pow(on) - to === pow(off) - from. */
V._setFindPowerActivation(null); let wOff = run([], nb); V._setFindPowerActivation(nb);
const bad = [], moved = [];
finds.forEach(p => { const q = w1.byId[p.id], o = wOff.byId[p.id]; if (!q) return; const later = k => o ? Math.max(0, (o.stats[k] || 0) - (JSON.parse(before[p.id])[k] || 0)) : 0; const band = V.findPowerBand(q) || (q.findPower && q.findPower.band), Fb = F[band], was = JSON.parse(before[p.id]);
  if (pow(q) < Fb.lo) bad.push('#' + p.id + ' ' + pow(q) + ' < ' + Fb.lo);
  if (Object.keys(was).some(k => q.stats[k] < was[k])) bad.push('#' + p.id + ' a stat went down');
  /* Dec 9 2026 (PR 650 CI at tip 979,403: Lord Kek #115534 raised 94 -> 125 with spark and luck at the cap 30, then +1 spark +1 luck in the
   * same block's later sweeps, so 31 / 31): gains that land AFTER the raise in the same block are not the raise's. They show in both worlds
   * only net of whatever the block took away first (from = 94 vs 96 at the tip), so later() saw none. The record check below ties
   * pow(q) - to to the gate-off world; what passes the cap may not be more than those later gains. */
  const over = q.findPower ? Object.keys(q.stats).reduce((a, k) => a + Math.max(0, q.stats[k] - (Math.max(Fb.cap, was[k]) + later(k))), 0) : 0;
  if (q.findPower && over > Math.max(0, pow(q) - q.findPower.to)) bad.push('#' + p.id + ' a stat passed the cap ' + Fb.cap + ' (' + over + ' over, ' + (pow(q) - q.findPower.to) + ' gained after the raise)');
  if (q.findPower && (!o || pow(q) - q.findPower.to !== pow(o) - q.findPower.from || q.findPower.from > pow(o) || q.findPower.block !== nb)) bad.push('#' + p.id + ' findPower record ' + JSON.stringify(q.findPower)); });
ok(!bad.length, 'gate on: every rare find is in its band, no stat went down, cap kept, record right' + (bad.length ? ' (' + bad.slice(0, 6).join('; ') + ')' : ''));
/* no other pet's stats move: compared with wOff (the same block, gate off) */
w1.pets.forEach(p => { const o = wOff.byId[p.id]; if (!V.findPowerBand(p) && !p.findPower && o && JSON.stringify(o.stats) !== JSON.stringify(p.stats)) moved.push('#' + p.id); }); wOff = null;
ok(!moved.length, 'gate on: no other pet\'s stats changed' + (moved.length ? ' (' + moved.slice(0, 8).join(' ') + ')' : ''));
const s1 = stars.map(p => w1.byId[p.id]).filter(Boolean);
ok(s1.length && s1.every(q => pow(q) >= 150 && pow(q) <= 160 + 15), 'gate on: Star-Lord Keks now ' + s1.map(q => '#' + q.id + ' ' + pow(q)).join(', '));
const raised = w1.pets.filter(p => p.findPower).length; console.log('     raised at the gate: ' + raised + ' pets');
ok(w1.pets.filter(p => p.findPower).every(p => p.findPower.from < p.findPower.to), 'only pets below their target were raised');
w1 = null;

/* 3. a new Electric Egg box after the gate: its rare finds are raised before the next burn, other eggs untouched */
const me = stars[0].owner, cost = V.costsAt(w0, nb + 1).hatchzap;
const rz = row(me, 'pet:hatchzap', nb + 1, cost), rz2 = row(me, 'pet:hatchzap', nb + 1, cost);
let w2 = run([rz, rz2], nb + 1);
/* the two boxes' eggs by their own burn (hatchTx = '<tx>:<n>'), never by w.nextPet: a sweep at the block can hatch a pet first (CI red Dec 7 2026) */
const boxTx = new Set([rz.tx_hash, rz2.tx_hash]), kids = w2.pets.filter(p => boxTx.has(String(p.hatchTx || '').split(':')[0])), kFinds = kids.filter(p => V.findPowerBand(p));
console.log('     2 new boxes: ' + kids.length + ' eggs, ' + kFinds.length + ' rare finds (' + kFinds.map(p => p.species + (p.art && p.art.rareHatch ? '/' + p.art.rareHatch.kind : '') + ' ' + pow(p)).join(', ') + ')');
ok(kids.length === 2000, 'two boxes hatched 2,000 eggs');
ok(kFinds.every(p => pow(p) >= F[V.findPowerBand(p)].lo), 'every new rare find is in its band');
ok(kids.filter(p => !V.findPowerBand(p)).every(p => !p.findPower && pow(p) <= 150), 'ordinary eggs are untouched');
w2 = null; w0 = null;
V._setFindPowerActivation(G0);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
