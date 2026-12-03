#!/usr/bin/env node
/* Money-path fixes (Dec 3 2026, review of the Grok-era wallet code). Nothing is signed for real and nothing is sent: every wallet and every
 * network request is a stub.
 *  #1 a full localStorage after the broadcast: the burn still counts as sent (no "Continue from burn k" resend) and stays on the waiting list
 *  #3 shop / gift / token orders on the published view are not refused with "reload" (same view rule as a burn)
 *  #4 the tags of the one pending list exist on every page (V2Mock.myPendingTags); the server check reads it there, not through js/v2.js
 *  #6 a wallet with no spendable BTC is told about the fee, not "your last burn is still confirming"
 *  #7 a burn that needs more than the balance minus this wallet's burns still on their way stops before the wallet opens
 *  #9 the fee cap counts the signed size of a legacy (1...) input
 *   node tools/wallet-money-path-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js'), make = require('../js/v2-wallet.js');
const ROOT = path.resolve(__dirname, '..');
const ME = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q'; /* test wallet */
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
function fakeSign(raw) { const t = WL._parseTx(raw);
  return t.ver + t.ins.length.toString(16).padStart(2, '0') + t.ins.map(i => i.prev + '03515151' + i.seq).join('') + t.outs.length.toString(16).padStart(2, '0') + t.outs.join('') + t.lock; }

/* o.full: localStorage refuses every write; o.mock: window.V2Mock; o.nobtc: the node finds no coin; o.utxo: mempool.space's coin list */
function rig(o) { o = o || {}; const S = { calls: [] }, mem = Object.assign({}, o.mem || {});
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { if (o.full) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const xc = { on() {}, request(a) { S.calls.push(a.method);
    if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: [ME] });
    if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
    if (a.method === 'xcp_signTransaction') return Promise.resolve({ hex: fakeSign(a.params[0].hex) });
    if (a.method === 'xcp_broadcastTransaction') return Promise.resolve({ txid: 'cd'.repeat(32) });
    return Promise.reject(new Error('refused ' + a.method)); } };
  const win = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, Event: function () {}, setTimeout, clearTimeout, location: { search: '', reload() {}, href: 'https://xcpets.fun/pet.html' }, xcpwallet: xc };
  if (o.mock) win.V2Mock = o.mock;
  if (o.split) win.V2Split = o.split;
  const fetch = u => {
    if (/fees\//.test(u)) return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ economyFee: 2, hourFee: 2, minimumFee: 1 }) });
    if (/compose\/destroy/.test(u)) { S.composed = (S.composed || 0) + 1; const q = new URL(u).searchParams;
      if (o.nobtc && !q.get('allow_unconfirmed_inputs')) return Promise.resolve({ status: 200, json: () => Promise.resolve({ error: 'Insufficient BTC at address ' + ME + '. (Need approximately 0.00001 BTC)' }) });
      return Promise.resolve({ status: 200, json: () => Promise.resolve({ result: TXF.result('destroy', ME, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) }) }) }); }
    if (/\/compose\/order/.test(u)) { S.order = (S.order || 0) + 1; return Promise.resolve({ status: 200, json: () => Promise.resolve({ error: 'stub: no order built here' }) }); }
    if (/\/address\/[^/]+\/utxo$/.test(u)) { S.utxoRead = (S.utxoRead || 0) + 1; return Promise.resolve(o.utxo ? { ok: true, status: 200, json: () => Promise.resolve(o.utxo) } : { ok: false, status: 404, json: () => Promise.resolve({}) }); }
    if (/\/api\/tx\/[0-9a-f]{64}\/status$/.test(u)) { S.status = (S.status || 0) + 1; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ confirmed: false }) }); }
    return Promise.resolve({ status: 404, ok: false, json: () => Promise.resolve({}), text: () => Promise.resolve('') }); };
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  global.window = win; const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 300, feeMs: 300, composeTotalMs: 3000 });
  return { W, S, mem, burn: (amount, tag) => W.send({ tag: tag || 'pet:hatch', amount: amount || 69, label: 'Crack One Open' }, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e })) };
}

