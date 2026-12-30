#!/usr/bin/env node
/* A resumed replay must hash the same as a full replay. Splits of every snap fixture and of the shipped live burn list.
 * The rules file is patched in memory only. js/v2-rules.js on disk is not written.
 *   node tools/resume-equiv-test.js               both halves (about 10 minutes)
 *   XP_SNAP_ONLY=1 node tools/resume-equiv-test.js   the snap fixtures only (also what the suite runs for this file)
 *   node tools/resume-equiv-live-test.js          the live burn list: full list + half split (also -back-test.js and -tip-test.js)
 * Each half replays the whole game several times, so together they ran into the suite's 600 s per-test limit. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { patchRules, wsDecode, canResume, checkpointMeta } = require('../js/v2-resume');
const fixtures = require('./lib/fixtures');
fixtures.ensure();
const ROOT = path.resolve(__dirname, '..');
let fail = 0;
function ok(c, m) { if (c) console.log('ok', m); else { console.log('FAIL', m); fail++; } }
function memStore() { const s = {}; return { getItem: k => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; } }; }
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js', 'js/v2-replay-worker.js'];
function boot(patch) {
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: memStore(), sessionStorage: memStore(), location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/js/v2-replay-worker.js' }, navigator: { userAgent: 'node' }, setTimeout, clearTimeout, URLSearchParams, URL, TextEncoder, TextDecoder, addEventListener() {}, importScripts() {}, fetch: () => Promise.reject(new Error('offline')) };
  win.document = { getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { style: {} }; }, addEventListener() {}, body: null, documentElement: { style: {} }, readyState: 'complete' };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-resume.js'), 'utf8'), ctx, { filename: 'js/v2-resume.js' });
  for (const f of SCRIPTS) {
    let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (patch && f === 'js/v2-rules.js') src = patchRules(src);
    if (f === 'rjs/chain.js') vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', ctx);
    vm.runInContext(src, ctx, { filename: f });
  }
  require('./lib/native-sha').install(ctx); /* same digests, faster hashing, as every other replay in Node */
  return ctx;
}
/* Sorted-key hash of the world. Cycles (a pet's children point back) are one marker.
 * This is the game state. The IndexedDB encoder's digest also depends on allocation order, which a resume does not have to copy. */
function stateHash(world) {
  const h = crypto.createHash('sha256'), seen = new Set();
  function canon(v) {
    if (!v || typeof v !== 'object') { h.update(JSON.stringify(v === undefined ? null : v)); h.update('\n'); return; }
    if (seen.has(v)) { h.update('"@"\n'); return; }
    seen.add(v);
    if (Array.isArray(v)) { h.update('['); for (let i = 0; i < v.length; i++) canon(v[i]); h.update(']'); return; }
    const ks = Object.keys(v).sort();
    h.update('{');
    for (let i = 0; i < ks.length; i++) { const k = ks[i]; if (typeof v[k] === 'function') continue; h.update(JSON.stringify(k)); h.update(':'); canon(v[k]); }
    h.update('}');
  }
  canon(world);
  return h.digest('hex');
}
function chainCut(rows, tip) { return rows.filter(r => r.block_index <= tip); }
function splitsOf(rows, tip, fracs) {
  const blocks = Array.from(new Set(rows.map(r => r.block_index))).sort((a, b) => a - b);
  const out = [];
  (fracs || [0.5, 0.9]).forEach(f => {
    const n = Math.max(1, Math.min(blocks.length - 1, Math.floor(blocks.length * f)));
    const cut = blocks[n - 1];
    if (cut < tip) out.push({ name: 'fraction ' + f, baseTip: cut, baseRows: chainCut(rows, cut) });
  });
  if (blocks.length > 4) {
    const cut = blocks[blocks.length - 3];
    out.push({ name: 'three blocks back', baseTip: cut, baseRows: chainCut(rows, cut) });
  }
  return out;
}
const bootCtx = patch => boot(patch); /* the live part below names its burn list 'boot' */
function mergeHashes(ctx, hashes) { return Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, hashes || {}); }
/* The full replay of the same burns, tip and DEX data is the same every time: hash it once (each live replay is about a minute,
 * and the live cases used to redo it four times, which pushed this test past the 600 s limit). Keyed by the rows/dex objects. */
