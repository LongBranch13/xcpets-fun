#!/usr/bin/env node
'use strict';
/* xcpets-sync. Listens on loopback; Caddy publishes it.
 *   node tools/sync-server/index.js
 *   XP_UPSTREAMS   comma-separated Core /v2 bases. Default: the two public Core nodes.
 *                  A loopback read proxy may be listed first. Its address stays in the environment.
 *   XP_PORT        listen port (default 8787)
 *   XP_DATA        snapshots and state (default a temp directory)
 *   XP_BOOT_CACHE  optional boot.json used as the hash and sale base, the same way the feed does
 *   XP_SNAPSHOT=0  do not build a pet-world snapshot
 *   XP_SNAPSHOT_EVERY  build when the published snapshot is at least this many blocks behind (default 6)
 *   XP_SNAPSHOT_HEAP   Node heap cap in MB for the builder (default 2560; Nov 28 2026 a build at 215k pets peaked at 1,307 MB, 85% of the old 1536).
 *                  A smaller value is raised to the default: the server's own settings still said 1536 from the 4 GB days, so the new
 *                  default never reached the builder (server-repair log, Nov 28 2026). XP_SNAPSHOT_HEAP_EXACT=1 uses the value as given.
 *   XP_SNAPSHOT_MAX_MIN  stop a build that runs longer than this many minutes (default 30) so one hung build can't stop every later one
 *   XP_FETCH_MS    per-request upstream timeout in ms, body included (default 15000)
 *   XP_TICK_MAX_MIN  a follow step (one tick) that runs longer than this many minutes is stuck: the service writes stall.json and
 *                  exits so systemd starts it again (default 10). Nov 23 2026: one tick hung for hours and nothing noticed.
 *   XP_RULES_BASE  optional http(s) prefix for rule-file bytes. Default: this repo.
 *   XP_RULES_FOLLOW=0  do not follow main (see rules-follow.js). By default the world builder runs from a copy of main's
 *                  files that this service downloads itself, so a rules change on main reaches the server without anyone logging in.
 *   XP_RULES_EVERY_S   how often to ask GitHub whether main moved (default 180)
 *   XP_CHECK_ADVANCE=0  reload the check service's world for every new block instead of applying only the new burns (Nov 25 2026);
 *                  XP_CHECK_ADVANCE_MAX (default 12) is the most blocks one advance may apply.
 *   XP_CHECK=0     do not run the burn check service (checker.js). XP_CHECK_HEAP (MB, default 2048; a smaller value is raised to it)
 *                  caps its heap; XP_CHECK_NEED (MB, default 1500) is the free memory it needs before it starts. Nov 28 2026 at 215k pets
 *                  the checker's world used up to 1,089 MB of heap after a few new blocks (78% of the old 1400 cap) and 1.27 GB in all. */
