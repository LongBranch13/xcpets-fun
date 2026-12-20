#!/usr/bin/env node
/* Wallet extras (Dec 6 2026, wallet audit; Jake chose "Build all"). Nothing is signed for real and nothing is sent: every wallet and every
 * network request is a stub.
 *  1 tab lock: while one tab has a wallet window open, a second tab's burn stops before composing ("Another XCPETS tab is signing")
 *  5 speed up a stuck burn: the same burn is built again from the stuck transaction's own coins (inputs_set) at a higher rate, the stuck copy
 *    leaves "my burns still on their way" and the waiting amount, and it is refused when a later burn spends its change, when it confirmed,
 *    or when it is younger than 20 minutes
 *  3 one Wallet button: the header chip shows Reconnect / Unlock when the remembered wallet is not connected (js/v2-header.js need())
 *  4 Pair my phone: the pairing link holds only the public address and opens the plan sheet on a phone
 *   node tools/wallet-extras-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js'), make = require('../js/v2-wallet.js');
const ROOT = path.resolve(__dirname, '..');
const ME = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q'; /* test wallet */
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
function fakeSign(raw) { const t = WL._parseTx(raw);
  return t.ver + t.ins.length.toString(16).padStart(2, '0') + t.ins.map(i => i.prev + '03515151' + i.seq).join('') + t.outs.length.toString(16).padStart(2, '0') + t.outs.join('') + t.lock; }
const STUCK = 'ab'.repeat(32), PREV = 'ee'.repeat(32);

/* o.mem: shared localStorage object (two rigs = two tabs); o.hold: the wallet window stays open until released; o.tx / o.outspends: mempool.space */
function rig(o) { o = o || {}; const S = { calls: [], urls: [] }, mem = o.mem || {};
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  let release = null; S.release = () => release && release();
  const xc = { on() {}, request(a) { S.calls.push(a.method);
    if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: [ME] });
    if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
    if (a.method === 'xcp_signTransaction') { const out = { hex: fakeSign(a.params[0].hex) }; if (o.hold) return new Promise(r => { release = () => r(out); }); return Promise.resolve(out); }
    if (a.method === 'xcp_broadcastTransaction') return Promise.resolve({ txid: 'cd'.repeat(32) });
    return Promise.reject(new Error('refused ' + a.method)); } };
  const win = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, Event: function () {}, setTimeout, clearTimeout, setInterval, clearInterval, confirm: () => (S.asked = (S.asked || 0) + 1, o.no ? false : true),
    location: { search: '', reload() {}, href: 'https://xcpets.fun/play.html' }, xcpwallet: xc };
  const json = (j, st) => Promise.resolve({ status: st || 200, ok: (st || 200) < 300, json: () => Promise.resolve(j) });
  const fetch = u => { S.urls.push(u);
    if (/fees\//.test(u)) return json({ fastestFee: 20, halfHourFee: 8, hourFee: 5, economyFee: 3, minimumFee: 1 });
    if (/compose\/destroy/.test(u)) { S.composed = (S.composed || 0) + 1; S.composeUrl = u; const q = new URL(u).searchParams;
      return json({ result: TXF.result('destroy', ME, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) }) }); }
    if (/\/compose\/cancel/.test(u)) { S.dex = (S.dex || []).concat(u); return json({ error: 'No UTXOs found' }); }
    if (/\/address\/[^/]+\/utxo$/.test(u)) return json(o.utxo || []);
    if (/\/api\/tx\/[0-9a-f]{64}\/outspends$/.test(u)) return json(o.outspends || [{ spent: false }, { spent: false }]);
    if (/\/api\/tx\/[0-9a-f]{64}\/status$/.test(u)) return json({ confirmed: false });
    if (/\/api\/tx\/[0-9a-f]{64}$/.test(u)) return o.tx === 404 ? json({}, 404) : json(o.tx || { txid: STUCK, weight: 600, fee: 300, status: { confirmed: false }, vin: [{ txid: PREV, vout: 1, prevout: { value: 50000, scriptpubkey: '0014' + '11'.repeat(20) } }] });
    return json({}, 404); };
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  global.window = win; const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 300, feeMs: 300, composeTotalMs: 3000 });
  return { W, S, mem, win, burn: (amount, tag) => W.send({ tag: tag || 'pet:hatch', amount: amount || 69, label: 'Crack One Open' }, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e })) };
}
const tick = ms => new Promise(r => setTimeout(r, ms || 20));

