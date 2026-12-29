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
 *
 * ERA CHECKPOINTS (Dec 20 2026: mythic-headstart-full, move-order-fix-full, new-life, dip-full and special-baby hit the 600 s CI limit, and
 * ~30 more tests sat at 400-590 s). One replay of the live chain took ~3 min alone at 980,939 and most of it is the last few thousand blocks
 * (the world grows), so it keeps getting slower. Most slow tests switch one mined rule off (gate null) or move it, which gave them their own
 * key and a whole replay of their own. Two things fix that for every test at once:
 *   - a gate above the checkpoint's block changes nothing before it, so the key reads such a gate as off ('-'): a test that moves a gate that
 *     is still ahead of the tip shares the run's default checkpoint;
 *   - any replay that runs from the first burn (a builder) also saves the world at each ERA_STEP block (era-<key>.v8, keyed by the burns,
 *     hashes and gates at or below that block), and a replay whose gates differ from the rules file's own from block E on starts from the
 *     newest era below E and replays only the blocks after it (_forkUse from that era). Only the burns after the era are replayed again.
 *   A replay with _forkFull: true never starts from a checkpoint but still saves eras for the others: only tools/fork-era-test.js uses it.
 *   A test's own "forked = full" proof uses _forkEra: true instead (the same burns replayed from the newest era below the tip checkpoint, so
 *   from a different point, never from the tip checkpoint itself). A whole replay from the first burn took 500+ s on a busy CI machine on
 *   Dec 20 2026 (dip-full timed out at 600 s with only that and the shared checkpoint), so no test can afford one each; fork-era-test proves
 *   once that an era start equals a replay from the first burn.
 *   tools/fork-era-test.js proves an era start equals a full replay with gates moved above the era.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
/* era blocks: every ERA_STEP from ERA_FIRST. At 980,939 a replay spent 27 of its 181 s before 976,500 and 89 s in the last 2,000 blocks;
 * each era is ~150-450 MB on disk and ~3-5 s to save (tune with XP_FORK_ERA_STEP / XP_FORK_ERA_FROM) */
/* the era ~2,500 blocks below the tip, saved under the rules file's own gates, is where tools/resume-equiv-*-test.js split the chain (about half of a
 * replay's time comes after it). It is never pruned (<key>.keep): other tests' eras used to push it out, and those tests then replayed the
 * whole chain again and hit 600 s (Dec 29 2026). */
