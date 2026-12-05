#!/usr/bin/env node
'use strict';
/* Builds one pet-world snapshot with the replay scripts and wsEncode as they are on disk.
 * A part is published only when a JSON round trip (undefined marked as {"__u":1}) matches the encoded value. */
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), crypto = require('crypto');
const { bootSync, sha256, ROOT } = require('./client');
const { patchRules } = require('../../js/v2-resume');
const Art = require('../../js/v2-art');
const RULES = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/v2-replay-worker.js'];
function rulesSig(files) {
  let n = 0; const bufs = files.map(b => Buffer.isBuffer(b) ? b : Buffer.from(b));
  bufs.forEach(b => { n += b.length + 8; });
  const all = Buffer.alloc(n); let o = 0;
  bufs.forEach(b => { all.writeUInt32BE(b.length, o); o += 8; b.copy(all, o); o += b.length; });
  return 'r' + crypto.createHash('sha256').update(all).digest('hex').slice(0, 32);
}
function loadBytes(dir) { return RULES.map(f => fs.readFileSync(path.join(dir || ROOT, f))); }
function workerFns() {
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, URL, URLSearchParams, TextEncoder, TextDecoder, crypto: crypto.webcrypto, AbortController,
    fetch: () => Promise.reject(new Error('offline')), postMessage() {}, importScripts() { throw new Error('importScripts'); }, indexedDB: null };
  ctx.self = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-replay-worker.js'), 'utf8'), ctx, { filename: 'js/v2-replay-worker.js' });
  const ok = vm.runInContext('typeof shim==="function"&&typeof wsEncode==="function"', ctx);
  if (!ok) throw new Error('wsEncode is not in scope');
  return ctx;
}
function loadRules(ctx) {
  if (ctx.__rulesIn) return;
  ctx.location = { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/js/v2-replay-worker.js', protocol: 'https:' };
  ctx.navigator = { userAgent: 'xcpets-sync' };
  vm.runInContext('shim()', ctx);
  for (const f of RULES) {
    if (f === 'js/v2-replay-worker.js') continue;
    let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (f === 'js/v2-rules.js') src = patchRules(src);
    vm.runInContext(src, ctx, { filename: f });
  }
  vm.runInContext('self.LiveEngine={RealCore:self.RealCore,Chain:self.Chain&&self.Chain.Chain,CFG:self.XCPETS_CONFIG};', ctx);
  require('../lib/native-sha').install(ctx); /* same digests; full replay 114 s -> 99 s at 978,633 (rebuild-bench --compare proves SAME) */
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-sales.js'), 'utf8'), ctx, { filename: 'js/v2-sales.js' });
  ctx.__rulesIn = true;
}
/* resume (optional): { w, seen, dexPos, grand, tip } = continue from that world (the server's own last world, see resumeFrom below)
 * and replay only the burns after resume.tip, the same _resume the catch-up worker and the burn check use. */
function replayWorld(ctx, rows, hashes, tip, dex, resume) {
  if (!ctx.__rulesIn || !resume) { ctx.__rulesIn = false; loadRules(ctx); }
  ctx.__rows = rows; ctx.__hashes = hashes; ctx.__tip = tip; ctx.__dex = dex || undefined; ctx.__res = resume || undefined;
  /* Same normalizeDex the page runs on the sync body, so the world key matches after JSON.parse. */
  vm.runInContext('if (__dex && self.V2Sales && self.V2Sales.normalizeDex) __dex = self.V2Sales.normalizeDex(__dex);', ctx);
  ctx.__dexUsed = ctx.__dex || null;
  vm.runInContext('__world = self.V2Rules.replay(__rows, __hashes, [], { tip: __tip, live: self.LiveEngine.RealCore, dex: __dex, _resume: __res, _beforeTail: function (w, seen) {\n' +
    '  if (typeof saveCheckpoint !== "function") return;\n' +
    '  var enc = wsEncode(w), keys = [], k;\n' +
    '  for (k in seen) if (Object.prototype.hasOwnProperty.call(seen, k)) keys.push(k);\n' +
    '  saveCheckpoint(enc, keys, w._dexPos || 0, w._grand ? 1 : 0);\n' +
    '  enc.root = null; enc.parts = null;\n' +
    '} });', ctx);
  const world = ctx.__world;
  ctx.__rows = null; ctx.__hashes = null; ctx.__dex = null; ctx.__res = null;
  return world;
}
function encodeWorld(ctx, world) { ctx.__w = world; vm.runInContext('__enc = wsEncode(__w)', ctx); const enc = ctx.__enc; ctx.__w = null; ctx.__enc = null; return enc; }
function artOpt(ctx) {
  const V = ctx && ctx.V2Rules;
  return { ftLook: V && V.ftLookOfTier ? function (t) { return V.ftLookOfTier(t); } : null };
}
function slimEnc(ctx, enc) {
  if (!enc || !enc.root || !ctx || !ctx.PetCore) return null;
  return Art.slimEncoded(enc.root, enc.parts, ctx.PetCore, artOpt(ctx));
}
function jsonPart(value) {
  const C = bootSync();
  const json = JSON.stringify(C.markValue(value));
  const back = C.unmarkValue(JSON.parse(json));
  if (!C.sameValue(back, value)) throw new Error('json round trip');
  return json;
}
async function digestOf(root, parts) { return bootSync().digestOf(root, parts); }
function writeCompressed(file, json, compress) {
  const buf = Buffer.from(json);
  fs.writeFileSync(file, buf);
  if (!compress) return;
  fs.writeFileSync(file + '.gz', zlib.gzipSync(buf, { level: 9 }));
  fs.writeFileSync(file + '.br', zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }));
}
function describeValue(value) {
  const json = jsonPart(value);
  return { json: json, bytes: Buffer.byteLength(json), sha256: sha256(json) };
}
function spillValue(dir, name, value, compress) {
  const d = describeValue(value);
  fs.mkdirSync(dir, { recursive: true });
  writeCompressed(path.join(dir, name), d.json, compress);
  d.json = null;
  return { url: name, bytes: d.bytes, sha256: d.sha256 };
}
function spillEnc(dir, enc, prefix, compress) {
  const rootName = prefix + 'root.json';
  const root = spillValue(dir, rootName, enc.root, compress);
  enc.root = null;
  const files = [];
  for (let i = 0; i < enc.parts.length; i++) {
    const name = prefix + 'part-' + String(i).padStart(3, '0') + '.json';
    files.push(Object.assign({ i: i }, spillValue(dir, name, enc.parts[i], compress)));
    enc.parts[i] = null;
  }
  return { root: root, files: files, n: enc.n, parts: files.length };
}
/* Build from the last world (Dec 2 2026). A full build replays every burn since the first one (about 4 minutes at 242k pets, and
 * growing with every pet). The server now keeps a private copy of its newest world's checkpoint (the world just before the tip pass,
 * NOT slimmed, so a resume gives the very same bytes as a full replay) in <world>/<rsig>/resume/, and the next build continues from
 * it with only the newer burns, the same _resume the catch-up worker and the burn check already use. It replays everything again
 * when: the rules changed (another rsig), canResume says the inputs moved (a removed or reordered burn, a reorg, other sale data),
 * the copy is missing or unreadable, or the last full replay is older than XP_FULL_EVERY_MIN (default 360) minutes. XP_RESUME=0 off.
 * Tested: tools/snapshot-resume-test.js (resumed build digest = full build digest, byte for byte). */
