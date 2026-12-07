#!/usr/bin/env node
/* BUY AND HATCH (pet:hatchfed, Jake Dec 3 2026: "One burn: egg + first meal").
 *  1. gate off: pet:hatchfed is an unknown tag (rejected 'unknown pet: tag', no pet, no Pantry refund), exactly as before.
 *  2. gate on: one burn of hatch + meal gives a Hatchling (stage 1, care 69) with the same art pet:hatch would give for that tx.
 *  3. the hatching meal is free of the daily limit: the new Hatchling can still eat its normal meal the same chain day.
 *  4. below the price (hatch only) is rejected; the check before signing says so and gives the price.
 *  5. planner: planAmount / UI costs price it at 138 in era 0 (2 x hatch).
 *   node tools/hatch-fed-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount, h) => ({ tx_index: tx++, tx_hash: h || ('f' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const ME = 'bc1qhatchfedhatchfedhatchfedhatchfedtest0';
let wTip = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
/* nb: early enough in a chain day that nb + 2 is the same day, and (Dec 6 2026) in a calm stretch: inside a Fire Sale's grace the replay
 * takes the sale price, so 'paying only the egg price' (half the full price) was accepted as a grace burn; a halving moves the price
 * the same way. LP.calm: no sale, grace or halving from nb - 1 to nb + 5 (no burn lands between the tip and nb, so no replay to it). */
const dayOk = b => !(V.clock(b) % 144 > 100 || V.clock(b + 2) % 144 < V.clock(b) % 144);
let T0 = tip; for (;;) { T0 = LP.calm(V, wTip, T0, 6); if (dayOk(T0 + 1)) break; T0++; }
const nb = T0 + 1; wTip = null;
const mine = w => w.pets.filter(p => p.owner === ME).sort((a, b) => a.id - b.id);
const logOf = (w, h) => w.log.filter(l => l.tx === h);

/* 1 gate off */
V._setHatchFedActivation(null);
const T1 = 'a1'.repeat(32);
let w = run([row(ME, 'pet:hatchfed', nb, 1000, T1)], nb);
let L = logOf(w, T1);
ok(mine(w).length === 0 && L.length === 1 && L[0].kind === 'rejected' && /^unknown pet: tag/.test(L[0].msg), 'gate off: unknown tag, no pet, no Pantry refund (' + L.map(l => l.kind + ':' + l.msg).join(' | ') + ')');
w = null;

/* 2 gate on: same art as pet:hatch for the same tx, born a fed Hatchling */
V._setHatchFedActivation(nb);
const T2 = 'b2'.repeat(32);
const wf = run([row(ME, 'pet:hatchfed', nb, 1000, T2)], nb), P = mine(wf);
const wh = run([row(ME, 'pet:hatch', nb, 1000, T2)], nb), Q = mine(wh);
ok(P.length === 1 && P[0].stage === 1 && P[0].care === 69 && !P[0].dead, 'gate on: one burn gives a Hatchling (stage ' + (P[0] && P[0].stage) + ', care ' + (P[0] && P[0].care) + ')');
ok(Q.length === 1 && Q[0].stage === 0 && P[0] && JSON.stringify(P[0].art) === JSON.stringify(Q[0].art) && P[0].species === Q[0].species, 'same art and species as pet:hatch for that tx (' + (P[0] && P[0].species) + ')');
ok(P[0] && P[0].lastFed === nb, 'fed at the hatch block');
L = logOf(wf, T2); ok(L.some(l => l.kind === 'hatch' && /Buy and hatch/.test(l.msg)), 'one hatch log line: ' + L.map(l => l.msg).join(' | '));
const pid = P[0] && P[0].id;

/* 3 the hatching meal is free of the daily limit */
const w3 = run([row(ME, 'pet:hatchfed', nb, 1000, T2), row(ME, 'pet:feed:' + pid, nb + 1, 100000)], nb + 1);
const P3 = w3.byId[pid]; ok(P3 && P3.care > 69, 'the same chain day the Hatchling can still eat a normal meal (care ' + (P3 && P3.care) + ')');

/* 4 below the price */
const T4 = 'c4'.repeat(32), cost = V.costsAt(wf, nb).hatchfed;
const w4 = run([row(ME, 'pet:hatchfed', nb, cost / 2, T4)], nb);
L = logOf(w4, T4); ok(mine(w4).length === 0 && L.some(l => l.kind === 'rejected' && /below Buy and hatch cost/.test(l.msg)), 'paying only the egg price is rejected (' + L.map(l => l.msg).join(' | ') + ')');
const why = V.sendBlock ? V.sendBlock(wf, { tag: 'pet:hatchfed', amount: cost / 2 }, nb, { me: ME }) : null;
ok(why && /Buy and hatch/.test(JSON.stringify(why)), 'check before signing refuses the short burn: ' + JSON.stringify(why).slice(0, 160));
const fine = V.sendBlock ? V.sendBlock(wf, { tag: 'pet:hatchfed', amount: cost }, nb, { me: ME }) : 'no sendBlock';
ok(!fine, 'check before signing lets the full price through' + (fine ? ': ' + JSON.stringify(fine).slice(0, 160) : ''));
V._setHatchFedActivation(null);
const off = V.sendBlock(wf, { tag: 'pet:hatchfed', amount: cost }, nb, { me: ME });
ok(off && /opens at block|community food/.test(JSON.stringify(off)), 'before the gate the check refuses it: ' + JSON.stringify(off).slice(0, 120));

/* 5 price */
ok(Math.abs(cost - 2 * V.costsAt(wf, nb).hatch) < 1e-6, 'price = 2 x hatch price at block ' + nb + ' (' + cost + ')');
ok(V.HATCHFED_COST === 138, 'base price 138');

if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('hatch-fed: all ok');
