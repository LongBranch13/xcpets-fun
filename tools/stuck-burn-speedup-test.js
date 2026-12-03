#!/usr/bin/env node
/* stuck-burn-speedup (Dec 3 2026, "ya cant even play this morning"): burns sent at 0.2 sat/vB sat unconfirmed for hours. A burn built on
 * unconfirmed coins (Try anyway / the feed chain) now pays enough fee for the waiting chain to reach the chosen rate (CPFP), capped, and
 * says so in the fee line. Fake fetch (mempool.space + compose) and a fake XCP Wallet that REJECTS every sign: nothing is signed or sent. */
'use strict';
const path = require('path'), BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js');
const make = require(path.join(__dirname, '../js/v2-wallet.js'));
const ME = 'bc1pd8pantl2vmvdf5uvtvvn0r3xnnuxvp0wln8xmlxqmykxfnte3mwqmes2ut', TIP = 'f34657a2d8ce47ccd81b81c925dcb86cc6678e35f1fde16e7156f9603aba50df';
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
const J = (o, st) => Promise.resolve({ ok: !st || st < 400, status: st || 200, json: () => Promise.resolve(o) });
/* this morning's real chain: 5 burns of ~176-181 vB at 35-37 sats (0.2 sat/vB), the newest is TIP */
const ANC = [['cfab8d18', 680, 35], ['bdddfc8d', 724, 37], ['5690f8c6', 724, 37], ['6d5b6b48', 724, 37]].map(([t, w, f]) => ({ txid: t + '0'.repeat(56), weight: w, fee: f }));
function rig(o) { o = o || {}; const urls = [], calls = [], mem = {};
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const win = { document: { getElementById: () => null, createElement: () => ({ setAttribute() {}, textContent: '' }) }, xcpwallet: { on() {}, request(a) { calls.push(a.method);
    if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: [ME] }); if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
    if (a.method === 'xcp_signTransaction') { const e = new Error('User rejected (test wallet never signs)'); e.code = 4001; return Promise.reject(e); }
    return Promise.reject(new Error('refused ' + a.method)); } }, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, sessionStorage: storage, location: { search: '' } };
  const fetch = (u) => { urls.push(u);
    if (/fees\/precise/.test(u)) return J({ fastestFee: 7.457, halfHourFee: 5.234, hourFee: 2.997, economyFee: 0.2, minimumFee: 0.1 });
    if (/\/api\/tx\//.test(u)) return o.txFail ? J({}, 500) : J({ txid: TIP, weight: 704, fee: 36, status: { confirmed: !!o.confirmed } });
    if (/\/v1\/cpfp\//.test(u)) return J({ ancestors: o.noAnc ? [] : ANC });
    if (/compose\/destroy/.test(u)) { const q = new URL(u).searchParams;
      if (!q.get('allow_unconfirmed_inputs')) return J({ error: 'No UTXOs found for ' + ME + ', provide UTXOs with the `inputs_set` parameter' }, 400);
      const fee = Math.ceil(176 * Number(q.get('sat_per_vbyte'))), r = TXF.result('destroy', ME, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) }, { fee, change: 7243 - fee, ins: [TIP] });
      r.signed_tx_estimated_size = { vsize: 176, adjusted_vsize: 176 }; return J({ result: r }); }
    return J({}, 404); };
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  global.window = win; const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 500, feeMs: 150, composeTotalMs: 3000 });
  return { W, urls, calls };
}
const rateOf = u => +(new URL(u).searchParams.get('sat_per_vbyte'));
(async () => {
  let r = rig(), seen = [];
  r.W.allowUnconfirmedOnce(); /* the player pressed Try anyway on the STILL CONFIRMING note */
  let x = await r.W.send({ tag: 'pet:wagmi', amount: 8.625, label: 'WAGMI' }, ME, (a, b, ph, fi) => { if (ph === 'sign') seen.push(fi); }).then(v => ({ v }), e => ({ e }));
  const comps = r.urls.filter(u => /compose\/destroy/.test(u) && /allow_unconfirmed_inputs/.test(u)), fi = seen[0];
  /* parents: 5 txs, 704+680+724*3 = 3556 wu = 889 vB, 182 sats. child 176 vB. (2.997 x 1065 - 182) / 176 = 17.10 */
  chk('first build at the hour rate 2.997 on the waiting change', comps.length >= 2 && rateOf(comps[0]) === 2.997, comps.map(rateOf).join(','));
  chk('rebuilt at the rate that pulls all 5 waiting burns to 2.997 (~17.1 sat/vB)', Math.abs(rateOf(comps[comps.length - 1]) - 17.103) < 0.01, comps.map(rateOf).join(','));
  chk('fee line says it pays for the 5 waiting burns', fi && fi.bump && fi.bump.n === 5 && /so your 5 waiting burns confirm with this one/.test(fi.text), fi && fi.text);
  chk('nothing signed (test wallet refused)', x.e && x.e.code === 4001, x.e && x.e.message);
  const BV = r.W._bumpFor, res = { _unconf: true, rawtransaction: TXF.result('destroy', ME, {}, { type: 110, bodyHex: TXF.destroyBody('XCPETS', 1, 'pet:wagmi') }, { ins: [TIP] }).rawtransaction, signed_tx_estimated_size: { vsize: 176 } };
  chk('no bump when the burn is built on confirmed coins', (await BV(Object.assign({}, res, { _unconf: false }), 2.997)) === null);
  chk('no bump when the parent already confirmed', (await rig({ confirmed: true }).W._bumpFor(res, 2.997)) === null);
  chk('no bump when mempool.space fails (burn goes at the normal rate)', (await rig({ txFail: true }).W._bumpFor(res, 2.997)) === null);
  chk('no bump when the waiting burns already pay the rate', (await rig({ noAnc: true }).W._bumpFor(res, 0.05)) === null);
  const big = await rig().W._bumpFor(res, 200); /* a huge rate: capped at BUMP_MAX_SATS extra */
  chk('extra capped at BUMP_MAX_SATS', big && big.extra <= r.W.BUMP_MAX_SATS + 1 && big.full === false, JSON.stringify(big));
  console.log('\n' + pass + ' passed, ' + fail + ' FAILED'); process.exit(fail ? 1 : 0);
})();
