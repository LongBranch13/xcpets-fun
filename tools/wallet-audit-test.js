#!/usr/bin/env node
/* Wallet + signing audit (Dec 3 2026). Nothing is signed for real and nothing is sent: every wallet and every network request is a stub.
 *  1. lost broadcast: a send that times out or gets no answer is settled with the SAME signed tx (its id is looked up, then it is sent once
 *     more); only an unsettled one stops as "may still have been sent" and lands on this wallet's waiting list (maybe), so a Retry is checked
 *     against it; a plain refusal still says "Nothing was sent". XCP Wallet: when its own send fails on its network, the page sends the
 *     very tx the player approved (never a different one, never after a Cancel or a refusal).
 *  2. the waiting list is per wallet: tracker entries name their signer (from), and another wallet's burns never count as this one's.
 *  3. phone links: the confirm sheet for burns from a link says they came from a link (and names a permanent discard).
 *  4. "maybe sent" lines that never showed up leave the list after 30 min. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js'), make = require('../js/v2-wallet.js');
const ROOT = path.resolve(__dirname, '..');
const ME = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', OTHER = '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD'; /* the two test wallets */
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };

/* a fake "signature": a placeholder scriptSig on every input of the composed tx (no key exists here) */
function fakeSign(raw, tamper) { const t = WL._parseTx(raw);
  let out = t.ver + t.ins.length.toString(16).padStart(2, '0') + t.ins.map(i => i.prev + '03515151' + i.seq).join('') + t.outs.length.toString(16).padStart(2, '0') + t.outs.join('') + t.lock;
  if (tamper) out = out.replace(t.outs[t.outs.length - 1], 'ffffffff' + t.outs[t.outs.length - 1].slice(8)); return out; }

/* o.wb: XCP Wallet's own broadcast ('ok' | 'net' | 'refuse' | 'cancel'); o.posts: answers for each POST /tx in turn ('ok' | 'hang' | 'neterr' | 'refuse' | 'already');
 * o.seen: mempool.space knows the tx id ('never' | 'after2' = after the second post | 'always') */
function rig(o) { o = o || {}; const S = { calls: [], posts: [], status: 0, signed: null }, mem = Object.assign({}, o.mem || {});
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const xc = { on() {}, request(a) { S.calls.push(a.method);
    if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: [ME] });
    if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
    if (a.method === 'xcp_signTransaction') { S.signed = fakeSign(a.params[0].hex, o.tamper); return Promise.resolve({ hex: S.signed }); }
    if (a.method === 'xcp_broadcastTransaction') { const m = o.wb || 'ok';
      if (m === 'ok') return Promise.resolve({ txid: 'cd'.repeat(32) });
      if (m === 'net') return Promise.reject({ code: -32603, message: 'Failed to fetch' });
      if (m === 'refuse') return Promise.reject({ code: -32603, message: 'bad-txns-inputs-missingorspent' });
      return Promise.reject({ code: 4001, message: 'User rejected' }); }
    return Promise.reject(new Error('refused ' + a.method)); } };
  const win = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, Event: function () {}, setTimeout, clearTimeout, location: { search: '', reload() {}, href: 'https://xcpets.fun/play.html' }, xcpwallet: o.nowallet ? undefined : xc, innerWidth: o.phone ? 412 : 1280, matchMedia: q => ({ matches: !!o.phone && /coarse/.test(q) }) };
  let txid = null; const txP = WL._txidOf(fakeSign(TXF.result('destroy', ME, { asset: 'XCPETS', quantity: 69e8, tag: 'pet:hatch' }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', 69e8, 'pet:hatch') }).rawtransaction)).then(x => { txid = x; });
  const fetch = (u, init) => {
    if (/fees\//.test(u)) return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ economyFee: 2, hourFee: 2, minimumFee: 1 }) });
    if (/compose\/destroy/.test(u)) { const q = new URL(u).searchParams; return Promise.resolve({ status: 200, json: () => Promise.resolve({ result: TXF.result('destroy', ME, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) }) }) }); }
    if (/\/api\/tx$/.test(u) && init && init.method === 'POST') { const k = S.posts.length, m = (o.posts || ['ok'])[k] || 'ok'; S.posts.push(init.body);
      if (m === 'hang') return new Promise(() => {});
      if (m === 'neterr') return Promise.reject(new TypeError('Failed to fetch'));
      if (m === 'refuse') return Promise.resolve({ ok: false, status: 400, text: () => Promise.resolve('sendrawtransaction RPC error: {"code":-26,"message":"min relay fee not met"}') });
      if (m === 'already') return Promise.resolve({ ok: false, status: 400, text: () => Promise.resolve('sendrawtransaction RPC error: {"code":-27,"message":"Transaction already in block chain"}') });
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(txid) }); }
    if (/\/api\/tx\/[0-9a-f]{64}\/status$/.test(u)) { S.status++; const s = o.seen || 'never', yes = s === 'always' || (s === 'after2' && S.posts.length >= 2);
      return Promise.resolve(yes ? { ok: true, status: 200, json: () => Promise.resolve({ confirmed: false }) } : { ok: false, status: 404, json: () => Promise.resolve({}) }); }
    return Promise.resolve({ status: 404, ok: false, json: () => Promise.resolve({}), text: () => Promise.resolve('') }); };
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  global.window = win; const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 300, feeMs: 300, composeTotalMs: 3000 });
  return { W, S, mem, txid: () => txid, burn: () => txP.then(() => W.send({ tag: 'pet:hatch', amount: 69, label: 'Crack One Open' }, ME)).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e })) };
}
function tracked(r) { try { return JSON.parse(r.mem['xcpets-v2-pending-mainnet'] || '[]'); } catch (e) { return []; } }