const fs = require('fs'), path = require('path'), http = require('http'), { spawn, fork } = require('child_process'), os = require('os');
const { upstreams, hostKind, scrub, bootSync, PUBLIC, ROOT } = require('./client');
const { blank, tick, singleFlight } = require('./follow');
const { createServer } = require('./server');
const { pageInputs } = require('./answer');
const { timedFetch, FETCH_MS } = require('./net');
const LIM = require('../lib/core-limiter');
const { follower } = require('./rules-follow');
function chainFns(root) {
  const vm = require('vm');
  const ctx = { window: { V2Rules: { replay() { return { pets: [] }; } }, LiveEngine: { RealCore: {}, CFG: { isMainnet: true, asset: 'XCPETS', mempoolApi: 'https://mempool.space/api' } }, addEventListener() {} },
    document: { getElementById() { return null; }, currentScript: null, hidden: true, addEventListener() {}, querySelector() { return null; }, createElement() { return {}; }, scripts: [] },
    location: { search: '' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    setInterval() { return 0; }, setTimeout() { return 0; }, clearTimeout() {}, URLSearchParams: global.URLSearchParams, console };
  ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root || ROOT, 'js/v2-chain.js'), 'utf8'), ctx, { filename: 'js/v2-chain.js' });
  return ctx.window.V2Mock;
}
function seedHashes() {
  const vm = require('vm'); const ctx = { window: {} }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), ctx);
  return ctx.window.XCPETS_BLOCK_HASHES || {};
}
function makeIo(bases) {
  const raw = (u, o) => timedFetch(u, o, FETCH_MS);
  const limited = LIM.makeFetch(raw, { conc: +(process.env.XP_CONC || 1), rps: +(process.env.XP_RPS || 2), timeoutMs: FETCH_MS, match: u => bases.some(b => String(u).indexOf(b) === 0) });
  let lastKind = hostKind(bases[0]), pin = -1;
  /* Dec 2 2026 audit (B1/B3): one node per follow step. beginStep() forgets the pin; the first base that answers is asked first for the
   * rest of the step, so the tip and the burn pages come from one node unless it fails. A 404 on a read that must have rows
   * ({ need: true }: the burn list) is that node failing, so the next base is asked; elsewhere a 404 stays an empty answer, marked
   * notFound so a caller can tell it from a real empty list. */
  function beginStep() { pin = -1; }
  async function getJson(pathname, opts) { let last = 'failed'; const need = !!(opts && opts.need);
    const order = bases.map((b, i) => i); if (pin > 0) { order.splice(pin, 1); order.unshift(pin); }
    for (const i of order) { const base = bases[i]; try { const r = await limited(base + pathname);
      if (r.status === 404) { if (need) { last = '404'; continue; } return { result: [], notFound: true }; }
      if (!r.ok) { last = String(r.status); continue; } const j = await r.json(); lastKind = hostKind(base); if (pin < 0) pin = i; return j; } catch (e) { last = 'down'; } }
    throw new Error('upstream ' + last); }
  /* Dec 2 2026 audit (B4): a block hash decides every roll, so the server now takes one the way pages do (rjs/chain.js): Bitcoin
   * proof of work (16 leading zero nibbles) and two independent sources that agree. mempool.space and the Counterparty node are
   * asked together; blockstream.info breaks a tie or stands in for a source that did not answer. */
  const powOk = h => /^0{16}[0-9a-f]{48}$/.test(h || '');
  async function textHash(u) { try { const r = await timedFetch(u, {}, FETCH_MS); if (!r.ok) return null; const t = (await r.text()).trim(); return powOk(t) ? t : null; } catch (e) { return null; } }
  async function cpHash(n) { try { const j = await getJson('/blocks/' + n); const h = j && j.result && j.result.block_hash; return powOk(h) ? h : null; } catch (e) { return null; } }
  async function hashOf(n) {
    const [a, b] = await Promise.all([textHash('https://mempool.space/api/block-height/' + n), cpHash(n)]);
    if (a && a === b) return a;
    const c = await textHash('https://blockstream.info/api/block-height/' + n);
    if (c && (c === a || c === b)) return c;
    throw new Error('missing hash');
  }
  /* Dec 2 2026 audit (B2): up to 5 pages of the node's mempool (every token's burns, 1,000 a page), so spam can't push a player's own
   * waiting burn off the list the pages' check before signing reads. */
  async function mempool() { const P = '/mempool/events/ASSET_DESTRUCTION?limit=1000'; let ev = [], cur = null; const seen = {};
    for (let k = 0; k < 5; k++) { const j = await getJson(P + (cur != null ? '&cursor=' + encodeURIComponent(cur) : '')); const res = (j && j.result) || []; ev = ev.concat(res);
      cur = j && j.next_cursor; if (cur == null || !res.length || seen[cur]) break; seen[cur] = 1; }
    return bootSync().mempoolOf(ev, 'XCPETS'); }
  async function mempoolHeight() { const r = await timedFetch('https://mempool.space/api/blocks/tip/height', {}, FETCH_MS); const t = await r.text(); const n = parseInt(t, 10); return n > 0 ? n : 0; }
  return { getJson, hashOf, mempool, mempoolHeight, beginStep, upstreamOf: () => lastKind };
}
/* root: where the rule files are read from. The installed repo by default, main's copy once rules-follow.js has one. */
function salesIo(bases, boot, root) {
  root = root || ROOT;
  const vm = require('vm');
  const { getJson, hashOf, mempool, mempoolHeight, beginStep, upstreamOf } = makeIo(bases);
  /* Nov 24 2026: the sales read's global /issuances scan failed on the server on every node ('every Counterparty node failed') while
   * the same read worked from GitHub. Its heavy pages get a longer limit for the headers (XP_SALES_FETCH_MS, default 60 s), and every
   * failed sales request is noted per node (public names only: the public API hosts by name, anything else as 'other') so health
   * shows why (loop.salesNet). */
  const SALES_MS = Math.max(FETCH_MS, +(process.env.XP_SALES_FETCH_MS || 60000));
  const nodeName = u => { try { const h = new URL(u).hostname; return /(^|\.)(counterparty\.io|unspendablelabs\.com|xcpets\.fun)$/.test(h) ? h : 'other'; } catch (e) { return 'other'; } };
  const salesNote = (u, why) => { const k = nodeName(u), n = SALESNET[k] || (SALESNET[k] = { fails: 0 }); n.fails++; n.last = why; n.at = new Date().toISOString(); };
  const limitedFetch = (u, o) => timedFetch(u, o, SALES_MS).then(r => { if (!r.ok) salesNote(u, 'http ' + r.status); return r; },
    e => { salesNote(u, e && e.name === 'TimeoutError' ? (e.what || 'headers') + ' timeout' : String(e && (e.cause && e.cause.code) || e && e.name || 'error').slice(0, 30)); throw e; });
  const wrapped = LIM.makeFetch(limitedFetch, { conc: 1, rps: +(process.env.XP_RPS || 2), timeoutMs: SALES_MS, match: () => true });
  /* the pages' localStorage, in memory. Nov 24 2026: it used to grow for as long as the service ran (every address scan the sales
   * read cached here); past 40 MB of text it now starts empty again, which only costs a re-read. */
  let store = {}, storeChars = 0; const STORE_MAX = 40 * 1048576;
  const ls = { getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { v = String(v); storeChars += v.length - (k in store ? store[k].length : 0); store[k] = v; if (storeChars > STORE_MAX) { store = {}; storeChars = 0; } },
    removeItem: k => { if (k in store) { storeChars -= store[k].length; delete store[k]; } } };
  const win = { console, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'xcpets-sync' },
    setTimeout, clearTimeout, URLSearchParams: global.URLSearchParams, URL: global.URL, TextEncoder, TextDecoder, AbortController: global.AbortController, fetch: wrapped,
    addEventListener() {}, dispatchEvent() { return true; }, CustomEvent: function CustomEvent(type, o) { this.type = type; this.detail = o && o.detail; }, XCPETS_PATIENT: 1, XCPETS_TOUCH_MAX: 400, XCPETS_DEX_MS: 15 * 60 * 1000 };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
  win.window = win; win.self = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  const scripts = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/block-hashes.js', 'js/v2-sales.js'];
  vm.runInContext(fs.readFileSync(path.join(root, 'rjs/config.js'), 'utf8'), ctx, { filename: 'rjs/config.js' });
  /* the game's own node (node.xcpets.fun/v2, the same read path the pages use) is the sales read's last resort (XP_SALES_CACHE=0: off) */
  const salesRead = bases.slice(); if (process.env.XP_SALES_CACHE !== '0' && !salesRead.some(b => /node\.xcpets\.fun/.test(b))) salesRead.push('https://node.xcpets.fun/v2');
  ctx.XCPETS_CONFIG.read = salesRead;
  ctx.XCPETS_CONFIG.composeList = bases.slice(); ctx.XCPETS_CONFIG.compose = bases[bases.length - 1];
  for (const f of scripts) { if (f === 'rjs/config.js') continue; vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); }
  vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', ctx);
  const V = ctx.V2Rules, gates = { fire: V.ACTIVATE_FIRESALE_BLOCK != null ? V.ACTIVATE_FIRESALE_BLOCK : null, quest: V.questGate ? V.questGate() : null, raid: V.raidGate ? V.raidGate() : null };
  if (boot && boot.dex && boot.dexTip && boot.dexHash && ctx.V2Sales && ctx.V2Sales.setBase) ctx.V2Sales.setBase(boot);
  const chain = chainFns(root);
  return { getJson, hashOf, mempool, mempoolHeight, beginStep, gates, seed: ctx.XCPETS_BLOCK_HASHES || seedHashes(), mergeRows: (j, rows, tip) => chain.mergeRows(j, rows, tip),
    normalize: d => ctx.V2Sales && ctx.V2Sales.normalizeDex ? ctx.V2Sales.normalizeDex(d) : d,
    /* the sales read's last token scan, kept in follow-state.json across restarts (js/v2-sales.js mintScanState) */
    /* Dec 2 2026: a verified sale base (the follower's own saved state) so the first step after a restart re-reads only the tokens the
     * newest blocks touched, not every pet token (js/v2-sales.js pickBase: used only when its block hash matches the chain) */
    setBase: b => { try { if (b && b.dex && b.dexTip && b.dexHash && b.dexAssets && ctx.V2Sales && ctx.V2Sales.setBase) { ctx.V2Sales.setBase(b); return true; } } catch (e) { } return false; },
    mintScan: v => { try { return ctx.V2Sales && ctx.V2Sales.mintScanState ? JSON.parse(JSON.stringify(ctx.V2Sales.mintScanState(v)) || 'null') : null; } catch (e) { return null; } },
    loadDex: async (rows, cx) => { if (!V.salesGate || V.salesGate() == null) return null; if (!ctx.V2Sales) throw new Error('sales');
      const d = await ctx.V2Sales.loadDex(rows, { tip: cx.tip, hashes: cx.hashes });
      if (ctx.V2Sales.loadDex.lastAssets) salesIo.assets = ctx.V2Sales.loadDex.lastAssets.slice();
      return d; },
    dexAssets: () => salesIo.assets || [], upstreamOf };
}
/* Heap caps grow with the game (every pet is in every world), so a cap set by hand once must not hold a builder or checker below
 * what today's world needs. A smaller setting is raised to the floor unless <NAME>_EXACT=1. */
const SNAP_HEAP_MIN = 2560, CHECK_HEAP_MIN = 2048;
function heapMB(name, floor) { const v = +(process.env[name] || 0); if (process.env[name + '_EXACT'] === '1' && v > 0) return v; return Math.max(floor, v || 0); }
function readBoot(file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return j && j.tip ? j : null; } catch (e) { return null; } }
function readLatest(dataDir) { try { return JSON.parse(fs.readFileSync(path.join(dataDir, 'world', 'latest.json'), 'utf8')); } catch (e) { return null; } }
/* Nov 22 2026 (never go dark): besides world/latest.json (the newest world), each rules signature keeps its own pointer at
 * world/<rsig>/latest.json. When the rules change, pages that still run the previous rules keep finding the previous world
 * there (and catch up the few newest blocks) instead of rebuilding everything, and pages with the new rules find theirs. */
function writeLatest(dataDir, latest) {
  const body = JSON.stringify(latest), dirs = [path.join(dataDir, 'world'), path.join(dataDir, 'world', latest.rsig)];
  /* the per-rsig pointer first, so a page never sees latest.json name a world whose own pointer is missing */
  for (const d of dirs.reverse()) { fs.mkdirSync(d, { recursive: true }); const f = path.join(d, 'latest.json'); fs.writeFileSync(f + '.tmp', body); fs.renameSync(f + '.tmp', f); }
}
/* see main(): restart for new rules only once their world is built (or it can't be: no rsig change, follower not ready or failing,
 * a build failed since, or waited too long) and never during a build */
