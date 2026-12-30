/* pet-shop-sales (branch, 2026-10-22): the Spam City Games shop (shop.html). Paid pet listings settled by the Counterparty DEX, PET TOKENS ONLY.
 *  Each pet sells through its own pet token: a free numeric Counterparty asset (A + 17-20 digits), quantity 1, indivisible, locked,
 *  description 'https://xcpets.fun/t/ID.json' (metadata JSON + sprite PNG built by tools/token-meta.js). The token's pair (token/XCPETS or token/XCP) is that pet's own order book, so no listing shares a book.
 *  First listing = window 1: make the token (issuance, no XCP fee for numeric assets) -> wait 1 block -> window 2: the 1-dander burn
 *          pet:deed:ID:<asset number base36> that ties the token to the pet -> window 3: the DEX order (give the token, ask the price).
 *  Relist = one window (the order) while the owner still holds the pet's token (the token travels to the buyer with the pet).
 *  Buy   = one matching order (gives the price, gets the token, expires after 1 block).
 *  Cancel= one Counterparty cancel; optional 1-dander pet:unsell:<tx8> ends the listing 6 blocks later without a cancel.
 *  Token held by someone else than the pet owner = no listing until the owner makes a new token (remint).
 * Everything stays "Coming soon" until V2Rules.salesOn(tip + 1). ?salesPreview=1 renders made-up sample data and never opens the wallet.
 * This file never signs: the wallet windows come from js/v2-wallet.js (send / sendDex), one at a time, after the user presses the button. */
