#!/usr/bin/env node
/* Stentorian Shriek Ark (Jake Dec 2 2026: players asked for a box bigger than the Shock Box; Jake chose "better box, not more pets"): pet:hatchstentor. Dev tooling only.
 *  1. parseTag reads pet:hatchstentor as a 1,000-egg box at 500,000 base (5 Shock Boxes); the Stentorian ladder sums to 10,000 and has no Commons.
 *  2. odds: eggs come out ~40% Legendary / 45% Rare / 15% Uncommon, and a Stentorian Egg lands a rare find ~5x as often as a Shock Box egg.
 *  3. gate off: pet:hatchstentor is an unknown tag (community food), changes no pets, and the check before signing refuses it.
 *  4. gate on: one burn at the price makes exactly 1,000 Eggs for the burner (p.stentor, p.electric, own art seeds); a burn below the price is rejected
 *     and refused before signing (Shock Box too). Same 1,000 pets per box as a Shock Box.
 *   node tools/stentor-box-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex'), sh = s => crypto.createHash('sha256').update(s).digest('hex');
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;

/* 1. parse + constants */
const t = V.parseTag('pet:hatchstentor');
ok(t.action === 'zap' && t.stentor === 1 && t.n === 1000 && t.cost === 500000, 'pet:hatchstentor = 1,000 eggs for 500,000 base');
ok(V.parseTag('pet:hatchstentor:2').action === 'invalid', 'nothing longer parses');
ok(V.STENTOR_N === V.ELECTRIC_N && V.STENTOR_COST === 5 * V.ELECTRIC_COST, 'same 1,000 eggs as a Shock Box, 5x its price');
ok(V.STENTOR_TIER_10K.reduce((a, b) => a + b, 0) === 10000 && V.STENTOR_TIER_10K[0] === 0, 'Stentorian ladder sums to 10,000, no Commons');
const pz = V.parseTag('pet:hatchzap'); ok(pz.action === 'zap' && !pz.stentor && pz.n === 1000 && pz.cost === 100000, 'pet:hatchzap (Shock Box) unchanged');

/* 2. odds (gate block, synthetic hashes) */
const G = V.stentorGate(), B = G + 10, N = 20000; /* 20 boxes = 20,000 eggs */
const tc = [0, 0, 0, 0]; let finds = 0, ids = new Set(), seedOk = true;
let tries = 0; /* eggs where any of the 5 sub-ids, hatched as a Shock Box egg, would be a rare find */
for (let x = 0; x < N / 1000; x++) { const bh = sh('stentor-bh-' + x), tx = sh('stentor-tx-' + x);
  for (let i = 0; i < 1000; i++) { const s = V.stentorArt(bh, tx, i, B), sub = +s.id.split(':')[1];
    for (let k = 0; k < 5; k++) { const e = V.electricArt(bh, tx + ':' + (5 * i + k), B); if (e.rareHatch || !e.electric) { tries++; break; } }
    if (sub < 5 * i || sub > 5 * i + 4 || s.id.split(':')[0] !== tx) seedOk = false; ids.add(s.id);
    const special = !!s.art.rareHatch || !s.art.electric; if (special) finds++; else tc[s.art.tierIndex]++; } }
const plain = tc.reduce((a, b) => a + b, 0), nm = ['Common', 'Uncommon', 'Rare', 'Legendary'];
ok(seedOk && ids.size === N, 'each Stentorian Egg hatches from one of its own 5 sub-ids (' + ids.size + ' different seeds)');
[0, 0.15, 0.45, 0.40].forEach((e, k) => ok(Math.abs(tc[k] / plain - e) < 0.025, nm[k] + ' ~' + e * 100 + '% (got ' + (tc[k] / plain * 100).toFixed(1) + '%)'));
ok(finds === tries, 'a Stentorian Egg is a rare find exactly when one of its 5 tries would be one in a Shock Box (' + finds + ' = ' + tries + ')');
let zf = 0; const ZN = 40000; for (let i = 0; i < ZN; i++) { const a = V.electricArt(sh('zap-bh-' + (i % 97)), sh('zap-tx-' + i) + ':' + (i % 1000), B); if (a.rareHatch || !a.electric) zf++; }
const ratio = (finds / N) / (zf / ZN);
console.log('     rare finds per 1,000 eggs: Stentorian ' + (finds / N * 1000).toFixed(1) + ', Shock ' + (zf / ZN * 1000).toFixed(1) + ' (x' + ratio.toFixed(2) + ')');
ok(ratio > 3.5 && ratio < 6.5, 'a Stentorian Egg lands a rare find ~5x as often as a Shock Box egg (x' + ratio.toFixed(2) + ')');

