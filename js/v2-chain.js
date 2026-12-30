/* XCPETS v2 PRODUCTION chain adapter (same V2Mock interface as the old v2-mock.js so every v2 page runs unchanged).
 * READ-ONLY: real XCPETS destroys from the Counterparty API the live site uses (rjs/config.js -> Counterparty Core direct: api.counterparty.io:4000, api.unspendablelabs.com:4000),
 * replayed by V2Rules with the FROZEN live engine (window.LiveEngine.RealCore) for every burn at or before CUTOFF_BLOCK (971,500).
 * Burns go through js/v2-wallet.js (live compose + XCP Wallet signing); this file only reads. Local equips are saved per device. */
(function () {
  'use strict';
  var V = window.V2Rules, E = window.LiveEngine, KEY = 'xcpets-v2-prod', HKEY = 'xcpets-v2-prod-hashes';
  /* chain-deps-1106: a failed rules script used to publish a working-looking adapter with V permanently undefined.
   * Boot then rejected at salesGate and UI pollers threw at replay. Fail closed BEFORE caches, timers or V2Mock
   * are installed; the page's existing missing-adapter panel offers a full reload (not an empty/fake world).
   * Classic scripts are ordered: a missing V here is a failed dependency, not the community hand-off. */
  if (!V || typeof V.replay !== 'function') {
    var st = document.getElementById('v2boot');
    if (st) { st.textContent = 'Could not load the game rules. '; var retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = 'Retry'; retry.onclick = function () { location.reload(); }; st.appendChild(retry); }
    return;
  }
  function q(k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } }
  var ME = q('addr') || (function () { try { return localStorage.getItem('xcpets-v2-me') || ''; } catch (e) { return ''; } })();
  /* address-lookup (2026-10-19): a viewed ?addr= is remembered as before, except when a different XCP Wallet is connected in this browser:
   * then the wallet stays the saved address, so play.html without ?addr= goes back to the wallet's own pets (the wallet wins). */
  if (q('addr')) try { var wa = localStorage.getItem('xcpets-xcpwallet-address'); if (!wa || wa === ME) localStorage.setItem('xcpets-v2-me', ME); } catch (e) {}
  var loc = (function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  var S = { rows: [], hashes: {}, ops: loc.ops || [], tip: 0, balance: 0, n: 0, sel: loc.sel || [], hide: loc.hide != null ? loc.hide : -1, hidden: loc.hidden || [], prod: true, mempool: [] };
  var cache = null, opsSig = null, cacheSig = null, wkBusy = 0;
  /* smooth-perf (owner approved 2026-10-19): the replay is rebuilt ONLY when its inputs changed. inSig() = tip + an FNV-1a hash of the burn rows +
   * a hash of every block hash, i.e. everything V.replay reads besides the local ops (opsSig). load() used to drop the cache on every read, so the 60 s
   * play.html poll threw away an identical world and the next click paid a full replay (≈12 s on a phone). Same inputs -> same world object. */
  function fnv(s, h) { h = h == null ? 0x811c9dc5 : h; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function inSigOf(st) { st = st || S; var hk = Object.keys(st.hashes || {}).sort(function (a, b) { return a - b; }), hh = 0x811c9dc5; hk.forEach(function (k) { hh = fnv(k + ':' + st.hashes[k] + ';', hh); });
    var rows = st.rows || []; return st.tip + '|' + rows.length + '|' + fnv(JSON.stringify(rows)).toString(16) + '|' + hk.length + '|' + hh.toString(16) + (st.dex ? '|dex' + fnv(JSON.stringify([st.dex.issuances, st.dex.orders, st.dex.matches, st.dex.credits || null, st.dex.destructions || null])).toString(16) : ''); } /* pet-shop-sales: dex only exists once ACTIVATE_SALES_BLOCK is set. Pure, for the sync builder and tests. */
  function inSig() { return inSigOf(S); }
  function keepOrDrop() { if (cache && cacheSig !== inSig()) drop(); }
  /* no-main-replay: a dropped copy stays the shown world (lastW) until the worker's rebuild lands, so world() never replays it on this thread */
  function drop() { if (cache) { lastW = cache; lastOps = opsSig; lastSig = cacheSig + '#' + opsSig; } cache = null; }
  /* Cross-visit cache (smooth-perf): the last replayed world is kept in IndexedDB under ONE entry, keyed by build id + inSig() + opsSig. A page whose
   * inputs match (same build, burns, tip, hashes and local ops) reuses it instead of replaying; anything else replays as before. The stored value is
   * a structured clone of the world V.replay returned, so it is the same data; V.reindex() rebuilds the gear index on it. Best effort: any IDB error,
   * a missing build id or a slow read (> IDB_WAIT_MS) simply means a normal replay. */
  var BUILD = (function () { try { var m = /[?&]v=([0-9a-f]{6,})/.exec((document.currentScript && document.currentScript.src) || ''); return m ? m[1] : null; } catch (e) { return null; } })();
  var IDB_NAME = 'xcpets-world', IDB_WAIT_MS = 2500, idbKeyStored = null;
  function idb() { return new Promise(function (res, rej) { if (!BUILD || typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    var r = indexedDB.open(IDB_NAME, 1); r.onupgradeneeded = function () { r.result.createObjectStore('w'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.onblocked = function () { rej(new Error('blocked')); }; }); }
  /* rules-key-1103 (site-speed, owner 'whole game is a loading bug'): the saved world used to be keyed to the BUILD id, so EVERY deploy (most are UI
   * only) threw it away and each device rebuilt every pet (20-25 s desk, 40-60 s phone). It is now keyed to a SHA-256 of the exact bytes of the
   * scripts the replay runs (RULE_SCRIPTS + the worker, fetched from the browser cache at the same ?v= URLs the page loaded). The world is a pure
   * function of those scripts and the inputs in inSig()/ops, so the same key means the same world. A rule change changes the bytes, so the key and
   * a full rebuild. No hash in time (3 s) or no crypto/fetch -> the old BUILD key, exactly as before. Burns still wait on the verified read. */
  var RSIG = null, rsigP = null;
  function rulesSig() { if (rsigP) return rsigP; rsigP = new Promise(function (res) { var done = false, t = setTimeout(function () { done = true; res(null); }, 3000);
    function out(v) { if (done) return; done = true; clearTimeout(t); if (v) RSIG = v; res(v || null); }
    try { var urls = ruleUrls(); if (!urls || !BUILD || typeof fetch !== 'function' || !(window.crypto && crypto.subtle) || typeof Uint8Array === 'undefined') return out(null);
      urls = urls.concat([new URL('js/v2-replay-worker.js?v=' + BUILD, location.href).href]);
      Promise.all(urls.map(function (u) { return fetch(u, { cache: 'force-cache', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('rules ' + r.status); return r.arrayBuffer(); }); }))
        .then(function (bufs) { var n = 0, i, o = 0, all; for (i = 0; i < bufs.length; i++) n += bufs[i].byteLength + 8;
          all = new Uint8Array(n); for (i = 0; i < bufs.length; i++) { var L = bufs[i].byteLength; all[o] = L >>> 24 & 255; all[o + 1] = L >>> 16 & 255; all[o + 2] = L >>> 8 & 255; all[o + 3] = L & 255; all.set(new Uint8Array(bufs[i]), o + 8); o += L + 8; }
          return crypto.subtle.digest('SHA-256', all); })
        .then(function (d) { var h = Array.prototype.map.call(new Uint8Array(d), function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); out('r' + h.slice(0, 32)); }, function () { out(null); });
    } catch (e) { out(null); } }); return rsigP; }
  function idbKey() { return (RSIG || BUILD) + '|' + inSig() + '|' + JSON.stringify(S.ops || []); }
  /* nav-cache-1102: the saved world can be read (and decoded, ~0.3 s desktop / ~1.4 s phone) WHILE api/boot.json loads; idbPre holds that read for
   * the next fromIdb. The key is still compared when the entry is USED (idbKey() of the inputs loaded by then), so the same entry is accepted or
   * shown as provisional exactly as before; only the waiting overlaps. */
  /* cold-load-fix (Nov 2 2026, owner 7:06 / 7:42 PM CT 'stuck on reading the chain'): the saved world is now ~74,000 pets. Reading + decoding it can
   * pass 2.5 s on a busy laptop or a phone, and the old single 2.5 s cut-off then threw it away, so the page waited for a FULL rebuild of every pet
   * (20-30 s, the static 'Reading XCPETS burns from the chain…' line). Now 2.5 s only guards opening the database; once a saved world is being
   * read it gets up to IDB_READ_MS (still far faster than a rebuild). Display/cache only: the same entry, same key check. */
  var IDB_READ_MS = 15000, idbLong = false;
  function idbGetKey(db, key) { return new Promise(function (res, rej) { var q = db.transaction('w', 'readonly').objectStore('w').get(key); q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); }
  function notePhase(name, ms, extra) { try { var a = window.__xcpPhase || (window.__xcpPhase = []); a.push({ name: name, t: Math.round(performance.now()), ms: Math.round(ms), n: extra == null ? null : extra }); } catch (e) {} }
  function idbRawMain() { return new Promise(function (res) {
    /* A just-written snapshot is one big IndexedDB read. The short open/read limits are for an ordinary visit;
       they were discarding this world before decode finished, and the page then rebuilt every pet itself. */
    var root = typeof window !== 'undefined' ? window : null;
    var seeded = idbLong || !!(root && root.V2BootSync && root.V2BootSync.justSeeded);
    var openMs = seeded ? 30000 : IDB_WAIT_MS, readMs = seeded ? 120000 : IDB_READ_MS;
    var done = false, t = setTimeout(function () { done = true; res(null); }, openMs);
    function arm() { clearTimeout(t); t = setTimeout(function () { if (done) return; done = true; res(null); }, readMs); }
    function finish(v) { if (done) return; done = true; clearTimeout(t); res(v); }
    var tOpen = Date.now();
    idb().then(function (db) { if (done) { try { db.close(); } catch (e) {} return; } notePhase('idb-open', Date.now() - tOpen); arm();
      idbGetKey(db, 'world').then(function (v) { if (done) return;
        if (!(v && v.v === 2 && v.root && v.parts > 0)) { try { db.close(); } catch (e) {} finish(v && v.world ? { key: v.key, at: v.at, world: v.world } : null); return; }
        /* One readonly transaction, one get per part. A single getAll of every pet was one
         * long task. Measured on a 4× phone, the record delivery itself is about 4 s either way. */
        var parts = new Array(v.parts), keys = [], tRead = Date.now(), left = v.parts, failed = false;
        var tx = db.transaction('w', 'readonly'), os = tx.objectStore('w');
        function decoded() { if (failed || done) return; try { db.close(); } catch (e) {} clearTimeout(t); notePhase('idb-read', Date.now() - tRead, v.parts); var tDec = Date.now(); wsDecode(v, parts, keys).then(function (w) { notePhase('deserialize', Date.now() - tDec); finish(w ? { key: v.key, at: v.at, world: w } : null); }, function () { finish(null); }); }
        for (var pi = 0; pi < v.parts; pi++) { keys.push('world:' + pi); (function (pi) {
          var q = os.get('world:' + pi);
          q.onsuccess = function () { if (failed || done) return; if (!q.result) { failed = true; try { db.close(); } catch (e) {} finish(null); return; } parts[pi] = q.result; if (--left === 0) decoded(); };
          q.onerror = function () { if (failed || done) return; failed = true; try { db.close(); } catch (e) {} finish(null); };
        })(pi); }
      }, function () { try { db.close(); } catch (e) {} finish(null); });
    }, function () { finish(null); }); }); }
  /* The IndexedDB clone of the saved world runs in js/v2-decode-worker.js. Each message is a handful of objects,
   * so the main thread never takes the multi-hundred-millisecond task a 17 MB record used to be. */
  function idbRaw() {
    /* js/v2-idb-early.js starts this read before the rule scripts download, so a return
     * visit spends that wait on IndexedDB instead of after the chain check. A snapshot
     * written in this boot drops the promise (boot sets idbPre null when justSeeded). */
    var root = typeof window !== 'undefined' ? window : null;
    var early = root && root.__xcpIdbEarly;
    if (early && typeof early.then === 'function') {
      root.__xcpIdbEarly = null;
      return early.then(function (got) {
        if (!got) return idbRawMain();
        if (got.world && !got.parts) return { key: got.key, at: got.at, world: got.world };
        if (!(got.v && got.parts && got.v.parts > 0)) return idbRawMain();
        var keys = [], i;
        for (i = 0; i < got.v.parts; i++) keys.push('world:' + i);
        var tDec = Date.now();
        return wsDecode(got.v, got.parts, keys).then(function (w) { notePhase('deserialize', Date.now() - tDec); return w ? { key: got.v.key, at: got.v.at, world: w } : null; }, function () { return null; });
      }, function () { return idbRawMain(); });
    }
    return idbRawMain();
  }
  /* idb-split-1107: read a v:2 saved world (see js/v2-replay-worker.js wsEncode): table parts world:0..N-1 in index order, every {__wsr:i}
   * replaced by table entry i (the same object everywhere it was referenced). Any gap or mismatch -> null = a normal replay. */
  function opened(w) {
    if (w && window.XcpArt && window.PetCore && (w._owners || w._hashes)) {
      /* in slices (Dec 26 2026): every pet's art in one go froze the page 4.5 s on a fast computer. A world whose art can't be rebuilt is
       * still shown, as before (petFrames draws a pet without art as an egg). */
      return XcpArt.restoreSoon(w, PetCore, { ftLook: window.V2Rules && V2Rules.ftLookOfTier ? function (t) { return V2Rules.ftLookOfTier(t); } : null }).then(null, function (e) { if (typeof xcErr === 'function') xcErr('chain.openSaved', e); return w; });
    }
    return w;
  }
  function wsDecode(v, parts, keys) { var byIx = [], i, j, T = [], M = '__wsr';
    for (i = 0; i < keys.length; i++) { var k = /^world:(\d+)$/.exec(keys[i]); if (k) byIx[+k[1]] = parts[i]; }
    for (i = 0; i < v.parts; i++) { if (!byIx[i]) return Promise.resolve(null); for (j = 0; j < byIx[i].length; j++) T.push(byIx[i][j]); }
    if (T.length !== v.n) return Promise.resolve(null);
    function isP(o) { if (!o || typeof o !== 'object') return false; if (Array.isArray(o)) return true; var p = Object.getPrototypeOf(o); return p === Object.prototype || p === null; }
    /* A saved-world marker is exactly {__wsr: n}. Checking that first skips Object.keys on every other object.
     * The old check built a key list for every nested object of every pet (about 147k pets), one long task of
     * well over a minute on a big wallet, which is the "Rare Room is not responding" freeze on a return visit. */
    function marker(val) { if (typeof val[M] !== 'number') return false; for (var p in val) if (p !== M) return false; return true; }
    function fix(o) { var st = [o], x, ks, n, a, val; while (st.length) { x = st.pop(); a = Array.isArray(x); ks = a ? null : Object.keys(x); n = a ? x.length : ks.length;
      for (var q = 0; q < n; q++) { var kk = a ? q : ks[q]; val = x[kk]; if (!isP(val)) continue; if (marker(val)) { var r = T[val[M]]; if (!r) throw new Error('ws ref'); x[kk] = r; } else st.push(val); } } }
    /* One table entry per turn-slice, so putting the shared pet objects back never holds the main thread long enough for "page unresponsive". */
    return new Promise(function (res) { var n = 0; function step() { var t0 = Date.now(); try { while (n < T.length && Date.now() - t0 < 12) fix(T[n++]); if (n < T.length) return setTimeout(step, 0); fix(v.root); res(opened(v.root)); } catch (e) { res(null); } } step(); }); }
  var idbPre = null;
  function idbGet() { var p = idbPre || idbRaw(); idbPre = null; return Promise.all([p, rulesSig()]).then(function (r) { var v = r[0]; if (!v) return null; var key = idbKey(); return v.key === key ? v : { key: v.key, world: v.world, old: true }; }); }
  /* Replay worker (smooth-perf): the boot replay (and a poll that brought new burns) runs in js/v2-replay-worker.js with the page's own rule scripts,
   * so the page stays responsive; the worker also writes the IDB entry. The result is a structured clone of the same world (V.reindex() restores the
   * gear index). No worker / a worker error -> cache stays empty and world() replays on the main thread exactly as before. */
  var RULE_SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
  /* page-unresponsive-fix (2026-10-27): profiled on the owner's laptop (i3-N305) the worker replay takes 22-39 s, so the 45 s limit was close: one
   * slow moment turned the worker off for good and the next poller replayed on the main thread (27 s, Chrome's "Page unresponsive"). The limit is
   * now 120 s. Only ONE job runs at a time: a second call with the same inputs joins it; newer inputs stop the old job (its answer would be thrown
   * away) instead of queueing behind it, where its reassigned onmessage left the old job to time out and turn the worker off. A finished replay
   * whose inputs changed meanwhile starts the next one right away, so world() never falls back to the main thread in between. Same world out. */
  var WORKER_MS = 120000, wk = null, wkId = 0, wkOff = false, pend = null;
  function ruleUrls() { var all = Array.prototype.map.call(document.scripts || [], function (x) { return x.src || ''; }), out = [];
    for (var i = 0; i < RULE_SCRIPTS.length; i++) { var f = RULE_SCRIPTS[i], hit = null; for (var j = 0; j < all.length; j++) { var u = all[j].split('?')[0]; if (u.slice(-f.length - 1) === '/' + f) { hit = all[j]; break; } } if (!hit) return null; out.push(hit); } return out; }
  function wkKill() { try { if (wk) wk.terminate(); } catch (e) {} wk = null; }
  function stopReplay() { var old = pend; pend = null; wkKill(); if (old && old.fin) old.fin(); }
  /* Checkpoint meta is small. A matching rules hash and an unchanged burn prefix means the worker continues
   * from that world. A rules change, a reorg, or a missing checkpoint is a full replay. */
  function resumeInfo() { return new Promise(function (res) {
    var done = false, t = setTimeout(function () { if (!done) { done = true; res(null); } }, 2000);
    function fin(v) { if (done) return; done = true; clearTimeout(t); res(v); }
    if (!window.XcpResume || !XcpResume.canResume || !RSIG) { fin(null); return; }
    idb().then(function (db) { idbGetKey(db, 'cpm').then(function (meta) { try { db.close(); } catch (e) {}
      if (!meta) { fin(null); return; }
      var gate = XcpResume.canResume(meta, { rsig: RSIG, tip: S.tip, rows: S.rows, dex: S.dex || null, hashes: S.hashes, ops: S.ops || [], cutoff: V.CUTOFF_BLOCK });
      fin(gate.ok ? { opsFrom: gate.opsFrom, tailOnly: !!gate.tailOnly } : null);
    }, function () { try { db.close(); } catch (e) {} fin(null); }); }, function () { fin(null); });
  }); }
  function workerReplay() { if (cache || wkOff || !BUILD || typeof Worker === 'undefined' || !(E.CFG && E.CFG.isMainnet)) return Promise.resolve();
    var urls = ruleUrls(); if (!urls) return Promise.resolve();
    var sig0 = inSig(), oj0 = JSON.stringify(S.ops || []);
    if (pend) { if (pend.sig === sig0 && pend.oj === oj0) return pend.p; var old = pend; pend = null; wkKill(); old.fin(); } /* same inputs: join; newer inputs: stop the old job */
    wkBusy++; var job = { sig: sig0, oj: oj0 }; pend = job;
    job.p = new Promise(function (res) { var id = ++wkId, sig = sig0, ops = S.ops || [], oj = oj0, key = idbKey(), done = false, t;
      function fin() { if (done) return; done = true; wkBusy--; clearTimeout(t); if (pend === job) pend = null; res(); }
      job.fin = fin;
      try { if (!wk) { wk = new Worker(new URL('js/v2-resume-worker.js?v=' + BUILD, location.href).href); wk.onerror = function () { wkOff = true; wkKill(); if (pend) pend.fin(); }; }
        function noteMs(ms) { S.workerMs = ms; try { localStorage.setItem('xcpets-worker-ms', String(ms | 0)); } catch (e1) {} }
        wk.onmessage = function (ev) { var m = ev.data || {}; if (m.stored && !m.idb) { storedKey = m.key; return; } if (m.id !== id || done) return; if (m.ok && m.idb && !cache && inSig() === sig && JSON.stringify(S.ops || []) === oj) { storedKey = m.key; noteMs(m.ms); S.lastReplay = { resumed: !!m.resumed, ms: m.ms, rows: m.rows, tailOnly: !!m.tailOnly };
          /* The boot read is the previous saved copy. Drop it and read the world just stored, with the long snapshot limit, so the update bar is not stuck on the old copy. */
          idbPre = null; idbLong = true; fromIdb(false).then(function () { idbLong = false; fin(); }, function () { idbLong = false; fin(); }); return; } if (m.ok && m.world && !cache && inSig() === sig && JSON.stringify(S.ops || []) === oj) { var w = m.world; if (V.reindex) V.reindex(w); cache = w; cacheSig = sig; opsSig = oj; idbKeyStored = key; S.fromCache = false; noteMs(m.ms); S.lastReplay = { resumed: !!m.resumed, ms: m.ms, rows: m.rows }; }
          else if (!m.ok) wkOff = true;
          else if (!cache) { /* inputs changed while it ran: replay the new ones in the worker before this job lets go (wkBusy never drops to 0 in between) */
            clearTimeout(t); if (pend === job) pend = null; var nx = workerReplay(); done = true; wkBusy--; nx.then(res); return; }
          fin(); };
        /* every-page-freeze (owner Oct 28 2026): a slow worker is NOT a reason to replay on the main thread (that IS the 25-35 s freeze). Past WORKER_MS
         * the job keeps running and the page keeps the last world / placeholder; only a worker error (onerror / !ok) falls back to the main thread. */
        var slow = function () { if (done) return; try { console.warn('[v2] replay worker still busy after ' + Math.round((Date.now() - t0) / 1000) + ' s; waiting (no main-thread replay)'); } catch (e) {} t = setTimeout(slow, WORKER_MS); }, t0 = Date.now();
        t = setTimeout(slow, WORKER_MS);
        resumeInfo().then(function (info) { if (done) return; try { wk.postMessage({ id: id, scripts: urls, rows: S.rows, hashes: S.hashes, ops: ops, tip: S.tip, dex: S.dex || undefined, idbKey: key, resume: info, rsig: RSIG || '' }); } catch (e2) { wkOff = true; wkKill(); fin(); } });
      } catch (e) { wkOff = true; wkKill(); fin(); } });
    return job.p; }
  /* page-unresponsive-fix: the cross-visit cache read (up to IDB_WAIT_MS) always runs right before workerReplay(); it counts as busy, so a poller
   * ticking in that gap gets the last world / the pending placeholder instead of a full main-thread replay (measured 27 s on the owner's laptop). */
  /* boot-from-cache (owner approved 'Both', Oct 31 2026 2:28 PM CT): fromIdb(true) at boot also takes a saved world whose key does NOT match
   * (an older tip, build, burns or local ops). It is shown at once as a PROVISIONAL world (S.provisional; world() hands it out while the worker
   * builds the fresh one, the same way it hands out the last world mid-session) and is never the cache, so the fresh replay always runs and
   * replaces it (bootShow/armFresh repaint the page). While it shows, js/v2-wallet.js and the inscribe flow wait for the fresh world (updating())
   * and recheck the action against it. Replay inputs and results are unchanged; only what is on screen during the first seconds changes. */
  var provKey = null, storedKey = null;
  function fromIdb(prov) {
    /* A poller can rebuild on the main thread while the snapshot is still downloading. That local world is not the one to burn from. */
    if (cache && window.V2BootSync && V2BootSync._seedPending && !S.fromCache) { cache = null; cacheSig = null; }
    if (cache) return Promise.resolve();
    var gate = window.V2BootSync && V2BootSync.ready; if (gate && typeof gate.then === 'function') { V2BootSync.ready = null; return Promise.resolve(gate).then(function () { return fromIdb(prov); }, function () { return fromIdb(prov); }); }
    wkBusy++; var on = true; function end() { if (on) { on = false; wkBusy--; } }
    return idbGet().then(function (v) { end();
      if (!v && window.V2BootSync && V2BootSync._seedPending && (fromIdb.tries || 0) < 4) { fromIdb.tries = (fromIdb.tries || 0) + 1; return new Promise(function (r) { setTimeout(r, 250); }).then(function () { return fromIdb(prov); }); }
      if (v) try { V2BootSync._seedPending = false; } catch (eS) {}
      if (!v || cache) return;
      if (v.old) { if (!prov || (lastW && lastW.pets && lastW.pets.length) || !v.world || !Array.isArray(v.world.pets)) return; try { if (V.reindex) V.reindex(v.world); } catch (e) { return; }
        lastW = v.world; lastOps = JSON.stringify(S.ops || []); lastSig = 'prov:' + v.key; provKey = v.key; S.provisional = true; S.provisionalTip = v.world.tip || null; return; }
      var w = v.world, tIx = Date.now(); if (V.reindex) V.reindex(w); notePhase('reindex', Date.now() - tIx); cache = w; cacheSig = inSig(); opsSig = JSON.stringify(S.ops || []); idbKeyStored = v.key; S.fromCache = true; }, function () { end(); }); }
  /* hotfix 2 (2026-10-14): save() used to drop the replay cache on EVERY call (every checkbox / click), so each click re-replayed all
   * burns (4,086 pets) and re-rendered everything. Selection / hidden list don't change the world: only a change in the local ops does. */
  /* gear-stick (2026-10-28): local ops (equips) are append-only, but each tab read them ONCE at load and save() wrote its whole list back. So a
   * second tab (or the pet page next to My Pets) that saved anything later (a tick, a sort, a feed batch ending, an auto-equip choice) wrote
   * its OLD list over the equips made in the other tab: the gear "came off" on the next load. Now save() merges: it keeps every op already
   * stored (in order) and adds this tab's ops that are not stored yet (counted, so a real repeat op is kept), and a 'storage' event pulls ops
   * saved by another tab into this one. Replay and game rules are unchanged (same ops, same replay). */
  function opKey(o) { return JSON.stringify(o); }
  function mergeOps(stored, mine) { if (!stored || !stored.length) return mine.slice(); var cnt = {}; stored.forEach(function (o) { var k = opKey(o); cnt[k] = (cnt[k] || 0) + 1; });
    var out = stored.slice(); mine.forEach(function (o) { var k = opKey(o); if (cnt[k]) cnt[k]--; else out.push(o); }); return out; }
  function storedOps() { try { var v = JSON.parse(localStorage.getItem(KEY)); return v && Array.isArray(v.ops) ? v.ops : []; } catch (e) { return []; } }
  /* rare-room-unequip (owner Nov 9 2026, build 6ccf513d18): Take off / Unequip all used to drop the replay cache, so the
   * next world() rebuilt all 147k pets on the main thread (measured 55 s for one piece, 28 s for Unequip all) and Chrome
   * showed "page unresponsive". A local equip is one worn-slot write. Apply that write on the world already in memory
   * (same result as replay's applyOp for an equip appended at the current tip: sweeps already ran, liveAt already
   * finished the pet) and keep the cache. The ops are still saved, so the next full replay (next visit, worker) is
   * the same world. Anything other than appended equips still drops the cache and replays, exactly as before. */
  function applyLocalEquip(w, o) {
    if (!w || !o || o.kind !== 'equip') return false;
    var p = w.byId && w.byId[o.petId];
    if (!p || p.owner !== o.owner || p.dead || p.released) return true;
    var worn = V.wornOf ? V.wornOf(w, p.id) || [] : [];
    if (o.gid == null) { var cur = null; for (var i = 0; i < worn.length; i++) if (worn[i].slot === o.slot) { cur = worn[i]; break; } if (cur) cur.on = null; if (w.__ixDrop) w.__ixDrop(); return true; }
    var g = w.items && w.items[o.gid];
    if (!g || g.owner !== o.owner || g.grave != null) return true;
    worn.slice().forEach(function (x) { if (x.slot === g.slot) x.on = null; });
    g.on = p.id; if (w.__ixDrop) w.__ixDrop(); return true;
  }
  function applyAppended(w, prevJson, ops) {
    var prev; try { prev = JSON.parse(prevJson || '[]'); } catch (e) { return false; }
    if (!Array.isArray(prev) || !ops || ops.length < prev.length) return false;
    var i; for (i = 0; i < prev.length; i++) if (JSON.stringify(ops[i]) !== JSON.stringify(prev[i])) return false;
    for (i = prev.length; i < ops.length; i++) if (!applyLocalEquip(w, ops[i])) return false;
    return true;
  }
  function save() { var j = JSON.stringify(S.ops || []); S.ops = mergeOps(storedOps(), S.ops || []);
    var nj = JSON.stringify(S.ops);
    try { localStorage.setItem(KEY, JSON.stringify({ ops: S.ops, sel: S.sel, hide: S.hide, hidden: S.hidden || [] })); } catch (e) {}
    if (nj === opsSig && j === opsSig) return;
    if (cache && applyAppended(cache, opsSig, S.ops)) { opsSig = nj; lastW = cache; lastOps = nj; return; }
    if (!cache && lastW && applyAppended(lastW, lastOps, S.ops)) { lastOps = nj; return; }
    drop(); }
  try { window.addEventListener('storage', function (e) { if (e.key !== KEY || !e.newValue) return; var v; try { v = JSON.parse(e.newValue); } catch (x) { return; }
    if (!v || !Array.isArray(v.ops)) return; var m = mergeOps(v.ops, S.ops || []); if (JSON.stringify(m) === JSON.stringify(S.ops || [])) return; var mj = JSON.stringify(m); S.ops = m;
    /* no-main-replay (Nov 30 2026): another tab's gear change is worn on this tab's world in place (same as save() above), not a dropped copy */
    if (cache && applyAppended(cache, opsSig, m)) { opsSig = mj; lastW = cache; lastOps = mj; } else if (!cache && lastW && applyAppended(lastW, lastOps, m)) lastOps = mj; else drop();
    try { window.dispatchEvent(new Event('xcpets-ops-sync')); } catch (x) {} }); } catch (e) {}
  /* page-load-freeze (2026-10-25): about 20 UI pollers (gift, quests, badges, Old Money marks, ...) call world() every 1-3 s. While the replay
   * worker was still building the world there was no cache, so the first poller to tick ran the whole replay (~12 s) on the main thread,
   * about twice per page load, which froze the page and the burn check's timers. Now, while the worker is busy and nothing is cached,
   * world() hands back the last finished world (only if the local ops are unchanged), or before the first world a small placeholder
   * (w.pending = true, no pets) that pollers skip; they repaint when the real world lands (a new object). If the worker is off,
   * fails or is rejected, wkBusy is 0 and world() replays on the main thread exactly as before. Game results are unchanged. */
  var lastW = null, lastOps = null, emptyW = null, lastSig = null;
  function peek() { return (cache || !wkBusy) ? world() : null; }
  function keep(w) { lastW = w; lastOps = opsSig; lastSig = cacheSig + '#' + opsSig; if (S.provisional) S.provisional = false; return w; }
  /* boot-from-cache: current() = the cache was built from exactly the inputs now loaded; updating() = what world() hands out is not that world
   * yet (a provisional saved world, or the last world while the worker rebuilds). Burns and other owner actions wait while updating(). */
  function current() { return !!cache && cacheSig === inSig() && opsSig === JSON.stringify(S.ops || []); }
  function atTip() {
    var saved = lastW && lastW.tip | 0, tip = S.tip | 0, chain = S.chainTip | 0;
    if (!S.verified || !saved || !tip) return false;
    if (chain && chain > tip) return false;
    return saved === tip;
  }
  function updating() { if (S.view) return false; if (atTip() && lastW && !lastW.pending) return false; return !!S.provisional || (!current() && wkBusy > 0); }
  function waitWorld() { return new Promise(function (res) { (function chk() { if (current() || (!wkBusy && !pend) || atTip()) return res(); setTimeout(chk, 200); })(); }); }
  function canWorker() { return !wkOff && !!BUILD && typeof Worker !== 'undefined' && !!(E.CFG && E.CFG.isMainnet) && !!ruleUrls(); }
  /* the background rebuild for world() above: one at a time (workerReplay joins a running job with the same inputs), then the page's repaint hooks */
  var behindP = null;
  function behind() { if (behindP) return; behindP = workerReplay().then(function () { behindP = null; if (cache) { try { window.dispatchEvent(new Event('xcpets-world-fresh')); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.cb', e); } freshHooks.forEach(function (fn) { try { fn(); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.cb', e); } }); } }, function () { behindP = null; }); }
  /* price-block (Dec 3 2026, G Money's screenshot: "🔊 Stentorian Shriek Ark · 1,000 eggs (500,000)", the price before any halving; the real
   * price was 62,500). Prices were worked out at S.tip + 1, and S.tip is 0 until this page has read the chain: a saved world shown while a big
   * wallet loads (or any world before the first read) was priced at block 1, where no halving has happened, so every box, egg and meal showed
   * its launch price, and a burn sheet opened then would have asked for it. The same cause made the Shock Box show 100,000 (Nov 23 2026).
   * priceTip(w) = the newest block this page knows from a source it trusts (the world's own block, the chain read, the saved copy's block, the
   * game server's health / live tips); 0 = not known yet, and then nothing is priced (labels stay (…), burns wait). One place for every page. */
  function priceTip(w) { w = w || cache || lastW; var t = Math.max((w && !w.pending && w.tip) | 0, S.tip | 0, S.provisionalTip | 0, S.healthTip | 0, S.liveTip | 0);
    try { if (window.V2Split && V2Split.healthTip) t = Math.max(t, V2Split.healthTip() | 0); } catch (e) {} return t; }
  /* priceable(w) (Dec 3 2026, tools/price-truth robot): a world built before the chain was read (world() replaying no burns at all, tip 0) is
   * not pending, but it has no Cold Storage records, so no halvings: priced, it set the launch prices for ~1 s on every page that loads
   * without the game server. Only a world built from real burns (tip > 0) sets prices or prices a burn. */
  function priceable(w) { return !!(w && !w.pending && (w.tip | 0) > 0); }
  function price(w) { var t = priceTip(w); if (V.syncCosts && priceable(w) && t > 0) V.syncCosts(w, t + 1); }
  function world() {
    if (S.view && lastW && lastW._view && !S.viewVerify) { price(lastW); return lastW; } /* pet-path audit (Dec 2 2026): shown prices at the newest block the game server reported, as the confirm sheet prices them (priceTip in v2.js), not the published world's block: after a halving the shop showed the old price */
    if (!cache && wkBusy) { var oj = JSON.stringify(S.ops || []);
      if (lastW && lastOps !== oj && !lastW.pending && applyAppended(lastW, lastOps, S.ops)) lastOps = oj; /* gear saved meanwhile (this tab or another): worn on the shown world */
      if (lastW && lastOps === oj) { price(lastW); return lastW; }
      if (!emptyW) { emptyW = V.replay([], {}, [], { tip: S.tip, live: E.RealCore }); emptyW.pending = true; } return emptyW; }
    /* no-main-replay (Nov 30 2026, Jake: the Cemetery raise screen froze, "Page Unresponsive", right after tapping 3 pets). Rebuilding every pet
     * from every burn here, on the page's own thread, took 52 s for 246,000 pets on a fast machine (longer on a laptop). It ran whenever the replay
     * copy had been dropped and no worker was busy: another game tab saving a gear change (the 'storage' listener below), a burn row read, a
     * local op that is not a plain appended equip. Once a page has a world, it keeps showing that world and the replay worker builds the new one in
     * the background (onFresh hooks repaint when it lands); updating() stays true meanwhile, so burns wait for the fresh world exactly as during a
     * boot. Only a page with no world yet, or with no worker (an old browser, a worker error), still replays here. */
    if (!cache && lastW && !lastW.pending && canWorker()) { var oj2 = JSON.stringify(S.ops || []);
      if (lastOps !== oj2) applyAppended(lastW, lastOps, S.ops); /* appended gear is worn at once; anything else shows when the worker's world lands */
      lastOps = oj2; behind(); price(lastW); return lastW; }
    if (!cache) { cache = V.replay(S.rows, S.hashes, S.ops, { tip: S.tip, live: E.RealCore, dex: S.dex || undefined }); opsSig = JSON.stringify(S.ops || []); cacheSig = inSig(); S.fromCache = false; }
    price(cache); /* halving: UI prices at the next block */ return keep(cache); }
  function burn() { var m = 'Burns from the v2 pages are not wired to a wallet in this build. Nothing was burned.'; try { var t = document.getElementById('toasts'); if (t) { var d = document.createElement('div'); d.className = 'toast'; d.textContent = m; t.appendChild(d); setTimeout(function () { d.remove(); }, 5000); } else alert(m); } catch (e) {} }
  /* hotfix 3: a short-TTL (60 s) sessionStorage copy of the burns + tip, so moving between pages doesn't re-read the whole chain;
   * refresh() always goes to the network. Block hashes were already cached in localStorage (HKEY). */
  var SKEY = 'xcpets-v2-prod-rows', STTL = 60000;
  function fromSession() { try { var c = JSON.parse(sessionStorage.getItem(SKEY)); if (!c || Date.now() - c.at > STTL || !c.rows) return false;
    var hc = JSON.parse(localStorage.getItem(HKEY)) || {}; if (!c.rows.every(function (x) { return hc[x.block_index]; })) return false;
    S.rows = c.rows; S.tip = c.tip; S.mempool = c.mempool || []; S.hashes = hc; if (V.salesGate && V.salesGate() != null && !c.dex) return false; /* sale-owner-fix: no sale data in the copy -> full load (never replay owners without sales) */ S.dex = c.dex || undefined; S.fullAt = c.fullAt || null; S.verified = true; if (c.me === ME) { var bn = c.balance == null || c.balance === '' ? NaN : Number(c.balance); if (isFinite(bn) && c.balanceAt) { S.balance = bn; S.balanceAt = c.balanceAt; } } else if (ME) return false; keepOrDrop(); return true; } catch (e) { return false; } }
  function toSession() { try { sessionStorage.setItem(SKEY, JSON.stringify({ at: Date.now(), fullAt: S.fullAt || null, rows: S.rows, tip: S.tip, mempool: S.mempool, me: ME, balance: S.balanceAt ? S.balance : null, balanceAt: S.balanceAt || null, dex: S.dex || null })); } catch (e) {} }
  /* site-fast (2026-10-24): stale-while-revalidate. The last COMPLETE load (verified rows + tip + sale data) is kept in localStorage (LAST) and a
   * CI-built copy ships as api/boot.json. A page with no 60 s session copy renders AT ONCE from one of these (S.verified stays false and S.stale
   * is set, so js/v2-wallet.js refuses every burn), then load(true) re-reads the chain in the background. Same rows + hashes + sale data in ->
   * the same replay out (rules unchanged); when the fresh read differs, a small bar offers a refresh. */
  var LAST = 'xcpets-v2-last-1', LAST_MAX = 7 * 864e5, LAST_FRESH = 30 * 60e3; /* stale-copy-fix: older than 30 min = only used when api/boot.json can't load */
  /* refresh-banner-1103 (Fix B): the saved copy also keeps the SHALLOW block hashes (within 6 of its tip) from the verified read it came from.
   * They are never written to the HKEY cache (api-hardening: final hashes only); applyStale uses them only for the stale render (S.verified
   * stays false, burns still wait for the re-read). Before, a copy whose newest burns were < 6 deep failed the 'every row has a hash' check, so
   * every reload fell back to the older api/boot.json and the 'New chain activity' bar came back after each Refresh. */
  function shallowOf(h, tip) { var o = {}; if (!h || !(tip > 0)) return o; Object.keys(h).forEach(function (k) { var n = Number(k); if (n > tip - 6 && n <= tip) o[k] = h[k]; }); return o; }
  function toLast() { try { localStorage.setItem(LAST, JSON.stringify({ at: Date.now(), fullAt: S.fullAt || null, build: BUILD, rows: S.rows, tip: S.tip, dex: S.dex || null, shallow: S.verified ? shallowOf(S.hashes, S.tip) : null })); } catch (e) {} }
  function lastHashes(c) { return c && c.shallow && typeof c.shallow === 'object' && Object.keys(c.shallow).length ? c.shallow : null; }
  function applyStale(c, hashes) { if (!c || !Array.isArray(c.rows) || !c.rows.length || !c.tip) return false;
    if (V.salesGate && V.salesGate() != null && !c.dex) return false; /* never replay owners without sales */
    var hc = (function () { try { return JSON.parse(localStorage.getItem(HKEY)) || {}; } catch (e) { return {}; } })(), seed = window.XCPETS_BLOCK_HASHES || {};
    Object.keys(seed).forEach(function (k) { if (!hc[k]) hc[k] = seed[k]; }); var fin = finalHashes(hashes, c.tip), keep = Object.assign({}, hc); Object.keys(fin).forEach(function (k) { if (!keep[k]) keep[k] = fin[k]; }); /* api-hardening: save only final (6+ deep) hashes */
    if (hashes) Object.keys(hashes).forEach(function (k) { if (!hc[k]) hc[k] = hashes[k]; }); /* shallow ones only for this stale render (S.verified stays false) */
    if (!c.rows.every(function (x) { return hc[x.block_index]; })) return false; /* family-tree-fix: never replay with a hash missing */
    if (hashes) try { localStorage.setItem(HKEY, JSON.stringify(keep)); } catch (e) {}
    S.rows = c.rows; S.tip = c.tip; S.mempool = []; S.hashes = hc; S.dex = c.dex || undefined; S.verified = false; S.stale = true; S.staleTip = c.tip; S.dataAt = Date.parse(c.generatedAt || '') || c.at || null; /* data-lag-banner: age of the shown copy */ S.fullAt = c.fullAt || (c.generatedAt ? Date.parse(c.generatedAt) || null : null); /* nav-cache-1102: boot.json is a full CI read */ keepOrDrop(); return true; }
  /* api-hardening (2026-10-27): 6-block reorg rollback. The localStorage hash cache (HKEY) is meant to hold FINAL hashes only (rjs/chain.js
   * writes a hash once it is FINAL_DEPTH = 6 deep). api/boot.json ships hashes up to its tip, and applyStale used to save all of them, so a block
   * within 6 of the feed tip that was later reorged kept its orphaned hash here for good (wrong fire-sale / hatch rolls, a stale sale base kept).
   * finalHashes keeps only blocks at least 6 below the tip for saving; shallowDrop removes cached hashes within 6 of a fresh tip (or above it, a
   * tip that went back) before the read, so those blocks are always asked fresh. reorgAt(oldH, newH) = lowest block whose hash changed (null =
   * none). Hashes are the same ones a fresh read gives, so replay results are unchanged on a chain without a reorg. Pure, for tools/api-hardening-test.js. */
  function finalHashes(h, tip) { var o = {}; if (!h || !(tip > 0)) return o; Object.keys(h).forEach(function (k) { if (Number(k) <= tip - 6) o[k] = h[k]; }); return o; }
  function shallowDrop(hc, tip) { var n = []; if (!hc || !(tip > 0)) return n; Object.keys(hc).forEach(function (k) { if (Number(k) > tip - 6) { n.push(Number(k)); delete hc[k]; } }); return n; }
  function reorgAt(oldH, newH) { var at = null; if (!oldH || !newH) return null; Object.keys(newH).forEach(function (k) { if (oldH[k] && newH[k] && oldH[k] !== newH[k] && (at == null || Number(k) < at)) at = Number(k); }); return at; }
  function readLast() { try { var c = JSON.parse(localStorage.getItem(LAST)); return c && c.tip && Date.now() - c.at <= LAST_MAX ? c : null; } catch (e) { return null; } }
  /* nav-cache-1102: api/boot.json is checked with the server (cache: 'no-cache') at most once a minute per tab; a page opened within 60 s of that
   * check takes the browser's copy of the same file (it is the copy that check confirmed), so moving between pages skips one round trip. */
  var BKEY = 'xcpets-boot-at', BOOT_REUSE_MS = 60e3, bootNoted = false;
  function fetchStatic() { var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ac && setTimeout(function () { ac.abort(); }, 4000), reuse = false;
    try { var ba = Number(sessionStorage.getItem(BKEY)) || 0; reuse = Date.now() - ba >= 0 && Date.now() - ba < BOOT_REUSE_MS; } catch (e) {}
    return fetch('api/boot.json', ac ? { signal: ac.signal, cache: reuse ? 'default' : 'no-cache' } : undefined).then(function (r) { clearTimeout(t); if (r.ok && !reuse) try { sessionStorage.setItem(BKEY, String(Date.now())); } catch (e) {} if (!r.ok) return null; var tb = ac && setTimeout(function () { ac.abort(); }, 30000); /* stalled body (Dec 7 2026): the body has its own limit */ return r.json().then(function (v) { clearTimeout(tb); return v; }, function () { clearTimeout(tb); return null; }); }, function () { return null; })
      .then(function (j) { if (j && j.hashes) { try { if (E.Chain && E.Chain.noteTrusted) E.Chain.noteTrusted(j.hashes); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.base', e); } bootNoted = true; } if (j && j.tip) { S.feedTip = Math.max(S.feedTip || 0, j.tip); try { if (window.V2Sales && window.V2Sales.setBase) window.V2Sales.setBase(j); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.base', e); } } return j && j.tip ? j : null; }, function () { return null; }); }
  /* stale-copy-fix (2026-10-26): a phone showed its own 9-hour-old saved copy (block 973,246) while api/boot.json was at 973,306, because the saved
   * copy always won and boot.json was never read. pickCopy: the saved copy only when it is under 30 min old AND its tip is >= boot.json's;
   * otherwise boot.json; an older saved copy (up to 7 days) only when boot.json can't load. Pure, for tools/stale-copy-test.js. */
  function pickCopy(last, feed, now) { var fresh = last && now - last.at <= LAST_FRESH;
    if (feed && (!fresh || feed.tip > last.tip)) return 'feed'; if (last && (fresh || !feed)) return 'last'; return null; }
  function fromBest() { var last = readLast(); return fetchStatic().then(function (j) { var k = pickCopy(last, j, Date.now());
    if (k === 'feed' && applyStale(j, j.hashes)) return true; if (k === 'last' && applyStale(last, lastHashes(last))) return true;
    if (k === 'feed' && last && applyStale(last, lastHashes(last))) return true; if (k === 'last' && j && applyStale(j, j.hashes)) return true; return false; }); }
  /* stale-copy-fix: the chain tip from mempool.space (not a Counterparty node), so 'N blocks behind' can be shown even while the Core nodes say 429 */
  /* Dec 7 2026 (Jake's status line said 'Bitcoin not reachable' while the chain and the game server were fine): mempool.space was the ONLY
   * source, so one busy or rate-limited answer (the page also reads fees and coins there) turned the line yellow. tipSources: mempool.space
   * first, then blockstream.info on mainnet (the same two independent Bitcoin sources rjs/chain.js uses for block hashes; never the game
   * server, which the line checks), each with an 8 s limit. tipFrom: the first source that answers a height wins. Pure, for tools/btc-tip-test.js. */
  function tipSources(cfg) { var base = (cfg && cfg.mempoolApi) || 'https://mempool.space/api', out = [base + '/blocks/tip/height'];
    if (!cfg || !cfg.network || cfg.network === 'mainnet') out.push('https://blockstream.info/api/blocks/tip/height'); return out; }
  function tipFrom(urls, get) { var i = 0; function next() { if (i >= urls.length) return Promise.resolve(0); var u = urls[i++];
    return Promise.resolve().then(function () { return get(u); }).then(function (t) { var n = parseInt(t, 10); return n > 0 ? n : next(); }, next); } return next(); }
  function tipGet(u) { var ac = typeof AbortController === 'function' ? new AbortController() : null, t = ac ? setTimeout(function () { ac.abort(); }, 8000) : 0;
    return fetch(u, ac ? { cache: 'no-store', signal: ac.signal } : { cache: 'no-store' }).then(function (r) { clearTimeout(t); return r.ok ? r.text() : null; }, function (e) { clearTimeout(t); throw e; }); }
  var tipAt = 0; function refTip() { if (Date.now() - tipAt < 60e3 || typeof fetch !== 'function') return Promise.resolve(); tipAt = Date.now();
    return tipFrom(tipSources(E.CFG), tipGet).then(function (n) { if (n > (S.chainTip || 0)) S.chainTip = n; }, function () {}); }
  /* api-reduction: the mempool read, shared by load() and the quick poll */
  /* Dec 2 2026 audit (B2): the node's mempool list holds every token's burns, newest first, 1,000 a page. Spam could push this wallet's
   * own waiting burn past page 1, and the check before signing would then not know about it (a second feed or breed). Up to MP_PAGES
   * pages are read; only XCPETS rows are kept. Display + pending list only: never a replay input. */
  var MP_PAGES = 5;
  function readMempool(chain) { var out = [], seen = {}, k = 0, P = '/mempool/events/ASSET_DESTRUCTION?limit=1000';
    function go(cur) { return chain.getJson(P + (cur != null ? '&cursor=' + encodeURIComponent(cur) : '')).then(function (j) { var res = (j && j.result) || [];
      res.forEach(function (e) { var x = e.params || {}, t = x.tag;
        if (typeof t === 'string' && /^([0-9a-f]{2})+$/i.test(t)) { try { t = decodeURIComponent(t.replace(/(..)/g, '%$1')); } catch (er) { } }
        if (x.asset === E.CFG.asset && String(x.status || 'valid') === 'valid') out.push({ tx_hash: x.tx_hash || e.tx_hash, source: x.source, tag: t, amount: Number(x.quantity) / 1e8, at: e.timestamp ? e.timestamp * 1000 : null }); });
      k++; var nc = j && j.next_cursor; if (nc != null && res.length && !seen[nc] && k < MP_PAGES) { seen[nc] = 1; return go(nc); } return out; }, function () { out.unread = true; return out; }); }
    return go(null).then(function () { return mine(chain, out); }); }
  /* Dec 6 2026 (wallet audit extra 5): this wallet's OWN waiting burns, asked by address, so even more than MP_PAGES pages of other people's
   * burns can never hide one. Added to the list above (one row per tx); a node that can't answer this read changes nothing. */
  function mine(chain, out) { var me = ME; if (!me || typeof me !== 'string') return out;
    var have = {}; out.forEach(function (x) { have[x.tx_hash] = 1; });
    return chain.getJson('/addresses/mempool?addresses=' + encodeURIComponent(me) + '&event_name=ASSET_DESTRUCTION&limit=1000').then(function (j) {
      ((j && j.result) || []).forEach(function (e) { var x = e.params || {}, t = x.tag, h = x.tx_hash || e.tx_hash;
        if (typeof t === 'string' && /^([0-9a-f]{2})+$/i.test(t)) { try { t = decodeURIComponent(t.replace(/(..)/g, '%$1')); } catch (er) { } }
        if (!h || have[h] || x.source !== me || x.asset !== E.CFG.asset || String(x.status || 'valid') !== 'valid') return; have[h] = 1;
        out.push({ tx_hash: h, source: x.source, tag: t, amount: Number(x.quantity) / 1e8, at: e.timestamp ? e.timestamp * 1000 : null, own: 1 }); });
      return out; }, function () { return out; }); }
  /* Dec 3 2026 replay audit (truth check A3): a failed mempool read used to replace the list with [] (or a partial page), so "my burns still on
   * their way" lost a burn this wallet had already sent and the check before signing could allow a second one. A failed read keeps the rows
   * already known and adds the ones it did read; S.mempoolAt is the time of the last full read, S.mempoolUnread is set while reads fail. */
  function takeMempool(mp) { if (!mp) mp = Object.assign([], { unread: true });
    if (mp.unread) { var have = {}, keep = (S.mempool || []).slice(); keep.forEach(function (x) { if (x) have[x.tx_hash] = 1; }); mp.forEach(function (x) { if (x && !have[x.tx_hash]) keep.push(x); });
      S.mempool = keep; S.mempoolUnread = true; return; }
    S.mempool = mp; S.mempoolUnread = false; S.mempoolAt = Date.now(); }
  /* Dec 2 2026 audit (C2): THE list of this wallet's burns still on their way: this browser's sent-burn tracker (not confirmed yet)
   * plus the node mempool rows this wallet signed, minus every burn already in the confirmed list, one entry per transaction.
   * Every page that asks "what have I already sent?" (the check before signing, roll/spin counts, breed requests, cemetery raises)
   * reads it here; tools/pending-one-list-test.js fails if a copy comes back. myPending(me?) -> [{ tx, tag, at, from }] */
  var confC = { rows: null, n: -1, m: {} };
  function confirmedSet() { var r = S.rows || []; if (confC.rows !== r || confC.n !== r.length) { var m = {}; r.forEach(function (x) { if (x && x.tx_hash) m[x.tx_hash] = x.block_index || 1; }); confC = { rows: r, n: r.length, m: m }; } return confC.m; }
  /* Dec 3 2026 (play-through robot: after a challenge confirmed, the same "FIGHT! · burn 86.25" button stayed live for 75 s+): a burn in a block
   * the shown world has not reached yet (a fast page shows the published world until it catches up) was neither pending (it confirmed) nor in
   * the world, so every check before signing forgot it for that gap. A burn counts as landed only once the shown world holds its block;
   * until then it stays on this list ('landing'). */
  function rowTag(t) { if (typeof t === 'string' && /^([0-9a-f]{2})+$/i.test(t)) { try { return decodeURIComponent(t.replace(/(..)/g, '%$1')); } catch (er) { } } return t; }
  function readPending(me) { var conf = confirmedSet(), out = [], seen = {}, T = lastW && lastW.tip > 0 ? lastW.tip : Infinity;
    var rp = {}; try { if (window.V2Wallet && window.V2Wallet.replacedSet) rp = window.V2Wallet.replacedSet(); if (window.V2Wallet && window.V2Wallet.tracker) window.V2Wallet.tracker.list().forEach(function (t) { if (t && t.status === 'replaced') rp[t.txid] = 1; }); } catch (e0) { } /* a sped-up burn's stuck copy (or one being sped up) is not a second burn */
    function add(tx, tag, at, from) { if (!tag || !tx || seen[tx] || rp[tx] || (conf[tx] && conf[tx] <= T)) return; seen[tx] = 1; out.push({ tx: tx, tag: String(tag), at: at || null, from: from }); }
    try { if (window.V2Wallet && window.V2Wallet.tracker) window.V2Wallet.tracker.list().forEach(function (t) { if (t && t.status !== 'replaced' && (t.status !== 'confirmed' || t.block > T) && (!t.from || !me || t.from === me)) add(t.txid, t.tag, t.at, 'tracker'); }); /* wallet audit (Dec 3 2026): the tracker is shared by every wallet used in this browser; an entry names its signer (from), so another wallet's burns never count as this one's */ } catch (e) { } /* confirmed on Bitcoin but above the shown world: still landing */
    (S.mempool || []).forEach(function (x) { if (x && me && x.source === me) add(x.tx_hash, x.tag, x.at, 'mempool'); });
    if (me && T < Infinity) { var r = S.rows || []; for (var i = 0; i < r.length && r[i] && r[i].block_index > T; i++) if (r[i].source === me && String(r[i].status || 'valid') === 'valid') add(r[i].tx_hash, rowTag(r[i].tag), null, 'landing'); } /* rows come newest first */
    return out; }
  /* Dec 28 2026 (players' breed.html froze 4-5 s on a pick; the freeze report named the dock): this list is asked once per pet by some screens, and
   * every ask read the wallet's whole sent-burn list again (it keeps confirmed burns, so it grows with every burn: 1,600 burns = 3.8 s a pick on
   * a fast computer, 0.1 s for a wallet that never sent one, which is what every test wallet was). The answer is kept while everything it is made
   * of is the same: the stored sent list (its text), sped-up burns, the mempool rows, the confirmed rows, the shown block. A list kept in memory
   * only (browser storage full) is always read again. Callers get their own copy. */
  var pendC = null;
  function myPending(me) { me = me || ME; var VW = window.V2Wallet, tr = VW && VW.tracker, tx = tr ? (tr.text ? tr.text() : null) : '', rp = '';
    try { if (VW && VW.replacedSet) rp = Object.keys(VW.replacedSet()).join(','); } catch (e) { tx = null; }
    var mp = S.mempool || null, r = S.rows || null, k = [me, rp, mp ? mp.length : -1, r ? r.length : -1, lastW && lastW.tip > 0 ? lastW.tip : 0].join('|'), c = pendC;
    if (!(tx != null && c && c.k === k && c.tx === tx && c.mp === mp && c.r === r)) { c = { k: k, tx: tx, mp: mp, r: r, out: readPending(me) }; pendC = tx == null ? null : c; }
    return c.out.map(function (e) { return { tx: e.tx, tag: e.tag, at: e.at, from: e.from }; }); }
  /* nav-cache-1102: the background re-read asks only for what is new. Burns come newest first, 1,000 a page (3,017 burns = 4 pages). When the
   * burns shown came from a FULL read (all pages) less than 30 min ago (S.fullAt: this tab's read, the saved copy's, or api/boot.json's CI read),
   * only page 1 is read; it is the same request the page head already started. mergeRows keeps the rows of page 1 above block baseTip - 6 (new
   * burns and the last 6 blocks, which a reorg could change) and the saved rows from there down, but ONLY when page 1 reaches below that block with
   * at least 20 rows that match the saved rows exactly (every field) and in the same order, and the total matches result_count when the node gives
   * it. Anything else (a gap, a changed or removed burn, a page that is the whole list, an old copy) -> the full read, exactly as before. The rows
   * that come out are the rows a full read gives, so the replay is the same; burns still wait for this read (S.verified) before composing.
   * Pure, for tools/nav-cache-test.js. */
  var INC_MS = 30 * 60e3, INC_DEPTH = 6, INC_OVERLAP = 20;
  function mergeRows(j, base, baseTip) { var fr = j && j.result, k;
    if (!Array.isArray(fr) || !fr.length || j.next_cursor == null || !Array.isArray(base) || !base.length || !(baseTip > 0)) return null;
    for (k = 1; k < fr.length; k++) if (!(fr[k].block_index <= fr[k - 1].block_index)) return null;
    for (k = 1; k < base.length; k++) if (!(base[k].block_index <= base[k - 1].block_index)) return null;
    var B = baseTip - INC_DEPTH, i = 0, b = 0; while (i < fr.length && fr[i].block_index > B) i++; while (b < base.length && base[b].block_index > B) b++;
    var deep = fr.length - i; if (deep < INC_OVERLAP || b + deep > base.length) return null;
    for (k = 0; k < deep; k++) if (JSON.stringify(fr[i + k]) !== JSON.stringify(base[b + k])) return null;
    var out = fr.slice(0, i).concat(base.slice(b)); if (j.result_count != null && Number(j.result_count) !== out.length) return null; return out; }
  function readRows(chain) { var P = '/assets/' + E.CFG.asset + '/destructions?limit=1000', now = Date.now();
    var base = S.rows && S.rows.length && S.tip && S.fullAt && now - S.fullAt >= 0 && now - S.fullAt < INC_MS ? { rows: S.rows, tip: S.tip, at: S.fullAt } : null;
    if (typeof chain.getJson !== 'function') return chain.destructions(E.CFG.asset).then(function (rows) { return { rows: rows, fullAt: now }; });
    return chain.getJson(P).then(function (j) { j = j || {}; var m = base ? mergeRows(j, base.rows, base.tip) : null; if (m) { S.lastRead = 'new'; return { rows: m, fullAt: base.at }; }
      var rows = (j.result || []).slice(), seen = {}; S.lastRead = 'full';
      function more(jj) { if (jj.next_cursor != null && (jj.result || []).length) { if (seen[jj.next_cursor]) throw new Error('the node repeated a page cursor (' + jj.next_cursor + '); not using a partial burn list'); seen[jj.next_cursor] = 1;
          return chain.getJson(P + '&cursor=' + jj.next_cursor).then(function (k) { k = k || {}; rows = rows.concat(k.result || []); return more(k); }); }
        return { rows: rows, fullAt: now }; }
      return more(j); }); }
  function syncApi() { return { state: function () { return S; }, seed: function () { return window.XCPETS_BLOCK_HASHES || {}; },
    hashCache: function () { try { return JSON.parse(localStorage.getItem(HKEY)) || {}; } catch (e) { return {}; } },
    saveHashCache: function (hc) { try { localStorage.setItem(HKEY, JSON.stringify(hc)); } catch (e) {} },
    finalHashes: finalHashes, tipSources: tipSources, tipFrom: tipFrom, shallowDrop: shallowDrop, reorgAt: reorgAt, inSig: inSig, idbKey: idbKey, rulesSig: rulesSig, rsig: function () { return RSIG; },
    dropShallow: function () { try { sessionStorage.removeItem(SKEY); localStorage.removeItem('xcpets-dex-last-1'); sessionStorage.removeItem('xcpets-dex-cache-2'); } catch (e) {} },
    finish: function (fullAt) { keepOrDrop(); S.fullAt = fullAt; S.verified = true; S.stale = false; S.missingBlocks = []; S.dataAt = Date.now(); toSession(); toLast(); step('Rebuilding every pet from the burns… (step 3 of 3)'); },
    step: step, chainTip: function () { return refTip().then(function () { return S.chainTip || 0; }); },
    balanceRead: function () { return readViewBalance({ force: true }); },
    peekWorld: function () { return idb().then(function (db) { return idbGetKey(db, 'world').then(function (v) { try { db.close(); } catch (e) {} return v && v.key ? { key: v.key, v: v.v } : null; }, function () { try { db.close(); } catch (e) {} return null; }); }, function () { return null; }); },
    stopReplay: stopReplay, storedKey: function () { return storedKey; }, reread: function () { return fromIdb(false); } }; }
  function load(force) {
    if (!force && fromSession()) return Promise.resolve();
    if (window.V2BootSync && typeof V2BootSync.tryLoad === 'function') { var hooked = V2BootSync.tryLoad(function () { return loadNow(force); }, syncApi()); if (hooked) return hooked; }
    return loadNow(force); }
  function loadNow(force) {
    var chain = new E.Chain();
    /* smooth-perf: the ?addr= balance read starts together with the burns (it used to wait for them); display only, never a replay input */
    var bal = ME ? chain.balance(ME, E.CFG.asset).then(function (b) { return Number(b) / 1e8; }, function () { return null; }) : null;
    var hc = (function () { try { return JSON.parse(localStorage.getItem(HKEY)) || {}; } catch (e) { return {}; } })();
    var seed = window.XCPETS_BLOCK_HASHES || {}; Object.keys(seed).forEach(function (k) { if (!hc[k]) hc[k] = seed[k]; }); /* shipped hash seed (js/block-hashes.js) */
    step('Reading XCPETS burns from the chain… (step 1 of 3)');
    /* pending battles (2026-10-15): unconfirmed XCPETS destroys from the node mempool, for the battles box ONLY ('pending confirmation').
     * Never passed to V.replay, so no replay result can change. A failed read just means an empty list. */
    var mp = readMempool(chain);
    var tp = chain.tip().then(function (t) { if (t > (S.chainTip || 0)) S.chainTip = t; return t; }).catch(function () { return null; }); /* data-lag-banner: keep the tip even if the burn read fails (same call, no extra read) */
    var fullAt = null;
    /* boot.json hashes are trusted, so a block it already lists is not fetched again. A page that has not read the feed yet reads it once first. */
    function begin() { return bootNoted ? Promise.resolve() : fetchStatic().then(function () {}, function () {}); }
    return begin().then(function () { return Promise.all([readRows(chain), tp, mp]); }).then(function (r) { takeMempool(r[2]);
      var rows = r[0].rows, tip = r[1], fullAt0 = r[0].fullAt, blocks = {}; /* chain-read-fix-1102: 'blocks' declared again (nav-cache-1102 turned it into an undeclared assignment, a ReferenceError in strict mode, so no chain read ever verified and every burn and token step was refused) */ rows.forEach(function (x) { blocks[x.block_index] = 1; }); var FG = V.ACTIVATE_FIRESALE_BLOCK; if (FG != null && tip >= FG) for (var fb = FG; fb <= tip; fb++) blocks[fb] = 1; /* fire sales: every block's hash from the gate decides the schedule */
      var QG = V.questGate ? V.questGate() : null; if (QG != null && tip >= QG) for (var qb = QG; qb <= tip; qb++) blocks[qb] = 1; /* Mythic quests (2026-10-24): every block from the quest gate on, so each Homecoming block's hash is there even with no burn in it; inert while the gate is null */
      var RG = V.raidGate ? V.raidGate() : null; if (RG != null && tip >= RG) for (var rb = RG; rb <= tip; rb++) blocks[rb] = 1; /* raids: every block from the raid gate on (raid opening + kill block hashes); inert while the gate is null */
      /* api-hardening: reorg rollback. Cached hashes within 6 of this tip (or above it) are re-read, never trusted; a changed hash vs the last load
       * drops the 60 s session copy and the saved sale base so nothing from the orphaned blocks is reused. */
      var prevH = S.hashes, shallow = shallowDrop(hc, tip || S.chainTip || 0);
      function hashReady(b) { var C = E.Chain; if (C && C.trustedHash && C.trustedHash(b) && (!hc[b] || C.durable(b, hc[b]))) return true; return !!(hc[b] && C && C.durable && C.durable(b, hc[b])); }
      var need = Object.keys(blocks).filter(function (b) { return !hashReady(b); }).length; step('Read ' + rows.length + ' burns. Checking block hashes' + (need ? ' (' + need + ' to fetch)' : '') + '… (step 2 of 3)');
      return chain.blockHashes(Object.keys(blocks), hc, tip, function (n, miss) { step('Some block-hash servers are busy. Retrying ' + miss.length + ' block' + (miss.length === 1 ? '' : 's') + ' (try ' + (n + 1) + ' of 4)… (step 2 of 3)'); }).then(function (bh) {
        /* Only durable hashes stay in the permanent cache. A single API answer, or one that disagrees with boot.json / the snapshot, is dropped. */
        if (E.Chain && E.Chain.durable) Object.keys(hc).forEach(function (k) { if (!E.Chain.durable(k, hc[k])) delete hc[k]; });
        try { localStorage.setItem(HKEY, JSON.stringify(hc)); } catch (e) {}
        /* family-tree-fix (2026-10-19): never replay with a block hash missing. Rules reject hatch/breed/roll burns in a block without its hash
         * ('block hash pending'), so every later pet would be renumbered and family links would point at the wrong pet. Stop here instead:
         * S.rows / S.tip keep the last COMPLETE load (empty on first boot), so the world shown (and any burn tag built from it) stays correct. */
        var miss = (bh.missing || []).filter(function (b) { return !hc[b] && !bh.hashes[b]; });
        if (miss.length) { var me = new Error('missing block hashes: ' + miss.join(', ')); me.missingBlocks = miss; throw me; }
        var nHashes = Object.assign({}, hc, bh.hashes), ro = reorgAt(prevH, nHashes); if (ro != null || (S.tip && tip && tip < S.tip)) { S.reorg = { at: ro, from: S.tip, to: tip, dropped: shallow.length, when: Date.now() };
          try { console.warn('[xcpets] chain reorg / tip went back: block ' + (ro != null ? ro : tip) + '; recent copies dropped'); sessionStorage.removeItem(SKEY); if (ro != null) { localStorage.removeItem('xcpets-dex-last-1'); sessionStorage.removeItem('xcpets-dex-cache-2'); } } catch (e) {} }
        var nTip = tip || rows.reduce(function (a, x) { return Math.max(a, x.block_index); }, 0); /* site-fast-reread: staged, committed together with the sale data below */
        /* pet-shop-sales: pet-token issuances + orders + matches (found from the pet:deed burns) are replay inputs once ACTIVATE_SALES_BLOCK is set (never fetched while it is null) */
        var dx = V.salesGate && V.salesGate() != null && window.V2Sales ? window.V2Sales.loadDex(rows, { tip: nTip, hashes: nHashes }).then(function (d) { if (!d) throw new Error('pet sale data is empty'); S.dex = d; S.rows = rows; S.hashes = nHashes; S.tip = nTip; fullAt = fullAt0; },
          function (e) { throw new Error('pet sales and token transfers could not be read, so pet owners could be out of date (' + String(e && e.message || e).slice(0, 90) + ')'); }) : null;
        /* sale-owner-fix (2026-10-24): gate set but V2Sales missing = no sale data -> fail like any other read (Couldn't reach + Retry), never replay without it */
        if (!dx && V.salesGate && V.salesGate() != null) throw new Error('pet sale reader did not load, so pet owners could be out of date');
        if (!dx) { S.rows = rows; S.hashes = nHashes; S.tip = nTip; fullAt = fullAt0; } /* site-fast-reread: rows + hashes + tip + sale data change as ONE set, so a failed sale read never mixes new burns with old sales */
        return Promise.all([dx, bal && bal.then(function (b) { if (b != null && isFinite(b)) { S.balance = b; S.balanceAt = Date.now(); } })]);
      });
    }).then(function () { keepOrDrop(); S.fullAt = fullAt; S.verified = true; S.stale = false; S.missingBlocks = []; S.dataAt = Date.now(); toSession(); toLast(); step('Rebuilding every pet from the burns… (step 3 of 3)'); },
      function (e) { if (e && e.missingBlocks) S.missingBlocks = e.missingBlocks; throw e; });
  }
  var stepEl = null; function step(t) { var el = stepEl || document.getElementById('v2boot'); if (el && !booted && !el.querySelector('button')) el.textContent = t; }
  /* Boot with a clear failure state (2026-10-16): chain.js fails over quickly (6 s primary / 5 s backups, ~20 s worst case per request). If the read
   * fails, or is still running after BOOT_WATCH_MS, the spinner text becomes a message with a Retry button that re-runs the boot (no full reload;
   * location.reload() if anything throws). A late success still completes the boot. Data and replay are unchanged. */
  var BOOT_WATCH_MS = 30000, booted = false;
  function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /* missing block hash (family-tree-fix, 2026-10-19): plain "Couldn't verify block N" + Retry; nothing is replayed until every block checks out. */
  function missText(list) { return "Couldn't verify block " + fmtN(list[0]) + (list.length > 1 ? ' (and ' + (list.length - 1) + ' more)' : '') + '. Pets are not shown until every block checks out, so none are numbered wrong. Your pets are safe on chain.'; }
  function bootFail(st, then, why, missing) { if (!st || booted) return; st.textContent = ''; st.className = 'small muted bootfail' + (missing ? ' bootverify' : '');
    var m = document.createElement('p'); m.textContent = missing ? missText(missing) : "Couldn't reach the chain servers right now. Your pets are safe on chain."; m.style.margin = '6px 0'; if (missing) why = 'the block-hash servers are busy; Retry asks them again';
    var d = document.createElement('p'); d.className = 'small muted'; d.textContent = why ? '(' + why + ')' : ''; d.style.margin = '0 0 6px';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.id = 'v2bootRetry'; b.textContent = 'Retry';
    b.onclick = function () { try { st.textContent = 'Reading XCPETS burns from the chain…'; st.className = 'small muted'; run(st, then); } catch (e) { location.reload(); } };
    st.appendChild(m); if (why) st.appendChild(d); st.appendChild(b);
    /* the boot line sits at the bottom of the page; a verify failure is moved to the top of <main> as a panel so it can't be missed */
    if (missing) { try { var mn = document.querySelector('main'); if (mn && st.parentNode !== mn) mn.insertBefore(st, mn.firstChild); st.classList.add('panel'); st.style.textAlign = 'center'; st.style.margin = '12px auto'; st.style.border = '2px solid #ffc93c'; st.setAttribute('role', 'alert'); } catch (e) {} } }
  function run(st, then) { stepEl = st; var done = false, w = setTimeout(function () { if (!done && st && !booted) { st.textContent = 'Using backup source, this can take a minute…'; st.className = 'small muted'; } }, BOOT_WATCH_MS); /* site-fast: calm note, the read keeps going (a real failure still shows Retry) */
    load(true).then(function () { return fromIdb(true); }).then(function () { return worldOrShow(st, then); }).then(function () { done = true; clearTimeout(w); if (booted) return; setTimeout(function () { booted = true; if (st) st.remove(); then(); }, 30); },
      function (e) { done = true; clearTimeout(w); if (booted) return;
        bootFail(st, then, e && e.message ? String(e.message).slice(0, 160) : '', e && e.missingBlocks); }); }
  /* site-fast-reread (2026-10-24): the status bar is a slim strip at the top of the page (in the flow, never fixed), so it can't cover buttons
   * at the bottom of a phone screen. The background re-read retries on its own (RETRY_MS) before it shows Retry. */
  function staleBar(t, retry) { try { var b = document.getElementById('v2stale'); if (!b) { b = document.createElement('div'); b.id = 'v2stale'; b.setAttribute('role', 'status');
      b.style.cssText = 'background:#1d1b2e;color:#fff;border-bottom:2px solid #ffc93c;padding:4px 10px;font-size:12px;line-height:1.5;text-align:center'; if (!(window.XcpTopStrip && XcpTopStrip.mount(b))) document.body.insertBefore(b, document.body.firstChild); /* smooth load: the reserved strip under the header */ }
      b.textContent = t + ' '; if (retry === 'none') return; var k = document.createElement('button'); k.type = 'button'; k.className = 'v2stale-btn'; k.textContent = retry ? 'Retry' : 'Refresh'; k.style.cssText = 'margin:0 0 0 6px;padding:0 8px;font:inherit;font-weight:700;font-size:11px;line-height:1.6;color:#1a1020;background:#ffc93c;border:0;border-radius:6px;cursor:pointer;vertical-align:baseline';
      k.onclick = function () { if (retry) { b.textContent = 'Checking the chain…'; revalidate(0); } else location.reload(); }; b.appendChild(k); } catch (e) {} }
  function sigOf() { return S.rows.length + '|' + JSON.stringify(S.dex || null).length; }
  /* refresh-banner-1103 (Fix A): the 'New chain activity since your last visit' bar compared sigOf() (row count + the LENGTH of the sale data
   * JSON). The CI feed's sale data lists more pet-token issuances than this browser's own read (its full mint scan), so the length always
   * differed and the bar showed after every boot from api/boot.json, though the burns and every pet's owner were identical. The bar now shows
   * only when the burn rows changed, or when the sale data changed for the tokens this browser read (a token only in the old copy is ignored).
   * sigOf() itself is unchanged: whenRead()'s burn check still uses it, so burn safety is exactly as before. */
  function rowsKey() { var r = S.rows || []; return r.length + '|' + fnv(r.map(function (x) { return x.tx_hash + ':' + x.block_index; }).join(',')).toString(16); }
  function dexKey(d, set) { if (!d) return 'none'; var inA = function (a) { return !!set[a]; }, f = function (k, t) { return JSON.stringify((d[k] || []).filter(t)); };
    return fnv([f('issuances', function (x) { return inA(x.asset); }), f('credits', function (x) { return inA(x.asset); }), f('destructions', function (x) { return inA(x.asset); }),
      f('orders', function (o) { return inA(o.give_asset) || inA(o.get_asset); }), f('matches', function (m) { return inA(m.forward_asset) || inA(m.backward_asset); })].join('#')).toString(16); }
  function dexSet(d) { var set = {}; if (d) ['issuances', 'credits', 'destructions'].forEach(function (k) { (d[k] || []).forEach(function (x) { if (x && x.asset) set[x.asset] = 1; }); }); return set; }
  function newActivity(wasRows, wasDex) { if (rowsKey() !== wasRows) return true; if (!wasDex !== !S.dex) return true; if (!S.dex) return false; var set = dexSet(S.dex); return dexKey(wasDex, set) !== dexKey(S.dex, set); }
  /* direct-counterparty-api (2026-10-25): ONE re-read chain at a time. Before, a failed try queued a timer retry AND whenFresh (Sign & Burn) started
   * its own revalidate right away, and every press started another, so the same destructions/sale reads ran 2-3 times in parallel against a
   * rate-limited server (the repeated 429 loop). Now a pending timer retry is pulled forward instead of doubled, and presses share it. */
  var RETRY_MS = [5000, 15000, 30000], reval = null, retryT = null, checking = 0;
  function revalidate(n) { if (reval) return reval; if (retryT) { clearTimeout(retryT); retryT = null; } n = n || 0; var wasRows = rowsKey(), wasDex = S.dex || null;
    reval = load(true).then(function () { reval = null; var b = document.getElementById('v2stale'); if (b) b.remove();
      if (newActivity(wasRows, wasDex)) { staleBar('New chain activity since your last visit.', false); /* page-load-freeze: a burn check waiting on CHANGED data rebuilds on the main thread right away (as the pollers used to force); the worker's 2nd replay measured 12-19 s vs ~12 s here */ /* every-page-freeze (Oct 28 2026): no forced main-thread rebuild here any more (it froze the page 12-30 s); the burn check waits for the worker's world below */ } return workerReplay(); },
    function (e) { reval = null; try { console.warn('[v2] background re-read failed (try ' + (n + 1) + '):', e && (e.message || e)); } catch (x) {}
      if (blocked()) { toFeed(); feedPoll(feedCb); return; } /* feed-fallback: no timer retries against a blocked port; the 60 s poll re-checks */
      /* stale-copy-fix: a 429 / 5xx is not 'blocked', but the feed may still be newer than the copy shown: check it after EVERY failed read
       * (burns still wait for a Core read: S.verified stays false). The timer retries against the Core nodes keep going as before. */
      S.feed = true; feedPoll(feedCb);
      if (n < RETRY_MS.length) { retryT = setTimeout(function () { retryT = null; revalidate(n + 1); }, RETRY_MS[n]); return; }
      staleBar('Showing pets from block ' + fmtN(S.staleTip || S.tip) + behindTxt() + '. The chain servers are slow right now, so burns wait until they answer.', true); });
    return reval; }
  /* site-fast-reread: an action pressed while the saved copy is showing WAITS for the re-read instead of failing. Resolves {ok, same}: same =
   * the fresh burns + sale data match the copy the action was built from (so its pet numbers are right); never resolves ok on a failed read. */
  function whenRead() { if (!S.stale || S.verified) return Promise.resolve({ ok: !!S.verified, same: true }); var was = sigOf();
    staleBar('Checking the latest chain data before your burn…', 'none');
    /* one try: join the running re-read, or run one now (a pending timer retry is pulled forward, not doubled). A failed read resolves
     * {ok:false} right away, so the button shows Retry instead of spinning; the background timer retries stay as they were. */
    /* burn-check-fix (2026-10-25): the burn safety read forgets the remembered 'port 4000 blocked' state (a single slow moment set it for
     * 10 min and failed every press at once) and tries patiently: up to 3 full reads (both Core nodes, failover to api.unspendablelabs.com),
     * 2 s then 5 s apart. Never api.xcp.fun. */
    var waitP = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, GAPS = [4000, 10000, 20000]; /* ratelimit-calm (2026-10-26): the nodes' 429 cool-down is ~10-60 s; 2 s/5 s retries failed inside it */
    /* burn-check-fast (2026-10-25): profiled on the laptop, the reads take ~2 s; the rest (20-50 s) was the full pet rebuild after the read.
     * When the fresh burns + sale data are the SAME as the copy the burn was built from (sigOf unchanged), that rebuild cannot change the pet
     * numbers, so the check answers as soon as the verified read lands and the rebuild finishes in the background (same rule as the old
     * same:true path). Changed data still waits for the rebuild, because the recheck judges the burn against it. */
    function readDone(p) { return new Promise(function (res) { var noted = false, iv = setInterval(function () { if (!S.verified) return; if (sigOf() === was) { clearInterval(iv); res(); return; }
        /* chores-fresh-1110: the read already landed and the burns changed, so the rest of this wait is the local pet rebuild. Say that, not that the servers are still quiet. */
        if (!noted) { noted = true; staleBar('Updating pets to the latest block before your burn… Nothing is signed until this finishes.', 'none'); } }, 100);
      Promise.resolve(p).then(function () { clearInterval(iv); res(); }, function () { clearInterval(iv); res(); }); }); }
    var slowT = setTimeout(function () { if (!S.verified) staleBar('Still checking the latest chain data… the Counterparty servers are slow right now. Nothing is signed until this finishes.', 'none'); }, 15000);
    function tryRead(k) { try { if (E.Chain.forgetBlocked) E.Chain.forgetBlocked(); } catch (e) {} if (S.feed) S.feed = false;
      return readDone(reval || (S.verified ? null : revalidate(RETRY_MS.length))).then(function () {
        if (S.verified || k >= GAPS.length) return; return waitP(GAPS[k]).then(function () { return tryRead(k + 1); }); }); }
    checking++; var p = tryRead(0);
    return Promise.resolve(p).then(function () { checking--; clearTimeout(slowT); if (S.verified) { if (sigOf() === was) { var b0 = document.getElementById('v2stale'); if (b0 && !b0.querySelector('button')) b0.remove(); } return { ok: true, same: sigOf() === was }; }
      staleBar('Could not reach the Counterparty servers to check the latest chain data. Nothing was signed or sent.', true); return { ok: false, same: false }; }); }
  /* chores-fresh-1110: the world on screen is already a replay of the burns + sale data just read. A provisional
   * older save, or the empty placeholder before the first world, is not that copy. */
  function sameShown() { if (S.provisional) return false; if (current()) return true; return !!(lastW && !lastW.pending && lastOps === JSON.stringify(S.ops || [])); }
  /* boot-from-cache: whenFresh() = the chain re-read above (whenRead), then, while updating() (a provisional saved world, or the worker still
   * rebuilding a world that is NOT the one on screen), it WAITS for the fresh world before answering. same is false when the world the page
   * showed at the press is not the fresh one, so js/v2-wallet.js re-judges the action against the fresh world (recheck) or stops with nothing sent.
   * chores-fresh-1110: a successful read whose burns + sale data match the copy the burn was built from does NOT wait for that
   * rebuild. Those pet numbers cannot change. A changed read, or a provisional older world, still waits. */
  function whenFresh() { var wasW = lastSig; return whenRead().then(function (r) { if (!r.ok) return r; if (r.same && sameShown()) return r; if (!updating()) return r;
    staleBar('Updating pets to the latest block before your burn… Nothing is signed until this finishes.', 'none');
    return waitWorld().then(function () { try { world(); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.world', e); } var b = document.getElementById('v2stale'); if (b && !b.querySelector('button')) b.remove();
      return { ok: !!S.verified, same: r.same && lastSig === wasW }; }); }); }
  /* boot-from-cache: worldOrShow() = the old "wait for the worker" step, except when a provisional saved world is showing: then the page boots at
   * once and armFresh() repaints it when the worker's fresh world lands. */
  function worldOrShow(st, then) { var p = workerReplay(); if (!S.provisional || !lastW) return bootProgress(st, p); armFresh(); return null; }
  /* cold-load-fix: with no saved world on this device the page must rebuild every pet from the burns once (20-30 s on a phone). The boot line
   * now says so, with a running clock and the burn count, instead of the static 'Reading XCPETS burns from the chain…' that looked stuck.
   * The chain servers are NOT waited for here (the feed copy is already loaded; the chain re-read runs after the page shows). */
  function bootProgress(st, p) { if (!st || !p || typeof p.then !== 'function' || cache) return p; var t0 = Date.now(), n = (S.rows || []).length, iv;
    function tick() { if (!st.isConnected) return clearInterval(iv); var s2 = Math.round((Date.now() - t0) / 1000);
      st.textContent = 'Building every pet from ' + (n ? fmtN(n) + ' ' : '') + 'XCPETS burns (block ' + fmtN(S.tip || 0) + ', from the game feed)… ' + s2 + ' s' + (s2 >= 4 ? ' · first visit on this device or new data: this runs once, then pages open from the saved copy' : ''); }
    iv = setInterval(tick, 1000); tick(); var stop = function () { clearInterval(iv); }; p.then(stop, stop); return p; }
  var freshHooks = [], armed = false, RL = 'xcpets-v2-swr-reload', RL_GAP = 120e3;
  /* late-hook (Dec 4 2026, cheap-phone audit: Spam City opened, drew, then reloaded itself 1-4 s later on a first visit with a wallet): most pages
   * load their display scripts AFTER boot (the loader inside V2Mock.boot), so the fresh world could land before the page had registered its
   * repaint, and the page reloaded although it would have repainted in place. A fresh world with no hook yet now waits up to FRESH_WAIT for one;
   * a hook that registers meanwhile runs at once (same world, drawn in place). A page that never registers one reloads as before, a little later. */
  var freshWaitT = 0, FRESH_WAIT = +window.XCPETS_FRESH_WAIT_MS || 10e3;
  function onFresh(fn) { if (typeof fn !== 'function') return; freshHooks.push(fn); if (freshWaitT) { clearTimeout(freshWaitT); freshWaitT = 0; try { fn(); } catch (e) { try { console.warn('[v2] repaint', e); } catch (x) {} } } }
  function updBar(on) { try { var b = document.getElementById('v2upd'); if (!on) { if (b) b.remove(); return; } if (b || !document.body) return; b = document.createElement('div'); b.id = 'v2upd'; b.setAttribute('role', 'status');
    b.style.cssText = 'background:#1d1b2e;color:#ffc93c;padding:2px 10px;font-size:11px;line-height:1.5;text-align:center';
    b.textContent = '⟳ Updating to the latest block… (showing your last saved copy' + (S.provisionalTip ? ', block ' + fmtN(S.provisionalTip) : '') + '; burns wait until it is done)';
    var s0 = document.getElementById('v2stale'); if (!(window.XcpTopStrip && XcpTopStrip.mount(b))) document.body.insertBefore(b, s0 ? s0.nextSibling : document.body.firstChild); } catch (e) {} }
  /* pages with an in-page repaint (js/v2.js: play, fight, breed, raid, rare room) register it with onFresh; the others reload in place once the
   * fresh world is stored (it then boots from the exact cache in about a second, scroll kept), unless the visitor is typing / in a dialog / in a
   * burn, or one auto reload already ran in the last 2 minutes: then the usual 'Newer game data is ready' Refresh bar shows instead. */
  function busy() { try { var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT|XC-SELECT)$/.test(a.tagName) && a.type !== 'button' && a.type !== 'checkbox') return true;
      if (document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return true; if (checking) return true; } catch (e) {} return false; }
  function softReload() { var last = 0; try { last = Number(sessionStorage.getItem(RL)) || 0; } catch (e) {}
    if (busy() || Date.now() - last < RL_GAP) { staleBar('Your pets are updated to block ' + fmtN(S.tip) + '.', false); return; }
    try { sessionStorage.setItem(RL, String(Date.now())); } catch (e) {} var t0 = Date.now();
    (function go() { if (storedKey === idbKeyStored || Date.now() - t0 > 4000) { if (busy()) return staleBar('Your pets are updated to block ' + fmtN(S.tip) + '.', false); try { location.reload(); } catch (e) {} return; } setTimeout(go, 100); })(); }
  function repaint() { try { window.dispatchEvent(new Event('xcpets-world-fresh')); } catch (e) {}
    if (freshHooks.length) { freshHooks.forEach(function (fn) { try { fn(); } catch (e) { try { console.warn('[v2] repaint', e); } catch (x) {} } }); return; }
    if (quietFresh()) return;
    if (!freshWaitT) freshWaitT = setTimeout(function () { freshWaitT = 0; if (freshHooks.length) { freshHooks.forEach(function (fn) { try { fn(); } catch (e) {} }); return; } softReload(); }, FRESH_WAIT); }
  /* smooth (Nov 26 2026, Jake: "you see the regular site then a glitch happens"): 9 pages reloaded themselves 1 to 4 s after opening on a first
   * visit (the whole page blinked and was drawn again) because the fresh world replaced the saved copy and they have no in-page repaint.
   * The pet page redraws in place (the xcpets-world-fresh event above + its own redraw); Home and the read-only catalog pages (Cold Storage
   * archive, Pantheon, Petdex, hybrids, tokens, inscriptions) keep what they show when the copy they painted was at most 36 blocks (~6 h)
   * behind, which changes nothing they list. Older copies still reload. Ranking repaints through its own onFresh hook; if the fresh world lands before that hook is set, it keeps the boards (its 60 s poll follows). Display only: burns still wait for the verified read (S.verified). */
  var QUIET = { front: 1, pet: 2, ranking: 1, archive: 1, pantheon: 1, petdex: 1, hybrids: 1, tokens: 1, inscriptions: 1 };
  function quietFresh() { try { var q = QUIET[document.body && document.body.getAttribute('data-v2page')]; if (!q) return false; if (q === 2) return true;
      var gap = (S.tip || 0) - (S.provisionalTip || S.tip || 0); return gap >= 0 && gap <= 36; } catch (e) { return false; } }
  function armFresh() { if (armed) return; armed = true; updBar(true);
    /* a background re-read still running may bring newer burns: wait for it (and the replay it starts) so the page repaints once */
    var settle = function () { return waitWorld().then(function () { if (!reval || atTip()) return; return reval.then(settle, settle); }); };
    settle().then(function () { if (current()) { try { world(); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.world', e); } } else if (!atTip()) { try { world(); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.world', e); } } S.provisional = false; updBar(false);
      /* hooks are registered by the page scripts the boot callback loads: give them until the window load event */
      var fire = function () { setTimeout(repaint, 50); }; if (document.readyState === 'complete') fire(); else window.addEventListener('load', fire, { once: true }); }); }
  /* nav-cache-1102: Chrome may PRERENDER a page the pointer rests on (js/nav-fast.js), so the click shows it at once. While prerendered
   * (document.prerendering) a page only draws what is saved here: the 60 s session copy / saved copy / api/boot.json plus the saved world from
   * IndexedDB. Nothing heavy or outside starts until the page is really opened ('prerenderingchange'): no replay worker, no chain re-read, no
   * reload, no tip check. A provisional world is held (wkBusy) so a poller never replays on the main thread meanwhile. A page with nothing saved
   * waits and boots normally once opened. Burns wait for the fresh read exactly as before (S.verified / updating()). */
  function pre() { try { return !!document.prerendering; } catch (e) { return false; } }
  function whenOpen(fn) { if (!pre()) return fn(); document.addEventListener('prerenderingchange', function () { fn(); }, { once: true }); }
  var held = false;
  function bootShow(st, then, after) { function done() { if (booted) return false; booted = true; if (st) st.remove(); then(); return true; }
    fromIdb(true).then(function () {
      if (pre() && (cache || (S.provisional && lastW))) { if (!cache) { held = true; wkBusy++; } var did = done();
        return whenOpen(function () { (cache ? Promise.resolve() : fromIdb()).then(function () { if (cache || S.provisional) worldOrShow(st, then); if (held) { held = false; wkBusy--; } if (did && after) after(); }); }); }
      whenOpen(function () { Promise.resolve(worldOrShow(st, then)).then(function () { if (done() && after) after(); }); }); }); }
  function bootStale(st, then) { bootShow(st, then, function () { setTimeout(function () { revalidate(0); }, 50); }); }
  /* nav-cache-1102: a saved copy from a full chain read in this build under 5 min old is shown without waiting for api/boot.json (still a
   * stale copy: S.verified stays false, so burns wait for the re-read). api/boot.json is still read in the background for the feed tip. */
  var LAST_NOW = 5 * 60e3;
  function bootFromView(view, then) {
    lastW = view; lastOps = JSON.stringify(S.ops || []);
    cache = null; cacheSig = null;
    S.view = true; S.provisional = true; S.verified = false;
    if (view && view.tip) S.tip = view.tip;
    wkBusy++;
    var st = document.getElementById('v2boot');
    if (st) st.textContent = '';
    if (window.V2Split && V2Split.install) V2Split.install(view);
    then();
    readViewBalance({ force: true });
    setTimeout(function () { try { window.dispatchEvent(new Event('xcpets-world-fresh')); } catch (e) {} }, 400);
  }
  /* The published view paints pets without the burn-list load, which is where the balance read used to run.
   * A failed read used to be swallowed, so the number stayed 0 and Continue could treat that 0 as empty.
   * Retry twice, and again from refresh / wallet connect. Display only: replay inputs are untouched. */
  var BAL_GAP = 30000, balTryAt = 0, balFlight = null, BAL_BACKOFF = [400, 900];
  function meNow() {
    if (ME) return ME;
    try {
      var w = window.V2Wallet && V2Wallet.current && V2Wallet.current();
      if (w) return w;
      return localStorage.getItem('xcpets-v2-me') || '';
    } catch (e) { return ''; }
  }
  function adoptMe(addr) {
    if (!addr || ME) return ME || addr || '';
    ME = addr;
    try { if (window.V2Mock) window.V2Mock.ME = ME; } catch (e) {}
    return ME;
  }
  function paintBal() {
    var el = document.getElementById('bal'); if (!el) return;
    if (!S.balanceAt) { el.textContent = '\u2013'; return; }
    var n = Number(S.balance);
    el.textContent = n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 1 || n === 0 ? 2 : 8 });
  }
  function applyBal(raw, addr) {
    var n = Number(raw) / 1e8; if (!isFinite(n)) return false;
    S.balance = n; S.balanceAt = Date.now(); paintBal();
    try { var c = JSON.parse(sessionStorage.getItem(SKEY) || 'null'); if (c && c.rows && c.me === addr) { c.balance = S.balance; c.balanceAt = S.balanceAt; sessionStorage.setItem(SKEY, JSON.stringify(c)); } } catch (e) {}
    return true;
  }
  function readViewBalance(opts) {
    opts = opts || {};
    var addr = adoptMe(meNow());
    if (!addr || !E || typeof E.Chain !== 'function' || !E.CFG) return Promise.resolve(false);
    if (balFlight) return balFlight;
    var now = Date.now();
    if (!opts.force && balTryAt && now - balTryAt < BAL_GAP) return Promise.resolve(!!S.balanceAt);
    balTryAt = now;
    var chain; try { chain = new E.Chain(); } catch (e) { return Promise.resolve(false); }
    function once(left) {
      return Promise.resolve().then(function () { return chain.balance(addr, E.CFG.asset); }).then(function (b) {
        if (!applyBal(b, addr)) throw new Error('bad balance'); return true;
      }).catch(function () {
        if (left <= 0) return false;
        return new Promise(function (r) { setTimeout(r, BAL_BACKOFF[BAL_BACKOFF.length - left] || 900); }).then(function () { return once(left - 1); });
      });
    }
    var p = once(2).then(function (ok) { if (balFlight === p) balFlight = null; return ok; }, function () { if (balFlight === p) balFlight = null; return false; });
    balFlight = p; return p;
  }
  function onWalletAddr(addr) { if (addr) adoptMe(addr); if (meNow() && !S.balanceAt) readViewBalance({ force: true }); }
  function watchWallet() {
    if (watchWallet.on || !window.addEventListener) return; watchWallet.on = true;
    window.addEventListener('xcpets:connected', function (e) { onWalletAddr(e && e.detail && e.detail.address); });
    window.addEventListener('xcpets:wallet', function (e) { var d = e && e.detail; if (d && d.status === 'on' && d.address) onWalletAddr(d.address); });
  }
  function loadReal(cb) {
    if (S.view && window.V2Split && V2Split.startVerify) return V2Split.startVerify().then(function () { if (cb) cb(); });
    if (loadReal.p) return loadReal.p;
    S.viewVerify = true; S.view = false; S.provisional = false;
    cache = null; cacheSig = null;
    var st = document.getElementById('v2boot');
    if (st) { st.style.display = ''; st.textContent = 'Checking every burn on this device…'; }
    loadReal.p = Promise.resolve().then(function () { return bootChain(function () { if (st) st.textContent = ''; if (cb) cb(); }); });
    return loadReal.p;
  }
  function boot(then) {
    /* Dec 3 2026 (tools/load-guard.js): an engine script never arrived, even on the second try. Booting without it froze the page
     * (rjs/chain.js missing); the page already shows "did not load" with a Reload button, so start nothing. */
    if (window.XCPETS_LOAD_FAILED) { var stF = document.getElementById('v2boot'); if (stF && !document.getElementById('loadMissing')) stF.textContent = ''; return; } /* the load guard's bar (Could not load the game ... Retry) stays */
    if (window.XCPETS_MAINTENANCE) {
      wkBusy++;
      lastW = { pets: [], byId: {}, items: {}, itemList: [], community: { burned: 0 }, log: [], fights: [], tip: 0, pending: true };
      lastOps = JSON.stringify(S.ops || []);
      S.verified = false; S.provisional = true;
      var stM = document.getElementById('v2boot'); if (stM) stM.textContent = '';
      then();
      return;
    }
    if (window.V2Split && V2Split.prepare && !S.viewVerify && !/[?&]split=(0|off)(?:&|$)/.test(location.search)) {
      var st0 = document.getElementById('v2boot');
      if (st0) st0.textContent = 'Reading the published world…';
      return prepareOrWait(then);
    }
    return bootChain(then);
  }
  /* Never rebuild the whole game in a big wallet's tab (Dec 3 2026, G Money, 30,271 pets: Chrome 'Page Unresponsive' on Play every visit).
   * One missed published-world read (a slow summary, a server restart) dropped the page to bootChain: every pet of the game rebuilt in this
   * tab (~240k pets, 40-60 s, 350+ MB), and a wallet that big then froze the page. Now a missed read is asked again twice (3 s, 10 s) for every
   * wallet. A wallet this browser has seen with BIG+ pets then keeps waiting for the server (every 30 s) with a bar and a button that still
   * allows the slow load; smaller wallets fall back as before. Display only: the rules and the check before signing are unchanged. */
  /* bigwait:start (tools/big-wallet-wait-test.js runs this part with stubs) */
  var BIG = 3000, BIG_KEY = 'xcpets-v2-bigwallet';
  function bigMap() { try { var m = JSON.parse(localStorage.getItem(BIG_KEY) || '{}'); return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; } }
  function isBig(addr) { return !!(addr && bigMap()[addr]); }
  function noteBig(view) {
    try { var me = ME; if (!me || !view) return; var r = view._roster || {}, p = view._pages || {}, n = Math.max((r.alive | 0) + (r.dead | 0), p.n | 0, (p.total | 0) * 24);
      var m = bigMap(), was = !!m[me]; if (n >= BIG) m[me] = n; else if (p.got && !(p.pages > 1) && n < BIG) delete m[me]; else return;
      if (was !== !!m[me] || m[me]) localStorage.setItem(BIG_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function prepareOrWait(then) {
    var tries = 0, done = false, st0 = document.getElementById('v2boot');
    function go() {
      V2Split.prepare(function (view) {
        if (done) return;
        if (view) { done = true; hideWait(); noteBig(view); return bootFromView(view, then); }
        tries++;
        if (tries === 3) noteMissed();
        if (tries <= 2) { if (st0) st0.textContent = 'Still loading your pets, asking again…'; return setTimeout(go, tries === 1 ? 3000 : 10000); }
        if (!isBig(ME)) { done = true; return bootChain(then); }
        showWait(); setTimeout(go, 30000);
      });
    }
    function slow() { if (done) return; done = true; hideWait(); bootChain(then); }
    function why() { try { return (V2Split.why && V2Split.why()) || null; } catch (e) { return null; } }
    /* Dec 21 2026: this bar blamed the server on every failure and told nobody. It now says what this device could not load, and the page
     * reports it (page-error list + phone alert, hatchbot/page-alert.js 'world-wait'). */
    function noteMissed() { var w = why(); try { if (typeof xcErr === 'function') xcErr('world-wait', new Error(w ? w.step + ' ' + w.why + (w.copy ? ', copy: ' + w.copy : '') : 'unknown')); } catch (e) {} }
    function waitText() {
      var w = why(), net = !w || /^(network|timeout|cut)$/.test(w.why);
      return (net ? 'This device can\'t reach the game server right now. If other sites work, a VPN, antivirus, ad blocker or your network may be blocking it. ' : 'Your pets didn\'t load right now. Nothing is lost. ') +
        'Your wallet is big, so this page tries again every 30 seconds instead of rebuilding the whole game here, which can freeze the page. ' + (w ? '(Code: ' + w.step + ' ' + w.why + (w.copy ? ' / copy ' + w.copy : '') + ') ' : '');
    }
    function showWait() {
      if (st0) st0.textContent = 'Waiting for your pets…';
      var b = document.getElementById('v2bigwait'); if (b) { if (b.firstChild) b.firstChild.nodeValue = waitText(); return; }
      b = document.createElement('div'); b.id = 'v2bigwait';
      b.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;max-width:min(92vw,520px);background:#1b1430;color:#fff;border:2px solid #ffc93c;border-radius:12px;padding:10px 14px;font:14px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)';
      b.textContent = waitText();
      var a = document.createElement('button'); a.type = 'button'; a.textContent = 'Load it all here anyway (slow)';
      a.style.cssText = 'margin-left:6px;background:none;border:1px solid #ffc93c;color:#ffc93c;border-radius:8px;padding:3px 8px;cursor:pointer;font:inherit';
      a.onclick = slow; b.appendChild(a); (document.body || document.documentElement).appendChild(b);
    }
    function hideWait() { var b = document.getElementById('v2bigwait'); if (b && b.parentNode) b.parentNode.removeChild(b); }
    go();
  }
  /* bigwait:end */
  function bootChain(then) {
    var B = window.V2BootSync;
    if (B && B.bootFirst && B.enabled() && !B.localOnly() && !B.saveData()) {
      /* The chain check and the rules hash run before the page may paint. On a return visit
       * the saved world is already here, so decode it during that wait. A snapshot that
       * lands in this boot replaces the saved copy, and that in-flight read is dropped. */
      notePhase('boot', 0);
      if (!idbPre) idbPre = idbRaw();
      rulesSig();
      /* Hold the replay slot so a badge/paint timer cannot rebuild every pet while the snapshot is on its way. */
      wkBusy++; var held = true;
      function release() { if (!held) return; held = false; wkBusy--; }
      return B.bootFirst(syncApi(), function () { release(); if (B.justSeeded) idbPre = null; return bootNow(then); });
    }
    return bootNow(then); }
  function bootNow(then) { var st = document.getElementById('v2boot');
    /* A preview sync already landed, with the snapshot stored when the key matched. Do not replace it with the older feed copy. */
    if (S.verified && S.rows && S.rows.length && window.V2BootSync && V2BootSync.enabled()) return bootShow(st, then, function () {
      var f = V2BootSync._recheck; if (f) { V2BootSync._recheck = null; try { f(); } catch (eR) {} }
    });
    if (fromSession()) { readViewBalance({ force: true }); return bootShow(st, then, null); }
    if (/[?&]fresh=1/.test(location.search)) return whenOpen(function () { run(st, then); });
    whenOpen(refTip); var last = readLast(), age = last ? Date.now() - last.at : -1;
    if (last && BUILD && last.build === BUILD && age >= 0 && age <= LAST_NOW && applyStale(last, lastHashes(last))) { fetchStatic(); return bootStale(st, then); }
    idbPre = idbRaw(); rulesSig(); /* the saved world is decoded while api/boot.json loads (rules-key-1103: and the rule scripts hashed) */
    fromBest().then(function (ok) { if (ok) bootStale(st, then); else { idbPre = null; whenOpen(function () { run(st, then); }); } }); }
  /** refresh(cb): re-read the chain (new confirmed burns, e.g. your roll) and call cb() when the tip or burn count changed. */
  /* api-reduction (preview): the 60 s poll reads the tip first (1 call). Same tip as the shown data -> only the mempool is re-read (1 call) and
   * the burns, sales and block reads are skipped; a full re-read happens when the tip moves, or at least every 10 minutes. Never a replay input change:
   * a new block always moves the tip and takes the full path. */
  /* feed-fallback (api-reduction preview, owner approved 2026-10-25): when the :4000 nodes are unreachable the published game feed
   * (api/boot.json, rebuilt each feed run from the same chain data) is the live source. It is re-fetched by the poll (cache-busted, at most
   * once a minute, visible tab only: the poll itself is skipped while hidden) and shown as 'from the game feed, block N'. Burns still wait for
   * a Core node (S.verified stays false), so nothing is signed from feed data. api.xcp.fun is never used for Core reads. */
  function blocked() { try { return !!(E.Chain.coreBlocked && E.Chain.coreBlocked()); } catch (e) { return false; } }
  function behindTxt() { var b = (S.chainTip || 0) - (S.tip || 0); return b > 0 ? ' (' + fmtN(b) + ' block' + (b === 1 ? '' : 's') + ' behind the tip)' : ''; }
  function feedBar() { staleBar('Showing pets from the game feed, block ' + fmtN(S.staleTip || S.tip) + behindTxt() + '. ' + (blocked() ? 'Chain servers can\'t be reached from here' : 'Chain servers are busy') + ', so burns wait.', true); } /* calm-first-screen: shorter, one thin line */
  /* stale-copy-fix: pages without their own poll (index, pet, ranking...) get the newer feed copy via a Refresh bar; play/fight/breed pass render */
  var lastCb = null; function feedCb() { if (lastCb) return lastCb(); staleBar('Newer game data is ready (block ' + fmtN(S.tip) + ').', false); }
  function toFeed() { S.feed = true; feedBar(); }
  var feedAt = 0;
  function feedPoll(cb) { if (Date.now() - feedAt < 60e3) return Promise.resolve(); feedAt = Date.now(); var t0 = S.tip;
    return fetch('api/boot.json?t=' + Math.floor(Date.now() / 60e3), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j && j.tip) S.feedTip = Math.max(S.feedTip || 0, j.tip); if (!j || !(j.tip > t0)) return; try { if (window.V2Sales && window.V2Sales.setBase) window.V2Sales.setBase(j); } catch (e) { if (typeof xcErr === 'function') xcErr('chain.setBase', e); }
      if (applyStale(j, j.hashes)) return fromIdb().then(workerReplay).then(function () { feedBar(); cb(); }); }, function () {}); }
  var lastFull = Date.now();
  if (typeof setInterval === 'function' && typeof document !== 'undefined') setInterval(function () { if (!booted || document.hidden || S.verified || lastCb) return; refTip(); if (S.feed) feedPoll(feedCb); }, 60e3); /* stale-copy-fix: no-poll pages */
  function refresh(cb) {
    if (S.view && !S.viewVerify && window.V2Split && V2Split.recheck) {
      readViewBalance();
      return V2Split.recheck().then(function (ok) { if (ok) { if (V2Split.follow) V2Split.follow(); /* newer blocks: the check worker catches up and merges this wallet's changed pets (playtest, Nov 25 2026) */ if (cb) cb(); return; } return loadReal(cb); });
    }
    if (cb) lastCb = cb; if (!S.verified) refTip(); if (!S.verified && (S.feed || blocked())) { S.feed = true; return Promise.all([feedPoll(cb), revalidate(RETRY_MS.length)]).then(function () { if (S.verified) { S.feed = false; cb(); } }, function () {}); }
    if (!S.verified || !S.tip || Date.now() - lastFull > 600e3) { lastFull = Date.now(); return refreshFull(cb); }
    var chain = new E.Chain(), m0 = (S.mempool || []).map(function (x) { return x.tx_hash; }).join();
    return chain.tip().then(function (t) { if (t !== S.tip) { lastFull = Date.now(); return refreshFull(cb); }
      return readMempool(chain).then(function (mp) { takeMempool(mp); if (S.mempool.map(function (x) { return x.tx_hash; }).join() !== m0) { toSession(); cb(); } }); }, function () {}); }
  function refreshFull(cb) { var n = S.rows.length, t = S.tip, sig = function () { return (S.mempool || []).map(function (x) { return x.tx_hash; }).join(); }, m = sig(); return load(true).then(fromIdb).then(workerReplay).then(function () { if (S.rows.length !== n || S.tip !== t || sig() !== m) cb(); }, function () {}); }
  var viewPaint = 0;
  /* one merge step (js/v2-merge.js): every view world keeps the pets the page already had (a pet never leaves the real world), except the
   * wallet's own living pets, which come only from its owner pages. Display only. */
  /* gear index for view worlds (Nov 27 2026, Rare Room froze 5-6 s). A view world is built from owner pages, not by replay, so it has no rules
   * gear index (w.__ix) and every V2Rules.wornOf / ownedCounts scanned all of w.items: one Rare Room paint made ~10k scans. Pages add and move
   * gear on view worlds with plain writes (hangGear, V2Merge.carry, applyLocalEquip), so a lasting index would go stale. This one is rebuilt
   * from w.items on first use and thrown away when the current task ends (or by w.__ixDrop after a write), so it always matches a scan:
   * same pets, same order (w.items key order), same counts. Display only: the rules never build view worlds. */
  function viewIx(w) { if (!w || typeof w !== 'object' || Object.getOwnPropertyDescriptor(w, '__ix')) return; var X = null, drop = function () { X = null; };
    Object.defineProperty(w, '__ixDrop', { value: drop, configurable: true, enumerable: false, writable: true });
    Object.defineProperty(w, '__ix', { configurable: true, enumerable: false, get: function () { if (X) return X; var on = new Map(), own = new Map(), seq = new Map(), n = 0, it = w.items || {}, ks = Object.keys(it), i, g, a, m;
      for (i = 0; i < ks.length; i++) { g = it[ks[i]]; if (!g || typeof g !== 'object') continue; seq.set(g, n++); a = on.get(g.on); if (!a) { a = []; on.set(g.on, a); } a.push(g); m = own.get(g.owner); if (!m) { m = {}; own.set(g.owner, m); } m[g.item] = (m[g.item] || 0) + 1; }
      X = { on: on, own: own, seq: seq, n: n, view: 1 }; (typeof queueMicrotask === 'function' ? queueMicrotask : function (f) { Promise.resolve().then(f); })(drop); return X; } }); }
  function setViewWorld(w) { if (!S.view || !w) return; if (window.V2Merge && lastW && lastW !== w) { try { V2Merge.carry(lastW, w, ME); } catch (eM) {} } try { if (window.V2ViewLog) V2ViewLog.attach(w); } catch (eL) {} /* G Money Dec 1 2026: the burn lines ride on every new world, so js/v2-view-log.js no longer redraws the page per owner-page batch */ viewIx(w); lastW = w; lastOps = JSON.stringify(S.ops || []); clearTimeout(viewPaint); viewPaint = setTimeout(repaint, 200); }
  watchWallet();
  /* ready(): the page's world is up (Nov 25 2026). The tickers (Fire Sale banner, halving ribbon, saved spins, data lag) waited for 'no #v2boot
   * and some burn rows', but a fast (published-world) load keeps an empty #v2boot and has no rows, so on fast pages they never ran: no Fire Sale
   * banner during a live sale. Booted = the boot note is empty (or gone) and the page has a tip. Never starts a replay. */
  function ready() { var b = document.getElementById('v2boot'); if (b && String(b.textContent || '').trim()) return false; return (S.rows || []).length > 0 || (S.tip | 0) > 0; }
  window.V2Mock = { KEY: KEY, ready: ready, ME: ME, myPending: myPending, myPendingTags: function (me) { return myPending(me).map(function (e) { return e.tag; }); } /* money-path #4 (Dec 3 2026): the tags of the one pending list, on EVERY page (V2UI.myPendingTags exists only where js/v2.js loads) */, readMempool: readMempool, takeMempool: takeMempool, NPCS: [], prod: true, state: function () { return S; }, save: save, burn: burn, adv: function () {}, world: world, priceTip: priceTip, priceable: priceable, peek: peek, whenFresh: whenFresh, updating: updating, onFresh: onFresh, seed: function () {}, boot: boot, loadReal: loadReal, refresh: refresh, readBalance: function (opts) { return readViewBalance(opts || { force: true }); }, rulesSig: rulesSig, setViewWorld: setViewWorld, pickCopy: pickCopy, inSigOf: inSigOf, finalHashes: finalHashes, shallowDrop: shallowDrop, reorgAt: reorgAt, mergeRows: mergeRows, behind: function () { var b = (S.chainTip || 0) - (S.tip || 0); return b > 0 ? b : 0; } };
})();