const RSIG_SEEN = new Map();
function rulesRestartDue(o) {
  if (!o.wanted || startSnapshot.running) return false;
  const st = o.state || {}, now = o.now || Date.now();
  if (!o.rsig) return true;
  /* the rules signature did not change (only other builder files did): nothing for the site to deploy, restart now */
  if (o.from ? o.from === o.rsig : (st.world && st.world.rsig === o.rsig)) return true;
  if ((st.world && st.world.rsig === o.rsig) || hasRsigWorld(o.dataDir, o.rsig)) {
    /* Dec 2 2026 (rules-merge rehearsal: 112-124 s with no burn check, budget 120): the site deploys the new rules 1-3 min AFTER their
     * world is published, and the new process needs ~1-1.5 min to load its check. Restarting the moment the world appeared left the
     * pages still on the old rules with no check for the whole deploy wait. Waiting XP_RULES_RESTART_LEAD_S (45 s) first lets the new
     * check come up about when the site switches, so the gap is about one check load, not a deploy plus a load. */
    const lead = Math.max(0, +(process.env.XP_RULES_RESTART_LEAD_S || 45)) * 1000;
    if (!RSIG_SEEN.has(o.rsig)) RSIG_SEEN.set(o.rsig, now);
    return now - RSIG_SEEN.get(o.rsig) >= lead;
  }
  if (!st.ready || LOOP.errorRun >= 3 || (startSnapshot.failAt && startSnapshot.failAt > o.at)) return true;
  return now - o.at > Math.max(5, +(process.env.XP_RULES_RESTART_WAIT_MIN || 40)) * 60000;
}
function hasRsigWorld(dataDir, rsig) { try { const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'world', rsig, 'latest.json'), 'utf8')); return !!(j && j.rsig === rsig && j.tip); } catch (e) { return false; } }
function backfillRsigLatest(dataDir) {
  const latest = readLatest(dataDir); if (!latest || !/^r[0-9a-f]{32}$/.test(latest.rsig || '')) return;
  const f = path.join(dataDir, 'world', latest.rsig, 'latest.json');
  try { if (!fs.existsSync(f) && fs.existsSync(path.join(dataDir, 'world', latest.rsig))) fs.writeFileSync(f, JSON.stringify(latest)); } catch (e) { }
}
/* Nov 22 2026: the published world stopped at 977,059 for hours while the follower stayed current. A build that hangs kept
 * startSnapshot.running true forever, and a build that failed left its pending-<tip> folder behind on every retry (10 min apart),
 * which can fill the disk so every later build fails too. Now: a build is stopped after XP_SNAPSHOT_MAX_MIN, leftover pending
 * folders are removed before each build and after a failed one, the exit handler can't throw, and /xp/v1/health shows the
 * builder's state (numbers only). */
function snapState() { const S = startSnapshot; return { running: !!S.running, runningSec: S.running && S.startedAt ? Math.round((Date.now() - S.startedAt) / 1000) : 0,
  code: S.code || null, fails: S.fails || 0, lastExit: S.lastExit || null, lastOkAt: S.okAt || null, lastFailAt: S.failAt ? new Date(S.failAt).toISOString() : null, killed: S.killed || 0, freeMB: freeMB(S.dir),
  heapCapMB: S.heapCap || null, lastPeakMB: S.peakMB || null, lastHeapPeakMB: S.heapPeakMB || null }; }
function freeMB(dir) { try { const st = fs.statfsSync(dir || os.tmpdir()); return Math.floor(st.bavail * st.bsize / 1048576); } catch (e) { return null; } }
function clearPending(dataDir) { const root = path.join(dataDir, 'world'); try { fs.readdirSync(root).filter(n => /^pending-\d+$/.test(n)).forEach(n => fs.rmSync(path.join(root, n), { recursive: true, force: true })); } catch (e) { } }
function snapDone(code, out, why) { const S = startSnapshot; S.running = false; clearTimeout(S.timer); S.timer = null;
  if (code === 0) return; S.failAt = Date.now(); S.fails = (S.fails || 0) + 1; S.lastExit = why || ('exit ' + code); try { fs.rmSync(out, { recursive: true, force: true }); } catch (e) { } }
