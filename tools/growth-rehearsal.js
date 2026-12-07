#!/usr/bin/env node
'use strict';
/* GROWTH REHEARSAL (Dec 6 2026; back-end scale audit item 4: "weekly growth rehearsal, fake 2x / 4x world"). Dev tooling only: it
 * publishes nothing and changes nothing the live server writes.
 *
 * The game grows ~8k pets a day and every part of the back end replays and holds every pet. This builds a fake bigger game from the
 * real burn list and measures what the sync server would pay for it:
 *   - replay time and peak memory (max RSS, heap after the replay) of a full replay,
 *   - the view split (tools/sync-server/split.js write(), the slim files every fast page reads): time, files, bytes, biggest files,
 *   - optional (--species-rank): the per-species rank files split.write writes behind its off-by-default `speciesRank` option.
 *
 * How the bigger game is made: every burn row is kept, and at scale S each row gets about S-1 copies (whole copies, plus a copy for a
 * deterministic share of the rows for a fraction: 2.5 = 1 copy of every row + a second copy of half the rows). A copy is the same burn
 * by a twin wallet (same address type and length, last characters changed per copy), in the same block, with its own tx hash, right
 * after the original (tx_index + k/16). Same blocks = same block hashes and the same rule gates. Twin wallets hatch, feed (runs name places
 * in their own lists), roll and quest like the original; a burn that names a pet by number (breed A:B, gifts...) names the original's
 * pet and is refused, which is cheap. So this is a rehearsal of S times the players (load: pets, owners, burns, view size), not an exact
 * copy of the game. Twins' hatches take pet numbers, so a real burn that names a pet by number names another pet in the bigger game, and
 * whole-game numbers (halvings by total burned, community thresholds, shared pools) move earlier: Dec 6 2026 at 978,970, x1 refused 231
 * real burns, x2 refused 4,621 real + 4,809 twin of 15,066 (pets still 2.26x, alive 1.95x). Each line prints those counts.
 *
 * Each scale runs in its own node process (fresh heap; peak memory is that process's own).
 *   node tools/growth-rehearsal.js                                 scales 1,2,4 on api/boot.json (node tools/feed-pull.js first)
 *   node tools/growth-rehearsal.js --scales 2,4 --species-rank --heap 14000 [--tip N] [--rows N] [--boot FILE] [--json OUT]
 *   --rows N     only the oldest N burns (a small slice; the test uses this). --tip defaults to the last block of the slice.
 *   --heap MB    heap cap of each scale's process (default 12000). A 4x world needs ~4x a 1x world's memory.
 *   --keep DIR   keep each scale's view files under DIR/<scale>/ (default: written to a temp folder and removed).
 * Prints one line per scale and, with --json, writes every number to OUT. */
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), crypto = require('crypto'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; }, has = k => A.indexOf(k) >= 0;

/* ---- the fake bigger burn list (pure; exported for the test) ---- */
const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
/** twinAddr(addr, k): copy k's wallet for addr. Same prefix, type and length; the last 6 characters come from a hash of (addr, k). */
function twinAddr(addr, k) {
  if (!addr || !k) return addr;
  const s = String(addr), h = crypto.createHash('sha256').update(s + '|twin|' + k).digest();
  const abc = /^(bc1|tb1|bcrt1)/i.test(s) ? B32 : B58, n = Math.min(6, Math.max(1, s.length - 4));
  let tail = ''; for (let i = 0; i < n; i++) tail += abc[h[i] % abc.length];
  return s.slice(0, s.length - n) + tail;
}
/** copiesOf(row, scale): how many extra copies this row gets at that scale (floor(scale) - 1, plus one for a hash share of the fraction). */
function copiesOf(row, scale) {
  const whole = Math.floor(scale), frac = scale - whole;
  let n = Math.max(0, whole - 1);
  if (frac > 1e-9) { const h = crypto.createHash('sha256').update(String(row.tx_hash) + '|frac').digest().readUInt32BE(0) / 4294967296; if (h < frac) n++; }
  return n;
}
/** scaleRows(rows, scale): the real rows plus their twins, in chain order (block, then tx_index). Original rows are never changed. */
function scaleRows(rows, scale) {
  if (!(scale >= 1)) throw new Error('scale must be >= 1');
  const out = [];
  rows.forEach(r => {
    const base = Number(r.tx_index); /* originals keep their tx_index: the replay merges burns with DEX events by it */
    out.push(r);
    const n = Math.min(15, copiesOf(r, scale));
    for (let k = 1; k <= n; k++) out.push(Object.assign({}, r, { tx_index: base + k / 16, source: twinAddr(r.source, k), tx_hash: crypto.createHash('sha256').update(String(r.tx_hash) + '|copy|' + k).digest('hex') }));
  });
  return out.sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
}

function knownHashes() {
  const ctx = { window: {} }; ctx.window.window = ctx.window; ctx.self = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), ctx);
  return ctx.window.XCPETS_BLOCK_HASHES || ctx.XCPETS_BLOCK_HASHES || {};
}
function dirBytes(dir) { let n = 0, f = 0; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n += fs.statSync(p).size; f++; } }); })(dir); return { bytes: n, files: f }; }

