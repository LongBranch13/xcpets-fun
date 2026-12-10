#!/usr/bin/env node
/* TIE CHECK SEES THE NEW TOKEN (Dec 5 2026). Dev tooling only. Never signs or broadcasts.
 *   node tools/tie-new-token-test.js
 * Evan (via Jake): tokenize step 2 (the tie) said "not sent: shop token: token issuance not found" every time since Dec 3. The pre-sign dry
 * run (V2Rules.dryRunWhy, PR 436) replays the tie burn against the world's sale data, and that data only holds tokens an EARLIER pet:deed
 * burn named, so a brand new token was never in it: every tie was refused before signing (no burn since block 978,566).
 * Now V2Wallet.send reads the token's first issuance live and carries it on the plan (V2Rules.deedIssFields), and the dry run checks it.
 * Checks:
 *   1) a fresh token the world's sale data has never seen: the tie passes when the plan carries a good issuance;
 *   2) a bad issuance on the plan is still refused (other creator, unlocked, wrong description);
 *   3) a list-level pre-check with no issuance on the plan does not falsely refuse (pet checks only), and still refuses a pet you don't own;
 *   4) the dry run leaves the world's sale data as it was (the added issuance is for that one check only);
 *   5) a token already tied to another pet is still refused;
 *   6) V2Wallet.send adds the live issuance to every pet:deed plan before any check, and refuses (nothing signed) when it can't read it. */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const S = 979100, A = 'bc1qtienewtokena' + 'x'.repeat(26), B = 'bc1qtienewtokenb' + 'x'.repeat(26), BIG = 50000;
const OLD = 'A1000000000000000001', NEW = 'A1000000000000000777';
function hashes(tip) { const h = {}; for (let b = S - 1100; b <= tip + 10; b++) h[b] = fakeHash(b); return h; }
function iss(asset, id, o) { return Object.assign({ asset, block_index: S + 3, tx_index: 5e9, tx_hash: 'f'.repeat(64), source: A, issuer: A, quantity: 1, divisible: false, locked: true, description: V.deedDesc(id), status: 'valid' }, o || {}); }

/* A hatches two pets, B one; A ties OLD to the first pet (so the sale data holds OLD only) */
const rows = [row(S, A, BIG, 'pet:hatch'), row(S, A, BIG, 'pet:hatch'), row(S, B, BIG, 'pet:hatch')];
let w = V.replay(rows, hashes(S + 1), [], { tip: S + 1, live: ctx.LiveEngine.RealCore });
const mine = w.pets.filter(p => p.owner === A).map(p => p.id), his = w.pets.filter(p => p.owner === B)[0].id;
rows.push(row(S + 4, A, 1, V.deedPlan(mine[0], OLD).tag));
const dex = { issuances: [iss(OLD, mine[0])], orders: [], matches: [], credits: [], destructions: [] };
const tip = S + 6;
w = V.replay(rows, hashes(tip), [], { tip, live: ctx.LiveEngine.RealCore, dex });
ok(w.byId[mine[0]].deed === OLD, 'set-up: #' + mine[0] + ' is tied to the old token');

const plain = V.deedPlan(mine[1], NEW);
const withIss = f => Object.assign({}, plain, V.deedIssFields(iss(NEW, mine[1], f)));
const why = p => V.sendBlock(w, p, tip, { me: A, pending: [] });