function startSnapshot(state, dataDir, codeDir) {
  if (startSnapshot.running) return; startSnapshot.running = true; startSnapshot.startedAt = Date.now(); startSnapshot.dir = dataDir;
  clearPending(dataDir);
  const st = path.join(dataDir, 'state.json');
  fs.mkdirSync(dataDir, { recursive: true });
  const view = pageInputs(state);
  fs.writeFileSync(st, JSON.stringify({ rows: view.rows, hashes: view.hashes, tip: view.tip, dex: view.dex, gates: view.gates }));
  const out = path.join(dataDir, 'world', 'pending-' + state.tip);
  /* main's copy of the builder when rules-follow.js has one, else the installed one */
  const snapJs = codeDir && fs.existsSync(path.join(codeDir, 'tools', 'sync-server', 'snapshot.js')) ? path.join(codeDir, 'tools', 'sync-server', 'snapshot.js') : path.join(__dirname, 'snapshot.js');
  startSnapshot.code = snapJs === path.join(__dirname, 'snapshot.js') ? 'installed' : 'main';
  const args = [snapJs, '--state', st, '--out', out];
  if (process.env.XP_SNAPSHOT_COMPRESS === '0') args.push('--no-compress');
  const heap = String(heapMB('XP_SNAPSHOT_HEAP', SNAP_HEAP_MIN)); startSnapshot.heapCap = +heap;
  const nodeArgs = ['--max-old-space-size=' + heap, ...args];
  const cmd = process.platform === 'win32' ? null : 'nice';
  const child = cmd ? spawn(cmd, ['-n', '10', process.execPath, ...nodeArgs], { stdio: ['ignore', 'pipe', 'pipe'] }) : spawn(process.execPath, nodeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = ''; child.stdout.on('data', d => { buf += d; });
  const maxMs = Math.max(5, +(process.env.XP_SNAPSHOT_MAX_MIN || 30)) * 60000;
  startSnapshot.timer = setTimeout(() => { startSnapshot.killed = (startSnapshot.killed || 0) + 1; console.error('snapshot: over ' + (maxMs / 60000) + ' min, stopping it'); try { child.kill('SIGKILL'); } catch (e) { } }, maxMs);
  child.stderr.on('data', d => { const s = String(d).trim(); if (s) console.error('snapshot: ' + s.split('\n')[0].slice(0, 180)); });
  child.on('exit', (code, signal) => { if (code !== 0) { snapDone(code, out, signal ? 'signal ' + signal : 'exit ' + code); console.error('snapshot exit ' + (signal || code)); return; }
    try {
      const info = JSON.parse(buf.trim().split('\n').pop());
      const dest = path.join(dataDir, 'world', info.rsig, String(info.tip));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(out, dest);
      const latest = { v: 1, rsig: info.rsig, tip: info.tip, manifest: '/xp/v1/world/' + info.rsig + '/' + info.tip + '/manifest.json', builtAt: new Date().toISOString() };
      writeLatest(dataDir, latest);
      state.world = { ready: true, rsig: info.rsig, tip: info.tip, manifest: latest.manifest };
      if (info.peakMB) startSnapshot.peakMB = info.peakMB; if (info.heapPeakMB) startSnapshot.heapPeakMB = info.heapPeakMB;
      snapDone(0, out); startSnapshot.failAt = 0; startSnapshot.fails = 0; startSnapshot.lastExit = null; startSnapshot.okAt = latest.builtAt;
    } catch (e) { snapDone(1, out, 'publish failed: ' + String(e && e.code || 'error')); console.error('snapshot publish failed: ' + String(e && e.message || e).slice(0, 160)); } });
  child.on('error', () => { snapDone(1, out, 'spawn failed'); if (!cmd) return;
    startSnapshot.running = true; startSnapshot.failAt = 0;
    const c2 = spawn(process.execPath, nodeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    c2.stdout.on('data', d => { buf += d; });
    c2.stderr.on('data', d => { const s = String(d).trim(); if (s) console.error('snapshot: ' + s.split('\n')[0].slice(0, 180)); });
    c2.on('exit', (code, signal) => { snapDone(code, out, signal ? 'signal ' + signal : 'exit ' + code); }); });
}
/* Burn check service (checker.js, Nov 23 2026). It holds the newest world between builds and answers POST /xp/v1/check.
 * Memory: a loaded world is about 0.9 GB (1.1 GB while loading), so it never runs during a world build (stopped first, started
 * again after) and only starts when the machine and this service's memory limit both have XP_CHECK_NEED MB to spare. */
function memInfo() {
  /* mainMB: this process alone (the follower and the web answers); swapMB: the service's memory in swap; zip: packed answers kept (server.js) */
  const out = { availMB: null, svcMB: null, anonMB: null, limitMB: null, mainMB: Math.round(process.memoryUsage().rss / 1048576), swapMB: null, zip: null };
  try { const z = require('./server').zipStats; out.zip = { hits: z.hits, packs: z.packs, MB: Math.round(z.bytes / 1048576) }; } catch (e) { }
  try { const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); if (m) out.availMB = Math.floor(+m[1] / 1024); } catch (e) { out.availMB = Math.floor(os.freemem() / 1048576); }
  try {
    const cg = (/^0::(.*)$/m.exec(fs.readFileSync('/proc/self/cgroup', 'utf8')) || [])[1];
    if (cg) {
      const dir = path.join('/sys/fs/cgroup', cg);
      const cur = +fs.readFileSync(path.join(dir, 'memory.current'), 'utf8'); if (cur > 0) out.svcMB = Math.floor(cur / 1048576);
      /* memory.current also counts the file cache (world files just written or served), which the kernel drops first when the service
       * nears its limit. The room the check service needs is measured against the memory the processes really hold (anon). */
      try { const a = /^anon (\d+)$/m.exec(fs.readFileSync(path.join(dir, 'memory.stat'), 'utf8')); if (a) out.anonMB = Math.floor(+a[1] / 1048576); } catch (e) { }
      try { const sw = +fs.readFileSync(path.join(dir, 'memory.swap.current'), 'utf8'); if (sw >= 0) out.swapMB = Math.floor(sw / 1048576); } catch (e) { }
      for (const f of ['memory.max', 'memory.high']) { const v = fs.readFileSync(path.join(dir, f), 'utf8').trim(); if (/^\d+$/.test(v)) { const mb = Math.floor(+v / 1048576); out.limitMB = out.limitMB == null ? mb : Math.min(out.limitMB, mb); } }
    }
  } catch (e) { }
  return out;
}
const CK = { proc: null, state: process.env.XP_CHECK === '0' ? 'off' : 'idle', tip: 0, manifest: '', busy: false, loads: 0, fails: 0, crashes: 0, lastMs: 0, rssMB: 0, why: '', seq: 0, pend: new Map(), restAt: 0,
  hashAt: '', advances: 0, advFails: 0, advMs: 0 };
function ckInfo() { return { state: CK.state, tip: CK.tip, loads: CK.loads, fails: CK.fails, crashes: CK.crashes, loadSec: Math.round(CK.lastMs / 100) / 10, rssMB: CK.rssMB, why: CK.why || null,
  advances: CK.advances, advFails: CK.advFails, advanceSec: Math.round(CK.advMs / 100) / 10, adopts: CK.adopts || 0, duringBuild: !!(CK.duringBuild && startSnapshot.running), mine: MINE.stat }; }
function ckStop(why) {
  if (CK.proc) { try { CK.proc.kill('SIGKILL'); } catch (e) { } }
  CK.proc = null; CK.busy = false; CK.tip = 0; CK.manifest = ''; CK.rssMB = 0; CK.rsig = ''; CK.duringBuild = false; MINE.clear(); if (CK.state !== 'off') { CK.state = why || 'idle'; }
  CK.pend.forEach(fn => fn({ ok: false, error: 'stopped' })); CK.pend.clear();
}
function ckStart() {
  const heap = String(heapMB('XP_CHECK_HEAP', CHECK_HEAP_MIN));
  const child = fork(path.join(__dirname, 'checker.js'), [], { execArgv: ['--expose-gc', '--max-old-space-size=' + heap], stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  CK.proc = child; CK.state = 'starting';
  child.stderr.on('data', d => { const s = String(d).trim(); if (s) console.error('check: ' + s.split('\n')[0].slice(0, 160)); });
  child.on('message', m => {
    if (!m || child !== CK.proc) return;
    /* a new block applied to the world in memory (checker.js advance); a failed one loads the checkpoint again on the next tick */
    if (m.cmd === 'advanced') { CK.busy = false; CK.rssMB = m.rssMB || CK.rssMB;
      if (m.ok) { CK.tip = m.tip; CK.hashAt = CK.pendFp || ''; CK.advances++; CK.advMs = m.ms || 0; CK.state = 'ready'; } else { CK.advFails++; CK.tip = 0; CK.manifest = ''; CK.hashAt = ''; CK.state = 'loading'; CK.why = 'advance: ' + String(m.error || '').slice(0, 50); } return; }
    if (m.cmd === 'loaded') { CK.busy = false; CK.rssMB = m.rssMB || 0;
      if (m.ok) { CK.tip = m.tip; CK.hashAt = CK.pendFp || ''; CK.loads++; CK.crashes = 0; CK.lastMs = m.ms || 0; CK.state = 'ready'; CK.why = ''; CK.rsig = CK.pendRsig || ''; CK.loadedAt = Date.now(); } else { CK.fails++; CK.tip = 0; CK.manifest = ''; CK.state = 'failed'; CK.why = String(m.error || '').slice(0, 60); CK.restAt = Date.now(); } return; }
    if (m.cmd === 'mem') { if (m.rssMB) CK.rssMB = m.rssMB; return; }
    if (m.cmd === 'checked' || m.cmd === 'shopped' || m.cmd === 'carded' || m.cmd === 'mined' || m.cmd === 'placed') { const fn = CK.pend.get(m.id); if (fn) { CK.pend.delete(m.id); fn(m); } }
  });
  child.on('exit', (code, sig) => { if (child !== CK.proc) return; CK.crashes++; CK.why = sig ? 'signal ' + sig : 'exit ' + code; CK.restAt = Date.now(); ckStop('crashed'); });
  child.on('error', () => { if (child !== CK.proc) return; CK.crashes++; CK.restAt = Date.now(); ckStop('crashed'); });
}
/* What the checker's world was built from up to block `tip`: the burns (all counted, the last 30 blocks by tx) and the block hashes of
 * those 30 blocks. A reorg or a re-read that changes any of it no longer matches, so the checker loads again instead of advancing. */
function ckFp(state, tip) {
  const h = require('crypto').createHash('sha1'); let n = 0;
  for (const r of state.rows || []) { if (!r || !(r.block_index <= tip)) continue; n++; if (r.block_index > tip - 30) h.update(r.block_index + ':' + (r.tx_hash || '') + ':' + (r.tx_index != null ? r.tx_index : '') + ';'); }
  const hs = state.hashes || {}; for (let b = tip - 29; b <= tip; b++) if (hs[b]) h.update(b + '=' + hs[b] + ';');
  return n + ':' + h.digest('hex');
}
/* every sync tick: keep the check service's world at the follower's tip, or keep it stopped */
/* Nov 28 2026 (Jake: "why can't the game always be on the latest block?"): the check service used to stop for every world build (every 6
 * blocks, several minutes) and load the new world from disk after it (tens of seconds). In those gaps every burn fell back to the slow
 * check on the player's own device ("Getting burns ready… 75%") and open pages got no new blocks. That stop dates from the 4 GB server.
 * On the 8 GB server a build (~1.3 GB at its peak) and the check service (~1.3 GB) fit together under the service's limit, so the check
 * service now keeps running through a build when there is room for the builder's last peak plus a margin, and is stopped only when memory
 * gets tight while the build runs. XP_CHECK_DURING_BUILD=0 restores the old stop. */
function ckBuildRoom() {
  if (process.env.XP_CHECK_DURING_BUILD === '0' || !CK.proc || CK.state !== 'ready') return false;
  const m = memInfo(), need = Math.max(1600, startSnapshot.peakMB || 0) + (+(process.env.XP_BUILD_MARGIN || 600));
  const held = m.anonMB != null ? m.anonMB : m.svcMB, roomSvc = m.limitMB != null && held != null ? m.limitMB - held : Infinity;
  return (m.availMB == null || m.availMB >= need) && roomSvc >= need;
}
/* while a build runs: the memory left for both. Under XP_BUILD_FLOOR MB (default 400) the check service makes room for the build. */
function ckBuildTight() {
  const m = memInfo(), floor = +(process.env.XP_BUILD_FLOOR || 400);
  const held = m.anonMB != null ? m.anonMB : m.svcMB, roomSvc = m.limitMB != null && held != null ? m.limitMB - held : Infinity;
  return (m.availMB != null && m.availMB < floor) || roomSvc < floor;
}
/* how often the check service drops its advanced world and loads the newest published world again anyway (hours), so a world that has
 * only ever been advanced is checked against a fresh replay now and then */
function ckReloadMs() { return Math.max(1, +(process.env.XP_CHECK_RELOAD_H || 6)) * 3600e3; }
/* Dec 2 2026 (rules-merge rehearsal): while a restart for new rules is waiting, the check runs the rules this process started with
 * (bootCode) and must keep following their world (world/<rsig>/latest.json). It used to follow world/latest.json, so the moment the new
 * rules' world was published it threw its own world away and loaded the new one with the old rules: no answers (and wrong ones) until the
 * restart. pin = the rules signature of the world this process was on when the restart became wanted. */
function ckLatest(dataDir, pin) {
  if (pin) { try { const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'world', pin, 'latest.json'), 'utf8')); if (j && j.rsig === pin && j.tip) return j; } catch (e) { } }
  return readLatest(dataDir);
}
function ckTick(state, dataDir, codeDir, pin) {
  if (CK.state === 'off') return;
  if (startSnapshot.running) {
    if (!CK.proc) { CK.state = 'paused'; return; }
    if (CK.state !== 'ready' || ckBuildTight() || process.env.XP_CHECK_DURING_BUILD === '0') { ckStop('paused'); return; }
    CK.duringBuild = true;
  }
  const latest = ckLatest(dataDir, pin);
  if (!latest || !latest.rsig || !latest.tip || !state.ready || state.lag >= 2) return;
  /* after a failure or a crash, wait 10 minutes (and after 3 crashes in a row, an hour) before trying again */
  const rest = CK.crashes >= 3 ? 3600e3 : 600e3;
  if ((CK.state === 'failed' || CK.state === 'crashed') && Date.now() - CK.restAt < rest) return;
  if (!CK.proc) {
    const need = +(process.env.XP_CHECK_NEED || 1500), m = memInfo();
    const held = m.anonMB != null ? m.anonMB : m.svcMB, roomSvc = m.limitMB != null && held != null ? m.limitMB - held : Infinity;
    if ((m.availMB != null && m.availMB < need) || roomSvc < need) { CK.state = 'low-memory'; CK.why = 'free ' + m.availMB + ' MB, held ' + held + ' MB, service room ' + (roomSvc === Infinity ? '-' : roomSvc) + ' MB'; return; }
    ckStart();
  }
  if (CK.busy) return;
  /* the checker's own memory, read again once a minute (its load and advance answers were the only reading, so health could show an
   * hour-old number) */
  if (CK.state === 'ready' && Date.now() - (CK.memAt || 0) > 60000) { CK.memAt = Date.now(); try { CK.proc.send({ cmd: 'mem' }); } catch (e) { } }
  /* a new world was published with the same rules while this world kept up block by block (same burns and block hashes under its tip):
   * it is the same world (advance = full replay, tools/server-check-test.js), so it is taken over without loading it from disk. A full
   * load still happens for new rules, a reorg or re-read under the tip, an advance that failed, and every XP_CHECK_RELOAD_H hours. */
  if (CK.state === 'ready' && CK.manifest !== latest.manifest && CK.rsig && CK.rsig === latest.rsig && CK.tip >= latest.tip && CK.hashAt && ckFp(state, CK.tip) === CK.hashAt &&
    !startSnapshot.running && Date.now() - (CK.loadedAt || 0) < ckReloadMs() && process.env.XP_CHECK_ADOPT !== '0') { CK.manifest = latest.manifest; CK.adopts = (CK.adopts || 0) + 1; }
  if (CK.manifest === latest.manifest && CK.tip === state.tip) return;
  const view = pageInputs(state);
  /* Nov 25 2026: same published world, chain moved on by a few blocks, and the block the checker's world ends on is still on the chain
   * (no reorg): apply only the new burns (about 1.5 s) instead of a full load (tens of seconds without answers). */
  const ADV_MAX = +(process.env.XP_CHECK_ADVANCE_MAX || 12);
  if (CK.state === 'ready' && (CK.manifest === latest.manifest || startSnapshot.running) && CK.tip && state.tip > CK.tip && state.tip - CK.tip <= ADV_MAX && CK.hashAt && ckFp(state, CK.tip) === CK.hashAt && process.env.XP_CHECK_ADVANCE !== '0') {
    CK.busy = true; CK.pendFp = ckFp(state, state.tip);
    try { CK.proc.send({ cmd: 'advance', rows: view.rows, hashes: view.hashes, tip: view.tip, dex: view.dex }); } catch (e) { CK.busy = false; ckStop('crashed'); }
    return;
  }
  if (startSnapshot.running) return; /* never a full load while a build holds memory */
  CK.pendFp = ckFp(state, state.tip);
  const worldDir = path.join(dataDir, 'world', latest.rsig, String(latest.tip));
  CK.busy = true; CK.manifest = latest.manifest; CK.pendRsig = latest.rsig; if (CK.state !== 'ready') CK.state = 'loading';
  try { CK.proc.send({ cmd: 'load', codeDir: codeDir || '', worldDir: worldDir, rsig: latest.rsig, rows: view.rows, hashes: view.hashes, tip: view.tip, dex: view.dex, notesFile: path.join(dataDir, 'live-notes.txt') }); }
  catch (e) { CK.busy = false; ckStop('crashed'); }
}
/* Dec 1 2026: after a restart the check service is loaded before a catch-up build starts. A build blocks a full load (both need the
 * memory), so the check used to stay down for the whole build (minutes) after every restart whose world was 6+ blocks behind. When a
 * world for these rules exists, the build waits (at most XP_CHECK_FIRST_MIN, default 5 min, after the start) until the check service has
 * loaded it; the check then advances block by block through the build as usual. New rules (no world for them yet) build at once. */
