#!/usr/bin/env node
/* wonder-wallet (Dec 3 2026, Jake: "Can we support wonder-wallet.com"): Wonder Wallet (window.wonderWallet, ww_ methods) connects, signs
 * messages and burns like XCP Wallet. The stub below copies Wonder Wallet's own provider contract (its extension/src/provider + wallet-src
 * signProviderPsbt): ww_requestAccounts -> {accounts, proof}, ww_accounts -> [] or [addr] with no popup, ww_signPsbt [psbtHex,
 * {autoFinalized}] -> {txhex, txid}, and it refuses an input whose previous output is not in the PSBT. Nothing is signed for real
 * (the "signed" tx carries a placeholder scriptSig) and nothing is sent: every outside request is answered by this test.
 * Checks: detect order (XCP Wallet first unless the player picked Wonder), PSBT carries each input's txid-checked previous output
 * (witnessUtxo for segwit / taproot, the whole tx for legacy), a changed / unfinished / cancelled answer is never broadcast,
 * the pre-sign burn check runs before Wonder Wallet is asked, silent re-attach never opens a window, and the XCP Wallet <-> Wonder switch. */
'use strict';
const crypto = require('crypto'), BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js');
const make = require('../js/v2-wallet.js');
const ME = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', TAG = 'pet:hatch', AMT = 69, TXID = 'cd'.repeat(32);
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
const sha = h => crypto.createHash('sha256').update(Buffer.from(h, 'hex')).digest('hex');
const txid = h => Buffer.from(sha(sha(h)), 'hex').reverse().toString('hex');
const P2PKH = '76a914' + '22'.repeat(20) + '88ac', P2TR = '5120' + '33'.repeat(32), P2SH = 'a914' + '44'.repeat(20) + '87';
/* a previous tx paying `script` at output 0 (txfake spends output 0); output 1 is someone else */
function prevTx(script, salt) { return TXF.build({ ins: [(salt || '55').repeat(32)], outs: [{ value: 90000, script }, { value: 1234, script: '0014' + '66'.repeat(20) }] }); }
/* minimal PSBT reader: unsigned tx + each input's key types */
function readPsbt(h) { let o = 10; const vi = () => { let b = parseInt(h.substr(o, 2), 16); o += 2; if (b === 0xfd) { b = parseInt(h.substr(o + 2, 2) + h.substr(o, 2), 16); o += 4; } return b; };
  const map = () => { const m = []; for (;;) { const kl = vi(); if (!kl) return m; const k = h.substr(o, kl * 2); o += kl * 2; const vl = vi(); const v = h.substr(o, vl * 2); o += vl * 2; m.push({ k, v }); } };
  const g = map(), tx = g.find(x => x.k === '00').v, t = WL._parseTx(tx), ins = t.ins.map(() => map()); return { tx, ins }; }