(function () {
  var V = window.V2Rules; if (!V || !V.salesGate) return;
  var PREVIEW = /[?&]salesPreview=1/.test(location.search), API = ((window.XCPETS_CONFIG || {}).coreFallback) || 'https://api.xcp.fun/node/v2' /* XCPFUN_NODE_FALLBACK: proxy, last resort only (see coreBases) */, TTL = 60e3, CKEY = 'xcpets-dex-cache-2';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* ---- DEX reads: cached for TTL, paginated by next_cursor, 429 honours Retry-After (seconds or HTTP date), 4 tries */
  var DEX_MS = (typeof window !== 'undefined' && window.XCPETS_DEX_MS) || 45000; var mem = {}, REQ_MS = 9000, LKEY = 'xcpets-dex-last-1', DEAD = (function () { try { var d = JSON.parse(sessionStorage.getItem('xcpets-dead-nodes')) || {}; return d.at && Date.now() - d.at < 6e5 ? d.n || {} : {}; } catch (e) { return {}; } })(); /* site-fast-hotfix: a dead node stays skipped for 10 min this session; full-node bases that timed out or failed this page view: skipped after that */
  /* Mint ties (rule 3) only happened from ACTIVATE_SPAM_RULES_BLOCK to ACTIVATE_ONE_TIE_PATH_BLOCK (972896); that window is closed, so its tokens are a fixed list
   * (CI api-feed scan of the full nodes at 972909). Used only when every full node fails. */
  var MINT_WINDOW = ['A11407417926526760582', 'A175164024751316932', 'A9059073792275355799'];
  /* xcpfun-backup: api.xcp.fun rate-limits bursts (429 + long Retry-After), so its reads share one in-flight copy per URL and run at most XC_MAX at a time */
  var XC_MAX = 1, xcBusy = 0, xcQ = [], inflight = {};
  var XC_GAP = 400, xcLast = 0, xcUntil = 0; /* xcUntil: a 429 Retry-After pauses the whole api.xcp.fun queue, not just one read */ /* api.xcp.fun allows roughly 10 new reads per few seconds; pace starts so the first burst doesn't earn a 30 s Retry-After */
  function xcSlot(fn) { return new Promise(function (ok, no) { xcQ.push(function () { xcBusy++; var d = Math.max(0, xcLast + XC_GAP - Date.now(), xcUntil - Date.now()); xcLast = Date.now() + d;
      wait(d).then(fn).then(ok, no).then(function () { xcBusy--; if (xcQ.length) xcQ.shift()(); }); }); if (xcBusy < XC_MAX) xcQ.shift()(); }); }
  var XKEY = 'xcpets-xcf-', XTTL = 10 * 60e3; /* xcpfun-backup: api.xcp.fun address credit/debit scans (the heavy reads) kept 10 min in localStorage so page-to-page moves and reloads don't re-spend its rate limit */
  function xcGet(url) { if (url.indexOf('/addresses/') < 0) return null; try { var c = JSON.parse(localStorage.getItem(XKEY + url)); if (c && Date.now() - c.at < XTTL) return c.j; } catch (e) {} return null; }
  function xcPut(url, j) { if (url.indexOf('/addresses/') < 0) return; try { localStorage.setItem(XKEY + url, JSON.stringify({ at: Date.now(), j: j })); } catch (e) { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(XKEY) === 0) localStorage.removeItem(k); }); } catch (e2) {} } }
  function getJ(url, n) { if (n || url.indexOf(API) !== 0) return getJ0(url, n); var c = mem[url]; if (c && Date.now() - c.at < TTL) return Promise.resolve(c.j);
    var lc = xcGet(url); if (lc) { mem[url] = { at: Date.now(), j: lc }; return Promise.resolve(lc); }
    if (!inflight[url]) inflight[url] = xcSlot(function () { return getJ0(url, 0); }).then(function (j) { delete inflight[url]; xcPut(url, j); return j; }, function (e) { delete inflight[url]; throw e; });
    return inflight[url]; }
  /* Nov 24 2026: mem kept every answer forever (TTL was only checked on read). A page lives minutes, but the game server keeps this
   * file loaded for days and ran out of heap; answers older than TTL are now dropped every 100 writes. Same reads, same results. */
  var memWrites = 0;
  function memPut(url, j) { mem[url] = { at: Date.now(), j: j }; if (++memWrites % 100) return; var t = Date.now(); Object.keys(mem).forEach(function (k) { if (t - mem[k].at >= TTL) delete mem[k]; }); }
  /* feed-429-fix: the hourly feed (tools/api-feed.js sets XCPETS_PATIENT) keeps the old patient 429 backoff (6 tries, honor Retry-After up to 60 s); pages keep the short 2-retry cap */
  var PATIENT = typeof window !== 'undefined' && !!window.XCPETS_PATIENT;
  /* node.xcpets.fun answers about 80 GETs / 10 s per IP. Stay under that. A 429 retry is the same request and is not paced again. The feed has its own limiter. */
  var PACE_N = 60, PACE_WIN = 10000, paceAt = [];
  function paceCache(url) { if (PATIENT || String(url).indexOf('node.xcpets.fun') < 0) return Promise.resolve();
    function go() { var now = Date.now(); paceAt = paceAt.filter(function (t) { return now - t < PACE_WIN; }); if (paceAt.length >= PACE_N) return wait(Math.max(20, PACE_WIN - (now - paceAt[0]) + 20)).then(go); paceAt.push(Date.now()); return Promise.resolve(); }
    return go(); }
  function getJ0(url, n) { n = n || 0; var c = mem[url]; if (c && Date.now() - c.at < TTL) return Promise.resolve(c.j); if (n) return getJ0b(url, n); return paceCache(url).then(function () { return getJ0b(url, 0); }); }
  function getJ0b(url, n) {
    var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort(); }, /:4000\//.test(url) && !/cursor=|\/issuances\?/.test(url) ? 3000 : REQ_MS) /* site-fast-hotfix: a :4000 node gets 3 s for its first page (site-fast-reread: not the global /issuances scan, ~10 MB per page, which a phone can't download in 3 s) */ : 0; /* sales-net-fallback: one slow server can't hold the page */
    return fetch(url, ac ? { signal: ac.signal } : undefined).then(function (r) { clearTimeout(tm);
      if (r.status === 429 || r.status === 503 || r.status === 409) { if (n >= (PATIENT ? 6 : 2)) { var eb = new Error('DEX API busy (' + r.status + (r.status === 503 ? ': node not ready or catching up' : r.status === 409 ? ': a pending transaction conflicts' : ': rate limited') + ')'); eb.busy = true; eb.http = r.status; throw eb; } /* api-hardening: 409 (pending mempool conflict) waits and retries like 503 */ /* direct-counterparty-api: at most 2 short retries, then the next Core node (was 6 tries x up to 60 s each) */ var ra = r.headers.get('Retry-After'), s = Number(ra);
        var ms = isFinite(s) && ra !== null ? s * 1000 : ra ? Math.max(0, Date.parse(ra) - Date.now()) : 2000 * (n + 1); if (url.indexOf(API) === 0) xcUntil = Math.max(xcUntil, Date.now() + Math.min(ms || 1000, 4000)); return wait(Math.min(ms || 1000 * (n + 1), PATIENT ? 60e3 : 4000)).then(function () { return getJ0(url, n + 1); }); }
      if (r.status === 404) { var e = new Error('DEX API 404'); e.status = 404; throw e; }
      if (!r.ok) return r.text().then(function (t) { return t; }, function () { return ''; }).then(function (t) { var m = ''; try { var jj = JSON.parse(t); m = jj && (jj.error || jj.message) || ''; if (typeof m !== 'string') m = JSON.stringify(m); } catch (x) { } /* api-hardening: say what the node said (400 = bad request, the same on every node) */
        var e4 = new Error('DEX API ' + r.status + (r.status === 400 ? ' (request rejected)' : '') + (m ? ': ' + String(m).replace(/\s+/g, ' ').slice(0, 200) : '')); e4.http = r.status; throw e4; /* .http, not .status: callers treat .status as 404-only */ });
      /* stalled body (Dec 7 2026, soak robot): the limit above ends when the headers arrive; a reply whose body stopped mid-way never ended. The body gets its own limit */
      var tb = ac ? setTimeout(function () { ac.abort(); }, Math.max(REQ_MS, 60000)) : 0; return r.json().then(function (v) { clearTimeout(tb); return v; }, function (e) { clearTimeout(tb); throw e; }); }).then(function (j) { memPut(url, j); return j; }); }
  /* Read-only GETs try the HTTPS cache first (CFG.read: node.xcpets.fun/v2, then the two public Core nodes).
   * Composing and signing stay on composeList and never use this list. One node per paginated list (cursors belong to one node).
   * api.xcp.fun is not a read. Same JSON from every node, so the replay input is unchanged. */
  /* NETDEAD = public :4000 nodes that failed with a timeout / network error, shared with rjs/chain.js through sessionStorage (same key, {base: until}),
   * so a network that blocks port 4000 pays the short timeout once per session, not on every read or page. The read cache is not parked there:
   * a 429 is backed off inside getJ0, and a slow moment must not write node.xcpets.fun into xcpets-dead-nodes for the session. */
  var NET_KEY = 'xcpets-api-netsick', NETDEAD = (function () { var r = {}; try { var o = JSON.parse(sessionStorage.getItem(NET_KEY)) || {}, t = Date.now(); Object.keys(o).forEach(function (k) { if (o[k] > t) r[k] = 1; }); } catch (e) { } return r; })();
  function netDead(b) { if (NETDEAD[b]) return true; try { var o = JSON.parse(sessionStorage.getItem(NET_KEY)) || {}; return o[b] > Date.now(); } catch (e) { return false; } }
  function markNet(b) { NETDEAD[b] = 1; try { var o = JSON.parse(sessionStorage.getItem(NET_KEY)) || {}; o[b] = Date.now() + 10 * 60e3; /* session only */ sessionStorage.setItem(NET_KEY, JSON.stringify(o)); } catch (e) { } }
  function readBases() { var CFG = window.XCPETS_CONFIG || window.CFG || {}, list = (CFG.read && CFG.read.length) ? CFG.read : ['https://node.xcpets.fun/v2', 'https://api.counterparty.io:4000/v2', 'https://api.unspendablelabs.com:4000/v2'], seen = {};
    return list.map(function (u) { u = String(u || '').replace(/\/+$/, ''); if (!u || /xcp\.fun/i.test(u)) return ''; return /\/v2$/.test(u) ? u : u + '/v2'; }).filter(function (u) { if (!u || seen[u]) return false; seen[u] = 1; return true; }); }
  function coreBases() { return readBases(); }
  function cacheHost(u) { return /node\.xcpets\.fun/i.test(String(u || '')); }
  function softFail(e) { return !!(e && (e.busy || e.http === 429 || e.http === 503 || tooBig(e))); }
  /* Dec 1 2026 (burn check down): the Counterparty nodes now refuse an answer over 8 MB with HTTP 422 {"error":"response_too_large",
   * "message":"Request a smaller page..."}. That is 'page too big', never 'node broken': ask a smaller page, and never mark the node dead
   * for it (it was marked dead for the life of the game server's process, so every later read went to the slow last node). */
  function tooBig(e) { return !!(e && (e.http === 413 || (e.http === 422 && /response_too_large|smaller page/i.test(e.message || '')))); }
  function noteNet(base, e) { if (isNet(e) && !cacheHost(base)) markNet(base); }
  function noteDead(base, e) { if (softFail(e) || cacheHost(base) || (e && e.status === 404)) return; DEAD[base] = 1; try { sessionStorage.setItem('xcpets-dead-nodes', JSON.stringify({ at: Date.now(), n: DEAD })); } catch (x) {} }
  function isNet(e) { return !!e && !e.busy && e.status == null && !/DEX API \d/.test(e.message || '') && (e.name === 'AbortError' || /abort|fetch|network|timed out|load failed/i.test(e.message || String(e))); }
  /* core-no-proxy: no api.xcp.fun fallback for Core reads. Cache and both Core nodes failed -> one clear error; a network that blocks :4000 gets the Retry text only when the cache is blocked too */
  function coreErr(errs) { var e = new Error((coreBlocked() ? 'Could not reach the Counterparty servers (port 4000 may be blocked on this network). Press Retry, or try another network. ' : 'every Counterparty node failed ') + '(' + errs.join('; ') + ')'); e.retry = true; e.unverified = true; return e; }
  function coreBlocked() { var b = coreBases(); return b.length > 0 && b.every(function (u) { return netDead(u); }); }
  /* api-hardening (2026-10-27): every list here pages by next_cursor (Core caps offset= at 10,000 on address history; cursors have no cap). A list
   * longer than the page cap, or a node that repeats a cursor, now fails (next node / unverified) instead of silently returning a partial list. */
  function nextCur(j, seen, k, cap, what) { if (!j.next_cursor) return null; if (seen[j.next_cursor]) throw new Error('node repeated a page cursor for ' + what + ' (partial list not used)'); seen[j.next_cursor] = 1;
    if (k >= cap) throw new Error('more than ' + cap + ' pages of ' + what + ' (partial list not used)'); return j.next_cursor; }
  /* Nov 29 2026 (huge token descriptions at 978,108 stopped the game server): every paged read asks a page that failed again for the same
   * cursor at a tenth of the size (1,000, 100, 10, 1 rows), then full pages again after 20 small ones. Same rows in the same order; the
   * page caps count rows (k in units of the full page). */
  function shrinkPages(full) { var st = { lim: full, small: 0 };
    st.took = function (L) { if (L < full && --st.small <= 0) st.lim = full; return L / full; };
    /* only a failure that looks like 'page too big' (dropped socket / timeout, 502, 504, 413, 422 response_too_large) shrinks: a 400 or 500 keeps its own handling (feed-invalid-order) */
    st.fail = function (L, e) { var h = e && e.http; if (L > 1 && e && e.status !== 404 && !e.busy && (h ? h === 502 || h === 504 || tooBig(e) : true)) { st.lim = Math.max(1, Math.floor(L / 10)); st.small = 20; return true; } return false; };
    return st; }
  function pagesAt(base, path, cap) { var out = [], k = 0, seen = {}, sp = shrinkPages(1000);
    function go(cur) { var L = sp.lim; return getJ(base + path + (path.indexOf('?') < 0 ? '?' : '&') + 'limit=' + L + (cur ? '&cursor=' + encodeURIComponent(cur) : '')).then(function (j) {
      out = out.concat(j.result || []); k += sp.took(L); var nc = (j.result || []).length ? nextCur(j, seen, k, cap, path) : null; if (nc) return go(nc); return out; }, function (e) { if (e.status === 404) return out; if (sp.fail(L, e)) return go(cur); throw e; }); }
    return go(null); }
  function pages(path, cap) { cap = cap || 50; var bs = coreBases().filter(function (u) { return !DEAD[u] && !netDead(u); }), errs = [];
    function on(i) { if (i >= bs.length) { return Promise.reject(coreErr(errs)); }
      return pagesAt(bs[i], path, cap).catch(function (e) { errs.push(e && e.message || String(e)); noteNet(bs[i], e); return on(i + 1); }); }
    return on(0); }
  /** coreJ(path): one non-paginated read, same order and fallback rule as pages() */
  function coreJ(path) { var bs = coreBases().filter(function (u) { return !netDead(u); }), errs = [];
    function on(i) { if (i >= bs.length) { return Promise.reject(coreErr(errs)); }
      return getJ(bs[i] + path).catch(function (e) { if (e && e.status === 404) throw e; errs.push(e && e.message || String(e)); noteNet(bs[i], e); return on(i + 1); }); }
    return on(0); }
  /* feed-status-filter (2026-10-28): order lists ask Core for an explicit status list instead of status=all (XCP wallet dev advice: Core supports
   * comma-separated statuses). OrderStatus in Core 11.x = all | open | expired | filled | cancelled; an 'invalid: ...' order matches none of the four,
   * so the invalid zero-give orders that made status=all&verbose=true answer HTTP 500 are never sent. These four are every status a funded order can
   * have, i.e. exactly what okOrder() kept from status=all, so the replay input is unchanged. Unknown values answer 400 (no silent 'all'). */
  var ORDER_STATUS_Q = 'open,filled,expired,cancelled';
  var slim = function (o) { return { tx_hash: o.tx_hash, tx_index: o.tx_index, block_index: o.block_index, source: o.source, give_asset: o.give_asset, give_quantity: o.give_quantity, give_remaining: o.give_remaining,
    get_asset: o.get_asset, get_quantity: o.get_quantity, get_remaining: o.get_remaining, expiration: o.expiration, expire_index: o.expire_index, status: o.status }; };
  var slimM = function (m) { return { id: m.id, tx0_hash: m.tx0_hash, tx1_hash: m.tx1_hash, tx0_address: m.tx0_address, tx1_address: m.tx1_address, forward_asset: m.forward_asset, forward_quantity: m.forward_quantity,
    backward_asset: m.backward_asset, backward_quantity: m.backward_quantity, block_index: m.block_index, tx1_index: m.tx1_index, status: m.status }; };
  var slimI = function (i) { return { tx_hash: i.tx_hash, tx_index: i.tx_index, block_index: i.block_index, asset: i.asset, source: i.source, issuer: i.issuer, quantity: i.quantity, divisible: i.divisible, locked: i.locked, description: i.description, status: i.status }; };
  /* token is the pet: every credit of a pet token (sends, MPMA, DEX fills, dispenses, ...). api.xcp.fun has no /credits route, so read
   * the read cache, then the public Counterparty nodes (read-only GETs). Any failure rejects loadDex -> the world stays unverified (never a silent guess). */
  var slimC = function (c) { return { asset: c.asset, address: c.address || null, utxo: c.utxo || null, utxo_address: c.utxo_address || null, quantity: c.quantity, block_index: c.block_index, tx_index: c.tx_index, calling_function: c.calling_function, event: c.event }; };
  var slimX = function (x) { return { asset: x.asset, quantity: x.quantity, block_index: x.block_index, tx_index: x.tx_index, tx_hash: x.tx_hash, source: x.source, status: x.status }; };
  function nodeCredits(A) { var nodes = readBases();
    function on(i) { if (i >= nodes.length) return Promise.reject(new Error('every Counterparty node failed'));
      var base = nodes[i], out = [], k = 0, seen = {}, sp = shrinkPages(1000); if (DEAD[base] || netDead(base)) return on(i + 1);
      function go(cur) { var L = sp.lim; return getJ(base + '/assets/' + A + '/credits?verbose=true&limit=' + L + (cur ? '&cursor=' + encodeURIComponent(cur) : '')).then(function (j) { if (!j || !Array.isArray(j.result)) throw new Error('bad credits reply');
        out = out.concat(j.result); k += sp.took(L); var nc = j.result.length ? nextCur(j, seen, k, 200, A + ' credits') : null; if (nc) return go(nc); return out; }, function (e) { if (e.status === 404) return out; if (sp.fail(L, e)) return go(cur); throw e; }); }
      return go(null).catch(function (e) { noteNet(base, e); noteDead(base, e); return on(i + 1); }); }
    return on(0); }
  /* xcpfun-backup: api.xcp.fun has no /assets/A/credits, so rebuild that list from per-address credits/debits of every address that can have touched
   * the token (issuer, current holders, order sources, match parties), then PROVE it is complete or reject: every send-type debit/credit must pair by
   * event, every address's credits - debits must equal its current balance, unknown actions or utxo-held balances reject. Same rows as the full node. */
  var XC_PAIR = { 'send': 1, 'mpma send': 1 }, XC_CR_OK = { 'issuance': 1, 'order match': 1, 'cancel order': 1, 'order cancelled': 1, 'order expired': 1, 'filled': 1, 'send': 1, 'mpma send': 1 },
    XC_DB_OK = { 'open order': 1, 'destroy': 1, 'send': 1, 'mpma send': 1 };
  function addrRows(X, kind, A, b0) { var out = [], k = 0, seen = {};
    function go(cur) { return getJ(API + '/addresses/' + X + '/' + kind + '?limit=1000' + (cur ? '&cursor=' + cur : '')).then(function (j) { if (!j || !Array.isArray(j.result)) throw new Error('bad ' + kind + ' reply');
      var lo = Infinity; j.result.forEach(function (c) { lo = Math.min(lo, Number(c.block_index)); if (c.asset === A) out.push(c); });
      if (!j.result.length || lo < b0 || !j.next_cursor) return out; return go(nextCur(j, seen, ++k, 200, kind + ' for ' + X)); }); }
    return go(null); }
  function xcpCredits(A) { return Promise.all([pages('/assets/' + A + '/issuances?verbose=true'), pages('/assets/' + A + '/balances'), pages('/orders/' + A + '/XCPETS?status=' + ORDER_STATUS_Q + '&verbose=true'),
      pages('/orders/' + A + '/XCP?status=' + ORDER_STATUS_Q + '&verbose=true'), pages('/orders/' + A + '/XCPETS/matches?verbose=true'), pages('/orders/' + A + '/XCP/matches?verbose=true')]).then(function (r) {
    var iss = r[0].filter(function (i) { return i.status == null || i.status === 'valid'; }); if (!iss.length) return [];
    var b0 = Math.min.apply(null, iss.map(function (i) { return Number(i.block_index); })), bal = {}, cand = {};
    r[1].forEach(function (b) { if (b.utxo) throw new Error('token held on a utxo'); if (Number(b.quantity)) bal[b.address] = Number(b.quantity); cand[b.address] = 1; });
    iss.forEach(function (i) { cand[i.issuer || i.source] = 1; cand[i.source] = 1; }); r[2].concat(r[3]).forEach(function (o) { cand[o.source] = 1; });
    r[4].concat(r[5]).forEach(function (m) { cand[m.tx0_address] = 1; cand[m.tx1_address] = 1; }); var xs = Object.keys(cand).filter(Boolean).sort();
    var rr = []; return xs.reduce(function (p, X) { return p.then(function () { return addrRows(X, 'credits', A, b0).then(function (c) { return addrRows(X, 'debits', A, b0).then(function (d) { rr.push([c, d]); }); }); }); }, Promise.resolve()).then(function () { /* one address at a time: api.xcp.fun rate-limits (429) bursts */
      var cr = [], db = [], ev = {}; rr.forEach(function (p, n) { var X = xs[n], net = 0;
        p[0].forEach(function (c) { if (!XC_CR_OK[c.calling_function] || c.utxo) throw new Error('unknown credit ' + c.calling_function); net += Number(c.quantity); cr.push(c); });
        p[1].forEach(function (d) { if (!XC_DB_OK[d.action] || d.utxo) throw new Error('unknown debit ' + d.action); net -= Number(d.quantity); db.push(d); });
        if (net !== (bal[X] || 0)) throw new Error('balance check failed for ' + X); });
      db.forEach(function (d) { if (XC_PAIR[d.action]) ev[d.event] = (ev[d.event] || 0) + Number(d.quantity); });
      cr.forEach(function (c) { if (XC_PAIR[c.calling_function]) { if (!ev[c.event]) throw new Error('send credit without a known sender'); ev[c.event] -= Number(c.quantity); } });
      Object.keys(ev).forEach(function (e) { if (ev[e] !== 0) throw new Error('send debit without a known receiver'); });
      return cr.sort(function (a, b) { return a.block_index - b.block_index || (a.credit_index || 0) - (b.credit_index || 0); }); /* full-node order: credit_index */ }); }); }
  /* xcpfun-backup race: the full node gets a RACE_MS head start; if it has not answered by then (or fails) the api.xcp.fun source runs too and the
   * first complete answer wins. Both give identical rows (checked field for field against the CI full-node capture), so who wins can't change the replay. */
  var RACE_MS = 2500;
  function race(a, b) { return new Promise(function (ok, no) { var left = 2, errs = [], started = false, done = false;
    function win(v) { if (!done) { done = true; ok(v); } } function lose(e) { errs.push(e && e.message || String(e)); if (--left === 0 && !done) no(new Error(errs.join('; '))); }
    function startB() { if (started || done) return; started = true; b().then(win, lose); }
    var t = setTimeout(startB, RACE_MS); a().then(function (v) { clearTimeout(t); if (!started) left--; win(v); }, function (e) { lose(e); startB(); }); }); }
  function credits(A) { /* direct-counterparty-api: the proxy rebuild (xcpCredits) only when every Core node is network-blocked */ return nodeCredits(A).catch(function (e) { throw new Error('pet token transfers could not be read (' + e.message + ')'); }); }
  /* mint-tie window is closed (ACTIVATE_ONE_TIE_PATH_BLOCK passed): its token list is fixed, so it can stand in for a slow full-node scan. */
  function mintAssets(rows) { var G = V.rulesGate ? V.rulesGate() : null, OG = V.oneTieGate ? V.oneTieGate() : null, top = (rows || []).reduce(function (m, r) { return Math.max(m, Number(r.block_index) || 0); }, 0);
    if (G == null || OG == null || G >= OG || top < OG || window.XCPETS_MINT_SCAN) return nodeMintAssets(rows); /* feed-rate-limit: the CI feed always waits for the full scan (behind its rate gate the 2.5 s race would hand it the 3-token window list) */
    /* api-reduction (2.5 s scan-race check): the race could hand back either the node scan (which also lists mint-style tokens issued AFTER the window, which tie nothing) or this list, so the token set depended on node speed. Window closed = the list is final: use it, no race, no /issuances scan. */
    return Promise.resolve(MINT_WINDOW.slice()); }
  /** deedAssets(rows) -> the pet-token assets named by pet:deed burns (the API has no asset search, so the burn announces the token). */
  /* same rows array, same length = same answer (Dec 9 2026: the shop asked for it on every press and it decoded every burn tag each time) */
  var DEED_MEMO = { rows: null, n: -1, out: null };
  function deedAssets(rows) { if (rows && rows === DEED_MEMO.rows && rows.length === DEED_MEMO.n) return DEED_MEMO.out.slice(); var out = deedAssets0(rows); if (rows) DEED_MEMO = { rows: rows, n: rows.length, out: out.slice() }; return out; }
  function deedAssets0(rows) { var seen = {}, out = []; (V.readBurns ? V.readBurns(rows || []) : rows || []).forEach(function (r) { var t; try { t = V.parseTag(r.tag); } catch (e) { t = null; }
    if (t && t.action === 'deed' && !seen[t.asset]) { seen[t.asset] = 1; out.push(t.asset); } }); return out.sort(); }
  /** loadDex(rows) -> {issuances, orders, matches} for every pet token (token/XCPETS and token/XCP), sorted so the replay input is the same
   *  whatever page order the API used. Only the first valid issuance of each token is kept (that one decides the binding). */
  /** mintAssets(rows) -> pet-token assets issued from ACTIVATE_SPAM_RULES_BLOCK on (rule 3: mint = tie, no burn announces them; ends at ACTIVATE_ONE_TIE_PATH_BLOCK, earlier mint ties stay). Reads the full nodes'
   *  global /issuances list (newest first) back to the gate; [] while the rules gate is null or not reached. Every node failing (or the page cap
   *  reached before the gate) rejects loadDex: the world stays unverified, never a silent guess. */
  /* Nov 24 2026: pages of 100 (was 1,000) with 10x the page cap, the same depth. Some issuances inscribe ~750 KB descriptions, so one
   * 1,000-row page could be hundreds of MB of text: JSON.parse ran the game server's sync service and feed job out of heap. */
  var MINT_PAGE = 100, MINT_PAGES = 500;
  function nodeMintAssets(rows) { var G = V.rulesGate ? V.rulesGate() : null, top = (rows || []).reduce(function (m, r) { return Math.max(m, Number(r.block_index) || 0); }, 0); if (G == null || Math.max(top, (window.V2Mock && V2Mock.state && V2Mock.state().tip) || 0) < G) return Promise.resolve([]);
    var nodes = readBases(); nodes = nodes.filter(function (u) { return !netDead(u); }).concat(nodes.filter(function (u) { return netDead(u); }));
    function on(i) { if (i >= nodes.length) { var OG = V.oneTieGate ? V.oneTieGate() : null; if (OG != null && G < OG && !window.XCPETS_MINT_SCAN) return Promise.resolve(MINT_WINDOW.slice()); return Promise.reject(new Error('new pet tokens could not be read (every Counterparty node failed)')); }
      var base = nodes[i], out = {}, k = 0, seen = {}; if (DEAD[base]) return on(i + 1);
      /* Nov 29 2026: after one complete scan, later scans read only the newest rows: down to 6 blocks under the newest block the last
       * scan saw (a reorg deeper than that is not followed anywhere else either), and keep the earlier finds below that line. The game
       * server scans every step; a full scan back to the gate took minutes once huge descriptions made pages fail and shrink. */
      var prev = MSCAN && MSCAN.G === G ? MSCAN : null, stop = prev ? Math.max(G, prev.top - 6) : G, newest = 0;
      /* Nov 29 2026 (outage at 978,106): someone issued tokens with ~380 KB descriptions; one 100-row page became 38 MB, the game's
       * node cache answered 502 and the public nodes dropped the socket, so the follower stopped and no burn could be checked. A page
       * that fails is asked again for the same cursor at a tenth of the size (100, 10, 1 rows). Same rows in the same order, so the
       * token list is the same; the depth cap counts rows (k in units of MINT_PAGE rows). */
      var lim = MINT_PAGE, small = 0; /* after a shrink, 20 more pages at the small size, then full pages again */
      function go(cur) { var L = lim; return getJ(base + '/issuances?verbose=true&limit=' + L + (cur ? '&cursor=' + encodeURIComponent(cur) : '')).then(function (j) { if (!j || !Array.isArray(j.result)) throw new Error('bad issuances reply');
        var lo = Infinity; j.result.forEach(function (x) { var b = Number(x.block_index); lo = Math.min(lo, b); newest = Math.max(newest, b); if (b >= G && V.deedOk(x.asset) && V.mintId(x.description) != null) out[x.asset] = Math.max(out[x.asset] || 0, b); });
        k += L / MINT_PAGE; if (L < MINT_PAGE && --small <= 0) lim = MINT_PAGE;
        if (!j.result.length || lo < stop || !j.next_cursor) return done(); return go(nextCur(j, seen, k, MINT_PAGES, 'issuances to scan')); }, function (e) { if (L > 1 && !(e && e.status === 404)) { lim = Math.max(1, Math.floor(L / 10)); small = 20; return go(cur); } throw e; }); }
      function done() { if (prev) Object.keys(prev.at).forEach(function (A) { if (prev.at[A] < stop && !(A in out)) out[A] = prev.at[A]; });
        MSCAN = { G: G, top: Math.max(newest, prev ? prev.top : 0), at: out }; return Object.keys(out); }
      return go(null).catch(function (e) { noteNet(base, e); noteDead(base, e); return on(i + 1); }); }
    return on(0); }
  var MSCAN = null; /* the last complete mint-token scan: { G, top: newest block seen, at: { asset: block of its mint issuance } } */
  /* Dec 1 2026: the game server keeps the last scan across its restarts (follow-state.json), so the first step after a restart reads only
   * the newest rows instead of every issuance back to the gate (minutes, and the burn check waits for that first step). Same check as an
   * in-memory scan: only used for the same gate, and re-read from 6 blocks under its newest block. */
  function mintScanState(v) { if (v !== undefined) { MSCAN = v && typeof v === 'object' && v.G != null && v.top > 0 && v.at && typeof v.at === 'object' ? { G: +v.G, top: +v.top, at: v.at } : null; } return MSCAN; }
  /* sale-cache: a verified BASE copy of the sale data (CI's api/boot.json, or this browser's last verified read) is stamped {tip, hash, assets}.
   * It is used only when (1) the fresh chain read has the SAME block hash at base.tip (no reorg), and (2) a full node's per-block event list
   * for EVERY block base.tip+1 .. tip was read. Tokens touched by any of those events (by asset name, or by one of their order / match hashes),
   * and tokens not in the base, are re-read in full exactly as before; untouched tokens keep their base rows. Anything missing -> full read. */
  var BASES = [];
  function setBase(b) { if (b && b.dex && b.dexTip && b.dexHash && b.dexAssets) BASES.push({ tip: +b.dexTip, hash: b.dexHash, assets: b.dexAssets, d: b.dex, from: 'boot' }); }
  /* SLICE INDEX (Dec 9 2026, tap robot: Spam City's "List it" froze 1.1 s on gmoney's wallet at 4x CPU, most of it filtering every order,
   * match, credit and destruction of the base copy once per pet token): the base copy is grouped by token once (per copy) and each slice
   * is read from that. Same rows, same order as the old filters. */
  var SLICES = typeof WeakMap === 'function' ? new WeakMap() : null;
  var SLICE_KEYS = ['issuances', 'orders', 'matches', 'credits', 'destructions'];
  function sliceSame(d, at) { for (var i = 0; i < SLICE_KEYS.length; i++) { var L = d[SLICE_KEYS[i]]; if (L !== at[i][0] || (L ? L.length : -1) !== at[i][1]) return false; } return true; } /* a copy whose lists were swapped or grown is indexed again */
  function sliceIndex(d) { var got = SLICES && SLICES.get(d); if (got && sliceSame(d, got.at)) return got.ix; var ix = {};
    function add(k, A, x) { if (A == null) return; var e = ix[A] || (ix[A] = { issuances: [], orders: [], matches: [], credits: [], destructions: [] }); if (e[k][e[k].length - 1] !== x) e[k].push(x); }
    (d.issuances || []).forEach(function (x) { add('issuances', x.asset, x); });
    (d.orders || []).forEach(function (o) { add('orders', o.give_asset, o); add('orders', o.get_asset, o); });
    (d.matches || []).forEach(function (m) { add('matches', m.forward_asset, m); add('matches', m.backward_asset, m); });
    (d.credits || []).forEach(function (c) { add('credits', c.asset, c); });
    (d.destructions || []).forEach(function (x) { add('destructions', x.asset, x); });
    if (SLICES) SLICES.set(d, { ix: ix, at: SLICE_KEYS.map(function (k) { return [d[k], d[k] ? d[k].length : -1]; }) }); return ix; }
  function slice(d, A) { var e = sliceIndex(d)[A]; return { issuances: e ? e.issuances.slice() : [], orders: e ? e.orders.slice() : [], matches: e ? e.matches.slice() : [], credits: e ? e.credits.slice() : [], destructions: e ? e.destructions.slice() : [] }; }
  /* sale-cache-feed (2026-10-24): CI also publishes api/recent-events.json, the per-block event lists (last ~60 blocks) it read from a full node,
   * kept only where they can matter here (events naming a numeric pet token, plus every order / match / cancel / expiry event). A block's list
   * is used ONLY when its stamped block hash equals the hash from this page's fresh chain read (cx.hashes); otherwise that block falls to a
   * :4000 node, then (any doubt) to the full read. Same-origin, so it works where the :4000 nodes are blocked. */
  var REC = null, FEED = {}; /* data-lag-banner: tip + time of the feed file already read here (no extra fetch) */
  function recent() { if (!REC) REC = (typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:/.test(location.protocol) ? getJ0('api/recent-events.json?t=' + Math.floor(Date.now() / 60000)).then(function (j) { try { if (j && j.tip) FEED.tip = +j.tip; if (j && j.generatedAt) FEED.at = Date.parse(j.generatedAt) || null; } catch (e) { if (typeof xcErr === 'function') xcErr('sales.feedTip', e); } return j && j.v === 1 && j.blocks ? j : null; }, function () { return null; }) : Promise.resolve(null)); return REC; }
  function blockEvents(n, hx) { return recent().then(function (R) { var e = R && R.blocks[n]; if (e && e.complete === true && Array.isArray(e.events) && hx && hx[n] && e.hash === hx[n]) { blockEvents.src[n] = 'file'; return e.events; } blockEvents.src[n] = 'node'; return blockEvents0(n); }); }
  blockEvents.src = {};
  function blockEvents0(n) { var nodes = readBases();
    function on(i) { if (i >= nodes.length) return Promise.reject(new Error('no node gave block ' + n + ' events')); var base = nodes[i], out = [], k = 0, seen = {};
      /* Nov 29 2026: a block full of huge token descriptions made the 1,000-row page too big to read; a failed page is asked again
       * for the same cursor at a tenth of the size (1,000, 100, 10, 1). The cap counts rows (k in units of 1,000 rows). */
      function go(cur, lim) { lim = lim || 1000; return getJ0(base + '/blocks/' + n + '/events?limit=' + lim + (cur ? '&cursor=' + encodeURIComponent(cur) : '')).then(function (j) { if (!j || !Array.isArray(j.result)) throw new Error('bad events');
        out = out.concat(j.result); k += lim / 1000; var nc = j.result.length ? nextCur(j, seen, k, 50, 'block ' + n + ' events') : null; if (nc) return go(nc, lim); return out; }, function (e) { if (lim > 1 && !(e && e.status === 404)) return go(cur, Math.max(1, Math.floor(lim / 10))); throw e; }); }
      if (DEAD[base]) return on(i + 1); return go(null).catch(function (e) { if (e && e.status != null && !softFail(e) && !cacheHost(base)) DEAD[base] = 1; /* a 429 is backed off, and the read cache is not written into xcpets-dead-nodes */ return on(i + 1); }); }
    return on(0); }
  function touched(base, tip, as, hs) { var need = {}, n = [], b; for (b = base.tip + 1; b <= tip; b++) n.push(b); if (n.length > (window.XCPETS_TOUCH_MAX || 60)) return Promise.reject(new Error('base too old'));
    var hx = {}; as.forEach(function (A) { if (base.assets.indexOf(A) < 0) { need[A] = 1; return; } var sl = slice(base.d, A); sl.orders.forEach(function (o) { hx[o.tx_hash] = A; }); sl.matches.forEach(function (m) { hx[m.tx0_hash] = A; hx[m.tx1_hash] = A; }); });
    blockEvents.src = {}; touched.miss = []; /* api-reduction: a block whose events no source gave keeps the saved slices (flagged stale) instead of dropping the base and re-reading every token */
    /* ratelimit-calm (2026-10-26): at most 3 block reads in flight (was every gap block at once: 26 parallel reads tripped the nodes' per-IP 429, which arrives without CORS as 'Failed to fetch') */
    var q = n.slice(), L = [], runOne = function () { if (!q.length) return null; var b = q.shift(), i = n.indexOf(b); return blockEvents(b, hs).catch(function () { touched.miss.push(b); blockEvents.src[b] = 'miss'; return []; }).then(function (r) { L[i] = r; return runOne(); }); };
    return Promise.all([runOne(), runOne(), runOne()]).then(function () { return L; }).then(function (L) { L.forEach(function (evs) { evs.forEach(function (e) { var t = JSON.stringify(e);
      as.forEach(function (A) { if (t.indexOf('"' + A + '"') >= 0) need[A] = 1; }); Object.keys(hx).forEach(function (h) { if (t.indexOf(h) >= 0) need[hx[h]] = 1; }); }); }); return need; }); }
  function pickBase(cx) { if (!cx || !cx.hashes || !cx.tip) return null; var c = null; try { c = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (e) { }
    var all = BASES.slice(); if (c && c.tip && c.hash && c.assets && c.d) all.push({ tip: c.tip, hash: c.hash, assets: c.assets, d: c.d, at: c.at, from: 'local' });
    all = all.filter(function (b) { return b.tip <= cx.tip && cx.hashes[b.tip] && cx.hashes[b.tip] === b.hash; }).sort(function (a, b) { return b.tip - a.tip; }); return all[0] || null; }
  /* feed-invalid-order-fix (2026-10-28): GET /v2/orders/<A>/XCP?status=all&verbose=true answers HTTP 500 on both Core nodes for a pet token that
   * has an invalid zero-give order (#27613, #20149, #35043 at blocks 973574 / 973587); the same list without verbose, per status, or per asset works.
   * A 5xx from every node on the pair list now tries, in order: /assets/<A>/orders?status=all&verbose=true (kept to this pair), the four per-status
   * pair lists (open, filled, expired, cancelled), then the non-verbose pair list. Orders with status 'invalid' or give_quantity 0 are dropped on
   * every path (they never funded, can't match, and none exist in any earlier feed). If nothing works, only that pet's orders come from the last
   * verified base (or none) and the pet is listed in staleAssets: its sales are stale, the rest of the feed still publishes. Other errors
   * (rate limit, network, 4xx) still fail the read exactly as before. Ownership comes from credits, which are read as before. */
  /* feed-status-filter (2026-10-28): the primary read is now the pair list with status=open,filled,expired,cancelled (ORDER_STATUS_Q), which answers
   * 200 for those three pets on both nodes (checked from bot-1, same valid orders as the fallback gave). The fallback chain above stays as a safety net
   * (every list now uses the explicit statuses, never status=all), and also runs on a 400 that rejects the status value, in case a node ever refuses
   * the comma list (then the four single-status lists answer). okOrder() still drops invalid / zero-give rows on every path. */
  var ORDER_STATUSES = ORDER_STATUS_Q.split(',');
  function okOrder(o) { return !!o && !/^invalid/.test(String(o.status)) && Number(o.give_quantity) > 0; }
  function is5xx(e) { return /DEX API 5\d\d/.test(e && e.message || String(e)); }
  function isStatusRejected(e) { return /DEX API 400[^;]*invalid value for status/i.test(e && e.message || String(e)); }
  function orderRows(A, Q, base) { var path = '/orders/' + A + '/' + Q;
    return pages(path + '?status=' + ORDER_STATUS_Q + '&verbose=true').then(function (r) { return r.filter(okOrder); }, function (e) { if (!is5xx(e) && !isStatusRejected(e)) throw e; var why = [e.message];
      var pair = function (o) { return (o.give_asset === A && o.get_asset === Q) || (o.give_asset === Q && o.get_asset === A); };
      var tries = [function () { return pages('/assets/' + A + '/orders?status=' + ORDER_STATUS_Q + '&verbose=true').then(function (r) { return r.filter(pair); }); },
        function () { return ORDER_STATUSES.reduce(function (p, st) { return p.then(function (acc) { return pages(path + '?status=' + st + '&verbose=true').then(function (r) { return acc.concat(r); }); }); }, Promise.resolve([])); },
        function () { return pages(path + '?status=' + ORDER_STATUS_Q); }], names = ['asset-orders', 'per-status', 'non-verbose'];
      function at(i) { if (i >= tries.length) { orderRows.stale.push(A); orderRows.used.push(A + '/' + Q + ':stale');
          return base && base.d ? slice(base.d, A).orders.filter(function (o) { return pair(o) && okOrder(o); }) : []; }
        return tries[i]().then(function (r) { orderRows.used.push(A + '/' + Q + ':' + names[i]); return r.filter(okOrder); }, function (e2) { why.push(e2 && e2.message || String(e2)); return at(i + 1); }); }
      return at(0); }); }
  orderRows.stale = []; orderRows.used = [];
  function loadDex(rows) { if (V.salesGate() == null && !PREVIEW) return Promise.resolve(null); var cx = arguments[1];
    return mintAssets(rows).then(function (ma) { var key = lkey(rows, ma), as = key ? key.split(',') : [], base = pickBase(cx); loadDex.lastAssets = as;
      var pre = base ? touched(base, cx.tip, as, cx.hashes).then(function (need) { var p = {}, src = blockEvents.src, fs = Object.keys(src).filter(function (k) { return src[k] === 'file'; }).length, ms = touched.miss.length; as.forEach(function (A) { if (!need[A]) p[A] = slice(base.d, A); });
        loadDex.last = { base: base.from, baseTip: base.tip, blocks: cx.tip - base.tip, fromFile: fs, fromNode: Object.keys(src).length - fs - ms, unread: ms, reread: as.length - Object.keys(p).length, kept: Object.keys(p).length }; return p; }, function (e) { loadDex.last = { base: 'none (' + e.message + ')' }; return null; }) : Promise.resolve(null);
      if (!base) loadDex.last = { base: 'none' }; orderRows.used = [];
      /* api-reduction time limit: the sale read gets DEX_MS; past that, a known base answers now (sliced to these tokens, flagged stale) and the read keeps going in the background to save its result */
      var full = pre.then(function (p) { var d0 = loadDex2(rows, ma, p, base); return d0.then(function (d) { if (p && touched.miss && touched.miss.length) { d = Object.assign({}, d, { stale: base && base.at || Date.now() }); }
        if (d && d.staleAssets && d.staleAssets.length) { loadDex.lastAssets = as.filter(function (A) { return d.staleAssets.indexOf(A) < 0; }); as = loadDex.lastAssets; loadDex.last = Object.assign({}, loadDex.last, { staleOrders: d.staleAssets.slice() }); } /* feed-invalid-order-fix: stale pets left out of dexAssets, so the next run re-reads them */
        if (orderRows.used.length) loadDex.last = Object.assign({}, loadDex.last, { orderFallback: orderRows.used.slice() }); return d; }); });
      var timed = base && as.every(function (A) { return base.assets.indexOf(A) >= 0; }) ? Promise.race([full, wait(DEX_MS).then(function () { return null; })]).then(function (d) { if (d) return d; loadDex.last = Object.assign({}, loadDex.last, { timeout: DEX_MS });
        full.then(function (d2) { try { localStorage.setItem(LKEY, JSON.stringify({ at: Date.now(), key: key, d: d2, tip: cx.tip, hash: cx.hashes[cx.tip], assets: as })); } catch (e) { } }, function () { });
        var o = { issuances: [], orders: [], matches: [], credits: [], destructions: [] }; as.forEach(function (A) { var sl = slice(base.d, A); Object.keys(o).forEach(function (k) { o[k] = o[k].concat(sl[k] || []); }); }); o.stale = base.at || Date.now(); window.dispatchEvent(new CustomEvent('xcpets-dex-stale', { detail: { at: o.stale } })); throw { early: o }; }) : full;
      return timed.then(function (d) { try { localStorage.setItem(LKEY, JSON.stringify({ at: Date.now(), key: key, d: d, tip: cx && cx.tip, hash: cx && cx.hashes && cx.hashes[cx.tip], assets: as })); } catch (e) { } return d; }, function (err) {
      if (err && err.early) return err.early;
      /* sales-net-fallback: the full nodes failed. Use the last complete sale data this browser read for the SAME set of pet tokens (flagged stale), else fail as before. */
      try { var c = JSON.parse(localStorage.getItem(LKEY) || 'null'); if (c && c.key === key && c.d) { c.d.stale = c.at; window.dispatchEvent(new CustomEvent('xcpets-dex-stale', { detail: { at: c.at } })); return c.d; } } catch (e) { }
      throw err; }); }); }
  function lkey(rows, ma) { var as = deedAssets(rows); (ma || []).forEach(function (A) { if (as.indexOf(A) < 0) as.push(A); }); return as.sort().join(','); }
  /* Pure sort and trim shared with the sync service. Same rows loadDex2 already kept: one slim issuance, deduped orders and matches. */
  function normalizeDex(d) { if (!d) return d; var seenO = {}, seenM = {};
    return { issuances: (d.issuances || []).map(slimI).sort(function (a, b) { return a.tx_index - b.tx_index; }),
      credits: (d.credits || []).map(slimC).sort(function (a, b) { return a.block_index - b.block_index || a.tx_index - b.tx_index || (a.asset < b.asset ? -1 : a.asset > b.asset ? 1 : 0); }),
      destructions: (d.destructions || []).map(slimX).sort(function (a, b) { return a.block_index - b.block_index || a.tx_index - b.tx_index; }),
      orders: (d.orders || []).filter(function (o) { return !seenO[o.tx_hash] && (seenO[o.tx_hash] = 1); }).map(slim).sort(function (a, b) { return a.tx_index - b.tx_index; }),
      matches: (d.matches || []).filter(function (m) { return !seenM[m.id] && (seenM[m.id] = 1); }).map(slimM).sort(function (a, b) { return a.block_index - b.block_index || a.tx1_index - b.tx1_index || (a.id < b.id ? -1 : 1); }) }; }
  function loadDex2(rows, ma, pre, base) {
    var as = deedAssets(rows); (ma || []).forEach(function (A) { if (as.indexOf(A) < 0) as.push(A); }); as.sort(); var key = as.join(',');
    try { var c = JSON.parse(sessionStorage.getItem(CKEY) || 'null'); if (c && c.key === key && Date.now() - c.at < TTL) return Promise.resolve(c.d); } catch (e) { }
    var d = { issuances: [], orders: [], matches: [], credits: [], destructions: [] }, q = as.filter(function (A) { return !(pre && pre[A]); }); orderRows.stale = [];
    if (pre) Object.keys(pre).forEach(function (A) { var p = pre[A]; d.issuances = d.issuances.concat(p.issuances); d.orders = d.orders.concat(p.orders); d.matches = d.matches.concat(p.matches); d.credits = d.credits.concat(p.credits); d.destructions = d.destructions.concat(p.destructions); });
    function one(A) { return Promise.all([pages('/assets/' + A + '/issuances?verbose=true'), orderRows(A, 'XCPETS', base), orderRows(A, 'XCP', base),
        pages('/orders/' + A + '/XCPETS/matches?verbose=true'), pages('/orders/' + A + '/XCP/matches?verbose=true'), credits(A), pages('/assets/' + A + '/destructions?verbose=true')]).then(function (r) {
      d.credits = d.credits.concat(r[5].map(slimC)); d.destructions = d.destructions.concat(r[6].filter(function (x) { return x.status == null || x.status === 'valid'; }).map(slimX));
      var iss = r[0].filter(function (i) { return i.status == null || i.status === 'valid'; }).sort(function (a, b) { return a.tx_index - b.tx_index; })[0]; if (iss) d.issuances.push(slimI(iss));
      d.orders = d.orders.concat(r[1], r[2]); d.matches = d.matches.concat(r[3], r[4]); }); }
    function next() { return q.length ? one(q.shift()).then(next) : null; } /* one token at a time: kind to the API */
    return Promise.all([next(), next()]).then(function () { var n = normalizeDex(d);
      d.issuances = n.issuances; d.credits = n.credits; d.destructions = n.destructions; d.orders = n.orders; d.matches = n.matches;
      if (orderRows.stale.length) { d.staleAssets = orderRows.stale.slice().sort(); return d; } /* feed-invalid-order-fix: a pet whose order book could not be read is not cached */
      try { sessionStorage.setItem(CKEY, JSON.stringify({ at: Date.now(), key: key, d: d })); } catch (e) { } return d; }); }
  /** freeDeed() -> a random numeric asset nobody has issued (404 on /assets/{A}); 6 tries. */
  function freeDeed(n) { n = n || 0; var b = new Uint8Array(8); crypto.getRandomValues(b); var A = V.randomDeed(b);
    if (PREVIEW) return Promise.resolve(A);
    return coreJ('/assets/' + A).then(function () { if (n >= 5) throw new Error('could not find a free token name'); return freeDeed(n + 1); }, function (e) { if (e && e.status === 404) return A; throw e; }); }
  /** tokenAt(A) -> {issued, block, holder, utxo} from the API (live); utxo = 'txid:vout' when the token is attached to a Bitcoin output */
  /* tie-stuck (Dec 20 2026, Evan: step 2 said 'not confirmed yet, give it one more block' for 1-2 days on several pets): a failed read was
   * answered as [] (= 'not issued'), and a token Counterparty refused (status 'invalid: ...') looked the same, so nothing ever told the two
   * apart from a token still on its way. tokenAt now also says readErr (the issuance list could not be read) and invalid (only refused rows).
   * o.noCache reads the public nodes only (a cached empty answer from node.xcpets.fun can not hide a confirmed token). */
  function tokenAt(A, o) { var bad = false, get = o && o.noCache ? coreJnc : coreJ;
    return Promise.all([get('/assets/' + A + '/issuances?verbose=true').then(function (j) { return j.result || []; }, function (e) { if (!(e && e.status === 404)) bad = true; return []; }),
      get('/assets/' + A + '/balances').then(function (j) { return j.result || []; }, function () { return []; })]).then(function (r) {
      var i = r[0].filter(function (x) { return x.status == null || x.status === 'valid'; }).sort(function (a, b) { return Number(a.tx_index) - Number(b.tx_index); })[0], h = r[1].filter(function (x) { return Number(x.quantity) > 0; })[0], inv = !i && r[0][0];
      return { issued: !!i, block: i ? i.block_index : null, holder: h ? h.address || h.utxo_address || null : null, utxo: h && h.utxo || null, iss: i || null, readErr: bad && !i, invalid: inv ? String(inv.status || 'invalid') : null }; }); } /* api-hardening: a token attached to a UTXO is held by utxo_address (was: holder null) */
  function coreJnc(path) { var bs = coreBases().filter(function (u) { return !cacheHost(u) && !netDead(u); }); if (!bs.length) return coreJ(path);
    function on(i) { if (i >= bs.length) return coreJ(path); return getJ(bs[i] + path).catch(function (e) { if (e && e.status === 404) throw e; noteNet(bs[i], e); return on(i + 1); }); }
    return on(0); }
  /* mintTxState(txid) -> 'mempool' | {block} (confirmed) | 'gone' (Bitcoin does not know it) | null (could not read) */
  function mintTxState(tx) { var B = (window.XCPETS_CONFIG || window.CFG || {}).mempoolApi || 'https://mempool.space/api';
    if (!/^[0-9a-f]{64}$/i.test(String(tx || ''))) return Promise.resolve(null);
    var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort(); }, 10000) : 0;
    return fetch(B + '/tx/' + tx + '/status', ac ? { signal: ac.signal, cache: 'no-store' } : { cache: 'no-store' }).then(function (r) { clearTimeout(tm);
      return r.status === 404 ? { gone: 1 } : r.ok ? r.json() : null; }).then(function (s) { return !s ? null : s.gone ? 'gone' : s.confirmed ? { block: Number(s.block_height) || 0 } : 'mempool'; }, function () { clearTimeout(tm); return null; }); }
  /** tieReady(id, me, w, tip) -> Promise<{ok, pd, t} | {ok: false, msg, cleared}>: THE step-2 check for every tie button (pet card, Spam City Sell,
   *  Token Press). Before Dec 20 2026 each said 'not confirmed yet, try next block' whenever the token read came back empty, forever: a step-1
   *  token whose Bitcoin transaction dropped out of the mempool, that Counterparty refused, or a read that failed all kept the pet stuck on
   *  step 2 for days. Now: confirmed token = go; still in the mempool = say so (with the tx); refused / dropped / confirmed 2+ blocks ago with
   *  no token = the pending record is cleared after one fresh chain look (chainPend finds a good token for this pet made anywhere), so the
   *  page goes back to step 1 (step 1 itself looks for an existing token first, so no second token by mistake); read failed = say so. */
  function tieReady(id, me, w, tip, again) { var pd = pend(id);
    if (!pd) return Promise.resolve({ ok: false, cleared: true, msg: 'No token from step 1 was found for #' + id + '. Start again at step 1.' });
    var short = function (A) { A = String(A || ''); return A.length > 12 ? A.slice(0, 6) + '…' + A.slice(-4) : A; }, tx = pd.mintTx && /^[0-9a-f]{64}$/i.test(pd.mintTx) ? pd.mintTx : null;
    function redo(why) { pend(id, null); delete cpMemo[id + '|' + me];
      return chainPend(id, me, w, { fresh: true }).then(function (x) { if (x && !again && x.asset !== pd.asset) return tieReady(id, me, w, tip, true);
        return { ok: false, cleared: true, msg: why + ' Nothing was burned for it. Make a fresh token with step 1 (free, only the Bitcoin fee).' }; },
        function () { pend(id, pd); return { ok: false, msg: why + ' The chain could not be checked for another token right now. Try again in a minute.' }; }); }
    return tokenAt(pd.asset).then(function (t) {
      if (t.issued) { if (t.holder && t.holder !== me) { pend(id, null); return { ok: false, cleared: true, msg: 'That token sits in another wallet. Make a fresh one.' }; } return { ok: true, pd: pd, t: t }; }
      if (t.invalid) return redo('Counterparty refused token ' + short(pd.asset) + ' (' + t.invalid + ').');
      return (tx ? mintTxState(tx) : Promise.resolve(null)).then(function (s) {
        if (s === 'mempool') return { ok: false, msg: 'Token ' + short(pd.asset) + ' is still waiting in the Bitcoin mempool (step 1 was sent at block ' + Number(pd.at || 0).toLocaleString('en-US') + '). It confirms when a block takes it; nothing else to send. Its transaction: https://mempool.space/tx/' + tx };
        if (s && s.block && tip && tip - s.block >= 2) return tokenAt(pd.asset, { noCache: true }).then(function (t2) {
          if (t2.issued) { if (t2.holder && t2.holder !== me) { pend(id, null); return { ok: false, cleared: true, msg: 'That token sits in another wallet. Make a fresh one.' }; } return { ok: true, pd: pd, t: t2 }; }
          if (t2.readErr) return { ok: false, msg: 'Could not read token ' + short(pd.asset) + ' from the Counterparty servers. Try again in a minute.' };
          return redo('The step 1 transaction confirmed in block ' + s.block.toLocaleString('en-US') + ' but Counterparty made no token ' + short(pd.asset) + ' from it' + (t2.invalid ? ' (' + t2.invalid + ')' : '') + '.'); });
        if (s === 'gone' && tip && tip - (Number(pd.at) || 0) >= 2) return redo('The step 1 transaction for token ' + short(pd.asset) + ' is no longer in the Bitcoin mempool (it dropped out and never confirmed).');
        if (!tx && tip && tip - (Number(pd.at) || 0) >= 6) return redo('Token ' + short(pd.asset) + ' never showed up on the chain.');
        if (t.readErr) return { ok: false, msg: 'Could not read token ' + short(pd.asset) + ' from the Counterparty servers. Try again in a minute.' };
        return { ok: false, msg: 'The token has not confirmed yet. Give it one more block and try again.' }; }); }); }
  /* a token made in window 1 waits here (per pet) until it confirms; shared with the pet card's Tokenize button (js/v2-pet-card.js) */
  var PK = 'xcpets-deed-pending'; function pendAll() { try { return JSON.parse(localStorage.getItem(PK) || '{}') || {}; } catch (e) { return {}; } }
  function pend(id, v) { var a = pendAll(); if (v === undefined) return a[id] || null; if (v) a[id] = v; else delete a[id]; try { localStorage.setItem(PK, JSON.stringify(a)); } catch (e) { } return null; }
  /** chainPend(id, me, w) -> Promise<pending record|null> (spam-city-tokenized-fix, Oct 25 2026). The pending store is only this browser's
   *  localStorage, so a token made somewhere else (another page, browser or device), or a store cleared by an earlier step, used to send the
   *  player back to window 1 to mint a SECOND token. This reads the chain instead: a numeric token the owner holds whose first issuance is a valid
   *  pet token for #id (V.deedIssueWhy) and that no pet is bound to yet = step 1 done; a pet:deed:id:<b36> burn from the owner in the recent
   *  XCPETS destructions = step 2 sent (tieTx). Read-only, display only, never signs. The result is saved in the same store. */
  function hex2s(h) { try { return /^[0-9a-f]+$/i.test(h || '') && h.length % 2 === 0 ? decodeURIComponent(h.replace(/(..)/g, '%$1')) : String(h || ''); } catch (e) { return String(h || ''); } }
  function chainTie(id, A, me) { var tag = V.deedPlan(id, A).tag;
    return coreJ('/assets/XCPETS/destructions?limit=1000').then(function (j) { var r = (j.result || []).filter(function (x) { return x.source === me && (x.status == null || x.status === 'valid') && hex2s(x.tag) === tag; })[0];
      return r ? { tieTx: r.tx_hash, tieBlock: Number(r.block_index) } : null; }, function () { return null; }); }
  /* spam-city-tokenized-fix: Core first (coreJ: COUNTERPARTY_CORE, then backup, proxy only when :4000 is blocked); one look per pet+wallet per 5 min */
  var cpMemo = {};
  /* tokenize-69321 (Nov 2 2026): a look that could not read the chain now REJECTS (err.lookFailed) instead of resolving null, so callers can tell
   * "no token yet" (null: step 1 is right) from "could not check" (do not offer a second mint). Failed looks are not memoized (the next look reads
   * again); o.fresh skips the 5 min memo (the pre-mint check on the pet card). */
  function chainPend(id, me, w, o) { var mk = id + '|' + me, m = cpMemo[mk]; if (!(o && o.fresh) && m && Date.now() - m.at < 300e3 && !pend(id)) return m.p.then(function (pd) { if (pd && !pend(id)) pend(id, pd); return pd; });
    var p = Promise.resolve(chainPend0(id, me, w)); cpMemo[mk] = { at: Date.now(), p: p }; p.then(null, function () { if (cpMemo[mk] && cpMemo[mk].p === p) delete cpMemo[mk]; }); return p; }
  function lookErr(id, e) { var x = new Error('could not check the chain for a token you already made for #' + id + ' (' + ((e && e.message) || e || 'read failed') + ')'); x.lookFailed = true; x.retry = true; return x; }
  function chainPend0(id, me, w) { var have = pend(id), bound = (w && w.deeds) || {};
    if (PREVIEW || !me) return Promise.resolve(have);
    var withTie = function (pd) { if (!pd || pd.tieTx) return pd; return chainTie(id, pd.asset, me).then(function (t) { if (t) { pd.tieTx = t.tieTx; pd.tieBlock = t.tieBlock; pend(id, pd); } return pd; }); };
    if (have) return withTie(have);
    /* tokenize-cap-1102 (Nov 2 2026): only the 4 newest unbound tokens were checked, so an owner who made more than 4 tokens before tying
     * (bc1qfgqx… made 14 at 974170) saw step 1 again for the older pets (= a second token). verbose=true adds asset_info.description, so
     * EVERY unbound token whose description names this pet is checked, plus the 4 newest as before (a superset of the old look). */
    return coreJ('/addresses/' + me + '/balances?limit=1000&verbose=true').then(function (j) {
      var cand = (j.result || []).filter(function (b) { return Number(b.quantity) === 1 && V.deedOk(b.asset) && !bound[b.asset]; }), seen = {};
      var as = cand.filter(function (b) { return b.asset_info && V.deedDescOk(b.asset_info.description, id); }).concat(cand.slice(0, 4))
        .map(function (b) { return b.asset; }).filter(function (A) { return seen[A] ? false : (seen[A] = 1); });
      var bad = null; /* tokenize-69321: a failed issuance read is "unknown", not "not this pet's token" */
      return Promise.all(as.map(function (A) { return coreJ('/assets/' + A + '/issuances?verbose=true').then(function (k) { var i = (k.result || []).filter(function (x) { return x.status == null || x.status === 'valid'; })[0];
        return i && !V.deedIssueWhy(i, id, me, 1e12) ? { petId: id, asset: A, mintTx: i.tx_hash, at: Number(i.block_index), fromChain: true } : null; }, function (e) { bad = bad || e; return null; }); }))
        .then(function (r) { var pd = r.filter(Boolean).sort(function (a, b) { return b.at - a.at; })[0] || null; if (!pd) { if (bad) throw lookErr(id, bad); return null; } pend(id, pd); return withTie(pd); }); }, function (e) { throw lookErr(id, e); }); }
  /** mintCheck(id, A, tip) -> Promise<plan>: the ONE pre-mint gate for every mint path (js/token-proof.js). Rejects with a clear reason when
   *  the Proof of Pet link or picture can't be built, so no wallet window opens for a token that would carry no proof. */
  function mintCheck(id, A, tip) { var TP = window.TokenProof, plan = V.mintPlan(id, A);
    if (!TP) return Promise.reject(new Error('the Proof of Pet check did not load, reload the page'));
    var why = TP.planWhy(id, plan, V); if (why) return Promise.reject(new Error(why));
    if (PREVIEW) return Promise.resolve(plan);
    return fetch('api/token-meta-state.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (st) { var w = TP.serviceWhy(st, tip); if (w) throw new Error(w); return plan; }); }
  window.V2Sales = { feed: FEED, loadDex: loadDex, normalizeDex: normalizeDex, setBase: setBase, _slice: slice, deedAssets: deedAssets, _bases: readBases, _mintScan: nodeMintAssets, mintScanState: mintScanState, _pages: pages, _memClear: function () { mem = {}; }, _blockEvents0: blockEvents0, _getJ: getJ, _xcpCredits: xcpCredits, _slimC: slimC, tok: { freeDeed: freeDeed, tokenAt: tokenAt, tieReady: tieReady, pend: pend, mintCheck: mintCheck, chainPend: chainPend, chainTie: chainTie } };
  if (!$('shop')) return;
  /* Spam City is one package: Buy / Sell (pet tokens) / Trade (swaps) / Gift (one or many), one launch gate (V.spamCityGate).
   * Trade + Gift reuse js/v2-gift.js flows; they confirm on play.html exactly like the pet.html / play.html entry points. */
  window.V2SwapGo = window.V2SwapGo || function (h) { if (PREVIEW) { toast('Preview: this would open play.html#' + esc(h) + ' to confirm in the wallet.'); return; } location.href = 'play.html#' + h; };

  /* ---- data: live world, or sample data for ?salesPreview=1 */
  var ME, W, TIP, BOOK;
  function sample() { var me = 'bc1qpreviewbuyer0000000000000000000000me', s = 'bc1qpreviewseller000000000000000000000s1', T = 972640;
    var P = [[4107, 'wojak', 'Sad Steve', 2, 3], [2231, 'pepe', 'Rare Pepe Jr', 3, 4], [3890, 'kek', 'Kekmeister', 1, 2], [1520, 'doge', 'Such Fren', 0, 2], [3301, 'lenny', 'Lenny Face', 2, 3], [2780, 'peepo', 'Peepo', 1, 1], [4012, 'kevin', 'KEVIN', 3, 5], [3555, 'bobo', 'Bobo', 0, 1], [1999, 'mumu', 'Mumu', 1, 3],
      [4200, 'snibby', 'Snibs', 2, 2], [4201, 'chud', 'Chud', 0, 1], [4202, 'dodo', 'Dodo', 1, 2], [4203, 'pepe', 'Fresh Pepe', 1, 1]];
    var byId = {}, deeds = {}, pets = P.map(function (r, i) { var p = { id: r[0], species: r[1], name: r[2], tier: r[3], stage: r[4], owner: i >= 9 ? me : s, stats: { vigor: 20 + i * 3, spark: 18 + i, grit: 25 - i, zoom: 15 + i * 2, luck: 10 + i }, gear: [], hatchBlock: T - 3000 + i * 97, breedsV2: i % 4, parents: i % 3 === 0 ? [1000 + i, 2000 + i] : null }; byId[p.id] = p; return p; });
    pets.forEach(function (p, i) { if (i === 12) return; var A = 'A1' + String(73100000000 + p.id * 7919).padStart(17, '0'); p.deed = A; deeds[A] = { petId: p.id, block: T - 700 + i, tx: 'd' + i, issuer: p.owner, holder: p.owner, prev: null }; });
    pets[11].owner = me; deeds[pets[11].deed].holder = me; deeds[pets[11].deed].issuer = s; pets[11].lastGot = T - 300; /* 4202: bought earlier, token came along: relist = 1 window */
    pets[10].owner = me; deeds[pets[10].deed].holder = 'bc1qsomeoneelse'; /* 4201: token left the wallet: remint */
    var prices = [['XCPETS', 2500e8], ['XCP', 250000000], ['XCPETS', 400e8], ['XCPETS', 120e8], ['XCP', 90000000], ['XCPETS', 300e8], ['XCP', 1500000000], ['XCPETS', 50e8], ['XCPETS', 180e8], ['XCPETS', 777e8]];
    var L = prices.map(function (x, i) { var p = pets[i], h = (('a' + i) + '0f3c9e7d2b81').slice(0, 8) + 'deadbeef' + i; return { n: i + 1, petId: p.id, seller: p.owner, block: T - 20 - i, tx: 'b' + i, order: h, orderBlock: T - 21 - i, give: p.deed, asset: x[0], price: x[1], expire: T + 200 - i * 9, status: 'open' }; });
    L.push({ n: 11, petId: 4202, seller: s, block: T - 400, tx: 'b11', order: 'c0ffee11aa', orderBlock: T - 401, give: pets[11].deed, asset: 'XCPETS', price: 333e8, expire: T - 113, status: 'sold', buyer: me, soldBlock: T - 300 });
    L.push({ n: 12, petId: 4200, seller: me, block: T - 900, tx: 'b12', order: 'c0ffee12bb', orderBlock: T - 901, give: pets[9].deed, asset: 'XCP', price: 50000000, expire: T + 150, status: 'open' });
    var items = { g1: { id: 'g1', on: 2231 }, g2: { id: 'g2', on: 4012 }, g3: { id: 'g3', on: 4200 } };
    var book = L.map(function (S) { return { tx_hash: S.order, tx_index: S.n, block_index: S.orderBlock, source: S.seller, give_asset: S.give, give_quantity: 1, give_remaining: S.status === 'open' ? 1 : 0, get_asset: S.asset, get_quantity: S.price, expiration: 288, expire_index: S.expire, status: S.status === 'open' ? 'open' : 'filled' }; });
    book[9].status = 'cancelled'; /* listing 10: cancelled on the DEX, shows the optional early unlock */
    return { me: me, tip: T, world: { byId: byId, pets: pets, listings: L, deeds: deeds, tip: T, items: items, rug: { ads: [] }, fights: [], breeds: [], gifts: [], swaps: [] }, book: book }; }
  if (PREVIEW) { /* preview only: a stand-in world for js/v2-gift.js (loaded after this file) so the Trade / Gift modals render; never boots the chain */
    var PS = sample(); ME = PS.me; W = PS.world; TIP = PS.tip; BOOK = PS.book; W.players = {}; W.players[ME] = 77; W.players['bc1qpreviewseller000000000000000000000s1'] = 12; W.playerAddr = {};
    W.swaps = [{ n: 1, from: 'bc1qpreviewseller000000000000000000000s1', mine: 3890, theirs: 4200, block: TIP - 40, expires: TIP + 968, status: 'open', tx: 'sw1' }, { n: 2, from: ME, mine: 4203, theirs: 2231, block: TIP - 5, expires: TIP + 1003, status: 'open', tx: 'sw2' }];
    W.gifts = [{ tx: 'gf1', petId: 4203, from: 'bc1qpreviewseller000000000000000000000s1', to: ME, block: TIP - 30 }];
    window.V2Mock = { ME: ME, prod: false, world: function () { return W; }, state: function () { return { tip: TIP, verified: true }; } };
    if (V._setGiveActivation) V._setGiveActivation(TIP - 100); }
  function ruleScripts() { var files = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'], all = document.scripts || [], out = [], i, j, hit, u;
    for (i = 0; i < files.length; i++) { hit = null; for (j = 0; j < all.length; j++) { u = (all[j].src || '').split('?')[0]; if (u.slice(-files[i].length - 1) === '/' + files[i]) { hit = all[j].src; break; } } if (!hit) return null; out.push(hit); } return out; }
  function dexPlain(d) { d = d || {}; return { issuances: d.issuances || [], orders: d.orders || [], matches: d.matches || [], credits: d.credits || [], destructions: d.destructions || [] }; }
  /* The light published view has pets but not the sale book. Rebuild that book from the saved feed plus a live cache read, off the main thread. */
  function bookInputs() { return getJ0('api/boot.json?t=' + Math.floor(Date.now() / 60000)).then(function (boot) { if (!boot || !boot.rows || !boot.dex) throw new Error('no saved sale book');
    if (boot.dex && boot.dexTip && boot.dexHash && boot.dexAssets) setBase(boot);
    var rows = boot.rows.slice(), hashes = Object.assign({}, boot.hashes || {}), tip = +boot.tip || 0, seed = window.XCPETS_BLOCK_HASHES || {}, sk;
    for (sk in seed) if (!hashes[sk]) hashes[sk] = seed[sk];
    function pack(dex) { return { rows: rows, hashes: hashes, tip: tip, dex: dexPlain(dex || boot.dex) }; }
    function withDex() { return loadDex(rows, { tip: tip, hashes: hashes }).then(function (d) { return pack(d || boot.dex); }, function () { return pack(boot.dex); }); }
    return coreJ('/').then(function (j) { var live = j && j.result && (j.result.counterparty_height || (j.result.last_block && j.result.last_block.block_index)) || tip; if (!(live > tip)) return withDex();
      return coreJ('/assets/XCPETS/destructions?limit=1000').then(function (d) { var have = {}; rows.forEach(function (r) { if (r && r.tx_hash) have[r.tx_hash] = 1; });
        var extra = (d.result || []).filter(function (r) { return r && r.tx_hash && !have[r.tx_hash] && Number(r.block_index) + 6 >= tip; }); if (extra.length) rows = extra.concat(rows);
        var need = {}, i; extra.forEach(function (r) { need[r.block_index] = 1; }); for (i = (+boot.dexTip || tip) + 1; i <= live; i++) if (!hashes[i]) need[i] = 1; var blocks = Object.keys(need);
        /* Same rule as rjs/chain.js: a block boot.json does not already list is kept only when two independent sources agree (or one agrees with a trusted hash). One Core answer is not stored. */
        function hashesOf(k) { if (k >= blocks.length) return null; var b = blocks[k], Ctor = window.Chain && window.Chain.Chain; if (!Ctor) return hashesOf(k + 1);
          return new Ctor().blockHash(b, null).then(function (h) { if (h) hashes[b] = h; return hashesOf(k + 1); }, function () { return hashesOf(k + 1); }); }
        tip = Math.max(tip, +live || 0); return Promise.resolve(hashesOf(0)).then(withDex); }, withDex); }, withDex); }); }
  function replayBook(inp) { var scripts = ruleScripts(); if (!scripts || typeof Worker === 'undefined') return Promise.reject(new Error('the order book could not be rebuilt in this browser'));
    return new Promise(function (ok, no) { var worker, done = false, t; try { worker = new Worker(new URL('js/v2-orderbook-worker.js?v=a5f208f817', location.href).href); } catch (e) { no(e); return; }
      t = setTimeout(function () { if (done) return; done = true; try { worker.terminate(); } catch (x) {} no(new Error('the order book read took too long')); }, 600000); /* a whole replay: ~3 min on a fast machine (Dec 2026) and growing; 4 min gave up on slower laptops right after a rules update */
      worker.onmessage = function (ev) { if (done) return; done = true; clearTimeout(t); try { worker.terminate(); } catch (x) {} var m = ev.data || {}; if (!m.ok) no(new Error(m.error || 'replay failed')); else ok(m); };
      worker.onerror = function () { if (done) return; done = true; clearTimeout(t); no(new Error('the order book could not be rebuilt')); };
      worker.postMessage({ scripts: scripts, rows: inp.rows, hashes: inp.hashes, tip: inp.tip, dex: inp.dex }); }); }
  /* Nov 23 2026 (Yuri: the Token Press asked to tie tokens again for pets already tied, and showed only 24 pets): the server's order book
   * carries deed records for listed pets only, and W.deeds was set to that list, so every other tied pet looked untied. W was also a copy
   * of the world taken when Spam City opened, before a wallet's later owner pages arrived (24 pets = the first page). Keep the view's
   * deeds under the book's, and rebuild W from the current world before the Token Press or Sell list is drawn. Display only. */
  var LAST_BOOK = null;
  function freshW() { var M = window.V2Mock, v = M && M.world && M.world(); if (!LAST_BOOK || !v || !v._view) return; W = v; applyBook(LAST_BOOK); }
  function applyBook(pack) { LAST_BOOK = pack; var view = W && W._view ? W : null, byId = {}, id, deeds = {}, pw = view || (window.V2Mock && V2Mock.world ? V2Mock.world() : null);
    if (view && view.deeds) Object.keys(view.deeds).forEach(function (k) { deeds[k] = view.deeds[k]; });
    if (pack.deeds) Object.keys(pack.deeds).forEach(function (k) { deeds[k] = pack.deeds[k]; });
    (pack.pets || []).forEach(function (p) { if (p && p.id != null) byId[p.id] = p; });
    if (view && view.byId) Object.keys(view.byId).forEach(function (k) { if (!byId[k]) byId[k] = view.byId[k]; });
    var pets = []; Object.keys(byId).forEach(function (k) { pets.push(byId[k]); });
    W = { tip: pack.tip || TIP, pets: pets, byId: byId, listings: pack.listings || [], deeds: deeds, items: (view && view.items) || {}, itemList: (view && view.itemList) || [],
      fights: (view && view.fights) || [], log: [], community: (view && view.community) || { burned: 0 }, rug: (pw && pw.rug) || { ads: [] }, ads: (pw && pw.ads) || [], breedReqs: (pw && pw.breedReqs) || [], swaps: (pw && pw.swaps) || [], gifts: (pw && pw.gifts) || [], /* motel+spam audit (Dec 3 2026): the shop's world had no breed requests or Rug Me ads, so List / Gift offered pets the rules lock (the order was signed, then ignored, the token stuck in it ~2 days). They come from the page's world now. */ players: (view && view.players) || {}, playerAddr: (view && view.playerAddr) || {} };
    TIP = W.tip || TIP; BOOK = pack.orders || []; }
  function load() { if (PREVIEW) return Promise.resolve();
    var M = window.V2Mock, S = M.state(); ME = M.ME; W = M.world(); TIP = (W && W.tip) || S.tip || 0;
    if (W && W.listings && W.listings.length && !(W._view && !S.viewVerify)) { BOOK = (S.dex && S.dex.orders) || []; return Promise.resolve(); }
    if (S.dex && S.rows && S.rows.length && W && !W._view) { BOOK = S.dex.orders || []; return Promise.resolve(); }
    /* spam-city-fast (Nov 23 2026): the game server sends the order book from its checked world (about a second); the full replay in
     * this browser (a minute or more on a phone) is the backup. */
    /* spam-city-shelves (Nov 24 2026, Jake: 'spam city games takes a long time reading the chain'): the live answer is down during every
     * world build and after every block while the server reloads, so many visits waited for the full replay. Now: the live answer if it
     * comes within 2.5 s, else the order book published with the world (instant, a few blocks older), and the live answer replaces it
     * when it lands. While the shelves are the published copy, every wallet step reads the newest blocks first (fresh()). */
    var SP = window.V2Split, live = SP && SP.serverShop ? SP.serverShop() : Promise.resolve(null), pub = SP && SP.publishedShop ? SP.publishedShop() : Promise.resolve(null);
    var quick = Promise.race([live, new Promise(function (r) { setTimeout(function () { r(null); }, 2500); })]);
    return quick.then(function (pack) { if (pack) { useBook(pack, 'server'); return; }
      return pub.then(function (pp) { if (pp) { useBook(pp, 'published'); live.then(function (lp) { if (lp && SRC === 'published') { useBook(lp, 'server'); redraw(); } else liveLater(); }); return; }
        return live.then(function (lp) { if (lp) { useBook(lp, 'server'); return; } return deviceBook(); }); }); }); }
  var SRC = '', upP = null, liveTry = 0;
  function useBook(pack, src) { SRC = src; window.__xcpShopSrc = src; applyBook(pack); }
  function deviceBook() { window.__xcpShopSrc = 'device'; return bookInputs().then(replayBook).then(function (m) { useBook(m, 'device'); }); }
  function redraw() { if (!window.V2Sales.scene.ready) return; try { render(); } catch (e) { if (typeof xcErr === 'function') xcErr('sales.render', e); } try { document.dispatchEvent(new CustomEvent('v2sales:fresh')); } catch (x) { } }
  /* published shelves: ask the server again every 30 s (10 minutes at most) for the newest book */
  function liveLater() { if (SRC !== 'published' || liveTry >= 20 || !(window.V2Split && V2Split.serverShop)) return; liveTry++;
    setTimeout(function () { if (SRC !== 'published' || upP || document.hidden) { liveLater(); return; }
      V2Split.serverShop().then(function (lp) { if (lp && SRC === 'published') { useBook(lp, 'server'); redraw(); } else liveLater(); }); }, 30000); }
  /* the newest book, before a wallet step: the server's live answer, else the full read on this device (the old path) */
  function upgrade() { if (SRC !== 'published') return Promise.resolve(); if (upP) return upP;
    var sv = window.V2Split && V2Split.serverShop ? V2Split.serverShop() : Promise.resolve(null);
    upP = sv.then(function (lp) { if (lp) { useBook(lp, 'server'); return; } return deviceBook(); }).then(function () { upP = null; redraw(); }, function (e) { upP = null; throw e; });
    return upP; }
  function fresh(fn, args) { if (PREVIEW || SRC !== 'published') return fn.apply(null, args || []);
    modal('<h3>🛒 One moment</h3><p class="sh-hint" role="status">Reading the newest blocks so this uses the latest listings. The window opens by itself.</p>');
    upgrade().then(function () { close(); fn.apply(null, args || []); }, function (e) { modal('<h3>🛒 Not yet</h3><p class="sh-warn">Could not read the newest blocks: ' + esc(e && e.message || e) + '. Nothing was sent.</p><button class="sh-btn" data-close>Close</button>'); }); }
  function shelfNote() { return SRC === 'published' ? '<p class="sh-hint" id="shShelf">🕒 Shelves from block ' + blk(W.tip || TIP) + '. Newer blocks are on their way; buying, selling and gifts read them first.</p>' : ''; }
  function on() { return PREVIEW || V.salesOn(TIP + 1); }
  function blk(n) { return Number(n).toLocaleString('en-US'); }
  function short(A) { A = String(A || ''); return A.length > 12 ? A.slice(0, 6) + '…' + A.slice(-4) : A; }

  /* ---- cards */
  var TL = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  function power(p) { return V.petPower(p); } function st(p, k) { return (p.stats && p.stats[k]) || 0; }
  var PF = window.V2PetFilter, BINDER_F = ['sp', 'tier', 'st', 'badge', 'cur', 'min', 'max', 'pw', 'bl', 'gear', 'buy', 'sort'], PICK_F = ['sp', 'tier', 'st', 'badge', 'sort'];
  function omLine(p) { return V.oldMoney(p) ? '<p class="sh-omline">' + PF.badge(p) + ' Bred while breeding cost 690. A collector mark only; it never changes how the pet plays.</p>' : ''; }
  function tierName(p) { return p.resurrected ? 'God' : p.stage >= 5 || p.mythicCare ? 'Mythic' : TL[p.tier] || ''; }
  function spName(p) { try { return (V.petSpeciesLabel ? V.petSpeciesLabel(p) : V.speciesLabel(p.species)); } catch (e) { return p.species; } }
  function art(p) { return PREVIEW || !window.V2Render ? '<img alt="" src="img/theme/sp-' + esc(String(p.species).replace(/[^a-z]/g, '')) + '.png">' : '<span class="sh-sp" data-shsp="' + p.id + '"></span>'; }
  /* token-press-speed-1104: profiled on live (G Money, 2,972 free pets) the first Token Press page froze ~1.0 s, all of it here: 48 sprites at
   * ~21 ms each (Mythic overlays). The empty canvases are placed at once (so a second paint() call skips them, same as before) and the sprites
   * are drawn in ~10 ms slices between frames, top card first, so the list shows right away and the page keeps answering. Same sprites. */
  var paintQ = [], paintOn = false;
  function paintNext(f) { if (window.requestAnimationFrame && !document.hidden) requestAnimationFrame(f); else setTimeout(f, 0); }
  function paintRun() { var R = window.V2Render, t0 = Date.now();
    while (paintQ.length && (Date.now() - t0 < 10)) { var j = paintQ.shift(); if (!j.c.isConnected) continue; try { var fr = R.petFrames(j.p, W); if (R.animate) R.animate(j.c, fr); } catch (e) { if (typeof xcErr === 'function') xcErr('sales.frames', e); } }
    if (paintQ.length) paintNext(paintRun); else paintOn = false; }
  function paint() { var R = window.V2Render; if (PREVIEW || !R || !R.petFrames) return; document.querySelectorAll('[data-shsp]').forEach(function (s) { if (s.firstChild) return; var p = W.byId[s.getAttribute('data-shsp')];
    var c = document.createElement('canvas'); c.width = c.height = 32; s.appendChild(c); if (p) paintQ.push({ c: c, p: p }); });
    if (paintQ.length && !paintOn) { paintOn = true; paintNext(paintRun); } }
  /* token badge: green = the pet owner holds the token (sellable); grey = no token yet; red = token is held elsewhere (remint to sell) */
  function deedBadge(p) { var d = V.deedOf(W, p); if (!d) return '';
    return '<div class="sh-deed' + (d.ok ? '' : ' sh-deed-bad') + '" title="Pet token ' + esc(d.asset) + (d.ok ? '' : ' (held by another address)') + '">🎟 ' + esc(short(d.asset)) + '</div>'; }
  function card(p, S, back) { var t = p.stage >= 5 ? 4 : p.tier || 0; /* card-shop-scene (owner 1:12 AM CT Oct 24): holo foil is for Mythic-stage pets only (sh-myth); others = plain card, tier-coloured border */
    return '<div class="sh-card sh-t' + t + (p.stage >= 5 || p.mythicCare ? ' sh-myth' : '') + '" data-n="' + (S ? S.n : '') + '"><div class="sh-hd"><b>' + esc(p.name || spName(p)) + '</b><i>#' + p.id + '</i></div><div class="sh-art">' + art(p) + '</div>' +
      '<div class="sh-st">' + esc(tierName(p)) + ' · ' + esc(spName(p)) + '<br><span' + (window.V2PowerTip ? V2PowerTip.attr(V2PowerTip.power(p)) : '') + '>PWR ' + power(p) + '</span> &nbsp;V' + st(p, 'vigor') + ' S' + st(p, 'spark') + ' G' + st(p, 'grit') + ' Z' + st(p, 'zoom') + ' L' + st(p, 'luck') + '</div>' +
      (window.V2Render && V2Render.eraChip ? V2Render.eraChip(W, p) : '') +
      (V.oldMoney(p) ? '<div class="sh-om">' + esc(V.OLD_MONEY_LABEL) + '</div>' : '') + deedBadge(p) +
      (S && S.price != null ? '<div class="sh-tag">' + esc(V.saleAmountText(S.asset, S.price)) + '</div>' : '') + (back || '') + '</div>'; }

  var LINES = ['Every egg here is 100% organic. No filler. I checked every byte.', 'I tried to filter the crab. The crab filtered me.', "Don't feed them after midnight. Feed them every chain day.",
    "This block's pets are extra fluffy. Low fees, high fluff.", 'KEVIN keeps staring at me. I respect that.', 'Some call it spam. I call it a hatchling.', "Wrap 'em gently. The Wojaks cry at bows.", "Nakamoto used to sleep in that cage. We don't talk about it."];
  var li = 0; function luke() { var b = $('shLuke'); if (b) b.textContent = '“' + LINES[li++ % LINES.length] + '”'; }

  function orderOf(S) { return (BOOK || []).filter(function (o) { return o.tx_hash === S.order; })[0] || null; }
  var TAB = (/^#(buy|sell|trade|gift)$/.exec(location.hash) || [0, 'buy'])[1];
  function playerLine() { var n = V.playerNo && V.playerNo(W, ME); return '<p class="sh-hint">Your player #: <b>' + (n ? esc(V.playerCode(n)) : 'none yet (play.html: “Get my player #”)') + '</b>. Friends gift to this number.</p>'; }
  function tradeHtml(b) { /* token is the pet: no swap burns. Swap = two token sends (🎁 Gift each way) or one token-for-token DEX order. */
    return '<h2 class="sec">Swap pets</h2><p class="sh-hint">Every tied pet is its token, so a swap is just two token moves:</p><ol class="sh-steps"><li><b>Two gifts:</b> you gift your pet to them, they gift theirs to you (🎁 Gift tab, only the Bitcoin fee each).</li>' +
      '<li><b>Or one DEX order:</b> give your pet token, get theirs (token for token on the Counterparty DEX). It settles on its own when they place the opposite order; nobody has to trust the other.</li></ol><p class="sh-hint">pet:swap burns do nothing from block ' + blk(V.spamCityGate()) + '.</p>'; }
  function giftHtml(b) { var all = V2Own.living(W, ME), mine = all.filter(function (p) { return V.sellStep(W, p, ME) === 'list'; }), untied = all.length - mine.length, canPress = all.filter(pressable).length, locked = untied - canPress, G = !!window.V2Gift, got = V.giftsTo ? V.giftsTo(W, ME).slice(-6).reverse() : [];
    return '<div class="sh-bar"><button class="sh-btn" id="shGiftMany"' + (G ? '' : ' disabled') + '>🎁 Gift several pets</button><span class="sh-hint">A gift is a pet token send: only the Bitcoin fee. Only tokenized (tied) pets can be gifted. Pets move for good, with their worn and bag gear.</span></div>' + (untied ? '<p class="sh-note">🏭 ' + (canPress ? canPress + ' of your pets ' + (canPress === 1 ? 'has' : 'have') + ' no token yet. Take ' + (canPress === 1 ? 'it' : 'them') + ' to the <button class="sh-link" data-tpopen>Token Press</button> first: making the token is free (only the Bitcoin fee) and the tie is 1 dander.' : (mine.length ? '' : 'None of your pets has a token yet, so there is nothing to wrap.')) + (locked ? ' ' + locked + (canPress ? ' more ' : ' of your pets without a token ') + (locked === 1 ? 'is' : 'are') + ' locked right now (listed on the DEX, in a fight, a breed request, a Rug Me ad or a pending gift/swap), so the press can\'t take ' + (locked === 1 ? 'it' : 'them') + ' until that ends.' : '') + '</p>' : '') +
      (got.length ? '<h2 class="sec">Gifts you got</h2><div class="sh-grid">' + got.filter(function (g) { return W.byId[g.petId]; }).map(function (g) { return card(W.byId[g.petId]); }).join('') + '</div>' : '') +
      '<h2 class="sec">Gift one pet</h2><div class="sh-grid">' + (mine.slice(0, 24).map(function (p) { var why = (V.giveLocks ? V.giveLocks(W, p, b) : null) || dexLock(p);
        return card(p, null, '<button class="sh-btn sh-buy' + (why ? ' sh-later' : '') + '" data-gift="' + p.id + '"' + (why ? ' title="' + esc(why) + '" disabled' : '') + '>🎁 Gift</button>'); }).join('') || '<p class="sh-hint">' + (untied ? 'No tokenized pets to gift yet.' : 'You have no pets to gift.') + '</p>') + '</div>' +
      (mine.length > 24 ? '<p class="sh-hint">Showing 24 of ' + mine.length + '. Use “Gift several pets” to filter and pick from all of them.</p>' : ''); }
  var PAGE = 0, PER = 9, ST = { open: 'Active', expired: 'Expired', sold: 'Sold', 'void': 'Ended', ended: 'Ended' };
  function mineInfo(S, p, stt) { var o = orderOf(S);
    if (stt === 'open') { var x = '<br>Ends after block ' + blk(S.expire) + ' (' + (S.expire - TIP) + ' blocks left)<br>#' + p.id + ' is locked while listed.';
      if (S.endBlock != null) return x + '<br>Unlock burn seen: the listing ends at block ' + blk(S.endBlock) + '.';
      if (o && o.status === 'cancelled') return x + '<br>Order cancelled on the DEX: nobody can buy it. <button class="sh-btn" data-unsell="' + S.n + '">Unlock in ' + (V.SALE_UNSELL_SETTLE || 6) + ' blocks (1 dander)</button>';
      return x + '<br><button class="sh-btn" data-cancel="' + S.n + '">Cancel listing</button>'; }
    return stt === 'sold' ? '<br>Sold' + (S.soldBlock ? ' at block ' + blk(S.soldBlock) : '') + (S.buyer === ME ? ' to you' : '') : stt === 'expired' ? '<br>Ended after block ' + blk(S.expire) + '. Nothing to cancel.'
      : stt === 'ended' ? '<br>Unlocked by the burn at block ' + blk(S.endBlock) + '.' : '<br>The pet or its token moved, so this listing ended.'; }
  /* shop-safety: "You have N open listings" for the connected wallet, on every tab (amount, coin, expiry, the existing cancel action). */
  /* sell sheet: a listing stopped half way (token made, tie or order not sent yet) shows a "pick up where you stopped" line on every tab. */
  function resumeLine() { if (!ME || !W) return ''; var a = pendAll(), L = Object.keys(a).map(function (k) { return W.byId[k]; }).filter(function (p) { return p && window.V2Own && V2Own.isLiving(p, ME) && V.sellStep(W, p, ME) !== 'list' && !V.saleListing(W, p.id, TIP + 1); });
    if (!L.length) return ''; var p = L[0], pd = a[p.id];
    return '<p class="sh-resume">⏸️ You stopped listing <b>' + esc(p.name || spName(p)) + ' #' + p.id + '</b> at step ' + (pd && pd.tieTx ? '3 (the DEX order)' : '2 (after the token)') + (L.length > 1 ? ' (+' + (L.length - 1) + ' more)' : '') + '. <button type="button" class="sh-btn" data-resume="' + p.id + '">Pick up here</button></p>'; }
  function openBanner(b) { if (!ME) return ''; var L = V.openListings(W, b).filter(function (S) { return S.seller === ME; }); if (!L.length) return '';
    return '<div class="sh-openbar" id="shOpenBar"><b>📋 You have ' + L.length + ' open listing' + (L.length === 1 ? '' : 's') + '</b><ul>' + L.map(function (S) { var p = W.byId[S.petId] || { id: S.petId }, o = orderOf(S);
      return '<li>#' + S.petId + ' ' + esc(p.name || '') + ' for <b class="sh-coin">' + esc(V.saleAmountText(S.asset, S.price)) + '</b> · ends after block ' + blk(S.expire) + ' (' + Math.max(0, S.expire - TIP) + ' blocks left) ' +
        (o && o.status === 'cancelled' ? '<span class="sh-hint">order cancelled</span>' : '<button class="sh-btn sh-ghost" data-cancel="' + S.n + '">Cancel</button>') + '</li>'; }).join('') + '</ul></div>'; }
  function mineBtn(S) { var o = orderOf(S); return '<span class="sh-state sh-s-open">Your listing</span> ' + (o && o.status === 'cancelled' ? '<span class="sh-hint">order cancelled</span>' : '<button class="sh-btn sh-ghost" data-cancel="' + S.n + '">Cancel</button>'); }
  var TOPN = null, TOPTRY = 0;
  function syncTop(n) { if (n) TOPN = n; var bar = $('townBar'); if (!bar) { if (TOPN && TOPTRY++ < 40) setTimeout(function () { syncTop(); }, 250); return; }
    bar.querySelectorAll('.tb-st a[href^="shop.html#"]').forEach(function (a) { var k = a.getAttribute('href').slice(10), c = TOPN && TOPN[k], b = a.querySelector('.sh-cnt');
      if (/^(buy|sell|trade|gift)$/.test(k)) { if (TAB === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
      if (c) { if (!b) { b = document.createElement('b'); b.className = 'sh-cnt'; a.appendChild(b); } b.textContent = c; } else if (b) b.remove(); }); }
  function render() { var root = $('shop'); if (!on()) { root.innerHTML = '<p class="sh-soon">The shop opens soon. Until then the cases hold card backs.</p><div class="sh-grid">' + '<div class="sh-card sh-back"></div>'.repeat(6) + '</div>'; return; }
    var b = TIP + 1, all = V.openListings(W, b).map(function (S) { var own = !!ME && S.seller === ME; return { p: W.byId[S.petId], S: S, mine: own, buy: !own && !buyWhy(S, b) }; }), /* listings-fix: own listings stay in the binder, marked Yours */
      fB = PF.load('binder'), fM = PF.load('mine'), xs = V.petFilter(W, all, fB, b), others = xs.map(function (x) { return x.S; }),
      mineAll = (W.listings || []).filter(function (S) { return S.seller === ME || S.buyer === ME; }).map(function (S) { return { p: W.byId[S.petId], S: S }; }), mine = V.petFilter(W, mineAll, fM, b).map(function (x) { return x.S; }),
      pgs = Math.max(1, Math.ceil(others.length / PER));
    PAGE = Math.min(PAGE, pgs - 1); var pg = xs.slice(PAGE * PER, PAGE * PER + PER);
    var nSell = mineAll.filter(function (x) { return x.S.seller === ME && V.saleState(W, x.S, b) === 'open'; }).length, nTrade = V.swapsFor ? V.swapsFor(W, ME, b).length : 0;
    /* shop-dedupe-1103 (owner [pt2720u] 'top and bottom seems redundant'): the lower Buy/Sell/Trade/Gift tab row is gone; the Town bar stations
     * at the top (js/v2-places.js) are the only row. syncTop() gives them what the old row had: the current tab marked, the same count badges
     * (Buy = open listings, Sell = your open listings, Trade = trades for you) and in-place switching (no reload; see the click handler). */
    syncTop({ buy: all.length, sell: nSell, trade: nTrade, gift: null });
    if (TAB === 'trade' || TAB === 'gift') { root.innerHTML = shelfNote() + resumeLine() + openBanner(b) + (TAB === 'trade' ? tradeHtml(b) : giftHtml(b)); paint(); return; }
    root.innerHTML = shelfNote() + resumeLine() + openBanner(b) + (TAB === 'sell' ? '<div class="sh-bar"><button class="sh-btn" id="shSell">List my pet</button><span class="sh-hint">Every pet sells with its own 🎟 pet token. Your token travels to the buyer with the pet.</span></div>' : /* shop-dedupe-1103: the 'N of M pets in the binder · every pet sells with its own pet token' line is dropped: the Filters summary right
       * under it already says 'showing N of M', and the token sentence is in the Sell bar and the page footer. */
      '' +
      '<div id="shBinF">' + PF.html(fB, BINDER_F, { species: PF.species(all.map(function (x) { return x.p; })), count: others.length, total: all.length }) + '</div>' +
      '<div class="sh-binder"><div class="sh-rings"></div><div class="sh-grid">' + (pg.map(function (x) { return card(x.p, x.S, x.mine ? mineBtn(x.S) : '<button class="sh-btn sh-buy' + (x.buy ? '' : ' sh-later') + '" data-buy="' + x.S.n + '">' + (x.buy ? 'Buy' : 'Buy (wait)') + '</button>'); }).join('') || '<p class="sh-hint">' + (all.length ? 'No pets match these filters.' : 'The binder is empty.') + '</p>') + '</div>' +
      '<div class="sh-pager"><button class="sh-btn" id="shPrev"' + (PAGE ? '' : ' disabled') + '>◀</button> page ' + (PAGE + 1) + ' of ' + pgs + ' <button class="sh-btn" id="shNext"' + (PAGE < pgs - 1 ? '' : ' disabled') + '>▶</button></div></div>') +
      (TAB !== 'sell' ? '' : '<h2 class="sec">My listings</h2><div id="shMineF">' + PF.html(fM, ['state', 'sort'], { count: mine.length, total: mineAll.length }) + '</div><div class="sh-mine">' + (mine.map(function (S) { var p = W.byId[S.petId], stt = V.saleState(W, S, b);
        return '<div class="sh-row">' + card(p, S) + '<div class="sh-rinfo"><span class="sh-state sh-s-' + stt + '">' + (S.buyer === ME && S.seller !== ME ? 'Bought' : ST[stt]) + '</span> Listing ' + S.n + '<br>Asks exactly ' + esc(V.saleAmountText(S.asset, S.price)) +
        mineInfo(S, p, stt) + '</div></div>'; }).join('') || '<p class="sh-hint">' + (mineAll.length ? 'No listings match.' : 'You have no listings.') + '</p>') + '</div>');
    if ($('shBinF')) PF.bind($('shBinF'), fB, 'binder', function () { PAGE = 0; render(); }); if ($('shMineF')) PF.bind($('shMineF'), fM, 'mine', render);
    paint(); }

  /* ---- modal + wallet steps */
  function modal(h) { if (window.V2Wallet && V2Wallet.feeUiOn && V2Wallet.feeUiOn() && /Open wallet window/.test(h) && h.indexOf('data-nfee') < 0) h = h.replace(/(<button[^>]*>Open wallet window<\/button>)/, '<div data-nfee="1"></div>$1');
    var m = $('shModal'); m.innerHTML = '<div class="box"><button type="button" class="sh-x" data-close="1" aria-label="Close">✕</button>' + h + '</div>'; /* Dec 2 2026 audit (U1): every shop pop-up has a ✕ and Escape closes it (it used to close only from the dark edge) */ if (!modal.esc) { modal.esc = true; document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.style.display !== 'none') m.style.display = 'none'; }); } m.style.display = 'flex'; paint(); if (window.V2Wallet && V2Wallet.mountFeeSlots) V2Wallet.mountFeeSlots(m); /* buy-card-art: draw pet sprites in modal cards (was left as an empty span) */ m.onclick = function (e) { if (e.target === m || e.target.hasAttribute('data-close')) m.style.display = 'none'; }; return m; }
  function close() { $('shModal').style.display = 'none'; }
  function toast(h) { var t = $('toasts'); var d = document.createElement('div'); d.className = 'toast'; d.innerHTML = h; t.appendChild(d); setTimeout(function () { d.remove(); }, 6000); }
  function walletDex(plan, then) { if (PREVIEW) { toast('Preview: no wallet window, nothing was sent.'); return then && then({ txid: 'f00dbabe' + 'preview'.repeat(4) }); }
    window.V2Wallet.sendDex(plan, ME).then(function (r) { toast('Sent: ' + esc(plan.label)); if (then) then(r); if (/^Buy /.test(plan.label || '')) waitNote(plan, r); }, function (e) { toast('Not sent: ' + esc(e.message || e)); }); }
  /* buy-fix: after a Buy is signed and sent, a plain 'Waiting to confirm' note (it can sit a while when earlier bitcoin is still settling) */
  function waitNote(plan, r) { modal('<h3>⏳ Waiting to confirm</h3><p class="sh-ok">Your order for #' + esc(plan.petId) + ' was sent. The pet moves to you once the next block confirms it.</p>' +
    '<p class="sh-hint">This can take a while if earlier bitcoin from this wallet is still settling. If the order drops without filling, nothing is lost: your XCPETS stay in your wallet and you can press Buy again.</p>' +
    (r && r.txid ? '<p class="sh-hint">Transaction ' + esc(String(r.txid).slice(0, 12)) + '…</p>' : '') + '<button class="sh-btn" data-close>OK</button>'); }
  function walletBurn(plan, then) { if (PREVIEW) { toast('Preview: no wallet window, nothing was sent.'); return then && then({}); }
    window.V2Wallet.send(plan, ME).then(function (r) { toast('Sent: ' + esc(plan.label)); if (then) then(r); }, function (e) { toast('Not sent: ' + esc(e.message || e)); }); }
  /* pend(): the pending-token store, defined above (shared with the pet card) */

  /* motel+spam audit (Dec 3 2026): the rules' buyGuard let a buyer pay for a pet that dies of hunger before the trade lands (applyMatch then voids the
   * listing: the XCPETS are paid, the token's pet is dead and stays with the seller). Refuse it here, with the feed margin the other checks use. */
  function buyWhy(S, b) { var why = V.buyGuard(W, S, BOOK, b, ME); if (why) return why; var p = S && W.byId[S.petId], land = b + (V.FEED_LAND_BLOCKS || 3);
    if (p && V.starvesBy && V.starvesBy(p, land)) return 'this pet starves before a buy could land: the seller has to feed it first'; return null; }
  /* motel+spam audit (Dec 3 2026): a pet whose token sits in a DEX order that is NOT a shop listing (made outside the shop, or longer than the shop's
   * expiry, so the rules skip it) still showed List / Gift, and the wallet then failed with 'does not hold enough to pay'. Say why instead. */
  function dexLock(p) { if (!p || !p.deed || !BOOK || !BOOK.length || (V.saleListing && V.saleListing(W, p.id, TIP + 1))) return null;
    var o = BOOK.filter(function (x) { return x && x.status === 'open' && x.give_asset === p.deed && x.source === ME && (x.give_remaining == null || x.give_remaining > 0) && !(x.expire_index != null && x.expire_index <= TIP); })[0];
    return o ? 'its 🎟 token is in a DEX order that is not a shop listing' + (o.expire_index ? ' (open until block ' + o.expire_index + ')' : '') + ': cancel that order in your wallet first' : null; }
  function sellable(p) { return (V.sellStep(W, p, ME) === 'list' ? !V.petFree(W, p, ME, TIP + 1) && !V.saleListing(W, p.id, TIP + 1) : !V.deedWhy(W, { petId: p.id }, ME, TIP + 1)) && !(V.giveLocks && V.giveLocks(W, p, TIP + 1)) && !dexLock(p); }
  /* token-press-freeze-1103 (owner 10:47 PM CT Nov 3 2026 'opening token press froze the site'): the Token Press and List pickers drew a card
   * plus an animated sprite canvas for EVERY free pet at once (7,242 cards / 4.7 MB of HTML / 86k nodes for a 7,365-pet wallet = ~20 s frozen
   * main thread, then animation long tasks). Now the first PICK_PER cards are drawn and 'Show more' appends the next page in place.
   * Filters + sort still run over the whole list (cheap: ~10 ms), so the count line and the order are unchanged. */
  var PICK_PER = 48;
  function pickPages(list, cardHtml, wire) { var box = document.querySelector('#shModal .sh-pick'); if (!box) return; var n = 0;
    function more() { var old = box.querySelector('.sh-more'); if (old) old.remove(); var next = list.slice(n, n + PICK_PER); n += next.length;
      var tmp = document.createElement('div'); tmp.innerHTML = next.map(cardHtml).join(''); var added = [].slice.call(tmp.children);
      added.forEach(function (el) { box.appendChild(el); wire(el); });
      if (n < list.length) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sh-btn sh-ghost sh-more'; b.textContent = 'Show ' + Math.min(PICK_PER, list.length - n) + ' more (' + n + ' of ' + list.length + ' shown)'; b.onclick = function (e) { e.stopPropagation(); more(); }; box.appendChild(b); }
      paint(); }
    more(); }
  function absorbViewPets() {
    var live = window.V2Mock && V2Mock.world && V2Mock.world();
    if (!live || !live.byId || !W || !W.pets || !W.byId || W === live) return;
    var id, p;
    for (id in live.byId) { p = live.byId[id]; if (!p || W.byId[p.id]) continue; W.byId[p.id] = p; W.pets.push(p); }
  }
  function sellPick() { fresh(sellPickNow); }
  function sellPickNow() { freshW();
    absorbViewPets();
    var live = (window.V2Mock && V2Mock.world && V2Mock.world()) || W;
    var wait = window.xcpLivingFill && (!(window.xcpRestDone && xcpRestDone(live)) || (window.xcpDiscardMiss && xcpDiscardMiss(ME).length));
    var nFree = (W && ME && window.V2Own ? V2Own.ownerPets(W, ME) : (W && W.pets || [])).filter(function (p) { return p.owner === ME && sellable(p); }).length; /* the wallet's pets, not every pet (big worlds) */
    if (wait && !sellPick.skip) {
      if (!nFree) modal('<h3>List my pet</h3><p class="small" data-petload role="status">Loading your pets…</p>');
      window.xcpLivingFill(ME).then(function () {
        absorbViewPets();
        sellPick.skip = 1;
        var m = $('shModal');
        if (m && m.style.display !== 'none' && (m.querySelector('[data-petload]') || m.querySelector('.sh-pick'))) sellPickNow();
        sellPick.skip = 0;
      }, function () { sellPick.skip = 0; });
      if (!nFree) return;
    }
    var free = (window.V2Own ? V2Own.ownerPets(W, ME) : W.pets).filter(function (p) { return p.owner === ME && sellable(p); }), fS = PF.load('sell'),
      mine = V.petFilter(W, free.map(function (p) { return { p: p }; }), fS, TIP + 1).map(function (x) { return x.p; });
    modal('<h3>List my pet</h3><p class="sh-hint">Pick a pet. Pets in a fight, a breed request, a Rug Me ad or a pending gift/swap are locked and are not shown. Pets with a 🎟 token you hold list in one wallet window.</p>' + PF.html(fS, PICK_F, { species: PF.species(free), count: mine.length, total: free.length }) + '<div class="sh-pick">' +
      (mine.length ? '' : '<p>No free pets right now.</p>') + '</div><button class="sh-btn" data-close>Close</button>');
    pickPages(mine, function (p) { return '<button class="sh-pk" data-pick="' + p.id + '">' + card(p) + '</button>'; },
      function (b) { b.onclick = function () { var p = W.byId[b.getAttribute('data-pick')], ls = lastSale(p, 'XCPETS'); viaChain(p, function () { sellPrice(p, 'XCPETS', ls ? String(ls.price / 1e8) : '100'); }); }; }); /* the first price is the last sale of this kind when there is one */
    PF.bind($('shModal'), fS, 'sell', sellPick); }
  /* shop-safety (owner 5:22 AM CT Oct 24): amounts are typed in whole coins for BOTH XCPETS and XCP (decimals up to 8 places), converted
   * exactly to base units (1 coin = 100,000,000). SALE_MIN is unchanged in base units. LOW_FLOOR = the "are you sure" floor: under 10 XCPETS or
   * 0.01 XCP the listing needs an extra tap. Display/UI only: no rule change. */
  var LOW_FLOOR = { XCPETS: 10e8, XCP: 1e6 };
  function toBase(str) { str = String(str == null ? '' : str).trim(); var m = /^(\d{1,12})(?:\.(\d{0,8}))?$/.exec(str) || /^()\.(\d{1,8})$/.exec(str); if (!m) return NaN;
    return Number(m[1] || 0) * 1e8 + Number(((m[2] || '') + '00000000').slice(0, 8)); }
  function coinLine(p, asset, ask) { var other = asset === 'XCP' ? 'XCPETS' : 'XCP';
    return '<p class="sh-confirm">You\'re selling #' + p.id + ' ' + esc(p.name || spName(p)) + ' for <b class="sh-coin">' + esc(V.saleAmountText(asset, ask)) + '</b> (not ' + other + ').</p>'; }
  function isLow(asset, ask) { return ask >= V.SALE_MIN[asset] && ask < LOW_FLOOR[asset]; }
  function lowWarn(asset) { return '<p class="sh-warn">⚠️ That is under ' + (asset === 'XCP' ? '0.01 XCP' : '10 XCPETS') + '. Low amounts sell fast and a filled order can\'t be undone.</p>'; }
  /** confirmList(p, asset, ask, go): the last screen before the wallet opens on a listing (coin in bold next to the amount; under the floor needs an extra tap). */
  var PRESS = null; /* the window button a finger / mouse is pressing right now (see sellPrice re) */
  if (typeof document !== 'undefined') document.addEventListener('pointerdown', function (e) { var b = e.target && e.target.closest && e.target.closest('#shGo,#shMint,#shTie'); PRESS = b ? { id: b.id, at: Date.now() } : null; }, true);
  function confirmList(p, asset, ask, go) { var low = isLow(asset, ask);
    modal('<h3>Check before you list</h3>' + coinLine(p, asset, ask) + '<p class="sh-hint">The DEX order gives the 🎟 token and gets exactly this amount. It lasts ' + V.SALE_EXPIRY + ' blocks unless you cancel it.</p>' +
      (low ? lowWarn(asset) + '<label class="sh-lowok"><input type="checkbox" id="shLowOk"> Yes, list #' + p.id + ' for ' + esc(V.saleAmountText(asset, ask)) + '</label><br>' : '') +
      '<button class="sh-btn" id="shConfirmGo"' + (low ? ' disabled' : '') + '>Open wallet window</button> <button class="sh-btn sh-ghost" data-close>Back</button>');
    if ($('shLowOk')) $('shLowOk').onchange = function () { $('shConfirmGo').disabled = !this.checked; };
    $('shConfirmGo').onclick = function () { if (low && !($('shLowOk') && $('shLowOk').checked)) return; go(); }; }
  function priceForm(p, asset, sticker) { var ask = toBase(sticker), bad = !(ask === ask), low = bad || !(ask >= V.SALE_MIN[asset]);
    if (bad) ask = 0;
    return { ask: ask, low: low, html: '<label>Coin <xc-select id="shAsset"><option' + (asset === 'XCPETS' ? ' selected' : '') + '>XCPETS</option><option' + (asset === 'XCP' ? ' selected' : '') + '>XCP</option></xc-select></label>' +
      '<label class="sh-amt">Amount <input id="shSticker" type="text" inputmode="decimal" autocomplete="off" value="' + esc(sticker) + '"> <b class="sh-coin">' + esc(asset) + '</b></label>' +
      (bad && String(sticker == null ? '' : sticker).trim() === '' ? '<p class="sh-hint">Pick a price below or type one, in ' + esc(asset) + '.</p>' : bad ? '<p class="sh-warn">Type a number of ' + esc(asset) + ', up to 8 decimal places.</p>' : coinLine(p, asset, ask)) +
      (!bad && low ? '<p class="sh-warn">Minimum is 1 XCPETS or 0.00001 XCP.</p>' : !bad && isLow(asset, ask) ? lowWarn(asset) : '') }; }
  /* sell sheet (Dec 3 2026, Motel + Spam City proposal 4; Jake: "lets do the entire proposal list"). Display only.
   * CHIPS: one-tap prices per coin; HINT: the last sale of the same species and rarity in that coin (from w.listings);
   * BAR: Token -> Tie -> List, read from the same step / pending record the windows use, so it shows where the player stopped. */
  var CHIPS = { XCPETS: ['69', '250', '690'], XCP: ['0.01', '0.05', '0.1'] };
  function lastSale(p, asset) { var L = (W && W.listings) || [], t = p.stage >= 5 ? 4 : p.tier || 0, best = null;
    for (var i = L.length - 1; i >= 0; i--) { var S = L[i], q = W.byId[S.petId]; if (S.status !== 'sold' || S.asset !== asset || !q || q.id === p.id || q.species !== p.species || (q.stage >= 5 ? 4 : q.tier || 0) !== t) continue; best = S; break; }
    return best; }
  function sellBar(step, pd, one) { var tokD = step === 'list' || !!pd, tieD = step === 'list' || !!(pd && pd.tieTx), now = !tokD ? 1 : !one && !tieD ? 2 : 3;
    var st = function (i, l, done) { return '<li class="' + (done ? 'sh-sb-done' : i === now ? 'sh-sb-now' : '') + '">' + (done ? '✓ ' : '') + l + '</li>'; };
    return '<ol class="sh-sbar" aria-label="Listing steps">' + st(1, '🎟 Token', tokD) + (one ? '' : st(2, '🔗 Tie', tieD)) + st(3, '🏷️ List', false) + '</ol>'; }
  function chipRow(p, asset, f) { var ls = lastSale(p, asset), cur = f.ask;
    return '<p class="sh-chips">' + CHIPS[asset].map(function (c) { var on = toBase(c) === cur; return '<button type="button" class="sh-chip' + (on ? ' on' : '') + '" data-chip="' + c + '">' + c + '</button>'; }).join('') +
      (ls ? '<button type="button" class="sh-chip" data-chip="' + esc(String(ls.price / 1e8)) + '" title="Last sale of this kind">≈ ' + esc(V.saleAmountText(asset, ls.price)) + '</button>' : '') + '</p>' +
      (ls ? '<p class="sh-hint">Last ' + esc(tierName(W.byId[ls.petId])) + ' ' + esc(spName(W.byId[ls.petId])) + ' sold for ' + esc(V.saleAmountText(asset, ls.price)) + '.</p>' : '') +
      '<p class="sh-hint">Switching the coin clears the price.</p>'; }
  function sellPrice(p, asset, sticker) { var step = V.sellStep(W, p, ME), d = V.deedOf(W, p), pd = pend(p.id), f = priceForm(p, asset, sticker);
    var tok = step === 'list' ? '<p class="sh-ok">🎟 You hold the pet token ' + esc(d.asset) + '. Listing is one wallet window.</p>'
      : d && !d.ok ? '<p class="sh-warn">The token ' + esc(short(d.asset)) + ' for #' + p.id + ' is held by another address, so it can\'t list. Make a new token: it replaces the old one.</p>'
      : '<p class="sh-hint">#' + p.id + ' has no pet token yet. Make one first (free: no XCP fee, only the Bitcoin network fee), here or at the 🏭 Token Press.</p>';
    var one = V.mintTiesOn ? V.mintTiesOn(TIP + 1) : V.rulesOn && V.rulesOn(TIP + 1); /* Spam City rule 3: the owner's mint ties the token, no tie burn */
    var steps = step !== 'list' && one ? '<ol class="sh-steps"><li><b>Window 1 of 2:</b> make the token ' + (pd ? esc(short(pd.asset)) : '') + ' (1 unit, locked, “' + esc(V.deedDesc(p.id)) + '”). It is tied to #' + p.id + ' as soon as it confirms (no tie burn).</li><li>Wait 1 block.</li><li><b>Window 2 of 2:</b> the DEX order (open List again: it is one window then).</li></ol>'
      : step === 'list' ? '<ol class="sh-steps"><li><b>One window:</b> a DEX order: give the token, get ' + esc(V.saleAmountText(asset, f.ask)) + '. It lasts ' + V.SALE_EXPIRY + ' blocks.</li></ol>'
      : '<ol class="sh-steps"><li><b>Window 1 of 3:</b> make the token ' + (pd ? esc(short(pd.asset)) : '') + ' (1 unit, locked, “' + esc(V.deedDesc(p.id)) + '”).</li><li>Wait 1 block for it to confirm.</li>' +
        '<li><b>Window 2 of 3:</b> a 1-dander burn that ties the token to #' + p.id + '.</li><li><b>Window 3 of 3:</b> the DEX order (send it right after window 2).</li></ol>';
    /* spam-city-tokenized-fix: a token already made (here, on the pet page or in another browser) is never asked for again */
    if (step !== 'list' && !(d && !d.ok) && pd) tok = pd.tieTx ? tieWait(p, pd) : '<p class="sh-ok">🎟 Token ' + esc(short(pd.asset)) + ' for #' + p.id + ' is already made' + (pd.at ? ' (block ' + blk(pd.at) + ')' : '') + '. Next is window 2: the tie burn. Do not make another token.</p>';
    if (step !== 'list' && !one && pd && pd.tieTx) steps = '<ol class="sh-steps"><li>✅ <b>Window 1 of 3:</b> token ' + esc(short(pd.asset)) + ' made' + (pd.at ? ' (block ' + blk(pd.at) + ')' : '') + '.</li><li>✅ <b>Window 2 of 3:</b> tie burn sent' + (pd.tieBlock ? ' (block ' + blk(pd.tieBlock) + ')' : '') + '.</li><li><b>Window 3 of 3:</b> the DEX order. It opens here as one window once the game data reaches block ' + blk(pd.tieBlock || TIP + 1) + '.</li></ol>';
    var btn = step !== 'list' && one ? (pd && TIP - (Number(pd.at) || 0) < 6 ? '<p class="sh-hint">Token ' + esc(short(pd.asset)) + ' sent. Waiting for 1 block: then #' + p.id + ' lists in one window.</p>' : '<button class="sh-btn" id="shMint">Open window 1 of 2</button>')
      : step === 'list' ? '<button class="sh-btn" id="shGo"' + (f.low ? ' disabled' : '') + '>Open wallet window</button>'
      : pd && pd.tieTx ? '' : pd ? '<button class="sh-btn" id="shTie"' + (f.low ? ' disabled' : '') + '>Token sent: open window 2 of 3</button>' : '<button class="sh-btn" id="shMint">Open window 1 of 3</button>';
    modal('<h3>List #' + p.id + '</h3>' + sellBar(step, pd, one) + '<div class="sh-sellrow">' + card(p, { asset: asset, price: f.ask }) + '<div class="sh-form">' + tok + f.html + chipRow(p, asset, f) + omLine(p) +
      '<p class="sh-hint">The token travels with the pet: the buyer gets both and can relist in one window. A partial fill is no sale.</p>' + steps + btn + ' <button class="sh-btn sh-ghost" data-close>Back</button><p class="sh-hint" id="shMsg"></p></div></div>');
    /* motel+spam audit (Dec 3 2026): typing a price and then tapping the window button fired the field's change first, which redrew the pop-up, so the tap
     * landed on a button that no longer existed (players had to tap twice). Now the redraw presses the same button again, on the new form with the new price
     * (the next screen shows that price before anything is signed). */
    var re = function () { var hit = PRESS && Date.now() - PRESS.at < 800 ? PRESS.id : null; PRESS = null; var a2 = $('shAsset').value;
      sellPrice(p, a2, a2 !== asset ? '' : $('shSticker').value); var nb = hit && a2 === asset && $(hit); if (nb && !nb.disabled) nb.click(); }; /* the coin switch clears the price: 100 XCP never silently becomes 100 XCPETS */
    $('shAsset').onchange = re; $('shSticker').onchange = re;
    document.querySelectorAll('#shModal [data-chip]').forEach(function (c) { c.onclick = function () { sellPrice(p, asset, c.getAttribute('data-chip')); }; });
    if ($('shGo')) $('shGo').onclick = function () { confirmList(p, asset, f.ask, function () { walletDex(V.listPlan(p.id, d.asset, asset, f.ask), close); }); };
    if ($('shMint')) $('shMint').onclick = function () { $('shMsg').textContent = 'Finding a free token name…';
      freeDeed().then(function (A) { return mintCheck(p.id, A, TIP).then(function (plan) { walletDex(plan, function (r) { pend(p.id, { petId: p.id, asset: A, mintTx: r.txid, at: TIP }); sellPrice(p, asset, sticker); }); }); }).catch(function (e) { $('shMsg').textContent = 'Not sent: ' + (e.message || e); }); };
    if ($('shTie')) $('shTie').onclick = function () { tieAndList(p, pd, asset, f.ask); }; }
  function tieAndList(p, pd, asset, ask) { var go = function () { var plan = V.deedPlan(p.id, pd.asset);
      modal('<h3>Window 2 of 3</h3><p>The token ' + esc(pd.asset) + ' is confirmed.</p><p>Now burn 1 dander with the tag<br><code>' + esc(plan.tag) + '</code></p><p class="sh-hint">Window 3 (the DEX order) opens right after.</p><button class="sh-btn" id="shGo2">Open window 2 of 3</button> <button class="sh-btn sh-ghost" data-close>Later</button>');
      $('shGo2').onclick = function () { walletBurn(plan, function (r) { pd.tieTx = (r && r.txid) || 'sent'; pend(p.id, pd);
        modal('<h3>Window 3 of 3</h3><p>The tie burn was sent. Last step: the DEX order that gives the token ' + esc(short(pd.asset)) + ' and gets exactly <b>' + esc(V.saleAmountText(asset, ask)) + '</b>.</p><p class="sh-hint">Send it now or within ' + V.SALE_ORDER_LAG + ' blocks. The pet is listed once both confirm.</p><button class="sh-btn" id="shGo3">Open window 3 of 3</button> <button class="sh-btn sh-ghost" data-close>Later</button>');
        $('shGo3').onclick = function () { confirmList(p, asset, ask, function () { walletDex(V.listPlan(p.id, pd.asset, asset, ask), function () { pend(p.id, null); close(); }); }); }; }); }; };
    if (PREVIEW) return go();
    tieReady(p.id, ME, W, TIP).then(function (R) { if (!R.ok) { $('shMsg').textContent = R.msg; return; } pd = R.pd; go(); }); } /* tie-stuck (Dec 20 2026): the shared step-2 check */
  /* ---- Token Press (owner Oct 24 2026, 5:30 AM CT): make + tie a pet token, no listing. Step 1 = the free token (only the Bitcoin fee),
   * wait 1 block, Step 2 = the 1-dander pet:deed tie burn. Reuses freeDeed / V.mintPlan / V.deedPlan / tokenAt / pend (same pending key as Sell). */
  function pressable(p) { return V2Own.isLiving(p, ME) && V.sellStep(W, p, ME) !== 'list' && !V.deedWhy(W, { petId: p.id }, ME, TIP + 1) && !(V.giveLocks && V.giveLocks(W, p, TIP + 1)); }
  function pressPick() { fresh(pressPickNow); }
  /* pet-filter audit (Dec 6 2026): the press picker's pets come from the wallet's own index (V2Own.ownerPets), kept per V2Own.stamp + tip, so a
   * filter change never walks every pet in the world (was W.pets.filter on each change). Callers never change the list (filter / map only). */
  function pressFree() { return V2Own.memo(W, ME, 'press|' + TIP, function () { return V2Own.ownerPets(W, ME).filter(pressable); }); }
  function pressPickNow() { freshW(); var free = pressFree(), fS = PF.load('press'), mine = V.petFilter(W, free.map(function (p) { return { p: p }; }), fS, TIP + 1).map(function (x) { return x.p; });
    var tied = V2Own.living(W, ME).filter(function (p) { return V.sellStep(W, p, ME) === 'list'; }).length;
    modal('<h3>🏭 Token Press</h3><p class="sh-hint">Pick a pet without a token. The press makes its 🎟 pet token and ties it to the pet: then the pet can be gifted or listed in one wallet window. ' + (tied ? 'You already have ' + tied + ' tokenized pet' + (tied === 1 ? '' : 's') + '.' : '') + ' Pets in a fight, a breed request, a Rug Me ad, a listing or a pending gift/swap are locked and are not shown.</p>' +
      PF.html(fS, PICK_F, { species: PF.species(free), count: mine.length, total: free.length }) + '<div class="sh-pick">' +
      (mine.length ? '' : '<p>' + (free.length ? 'No pets match these filters.' : 'Every pet you own already has its token (or is locked right now).') + '</p>') + '</div><button class="sh-btn" data-close>Close</button>');
    PF.bind($('shModal'), fS, 'press', pressPick);
    pickPages(mine, function (p) { var pd = pend(p.id); return '<button class="sh-pk" data-press="' + p.id + '">' + card(p, null, pd ? '<span class="sh-hint">Step 1 sent</span>' : '') + '</button>'; },
      function (b) { b.onclick = function () { var p = W.byId[b.getAttribute('data-press')]; viaChain(p, function () { press(p); }); }; }); }
  /* spam-city-tokenized-fix: before a pet's Token Press / List screen is drawn, a tied pet drops its pending record, and a pet with no local
   * record gets one from the chain (chainPend), so a token made on the pet page or in another browser is never asked for again (window 1). */
  function viaChain(p, draw) { var d = V.deedOf(W, p); if (d && d.ok) { pend(p.id, null); return draw(); }
    var pd = pend(p.id); if (pd && pd.tieTx) return draw(); if (PREVIEW) return draw();
    modal('<h3>#' + p.id + '</h3><p class="sh-hint">Checking the chain for a token you already made…</p>');
    /* tokenize-69321: a failed look is "could not check", not "no token": say so and offer Try again instead of opening window 1 (a second mint) */
    chainPend(p.id, ME, W).then(draw, function (e) { if (!(e && e.lookFailed)) return draw();
      modal('<h3>#' + p.id + '</h3><p class="sh-warn">⚠️ ' + esc(e.message) + '. Step 1 waits so you don\'t make a second token by mistake.</p><p><button class="sh-btn" id="shLookAgain">🔎 Try again</button> <button class="sh-btn" data-close>Close</button></p>');
      var b = $('shLookAgain'); if (b) b.onclick = function () { viaChain(p, draw); }; }); }
  function tieWait(p, pd) { return '<p class="sh-ok">💌 The tie burn for #' + p.id + ' (token ' + esc(short(pd.asset)) + ') was sent' + (pd.tieBlock ? ' and confirmed in block ' + blk(pd.tieBlock) : '') + '. Nothing else to send: #' + p.id + ' shows as tied once the game data reaches that block' + (TIP ? ' (it is at block ' + blk(TIP) + ' now)' : '') + '.</p>'; }
  function press(p) { var pd = pend(p.id), one = V.mintTiesOn ? V.mintTiesOn(TIP + 1) : false, waitB = pd ? 1 - (TIP - (Number(pd.at) || 0)) : 1;
    var steps = one ? '<ol class="sh-steps"><li><b>Step 1:</b> make the token (1 unit, locked, “' + esc(V.deedDesc(p.id)) + '”). Free: only the Bitcoin network fee. It is tied as soon as it confirms.</li></ol>'
      : '<ol class="sh-steps"><li' + (pd ? ' class="sh-done"' : '') + '><b>Step 1:</b> make the token' + (pd ? ' ' + esc(short(pd.asset)) + ' ✔ sent' : '') + ' (1 unit, locked, “' + esc(V.deedDesc(p.id)) + '”). Free: only the Bitcoin network fee.</li><li>Wait 1 block for it to confirm.</li><li><b>Step 2:</b> burn 1 dander with the tag <code>pet:deed:' + p.id + ':…</code> to tie the token to #' + p.id + '.</li></ol>';
    var btn = pd && pd.tieTx ? tieWait(p, pd) : !pd ? '<button class="sh-btn" id="tpMint">Step 1: make the token</button>'
      : one ? '<p class="sh-hint">Token ' + esc(short(pd.asset)) + ' sent. It is tied once it confirms.</p>'
      : '<button class="sh-btn" id="tpTie">Step 2: tie it (1 dander)</button>' + (waitB > 0 && !PREVIEW ? '<p class="sh-hint">Step 1 was sent at block ' + blk(pd.at) + '. Step 2 works once the token has confirmed (1 block).</p>' : '');
    modal('<h3>🏭 Token Press · #' + p.id + '</h3><div class="sh-sellrow">' + card(p) + '<div class="sh-form"><canvas class="tp-anim" id="tpAnim" width="160" height="112" aria-label="The Token Press"></canvas>' + steps + btn +
      ' <button class="sh-btn sh-ghost" data-close>Back</button><p class="sh-hint">No listing here: once tied, gift it at the 🎁 Gift Wrap counter or list it at the register (one wallet window).</p><p class="sh-hint" id="shMsg"></p></div></div>');
    if (window.V2PressAnim) V2PressAnim.frameAt($('tpAnim'), pd ? 1900 : 0, p, { onload: function () { V2PressAnim.frameAt($('tpAnim'), pd ? 1900 : 0, p); } });
    if ($('tpMint')) $('tpMint').onclick = function () { $('shMsg').textContent = 'Finding a free token name…';
      freeDeed().then(function (A) { return mintCheck(p.id, A, TIP).then(function (plan) { walletDex(plan, function (r) { pend(p.id, { petId: p.id, asset: A, mintTx: r.txid, at: TIP }); press(p); }); }); }).catch(function (e) { $('shMsg').textContent = 'Not sent: ' + (e.message || e); }); };
    if ($('tpTie')) $('tpTie').onclick = function () { var go = function () { walletBurn(V.deedPlan(p.id, pd.asset), function (r) { pd.tieTx = (r && r.txid) || 'sent'; pend(p.id, pd); pressDone(p, pd.asset); }); };
      if (PREVIEW) return go();
      tieReady(p.id, ME, W, TIP).then(function (R) { if (!R.ok) { if (R.cleared) { press(p); } $('shMsg').textContent = R.msg; return; } pd = R.pd; go(); }); }; } /* tie-stuck (Dec 20 2026): the shared step-2 check */
  function pressDone(p, A) { modal('<h3>🏭 Pressed!</h3><canvas class="tp-anim tp-big" id="tpAnim" width="160" height="112" aria-label="The Token Press pressing #' + p.id + ' into a token card"></canvas><p class="sh-ok">The tie burn for #' + p.id + ' was sent. Token ' + esc(A) + ' is tied once the burn confirms.</p><p class="sh-hint">Then gift it at the 🎁 Gift Wrap counter or list it at the register in one wallet window.</p><button class="sh-btn" data-close>Done</button>');
    if (window.V2PressAnim) V2PressAnim.play($('tpAnim'), p, { asset: A }); }
  function buy(n) { fresh(buyNow, [n]); }
  function buyNow(n) { var S = W.listings.filter(function (x) { return x.n === n; })[0], p = S && W.byId[S.petId]; if (!S || !p) { toast('That listing just ended.'); return; } var why = buyWhy(S, TIP + 1), gear = (p.gear || []).length;
    modal('<h3>Buy #' + p.id + '?</h3><div class="sh-sellrow">' + card(p, S) + '<div class="sh-form">' + omLine(p) + '<p>You pay exactly <b>' + esc(V.saleAmountText(S.asset, S.price)) + '</b> and get #' + p.id + (gear ? ' with its ' + gear + ' worn and bag gear' : ' and any worn and bag gear') + ', plus its 🎟 pet token ' + esc(short(S.give)) + '.</p>' +
      '<p class="sh-hint">One wallet window: a DEX order that gives this amount and gets the token. It expires after 1 block. The pet moves to you when the match completes on chain. Keep the token to relist the pet in one window.</p>' +
      (why ? '<p class="sh-warn">' + esc(why) + '</p>' : '<p class="sh-ok">Checked against this pet\'s own order book: the listing is open.</p>') +
      '<button class="sh-btn" id="shBuyGo"' + (why ? ' disabled' : '') + '>Open wallet window</button> <button class="sh-btn sh-ghost" data-close>Back</button></div></div>');
    if (!why) $('shBuyGo').onclick = function () { walletDex(V.buyPlan(S), close); }; }
  function cancel(n) { fresh(cancelNow, [n]); }
  function cancelNow(n) { var S = W.listings.filter(function (x) { return x.n === n; })[0]; if (!S) { toast('That listing just ended.'); return; }
    modal('<h3>Cancel listing ' + S.n + '?</h3><p>One wallet window: a Counterparty cancel of the order ' + esc(String(S.order).slice(0, 8)) + '….</p><p class="sh-hint">Once the cancel confirms nobody can buy #' + S.petId + '. It stays locked until block ' + blk(S.expire) + ', or press “Unlock” after the cancel for a 1-dander burn that frees it ' + (V.SALE_UNSELL_SETTLE || 6) + ' blocks later.</p>' +
      '<button class="sh-btn" id="shCanGo">Open wallet window</button> <button class="sh-btn sh-ghost" data-close>Keep it listed</button>');
    $('shCanGo').onclick = function () { walletDex(V.cancelPlan(S), close); }; }
  function unsell(n) { fresh(unsellNow, [n]); }
  function unsellNow(n) { var S = W.listings.filter(function (x) { return x.n === n; })[0]; if (!S) { toast('That listing just ended.'); return; } var plan = V.unsellPlan(S);
    modal('<h3>Unlock #' + S.petId + ' early?</h3><p>Burn 1 dander with the tag<br><code>' + esc(plan.tag) + '</code></p><p class="sh-hint">The listing ends ' + (V.SALE_UNSELL_SETTLE || 6) + ' blocks after the burn confirms. You keep the pet and its token.</p><button class="sh-btn" id="shUnGo">Open wallet window</button> <button class="sh-btn sh-ghost" data-close>Back</button>');
    $('shUnGo').onclick = function () { walletBurn(plan, close); }; }

  document.addEventListener('click', function (e) { var t = e.target; if (!t.closest) return;
    if (t.closest('[data-tab]')) { TAB = t.closest('[data-tab]').getAttribute('data-tab'); try { history.replaceState(null, '', '#' + TAB); } catch (x) { } render(); return; }
    /* shop-dedupe-1103: a Town bar station on this page switches in place like the old lower tabs did (no reload). Before the shop is ready
     * the plain link still reloads into that station (js/v2-places.js hashchange). Token Press opens the press, as #press does on load. */
    var ts = t.closest('#townBar .tb-st a[href^="shop.html#"]'), tk = ts && ts.getAttribute('href').slice(10);
    /* token-press-speed-1104: a station clicked BEFORE the shop is ready used to reload the page (hashchange), which threw away the chain read
     * in progress and started it again (a first visit: ~17 s more). Now it only sets the station; the shop opens on it when it is ready
     * (render() reads TAB; js/v2-shop-scene.js opens the press for #press on v2sales:ready). */
    if (ts && !window.V2Sales.scene.ready && /^(buy|sell|trade|gift|press)$/.test(tk) && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault(); if (tk !== 'press') TAB = tk; try { history.replaceState(null, '', '#' + tk); } catch (x) { }
      toast((tk === 'press' ? 'The Token Press' : 'That station') + ' opens by itself as soon as the shop has read the chain.'); return; }
    if (ts && window.V2Sales.scene.ready && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      if (/^(buy|sell|trade|gift)$/.test(tk)) { e.preventDefault(); window.V2Sales.scene.tab(tk); return; }
      if (tk === 'press' && window.V2ShopScene) { e.preventDefault(); try { history.replaceState(null, '', '#press'); } catch (x) { } window.V2ShopScene.act('press'); return; } }
    if (t.closest('[data-resume]')) { var rp = W.byId[t.closest('[data-resume]').getAttribute('data-resume')]; if (rp) fresh(function () { viaChain(rp, function () { sellPrice(rp, 'XCPETS', '100'); }); }); return; }
    if (t.id === 'shGiftMany' && window.V2Gift) { fresh(function () { window.V2Gift.picker(); }); return; } if (t.closest('[data-gift]') && window.V2Gift) { var gid = Number(t.closest('[data-gift]').getAttribute('data-gift')); fresh(function () { window.V2Gift.gift([gid]); }); return; }
    if (t.id === 'shSwapGo' && window.V2Gift) { var sid = Number($('shSwapId').value), sp = W.byId[sid]; if (!sp || sp.owner === ME || sp.dead || sp.released || sp.community) { toast('Enter the # of a living pet someone else owns.'); return; } fresh(function () { window.V2Gift.swap(sid); }); return; }
    if (t.closest('[data-swapgo]')) { window.V2SwapGo(t.closest('[data-swapgo]').getAttribute('data-swapgo')); return; }
    if (t.closest('[data-tpopen]')) { close(); pressPick(); return; }
    if (t.id === 'shSell') sellPick(); else if (t.id === 'shPrev') { PAGE--; render(); } else if (t.id === 'shNext') { PAGE++; render(); }
    else if (t.closest('[data-buy]')) buy(Number(t.closest('[data-buy]').getAttribute('data-buy'))); else if (t.closest('[data-cancel]')) cancel(Number(t.closest('[data-cancel]').getAttribute('data-cancel')));
    else if (t.closest('[data-unsell]')) unsell(Number(t.closest('[data-unsell]').getAttribute('data-unsell'))); });
  /* card-shop-scene: read-only hooks for js/v2-shop-scene.js. The scene only opens these existing flows; it never composes or signs. */
  /* the scene draws every animation frame and read data() each time: V2Own.living copied and filtered the whole wallet per frame (taps-giant
   * robot, Dec 11 2026: 100,000-pet wallet, "Next: recipient" froze shop.html 1,012 ms, busiest isLiving 3.3 s). Same list while the world,
   * wallet, block and pet count are the same (a death or a move comes with a new block or a new pet, which rebuilds it). */
  var MINE = { k: null, w: null, v: [] };
  function sceneMine() { var k = [ME, TIP, W && W.pets ? W.pets.length : 0].join('|'); if (MINE.w !== W || MINE.k !== k) MINE = { k: k, w: W, v: V2Own.living(W, ME) };
    return MINE.v; }
  window.V2Sales.scene = { ready: false, data: function () { var b = TIP + 1, open = on() && W ? V.openListings(W, b) : [];
      return { W: W, ME: ME, TIP: TIP, on: on(), preview: PREVIEW, listings: open.map(function (S) { var own = !!ME && S.seller === ME; return { p: W.byId[S.petId], S: S, mine: own, buy: !own && !buyWhy(S, b) }; }).filter(function (x) { return x.p; }), /* listings-fix (owner 9:42 PM CT Oct 30): the seller's own open listings show too, marked as theirs */
        mine: sceneMine(), sellable: function (p) { return sellable(p); } }; },
    card: card, paint: function () { paint(); }, buy: function (n) { buy(n); }, cancel: function (n) { cancel(n); }, sellPick: function () { sellPick(); }, pressPick: function () { pressPick(); }, press: function (id) { fresh(function () { var p = W && W.byId[id]; if (p) viaChain(p, function () { press(p); }); }); }, pressable: function (p) { return pressable(p); }, sell: function (id) { fresh(function () { var p = W && W.byId[id]; if (p) viaChain(p, function () { sellPrice(p, 'XCPETS', 100); }); }); },
    tab: function (t) { TAB = t; try { history.replaceState(null, '', '#' + t); } catch (x) { } render(); var r = $('shop'); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, toast: toast, lines: LINES };
  function start() { if (!PREVIEW && window.xcpLivingRest) window.xcpLivingRest(); var root = $('shop'); if (root && !PREVIEW) root.innerHTML = '<p class="sh-hint">Reading the order book…</p>';
    load().then(function () { render(); luke(); setInterval(luke, 9000); window.V2Sales.scene.ready = true; try { document.dispatchEvent(new CustomEvent('v2sales:ready')); } catch (x) { } }, function (e) { if (root) root.innerHTML = '<p class="sh-warn">Could not read the order book: ' + esc(e.message || e) + '</p>'; }); }
  window.V2Sales.start = start; window.V2Sales.sample = sample; window.V2Sales._sellPrice = function (id, a, s) { sellPrice(W.byId[id], a || 'XCPETS', s || 100); }; window.V2Sales._buy = buy; window.V2Sales._press = function (id) { press(W.byId[id]); }; window.V2Sales._pressDone = function (id) { pressDone(W.byId[id], 'A1234567890123456789'); }; window.V2Sales._pressPick = pressPick; window.V2Sales._tab = function (t) { TAB = t; render(); }; window.V2Sales._tie = function (id) { var p = W.byId[id]; tieAndList(p, pend(id) || { asset: 'A1234567890123456789' }, 'XCPETS', 100e8); };
  if (PREVIEW) start();
})();

/* stale-data note: shown when sale data comes from the last saved copy */
(function(){ if (typeof window === 'undefined') return;
  window.addEventListener('xcpets-dex-stale', function(ev){
    if (document.getElementById('dexStaleNote')) return;
    var t = ev && ev.detail && ev.detail.at ? new Date(ev.detail.at).toLocaleString() : 'earlier';
    var n = document.createElement('div'); n.id = 'dexStaleNote';
    n.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;max-width:520px;margin:0 auto;padding:6px 10px;border-radius:8px;background:#3a2a00;color:#ffd166;font:12px/1.35 sans-serif;text-align:center;box-sizing:border-box';
    n.textContent = 'Chain servers are slow right now, so sale data may be stale (saved ' + t + ').';
    (document.body || document.documentElement).appendChild(n);
  });
})();
