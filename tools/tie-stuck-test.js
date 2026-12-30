#!/usr/bin/env node
/* TOKENIZE STEP 2 NEVER STUCK (Dec 20 2026). Dev tooling only. Never signs or broadcasts.
 *   node tools/tie-stuck-test.js
 * Evan (via Jake): step 2 said "The token has not confirmed yet. Give it one more block and try again." for 1-2 days on several pets
 * (#344556, #344847, #357019). Every step-2 button (pet card, Spam City Sell, Token Press) read the step-1 token and said "not confirmed
 * yet" whenever the read came back empty: a step-1 transaction that dropped out of the mempool, a token Counterparty refused, and a failed
 * read all looked like "wait one more block", forever. V2Sales.tok.tieReady is now the one step-2 check. This test runs the REAL
 * js/v2-sales.js with only the network stubbed:
 *   1) confirmed token -> ok; held by another wallet -> cleared;
 *   2) refused token (status invalid: ...) -> pending cleared, back to step 1, says why;
 *   3) step-1 tx still in the mempool -> says so with the tx, pending kept;
 *   4) step-1 tx dropped (mempool.space 404) 2+ blocks later -> cleared; 1 block later -> still waits;
 *   5) step-1 tx confirmed 2+ blocks ago, cache answers empty but the public nodes have it -> ok (the cache can not hide it);
 *      confirmed and no node has a token -> cleared;
 *   6) a cleared record re-looks the chain: a good token for this pet made elsewhere is used instead (no second mint);
 *   7) a failed read says it could not read (never "one more block"), pending kept;
 *   8) no page still says "not confirmed" on its own: every step-2 button goes through tieReady. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load } = require('./lib/load-rules');
const V = load().V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ME = 'bc1qtiestuckmexxxxxxxxxxxxxxxxxxxxxxxxxxxx', OTHER = 'bc1qtiestuckotherxxxxxxxxxxxxxxxxxxxxxxxxx', ID = 344556, TIP = 980900;
const TOK = 'A1000000000000000555', TOK2 = 'A1000000000000000666', TX = 'ab'.repeat(32);
const iss = (A, st, extra) => Object.assign({ asset: A, tx_hash: 'cd'.repeat(32), tx_index: 5, block_index: TIP - 3, source: ME, issuer: ME, quantity: 1, divisible: false, locked: true, description: V.deedDesc(ID), status: st || 'valid' }, extra || {});

function sales(net) {
  const mem = {}, st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const fetch = url => { const r = net(String(url)); if (r === 'fail') return Promise.reject(new TypeError('Failed to fetch'));
    const code = r && r.code || 200, body = r && 'body' in r ? r.body : r; return Promise.resolve({ status: code, ok: code >= 200 && code < 300, headers: { get: () => null }, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) }); };
  const sb = { V2Rules: V, localStorage: st, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, location: { href: 'https://xcpets.fun/pet.html', search: '' },
    document: { getElementById: () => null, addEventListener() {}, querySelector: () => null }, setTimeout, clearTimeout, console, fetch, AbortController, crypto: require('crypto').webcrypto };
  sb.window = sb; sb.self = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/v2-sales.js'), 'utf8'), sb);
  return sb.V2Sales.tok; }
const cache = u => u.indexOf('node.xcpets.fun') >= 0;
/* a Counterparty answer by path; o = { iss: {A: rows}, bal: {A: rows}, balances: rows (the address), cacheEmpty, fail, tx: status } */
function net(o) { return u => {
  if (u.indexOf('mempool.space') >= 0) { if (o.tx === 'fail') return 'fail'; if (o.tx === 'gone' || !o.tx) return { code: 404, body: 'Transaction not found' }; return o.tx; }
  if (o.fail) return 'fail';
  let m = u.match(/\/assets\/(A\d+)\/issuances/); if (m) return { result: cache(u) && o.cacheEmpty ? [] : (o.iss || {})[m[1]] || [] };
  m = u.match(/\/assets\/(A\d+)\/balances/); if (m) return { result: cache(u) && o.cacheEmpty ? [] : (o.bal || {})[m[1]] || [] };
  if (/\/addresses\/[^/]+\/balances/.test(u)) return { result: o.balances || [] };
  if (/\/assets\/XCPETS\/destructions/.test(u)) return { result: [] };
  return { code: 404, body: {} }; }; }