function wonderStub(S) {
  return { isWonderWallet: true, on(ev, f) { (S.on[ev] = S.on[ev] || []).push(f); }, removeListener() {},
    request(a) { S.calls.push(a.method); S.args.push(a);
      if (a.method === 'ww_requestAccounts') return S.mode === 'reject' && S.rejectConnect ? Promise.reject({ code: 4001, message: 'User rejected the request' }) : Promise.resolve(S.connected ? [S.addr] : { accounts: [S.addr], proof: { address: S.addr, scheme: 'BIP-322' } });
      if (a.method === 'ww_accounts') return Promise.resolve(S.connected ? [S.addr] : []);
      if (a.method === 'ww_signMessage') return Promise.resolve('AkcwRAIg' + 'A'.repeat(80));
      if (a.method === 'ww_signPsbt') { const [psbt, opts] = a.params; S.psbt = psbt; S.opts = opts;
        if (S.mode === 'reject') return Promise.reject({ code: 4001, message: 'User rejected the request' });
        const r = readPsbt(psbt); if (r.ins.some(m => !m.some(x => x.k === '00' || x.k === '01'))) return Promise.reject({ code: -32603, message: 'no_signable_inputs' });
        if (S.mode === 'psbt' || !(opts && opts.autoFinalized)) return Promise.resolve({ psbt: Buffer.from(psbt, 'hex').toString('base64'), signed: [0] });
        const t = WL._parseTx(r.tx); /* placeholder scriptSig, NOT a signature: no key exists here */
        let out = t.ver + t.ins.length.toString(16).padStart(2, '0') + t.ins.map(i => i.prev + '03515151' + i.seq).join('') + t.outs.length.toString(16).padStart(2, '0') + t.outs.join('') + t.lock;
        if (S.mode === 'tamper') out = out.replace(t.outs[t.outs.length - 1], 'ffffffff' + t.outs[t.outs.length - 1].slice(8));
        S.signed = out; return Promise.resolve({ txhex: out, txid: TXID, signed: t.ins.map((_, i) => i) }); }
      return Promise.reject({ code: 4200, message: a.method }); } };
}
function rig(o) { o = o || {}; const S = { calls: [], args: [], on: {}, mode: o.mode || 'ok', addr: o.addr || ME, connected: !!o.connected, rejectConnect: o.rejectConnect }, posts = [], urls = [], txReads = [], mem = Object.assign({}, o.mem || {});
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const xc = { on() {}, request(a) { S.calls.push(a.method); if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: ['bc1qxcpwalletaddressxxxxxxxxxxxxxxxxxxxxx'] });
    if (a.method === 'xcp_accounts') return Promise.resolve(['bc1qxcpwalletaddressxxxxxxxxxxxxxxxxxxxxx']); if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet'); return Promise.reject(new Error('refused ' + a.method)); } };
  const win = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, Event: function () {}, setTimeout, clearTimeout, sessionStorage: storage, location: { search: '', reload() { S.reloaded = true; } } };
  if (o.wonder !== false) win.wonderWallet = wonderStub(S); if (o.xcp) win.xcpwallet = xc;
  const prevs = o.prevs || [prevTx(BC.addressScript(S.addr))], ids = prevs.map(txid), byId = {}; prevs.forEach((h, i) => { byId[ids[i]] = o.badPrev ? prevTx(BC.addressScript(S.addr), '77') : h; });
  const fetch = (u, init) => { if (/fees\/recommended/.test(u)) return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ hourFee: 2 }) });
    if (/compose\/destroy/.test(u)) { urls.push(u); const q = new URL(u).searchParams; return Promise.resolve({ status: 200, json: () => Promise.resolve({ result: TXF.result('destroy', S.addr, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) }, { ins: ids }) }) }); }
    let m = /mempool\.space\/api\/tx\/([0-9a-f]{64})\/hex$/.exec(u); if (m) { txReads.push(m[1]); return Promise.resolve(byId[m[1]] ? { ok: true, status: 200, text: () => Promise.resolve(byId[m[1]]) } : { ok: false, status: 404, text: () => Promise.resolve('not found') }); }
    if (/mempool\.space\/api\/tx$/.test(u) && init && init.method === 'POST') { posts.push(init.body); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(TXID) }); }
    return Promise.resolve({ status: 404, ok: false, json: () => Promise.resolve({}), text: () => Promise.resolve('') }); };
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  global.window = win; const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 300, feeMs: 300, composeTotalMs: 3000 });
  return { W, S, win, posts, urls, txReads, mem, ids, prevs, burn: () => W.send({ tag: TAG, amount: AMT, label: 'Crack One Open' }, S.addr).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e })) };
}
(async function main() {
  // detect order
  const st = wonderStub({ calls: [], args: [], on: {} });
  chk('detect: Wonder alone -> Wonder Wallet', WL.detect({ wonderWallet: st }).kind === 'wonder' && WL.detect({ wonderWallet: st }).label === 'Wonder Wallet');
  chk('detect: XCP Wallet first when both are installed', WL.detect({ xcpwallet: { request() {} }, wonderWallet: st }).kind === 'xcpwallet');
  chk('detect: picked Wonder wins when both are installed', WL.detect({ xcpwallet: { request() {} }, wonderWallet: st }, 'wonder').kind === 'wonder');
  chk('detect: picked Wonder but not installed -> XCP Wallet', WL.detect({ xcpwallet: { request() {} } }, 'wonder').kind === 'xcpwallet');
  chk('detect: Casa Tookan still before Wonder', WL.detect({ webXCP: { getAccounts() {} }, wonderWallet: st }).kind === 'webxcp');
  // txid check helper agrees with node's crypto
  const ph = prevTx(BC.addressScript(ME)); chk('txidOf = sha256d of the tx', (await WL._txidOf(ph)) === txid(ph));
  // connect + message
  let r = rig(), a = await r.W.connect();
  chk('connect: ww_requestAccounts -> the address', a === ME && r.S.calls[0] === 'ww_requestAccounts', JSON.stringify(r.S.calls));
  chk('label Wonder Wallet, provider remembered as wonder, no xcp_ call', r.W.label() === 'Wonder Wallet' && r.mem['xcpets-v2-wallet-provider'] === 'wonder' && !r.S.calls.some(c => /^xcp_/.test(c)));
  const w = await r.W.getWallet(), sig = await w.signMessage('hello xcpets');
  const sm = r.S.args.find(x => x.method === 'ww_signMessage'); chk('signMessage: ww_signMessage [msg, address]', sm && sm.params[0] === 'hello xcpets' && sm.params[1] === ME && /^Akcw/.test(sig));
  chk('native segwit fee estimate 155 vB', r.W.feeEstimate(1, 2) === 310);
  chk('already connected answer ([addr]) also connects', await rig({ connected: true }).W.connect() === ME);
  // burn
  let x = await r.burn();
  chk('burn ok, txid back', x.s === 'ok' && x.v.txid === TXID, x.e && x.e.message);
  chk('burn: ww_signPsbt with autoFinalized', r.S.opts && r.S.opts.autoFinalized === true && /^70736274ff/.test(r.S.psbt));
  let ps = readPsbt(r.S.psbt);
  chk('burn: PSBT holds the composed unsigned tx', WL._sameTx(ps.tx, r.S.signed).length === 0 && WL._sameTx(TXF.result('destroy', ME, {}, { type: 110, bodyHex: TXF.destroyBody('XCPETS', 69e8, TAG) }, { ins: r.ids }).rawtransaction, r.S.signed).length === 0);
  const wu = ps.ins[0].find(k => k.k === '01'); chk('burn: segwit input carries witnessUtxo = the previous output', wu && wu.v === WL._parseTx(r.prevs[0]).outs[0] && !ps.ins[0].some(k => k.k === '00'), JSON.stringify(ps.ins[0]));
  chk('burn: previous tx read from mempool.space', r.txReads.length === 1 && r.txReads[0] === r.ids[0]);
  chk('burn: signed tx POSTed to mempool /tx once', r.posts.length === 1 && r.posts[0] === r.S.signed);
  chk('burn: Wonder never asked to broadcast (one approval window)', !r.S.calls.includes('ww_broadcastTransaction'));
  // legacy / taproot / P2SH / two inputs from the same tx
  for (const [nm, sc, want] of [['legacy P2PKH', P2PKH, ['00']], ['taproot', P2TR, ['01']], ['P2SH (nested segwit)', P2SH, ['00', '01']]]) {
    r = rig({ prevs: [prevTx(sc)] }); x = await r.burn(); ps = readPsbt(r.S.psbt || '70736274ff00');
    const ks = ps.ins[0] ? ps.ins[0].map(k => k.k).sort().join(',') : ''; chk('burn ' + nm + ': input keys ' + want.join('+'), x.s === 'ok' && ks === want.join(','), ks + ' ' + (x.e && x.e.message));
    if (want.includes('00')) chk('burn ' + nm + ': nonWitnessUtxo is the previous tx', ps.ins[0].find(k => k.k === '00').v === r.prevs[0]); }
  r = rig({ prevs: [prevTx(BC.addressScript(ME), '81'), prevTx(P2PKH, '82')] }); x = await r.burn(); ps = readPsbt(r.S.psbt);
  chk('burn two inputs: each has its own previous output', x.s === 'ok' && ps.ins.length === 2 && ps.ins[0][0].k === '01' && ps.ins[1][0].k === '00', x.e && x.e.message);
  // refusals: nothing broadcast
  r = rig({ badPrev: true }); x = await r.burn();
  chk('previous tx with the wrong txid -> stop before Wonder, nothing sent', x.s === 'err' && /came back different/.test(x.e.message) && !r.S.calls.includes('ww_signPsbt') && !r.posts.length, x.e && x.e.message);
  r = rig({ mode: 'tamper' }); x = await r.burn();
  chk('changed tx from Wonder -> refused, nothing broadcast', x.s === 'err' && /different transaction/.test(x.e.message) && !r.posts.length, x.e && x.e.message);
  r = rig({ mode: 'psbt' }); x = await r.burn(); chk('unfinished PSBT back -> refused', x.s === 'err' && /unfinished PSBT/.test(x.e.message) && !r.posts.length, x.e && x.e.message);
  r = rig({ mode: 'reject' }); x = await r.burn(); chk('cancel in Wonder -> 4001, nothing broadcast', x.s === 'err' && x.e.code === 4001 && !r.posts.length, x.e && x.e.message);
  // the burn check before signing runs first and stops a refused burn before Wonder is asked
  r = rig(); r.win.V2Mock = { state: () => ({ prod: true, view: true, verified: true }), updating: () => false }; let asked = 0;
  r.win.V2Split = { checkPlans: () => { asked++; return Promise.resolve({ ok: true, skip: ['Refused before signing: test'] }); } };
  global.V2Split = r.win.V2Split; x = await r.burn(); delete global.V2Split; chk('pre-sign check refuses -> Wonder never opened, nothing sent', x.s === 'err' && /Refused before signing/.test(x.e.message) && asked === 1 && !r.S.calls.length && !r.posts.length, x.e && x.e.message);
  // silent re-attach: ww_accounts only, never a popup
  r = rig(); a = await r.W.silent(true); chk('silent, never connected: ww_accounts [] -> not attached, no popup', a === null && r.S.calls.every(c => c === 'ww_accounts'), JSON.stringify(r.S.calls));
  r = rig({ connected: true, mem: { 'xcpets-v2-wallet-provider': 'wonder' } }); a = await r.W.silent(true);
  chk('silent, remembered: re-attaches with ww_accounts, no popup', a === ME && r.W.status() === 'on' && !r.S.calls.includes('ww_requestAccounts'), JSON.stringify(r.S.calls));
  // both installed: XCP Wallet stays the default, the player can switch
  r = rig({ xcp: true }); a = await r.W.connect();
  chk('both installed: XCP Wallet by default, Wonder untouched', /^bc1qxcp/.test(a) && r.W.label() === 'XCP Wallet' && !r.S.calls.some(c => /^ww_/.test(c)) && r.W.bothWallets());
  a = await r.W.useWallet('wonder'); chk('useWallet(wonder): connects Wonder, remembered', a === ME && r.W.label() === 'Wonder Wallet' && r.mem['xcpets-v2-wallet-provider'] === 'wonder');
  x = await r.burn(); chk('after the switch the burn goes through Wonder', x.s === 'ok' && r.S.calls.includes('ww_signPsbt'), x.e && x.e.message);
  a = await r.W.useWallet('xcpwallet'); chk('useWallet(xcpwallet): back to XCP Wallet', /^bc1qxcp/.test(a) && r.W.label() === 'XCP Wallet');
  // Dec 3 2026 (Jake: "Wonder wallet could be malicious"): the not-found copy never recommends Wonder Wallet
  r = rig({ wonder: false }); x = await r.W.connect().then(() => ({ s: 'ok' }), e => ({ s: 'err', e }));
  chk('no wallet -> copy names XCP Wallet, never recommends Wonder Wallet', x.s === 'err' && /XCP Wallet/.test(x.e.message) && !/Wonder/i.test(x.e.message + x.e.html), x.e && x.e.message);
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