/* ---- one scale, in its own process ---- */
async function child() {
  const S = require('./sync-server/snapshot'), split = require('./sync-server/split');
  const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api/boot.json')), 'utf8'));
  const scale = +opt('--scale');
  let rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
  if (opt('--rows')) rows = rows.slice(0, +opt('--rows'));
  const tip = +(opt('--tip') || (opt('--rows') ? rows[rows.length - 1].block_index : boot.tip));
  rows = rows.filter(r => r.block_index <= tip);
  const big = scaleRows(rows, scale), hashes = Object.assign({}, knownHashes(), boot.hashes || {});
  const ctx = S.workerFns();
  const t0 = process.hrtime.bigint();
  let world = S.replayWorld(ctx, big, hashes, tip, boot.dex || null);
  const replayMs = Number(process.hrtime.bigint() - t0) / 1e6 | 0;
  /* how faithful the fake game is: refused burns among the real rows and among the twins' rows (a twin's burn that names a pet by number
   * is refused; prices that follow the total burned, like halvings, move earlier in a bigger game, so a real row can be refused too) */
  const real = new Set(rows.map(r => r.tx_hash)), refused = { real: 0, twin: 0 };
  (world.log || []).forEach(e => { if (e && e.kind === 'rejected') refused[real.has(e.tx) ? 'real' : 'twin']++; });
  const pets = world.pets.length, alive = world.pets.filter(p => !p.dead && !p.released).length, owners = new Set(world.pets.map(p => p.owner)).size;
  if (global.gc) global.gc();
  const heapAfterMB = Math.round(process.memoryUsage().heapUsed / 1048576);
  const rssAfterReplayMB = Math.round(process.resourceUsage().maxRSS / 1024);
  const keep = opt('--keep'), dir = keep ? path.join(path.resolve(keep), String(scale)) : fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-growth-'));
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const t1 = process.hrtime.bigint();
  const man = await split.write(dir, world, { tip: tip, rsig: 'growth-rehearsal', ctx: ctx, rows: big, speciesRank: has('--species-rank') });
  const splitMs = Number(process.hrtime.bigint() - t1) / 1e6 | 0;
  world = null;
  const disk = dirBytes(dir);
  let species = null;
  if (has('--species-rank')) { const sd = path.join(dir, split.SPECIES_DIR); species = fs.existsSync(sd) ? dirBytes(sd) : { bytes: 0, files: 0 }; }
  if (!keep) fs.rmSync(dir, { recursive: true, force: true });
  const out = { scale, rows: big.length, realRows: rows.length, refused, tip, pets, alive, owners, replayMs, heapAfterMB, rssAfterReplayMB, splitMs, peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024),
    view: { files: man.files, bytes: man.bytes, diskFiles: disk.files, diskBytes: disk.bytes /* + the .br / .gz copies */, largestOwner: man.largestOwner, largestPage: man.largestPage, largestShard: man.largestShard }, species };
  process.stdout.write('\n' + JSON.stringify(out) + '\n');
}

function runScale(scale) {
  const args = ['--expose-gc', '--max-old-space-size=' + (+opt('--heap') || 12000), __filename, '--child', '--scale', String(scale)];
  ['--boot', '--tip', '--rows', '--keep'].forEach(k => { if (opt(k) != null) args.push(k, opt(k)); });
  if (has('--species-rank')) args.push('--species-rank');
  return new Promise((res, rej) => cp.execFile(process.execPath, args, { maxBuffer: 1 << 26 }, (e, so, se) => {
    if (e) return rej(new Error('scale ' + scale + ': ' + String(se || e.message).split('\n').filter(Boolean).slice(-3).join(' | ')));
    res(JSON.parse(so.trim().split('\n').pop()));
  }));
}
const MB = n => (n / 1048576).toFixed(1) + ' MB';
async function main() {
  const scales = (opt('--scales') || '1,2,4').split(',').map(Number).filter(x => x >= 1);
  const all = [];
  for (const s of scales) {
    const r = await runScale(s); all.push(r);
    console.log(`x${s}  rows ${r.rows} (refused: ${r.refused.real} real, ${r.refused.twin} twin)  pets ${r.pets} (alive ${r.alive}, ${r.owners} owners)  replay ${(r.replayMs / 1000).toFixed(1)} s  heap ${r.heapAfterMB} MB  peak RSS ${r.peakRssMB} MB  ` +
      `split ${(r.splitMs / 1000).toFixed(1)} s, ${r.view.files} files, ${MB(r.view.bytes)} JSON + .br/.gz = ${MB(r.view.diskBytes)} on disk (biggest page ${MB(r.view.largestPage.bytes || 0)}, shard ${MB(r.view.largestShard.bytes || 0)})` +
      (r.species ? `  species ranks ${r.species.files} files ${MB(r.species.bytes)}` : ''));
  }
  if (all.length > 1 && all[0].scale === 1) all.slice(1).forEach(r => console.log(`x${r.scale} vs x1: pets ${(r.pets / all[0].pets).toFixed(2)}x  replay ${(r.replayMs / all[0].replayMs).toFixed(2)}x  peak RSS ${(r.peakRssMB / all[0].peakRssMB).toFixed(2)}x  split ${(r.splitMs / Math.max(1, all[0].splitMs)).toFixed(2)}x  view bytes ${(r.view.bytes / all[0].view.bytes).toFixed(2)}x`));
  if (opt('--json')) fs.writeFileSync(path.resolve(opt('--json')), JSON.stringify({ at: new Date().toISOString(), scales: all }, null, 1));
}
if (require.main === module) (has('--child') ? child() : main()).catch(e => { console.error(e.stack || e); process.exit(1); });
module.exports = { twinAddr, copiesOf, scaleRows };