(async () => {
  /* 1 tab lock (the localStorage lease: browsers without navigator.locks) */
  { const mem = {}, A = rig({ mem, hold: true }), B = rig({ mem });
    const pa = A.burn(69, 'pet:hatch'); for (let i = 0; i < 50 && !A.S.calls.includes('xcp_signTransaction'); i++) await tick();
    chk('1 tab A has its wallet window open', A.S.calls.includes('xcp_signTransaction'));
    const xb = await B.burn(70, 'pet:feed:1');
    chk('1 tab B is stopped while tab A signs: nothing composed, no wallet window', xb.s === 'err' && xb.e.tabBusy && !B.S.composed && !B.S.calls.includes('xcp_signTransaction'), xb.e && xb.e.message);
    chk('1 ... and told what to do ("Another XCPETS tab ... Nothing was sent")', xb.e && /Another XCPETS tab/.test(xb.e.message) && /Nothing was sent/.test(xb.e.message));
    A.S.release(); const xa = await pa;
    chk('1 tab A finishes normally', xa.s === 'ok', xa.e && xa.e.message);
    const xb2 = await B.burn(70, 'pet:feed:1');
    chk('1 once tab A is done, tab B can burn', xb2.s === 'ok', xb2.e && xb2.e.message);
    /* a tab that died mid-sign (no heartbeat for 15 s) does not block for good */
    const C = rig({ mem: { 'xcpets-sign-tab': JSON.stringify({ tab: 'dead', beat: Date.now() - 20000 }) } }), xc = await C.burn();
    chk('1 a stale lock from a closed tab is taken over', xc.s === 'ok', xc.e && xc.e.message); }
  /* 1 a tab whose wallet window has waited past 10 minutes (still open, still beating) no longer blocks the others (same 10 min as the in-tab lock) */
  { const D = rig({ mem: { 'xcpets-sign-tab': JSON.stringify({ tab: 'hung', at: Date.now() - 11 * 60e3, beat: Date.now() }) } }), xd = await D.burn();
    chk('1 a tab stuck signing for 10+ minutes is taken over', xd.s === 'ok', xd.e && xd.e.message);
    const E = rig({ mem: { 'xcpets-sign-tab': JSON.stringify({ tab: 'busy', at: Date.now() - 60e3, beat: Date.now() }) } }), xe = await E.burn();
    chk('1 ... but one that started a minute ago still blocks', xe.s === 'err' && xe.e.tabBusy, xe.e && xe.e.message); }
  /* 1 navigator.locks: a lock held 10+ minutes by another tab is stolen; a fresh one is respected */
  { const r = rig({ mem: { 'xcpets-sign-tab': JSON.stringify({ tab: 'hung', at: Date.now() - 11 * 60e3, beat: Date.now() }) } }); const opts = [];
    r.win.navigator = { locks: { request: (n, opt, fn) => { opts.push(opt); return Promise.resolve(fn(opt.steal ? { name: n } : null)); } } }; const x = await r.burn();
    chk('1 navigator.locks: a lock another tab has held 10+ minutes is stolen', x.s === 'ok' && opts.some(o => o.steal), x.e && x.e.message); }
  /* 1 tab lock with navigator.locks (Chrome): ifAvailable, no lock -> refused */
  { const r = rig(); r.win.navigator = { locks: { request: (n, opt, fn) => Promise.resolve(fn(null)) } }; const x = await r.burn();
    chk('1 navigator.locks says another tab holds the lock: refused before composing', x.s === 'err' && x.e.tabBusy && !r.S.composed, x.e && x.e.message); }

  /* 2 the DEX no-coin retry never offers a coin that may hold an inscription */
  { const OWN = '12'.repeat(32), INS = '34'.repeat(32), BIG = '56'.repeat(32), DUST = '78'.repeat(32);
    const r = rig({ utxo: [{ txid: INS, vout: 0, value: 546 }, { txid: '9a'.repeat(32), vout: 0, value: 10000 }, { txid: BIG, vout: 2, value: 250000 }, { txid: OWN, vout: 1, value: 4000 }, { txid: DUST, vout: 0, value: 330 }],
      mem: { 'xcpets-v2-pending-mainnet': JSON.stringify([{ txid: OWN, tag: 'pet:feed:1', amount: 1, at: Date.now(), status: 'sent', from: ME }]) } });
    await r.W.sendDex({ kind: 'cancel', offer_hash: 'ff'.repeat(32) }, ME).catch(() => null);
    const retry = (r.S.dex || []).map(u => new URL(u).searchParams.get('inputs_set')).filter(Boolean)[0] || '';
    chk('2 the retry offers big coins and this browser\'s own change only (no 546 / 10,000 sat coins that may hold inscriptions)', retry === [BIG + ':2', OWN + ':1'].join(',') , retry);
    const r2 = rig({ utxo: [{ txid: INS, vout: 0, value: 546 }, { txid: '9a'.repeat(32), vout: 0, value: 8000 }] }); let err = null;
    await r2.W.sendDex({ kind: 'cancel', offer_hash: 'ff'.repeat(32) }, ME).catch(e => { err = e; });
    chk('2 only small coins: stopped with a clear message, no second compose', err && /inscriptions/.test(err.message) && (r2.S.dex || []).length === 1, err && err.message); }

  /* 6 tie-stuck (Dec 20 2026): a token / order / gift sent right after a burn never reuses a coin that burn spent (Fekap's step-1 token was
   *   replaced in the mempool by the next send), and the no-coin retry never offers one either */
  { const r = rig(); const b = await r.burn(69, 'pet:hatch'); const used = r.W._spent();
    chk('6 the burn noted the coins it spent', b.s === 'ok' && used.length > 0, b.e && b.e.message);
    await r.W.sendDex({ kind: 'cancel', offer_hash: 'ff'.repeat(32) }, ME).catch(() => null);
    const first = new URL((r.S.dex || [])[0] || 'https://x.test/').searchParams.get('exclude_utxos') || '';
    chk('6 the next DEX send is composed without those coins (exclude_utxos)', used.every(u => first.split(',').includes(u)), first);
    const [tx, vout] = used[0].split(':'); const r2 = rig({ utxo: [{ txid: tx, vout: +vout, value: 250000 }, { txid: '56'.repeat(32), vout: 2, value: 250000 }] });
    await r2.burn(69, 'pet:hatch'); const u2 = r2.W._spent();
    await r2.W.sendDex({ kind: 'cancel', offer_hash: 'ff'.repeat(32) }, ME).catch(() => null);
    const retry = (r2.S.dex || []).map(u => new URL(u).searchParams.get('inputs_set')).filter(Boolean)[0] || '';
    chk('6 the no-coin retry never offers a coin a waiting send already spent', retry && !u2.some(u => retry.split(',').includes(u)), retry + ' vs ' + u2.join(',')); }

  /* 5 speed up */
  const entry = (at, extra) => Object.assign({ txid: STUCK, tag: 'pet:feed:7', amount: 12.5, label: 'Feed Ziggy', at: at, status: 'mempool', from: ME }, extra || {});
  const TK = 'xcpets-v2-pending-mainnet';
  { const r = rig({ mem: { [TK]: JSON.stringify([entry(Date.now() - 5 * 60e3)]) } });
    chk('5 a burn waiting 5 minutes shows no Speed up yet', !r.W.bumpable(r.W.tracker.list()[0], ME));
    const x = await r.W.bump(STUCK, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('5 ... and bump() refuses it without asking or composing', x.s === 'err' && !r.S.asked && !r.S.composed); }
  { const r = rig({ mem: { [TK]: JSON.stringify([entry(Date.now() - 40 * 60e3)]) } });
    chk('5 a burn waiting 40 minutes can be sped up', r.W.bumpable(r.W.tracker.list()[0], ME));
    chk('5 another wallet\'s burn in this browser can not', !r.W.bumpable(r.W.tracker.list()[0], 'bc1qsomeoneelse0000000000000000000000000'));
    chk('5 a DEX order can not', !r.W.bumpable(Object.assign(entry(0), { kind: 'dex' }), ME));
    const x = await r.W.bump(STUCK, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('5 speed up: the player is asked first, then signs in their wallet', x.s === 'ok' && r.S.asked === 1 && r.S.calls.includes('xcp_signTransaction'), x.e && x.e.message);
    const q = r.S.composeUrl ? new URL(r.S.composeUrl).searchParams : new URLSearchParams();
    chk('5 the faster copy is the SAME burn (tag and amount)', q.get('tag') === 'pet:feed:7' && +q.get('quantity') === 12.5e8, r.S.composeUrl);
    chk('5 ... built from the stuck burn\'s own coin (inputs_set, with value + script so the node needs no lookup)', (q.get('inputs_set') || '') === PREV + ':1:50000:0014' + '11'.repeat(20) && q.get('allow_unconfirmed_inputs') === 'true', q.get('inputs_set'));
    chk('5 ... at a rate above the stuck one (2 sat/vB) and at least the hour rate (5)', +q.get('sat_per_vbyte') >= 5 && +q.get('sat_per_vbyte') > 2, q.get('sat_per_vbyte'));
    const l = r.W.tracker.list(), old = l.find(t => t.txid === STUCK);
    chk('5 the stuck copy is marked replaced (by the new txid)', old && old.status === 'replaced' && old.by === 'cd'.repeat(32));
    chk('5 ... and is left out of the waiting amount (only the new copy counts)', r.W._waitingAmt(ME) === 12.5, String(r.W._waitingAmt(ME)));
    chk('5 ... and stays on the replaced list for the pending-burn check', r.W.replacedSet()[STUCK] > 0); }
  { const r = rig({ mem: {} });
    /* one fee-bump path (Dec 7 2026): Speed up keeps to bumpFor's caps, and is not bumped a second time by bumpFor */
    chk('5 rate: above the stuck copy even when the hour rate is lower', r.W._bumpRate({ rate: 3, vsize: 150 }, 1) === 5);
    chk('5 rate: the hour rate when it is higher', r.W._bumpRate({ rate: 3, vsize: 150 }, 40) === 40);
    chk('5 rate: never past BUMP_MAX_SATS extra over the stuck copy', r.W._bumpRate({ rate: 3, vsize: 150 }, 900) <= 3 + r.W.BUMP_MAX_SATS / 150 + 0.1);
    chk('5 rate: never past the 500 sat/vB cap', r.W._bumpRate({ rate: 450, vsize: 150 }, 900) <= 500); }
  { const r = rig({ mem: { [TK]: JSON.stringify([entry(Date.now() - 40 * 60e3)]) } }); await r.W.bump(STUCK, ME).catch(() => null);
    chk('5 a speed-up is composed once (bumpFor does not rebuild it at another rate)', r.S.composed === 1, String(r.S.composed)); }
  { const r = rig({ no: true, mem: { [TK]: JSON.stringify([entry(Date.now() - 40 * 60e3)]) } }); const x = await r.W.bump(STUCK, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('5 "Cancel" on the speed-up question: nothing composed or signed, nothing marked', x.s === 'err' && x.e.cancelled && !r.S.composed && r.W.tracker.list()[0].status === 'mempool' && !Object.keys(r.W.replacedSet()).length); }
  { const r = rig({ outspends: [{ spent: true }, { spent: false }], mem: { [TK]: JSON.stringify([entry(Date.now() - 40 * 60e3)]) } }); const x = await r.W.bump(STUCK, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('5 a later burn spends its change: refused (replacing would drop that burn)', x.s === 'err' && /later burn/.test(x.e.message) && !r.S.composed && !r.S.asked, x.e && x.e.message); }
  { const r = rig({ tx: { txid: STUCK, weight: 600, fee: 300, status: { confirmed: true }, vin: [{ txid: PREV, vout: 1 }] }, mem: { [TK]: JSON.stringify([entry(Date.now() - 40 * 60e3)]) } });
    const x = await r.W.bump(STUCK, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('5 it confirmed meanwhile: nothing to do', x.s === 'err' && /confirmed/.test(x.e.message) && !r.S.composed); }
  { const r = rig({ tx: 404, mem: { [TK]: JSON.stringify([entry(Date.now() - 40 * 60e3)]) } }); const x = await r.W.bump(STUCK, ME).then(v => ({ s: 'ok', v }), e => ({ s: 'err', e }));
    chk('5 gone from the mempool: nothing signed', x.s === 'err' && /no longer waiting/.test(x.e.message) && !r.S.composed); }

  /* 5 the one pending list (js/v2-chain.js myPending) leaving a replaced copy out: tools/pending-one-list-test.js; lean pages: tools/lean-wallet-test.js */

  /* 3 one Wallet button: header chip states */
  { const H = fs.readFileSync(path.join(ROOT, 'js/v2-header.js'), 'utf8');
    function page(st, cur, remembered) { const els = {}, store = { 'xcpets-v2-me': ME }; if (remembered) store['xcpets-xcpwallet-address'] = ME;
      const mk = tag => ({ tagName: tag, children: [], classList: { add() {}, remove() {}, contains: () => false }, style: {}, setAttribute() {}, appendChild(c) { this.children.push(c); return c; }, insertBefore(c) { return c; }, querySelector: s => /^(\.hd-panel|summary)$/.test(s) ? mk('div') : null, querySelectorAll: () => [], addEventListener() {}, getBoundingClientRect: () => ({ height: 0, top: 0 }) });
      const nav = mk('nav'), hdr = Object.assign(mk('header'), { querySelector: s => s === 'nav' ? nav : null, parentNode: mk('div'), nextSibling: null });
      const d = { documentElement: mk('html'), readyState: 'complete', querySelector: s => s === 'header.nav' ? hdr : null, getElementById: id => els[id] || null, createElement: t => { const e = mk(t); Object.defineProperty(e, 'id', { set(v) { els[v] = e; }, get() { return ''; } }); return e; }, addEventListener() {}, head: mk('head') };
      const w = { document: d, location: { pathname: '/play.html', search: '' }, localStorage: { getItem: k => store[k] || null, setItem() {}, removeItem() {} }, setInterval() {}, setTimeout() {}, addEventListener() {}, MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
        V2Wallet: { status: () => st, current: () => cur } };
      w.window = w; w.localStorage = w.localStorage; w.console = console; w.Promise = Promise; w.JSON = JSON; w.Math = Math; w.Date = Date; w.Array = Array; w.Object = Object; w.String = String;
      vm.createContext(w); vm.runInContext(H, w, { filename: 'js/v2-header.js' }); return { w, chip: els.hdWallet }; }
    const ctxOk = (() => { try { return page('on', ME, true); } catch (e) { return { err: e }; } })();
    if (ctxOk.err || !ctxOk.chip) chk('3 header chip loads in the test page', false, ctxOk.err && ctxOk.err.message);
    else {
      chk('3 connected: 🟢 address', /^🟢 /.test(page('on', ME, true).chip.textContent));
      chk('3 wallet locked: 🔒 (tap = unlock), not a green "connected"', /^🔒 /.test(page('locked', ME, true).chip.textContent));
      chk('3 remembered but the wallet did not answer: ↻ (tap = reconnect)', /^↻ /.test(page('off', null, true).chip.textContent));
      chk('3 the quiet reconnect right after load still shows the address', /^🟢 /.test(page('checking', null, true).chip.textContent));
      chk('3 a viewed address this browser never connected keeps its old look', !/^(↻|🔒)/.test(page('off', null, false).chip.textContent));
      chk('3 other scripts\' Connect buttons go through the chip (XcpHeader.connect)', typeof page('on', ME, true).w.XcpHeader.connect === 'function');
    }
    const css = fs.readFileSync(path.join(ROOT, 'css/header.css'), 'utf8');
    chk('3 the old top-bar and Casa-bar Connect buttons are hidden where the chip is the one button', /html\.hd-one body #wconnect/.test(css) && /html\.hd-one body #ccBar #ccBtn/.test(css)); }

  /* 4 Pair my phone */
  { const src = fs.readFileSync(path.join(ROOT, 'js/handoff.js'), 'utf8');
    const store = {}, sheets = [];
    const el = () => ({ setAttribute() {}, addEventListener() {}, querySelector: () => ({ onclick: null, addEventListener() {}, value: '', focus() {} }), remove() {}, appendChild() {}, classList: { add() {} } });
    const d = { readyState: 'complete', documentElement: el(), body: { appendChild: o => sheets.push(o) }, head: { appendChild() {} }, getElementById: () => null, addEventListener() {},
      createElement: () => { const o = el(); Object.defineProperty(o, 'innerHTML', { set(v) { o.html = v; }, get() { return o.html; } }); return o; } };
    const loc = { hash: '#xpair=' + encodeURIComponent(ME), href: 'https://xcpets.fun/play.html#xpair=' + ME, search: '', pathname: '/play.html' };
    const w = { document: d, location: loc, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } }, history: { replaceState: (a, b, u) => { loc.hash = ''; loc.href = u; } },
      matchMedia: () => ({ matches: true }), addEventListener() {}, setTimeout: (f) => f(), URLSearchParams };
    const ctx = vm.createContext({ self: w, window: w, document: d, location: loc, localStorage: w.localStorage, setTimeout: w.setTimeout, URLSearchParams, console });
    try { vm.runInContext(src, ctx); } catch (e) { chk('4 handoff.js loads', false, e.message); }
    const H = w.XcpHandoff;
    chk('4 the pairing link holds only the public address', H && H._pairLink(ME) === 'https://xcpets.fun/play.html#xpair=' + ME);
    const last = sheets[sheets.length - 1];
    chk('4 a phone opening it gets the plan sheet with the address filled in (nothing starts until Start)', last && /Plan on this phone/.test(last.html) && last.html.indexOf(ME) > 0 && /filled in from your computer/.test(last.html) && !store['xcpets-handoff-me'], last && last.html && last.html.slice(0, 200));
    chk('4 the link is taken out of the address bar', loc.hash === '');
    chk('4 the plan sheet links the picture walkthrough', /How it works, in pictures/.test(last && last.html || ''));
    H.howSheet(); const how = sheets[sheets.length - 1].html;
    chk('4 the walkthrough has 4 picture steps', (how.match(/<svg /g) || []).length === 4 && /Pair my phone/.test(how) && /Sign all/.test(how)); }

  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