/* the bug, as players saw it: the old check had no way to see the new token */
const dixBefore = JSON.stringify(dex);
/* 1) good issuance on the plan */
ok(why(withIss()) === null, 'a brand new token with a good issuance on the plan: the tie passes (was "token issuance not found")');
ok(why(withIss({ block_index: tip })) === null, 'a token confirmed in the newest block passes too');
/* 2) a bad issuance is still refused, with the rules' own reason */
ok(/issued by another address/.test(why(withIss({ source: B, issuer: B })) || ''), 'a token made by another address is refused: ' + why(withIss({ source: B, issuer: B })));
ok(/quantity 1, indivisible and locked/.test(why(withIss({ locked: false })) || ''), 'an unlocked token is refused');
ok(/description must be exactly/.test(why(withIss({ description: 'hello' })) || ''), 'a wrong description is refused');
ok(/issuance not found/.test(why(Object.assign({}, withIss(), { issAsset: 'A1000000000000000999' })) || '') || why(Object.assign({}, withIss(), { issAsset: 'A1000000000000000999' })) === null, 'an issuance for a different token is ignored');
/* 3) no issuance on the plan: pet checks only (never the misleading "issuance not found") */
ok(why(plain) === null, 'a list-level pre-check with no issuance: no false refusal');
ok(/owner only/.test(V.sendBlock(w, V.deedPlan(his, NEW), tip, { me: A }) || ''), "tying someone else's pet is still refused");
/* 4) the sale data is untouched */
ok(JSON.stringify(dex) === dixBefore, 'the dry run left the sale data as it was');
ok(why(plain) === null && why(withIss({ source: B, issuer: B })) !== null, 'repeat checks give the same answers (nothing left over)');
/* 5) a token already tied to another pet */
ok(/already bound to pet #/.test(why(Object.assign({}, V.deedPlan(mine[1], OLD), V.deedIssFields(iss(OLD, mine[1])))) || ''), 'the old token, already tied to #' + mine[0] + ', is refused');
/* the real replay accepts the tie the check approved (same rules, issuance now in the sale data) */
const rows2 = rows.concat([row(tip + 1, A, 1, plain.tag)]), dex2 = Object.assign({}, dex, { issuances: dex.issuances.concat([iss(NEW, mine[1])]) });
const w2 = V.replay(rows2, hashes(tip + 2), [], { tip: tip + 2, live: ctx.LiveEngine.RealCore, dex: dex2 });
ok(w2.byId[mine[1]].deed === NEW, 'the replay ties the new token, as the check said');

/* 6) V2Wallet.send adds the live issuance before any check */
(async () => {
  const path = require('path'), make = require(path.join(__dirname, '../js/v2-wallet.js')), BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js');
  /* the REAL js/v2-sales.js export, with only its token reader's network answer stubbed. PR 544's test stubbed V2Sales.tokenAt, a name the
   * real file never exports (it is V2Sales.tok.tokenAt), so every tie on the site was refused while this test passed (Evan, Dec 9 2026). */
  function realSales(tokenAt) { const vm = require('vm'), fs = require('fs'), st = { getItem: () => null, setItem() {}, removeItem() {} };
    const sb = { V2Rules: V, localStorage: st, sessionStorage: st, addEventListener() {}, location: { href: 'https://xcpets.fun/pet.html', search: '' }, document: { getElementById: () => null, addEventListener() {}, querySelector: () => null }, setTimeout, clearTimeout, console };
    sb.window = sb; sb.self = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/v2-sales.js'), 'utf8'), sb);
    const S = sb.V2Sales; ok(S && S.tok && typeof S.tok.tokenAt === 'function', 'js/v2-sales.js exports its token reader (V2Sales.tok.tokenAt)'); S.tok.tokenAt = tokenAt; return S; }
  function wallet(tokenAt) {
    const seen = [], mem = {}, storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
    const win = { document: { getElementById() { return null; }, createElement: () => ({ setAttribute() {}, textContent: '' }) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, CustomEvent: function CustomEvent() {}, setTimeout, clearTimeout, sessionStorage: storage, location: { href: 'https://xcpets.fun/pet.html', search: '' } };
    win.V2Rules = V; win.V2Sales = tokenAt ? realSales(tokenAt) : null;
    win.V2Mock = { prod: true, state: () => ({ prod: true, verified: true, view: true, tip, chainTip: tip, rows: [], mempool: [] }), updating: () => false, myPending: () => [], whenFresh: () => Promise.resolve({ ok: true, same: true }), world: () => w };
    win.V2Split = { checkPlans: plans => { seen.push(plans[0]); return Promise.resolve({ ok: false, skip: ['stop here (test)'] }); } };
    ['V2Mock', 'V2Rules', 'V2Split'].forEach(k => { global[k] = win[k]; }); global.window = win;
    const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
    const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch: () => Promise.resolve({ status: 404, json: () => Promise.resolve({}) }), storage, backoffMs: 5, composeMs: 500, feeMs: 150, composeTotalMs: 3000, freshMs: 300, checkMs: 2000 });
    return { W, seen, win };
  }
  let t = wallet(A1 => Promise.resolve({ issued: true, iss: iss(A1, mine[1]) }));
  try { await t.W.send(plain, A); } catch (e) { /* the stub check refuses on purpose */ }
  const got = t.seen[0] || {};
  ok(got.issAsset === NEW && got.issSrc === A && got.issLock === true && got.issQty === 1, 'V2Wallet.send put the live issuance on the tie plan before the check (' + (got.issAsset || 'none') + ')');
  ok(plain.issAsset === undefined, "the caller's plan object is not changed");
  t = wallet(() => Promise.resolve({ issued: false, iss: null }));
  let err = null; try { await t.W.send(plain, A); } catch (e) { err = e; }
  ok(err && /not confirmed on the chain yet/.test(err.message) && /Nothing was signed/.test(err.message) && !t.seen.length, 'a token the chain does not show yet: refused before any check or wallet window');
  t = wallet(A1 => Promise.resolve({ issued: true, iss: iss(A1, mine[1]) }));
  try { await t.W.send({ tag: 'pet:feed:' + mine[1], amount: 5 }, A); } catch (e) { }
  ok(t.seen[0] && t.seen[0].issAsset === undefined, 'other burns are sent as they were');
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
