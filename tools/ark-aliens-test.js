#!/usr/bin/env node
/* ARK ALIENS (Jake Dec 4 2026: "Lets put the pepe alien and starman in the stentorian ark at 1 in 7777"). Dev tooling only.
 *  1. gate off: no egg rolls an alien and every Stentorian Egg hatches exactly as before.
 *  2. odds: each of Grey Pepe and Starman comes out ~1 in 7,777 per egg, on its own stream; every other egg is unchanged by the gate.
 *  3. real chain, gate on: an Ark burn whose eggs roll an alien hatches it as a Legendary Grey Pepe / Starman (p.arkFind, not a 1 of 1),
 *     still 1,000 pets, Rare Find Power 141-150, and the hatch log names it (arkFinds). Jacob's two Originals stay 1 of 1s.
 *   node tools/ark-aliens-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex'), sh = s => crypto.createHash('sha256').update(s).digest('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const G0 = V.arkAliensGate(), SG = V.stentorGate(), B = Math.max(SG, 978800) + 10;
ok(V.ARK_ALIEN_ODDS === 7777 && V.ARK_ALIENS.join() === 'greypepe,starman', 'odds 1 in 7,777 each for greypepe and starman');

/* 1 + 2. synthetic eggs, gate off vs on */
V._setArkAliensActivation(null);
const off = [];
for (let x = 0; x < 3; x++) { const bh = sh('ark-bh-' + x), tx = sh('ark-tx-' + x); for (let i = 0; i < 1000; i++) off.push({ bh, tx, i, s: V.stentorArt(bh, tx, i, B) }); }
ok(off.every(e => !e.s.ark && V._arkAlien(e.bh, e.tx, e.i, B) === null), 'gate off: no alien rolls');
V._setArkAliensActivation(B - 5);
ok(V._arkAlien(sh('a'), sh('b'), 0, B - 6) === null, 'below the gate block: no alien rolls');
let same = true, al = 0;
off.forEach(e => { const s = V.stentorArt(e.bh, e.tx, e.i, B); if (s.ark) { al++; return; } if (s.id !== e.s.id || JSON.stringify(s.art) !== JSON.stringify(e.s.art)) same = false; });
ok(same, 'gate on: every egg that rolls no alien hatches exactly as before (' + al + ' of 3,000 rolled an alien)');
const N = 3000000, ct = { greypepe: 0, starman: 0 };
for (let x = 0; x < N / 1000; x++) { const bh = sh('odds-bh-' + x), tx = sh('odds-tx-' + x); for (let i = 0; i < 1000; i++) { const a = V._arkAlien(bh, tx, i, B); if (a) ct[a]++; } }
const exp = N / 7777;
console.log('     ' + N.toLocaleString() + ' eggs: Grey Pepe ' + ct.greypepe + ', Starman ' + ct.starman + ' (expected ~' + exp.toFixed(0) + ' each)');
ok(Object.values(ct).every(n => Math.abs(n - exp) < exp * 0.2), 'each is ~1 in 7,777 per egg');
let fx = null; for (let x = 0; !fx; x++) { const bh = sh('find-bh-' + x), tx = sh('find-tx-' + x); for (let i = 0; i < 1000 && !fx; i++) { const s = V.stentorArt(bh, tx, i, B); if (s.ark) fx = s; } }
ok(fx.art.species === fx.ark && fx.art.tierIndex === 3 && fx.id.split(':')[1] % 5 === 0, 'a found egg is a Legendary ' + fx.ark + ' on the egg\'s first sub-id');

/* 3. real chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = sh('ark-block-' + b); return h; };
const HH = H(nb), bh = HH[nb];
let txi = rows[rows.length - 1].tx_index + 1;
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
V._setArkAliensActivation(G0); /* the synthetic checks above left their own gate set */
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setArkAliensActivation(null);
const jx = w0.pets.filter(p => p.supreme && p.supreme.jx && (p.species === 'greypepe' || p.species === 'starman'));
const me = rows.filter(r => r.status === 'valid' && r.quantity > 1e6).map(r => r.source).sort()[0];
const price = V.costsAt(w0, nb).hatchstentor;
V._setArkAliensActivation(nb);
let th = null, want = 0; for (let x = 0; !th; x++) { const t = sh('ark-row-' + x); let n = 0; for (let i = 0; i < 1000; i++) if (V._arkAlien(bh, t, i, nb)) n++; if (n) { th = t; want = n; } }
const w1 = V.replay(rows.concat([{ tx_index: txi++, tx_hash: th, block_index: nb, source: me, asset: 'XCPETS', quantity: Math.round(price * 1e8), tag: hex('pet:hatchstentor'), status: 'valid' }]), HH, [], Object.assign(opts(nb), { _forkUse: tip }));
const l1 = w1.log.filter(l => l.block === nb && /Stentorian Shriek Ark hatched/.test(l.msg || '')).pop();
const sp = w1.pets.filter(p => p.owner === me && p.stentor && String(p.hatchTx || '').indexOf(th + ':') === 0);
const finds = sp.filter(p => p.arkFind);
ok(!!l1 && sp.length === 1000, 'the burn lands with 1,000 pets: ' + (l1 && l1.msg));
ok(finds.length === want && finds.every(p => p.species === p.arkFind && p.tier === 3 && !p.supreme && p.electric === 1), want + ' alien find(s), Legendary, not a 1 of 1: ' + finds.map(p => p.species + ' #' + p.id).join(', '));
ok(l1 && (l1.arkFinds || []).join() === finds.map(p => p.id).join() && finds.every(p => l1.msg.indexOf('#' + p.id) >= 0), 'the hatch log names the find(s)');
const fpOn = w1.findPowerNext != null;
ok(!fpOn || finds.every(p => p.findPower && p.findPower.band === 'kekmas' && p.findPower.to >= 141 && p.findPower.to <= 150), 'Rare Find Power 141-150: ' + finds.map(p => p.findPower && p.findPower.to).join(', '));
const jx1 = w1.pets.filter(p => p.supreme && p.supreme.jx && (p.species === 'greypepe' || p.species === 'starman'));
ok(jx.length === jx1.length && jx1.every(p => p.supreme.of === 1 && !p.arkFind && p.findPower == null), 'Jacob\'s Originals unchanged (' + jx1.length + ')');
V._setArkAliensActivation(G0);
console.log(fails ? fails + ' FAILED' : 'ark-aliens-test: all checks pass'); process.exit(fails ? 1 : 0);