const R = require('../../js/v2-resume');
function resumeDir(outDir, rsig) { return outDir ? path.join(path.dirname(outDir), rsig, 'resume') : null; }
function resumeOn(opts) { return !!opts.outDir && opts.resume !== false && process.env.XP_RESUME !== '0'; }
function fullEveryMs() { const m = Number(process.env.XP_FULL_EVERY_MIN); return (isFinite(m) && m > 0 ? m : 360) * 60000; }
function writeJsonFile(file, value) { fs.writeFileSync(file, jsonPart(value)); }
function saveResume(dir, enc, info) {
  const tmp = dir + '.next';
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  writeJsonFile(path.join(tmp, 'root.json'), enc.root);
  for (let i = 0; i < enc.parts.length; i++) writeJsonFile(path.join(tmp, 'part-' + String(i).padStart(3, '0') + '.json'), enc.parts[i]);
  fs.writeFileSync(path.join(tmp, 'meta.json'), JSON.stringify(Object.assign({ v: 1, parts: enc.parts.length }, info)));
  return tmp;
}
function commitResume(dir) {
  const tmp = dir + '.next'; if (!fs.existsSync(path.join(tmp, 'meta.json'))) return false;
  fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir); return true;
}
/* Reads the private copy inside the engine's own realm: wsEncode only shares objects whose prototype is the engine's Object.prototype,
 * so objects parsed outside it would be written differently and the digest would not match. */
