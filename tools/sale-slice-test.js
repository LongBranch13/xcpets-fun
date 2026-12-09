#!/usr/bin/env node
/* Sale copy slices (Dec 9 2026, tap robot: Spam City's "List it" froze 1.0-1.1 s on gmoney's wallet at 4x CPU; js/v2-sales.js slice()
 * filtered every order, match, credit and destruction once per pet token, and deedAssets() decoded every burn tag on each press).
 * slice() now reads a per-copy index by token and deedAssets() keeps its answer for the same rows. This runs the real code on the feed's
 * whole sale copy (api/boot.json dex) and checks every token's slice against the plain filters it replaced: same rows, same order; a
 * copy whose lists change is indexed again. node tools/sale-slice-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const { load } = require('./lib/load-rules'), win = load();
win.fetch = win.window.fetch = () => Promise.reject(new Error('offline'));
vm.runInContext(rd('js/v2-sales.js'), win, { filename: 'js/v2-sales.js' });
const S = win.V2Sales;
const old = (d, A) => ({ issuances: d.issuances.filter(x => x.asset === A), orders: d.orders.filter(o => o.give_asset === A || o.get_asset === A),
  matches: d.matches.filter(m => m.forward_asset === A || m.backward_asset === A), credits: d.credits.filter(c => c.asset === A), destructions: d.destructions.filter(x => x.asset === A) });
const boot = JSON.parse(rd('api/boot.json')), D = boot.dex && (boot.dex.body || boot.dex);
ok(D && Array.isArray(D.orders) && D.orders.length > 0, 'the feed carries a sale copy (' + (D && D.orders ? D.orders.length + ' orders, ' + D.matches.length + ' matches' : 'none') + ')');
const d = { issuances: D.issuances || [], orders: D.orders || [], matches: D.matches || [], credits: D.credits || [], destructions: D.destructions || [] };
const assets = [...new Set([].concat(d.issuances.map(x => x.asset), d.orders.map(o => o.give_asset), d.orders.map(o => o.get_asset), d.credits.map(c => c.asset)))].filter(Boolean);
let bad = []; assets.concat(['NO.SUCH.TOKEN']).forEach(A => { if (JSON.stringify(S._slice(d, A)) !== JSON.stringify(old(d, A))) bad.push(A); });
ok(!bad.length, 'every token\'s slice is the same rows in the same order as the old filters (' + assets.length + ' tokens' + (bad.length ? ', differ: ' + bad.slice(0, 5).join(' ') : '') + ')');
const A0 = d.orders[0].give_asset, a = S._slice(d, A0); a.orders.push({ x: 1 });
ok(S._slice(d, A0).orders.length === old(d, A0).orders.length, 'a caller changing its slice does not change the next one');
const extra = Object.assign({}, d.orders[0], { tx_hash: 'f'.repeat(64) }); d.orders = d.orders.concat([extra]);
ok(S._slice(d, A0).orders.length === old(d, A0).orders.length && S._slice(d, A0).orders.slice(-1)[0] === extra, 'a copy whose list was swapped for a longer one is indexed again');
d.credits.push({ asset: A0, block_index: 1, tx_index: 1 });
ok(S._slice(d, A0).credits.length === old(d, A0).credits.length, 'a list that grew in place is indexed again');
const rows = boot.rows, t0 = S.deedAssets(rows), t1 = S.deedAssets(rows); t1.push('X');
ok(JSON.stringify(S.deedAssets(rows)) === JSON.stringify(t0) && JSON.stringify(t0) === JSON.stringify(S.deedAssets(rows.slice())), 'deedAssets: the same answer for the same rows, a copy of the rows, and after a caller changed its list (' + t0.length + ' tokens)');
console.log(fails ? 'sale-slice-test: FAILED ' + fails : 'sale-slice-test: all passed'); process.exit(fails ? 1 : 0);
