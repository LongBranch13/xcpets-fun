/*!
 * XCPETS chain.js — READ-ONLY chain access with API fallback. GET requests only; never posts, signs or broadcasts.
 * CORS (checked 2026-10-11 with Origin: https://xcpets.fun): api.xcp.fun/node/v2 answers Access-Control-Allow-Origin: * ;
 * api.counterparty.io:4000 answered OPTIONS 204 with ACAO * but was slow/timeouts in testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../js/config.js')); else root.Chain = factory(root.XCPETS_CONFIG);
})(typeof self !== 'undefined' ? self : this, function (CFG) {
  'use strict';
  // From config.js: mainnet = xcp.fun then counterparty.io; testnet4/signet = the official Counterparty node for that network.
  var APIS = CFG.read.slice();
  /* block-hash order (2026-10-16): first read API, then mempool.space (fast, CORS-friendly), then the remaining Counterparty APIs (api.counterparty.io:4000 often times out, which browsers report as a CORS error) */
  /* 2026-10-19 (family-tree-fix): blockstream.info added as a second plain-text backup on mainnet (CORS *, same answer format as mempool.space). */
  /* smooth-perf (2026-10-19): mempool.space first, then the primary read API. Block hashes are the same 64-hex values from every source; this only keeps
   * hash lookups off api.xcp.fun, which rate-limits us (429). */
  var BLOCK_APIS = ['mempool:' + CFG.mempoolApi + '/block-height/'].concat(CFG.read.slice(0, 1).map(function (b) { return b + '/blocks/'; }))
    .concat(CFG.network === 'mainnet' ? ['mempool:https://blockstream.info/api/block-height/'] : []).concat(CFG.read.slice(1).filter(function (b) { return b !== CFG.coreFallback; }).map(function (b) { return b + '/blocks/'; })); /* direct-counterparty-api: hashes never from the api.xcp.fun proxy (mempool.space + blockstream.info + Core nodes) */
  var ASSET = CFG.asset;
  var READ_MS = 8000, FINAL_DEPTH = 6;
  /* Failover (2026-10-16, Jake approved): per-request timeouts PRIMARY_MS (first server) / BACKUP_MS (others); on HTTP 429/5xx, timeout or network
   * error go straight to the next server; after a full pass wait a short backoff (Retry-After honoured up to 2 s, else 400 ms) and try every server
   * once more; give up when the per-request DEADLINE_MS would be exceeded. A server that just timed out or failed is tried LAST for SICK_MS.
   * Only the order/timing of GETs changes: the same JSON is returned on success, so data and replays are identical. */
  /* smooth-perf (owner approved 2026-10-19): fail fast. A load once took 41 s when api.xcp.fun answered 429 and the two :4000 backups each ran into a
   * 5 s timeout one after the other. Now the first healthy server is tried alone (PRIMARY_MS 5 s); if it fails (429/5xx/timeout/network), ALL the
   * other servers are asked AT THE SAME TIME (BACKUP_MS 3 s each) and the first good answer wins (the others are aborted). After a failed pass, wait
   * the short backoff (Retry-After honoured up to 2 s) and do one more pass, inside DEADLINE_MS (12 s). Servers that failed are remembered as sick
   * for SICK_MS in sessionStorage too, so the next page in this tab starts with a healthy one. Only the order/timing of GETs changes: the JSON returned
   * on success is the same, so data and replays are identical. (Not done, owner decision: falling back to the last known chain height when the tip
   * read fails; tip is a replay input.) */
  var PRIMARY_MS = 4000, PRE_MS = 3000, HEDGE_MS = 1200 /* direct-counterparty-api: a blocked :4000 trips in 3 s, then is remembered for the session; nav-cache-1102: the backup node starts racing after 1.2 s (was 2.5 s); a node that closes the connection hands over at once */, BACKUP_MS = 3000, DEADLINE_MS = 12000, BACKOFF_MS = 400, MAX_RETRY_AFTER_MS = 2000, SICK_MS = 30000, PASSES = 2, BLOCK_CONC = 6;
  var SICK_KEY = 'xcpets-api-sick', sick = (function () { try { var o = JSON.parse(sessionStorage.getItem(SICK_KEY)) || {}, t = Date.now(), r = {}; Object.keys(o).forEach(function (k) { if (o[k] > t) r[k] = o[k]; }); return r; } catch (e) { return {}; } })();
  /* direct-counterparty-api (2026-10-25): CFG.coreFallback (api.xcp.fun/node, an unpublished proxy of Core) is only asked once EVERY direct Core
   * node failed with a timeout / network error in the last SICK_MS (port 4000 blocked on this network). A 429 or 5xx from a Core node never
   * opens it: busy is not blocked, and the proxy rate-limits harder. netSick = bases whose last failure was a timeout / network error. */
  var FALLBACK = CFG.coreFallback || null, NET_KEY = 'xcpets-api-netsick', netSick = (function () { try { var o = (function () { try { localStorage.removeItem(NET_KEY); } catch (e) {} return JSON.parse(sessionStorage.getItem(NET_KEY)) || {}; })(), t = Date.now(), r = {}; Object.keys(o).forEach(function (k) { if (o[k] > t) r[k] = o[k]; }); return r; } catch (e) { return {}; } })();
  function setNetSick(b) { netSick[String(b)] = now() + 10 * 60e3; /* remembered 10 min per session: a network that blocks :4000 pays the timeout once */ try { sessionStorage.setItem(NET_KEY, JSON.stringify(netSick)); } catch (e) {} } /* burn-check-fix: session only again; a localStorage copy kept one slow moment blocking every visit for 10 min */
  function clearNetSick(b) { if (netSick[String(b)]) { delete netSick[String(b)]; try { sessionStorage.setItem(NET_KEY, JSON.stringify(netSick)); } catch (e) {} } }
  function fallbackOk(bases) { var t = now(), core = bases.filter(function (b) { return b !== FALLBACK && typeof b === 'string'; }); return core.length > 0 && core.every(function (b) { return netSick[String(b)] > t; }); }
  function saveSick() { try { sessionStorage.setItem(SICK_KEY, JSON.stringify(sick)); } catch (e) {} }
  function setSick(b) { sick[String(b)] = now() + SICK_MS; saveSick(); }
  function clearSick(b) { if (sick[String(b)]) { delete sick[String(b)]; saveSick(); } }
  function now() { return Date.now(); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function retryAfterMs(r) { var h = r && r.headers && r.headers.get ? r.headers.get('Retry-After') : null, n = h != null ? Number(h) : NaN; return isFinite(n) && n >= 0 ? Math.min(MAX_RETRY_AFTER_MS, n * 1000) : null; }
  /* api-hardening (2026-10-27): Counterparty Core answers 400 (bad request: ValueError / ComposeError, the same on every node), 409 (a pending
   * transaction in its mempool conflicts) and 503 (node not ready / catching up / bitcoind busy) with {"error": "..."}. errNote reads that text
   * (1.5 s max) so the message says what the node said. 503 and 409 wait at least 1 s before the next pass; a 503 node is marked sick. When EVERY
   * failure was a 400, the second pass is skipped (asking again gives the same answer) and the node's reason is shown. Same GETs, same JSON on
   * success, so data and replays are unchanged. */
  function errNote(status, txt) { var m = ''; try { var j = JSON.parse(txt); m = j && (j.error || j.message) || ''; if (typeof m !== 'string') m = JSON.stringify(m); } catch (e) { m = /^\s*</.test(txt || '') ? '' : String(txt || ''); }
    m = m.replace(/\s+/g, ' ').trim().slice(0, 200);
    var k = status === 503 ? 'node busy or still catching up, try again shortly' : status === 409 ? 'a pending transaction conflicts, wait for it to confirm' : status === 400 ? 'request rejected' : status === 429 ? 'rate limited' : status === 404 ? 'not found' : '';
    return k + (m ? (k ? ': ' : '') + m : ''); }
  function readNote(r) { var t = typeof r.text === 'function' ? Promise.resolve().then(function () { return r.text(); }).catch(function () { return ''; }) : Promise.resolve('');
    return Promise.race([t, wait(1500).then(function () { return ''; })]).then(function (x) { return errNote(r.status, x); }); }
  /** failover(f, bases, path, parse, opts) -> Promise of parse(response) from the first server that answers OK (see the notes above). */
  function failover(f, bases, path, parse, opts) {
    opts = opts || {}; var start = now(), deadline = start + (opts.deadline || DEADLINE_MS), errs = [], passes = opts.passes || PASSES, backoff = BACKOFF_MS, onlyBad = true, badMsg = '';
    function attempt(base, ms, ac) {
      var url = typeof base === 'function' ? base(path) : base + path;
      return fetchT(f, url, ms, ac).then(function (r) {
        if (!r.ok) { var ra = retryAfterMs(r); if (ra != null) backoff = Math.max(backoff, ra); if (r.status === 429 || r.status >= 500) setSick(base); if (r.status === 503 || r.status === 409) backoff = Math.max(backoff, 1000);
          return readNote(r).then(function (note) { var e = new Error(String(base).split('/v2')[0] + ' HTTP ' + r.status + (note ? ' (' + note + ')' : '')); e.status = r.status; e.note = note; throw e; }); }
        return parse(r, base); }).then(function (v) { clearSick(base); clearNetSick(base); return v; }, function (e) { var m = e && e.message || String(e); if (!(ac && ac.signal && ac.signal.aborted && ac.won)) { errs.push(m); if (e && e.status === 400) badMsg = badMsg || e.note || m; else onlyBad = false; if (/timed out|fetch|network/i.test(m) && !/HTTP \d/.test(m)) { setSick(base); setNetSick(base); } } throw e; });
    }
    function race(list, ms) { /* every server in `list` at once; first good answer wins, the rest are aborted */
      return new Promise(function (res, rej) { var left = list.length, done = false, acs = [];
        list.forEach(function (base) { var ac = typeof AbortController !== 'undefined' ? new AbortController() : null; acs.push(ac);
          attempt(base, ms, ac).then(function (v) { if (done) return; done = true; acs.forEach(function (a) { if (a && a !== ac) { a.won = true; try { a.abort(); } catch (e) {} } }); res(v); },
            function () { if (--left === 0 && !done) { done = true; rej(new Error('pass failed')); } }); }); }); }
    function pass(n) {
      var t = now(), fb = FALLBACK && bases.indexOf(FALLBACK) >= 0 && !fallbackOk(bases), usable = fb ? bases.filter(function (b) { return b !== FALLBACK; }) : bases, /* proxy fallback closed unless every Core node is network-blocked */
        healthy = usable.filter(function (b) { return !(sick[String(b)] > t); }), list = healthy.length ? healthy : usable.slice(), left = deadline - t;
      if (left < 500) return Promise.reject(new Error('all APIs failed (deadline): ' + errs.join('; ')));
      /* the primary (first configured server) is tried alone while it is healthy; otherwise every healthy server is asked at once */
      /* direct-counterparty-api: hedge. If the primary has not answered after HEDGE_MS (a blocked port 4000 just hangs), the backups start too
       * instead of waiting out the whole primary timeout; a healthy primary answers well before that, so the healthy path makes no extra calls. */
      var step = list[0] === bases[0] ? new Promise(function (res, rej) { var rest = list.slice(1), done = false, out = 0, started = false, hedge = null;
          function fin(ok, v) { if (done) return; if (ok) { done = true; clearTimeout(hedge); res(v); } else if (--out <= 0 && (started || !rest.length)) { done = true; clearTimeout(hedge); rej(new Error('pass failed')); } }
          function go2() { if (started || done) return; started = true; var l2 = deadline - now(); if (!rest.length || l2 < 500) { if (out <= 0) fin(false); return; } out++; race(rest, Math.min(l2, opts.backupMs || BACKUP_MS)).then(function (v) { fin(true, v); }, function () { fin(false); }); }
          out++; attempt(list[0], Math.min(left, n === 0 ? (opts.primaryMs || PRIMARY_MS) : (opts.backupMs || BACKUP_MS))).then(function (v) { fin(true, v); }, function () { go2(); fin(false); });
          if (rest.length) hedge = setTimeout(go2, opts.hedgeMs || HEDGE_MS); })
        : race(list, Math.min(left, opts.backupMs || BACKUP_MS));
      return step.catch(function () { if (onlyBad && badMsg) { var eb = new Error('The Counterparty node rejected this request (HTTP 400): ' + badMsg); eb.status = 400; eb.all = errs.slice(); throw eb; }
        if (n + 1 >= passes) throw new Error('all APIs failed: ' + errs.join('; '));
        var bo = Math.min(backoff, Math.max(0, deadline - now() - 500)); return wait(bo).then(function () { return pass(n + 1); }); });
    }
    /* feed-fallback (api-reduction preview, owner approved 2026-10-25): every Core node remembered as network-blocked (10 min, kept across visits)
     * -> ONE short probe of the first node instead of waiting out the timeouts; if it fails the read fails at once (the page uses the game feed). */
    /* burn-check-fix: opts.patient (burn safety reads) skips the remembered-blocked shortcut and does the full failover; the probe asks EVERY
     * Core node (api.unspendablelabs.com too), PROBE_MS each, and any answer clears that node. */
    if (!FALLBACK && !opts.patient && allNetSick(bases)) { var prs = bases.filter(function (b) { return typeof b === 'string'; });
      if (!probeP || now() - probeAt > 30e3) { probeAt = now(); probeP = new Promise(function (res, rej) { var left = prs.length, ok = false, last = null;
          prs.forEach(function (pr) { fetchT(f, pr + '/', PROBE_MS).then(function (r) { if (!r.ok && r.status !== 429) throw new Error('HTTP ' + r.status); clearNetSick(pr); if (!ok) { ok = true; res(); } }).catch(function (e) { last = e; if (--left === 0 && !ok) rej(last); }); }); });
        probeP.catch(function () {}); } /* one shared probe per 30 s, not one per read */
      return probeP.then(function () { return pass(0); }, function (e) { var er = new Error('Counterparty servers blocked on this network (remembered): ' + (e && e.message || e)); er.blocked = true; throw er; }); }
    return pass(0);
  }
  var PROBE_MS = 2500 /* nav-cache-1102: was 4 s; the probe is one tiny GET of / */, probeP = null, probeAt = 0;
  function allNetSick(bases) { var t = now(), core = bases.filter(function (b) { return b !== FALLBACK && typeof b === 'string'; }); return core.length > 0 && core.every(function (b) { return netSick[String(b)] > t; }); }
  /** fetch with an AbortController timeout (no-op timeout where AbortController is missing, e.g. old Node); `ac` = optional caller controller */
  function fetchT(f, url, ms, ac) {
    ac = ac || (typeof AbortController !== 'undefined' ? new AbortController() : null); var t = ac ? setTimeout(function () { ac.abort(); }, ms) : null;
    return f(url, ac ? { method: 'GET', signal: ac.signal } : { method: 'GET' }).then(function (r) { if (t) clearTimeout(t); return r; }, function (e) { if (t) clearTimeout(t); throw (e && e.name === 'AbortError') ? new Error(url.split('/v2')[0] + (ac && ac.won ? ' cancelled' : ' timed out')) : e; });
  }
  function Chain(fetchFn, apis) { this.f = fetchFn || (typeof fetch !== 'undefined' ? fetch.bind(self) : null); this.apis = apis || APIS; }
  /* smooth-perf (2026-10-19): chain pages start their first three reads (burns, tip, mempool) from a tiny inline <head> script (window.__xcpPre,
   * url -> fetch promise) while the page's scripts are still downloading. getJson takes such an early answer once, if it is OK and arrives within
   * PRIMARY_MS; anything else (429, error, slow) falls through to the normal failover. Same URL, same JSON. */
  function takePre(url) { try { var P = typeof window !== 'undefined' && window.__xcpPre, p = P && P[url]; if (p) delete P[url]; return p || null; } catch (e) { return null; } }
  Chain.prototype.getJson = function (path) {
    var self = this, base = this.apis[0], pre = typeof base === 'string' ? takePre(base + path) : null, go = function () { return failover(self.f, self.apis, path, function (r) { return r.json(); }); };
    if (!pre) return go();
    var t0 = (typeof window !== 'undefined' && window.__xcpPreT0) || now(); return Promise.race([pre, wait(Math.max(0, PRE_MS - (now() - t0))).then(function () { return null; })]).then(function (r) {
      if (r && r.ok) return r.json().then(function (j) { clearSick(base); return j; }, go);
      /* direct-counterparty-api: no answer (port 4000 blocked on this network, timeout) or 429/5xx -> this server is sick, so the failover goes
       * straight to the backups instead of spending another PRIMARY_MS on it */
      if (!r) { setSick(base); setNetSick(base); } else if (r.status === 429 || r.status >= 500) setSick(base);
      return go(); }, go);
  };
  /** All XCPETS destructions, following next_cursor. */
  Chain.prototype.destructions = function (asset) {
    var self = this, rows = [], seen = {}, want = null;
    function page(cursor) {
      return self.getJson('/assets/' + (asset || ASSET) + '/destructions?limit=1000' + (cursor != null ? '&cursor=' + cursor : '')).then(function (j) {
        rows = rows.concat(j.result || []);
        /* Dec 6 2026 (wallet audit extra 6; the server follower and the feed got this on Dec 2): the first page says how many burns the list
         * holds (result_count). A node that drops a page, or ends the cursor early, gives a list short of that count: refuse it, so this
         * browser never replays a partial burn list (pets missing, owners wrong) and the caller tries again or another node. */
        if (want == null && j && typeof j.result_count === 'number' && j.result_count >= 0) want = j.result_count;
        /* api-hardening: cursor paging has no 10,000 offset cap; a node that repeats a cursor would loop forever, so stop with an error instead */
        if (j.next_cursor != null && (j.result || []).length) { if (seen[j.next_cursor]) throw new Error('the node repeated a page cursor (' + j.next_cursor + '); not using a partial burn list'); seen[j.next_cursor] = 1; return page(j.next_cursor); }
        if (want != null && rows.length < want) throw new Error('the node\'s burn list is short (' + rows.length + ' of ' + want + ' burns); not using a partial burn list');
        return rows;
      });
    }
    return page(null);
  };
  /* A filtered balance can come back as one object or as several rows (address balance plus utxo rows).
   * The wallet total is every row added together. Display only: the same quantity string a single row already returned. */
  Chain.prototype.balance = function (addr, asset) {
    return this.getJson('/addresses/' + addr + '/balances/' + (asset || ASSET)).then(function (j) {
      var r = j && j.result, i, q, sum;
      if (Array.isArray(r)) { sum = 0; for (i = 0; i < r.length; i++) { q = r[i] && r[i].quantity != null ? Number(r[i].quantity) : 0; if (isFinite(q)) sum += q; } return String(sum); }
      return r && r.quantity != null ? String(r.quantity) : '0';
    });
  };
  Chain.prototype.tip = function () { return this.getJson('/').then(function (j) { return (j.result && (j.result.counterparty_height || j.result.last_block && j.result.last_block.block_index)) || null; }); };
  /** block_index -> block_hash; cache is a plain object (hashes are final once deep enough; see plan §reorgs). */
  /** blockHashes(blockList, cache, tip) -> {hashes, missing}. Only hashes at least FINAL_DEPTH below tip are written to the (persisted) cache. */
  /* 2026-10-19 (family-tree-fix): a block whose hash lookup failed is no longer given up after one round. Missing blocks are retried in up to
   * HASH_RETRY_ROUNDS more rounds, waiting HASH_RETRY_WAIT_MS[i] before each (backoff), every round again across ALL block sources (primary node,
   * mempool.space, blockstream.info, the backup Counterparty nodes). Whatever is still missing is returned in `missing`; the caller
   * (js/v2-chain.js) must not replay without it. onRetry(round, missingList) is an optional progress callback. Hashes themselves are unchanged. */
  var HASH_RETRY_ROUNDS = 3, HASH_RETRY_WAIT_MS = [1000, 2500, 5000];
  Chain.prototype.blockHashes = function (blocks, cache, tip, onRetry) {
    var self = this, out = {};
    function round(list) { var missing = [], q = list.slice(), k = 0;
      function one(b) { b = Number(b); var deep = tip != null && b <= tip - FINAL_DEPTH;
        /* A cached hash is used with no request only when it is durable: it matches a trusted publication (api/boot.json, the
         * node.xcpets.fun world snapshot, or the shipped js/block-hashes.js seed) or two independent sources already agreed and this
         * cache wrote it. A first answer from one API is not durable, so a poisoned localStorage entry is fetched again. When the tip
         * read failed, a durable cache entry is still used (it was stored at FINAL_DEPTH or came from a trusted publication). */
        if (cache && cache[b] && (tip == null || deep) && Chain.durable(b, cache[b])) { out[b] = Chain.normHash(cache[b]); return Promise.resolve(); }
        return self.blockHash(b, deep ? cache : null).then(function (h) { if (h) out[b] = h; else missing.push(b); }); }
      function worker() { if (k >= q.length) return Promise.resolve(); return one(q[k++]).then(worker); } /* at most BLOCK_CONC lookups in flight (no 429 storm) */
      var ws = []; for (var j = 0; j < Math.min(BLOCK_CONC, q.length); j++) ws.push(worker());
      return Promise.all(ws).then(function () { return missing.sort(function (a, b) { return a - b; }); }); }
    function again(missing, n) {
      if (!missing.length || n >= HASH_RETRY_ROUNDS) return Promise.resolve({ hashes: out, missing: missing });
      if (onRetry) try { onRetry(n + 1, missing); } catch (e) {}
      return wait(HASH_RETRY_WAIT_MS[n] || 5000).then(function () { return round(missing); }).then(function (m) { return again(m, n + 1); });
    }
    return round(blocks).then(function (m) { return again(m, 0); });
  };
  Chain.FINAL_DEPTH = FINAL_DEPTH; Chain.errNote = errNote; Chain.fetchT = fetchT; Chain.failover = failover; Chain._resetSick = function () { sick = {}; }; Chain.coreBlocked = function () { return allNetSick(CFG.read || []); }; Chain.forgetBlocked = function () { netSick = {}; sick = {}; probeP = null; try { sessionStorage.removeItem(NET_KEY); localStorage.removeItem(NET_KEY); } catch (e) {} };
  Chain.TIMEOUTS = { HASH_RETRY_ROUNDS: HASH_RETRY_ROUNDS, HASH_RETRY_WAIT_MS: HASH_RETRY_WAIT_MS, PRIMARY_MS: PRIMARY_MS, BACKUP_MS: BACKUP_MS, DEADLINE_MS: DEADLINE_MS, BACKOFF_MS: BACKOFF_MS, MAX_RETRY_AFTER_MS: MAX_RETRY_AFTER_MS, SICK_MS: SICK_MS, PASSES: PASSES, BLOCK_CONC: BLOCK_CONC };
  /* hash-guard: a block hash is cached for good only when it matches a trusted publication or two independent hosts agree, and the
   * hash has the leading zero nibbles Bitcoin proof-of-work requires on this network. The first 64-hex body from one API is not stored.
   * Disagreement is not cached; the other sources are asked, and the page-error beacon (err-report-1102) is told. A hash already in
   * api/boot.json, the world snapshot, or js/block-hashes.js is returned with no request when the caller is allowed to cache it
   * (the block is FINAL_DEPTH deep). A shallower block still asks one live source so a reorg within 6 blocks is seen; that source
   * agreeing with the trusted hash is enough, so boot.json does not add a second request. */
  var POW_NIBBLES = CFG.network === 'mainnet' ? 16 : 4; /* mainnet XCPETS-era hashes have >= 18; 16 rejects a random 64-hex body (2^-64) and still accepts a modest difficulty drop */
  var trusted = {}, okSet = {}, hashNotes = [], beaconed = {}, OK_KEY = 'xcpets-v2-hash-ok';
  function normHash(x) { var s = String(x == null ? '' : x).trim().toLowerCase(); return /^[0-9a-f]{64}$/.test(s) ? s : ''; }
  function powOk(x) { x = normHash(x); if (!x) return false; var i = 0; while (i < POW_NIBBLES && x.charAt(i) === '0') i++; return i >= POW_NIBBLES; }
  function loadOk() { try { var raw = typeof localStorage !== 'undefined' && localStorage.getItem ? localStorage.getItem(OK_KEY) : ''; var o = raw ? JSON.parse(raw) : null; if (o && typeof o === 'object') okSet = o; } catch (e) { okSet = {}; } }
  function saveOk() { try { if (typeof localStorage !== 'undefined' && localStorage.setItem) localStorage.setItem(OK_KEY, JSON.stringify(okSet)); } catch (e) {} }
  loadOk();
  function hashBeacon(height, msg) { var key = String(height) + '|' + msg; if (beaconed[key]) return; beaconed[key] = 1; hashNotes.push(msg); try { console.warn('[xcpets] ' + msg); } catch (e) {}
    try { var W = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : null); if (W && typeof W.ErrorEvent === 'function' && W.dispatchEvent) W.dispatchEvent(new W.ErrorEvent('error', { message: msg, filename: 'rjs/chain.js', lineno: 176, colno: 1 })); } catch (e2) {} }
  function trustedAt(h) { var k = String(h), t = trusted[k]; if (t && powOk(t)) return t; var seed = null; try { seed = (typeof self !== 'undefined' && self.XCPETS_BLOCK_HASHES) || (typeof window !== 'undefined' && window.XCPETS_BLOCK_HASHES); } catch (e) {}
    var x = seed ? normHash(seed[k] != null ? seed[k] : seed[h]) : ''; return x && powOk(x) ? x : ''; }
  function noteTrusted(map) { if (!map) return; Object.keys(map).forEach(function (k) { var x = normHash(map[k]); if (x && powOk(x)) trusted[String(k)] = x; }); }
  function durable(height, hash) { var x = normHash(hash); if (!x || !powOk(x)) return false; var t = trustedAt(height); if (t) return t === x; return okSet[String(height)] === x; }
  function hostOf(base) { var s = String(base), m = /^https?:\/\/([^\/:]+)/.exec(s); return (m ? m[1] : s).toLowerCase(); }
  function blockSources() { return BLOCK_APIS.map(function (b) { var mp = b.indexOf('mempool:') === 0, u = mp ? b.slice(8) : b, fn = function (p) { return u + p; }; fn.mp = mp; fn.host = hostOf(u); fn.toString = function () { return u; }; return fn; }); }
  function readOne(f, base, height, ac) { return fetchT(f, base(String(height)), 4000, ac).then(function (r) { if (!r.ok) throw new Error(String(base) + ' HTTP ' + r.status);
    return (base.mp ? r.text() : r.json()).then(function (j) { var x = normHash(base.mp ? j : (j && j.result && j.result.block_hash)); if (!x) throw new Error('bad block hash'); return { hash: x, host: base.host, pow: powOk(x) }; }); }); }
  function quorum(answers) { var by = {}; answers.forEach(function (a) { if (!a || !a.pow) return; var g = by[a.hash] || (by[a.hash] = { n: 0, live: 0, seen: {} }); if (g.seen[a.host]) return; g.seen[a.host] = 1; g.n++; if (a.host !== 'trusted') g.live++; });
    var best = null, bestLive = -1, bestN = 0; Object.keys(by).forEach(function (h) { var g = by[h]; if (g.n < 2) return; if (g.live > bestLive || (g.live === bestLive && g.n > bestN)) { best = h; bestLive = g.live; bestN = g.n; } }); return best; }
  function noteAnswers(height, answers) { var weak = [], seen = {}, hashes = []; answers.forEach(function (a) { if (!a || a.host === 'trusted') return; if (!a.pow) weak.push(a.host); if (!seen[a.hash]) { seen[a.hash] = 1; hashes.push(a.hash); } });
    if (weak.length) hashBeacon(height, 'block ' + height + ' hash from ' + weak.join(', ') + ' failed the proof-of-work check'); if (hashes.length > 1) hashBeacon(height, 'block ' + height + ' hash sources disagree'); }
  function askSources(f, bases, height, trust) { var left = bases.slice(), answers = []; if (trust) answers.push({ hash: trust, host: 'trusted', pow: true });
    function batch(n) { var list = []; while (list.length < n && left.length) list.push(left.shift()); return new Promise(function (res) { var pending = list.length, done = false, acs = [];
      function finish(hit) { if (done) return; done = true; acs.forEach(function (a) { try { if (a) a.abort(); } catch (e) {} }); res(hit || null); }
      if (!pending) { finish(quorum(answers)); return; }
      list.forEach(function (b) { var ac = typeof AbortController !== 'undefined' ? new AbortController() : null; if (ac) acs.push(ac);
        readOne(f, b, height, ac).then(function (a) { if (!done && a) answers.push(a); }, function () {}).then(function () { if (done) return; var q = quorum(answers); if (q) return finish(q); if (--pending <= 0) finish(null); }); }); }); }
    function next() { if (!left.length) { noteAnswers(height, answers); return Promise.resolve(null); } return batch(trust ? 1 : Math.min(2, left.length)).then(function (hit) { if (hit) { noteAnswers(height, answers); return hit; } if (!left.length) { noteAnswers(height, answers); return null; } return next(); }); }
    return next(); }
  Chain.normHash = normHash; Chain.powOk = powOk; Chain.noteTrusted = noteTrusted; Chain.trustedHash = trustedAt; Chain.durable = durable; Chain.hashNotes = function () { return hashNotes.slice(); };
  Chain._resetHashState = function () { trusted = {}; okSet = {}; hashNotes = []; beaconed = {}; try { if (typeof localStorage !== 'undefined' && localStorage.removeItem) localStorage.removeItem(OK_KEY); } catch (e) {} };
  Chain.prototype.blockHash = function (h, cache) {
    var trust = trustedAt(h);
    /* Deep enough to cache, and a trusted publication already has this block: no network. A cached value that disagrees is dropped. */
    if (cache && trust) { if (normHash(cache[h]) && normHash(cache[h]) !== trust) hashBeacon(h, 'block ' + h + ' cached hash disagrees with a trusted source'); cache[h] = trust; return Promise.resolve(trust); }
    if (cache && durable(h, cache[h])) return Promise.resolve(normHash(cache[h]));
    return askSources(this.f, blockSources(), h, trust).then(function (hit) {
      if (!hit) return null;
      /* cache is passed only for blocks FINAL_DEPTH under the tip, so a shallow reorg is never written here */
      if (cache) { cache[h] = hit; if (okSet[String(h)] !== hit) { okSet[String(h)] = hit; saveOk(); } }
      return hit;
    }).catch(function () { return null; });
  };
  /** txStatus(txid) -> {confirmed, block, seen}: confirmed = the Counterparty node has parsed it in a block (so replay includes it). */
  Chain.prototype.txStatus = function (txid) {
    var self = this;
    return this.getJson('/transactions/' + txid).then(function (j) {
      var r = j && j.result; if (r && r.block_index > 0 && r.confirmed !== false) return { confirmed: true, block: r.block_index, seen: true };
      throw 0;
    }).catch(function () {
      return self.f(CFG.mempoolApi + '/tx/' + txid + '/status', { method: 'GET' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (s) { return s ? { confirmed: false, seen: true, btcConfirmed: !!s.confirmed } : null; }).catch(function () { return null; });
    });
  };
  return { Chain: Chain, APIS: APIS, BLOCK_APIS: BLOCK_APIS, ASSET: ASSET, network: CFG.network, noteTrusted: noteTrusted, durable: durable, powOk: powOk, trustedHash: trustedAt };
});
