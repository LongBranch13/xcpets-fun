/* Own-pets worker (Dec 1 2026, Jake: big wallets are "a constant issue"; G Money ~35,000 living pets after 18 Shock Boxes).
 * A big wallet's pets used to be built on the page's own thread: download each 2,000-id pet shard, then build every pet (its look
 * from the block hash, owner names) a page batch at a time. At phone speed that was ~7.5 s of the page frozen for G Money, in pieces.
 * This worker does that work off the page: it gets the wallet's remaining living pet ids (page 0's id order), reads each shard
 * from this device's saved copy (IndexedDB 'xcpets-mine', the same entries js/v2-split.js keeps) or downloads it, builds the pets
 * with the same code the page uses (js/v2-art.js openPet, js/pet-core.js), saves new shard records to the device copy, and posts
 * the finished pets back in small pieces. js/v2-split.js (ownWork) appends them to the wallet's list and repaints rarely.
 * Display only: burns are still checked against the full world before signing. Nothing is signed here. */
'use strict';
importScripts('v2-art.js?v=0000000000');
(function () {
  var mem = {}, st = { getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  self.window = self; self.localStorage = st; self.sessionStorage = st;
  self.document = { getElementById: function () { return null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; },
    createElement: function () { return { getContext: function () { return null; }, style: {} }; }, addEventListener: function () {}, body: null, documentElement: { style: {} }, readyState: 'complete', scripts: [] };
  if (!self.addEventListener) self.addEventListener = function () {};
})();
var NEED = ['js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
var job = null, stopped = false;
function getJson(url, ms) {
  var ctl = typeof AbortController === 'function' ? new AbortController() : null;
  var t = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, ms || 30000) : null;
  /* stalled body (Dec 7 2026, soak robot): the limit used to end when the headers arrived, so a reply whose body stopped mid-way never ended; the body now has its own limit */
  return fetch(url, { cache: 'default', signal: ctl ? ctl.signal : undefined }).then(function (r) {
    if (t) clearTimeout(t);
    if (!r.ok) throw new Error('shard ' + r.status);
    t = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, Math.max(ms || 30000, 30000)) : null;
    return r.json().then(function (v) { if (t) clearTimeout(t); return v; }, function (e) { if (t) clearTimeout(t); throw e; });
  }, function (e) { if (t) clearTimeout(t); throw e; });
}
/* ---- the device copy: same database, keys and record shape as js/v2-split.js keepGet / keepPut / keepFlush ---- */
var db = null;
function keepOpen() {
  if (db) return db;
  db = new Promise(function (res) {
    var r;
    try { r = indexedDB.open('xcpets-mine', 1); } catch (e) { res(null); return; }
    r.onupgradeneeded = function () { try { r.result.createObjectStore('s'); } catch (e) {} };
    r.onsuccess = function () { res(r.result); };
    r.onerror = r.onblocked = function () { res(null); };
  });
  return db;
}
function keepKey(nm) { return job.keep.me + '|' + job.keep.rsig + '|' + nm; }
function keepGet(nm, sig) {
  if (!sig || !job.keep.on || typeof indexedDB === 'undefined') return Promise.resolve(null);
  return keepOpen().then(function (d) {
    if (!d) return null;
    return new Promise(function (res) {
      try {
        var g = d.transaction('s', 'readonly').objectStore('s').get(keepKey(nm));
        g.onsuccess = function () { var v = g.result; res(v && v.sig === sig && v.pets ? v : null); };
        g.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }, function () { return null; });
}
var writes = Promise.resolve();
function keepPut(nm, sig, pack, ids) {
  if (!sig || !job.keep.on || typeof indexedDB === 'undefined' || !pack || !pack.pets) return;
  var e = { sig: sig, hashes: [], at: {}, pets: {} }, src = pack.pets, hs = pack.hashes || [], i, k, rec, copy, f, hx;
  for (i = 0; i < ids.length; i++) {
    k = String(ids[i]); rec = src[k];
    if (!rec || e.pets[k]) continue;
    copy = {}; for (f in rec) if (Object.prototype.hasOwnProperty.call(rec, f)) copy[f] = rec[f];
    if (rec._h != null && pack.v === 3) { hx = hs[rec._h]; if (e.at[hx] == null) { e.at[hx] = e.hashes.length; e.hashes.push(hx); } copy._h = e.at[hx]; }
    e.pets[k] = copy;
  }
  writes = writes.then(function () {
    return keepGet(nm, sig).then(function (old) {
      if (old) {
        var at = {}, j; for (j = 0; j < old.hashes.length; j++) at[old.hashes[j]] = j;
        for (k in e.pets) if (!old.pets[k]) { var c = e.pets[k]; if (c._h != null) { var h2 = e.hashes[c._h]; if (at[h2] == null) { at[h2] = old.hashes.length; old.hashes.push(h2); } c._h = at[h2]; } old.pets[k] = c; }
        e = { sig: old.sig, hashes: old.hashes, pets: old.pets };
      }
      return keepOpen().then(function (d) {
        if (!d) return;
        return new Promise(function (res) {
          try { var tx = d.transaction('s', 'readwrite'); tx.objectStore('s').put({ v: 1, sig: e.sig, hashes: e.hashes, pets: e.pets, at: Date.now() }, keepKey(nm)); tx.oncomplete = tx.onerror = tx.onabort = function () { res(); }; }
          catch (x) { res(); }
        });
      });
    });
  }).then(null, function () {});
}
/* ---- one shard: saved copy when its digest matches and it holds every id, else the download ---- */
var stat = { device: 0, net: 0 };
function shardFor(nm, ids) {
  var sig = job.shardSig && typeof job.shardSig[nm] === 'string' ? job.shardSig[nm] : '';
  var net = function () {
    stat.net++;
    var url = job.folder + 'view/p/' + nm + '.json';
    return getJson(url, 30000).then(null, function () { return getJson(url, 45000); }).then(function (pack) { if (sig) keepPut(nm, sig, pack, ids); return pack; });
  };
  if (!sig) return net();
  return keepGet(nm, sig).then(function (v) {
    if (!v) return net();
    for (var i = 0; i < ids.length; i++) if (!v.pets[String(ids[i])]) return net();
    stat.device++;
    return { v: 3, hashes: v.hashes, pets: v.pets };
  });
}
function artOpt(hashes) {
  var V = self.V2Rules;
  return { PetCore: self.PetCore, owners: job.owners, hashes: hashes || null, pageOwner: '',
    ftLook: V && V.ftLookOfTier ? function (t) { return V.ftLookOfTier(t); } : null, itemOf: V && V.itemOf ? function (id) { return V.itemOf(id); } : null };
}
function openShard(pack, ids) {
  var map = (pack && pack.pets) || {}, out = [], i, src, p, opt = artOpt(pack && pack.hashes || []), owners = job.owners;
  for (i = 0; i < ids.length; i++) {
    src = map[String(ids[i])];
    if (!src) continue;
    if (pack && pack.v === 3) {
      p = XcpArt.openPet(src, opt);
      if (p && !p.owner && p.o != null && owners && typeof owners[p.o] === 'string') p.owner = owners[p.o];
    } else p = src;
    out.push(p);
  }
  return out;
}
function run(m) {
  job = m; stopped = false;
  var scripts = (m.scripts || []).filter(function (u) { var b = String(u).split('?')[0]; return NEED.some(function (n) { return b.slice(-n.length - 1) === '/' + n; }); });
  if (scripts.length !== NEED.length) throw new Error('scripts');
  importScripts.apply(self, scripts);
  if (!self.PetCore || !self.XcpArt || !XcpArt.openPet) throw new Error('art');
  /* group the ids by shard, in the order the page asked (newest first when the page reads newest first) */
  var need = {}, order = [], i, id, nm;
  for (i = 0; i < m.ids.length; i++) {
    id = m.ids[i] | 0; nm = ('00000' + Math.floor(id / 2000)).slice(-5);
    if (!need[nm]) { need[nm] = []; order.push(nm); }
    need[nm].push(id);
  }
  var SLICE = m.slice || 400, LANES = 4, next = 0, sent = 0, done = 0, missing = [];
  var opened = {}, posted = 0; /* shards are fetched up to 4 at a time but posted in order */
  function post(list) {
    for (var a = 0; a < list.length; a += SLICE) { var part = list.slice(a, a + SLICE); sent += part.length; self.postMessage({ cmd: 'pets', pets: part, sent: sent }); }
  }
  function flush() {
    while (posted < order.length && opened[order[posted]]) { var o = opened[order[posted]]; opened[order[posted]] = 1; if (o !== 1) post(o); posted++; }
  }
  function lane() {
    if (stopped || next >= order.length) return Promise.resolve();
    var k = next++, name = order[k], ids = need[name];
    return shardFor(name, ids).then(function (pack) {
      var list = openShard(pack, ids);
      if (list.length < ids.length) { var have = {}; list.forEach(function (p) { have[p.id] = 1; }); ids.forEach(function (x) { if (!have[x]) missing.push(x); }); }
      opened[name] = list.length ? list : 1; flush(); done++;
    }, function () { ids.forEach(function (x) { missing.push(x); }); opened[name] = 1; flush(); done++; }).then(lane);
  }
  var lanes = []; for (i = 0; i < Math.min(LANES, order.length); i++) lanes.push(lane());
  return Promise.all(lanes).then(function () { flush(); return writes; }).then(function () {
    self.postMessage({ cmd: 'done', sent: sent, missing: missing, stat: stat });
  });
}
self.onmessage = function (ev) {
  var m = ev.data || {};
  if (m.cmd === 'stop') { stopped = true; return; }
  if (m.cmd !== 'start') return;
  try {
    Promise.resolve(run(m)).then(null, function (e) { self.postMessage({ cmd: 'error', error: String(e && e.message || e) }); });
  } catch (e) { self.postMessage({ cmd: 'error', error: String(e && e.message || e) }); }
};
