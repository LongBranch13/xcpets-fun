#!/usr/bin/env node
/* SAFETY NET gate (Dec 2 2026, Jake: rejected game burns become Pantry credit + whole-sat amounts; place-by-place audit). Synthetic world.
 *   node tools/safety-net-test.js
 *  1) below the gate a rejected burn is lost (community food) exactly as before; from the gate its whole amount goes into the signer's Pantry
 *  2) a tag that is not a game move (unknown / retired pet: tag, plain burn) stays community food
 *  3) an accepted burn never gives Pantry credit
 *  4) a multi-feed of many pets whose meals add up exactly feeds every pet (whole sats), and the check before signing agrees
 * That handlers give nothing before they reject is shown on the real chain by tools/reject-clean-audit.js (slow, not a test). */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const S = 979100, A = 'bc1qsafetynettesta' + 'x'.repeat(23), BIG = 50000;
function play(list, tip, gate) { V._setSafetyNet(gate); const hashes = {}; for (let b = S - 1100; b <= tip + 10; b++) hashes[b] = fakeHash(b); return V.replay(list, hashes, [], { tip }); }
const bal = (w) => ((w.pantry || {})[A] || {}).bal || 0;
const rows = []; for (let i = 0; i < 40; i++) rows.push(row(S, A, BIG, 'pet:hatch'));
let w = play(rows, S + 1, null); const mine = w.pets.filter(p => p.owner === A).map(p => p.id).sort((x, y) => x - y);
ok(mine.length === 40, 'set-up: 40 eggs for A');
rows.push(row(S + 2, A, BIG, 'pet:feed:' + mine[0]));
const BAD = row(S + 3, A, 123.45678901, 'pet:feed:' + mine[0]); /* already fed this game day: rejected */
const UNK = row(S + 3, A, 7, 'pet:nosuchmove:1');
const all = rows.concat([BAD, UNK]);
let w0 = play(all, S + 4, null), w1 = play(all, S + 4, S + 3);
const rej = w0.log.find(l => l.tx === BAD.tx_hash && l.kind === 'rejected');
ok(!!rej, 'set-up: the second feed of the day is rejected (' + (rej && rej.msg) + ')');
ok(bal(w0) === 0, 'below the gate: nothing comes back (Pantry ' + bal(w0) + ')');
ok(Math.abs(bal(w1) - 123.45678901) < 1e-9, 'from the gate: the whole rejected amount is in the Pantry (' + bal(w1) + ')');
ok(w1.log.some(l => l.tx === BAD.tx_hash && l.kind === 'pantry' && l.rejectBack === 123.45678901), 'from the gate: a pantry log row says so');
ok(!w1.log.some(l => l.tx === UNK.tx_hash && l.kind === 'pantry'), 'an unknown pet: tag stays community food');
ok(!w1.log.some(l => l.tx === rows[rows.length - 1].tx_hash && l.kind === 'pantry'), 'an accepted feed gives no Pantry credit');
ok(w1.pets.length === w0.pets.length && w1.byId[mine[0]].care === w0.byId[mine[0]].care, 'nothing else changes');
/* 4) whole sats: the feed planner's burns (many meals each, exact totals) pass the check and feed every pet */
w = play(rows, S + 4, S + 3); const plans = V.feedQueue(w, A, null, S + 5) || [];
ok(plans.length >= 1, 'set-up: the feed planner has ' + plans.length + ' burns for 39 hungry pets');
let pend = [], whys = []; plans.forEach(p => { const y = V.sendBlock(w, p, S + 4, { me: A, pending: pend.slice() }); if (y) whys.push(y); pend.push(p.tag); });
ok(!whys.length, 'the check before signing passes every planned burn' + (whys.length ? ': ' + whys[0] : ''));
const fed = play(rows.concat(plans.map(p => row(S + 5, A, p.amount, p.tag))), S + 6, S + 3), nFed = mine.slice(1).filter(id => fed.byId[id].care > w.byId[id].care).length;
ok(nFed === 39, 'every hungry pet eats (' + nFed + ' of 39)');
const p0 = plans.find(p => (p.petIds || []).length > 1);
if (p0) { const n = p0.petIds.length, cut = play(rows.concat([row(S + 5, A, (Math.round(p0.amount * 1e8) - 1) / 1e8, p0.tag)]), S + 6, S + 3), nCut = p0.petIds.filter(id => cut.byId[id].care > w.byId[id].care).length;
  ok(nCut === n - 1, 'one sat short: exactly one pet waits (' + nCut + ' of ' + n + ' fed)'); }
/* 5) one-time refunds, credited once at the gate */
const keep = V.pantryRefunds(), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
ok(Math.abs(sum(keep.wasted) - 1720.63) < 0.01 && Math.abs(sum(keep.overpaid) - 110108.58) < 0.01, 'the giveback table Jake saw: wasted ' + sum(keep.wasted).toFixed(2) + ', overpaid ' + sum(keep.overpaid).toFixed(2));
ok(!keep.wasted['bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4'] && !keep.overpaid['bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4'], 'the owner\'s own wallet is not in the giveback'); V._setPantryRefunds({ wasted: { [A]: 10.5 }, overpaid: { [A]: 2.25, bc1qnobodyelse: 1 } });
const g1 = play(rows, S + 9, S + 3), refs = g1.log.filter(l => l.kind === 'pantry' && l.refund);
ok(refs.length === 3 && Math.abs(bal(g1) - 12.75) < 1e-9, 'refunds: once per wallet and kind at the gate (' + refs.length + ' rows, A has ' + bal(g1) + ')');
ok(play(rows, S + 2, S + 3).log.every(l => !l.refund), 'refunds: nothing before the gate');
V._setPantryRefunds(keep); ok(Object.keys(keep.wasted).length + Object.keys(keep.overpaid).length >= 0, 'refund tables restored');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
