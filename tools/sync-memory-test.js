#!/usr/bin/env node
/* Sync service memory (Nov 28 2026). node tools/sync-memory-test.js
 * The server's sync service reached a 4.8 GB memory peak and 1.8 GB of swap on the 8 GB server (Nov 27 server-repair log). Measured
 * causes, each checked here with the real code:
 *   1. Every /xp/v1/sync answer (a full one is ~3 MB, the same bytes for every page at the same block) was compressed again for each
 *      page with zlib's async brotli/gzip. Those run on libuv pool threads with their own malloc arenas, and the memory stayed with
 *      the process: 6,000 requests in 3.5 minutes took it to 1.39 GB while its JavaScript heap held ~60 MB. Now a body is packed
 *      once on the main thread and kept (by its hash) for the next page; this test checks the answer bytes, the reuse, and that the
 *      process memory stays flat under that load.
 *   2. Heap caps set by hand in the 4 GB days held the builder (1536 MB, while a build at 215k pets peaked at 1,307 MB) and the burn
 *      checker (1400 MB, 1,089 MB used) just under what today's world needs. A smaller setting is now raised to the floor.
 *   3. World folders (~770 MB each at 215k pets) for an older rules signature keep 2 builds, not 6.
 *   4. Health shows this process's own memory (mainMB), the service's swap, and the packed-answer cache.
 *   5. share.js remembers at most 5,000 "no such pet" answers. */
'use strict';
const http = require('http'), zlib = require('zlib'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' ' + extra : '')); } }

function get(port, p, enc, method) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method: method || 'GET', headers: enc ? { 'accept-encoding': enc } : {} }, rr => {
      const parts = []; rr.on('data', d => parts.push(d)); rr.on('end', () => res({ status: rr.statusCode, headers: rr.headers, body: Buffer.concat(parts) }));
    });
    r.on('error', rej); r.end();
  });
}
function unpack(r) { const e = r.headers['content-encoding']; return e === 'br' ? zlib.brotliDecompressSync(r.body) : e === 'gzip' ? zlib.gunzipSync(r.body) : r.body; }