const BOOT_AT = Date.now();
function ckFirst(state, newRules) {
  if (newRules || CK.loads > 0 || CK.state === 'off' || process.env.XP_CHECK_FIRST === '0') return false;
  if (/^(failed|crashed|low-memory)$/.test(CK.state)) return false;
  if (!state.world || !state.world.tip || !state.world.rsig) return false;
  return Date.now() - BOOT_AT < Math.max(1, +(process.env.XP_CHECK_FIRST_MIN || 5)) * 60000;
}
/* used by POST /xp/v1/check: answers only from a world at the follower's tip, within 2.5 s */
function ckAsk(state, body) {
  return new Promise(res => {
    if (CK.state !== 'ready' || !CK.proc || CK.busy || CK.tip < (state.tip || 0)) { res({ ok: false, error: 'not ready', state: CK.state }); return; }
    const id = ++CK.seq, t = setTimeout(() => { CK.pend.delete(id); res({ ok: false, error: 'slow' }); }, 2500);
    CK.pend.set(id, m => { clearTimeout(t); res(m); });
    try { CK.proc.send({ cmd: 'check', id: id, plans: body.plans, me: body.me, pending: body.pending }); } catch (e) { clearTimeout(t); CK.pend.delete(id); res({ ok: false, error: 'not ready' }); }
  });
}
/* Lean pages (Dec 4 2026, GET /xp/v1/place/<name>, places.js): one screen's data from the check service's world at the follower's tip.
 * The wallet's own burns still in the mempool ride along (the follower already reads them), so the page needs no chain reads of its own
 * and the planner counts them like the check does. */
