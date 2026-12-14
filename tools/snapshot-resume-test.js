#!/usr/bin/env node
/* Build from the last world (Dec 2 2026): the server's builder continues from its private copy of the last world and replays only the
 * newer burns. A resumed build must publish the very same world as a full replay (same digest, byte for byte), or every desktop
 * page's background recheck would turn the server world off for these rules. Also: a changed burn list falls back to a full replay.
 *   node tools/snapshot-resume-test.js [--tip N|live]
 * Time (Dec 6 2026): two of its three builds are full replays (the one the resume starts from, and the full replay it is compared
 * with). They don't depend on each other, so the full replay runs in a child process (--full-only) at the same time as the first
 * build and the resume: about half the wall time, same reach. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), cp = require('child_process');
const S = require('./sync-server/snapshot');
const ROOT = path.resolve(__dirname, '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) fail++; };
function knownHashes() { const c = { window: {} }; c.window.window = c.window; c.self = c.window; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), c); return c.window.XCPETS_BLOCK_HASHES || {}; }
(async () => {
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const all = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
  /* A tip part way through the chain keeps this under the suite's 600 s limit as the game grows (three builds). The resume is the same
   * code at any height; --tip N (or 'live') picks another one. */
  const tipArg = (process.argv.indexOf('--tip') >= 0 ? process.argv[process.argv.indexOf('--tip') + 1] : '') || '';
  /* Dec 6 2026: a FIXED height (was 60% of the burn list, which moved up with every burn: 361-600 s on CI, timing out on busy runners).
   * The resume is the same code at any height (as before, a point part way through the chain); the builds now cost the same every day
   * (~200 s locally instead of ~370 s). --tip live checks today's tip. */
  const FIXED_TIP = 975000;
  const T = tipArg === 'live' ? boot.tip : +tipArg || Math.min(FIXED_TIP, all[all.length - 1].block_index);
  const rows = all.filter(r => r.block_index <= T);
  const hashes = Object.assign({}, knownHashes(), boot.hashes);
  const fullOnly = process.argv.indexOf('--full-only') >= 0 ? process.argv[process.argv.indexOf('--full-only') + 1] : '';
  const fullBuild = async dir => { const f = await S.buildSnapshot({ hashes, dex: boot.dex, compress: false, views: false, rows: rows, tip: T, outDir: path.join(dir, 'full', 'pending-' + T), resume: false });
    return { digest: f.manifest.digest, cp: f.manifest.checkpoint && f.manifest.checkpoint.files.map(x => x.sha256), replayMs: f.manifest.replayMs }; };
  if (fullOnly) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'xcpets-resume-full-'));
    try { fs.writeFileSync(fullOnly, JSON.stringify(await fullBuild(d))); } finally { fs.rmSync(d, { recursive: true, force: true }); } process.exit(0); }
  /* the full replay to T, in its own process while this one builds and resumes */
  const fullOut = path.join(os.tmpdir(), 'xcpets-resume-full-' + process.pid + '.json');
  let child = null;
  const fullDone = new Promise(res => { const c = child = cp.spawn(process.execPath, process.execArgv.concat([__filename, '--tip', String(T), '--full-only', fullOut]), { stdio: ['ignore', 'inherit', 'inherit'] });
    c.on('exit', code => res(code)); c.on('error', e => { console.error(e); res(1); }); });
  /* resume point: a few blocks back that still leaves burns to apply */
  const blocks = Array.from(new Set(rows.map(r => r.block_index))).filter(b => b <= T);
  const A = blocks[Math.max(0, blocks.length - 4)] - 1;
  const upTo = b => rows.filter(r => r.block_index <= b);
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'xcpets-resume-'));
  const out = t => path.join(data, 'world', 'pending-' + t);
  const base = { hashes, dex: boot.dex, compress: false, views: false };
  try {
    const a = await S.buildSnapshot(Object.assign({}, base, { rows: upTo(A), tip: A, outDir: out(A) }));
    ok(a.manifest.build2.resumedFrom == null && a.manifest.build2.why === 'none', 'first build replays everything (' + a.manifest.build2.why + ', ' + Math.round(a.manifest.replayMs / 1000) + ' s)');
    ok(fs.existsSync(path.join(data, 'world', a.rsig, 'resume', 'meta.json')), 'the builder keeps a private copy of its last world');
    const b = await S.buildSnapshot(Object.assign({}, base, { rows: upTo(T), tip: T, outDir: out(T) }));
    console.log('tip ' + T + ', pets ' + a.manifest.n + ' table entries; ms full ' + JSON.stringify(a.manifest.build2.ms) + ' resumed ' + JSON.stringify(b.manifest.build2.ms));
    ok(b.manifest.build2.resumedFrom === A, 'next build continues from block ' + A + ' (' + b.manifest.build2.why + ', ' + Math.round(b.manifest.replayMs / 1000) + ' s, ' + upTo(T).filter(r => r.block_index > A).length + ' new burns)');
    const code = await fullDone, f = code === 0 && fs.existsSync(fullOut) ? JSON.parse(fs.readFileSync(fullOut, 'utf8')) : null;
    ok(!!f, 'the full replay to ' + T + ' finished (child exit ' + code + (f ? ', ' + Math.round(f.replayMs / 1000) + ' s' : '') + ')');
    ok(f && b.manifest.digest === f.digest, 'resumed world = full replay, byte for byte (' + b.manifest.digest.slice(0, 16) + ' vs ' + (f ? f.digest.slice(0, 16) : '-') + ')');
    ok(f && JSON.stringify(b.manifest.checkpoint && b.manifest.checkpoint.files.map(x => x.sha256)) === JSON.stringify(f.cp), 'the published checkpoint (what pages catch up from) is the same too');
    /* the private copy now holds block T: inputs that moved must never be continued */
    const dir = path.join(data, 'world', b.rsig, 'resume'), ctx = S.workerFns(); S.loadRules(ctx);
    const want = (rs, tip) => ({ rsig: b.rsig, tip: tip, rows: rs, hashes, dex: ctx.V2Sales.normalizeDex(JSON.parse(JSON.stringify(boot.dex))) });
    const old = rows.find(r => r.block_index <= A && r.block_index > A - 2000);
    ok(S.loadResume(ctx, dir, want(upTo(T).filter(r => r !== old), T + 1)).why === 'removed', 'a burn missing from the list (reorg) replays everything');
    ok(S.loadResume(ctx, dir, Object.assign(want(upTo(T), T + 1), { rsig: 'r' + '0'.repeat(32) })).why === 'rules', 'new rules replay everything');
    const h2 = Object.assign({}, hashes); h2[A] = '0'.repeat(64);
    ok(S.loadResume(ctx, dir, Object.assign(want(upTo(T), T + 1), { hashes: h2 })).why === 'reorg-hash', 'a changed block hash replays everything');
    ok(S.loadResume(ctx, dir, want(upTo(T), T + 1)).res, 'the same inputs plus a new block continue');
    process.env.XP_FULL_EVERY_MIN = '0.0001';
    ok(S.loadResume(ctx, dir, want(upTo(T), T + 1)).why === 'full-due', 'a full replay again once the last one is older than XP_FULL_EVERY_MIN');
  } finally { fs.rmSync(data, { recursive: true, force: true }); try { if (child && child.exitCode == null) child.kill(); fs.rmSync(fullOut, { force: true }); } catch (e) { } }
  console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
