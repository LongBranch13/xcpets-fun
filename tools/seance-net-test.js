#!/usr/bin/env node
/* Seance safety net (Dec 4 2026, Jake chose "fix the net + pay both" after Evan's failed seance on Mythic grave #3559). A seance is held to the
 * end of its block and refused there (cemFinish), after the safety net (rejectBack) had already passed it as held, so its XCPETS were lost.
 * From ACTIVATE_SEANCE_NET_BLOCK an end-of-block refusal goes to the sender's Pantry, and the two burns refused that way before the gate
 * (Evan 654.75 at 978,694, another wallet 370.125 at 978,710) are paid back once at the gate.
 * Replays the real chain (api/boot.json) with the gate set early, and with it off.
 *   node --max-old-space-size=9000 tools/seance-net-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const EVAN = 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd', OTHER = 'bc1qdvlghfljgxk365rcm2a9f4weefv8ayjsj485lw';
const B1 = '451db3a378b397e79da90fb8667b2ebde368b46464e01597bb8674cae80e840e', T = 978720, GATE = 978600;
if (!boot.rows.some(r => r.tx_hash === B1)) { console.log('skip: the feed does not hold block 978,694'); process.exit(0); }
ok(V.seanceNetGate() === null || Number.isInteger(V.seanceNetGate()), 'the gate in the code: ' + V.seanceNetGate() + ' (null until the daily rules bundle sets it)');
const rows = boot.rows.filter(r => r.block_index <= T).sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
const H = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const run = () => V.replay(rows, H, [], { tip: T, live: E && E.RealCore, dex: boot.dex });
const backs = (w, a) => w.log.filter(l => l.kind === 'pantry' && l.rejectBack && l.src === a && l.block >= GATE);
const refs = (w, a) => w.log.filter(l => l.kind === 'pantry' && l.refundKind === 'seance' && l.src === a);
let w = run();
const ev0 = (w.pantry && w.pantry[EVAN] || {}).bal || 0, ot0 = (w.pantry && w.pantry[OTHER] || {}).bal || 0;
ok(!w.log.some(l => l.refundKind === 'seance'), 'gate off: no seance refund');
const rej = w.log.filter(l => l.kind === 'rejected' && /^seance/.test(l.msg || '') && l.block >= 978690);
ok(rej.length >= 2, 'gate off: the two seances are refused at the end of their block (' + rej.length + ')');
ok(!rej.some(l => w.log.some(x => x.rejectBack && x.tx === l.tx)), 'gate off: nothing goes back to the Pantry for them (the gap)');
w = null;
V._setSeanceNetActivation(GATE);
w = run();
const eb = backs(w, EVAN).filter(l => l.tx === B1);
ok(eb.length === 1 && eb[0].rejectBack === 654.75, 'gate on: Evan\'s refused seance goes to his Pantry (' + (eb[0] && eb[0].rejectBack) + ')');
const ob = backs(w, OTHER).filter(l => l.block === 978710);
ok(ob.length === 1 && ob[0].rejectBack === 370.125, 'gate on: the other wallet\'s refused seance goes to its Pantry (' + (ob[0] && ob[0].rejectBack) + ')');
const er = refs(w, EVAN), or = refs(w, OTHER);
ok(er.length === 1 && er[0].refund === 654.75 && er[0].block === GATE, 'Evan\'s one-time payback 654.75 at the gate');
ok(or.length === 1 && or[0].refund === 370.125 && or[0].block === GATE, 'the other wallet\'s one-time payback 370.125 at the gate');
ok(w.seanceRefundDone === GATE, 'the payback is marked done (never twice)');
const ev1 = w.pantry[EVAN].bal, ot1 = w.pantry[OTHER].bal;
ok(ev1 > ev0 && ot1 > ot0, 'both Pantry balances went up (Evan ' + ev0 + ' -> ' + ev1 + ', other ' + ot0 + ' -> ' + ot1 + ')');
V._setSeanceNetActivation(null);
console.log(`seance-net: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