const PLACE = { asked: 0, ok: 0 };
function ckPlace(state, name, q, me) {
  return new Promise(res => {
    PLACE.asked++;
    if (CK.state !== 'ready' || !CK.proc || CK.busy || CK.tip < (state.tip || 0)) { res({ ok: false, error: 'not ready', state: CK.state }); return; }
    const mp = me ? (state.mempool || []).filter(r => r && r.source === me && typeof r.tag === 'string').slice(0, 200) : [];
    const id = ++CK.seq, t = setTimeout(() => { CK.pend.delete(id); res({ ok: false, error: 'slow' }); }, 5000);
    CK.pend.set(id, m => { clearTimeout(t); const out = Object.assign({}, m); delete out.cmd; delete out.id; if (out.ok) PLACE.ok++;
      out.mempool = mp.map(r => ({ tx: r.tx_hash, tag: r.tag, amount: r.amount })); res(out); });
    try { CK.proc.send({ cmd: 'place', id: id, name: name, q: q, me: me, pending: mp.map(r => r.tag) }); } catch (e) { clearTimeout(t); CK.pend.delete(id); res({ ok: false, error: 'not ready' }); }
  });
}
/* Spam City's order book from the check service's world (GET /xp/v1/shop). One answer per checker world, kept in this process. */
const SHOP = { tip: 0, at: 0, body: null };
function ckShop(state) {
  return new Promise(res => {
    if (CK.state !== 'ready' || !CK.proc || CK.busy || CK.tip < (state.tip || 0)) { res({ ok: false, error: 'not ready', state: CK.state }); return; }
    if (SHOP.body && SHOP.tip === CK.tip && SHOP.loads === CK.loads) { res(SHOP.body); return; }
    const id = ++CK.seq, t = setTimeout(() => { CK.pend.delete(id); res({ ok: false, error: 'slow' }); }, 5000);
    CK.pend.set(id, m => { clearTimeout(t); const out = Object.assign({}, m); delete out.cmd; delete out.id;
      if (out.ok) { SHOP.tip = out.tip; SHOP.loads = CK.loads; SHOP.body = out; } res(out); });
    try { CK.proc.send({ cmd: 'shop', id: id }); } catch (e) { clearTimeout(t); CK.pend.delete(id); res({ ok: false, error: 'not ready' }); }
  });
}
/* Pet share cards (GET /xp/v1/pet/<id>.png, share.js): the check service draws the card from its world (card.js). Any loaded world
 * will do (a card a few blocks old is fine); share.js keeps at most 2 in flight and serves the copy on disk otherwise. */
function ckCard(id) {
  return new Promise(res => {
    if (CK.state !== 'ready' || !CK.proc || CK.busy) { res({ ok: false, error: 'not ready' }); return; }
    const rid = ++CK.seq, t = setTimeout(() => { CK.pend.delete(rid); res({ ok: false, error: 'slow' }); }, 4000);
    CK.pend.set(rid, m => { clearTimeout(t); res(m); });
    try { CK.proc.send({ cmd: 'card', id: rid, pet: id }); } catch (e) { clearTimeout(t); CK.pend.delete(rid); res({ ok: false, error: 'not ready' }); }
  });
}
/* A wallet's pets changed after block `since` (GET /xp/v1/mine, checker.js mine), from the check service's world at the follower's tip.
 * Answers are kept per wallet, block and world (a page asks once per block; HatchBot-sized bursts get the same bytes). */
const MINE = new Map(); MINE.stat = { asked: 0, hits: 0, ok: 0 };
function ckMine(state, me, since) {
  return new Promise(res => {
    MINE.stat.asked++;
    if (CK.state !== 'ready' || !CK.proc || CK.busy || CK.tip < (state.tip || 0)) { res({ ok: false, error: 'not ready', state: CK.state }); return; }
    const key = me + '|' + since + '|' + CK.tip + '|' + CK.loads + '|' + CK.advances, hit = MINE.get(key);
    if (hit) { MINE.stat.hits++; res(hit); return; }
    const id = ++CK.seq, t = setTimeout(() => { CK.pend.delete(id); res({ ok: false, error: 'slow' }); }, 5000);
    CK.pend.set(id, m => { clearTimeout(t); const out = Object.assign({}, m); delete out.cmd; delete out.id;
      /* kept: small answers only (64 of up to 500 pets, a few MB at most) */
      if (out.ok) { MINE.stat.ok++; if ((out.pets || []).length <= 500) { MINE.set(key, out); while (MINE.size > 64) MINE.delete(MINE.keys().next().value); } } res(out); });
    try { CK.proc.send({ cmd: 'mine', id: id, me: me, since: since }); } catch (e) { clearTimeout(t); CK.pend.delete(id); res({ ok: false, error: 'not ready' }); }
  });
}
/* what open pages are told when a block lands (GET /xp/v1/live, server.js): the newest block, and the block the check service's world is at */
function liveInfo(state) { return { tip: state.tip || 0, ck: CK.state === 'ready' ? CK.tip : 0, world: (state.world && state.world.tip) || 0, rsig: (state.world && state.world.rsig) || '' }; }
/* Nov 24 2026 (never freeze): the follow loop's heartbeat. Nov 23 2026 the first follow step after a restart never finished (an
 * upstream answer that stalled mid-body), so the service kept answering health with the boot file's tip, built nothing and logged
 * nothing for hours. Now every step is timed: one that runs past XP_TICK_MAX_MIN writes stall.json and exits, and systemd starts the
 * service again (Restart=always). The published world stays on disk and is served again as soon as the new process listens, which
 * it now does before it loads the rules. Health shows the heartbeat (loop) so outside watchers can tell a frozen follower. */
const SALESNET = {};
const LOOP = { startedAt: Date.now(), starts: [Date.now()], resumedFrom: null, savedTip: 0, runningSince: 0, lastDoneAt: 0, lastOkAt: 0, steps: 0, errors: 0, errorRun: 0, lastError: null, stall: null };
function loopInfo() {
  const now = Date.now();
  return { upSec: Math.round((now - LOOP.startedAt) / 1000), stepSec: LOOP.runningSince ? Math.round((now - LOOP.runningSince) / 1000) : 0,
    lastStepAgoSec: LOOP.lastDoneAt ? Math.round((now - LOOP.lastDoneAt) / 1000) : null, lastOkAgoSec: LOOP.lastOkAt ? Math.round((now - LOOP.lastOkAt) / 1000) : null,
    steps: LOOP.steps, errors: LOOP.errors, errorRun: LOOP.errorRun, fallback: !!LOOP.fallback, lastError: LOOP.lastError, lastStep: LOOP.lastError ? LOOP.lastStep || null : null, lastHint: LOOP.lastError ? LOOP.lastHint || null : null, salesNet: Object.keys(SALESNET).length ? SALESNET : null, waitSec: LOOP.errorRun ? Math.max(0, Math.round((LOOP.lastFailAt + backoffMs() - now) / 1000)) : 0, maxMin: tickMaxMs() / 60000,
    lastStall: LOOP.stall ? { at: LOOP.stall.at, tip: LOOP.stall.tip, sec: LOOP.stall.sec } : null,
    restarts1h: LOOP.starts.filter(t => now - t < 3600e3).length - 1, restarts24h: LOOP.starts.filter(t => now - t < 86400e3).length - 1,
    resumedFrom: LOOP.resumedFrom, heapMB: Math.round(process.memoryUsage().heapUsed / 1048576), heapLimitMB: HEAP_LIMIT_MB };
}
const HEAP_LIMIT_MB = (() => { try { return Math.round(require('v8').getHeapStatistics().heap_size_limit / 1048576); } catch (e) { return null; } })();
/* Nov 24 2026: the service also died of "JavaScript heap out of memory" 9 times in 3.5 hours on Nov 23, and every restart began
 * again from the boot file (the feed's api/boot.json, itself stuck at 977,257), so each new process had the same 30+ block catch-up
 * to do and the restarts looked like one long freeze. Now: every start is recorded (health: restarts1h / restarts24h, so watchers can
 * call a crash loop by its name) and the follower's own state is saved after every new tip, so a restart resumes where it was. */