const SPLIT_BACK = 2500;
const ERA_STEP = 500, ERA_FIRST = 976000, ERA_DISK_MIN = 4 * 1024 * 1024 * 1024;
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
  const gateFn = 'function __forkGates() { return [' + gates.map(g => "typeof " + g + " === 'undefined' ? '-' : " + g).join(', ') + ']; } if (typeof window !== \'undefined\') window.__forkGates = __forkGates; ' +
    /* tests only (tools/fork-era-test.js): set gate number i of __forkGates() directly */
    'function __forkSetGate(i, v) { switch (i) { ' + gates.map((g, i) => 'case ' + i + ': ' + g + ' = v; break; ').join('') + '} } if (typeof window !== \'undefined\') window.__forkSetGate = __forkSetGate; ';
  let next = swap(text, 'function replay(rows, blockHashes, ops, opts) {', 'var FORK=null; ' + gateFn + `function replay(rows, blockHashes, ops, opts) {
    var __dk = null, __D = typeof __forkDisk !== 'undefined' ? __forkDisk : null;
    if (opts && __D && (!ops || !ops.length) && opts.tip != null && !opts._forkUse && !opts._resume) {
      var __G = __forkGates();
      if (opts._forkSave) {
        __dk = __D.key(rows, blockHashes, opts, __G);
        var __hit = __dk && __D.get(__dk);
        if (__hit && __hit.tip === opts.tip) { FORK = __hit; opts = Object.assign({}, opts, { _forkUse: __hit.tip }); delete opts._forkSave; }
        else if (__dk) opts = Object.assign({}, opts, { __forkKey: __dk });
      }
      if (!opts._forkUse && __D.eraOk(opts)) { /* ERA CHECKPOINTS: start from the newest era below the first block this replay's gates change, save the eras it passes */
        var __def = typeof __forkDefault !== 'undefined' && __forkDefault ? __forkDefault : __G, __E = Math.min(__D.firstDiff(__G, __def, opts.tip), opts._forkEraBelow || Infinity); /* _forkEraBelow: N = start from an era below N (a test that checks the replay itself over the last blocks) */
        var __era = null, __plan = [];
        for (var __k = 0; __k < 4; __k++) { /* another test already replaying the same past (its era locks): wait for its eras instead of replaying it twice */
          __era = opts._forkFull ? null : __D.eraFind(rows, blockHashes, opts, __G, __E);
          __plan = __D.eraPlan(rows, blockHashes, opts, __G, __era ? __era.tip : -1, Math.min(__E - 1, opts.tip - 1));
          if (!__plan.busy || opts._forkFull) break; __D.eraDrop(__plan); }
        if (__D.firstDiff(__G, __def, opts.tip) === Infinity) __D.markSplit(__plan, opts.tip);
        opts = Object.assign({}, opts, { __eraState: __era, __forkEras: __plan });
      }
    }`);
  next = swap(next, '    ev.forEach(function (e) {\n',
`    if (opts && opts._forkUse && !(FORK && opts._forkUse === FORK.tip)) throw new Error('fork-replay: _forkUse ' + opts._forkUse + ' with no checkpoint saved at that tip (replay once with _forkSave first): every forked run would silently be a full replay (look-all-off and grind-rip hit 600 s on CI this way, Dec 3 2026)');
    var __R = opts && opts.__eraState ? opts.__eraState : (opts && opts._forkUse && FORK && opts._forkUse === FORK.tip ? FORK : null), __resume = !!__R, __from = __R ? __R.tip : null; if (typeof window !== 'undefined') window.__forkLastFrom = __from; /* tools/lib/replay-budget.js: where this replay started */
    var __eras = opts && opts.__forkEras && opts.__forkEras.length ? opts.__forkEras.slice() : null;
    if (__resume) {
      w = reindex(__R.w());
      if (__R.dex != null) Object.defineProperty(w, '_dexPos', { value: __R.dex, enumerable: false, writable: true, configurable: true });
      if (__R.grand) Object.defineProperty(w, '_grand', { value: __R.grand, enumerable: false, writable: true, configurable: true });
      seen = Object.assign({}, __R.seen); w.tip = tip; ELIG_B = eligAfter(ev, __from, 0); /* as a native resume does (issue 493) */
    }
    ev.forEach(function (e) {
      if (__eras && e.b > __eras[0].at) { var __cap = []; while (__eras.length && e.b > __eras[0].at) __cap.push(__eras.shift()); if (!__eras.length) __eras = null;
        /* the world after every burn at or below the era block, before anything of the next block: the same point a resume continues from */
        __forkDisk.eraPut(__cap, { seen: Object.assign({}, seen), dex: w._dexPos, grand: w._grand, snap: __forkV8.serialize(w) }); }
      if (__resume && e.b <= __from && !e.op) return;
`);
  next = swap(next, '    cemFlush(w, tip, true); if (saleIx) settleSales(w, tip, saleIx, true);',
`    if (__eras) { __forkDisk.eraDrop(__eras); __eras = null; } /* era blocks no later burn passed: let anyone waiting on them go */
    if (opts && opts._forkSave) {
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
  const KEYS = ['tip', 'live', 'dex', '_forkSave'], ERA_KEYS = KEYS.concat(['_forkFull', '_forkEra', '_forkEraBelow', '__forkKey']);
  const STEP = +process.env.XP_FORK_ERA_STEP || ERA_STEP, ERA_FROM = +process.env.XP_FORK_ERA_FROM || ERA_FIRST;
  const WAIT_MS = (+process.env.XP_FORK_WAIT_S || 600) * 1000 /* Dec 25 2026: 300 s ran out before a CI builder's replay (now 300-470 s) was done, so every waiter replayed the chain itself and hit the limit; a dead builder's lock still ends the wait at once */, held = new Set(), stats = { hits: 0, builds: 0, waits: 0, waitMs: 0, eraHits: 0, eraSaves: 0, eraFrom: null };
  const sleep0 = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  /* time spent waiting for another test's checkpoint is that test's work, not this one's: tools/run-tests reads it from this file and leaves it
   * out of the 600 s limit (Dec 20 2026: a test that waited ~4 min for the builder then replayed its own part was killed at 600 s) */
  const WAITF = process.env.XCPETS_TEST_TMP ? path.join(process.env.XCPETS_TEST_TMP, '.fork-wait-ms') : null;
  const sleep = ms => { const t = Date.now(); sleep0(ms); stats.waitMs += Date.now() - t; if (WAITF) try { fs.writeFileSync(WAITF, String(stats.waitMs)); } catch (e) { } };
  const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const release = lf => { if (held.delete(lf)) try { fs.unlinkSync(lf); } catch (e) { } };
  process.on('exit', () => { [...held].forEach(release); });
  /* a gate above block `at` changes nothing at or below it: read as '-' so moving it keeps the key. A null gate is off only where every
   * comparison of it checks for null first (`b >= null` is true: WAGMI_DAYS_FIX switched off with null acted from the first burn, which
   * tools/fork-era-test.js caught); such a gate stays 'null' in the key and moving it to null starts from the first burn. */
  const GN = Array.from(new Set((rulesText.match(/\bvar ACTIVATE_[A-Z0-9_]+|, ACTIVATE_[A-Z0-9_]+ =/g) || []).map(m => m.match(/ACTIVATE_[A-Z0-9_]+/)[0])));
  const nullSafe = GN.map(g => { const re = new RegExp('[<>]=?\\s*' + g + '\\b|\\b' + g + '\\s*[<>]', 'g'), guard = new RegExp(g + '\\s*(!=|!==|==|===)\\s*null|Number\\.isFinite\\(' + g + '\\)'); let m;
    while ((m = re.exec(rulesText))) if (!guard.test(rulesText.slice(Math.max(0, m.index - 200), m.index))) return false; return true; });
  /* Dec 20 2026 (PR 718's CI: eternal-war-test read a checkpoint built with the war gate set ahead while its own was null, and failed): some rules
   * act whenever a gate is SET, before its block: `if (ACTIVATE_WAR_BLOCK != null) warSweep(...)`, warBred records War-borns, raisersOn() is
   * `G != null`. Such a gate is 'impure': its exact value stays in the key (null and every block apart), and changing it starts from the
   * first burn. A gate is pure when every use outside its declaration, setter, getter, export key and refusal messages compares it with a
   * block (b >= G, G <= b, G + N > b), alone or right after a null check. Anything else (a gate in a world record, day(G), Math.max(G, ...)) is
   * impure, which costs only sharing, never a wrong world. */
  const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"\\])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
  const codeText = strip(rulesText).replace(/function __forkGates\(\)[^\n]*?function replay\(/, 'function replay('); /* our own gate list and setter (patchRules) */
  const pure = GN.map(g => { const re = new RegExp('\\b' + g + '\\b', 'g'), T = codeText; let m;
    const cmp = new RegExp('(>=|<=|[<>])\\s*(Number\\()?' + g + '\\b|\\b' + g + '\\s*(\\+\\s*[A-Za-z0-9_]+\\s*)?(>=|<=|[<>])(?!=)');
    while ((m = re.exec(T))) { const pre = T.slice(Math.max(0, m.index - 160), m.index), post = T.slice(m.index + g.length, m.index + g.length + 160), near = post.slice(0, 140);
      if (/^\s*=[^=]/.test(post) || /^\s*:[^:]/.test(post)) continue; /* declaration, setter, export key */
      if (/function \(\) \{ return\s*$/.test(pre) && /^\s*;\s*\}/.test(post)) continue; /* getter */
      if (new RegExp('(' + g + '|\\bgate)\\s*:\\s*$').test(pre)) continue; /* export NAME: NAME, an info answer's gate: NAME */
      if (/(>=|<=|>|<)\s*(Number\()?$/.test(pre)) { if (/^\s*-/.test(post)) return false; continue; } /* b >= G (G - N would act before G) */
      if (/^\s*(\+\s*[A-Za-z0-9_]+\s*)?(>=|<=|>|<)(?!=)/.test(post)) continue; /* G <= b, G + N > b */
      if (/^\s*(!=|!==|==|===)\s*null/.test(post) && (cmp.test(near) || /^\s*(!=|!==|==|===)\s*null\s*\?\s*'/.test(post))) continue; /* null check, then a comparison or a message */
      if (/Number\.isFinite\($/.test(pre) && cmp.test(near)) continue;
      /* inside a function that returns first unless the rule is on (if (!xOn(b) ...) return / b < G ... return), or right after xOn(b) && / ? */
      { const f0 = T.lastIndexOf('function ', m.index), body = f0 >= 0 && m.index - f0 < 1500 ? T.slice(f0, m.index) : '', pf = body.indexOf('{') >= 0 ? body.slice(body.indexOf('{')) : '';
        if (/^\{\s*(var [^;]*;\s*)?if \([^;{]*(!\w+On\([^)]*\)|\bb\s*<\s*[A-Za-z_]\w*)[^;{]*\)\s*return\b/.test(pf)) continue; }
      if (/\b\w+On\([^()]*\)\s*(&&|\?)[^;{}]*$/.test(pre) || /\bon\s*\?[^;{}]*$/.test(pre)) continue;
      { const v = /\bvar (\w+) = $/.exec(pre); /* var G = GATE; if (G == null || ... b < G) return / if (!xOn(b) ...) return */
        if (v && (new RegExp('^\\s*[;,][^;]*;?\\s*if \\((' + v[1] + ' == null|!\\w+On\\([^)]*\\))[^;{]*\\bb\\s*<\\s*' + v[1] + '\\b[^;{]*\\)\\s*return\\b').test(post) ||
          /^\s*[;,][^;]*;?\s*if \(!\w+On\([^)]*\)[^;{]*\)\s*return\b/.test(post))) continue; }
      if (/'\s*\+\s*\(?\s*$/.test(pre) || (/:\s*$/.test(pre) && /null\s*\?\s*'[^']*'\s*:\s*$/.test(pre)) || /^\s*\.toLocaleString/.test(post)) continue; /* in a refusal message */
      return false; }
    return true; });
  const norm1 = (v, i, at) => v === undefined || v === '-' || v === Infinity ? '-' : v === null ? (nullSafe[i] && pure[i] ? '-' : 'null') : typeof v !== 'number' ? JSON.stringify(v) : v > at && pure[i] ? '-' : v;
  const norm = (gates, at) => gates == null ? null : gates.map((v, i) => norm1(v, i, at));
  /* rows in the order the rules read them (readBurns sorts by block, then tx_index): sorted and unsorted copies of the same burns share a key */
  const canonRows = rows => (rows || []).every(r => r && r.tx_index != null) ? rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index) : rows || [];
  const hashKeys = (h, hashes, upTo) => { const hk = Object.keys(hashes || {}).filter(k => upTo == null || +k <= upTo).sort(); h.update(JSON.stringify(hk.map(k => [k, hashes[k]]))); };
  const readF = f => { try { const o = v8.deserialize(fs.readFileSync(f)); if (!o || !o.snap) return null;
    return { tip: o.tip, seen: o.seen, dex: o.dex, grand: o.grand, w: () => v8.deserialize(o.snap) }; } catch (e) { return null; } };
  const lockOf = lf => { let pid = 0; try { pid = +fs.readFileSync(lf, 'utf8'); } catch (e) { return 0; } if (!pid || !alive(pid)) { try { fs.unlinkSync(lf); } catch (e) { } return 0; } return pid; };
  const take = lf => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(lf, String(process.pid), { flag: 'wx' }); held.add(lf); return true; } catch (e) { return false; } };
  const S = {
    stats,
    key(rows, hashes, opts, gates) {
      if (!Object.keys(opts).every(k => KEYS.indexOf(k) >= 0 || opts[k] === undefined)) return null;
      const h = crypto.createHash('sha256').update(base).update(JSON.stringify(norm(gates, opts.tip))).update(String(opts.tip) + '|' + (opts.live ? 1 : 0) + '|')
        .update(JSON.stringify(opts.dex == null ? null : opts.dex)).update(JSON.stringify(canonRows(rows)));
      hashKeys(h, hashes);
      return h.digest('hex').slice(0, 40);
    },
    /* the world after every burn at or below block `at`: only those burns, those block hashes and the gates at or below `at` shape it */
    eraKey(rows, hashes, opts, gates, at) {
      const h = crypto.createHash('sha256').update(base).update('era|' + at + '|').update(JSON.stringify(norm(gates, at))).update((opts.live ? 1 : 0) + '|')
        .update(JSON.stringify(opts.dex == null ? null : opts.dex)).update(JSON.stringify(canonRows((rows || []).filter(r => r && r.block_index <= at))));
      hashKeys(h, hashes, at);
      return 'era-' + h.digest('hex').slice(0, 36);
    },
    eraOk(opts) { return Object.keys(opts).every(k => ERA_KEYS.indexOf(k) >= 0 || opts[k] === undefined); },
    /* firstDiff(gates, defaults, tip): the first block at which this replay's gates act differently from the rules file's own (Infinity: none) */
    firstDiff(G, D, tip) { const a = norm(G, tip), b = norm(D, tip); let E = Infinity;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) [a[i], b[i]].forEach(v => { if (v === '-') return; E = Math.min(E, typeof v === 'number' && pure[i] ? v : -Infinity); }); /* an impure gate may act before its block: from the first burn */
      return E; },
    nullSafe, pure, gateNames: GN,
    grid(below) { const out = []; for (let x = Math.floor((below - ERA_FROM) / STEP) * STEP + ERA_FROM; x >= ERA_FROM; x -= STEP) if (x <= below) out.push(x); return out; }, /* newest first */
    /* eraFind: the newest era below E that is saved, or that a live test is building right now (wait for it); null = start from the first burn */
    eraFind(rows, hashes, opts, gates, E) {
      for (const at of S.grid(Math.min(E - 1, opts.tip - 1))) {
        const k = S.eraKey(rows, hashes, opts, gates, at), f = path.join(dir, k + '.v8'), lf = path.join(dir, k + '.lock');
        let got = readF(f); const until = Date.now() + WAIT_MS;
        while (!got && lockOf(lf) && Date.now() < until) { stats.waits++; sleep(1000); got = readF(f); }
        if (got) { stats.eraHits++; stats.eraFrom = at; got.tip = at; return got; }
      }
      return null;
    },
    /* eraPlan: the era blocks this replay passes that nobody has saved or is building: take their locks (others wait for them) */
    eraPlan(rows, hashes, opts, gates, from, upTo) {
      const out = [];
      try { fs.mkdirSync(dir, { recursive: true }); const f = fs.statfsSync(dir); if (f.bavail * f.bsize < ERA_DISK_MIN) return out; } catch (e) { } /* a full disk fails other tests: no new eras under ~4 GB free */
      for (const at of S.grid(upTo).reverse()) { if (at <= from) continue;
        const k = S.eraKey(rows, hashes, opts, gates, at), f = path.join(dir, k + '.v8'), lf = path.join(dir, k + '.lock');
        if (fs.existsSync(f)) continue;
        if (lockOf(lf) || !take(lf)) { if (!out.length) { out.busy = true; return out; } continue; } /* someone else replays this stretch first: wait for them (busy) */
        out.push({ at, k }); }
      return out;
    },
    markSplit(list, tip) { const at = S.grid(tip - SPLIT_BACK - 1)[0]; list.forEach(e => { if (e.at === at) e.keep = true; }); },
    eraPut(list, o) {
      try { fs.mkdirSync(dir, { recursive: true }); const bytes = v8.serialize(o);
        for (const e of list) { const f = path.join(dir, e.k + '.v8'), t = f + '.' + process.pid + '.tmp'; fs.writeFileSync(t, bytes); if (e.keep) fs.writeFileSync(path.join(dir, e.k + '.keep'), ''); fs.renameSync(t, f); stats.eraSaves++; }
        /* keep the 16 newest eras (a few hundred MB each); the run's folder is deleted at the end */
        const all = fs.readdirSync(dir).filter(x => /^era-.*\.v8$/.test(x) && !fs.existsSync(path.join(dir, x.replace(/\.v8$/, '.keep')))).map(x => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.t - a.t);
        all.slice(16).forEach(a => { try { fs.unlinkSync(path.join(dir, a.x)); } catch (e) { } });
      } catch (e) { }
      list.forEach(e => release(path.join(dir, e.k + '.lock')));
    },
    eraDrop(list) { list.forEach(e => release(path.join(dir, e.k + '.lock'))); },
    /* Dec 3 2026: one builder per checkpoint. tools/run-tests runs 4 test files at once and they used to start together, all miss,
     * and all replay the same chain side by side. Now the first one takes <key>.lock and builds; the others wait for its .v8 (sleeping,
     * so the builder gets the CPU) and read it. A builder that dies (timeout, crash) is seen by its pid, and the next one builds. */
    get(k) {
      const f = path.join(dir, k + '.v8');
      let got = readF(f); if (got) { stats.hits++; return got; }
      const lf = path.join(dir, k + '.lock'), until = Date.now() + WAIT_MS;
      while (Date.now() < until) {
        if (take(lf)) { if ((got = readF(f))) { release(lf); stats.hits++; return got; } stats.builds++; return null; }
        if (!fs.existsSync(dir)) { stats.builds++; return null; }
        if (!lockOf(lf)) continue;
        stats.waits++; sleep(1000); if ((got = readF(f))) { stats.hits++; return got; }
      }
      stats.builds++; return null;
    },
    put(k, o) {
      try {
        fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, k + '.v8'), t = f + '.' + process.pid + '.tmp';
        fs.writeFileSync(t, v8.serialize(o)); fs.renameSync(t, f);
        /* keep the 6 newest checkpoints (each is a few hundred MB) */
        const all = fs.readdirSync(dir).filter(x => x.endsWith('.v8') && !/^era-/.test(x)).map(x => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.t - a.t);
        all.slice(6).forEach(a => { try { fs.unlinkSync(path.join(dir, a.x)); } catch (e) { } });
      } catch (e) { }
      release(path.join(dir, k + '.lock'));
    }
  };
  return S;
}

function load(o) {
  const edit = (o && o.edit) || (t => t); /* optional text edit of js/v2-rules.js (a test that moves a gate with no setter), applied before the fork patch */
  const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, structuredClone, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.__forkV8 = require('v8');
  if (o && o.globals) Object.assign(win, o.globals); /* e.g. XP_OWN_IX_CHECK, read once when the rules load */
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
  win.__forkDefault = vm.runInContext('typeof __forkGates === "function" ? __forkGates() : null', c); /* the rules file's own gates, before a test moves any (era checkpoints) */
  return c;
}

module.exports = { load, patchRules, diskStore, SPLIT_BACK };
