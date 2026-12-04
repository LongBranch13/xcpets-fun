#!/usr/bin/env node
/* First-Mythic credit + payback (Dec 3 2026, pet-type audit; Jake chose "Credit now + pay back"). js/v2-rules.js ACTIVATE_MYTHIC_CREDIT_BLOCK.
 *  1. The gate is in the code, after the feed's tip when written; MYTHIC_PAYBACK = 16 wallets, ~2.05M XCPETS (the owner's wallet left out, Jake Dec 3 2026).
 *  2. Gate moved into the past (977,990), real chain replayed to 978,020: at the gate every MYTHIC_PAYBACK wallet's Pantry gets exactly its row
 *     (one log row each, once); at 978,009 the wallet bc1q7cpy...'s first Mythic credits the care its other 81 pets had above 21,000 at full price
 *     (one log row, ids = the pets that turned Mythic with it, amount = sum of mealCost(care - 21,000, full)); nobody else gets a credit.
 *  The gate-off replay (below the gate) is proven SAME by tools/rebuild-bench.js --compare origin/main.
 *  node tools/feed-pull.js && node --max-old-space-size=9000 tools/mythic-credit-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./lib/fork-replay');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = load({ disk: false }), V = ctx.V2Rules;
const G0 = V.mythicCreditGate(), PB = V.mythicPayback(), tot = Object.values(PB).reduce((a, x) => a + x, 0);
ok(Number.isInteger(G0) && G0 > 978637, 'gate in the code: ' + G0 + ' (after the tip when it was written)');
ok(Object.keys(PB).length === 16 && Math.abs(tot - 2047011.7) < 1 && !Object.keys(PB).some(a => /^bc1ps9av86/.test(a)), 'payback table: 16 wallets, owner left out, ' + Math.round(tot) + ' XCPETS');
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
const G = 977990, CUT = 978020, WAL = 'bc1q7cpyvpfuj9lcqay5dwhn92ua2zegsd7afupvza'; /* fixture-ok: fixed past blocks, that history never changes */
V._setMythicCreditGate(G);
const rows = boot.rows.filter(r => r.block_index <= CUT), hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const t0 = Date.now(), w = V.replay(rows, hashes, [], { tip: CUT, live: ctx.LiveEngine && ctx.LiveEngine.RealCore, dex: boot.dex });
console.log('  replayed to ' + CUT + ' with the gate at ' + G + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s');
const pay = w.log.filter(e => e.kind === 'pantry' && e.payback), cred = w.log.filter(e => e.kind === 'pantry' && e.mythicCredit && !e.payback);
ok(pay.length === 16 && pay.every(e => e.block === G && Math.abs(e.mythicCredit - PB[e.src]) < 1e-8), 'payback: one row per wallet at the gate, each exactly its table amount');
ok(w.mythicPaybackDone === G, 'payback marked done (paid once)');
ok(cred.length === 1 && cred[0].src === WAL && cred[0].block === 978009, 'one first-Mythic credit: ' + WAL.slice(0, 12) + ' at 978,009 (' + cred.length + ' rows)');
if (cred.length === 1) { const c = cred[0], ps = c.ids.map(id => w.byId[id]);
  ok(c.ids.length === 81 && ps.every(p => p && p.owner === WAL && (p.mythicCare || p.stage === 5)), '81 pets turned Mythic with it, all the owner\'s');
  ok(c.mythicCredit > 100000 && c.mythicCredit < 200000, 'credit = their care past 21,000 at full price: ' + c.mythicCredit + ' XCPETS');
  ok(c.ids.indexOf(c.petId) < 0, 'the first Mythic itself (#' + c.petId + ') is not counted'); }
const KP = w.pantry && w.pantry[WAL];
ok(!!KP && Math.abs(KP.mythicBack - (PB[WAL] + (cred[0] ? cred[0].mythicCredit : 0))) < 1e-6, 'Pantry mythicBack = payback + credit');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