function recordStart(dataDir) {
  const f = path.join(dataDir, 'starts.json'), now = Date.now();
  let a = []; try { a = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { a = []; }
  a = (Array.isArray(a) ? a : []).filter(t => typeof t === 'number' && now - t < 86400e3).slice(-200); a.push(now);
  try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(a)); fs.renameSync(f + '.tmp', f); } catch (e) { }
  return a;
}
const FOLLOW_KEYS = ['tip', 'tipHash', 'rows', 'hashes', 'dex', 'dexTip', 'dexHash', 'dexAssets', 'mscan'];
function saveFollow(dataDir, state) {
  if (!state.ready || !state.tip || !Array.isArray(state.rows)) return false;
  const o = { v: 1, at: new Date().toISOString() }; FOLLOW_KEYS.forEach(k => { o[k] = state[k]; });
  const f = path.join(dataDir, 'follow-state.json');
  try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(o)); fs.renameSync(f + '.tmp', f); return true; } catch (e) { return false; }
}
function readFollow(dataDir) {
  try { const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'follow-state.json'), 'utf8'));
    return j && j.v === 1 && j.tip > 0 && Array.isArray(j.rows) && j.hashes && typeof j.hashes === 'object' ? j : null; } catch (e) { return null; }
}
function backoffMs() { const b = +(process.env.XP_BACKOFF_BASE_MS || 10000); return LOOP.errorRun ? Math.min(300000, b * Math.pow(2, Math.min(LOOP.errorRun, 6))) : 0; }
function tickMaxMs() { return Math.max(2, +(process.env.XP_TICK_MAX_MIN || 10)) * 60000; }
/* short error codes only (no URLs, no addresses) */
/* Nov 24 2026: after the second repair every step failed with a bare 'error' and nothing outside the server could tell why. Known
 * failures from the sales read (js/v2-sales.js) and plain code faults now get a short public class; anything else stays 'error'. The
 * full message (upstream addresses scrubbed) goes to the journal only. */
const SALES_ERR = /^(new pet tokens could not be read|DEX API busy|DEX API \d+|could not check the chain|bad \w+ reply|bad events|token held on a utxo|no saved sale book|balance check failed|unknown (credit|debit)|send (credit|debit) without a known \w+|node repeated a page cursor|more than \d+ pages|pet token transfers could not be read|could not find a free token name|sales)\b/;
function errCode(e) { const m = String(e && e.message || e || 'error');
  if (/^upstream \w+$|^tip$|^missing hash(es)?$|^burn page cursor$|^burn (read failed|list incomplete|list shrank)$|^timeout after \d+ ms$|^base too old$/.test(m)) return m;
  if (e && e.name === 'TimeoutError') return 'timeout';
  if (e && e.name === 'AbortError') return 'aborted';
  const sm = SALES_ERR.exec(m); if (sm) return 'sales: ' + sm[1].toLowerCase();
  if (e && /^(TypeError|RangeError|ReferenceError|SyntaxError)$/.test(e.name)) return 'code: ' + e.name;
  return 'error'; }
