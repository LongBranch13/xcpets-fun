#!/usr/bin/env node
/* Live pets (Nov 28 2026, Jake: "why can't the game always be on the latest block?"). node tools/live-pets-test.js
 *  1. The check service (tools/sync-server/checker.js) notes, after every block, which pets changed. GET /xp/v1/mine answers a wallet's
 *     pets changed after the page's published block, and every one of them is exactly the pet a full replay at the newest block has.
 *     No pet that a full replay changed is left out (checked for every wallet that burned in the window, at two later blocks).
 *  2. A new published world with the same rules is taken over without a reload, and the notes keep answering pages still on the older
 *     world. A block older than the notes is refused ('too old'), never answered wrong.
 *  3. The check service keeps running (and advancing) while a world build runs, and steps aside when memory gets tight.
 *  4. GET /xp/v1/mine checks its input; GET /xp/v1/live streams { tip, ck, world, rsig } and pushes a new block.
 *  5. The page side (js/v2-split.js liveFollow) merges the answer through takeMine only for its own rules, block and wallet.
 * Uses api/boot.json rows up to block 971,900 (a small world, a few seconds). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const S = require('./sync-server/snapshot');
const CH = require('./sync-server/checker');
(async () => {
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const hc = { window: {} }; hc.window.window = hc.window; vm.createContext(hc); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), hc);
  const hashes = Object.assign({}, hc.window.XCPETS_BLOCK_HASHES || {}, boot.hashes);
  /* a busy window: the published world at A, then blocks with many burns after it */
  const A = 971600, B = 971800, C = 971810;
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-live-'));
  async function publish(tip) {
    const built = await S.buildSnapshot({ rows: boot.rows.filter(r => r.block_index <= tip), hashes, tip, dex: boot.dex, outDir: path.join(data, 'world', 'pending'), compress: false });
    const wdir = path.join(data, 'world', built.rsig, String(tip));
    fs.mkdirSync(path.dirname(wdir), { recursive: true }); fs.renameSync(path.join(data, 'world', 'pending'), wdir);
    require('./sync-server/index').writeLatest(data, { v: 1, rsig: built.rsig, tip, manifest: '/xp/v1/world/' + built.rsig + '/' + tip + '/manifest.json' });
    return built.rsig;
  }
  const rsig = await publish(A);
  const ref = S.workerFns(); S.replayWorld(ref, [], {}, A, null);
  const V = ref.V2Rules, gates = { fire: V.ACTIVATE_FIRESALE_BLOCK != null ? V.ACTIVATE_FIRESALE_BLOCK : null, quest: V.questGate ? V.questGate() : null, raid: V.raidGate ? V.raidGate() : null };
  const stateAt = tip => ({ ready: true, lag: 0, tip, rows: boot.rows.filter(r => r.block_index <= tip), hashes, dex: boot.dex, gates });
  const fullAt = tip => { const v = require('./sync-server/answer').pageInputs(stateAt(tip)), f = S.workerFns(); return S.replayWorld(f, v.rows.slice(), v.hashes, tip, v.dex); };
  const worn = w => { const by = {}; Object.keys(w.items || {}).forEach(k => { const g = w.items[k]; if (g && g.on != null) (by[g.on] = by[g.on] || []).push(g.gid + '/' + g.item); }); return by; };
  const sigOf = (w, wb, p) => CH.petSig(p) + '#' + (wb[p.id] || []).join(',');
  /* the reference: pets of `me` whose state at `to` differs from their state at `from` (or that are new) */
  function changed(wFrom, wTo, me) {
    const a = {}, wa = worn(wFrom), wb = worn(wTo), out = {};
    (wFrom.pets || []).forEach(p => { if (p) a[p.id] = sigOf(wFrom, wa, p); });
    (wTo.pets || []).forEach(p => { if (p && p.owner === me && !(p.dead || p.released) && a[p.id] !== sigOf(wTo, wb, p)) out[p.id] = p; });
    return out;
  }
  const I = require('./sync-server/index');
  const idle = async () => { const t = Date.now(); while ((I._CK.busy || I._CK.state === 'starting' || I._CK.state === 'loading' || I._CK.state === 'idle') && Date.now() - t < 120000) await new Promise(r => setTimeout(r, 50)); };
  const wA = fullAt(A);
  let st = stateAt(B);
  I.ckTick(st, data, ROOT); await idle();
  ok(I._CK.state === 'ready' && I._CK.tip === B, 'the check service loaded the world at ' + A + ' and replayed to ' + B);
  const wB = fullAt(B), wbB = worn(wB);
  const wallets = [...new Set(boot.rows.filter(r => r.block_index > A && r.block_index <= C).map(r => r.source))];
  async function compare(stNow, wNow, since, wSince, label) {
    const wbN = worn(wNow); let wantN = 0, gotN = 0, missing = 0, wrong = 0, extra = 0, artBad = 0;
    for (const me of wallets) {
      const a = await I.ckMine(stNow, me, since);
      if (!a || !a.ok) { missing++; console.log('  no answer for', me.slice(0, 8), a && a.error); continue; }
      const want = changed(wSince, wNow, me), got = {};
      a.pets.forEach(p => { got[p.id] = p; });
      Object.keys(want).forEach(id => { wantN++; if (!got[id]) { missing++; if (missing <= 3) console.log('  missing pet', id, 'of', me.slice(0, 8)); } });
      a.pets.forEach(p => { gotN++; const full = wNow.byId[p.id];
        const g = (p.worn || []).map(x => x.gid + '/' + x.item).join(',');
        if (!full || CH.petSig(p) !== CH.petSig(full) || g !== (wbN[p.id] || []).join(',')) { wrong++; if (wrong <= 3) console.log('  wrong pet', p.id, CH.petSig(p), '|', full && CH.petSig(full)); }
        if (!want[p.id] && !(p.dead || p.released)) extra++;
        const isNew = !wSince.byId[p.id] || wSince.byId[p.id].owner !== me; if (isNew && !p.art) artBad++; });
    }
    ok(missing === 0 && wrong === 0, label + ': ' + wallets.length + ' wallets, ' + gotN + ' pets sent, every one the same as a full replay; none of the ' + wantN + ' changed pets left out');
    ok(artBad === 0, label + ': pets new to a wallet carry their look');
    return { gotN, extra };
  }
  const r1 = await compare(st, wB, A, wA, A + ' -> ' + B);
  /* a page that already took block B asks again later */
  const s2 = stateAt(C); I.ckTick(s2, data, ROOT); await idle();
  ok(I._CK.tip === C && I._CK.advances === 1 && I._CK.loads === 1, 'the check world advanced to ' + C + ' (no reload)');
  const wC = fullAt(C);
  await compare(s2, wC, A, wA, A + ' -> ' + C);
  await compare(s2, wC, B, wB, B + ' -> ' + C);
  ok(r1.extra <= Math.max(5, r1.gotN / 10), 'few extra pets ride along (' + r1.extra + ' of ' + r1.gotN + ', changed and changed back, or a tail change)');
  const old = await I.ckMine(s2, wallets[0], A - 1);
  ok(old.ok === false && old.error === 'too old' && old.floor === A, 'a page older than the notes is told "too old", not answered');
  ok((await I.ckMine(stateAt(C + 1), wallets[0], A)).ok === false, 'a check world behind the follower does not answer');
  const again = await I.ckMine(s2, wallets[0], A);
  ok(again === (await I.ckMine(s2, wallets[0], A)), 'one answer per wallet, block and world is kept');
  const deedsAll = (() => { const me = wallets.find(m => (wC.pets || []).some(p => p.owner === m && p.deed)); if (!me) return true; return I.ckMine(s2, me, C - 1).then(a => { const want = {}; wC.pets.forEach(p => { if (p.owner === me && p.deed && wC.deeds[p.deed]) want[p.deed] = 1; }); return Object.keys(want).every(d => a.deeds[d]); }); })();
  ok(await deedsAll, 'deeds cover every pet of the wallet (the page swaps its whole deed table)');
  /* live wallet state (Dec 3 2026): every address-keyed table entry of the wallet rides along, the same as a full replay (spins without its log) */
  let walKeys = 0, walBad = 0;
  for (const me of wallets) { const a = await I.ckMine(s2, me, B); if (!a || !a.ok) continue;
    Object.keys(wC).forEach(k => { const t = wC[k]; if (!t || typeof t !== 'object' || Array.isArray(t) || k === 'pets' || k === 'byId' || k === 'items' || k.charAt(0) === '_' || !Object.prototype.hasOwnProperty.call(t, me)) return;
      if (!a.wal || !(k in a.wal)) return; walKeys++; let want = t[me]; if (k === 'spins' && want) { want = Object.assign({}, want); delete want.log; }
      if (JSON.stringify(want === undefined ? null : want) !== JSON.stringify(a.wal[k])) { walBad++; if (walBad <= 3) console.log('  wrong wallet table', k, me.slice(0, 8)); } });
    if (!a.wal || typeof a.wal !== 'object') walBad++; }
  ok(walBad === 0 && walKeys > 0, 'each wallet\'s own entries in address-keyed tables ride along, the same as a full replay (' + walKeys + ' entries)');
  const w0 = (await I.ckMine(s2, wallets[0], B)).wal || {};
  ok(!('log' in w0) && !('pets' in w0) && !('questFeed' in w0) && !('lookOwners' in w0), 'skipped and per-pet tables stay out');

  /* 2. a new published world with the same rules: taken over, no reload, older pages still answered */
  await publish(C);
  const loads = I._CK.loads; I.ckTick(s2, data, ROOT); await idle();
  ok(I._CK.loads === loads && I.ckInfo().adopts === 1 && I._CK.manifest === '/xp/v1/world/' + rsig + '/' + C + '/manifest.json', 'a new world for the same rules is taken over without loading it again (no gap without burn checks)');
  const D = C + 8, s3 = stateAt(D); I.ckTick(s3, data, ROOT); await idle();
  ok(I._CK.tip === D && I._CK.loads === loads, 'and the check world keeps advancing on it (' + C + ' -> ' + D + ')');
  const wD = fullAt(D);
  await compare(s3, wD, A, wA, 'after the new world, a page still on ' + A);
  await compare(s3, wD, C, wC, 'a page on the new world ' + C);

  /* a jump past XP_CHECK_ADVANCE_MAX loads the world from disk again: the notes outlive the reload */
  const F = D + 60, s5 = stateAt(F), loads2 = I._CK.loads; I.ckTick(s5, data, ROOT); await idle();
  ok(I._CK.loads === loads2 + 1 && I._CK.tip === F, 'a long jump reloads the check world (' + D + ' -> ' + F + ')');
  await compare(s5, fullAt(F), A, wA, 'after a reload, a page still on ' + A);
  /* Dec 7 2026 (soak robot: every open tab stuck on its load block for hours): a NEW check process (a restart, a crash, a stop for a build's
   * memory) starts from the notes kept on disk, so pages painted from an older published world are still answered, never 'too old' */
  ok(fs.existsSync(path.join(data, 'live-notes.txt')), 'the notes are kept on disk');
  I.ckStop('paused');
  const G = F + 2, s6 = stateAt(G); I.ckTick(s6, data, ROOT); await idle();
  ok(I._CK.state === 'ready' && I._CK.tip === G, 'a new check process loaded the newest world and replayed to ' + G);
  const fG = fullAt(G);
  await compare(s6, fG, A, wA, 'after a new check process, a page still on ' + A);
  await compare(s6, fG, D, wD, 'after a new check process, a page on ' + D);
  ok((await I.ckMine(s6, wallets[0], A - 1)).floor === A, 'the oldest block the notes cover survives the new process');
  /* notes for other rules, a cut file or a bad line are never used: the new process starts its notes at its own world */
  const CHK = require('./sync-server/checker'), nf = path.join(data, 'live-notes.txt'), full = fs.readFileSync(nf, 'utf8'), L = CHK._LIVE;
  const tryRestore = (text, rs) => { fs.writeFileSync(nf + '.t', text); const keep = L.m; L.m = new Map(); const got = CHK._liveRestore(nf + '.t', rs); const n = L.m.size; L.m = keep; return got && n > 0; };
  ok(tryRestore(full, rsig) === true, 'the saved notes read back');
  ok(tryRestore(full, 'other-rules') === false && tryRestore(full.slice(0, full.length - 40), rsig) === false && tryRestore(full.replace(/\n[^\n]*\n/, '\nbad line\n'), rsig) === false, 'notes for other rules, a cut file or a bad line are refused');
  /* a pet name with a tab or a line break survives the file */
  { const keep = L.m, keepR = L.rsig; L.m = new Map([[1, ['a\tb\nc', 5, 4, 'x', 4]], [2, ['"q', 6, 6, 'y', 6]]]); L.rsig = 'r'; L.floor = 4; L.tip = 6; CHK._liveFile(nf + '.t'); CHK._liveSave(true);
    L.m = new Map(); const got = CHK._liveRestore(nf + '.t', 'r'); const a = L.m.get(1), b = L.m.get(2);
    ok(got && a && a[0] === 'a\tb\nc' && a[1] === 5 && a[2] === 4 && a[3] === 'x' && a[4] === 4 && b && b[0] === '"q', 'pet names with tabs, line breaks or quotes read back the same');
    L.m = keep; L.rsig = keepR; CHK._liveFile(''); }
  /* 3. a build runs: the check service stays up and advances while there is room, and steps aside when memory is tight */
  ok(I.ckBuildRoom() === true, 'with room for a build, the check service is kept');
  I._snap.running = true;
  const loads3 = I._CK.loads, E = F + 5, s4 = stateAt(E); I.ckTick(s4, data, ROOT); await idle();
  ok(I._CK.state === 'ready' && I._CK.tip === E && I._CK.loads === loads3 && I.ckInfo().duringBuild === true, 'during a build the check service keeps advancing (' + D + ' -> ' + E + ') and answers');
  ok((await I.ckAsk(s4, { plans: [{ tag: 'pet:feed' }], me: wallets[0], pending: [] })).ok === true, 'burn checks are answered during the build');
  process.env.XP_BUILD_FLOOR = String(1e9); I.ckTick(s4, data, ROOT);
  ok(I._CK.proc === null && I._CK.state === 'paused', 'when memory gets tight during a build the check service steps aside');
  delete process.env.XP_BUILD_FLOOR;
  I.ckTick(stateAt(E + 1), data, ROOT);
  ok(I._CK.proc === null && I._CK.state === 'paused', 'no new check service starts while the build runs');
  I._snap.running = false;
  I.ckStop('off');

  /* 4. HTTP */
  const { createServer } = require('./sync-server/server');
  let info = { tip: 100, ck: 100, world: 95, rsig: 'rX' }, asked = null;
  const srv = createServer({ getState: () => ({ tip: info.tip }), dataDir: data, mine: (me, since) => { asked = { me, since }; return { ok: true, tip: info.tip, since, floor: 90, rsig: 'rX', pets: [{ id: 7, owner: me }], fights: [], deeds: {}, mythicOwners: {}, breedReqs: [] }; }, live: () => info });
  await new Promise(r => srv.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.server.address().port, me0 = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q';
  let r = await fetch(base + '/xp/v1/mine?me=' + me0 + '&since=971600'), j = await r.json();
  ok(r.status === 200 && j.ok && j.pets[0].id === 7 && asked.me === me0 && asked.since === 971600 && r.headers.get('cache-control') === 'no-store', 'GET /xp/v1/mine answers, never cached');
  ok((await fetch(base + '/xp/v1/mine?me=nope&since=971600')).status === 400 && (await fetch(base + '/xp/v1/mine?me=' + me0 + '&since=x')).status === 400 && (await fetch(base + '/xp/v1/mine?me=1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD&since=971600')).status === 200, 'a bad wallet or block is refused, legacy addresses work');
  const ctl = new AbortController(), sr = await fetch(base + '/xp/v1/live', { signal: ctl.signal }), rd = sr.body.getReader(), dec = new TextDecoder();
  let txt = ''; const readUntil = async (re, ms) => { const t = Date.now(); while (!re.test(txt) && Date.now() - t < ms) { const x = await Promise.race([rd.read(), new Promise(r => setTimeout(() => r({ timeout: 1 }), ms))]); if (x.timeout || x.done) break; txt += dec.decode(x.value); } return re.test(txt); };
  ok(sr.status === 200 && /text\/event-stream/.test(sr.headers.get('content-type') || '') && await readUntil(/data: \{"tip":100/, 3000), 'GET /xp/v1/live opens a stream and sends the newest block at once');
  info = { tip: 101, ck: 101, world: 95, rsig: 'rX' };
  ok(await readUntil(/"tip":101/, 5000), 'a new block is pushed to the open stream within seconds');
  const h = await (await fetch(base + '/xp/v1/health')).json();
  ok(h.live && h.live.streams === 1 && h.live.pushes >= 1, 'health counts the open streams');
  ctl.abort(); await new Promise(r => setTimeout(r, 200));
  ok(srv.live.clients.size === 0, 'a closed stream is let go');
  const many = []; for (let i = 0; i < 8; i++) { const c = new AbortController(); many.push(c); await fetch(base + '/xp/v1/live', { signal: c.signal }); }
  ok((await fetch(base + '/xp/v1/live')).status === 503, 'at most 8 streams per address');
  many.forEach(c => c.abort());
  srv.server.close();

  /* 5. the page */
  const sp = fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8'), stl = fs.readFileSync(path.join(ROOT, 'js/v2-status.js'), 'utf8');
  const fn = sp.slice(sp.indexOf('function liveFollow()'), sp.indexOf('function liveStream()'));
  ok(/j\.rsig !== rsig/.test(fn) && /j\.since !== since/.test(fn) && /pageWallet\(\) !== me/.test(fn) && /takeMine\(\{ mode: 'diff'/.test(fn), 'the page merges a live answer only for its rules, its published block and its wallet, through takeMine');
  ok(/function follow\(\) \{\s*liveFollow\(\);(\s*topFresh\(\);)?\s*return followWorker\(\);/.test(sp), 'every refresh asks for live pets first; a finished device check still follows too');
  ok(/new EventSource\(base\(\) \+ '\/xp\/v1\/live'\)/.test(sp) && /liveStream\(\);\s*\}/.test(sp), 'a published-world page opens the live stream');
  /* Dec 7 2026 (play robot, Evan's wallet: his own discards took 45-90+ s to show): a pushed block with the server's check behind it must
   * start the page's own check worker at once, not wait for the 60 s poll. Runs the real liveStream with stubs. */
  { const ls = sp.slice(sp.indexOf('function liveStream()'), sp.indexOf('function startVerify('));
    const run = (ck, tip, checked) => { const k = { live: 0, worker: 0 }; let src = null;
      const f = new Function('EventSource', 'k', 'checkedTip', ls + `; var liveSrc = null, liveRetry = 0, liveTip = 0, serverReady = false, last = { man: { tip: 100 } }, liveStat = { pushes: 0 }, window = {};
        function liveOff() { return false; } function base() { return ''; } function noteHealth() {} function topFresh() {} function checkBack() {}
        function liveFollow() { k.live++; return Promise.resolve(false); } function followWorker() { k.worker++; return true; }
        liveStream(); return liveSrc;`);
      src = f(function ES() { this.close = () => {}; }, k, checked); src.onmessage({ data: JSON.stringify({ tip: tip, ck: ck }) }); return k; };
    const behind = run(100, 101, 100), ahead = run(101, 101, 100), known = run(0, 100, 100);
    await new Promise(r => setTimeout(r, 0));
    ok(behind.worker === 1 && behind.live === 0, 'a new block with the server\'s check behind starts the page\'s own check worker at once (' + JSON.stringify(behind) + ')');
    ok(ahead.live === 1 && ahead.worker === 1, 'with the server\'s check at the block, the page asks for live pets first (then its worker if that fails)');
    ok(known.worker === 0 && known.live === 0, 'a block the page already checked starts nothing'); }
  ok(/S\.liveTip >= ref/.test(stl) && /🟢 Live<\/span> · block ' \+ fmt\(live\)/.test(stl), 'the status line says Live at the newest block');
  fs.rmSync(data, { recursive: true, force: true });
  console.log(`live-pets-test: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
