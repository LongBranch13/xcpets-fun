#!/usr/bin/env node
/* Lean pages and the sign gate (Dec 4 2026, the Cemetery rebuild). A lean page (js/xcp-lean.js) holds no world and no V2Mock, so its only
 * trusted judge is the game server's POST /xp/v1/check. This test runs the real js/v2-wallet.js with the real js/xcp-lean.js and a fake
 * server + fake wallet (the wallet never signs) and checks:
 *   1. a burn the server approves at the newest block reaches the wallet window (and only then)
 *   2. no server answer, a server refusal, or a server check 2+ blocks behind the chain: refused, nothing composed or signed
 *   3. the server's answer must be for this exact burn
 *   4. "my burns still on their way" = the server's mempool rows for me + this browser's sent burns from the last 2 minutes (the same two
 *      sources as V2Mock.myPending), sent with the check
 *   5. a full page (V2Mock present) never uses the lean judge */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js');
const make = require(path.join(__dirname, '../js/v2-wallet.js'));
const ME = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', TIP = 978770;
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' — ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); } };
const J = (o, st) => Promise.resolve({ ok: (st || 200) < 300, status: st || 200, json: () => Promise.resolve(o) });
const FEES = { fastestFee: 6, halfHourFee: 4, hourFee: 3, economyFee: 2, minimumFee: 1 };
function rig(o) {
  o = o || {}; const urls = [], posts = [], mem = { 'xcpets-v2-me': ME, 'xcpets-sync': 'https://node.test' }, signs = [];
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const fetch = (u, init) => { u = String(u); urls.push(u);
    if (/fees\/precise/.test(u)) return J(FEES);
    if (/fees\/recommended/.test(u)) return J(FEES);
    if (/\/xp\/v1\/check$/.test(u)) { const b = JSON.parse(init.body); posts.push(b); return J(o.check ? o.check(b) : { ok: true, tip: TIP, rsig: 'r', plans: b.plans.map(p => ({ tag: p.tag })), skip: [] }); }
    if (/\/xp\/v1\/place\/cem/.test(u)) return J(Object.assign({ ok: true, tip: TIP, mempool: o.mempool || [] }, o.place || {}));
    if (/compose\/destroy/.test(u)) { const q = new URL(u).searchParams; const r = TXF.result('destroy', ME, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) });
      r.signed_tx_estimated_size = { vsize: 154, adjusted_vsize: 154 }; return J({ result: r }); }
    return J({}, 404); };
  const win = { document: { getElementById() { return null; }, createElement: () => ({ setAttribute() {}, textContent: '' }), hidden: false, readyState: 'complete', addEventListener() {} },
    xcpwallet: { on() {}, request(a) { if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: [ME] }); if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
      if (a.method === 'xcp_signTransaction' || a.method === 'xcp_signPsbt') { signs.push(a); const e = new Error('User rejected (test wallet never signs)'); e.code = 4001; return Promise.reject(e); }
      return Promise.reject(new Error('refused ' + a.method)); } },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, CustomEvent: function CustomEvent() {}, setTimeout, clearTimeout, setInterval: () => 0, sessionStorage: storage, localStorage: storage,
    location: { href: 'https://xcpets.fun/cemetery.html', search: '', hostname: 'xcpets.fun', pathname: '/cemetery.html' }, fetch, URLSearchParams, AbortController, console };
  win.window = win; win.self = win;
  if (o.full) win.V2Mock = { prod: true, state: () => ({ prod: true, tip: TIP, chainTip: TIP, verified: true, rows: [], mempool: [] }), updating: () => false, myPending: () => [], whenFresh: () => Promise.resolve({ ok: true, same: true }), world: () => ({ byId: {}, tip: TIP }) };
  ['V2Mock', 'V2Rules', 'V2Split'].forEach(k => { global[k] = win[k]; });
  global.window = win;
  vm.createContext(win); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/xcp-lean.js'), 'utf8'), win, { filename: 'js/xcp-lean.js' });
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 500, feeMs: 150, composeTotalMs: 3000, freshMs: 300, checkMs: 2000 });
  win.V2Wallet = W;
  return { W, L: win.XcpLean, urls, posts, signs, mem, win };
}
const composed = r => r.urls.some(u => /compose\/destroy/.test(u));
const PLAN = { tag: 'pet:sr:6LB0:U3R2', amount: 76.875, label: 'seance #218464' };
(async () => {
  /* 1. approved at the tip -> the wallet window */
  let r = rig(); await r.L.place('cem', { view: 'grave', id: 218464 });
  chk('lean state: the block comes from the server pack', r.L.walletState().tip === TIP && r.L.walletState().view === true);
  let x = await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('an approved burn asks the server check first', r.posts.length === 1 && r.posts[0].plans[0].tag === PLAN.tag && r.posts[0].me === ME, r.posts);
  chk('...then composes and opens the wallet (the test wallet refuses to sign)', composed(r) && r.signs.length === 1, x && x.message);
  /* 2a. server off / not ready */
  r = rig({ check: () => ({ ok: false, error: 'not ready' }) }); await r.L.place('cem', {});
  x = await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('server check not ready: refused, nothing composed or signed', x instanceof Error && !composed(r) && !r.signs.length && /Nothing was signed/.test(x.message), x && x.message);
  /* 2b. the rules refuse */
  r = rig({ check: () => ({ ok: true, tip: TIP, rsig: 'r', plans: [], skip: ['a Mythic grave needs 1 Legendary+ offering'] }) }); await r.L.place('cem', {});
  x = await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('the rules refuse (Evan\'s Mythic grave class): refused with the reason, nothing signed', x instanceof Error && /Legendary/.test(x.message) && !composed(r) && !r.signs.length, x && x.message);
  /* 2c. the server's check world is 2 blocks behind the chain the page heard of */
  r = rig({ check: b => ({ ok: true, tip: TIP - 2, rsig: 'r', plans: b.plans.map(p => ({ tag: p.tag })), skip: [] }) }); await r.L.place('cem', {}); r.L._noteTip(0, TIP);
  x = await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('a check 2 blocks behind the chain: refused by the sign gate (behind), nothing signed', x instanceof Error && x.gate === 'behind' && !r.signs.length, x && (x.gate + ' ' + x.message));
  /* 2d. no block known at all (page never heard from the server) */
  r = rig(); x = await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('no block known yet: refused (block), nothing signed', x instanceof Error && !r.signs.length, x && x.message);
  /* 3. an answer for another burn */
  r = rig({ check: () => ({ ok: true, tip: TIP, rsig: 'r', plans: [{ tag: 'pet:sr:6LB0:L40' }], skip: [] }) }); await r.L.place('cem', {});
  x = await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('a server answer for a different burn is not trusted', x instanceof Error && !composed(r) && !r.signs.length, x && x.message);
  /* 4. pending */
  r = rig({ mempool: [{ tx: 'aa', tag: 'pet:zr:4OCF:U1' }] }); await r.L.place('cem', {});
  const now = Date.now();
  r.W.tracker.add({ txid: 'aa', tag: 'pet:zr:4OCF:U1', amount: 8, label: '', at: now, status: 'sent' }); /* the same burn: once */
  r.W.tracker.add({ txid: 'bb', tag: 'pet:rr:4OCF:L2', amount: 17, label: '', at: now - 30000, status: 'sent' }); /* sent 30 s ago, not in the server's mempool yet */
  r.W.tracker.add({ txid: 'cc', tag: 'pet:feed:12', amount: 1, label: '', at: now - 3600e3, status: 'sent' }); /* an hour old, gone from the mempool: confirmed */
  const P = r.L.pending().map(e => e.tx).sort().join(',');
  chk('pending = server mempool rows + fresh sent burns, once each, no long-confirmed burns', P === 'aa,bb', P);
  await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('the check is asked with that pending list', r.posts[0] && JSON.stringify(r.posts[0].pending.slice().sort()) === JSON.stringify(['pet:rr:4OCF:L2', 'pet:zr:4OCF:U1']), r.posts[0] && r.posts[0].pending);
  /* 5. a full page keeps its own judge */
  r = rig({ full: true }); await r.L.place('cem', {});
  await r.W.send(PLAN, ME).then(v => v, e => e);
  chk('a full page (V2Mock) never asks the lean judge', r.posts.length === 0);
  /* 6. which server judges (Dec 4 2026): saved data never moves a live page for good, and a link can never point it at a stranger's server */
  function baseFor(host, search, local, session) {
    const st = m => ({ getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } });
    const w = { location: { hostname: host, search: search || '' }, localStorage: st(local || {}), sessionStorage: st(session || {}), URLSearchParams, console }; w.window = w;
    vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/xcp-lean.js'), 'utf8'), w); return w.XcpLean.base(); }
  chk('live site: the game server by default', baseFor('xcpets.fun') === 'https://node.xcpets.fun');
  chk('live site: a saved override (old site data) is ignored', baseFor('xcpets.fun', '', { 'xcpets-sync': 'https://node.xcpets.fun.old.example' }) === 'https://node.xcpets.fun' && baseFor('xcpets.fun', '', { 'xcpets-sync': 'https://other.xcpets.fun' }) === 'https://node.xcpets.fun');
  chk('live site: ?sync= to a stranger\'s server is refused', baseFor('xcpets.fun', '?sync=https://evil.test') === 'https://node.xcpets.fun' && baseFor('xcpets.fun', '?sync=https://xcpets.fun.evil.test') === 'https://node.xcpets.fun');
  chk('live site: ?sync= to another game server works for this tab', baseFor('xcpets.fun', '?sync=https://node2.xcpets.fun') === 'https://node2.xcpets.fun' && baseFor('xcpets.fun', '', {}, { 'xcpets-sync': 'https://node2.xcpets.fun' }) === 'https://node2.xcpets.fun');
  chk('a test rig (not the live site) reads the saved server', baseFor('127.0.0.1', '', { 'xcpets-sync': 'http://127.0.0.1:8125' }) === 'http://127.0.0.1:8125');
  /* 7. a server reloading its check world (Dec 6 2026 live probe: 'not ready' for minutes): asked again patiently, the page told why */
  async function placeWith(answers) {
    const st = { getItem: () => null, setItem() {}, removeItem() {} }; let n = 0; const waits = [];
    const w = { location: { hostname: 'xcpets.fun', search: '' }, localStorage: st, sessionStorage: st, URLSearchParams, AbortController, console,
      setTimeout: (f, ms) => { waits.push(ms); return setTimeout(f, 0); }, clearTimeout,
      fetch: () => { const a = answers[Math.min(n++, answers.length - 1)]; return Promise.resolve({ ok: true, json: () => Promise.resolve(a) }); } };
    w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/xcp-lean.js'), 'utf8'), w);
    const told = []; const j = await w.XcpLean.place('cem', { view: 'home' }, (k, secs, err) => told.push([k, secs, err])); return { j, asks: n, told }; }
  const NR = { ok: false, error: 'not ready' }, OK = { ok: true, tip: TIP };
  let pr = await placeWith([NR, NR, NR, NR, NR, OK]);
  chk('not ready 5 times, then ready: the page gets the answer (6 asks, told 5 times)', pr.j.ok && pr.asks === 6 && pr.told.length === 5 && pr.told[0][2] === 'not ready', pr);
  pr = await placeWith([NR]);
  chk('never ready: gives up after about 2 minutes of asking (11 asks), with the plain error', !pr.j.ok && pr.j.error === 'not ready' && pr.asks === 11, pr.asks);
  pr = await placeWith([{ ok: false, error: 'boom' }]);
  chk('any other server error is not asked again', !pr.j.ok && pr.asks === 1);
  /* static: the lean page loads the wallet, never signs itself */
  const page = fs.readFileSync(path.join(__dirname, '../js/cem-lean.js'), 'utf8');
  chk('cem-lean.js sends burns only through XcpLean.burn (V2Wallet.send + sign gate)', /L\.burn\(/.test(page) && !/signAndBroadcast|xcp_sign|compose\//.test(page));
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
