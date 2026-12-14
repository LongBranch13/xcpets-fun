#!/usr/bin/env node
/* Pre-sign parity over the real chain (Dec 2 2026, place-by-place audit; dev tooling, not a test, not loaded by any page).
 * Replays api/boot.json once. Just before each burn from --from is judged, the world is exactly what that burn met, so the pre-sign check is
 * asked about it there: V2Rules.sendBlock(w, { tag, amount }, block - 1, { me: source }). Then the real result is compared:
 *   missed  = the rules rejected the burn but the check would have let it be signed (XCPETS burned for nothing: top severity)
 *   blocked = the check would have refused a burn the rules accepted (a player stopped for no reason)
 * --dry-only asks only V2Rules.dryRunWhy (the real handle() on a copy-on-write world) to measure it apart from the hand-written checks.
 * The rules file on disk is not changed: one line is added in memory around the replay's handle() call.
 * --pre-sweep (Dec 7 2026) asks about every burn of a block from the world BEFORE that block's sweeps ran, as a page does (its world is swept
 * only to its tip and the check judges tip + 1): this is how the quest nap gap (#4100 at 979,133) hid. Earlier burns of the same wallet in
 * the block go in as burns still on their way.
 *   node tools/feed-pull.js && node --max-old-space-size=9000 tools/dry-run-parity.js [--from 971501] [--dry-only] [--json out.json]
 * Notes: no pending burns exist in a replay, so two burns of one wallet in one block are judged as if the first had confirmed; the block hash
 * of the burn's own block is known here (a page doesn't know it yet). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
const FROM = Number(opt('--from') || 971501), DRY = A.includes('--dry-only'), PRE = A.includes('--pre-sweep');
const SCRIPTS = ['js/species-registry.js', 'rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/v2-sales.js', 'js/block-hashes.js'];
const ANCHOR = 'var np0 = w.nextPet, res = handle(w, r, t, amt, bh, L);';
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
win.addEventListener = () => {}; win.window = win; win.self = win;
const c = vm.createContext(win);
for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG}', c); continue; }
  const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue; let s = fs.readFileSync(p, 'utf8');
  if (f === 'js/v2-rules.js') { if (s.split(ANCHOR).length !== 2) throw new Error('dry-run-parity: anchor not found once in js/v2-rules.js: ' + ANCHOR); s = s.replace(ANCHOR, () => 'var __pre = self.__PRE ? self.__PRE(w, r, amt) : null; ' + ANCHOR + ' if (self.__POST) self.__POST(r, res, __pre);'); 
    if (PRE) { const BA = 'ROLL_BH = null; /* SHINY: only a burn\'s own pets roll with its block hash */'; if (s.split(BA).length !== 2) throw new Error('dry-run-parity: block anchor not found once: ' + BA); s = s.replace(BA, () => BA + ' if (self.__BLK) self.__BLK(w, e);'); } }
  vm.runInContext(s, c, { filename: f }); }
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api/boot.json')), 'utf8'));
const H = Object.assign({}, c.XCPETS_BLOCK_HASHES, boot.hashes), V = c.V2Rules;
const dex = boot.dex && c.V2Sales && c.V2Sales.normalizeDex ? c.V2Sales.normalizeDex(boot.dex) : boot.dex || undefined;
const tagOf = h => { try { return /^[0-9a-f]+$/i.test(h || '') ? Buffer.from(h, 'hex').toString('utf8') : String(h || ''); } catch (e) { return String(h); } };
const per = {}, missed = [], blocked = [], threw = []; let n = 0, both = 0, ms = 0;
const byBlock = {}, early = {}; let lastB = null;
if (PRE) boot.rows.forEach(r => { if (r.block_index >= FROM && /^pet:/i.test(tagOf(r.tag))) (byBlock[r.block_index] = byBlock[r.block_index] || []).push(r); });
if (PRE) Object.keys(byBlock).forEach(k => byBlock[k].sort((a, b) => (a.tx_index || 0) - (b.tx_index || 0)));
c.__BLK = (w, e) => { if (e.b === lastB) return; lastB = e.b; const rows = byBlock[e.b]; if (!rows) return; const mine = {};
  rows.forEach(r => { const tag = tagOf(r.tag), amt = Number(r.quantity) / 1e8, pend = mine[r.source] || (mine[r.source] = []), t0 = process.hrtime.bigint(); let why;
    try { why = DRY ? V.dryRunWhy(w, { tag, amount: amt }, e.b - 1, { me: r.source, pending: pend.slice() }) : V.sendBlock(w, { tag, amount: amt }, e.b - 1, { me: r.source, pending: pend.slice() }); } catch (x) { why = { threw: String(x && x.message || x) }; }
    early[r.tx_hash] = { why, ms: Number(process.hrtime.bigint() - t0) / 1e6 }; pend.push(tag); }); };