const fullMemo = new WeakMap();
let forkC = null; const forkCtx = () => forkC || (forkC = require('./lib/fork-replay').load());
function fullHash(ctx, rows, hashes, tip, dex, ops) {
  if ((ops || []).length) { const w = ctx.V2Rules.replay(rows, hashes, ops, { tip: tip, live: ctx.LiveEngine.RealCore, dex: dex || undefined }); return { h: stateHash(w), n: w.pets.length }; }
  let m = fullMemo.get(rows); if (!m) fullMemo.set(rows, m = new Map());
  const k = tip + '|' + (dex ? (m.dexIds = m.dexIds || new WeakMap()).get(dex) || (m.dexIds.set(dex, (m.nd = (m.nd || 0) + 1)), m.nd) : 0);
  if (!m.has(k)) {
    const f = refFile(rows, hashes, tip, dex); let got = null;
    if (f) try { got = JSON.parse(fs.readFileSync(f, 'utf8')); if (!(got && typeof got.h === 'string' && got.n > 0)) got = null; } catch (e) { got = null; }
    if (got) console.log('reference full replay read from this run\'s disk (' + path.basename(f) + ')');
    else {
      /* Dec 7 2026 (resume-equiv-live killed at 600 s on CI): the plain rules' replay of the live list is the very checkpoint ~60 other test
       * files ask tools/lib/fork-replay for (same rules text, gates, burns in block order as they pass them, hashes, tip, dex). Asking for it the same way reads it from the
       * run's shared folder in ~1 s when another test already built it (or builds it there for them); the end-of-tip sweeps still run here.
       * A wrong checkpoint cannot pass: the patched (resume) rules below replay everything themselves and must give the same hash. */
      const fk = forkCtx(), w = fk.V2Rules.replay(rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), hashes, [], { tip: tip, live: fk.LiveEngine.RealCore, dex: dex || undefined, _forkSave: true }); got = { h: stateHash(w), n: w.pets.length };
      if (f) try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.' + process.pid, JSON.stringify(got)); fs.renameSync(f + '.' + process.pid, f); } catch (e) { }
    }
    m.set(k, got);
  }
  return m.get(k);
}
/* Dec 4 2026: the live parts (resume-equiv-live / -half / -back) each replayed the same live list in full with the plain rules for the
 * same reference hash (~150 s each; -half and -back reached 600 s on a busy CI part). The hash goes in the run's shared folder
 * (XP_FORK_DISK, set by tools/run-tests), keyed by every file the replay loads and its exact inputs, and tools/run-tests starts -half and
 * -back only after -live (AFTER), so they read it. Run alone, a part replays it itself as before. Only the plain rules' answer is shared:
 * every resumed (patched) replay still runs in its own test. */
function refFile(rows, hashes, tip, dex) {
  const d = process.env.XP_FORK_DISK; if (!d || d === '0') return null;
  const h = crypto.createHash('sha256');
  ['js/v2-resume.js'].concat(SCRIPTS).forEach(f => { h.update(f + '\0'); h.update(fs.readFileSync(path.join(ROOT, f))); });
  h.update(JSON.stringify([tip, rows, Object.keys(hashes).sort().map(k => [k, hashes[k]]), dex || null]));
  return path.join(d, 'resume-ref-' + h.digest('hex').slice(0, 40) + '.json');
}
/* Dec 4 2026: -tip (526 s on CI) resumes from the same checkpoint -live's patched replay captures at the tip. As cpMemo does inside one
 * process (keyed by burns, tip and dex), -live writes it to the run's folder (v8 bytes) and -tip, which run-tests starts after -live
 * (AFTER), reads it instead of replaying the whole chain again. */