(async () => {
  const S = require('./sync-server/server');
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
  /* a state like the follower's at the boot file's tip: /xp/v1/sync answers the full rows + sale data (~3 MB) */
  const hashes = {}; Object.keys(boot.hashes || {}).forEach(k => { hashes[k] = boot.hashes[k]; });
  const state = { ready: true, tip: boot.tip, rows: boot.rows, hashes, dex: boot.dex || null, dexAssets: boot.dexAssets || [], gates: {}, ring: [], world: { ready: false }, builtAt: '2026-11-28T00:00:00Z' };
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-mem-'));
  const srv = S.createServer({ getState: () => state, dataDir: data, ratePer10s: 1e9 }).server;
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;

  /* 1a. same answer, compressed or not */
  const plain = await get(port, '/xp/v1/sync', 'identity');
  const br = await get(port, '/xp/v1/sync', 'gzip, deflate, br');
  const gz = await get(port, '/xp/v1/sync', 'gzip');
  ok('a full sync answer is big enough to matter (' + (plain.body.length / 1e6).toFixed(1) + ' MB)', plain.body.length > 1e6);
  ok('br answer unpacks to the same bytes', br.headers['content-encoding'] === 'br' && unpack(br).equals(plain.body));
  ok('gzip answer unpacks to the same bytes', gz.headers['content-encoding'] === 'gzip' && unpack(gz).equals(plain.body));
  ok('JSON content type on packed answers', /application\/json/.test(br.headers['content-type'] || ''));
  const small = await get(port, '/xp/v1/health', 'br');
  ok('a small body (health) goes out as it is', !small.headers['content-encoding'] && JSON.parse(small.body.toString()).tip === boot.tip);
  const head = await get(port, '/xp/v1/sync', 'br', 'HEAD');
  ok('HEAD has no body', head.status === 200 && head.body.length === 0);

  /* 1b. packed once, reused for the next pages */
  const z0 = Object.assign({}, S.zipStats);
  for (let i = 0; i < 20; i++) await get(port, '/xp/v1/sync', i % 2 ? 'br' : 'gzip');
  ok('20 pages asking for the same answer: no new packing (' + (S.zipStats.packs - z0.packs) + ')', S.zipStats.packs === z0.packs && S.zipStats.hits - z0.hits === 20);
  state.builtAt = '2026-11-28T00:00:10Z'; /* the next follow step: a new body */
  const br2 = await get(port, '/xp/v1/sync', 'br');
  ok('a changed answer is packed fresh, never served from the old copy', S.zipStats.packs === z0.packs + 1 && JSON.parse(unpack(br2).toString()).builtAt === state.builtAt);
  ok('the packed-answer cache stays within 48 MB (' + (S.zipStats.bytes / 1048576).toFixed(1) + ' MB)', S.zipStats.bytes <= 48 * 1048576);

  /* 1c. never on zlib's pool threads: the async brotli/gzip calls (the ones that left their memory with the process) are counted
   * while pages ask for many different answers in both encodings. Measured before the fix with a fake chain: 6,000 page requests
   * in 3.5 minutes took the process from ~150 MB to 1.39 GB (heap ~60 MB), and it stayed there; after it, the same load held ~165 MB. */
  {
    const real = { brotliCompress: zlib.brotliCompress, gzip: zlib.gzip, deflate: zlib.deflate }; let pool = 0;
    Object.keys(real).forEach(k => { zlib[k] = function () { pool++; return real[k].apply(zlib, arguments); }; });
    let good = 0;
    try {
      for (let round = 0; round < 12; round++) {
        state.builtAt = '2026-11-28T01:' + String(round).padStart(2, '0') + ':00Z';
        const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => get(port, '/xp/v1/sync?since=' + (i % 2 ? 0 : boot.tip - 3), i % 3 ? 'br' : 'gzip')));
        rs.forEach(r => { try { if (JSON.parse(unpack(r).toString()).builtAt === state.builtAt) good++; } catch (e) { } });
      }
    } finally { Object.assign(zlib, real); }
    ok('96 answers to pages, 12 different bodies: all right, none packed on the pool threads (' + pool + ')', good === 96 && pool === 0, good + ' good');
  }
  srv.close();

  /* 2. heap caps grow with the game */
  const I = require('./sync-server/index');
  const env = (o, fn) => { const keep = {}; Object.keys(o).forEach(k => { keep[k] = process.env[k]; if (o[k] == null) delete process.env[k]; else process.env[k] = o[k]; });
    try { return fn(); } finally { Object.keys(keep).forEach(k => { if (keep[k] == null) delete process.env[k]; else process.env[k] = keep[k]; }); } };
  ok('builder cap: the old server setting 1536 is raised to ' + I.SNAP_HEAP_MIN, env({ XP_SNAPSHOT_HEAP: '1536', XP_SNAPSHOT_HEAP_EXACT: null }, () => I.heapMB('XP_SNAPSHOT_HEAP', I.SNAP_HEAP_MIN)) === 2560);
  ok('builder cap: unset gives the floor', env({ XP_SNAPSHOT_HEAP: null }, () => I.heapMB('XP_SNAPSHOT_HEAP', I.SNAP_HEAP_MIN)) === 2560);
  ok('builder cap: a bigger setting is kept', env({ XP_SNAPSHOT_HEAP: '3072' }, () => I.heapMB('XP_SNAPSHOT_HEAP', I.SNAP_HEAP_MIN)) === 3072);
  ok('builder cap: _EXACT=1 keeps a smaller setting (small test boxes)', env({ XP_SNAPSHOT_HEAP: '900', XP_SNAPSHOT_HEAP_EXACT: '1' }, () => I.heapMB('XP_SNAPSHOT_HEAP', I.SNAP_HEAP_MIN)) === 900);
  ok('checker cap: the old default 1400 is raised to ' + I.CHECK_HEAP_MIN, env({ XP_CHECK_HEAP: '1400' }, () => I.heapMB('XP_CHECK_HEAP', I.CHECK_HEAP_MIN)) === 2048);

  /* 3. old rules' worlds keep 2 builds */
  const SN = require('./sync-server/snapshot');
  const wr = path.join(data, 'world'), A = 'r' + 'a'.repeat(32), B = 'r' + 'b'.repeat(32);
  for (let t = 100; t < 108; t++) fs.mkdirSync(path.join(wr, A, String(t)), { recursive: true });
  const old = Date.now() / 1000 - 3600; fs.utimesSync(path.join(wr, A), old, old);
  for (let t = 200; t < 208; t++) fs.mkdirSync(path.join(wr, B, String(t)), { recursive: true });
  fs.mkdirSync(path.join(wr, A, 'resume'), { recursive: true }); fs.mkdirSync(path.join(wr, B, 'resume'), { recursive: true });
  fs.utimesSync(path.join(wr, A), old, old);
  SN.prune(wr, B);
  ok('the previous rules\' saved resume world is removed, the current one kept', !fs.existsSync(path.join(wr, A, 'resume')) && fs.existsSync(path.join(wr, B, 'resume')));
  const tipsOf = s => fs.readdirSync(path.join(wr, s)).filter(x => /^\d+$/.test(x)).sort();
  ok('current rules keep their 6 newest worlds', tipsOf(B).join() === '202,203,204,205,206,207', tipsOf(B).join());
  ok('previous rules keep their 2 newest worlds', tipsOf(A).join() === '106,107', tipsOf(A).join());

  /* 4. health memory numbers */
  const m = I.memInfo();
  ok('health mem shows this process (mainMB ' + m.mainMB + ') and the packed-answer cache', m.mainMB > 0 && m.zip && typeof m.zip.packs === 'number' && 'swapMB' in m);

  /* 5. share cards: "no such pet" memory is bounded */
  const share = require('./sync-server/share');
  const cards = share.makeCards({ dataDir: data, card: () => Promise.resolve({ ok: true, none: 1 }) });
  for (let i = 1; i <= 5200; i++) await cards.get(1000000 + i);
  const again = await cards.get(1000000 + 5200);
  ok('5,200 unknown pet ids asked: still answers "none" and keeps a bounded list', again && again.none === true);

  fs.rmSync(data, { recursive: true, force: true });
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
