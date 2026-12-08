/* XcpLean: the shared loader for lean pages (Dec 4 2026, Jake: "the cemetery needs totally rebuilt ... nearly unplayable").
 * A lean page never loads the whole game (no world, no replay, no rules in the page). It asks the game server for exactly what one screen
 * shows (GET /xp/v1/place/<name>, tools/sync-server/places.js) and lets the server's check world, already at the newest block, do the heavy
 * work: walking a 40,000-pet discard pile, packing pets into one count burn, the rules' own dry run. The page stays small and quick on
 * every wallet size. The Cemetery is the first lean page; the Motel, Spam City, the Rare Room and Play can use the same pieces.
 *
 *   XcpLean.me()                         the wallet this page shows (?addr= or the saved address; view-only works too)
 *   XcpLean.place(name, query)           Promise of the place pack (or a plain error object), never throws
 *   XcpLean.onBlock(fn)                  fn(tip) when a new block lands (live stream, with a 60 s poll as the backup)
 *   XcpLean.burn(plan, onTry)            V2Wallet.send: the sign gate asks XcpLean.checkPlans (the server check) first. Nothing is ever
 *                                        signed without that answer: a lean page has no other judge.
 *   XcpLean.pending()                    my burns still on their way: the server's mempool rows for this wallet + this browser's sent burns
 *                                        that the server has not seen yet (see pending() below)
 * Test: node tools/lean-wallet-test.js. */