/* A short public hint of the message: no URLs, IPs, onions, addresses or long hex; letters and spaces mostly. For health. */
function errHint(e) { try { return String(e && e.message || e || '').replace(/https?:\/\/\S+/g, '[host]').replace(/\b[a-z2-7]{16,56}\.onion\b/gi, '[onion]')
  .replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, '[ip]').replace(/\b(bc1|tb1)[0-9a-z]{8,}\b/gi, '[addr]').replace(/\b[13][1-9A-HJ-NP-Za-km-z]{25,34}\b/g, '[addr]')
  .replace(/\b[0-9a-f]{32,}\b/gi, '[hex]').replace(/[^\w .,:;()'\-\[\]#/]/g, '').slice(0, 120); } catch (x) { return ''; } }
function errLine(e) { try { return scrub(e).split('\n').slice(0, 3).map(x => x.trim()).join(' | ').replace(/\b[a-z2-7]{16,56}\.onion\b/gi, '[onion]').replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, '[ip]').slice(0, 400); } catch (x) { return ''; } }
function readStall(dataDir) { try { const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'stall.json'), 'utf8')); return j && j.at ? j : null; } catch (e) { return null; } }
function stallCheck(state, dataDir, exit) {
  if (!LOOP.runningSince) return false;
  const sec = Math.round((Date.now() - LOOP.runningSince) / 1000);
  if (sec * 1000 < tickMaxMs()) return false;
  const rec = { at: new Date().toISOString(), tip: state.tip || 0, coreHeight: state.coreHeight || 0, sec: sec };
  try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(path.join(dataDir, 'stall.json'), JSON.stringify(rec)); } catch (e) { }
  console.error('sync: a follow step has run ' + sec + ' s (stuck at tip ' + rec.tip + ', chain ' + rec.coreHeight + '); restarting the service');
  try { ckStop('off'); } catch (e) { }
  (exit || (code => process.exit(code)))(70);
  return true;
}
function main() {
  const bases = upstreams(); const dataDir = process.env.XP_DATA || path.join(os.tmpdir(), 'xcpets-sync');
  const boot = process.env.XP_BOOT_CACHE ? readBoot(process.env.XP_BOOT_CACHE) : null;
  const state = blank(); if (boot && boot.hashes) Object.keys(boot.hashes).forEach(k => { if (+k <= boot.tip - 6) state.hashes[k] = boot.hashes[k]; });
  if (boot && boot.rows && boot.tip) { state.rows = boot.rows; state.tip = boot.tip; state.dex = boot.dex || null; state.dexTip = boot.dexTip || 0; state.dexHash = boot.dexHash || ''; state.dexAssets = boot.dexAssets || []; }
  /* resume from the follower's own saved state when it is newer than the boot file (same fields, same shapes) */
  const saved = readFollow(dataDir);
  if (saved && saved.tip > (state.tip || 0)) {
    state.hashes = {}; Object.keys(saved.hashes).forEach(k => { if (+k <= saved.tip - 6) state.hashes[k] = saved.hashes[k]; });
    state.rows = saved.rows; state.tip = saved.tip; state.dex = saved.dex || null; state.dexTip = saved.dexTip || 0; state.dexHash = saved.dexHash || ''; state.dexAssets = saved.dexAssets || [];
    LOOP.resumedFrom = 'saved'; LOOP.savedTip = saved.tip;
  } else LOOP.resumedFrom = boot && boot.tip ? 'boot' : 'empty';
  LOOP.starts = recordStart(dataDir);
  LOOP.stall = readStall(dataDir);
  console.log('sync: starting at tip ' + (state.tip || 0) + ' (' + LOOP.resumedFrom + '), heap limit ' + HEAP_LIMIT_MB + ' MB, ' + (LOOP.starts.filter(t => Date.now() - t < 3600e3).length - 1) + ' restarts in the last hour');
  { const l0 = readLatest(dataDir); if (l0 && l0.tip) state.world = { ready: true, rsig: l0.rsig, tip: l0.tip, manifest: l0.manifest }; }
  state.loop = loopInfo; state.check = ckInfo; state.mem = memInfo; state.snap = snapState;
  /* listen first: the published world on disk is served again within a second of a restart, before the rules (a few seconds) load */
  const httpd = createServer({ getState: () => state, dataDir: dataDir, check: body => ckAsk(state, body), shop: () => ckShop(state), card: id => ckCard(id),
    mine: (me, since) => ckMine(state, me, since), live: () => liveInfo(state), place: (name, q, me) => ckPlace(state, name, q, me) });
  const port = +(process.env.XP_PORT || 8787);
  httpd.server.listen(port, '127.0.0.1');
  const rules = follower(dataDir);
  const bootCode = rules.dir(); /* the rule files this process loaded; its check service keeps them until the restart for new rules */
  let io0 = null;
  try { io0 = rules.dir() ? salesIo(bases, boot, rules.dir()) : null; } catch (e) { console.error('rules: main copy did not load, using the installed files'); io0 = null; }
  if (!io0) io0 = salesIo(bases, boot);
  state.gates = io0.gates;
  /* Dec 2 2026 (burn check down ~25 min, restart loop at 978,503): the sale base came only from the boot file, which is no longer kept
   * fresh on the server, so the first step after every restart re-read every pet token, hit the public nodes' rate limit (429), ran past
   * the 10-minute stall limit and restarted, again and again. The follower's saved state carries the last verified sale data: use it. */
  if (saved && io0.setBase && io0.setBase(saved)) LOOP.saleBase = saved.dexTip || 0;
  if (saved && saved.mscan && io0.mintScan) { io0.mintScan(saved.mscan); LOOP.mscanTop = saved.mscan.top || 0; }
  const io = Object.assign({}, io0, { upstream: 'public', seed: io0.seed });
  /* Nov 24 2026: after the second never-freeze repair every step failed on the server while the same code followed the chain from the
   * public Counterparty nodes (tools/followprobe.js). When the configured nodes fail 6 steps in a row, the follower reads from the
   * public nodes instead (the same chain and the same checks) and stays there, trying its own nodes again every 30th step. XP_PUBLIC_FALLBACK=0 turns this off. */
  const pubOn = process.env.XP_PUBLIC_FALLBACK !== '0' && bases.join(',') !== PUBLIC.join(',');
  let ioPub = null;
  function pubIo() { if (!ioPub) { let p0 = null; try { p0 = rules.dir() ? salesIo(PUBLIC, boot, rules.dir()) : null; } catch (e) { p0 = null; } if (!p0) p0 = salesIo(PUBLIC, boot); if (saved && p0.setBase) p0.setBase(saved); ioPub = Object.assign({}, p0, { upstream: 'public', seed: p0.seed }); } return ioPub; }
  state.rules = rules.info;
  backfillRsigLatest(dataDir);
  /* After the builder's files changed on main: the gates and the chain merge must come from the new copy too. Nov 22 2026: loading
   * a second rules context in this process (and its sales data) ran the service out of heap within minutes, every time main moved.
   * Now the service restarts itself instead (systemd starts it again and it loads the new copy once), but never during a build. */
  let restartWanted = null, restartRsig = null, restartAt = 0, restartFrom = null;
  function adopt(r) { if (!r || !r.changed) return; if (!restartWanted) { restartAt = Date.now(); restartFrom = state.world && state.world.rsig || null; } restartWanted = r.rsig || 'new files'; restartRsig = r.rsig || null;
    console.log('rules: builder files changed (' + restartWanted + '); restarting the service once the world for them is built and no build runs'); }
  /* Dec 1 2026 (HatchBot: "the burn check is down", ~15 min after every rules merge): the service used to restart as soon as main's
   * rules changed. The new process then had no check service until its first follow step (minutes) AND a full world build for the new
   * rules (minutes more) were done, and the pages still running the previous rules (the site deploys only once the new world exists)
   * lost their server check at once. Now this process builds the new rules' world first, from main's copy, in its child builder, while
   * its check service keeps answering for the pages on the previous rules; it restarts only once that world is published, so the new
   * process finds a current world for its rules and its check service loads within a minute. It restarts anyway when the rules
   * signature did not change, when the follower can't build (not ready / failing), after a failed build, or after XP_RULES_RESTART_WAIT_MIN. */
  function restartDue() { return rulesRestartDue({ wanted: restartWanted, rsig: restartRsig, from: restartFrom, at: restartAt, state: state, dataDir: dataDir }); }
  let timer = null, held = false;
  const every = Math.max(1, +(process.env.XP_SNAPSHOT_EVERY || 6));
  /* Nov 24 2026: a failed step used to be retried every 10 s from scratch, the whole sales read included, which can keep a public
   * node's rate limit closed for good. After a failure the next step waits 20 s, 40 s, ... up to 5 minutes. */
  const loop = singleFlight(async function () { if (LOOP.errorRun && Date.now() - LOOP.lastFailAt < backoffMs()) return; LOOP.runningSince = Date.now(); let ok = false; try {
    if (restartDue()) { console.log('rules: restarting to load ' + restartWanted); clearInterval(timer); ckStop('off'); setTimeout(() => process.exit(75), 200); return; }
    if (!(process.env.XP_HOLD === '1' && held)) { const usePub = pubOn && (LOOP.errorRun >= 6 || LOOP.pubSticky) && LOOP.steps % 30 !== 0; LOOP.fallback = usePub;
      if (usePub) { await tick(state, pubIo()); LOOP.pubSticky = true; } else { io.upstream = io0.upstreamOf(); await tick(state, io); LOOP.pubSticky = false; } ok = true; state.upstream = usePub ? 'public' : io.upstream === 'private' ? 'private' : 'public'; if (process.env.XP_HOLD === '1' && state.ready) held = true; }
    const latest = readLatest(dataDir); if (latest && latest.tip) state.world = { ready: true, rsig: latest.rsig, tip: latest.tip, manifest: latest.manifest };
    const behindSnap = state.world && state.world.tip ? state.tip - state.world.tip : state.tip;
    const cooled = !startSnapshot.failAt || Date.now() - startSnapshot.failAt > 10 * 60 * 1000;
    /* main's rules changed: build now with them instead of waiting for the next 6 blocks */
    const newRules = !!(rules.state.rsig && state.world && state.world.rsig && state.world.rsig !== rules.state.rsig && rules.dir());
    if (process.env.XP_SNAPSHOT !== '0' && state.ready && state.lag < 2 && cooled && (!state.world || !state.world.tip || behindSnap >= every || newRules) && !ckFirst(state, newRules)) { if (!ckBuildRoom()) ckStop('paused'); startSnapshot(state, dataDir, rules.dir()); }
    ckTick(state, dataDir, restartWanted ? bootCode : rules.dir(), restartWanted ? restartFrom : null);
    rules.poll().then(adopt, () => {});
    if (ok || held) { LOOP.lastOkAt = Date.now(); LOOP.errorRun = 0; }
    if (ok && state.ready && state.tip > LOOP.savedTip) { if (io0.mintScan) state.mscan = io0.mintScan(); if (saveFollow(dataDir, state)) LOOP.savedTip = state.tip; console.log('sync: tip ' + state.tip + ', heap ' + Math.round(process.memoryUsage().heapUsed / 1048576) + ' MB of ' + HEAP_LIMIT_MB); }
  } catch (e) { LOOP.errors++; LOOP.errorRun++; LOOP.lastError = errCode(e); LOOP.lastHint = errHint(e); LOOP.lastStep = state.step || null; LOOP.lastFailAt = Date.now();
      /* the sales code marks a node dead for the life of the process after one hard failure; after 4 sales failures in a row a fresh
       * process (systemd starts it again within seconds, the published world stays served) gets clean node state */
      if (LOOP.lastStep === 'sales' && LOOP.errorRun >= 4 && !startSnapshot.running && process.env.XP_SALES_RESTART !== '0') { console.error('sync: the sales read failed ' + LOOP.errorRun + ' times in a row; restarting the service for fresh node state'); try { ckStop('off'); } catch (x) { } setTimeout(() => process.exit(71), 200); } if (LOOP.errorRun === 1 || LOOP.errorRun % 30 === 0) console.error('sync tick failed (' + LOOP.lastError + ', ' + LOOP.errorRun + ' in a row): ' + errLine(e)); }
  finally { LOOP.runningSince = 0; LOOP.lastDoneAt = Date.now(); LOOP.steps++; } });
  loop(); timer = setInterval(loop, 10000);
  const guard = setInterval(() => stallCheck(state, dataDir), 30000); if (guard.unref) guard.unref();
  console.log('xcpets-sync on 127.0.0.1:' + port + ' upstreams ' + bases.map(hostKind).join(','));
  return { server: httpd.server, state, stop() { clearInterval(timer); clearInterval(guard); httpd.server.close(); } };
}
if (require.main === module) main();
module.exports = { main, makeIo, salesIo, rulesRestartDue, ckLatest, ckFirst, hasRsigWorld, heapMB, SNAP_HEAP_MIN, CHECK_HEAP_MIN, errHint, backoffMs, loopInfo, stallCheck, errCode, saveFollow, readFollow, recordStart, _LOOP: LOOP, chainFns, seedHashes, writeLatest, backfillRsigLatest, PUBLIC, memInfo, ckInfo, _CK: CK, ckTick, ckAsk, ckShop, ckCard, ckStop, ckMine, ckPlace, liveInfo, ckBuildRoom, _snap: startSnapshot };
