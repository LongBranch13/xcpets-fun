'use strict';
/* HTTP surface for xcpets-sync. GET (incl. /xp/v1/mine, a wallet's pets changed since a block, /xp/v1/live, the new-block stream, /xp/v1/shop, Spam City's order book, /xp/v1/pet/<id> share links and cards), HEAD and OPTIONS, plus POST for /xp/v1/check only (the burn check, Nov 23 2026). Other POSTs, PUT
 * and DELETE are 405. */
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { URL } = require('url');
const { buildAnswer } = require('./answer');
const { hostKind } = require('./client');
const { clientIp } = require('./net');
const { answer: graveAnswer } = require('./graves');
const share = require('./share');
function rateLimit(max) { const hits = new Map(); return function (ip) { const now = Date.now(), slot = hits.get(ip) || { t: now, n: 0 };
  if (now - slot.t > 10000) { slot.t = now; slot.n = 0; } slot.n++; hits.set(ip, slot); return slot.n <= max; }; }
function cors(res) { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS'); res.setHeader('Access-Control-Expose-Headers', 'ETag'); res.setHeader('Vary', 'Accept-Encoding'); }
/* Nov 28 2026 (sync service memory): every page's /xp/v1/sync poll used to compress its answer again (a full answer is ~3 MB, the same
 * bytes for every page at the same block) with zlib's async brotli/gzip. Each async job runs on a libuv pool thread, glibc gives those
 * threads their own memory arenas, and the freed encoder memory stays with the process: under page traffic the service's own memory
 * climbed past 1.3 GB while its JavaScript heap held ~60 MB, and it never came back (measured with a fake chain, 6,000 requests in 3.5
 * minutes; with no compression the same load stayed at ~140 MB). On the 8 GB server that pushed the burn checker and the world builder
 * into swap. Now a body is compressed once, on the main thread (one arena, reused), and the packed bytes are kept in a small cache keyed
 * by the body's hash, so the next page asking for the same answer gets them without any work. Bodies under 1 KB go out as they are. */
const ZIP_MIN = 1024, ZIP_MAX_ENTRIES = 24, ZIP_MAX_BYTES = 48 * 1048576;
const zipCache = new Map(); let zipBytes = 0;
const zipStats = { hits: 0, packs: 0, bytes: 0 };
function packed(raw, name) {
  const key = name + ':' + raw.length + ':' + require('crypto').createHash('sha1').update(raw).digest('base64');
  const hit = zipCache.get(key);
  if (hit) { zipCache.delete(key); zipCache.set(key, hit); zipStats.hits++; return hit; }
  const out = name === 'br' ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }) : zlib.gzipSync(raw);
  zipStats.packs++;
  if (out.length <= ZIP_MAX_BYTES / 4) {
    zipCache.set(key, out); zipBytes += out.length;
    while (zipCache.size > ZIP_MAX_ENTRIES || zipBytes > ZIP_MAX_BYTES) { const k = zipCache.keys().next().value; zipBytes -= zipCache.get(k).length; zipCache.delete(k); }
  }
  zipStats.bytes = zipBytes;
  return out;
}
function send(req, res, status, body, headers) {
  cors(res); Object.keys(headers || {}).forEach(k => res.setHeader(k, headers[k]));
  if (req.method === 'HEAD') { res.writeHead(status); res.end(); return; }
  const raw = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const enc = String(req.headers['accept-encoding'] || '');
  const name = raw.length < ZIP_MIN ? '' : /\bbr\b/.test(enc) ? 'br' : /\bgzip\b/.test(enc) ? 'gzip' : '';
  let out = null;
  if (name) { try { out = packed(raw, name); } catch (e) { out = null; } }
  if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (out) res.setHeader('Content-Encoding', name);
  res.writeHead(status); res.end(out || raw);
}
function viewRel(parts) {
  if (parts[2] !== 'view') return null;
  if (parts.length === 4 && (parts[3] === 'summary.json' || parts[3] === 'zombies.json' || parts[3] === 'rank.json' || parts[3] === 'owners.json')) return path.join('view', parts[3]);
  if (parts.length === 5 && parts[3] === 'o' && /^[0-9a-f]{2}\.json$/.test(parts[4])) return path.join('view', 'o', parts[4]);
  if (parts.length === 5 && parts[3] === 'own' && /^[0-9a-f]{64}(?:\.\d+|\.d(?:\.\d+)?)?\.json$/.test(parts[4])) return path.join('view', 'own', parts[4]);
  if (parts.length === 5 && parts[3] === 'p' && /^\d{5}\.json$/.test(parts[4])) return path.join('view', 'p', parts[4]);
  return null;
}
function worldFile(dataDir, parts) {
  if (!parts || parts.length < 3) return null;
  const rsig = parts[0], tip = parts[1];
  if (!/^r[0-9a-f]{32}$/.test(rsig) || !/^\d+$/.test(tip)) return null;
  let rel = null;
  if (parts.length === 3) {
    const file = parts[2];
    /* Checkpoint files (cp-root, cp-meta, cp-part-NNN) are the stale catch-up download. Same names only: no extra suffix, no other cp- file. */
    if (file === 'manifest.json' || file === 'root.json' || file === 'latest.json' || file === 'cp-root.json' || file === 'cp-meta.json' || /^part-\d{3}\.json$/.test(file) || /^cp-part-\d{3}\.json$/.test(file)) rel = file;
  } else rel = viewRel(parts);
  if (!rel) return null;
  const root = path.join(dataDir, 'world');
  const p = path.join(root, rsig, tip, rel);
  if (!p.startsWith(root + path.sep)) return null;
  return p;
}
/* POST /xp/v1/check body: { plans: [{ tag, amount?, anchor?, ... }], me, pending: [tag] }, sent as text/plain (no CORS preflight).
 * Only plain values are passed on, at most 100 plans of 16 fields; the answer is never cached. */
