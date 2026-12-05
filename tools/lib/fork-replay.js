/* Checkpoint for tests that replay the live burn list once per scenario.
 * One full replay of api/boot.json is about a minute and a half. seance-raises and retire-tags
 * used to do that for every scenario and were killed at 600s. This loads the same rules files
 * as tools/lib/load-rules.js, with two optional replay flags added in memory only:
 *   opts._forkSave  after the burn loop, before the end-of-tip sweeps, keep a structured clone
 *   opts._forkUse   skip burns at or below that block and continue from the saved clone
 * The rules file on disk is not modified. A clone drops the non-enumerable gear index (__ix)
 * and the sales cursor (_dexPos, _grand); those are rebuilt with reindex() and copied back,
 * which is the same restore the rules already describe for a structured clone.
 * Callers still compare a forked replay with a full one, so a bad checkpoint fails the test.
 * The checkpoint holds the past as replayed under the gates set when it was saved. A test that then moves a gate which is
 * already mined (at or below the tip) replays the past differently in a full replay than in the fork: compare forked vs full
 * only under the gates the checkpoint was saved with (dip-test went red at block 977,843 when a real dip changed a later breed).
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js'];

function patchRules(name, text) {
  if (name !== 'js/v2-rules.js') return text;
  /* Each anchor must match exactly once. A silent miss (Nov 2026: a pantrySweep line moved the old ev.forEach anchor) left
   * every "forked" replay doing the full replay, and the tests that use this crept back to the 600 s limit. */
  const swap = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error('fork-replay: js/v2-rules.js anchor found ' + n + ' times (want 1): ' + from.split('\n')[0].trim().slice(0, 80)); return src.replace(from, () => to); };
  /* Dec 2 2026 (era checkpoints, first step): the checkpoint is also kept on disk, keyed by everything that shapes it (the rules text as
   * loaded, every ACTIVATE_* gate's current value, the burns, block hashes, tip and dex). The next test process asking for the same
   * checkpoint (_forkSave with no ops and only tip / live / dex) reads it instead of replaying the whole chain again: on CI about 60
   * test files each replayed the same chain under 4 parallel jobs (the tests job took 6,330 s). A hit continues exactly like _forkUse,
   * which every forked test already proves equal to a full replay. XP_FORK_DISK=0 turns it off; XP_FORK_DISK=<dir> moves it. */
  const gates = Array.from(new Set((text.match(/\bvar ACTIVATE_[A-Z0-9_]+|, ACTIVATE_[A-Z0-9_]+ =/g) || []).map(m => m.match(/ACTIVATE_[A-Z0-9_]+/)[0])));
  const gateFn = 'function __forkGates() { return [' + gates.map(g => "typeof " + g + " === 'undefined' ? '-' : " + g).join(', ') + ']; } if (typeof window !== \'undefined\') window.__forkGates = __forkGates; ';
  let next = swap(text, 'function replay(rows, blockHashes, ops, opts) {', 'var FORK=null; ' + gateFn + `function replay(rows, blockHashes, ops, opts) {
    var __dk = null;
    if (opts && opts._forkSave && typeof __forkDisk !== 'undefined' && __forkDisk && (!ops || !ops.length)) {
      __dk = __forkDisk.key(rows, blockHashes, opts, __forkGates());
      var __hit = __dk && __forkDisk.get(__dk);
      if (__hit && __hit.tip === opts.tip) { FORK = __hit; opts = Object.assign({}, opts, { _forkUse: __hit.tip }); delete opts._forkSave; }
      else if (__dk) opts = Object.assign({}, opts, { __forkKey: __dk });
    }`);
  next = swap(next, '    ev.forEach(function (e) {\n',
`    if (opts && opts._forkUse && !(FORK && opts._forkUse === FORK.tip)) throw new Error('fork-replay: _forkUse ' + opts._forkUse + ' with no checkpoint saved at that tip (replay once with _forkSave first): every forked run would silently be a full replay (look-all-off and grind-rip hit 600 s on CI this way, Dec 3 2026)');
    var __resume = !!(opts && opts._forkUse && FORK && opts._forkUse === FORK.tip);
    if (__resume) {
      w = reindex(FORK.w());
      if (FORK.dex != null) Object.defineProperty(w, '_dexPos', { value: FORK.dex, enumerable: false, writable: true, configurable: true });
      if (FORK.grand) Object.defineProperty(w, '_grand', { value: FORK.grand, enumerable: false, writable: true, configurable: true });
      seen = Object.assign({}, FORK.seen); w.tip = tip; ELIG_B = eligAfter(ev, opts._forkUse, 0); /* as a native resume does (issue 493) */
    }
    ev.forEach(function (e) {
      if (__resume && e.b <= opts._forkUse && !e.op) return;
`);
  next = swap(next, '    cemFlush(w, tip, true); if (saleIx) settleSales(w, tip, saleIx, true);',
`    if (opts && opts._forkSave) {
      var __seen = Object.assign({}, seen), __dex = w._dexPos, __grand = w._grand, __v8 = typeof __forkV8 !== 'undefined' ? __forkV8 : null;
      /* With node's v8 module the checkpoint is kept as serialized bytes (a Buffer lives outside the JS heap): holding it as a second
       * live world pushed seance-raises past its 5 GB heap on CI (Nov 25 2026, SIGABRT while cloning). Same V8 serializer as structuredClone. */
      var __snap = __v8 ? __v8.serialize(w) : structuredClone(w);
      FORK = { tip: tip, seen: __seen, dex: __dex, grand: __grand, w: function () { return __v8 ? __v8.deserialize(__snap) : structuredClone(__snap); } };
      if (opts.__forkKey && __v8 && typeof __forkDisk !== 'undefined' && __forkDisk) __forkDisk.put(opts.__forkKey, { tip: tip, seen: __seen, dex: __dex, grand: __grand, snap: __snap });
    }
    cemFlush(w, tip, true); if (saleIx) settleSales(w, tip, saleIx, true);`);
  return next;
}