async function walletPart() {
  /* the 30 s broadcast limit is real time: shrink it for the 'hang' cases */
  const realST = global.setTimeout; global.setTimeout = (f, ms, ...a) => realST(f, ms >= 30000 ? 20 : ms >= 10000 ? 20 : ms, ...a);
  try {
    let r = rig(), x = await r.burn();
    chk('XCP Wallet: plain burn still goes through its own broadcast', x.s === 'ok' && r.S.posts.length === 0 && r.S.calls.includes('xcp_broadcastTransaction'), x.e && x.e.message);
    chk('tracker entry names its signer (from)', tracked(r).length === 1 && tracked(r)[0].from === ME, JSON.stringify(tracked(r)));

    r = rig({ wb: 'net' }); x = await r.burn();
    chk('XCP Wallet send failed on its network: the page sends the SAME approved tx', x.s === 'ok' && r.S.posts.length === 1 && r.S.posts[0] === r.S.signed, x.e && x.e.message);
    chk('... and it lands on the waiting list with its id', x.s === 'ok' && tracked(r).some(t => t.txid === x.v.txid && t.from === ME));

    r = rig({ wb: 'refuse' }); x = await r.burn();
    chk('XCP Wallet refused by the network: no page broadcast, error kept', x.s === 'err' && r.S.posts.length === 0 && /missingorspent/.test(x.e.message + (x.e.raw || '')), x.e && x.e.message);
    r = rig({ wb: 'cancel' }); x = await r.burn();
    chk('player cancelled in XCP Wallet: no page broadcast', x.s === 'err' && r.S.posts.length === 0 && x.e.code === 4001);
    r = rig({ wb: 'net', tamper: true }); x = await r.burn();
    chk('XCP Wallet returned a different tx: the page never sends it', x.s === 'err' && r.S.posts.length === 0, x.e && x.e.message);

    r = rig({ wb: 'net', posts: ['hang'], seen: 'always' }); x = await r.burn();
    chk('broadcast timed out but mempool.space has the tx: counted as sent (no second burn)', x.s === 'ok' && x.v.txid === r.txid() && r.S.posts.length === 1, x.e && x.e.message);
    r = rig({ wb: 'net', posts: ['neterr', 'ok'], seen: 'never' }); x = await r.burn();
    chk('no answer, not on mempool.space: the same signed tx is sent once more', x.s === 'ok' && r.S.posts.length === 2 && r.S.posts[0] === r.S.posts[1] && x.v.txid === r.txid(), x.e && x.e.message);
    r = rig({ wb: 'net', posts: ['hang', 'already'] }); x = await r.burn();
    chk('second send says "already in block chain": counted as sent', x.s === 'ok' && x.v.txid === r.txid(), x.e && x.e.message);
    r = rig({ wb: 'net', posts: ['refuse'] }); x = await r.burn();
    chk('a real refusal still stops with "Nothing was sent"', x.s === 'err' && /Nothing was sent/.test(x.e.message) && !x.e.maybeSent && r.S.posts.length === 1, x.e && x.e.message);
    r = rig({ wb: 'net', posts: ['hang', 'hang'], seen: 'never' }); x = await r.burn();
    chk('still unsettled: "may still have been sent" (the error card warns before any retry)', x.s === 'err' && x.e.maybeSent === r.txid() && /may still have been sent/.test(x.e.message), x.e && x.e.message);
    const tl = tracked(r);
    chk('... and that tx is on this wallet\'s waiting list as maybe (the check before signing counts it)', tl.length === 1 && tl[0].txid === r.txid() && tl[0].maybe === true && tl[0].from === ME && tl[0].tag === 'pet:hatch', JSON.stringify(tl));
    chk('... its coins are NOT marked spent (a retry on the same coin cannot become a second burn)', r.W._spent().length === 0, JSON.stringify(r.W._spent()));

    /* 4. a maybe line mempool.space never saw leaves after 30 min; a fresh one stays */
    const now = Date.now(); r.mem['xcpets-v2-pending-mainnet'] = JSON.stringify([{ txid: 'a'.repeat(64), tag: 'pet:hatch', at: now - 31 * 60e3, status: 'sent', maybe: true, goneAt: now - 60e3, from: ME },
      { txid: 'b'.repeat(64), tag: 'pet:hatch', at: now - 5 * 60e3, status: 'sent', maybe: true, goneAt: now - 60e3, from: ME }, { txid: 'c'.repeat(64), tag: 'pet:feed:1', at: now - 31 * 60e3, status: 'sent', goneAt: now - 60e3, from: ME }]);
    r.W.sweepPending(now);
    chk('sweep: an unseen maybe line goes after 30 min; a new one and a normal one stay', JSON.stringify(tracked(r).map(t => t.txid[0])) === '["b","c"]', JSON.stringify(tracked(r).map(t => t.txid[0])));
  } finally { global.setTimeout = realST; }
  /* 5. Jake's phone (Dec 3 2026): with no wallet in the page, prompts never name a wallet the device can't run */
  { const ph = rig({ nowallet: true, phone: true }).W, wy = ph.ways();
    chk('phone, no wallet: ways() says phone (Casa Tookan link), label() says "wallet", not "XCP Wallet"', !wy.here && wy.phone && /^casatookan:\/\/browse\/https%3A/.test(wy.casa) && ph.label() === 'wallet', JSON.stringify(wy));
    const x = await rig({ nowallet: true, phone: true }).burn();
    chk('phone, no wallet: the burn stops with the phone advice (Casa Tookan + plan on a computer)', x.s === 'err' && x.e.notFound && /Casa Tookan/.test(x.e.message) && /computer/.test(x.e.message) && /casatookan:/.test(x.e.html), x.e && x.e.message);
    const dk = rig({ nowallet: true }).W, wd = dk.ways();
    chk('computer, no wallet: not phone; the error still names XCP Wallet (not rewritten to "wallet")', !wd.here && !wd.phone && /Use the XCP Wallet Chrome/.test(dk.errText(new Error('No wallet found. Use the XCP Wallet Chrome extension'))), JSON.stringify(wd));
    const nf = await rig({ nowallet: true }).burn(), np = await rig({ nowallet: true, phone: true }).burn();
    chk('no wallet (computer or phone): the game never recommends Wonder Wallet (Jake, Dec 3 2026)', [nf, np].every(r => r.s === 'err' && !/Wonder/i.test(r.e.message + (r.e.html || ''))), [nf, np].map(r => r.e && r.e.message).join(' | '));
    const xw = rig({}).W.ways(); chk('wallet in the page: ways().here, label XCP Wallet', xw.here && !xw.phone && xw.label === 'XCP Wallet', JSON.stringify(xw)); }
  chk('netFail: network trouble yes, refusals / cancels no', WL._netFail({ code: -32603, message: 'Failed to fetch' }) && WL._netFail({ message: 'Request timed out' }) && !WL._netFail({ code: 4001, message: 'timeout' }) && !WL._netFail({ code: -32603, message: 'bad-txns-inputs-missingorspent' }) && !WL._netFail({ message: 'min relay fee not met' }) && !WL._netFail(null));
}