function cleanPlan(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const o = {}; let n = 0;
  for (const k of Object.keys(p)) { const v = p[k]; if (++n > 16) break; if (typeof v === 'string' ? v.length <= 400 : (typeof v === 'number' && isFinite(v)) || typeof v === 'boolean' || v === null) o[k] = v; }
  return typeof o.tag === 'string' && o.tag ? o : null;
}
function checkBody(raw) {
  let j; try { j = JSON.parse(raw); } catch (e) { return null; }
  if (!j || !Array.isArray(j.plans) || !j.plans.length || j.plans.length > 100) return null;
  const plans = j.plans.map(cleanPlan); if (plans.some(p => !p)) return null;
  const me = typeof j.me === 'string' && j.me.length <= 100 ? j.me : '';
  const pending = Array.isArray(j.pending) ? j.pending.filter(t => typeof t === 'string' && t.length <= 400).slice(0, 200) : [];
  return { plans, me, pending };
}
function createServer(opts) {
  const getState = opts.getState, dataDir = opts.dataDir || path.join(require('os').tmpdir(), 'xcpets-sync');
  const allow = rateLimit(opts.ratePer10s || +(process.env.XP_RATE_PER_10S || 60));
  /* pet share links and cards (share.js): GET /xp/v1/pet/<id> and /xp/v1/pet/<id>.png; cards come from the check service (opts.card) */
  const cards = share.makeCards({ dataDir: dataDir, card: opts.card });
  const LIVE_MAX = Math.max(1, +(process.env.XP_LIVE_MAX || 1000));
  const live = { clients: new Set(), byIp: new Map(), last: '', served: 0, pushes: 0, timer: null, beat: 0 };
  /* one timer for every stream: a new block (or a check world that caught up) goes out to all of them; a comment every 25 s keeps
   * proxies from closing a quiet stream */
  function liveStart() {
    if (live.timer || typeof opts.live !== 'function') return;
    live.timer = setInterval(() => {
      if (!live.clients.size) { clearInterval(live.timer); live.timer = null; return; }
      let s = ''; try { s = JSON.stringify(opts.live()); } catch (e) { return; }
      let msg = '';
      if (s !== live.last) { live.last = s; live.pushes++; msg = 'data: ' + s + '\n\n'; } else if (++live.beat % 12 === 0) msg = ': beat\n\n';
      if (msg) for (const c of live.clients) { try { c.res.write(msg); } catch (e) { } }
    }, 2000);
    if (live.timer.unref) live.timer.unref();
  }
  const server = http.createServer((req, res) => {
    const ip = clientIp(req);
    let pathOnly = '/'; try { pathOnly = new URL(req.url, 'http://127.0.0.1').pathname; } catch (e) {}
    /* A first visit fetches every snapshot part. Those files are immutable and are not counted against the short sync limit. */
    const limited = !/^\/xp\/v1\/world\/r[0-9a-f]{32}\/\d+\//.test(pathOnly);
    if (limited && !allow(ip)) { send(req, res, 429, { v: 1, error: 'slow down' }, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); return; }
    if (req.method === 'OPTIONS') { cors(res); res.setHeader('Access-Control-Max-Age', '86400'); res.writeHead(204); res.end(); return; }
    if (req.method === 'POST' && pathOnly.replace(/\/+$/, '') === '/xp/v1/check') {
      const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      if (typeof opts.check !== 'function') { send(req, res, 503, { v: 1, ok: false, error: 'off' }, H); return; }
      let raw = '', big = false;
      req.setEncoding('utf8');
      req.on('data', d => { if (big) return; raw += d; if (raw.length > 65536) { big = true; send(req, res, 413, { v: 1, ok: false, error: 'too big' }, H); } });
      req.on('end', () => {
        if (big) return;
        const body = checkBody(raw); if (!body) { send(req, res, 400, { v: 1, ok: false, error: 'bad request' }, H); return; }
        Promise.resolve(opts.check(body)).then(a => {
          const out = a && a.ok ? { v: 1, ok: true, tip: a.tip, rsig: a.rsig || '', plans: a.plans || [], skip: a.skip || [] } : { v: 1, ok: false, error: (a && a.error) || 'not ready' };
          send(req, res, 200, out, H);
        }, () => send(req, res, 200, { v: 1, ok: false, error: 'failed' }, H));
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { cors(res); res.setHeader('Allow', 'GET, HEAD, OPTIONS'); res.writeHead(405); res.end(); return; }
    let u; try { u = new URL(req.url, 'http://127.0.0.1'); } catch (e) { send(req, res, 400, { v: 1, error: 'bad url' }); return; }
    const p = u.pathname.replace(/\/+$/, '') || '/';
    if (share.handle(req, res, p, cards, send)) return;
    /* Spam City's order book (Nov 23 2026): listings, the pets they name, pet tokens and dex orders from the check service's world,
     * the same pack the shop page used to rebuild with a full replay in the browser. The page uses it only when its tip and rsig match. */
    if (p === '/xp/v1/shop') {
      const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=20' };
      if (typeof opts.shop !== 'function') { send(req, res, 200, { v: 1, ok: false, error: 'off' }, Object.assign({}, H, { 'Cache-Control': 'no-store' })); return; }
      Promise.resolve(opts.shop()).then(a => {
        if (!a || !a.ok) { send(req, res, 200, { v: 1, ok: false, error: (a && a.error) || 'not ready' }, Object.assign({}, H, { 'Cache-Control': 'no-store' })); return; }
        send(req, res, 200, { v: 1, ok: true, tip: a.tip, rsig: a.rsig || '', listings: a.listings || [], pets: a.pets || [], deeds: a.deeds || {}, orders: a.orders || [], n: a.n || 0, open: a.open || 0 }, H);
      }, () => send(req, res, 200, { v: 1, ok: false, error: 'failed' }, Object.assign({}, H, { 'Cache-Control': 'no-store' })));
      return;
    }
    /* A wallet's pets that changed after block `since` (Nov 28 2026, live pets: checker.js mine). The page merges them like the device check
     * worker's answer, so an open page shows its own hatches, feeds and gear at the newest block without replaying anything itself. */
    if (p === '/xp/v1/mine') {
      const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      const me = u.searchParams.get('me') || '', since = u.searchParams.get('since') || '';
      if (!/^[13bm][1-9A-HJ-NP-Za-km-z]{20,62}$|^bc1[02-9ac-hj-np-z]{8,87}$/.test(me) || !/^\d{6,7}$/.test(since)) { send(req, res, 400, { v: 1, ok: false, error: 'bad request' }, H); return; }
      if (typeof opts.mine !== 'function') { send(req, res, 200, { v: 1, ok: false, error: 'off' }, H); return; }
      Promise.resolve(opts.mine(me, +since)).then(a => {
        if (!a || !a.ok) { send(req, res, 200, { v: 1, ok: false, error: (a && a.error) || 'not ready', floor: (a && a.floor) || 0 }, H); return; }
        send(req, res, 200, Object.assign({ v: 1 }, a), H);
      }, () => send(req, res, 200, { v: 1, ok: false, error: 'failed' }, H));
      return;
    }
    /* Lean pages (Dec 4 2026, places.js): GET /xp/v1/place/<name>?view=&me=&id=&kind=&cnt= -> one screen's data from the check
     * service's world. Answers change every block, so they are never cached by browsers; the service keeps its own per-block copy. */
    const pl = /^\/xp\/v1\/place\/([a-z]{2,12})$/.exec(p);
    if (pl) {
      const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      const me = u.searchParams.get('me') || '';
      if (me && !/^[13bm][1-9A-HJ-NP-Za-km-z]{20,62}$|^bc1[02-9ac-hj-np-z]{8,87}$/.test(me)) { send(req, res, 400, { v: 1, ok: false, error: 'bad request' }, H); return; }
      const q = {}; let bad = false, n = 0;
      u.searchParams.forEach((v, k) => { if (k === 'me' || k === 'cb') return; if (++n > 8 || !/^[a-z]{1,8}$/.test(k) || v.length > 40 || !/^[0-9A-Za-z._-]*$/.test(v)) bad = true; else q[k] = v; });
      if (bad) { send(req, res, 400, { v: 1, ok: false, error: 'bad request' }, H); return; }
      if (typeof opts.place !== 'function') { send(req, res, 200, { v: 1, ok: false, error: 'off' }, H); return; }
      Promise.resolve(opts.place(pl[1], q, me)).then(a => send(req, res, 200, Object.assign({ v: 1 }, a || { ok: false, error: 'failed' }), H),
        () => send(req, res, 200, { v: 1, ok: false, error: 'failed' }, H));
      return;
    }
    /* Live push (Nov 28 2026): an open page keeps one Server-Sent Events stream and hears about a new block within seconds, instead of
     * waiting for its 60 s poll. Each message is { tip, ck, world, rsig } (numbers and the public rules signature). Bounded: XP_LIVE_MAX
     * streams in all, 8 per address, each closed after 30 minutes (the browser opens it again by itself). Pages keep polling as before. */
    if (p === '/xp/v1/live') {
      if (typeof opts.live !== 'function') { send(req, res, 404, { v: 1, error: 'off' }); return; }
      const per = live.byIp.get(ip) || 0;
      if (live.clients.size >= LIVE_MAX || per >= 8) { send(req, res, 503, { v: 1, error: 'busy' }, { 'Retry-After': '60', 'Cache-Control': 'no-store' }); return; }
      cors(res);
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      if (req.method === 'HEAD') { res.end(); return; }
      let info = null; try { info = opts.live(); } catch (e) { info = null; }
      res.write('retry: 15000\n' + (info ? 'data: ' + JSON.stringify(info) + '\n' : '') + '\n');
      const c = { res: res, ip: ip }; live.clients.add(c); live.byIp.set(ip, per + 1); live.served++;
      const bye = setTimeout(() => { try { res.end(); } catch (e) { } }, 30 * 60000); if (bye.unref) bye.unref();
      const gone = () => { if (!live.clients.delete(c)) return; clearTimeout(bye); const n = (live.byIp.get(ip) || 1) - 1; if (n > 0) live.byIp.set(ip, n); else live.byIp.delete(ip); };
      req.on('close', gone); res.on('close', gone); res.on('error', gone);
      liveStart();
      return;
    }
    if (p === '/xp/v1/health') {
      const s = getState() || {};
      const body = { tip: s.tip || 0, coreHeight: s.coreHeight || 0, lag: s.lag || 0, lastBlockAt: s.lastBlockAt || null, lastSnapshotTip: s.world && s.world.tip || 0, snapshotLag: s.ready ? Math.max(0, (s.tip || 0) - ((s.world && s.world.tip) || 0)) : null, upstream: s.upstream === 'private' ? 'private' : 'public' };
      try { if (typeof s.snap === 'function') body.builder = s.snap(); } catch (e) { } /* numbers and short codes only, no paths */
      try { if (typeof s.rules === 'function') body.rules = s.rules(); } catch (e) { } /* main commit and rsig the builder follows (public) */
      if (s.world && s.world.rsig) body.worldRsig = s.world.rsig;
      try { if (typeof s.check === 'function') body.check = s.check(); } catch (e) { } /* burn check service: state, tip, load time, memory (numbers only) */
      try { if (typeof s.mem === 'function') body.mem = s.mem(); } catch (e) { }
      try { if (typeof s.loop === 'function') body.loop = s.loop(); } catch (e) { } /* follow-loop heartbeat (seconds and short codes only): a frozen follower shows here */
      body.live = { streams: live.clients.size, served: live.served, pushes: live.pushes };
      send(req, res, 200, body, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=5' }); return;
    }
    if (p === '/xp/v1/sync') {
      const q = {}; u.searchParams.forEach((v, k) => { if (q[k] == null) q[k] = v; });
      const ans = buildAnswer(getState(), q);
      const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': ans.status === 200 ? 'public, max-age=5, stale-while-revalidate=20' : 'no-store' };
      if (ans.etag) headers.ETag = ans.etag;
      if (ans.etag && req.headers['if-none-match'] === ans.etag) { cors(res); Object.keys(headers).forEach(k => res.setHeader(k, headers[k])); res.writeHead(304); res.end(); return; }
      send(req, res, ans.status, ans.body, headers); return;
    }
    if (p === '/xp/v1/graves' || p === '/xp/v1/graves/counts') {
      const latestFile = path.join(dataDir, 'world', 'latest.json');
      let latest = null; try { latest = JSON.parse(fs.readFileSync(latestFile, 'utf8')); } catch (e) { latest = null; }
      const gdir = latest && latest.rsig && latest.tip != null ? path.join(dataDir, 'world', latest.rsig, String(latest.tip), 'graves') : '';
      if (!gdir || !fs.existsSync(path.join(gdir, 'counts.json'))) { send(req, res, 404, { v: 1, error: 'no grave index' }, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); return; }
      if (p === '/xp/v1/graves/counts') {
        send(req, res, 200, fs.readFileSync(path.join(gdir, 'counts.json')), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=30' }); return;
      }
      const n = k => { const v = u.searchParams.get(k); return v == null || v === '' ? undefined : (/^-?\d+$/.test(v) ? +v : v); };
      const flag = k => u.searchParams.get(k) === '1' || u.searchParams.get(k) === 'true';
      const q = { page: n('page') || 0, per: n('per') || 60, sort: u.searchParams.get('sort') || 'newest', tier: n('tier'), stage: n('stage'), diff: u.searchParams.get('diff') || '', sp: u.searchParams.get('sp') || '', meals: u.searchParams.get('meals') || '', text: u.searchParams.get('text') || u.searchParams.get('q') || '', owner: u.searchParams.get('owner') || '', mine: flag('mine'), raisable: flag('raisable'), open: flag('open'), minDays: n('minDays'), maxDays: n('maxDays') };
      let body; try { body = graveAnswer(gdir, q); } catch (e) { send(req, res, 500, { v: 1, error: 'grave index' }, { 'Content-Type': 'application/json; charset=utf-8' }); return; }
      send(req, res, 200, body, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=15' }); return;
    }
    if (p === '/xp/v1/world/latest.json') {
      const f = path.join(dataDir, 'world', 'latest.json');
      if (!fs.existsSync(f)) { send(req, res, 404, { v: 1, ready: false }); return; }
      send(req, res, 200, fs.readFileSync(f), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=5' }); return;
    }
    /* the newest world built with one rules signature (see writeLatest in index.js) */
    const perRsig = /^\/xp\/v1\/world\/(r[0-9a-f]{32})\/latest\.json$/.exec(p);
    if (perRsig) {
      const f = path.join(dataDir, 'world', perRsig[1], 'latest.json');
      if (!fs.existsSync(f)) { send(req, res, 404, { v: 1, ready: false }, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=5' }); return; }
      send(req, res, 200, fs.readFileSync(f), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=5' }); return;
    }
    if (p.indexOf('/xp/v1/world/') === 0) {
      const rest = p.slice('/xp/v1/world/'.length).split('/');
      const file = worldFile(dataDir, rest);
      if (!file || !fs.existsSync(file)) { send(req, res, 404, { v: 1, error: 'missing' }); return; }
      const immutable = !/manifest\.json$/.test(file);
      const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=5' };
      const enc = String(req.headers['accept-encoding'] || '');
      if (immutable && /\bbr\b/.test(enc) && fs.existsSync(file + '.br')) { cors(res); Object.keys(headers).forEach(k => res.setHeader(k, headers[k])); res.setHeader('Content-Encoding', 'br'); res.writeHead(200); if (req.method === 'HEAD') res.end(); else fs.createReadStream(file + '.br').pipe(res); return; }
      if (immutable && /\bgzip\b/.test(enc) && fs.existsSync(file + '.gz')) { cors(res); Object.keys(headers).forEach(k => res.setHeader(k, headers[k])); res.setHeader('Content-Encoding', 'gzip'); res.writeHead(200); if (req.method === 'HEAD') res.end(); else fs.createReadStream(file + '.gz').pipe(res); return; }
      cors(res); Object.keys(headers).forEach(k => res.setHeader(k, headers[k])); res.writeHead(200); if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res); return;
    }
    send(req, res, 404, { v: 1, error: 'not found' }, { 'Content-Type': 'application/json; charset=utf-8' });
  });
  server.on('close', () => { if (live.timer) clearInterval(live.timer); live.timer = null; for (const c of live.clients) { try { c.res.end(); } catch (e) { } } live.clients.clear(); });
  return { server: server, dataDir: dataDir, hostKind: hostKind, live: live };
}
module.exports = { createServer, worldFile, send, zipStats };