(async () => {
  /* #1 */
  { const t = new WL.Tracker({ getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } }, 'k'); let threw = false;
    try { t.add({ txid: 'aa', tag: 'pet:hatch', status: 'sent' }); } catch (e) { threw = true; }
    chk('#1 Tracker.add with a full localStorage does not throw and keeps the burn in memory', !threw && t.list().length === 1 && t.list()[0].txid === 'aa');
    const r = rig({ full: true }), x = await r.burn();
    chk('#1 a burn broadcast while localStorage is full counts as SENT (no error, so no "Continue from burn k" resend)', x.s === 'ok' && x.v.txid === 'cd'.repeat(32), x.e && x.e.message);
    chk('#1 ... and it is still on this page\'s waiting list', r.W.tracker.list().some(t => t.txid === 'cd'.repeat(32) && t.from === ME)); }

  /* #7 */
  { const st = { prod: false, balance: 1000, balanceAt: Date.now() + 1000 }, mock = { state: () => st, readBalance: () => Promise.resolve(true) };
    const r = rig({ mock, mem: { 'xcpets-v2-pending-mainnet': JSON.stringify([{ txid: 'ab'.repeat(32), tag: 'pet:quest:1', amount: 690, at: Date.now(), status: 'sent', from: ME }]) } });
    let x = await r.burn(690, 'pet:quest:2');
    chk('#7 balance 1,000, a 690 burn still on its way, another 690: stopped before the wallet opens', x.s === 'err' && x.e.waitBalance && !r.S.calls.includes('xcp_signTransaction') && !r.S.composed, x.s + ' ' + (x.e && x.e.message));
    chk('#7 ... the message says what the waiting burns use', x.e && /690/.test(x.e.message) && /on their way/.test(x.e.message) && /Nothing was signed or sent/.test(x.e.message), x.e && x.e.message);
    chk('#7 ... after asking mempool.space about the waiting burn once', r.S.status >= 1);
    x = await r.burn(300, 'pet:feed:3');
    chk('#7 a 300 burn still fits (1,000 - 690) and goes on to the wallet', x.s === 'ok' && r.S.calls.includes('xcp_signTransaction'), x.e && x.e.message);
    const r2 = rig({ mock: { state: () => ({ prod: false, balance: 0, balanceAt: 0 }) } }); x = await r2.burn(690);
    chk('#7 no balance read yet: no new refusal (the node still checks)', x.s === 'ok', x.e && x.e.message);
    const r3 = rig({ mock, mem: { 'xcpets-v2-pending-mainnet': JSON.stringify([{ txid: 'ab'.repeat(32), tag: 'pet:quest:1', amount: 690, at: Date.now(), status: 'sent', from: 'bc1qother000000000000000000000000000000000' }]) } }); x = await r3.burn(690);
    chk('#7 another wallet\'s waiting burn in this browser does not count against this one', x.s === 'ok', x.e && x.e.message); }

  /* #6 */
  { let r = rig({ nobtc: true, utxo: [] }), x = await r.burn();
    chk('#6 no spendable BTC at all (mempool.space: no coins): the fee message, not "still confirming"', x.s === 'err' && !x.e.confirmNote && /BTC/.test(x.e.message), x.e && x.e.message);
    r = rig({ nobtc: true, utxo: [{ txid: 'ef'.repeat(32), vout: 1, value: 5000, status: { confirmed: false } }] }); x = await r.burn();
    chk('#6 only an unconfirmed coin: still the "wait for it to confirm" note', x.s === 'err' && x.e.confirmNote === true, x.e && x.e.message);
    r = rig({ nobtc: true }); x = await r.burn();
    chk('#6 coin list unreadable: the old wait note (unchanged)', x.s === 'err' && x.e.confirmNote === true, x.e && x.e.message); }

  /* #3 */
  { const view = { prod: true, view: true, verified: false, stale: false }, r = rig({ mock: { state: () => view }, split: {} });
    const x = await r.W.sendDex({ kind: 'order', give_asset: 'XCPETS', give_quantity: 1, get_asset: 'XCP', get_quantity: 1, expiration: 10, label: 'List' }, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('#3 an order on the published view is not refused with "couldn\'t verify ... reload"; it goes on to the nodes', !(x.e && /verify every block/i.test(x.e.message)) && r.S.order >= 1, x.e && x.e.message);
    const r2 = rig({ mock: { state: () => ({ prod: true, view: false, verified: false }) } });
    const y = await r2.W.sendDex({ kind: 'order', give_asset: 'XCPETS', give_quantity: 1, get_asset: 'XCP', get_quantity: 1, expiration: 10 }, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('#3 a full-replay page that has not verified yet still refuses (unchanged)', y.s === 'err' && /verify every block/i.test(y.e.message) && !r2.S.order, y.e && y.e.message); }

  /* #4 */
  { const ls = { getItem: () => null, setItem() {}, removeItem() {} }, tracker = [{ txid: 'a', tag: 'pet:quest:5', status: 'sent', from: ME }];
    const win = { V2Rules: { replay() { return { pets: [] }; } }, LiveEngine: { RealCore: {}, CFG: { isMainnet: true, asset: 'XCPETS', mempoolApi: 'https://mempool.space/api' } }, V2Wallet: { tracker: { list: () => tracker } }, addEventListener() {}, location: { search: '', pathname: '/pet.html', href: 'https://xcpets.fun/pet.html' } };
    const ctx = { window: win, document: { getElementById() { return null; }, currentScript: null, hidden: true, addEventListener() {}, querySelector() { return null; }, createElement() { return {}; }, scripts: [] },
      location: win.location, localStorage: ls, sessionStorage: ls, setInterval() { return 0; }, setTimeout() { return 0; }, clearTimeout() {}, URLSearchParams, console };
    win.window = win; win.localStorage = ls; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8'), ctx, { filename: 'js/v2-chain.js' });
    const M = win.V2Mock; M.state().rows = []; M.state().mempool = [];
    chk('#4 V2Mock.myPendingTags (every page, no js/v2.js) gives the tags of the one pending list', JSON.stringify(M.myPendingTags(ME)) === '["pet:quest:5"]', JSON.stringify(M.myPendingTags && M.myPendingTags(ME)));
    const sp = fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8'), body = (sp.split('function pendingForCheck(')[1] || '').split('\n  function ')[0];
    chk('#4 the burn check\'s pending list reads V2Mock.myPendingTags first', /M\.myPendingTags/.test(body)); }

  /* #9 */
  { const LEG = '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD', ins = ['a1', 'a2', 'a3', 'a4', 'a5'].map(x => x.repeat(32)), rate = 8;
    const unsigned = BC.decodeRawTx(TXF.result('destroy', LEG, {}, { type: 110, bodyHex: TXF.destroyBody('XCPETS', 69e8, 'pet:hatch') }, { ins }).rawtransaction).vsize;
    const fee = Math.round(rate * (unsigned + 5 * 107)); /* what the node asks at 8 sat/vB for the SIGNED legacy tx (~148 vB per input) */
    const r = TXF.result('destroy', LEG, { asset: 'XCPETS', quantity: 69e8, tag: 'pet:hatch' }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', 69e8, 'pet:hatch') }, { ins, fee });
    const exp = { address: LEG, quantityRaw: String(69e8), tag: 'pet:hatch', satPerVbyte: rate };
    const ok = BC.checkComposeResult(r, exp);
    chk('#9 a 5-coin legacy (1...) burn at 8 sat/vB passes the fee cap (signed size ' + (unsigned + 535) + ' vB, unsigned ' + unsigned + ')', ok.ok, JSON.stringify(ok.problems));
    const r2 = TXF.result('destroy', LEG, { asset: 'XCPETS', quantity: 69e8, tag: 'pet:hatch' }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', 69e8, 'pet:hatch') }, { ins, fee: fee * 3 });
    chk('#9 three times that fee is still refused', !BC.checkComposeResult(r2, exp).ok); }

  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