function loadResume(ctx, dir, want) {
  let meta; try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')); } catch (e) { return { why: 'none' }; }
  if (!meta || meta.v !== 1 || meta.rsig !== want.rsig) return { why: 'rules' };
  if (Date.now() - (meta.fullAt || 0) > fullEveryMs()) return { why: 'full-due' };
  const can = R.canResume(meta.cm, { rsig: want.rsig, tip: want.tip, rows: want.rows, hashes: want.hashes, dex: want.dex, ops: [] });
  if (!can.ok) return { why: can.reason };
  if (!(want.tip > meta.tip)) return { why: 'tip' };
  if (!ctx.__unmark) vm.runInContext('__unmark = function u(v) { if (!v || typeof v !== "object") return v; if (Array.isArray(v)) { var a = new Array(v.length), i; for (i = 0; i < v.length; i++) if (i in v) a[i] = u(v[i]); return a; }' +
    ' var ks = Object.keys(v); if (ks.length === 1 && ks[0] === "__u" && v.__u === 1) return undefined; var o = {}; for (var j = 0; j < ks.length; j++) o[ks[j]] = u(v[ks[j]]); return o; };', ctx);
  const read = f => { ctx.__txt = fs.readFileSync(path.join(dir, f), 'utf8'); vm.runInContext('__v = __unmark(JSON.parse(__txt)); __txt = null;', ctx); const v = ctx.__v; ctx.__v = null; return v; };
  const root = read('root.json'), parts = [];
  for (let i = 0; i < meta.parts; i++) parts.push(read('part-' + String(i).padStart(3, '0') + '.json'));
  const w = R.wsDecode(root, parts);
  const seen = vm.runInContext('({})', ctx); (meta.seen || []).forEach(k => { seen[k] = 1; });
  return { res: { w: w, seen: seen, dexPos: meta.dexPos || 0, grand: meta.grand ? 1 : 0, tip: meta.tip }, meta: meta };
}
async function buildSnapshot(opts) {
  const t0 = Date.now();
  let maxRss = process.memoryUsage().rss;
  const memT = setInterval(() => { const r = process.memoryUsage().rss; if (r > maxRss) maxRss = r; }, 250);
  try {
  const bytes = opts.bytes || loadBytes(opts.rulesDir || ROOT);
  const rsig = rulesSig(bytes);
  const ctx = workerFns();
  const rows = opts.rows || [], hashes = opts.hashes || {}, dexIn = opts.dex || null;
  let checkpoint = null;
  /* resume: try the private copy of the last world first (see the note above loadResume) */
  const rdir = resumeOn(opts) ? resumeDir(opts.outDir, rsig) : null;
  const T2 = {}; let resume = null, resumeWhy = rdir ? 'none' : 'off', fullAt = Date.now(), cmDex = null;
  if (rdir) {
    loadRules(ctx);
    cmDex = dexIn && ctx.V2Sales && ctx.V2Sales.normalizeDex ? ctx.V2Sales.normalizeDex(JSON.parse(JSON.stringify(dexIn))) : dexIn;
    const tLoad0 = Date.now();
    try { const got = loadResume(ctx, rdir, { rsig: rsig, tip: opts.tip, rows: rows, hashes: hashes, dex: cmDex }); resumeWhy = got.why || 'ok'; if (got.res) { resume = got.res; fullAt = got.meta.fullAt; } }
    catch (e) { resume = null; resumeWhy = 'read: ' + String(e && e.message || e).slice(0, 80); }
    T2.load = Date.now() - tLoad0;
  }
  if (opts.outDir) {
    ctx.saveCheckpoint = (enc, keys, dexPos, grand) => {
      if (rdir) {
        const tS = Date.now();
        try {
          saveResume(rdir, enc, { rsig: rsig, tip: opts.tip, seen: keys, dexPos: dexPos || 0, grand: grand ? 1 : 0, fullAt: fullAt, from: resume ? resume.tip : null,
            cm: R.checkpointMeta({ rows: rows, hashes: hashes, dex: cmDex, ops: [], tip: opts.tip, rsig: rsig, dexPos: dexPos || 0, grand: grand ? 1 : 0, parts: enc.parts.length, n: enc.n }) });
        } catch (e) { try { fs.rmSync(rdir + '.next', { recursive: true, force: true }); } catch (x) { } console.error('resume copy not saved: ' + String(e && e.message || e).slice(0, 120)); }
        T2.save = Date.now() - tS;
      }
      const tCp = Date.now();
      slimEnc(ctx, enc);
      const meta = { v: 1, tip: opts.tip, dexPos: dexPos || 0, grand: grand ? 1 : 0, seen: keys };
      const body = spillEnc(opts.outDir, enc, 'cp-', opts.compress !== false);
      const metaFile = spillValue(opts.outDir, 'cp-meta.json', meta, opts.compress !== false);
      checkpoint = { tip: opts.tip, n: body.n, parts: body.parts, root: body.root, files: body.files, meta: metaFile };
      T2.cp = Date.now() - tCp;
      enc.parts = null;
    };
  }
  const tReplay = Date.now(), resumedFrom = resume ? resume.tip : null;
  const world = replayWorld(ctx, rows, hashes, opts.tip, dexIn, resume);
  resume = null;
  T2.replay = Date.now() - tReplay - (T2.save || 0) - (T2.cp || 0); const tEnc = Date.now();
  const dex = ctx.__dexUsed || null;
  const enc = encodeWorld(ctx, world);
  ctx.__world = null;
  /* Digest is the full wsEncode a replay worker stores. The desktop recheck compares it to that.
   * Slimming the bytes that get written happens after, so a match still means the same world. */
  const digest = await digestOf(enc.root, enc.parts);
  T2.encodeDigest = Date.now() - tEnc; const tRest = Date.now();
  const slim = slimEnc(ctx, enc);
  const build = opts.build || (fs.existsSync(path.join(ROOT, 'build-id.txt')) ? fs.readFileSync(path.join(ROOT, 'build-id.txt'), 'utf8').trim() : '');
  let inSig = opts.inSig || '';
  if (!inSig && opts.inSigOf) inSig = opts.inSigOf({ tip: opts.tip, rows: rows, hashes: hashes, dex: dex });
  const key = rsig + '|' + inSig + '|[]';
  const compress = opts.compress !== false;
  let rootMeta, fileMeta;
  if (opts.outDir) {
    fs.mkdirSync(opts.outDir, { recursive: true });
    const spilled = spillEnc(opts.outDir, enc, '', compress);
    rootMeta = spilled.root; fileMeta = spilled.files;
  } else {
    const rootD = describeValue(enc.root); enc.root = null; rootMeta = { url: 'root.json', bytes: rootD.bytes, sha256: rootD.sha256 };
    fileMeta = [];
    for (let i = 0; i < enc.parts.length; i++) {
      const d = describeValue(enc.parts[i]); enc.parts[i] = null;
      fileMeta.push({ i: i, url: 'part-' + String(i).padStart(3, '0') + '.json', bytes: d.bytes, sha256: d.sha256 });
    }
  }
  const manifest = { v: 1, format: slim ? 'ws3-json' : 'ws2-json', slim: slim ? 1 : 0, rsig: rsig, build: build, tip: opts.tip, tipHash: (hashes && hashes[opts.tip]) || '', ops: '[]', inSig: inSig, key: key,
    n: enc.n, parts: fileMeta.length, root: rootMeta, files: fileMeta,
    digest: digest, builtAt: new Date().toISOString(), replayMs: Date.now() - t0, maxRss: maxRss,
    build2: { resumedFrom: resumedFrom, why: resumedFrom != null ? 'resumed' : resumeWhy, fullAt: new Date(fullAt).toISOString(), ms: T2 } };
  if (checkpoint) manifest.checkpoint = checkpoint;
  /* Paged grave index (display only). Same replayed world, compact rows, one shard per 2,000 graves.
   * Cemetery pages fetch a page from /xp/v1/graves. This does not change the world digest or the rules. */
  /* test rigs only (tools/layout-check/rig.js --giant): change the world the view files are written from (never the digest or checkpoint) */
  if (opts.mutate && world) opts.mutate(world, ctx);
  if (opts.outDir && world && opts.views !== false) {
    try {
      const graves = require('./graves');
      const grow = graves.fromWorld(ctx, world, opts.tip);
      const gmeta = graves.writeIndex(path.join(opts.outDir, 'graves'), grow, { tip: opts.tip });
      manifest.graves = { dead: gmeta.dead, shards: gmeta.shards, counts: 'graves/counts.json' };
    } catch (e) { console.error('graves index: ' + String(e && e.message || e).split('\n')[0]); }
    try {
      const split = require('./split');
      manifest.view = await split.write(path.join(opts.outDir, 'view'), world, { tip: opts.tip, rsig: rsig, ctx: ctx, rows: rows });
    } catch (e) { console.error('split view: ' + String(e && e.message || e).split('\n')[0]); }
    try {
      const shop = require('./split').writeShop(path.join(opts.outDir, 'view'), world, { tip: opts.tip, rsig: rsig, ctx: ctx, orders: (dexIn && dexIn.orders) || [] });
      if (manifest.view) manifest.view.shop = shop.file;
    } catch (e) { console.error('shop view: ' + String(e && e.message || e).split('\n')[0]); }
  }
  T2.write = Date.now() - tRest;
  if (rdir) { try { commitResume(rdir); } catch (e) { console.error('resume copy not kept: ' + String(e && e.message || e).slice(0, 120)); } }
  if (opts.outDir) {
    fs.writeFileSync(path.join(opts.outDir, 'manifest.json'), JSON.stringify(manifest));
    prune(path.dirname(path.dirname(opts.outDir)), rsig);
  }
  manifest.maxRss = maxRss;
  return { manifest: manifest, rsig: rsig, enc: opts.keepEnc ? enc : null, maxRss: maxRss };
  } finally { clearInterval(memT); }
}
function prune(worldRoot, rsig) {
  if (!worldRoot || !fs.existsSync(worldRoot)) return;
  const sigs = fs.readdirSync(worldRoot).filter(n => /^r[0-9a-f]{32}$/.test(n));
  sigs.sort((a, b) => fs.statSync(path.join(worldRoot, b)).mtimeMs - fs.statSync(path.join(worldRoot, a)).mtimeMs);
  const keep = new Set(sigs.slice(0, 2)); keep.add(rsig);
  sigs.forEach(s => { if (!keep.has(s)) fs.rmSync(path.join(worldRoot, s), { recursive: true, force: true }); });
  /* Nov 28 2026: one world is ~770 MB on disk at 215k pets (raw + .gz + .br), and the server's disk had 8.4 GB free while it kept 6
   * worlds for each of 2 rules signatures (~9 GB). The previous rules' pages only need that rules' newest world (its per-rsig
   * latest.json names it), so it keeps 2; the current rules keep 6 for pages still reading the last few builds. */
  for (const s of keep) { const dir = path.join(worldRoot, s); if (!fs.existsSync(dir)) continue;
    const tips = fs.readdirSync(dir).filter(n => /^\d+$/.test(n)).sort((a, b) => +b - +a);
    tips.slice(s === rsig ? 6 : 2).forEach(t => fs.rmSync(path.join(dir, t), { recursive: true, force: true }));
    /* Dec 2 2026: the saved resume world (resumeDir) only helps the current rules' next build; the previous rules' copy is dead weight */
    if (s !== rsig) ['resume', 'resume.next'].forEach(r => fs.rmSync(path.join(dir, r), { recursive: true, force: true })); }
}
function chainInSig(rows, hashes, tip, dex) {
  const src = fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8');
  const ctx = { window: { V2Rules: { replay() { return { pets: [] }; } }, LiveEngine: { RealCore: {}, CFG: { isMainnet: true, asset: 'XCPETS' } }, addEventListener() {} },
    document: { getElementById() { return null; }, currentScript: { src: 'https://x/js/v2-chain.js?v=abcdef1234' }, hidden: true, addEventListener() {}, querySelector() { return null; }, createElement() { return {}; }, scripts: [] },
    location: { search: '' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    setInterval() { return 0; }, setTimeout() { return 0; }, clearTimeout() {}, URLSearchParams, console };
  ctx.window.window = ctx.window; vm.createContext(ctx); vm.runInContext(src, ctx, { filename: 'js/v2-chain.js' });
  return ctx.window.V2Mock.inSigOf({ tip: tip, rows: rows, hashes: hashes, dex: dex || undefined });
}
/* the builder's largest JavaScript heap so far (health shows it next to its cap, so a world outgrowing the cap is seen before a build fails) */
const HEAP = { peak: 0 };
function heapPeak() { return HEAP.peak; }
if (require.main === module) {
  const hp = setInterval(() => { const u = process.memoryUsage().heapUsed; if (u > HEAP.peak) HEAP.peak = u; }, 250); if (hp.unref) hp.unref();
  const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
  const raw = JSON.parse(fs.readFileSync(opt('--state'), 'utf8'));
  const view = require('./answer').pageInputs(raw);
  const out = opt('--out');
  buildSnapshot({ rows: view.rows, hashes: view.hashes, tip: view.tip, dex: view.dex, outDir: out, compress: !A.includes('--no-compress'), inSigOf: o => chainInSig(o.rows, o.hashes, o.tip, o.dex) }).then(r => {
    process.stdout.write(JSON.stringify({ rsig: r.rsig, tip: r.manifest.tip, inSig: r.manifest.inSig, digest: r.manifest.digest, parts: r.manifest.parts, replayMs: r.manifest.replayMs, peakMB: Math.round((r.maxRss || 0) / 1048576), heapPeakMB: Math.round(heapPeak() / 1048576) }) + '\n');
  }).catch(e => { console.error(String(e && e.stack || e).split('\n')[0]); process.exit(1); });
}
module.exports = { buildSnapshot, rulesSig, loadBytes, workerFns, replayWorld, encodeWorld, jsonPart, chainInSig, RULES, prune, loadRules, loadResume };
