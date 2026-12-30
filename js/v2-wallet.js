/*!
 * XCPETS v2 wallet bridge (production build only). Ported from the live site (xcpets.fun @ 0fa446f rjs/game.js:
 * waitForXcp / getWallet / feeRate / composeNodes / composeAt) and uses the live, byte-identical rjs/wallet.js + rjs/burn-core.js.
 * Flow per burn = exactly the live flow: fee rate (mempool hourFee) -> GET compose/destroy on the full Counterparty nodes
 * (CFG.composeList, never api.xcp.fun/node which is read-only) -> BurnCore.checkComposeResult -> XCP Wallet xcp_signTransaction
 * (user approves in the extension) -> xcp_broadcastTransaction by the wallet. This file never holds keys and never signs.
 * Browser: window.V2Wallet. Node (tests): require(...)(deps) with injected win / fetch / storage.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make;
  else { root.V2Wallet = make({ Wallet: root.Wallet, BurnCore: root.BurnCore, CFG: root.XCPETS_CONFIG, win: root, fetch: root.fetch && root.fetch.bind(root), storage: root.localStorage }); try { root.V2Wallet.autoBoot(); } catch (e) { if (typeof xcErr === 'function') xcErr('wallet.autoBoot', e); } }
})(/** @type {any} */ (typeof self !== 'undefined' ? self : this), function (d) {
  'use strict';
  var Wallet = d.Wallet, BurnCore = d.BurnCore, CFG = d.CFG, win = d.win, F = d.fetch, store = d.storage;
  var NET = CFG.network, ME_KEY = 'xcpets-v2-me', ADDR_KEY = 'xcpets-xcpwallet-address', COMPOSE_MS = d.composeMs != null ? d.composeMs : 8000, BACKOFF = d.backoffMs != null ? d.backoffMs : 1500, wallet = null; /* compose-failover-1110: 8s on one public Core node, then the other. A hung node no longer burns the whole 90s budget retrying itself. */
  var tracker = new Wallet.Tracker(store, 'xcpets-v2-pending-' + NET);
  var STORE = 'https://chromewebstore.google.com/detail/xcp-wallet/nicpjdbehgcjbjfjkobcidnfmfpijohg';
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* casatookan-wallet (Nov 1 2026): a wallet is XCP Wallet (window.xcpwallet, always first) or Casa Tookan's in-app browser (window.webXCP /
   * window.web3xcp, see rjs/wallet.js). find() -> {kind, label, p} or null. Casa injects a few ms after load, so we keep polling for it too. */
  /* wonder-wallet (Dec 3 2026): Wonder Wallet (window.wonderWallet) too. It comes after XCP Wallet and Casa Tookan unless this browser picked
   * it (PROV_KEY 'wonder', see useWallet), so nothing changes for a player who has only XCP Wallet. */
  function find() { var w = Wallet.detect(win, get(PROV_KEY)); return w && (w.kind === 'xcpwallet' || w.kind === 'webxcp' || w.kind === 'wonder') ? w : null; }
  function wonderHere() { try { return !!(win.wonderWallet && typeof win.wonderWallet.request === 'function'); } catch (e) { return false; } }
  function casa() { return !win.xcpwallet && !!(win.webXCP || win.web3xcp || inCasa()); }
  /* casa-connect (Nov 1 2026, owner [pt2571u]): inside Casa Tookan's browser (window.casaTookan) the Counterparty provider can attach a moment late,
   * so connect waits up to 6 s for it there (2 s elsewhere), and a miss says how to get it attached instead of 'install XCP Wallet'. */
  function inCasa() { try { return !!(win.casaTookan && win.casaTookan.isCasaTookan); } catch (e) { return false; } }
  var CASA_MISS = 'Casa Tookan did not give this page its wallet yet. Unlock your casa, fully close and reopen Casa Tookan, then open XCPETS from Browse \u203a Apps (or type xcpets.fun/play.html) and tap Connect Casa Tookan again.';
  /** label(): the wallet name for page copy: 'Casa Tookan' inside Casa Tookan, else 'XCP Wallet' (all XCP Wallet copy unchanged) */
  function label() { if (wallet && wallet.w && wallet.w.label) return wallet.w.label; /* wallet-name (Nov 1 2026): the connected wallet's own name (XCP Wallet / Casa Tookan / Horizon Wallet) */ var k = get(PROV_KEY) === 'wonder' && wonderHere() ? 'wonder' : win.xcpwallet ? 'xcpwallet' : casa() ? 'webxcp' : wonderHere() ? 'wonder' : get(PROV_KEY); if (!k) return 'wallet'; /* wallet-audit (Dec 3 2026, Jake's phone sheet said "Connect XCP Wallet"): no wallet in this page and none used before = say "wallet", never a name this device may not be able to run */ return k === 'webxcp' ? 'Casa Tookan' : k === 'horizon' ? 'Horizon Wallet' : k === 'wonder' ? 'Wonder Wallet' : 'XCP Wallet'; }
  function isCasa() { return label() === 'Casa Tookan'; }
  function waitForXcp(ms) {
    return new Promise(function (resolve) {
      if (find()) return resolve(find());
      var t0 = Date.now(), done = false;
      function fin() { if (done) return; var w = find(); if (w || Date.now() - t0 >= ms) { done = true; resolve(w); } }
      if (win.addEventListener) { win.addEventListener('xcp-wallet#initialized', fin); win.addEventListener('wonder-wallet#initialized', fin); }
      try { win.dispatchEvent(new win.Event('xcp-wallet#discover')); win.dispatchEvent(new win.Event('wonder-wallet#discover')); } catch (e) { /* ignore */ }
      (function poll() { fin(); if (!done) setTimeout(poll, 150); })();
    });
  }
  var WONDER = 'https://wonder-wallet.com';
  var NOT_FOUND = 'No wallet found. Use the XCP Wallet or Wonder Wallet Chrome extension, or open xcpets.fun in the Casa Tookan app.';
  var NOT_FOUND_PHONE = 'No wallet in this browser. On a phone, open xcpets.fun in the Casa Tookan app to sign, or plan your burns here and sign them on your computer. XCP Wallet and Wonder Wallet are Chrome extensions for computers.';
  function NotFound() { if (inCasa() && !win.xcpwallet) { var c = new Error(CASA_MISS); c.notFound = true; c.casaMiss = true; return c; } var wy = ways(); if (wy.phone) { var p = new Error(NOT_FOUND_PHONE); p.notFound = true; p.html = 'No wallet in this browser. On a phone, <a href="' + wy.casa + '">open xcpets.fun in the Casa Tookan app</a> to sign, or plan your burns here and sign them on your computer. XCP Wallet and Wonder Wallet are Chrome extensions for computers.'; return p; } var e = new Error(NOT_FOUND); e.notFound = true; e.html = 'No wallet found. Use the <a href="' + STORE + '" target="_blank" rel="noopener">XCP Wallet</a> or <a href="' + WONDER + '" target="_blank" rel="noopener">Wonder Wallet</a> Chrome extension (then refresh), or open xcpets.fun in the Casa Tookan app.'; return e; }
  /* hotfix-chain (2026-10-14): keep the wallet's real reason. Wallet.errMsg maps -32603 to a bare 'Wallet error.' and drops e.message
   * (e.g. 'txn-mempool-conflict' / 'bad-txns-inputs-missingorspent'); show both. */
  /* wallet-unlock (2026-10-22): XCP Wallet answers 4100 when it is locked (or this site is not connected). Say plainly what to do. */
  var UNLOCK = 'Unlock XCP Wallet to continue. It is locked (or this site is not connected): click again and unlock it in the XCP Wallet window that opens (it may be behind this window).';
  var CASA_4100 = 'Casa Tookan says this is not the active casa\'s address. Switch back to the casa you connected with, or tap Reconnect.';
  /* wallet-name: wallet error text names the wallet in use (rjs/wallet.js messages say XCP Wallet) */
  function errText(e) { var s = errText0(e), L = label(); return L !== 'XCP Wallet' && L !== 'wallet' ? String(s).replace(/XCP Wallet/g, L) : s; }
  function errText0(e) { if (!e) return 'Wallet request failed.'; if (e.code === 4100) return (isCasa() ? CASA_4100 : UNLOCK) + ' [code 4100]'; if (!e.code) return e.message || String(e); var m = Wallet.errMsg(e), raw = e.message || (e.data && (e.data.message || JSON.stringify(e.data))) || '';
    return m + (raw && m.indexOf(raw) < 0 ? ' (wallet said: ' + raw + ')' : '') + ' [code ' + e.code + ']'; }
  /* burn-wait-confirm (2026-10-26, PREVIEW): the only usable coin is the unconfirmed change of the player's last burn. XCP Wallet's input check
   * often can't verify such a coin ("Couldn't verify asset status"), so we no longer fall back to it silently: we show this note instead.
   * Continue re-checks for confirmed coins; 'Try anyway' (V2Wallet.allowUnconfirmedOnce) runs the old inputs_set + allow_unconfirmed_inputs path once. */
  var CONFIRM_NOTE = 'Your last burn is still confirming. Wait about one block (~10 min) and press Continue. Tip: keep a few separate small BTC coins to burn several times per block.';
  function confirmErr(raw) { var e = new Error(CONFIRM_NOTE); e.waitConfirm = true; e.confirmNote = true; e.retry = false; if (raw) e.raw = raw; return e; }
  function noteHtml(buttons) { injectNoteCss(); return '<div class="bwc-note" role="status"><div class="bwc-h">\u23f3 STILL CONFIRMING</div><div class="bwc-t">Your last burn is still confirming. Wait about one block (~10 min) and press Continue.</div><div class="bwc-tip">Tip: keep a few separate small BTC coins to burn several times per block.</div>' + (buttons ? '<div class="bwc-tip">Waiting a long time? <b>Try anyway</b> builds this burn on the waiting one and pays enough network fee for both to confirm.</div>' : '') + '' + (buttons ? '<div class="bwc-b"><button type="button" class="bwc-go">Continue</button> <a href="#" class="bwc-try">Try anyway</a></div>' : '') + '</div>'; }
  function injectNoteCss() { var doc = win && win.document; if (!doc || !doc.head || doc.getElementById('bwc-css')) return; var st = doc.createElement('style'); st.id = 'bwc-css';
    st.textContent = '.bwc-note{display:block;margin:8px 0;padding:10px 12px;background:#141a2e;border:3px solid #ffd166;box-shadow:4px 4px 0 #000;color:#f4f4f4;text-align:left;image-rendering:pixelated;max-width:100%;box-sizing:border-box}'
      + '.bwc-h{font-family:"Press Start 2P",monospace;font-size:10px;color:#ffd166;margin-bottom:8px;letter-spacing:1px}.bwc-t{font-size:14px;line-height:1.5}.bwc-tip{font-size:12px;line-height:1.5;opacity:.8;margin-top:6px}'
      + '.bwc-b{margin-top:10px;display:flex;gap:14px;align-items:center;flex-wrap:wrap}.bwc-go{font-family:"Press Start 2P",monospace;font-size:10px;padding:9px 14px;background:#4fd18b;color:#08130c;border:3px solid #000;box-shadow:3px 3px 0 #000;cursor:pointer}'
      + '.bwc-go:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #000}.bwc-try{font-size:11px;color:#9fb3d9;text-decoration:underline}';
    doc.head.appendChild(st); }
  var tryOnce = false;
  function allowUnconfirmedOnce() { tryOnce = true; }
  function errHtml(e) { return e && e.confirmNote ? noteHtml(false) : e.html || esc(errText(e)); }
  /* hotfix-chain: chained burns. The compose node does not see our own just-broadcast (unconfirmed) burns, so burn 3 could be built on an
   * input that burn 1 or 2 already spent -> the wallet's broadcast is rejected as a double-spend ('Wallet error.'). We remember every input we
   * spent this session and pass exclude_utxos; if that leaves no confirmed input, we spend the previous burn's change with inputs_set. */
  var spent = [], lastChange = null, SPENT_MS = 48 * 3600e3, SPENT_FREE_MS = 3 * 3600e3; /* money-path #8 (Dec 3 2026): a cheap burn can wait many hours. A spent coin is kept until its burn confirms or mempool.space no longer knows it (gone); 3 h only for coins with no tracked tx, 48 h as the last resort */
  function rd(h, o, n) { return h.slice(o * 2, (o + n) * 2); }
  function le(hex) { return hex.match(/../g).reverse().join(''); }
  function decodeTx(hex) {
    var o = 4, seg = rd(hex, 4, 2) === '0001'; if (seg) o += 2;
    function vi() { var b = parseInt(rd(hex, o, 1), 16); o += 1; if (b < 0xfd) return b; var n = b === 0xfd ? 2 : b === 0xfe ? 4 : 8, v = parseInt(le(rd(hex, o, n)), 16); o += n; return v; }
    var ins = [], outs = [], i, n = vi();
    for (i = 0; i < n; i++) { var txid = le(rd(hex, o, 32)); o += 32; var vout = parseInt(le(rd(hex, o, 4)), 16); o += 4; var sl = vi(); o += sl + 4; ins.push(txid + ':' + vout); }
    n = vi(); for (i = 0; i < n; i++) { var val = parseInt(le(rd(hex, o, 8)), 16); o += 8; var l = vi(), spk = rd(hex, o, l); o += l; outs.push({ value: val, opReturn: spk.slice(0, 2) === '6a' }); }
    return { ins: ins, outs: outs };
  }
  /* hotfix-compose (2026-10-15): exclusions are only for OUR still-unconfirmed burns. Drop an entry once its burn is confirmed (tracker), after 3 h,
   * and keep at most MAX_EX so the compose URL stays short; chainClear() wipes them after a failed compose. */
  var MAX_EX = 30, CHAIN_CAP = 20; /* feed-chain (2026-10-27): our own burns may chain on their unconfirmed change up to 20 in a row (Bitcoin's ancestor limit is 25) */
  /* a tracked burn mempool.space has not known for 30+ min (goneAt) is gone: its coins are free again */
  function goneTx() { var o = {}, t = Date.now(); try { tracker.list().forEach(function (x) { if (x.status !== 'confirmed' && x.goneAt && t - x.goneAt > 30 * 60e3) o[x.txid] = 1; }); } catch (e) { } return o; }
  function confirmedTx() { var o = {}; try { tracker.list().forEach(function (x) { if (x.status === 'confirmed') o[x.txid] = 1; }); } catch (e) { }
    /* fix (2026-10-17): the tracker is never polled, so also treat any burn already in the confirmed chain rows as confirmed (the pending count used to clear only after 3 h) */
    try { ((window.V2Mock && V2Mock.state().rows) || []).forEach(function (r) { if (r && r.tx_hash) o[r.tx_hash] = 1; }); } catch (e) { } return o; }
  function live() { var t = Date.now(), c = confirmedTx(), g = goneTx(); spent = spent.filter(function (x) { return t - x.at < (x.tx ? SPENT_MS : SPENT_FREE_MS) && !(x.tx && (c[x.tx] || g[x.tx])); }).slice(-MAX_EX);
    if (lastChange && (t - lastChange.at >= SPENT_MS || c[lastChange.u.split(':')[0]] || g[lastChange.u.split(':')[0]])) lastChange = null; return spent.map(function (x) { return x.u; }); }
  function chainClear() { spent = []; lastChange = null; saveSpent(); }
  /* build 2 (2026-10-16): the spent-input list survives a reload (per network + address) so Continue after a reload does not rebuild on spent inputs */
  var spentAddr = null; function spentKey(a) { return 'xcpets-v2-spent-' + NET + '-' + a; }
  function saveSpent() { if (!spentAddr) return; try { if (spent.length || lastChange) store.setItem(spentKey(spentAddr), JSON.stringify({ spent: spent, lastChange: lastChange })); else store.removeItem(spentKey(spentAddr)); } catch (e) { } }
  function loadSpent(a) { if (spentAddr === a) return; spentAddr = a; try { var o = JSON.parse(store.getItem(spentKey(a)) || 'null'); if (o && Array.isArray(o.spent)) { var have = {}; spent.forEach(function (x) { have[x.u] = 1; }); o.spent.forEach(function (x) { if (x && x.u && !have[x.u]) spent.push(x); }); if (!lastChange && o.lastChange) lastChange = o.lastChange; } } catch (e) { } live(); saveSpent(); }
  function unconfCoin(addr) { return withTimeout(F(CFG.mempoolApi + '/address/' + encodeURIComponent(addr) + '/utxo').then(function (r) { if (!r || !r.ok) return null; return r.json().then(function (u) { return Array.isArray(u) ? u.some(function (x) { return x && x.status && x.status.confirmed === false; }) : null; }); }), 8000, 'utxo read timed out').catch(function () { return null; }); }
  function waitOrFee(addr, e, friendly) { if (ownWaiting()) return Promise.reject(confirmErr()); return unconfCoin(addr).then(function (u) { throw u === false ? friendly(e) : confirmErr(); }); }
  function ownWaiting() { if (pendingChain() > 0) return true; try { var M = win.V2Mock || (typeof window !== 'undefined' ? window.V2Mock : null); return !!(M && M.myPending && M.myPending(spentAddr || undefined).length); } catch (e) { return false; } }
  function pendingChain() { live(); var o = {}; spent.forEach(function (x) { if (x.tx) o[x.tx] = 1; }); return Object.keys(o).length; }
  function noteSent(res, txid) {
    try { var d = decodeTx(res.rawtransaction), t = Date.now(); d.ins.forEach(function (u) { spent.push({ u: u, at: t, tx: txid }); });
      var ch = -1; d.outs.forEach(function (x, i) { if (!x.opReturn && (res.btc_change == null || x.value === Number(res.btc_change))) ch = i; });
      lastChange = ch >= 0 && txid ? { u: txid + ':' + ch, at: t } : null; } catch (e) { /* undecodable: keep going, node view only */ } saveSpent();
  }
  function setMe(a) { try { store.setItem(ME_KEY, a); store.setItem(ADDR_KEY, a); } catch (e) { } try { if (a) document.documentElement.classList.remove('no-me', 'fv-new'); } catch (e) { } } /* boot-look no-me: a wallet now = its pet bars show */
  /* wallet-one-window (2026-10-22): XCP Wallet opens a NEW extension window (chrome.windows.create) for every connect/sign request the page makes;
   * the page cannot name, focus or reuse that window. So never have two wallet requests open at once: concurrent connects share one promise,
   * and a second burn while one is waiting for approval is refused with a hint instead of opening another window. */
  var connecting = null, signing = 0, LOCK_MS = 10 * 60e3; /* signing = start time of the pending burn; the lock self-clears after 10 min (XCP Wallet's own sign-request TTL) */
  function busyErr() { var e = new Error(isCasa() ? 'Casa Tookan is already asking you to approve a transaction. Finish or cancel it there, then try again.' : 'An XCP Wallet window is already open and waiting for you (it may be behind this window). Finish or close the open XCP Wallet windows, then try again.'); e.walletBusy = true; return e; }
  /* wallet extras (Dec 6 2026, Jake 'Build all'): two open game tabs could each open a wallet window for the same burn (the signing lock above
   * lives in one tab). tabLock() takes one lock shared by every tab of this site: the Web Locks API (freed by the browser when a tab closes),
   * else a localStorage lease with a 5 s heartbeat (stale after 15 s). Resolves to a release function, or null when another tab is signing. */
  var INSCR_MAX = 10000; /* sats: a coin this small may carry an inscription; the DEX retry never offers one it did not make itself */
  var TAB_KEY = 'xcpets-sign-tab', TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
  /* One lock per tab, handed from burn to burn: the in-tab lock above lets a new burn go after LOCK_MS (a wallet window nobody answered), so
   * the cross-tab lock follows it: a burn in the same tab takes over the lock this tab already holds, and only the newest owner's release
   * frees it (a stale burn answering late frees nothing). The note in localStorage ({tab, at, beat}) lets another tab see how long this tab
   * has been signing: past LOCK_MS it counts as stale there too (navigator.locks: steal; lease: taken over). */
  var tabHeld = null; /* { free: function, owner: number } while this tab holds the lock */
  function tabNote(at) { try { store.setItem(TAB_KEY, JSON.stringify({ tab: TAB_ID, at: at, beat: Date.now() })); } catch (e) { } }
  function tabSeen() { try { return JSON.parse(store.getItem(TAB_KEY) || 'null'); } catch (e) { return null; } }
  function tabLock(owner) { owner = owner || Date.now(); var nav = win.navigator, L = nav && nav.locks;
    function mine() { var h = tabHeld; h.owner = owner; tabNote(owner); return function () { if (tabHeld === h && h.owner === owner) { tabHeld = null; h.free(); } }; }
    if (tabHeld) return Promise.resolve(mine());
    if (L && typeof L.request === 'function') return new Promise(function (res) {
      function ask(steal) { var rel, held = new Promise(function (r) { rel = r; }), o = steal ? { steal: true } : { ifAvailable: true };
        L.request('xcpets-sign', o, function (lock) { if (!lock) { var c = tabSeen(); if (!steal && c && c.tab !== TAB_ID && Date.now() - (+c.at || 0) >= LOCK_MS) { ask(true); return null; } res(null); return null; }
          tabHeld = { owner: owner, free: function () { try { var c2 = tabSeen(); if (c2 && c2.tab === TAB_ID) store.removeItem(TAB_KEY); } catch (e) { } rel(); } }; res(mine()); return held; })
          .catch(function () { if (!tabHeld) { tabHeld = { owner: owner, free: function () { } }; res(mine()); } }); }
      ask(false); });
    var cur = tabSeen(), t = Date.now();
    if (cur && cur.tab !== TAB_ID && t - (+cur.beat || 0) < 15000 && t - (+cur.at || 0) < LOCK_MS) return Promise.resolve(null);
    var iv = setInterval(function () { if (tabHeld) tabNote(tabHeld.owner); }, 5000);
    tabHeld = { owner: owner, free: function () { clearInterval(iv); var c = tabSeen(); try { if (c && c.tab === TAB_ID) store.removeItem(TAB_KEY); } catch (e) { } } };
    return Promise.resolve(mine()); }
  function tabBusyErr() { return Object.assign(new Error('Another XCPETS tab is signing a burn right now. Finish or cancel it in that tab (its wallet window may be behind this one), then try again. Nothing was sent.'), { busy: true, tabBusy: true }); }
  /* wallet-unlock (2026-10-22): the wallet object used to be cached forever, so after XCP Wallet locked itself every action failed with 4100.
   * XCP Wallet's xcp_requestAccounts opens its own unlock window when locked (waits up to 5 min), so: when the wallet reported a lock
   * (accountsChanged []) re-run connect before handing the wallet out, and if a sign request still answers 4100, unlock via connect and retry once.
   * Same address required; a different account reloads the page as before. One wallet window at a time (shares `connecting`). */
  var locked = false;
  /* wallet-windows (Dec 26 2026, Jake: "why does the game open so many wallet windows? ... it just opens more as you play"): XCP Wallet locks
   * itself after 5 quiet minutes. xcp_requestAccounts on a locked wallet always opens a NEW window, and for a site that is already connected the
   * wallet leaves that window open on its home screen after the unlock (providerService.ts: reusePopupWindow(unlockWindow.id, '#/index')). At
   * the next auto-lock it shows the password again, and the next burn opened one more. A page can't see, focus or close those windows, so it
   * remembers that it opened one (WIN_KEY.unlock) and next time asks the player to unlock THERE (or from the toolbar icon, whose popup closes
   * itself) and goes on by itself once xcp_accounts answers. A burn window left behind (page reloaded, or Cancel here) is remembered the same
   * way (WIN_KEY.sign) until the wallet's own 10 min limit: approving it later would burn too, so the player is asked to close it first.
   * Every wallet request that can open a window goes through openAcc / signNote. */
  var WIN_KEY = 'xcpets-wallet-windows', WIN_KEEP = 12 * 3600e3, UNLOCK_MS = d.unlockMs != null ? d.unlockMs : 5 * 60e3, UNLOCK_POLL = d.unlockPollMs != null ? d.unlockPollMs : 2500;
  function wins() { var o = null; try { o = JSON.parse(store.getItem(WIN_KEY) || 'null'); } catch (e) { } return o && typeof o === 'object' ? o : {}; }
  function winSet(k, v) { var o = wins(); if (v) o[k] = v; else delete o[k]; try { if (Object.keys(o).length) store.setItem(WIN_KEY, JSON.stringify(o)); else store.removeItem(WIN_KEY); } catch (e) { } }
  function winLeft(k, ms) { var at = +wins()[k] || 0, age = Date.now() - at; return at > 0 && age >= 0 && age < ms ? at : 0; }
  /** the wallet's address without opening a window: address, null (locked / not connected) or undefined (no answer) */
  function peek(p) { return withTimeout(Promise.resolve().then(function () { return p.request({ method: 'xcp_accounts' }); }), 4000, 'accounts timed out').then(function (r) { var a = Array.isArray(r) ? r[0] : r && r.accounts && r.accounts[0]; if (a && typeof a === 'object') a = a.address; return a || null; }, function () { return undefined; }); }
  /** openAcc(x): x.connect(), but never a second unlock window while an earlier one may still be open */
  function openAcc(x) {
    if (x.w.kind !== 'xcpwallet' || !get(PROV_KEY)) return x.connect(); /* a first connect: its approval window closes itself */
    return peek(x.w.p).then(function (a) {
      if (a !== null) return x.connect(); /* unlocked: answers without a window */
      if (!winLeft('unlock', WIN_KEEP)) return ask();
      return unlockSheet(x.w.p).then(function (r) { return r === 'open' ? ask() : x.connect(); });
    });
    function ask() { var at = Date.now(); winSet('unlock', at);
      return x.connect().catch(function (e) { if (e && e.code === 4001 && /closed/i.test(e.message || '') && +wins().unlock === at) winSet('unlock', 0); throw e; }); } /* the player closed it: none left */
  }
  /** one small sheet: title, lines, buttons [[label, value, main]]; resolves the value (closed by V2Wallet.cancel or stop(v) too) */
  function look(box, o) { try { if (win.WalletLook) win.WalletLook.on(box, o); } catch (e) { } } /* the place's colours and scene (js/wallet-look.js, display only) */
  function mood(s, plan) { try { if (win.WalletLook && win.WalletLook.mood) win.WalletLook.mood(s, plan); } catch (e) { } } /* the scene plays along: 'sign', 'sent', 'idle'. Display only, never stops a burn */
  function winSheet(id, title, lines, btns) { var doc = win.document, stop = function (_v) { }, p = new Promise(function (r) { stop = r; });
    if (!doc || !doc.body || !doc.createElement) return null;
    var old = doc.getElementById(id); if (old) old.remove();
    var bg = doc.createElement('div'); bg.id = id; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', title); bg.setAttribute('data-wl-keep', '1');
    bg.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(10,8,20,.78);display:flex;align-items:center;justify-content:center;overflow:auto;padding:16px';
    var box = doc.createElement('div'); box.style.cssText = 'margin:auto;max-width:420px;width:100%;background:#1d1530;color:#FAFAF5;border:3px solid #000;box-shadow:5px 5px 0 #000;padding:16px;font:15px/1.45 system-ui,sans-serif;text-align:left';
    var h = doc.createElement('b'); h.className = 'ww-t'; h.style.cssText = 'display:block;font-size:18px;margin:0 0 8px'; h.textContent = title; box.appendChild(h);
    lines.forEach(function (t, i) { var q = doc.createElement('p'); q.style.cssText = 'margin:0 0 10px' + (i && i === lines.length - 1 ? ';font-size:13px;opacity:.8' : ''); q.textContent = t; box.appendChild(q); });
    var row = doc.createElement('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;margin-top:14px';
    btns.forEach(function (b) { var n = doc.createElement('button'); n.type = 'button'; n.textContent = b[0]; n.setAttribute('data-v', b[1]); n.style.cssText = 'min-height:44px;padding:0 14px;border:3px solid #000;font:inherit;font-weight:800;cursor:pointer;' + (b[2] ? 'background:var(--ww-go,#3ddc84);color:var(--ww-goink,#04140a);box-shadow:3px 3px 0 #000' : 'background:var(--ww-bg,#2b2440);color:var(--ww-ink,#FAFAF5)'); n.onclick = function () { stop(b[1]); }; row.appendChild(n); });
    box.appendChild(row); bg.appendChild(box); doc.body.appendChild(bg); look(box); cancelWait.push(function () { stop('cancel'); });
    return { stop: stop, done: p.then(function (v) { try { bg.remove(); } catch (e) { } return v; }) }; }
  function unlockSheet(p) {
    var S = winSheet('xwUnlock', '\ud83d\udd12 XCP Wallet locked itself', ['Unlock it in the XCP Wallet window you already have open (look behind your browser), or click its icon at the top right of Chrome.', 'This page carries on by itself as soon as it is unlocked.', 'Tip: XCP Wallet locks after 5 quiet minutes. You can make its Auto-Lock Timer longer in its settings.'],
      [['Cancel', 'cancel'], ['No window? Open one', 'open']]);
    if (!S) return Promise.resolve('open');
    var on = true, iv = setInterval(look, UNLOCK_POLL), to = setTimeout(function () { S.stop('late'); }, UNLOCK_MS), busy = false;
    function look() { if (busy) return; busy = true; peek(p).then(function (a) { busy = false; if (on && a) S.stop('ok'); }); }
    if (win.addEventListener) win.addEventListener('focus', look);
    return S.done.then(function (v) { on = false; clearInterval(iv); clearTimeout(to); if (win.removeEventListener) win.removeEventListener('focus', look);
      if (v === 'cancel') throw cancelErr(); if (v === 'late') throw Object.assign(new Error(UNLOCK), { code: 4100 }); return v; }); }
  /** oldBurnWindow(): before a new burn, a burn window from before a reload / Cancel may still be open: ask to close it first */
  function oldBurnWindow() { if (!winLeft('sign', LOCK_MS)) return Promise.resolve();
    var S = winSheet('xwOldBurn', '\u26a0\ufe0f Close the old wallet window first', ['Your last burn was never approved or cancelled in XCP Wallet, so its window may still be open behind your browser. Close it, or you could burn twice.', 'Already closed it? Just continue.'], [['Cancel', 'cancel'], ['It is closed, continue', 'go', 1]]);
    if (!S) return Promise.resolve();
    return S.done.then(function (v) { if (v !== 'go') throw cancelErr(); winSet('sign', 0); rejoin = true; }); }
  /* XCP Wallet keeps a request alive for 10 min after its window is closed with the X, and answers the very same transaction by waiting on that
   * one with NO window at all. So the first burn after an old one pays ~2 sats more: a different transaction, so its window does open. */
  var rejoin = false;
  function freshFee(f) { if (!rejoin) return f; rejoin = false; return Math.round((Number(f) + 0.013) * 1000) / 1000; }
  /** signNote(x, f): run a request that opens a burn window; the note goes when the wallet answers, whatever the answer */
  function signNote(x, f) { if (x.w.kind !== 'xcpwallet') return f(); var at = Date.now(); winSet('sign', at);
    function off() { if (+wins().sign === at) winSet('sign', 0); }
    return f().then(function (r) { off(); return r; }, function (e) { off(); throw e; }); }
  function unlock() {
    if (connecting) return connecting;
    var x = wallet, was = x.address;
    return (connecting = openAcc(x).then(function (r) {
      if (!r.address) { var e = new Error(UNLOCK); e.code = 4100; throw e; }
      if (r.address !== was) { x.address = was; setMe(r.address); if (win.location) win.location.reload(); throw new Error(x.w.label + ' switched to another address (' + r.address + '). Reloading for that address.'); }
      locked = false; return x;
    })).then(function (x) { connecting = null; return x; }, function (e) { connecting = null;
      if (e && e.code === 4001) { var u = new Error(UNLOCK); u.code = 4100; u.cause = e; throw u; } throw e; }); /* closed the unlock window: still locked, say so */
  }
  function guard(x) {
    var sb = x.signAndBroadcast, sm = x.signMessage;
    function retry(f) { return function () { if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err()); var self = this, a = arguments; return f.apply(self, a).catch(function (e) { if (!e || e.code !== 4100) throw e; return unlock().then(function () { return f.apply(self, a); }); }); }; }
    x.signAndBroadcast = retry(function () { var self = this, a = arguments; return signNote(x, function () { return sb.apply(self, a); }); }); x.signMessage = retry(sm); return x;
  }
  /* casatookan-wallet: Casa Tookan signs, the site broadcasts (POST mempool /tx, like the inscribe flow). 30 s limit; a timeout may still have sent it. */
  /* lost-broadcast (Dec 3 2026, wallet audit): a send that timed out or got no answer may still have reached the network, and a Retry then built
   * and signed a SECOND burn. The page holds the very tx the player approved, so it works out that tx's id, asks mempool.space for it, and sends
   * the same signed tx once more (the same tx twice is harmless: the network keeps one; "already in the mempool / chain" counts as sent).
   * Only when that still can't be settled does it stop with e.maybeSent = txid: send0 puts that tx on the waiting list (maybe), so the check
   * before signing counts it and the player sees it, and pollPending drops it once it never showed up. A plain refusal stays "Nothing was sent". */
  var MAYBE_MSG = 'Broadcasting did not answer, so this burn may still have been sent. It is on your waiting list: check your address on mempool.space before trying again.';
  function postTx(hex) { return F(CFG.mempoolApi + '/tx', { method: 'POST', body: hex }).then(function (r) { return r.text().then(function (t) { t = String(t || '').trim();
      if (!r.ok) { var e = new Error('The network refused the signed transaction (' + (t || 'HTTP ' + r.status) + '). Nothing was sent.'); e.refused = true; throw e; } return t; }); }); }
  function alreadyThere(m) { return /already in (the )?(block ?chain|mempool)|txn-already-(known|in-mempool)|transaction already exists/i.test(String(m || '')); }
  function txSeen(id) { return withTimeout(F(CFG.mempoolApi + '/tx/' + id + '/status').then(function (r) { return !!(r && r.ok); }), 10000, 'status timed out').catch(function () { return false; }); }
  function maybeErr(id) { var e = new Error(MAYBE_MSG); e.maybeSent = id || true; e.timeout = true; return e; }
  function broadcast(hex) {
    if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err());
    var idP = Wallet._txidOf ? Promise.resolve().then(function () { return Wallet._txidOf(hex); }).catch(function () { return null; }) : Promise.resolve(null);
    function once() { return withTimeout(postTx(hex), 30000, 'Broadcasting did not answer in 30 s.'); }
    return once().catch(function (e) {
      if (e && e.refused && !alreadyThere(e.message)) throw e; /* a real refusal: nothing was sent */
      return idP.then(function (id) {
        if (e && e.refused) { if (id) return id; throw e; } /* "already in the mempool": it went out */
        if (!id) throw maybeErr(null);
        return txSeen(id).then(function (seen) { if (seen) return id;
          return once().then(function (t) { return /^[0-9a-f]{64}$/i.test(String(t || '')) ? t : id; }, function (e2) {
            if (e2 && e2.refused) { if (alreadyThere(e2.message)) return id; throw e2; }
            return txSeen(id).then(function (s2) { if (s2) return id; throw maybeErr(id); }); }); });
      });
    });
  }
  /** a broadcast that may have gone out: put it on this wallet's waiting list (display + the check before signing); its coins are NOT marked
   *  spent, so a retry that picks the same coin is refused by the network or replaces it instead of becoming a second burn */
  function noteMaybe(we, entry) { if (!we || !we.maybeSent || typeof we.maybeSent !== 'string') return; try { entry.txid = we.maybeSent; entry.maybe = true; entry.at = Date.now(); entry.status = 'sent'; tracker.add(entry); } catch (e) { } }
  /* wonder-wallet: the previous tx of each input (Wonder Wallet needs it in the PSBT); rjs/wallet.js checks its txid. 20 s limit. */
  function getTx(id) { return withTimeout(F(CFG.mempoolApi + '/tx/' + id + '/hex').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }), 20000, 'reading the previous transaction timed out'); }
  function mk(f) { return new Wallet.Wallet(f.kind === 'webxcp' ? { kind: 'webxcp', label: f.label, p: f.p, broadcast: broadcast } : f.kind === 'wonder' ? { kind: 'wonder', label: f.label, p: f.p, broadcast: broadcast, getTx: getTx } : f.kind === 'xcpwallet' ? { kind: 'xcpwallet', label: f.label, p: f.p, broadcast: broadcast } : { kind: f.kind, label: f.label, p: f.p }); } /* xcpwallet: broadcast = the fallback when XCP Wallet's own send fails on its network (rjs/wallet.js) */
  /** the event source for accountsChanged/disconnect: XCP Wallet itself; in Casa Tookan its window.unisat emitter (casa switch) */
  function evp(f) { return f.kind === 'webxcp' ? (win.casaTookan && win.unisat && win.unisat.on ? win.unisat : null) : f.p; }
  function getWallet() {
    if (wallet) return locked ? unlock() : Promise.resolve(wallet);
    if (connecting) return connecting;
    return (connecting = waitForXcp(inCasa() && !find() ? 6000 : 2000).then(function (f) {
      if (!f) throw NotFound();
      var x = mk(f), L = f.label;
      return openAcc(x).then(function (r) {
        if (!r.address) throw new Error(L + ' returned no address');
        return x.network().then(function (n) {
          if (n && n !== NET && !(NET !== 'mainnet' && /test|signet/.test(n))) throw new Error(L + ' is on ' + n + ' but this page is on ' + NET + '. Switch one of them.');
          wallet = guard(x); locked = false; setMe(x.address); loadSpent(x.address);
          hook(evp(f)); remember(f.kind); emit();
          return x;
        });
      });
    }).then(function (x) { connecting = null; return x; }, function (e) { connecting = null; throw e; }));
  }
  /* burn-compose-fix (2026-10-24): every network step before the XCP Wallet window has a deadline, so a stalled server can never leave the
   * burn modal on "building..." forever. withTimeout rejects with a plain message; nothing is signed or sent on a timeout. */
  function withTimeout(p, ms, msg, flag) { var t; return Promise.race([Promise.resolve(p), new Promise(function (_, j) { t = setTimeout(function () { var e = new Error(msg); e.timeout = true; if (flag) e[flag] = true; j(e); }, ms); })])
    .then(function (x) { clearTimeout(t); return x; }, function (e) { clearTimeout(t); throw e; }); }
  var FEE_MS = d.feeMs != null ? d.feeMs : 8000, COMPOSE_TOTAL_MS = d.composeTotalMs != null ? d.composeTotalMs : 90000, FRESH_MS = d.freshMs != null ? d.freshMs : 8000; var CHECK_MS = d.checkMs != null ? d.checkMs : 3 * 60e3; /* raid-wallet-slow: longest wait for the pre-sign pet check */ /* burn-stuck-1101 [pt2589u]: was 90 s of 'checking the latest chain data' with no way out; 8 s then a clear stop + Retry (the background re-reads keep going). chores-fresh-1110: that 8 s covers only a read that has not verified yet. Once the servers have answered, a local pet rebuild is not a server timeout; Cancel is the way out. */ /* burn-check-fast: 90 s backstop (was 45 s) */ /* direct-counterparty-api: was 120 s of spinner */
  /* cheaper-fees (owner Oct 27 2026, "cheaper fees asap"): read mempool.space /v1/fees/precise (decimal rates) instead of /v1/fees/recommended
   * (rounded up to whole sat/vB, never below 1). Default = the precise economy rate, or the precise hour rate when that is lower and sane
   * (a number, at least the 0.1 sat/vB relay floor and at least minimumFee). Floor 0.1 sat/vB, no rounding up to 1. If precise fails or looks
   * wrong, fall back to /recommended; if both fail, 2 sat/vB as before. Cached 60 s so a 16-burn chain does not ask 16 times. Fee only, rules unchanged. */
  var FEE_FLOOR = 0.1, FEE_CAP = 500, FEE_FALLBACK = 2, FEE_CACHE_MS = 60000, FEE_KEY = 'xcpets-v2-fee', BURN_VB = 155, BURN_VB_P2PKH = 240, feeCache = null; /* casatookan-wallet: a legacy 1... input is ~148 vB vs ~68 (segwit); Casa Tookan's default address is legacy */
  /* network-fee picker: Economy is the current default (pickFee: the hour rate). Normal = halfHourFee, Fast = fastestFee, Custom = a saved sat/vB.
   * The choice is remembered in this browser. A batch pins the resolved rate so every burn or order in that run uses the same sat/vB. */
  var batchOpen = false, batchPin = null;
  function feeNum(x) { x = Number(x); return isFinite(x) && x > 0 ? x : NaN; }
  /* stuck-burns (Dec 3 2026, "ya cant even play this morning"): the default used to be the LOWER of economyFee and hourFee. mempool.space's
   * precise economyFee is the bottom of the whole backlog (0.2 sat/vB while blocks took 1.2-3.4), so on a busy morning every burn sat
   * unconfirmed for hours (10 burns from 6 wallets, one wallet's 5 chained burns from 13:05 UTC) and players could not play. The default
   * is now hourFee: the cheapest rate that usually confirms within about an hour (6 blocks). On a quiet mempool hourFee is as low as
   * economy (0.1-0.2), so quiet days stay cheap; on a busy one burns still land. economyFee is used only when hourFee is missing. */
  function pickFee(f) { if (!f || typeof f !== 'object') return NaN; var eco = feeNum(f.economyFee), hr = feeNum(f.hourFee), min = feeNum(f.minimumFee);
    var floor = Math.max(FEE_FLOOR, isFinite(min) ? min : FEE_FLOOR), x = isFinite(hr) ? hr : eco;
    if (!isFinite(x)) return NaN; x = Math.max(floor, Math.min(FEE_CAP, x)); return Math.round(x * 1000) / 1000; }
  function feeFloor(f) { var min = f && feeNum(f.minimumFee); return Math.max(FEE_FLOOR, isFinite(min) ? min : FEE_FLOOR); }
  function clampRate(x, floor) { if (!isFinite(x)) return NaN; return Math.round(Math.max(floor, Math.min(FEE_CAP, x)) * 1000) / 1000; }
  /** parseCustom(v, floor) -> {ok, rate} or {ok:false, error}. floor defaults to 0.1. Rejects blank, words, and anything outside floor..500. */
  function parseCustom(v, floor) { floor = isFinite(floor) && floor > 0 ? floor : FEE_FLOOR; var s = String(v == null ? '' : v).trim();
    if (s.indexOf(',') >= 0 && s.indexOf('.') < 0) s = s.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, error: 'Enter a number from ' + floor + ' to 500 sat/vB.' };
    var x = Math.round(Number(s) * 1000) / 1000; if (!isFinite(x) || x <= 0) return { ok: false, error: 'Enter a number from ' + floor + ' to 500 sat/vB.' };
    if (x < floor) return { ok: false, error: 'Minimum is ' + floor + ' sat/vB.' };
    if (x > FEE_CAP) return { ok: false, error: 'Maximum is 500 sat/vB.' };
    return { ok: true, rate: x }; }
  function fieldRate(f, key) { var raw = feeNum(f && f[key]), floor = feeFloor(f); if (!isFinite(raw)) return { rate: NaN, note: '' };
    var c = clampRate(raw, floor), note = raw > FEE_CAP ? 'Capped at 500 sat/vB.' : (c > raw + 1e-9 ? 'Network minimum is ' + floor + ' sat/vB.' : ''); return { rate: c, note: note }; }
  /** pickTier(raw, mode, custom) -> sat/vB. economy = pickFee (unchanged default). Missing Normal/Fast fields fall back to that same default. */
  function pickTier(f, mode, custom) { var floor = feeFloor(f);
    if (mode === 'fast') { var a = fieldRate(f, 'fastestFee'); if (isFinite(a.rate)) return a.rate; a = fieldRate(f, 'halfHourFee'); if (isFinite(a.rate)) return a.rate; return pickFee(f); }
    if (mode === 'normal') { var b = fieldRate(f, 'halfHourFee'); if (isFinite(b.rate)) return b.rate; b = fieldRate(f, 'hourFee'); if (isFinite(b.rate)) return b.rate; return pickFee(f); }
    if (mode === 'custom') { var p = parseCustom(custom, FEE_FLOOR); if (!p.ok) return NaN; return clampRate(p.rate, floor); }
    return pickFee(f); }
  function feeChoice() { var o = null; try { o = JSON.parse(get(FEE_KEY) || ''); } catch (e) { o = null; }
    var m = o && o.m, c = o && o.c != null ? feeNum(o.c) : NaN; if (m !== 'normal' && m !== 'fast' && m !== 'custom') m = 'economy';
    var custom = isFinite(c) && c >= FEE_FLOOR && c <= FEE_CAP ? Math.round(c * 1000) / 1000 : null;
    if (m === 'custom' && custom == null) m = 'economy';
    return { mode: m, custom: custom }; }
  function choiceKey(ch) { ch = ch || feeChoice(); return ch.mode + (ch.mode === 'custom' ? ':' + ch.custom : ''); }
  function setFeeChoice(mode, custom) { var cur = feeChoice(); if (mode !== 'economy' && mode !== 'normal' && mode !== 'fast' && mode !== 'custom') return { ok: false, error: 'Pick Economy, Normal, Fast, or Custom.' };
    var next = { m: mode }; if (cur.custom != null) next.c = cur.custom; if (mode === 'custom') { var floor = feeCache && feeCache.raw ? feeFloor(feeCache.raw) : FEE_FLOOR; var p = parseCustom(custom, floor); if (!p.ok) return p; next.c = p.rate; }
    try { store.setItem(FEE_KEY, JSON.stringify(next)); } catch (e) { return { ok: false, error: 'Could not save the fee choice in this browser.' }; }
    batchPin = null; /* an explicit change applies to the next compose; an open batch re-pins that new rate */
    try { if (win.dispatchEvent && win.CustomEvent) win.dispatchEvent(new win.CustomEvent('xcpets:fee', { detail: feeChoice() })); } catch (e2) { }
    return { ok: true, choice: feeChoice() }; }
  function getFees(path) { return withTimeout(F(CFG.mempoolApi + path).then(function (r) { if (r && r.status && r.status >= 400) throw new Error('fee api ' + r.status); return r.json(); }), FEE_MS, 'fee rate timed out')
    .then(function (f) { var x = pickFee(f); if (!isFinite(x)) throw new Error('fee api gave no usable rate'); return { rate: x, src: path.indexOf('precise') >= 0 ? 'precise' : 'recommended', raw: f }; }); }
  function quoteFrom(raw, src, economy) { var ch = feeChoice(), rate = ch.mode === 'economy' ? economy : pickTier(raw, ch.mode, ch.custom);
    if (!isFinite(rate)) rate = economy; var fr = fieldRate(raw, ch.mode === 'fast' ? 'fastestFee' : ch.mode === 'normal' ? 'halfHourFee' : ''), note = fr.note || '';
    if (ch.mode === 'custom' && ch.custom != null && rate > ch.custom + 1e-9) note = 'Network minimum is ' + feeFloor(raw) + ' sat/vB.';
    return { rate: rate, src: src, raw: raw, tier: ch.mode, custom: ch.custom, floor: feeFloor(raw), cap: FEE_CAP, note: note,
      rates: { economy: economy, normal: pickTier(raw, 'normal', null), fast: pickTier(raw, 'fast', null) } }; }
  function fallbackQuote() { var ch = feeChoice();
    if (ch.mode === 'custom') { var p = parseCustom(ch.custom, FEE_FLOOR); if (p.ok) return { rate: p.rate, src: 'custom', tier: 'custom', custom: p.rate, floor: FEE_FLOOR, cap: FEE_CAP, at: Date.now(), rates: { economy: FEE_FALLBACK, normal: FEE_FALLBACK, fast: FEE_FALLBACK } }; }
    return { rate: FEE_FALLBACK, src: 'fallback', tier: ch.mode === 'custom' ? 'economy' : ch.mode, floor: FEE_FLOOR, cap: FEE_CAP, at: Date.now(), rates: { economy: FEE_FALLBACK, normal: FEE_FALLBACK, fast: FEE_FALLBACK } }; }
  /** feeQuote() -> Promise<{rate, src, tier, at, ...}>, never rejects. A pinned batch returns that same rate until it ends or the player picks again. */
  function feeQuote() { if (batchPin) return Promise.resolve(batchPin.quote); var now = Date.now();
    if (feeCache && now - feeCache.at < FEE_CACHE_MS && feeCache.raw) { if (feeCache.choiceKey === choiceKey() && feeCache.quote) return Promise.resolve(feeCache.quote);
      var q0 = quoteFrom(feeCache.raw, feeCache.src, feeCache.economy); q0.at = feeCache.at; feeCache.choiceKey = choiceKey(); feeCache.quote = q0; return Promise.resolve(q0); }
    return getFees('/v1/fees/precise').catch(function () { return getFees('/v1/fees/recommended'); }).then(function (g) { var q = quoteFrom(g.raw, g.src, g.rate); q.at = Date.now();
      feeCache = { at: q.at, raw: g.raw, src: g.src, economy: g.rate, choiceKey: choiceKey(), quote: q }; return q; }, function () { return fallbackQuote(); }); }
  function feeRate() { if (batchPin) return Promise.resolve(batchPin.rate); return feeQuote().then(function (q) { if (batchOpen) batchPin = { rate: q.rate, quote: q }; return q.rate; }); }
  /** feeBatchBegin([force]) pins one rate for every later compose until feeBatchEnd. force refreshes from the current choice. */
  function feeBatchBegin(force) { batchOpen = true; if (batchPin && !force) return Promise.resolve(batchPin.quote); batchPin = null;
    return feeQuote().then(function (q) { batchPin = { rate: q.rate, quote: q }; return q; }); }
  function feeBatchEnd() { batchOpen = false; batchPin = null; }
  function feePinned() { return batchPin ? batchPin.quote : null; }
  /** feeEstimate(n, rate[, vb]) -> estimated sats for n burns at rate (about BURN_VB vB each: 1 input, OP_RETURN, change) */
  function burnVb() { return wallet && wallet.w.kind === 'webxcp' && /^1/.test(wallet.address || '') ? BURN_VB_P2PKH : BURN_VB; }
  function feeEstimate(n, rate, vb) { return Math.ceil((vb || burnVb()) * Number(rate || 0)) * Math.max(1, n || 1); }
  function rateText(r) { r = Number(r); return (r >= 10 ? String(Math.round(r)) : String(Math.round(r * 1000) / 1000)) + ' sat/vB'; }
  /** feeInfo(res, rate): the chosen rate and the fee of the composed transaction, shown before every signing */
  function feeInfo(res, rate) { var es = res && res.signed_tx_estimated_size, vb = es && Number(es.vsize || es.adjusted_vsize), sats = res && Number(res.btc_fee);
    if (!isFinite(sats) || sats < 0) sats = feeEstimate(1, rate, vb > 0 ? vb : null); return { rate: rate, sats: sats, vsize: vb > 0 ? vb : null, text: 'network fee ' + fmtSats(sats) + ' sats at ' + rateText(rate) }; }
  /* stuck-burns speed-up (Dec 3 2026): burns sent at 0.2 sat/vB sat unconfirmed for hours and the next burn could only build on their unconfirmed
   * change. When a burn IS built on unconfirmed coins (res._unconf: 'Try anyway' or the feed chain), it pays enough fee for the whole waiting
   * chain to reach the chosen rate (child pays for parent, CPFP): childRate = (rate x (parents vB + child vB) - parents' fees) / child vB.
   * Parents and their ancestors come from mempool.space (/tx/:id, /v1/cpfp/:id). Capped at BUMP_MAX_SATS extra and FEE_CAP; any read that
   * fails = no bump (the burn goes at the normal rate). Fee only: the burn itself, its tag and amount are unchanged. */
  var BUMP_MAX_SATS = 20000;
  function getJson(path) { return withTimeout(F(CFG.mempoolApi + path).then(function (r) { if (!r || (r.status && r.status >= 400)) throw new Error('HTTP ' + (r && r.status)); return r.json(); }), FEE_MS, 'mempool read timed out'); }
  function bumpFor(res, rate) {
    if (!res || !res._unconf || !res.rawtransaction || !(rate > 0) || !CFG.mempoolApi) return Promise.resolve(null);
    var ids; try { ids = decodeTx(res.rawtransaction).ins.map(function (u) { return u.split(':')[0]; }); } catch (e) { return Promise.resolve(null); }
    var seen = {}, list = [];
    function add(t) { if (!t || !t.txid || seen[t.txid] || !(t.weight > 0) || !(t.fee >= 0)) return; seen[t.txid] = 1; list.push({ vb: t.weight / 4, fee: Number(t.fee) }); }
    return Promise.all(ids.map(function (id) { return getJson('/tx/' + id).then(function (t) { if (!t || !t.status || t.status.confirmed) return;
      add({ txid: id, weight: t.weight, fee: t.fee }); return getJson('/v1/cpfp/' + id).then(function (c) { ((c && c.ancestors) || []).forEach(add); }); }); })).then(function () {
      if (!list.length) return null;
      var es = res.signed_tx_estimated_size, cvb = Number(es && (es.vsize || es.adjusted_vsize)) || burnVb(), pvb = 0, pfee = 0;
      list.forEach(function (x) { pvb += x.vb; pfee += x.fee; });
      if (pfee >= rate * pvb) return null; /* the waiting burns already pay this rate */
      var want = (rate * (pvb + cvb) - pfee) / cvb, cap = Math.min(FEE_CAP, rate + BUMP_MAX_SATS / cvb), r2 = Math.ceil(Math.min(want, cap) * 1000) / 1000;
      if (!(r2 > rate * 1.02)) return null;
      return { rate: r2, n: list.length, extra: Math.round((r2 - rate) * cvb), full: want <= cap };
    }, function () { return null; }); }
  function fmtSats(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /* Callers that pass no progress callback (shop, quests, gifts, looks, deeds) get the same line as a toast, right before the XCP Wallet window. */
  function feeToast(info, what) { try { var D = win.document, t = D && D.getElementById('toasts'); if (!t) return; var x = D.createElement('div'); x.className = 'toast'; x.setAttribute('role', 'status');
    x.textContent = '⛽ ' + (what ? what + ': ' : '') + info.text + '. Approve it in ' + label() + '.'; t.appendChild(x); setTimeout(function () { if (x.parentNode) x.parentNode.removeChild(x); }, 8000); } catch (e) { } }
  /* compose-own-node (Dec 7 2026, Evan at Gooby's: "api seems down"): both public Core nodes answered 503 'counterparty_temporarily_unavailable'
   * to compose while the game's own node (node.xcpets.fun/v2, the owner's Counterparty node behind the read cache) was fine, so every burn on
   * every page failed. The public nodes stay first; the game's own node is now the LAST resort, reached only after both of them failed with a
   * retryable error (503 / 429 / timeout / no answer). A real answer such as "balance insufficient" still stops at the first node. Safe
   * because checkComposeResult decodes every composed tx here and fails closed whichever node built it. Its 15 s answer cache is harmless:
   * a different burn is a different URL, and after a burn its coins are excluded (exclude_utxos), which changes the URL too. */
  function ownNode() { if (NET !== 'mainnet') return null; var r = [].concat(CFG.read || []).filter(function (u) { return /^https:\/\/node\.xcpets\.fun\/v2\/?$/i.test(String(u || '')); }); return r.length ? String(r[0]).replace(/\/$/, '') : null; }
  function busyNode(e) { return /unavailable|not ready|catching up|timed? ?out|abort|rate.?limit|too many|HTTP (429|50[234])|no response|network|failed to fetch|load failed/i.test(String(e || '')); }
  function composeNodes() { var pub = (CFG.composeList && CFG.composeList.length ? CFG.composeList : [CFG.compose]).filter(function (u) { u = String(u || ''); return u && !/xcp\.fun/i.test(u) && !/node\.xcpets\.fun/i.test(u); }), own = ownNode();
    if (own && pub.length) pub = pub.concat([own]); return pub; } /* public Core nodes first; the game's own node last (never api.xcp.fun) */
  /** whole-XCPETS amount as the decimal string BurnCore.toRaw expects (v2 release = 0.00000001 would stringify as 1e-8) */
  function amt(a) { return typeof a === 'number' ? a.toFixed(8).replace(/\.?0+$/, '') : String(a); }
  function composeUrl(me, plan, fee, base) { return BurnCore.composeUrl(base, me, { asset: CFG.asset, quantityRaw: BurnCore.toRaw(amt(plan.amount)), tag: plan.tag, satPerVbyte: fee }); }
  function chainOpts(mode) { if (bumpRep) return '&inputs_set=' + encodeURIComponent(bumpRep.ins.join(',')) + '&allow_unconfirmed_inputs=true'; /* speed-up: the stuck burn's own coins, so the new copy replaces it */
    var ex = live(); if (mode === 'change' && lastChange) return '&inputs_set=' + encodeURIComponent(lastChange.u) + '&allow_unconfirmed_inputs=true';
    return (ex.length ? '&exclude_utxos=' + encodeURIComponent(ex.join(',')) : '') + (mode === 'unconf' ? '&allow_unconfirmed_inputs=true' : ''); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function composeAt(me, plan, fee, onTry, g0) {
    if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err());
    if (g0 == null) g0 = cancelGen;
    var raw = BurnCore.toRaw(amt(plan.amount)), exp = { address: me, quantityRaw: raw, tag: plan.tag, satPerVbyte: fee }, urls = composeNodes(), errs = [], stops = [];
    /* compose-failover-1110: Cancel aborts the request in flight. A hang fails over to the other public Core node immediately.
     * A 429 or 503 gets one short retry on the node that answered, then the other node. Not three exponential waits. */
    function stopAll() { stops.splice(0).forEach(function (fn) { try { fn(); } catch (e) { if (typeof xcErr === 'function') xcErr('wallet.cb', e); } }); }
    cancelWait.push(stopAll);
    function unhook(p) { return p.then(function (x) { var i = cancelWait.indexOf(stopAll); if (i >= 0) cancelWait.splice(i, 1); return x; }, function (e) { var i = cancelWait.indexOf(stopAll); if (i >= 0) cancelWait.splice(i, 1); throw e; }); }
    function call(i, mode, tries) {
      tries = tries || 0;
      if (g0 !== cancelGen) return Promise.reject(cancelErr());
      var url = composeUrl(me, plan, fee, urls[i]) + chainOpts(mode), unconf = mode === 'change' || mode === 'unconf';
      var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ac && setTimeout(function () { try { ac.abort(); } catch (e) {} }, COMPOSE_MS);
      stops.push(function () { try { if (ac) ac.abort(); } catch (e) {} if (t) clearTimeout(t); });
      var bodyT = null; /* burn-compose-fix: the abort timer also covers reading the body (a stalled body used to hang forever) */
      var body = function (r) { return new Promise(function (res, rej) { bodyT = setTimeout(function () { var e6 = new Error('timed out after ' + COMPOSE_MS / 1000 + ' s reading the reply'); e6.retryable = true; rej(e6); }, COMPOSE_MS); Promise.resolve(r.json()).then(res, function (e) { var e7 = new Error('unreadable reply (' + ((e && e.message) || 'bad JSON') + ')'); e7.retryable = true; rej(e7); }); }).then(function (x) { clearTimeout(bodyT); return x; }, function (e) { clearTimeout(bodyT); throw e; }); };
      return F(url, ac ? { signal: ac.signal } : {}).then(function (r) { if (t) clearTimeout(t); if (g0 !== cancelGen) throw cancelErr();
        /* api-hardening: 503 = node not ready / catching up, 409 = a pending transaction in the node's mempool conflicts. Try the other public node now; do not sit on this one. */
        if (r.status === 503 || r.status === 409) return body(r).then(null, function () { return null; }).then(function (jj) { var nm = jj && jj.error ? (typeof jj.error === 'string' ? jj.error : JSON.stringify(jj.error)) : '';
          var e9 = new Error(r.status === 409 ? 'A pending transaction conflicts with this one (HTTP 409' + (nm ? ': ' + nm : '') + '). Wait for it to confirm, then try again.' : 'The Counterparty node is not ready or still catching up (HTTP 503' + (nm ? ': ' + nm : '') + ').'); e9.retryable = true; e9.http = r.status; throw e9; });
        if (r.status === 429 || r.status >= 500) { var e5 = new Error('node error HTTP ' + r.status + (r.status === 429 ? ' (rate limited)' : '')); e5.retryable = true; e5.http = r.status; throw e5; } return body(r); }, function (e) {
        if (t) clearTimeout(t); if (g0 !== cancelGen) throw cancelErr(); var e2 = new Error(e && e.name === 'AbortError' ? 'timed out after ' + COMPOSE_MS / 1000 + ' s' : 'no response (' + ((e && e.message) || 'network error') + '; offline, blocked, or a rate limit without CORS)'); e2.retryable = true; throw e2; })
        .then(function (j) {
          if (g0 !== cancelGen) throw cancelErr();
          if (!j || typeof j !== 'object') { var e8 = new Error('empty reply'); e8.retryable = true; throw e8; }
          if (j.error) { var e3 = new Error(typeof j.error === 'string' ? j.error : JSON.stringify(j.error)); e3.retryable = /unsupported node operation|not ready|unavailable/i.test(e3.message); throw e3; }
          if (onTry) onTry(i + 1, urls.length, 'check'); var chk; try { chk = BurnCore.checkComposeResult(j.result, exp); } catch (ce) { chk = { ok: false, problems: ['safety check error: ' + ((ce && ce.message) || ce)] }; } if (!chk.ok) { var e4 = new Error('Safety check stopped this burn before signing (nothing was signed or sent): ' + chk.problems.join(', ')); e4.retryable = true; throw e4; }
          j.result._url = url; if (unconf) j.result._unconf = true; return j.result;
        }).catch(function (e) { if (e && e.cancelled) throw e; if (g0 !== cancelGen) throw cancelErr();
          if (e.retryable && e.http && e.http !== 409 && tries < 1) return sleep(BACKOFF).then(function () { return call(i, mode, tries + 1); }); throw e; });
    }
    function friendly(e) {
      var m = e.message;
      if (/utxo|insufficient.*btc|not enough|inputs/i.test(m)) m = 'Not enough spendable BTC to pay the network fee (or your last burn is still unconfirmed). Wait for it to confirm or add a little BTC. Node said: ' + e.message;
      else if (/balance|insufficient/i.test(m)) m = 'Not enough XCPETS for this burn. Node said: ' + e.message;
      return new Error(m);
    }
    /* build 2: our earlier burns are still unconfirmed -> stop instead of clearing exclusions (that would double-spend their inputs) */
    function waitErr() { var e = new Error('Burn N is waiting to confirm. Wait about one block, then press Continue.'); e.waitConfirm = true; return e; }
    function host(u) { return String(u).replace(/^https?:\/\//, '').replace(/\/.*$/, ''); }
    var chained = !!(live().length || lastChange), plainRetry = false, allowUnconf = tryOnce || !!(lastChange && pendingChain() < CHAIN_CAP); tryOnce = false; /* feed-chain: build on our own last burn's change */
    function go(i) {
      if (g0 !== cancelGen) return Promise.reject(cancelErr());
      if (i >= urls.length) {
        if (chained && !plainRetry) { if (pendingChain() > 0) throw waitErr(); plainRetry = true; chainClear(); errs.push('retrying without coin exclusions'); return go(0); }  /* hotfix-compose: one clean retry (never while our own burns are unconfirmed) */
        return Promise.reject(new Error('Could not build your burn: every Counterparty node failed. ' + errs.join(' · ')));
      }
      if (onTry) onTry(i + 1, urls.length);
      return call(i, false).catch(function (e) {
        if (e && e.cancelled) throw e;
        if (!e.retryable && /utxo|insufficient.*btc|not enough|no .*inputs|unconfirmed/i.test(e.message) && !allowUnconf) {
          /* burn-wait-confirm: no confirmed coin left. Stop with the wait note (nothing composed on unconfirmed change) unless 'Try anyway'. */
          if (chained && !plainRetry) { if (pendingChain() > 0) throw confirmErr(); plainRetry = true; chainClear(); return call(i, false).catch(function (e3) { if (!e3.retryable && /utxo|insufficient.*btc|not enough|no .*inputs|unconfirmed/i.test(e3.message)) return waitOrFee(me, e3, friendly); throw friendly(e3); }); }
          /* money-path #6 (Dec 3 2026): "still confirming" only when a burn of this wallet is on its way or mempool.space shows an
           * unconfirmed coin; a wallet with no spendable BTC at all gets the fee message (it used to be told to wait for a burn it never sent) */
          return waitOrFee(me, e, friendly); }
        if (!e.retryable && /utxo|insufficient.*btc|not enough|no .*inputs|unconfirmed/i.test(e.message)) return (lastChange ? call(i, 'change').catch(function () { return call(i, 'unconf'); }) : call(i, 'unconf')).catch(function (e2) {
          if (chained && !plainRetry) { if (pendingChain() > 0) throw waitErr(); plainRetry = true; chainClear(); return call(i, false).catch(function (e3) { throw friendly(e3); }); } throw friendly(e2); });
        if (e.retryable) { errs.push(host(urls[i]) + ': ' + e.message); return go(i + 1); }
        throw friendly(e);
      });
    }
    return unhook(withTimeout(go(0), COMPOSE_TOTAL_MS, 'Could not build your burn within ' + Math.round(COMPOSE_TOTAL_MS / 1000) + ' s: the Counterparty nodes are slow or rate-limiting right now. Nothing was signed or sent. Wait a minute, then press Continue.' + (errs.length ? ' (' + errs.join(' · ') + ')' : ''), 'composeTimeout'));
  }
  /** send(plan {tag, amount, label}, viewedAddr) -> Promise<{txid, composed}>: connect, compose (live flow), wallet signs + broadcasts. */
  /* site-fast-reread: pressed while the page still shows the saved copy -> wait for the chain re-read (V2Mock.whenFresh), then go on only if the
   * burns + sale data are unchanged; otherwise stop with nothing sent so the player looks again. The verified gate inside is unchanged. */
  /* burn-stale-fix (2026-10-24): the old check stopped on ANY new burn by anyone (row count changed), so the first press after a page load
   * from the saved copy almost always stopped. Now, when new activity came in, recheck(snap) (from the page) re-judges THIS burn against the
   * fresh, verified replay: the same pets, owner, costs and balance -> go on; something that matters changed -> stop with what changed.
   * No recheck given -> the old strict stop. send0's verified gate still runs after this. */
  function staleErr(why) { var e = new Error(why ? 'New chain activity just came in: ' + why + '. Nothing was sent. Check it and press again.' : 'New chain activity just came in, so we double-checked. Nothing was sent. Press again.'); e.stale = true; return e; }
  /* boot-from-cache (Oct 31 2026): also while the page shows a provisional saved world or the fresh replay is still being built (V2Mock.updating()):
   * whenFresh then waits for the fresh world and answers same:false if it differs from the one the action was built from (recheck or stop). */
  function upd() { try { return !!(window.V2Mock && window.V2Mock.updating && window.V2Mock.updating()); } catch (e) { return false; } }
  /* Lean pages (Dec 4 2026, js/xcp-lean.js): a page that never loads the whole game has no V2Mock. Its state and its trusted check (the
   * game server's POST /xp/v1/check) come from XcpLean instead, and every burn goes through the same send0 + sign gate below. A lean page
   * with no answer from the server refuses (nothing signed): it never signs without a judge. */
  function mockState() { try { if (window.V2Mock && window.V2Mock.state) return window.V2Mock.state(); return win.XcpLean && win.XcpLean.walletState ? win.XcpLean.walletState() : null; } catch (e) { return null; } }
  function planChecker() { if (window.V2Split && V2Split.checkPlans) return V2Split; var L = win.XcpLean; return !window.V2Mock && L && L.checkPlans ? L : null; }
  /* ONE SIGN GATE (Dec 3 2026, Jake: "We cannot have these issues anymore. Please find a way to fix all future bugs that haven't happened").
   * Three bugs reached players on one day, each a different screen but the same kind of hole: a burn was signed while the page was wrong
   * about something it never double-checked. Burns sat for hours at 0.2 sat/vB (the fee picker chose the bottom of the backlog); a big wallet's
   * Ark showed 500,000 instead of 62,500 (prices worked out at block 0 while loading, the Nov 23 Shock Box bug's root); a halo slider sold
   * 8,625 XCPETS with no cost shown. So every burn and every order now passes ONE last check right before the wallet window, on every page:
   *   block   the game knows the current block (never block 0 / a loading placeholder)
   *   judge   a trusted check (the game server, this device's full replay, or this full page's verified world) approved this exact burn,
   *           at most GATE_LAG blocks behind Bitcoin. The judge runs the real rules (sendBlock: the dry run at the next block, the overpay
   *           check, starving pets), so a price worked out at the wrong block is refused even when the screen showed it.
   *   fee     an automatic network fee is never below about the hour rate the mempool reports (burns that would sit for hours) and never
   *           far above its fastest rate; a saved Custom fee far below the hour rate is stopped with a plain way out.
   * It never changes a burn; it refuses with a plain message, nothing signed, and reports the refusal (xcErr 'signgate.<code>'), so a
   * refusal that many players hit reaches Jake as a page alert. Other checks belong here, in signGate, never in a second gate.
   * Test: node tools/sign-gate-test.js (each of today's three bugs is replayed against it). */
  var GATE_MIN_TIP = 970000, GATE_LAG = 1, GATE_LOW = 0.8, GATE_CUSTOM_LOW = 1 / 3, GATE_HIGH = 2, GATE_RAW_MS = 60000, gateRaw = null;
  /* Dec 3 2026 replay audit (truth check B2): when mempool.space could not be read, gateMarket answered null and the gate skipped the whole
   * fee check, so a saved 0.1 sat/vB Custom fee (the Dec 3 stuck-burns fee) went through. A failed read is never "all clear": the gate uses the
   * last market it saw in this browser (up to GATE_KEEP_MS old), and with none at all it still stops a fee below the automatic fallback. */
  var GATE_KEEP_MS = 6 * 3600e3, GATE_MKT_KEY = 'xcpets-v2-fee-market';
  function gateKeep(raw) { try { if (store) store.setItem(GATE_MKT_KEY, JSON.stringify({ at: Date.now(), raw: raw })); } catch (e) { } }
  function gateKept() { try { var j = store && JSON.parse(store.getItem(GATE_MKT_KEY) || 'null'); if (j && j.raw && Date.now() - j.at < GATE_KEEP_MS) return j.raw; } catch (e) { } return null; }
  function gateMarket() { var now = Date.now(); if (gateRaw && now - gateRaw.at < GATE_RAW_MS) return Promise.resolve(gateRaw.raw);
    if (feeCache && feeCache.raw && now - feeCache.at < GATE_RAW_MS) return Promise.resolve(feeCache.raw);
    return getFees('/v1/fees/precise').catch(function () { return getFees('/v1/fees/recommended'); }).then(function (g) { gateRaw = { at: Date.now(), raw: g.raw }; gateKeep(g.raw); return g.raw; },
      function () { var k = gateKept(); return k ? Object.assign({ unread: true }, k) : { unread: true, none: true }; }); }
  function gateNo(code, text) { return { code: code, text: text }; }
  function fmtN(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /** signGate(c) -> null (go) or {code, text} (refuse). Pure. c: { prod, kind 'burn'|'dex', tip, chainTip, judge {tip, by}, rate, tier, raw } */
  /* NO FREE PET (Dec 7 2026, Jake: the Spam City List pop-up said "give the token, get 0 XCPETS" with the price box empty). A DEX order that
   * gives a pet token (A + 17-20 digits) must ask a whole price of at least the game's minimum in XCPETS or XCP, or anyone could take the
   * pet for nothing on the DEX (the rules would not even count it as a listing). Checked at the start of sendDex and again in signGate. */
  function orderWhy(o) { if (!o || o.kind !== 'order' || !/^A[1-9][0-9]{16,19}$/.test(String(o.give_asset || ''))) return null;
    var R = win.V2Rules, MIN = (R && R.SALE_MIN) || { XCPETS: 1e8, XCP: 1000 }, q = Number(o.get_quantity);
    if (!MIN[o.get_asset]) return 'A pet token can only be listed for XCPETS or XCP. Nothing was signed.';
    if (!(q >= MIN[o.get_asset]) || q !== Math.floor(q)) return 'This listing has no price (or one below the minimum of ' + (o.get_asset === 'XCP' ? '0.00001 XCP' : '1 XCPETS') + '), so it would give the pet away. Nothing was signed. Type a price, then press the button again.';
    if (Number(o.give_quantity) !== 1) return 'A listing gives exactly 1 pet token. Nothing was signed.';
    return null; }
  /* Dec 7 2026 (Jake: "this pop up in the spamcity is unresponsive"): the Spam City List sheet (js/v2-sales.js sellPrice, a rules file, so
   * this lives here) switches its window button off while the price box is empty, and on again only at the box's change event (leaving it).
   * A tap on a switched-off button is never seen, so the first tap after typing a price did nothing. The button now follows every keystroke
   * (same test as the sheet: whole 1e-8 units, at least the minimum); the tap then redraws with the typed price as before, and orderWhy still
   * refuses a listing with no price. */
  function sheetPriceOk(str, asset) { str = String(str == null ? '' : str).trim(); var m = /^(\d{1,12})(?:\.(\d{0,8}))?$/.exec(str) || /^()\.(\d{1,8})$/.exec(str); if (!m) return false;
    var q = Number(m[1] || 0) * 1e8 + Number(((m[2] || '') + '00000000').slice(0, 8)), R = win.V2Rules, MIN = (R && R.SALE_MIN) || { XCPETS: 1e8, XCP: 1000 }; return !!MIN[asset] && q >= MIN[asset]; }
  try { if (win.document && win.document.addEventListener) win.document.addEventListener('input', function (e) { var t = e && e.target; if (!t || t.id !== 'shSticker') return;
    var d = win.document, a = d.getElementById('shAsset'), ok = sheetPriceOk(t.value, a && a.value || 'XCPETS'); ['shGo', 'shTie'].forEach(function (id) { var b = d.getElementById(id); if (b) b.disabled = !ok; }); }, true); } catch (e) { }
  function signGate(c) { c = c || {}; var ow = c.kind === 'dex' ? orderWhy(c.order) : null; if (ow) return gateNo('price', ow); if (!c.prod) return null;
    var tip = Number(c.tip) || 0, ch = Number(c.chainTip) || 0, j = c.judge || null, jt = j ? Number(j.tip) || 0 : 0, top = Math.max(tip, ch, jt);
    if (!(tip >= GATE_MIN_TIP)) return gateNo('block', 'The game has not read the latest Bitcoin block yet, so prices on this page could be wrong. Nothing was signed. Wait a moment, then press Retry.');
    if (c.kind !== 'dex') {
      if (!j) return gateNo('judge', 'This burn was not checked against the game rules yet. Nothing was signed. Press Retry.');
      if (!(jt >= GATE_MIN_TIP)) return gateNo('judge', 'The safety check did not say which block it checked this burn at, so the price could be wrong. Nothing was signed. Press Retry.');
      if (top - jt > GATE_LAG) return gateNo('behind', 'The safety check on this burn is ' + (top - jt) + ' blocks behind Bitcoin (checked at block ' + fmtN(jt) + ', the chain is at ' + fmtN(top) + '), so prices or pets may have changed. Nothing was signed. Press Retry in a moment.');
    }
    var rate = Number(c.rate), raw = c.raw && !c.raw.none ? c.raw : null, hr = raw && feeNum(raw.hourFee), fast = raw && feeNum(raw.fastestFee), min = raw && feeNum(raw.minimumFee);
    /* red team #6: an answer with no hourFee skipped every fee check (0.2 sat/vB reached the wallet): the next slower rate stands in, and an
     * answer with no usable rate at all counts as unread */
    if (raw && !isFinite(hr)) { hr = feeNum(raw.halfHourFee); if (!isFinite(hr)) hr = feeNum(raw.economyFee); if (!isFinite(hr)) raw = null; }
    var unread = !!(c.raw && (c.raw.none || !raw));
    if (!(rate > 0) || !isFinite(rate)) return gateNo('fee', 'The network fee for this could not be worked out. Nothing was signed. Press Retry.');
    if (unread && rate < FEE_FALLBACK - 1e-9) return gateNo('fee-unread', 'The network fee rate could not be read right now, and the fee picked for this (' + rateText(rate) + ') is low enough that it could sit unconfirmed for hours. Nothing was signed. Pick Economy in the fee picker or press Retry in a minute.');
    if (raw && isFinite(hr)) { var need = Math.max(hr, isFinite(min) ? min : 0);
      if (c.tier === 'custom') { if (need >= 1 && rate < need * GATE_CUSTOM_LOW) return gateNo('fee-custom', 'Your saved Custom network fee (' + rateText(rate) + ') is far below what Bitcoin needs to confirm within about an hour right now (' + rateText(need) + '), so this could sit unconfirmed for hours or days. Nothing was signed. Pick Economy in the fee picker (or a higher Custom fee) and press Retry.'); }
      else if (rate < need * GATE_LOW - 1e-9) { batchPin = null; feeCache = null; return gateNo('fee-low', 'The network fee picked for this (' + rateText(rate) + ') is below what Bitcoin needs to confirm within about an hour right now (' + rateText(need) + '), so it could sit unconfirmed for hours. Nothing was signed. Press Retry to use the current rate.'); }
      if (c.tier !== 'custom' && isFinite(fast) && rate > Math.max(fast * GATE_HIGH, fast + 5)) { batchPin = null; feeCache = null; return gateNo('fee-high', 'The network fee picked for this (' + rateText(rate) + ') is far above the fastest rate Bitcoin needs right now (' + rateText(fast) + '). Nothing was signed. Press Retry to use the current rate.'); } }
    return null; }
  function gateErr(no) { var e = new Error(no.text); e.gate = no.code; e.retry = no.code !== 'reload'; if (no.code === 'reload') e.reload = true; e.unverified = no.code === 'block' || no.code === 'judge' || no.code === 'behind';
    try { if (typeof xcErr === 'function') xcErr('signgate.' + no.code, new Error(no.code + ': ' + no.text.slice(0, 160))); } catch (x) { }
    try { var VM = win.V2Mock; if (e.unverified && VM && typeof VM.whenFresh === 'function') VM.whenFresh().then(null, function () {}); } catch (x2) { } /* start the re-read the Retry needs */
    return e; }
  /** the gate with the market read: Promise that rejects with the refusal, or resolves */
  function gateCheck(kind, judge, fee, order) { var VS = mockState(); if (!(VS && VS.prod)) return Promise.resolve();
    var ch = feeChoice(); return Promise.all([gateMarket(), codeFresh()]).then(function (got) { var raw = got[0];
      var no = got[1] || signGate({ prod: true, kind: kind, tip: VS.tip, chainTip: VS.chainTip, judge: judge, rate: fee, tier: ch.mode, raw: raw, order: order });
      if (no) throw gateErr(no); }); }
  /* stale tab (Dec 3 2026 evening): the 0.2 sat/vB fee fix went live at 17:26 UTC, yet burns kept going out at 0.2-0.24 from tabs opened in the
   * morning (13 burns from 6 wallets stuck, one 11 h). A fix to signing never reached a page that was already open. Before signing, the gate
   * reads this page's live HTML (at most every 2 minutes) and compares the version tokens of the files that build and judge a burn
   * (this file, the rules, the chain reader). Different = this tab runs old code: refuse with 'reload'. A failed read never blocks a burn. */
  var FRESH_FILES = ['v2-wallet.js', 'v2-rules.js', 'v2-chain.js'], CODE_FRESH_MS = 120000, freshMemo = null;
  function tokenIn(html, f) { var m = new RegExp('js/' + f.replace(/[.]/g, '\\.') + '\\?v=([0-9A-Za-z]+)').exec(String(html || '')); return m ? m[1] : null; }
  function ownTokens() { var o = {}, d0 = win.document, list; try { list = d0 && d0.querySelectorAll ? d0.querySelectorAll('script[src]') : []; } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) { var src = String(list[i].getAttribute ? list[i].getAttribute('src') : list[i].src || ''); FRESH_FILES.forEach(function (f) { var t = tokenIn(src, f); if (t && !o[f]) o[f] = t; }); }
    return o; }
  function codeFresh() { var now = Date.now(); if (freshMemo && now - freshMemo.at < CODE_FRESH_MS) return Promise.resolve(freshMemo.no);
    var mine = ownTokens(), loc = win.location; if (!Object.keys(mine).length || !loc || !loc.pathname || !/^https?:$/.test(loc.protocol || '')) return Promise.resolve(null);
    return withTimeout(Promise.resolve(F(loc.pathname + '?fresh=' + now, { cache: 'no-store' })).then(function (r) { return r && r.ok !== false && r.text ? r.text() : ''; }), 5000, 'page read timed out').then(function (html) {
      var old = FRESH_FILES.filter(function (f) { var t = tokenIn(html, f); return mine[f] && t && t !== mine[f]; });
      var no = old.length ? gateNo('reload', 'XCPETS was updated since this page was opened (' + old.join(', ') + '), and this tab still runs the old version. Nothing was signed. Reload the page, then burn again.') : null;
      freshMemo = { at: Date.now(), no: no }; return no; }, function () { return null; }); }
  /** the trusted judge on a full page: this page's own verified world runs the real rules on this exact burn (every caller, not only the
   * confirm sheet: the shop, quests, looks, deeds, the Pantheon and the altar used to send without it). -> {tip, by} or throws. */
  function pageJudge(plan, me) { var VS = mockState(), M = win.V2Mock, R = win.V2Rules, w = null;
    try { w = M && M.world ? M.world() : null; } catch (e0) { w = null; }
    if (!w || w.pending || !w.byId || !(VS && VS.verified) || VS.provisional) { var el = new Error('Your pets are still loading, so this burn can not be checked yet. Nothing was signed. Wait a moment, then press Retry.'); el.unverified = true; el.retry = true; el.gate = 'loading'; return { err: el }; }
    var tip = Math.max(Number(w.tip) || 0, Number(VS.tip) || 0);
    if (!R || typeof R.sendBlock !== 'function') return { err: gateErr(gateNo('judge', 'The game rules did not load on this page, so this burn can not be checked. Nothing was signed. Reload the page.')) };
    var pend = []; try { pend = (M.myPending ? M.myPending(me) : []).map(function (x) { return x.tag; }); } catch (e1) { pend = []; }
    var why; try { why = R.sendBlock(w, plan, tip, { me: me, pending: pend }); } catch (e2) { return { err: gateErr(gateNo('judge', 'The safety check hit an error on this burn (' + String(e2 && e2.message || e2).slice(0, 100) + '). Nothing was signed. Reload the page and try again.')) }; }
    if (why) { presignNote(plan, why); var e3 = new Error(String(why) + '. Nothing was signed.'); e3.retry = false; e3.gate = 'rules'; return { err: e3 }; }
    return { judge: { tip: Number(w.tip) || tip, by: 'page' } }; }
  /* chores-fresh-1110: FRESH_MS is only for a read that has not verified. After S.verified, the rest is this device rebuilding pets.
   * That wait is not "the servers did not answer". Cancel (cancelP) still stops a burn that has not reached the wallet. */
  var FRESH_SERVER = 'The Counterparty servers did not answer in time, so the safety check on your pet numbers could not finish. Nothing was signed or sent. Press Retry in a moment.';
  function freshGate(p, onTry, regStop) { var timer, settled = false, noted = false, reject, t0 = Date.now();
    function stop() { settled = true; if (timer) clearTimeout(timer); }
    if (regStop) regStop(stop);
    function arm(ms) { if (timer) clearTimeout(timer); if (!settled) timer = setTimeout(tick, ms); }
    function tick() { if (settled) return; var VS = mockState();
      if (VS && VS.verified) { if (upd() && !noted) { noted = true; if (onTry) onTry(0, 0, 'world'); } arm(400); return; }
      if (Date.now() - t0 < FRESH_MS) { arm(200); return; }
      var e = new Error(FRESH_SERVER); e.timeout = true; e.unverified = true; e.retry = true; stop(); reject(e); }
    var cap = new Promise(function (_, j) { reject = j; arm(200); });
    return Promise.race([Promise.resolve(p).then(function (x) { stop(); return x; }, function (e) { stop(); throw e; }), cap]); }
  /* burn-stuck-1101: cancel() (the sheet's Cancel) drops every burn that has not reached the wallet window yet; nothing is signed or sent. */
  /* Dec 3 2026 replay audit (red team #5): a wallet window that never answered + Cancel kept the signing lock for LOCK_MS (10 min), so every
   * burn said "an XCP Wallet window is already open" though none was. Cancel lets go of it; a window really still open answers the next
   * request with its own "busy" (-32005), which says the same thing. */
  var cancelGen = 0, cancelWait = []; function cancel() { cancelGen++; signing = 0; inflight = {}; var w = cancelWait; cancelWait = []; w.forEach(function (f) { try { f(); } catch (e) { if (typeof xcErr === 'function') xcErr('wallet.cb', e); } }); }
  function cancelP() { return new Promise(function (_, rej) { cancelWait.push(function () { rej(cancelErr()); }); }); }
  function cancelErr() { var e = new Error('Cancelled. Nothing was signed or sent.'); e.cancelled = true; e.retry = true; return e; }
  /* Dec 3 2026 replay audit (red team #4): quests, the shop, looks and deeds close their sheet and wait for the check before signing (up to
   * CHECK_MS on a fast page) with nothing on screen, and the signing lock was only taken after that check, so a second tap ran a second check
   * and could open a second wallet window for the same burn. The same burn (tag + amount) can now be on its way only once per tab. */
  var inflight = {};
  /* Big-burn ask for EVERY burn (Dec 4 2026, flow audit + red-team replay): the confirm sheet's 'Yes, burn N' second tap (js/v2.js confirmPlans)
   * only covered burns that go through that sheet; the altar, quests, Pantheon, looks, the market and deeds call send() directly and stayed one
   * tap. Here, before anything else, a burn of BIG_MIN+ XCPETS that is BIG_SHARE+ of the wallet (V2Spend.big, js/v2-spend.js) asks once more.
   * Burns sent one after another (a look picker's chain, five quest taps) count together over BIG_RUN_MS, so a run of small burns that adds up
   * to a big one asks too. A sheet that already asked marks its plans bigOk and is never asked twice; a 'yes' starts a new run. Display only. */
  var BIG_RUN_MS = 10 * 60e3, bigRun = [];
  function bigRunSum(now) { bigRun = bigRun.filter(function (x) { return now - x.at < BIG_RUN_MS; }); return bigRun.reduce(function (a, x) { return a + x.amount; }, 0); }
  function fmtX(n) { n = Number(n) || 0; return n.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 0 : 3 }); }
  /* the ask is an in-page sheet, never the browser's confirm(): native dialogs read badly on phones and some wallet in-app browsers block or
   * auto-dismiss them, which would cancel a real burn with no word. A page without a body (tests) falls back to win.confirm. */
  function bigSheet(text, yes, plan) { var doc = win.document; if (!doc || !doc.body || !doc.createElement) { var conf = win.confirm; return Promise.resolve(conf ? !!conf.call(win, text) : true); }
    return new Promise(function (res) { var bg = doc.createElement('div'); bg.id = 'bigBurnAsk'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
      bg.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(10,8,20,.78);display:flex;align-items:center;justify-content:center;overflow:auto;padding:16px';
      var box = doc.createElement('div'); box.style.cssText = 'margin:auto;max-width:420px;width:100%;background:#1d1530;color:#FAFAF5;border:3px solid #000;box-shadow:5px 5px 0 #000;padding:16px;font:15px/1.45 system-ui,sans-serif;text-align:left';
      var p = doc.createElement('p'); p.style.cssText = 'margin:0 0 14px;white-space:pre-line'; p.textContent = text; box.appendChild(p);
      var row = doc.createElement('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end';
      function btn(label, css, v) { var b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = 'min-height:44px;padding:0 14px;border:3px solid #000;font:inherit;font-weight:800;cursor:pointer;' + css;
        b.onclick = function () { try { bg.remove(); } catch (e) { } res(v); }; row.appendChild(b); return b; }
      btn('Cancel', 'background:var(--ww-bg,#2b2440);color:var(--ww-ink,#FAFAF5)', false); var y = btn(yes, 'background:var(--ww-go,#ff5a3c);color:var(--ww-goink,#100E14);box-shadow:3px 3px 0 #000', true);
      box.appendChild(row); bg.appendChild(box); bg.addEventListener('click', function (e) { if (e.target === bg) { try { bg.remove(); } catch (x) { } res(false); } }); doc.body.appendChild(bg); look(box, { tag: plan && plan.tag }); try { y.focus(); } catch (e) { } }); }
  /* bigAsk(plan) -> Promise<boolean>: true = go on (not big, already asked, or the player said yes) */
  function bigAsk(plan) { var amt = Number(plan && plan.amount) || 0, Sp = win.V2Spend || (typeof V2Spend !== 'undefined' ? V2Spend : null);
    if (!(amt > 0) || !plan || plan.bigOk || !Sp || (win.XcpHandoff && win.XcpHandoff.on())) return Promise.resolve(true);
    var before = bigRunSum(Date.now()), S = mockState(), bal = S && S.balanceAt ? Number(S.balance) || 0 : 0, g = Sp.big(before + amt, bal ? bal + before : 0);
    if (!g) return Promise.resolve(true);
    var what = plan.label || plan.tag || 'this burn', text = '\ud83d\udd25 Big burn: ' + fmtX(amt) + ' XCPETS for ' + what + '.' +
      (before > 0 ? '\nWith your last few burns that is ' + fmtX(before + amt) + ' XCPETS in ' + Math.max(1, Math.round(BIG_RUN_MS / 60e3)) + ' minutes.' : '') +
      (g.pct ? '\nThat is ' + g.pct + '% of your wallet.' : '') + '\nBurned XCPETS are gone for good.';
    return bigSheet(text, '\ud83d\udd25 Yes, burn ' + fmtX(amt) + ' XCPETS', plan).then(function (ok) { if (ok) bigRun = []; return ok; }); }
  function bigSent(plan) { var amt = Number(plan && plan.amount) || 0; if (amt > 0 && !(plan && plan.bigOk)) bigRun.push({ at: Date.now(), amount: amt }); }
  function send(plan, viewed, onTry, recheck) { var key = plan ? String(plan.tag) + '|' + String(plan.amount) : '';
    if (key && inflight[key] && Date.now() - inflight[key] < LOCK_MS) { var ed = new Error('This burn is already on its way to ' + label() + ' (it can take a moment while your pets are checked). Nothing new was sent.'); ed.retry = false; ed.dupTap = true; return Promise.reject(ed); }
    var at = Date.now(); if (key) inflight[key] = at; function off(x) { if (key && inflight[key] === at) delete inflight[key]; return x; }
    return bigAsk(plan).then(function (yes) { if (!yes) { var eb = cancelErr(); eb.bigNo = true; throw eb; } return tieIss(plan).then(function (pl) { return sendInner(pl, viewed, onTry, recheck); }); })
      .then(function (r) { bigSent(plan); return off(r); }, function (e) { off(); mood('idle'); throw e; }); }
  /* TIE CHECK SEES THE NEW TOKEN (Dec 5 2026, Evan: every tokenize step 2 refused "token issuance not found" since the Dec 3 pre-sign dry run).
   * The checks (game server, device worker, this page) judge a tie burn on sale data that only knows tokens an earlier tie named, so a brand
   * new token was never in it. Every pet:deed burn, from any page, now reads the token's first issuance live here and carries it on the plan
   * (V2Rules.deedIssFields); the rules' dry run checks THAT issuance (creator, locked, 1 unit, description, confirmed). Nothing is signed if
   * the token can't be read. */
  /* BLOCKED-ACTION WATCH (Dec 5 2026: every tokenize tie was refused before signing for 2 days and nobody knew). Every refusal by the
   * pre-sign rules check is reported as 'presign.<action>' with numbers, tokens and addresses masked, so the same refusal from any wallet
   * counts as one. HatchBot's worker alerts when a refusal that reads like missing data / a system fault ('not found', 'not loaded',
   * 'could not', 'error', 'retry') is reported on two days running (hatchbot/page-alert.js stuckDue). Report only, never changes a burn. */
  function presignMask(t) { return String(t || '').replace(/\b(bc1|tb1)[a-z0-9]{20,90}\b/gi, '<addr>').replace(/\bA\d{12,21}\b/g, '<token>').replace(/\d[\d,.]*/g, 'N').slice(0, 200); }
  function presignNote(plan, why) { try { var R = win.V2Rules, t = R && R.parseTag && plan && typeof plan.tag === 'string' ? R.parseTag(plan.tag) : null;
    if (typeof xcErr === 'function') xcErr('presign.' + (t && t.action ? String(t.action).replace(/[^a-z0-9]/gi, '') : 'other'), new Error(presignMask(why))); } catch (e) { } }
  /* Dec 10 2026 (Evan: step 2 still refused after PR 544): V2Sales exports the token reader as V2Sales.tok.tokenAt, never V2Sales.tokenAt,
   * so this read 'did not load' on every page and every tie stopped here. tokReader() takes the real export (the test loads js/v2-sales.js). */
  function tokReader(S) { var f = S && S.tok && S.tok.tokenAt; if (typeof f !== 'function') f = S && S.tokenAt; return typeof f === 'function' ? f : null; }
  function tieIss(plan) { var R = win.V2Rules, S = win.V2Sales, t = null;
    try { t = plan && typeof plan.tag === 'string' && R && R.parseTag ? R.parseTag(plan.tag) : null; } catch (e) { t = null; }
    if (!t || t.action !== 'deed' || plan.issAsset === t.asset) return Promise.resolve(plan);
    var VS = mockState(); if (!(VS && VS.prod)) return Promise.resolve(plan);
    var tokenAt = tokReader(S); if (!R.deedIssFields || !tokenAt) { var el = new Error('The token check did not load on this page, so this tie can not be checked. Nothing was signed. Reload the page.'); el.retry = false; return Promise.reject(el); }
    return Promise.resolve(tokenAt(t.asset)).then(function (k) {
      if (!k || !k.iss) { var e = new Error('Token ' + t.asset + ' is not confirmed on the chain yet, or the Counterparty servers did not answer. Nothing was signed. Wait for the next block, then press Retry.'); e.retry = true; e.unverified = true; throw e; }
      var f = R.deedIssFields(k.iss), o = {}; Object.keys(plan).forEach(function (x) { o[x] = plan[x]; }); Object.keys(f || {}).forEach(function (x) { o[x] = f[x]; }); return o; }); }
  function sendInner(plan, viewed, onTry, recheck) { if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err());
    /* phone plan mode (js/handoff.js): no wallet on this phone, so show the code to finish on the computer. Nothing is signed or sent here. */
    if (win.XcpHandoff && win.XcpHandoff.on()) return Promise.reject(win.XcpHandoff.intercept(plan));
    if (window.V2Split && V2Split.ownersReady && !V2Split.ownersKnown()) { if (onTry) onTry(0, 0, 'owners'); return V2Split.ownersReady().then(function () { return sendInner(plan, viewed, onTry, recheck); }); }
    var g0 = cancelGen, VS = mockState();
    if (!(VS && VS.prod && ((VS.stale && !VS.verified) || upd()) && window.V2Mock.whenFresh)) return send0(plan, viewed, onTry, g0);
    if (onTry) onTry(0, 0, 'fresh'); var snap = recheck && recheck.snap ? recheck.snap() : null, stopFresh = function () {};
    var gate = freshGate(window.V2Mock.whenFresh(), onTry, function (fn) { stopFresh = fn; }); cancelWait.push(stopFresh);
    return Promise.race([cancelP(), gate]).then(function (r) { cancelWait = [];
      if (!r.ok) { var ef = new Error('Could not reach the Counterparty servers, so the safety check on your pet numbers could not finish. Nothing was signed or sent. Press Retry in a moment.'); ef.unverified = true; ef.retry = true; throw ef; }
      function goBal() {
        var VB = mockState();
        if (VB && VB.balanceAt && Number(plan && plan.amount) > Number(VB.balance)) { var eb = new Error('Not enough XCPETS in this wallet. Nothing was signed or sent.'); eb.retry = false; throw eb; }
        if (r.ok && !r.same) { var why = recheck && recheck.still ? recheck.still(snap) : ''; if (why !== null) throw staleErr(why); }
        if (g0 !== cancelGen) throw cancelErr(); return send0(plan, viewed, onTry, g0, !!(r.ok && r.same && VB && VB.verified && !VB.provisional));
      }
      var VB0 = mockState();
      if (VB0 && !VB0.balanceAt && Number(plan && plan.amount) > 0 && window.V2Mock && window.V2Mock.readBalance) return window.V2Mock.readBalance({ force: true }).then(goBal, goBal);
      return goBal(); }, function (e) { cancelWait = []; throw e; }); }
  /* money-path #7 (Dec 3 2026): Counterparty builds a burn against the CONFIRMED balance, so two burns sent in the same block can both be
   * signed while only the first fits: the second is refused on chain and its BTC fee is lost. Before the wallet opens: balance (re-read
   * when this wallet sent something since the last read) minus this wallet's burns still on their way (tracker amounts) must cover the
   * burn. Before refusing, the waiting list is checked once more with mempool.space. No balance known = no new refusal here. */
  function waitingAmt(addr) { var n = 0, g = goneTx(), t0 = Date.now(), rp = replacedSet(); try { tracker.list().forEach(function (t) { if (t && t.status !== 'confirmed' && t.status !== 'replaced' && !g[t.txid] && !rp[t.txid] && (!t.from || t.from === addr) && !(t.at && t0 - t.at > 24 * 3600e3) && Number(t.amount) > 0 && !t.asset) n += Number(t.amount); }); } catch (e) { } return n; }
  function sentSince(addr, at) { try { return tracker.list().some(function (t) { return t && (!t.from || t.from === addr) && t.at > at; }); } catch (e) { return false; } }
  function enoughLeft(addr, plan) { var amt = Number(plan && plan.amount) || 0, M = win.V2Mock || (typeof window !== 'undefined' ? window.V2Mock : null);
    if (!(amt > 0) || plan.kind || !M || !M.state) return Promise.resolve();
    var VS = M.state(), re = VS && VS.balanceAt && sentSince(addr, VS.balanceAt) && M.readBalance ? M.readBalance({ force: true }).catch(function () { }) : Promise.resolve();
    return re.then(function () { var S2 = M.state(); if (!S2 || !S2.balanceAt || !(Number(S2.balance) >= 0)) return;
      function over() { return amt + waitingAmt(addr) > Number(S2.balance) + 1e-8; }
      if (!over()) return; pollAt = 0; return pollPending().catch(function () { }).then(function () { if (!over()) return; var wa = waitingAmt(addr);
        var e = new Error('Not enough XCPETS left for this burn: you have ' + fmtAmt(S2.balance) + ' XCPETS, and your burns still on their way use ' + fmtAmt(wa) + '. This one needs ' + fmtAmt(amt) + '. Nothing was signed or sent. Wait for the next block, then try again.'); e.retry = true; e.waitBalance = true; throw e; }); }); }
  function fmtAmt(n) { n = Math.round(Number(n) * 1e4) / 1e4; return n.toLocaleString ? n.toLocaleString('en-US') : String(n); }
  /* the published view (server-built world whose rules signature matches this page) is the trusted base on view pages: one rule for burns and orders */
  function viewOk(VS) { return !!(VS && VS.view && !VS.stale && window.V2Split); }
  function send0(plan, viewed, onTry, g0, freshSame, checked) { if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err()); if (g0 == null) g0 = cancelGen; if (g0 !== cancelGen) return Promise.reject(cancelErr());
    /* family-tree-fix (2026-10-19): no burn tag may be built from an incomplete replay. js/v2-chain.js only sets verified after every block hash
     * checked out; until then refuse before connecting/composing (nothing is signed or sent). */
    var VS = mockState();
    /* chores-fresh-1110: a same-data verified read already proved these pet numbers. Rebuilding that same world on this device is not a reason to refuse.
     * The verified gate below is unchanged, and a provisional older world still refuses. */
    if (VS && VS.prod && upd() && !(freshSame && VS.verified && !VS.provisional)) { var eu = new Error('Still updating pets to the latest block, so pet numbers could be out of date. Nothing was burned. Try again in a moment.'); eu.unverified = true; eu.retry = true; return Promise.reject(eu); }
    /* Nov 23 2026 (server burn check): on the published view, checkPlans below is the gate. It asks the game server and, without a fresh
     * answer, runs this device's full check (which sets verified). Refusing here first sent every early burn back with "couldn't verify". */
    var CK = planChecker(), viewGate = !!(VS && VS.view && !VS.stale && CK);
    if (VS && VS.prod && !VS.verified && !viewGate) { var ev = new Error(VS.stale ? 'Still checking the latest chain data, so pet numbers could be out of date. Nothing was burned. Try again in a moment.' : "Couldn't verify every block yet" + (VS.missingBlocks && VS.missingBlocks.length ? ' (block ' + VS.missingBlocks[0] + ')' : '') + ', so pet numbers could be wrong. Nothing was burned. Reload the page and press Retry.'); ev.unverified = true; return Promise.reject(ev); }
    /* The published view is on screen. The full world stays in the check worker. Ask it before anything is signed. */
    /* raid-wallet-slow (Nov 25 2026, Jake: "the xcp wallet is not opening"): when the game server's quick check does not answer, this device
     * builds its own full check world first (can take a minute or more). The sheet used to sit on "building ..., then approve it" with no
     * word of that wait and no end. Now it says what it is doing (with the check's own progress), Cancel stops it, and it ends in a clear
     * Retry message after CHECK_MS. Nothing is signed or sent while it runs; the check keeps warming in the background for the Retry. */
    if (!checked && VS && VS.view && CK) { var tick = null, note = function () { if (onTry) onTry(0, 0, 'precheck', { text: CK.checkNote ? CK.checkNote() : '' }); };
      note(); tick = setTimeout(function again() { note(); tick = setTimeout(again, 1000); }, 1000);
      var stopTick = function (x) { if (tick) clearTimeout(tick); tick = null; return x; };
      return Promise.race([cancelP(), withTimeout(CK.checkPlans([plan]), CHECK_MS, 'The safety check on your pets is taking too long on this device (over ' + Math.round(CHECK_MS / 60000) + ' minutes). Nothing was signed or sent. Press Retry: the check keeps loading in the background, so the next try is quicker.', 'checkTimeout')]).then(stopTick, function (e) { stopTick(); if (e && e.checkTimeout) e.retry = true; throw e; }).then(function (out) {
      if (!out || out.ok === false) { var e = new Error((out && out.skip && out.skip[0]) || 'The check did not finish. Nothing was burned.'); e.unverified = true; e.retry = true; throw e; }
      if (out.skip && out.skip.length) { presignNote(plan, out.skip[0]); var e2 = new Error(out.skip[0]); e2.retry = false; throw e2; }
      if (g0 !== cancelGen) throw cancelErr();
      return send0(plan, viewed, onTry, g0, freshSame, { tip: Number(out.tip || out.server) || 0, by: out.server ? 'server' : 'device' }); /* the sign gate needs the block the judge checked at */
    }); }
    var judge = checked && typeof checked === 'object' ? checked : null; /* sign gate: who approved this exact burn, at which block */
    if (!judge && VS && VS.prod && !VS.view) { var pj = pageJudge(plan, viewed || get(ME_KEY) || ''); if (pj.err) return Promise.reject(pj.err); judge = pj.judge; }
    if (signing && Date.now() - signing < LOCK_MS) return Promise.reject(busyErr());
    var mine = signing = Date.now(), tabRel = null;
    function release() { if (signing === mine) signing = 0; if (tabRel) { var r = tabRel; tabRel = null; r(); } }
    function done(x) { release(); return x; }
    if (onTry) onTry(0, 0, 'wallet'); /* raid-wallet-slow: a locked XCP Wallet asks to be unlocked here first */
    return tabLock(mine).then(function (tr) { if (!tr) throw tabBusyErr(); tabRel = tr; return oldBurnWindow(); }).then(getWallet).then(function (w) {
      if (viewed && viewed !== w.address) { var e = new Error('The connected wallet (' + w.address + ') is not the address shown on this page (' + viewed + '). Reload to view the connected wallet.'); e.reload = true; throw e; }
      if (pendingChain() >= CHAIN_CAP) { var ec = new Error(CHAIN_CAP + ' of your burns are still waiting for their first confirmation (Bitcoin allows about 25 unconfirmed in a row). Wait for the next block, then press Continue.'); ec.chainCap = true; throw ec; }
      return enoughLeft(w.address, plan).then(function () {
      if (g0 !== cancelGen) throw cancelErr();
      if (onTry) onTry(0, 0, 'fee');
      var fee, bump = null; return (bumpRep ? Promise.resolve(bumpRep.rate) : feeRate()).then(function (f) { fee = freshFee(f); return composeAt(w.address, plan, fee, onTry, g0); }).then(function (res) {
        /* ⚡ Speed up (bumpRep) is itself the fee bump: same coins as the stuck copy at the rate the player agreed, so no second bump on top */
        if (bumpRep) return res;
        /* stuck-burns speed-up: built on waiting burns' change -> rebuild once at the rate that pulls them through (same coins, or keep the first) */
        return bumpFor(res, fee).then(function (b) { if (!b || g0 !== cancelGen) return res; tryOnce = true;
          return composeAt(w.address, plan, b.rate, onTry, g0).then(function (r2) { var a = decodeTx(res.rawtransaction).ins.join(), c = decodeTx(r2.rawtransaction).ins.join();
            if (a !== c || !r2._unconf) return res; bump = b; return r2; }, function () { return res; }); }, function () { return res; });
      }).then(function (res) { return gateCheck('burn', judge, fee).then(function () { return res; }); /* sign gate judges the target rate; a speed-up child pays more on purpose (capped) */ }).then(function (res) {
        var fi = feeInfo(res, bump ? bump.rate : fee); if (bump) { fi.bump = bump; fi.text += ' (includes ~' + fmtSats(bump.extra) + ' sats so your ' + bump.n + ' waiting burn' + (bump.n === 1 ? '' : 's') + ' confirm' + (bump.n === 1 ? 's' : '') + ' with this one)'; } if (onTry) onTry(0, 0, 'sign', fi); else feeToast(fi, plan && (plan.label || plan.tag));
        if (g0 !== cancelGen) throw cancelErr(); /* burn-stuck-1101: Cancel pressed while building: the wallet window never opens */
        mood('sign', plan); return w.signAndBroadcast(res).catch(function (we) {
          /* burn-wait-confirm: XCP Wallet refused/failed a burn built on unconfirmed change -> same wait note (a plain user Cancel stays a cancel) */
          if (we && we.maybeSent) { noteMaybe(we, { tag: plan.tag, amount: plan.amount, label: plan.label || plan.tag, from: w.address }); throw we; }
          if (res && res._unconf && !(we && (we.code === 4001 || we.code === -32005 || we.code === 4100))) throw confirmErr(we && (we.message || String(we)));
          throw we; }).then(function (r) {
          mood('sent', plan); noteSent(res, r.txid); tracker.add({ txid: r.txid, tag: plan.tag, amount: plan.amount, label: plan.label || plan.tag, at: Date.now(), status: 'sent', from: w.address });
          return { txid: r.txid, composed: res };
        });
      });
      });
    }).then(done, function (e) { release(); if (e && e.code === -32005) { var b = busyErr(); b.raw = e.message; throw b; } throw e; });
  }
  /* pet-shop-sales: Counterparty DEX order / cancel for the shop (window 1 of a listing, Buy, Cancel). Same nodes, fee rate, wallet lock and
   * XCP Wallet signing as send(); the composed tx is checked against the plan before the wallet window opens. Never called below ACTIVATE_SALES_BLOCK. */
  function dexUrl(base, me, plan, fee) { base = String(base).trim().replace(/\/+$/, ''); if (!/\/v2$/.test(base)) base += '/v2';
    if (/broadcast|sign/i.test(base)) throw new Error('refusing an API base that mentions broadcast/sign');
    var q = plan.kind === 'send' ? ['destination=' + encodeURIComponent(plan.destination), 'asset=' + encodeURIComponent(plan.asset), 'quantity=1']
      : plan.kind === 'mpma' ? ['assets=' + plan.assets.map(encodeURIComponent).join(','), 'destinations=' + plan.assets.map(function () { return encodeURIComponent(plan.destination); }).join(','), 'quantities=' + plan.assets.map(function () { return '1'; }).join(',')]
      : plan.kind === 'cancel' ? ['offer_hash=' + encodeURIComponent(plan.offer_hash)]
      : plan.kind === 'issuance' ? ['asset=' + encodeURIComponent(plan.asset), 'quantity=' + Math.round(plan.quantity), 'divisible=' + (plan.divisible ? 'true' : 'false'), 'lock=' + (plan.lock ? 'true' : 'false'), 'description=' + encodeURIComponent(plan.description)]
      : ['give_asset=' + encodeURIComponent(plan.give_asset), 'give_quantity=' + Math.round(plan.give_quantity), 'get_asset=' + encodeURIComponent(plan.get_asset), 'get_quantity=' + Math.round(plan.get_quantity), 'expiration=' + Math.round(plan.expiration), 'fee_required=0'];
    q.push('encoding=' + (plan.kind === 'mpma' ? 'auto' : 'opreturn'), 'verbose=true', 'validate=true', 'exclude_utxos_with_balances=true', 'sat_per_vbyte=' + fee);
    return base + '/addresses/' + encodeURIComponent(me) + '/compose/' + (plan.kind === 'send' ? 'send' : plan.kind === 'mpma' ? 'mpma' : plan.kind === 'cancel' ? 'cancel' : plan.kind === 'issuance' ? 'issuance' : 'order') + '?' + q.join('&'); }
  /** validAddr(a): mainnet bc1 (bech32/bech32m, lowercase), 1... or 3... (base58) */
  function validAddr(a) { a = String(a || ''); return /^bc1[qp][02-9ac-hj-np-z]{38,58}$/.test(a) || /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a); }
  function dexCheck(r, me, plan, fee) { var pr = (r && r.params) || {}, bad = []; if (!r || !/^[0-9a-f]+$/i.test(r.rawtransaction || '')) bad.push('no raw transaction hex'); if (!r || !r.params) bad.push('node did not echo params');
    if (r && r.name !== (plan.kind === 'send' || plan.kind === 'mpma' || plan.kind === 'cancel' || plan.kind === 'issuance' ? plan.kind : 'order')) bad.push(r && r.name ? 'composed a ' + r.name : 'node did not say what it composed'); if (pr.source !== me) bad.push(pr.source == null ? 'source missing' : 'source differs');
    if (plan.kind === 'send' || plan.kind === 'mpma') { /* pet-token gift: only pet tokens, quantity 1 each, one recipient; never XCP/XCPETS */
      var as = plan.kind === 'send' ? [plan.asset] : plan.assets || [], seen = {};
      if (!as.length || as.some(function (a) { return !/^A[1-9][0-9]{16,19}$/.test(a) || seen[a] || !(seen[a] = 1); })) bad.push('not distinct pet tokens');
      if (!validAddr(plan.destination) || plan.destination === me) bad.push('bad recipient');
      if (plan.kind === 'send') { if (pr.asset !== plan.asset) bad.push('asset differs'); if (pr.quantity == null || Number(pr.quantity) !== 1) bad.push('quantity differs'); if (pr.destination !== plan.destination) bad.push('destination differs'); }
      else { var L = pr.asset_dest_quant_list; if (!Array.isArray(L) || (L.length !== as.length || L.some(function (x, i) { return x[0] !== as[i] || x[1] !== plan.destination || Number(x[2]) !== 1; }))) bad.push('bundle differs');
        if (pr.assets != null) { var pa = String(pr.assets).split(','); if (pa.join(',') !== as.join(',')) bad.push('assets differ'); } } }
    else if (plan.kind === 'cancel') { if (pr.offer_hash !== plan.offer_hash) bad.push('offer differs'); }
    else if (plan.kind === 'issuance') { /* pet token: free numeric asset, 1 unit, indivisible, locked, exact description; never a transfer or a named asset */
      if (!/^A[1-9][0-9]{16,19}$/.test(plan.asset)) bad.push('not a numeric asset');
      var wantQ = plan.quantity != null ? plan.quantity : 1, wantL = plan.lock != null ? !!plan.lock : true; /* 1 + locked for a new token; the token-proof fix plan says 0 + unlocked */
      if (pr.asset !== plan.asset) bad.push('asset differs'); if (pr.quantity == null || Number(pr.quantity) !== wantQ) bad.push('quantity differs');
      if (pr.divisible == null || !!pr.divisible !== false) bad.push('divisible differs'); if (pr.lock == null || !!pr.lock !== wantL) bad.push('lock differs');
      if (pr.description !== plan.description) bad.push('description differs'); if (pr.transfer_destination) bad.push('has a transfer');
      if (pr.fee != null && Number(pr.fee) !== 0) bad.push('asset fee is not 0 (' + pr.fee + ')'); }
    else ['give_asset', 'give_quantity', 'get_asset', 'get_quantity', 'expiration'].forEach(function (k) { if (pr[k] == null || String(pr[k]) !== String(plan[k])) bad.push(k + (pr[k] == null ? ' missing' : ' differs')); });
    bad = bad.concat(BurnCore.checkDexTx(r, me, plan, fee));
    return bad; }
  /* site-fast-reread: pressed while the page still shows the saved copy -> wait for the chain re-read (V2Mock.whenFresh), then go on only if the
   * burns + sale data are unchanged; otherwise stop with nothing sent so the player looks again. The verified gate inside is unchanged. */
  /* post-buy-fixes: pending-list entry for a DEX order / cancel / send / token issue. Orders log what they really give (whole XCPETS when the
   * give asset is XCPETS); everything else logs no amount and an action word, so the list never says "0 XCPETS". */
  function dexEntry(plan, txid) { var give = null, act = { order: 'order', cancel: 'cancel', issuance: 'token', send: 'send', mpma: 'send' }[plan.kind] || plan.kind;
    if (plan.give_asset && plan.give_quantity != null) give = { asset: plan.give_asset, qty: plan.give_quantity / (plan.give_asset === 'XCPETS' || plan.give_asset === 'XCP' ? 1e8 : 1) };
    return { txid: txid, tag: plan.kind, kind: 'dex', act: act, amount: give && give.asset === 'XCPETS' ? give.qty : null, give: give, label: plan.label || plan.kind, at: Date.now(), status: 'sent' }; }
  /* post-buy-fixes: orders and token issues never show up in the burn rows, so their pending lines used to wait forever. Ask mempool.space
   * whether each unconfirmed tracked tx has a block (at most once a minute); confirmed lines drop off the pending list. Read only. */
  var pollAt = 0, pollP = null, GONE_MS = 24 * 3600 * 1000, OLD_MS = 3 * 24 * 3600 * 1000, MAYBE_MS = 30 * 60e3; /* lost-broadcast: a 'maybe sent' tx mempool.space still doesn't know after 30 min never went out */
  /* A replaced burn is a 404 on mempool.space. Drop it once it has been gone for a day, and drop anything still pending after 3 days. Display only. */
  function sweepPending(now) { now = now || Date.now(); var l = tracker.list(), next = [], i, t, changed = false;
    for (i = 0; i < l.length; i++) { t = l[i]; if (t.status !== 'confirmed' && ((t.at && now - t.at > OLD_MS) || (t.goneAt && now - t.goneAt > GONE_MS) || (t.maybe && t.status === 'sent' && t.goneAt && t.at && now - t.at > MAYBE_MS))) { changed = true; continue; } next.push(t); }
    if (changed) tracker.save(next); return changed; }
  /* Speed up a stuck burn (Dec 6 2026, wallet audit extra 5, Jake chose "Build all"). The same burn (same tag, same XCPETS) is built again
   * from the stuck transaction's OWN coins at a higher fee rate, so Bitcoin keeps only one of the two (replace-by-fee): the burn can never
   * count twice. It goes through the normal path (rules check, sign gate, wallet window: the player signs it in their wallet; this page never
   * signs). While it is built the stuck copy is left out of "my burns still on their way", so the check judges the burn as if it were new;
   * once the faster copy is sent the stuck one is marked replaced (kept 2 days). Refused when a later burn spends the stuck one's change
   * (replacing it would drop that burn too), when it already confirmed, or when it is not a plain burn. */
  var REP_KEY = 'xcpets-replaced', bumping = {}, bumpRep = null, BUMP_AFTER_MS = 20 * 60e3;
  function repList() { var o = {}; try { o = JSON.parse(get(REP_KEY) || '{}') || {}; } catch (e) { o = {}; } var t = Date.now(); Object.keys(o).forEach(function (k) { if (!(t - o[k] < 48 * 3600e3)) delete o[k]; }); return o; }
  function replacedSet() { var o = repList(); Object.keys(bumping).forEach(function (k) { o[k] = 1; }); return o; }
  function bumpErr(t) { return Object.assign(new Error(t), { retry: false, bump: true }); }
  /* one fee-bump path (Dec 7 2026): Speed up reads mempool.space through bumpFor's getJson (same timeout) and keeps to the same caps
   * (FEE_CAP, BUMP_MAX_SATS extra); bumpFor raises a NEW burn built on waiting change, Speed up replaces one stuck burn on its own coins. */
  function bumpInfo(txid) {
    return getJson('/tx/' + encodeURIComponent(txid)).then(null, function (e) { if (/HTTP 404/.test(e && e.message || '')) throw bumpErr('That burn is no longer waiting in the mempool (it may have confirmed or dropped). Nothing was signed.'); throw bumpErr('Could not read that burn from mempool.space right now. Nothing was signed. Try again in a minute.'); })
      .then(function (tx) { if (!tx || !tx.vin || !tx.vin.length) throw bumpErr('Could not read that burn\'s coins. Nothing was signed.');
        if (tx.status && tx.status.confirmed) throw bumpErr('That burn just confirmed, so it does not need speeding up.');
        var vs = Number(tx.weight) / 4 || Number(tx.size) || 0, rate = vs > 0 ? Number(tx.fee) / vs : 0;
        var ins = tx.vin.map(function (v) { var p = v.prevout || {}; return v.txid + ':' + v.vout + (p.value != null && p.scriptpubkey ? ':' + p.value + ':' + p.scriptpubkey : ''); });
        return getJson('/tx/' + encodeURIComponent(txid) + '/outspends').then(function (os) {
          if (!Array.isArray(os)) throw bumpErr('x');
          if (os.some(function (o) { return o && o.spent; })) throw bumpErr('A later burn of yours is built on this one\'s change, so it can\'t be replaced without dropping that burn too. Wait for the next block instead (or speed up with your wallet\'s own fee bump). Nothing was signed.');
          return { ins: ins, rate: rate, fee: Number(tx.fee) || 0, vsize: vs }; }).then(null, function (e) { if (e && e.bump && e.message !== 'x') throw e; throw bumpErr('Could not check whether a later burn is built on this one. Nothing was signed. Try again in a minute.'); }); }); }
  /** bumpRate(info, hour): above the stuck copy (replace-by-fee needs more), at least the hour rate, never past FEE_CAP or BUMP_MAX_SATS extra */
  function bumpRate(info, hr) { var vb = info.vsize > 0 ? info.vsize : burnVb(), cap = Math.min(FEE_CAP, info.rate + Math.max(2, BUMP_MAX_SATS / vb));
    return Math.ceil(Math.min(cap, Math.max(hr || 0, info.rate + 2)) * 10) / 10; }
  /** bumpable(t): a plain burn of this wallet, waiting 20+ minutes, not a DEX order */
  function bumpable(t, me) { return !!(t && t.txid && t.status !== 'confirmed' && t.status !== 'replaced' && !t.kind && !t.asset && t.tag && Number(t.amount) > 0 && (!t.from || !me || t.from === me) && !(Date.now() - (t.at || 0) < BUMP_AFTER_MS)); }
  function bump(txid, me) { var t0 = tracker.list().filter(function (x) { return x.txid === txid; })[0];
    if (!bumpable(t0, me)) return Promise.reject(bumpErr('Only a burn of yours that has waited 20 minutes or more can be sped up here. Nothing was signed.'));
    if (bumpRep) return Promise.reject(bumpErr('A speed-up is already being built. Finish or cancel it first.'));
    var info, plan = { tag: t0.tag, amount: Number(t0.amount), label: t0.label || t0.tag };
    return Promise.all([bumpInfo(txid), feeQuote().catch(function () { return null; })]).then(function (a) { info = a[0]; var q = a[1], hr = q && q.rate > 0 ? q.rate : 0;
      var rate = bumpRate(info, hr);
      var cost = Math.ceil(rate * info.vsize), was = Math.round(info.fee);
      return bigSheet('⚡ Speed up "' + plan.label + '"?\n\nIt has been waiting at ' + rateText(info.rate) + '. The same burn (' + fmtAmt(plan.amount) + ' XCPETS, nothing extra burned) is built again from the same coins at ' + rateText(rate) + ', so only one of the two can ever confirm.\n\nNetwork fee: about ' + cost.toLocaleString('en-US') + ' sats (was ' + was.toLocaleString('en-US') + '). You approve it in ' + label() + '.', 'Speed it up')
        .then(function (yes) { if (!yes) throw cancelErr(); bumping[txid] = 1; bumpRep = { txid: txid, ins: info.ins, rate: rate };
          return sendInner(plan, me || t0.from || undefined); }); })
      .then(function (r) { var l = tracker.list(); l.forEach(function (x) { if (x.txid === txid) { x.status = 'replaced'; x.by = r.txid; } }); tracker.save(l);
        var o = repList(); o[txid] = Date.now(); try { store.setItem(REP_KEY, JSON.stringify(o)); } catch (e) { } spent = spent.filter(function (x) { return x.tx !== txid; }); saveSpent();
        bumpRep = null; delete bumping[txid]; return r; }, function (e) { bumpRep = null; delete bumping[txid]; throw e; }); }
  function dismissPending(txid) { var l = tracker.list().filter(function (t) { return t.txid !== txid; }); tracker.save(l); return l; }
  /* money-path #5 (Dec 3 2026): only js/v2.js pages polled the tracker, so a burn sent on the pet, cemetery or shop page stayed "on its
   * way" after it confirmed. Every page with this wallet module now polls while the tracker holds a burn that is not confirmed. */
  var autoT = null; function autoPoll() { try { if (autoT || !win.document || typeof win.setInterval !== 'function') return; autoT = win.setInterval(function () { try { if (tracker.list().some(function (t) { return t && t.status !== 'confirmed'; })) pollPending(); } catch (e) { } }, 65000); } catch (e) { } }
  function pollPending() { if (pollP || Date.now() - pollAt < 60000) return pollP || Promise.resolve(0); pollAt = Date.now(); sweepPending();
    var VS = window.V2Mock && window.V2Mock.state && window.V2Mock.state(), tipN = VS && (VS.chainTip || VS.tip) || 0, goneNow = {}; /* api-hardening: recheck burns < 6 deep (reorg) */
    pollP = tracker.poll(function (txid) { return F(CFG.mempoolApi + '/tx/' + encodeURIComponent(txid) + '/status').then(function (r) { return r.ok ? r.json() : r.status === 404 ? { gone: true } : null; })
      .then(function (j) { if (j && j.gone) goneNow[txid] = 1; return j ? (j.gone ? { confirmed: false, seen: false } : { confirmed: !!j.confirmed, block: j.block_height, seen: true }) : null; }, function () { return null; }); }, tipN)
      .then(function (n) { var now = Date.now(), l = tracker.list(), touched = false; l.forEach(function (t) { if (!t || t.status === 'confirmed') return; if (goneNow[t.txid]) { if (!t.goneAt) { t.goneAt = now; touched = true; } } else if (t.goneAt) { delete t.goneAt; touched = true; } }); if (touched) tracker.save(l); if (sweepPending(now)) touched = true; pollP = null; return n || (touched ? 1 : 0); }, function () { pollP = null; return 0; }); return pollP; }
  /* api-hardening (2026-10-27): pets held on UTXOs. A pet token attached to a Bitcoin output (Counterparty attach) still belongs to that output's
   * address (the rules follow utxo_address), but a send / MPMA / sell order from the address can't move it: the node answers 'insufficient funds'.
   * Before the wallet window, look where each pet token sits; attached -> a clear 'detach it first' stop. A failed look just goes on (the
   * compose still refuses). A 409 (a pending transaction conflicts) gets its own message. Read-only; nothing signs here. */
  function petTokens(plan) { var L = plan.kind === 'send' ? [plan.asset] : plan.kind === 'mpma' ? (plan.assets || []) : plan.kind === 'order' || !plan.kind ? [plan.give_asset] : []; return L.filter(function (a) { return /^A[1-9][0-9]{16,19}$/.test(a || ''); }); }
  function utxoErr(A, u) { var e = new Error('Pet token ' + A + ' is attached to a Bitcoin output (' + String(u).slice(0, 16) + '…). Counterparty can only send or sell it after it is detached back to your address. Detach it in ' + label() + ', wait one block, then try again. Nothing was sent.'); e.utxoHeld = u; return e; }
  function utxoCheck(plan) { var VS = window.V2Mock && window.V2Mock.state && window.V2Mock.state(), T = window.V2Sales && window.V2Sales.tok, as = petTokens(plan);
    if (!(VS && VS.prod) || !T || !T.tokenAt || !as.length) return Promise.resolve();
    return Promise.all(as.map(function (A) { return T.tokenAt(A).then(function (t) { return t && t.utxo ? utxoErr(A, t.utxo) : null; }, function () { return null; }); })).then(function (r) { r = r.filter(Boolean); if (r.length) throw r[0]; }); }
  function conflictMsg(e) { var raw = String((e && e.raw) || (e && e.message) || ''); if (e && !e.utxoHeld && !/safety check/i.test(e.message || '') && /already exists in .*mempool|pending .* already exists|mempool conflict|HTTP 409/i.test(raw)) { var x = new Error('One of your transactions for this is still pending (not in a block yet), and the node will not build another on top of it. Wait for it to confirm, then try again. Nothing was sent.'); Object.keys(e).forEach(function (k) { if (!(k in x)) x[k] = e[k]; }); x.raw = raw; x.conflict = true; return x; } return e; }
  function sendDex(plan, viewed) { if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err()); var owhy = orderWhy(plan); if (owhy) { var eo = /** @type {any} */ (new Error(owhy)); eo.gate = 'price'; eo.retry = false; return Promise.reject(eo); } if (win.XcpHandoff && win.XcpHandoff.on()) return Promise.reject(win.XcpHandoff.intercept(plan)); /* phone plan mode: trades need a wallet on the device */ return utxoCheck(plan).then(function () { return sendDexF(plan, viewed); }).catch(function (e) { mood('idle'); throw conflictMsg(e); }); }
  function sendDexF(plan, viewed) { var VS = mockState();
    if (!(VS && VS.prod && ((VS.stale && !VS.verified) || upd()) && window.V2Mock.whenFresh)) return sendDex0(plan, viewed);
    /* same gate as a burn: an unanswered read is a server error; a local pet rebuild is not, and same burns + sale data may proceed while that rebuild finishes */
    var stopFresh = function () {};
    var gate = freshGate(window.V2Mock.whenFresh(), null, function (fn) { stopFresh = fn; }); cancelWait.push(stopFresh);
    return Promise.race([cancelP(), gate]).then(function (r) { cancelWait = [];
      if (!r || !r.ok) { var ef = new Error('Could not reach the Counterparty servers, so this order was not sent. Nothing was signed. Try again in a moment.'); ef.unverified = true; ef.retry = true; throw ef; }
      if (!r.same) throw staleErr();
      var VB = mockState();
      return sendDex0(plan, viewed, !!(r.same && VB && VB.verified && !VB.provisional));
    }, function (e) { cancelWait = []; throw e; }); }
  function sendDex0(plan, viewed, freshSame) { if (window.XcpMaint && XcpMaint.on()) return Promise.reject(XcpMaint.err());
    var VS = mockState();
    if (VS && VS.prod && upd() && !(freshSame && VS.verified && !VS.provisional)) return Promise.reject(new Error('Still updating pets to the latest block. Nothing was sent. Try again in a moment.'));
    /* money-path #3 (Dec 3 2026): the same view rule as a burn (viewOk). On the published view, verified is set only by this device's own
     * check, which never starts when the game server's check is ready, so every shop buy / list / gift / mint was refused with "reload"
     * (a reload landed in the same state). The order itself is still checked field by field (dexCheck) and Counterparty refuses a token
     * the wallet does not hold. */
    if (VS && VS.prod && !VS.verified && !viewOk(VS)) return Promise.reject(new Error(VS.stale ? 'Still checking the latest chain data. Nothing was sent. Try again in a moment.' : "Couldn't verify every block yet. Nothing was sent. Reload the page and press Retry."));
    if (signing && Date.now() - signing < LOCK_MS) return Promise.reject(busyErr());
    var mine = signing = Date.now(), tabRel = null; function release() { if (signing === mine) signing = 0; if (tabRel) { var r = tabRel; tabRel = null; r(); } }
    return tabLock(mine).then(function (tr) { if (!tr) throw tabBusyErr(); tabRel = tr; return oldBurnWindow(); }).then(getWallet).then(function (w) {
      if (viewed && viewed !== w.address) throw new Error('The connected wallet (' + w.address + ') is not the address shown on this page (' + viewed + ').');
      /* tie-stuck (Dec 20 2026, Evan: step-1 tokens that never arrived): the compose node does not see this wallet's own just-sent transactions,
       * so a token / order / gift sent right after another burn or token could be built on a coin the earlier one already spent. The second
       * then REPLACED the first in the mempool (or was refused): Fekap's step-1 token (pet 357019) vanished while its three neighbours, sent
       * minutes apart, landed. Burns have excluded this session's spent coins since hotfix-chain; every DEX-path send now does the same
       * (exclude_utxos), and the 'no coins left' retry below never offers one of them either. */
      var exNow = live();
      return feeRate().then(freshFee).then(function (fee) { var urls = composeNodes(), errs = [], extra = exNow.length ? '&exclude_utxos=' + encodeURIComponent(exNow.join(',')) : '', tried = false;
        /* buy-fix 2026-10-24: a node says "No UTXOs found" when the wallet's only bitcoin is unconfirmed change (e.g. from a burn/order still in the
         * mempool). Like the burn flow, read the address's UTXOs from mempool.space and retry once with inputs_set + allow_unconfirmed_inputs. */
        function noUtxo() { return errs.length && errs.every(function (e) { return /no utxos/i.test(e) || (exNow.length && /utxo|insufficient.*btc|not enough|no .*inputs/i.test(e)); }); }
        function retryUtxos() { tried = true; return F(CFG.mempoolApi + '/address/' + encodeURIComponent(w.address) + '/utxo').then(function (r) { return r.json(); }).then(function (u) {
            /* wallet extras (Dec 6 2026): never offer a coin that may hold an inscription (ordinals sit on small coins, by custom 10,000 sats or
             * less) or a Counterparty asset (exclude_utxos_with_balances). Change from this browser's own burns and orders is always safe. */
            var own = {}; try { tracker.list().forEach(function (t) { if (t && t.txid) own[t.txid] = 1; }); } catch (e) { } if (lastChange && lastChange.u) own[String(lastChange.u).split(':')[0]] = 1;
            var usedC = {}; exNow.forEach(function (k) { usedC[k] = 1; }); /* tie-stuck: never a coin this wallet's own waiting sends already spent */
            u = (Array.isArray(u) ? u : []).filter(function (x) { return x && /^[0-9a-f]{64}$/.test(x.txid) && x.value > 1000 && !usedC[x.txid + ':' + x.vout] && (own[x.txid] || x.value > INSCR_MAX); });
            if (!u.length) throw new Error('This wallet has no bitcoin it can safely use for the network fee (small coins that may hold inscriptions are never spent). Add a little BTC to ' + w.address + ' and try again. Nothing was sent.');
            extra = '&inputs_set=' + encodeURIComponent(u.map(function (x) { return x.txid + ':' + x.vout; }).join(',')) + '&allow_unconfirmed_inputs=true'; errs = []; return go(0); }); } /* dexUrl already asks exclude_utxos_with_balances */
        function dexFetch(url) { var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ac && setTimeout(function () { try { ac.abort(); } catch (e) {} }, COMPOSE_MS);
          /* Nov 27 2026: the timer used to stop at the headers, so a node that sent headers and then stalled the body held the order
           * (r.json()) forever. It now runs until the body is read; the abort cancels a stalled body too. */
          return F(url, ac ? { signal: ac.signal } : {}).then(function (r) { var j = r.json.bind(r); r.json = function () { return j().then(function (v) { if (t) clearTimeout(t); return v; }, function (e) { if (t) clearTimeout(t); throw e; }); }; return r; }, function (e) { if (t) clearTimeout(t); throw e; }); }
        function go(i) { if (i >= urls.length) { if (!tried && noUtxo()) return retryUtxos(); var E = new Error(/safety check/i.test(errs.join(' ')) ? 'The safety check stopped this order before signing. Nothing was sent. Reload the page and try again.' : /insufficient|balance/i.test(errs.join(' ')) ? 'This wallet does not hold enough to pay for this. Nothing was sent.' : 'The Counterparty servers could not build this order right now. Nothing was sent. Try again in a minute.'); E.raw = errs.join(' · '); try { console.warn('[xcpets] order compose failed:', E.raw); } catch (x) {} throw E; }
          if (i === urls.length - 1 && urls[i] === ownNode() && !errs.every(busyNode)) return go(i + 1); /* compose-own-node: the own node only when every public node was down or busy */
          return dexFetch(dexUrl(urls[i], w.address, plan, fee) + extra).then(function (r) { return r.json(); }).then(function (j) { if (!j || j.error || !j.result) throw new Error((j && j.error) || 'empty response');
            var bad = dexCheck(j.result, w.address, plan, fee); if (bad.length) throw new Error('Safety check stopped this before signing (nothing was signed or sent): ' + bad.join(', ')); return j.result; })
            .catch(function (e) { errs.push(String(urls[i]).replace(/^https?:\/\//, '').replace(/\/.*$/, '') + ': ' + (e.message || e)); return go(i + 1); }); }
        return go(0).then(function (res) { return gateCheck('dex', null, fee, plan).then(function () { return res; }); }).then(function (res) { feeToast(feeInfo(res, fee), plan && plan.label); return res; }); }).then(function (res) { mood('sign', plan); return w.signAndBroadcast(res).catch(function (we) { if (we && we.maybeSent) { var me0 = dexEntry(plan, 'x'); me0.from = w.address; noteMaybe(we, me0); } throw we; }).then(function (r) { mood('sent', plan); noteSent(res, r.txid); var de = dexEntry(plan, r.txid); de.from = w.address; tracker.add(de); return { txid: r.txid, composed: res }; }); });
    }).then(function (x) { release(); return x; }, function (e) { release(); throw e; }); }
  /* player-qol 2026-10-24 (owner relaying a player: "my page will often disconnect from wallet, I'm always checking/reconnecting").
   * Root cause: the connected wallet lived only in this page's memory (var wallet). XCPETS is a multi-page site, so every page load, reload
   * (incl. the auto-reload after an account switch) or tab discard started disconnected and the top bar said "reconnects when you burn";
   * XCP Wallet's auto-lock also emits accountsChanged [] (we set locked but showed nothing). Fix: remember that this browser connected
   * (provider kind + public address only: never keys), and silently re-attach with xcp_accounts (no popup; [] when locked/not connected)
   * on load, on tab focus and when the tab becomes visible; track accountsChanged / disconnect; show a small status pill with one-tap reconnect. */
  /* false-disconnect (owner Oct 28 2026: "Wallet disconnected [Reconnect]" a lot): the pill painted red on every page load before the silent
   * re-attach had answered (and stayed red through the 25-35 s main-thread freeze, which also delayed the answer); one failed / slow xcp_accounts
   * made it final until the next focus; XCP Wallet's auto-lock ([] from xcp_accounts) was shown as "disconnected"; a 'disconnect' event dropped
   * the wallet without asking. Now: no red until a check has finished (with retries 1.5 / 4 / 10 s, an 8 s answer limit, no retries while the
   * tab is hidden: they run when it is visible again), a locked wallet says "Wallet locked", and 'disconnect' is confirmed with xcp_accounts first. */
  var PROV_KEY = 'xcpets-v2-wallet-provider', casaAsked = false, hooked = null, lastPaint = null, silentAt = 0, silentP = null, settled = false, lockSeen = false, RETRY = [1500, 4000, 10000], ACC_MS = 8000;
  function hidden() { var d = win.document; return !!(d && d.visibilityState === 'hidden'); }
  function get(k) { try { return store.getItem(k); } catch (e) { return null; } }
  function remember(k) { try { store.setItem(PROV_KEY, k || (wallet && wallet.w.kind) || 'xcpwallet'); } catch (e) { } }
  function forget() { try { store.removeItem(PROV_KEY); } catch (e) { } }
  function status() { return wallet && !locked ? 'on' : wallet && locked ? 'locked' : !get(PROV_KEY) ? 'none' : lockSeen ? 'locked' : settled ? 'off' : 'checking'; }
  function emit() { try { if (win.dispatchEvent && win.CustomEvent) win.dispatchEvent(new win.CustomEvent('xcpets:wallet', { detail: { status: status(), address: wallet && wallet.address } })); } catch (e) { }
    if (lastPaint) try { paint(lastPaint[0], lastPaint[1]); } catch (e) { if (typeof xcErr === 'function') xcErr('wallet.paint', e); } pill(); }
  function hook(p) { if (!p || !p.on || hooked === p) return; hooked = p;
    p.on('accountsChanged', function (a) { if (!wallet) { silent(true); return; }
      if (!a || !a[0]) { locked = true; emit(); return; } if (a[0] === wallet.address) { locked = false; emit(); return; } /* same address re-emitted on unlock: no reload */
      wallet.address = a[0]; setMe(a[0]); if (win.location) win.location.reload(); });
    p.on('disconnect', function () { var was = wallet; if (!was) { lockSeen = false; forget(); emit(); return; }
      silent(true).then(function (a) { if (!a && wallet === was) { wallet = null; locked = false; lockSeen = false; forget(); emit(); } }); }); }
  /** silent(force): re-attach to an already-approved XCP Wallet without opening any window. Resolves the address or null. */
  function silent(force) {
    if (wallet && !locked && !force) return Promise.resolve(wallet.address);
    if (connecting) return connecting.then(function (x) { return x && x.address; }, function () { return null; });
    if (silentP) return silentP; if (!force && Date.now() - silentAt < 2000) return Promise.resolve(wallet && !locked ? wallet.address : null); silentAt = Date.now();
    function attempt() { return waitForXcp(wallet || get(PROV_KEY) ? 2000 : 600).then(function (f) {
      if (f && f.kind === 'webxcp') return casaSilent(f);
      var p = f && f.p;
      if (!p || !p.request) return { retry: !!get(PROV_KEY) }; hook(p);
      return withTimeout(Promise.resolve().then(function () { return p.request({ method: f.kind === 'wonder' ? 'ww_accounts' : 'xcp_accounts' }); }), ACC_MS, 'accounts timed out').then(function (r) { return use(f, r).then(function (a) { return { a: a }; }); }, function () { return { retry: true }; }); }); }
    function run(n) { return attempt().then(function (o) { if (!o.retry || n >= RETRY.length) return o; if (hidden()) return { defer: true }; return sleep(RETRY[n]).then(function () { return run(n + 1); }); }); }
    /* casatookan-wallet: never open Casa's connect sheet unasked. Casa's window.unisat.getAccounts answers silently ([] when this site is not
     * connected); without it, only a browser that connected before (PROV_KEY 'webxcp') asks webXCP.getAccounts, once per page load
     * (Casa remembers the site, so that does not prompt again). */
    function casaSilent(f) {
      var u = win.casaTookan && win.unisat && typeof win.unisat.getAccounts === 'function' ? win.unisat : null, ev = evp(f); if (ev) hook(ev);
      var q = u ? Promise.resolve().then(function () { return u.getAccounts(); })
        : get(PROV_KEY) === 'webxcp' && !casaAsked ? (casaAsked = true, mk(f).connect().then(function (r) { return r.address ? [r.address] : []; })) : null;
      if (!q) return Promise.resolve({ a: null });
      return withTimeout(q, ACC_MS, 'Casa Tookan accounts timed out').then(function (r) { return use(f, r).then(function (a) { return { a: a }; }); }, function () { return { retry: false }; }); }
    function use(f0, r) { var f = f0 && f0.kind ? f0 : { kind: 'xcpwallet', label: 'XCP Wallet', p: f0 };
      return Promise.resolve().then(function () { var a = Array.isArray(r) ? r[0] : r && r.accounts && r.accounts[0]; if (a && typeof a === 'object') a = a.address;
        if (!a) { if (wallet) locked = true; else lockSeen = !!get(PROV_KEY); return null; }
        lockSeen = false; if (wallet && wallet.address === a) { locked = false; return a; }
        if (wallet && wallet.address !== a) return null; /* a different account: the accountsChanged handler reloads for it */
        if (f.kind === 'webxcp' && !validAddr(a)) return null;
        var x = mk(f); x.address = a;
        return x.network().then(function (n) { if (n && n !== NET && !(NET !== 'mainnet' && /test|signet/.test(n))) return null;
          wallet = guard(x); locked = false; remember(f.kind); loadSpent(a); if (!get(ME_KEY)) setMe(a); else try { store.setItem(ADDR_KEY, a); } catch (e) { } return a; }); }); }
    return (silentP = run(0).then(function (o) { silentP = null; if (!o.defer) settled = true; emit(); return o.a || null; }, function () { silentP = null; settled = true; emit(); return null; })); }
  function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }
  var PILL_CSS = '#xwPill{position:fixed;left:8px;bottom:8px;z-index:9000;display:flex;align-items:center;gap:6px;padding:4px 8px;font:inherit;font-size:12px;line-height:1.2;background:#0d1410;color:#e8f5ec;border:2px solid #2a3a2e;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.45);max-width:calc(100vw - 16px)}' +
    '#xwPill .xwdot{width:10px;height:10px;flex:0 0 10px;image-rendering:pixelated;background:#ff5a5a;box-shadow:0 0 0 2px #000}#xwPill.on .xwdot{background:#3ddc84}#xwPill.locked .xwdot{background:#ffc93c}#xwPill.on{border-color:#3ddc84}#xwPill.locked{border-color:#ffc93c}#xwPill.off{border-color:#ff5a5a}' +
    '#xwPill button{font:inherit;font-size:12px;padding:4px 8px;min-height:32px;cursor:pointer;background:#1d2b23;color:#fff;border:1px solid #3ddc84;border-radius:6px}#xwPill .xwt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '@media (max-width:600px){#xwPill{left:6px;bottom:calc(6px + env(safe-area-inset-bottom,0px));font-size:11px;padding:3px 6px}#xwPill .xwlong{display:none}}';
  function pill() { var doc = win.document; if (!doc || !doc.body || !doc.createElement) return; var st = status(), el = doc.getElementById('xwPill');
    if (st === 'none') { if (el) el.hidden = true; return; }
    if (st === 'checking') return; /* still re-attaching: keep whatever is shown (nothing on a fresh page), never a red flash */
    if (!el) { if (!doc.getElementById('xwCss')) { var c = doc.createElement('style'); c.id = 'xwCss'; c.textContent = PILL_CSS; (doc.head || doc.body).appendChild(c); }
      el = doc.createElement('div'); el.id = 'xwPill'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); doc.body.appendChild(el); }
    el.hidden = false; el.className = st;
    var L = label(); relabel(); /* wallet-name: the pill names the wallet */ var txt = st === 'on' ? esc(L) + ' connected <span class="xwlong">' + esc(short(wallet.address)) + '</span>' : st === 'locked' ? esc(L) + ' locked' : esc(L) + ' disconnected';
    el.innerHTML = '<span class="xwdot" aria-hidden="true"></span><span class="xwt">' + txt + '</span>' + (st === 'on' ? '' : '<button type="button" id="xwRe">' + (st === 'locked' ? 'Unlock' : 'Reconnect') + '</button>') + (feeUiOn() ? '<button type="button" id="xwFee">Fee</button>' : '');
    el.title = st === 'on' ? L + ' connected: ' + wallet.address : 'Tap to reconnect ' + L + (L === 'XCP Wallet' ? ' (opens the XCP Wallet window)' : '');
    var b = el.querySelector('#xwRe'); if (b) b.onclick = function () { b.disabled = true; b.textContent = '…'; connect().then(function (a) { var me = get(ME_KEY); if (me && a !== me && win.location && /play\.html/.test(win.location.pathname || '')) win.location.reload(); }, function (e) { b.disabled = false; b.textContent = 'Retry'; el.title = errText(e); }); };
    var fb = el.querySelector('#xwFee'); if (fb) fb.onclick = function (ev) { if (ev) ev.stopPropagation(); toggleFeePop(); }; }
  /* wallet-name (Nov 1 2026): static and late-built copy (owner login, wait overlay, any sheet button) names the wallet in use.
   * Only buttons + #waitText/#gWalletNote, only when the wallet is not XCP Wallet; inscription buttons stay XCP Wallet (inscribing is XCP Wallet only). */
  var relabelObs = null, relabelQ = 0;
  function relabel() { var doc = win.document; if (!doc || !doc.querySelectorAll) return; var L = label(); if (L === 'XCP Wallet' || L === 'wallet') return; /* 'wallet' = none in this page: leave the names as written */
    try { doc.querySelectorAll('button, .btn, #waitText').forEach(function (b) { if (/^insc/.test(b.id || '') || (b.closest && b.closest('[data-wl-keep]'))) return;
        if (b.children.length === 0) { if (b.textContent.indexOf('XCP Wallet') >= 0) b.textContent = b.textContent.replace(/XCP Wallet/g, L); }
        else b.childNodes.forEach(function (n) { if (n.nodeType === 3 && n.nodeValue.indexOf('XCP Wallet') >= 0) n.nodeValue = n.nodeValue.replace(/XCP Wallet/g, L); }); });
      var g = doc.getElementById('gWallet'), gp = g && g.parentNode && g.parentNode.nextElementSibling; if (gp && /owner address in XCP Wallet/.test(gp.textContent)) gp.textContent = gp.textContent.replace(/XCP Wallet/g, L);
    } catch (e) { }
    if (!relabelObs && win.MutationObserver && doc.body) { relabelObs = new win.MutationObserver(function () { if (relabelQ) return; relabelQ = 1; setTimeout(function () { relabelQ = 0; relabel(); }, 30); }); relabelObs.observe(doc.body, { childList: true, subtree: true, characterData: true }); } }
  function autoBoot() { var doc = win.document; if (!doc) return;
    var go = function () { pill(); relabel(); silent(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') silent(); });
    win.addEventListener('focus', function () { silent(); });
    win.addEventListener('pageshow', function (e) { if (e && e.persisted) silent(true); }); }
  function feeUiOn() { if (label() === 'Practice wallet') return false; try { if (win.location && /inscriptions\.html/.test(win.location.pathname || '')) return false; } catch (e) { } return true; }
  var NFEE_CSS = '.nfee{margin:8px 0;padding:8px;background:#141a2e;border:3px solid #000;box-shadow:4px 4px 0 #000;color:#f4f4f4;text-align:left;image-rendering:pixelated;max-width:100%;box-sizing:border-box}' +
    '.nfee-h{font-family:"Press Start 2P",monospace;font-size:10px;line-height:1.6;color:#ffd166;letter-spacing:1px;margin:0 0 8px}' +
    '.nfee-seg{display:flex;flex-wrap:wrap;gap:6px}.nfee-seg .q{flex:1 1 auto;min-height:40px;padding:8px 10px;font-weight:700}' +
    '.nfee-seg .q.on{background:#3ddc84;color:#04140a;box-shadow:inset 0 0 0 2px #000}' +
    '.nfee-custom{display:flex;gap:6px;align-items:center;margin-top:8px}.nfee-custom[hidden]{display:none}' +
    '.nfee-custom input{font:inherit;font-weight:700;width:7.2em;min-height:40px;padding:6px 8px;background:#0d1410;color:#e8f5ec;border:3px solid #000;border-radius:8px}' +
    '.nfee-err{color:#ff8a8a;font-size:12px;line-height:1.4;margin:6px 0 0}.nfee-err[hidden]{display:none}' +
    '.nfee-rate{font-size:13px;line-height:1.4;margin:8px 0 0}.nfee-note{font-size:12px;opacity:.8;margin:4px 0 0}.nfee-hint{font-size:12px;opacity:.75;margin:6px 0 0}' +
    '#nfeePop{position:fixed;left:8px;bottom:52px;z-index:9001;width:min(360px,calc(100vw - 16px))}#nfeePop[hidden]{display:none}' +
    '@media (max-width:600px){.nfee-seg{display:grid;grid-template-columns:1fr 1fr}.nfee-seg .q{width:100%}#nfeePop{left:6px;bottom:calc(48px + env(safe-area-inset-bottom,0px));width:min(360px,calc(100vw - 12px))}}';
  function injectFeeCss() { var doc = win && win.document; if (!doc || !doc.head || doc.getElementById('nfee-css')) return; var st = doc.createElement('style'); st.id = 'nfee-css'; st.textContent = NFEE_CSS; doc.head.appendChild(st); }
  function feeHtml(setting) { return '<div class="nfee"><div class="nfee-h">NETWORK FEE</div><div class="nfee-seg" role="radiogroup" aria-label="Network fee">' +
    '<button type="button" class="q" data-nmode="economy" title="Cheapest rate that usually confirms within about an hour">Economy</button>' +
    '<button type="button" class="q" data-nmode="normal" title="About 30 minutes">Normal</button>' +
    '<button type="button" class="q" data-nmode="fast" title="Next block">Fast</button>' +
    '<button type="button" class="q" data-nmode="custom" title="Your own sat/vB">Custom</button></div>' +
    '<label class="nfee-custom" hidden>sat/vB <input type="text" inputmode="decimal" maxlength="8" autocomplete="off" spellcheck="false" placeholder="0.1–500" aria-label="Custom sat per vbyte" data-ncustom><button type="button" class="q" data-nset>Set</button></label>' +
    '<p class="nfee-err" role="alert" hidden></p><p class="nfee-rate" aria-live="polite">Checking the rate…</p>' +
    (setting ? '<p class="nfee-hint">Used for every burn and order. Saved in this browser.</p>' : '<p class="nfee-hint">Same rate for every burn in this run.</p>') + '</div>'; }
  /** mountFeePicker(host, {burns, setting, onQuote}) draws the picker into host and keeps it in sync. */
  function mountFeePicker(host, opts) { if (!host || !feeUiOn() || !win.document) return null; opts = opts || {}; injectFeeCss(); if (win.WalletLook) win.WalletLook.auto(host);
    if (host.__nfeeOff && win.removeEventListener) win.removeEventListener('xcpets:fee', host.__nfeeOff);
    host.innerHTML = feeHtml(!!opts.setting); var root = host.querySelector('.nfee'), err = root.querySelector('.nfee-err'), rate = root.querySelector('.nfee-rate'), custom = root.querySelector('.nfee-custom'), input = root.querySelector('[data-ncustom]');
    function showErr(t) { if (!t) { err.hidden = true; err.textContent = ''; return; } err.hidden = false; err.textContent = t; }
    function applyCustom() { var r = setFeeChoice('custom', input.value); if (!r.ok) { showErr(r.error); return; } showErr(''); host.__customOpen = false; }
    root.querySelectorAll('[data-nmode]').forEach(function (b) { b.onclick = function () { var m = b.getAttribute('data-nmode'), ch = feeChoice();
      if (m === 'custom') { host.__customOpen = true; custom.hidden = false;
        if (ch.mode === 'custom') { try { input.focus(); } catch (e) { } return; }
        if (ch.custom != null) { var r = setFeeChoice('custom', ch.custom); if (!r.ok) showErr(r.error); else showErr(''); } else { try { input.focus(); } catch (e2) { } }
        return; }
      if (ch.mode === m) return; host.__customOpen = false; var r2 = setFeeChoice(m); if (!r2.ok) showErr(r2.error); else showErr(''); }; });
    root.querySelector('[data-nset]').onclick = applyCustom;
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); applyCustom(); } });
    input.addEventListener('change', applyCustom);
    function paint() { var ch = feeChoice(), open = ch.mode === 'custom' || host.__customOpen; custom.hidden = !open;
      root.querySelectorAll('[data-nmode]').forEach(function (b) { var on = b.getAttribute('data-nmode') === ch.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (win.document.activeElement !== input && ch.custom != null) input.value = String(ch.custom);
      feeQuote().then(function (q) { if (root.isConnected === false) return; var n = Math.max(1, opts.burns || 1), one = feeEstimate(1, q.rate), all = feeEstimate(n, q.rate);
        rate.textContent = rateText(q.rate) + ' · ~' + fmtSats(one) + ' sats' + (n > 1 ? ' per burn · ~' + fmtSats(all) + ' sats for ' + n : '');
        var note = root.querySelector('.nfee-note'); if (q.note) { if (!note) { note = win.document.createElement('p'); note.className = 'nfee-note'; rate.insertAdjacentElement('afterend', note); } note.textContent = q.note; } else if (note) note.textContent = '';
        if (opts.onQuote) try { opts.onQuote(q); } catch (e) { if (typeof xcErr === 'function') xcErr('wallet.onQuote', e); } }); }
    host.__nfeeOff = paint; if (win.addEventListener) win.addEventListener('xcpets:fee', paint); paint(); return host; }
  function mountFeeSlots(root) { if (!root || !root.querySelectorAll || !feeUiOn()) return; root.querySelectorAll('[data-nfee]').forEach(function (n) { if (n.__nfee) return; n.__nfee = 1; mountFeePicker(n, { burns: Number(n.getAttribute('data-nfee')) || 1 }); }); }
  function toggleFeePop() { var doc = win.document; if (!doc || !doc.body || !feeUiOn()) return; injectFeeCss(); var pop = doc.getElementById('nfeePop');
    if (!pop) { pop = doc.createElement('div'); pop.id = 'nfeePop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Network fee'); pop.hidden = true; doc.body.appendChild(pop); mountFeePicker(pop, { burns: 1, setting: true }); }
    pop.hidden = !pop.hidden; }
  /* wonder-wallet: XCP Wallet and Wonder Wallet both installed -> the player picks one. useWallet(kind) remembers it in this browser
   * (PROV_KEY, provider name only), drops the current connection and connects the picked wallet. */
  function bothHere() { return !!win.xcpwallet && wonderHere(); }
  function useWallet(kind) { if (kind !== 'wonder' && kind !== 'xcpwallet') return Promise.reject(new Error('unknown wallet ' + kind));
    if (signing && Date.now() - signing < LOCK_MS) return Promise.reject(busyErr());
    remember(kind); if (wallet && wallet.w.kind !== kind) { wallet = null; locked = false; hooked = null; } return connect(); }
  function switchLink(c) { var doc = win.document; if (!doc || !c || !c.parentNode) return; var a = doc.getElementById('wwSwitch');
    if (!bothHere()) { if (a) a.hidden = true; return; }
    var cur = wallet ? wallet.w.kind : get(PROV_KEY) === 'wonder' ? 'wonder' : 'xcpwallet', other = cur === 'wonder' ? 'xcpwallet' : 'wonder';
    if (!a) { a = doc.createElement('a'); a.id = 'wwSwitch'; a.href = '#'; a.className = 'small'; a.style.marginLeft = '6px'; c.parentNode.insertBefore(a, c.nextSibling); }
    a.hidden = false; a.textContent = 'Use ' + (other === 'wonder' ? 'Wonder Wallet' : 'XCP Wallet') + ' instead';
    a.onclick = function (ev) { if (ev) ev.preventDefault(); var m = doc.getElementById('wMsg'), me0 = get(ME_KEY); if (m) m.textContent = 'Looking for ' + (other === 'wonder' ? 'Wonder Wallet' : 'XCP Wallet') + '…';
      useWallet(other).then(function (addr) { if (addr !== me0 && win.location) return win.location.reload(); if (m) m.textContent = 'Connected.'; if (lastPaint) paint(lastPaint[0], lastPaint[1]); }, function (e) { if (m) m.innerHTML = errHtml(e); }); }; }
  function connect() { return getWallet().then(function (w) { remember(); emit();
    try { if (win.dispatchEvent && win.CustomEvent) win.dispatchEvent(new win.CustomEvent('xcpets:connected', { detail: { address: w.address } })); } catch (e) { } return w.address; }); }
  /** paint the play.html top bar: viewed address + connect / connected state. */
  function paint(ME, $) {
    lastPaint = [ME, $]; relabel(); var c = $('wconnect'); if (!c) return; var L = label();
    $('me').textContent = ME ? ME + (wallet && wallet.address === ME ? ' (' + L + ')' : (function () { try { return store.getItem(ADDR_KEY) === ME; } catch (e) { return false; } })() ? (locked && wallet ? ' (' + L + ' locked: tap Unlock)' : ' (' + L + ': not attached, tap Reconnect)') : (win.XcpHandoff && win.XcpHandoff.on() ? ' (\ud83d\udcf2 sign on your computer)' : ' (view only: connect to burn)')) : 'not connected';
    c.textContent = wallet && wallet.address === ME ? '✓ ' + L + ' connected' : (function () { try { return store.getItem(ADDR_KEY) === ME; } catch (e) { return false; } })() ? '↻ Reconnect ' + L : 'Connect ' + L; c.disabled = false; switchLink(c);
    if (!c._v2) { c._v2 = 1; c.onclick = function () { var m = $('wMsg'); if (m) m.textContent = 'Looking for ' + label() + '…';
      connect().then(function (a) { if (a !== ME && win.location) return win.location.reload(); if (m) m.textContent = 'Connected.'; paint(ME, $); }, function (e) { if (m) m.innerHTML = (win.V2Wallet && win.V2Wallet.errHtml || errHtml)(e); }); }; }
  }
  /* from the practice pet: connect the wallet before a real hatch. Other visits are unchanged. */
  try {
    var loc = win && win.location, doc = win && win.document;
    if (loc && doc && /[?&]connect=1(&|$)/.test(String(loc.search || ''))) {
      var hatchIds = ['hatchBtn', 'dozenBtn', 'caseBtn', 'zapBtn', 'stentorBtn', 'wizEggBtn'];
      function walletOn() { return !!(wallet && wallet.address); }
      function lockHatch() {
        if (walletOn()) { hatchIds.forEach(function (id) { var b = doc.getElementById(id); if (b && b.getAttribute('data-need-wallet')) { b.removeAttribute('data-need-wallet'); b.disabled = false; } }); return true; }
        hatchIds.forEach(function (id) { var b = doc.getElementById(id); if (!b) return; b.disabled = true; b.setAttribute('data-need-wallet', '1'); });
        return false;
      }
      /* new-player audit (Dec 3 2026): only when a wallet is in this browser. With none, the auto connect failed and the hatch buttons stayed
       * grey for good; now they stay live (a tap opens the no-wallet sheet with the three steps) and the welcome card shows the same steps.
       * The hold also ends after its 24 s, giving the buttons back if the player closed the wallet window. */
      function providerIn() { return !!(win.xcpwallet || win.wonderWallet || win.webXCP || win.web3xcp || win.casaTookan); }
      function unlockHatch() { hatchIds.forEach(function (id) { var b = doc.getElementById(id); if (b && b.getAttribute('data-need-wallet')) { b.removeAttribute('data-need-wallet'); b.disabled = false; } }); }
      var ticks = 0, asked = false, hold = setInterval(function () {
        if (!providerIn() && ticks > 5) { clearInterval(hold); unlockHatch(); return; } /* Casa Tookan attaches its wallet a moment after load */
        if (++ticks > 60) { clearInterval(hold); unlockHatch(); return; }
        if (!providerIn()) return;
        if (lockHatch()) { clearInterval(hold); return; }
        if (asked) return;
        var c = doc.getElementById('wconnect');
        if (c && c._v2) { asked = true; try { c.click(); } catch (e) {} }
      }, 400);
      if (win.addEventListener) win.addEventListener('xcpets:connected', lockHatch);
    }
  } catch (e) {}
  /* ways() (Dec 3 2026): what a 'connect to burn' prompt can honestly offer on THIS device. XCP Wallet and Wonder Wallet are desktop
   * Chrome extensions, so a phone with no wallet in the page gets Casa Tookan (its in-app browser) and plan-here-sign-on-a-computer. */
  function ways() { var here = !!(win.xcpwallet || wonderHere() || casa()), ph = false;
    try { ph = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches) || (win.innerWidth || 1000) <= 600; } catch (e) { }
    var href = ''; try { href = String(win.location.href).replace(/[?&]cc=1/, ''); } catch (e) { }
    return { here: here, phone: !here && ph, label: label(), store: STORE, wonder: WONDER, casa: 'casatookan://browse/' + encodeURIComponent(href) }; }
  autoPoll();
  return { _bumpFor: bumpFor, BUMP_MAX_SATS: BUMP_MAX_SATS, bump: bump, bumpable: bumpable, replacedSet: replacedSet, _bumpInfo: bumpInfo, _bumpRate: bumpRate, INSCR_MAX: INSCR_MAX, _tabLock: tabLock, _enoughLeft: enoughLeft, _waitingAmt: waitingAmt, ways: ways, askBig: bigSheet, _bigAsk: bigAsk, _bigSent: bigSent, signGate: signGate, _gateCheck: gateCheck, _orderWhy: orderWhy, _sheetPriceOk: sheetPriceOk, _pageJudge: pageJudge, GATE_MIN_TIP: GATE_MIN_TIP, GATE_LAG: GATE_LAG, cancel: cancel, allowUnconfirmedOnce: allowUnconfirmedOnce, confirmNoteHtml: noteHtml, CONFIRM_NOTE: CONFIRM_NOTE, pollPending: pollPending, sweepPending: sweepPending, dismissPending: dismissPending, _dexEntry: dexEntry, _signLock: function () { return signing; }, send: send, sendDex: sendDex, _dexUrl: dexUrl, _dexCheck: dexCheck, validAddr: validAddr, connect: connect, paint: paint, inCasa: inCasa, errHtml: errHtml, composeAt: composeAt, errText: errText, decodeTx: decodeTx, _spent: function () { return live(); }, _chainClear: chainClear, pendingChain: pendingChain, CHAIN_CAP: CHAIN_CAP, composeUrl: composeUrl, composeNodes: composeNodes, feeRate: feeRate, feeQuote: feeQuote, feeEstimate: feeEstimate, feeInfo: feeInfo, rateText: rateText, _pickFee: pickFee, _pickTier: pickTier, _parseCustom: parseCustom, feeChoice: feeChoice, setFeeChoice: setFeeChoice, feeBatchBegin: feeBatchBegin, feeBatchEnd: feeBatchEnd, feePinned: feePinned, feeUiOn: feeUiOn, mountFeePicker: mountFeePicker, mountFeeSlots: mountFeeSlots, _feeReset: function () { feeCache = null; }, BURN_VB: BURN_VB, BURN_VB_P2PKH: BURN_VB_P2PKH, label: label, hasWallet: function () { return !!find(); }, useWallet: useWallet, bothWallets: bothHere, NOT_FOUND: NOT_FOUND, FEE_FLOOR: FEE_FLOOR, FEE_CAP: FEE_CAP, tracker: tracker, getWallet: getWallet,
    reset: function () { wallet = null; locked = false; }, silent: silent, status: status, autoBoot: autoBoot, _locked: function () { return locked; }, current: function () { return wallet && wallet.address; } };
});