/* the on-disk checkpoint store (see patchRules) */
function diskStore(rulesText) {
  if (process.env.XP_FORK_DISK === '0') return null;
  const crypto = require('crypto'), os = require('os'), v8 = require('v8');
  const dir = process.env.XP_FORK_DISK || path.join(os.tmpdir(), 'xcp-fork-cache');
  const base = crypto.createHash('sha256').update(rulesText).update('\0').update(SCRIPTS.filter(f => f !== '@LIVE' && f !== 'js/v2-rules.js').map(f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } }).join('\0')).digest('hex');
  const KEYS = ['tip', 'live', 'dex', '_forkSave'];
  const WAIT_MS = (+process.env.XP_FORK_WAIT_S || 300) * 1000, held = new Set(), stats = { hits: 0, builds: 0, waits: 0 };
  const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const release = lf => { if (held.delete(lf)) try { fs.unlinkSync(lf); } catch (e) { } };
  process.on('exit', () => { [...held].forEach(release); });
  return {
    stats,
    key(rows, hashes, opts, gates) {
      if (!Object.keys(opts).every(k => KEYS.indexOf(k) >= 0 || opts[k] === undefined)) return null;
      const h = crypto.createHash('sha256').update(base).update(JSON.stringify(gates)).update(String(opts.tip) + '|' + (opts.live ? 1 : 0) + '|')
        .update(JSON.stringify(opts.dex == null ? null : opts.dex)).update(JSON.stringify(rows));
      const hk = Object.keys(hashes || {}).sort(); h.update(JSON.stringify(hk.map(k => [k, hashes[k]])));
      return h.digest('hex').slice(0, 40);
    },
    /* Dec 3 2026: one builder per checkpoint. tools/run-tests runs 4 test files at once and they used to start together, all miss,
     * and all replay the same chain side by side. Now the first one takes <key>.lock and builds; the others wait for its .v8 (sleeping,
     * so the builder gets the CPU) and read it. A builder that dies (timeout, crash) is seen by its pid, and the next one builds. */
    get(k) {
      const read = () => { try { const o = v8.deserialize(fs.readFileSync(path.join(dir, k + '.v8'))); if (!o || !o.snap) return null;
        return { tip: o.tip, seen: o.seen, dex: o.dex, grand: o.grand, w: () => v8.deserialize(o.snap) }; } catch (e) { return null; } };
      let got = read(); if (got) { stats.hits++; return got; }
      const lf = path.join(dir, k + '.lock'), until = Date.now() + WAIT_MS;
      while (Date.now() < until) {
        try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(lf, String(process.pid), { flag: 'wx' }); held.add(lf); if ((got = read())) { release(lf); stats.hits++; return got; } stats.builds++; return null; }
        catch (e) { if (e.code !== 'EEXIST') return null; }
        let pid = 0; try { pid = +fs.readFileSync(lf, 'utf8'); } catch (e) { continue; }
        if (!pid || !alive(pid)) { try { fs.unlinkSync(lf); } catch (e) { } continue; }
        stats.waits++; sleep(1000); if ((got = read())) { stats.hits++; return got; }
      }
      stats.builds++; return null;
    },
    put(k, o) {
      try {
        fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, k + '.v8'), t = f + '.' + process.pid + '.tmp';
        fs.writeFileSync(t, v8.serialize(o)); fs.renameSync(t, f);
        /* keep the 6 newest checkpoints (each is a few hundred MB) */
        const all = fs.readdirSync(dir).filter(x => x.endsWith('.v8')).map(x => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.t - a.t);
        all.slice(6).forEach(a => { try { fs.unlinkSync(path.join(dir, a.x)); } catch (e) { } });
      } catch (e) { }
      release(path.join(dir, k + '.lock'));
    }
  };
}

function load(o) {
  const edit = (o && o.edit) || (t => t); /* optional text edit of js/v2-rules.js (a test that moves a gate with no setter), applied before the fork patch */
  const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, structuredClone, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.__forkV8 = require('v8');
  const rulesText = patchRules('js/v2-rules.js', edit(fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8')));
  win.__forkDisk = (o && o.disk === false) ? null : diskStore(rulesText);
  const c = vm.createContext(win);
  for (const f of SCRIPTS) {
    if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore}', c); continue; }
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    vm.runInContext(patchRules(f, f === 'js/v2-rules.js' ? edit(fs.readFileSync(p, 'utf8')) : fs.readFileSync(p, 'utf8')), c, { filename: f });
  }
  require('./native-sha').install(c); /* same digests, faster hashing */
  return c;
}

module.exports = { load, patchRules, diskStore };