/* 3 + 4. real chain: gate off, then on */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: sh('stentor-row-' + tx), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = sh('stentor-block-' + b); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const { last } = require('./lib/last-burn'); /* the burn's own row, never a Pantry note on the same burn (refused-burn credit, Fire Sale grace, halving keep) */
/* Dec 29 2026: the chain is replayed with the rules file's own gates (the run's shared checkpoint) and this test's gate moves only after it;
 * moved before, the chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
let wTip = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setStentorActivation(null);
/* Dec 6 2026: the scenario pins its own price state. At tip + 1 inside a Fire Sale's grace the replay takes the sale price, so a burn
 * one XCPETS below the full price was accepted (its extra kept in the Pantry) and 'below the price: rejected' went red; a halving at
 * tip + 1 moves the price the same way. T0 = the first block from the tip whose next 10 blocks have no sale, grace or halving
 * (LP.calm); the world is replayed to T0 and every burn lands at T0 + 1. */
const T0 = LP.calm(V, wTip, tip, 10), nb = T0 + 1;
const w0 = T0 > tip ? run([], T0) : wTip; wTip = null; if (T0 > tip) console.log('     a Fire Sale / halving is near the tip ' + tip + ': the scenario starts at ' + T0);
const me = rows.filter(r => r.status === 'valid' && r.quantity > 1e6).map(r => r.source).sort()[0];
const price = V.costsAt(w0, nb).hatchstentor, zprice = V.costsAt(w0, nb).hatchzap;
ok(Math.abs(price - 5 * zprice) < 1e-8, 'Stentorian Shriek Ark price ' + price + ' = 5 x Shock Box ' + zprice);
const mine = w => w.pets.filter(p => p.owner === me).length, n0 = mine(w0);
const wOff = run([row(me, 'pet:hatchstentor', nb, price)], nb);
ok(last(wOff).kind === 'rejected' && /unknown pet: tag/.test(last(wOff).msg) && mine(wOff) === n0, 'gate off: pet:hatchstentor is an unknown tag (' + last(wOff).msg + '), no pets');
ok(/Stentorian Shriek Ark/.test(V.sendBlock(w0, { tag: 'pet:hatchstentor', amount: price }, T0, { me }) || ''), 'gate off: the check before signing refuses it');
V._setStentorActivation(nb);
ok(V.sendBlock(w0, { tag: 'pet:hatchstentor', amount: price }, T0, { me }) === null, 'gate on: a Stentorian Shriek Ark at the price passes the check before signing');
ok(/below Stentorian Shriek Ark/.test(V.sendBlock(w0, { tag: 'pet:hatchstentor', amount: price - 1 }, T0, { me }) || ''), 'a Stentorian Shriek Ark below the price is refused before signing');
ok(/below Electric Egg case cost/.test(V.sendBlock(w0, { tag: 'pet:hatchzap', amount: zprice - 1 }, T0, { me }) || ''), 'a Shock Box below the price is refused before signing');
ok(V.sendBlock(w0, { tag: 'pet:hatchzap', amount: zprice }, T0, { me }) === null, 'a Shock Box at the price still passes');
const r1 = row(me, 'pet:hatchstentor', nb, price), w1 = run([r1], nb), l1 = w1.log.filter(l => l.block === nb && /Stentorian Shriek Ark/.test(l.msg || '')).pop() || last(w1);
const sp = w1.pets.filter(p => p.owner === me && p.stentor && String(p.hatchTx || '').indexOf(r1.tx_hash) === 0); /* this burn's pets (the wallet may hold Arks from the chain) */
ok(l1.kind === 'hatch' && /Stentorian Shriek Ark hatched/.test(l1.msg), 'the burn lands: ' + l1.msg);
ok(sp.length === 1000 && mine(w1) === n0 + 1000, 'exactly 1,000 new pets for the burner');
ok(sp.every(p => p.electric === 1 && !p.dead) && new Set(sp.map(p => p.hatchTx)).size === 1000, 'all Electric Eggs with their own seeds');
const ct = [0, 0, 0, 0]; sp.forEach(p => ct[p.tier | 0]++);
console.log('     one real Stentorian Shriek Ark: ' + ct.map((x, k) => nm[k] + ' ' + x).join(', '));
ok(ct[3] > 300 && ct[0] < 40, 'mostly Legendary and almost no Commons (Commons only from rare finds)');
const w2 = run([row(me, 'pet:hatchstentor', nb, price - 1)], nb);
ok(last(w2).kind === 'rejected' && /below Stentorian Shriek Ark cost/.test(last(w2).msg) && mine(w2) === n0, 'below the price: rejected, no pets (' + last(w2).msg + ')');
V._setStentorActivation(G);
console.log(fails ? fails + ' FAILED' : 'stentor-box-test: all checks pass'); process.exit(fails ? 1 : 0);