(function () {
  'use strict';
  var W = window, SERVER_MS = 12000, CHECK_MS = 15000, last = { tip: 0, chainTip: 0, mempool: [], at: 0 }, subs = [], es = null, poll = null, esFails = 0;
  function q(k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } }
  /* the server is a lean page's only judge before signing, so on the live site it can only be one of the game's own servers */
  function isLive() { try { var h = String(location.hostname || '').toLowerCase(); return h === 'xcpets.fun' || h === 'www.xcpets.fun'; } catch (e) { return false; } }
  function okBase(u, live) { u = String(u || '').replace(/\/+$/, ''); return (live ? /^https:\/\/([a-z0-9-]+\.)*xcpets\.fun$/i : /^https?:\/\/[^\s\/]+$/i).test(u) ? u : ''; }
  function base() {
    var live = isLive(), s = q('sync'); if (s === '0' || s === 'off') return '';
    if (s && okBase(s, live)) { try { sessionStorage.setItem('xcpets-sync', okBase(s, live)); } catch (e1) { } return okBase(s, live); }
    /* saved data must never push this page into another mode for good (Dec 4 2026: Jake's freeze lived in his saved site data, not in
     * the code). On the live site a saved server override is ignored: ?sync= is the only override and it lasts this tab (sessionStorage). */
    try { var f = okBase((live ? sessionStorage : localStorage).getItem('xcpets-sync'), live); if (f) return f; } catch (e2) { }
    return live ? 'https://node.xcpets.fun' : '';
  }
  function me() { var a = q('addr'); if (a) return a; try { return localStorage.getItem('xcpets-v2-me') || ''; } catch (e) { return ''; } }
  function getJson(url, ms, init) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) { } }, ms) : null;
    /* stalled body (Dec 7 2026, soak robot): the limit used to end when the headers arrived, so a reply whose body stopped mid-way never ended; the body now has its own limit */
    var fail = function (e) { if (t) clearTimeout(t); return { ok: false, error: e && e.name === 'AbortError' ? 'slow' : 'offline' }; };
    return fetch(url, Object.assign({ cache: 'no-store', signal: ctl ? ctl.signal : undefined }, init || {})).then(function (r) { if (t) clearTimeout(t); if (!r.ok) return { ok: false, error: 'server ' + r.status };
      t = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) { } }, Math.max(ms || 0, 30000)) : null;
      return r.json().then(function (v) { if (t) clearTimeout(t); return v; }, fail); }, fail);
  }
  function noteTip(t, chain) { t = Number(t) || 0; chain = Number(chain) || 0; var up = t > last.tip; if (t > last.tip) last.tip = t; if (Math.max(t, chain) > last.chainTip) last.chainTip = Math.max(t, chain); return up; }
  /** place(name, query) -> Promise<{ ok, tip, ... } | { ok: false, error }>. Asks twice (a block can land mid-answer: the server says 'not ready' for a moment). */
  /* Dec 6 2026 (live probe right after the server update): the game server's check world is reloading for a few minutes now and then (a
   * restart, new rules, a big build), and it answers 'not ready' meanwhile. Three tries 1.5 s apart gave up at once and left a player on an
   * error. A 'not ready' answer is now asked again patiently (about 2 minutes in all, onWait(n, secs) tells the page), a slow or missing
   * answer still 3 times. */
  var WAIT = [1500, 3000, 5000, 8000, 10000, 15000, 15000, 20000, 20000, 20000];
  function place(name, query, onWait, n) {
    var b = base(); if (!b) return Promise.resolve({ ok: false, error: 'no server' });
    var parts = [], k, m = me(); if (m) parts.push('me=' + encodeURIComponent(m));
    for (k in query || {}) if (query[k] != null && query[k] !== '') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(query[k])));
    n = n || 0;
    return getJson(b + '/xp/v1/place/' + name + (parts.length ? '?' + parts.join('&') : ''), SERVER_MS).then(function (j) {
      if (j && j.ok) { noteTip(j.tip); last.mempool = Array.isArray(j.mempool) ? j.mempool : []; last.at = Date.now(); return j; }
      var again = j && (j.error === 'not ready' ? n < WAIT.length : (j.error === 'slow' || j.error === 'offline') && n < 2);
      if (again) { var ms = WAIT[n]; if (typeof onWait === 'function') { try { onWait(n + 1, Math.round(ms / 1000), j.error); } catch (e) { } }
        return new Promise(function (r) { setTimeout(r, ms); }).then(function () { return place(name, query, onWait, n + 1); }); }
      return j || { ok: false, error: 'failed' };
    });
  }
  /* "my burns still on their way" for the check before signing. The one list (V2Mock.myPending, js/v2-chain.js) lives in the full engine,
   * which a lean page does not load; its two sources come from here instead: the node's mempool rows for this wallet (read by the game
   * server and sent with every place pack) and this browser's sent-burn tracker for burns the server has not seen yet. A tracked burn
   * older than 2 minutes that the server's mempool no longer shows has confirmed (it is then in the server's world) or dropped, so it is
   * left out: counting a confirmed burn twice could refuse a good burn. tools/lean-wallet-test.js checks this list against myPending. */
  var FRESH_SENT_MS = 120000;
  function pending() { var out = [], seen = {}, rp = {}; try { if (W.V2Wallet && W.V2Wallet.replacedSet) rp = W.V2Wallet.replacedSet(); } catch (e) { } /* sped-up burns (js/v2-wallet.js bump) */
    function add(tx, tag, from) { if (!tx || !tag || seen[tx] || rp[tx]) return; seen[tx] = 1; out.push({ tx: tx, tag: String(tag), from: from }); }
    (last.mempool || []).forEach(function (r) { add(r.tx, r.tag, 'mempool'); });
    try { var T = W.V2Wallet && W.V2Wallet.tracker ? W.V2Wallet.tracker.list() : []; T.forEach(function (t) { if (t && t.status !== 'confirmed' && t.status !== 'replaced' && Date.now() - (t.at || 0) < FRESH_SENT_MS) add(t.txid, t.tag, 'tracker'); }); } catch (e) { } /* pending-list-ok: lean pages have no V2Mock; same two sources, see above */
    return out; }
  /* the sign gate's judge on a lean page: the game server's check world runs the real rules (sendBlock) on this exact burn */
  function checkNote() { return 'The game server is checking this burn against the rules…'; }
  function checkPlans(plans) {
    var b = base(), plain = [];
    if (!b) return Promise.resolve({ ok: false, plans: [], skip: ['This page needs the game server to check burns, and it is not set. Nothing was signed. Open the classic page instead.'] });
    (plans || []).forEach(function (p) { var o = {}, k; for (k in p) if (Object.prototype.hasOwnProperty.call(p, k) && /^(string|number|boolean)$/.test(typeof p[k])) o[k] = p[k]; plain.push(o); });
    return getJson(b + '/xp/v1/check', CHECK_MS, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ plans: plain, me: me(), pending: pending().map(function (x) { return x.tag; }) }) }).then(function (j) {
      if (!j || j.ok !== true || !Array.isArray(j.plans) || !Array.isArray(j.skip) || !(j.tip > 0)) return { ok: false, plans: [], skip: ['The game server could not check this burn right now (' + ((j && j.error) || 'no answer') + '). Nothing was signed. Press Retry in a moment.'] };
      /* the page's own block comes only from the screens it showed (place packs, the live stream), never from the judge, so the gate's
       * 'block' check still means "this page knew the block its numbers came from" */
      var kept = [], n = 0, i; for (i = 0; i < plans.length && n < j.plans.length; i++) if (j.plans[n] && j.plans[n].tag === plans[i].tag) { kept.push(plans[i]); n++; }
      if (n !== j.plans.length) return { ok: false, plans: [], skip: ['The game server answered for a different burn. Nothing was signed. Press Retry.'] };
      return { ok: true, plans: kept, skip: j.skip, server: j.tip };
    });
  }
  /* what js/v2-wallet.js reads in place of V2Mock.state(): the newest block this page heard of, and that its data is the server's (view) */
  function walletState() { return { prod: true, lean: true, view: true, verified: true, stale: false, tip: last.tip, chainTip: last.chainTip }; }
  function burn(plan, onTry) {
    if (!W.V2Wallet || !W.V2Wallet.send) return Promise.reject(new Error('The wallet code did not load. Nothing was signed. Reload the page.'));
    return W.V2Wallet.send(plan, me() || undefined, onTry);
  }
  function fire(tip) { subs.forEach(function (f) { try { f(tip); } catch (e) { if (typeof xcErr === 'function') xcErr('lean.block', e); } }); }
  function startLive() {
    var b = base(); if (!b || es || poll) return;
    function pollOnce() { getJson(b + '/xp/v1/health', 8000).then(function (h) { if (h && h.tip > 0 && noteTip(h.tip, h.coreHeight)) fire(last.tip); }); }
    poll = setInterval(function () { if (!document.hidden && !es) pollOnce(); }, 60000);
    if (typeof EventSource === 'undefined') return;
    try { es = new EventSource(b + '/xp/v1/live'); } catch (e) { es = null; return; }
    es.onmessage = function (ev) { var j = null; try { j = JSON.parse(ev.data); } catch (e) { return; } esFails = 0; if (!j || !(j.tip > 0)) return;
      /* a block counts once the check world has it too (ck): place packs come from there */
      if (j.ck >= j.tip && j.tip > last.tip) { noteTip(j.tip); fire(j.tip); } else noteTip(0, j.tip); };
    es.onerror = function () { if (++esFails >= 6 && es) { try { es.close(); } catch (e) { } es = null; pollOnce(); } };
  }
  function onBlock(fn) { subs.push(fn); startLive(); }
  W.XcpLean = { base: base, me: me, place: place, onBlock: onBlock, burn: burn, pending: pending, checkPlans: checkPlans, checkNote: checkNote, walletState: walletState, _last: last, _noteTip: noteTip, FRESH_SENT_MS: FRESH_SENT_MS };
})();
