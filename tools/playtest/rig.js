/* Play-test rig (Nov 25 2026, Jake: "there are just too many bugs, it's overwhelming"). Same as tools/layout-check/rig.js (the real fast
 * world built from api/boot.json, served like node.xcpets.fun, this checkout served like xcpets.fun, nothing reaches the internet), plus a
 * pretend chain the robot can move forward, so a burn the robot "signs" lands in a block exactly like a real one and the page has to
 * notice it, catch up and show the result (hatch reveal, the away card, Fire Sale banners...):
 *
 *   POST /_t/mempool  { burns: [{ source, tag, qty }] }   burns waiting in the mempool (the page's "pending" view)
 *   POST /_t/block    { burns: [...], hash? }              mine one block at tip+1 with these burns (and the mempool's)
 *   GET  /_t/state                                        { tip, rows, added }
 *   POST /_t/world                                        rebuild the published world at the current tip (like the server every 6 blocks, ~2-3 min)
 *   GET  /_t/truth?me=<addr>                              the full-replay referee at the current tip (tools/playtest/oracle.js, cached)
 *
 * The control routes only exist on this local test server. Nothing is signed: burns are plain rows the robot made up.
 *   node tools/playtest/rig.js [--port 8080] [--sync-port 8125] [--data /tmp/xcpets-playtest-rig]
 * Prints "ready" when both servers are up. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http'), os = require('os'), crypto = require('crypto');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..'), PORT = +opt('--port', 8080), SPORT = +opt('--sync-port', 8125);
const DATA = path.resolve(opt('--data', path.join(os.tmpdir(), 'xcpets-playtest-rig')));
const S = require(path.join(ROOT, 'tools/sync-server/snapshot')), I = require(path.join(ROOT, 'tools/sync-server/index'));
const { createServer } = require(path.join(ROOT, 'tools/sync-server/server'));
const oracle = require('./oracle'), truths = {};
process.on('uncaughtException', e => console.error('rig: ' + String(e && e.message || e).split('\n')[0]));
const hex = s => Buffer.from(String(s), 'utf8').toString('hex');
(async () => {
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const hc = { window: {} }; hc.window.window = hc.window; vm.createContext(hc); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), hc);
  const hashes = Object.assign({}, hc.window.XCPETS_BLOCK_HASHES || {}, boot.hashes);
  const tip0 = boot.tip || Math.max(...boot.rows.map(r => r.block_index));
  const rsig = S.rulesSig(S.loadBytes(ROOT));
  let latest = null; try { latest = JSON.parse(fs.readFileSync(path.join(DATA, 'world', 'latest.json'), 'utf8')); } catch (e) {}
  if (!latest || latest.rsig !== rsig || latest.tip !== tip0) {
    console.log('rig: building the world at block ' + tip0 + ' (about 2-3 minutes)');
    fs.rmSync(DATA, { recursive: true, force: true });
    const out = path.join(DATA, 'world', 'pending');
    const b = await S.buildSnapshot({ rows: boot.rows, hashes, tip: tip0, dex: boot.dex, outDir: out, compress: false, inSigOf: o => S.chainInSig(o.rows, o.hashes, o.tip, o.dex) });
    const wdir = path.join(DATA, 'world', b.rsig, String(tip0)); fs.mkdirSync(path.dirname(wdir), { recursive: true }); fs.renameSync(out, wdir);
    latest = { v: 1, rsig: b.rsig, tip: tip0, manifest: '/xp/v1/world/' + b.rsig + '/' + tip0 + '/manifest.json' };
    I.writeLatest(DATA, latest);
  }
  const rows = boot.rows.slice();
  let txi = Math.max(...rows.map(r => r.tx_index || 0)) + 1, gen = 0;
  /* Nov 30 2026: the real server answers /xp/v1/sync with the block hashes of every burn block PLUS every block from the Fire Sale, quest and
   * raid gates on (answer.js neededMap, state.gates from the rules). The rig left gates out, so its pages got burn blocks only: a quest that
   * came home in a block with no burns (a Jackpot Egg at 978,153) never settled in the page's check world, the next hatch took that egg's
   * pet number, and the robot reported a meal paid for a pet that isn't yours (paid-for-nothing). The live server was never affected. */
  const RV = require(path.join(ROOT, 'tools/lib/load-rules')).load().V2Rules;
  const gates = { fire: RV.ACTIVATE_FIRESALE_BLOCK != null ? RV.ACTIVATE_FIRESALE_BLOCK : null, quest: RV.questGate ? RV.questGate() : null, raid: RV.raidGate ? RV.raidGate() : null };
  const state = { tip: tip0, coreHeight: tip0, lag: 0, ready: true, upstream: 'public', world: { tip: tip0 }, rows, hashes, dex: boot.dex, tipHash: hashes[tip0] || '', gates, mempool: [], mempoolGen: 0, added: [] };
  const rowOf = (b, blk) => ({ tx_index: txi++, tx_hash: crypto.createHash('sha256').update('playtest' + txi + JSON.stringify(b)).digest('hex'), block_index: blk, source: b.source, asset: 'XCPETS', quantity: Math.round(Number(b.qty) * 1e8), tag: hex(b.tag), status: 'valid' });
  function mine(burns, hash) {
    const blk = state.tip + 1, list = state.mempool.splice(0).concat((burns || []).map(b => rowOf(b, blk)));
    list.forEach(r => { r.block_index = blk; delete r.mempool; });
    rows.unshift.apply(rows, list.slice().reverse()); /* boot rows are newest first */
    hashes[blk] = hash && /^[0-9a-f]{64}$/.test(hash) ? hash : '0000000000000000000' + crypto.createHash('sha256').update('playtest-block-' + blk).digest('hex').slice(19);
    state.tip = state.coreHeight = blk; state.tipHash = hashes[blk]; state.added.push({ block: blk, n: list.length }); state.mempoolGen++;
    return { tip: blk, hash: hashes[blk], rows: list.length };
  }
  /* --check (Dec 4 2026, lean pages): also run the real burn check service (tools/sync-server/checker.js) on this world, so pages get
   * POST /xp/v1/check and GET /xp/v1/place/<name> exactly as from node.xcpets.fun. It follows /_t/block like the server (advance). */
  const CKR = A.includes('--check') || process.env.XP_RIG_CHECK === '1' ? { proc: null, ready: false, seq: 0, pend: new Map(), tip: 0, busy: null } : null;
  function ckSend(m) { return new Promise(res => { if (!CKR || !CKR.proc) return res({ ok: false, error: 'off' }); const id = ++CKR.seq; CKR.pend.set(id, res); CKR.proc.send(Object.assign({ id: id }, m)); }); }
  if (CKR) {
    CKR.proc = require('child_process').fork(path.join(ROOT, 'tools/sync-server/checker.js'), [], { execArgv: ['--max-old-space-size=6000'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    CKR.proc.on('message', m => { if (m.cmd === 'loaded' || m.cmd === 'advanced') { CKR.ready = !!m.ok; CKR.tip = m.tip || 0; if (CKR.busy) { const f = CKR.busy; CKR.busy = null; f(m); } console.log('rig: check ' + m.cmd + ' ' + (m.ok ? 'at ' + m.tip : m.error)); return; }
      const f = CKR.pend.get(m.id); if (f) { CKR.pend.delete(m.id); f(m); } });
    const wd = path.join(DATA, 'world', latest.rsig, String(latest.tip));
    CKR.loadP = new Promise(r => { CKR.busy = r; }); CKR.proc.send({ cmd: 'load', codeDir: ROOT, worldDir: wd, rsig: latest.rsig, rows: rows, hashes: hashes, tip: state.tip, dex: state.dex });
  }
  const ckAdvance = () => { if (!CKR) return Promise.resolve(); return (CKR.loadP || Promise.resolve()).then(() => new Promise(r => { CKR.busy = r; CKR.proc.send({ cmd: 'advance', rows: rows, hashes: hashes, tip: state.tip, dex: state.dex }); })); };
  const ckReady = () => CKR && CKR.ready && CKR.tip >= state.tip;
  /* Dec 7 2026: the live stream and live pets like the real server (index.js liveInfo / ckMine). Without them a page in the rig heard of a
   * mined block only from its 60 s poll, so Evan's Grinder flow waited 45 s here and 90+ s on CI for its own discards (slow-block). */
  const api = createServer({ getState: () => state, dataDir: DATA, ratePer10s: 1e6,
    live: () => ({ tip: state.tip, ck: ckReady() ? CKR.tip : 0, world: (latest && latest.tip) || 0, rsig: (latest && latest.rsig) || '' }),
    mine: CKR ? (me, since) => (ckReady() ? ckSend({ cmd: 'mine', me: me, since: since }).then(m => { const o = Object.assign({}, m); delete o.cmd; delete o.id; return o; }) : { ok: false, error: 'not ready' }) : undefined,
    check: CKR ? body => (ckReady() ? ckSend({ cmd: 'check', plans: body.plans, me: body.me, pending: body.pending }) : { ok: false, error: 'not ready' }) : undefined,
    place: CKR ? (name, q, me) => { if (!ckReady()) return { ok: false, error: 'not ready' }; const mp = (state.mempool || []).filter(r => r.source === me).map(r => ({ tx: r.tx_hash, tag: Buffer.from(r.tag, 'hex').toString('utf8'), amount: r.quantity / 1e8 }));
      return ckSend({ cmd: 'place', name: name, q: q, me: me, pending: mp.map(r => r.tag) }).then(m => Object.assign({}, m, { cmd: undefined, id: undefined, mempool: mp })); } : undefined }).server;
  /* wrap the real sync server: the /_t/ routes first, everything else is the real thing */
  const real = api.listeners('request').slice(); api.removeAllListeners('request');
  api.on('request', (q, r) => {
    if (!q.url.startsWith('/_t/')) return real.forEach(f => f(q, r));
    const done = (o) => { r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); r.end(JSON.stringify(o)); };
    if (q.url.startsWith('/_t/truth')) {
      const me = new URL(q.url, 'http://x').searchParams.get('me') || '', key = state.tip + '|' + me;
      if (!truths[key]) truths[key] = oracle({ rows: rows.slice(), hashes: Object.assign({}, hashes), tip: state.tip, dex: state.dex, me }).catch(e => ({ error: String(e && e.message || e) }));
      return truths[key].then(done);
    }
    if (q.method === 'GET') return done({ tip: state.tip, rows: rows.length, added: state.added, mempool: state.mempool.length });
    let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
      let j = {}; try { j = JSON.parse(body || '{}'); } catch (e) {}
      if (q.url.startsWith('/_t/mempool')) { (j.burns || []).forEach(b => { const x = rowOf(b, state.tip + 1); x.mempool = true; state.mempool.push(x); }); state.mempoolGen++; return done({ mempool: state.mempool.length }); }
      if (q.url.startsWith('/_t/block')) { const o = mine(j.burns, j.hash); return ckAdvance().then(() => done(o)); }
      if (q.url.startsWith('/_t/world')) {
        const f = path.join(DATA, 'build-input.json'); fs.writeFileSync(f, JSON.stringify({ rows, hashes, tip: state.tip, dex: state.dex }));
        const ch = require('child_process').spawn(process.execPath, ['--max-old-space-size=6000', path.join(__dirname, 'build-world.js'), f, DATA], { stdio: ['ignore', 'pipe', 'inherit'] });
        let o = ''; ch.stdout.on('data', d => { o += d; }); ch.on('exit', c => { state.world = { tip: state.tip }; done(c ? { error: 'build failed ' + c } : JSON.parse(o.trim().split('\n').pop())); });
        return;
      }
      done({ error: 'unknown' });
    });
  });
  api.listen(SPORT, '127.0.0.1');
  const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', mp3: 'audio/mpeg', ico: 'image/x-icon', txt: 'text/plain' };
  http.createServer((q, r) => {
    let p = path.normalize(path.join(ROOT, decodeURIComponent(q.url.split('?')[0])));
    if (!p.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end('missing'); }
    r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(r);
  }).listen(PORT, '127.0.0.1', () => console.log('ready: pages http://127.0.0.1:' + PORT + ' , world http://127.0.0.1:' + SPORT + ' (block ' + tip0 + ')'));
})().catch(e => { console.error(e); process.exit(1); });