function cpFile(rows, tip, dex) { const f = refFile(rows, {}, tip, dex); return f && f.replace(/resume-ref-([0-9a-f]+)\.json$/, 'resume-cp-$1.v8'); }
function cpPut(rows, tip, dex, cp) { const f = cpFile(rows, tip, dex); if (!f) return;
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.' + process.pid, require('v8').serialize(cp)); fs.renameSync(f + '.' + process.pid, f); } catch (e) { } }
function cpGet(rows, tip, dex) { const f = cpFile(rows, tip, dex); if (!f) return null;
  try { const cp = require('v8').deserialize(fs.readFileSync(f)); if (cp && cp.w && cp.tip === tip && Array.isArray(cp.seen)) { console.log('checkpoint read from this run\'s disk (' + path.basename(f) + ')'); return cp; } } catch (e) { }
  return null; }
const cpMemo = new WeakMap();
function capture(ctx, w, seen, tip) {
  const enc = ctx.wsEncode(w), keys = [];
  for (const k in seen) if (Object.prototype.hasOwnProperty.call(seen, k)) keys.push(k);
  /* Dec 30 2026 (resume-equiv-tip red on CI at 982,220, 982,231 and 982,239): a world resumed from an era checkpoint was read with v8 in
   * Node, not in the rules' own context, so to the page encoder (wsPlain: Object.prototype of ITS context) none of it was a plain object and
   * wsEncode handed back the live world itself. The tip's closing steps (tie a token, give its Holo foil dated at the tip) then changed the
   * "saved" copy, and a resume from it dated the foil one block early. Such a world is copied with v8 instead. */
  let W = wsDecode(enc.root, enc.parts); if (W === w || (W && W.pets === w.pets)) W = require('v8').deserialize(require('v8').serialize(w));
  const out = { w: W, seen: keys, dexPos: w._dexPos || 0, grand: w._grand ? 1 : 0, tip: tip };
  enc.root = null; enc.parts = null; return out;
}
/* Dec 10 2026 (PR 665: resume-equiv-live 433 s on main, killed at 600 s twice on a slower PR runner): the plain reference replay and
 * the patched replay don't depend on each other, so for the live list ('a') the plain one runs in a child process (XP_LIVE_ONLY=a-ref)
 * at the same time, as snapshot-resume-test does. The child writes the reference to the run's shared folder (refFile) as before, so
 * -half / -back / -tip still read it. Run by hand with no shared folder, the child answers on its last stdout line. */
function refChild(part, env) {
  return new Promise(res => {
    let out = '';
    const c = require('child_process').spawn(process.execPath, process.execArgv.concat([__filename]), { env: Object.assign({}, process.env, { XP_LIVE_ONLY: part || 'a-ref' }, env), stdio: ['ignore', 'pipe', 'inherit'] });
    c.stdout.on('data', d => { out += d; process.stdout.write(d); }); c.on('error', () => res(null));
    c.on('exit', code => { const m = /REF (\{.*\})\s*$/.exec(out); let got = null; try { got = m && JSON.parse(m[1]); } catch (e) { } res(code === 0 && got && typeof got.h === 'string' ? got : null); });
  });
}
/* Dec 29 2026 (PR 751: resume-equiv-live killed at 600 s twice in three runs, 355-532 s on main): the patched replay from the first burn is
 * ~205 s alone, ~3x that on a busy CI machine, and grows with the chain. Now it runs as two stretches side by side, split at an era checkpoint
 * the plain rules saved (tools/lib/fork-replay.js, block M, ~2,500 below the tip: about half the time is after it):
 *   1. a child (XP_LIVE_ONLY=a-base) runs the patched rules from the first burn to M: its world must hash the same as the plain world at M;
 *   2. here the patched rules go on from that plain world at M to the tip: the end must hash the same as the plain rules' full replay.
 * 1 + 2 = the patched rules give the plain answer over every block, as the one long replay proved. No era saved (a full disk): null, and
 * samePair does the one long replay as before. */
const { SPLIT_BACK } = require('./lib/fork-replay'); /* that era is never pruned from the run's folder */
const eraWorldHash = (w, M) => { w.tip = M; return stateHash(w); }; /* an era is taken on the way to the tip, so its world carries the final tip */
/* the plain rules' world at block M on the way to `tip` ({ tip: M, w(), seen, dex, grand }), or null. -live keeps the one it proved in the run's
 * folder for -half / -back / -tip (the folder itself keeps only the newest eras, and other tests save theirs too). */
function plainEra(rows, hashes, tip, dex, keep) {
  const v8 = require('v8'), rf = refFile(rows, hashes, tip, dex), f = rf && rf.replace(/resume-ref-([0-9a-f]+)\.json$/, 'resume-era-$1.bin');
  if (f) try { const o = v8.deserialize(fs.readFileSync(f)); if (o && o.snap && o.tip < tip) return { tip: o.tip, seen: o.seen, dex: o.dex, grand: o.grand, w: () => v8.deserialize(o.snap) }; } catch (e) { }
  const fk = forkCtx(), D = fk.__forkDisk, era = D && D.eraFind(rows, hashes, { tip: tip, live: fk.LiveEngine.RealCore, dex: dex || undefined }, fk.__forkGates(), tip - SPLIT_BACK);
  if (era && f && keep) try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.' + process.pid, v8.serialize({ tip: era.tip, seen: era.seen, dex: era.dex, grand: era.grand, snap: v8.serialize(era.w()) })); fs.renameSync(f + '.' + process.pid, f); } catch (e) { }
  return era || null;
}
const resumeAt = cp => ({ w: typeof cp.w === 'function' ? cp.w() : cp.w, seen: Array.isArray(cp.seen) ? cp.seen.reduce((m, k) => { m[k] = 1; return m; }, {}) : Object.assign({}, cp.seen), dexPos: 'dexPos' in cp ? cp.dexPos : cp.dex, grand: cp.grand, tip: cp.tip, opsFrom: 0 });
/* Dec 29 2026: -half, -back and -tip (571 / 570 / killed at 600 s) each replayed nearly the whole chain again to say something about one resume.
 * With the plain world at M (above) each replays only what its own claim needs; -live proves the rest (patched first burn -> M = plain at M,
 * patched M -> tip = plain at the tip):
 *   half  patched first burn -> half way, saved, resumed there -> M: must equal the plain world at M;
 *   back  patched M -> three blocks back, saved, resumed there -> tip: must equal the plain full replay;
 *   tip   the checkpoint -live saved at the tip, resumed one block on with a new token credit: must equal the plain rules going from M
 *         (another start than the resume's) to that block with the same credit. That credit sits past every earlier sale event, so the world at M is the same.
 * Returns false when there is no world at M: the long way (resumeCase) runs instead. */
/* Dec 30 2026 (resume-equiv-tip failed twice on CI at 982,220 and never locally): on a DIFF, say WHERE the resumed world differs from the plain
 * one (top-level tables, then the first pet fields), so the next red run names its cause. */
function firstDiffs(a, b) { try {
  const ks = Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).filter(k => typeof a[k] !== 'function' && typeof b[k] !== 'function');
  const bad = ks.filter(k => stateHash({ v: a[k] }) !== stateHash({ v: b[k] })); console.log('FAIL DIFF tables: ' + (bad.join(', ') || 'none'));
  let n = 0; const A = a.byId || {}, B = b.byId || {};
  for (const id of Object.keys(Object.assign({}, A, B))) { if (n >= 12) break; const x = A[id], y = B[id]; if (!x || !y) { console.log('FAIL DIFF pet ' + id + ' only in the ' + (x ? 'resumed' : 'plain') + ' world'); n++; continue; }
    for (const f of Object.keys(Object.assign({}, x, y))) { if (f === 'children' || f === 'parents' || n >= 12) continue; const u = JSON.stringify(x[f]), v = JSON.stringify(y[f]);
      if (u !== v) { console.log('FAIL DIFF pet ' + id + '.' + f + ': resumed ' + String(u).slice(0, 160) + ' | plain ' + String(v).slice(0, 160)); n++; } } }
  ['log', 'pantryLog'].forEach(k => { const x = a[k] || [], y = b[k] || []; for (let i = 0; i < Math.max(x.length, y.length); i++) if (JSON.stringify(x[i]) !== JSON.stringify(y[i])) { console.log('FAIL DIFF ' + k + '[' + i + '] of ' + x.length + '/' + y.length + ': resumed ' + String(JSON.stringify(x[i])).slice(0, 200) + ' | plain ' + String(JSON.stringify(y[i])).slice(0, 200)); break; } });
} catch (e) { console.log('FAIL DIFF (could not compare: ' + e.message + ')'); } }
async function shortCase(kind, label, rows, hashes, finalTip, dex, baseRows, baseTip, baseDex) {
  const patched = boot(true), home = kind === 'tip' ? baseTip : finalTip, h0 = Object.assign({}, hashes); if (kind === 'tip') delete h0[finalTip];
  hashes = mergeHashes(patched, hashes);
  const era = plainEra(rows, mergeHashes(patched, h0), home, baseDex, false); if (!era || (kind === 'half' ? baseTip >= era.tip : baseTip <= era.tip)) return false;
  const M = era.tip, L = patched.LiveEngine.RealCore, run = (rs, tip, dx, extra) => patched.V2Rules.replay(rs, hashes, [], Object.assign({ tip: tip, live: L, dex: dx || undefined }, extra));
  let saved = kind === 'tip' ? cpGet(baseRows, baseTip, baseDex || null) : null;
  if (!saved) run(baseRows, baseTip, baseDex, { _beforeTail: function (w, seen) { saved = capture(patched, w, seen, baseTip); }, _resume: kind === 'half' ? undefined : resumeAt(era) });
  ok(!!saved, label + ' checkpoint captured'); if (!saved) return true;
  let want, got;
  if (kind === 'half') {
    run(chainCut(rows, M), M, dex, { _resume: resumeAt(saved), _beforeTail: function (w) { got = { h: eraWorldHash(w, M), n: w.pets.length }; } });
    const w = era.w(); want = { h: eraWorldHash(w, M), n: w.pets.length };
  } else {
    const w = run(rows, finalTip, dex, { _resume: resumeAt(saved) }); got = { h: stateHash(w), n: w.pets.length, tip: w.tip }; saved = null;
    if (kind === 'back') want = Object.assign({ tip: finalTip }, fullHash(null, rows, hashes, finalTip, dex, []));
    else { const fk = forkCtx(), p = fk.V2Rules.replay(rows, hashes, [], { tip: finalTip, live: fk.LiveEngine.RealCore, dex: dex || undefined, __eraState: era }); want = { h: stateHash(p), n: p.pets.length, tip: p.tip }; if (want.h !== got.h) firstDiffs(w, p); ok(fk.__forkLastFrom === M, label + ' plain reference went on from block ' + M); }
  }
  console.log('HASH ' + label + '\n  plain  ' + (want && want.h) + '\n  resume ' + (got && got.h));
  ok(!!got && !!want && JSON.stringify([got.h, got.n, got.tip]) === JSON.stringify([want.h, want.n, want.tip]), label + ' resumed == plain rules at block ' + (kind === 'half' ? M : finalTip) + ' (' + (got && want && got.h === want.h ? got.h.slice(0, 12) : 'DIFF') + ')');
  return true;
}
async function splitPair(label, rows, hashes, tip, dex) {
  hashes = mergeHashes(boot(false), hashes);
  const ref = fullHash(null, rows, hashes, tip, dex, []); /* first: the plain replay (usually the run's shared checkpoint) also leaves the eras */
  const era = plainEra(rows, hashes, tip, dex, true);
  forkC = null;
  if (!era) return null;
  const M = era.tip, kid = refChild('a-base', { XP_SPLIT_AT: String(M) }), plainM = eraWorldHash(era.w(), M);
  const patched = boot(true), seen = Object.assign({}, era.seen); let cp = null;
  const b = patched.V2Rules.replay(rows, hashes, [], { tip: tip, live: patched.LiveEngine.RealCore, dex: dex || undefined,
    _resume: { w: era.w(), seen: seen, dexPos: era.dex, grand: era.grand, tip: M, opsFrom: 0 }, _beforeTail: function (w, sn) { cp = capture(patched, w, sn, tip); } });
  if (cp) { cpMemo.set(rows, Object.assign(cpMemo.get(rows) || {}, { [tip]: { dex: dex, cp: cp } })); cpPut(rows, tip, dex, cp); }
  const db = stateHash(b), base = await kid;
  ok(!!base && base.h === plainM, label + ' patched replay from the first burn to block ' + M + ' matches the unpatched rules');
  ok(!!cp && db === ref.h && b.pets.length === ref.n, label + ' patched replay from block ' + M + ' to the tip ' + tip + ' matches the unpatched rules');
  return db;
}
async function samePair(label, rows, hashes, tip, dex, ops) {
  const plain = boot(false), patched = boot(true);
  hashes = mergeHashes(plain, hashes);
  const kid = process.env.XP_LIVE_ONLY === 'a' && !(ops || []).length ? refChild() : null;
  const a0 = kid ? null : fullHash(plain, rows, hashes, tip, dex, ops);
  let cp = null;
  const b = patched.V2Rules.replay(rows, hashes, ops || [], { tip: tip, live: patched.LiveEngine.RealCore, dex: dex || undefined, _beforeTail: function (w, seen) { cp = capture(patched, w, seen, tip); } });
  if (cp && !(ops || []).length) { cpMemo.set(rows, Object.assign(cpMemo.get(rows) || {}, { [tip]: { dex: dex, cp: cp } })); if (process.env.XP_LIVE_ONLY === 'a') cpPut(rows, tip, dex, cp); }
  const a = a0 || await kid || fullHash(plain, rows, hashes, tip, dex, ops);
  const da = a.h, db = stateHash(b);
  ok(da === db && a.n === b.pets.length, label + ' patched full replay matches the unpatched rules');
  return da;
}
async function resumeCase(label, rows, hashes, finalTip, dex, baseRows, baseTip, baseDex, ops) {
  const plain = boot(false), patched = boot(true);
  hashes = mergeHashes(plain, hashes);
  const full = fullHash(plain, rows, hashes, finalTip, dex, ops);
  let saved = null;
  const memo = !(ops || []).length && cpMemo.get(baseRows) && cpMemo.get(baseRows)[baseTip];
  if (memo && memo.dex === (baseDex || null)) saved = memo.cp; /* the same base replay samePair already ran: reuse its checkpoint */
  else if (!(ops || []).length && (saved = cpGet(baseRows, baseTip, baseDex || null))) { } /* the one -live wrote in this run */
  else patched.V2Rules.replay(baseRows, hashes, ops || [], { tip: baseTip, live: patched.LiveEngine.RealCore, dex: baseDex || undefined, _beforeTail: function (w, seen) { saved = capture(patched, w, seen, baseTip); } });
  ok(!!saved, label + ' checkpoint captured');
  if (!saved) return;
  const seen = {};
  saved.seen.forEach(k => { seen[k] = 1; });
  const resumed = patched.V2Rules.replay(rows, hashes, ops || [], { tip: finalTip, live: patched.LiveEngine.RealCore, dex: dex || undefined,
    _resume: { w: saved.w, seen: seen, dexPos: saved.dexPos, grand: saved.grand, tip: baseTip, opsFrom: (ops || []).length } });
  const dFull = full.h, dResume = stateHash(resumed);
  console.log('HASH ' + label);
  console.log('  full   ' + dFull);
  console.log('  resume ' + dResume);
  ok(dFull === dResume && resumed.pets.length === full.n && resumed.tip === finalTip, label + ' resumed == full (' + (dFull === dResume ? dFull.slice(0, 12) : 'DIFF') + ')');
}
function predicateChecks(rows, hashes, tip) {
  const meta = checkpointMeta({ rows: rows, hashes: hashes, dex: null, ops: [], tip: tip, rsig: 'r-test' });
  ok(canResume(meta, { rsig: 'r-test', tip: tip, rows: rows, hashes: hashes, dex: null, ops: [] }).ok === true, 'same inputs can resume');
  ok(canResume(meta, { rsig: 'r-other', tip: tip, rows: rows, hashes: hashes, dex: null, ops: [] }).reason === 'rules', 'a different rules hash is a full replay');
  const dropped = rows.slice(1);
  ok(canResume(meta, { rsig: 'r-test', tip: tip, rows: dropped, hashes: hashes, dex: null, ops: [] }).ok === false, 'a removed burn is a full replay');
  const swapped = rows.slice();
  if (swapped.length > 3) {
    const a = Object.assign({}, swapped[1], { quantity: (Number(swapped[1].quantity) || 0) + 1 });
    swapped[1] = a;
    ok(canResume(meta, { rsig: 'r-test', tip: tip, rows: swapped, hashes: hashes, dex: null, ops: [] }).ok === false, 'a changed burn is a full replay');
  }
  const extra = rows.concat([Object.assign({}, rows[0], { tx_hash: 'f'.repeat(64), block_index: tip + 1, tx_index: 1 })]);
  const gate = canResume(meta, { rsig: 'r-test', tip: tip + 1, rows: extra, hashes: hashes, dex: null, ops: [] });
  ok(gate.ok === true && gate.tailOnly === false, 'burns appended after the checkpoint can resume');
  const tail = canResume(meta, { rsig: 'r-test', tip: tip + 1, rows: rows, hashes: hashes, dex: null, ops: [] });
  ok(tail.ok === true && tail.tailOnly === true, 'a tip change with the same burns is tail-only');
  ok(canResume(null, { rsig: 'r-test', tip: tip, rows: rows, hashes: hashes }).reason === 'missing', 'a missing checkpoint is a full replay');
}
(async () => {
  const names = fixtures.NEEDED.filter(n => fs.existsSync(path.join(fixtures.DIR, n)));
  ok(names.length >= 3, 'snap fixtures are present (' + names.length + ')');
  let first = true;
  if (!process.env.XP_LIVE_ONLY) for (const name of names) {
    const snap = JSON.parse(fs.readFileSync(path.join(fixtures.DIR, name), 'utf8'));
    const tip = snap.tip, rows = snap.rows, hashes = snap.hashes || {};
    if (first) { predicateChecks(rows, hashes, tip); first = false; }
    await samePair(name, rows, hashes, tip, null, []);
    for (const sp of splitsOf(rows, tip)) {
      if (sp.baseTip < 971500) {
        const meta = checkpointMeta({ rows: sp.baseRows, hashes: hashes, dex: null, ops: [], tip: sp.baseTip, rsig: 'r' });
        ok(canResume(meta, { rsig: 'r', tip: tip, rows: rows, hashes: hashes, dex: null, ops: [], cutoff: 971500 }).reason === 'cutoff', name + ' ' + sp.name + ' before the live cutoff is a full replay');
      } else await resumeCase(name + ' ' + sp.name, rows, hashes, tip, null, sp.baseRows, sp.baseTip, null, []);
    }
    const hashes2 = Object.assign({}, hashes, { [tip + 1]: hashes[tip] || 'ab'.repeat(32) });
    await resumeCase(name + ' tip-only', rows, hashes2, tip + 1, null, rows, tip, null, []);
  }
  /* under the test suite (XCPETS_TEST) this file is the snap half and resume-equiv-live-test.js is the live half, so each fits the 600 s limit */
  if (process.env.XP_SNAP_ONLY || (process.env.XCPETS_TEST && !process.env.XP_LIVE_ONLY)) { console.log(fail ? fail + ' failed' : 'all passed (snap fixtures; the live burn list runs in resume-equiv-live-test.js)'); process.exit(fail ? 1 : 0); }
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  ok(boot.rows.length > 1000 && boot.tip > 0, 'live burn list ' + boot.tip + ' has ' + boot.rows.length + ' rows');
  const dex = boot.dex || null;
  /* XP_LIVE_ONLY picks the part: 1 = all of it (by hand), a = full list, half = the half-way split, back = three blocks back, tip = tip-only.
   * Each part is its own suite file (resume-equiv-live / -half / -back / -tip): the whole live half was ~375 s alone and passed 600 s under --jobs 4.
   * Nov 27 2026: 'a' still held the full list and the half split (364 s, 506 s, then killed at 600 s on a busy runner, with the other three parts
   * replaying beside it), so the half split is its own file. */
  const part = process.env.XP_LIVE_ONLY || '1', want = k => part === '1' || part === k;
  if (part === 'a-ref') { const plain = bootCtx(false), r = fullHash(plain, boot.rows, mergeHashes(plain, boot.hashes || {}), boot.tip, dex, []); console.log('REF ' + JSON.stringify({ h: r.h, n: r.n })); process.exit(0); }
  if (part === 'a-base') { const M = +process.env.XP_SPLIT_AT, patched = bootCtx(true); let got = null;
    patched.V2Rules.replay(chainCut(boot.rows, M), mergeHashes(patched, boot.hashes || {}), [], { tip: M, live: patched.LiveEngine.RealCore, dex: dex || undefined, _beforeTail: function (w) { got = { h: eraWorldHash(w, M), n: w.pets.length }; } });
    console.log('REF ' + JSON.stringify(got)); process.exit(got ? 0 : 1); }
  if (want('a') && !(part === 'a' && await splitPair('live list', boot.rows, boot.hashes || {}, boot.tip, dex))) await samePair('live list', boot.rows, boot.hashes || {}, boot.tip, dex, []);
  /* 0.5 and three-blocks-back: a checkpoint far back and one just behind the tip. 0.9 sits between them and costs a
   * near-full replay of the live list, so it is covered on the snap fixtures instead. */
  for (const sp of splitsOf(boot.rows, boot.tip, [0.5])) {
    if (!want(/^fraction/.test(sp.name) ? 'half' : 'back')) continue;
    const baseDex = dex;
    if (part !== '1' && await shortCase(/^fraction/.test(sp.name) ? 'half' : 'back', 'live ' + sp.name, boot.rows, boot.hashes || {}, boot.tip, dex, sp.baseRows, sp.baseTip, baseDex)) continue;
    await resumeCase('live ' + sp.name, boot.rows, boot.hashes || {}, boot.tip, dex, sp.baseRows, sp.baseTip, baseDex, []);
  }
  const hashes2 = Object.assign({}, boot.hashes || {}, { [boot.tip + 1]: (boot.hashes && boot.hashes[boot.tip]) || 'cd'.repeat(32) });
  let dex2 = dex;
  if (dex) {
    dex2 = JSON.parse(JSON.stringify(dex));
    dex2.credits = (dex2.credits || []).concat([{ asset: 'A99999999999999999', block_index: boot.tip + 1, quantity: 1, address: 'bc1qtest', tx_index: 9, credit_index: 1, tx_hash: 'e'.repeat(64), calling_function: 'test' }]);
  }
  if (want('tip') && !(part !== '1' && await shortCase('tip', 'live tip-only', boot.rows, hashes2, boot.tip + 1, dex2, boot.rows, boot.tip, dex))) await resumeCase('live tip-only', boot.rows, hashes2, boot.tip + 1, dex2, boot.rows, boot.tip, dex, []);
  console.log(fail ? fail + ' failed' : 'all passed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