/* 2. the waiting list is per wallet (real js/v2-chain.js in a sandbox) */
function chainPart() {
  const store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem() {}, removeItem() {} };
  const tracker = [{ txid: 'a', tag: 'pet:loot', status: 'sent', from: ME }, { txid: 'b', tag: 'pet:loot', status: 'sent', from: OTHER }, { txid: 'c', tag: 'pet:feed:3', status: 'sent' }];
  const win = { V2Rules: { replay() { return { pets: [] }; } }, LiveEngine: { RealCore: {}, CFG: { isMainnet: true, asset: 'XCPETS', mempoolApi: 'https://mempool.space/api' } }, V2Wallet: { tracker: { list: () => tracker } }, addEventListener() {}, location: { search: '' } };
  const ctx = { window: win, document: { getElementById() { return null; }, currentScript: null, hidden: true, addEventListener() {}, querySelector() { return null; }, createElement() { return {}; }, scripts: [] },
    location: { search: '' }, localStorage: ls, sessionStorage: ls, setInterval() { return 0; }, setTimeout() { return 0; }, clearTimeout() {}, URLSearchParams, console };
  win.window = win; win.localStorage = ls; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8'), ctx, { filename: 'js/v2-chain.js' });
  const M = win.V2Mock; M.state().rows = []; M.state().mempool = [];
  const mine = M.myPending(ME).map(e => e.tx).join(','), other = M.myPending(OTHER).map(e => e.tx).join(',');
  chk('myPending: my entries + old unnamed ones, never another wallet\'s (' + mine + ')', mine === 'a,c');
  chk('myPending for the other wallet: its own entry, not mine (' + other + ')', other === 'b,c');
  const v2 = fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8');
  chk('v2.js: the fight list, breed list and waiting list read only this wallet\'s tracker entries', /if \(t\.from && t\.from !== ME\) return; addU/.test(v2) && /src: t\.from \|\| ME/.test(v2) && /\(!t\.from \|\| t\.from === ME\) && !S\.rows\.some/.test(v2));
}

