#!/usr/bin/env node
/* sign-gate: ONE last check before the wallet window, for every burn and order on every page (js/v2-wallet.js signGate / gateCheck /
 * pageJudge). Dec 3 2026, Jake: "We cannot have these issues anymore. Please find a way to fix all future bugs that haven't happened."
 * The three bugs players hit that day are replayed here against the gate, so the same KIND of bug is refused even on a screen nobody
 * has written yet:
 *   1. fees: the picker chose 0.2 sat/vB while Bitcoin needed 2-6; burns sat for hours ('fee-low', 'fee-custom')
 *   2. prices at block 0 while loading (the Ark at 500,000, the Nov 23 Shock Box) ('block', 'judge', 'behind': a burn must be approved by a
 *      trusted check at the current block; on full pages the gate runs the real rules itself, for every caller)
 *   3. any burn that sends without the rules check (shop, quests, looks, deeds used to skip it on full pages) ('rules')
 * Plus static guards: nothing signs outside v2-wallet.js, and both signing paths pass the gate.
 * Fake fetch + a wallet that rejects every sign: nothing is signed or sent. */
'use strict';
const fs = require('fs'), path = require('path'), BC = require('../rjs/burn-core.js'), WL = require('../rjs/wallet.js'), TXF = require('./lib/txfake.js');
const make = require(path.join(__dirname, '../js/v2-wallet.js'));
const ME = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', TIP = 978650;
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' — ' + (typeof x === 'string' ? x : JSON.stringify(x)) : '')); } };
const J = (o, st) => Promise.resolve({ status: st || 200, json: () => Promise.resolve(o) });
const BUSY = { fastestFee: 6, halfHourFee: 4, hourFee: 3, economyFee: 0.2, minimumFee: 0.1 }; /* Dec 3 2026 morning */
function rig(o) { o = o || {}; const urls = [], mem = o.mem || {}, signs = []; const fees = o.fees || Object.assign({}, BUSY);
  const storage = { getItem: k => mem[k] == null ? null : mem[k], setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const win = { document: { getElementById() { return null; }, createElement: () => ({ setAttribute() {}, textContent: '' }) }, xcpwallet: { on() {}, request(a) {
    if (a.method === 'xcp_requestAccounts') return Promise.resolve({ accounts: [ME] }); if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
    if (a.method === 'xcp_signTransaction' || a.method === 'xcp_signPsbt') { signs.push(a); const e = new Error('User rejected (test wallet never signs)'); e.code = 4001; return Promise.reject(e); }
    return Promise.reject(new Error('test wallet: refused ' + a.method)); } }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, CustomEvent: function CustomEvent() {}, setTimeout, clearTimeout, sessionStorage: storage, location: { href: 'https://xcpets.fun/play.html', search: '', pathname: '/play.html', protocol: 'https:' } };
  if (o.page) win.document.querySelectorAll = () => [{ getAttribute: () => 'js/v2-wallet.js?v=' + o.page.own }];
  const fetch = (u) => { urls.push(String(u));
    if (/^\/play\.html\?fresh=/.test(u)) { if (!o.page || o.page.live === 'fail') return Promise.reject(new Error('offline')); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<script src="js/v2-wallet.js?v=' + o.page.live + '"></script>') }); }
    if (/fees\/precise/.test(u)) return J(fees);
    if (/fees\/recommended/.test(u)) return J({ fastestFee: 6, halfHourFee: 4, hourFee: 3, economyFee: 1, minimumFee: 1 });
    if (/compose\/destroy/.test(u)) { const q = new URL(u).searchParams; const r = TXF.result('destroy', ME, { asset: 'XCPETS', quantity: +q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', +q.get('quantity'), q.get('tag')) });
      r.signed_tx_estimated_size = { vsize: 154, adjusted_vsize: 154 }; return J({ result: r }); }
    return J({}, 404); };
  const CFG = { network: 'mainnet', asset: 'XCPETS', mempoolApi: 'https://mempool.space/api', compose: 'https://a.test/v2', composeList: ['https://a.test/v2'], read: [] };
  const S = Object.assign({ prod: true, tip: TIP, chainTip: TIP, verified: true, rows: [], mempool: [] }, o.state || {});
  win.V2Mock = { prod: true, state: () => S, updating: () => false, myPending: () => [], whenFresh: () => Promise.resolve({ ok: true, same: true }), world: () => o.world || { byId: {}, tip: S.tip } };
  if (o.rules) win.V2Rules = o.rules; if (o.split) win.V2Split = o.split;
  ['V2Mock', 'V2Rules', 'V2Split'].forEach(k => { global[k] = win[k]; }); /* the wallet reads some of these as bare globals, like a page */
  global.window = win; const W = make({ Wallet: WL, BurnCore: BC, CFG, win, fetch, storage, backoffMs: 5, composeMs: 500, feeMs: 150, composeTotalMs: 3000, freshMs: 300, checkMs: 2000 });
  return { W, urls, mem, signs, S, win };
}
const composed = r => r.urls.some(u => /compose\/destroy/.test(u));
(async () => {
  /* ---------- the pure gate ---------- */
  let G = rig().W.signGate;
  const ok = { prod: true, kind: 'burn', tip: TIP, chainTip: TIP, judge: { tip: TIP, by: 'server' }, rate: 3, tier: 'economy', raw: BUSY };
  const at = (x) => Object.assign({}, ok, x), code = (x) => { const n = G(at(x)); return n ? n.code : null; };
  chk('a normal burn at the tip with the hour rate goes', code({}) === null);
  chk('practice pages (not prod) are never gated', G({ prod: false, tip: 0 }) === null);
  /* bug 2: prices at block 0 while loading */
  chk('Ark/Shock Box class: the page still at block 0 (loading) is refused', code({ tip: 0 }) === 'block');
  chk('a page tip below any real block (a placeholder) is refused', code({ tip: 12 }) === 'block');
  chk('no trusted check for this burn is refused', code({ judge: null }) === 'judge');
  chk('a check that ran at block 0 is refused even when the page tip is fine', code({ judge: { tip: 0, by: 'device' } }) === 'judge');
  chk('a check 1 block behind (a block landed while composing) still goes', code({ judge: { tip: TIP - 1, by: 'device' } }) === null);
  chk('a check 2+ blocks behind Bitcoin is refused (prices may have moved)', code({ judge: { tip: TIP - 2, by: 'device' } }) === 'behind' && code({ judge: { tip: TIP - 6, by: 'page' }, tip: TIP - 6 }) === 'behind');
  chk('the refusal names both blocks', /978,644/.test(G(at({ judge: { tip: TIP - 6, by: 'page' } })).text) && /978,650/.test(G(at({ judge: { tip: TIP - 6, by: 'page' } })).text));
  chk('an order (dex) needs a known block but no burn check', code({ kind: 'dex', judge: null }) === null && code({ kind: 'dex', judge: null, tip: 0 }) === 'block');
  /* bug 1: fees */
  const oldPick = f => Math.max(0.1, Math.min(f.economyFee, f.hourFee)); /* the pre-PR-482 default: min(economy, hour) */
  chk('stuck-burns class: the old default (0.2 sat/vB while the hour rate was 3) is refused', code({ rate: oldPick(BUSY) }) === 'fee-low', code({ rate: oldPick(BUSY) }));
  chk('a little under the hour rate (mempool moved during a batch) still goes', code({ rate: 2.5 }) === null);
  /* Dec 3 2026 replay audit (truth check B2): fees unreadable used to skip the whole fee check */
  chk('fees unreadable, nothing remembered: a saved 0.1 sat/vB Custom fee is refused', code({ rate: 0.1, tier: 'custom', raw: { unread: true, none: true } }) === 'fee-unread');
  chk('fees unreadable, nothing remembered: the 2 sat/vB fallback still goes', code({ rate: 2, raw: { unread: true, none: true } }) === null);
  chk('fees unreadable: the last market seen still stops a far-too-low Custom fee', code({ rate: 0.2, tier: 'custom', raw: Object.assign({ unread: true }, BUSY) }) === 'fee-custom');
  chk('red team: a fee answer with no hourFee no longer skips the check (0.2 sat/vB refused)', code({ rate: 0.2, raw: { fastestFee: 6, halfHourFee: 4, economyFee: 3 } }) === 'fee-low');
  chk('red team: a fee answer with no usable rate counts as unread', code({ rate: 0.2, raw: { fastestFee: 'x' } }) === 'fee-unread' && code({ rate: 2, raw: {} }) === null);
  chk('a quiet mempool (hour 0.12) lets 0.12 go', code({ rate: 0.12, raw: { fastestFee: 1, halfHourFee: 0.5, hourFee: 0.12, economyFee: 0.1, minimumFee: 0.1 } }) === null);
  chk('below the network minimum is refused', code({ rate: 0.1, raw: { fastestFee: 3, halfHourFee: 2, hourFee: 0.1, economyFee: 0.1, minimumFee: 1 } }) === 'fee-low');
  chk('a saved Custom fee far below the hour rate is stopped with a way out', code({ tier: 'custom', rate: 0.2 }) === 'fee-custom' && /Economy/.test(G(at({ tier: 'custom', rate: 0.2 })).text));
  chk('a Custom fee a bit under the hour rate is the player\'s choice', code({ tier: 'custom', rate: 1.5 }) === null);
  chk('an automatic fee far above the fastest rate is refused', code({ rate: 40 }) === 'fee-high' && code({ tier: 'fast', rate: 6 }) === null);
  chk('a high Custom fee is the player\'s choice', code({ tier: 'custom', rate: 40 }) === null);
  chk('no fee at all is refused', code({ rate: 0 }) === 'fee' && code({ rate: NaN }) === 'fee');
  chk('mempool.space down: the market checks are skipped, nothing else changes', code({ raw: null, rate: 2 }) === null && code({ raw: null, tip: 0 }) === 'block');

  /* ---------- the gate in the real send path ---------- */
  /* stale tab (Dec 3 2026 evening): the fee fix was live at 17:26 UTC, yet tabs opened in the morning kept sending 0.2 sat/vB burns */
  const cur = { ok: true, plans: [{}], skip: [], server: TIP };
  let rs = rig({ page: { own: 'aaa111', live: 'bbb222' }, state: { view: true }, split: { checkPlans: () => Promise.resolve(cur), checkNote: () => '' } });
  let xs = await rs.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('a tab running old signing code (the live page has a newer v2-wallet.js) -> "reload", wallet never asked', xs && xs.gate === 'reload' && xs.reload === true && xs.retry === false && !rs.signs.length && /Reload the page/.test(xs.message), xs && (xs.gate || xs.message));
  rs = rig({ page: { own: 'aaa111', live: 'aaa111' }, state: { view: true }, split: { checkPlans: () => Promise.resolve(cur), checkNote: () => '' } });
  xs = await rs.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('a tab on the current code -> the wallet window opens', xs && xs.code === 4001 && rs.signs.length === 1, xs && (xs.gate || xs.message));
  rs = rig({ page: { own: 'aaa111', live: 'fail' }, state: { view: true }, split: { checkPlans: () => Promise.resolve(cur), checkNote: () => '' } });
  xs = await rs.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('the page itself can not be read -> never blocks the burn', xs && xs.code === 4001 && rs.signs.length === 1, xs && (xs.gate || xs.message));
  /* view page (fast world): the server check answers, at a stale block -> refused before the wallet window */
  let r = rig({ state: { view: true }, split: { checkPlans: () => Promise.resolve({ ok: true, plans: [{}], skip: [], server: TIP - 5 }), checkNote: () => '' } });
  let x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('fast page: a server check 5 blocks behind -> refused, wallet never asked', x && x.gate === 'behind' && !r.signs.length, x && (x.gate || x.message));
  r = rig({ state: { view: true }, split: { checkPlans: () => Promise.resolve({ ok: true, plans: [{}], skip: [], server: TIP }), checkNote: () => '' } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('fast page: a current server check -> the wallet window opens', x && x.code === 4001 && r.signs.length === 1, x && (x.gate || x.message));
  r = rig({ state: { view: true }, split: { checkPlans: () => Promise.resolve({ ok: true, plans: [{}], skip: [], tip: TIP }), checkNote: () => '' } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('fast page: the device check reports its block and is accepted', x && x.code === 4001, x && (x.gate || x.message));
  r = rig({ state: { view: true }, split: { checkPlans: () => Promise.resolve({ ok: true, plans: [{}], skip: [] }), checkNote: () => '' } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('fast page: a check that does not say its block is refused', x && x.gate === 'judge' && !r.signs.length, x && (x.gate || x.message));
  /* Dec 3 2026 replay audit (red team #4): a second tap while the first burn is still being checked opens no second wallet window */
  { let rel; r = rig({ state: { view: true }, split: { checkPlans: () => new Promise(res => { rel = () => res({ ok: true, plans: [{}], skip: [], server: TIP }); }), checkNote: () => '' } });
    const a = r.W.send({ tag: 'pet:quest:1', amount: 50, label: 'Quest' }, ME).then(v => v, e => e);
    const b = await r.W.send({ tag: 'pet:quest:1', amount: 50, label: 'Quest' }, ME).then(v => v, e => e);
    chk('the same burn tapped twice while its check runs: the second is refused, nothing new sent', b && b.dupTap === true, b && b.message);
    rel(); const a1 = await a; chk('the first one still goes on to the wallet window', a1 && a1.code === 4001 && r.signs.length === 1, a1 && (a1.gate || a1.message));
    const c2 = await r.W.send({ tag: 'pet:quest:1', amount: 50, label: 'Quest' }, ME).then(v => v, e => e);
    chk('once the first is done the same burn can be sent again', c2 && !c2.dupTap, c2 && c2.message); }
  /* red team #5: Cancel lets go of the signing lock (a wallet window that never answered used to block every burn for 10 minutes) */
  { r = rig({ rules: { sendBlock: () => null } }); r.W.cancel(); chk('Cancel clears the signing lock', r.W._signLock() === 0); }
  /* full page: the gate runs the rules itself for every caller */
  let seen = null;
  r = rig({ rules: { sendBlock: (w, p, tip, o) => { seen = { tip, me: o && o.me }; return 'not enough XCPETS for The Ark at block ' + (tip + 1); } } });
  x = await r.W.send({ tag: 'pet:ark', amount: 500000, label: 'Ark' }, ME).then(v => v, e => e);
  chk('full page: a burn the rules refuse is stopped even from a caller that skipped the confirm sheet', x && x.gate === 'rules' && !composed(r) && !r.signs.length, x && (x.gate || x.message));
  chk('full page: the rules judged at the tip, as this wallet', seen && seen.tip === TIP && seen.me === ME, seen);
  r = rig({ rules: { sendBlock: () => null } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('full page: a burn the rules accept reaches the wallet window', x && x.code === 4001 && r.signs.length === 1, x && (x.gate || x.message));
  r = rig({ rules: { sendBlock: () => { throw new Error('boom'); } } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('full page: a crash in the rules check refuses (never signs blind)', x && x.gate === 'judge' && !r.signs.length, x && (x.gate || x.message));
  r = rig({ rules: { sendBlock: () => null }, world: { byId: {}, tip: TIP, pending: true } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('full page: pets still loading (placeholder world) -> refused', x && x.gate === 'loading' && !r.signs.length, x && (x.gate || x.message));
  r = rig({ rules: { sendBlock: () => null }, world: { byId: {}, tip: 0 }, state: { tip: 0 } });
  x = await r.W.send({ tag: 'pet:ark', amount: 500000, label: 'Ark' }, ME).then(v => v, e => e);
  chk('full page at block 0 -> refused before the wallet window', x && (x.gate === 'judge' || x.gate === 'block') && !r.signs.length, x && (x.gate || x.message));
  r = rig({ rules: { sendBlock: () => null } }); r.W.setFeeChoice('custom', '0.2');
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('a saved 0.2 Custom fee on a busy morning is stopped, wallet never asked', x && x.gate === 'fee-custom' && !r.signs.length, x && (x.gate || x.message));
  r = rig({ rules: { sendBlock: () => null }, fees: { fastestFee: 6, halfHourFee: 4, hourFee: 3, economyFee: 0.2, minimumFee: 0.1 } });
  x = await r.W.send({ tag: 'pet:hatch', amount: 69, label: 'Hatch' }, ME).then(v => v, e => e);
  chk('today\'s default (the hour rate) on the busy morning goes', x && x.code === 4001, x && (x.gate || x.message));

  /* ---------- static guards: one gate, no way around it ---------- */
  const root = path.join(__dirname, '..'), wsrc = fs.readFileSync(path.join(root, 'js/v2-wallet.js'), 'utf8');
  const signCalls = wsrc.split('\n').filter(l => /\.signAndBroadcast\(res\)/.test(l));
  chk('v2-wallet.js signs in exactly 2 places (burn, order)', signCalls.length === 2, signCalls.length);
  const burnAt = wsrc.indexOf('return w.signAndBroadcast(res)', wsrc.indexOf('function send0(')), dexAt = wsrc.indexOf('return w.signAndBroadcast(res)', wsrc.indexOf('function sendDex0(')); /* Dec 3 2026: both paths now .catch a 'maybe sent' broadcast first (wallet audit), so find each call inside its own function */
  chk('the burn path passes gateCheck(\'burn\') right before signing', burnAt > 0 && wsrc.lastIndexOf("gateCheck('burn'", burnAt) > wsrc.lastIndexOf('function send0', burnAt));
  chk('the order path passes gateCheck(\'dex\') right before signing', dexAt > 0 && wsrc.lastIndexOf("gateCheck('dex'", dexAt) > wsrc.lastIndexOf('function sendDex0', dexAt));
  const ALLOW = { 'js/v2-wallet.js': 'the gate', 'js/v2-inscribe-ui.js': 'inscriptions: bitcoin-only, no XCPETS burned (own fee checks)' };
  const files = fs.readdirSync(path.join(root, 'js')).filter(f => /\.js$/.test(f)).map(f => 'js/' + f);
  const bad = files.filter(f => !ALLOW[f] && /signAndBroadcast\(|xcp_signTransaction|xcp_broadcastTransaction|xcp_signPsbt|ww_signPsbt/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  chk('no other page script signs or broadcasts (every burn goes through V2Wallet.send / sendDex)', !bad.length, bad.join(', '));

  /* ---------- NO FREE PET (Dec 7 2026, Spam City List sheet said "give the token, get 0 XCPETS" with an empty price) ---------- */
  { const R = rig(), W = R.W, A = 'A6558773293471858864', ord = (q, a, g) => ({ kind: 'order', give_asset: A, give_quantity: g == null ? 1 : g, get_asset: a || 'XCPETS', get_quantity: q, expiration: 288 });
    chk('a pet-token order with price 0 is refused by the gate', (G({ kind: 'dex', order: ord(0) }) || {}).code === 'price');
    chk('a pet-token order with no price (NaN) is refused, even off the live site', (G({ prod: false, kind: 'dex', order: ord(NaN) }) || {}).code === 'price');
    chk('below 1 XCPETS is refused; 0.00001 XCP is the XCP minimum', !!W._orderWhy(ord(99999999)) && !W._orderWhy(ord(1000, 'XCP')) && !!W._orderWhy(ord(999, 'XCP')));
    chk('a pet token can only be listed for XCPETS or XCP, 1 unit', !!W._orderWhy(ord(1e9, 'PEPECASH')) && !!W._orderWhy(ord(1e9, 'XCPETS', 2)));
    chk('a priced listing and a buy order (gives XCPETS) pass', !W._orderWhy(ord(500e8)) && !W._orderWhy({ kind: 'order', give_asset: 'XCPETS', give_quantity: 500e8, get_asset: A, get_quantity: 1 }));
    let err = null; await W.sendDex(ord(0)).catch(e => { err = e; });
    chk('sendDex refuses a free listing before anything is composed or signed', err && err.gate === 'price' && !R.urls.some(u => /compose/.test(u)) && !R.signs.length, err && err.message);
    chk('the List sheet button follows the typed price ("", "0" and ".5" XCPETS off; "500" XCPETS and "0.00001" XCP on)', !W._sheetPriceOk('', 'XCPETS') && !W._sheetPriceOk('0', 'XCPETS') && W._sheetPriceOk('500', 'XCPETS') && !W._sheetPriceOk('.5', 'XCPETS') && W._sheetPriceOk('1.5', 'XCPETS') && W._sheetPriceOk('0.00001', 'XCP')); }

  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