const rec = (at) => ({ petId: ID, asset: TOK, mintTx: TX, at: at == null ? TIP - 3 : at });

(async () => {
  let T, R;
  /* 1 */
  T = sales(net({ iss: { [TOK]: [iss(TOK)] }, bal: { [TOK]: [{ address: ME, quantity: 1 }] } })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, {}, TIP); ok(R.ok && R.pd.asset === TOK, 'a confirmed token is ready for step 2');
  T = sales(net({ iss: { [TOK]: [iss(TOK)] }, bal: { [TOK]: [{ address: OTHER, quantity: 1 }] } })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && R.cleared && !T.pend(ID), 'a token held by another wallet clears step 1');
  /* 2 */
  T = sales(net({ iss: { [TOK]: [iss(TOK, 'invalid: insufficient funds')] }, tx: { confirmed: true, block_height: TIP - 3 } })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && R.cleared && !T.pend(ID) && /refused/.test(R.msg) && /insufficient funds/.test(R.msg) && /step 1/.test(R.msg), 'a refused token goes back to step 1 and says why: ' + R.msg);
  /* 3 */
  T = sales(net({ tx: { confirmed: false } })); T.pend(ID, rec(TIP - 200));
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && !R.cleared && T.pend(ID) && /mempool/.test(R.msg) && R.msg.indexOf(TX) >= 0 && !/one more block/.test(R.msg), 'a token still in the mempool says so (with its tx), step 1 kept: ' + R.msg);
  /* 4 */
  T = sales(net({ tx: 'gone' })); T.pend(ID, rec(TIP - 2));
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && R.cleared && !T.pend(ID) && /no longer in the Bitcoin mempool/.test(R.msg), 'a dropped step-1 transaction goes back to step 1: ' + R.msg);
  T = sales(net({ tx: 'gone' })); T.pend(ID, rec(TIP - 1));
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && !R.cleared && T.pend(ID), 'one block after step 1 a not-yet-seen transaction still waits');
  /* 5 */
  T = sales(net({ cacheEmpty: true, iss: { [TOK]: [iss(TOK)] }, bal: { [TOK]: [{ address: ME, quantity: 1 }] }, tx: { confirmed: true, block_height: TIP - 3 } })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, {}, TIP); ok(R.ok && R.pd.asset === TOK, 'a confirmed token the cache answers empty is read from the public nodes');
  T = sales(net({ tx: { confirmed: true, block_height: TIP - 3 } })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && R.cleared && !T.pend(ID) && /made no token/.test(R.msg), 'confirmed with no token anywhere goes back to step 1: ' + R.msg);
  /* 6 */
  T = sales(net({ tx: 'gone', iss: { [TOK2]: [iss(TOK2)] }, bal: { [TOK2]: [{ address: ME, quantity: 1 }] }, balances: [{ asset: TOK2, quantity: 1, asset_info: { description: V.deedDesc(ID) } }] })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, { deeds: {} }, TIP); ok(R.ok && R.pd.asset === TOK2 && T.pend(ID).asset === TOK2, 'a good token for this pet made elsewhere is used instead of a dead one (no second mint)');
  /* 7 */
  T = sales(net({ fail: true, tx: 'fail' })); T.pend(ID, rec());
  R = await T.tieReady(ID, ME, {}, TIP); ok(!R.ok && !R.cleared && T.pend(ID) && /Could not read/.test(R.msg), 'a failed read says it could not read, step 1 kept: ' + R.msg);
  /* 8 */
  const pages = ['js/v2-pet-card.js', 'js/v2-sales.js'].map(f => [f, fs.readFileSync(path.join(__dirname, '..', f), 'utf8')]);
  /* the one read of the step-1 token left is tieReady's own */
  pages.forEach(([f, s]) => { const bare = s.split('\n').filter(l => /tokenAt\(pd\.asset\)/.test(l) && !/^\s*return tokenAt\(pd\.asset\)\.then\(function \(t\) \{$/.test(l)); ok(!bare.length, f + ': no step-2 button reads the token on its own (tieReady only)'); });
  ok(/T\.tieReady\(/.test(pages[0][1]), 'the pet card step 2 uses tieReady');
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