c.__PRE = (w, r, amt) => { if (r.block_index < FROM || !/^pet:/i.test(tagOf(r.tag))) return null; const tag = tagOf(r.tag), t0 = process.hrtime.bigint(); let why; if (PRE) { const E = early[r.tx_hash]; if (!E) return null; why = E.why; const act = (V.parseTag(tag) || {}).action || '?', q = per[act] || (per[act] = { n: 0, ms: 0, max: 0, missed: 0, blocked: 0 }); q.n++; q.ms += E.ms; if (E.ms > q.max) q.max = E.ms; n++; ms += E.ms; return { why, tag, act }; }
  try { why = DRY ? V.dryRunWhy(w, { tag, amount: amt }, r.block_index - 1, { me: r.source }) : V.sendBlock(w, { tag, amount: amt }, r.block_index - 1, { me: r.source, pending: [] }); } catch (e) { why = { threw: String(e && e.message || e) }; } const de = V.dryRunErr && V.dryRunErr(); if (de && !why) why = { threw: 'dry run crashed (the check let it through): ' + de.msg };
  const d = Number(process.hrtime.bigint() - t0) / 1e6, act = (V.parseTag(tag) || {}).action || '?', q = per[act] || (per[act] = { n: 0, ms: 0, max: 0, missed: 0, blocked: 0 }); q.n++; q.ms += d; if (d > q.max) q.max = d; n++; ms += d;
  return { why, tag, act }; };
c.__POST = (r, res, pre) => { if (!pre) return; const real = !!(res && res.kind === 'rejected'), q = per[pre.act];
  if (pre.why && typeof pre.why === 'object') { threw.push({ block: r.block_index, tx: r.tx_hash, tag: pre.tag, why: pre.why.threw }); return; }
  if (real && pre.why) both++; else if (real) { q.missed++; missed.push({ block: r.block_index, tx: r.tx_hash, wallet: r.source, tag: pre.tag, amount: Number(r.amount), rules: res.msg }); }
  else if (pre.why) { q.blocked++; blocked.push({ block: r.block_index, tx: r.tx_hash, wallet: r.source, tag: pre.tag, check: String(pre.why), result: res && res.kind }); } };
const t0 = Date.now(); V.replay(boot.rows, H, [], { tip: boot.tip, live: c.LiveEngine.RealCore, dex });
console.log('replayed to ' + boot.tip + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s; ' + (DRY ? 'dryRunWhy' : 'sendBlock') + ' asked about ' + n + ' burns from block ' + FROM + ' (avg ' + (ms / Math.max(n, 1)).toFixed(1) + ' ms)');
console.log('rejected and refused: ' + both + ' | MISSED (rejected, check let it through): ' + missed.length + ' | BLOCKED (accepted, check refused): ' + blocked.length + ' | threw: ' + threw.length);
missed.forEach(x => console.log('MISSED  ' + x.block + ' ' + x.wallet.slice(0, 12) + ' ' + x.tag.slice(0, 50) + ' ' + x.amount + ' | ' + String(x.rules).slice(0, 160)));
blocked.forEach(x => console.log('BLOCKED ' + x.block + ' ' + x.wallet.slice(0, 12) + ' ' + x.tag.slice(0, 50) + ' (' + x.result + ') | ' + x.check.slice(0, 160)));
threw.forEach(x => console.log('THREW   ' + x.block + ' ' + x.tag.slice(0, 50) + ' | ' + x.why.slice(0, 160)));
Object.keys(per).sort((a, b) => per[b].ms - per[a].ms).forEach(k => { const q = per[k]; console.log('ACTION ' + k.padEnd(10) + ' burns ' + String(q.n).padStart(5) + ' avg ' + (q.ms / q.n).toFixed(1).padStart(7) + ' ms max ' + q.max.toFixed(0).padStart(6) + ' ms missed ' + q.missed + ' blocked ' + q.blocked); });
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ tip: boot.tip, from: FROM, dry: DRY, missed, blocked, threw, per }, null, 1));
