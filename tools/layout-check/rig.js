/* Local rig for tools/layout-check (Nov 25 2026): builds the fast world from api/boot.json the same way the game server does
 * (tools/sync-server/snapshot.js, ~2.5 min, cached in --data until boot.json or the rules change), then serves it like
 * node.xcpets.fun on 127.0.0.1:<--sync-port> and this checkout like xcpets.fun on 127.0.0.1:<--port>. Nothing reaches the internet.
 *   node tools/layout-check/rig.js [--port 8080] [--sync-port 8125] [--data /tmp/xcpets-layout-rig] [--build-only]
 * Prints "ready" when both are up. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http'), os = require('os');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..'), PORT = +opt('--port', 8080), SPORT = +opt('--sync-port', 8125);
const DATA = path.resolve(opt('--data', path.join(os.tmpdir(), 'xcpets-layout-rig')));
const S = require(path.join(ROOT, 'tools/sync-server/snapshot')), I = require(path.join(ROOT, 'tools/sync-server/index'));
const { createServer } = require(path.join(ROOT, 'tools/sync-server/server'));
process.on('uncaughtException', e => console.error('rig: ' + String(e && e.message || e).split('\n')[0]));
(async () => {
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const hc = { window: {} }; hc.window.window = hc.window; vm.createContext(hc); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), hc);
  const hashes = Object.assign({}, hc.window.XCPETS_BLOCK_HASHES || {}, boot.hashes);
  const tip = boot.tip || Math.max(...boot.rows.map(r => r.block_index));
  const rsig = S.rulesSig(S.loadBytes(ROOT));
  let latest = null; try { latest = JSON.parse(fs.readFileSync(path.join(DATA, 'world', 'latest.json'), 'utf8')); } catch (e) {}
  /* --giant N (Dec 3 2026, gmoney's 30,000-pet Discard pile froze Play): the view files also get a made-up wallet (GIANT) holding N pets,
   * copies of real pets with new numbers (nobody else's pets change). 90% of the living ones go in its Discard pile the way gmoney's are
   * (this browser's pile, so the page still loads every one of them; giant-pile.json in --data, read by run.js --returning), so the wallet
   * ladder can load every page as a wallet bigger than any real one. Only the published view changes; the replay, digest and checks stay real. */
  const GIANT_N = +opt('--giant', 0), GIANT = '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD';
  const mutate = GIANT_N > 0 ? (w) => { const P = w.pets || [], base = P.filter(p => p && !p.community && !p.god && !p.pantheon && p.owner !== GIANT); let next = P.reduce((m, p) => Math.max(m, p && p.id || 0), 0) + 1, n = 0; const pile = [];
    for (let i = 0; n < GIANT_N && base.length; i++) { const src = base[(i * 7919) % base.length], q = Object.assign({}, src, { id: next++, owner: GIANT }); delete q.hd; if (!q.dead && !q.released && n % 10) pile.push(q.id); P.push(q); if (w.byId) w.byId[q.id] = q; n++; }
    fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(path.join(DATA, 'giant-pile.json'), JSON.stringify(pile));
    console.log('rig: giant wallet ' + GIANT + ' holds ' + n + ' made-up pets'); } : null;
  if (!latest || latest.rsig !== rsig || latest.tip !== tip || (latest.giant || 0) !== (GIANT_N ? GIANT_N + ':pile' : 0)) {
    console.log('rig: building the world at block ' + tip + ' (about 2-3 minutes)');
    fs.rmSync(DATA, { recursive: true, force: true });
    const out = path.join(DATA, 'world', 'pending');
    const b = await S.buildSnapshot({ rows: boot.rows, hashes, tip, dex: boot.dex, outDir: out, compress: false, mutate, inSigOf: o => S.chainInSig(o.rows, o.hashes, o.tip, o.dex) });
    const wdir = path.join(DATA, 'world', b.rsig, String(tip)); fs.mkdirSync(path.dirname(wdir), { recursive: true }); fs.renameSync(out, wdir);
    latest = { v: 1, rsig: b.rsig, tip, giant: GIANT_N ? GIANT_N + ':pile' : undefined, manifest: '/xp/v1/world/' + b.rsig + '/' + tip + '/manifest.json' };
    I.writeLatest(DATA, latest);
  }
  /* --build-only (Dec 3 2026): build (or find) the world in --data and stop. CI builds it once per run in a 'world' job and caches it
   * (.github/actions/test-world); every layout / ladder / playtest job then starts its own rig on that copy instead of building again. */
  if (A.includes('--build-only')) { console.log('built: world at block ' + tip + ' in ' + DATA); process.exit(0); }
  /* Nov 30 2026: the real server answers /xp/v1/sync with the block hashes of every burn block PLUS every block from the Fire Sale, quest and
   * raid gates on (answer.js neededMap, state.gates from the rules). The rig left gates out, so its pages got burn blocks only: a quest that
   * came home in a block with no burns (a Jackpot Egg at 978,153) never settled in the page's check world, the next hatch took that egg's
   * pet number, and the robot reported a meal paid for a pet that isn't yours (paid-for-nothing). The live server was never affected. */
  const RV = require(path.join(ROOT, 'tools/lib/load-rules')).load().V2Rules;
  const gates = { fire: RV.ACTIVATE_FIRESALE_BLOCK != null ? RV.ACTIVATE_FIRESALE_BLOCK : null, quest: RV.questGate ? RV.questGate() : null, raid: RV.raidGate ? RV.raidGate() : null };
  const state = { tip, coreHeight: tip, lag: 0, ready: true, upstream: 'public', world: { tip }, rows: boot.rows, hashes, dex: boot.dex, tipHash: hashes[tip] || '', gates };
  /* Dec 3 2026: the live server keeps a ring of recent tips, so a page that already has the world's tip gets a small 'delta' sync answer.
   * Without it the rig answered every /xp/v1/sync with the whole chain ('full', ~730 KB gzipped) and slow-phone measurements were wrong. */
  require(path.join(ROOT, 'tools/sync-server/follow')).fillRing(state);
  createServer({ getState: () => state, dataDir: DATA, ratePer10s: 1e6 }).server.listen(SPORT, '127.0.0.1');
  const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', mp3: 'audio/mpeg', ico: 'image/x-icon', txt: 'text/plain' };
  http.createServer((q, r) => {
    let p = path.normalize(path.join(ROOT, decodeURIComponent(q.url.split('?')[0])));
    if (!p.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end('missing'); }
    r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(r);
  }).listen(PORT, '127.0.0.1', () => console.log('ready: pages http://127.0.0.1:' + PORT + ' , world http://127.0.0.1:' + SPORT + ' (block ' + tip + ')'));
})().catch(e => { console.error(e); process.exit(1); });