/* 3. phone links (real js/handoff.js in a sandbox) */
function linkPart() {
  const ls = { getItem: () => null, setItem() {}, removeItem() {} };
  const d = { readyState: 'complete', addEventListener() {}, getElementById: () => null, documentElement: { classList: { add() {} } }, body: null };
  const win = { document: d, location: { hash: '', pathname: '/play.html', search: '' }, localStorage: ls, history: { replaceState() {} }, addEventListener() {}, matchMedia: () => ({ matches: false }) };
  win.self = win; const ctx = vm.createContext(win); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/handoff.js'), 'utf8'), ctx, { filename: 'js/handoff.js' });
  const H = win.XcpHandoff, plain = H._warnText([{ tag: 'pet:hatch', amount: 69 }]), hd = H._warnText([{ tag: 'pet:hd:5:1', amount: 1 }, { tag: 'pet:hd:9:1', amount: 1 }]);
  chk('link warning: says the burns came from a link and to sign only your own', /came from a link/.test(plain) && /Anyone can make a link/.test(plain) && !/permanent/.test(plain));
  chk('link warning: names permanent discards', /2 permanent discards/.test(hd));
  const src = fs.readFileSync(path.join(ROOT, 'js/handoff.js'), 'utf8');
  chk('the bar no longer claims "From your phone"', !/<b>From your phone:<\/b>/.test(src) && /Burns from a link/.test(src));
}

(async () => { await walletPart(); chainPart(); linkPart(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
