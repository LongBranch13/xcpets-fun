#!/usr/bin/env node
/* Era checkpoints (Dec 20 2026, tools/lib/fork-replay.js): a replay whose gates differ from the rules file's own from block E on starts from
 * the newest saved era below E instead of the first burn. That is only right if (1) a resume from an era equals a full replay, and (2) the
 * gates above the era block really change nothing at or below it (the era keys read them as off). Both are checked on the real chain up to
 * block 977,499, where 14 gates switch on between the era at 977,000 and the tip (Pantry, Meat Grinder, Aspie, Wagmi days ...):
 *   - default gates: a full replay saves the eras it passes; a plain replay starts from the era at 977,000 and gives the same world
 *   - every gate in (977,000, 977,499] switched off: the full replay and the start from the SAME era (saved under the default gates) match
 *   - a gate whose rule never checks for null acts from the first burn when set to null (b >= null is true): no era for it
 *   - a gate moved to or below the era block gives another era key (no stale era), one moved above it does not
 * replay-budget: 2 (the two full replays to 977,499 are the proof; ~50 s each)
 *   node tools/fork-era-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
if (!process.env.XP_FORK_DISK) process.env.XP_FORK_DISK = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-era-test-'));
const FR = require('./lib/fork-replay');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const boot = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'api', 'boot.json'), 'utf8'));
const TIP = 977499, X = 977000, rows = boot.rows.filter(r => r.block_index <= TIP);
const sig = w => { const h = crypto.createHash('sha256'); ['pets', 'items', 'log', 'community', 'fights', 'breedReqs', 'listings', 'tokens', 'deeds', 'swaps', 'burnedBy', 'players'].forEach(k => h.update(k + '=' + JSON.stringify(w[k] === undefined ? null : w[k]) + '\n')); return h.digest('hex'); };
const names = (() => { const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-rules.js'), 'utf8'); return Array.from(new Set((src.match(/\bvar ACTIVATE_[A-Z0-9_]+|, ACTIVATE_[A-Z0-9_]+ =/g) || []).map(m => m.match(/ACTIVATE_[A-Z0-9_]+/)[0]))); })();
/* switch off every gate that opens between the era and the tip: null where the rules check for null (the usual test pattern), and moved
 * past the tip where they don't (`b >= null` is true: such a gate set to null acts from the first burn) */
function offAbove(c) { const D = c.__forkDefault, done = [];
  D.forEach((v, i) => { if (typeof v === 'number' && v > X && v <= TIP && c.__forkDisk.pure[i]) { /* an impure gate (acts while set, before its block) always replays from the first burn */ c.__forkSetGate(i, c.__forkDisk.nullSafe[i] ? null : TIP + 1); done.push(names[i].replace(/^ACTIVATE_|_BLOCK$/g, '') + (c.__forkDisk.nullSafe[i] ? '' : ' (moved)')); } });
  return done; }
function run(o, gates) { const c = FR.load(), V = c.V2Rules; const off = gates ? offAbove(c) : [];
  const H = Object.assign({}, c.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), t = Date.now();
  const w = V.replay(rows, H, [], Object.assign({ tip: TIP, live: c.LiveEngine.RealCore, dex: boot.dex }, o || {}));
  return { c, sig: sig(w), s: ((Date.now() - t) / 1000).toFixed(1), st: Object.assign({}, c.__forkDisk.stats), off }; }

const A = run({ _forkFull: true });
const eraFile = c => path.join(process.env.XP_FORK_DISK, c.__forkDisk.eraKey(rows, Object.assign({}, c.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), { live: 1, dex: boot.dex }, c.__forkGates(), X) + '.v8');
ok(fs.existsSync(eraFile(A.c)), 'a full replay with the rules file\'s own gates saved the era at ' + X + ' (' + A.s + ' s, ' + A.st.eraSaves + ' era(s) saved)');
const B = run();
ok(B.st.eraFrom === X && B.sig === A.sig, 'same gates, plain replay: starts from the era at ' + X + ' (' + B.s + ' s) and equals the full replay');
const F = run({ _forkFull: true }, true);
ok(F.off.length >= 5, F.off.length + ' gates between ' + X + ' and ' + TIP + ' switched off (' + F.off.join(', ') + ')');
ok(F.sig !== A.sig, 'switching them off changes the world (the check below can fail)');
const R = run(null, true);
ok(R.st.eraFrom === X && R.sig === F.sig, 'those gates off, plain replay: starts from the era saved under the default gates (' + R.s + ' s) and equals its own full replay (' + F.s + ' s)');
{ const c = FR.load(), H = Object.assign({}, c.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), k = g => c.__forkDisk.eraKey(rows, H, { live: 1, dex: boot.dex }, g, X), G = c.__forkGates().slice(), i = G.findIndex(v => typeof v === 'number' && v > 976000 && v <= X);
  const up = G.slice(), down = G.slice(); up[i] = X + 1; down[i] = X - 1 === G[i] ? X - 2 : X - 1;
  ok(i >= 0 && k(up) !== k(G) && k(down) !== k(G), 'a gate at or below the era block (' + names[i] + ' ' + G[i] + ') moved anywhere gives another era key');
  const j = G.findIndex((v, q) => typeof v === 'number' && v > X && c.__forkDisk.pure[q]); /* a pure gate: an impure one (e.g. ICE_CHILL reads clock(G)) keeps its value in the key on purpose */ const hi = G.slice(); hi[j] = null;
  ok(j >= 0 && k(hi) === k(G), 'a gate above the era block (' + names[j] + ') moved or off keeps the era key');
  ok(k(G) === c.__forkDisk.eraKey(rows.slice().reverse().concat([{ tx_index: 1, tx_hash: 'x', block_index: X + 5 }]), H, { live: 1, dex: boot.dex }, G, X), 'burns after the era block, and their order, do not change its key'); }
{ const c = FR.load(), D = c.__forkDisk, G = c.__forkGates(), i = names.indexOf('ACTIVATE_WAGMI_DAYS_FIX_BLOCK'), j = names.indexOf('ACTIVATE_PANTRY_BLOCK');
  const g1 = G.slice(); g1[i] = null; const g2 = G.slice(); g2[j] = null;
  ok(i >= 0 && !D.nullSafe[i] && D.firstDiff(g1, G, TIP) === -Infinity, 'WAGMI_DAYS_FIX has no null check (b >= null is true): switched to null it may act from the first burn, so no era is used');
  ok(j >= 0 && D.nullSafe[j] && D.firstDiff(g2, G, TIP) === G[j], 'PANTRY checks for null: switched to null it differs only from its own block ' + G[j]);
  /* Dec 20 2026 (PR 718's CI): `if (ACTIVATE_WAR_BLOCK != null) warSweep(...)` and warBred act while the gate is set, before its block, so a
   * checkpoint built with the war gate ahead is not one built with it off (eternal-war-test read the wrong one and failed) */
  const k = names.indexOf('ACTIVATE_WAR_BLOCK'), g3 = G.slice(); g3[k] = TIP + 5; const g4 = G.slice(); g4[k] = null;
  ok(k >= 0 && !D.pure[k] && D.firstDiff(g3, g4, TIP) === -Infinity && D.key(rows, {}, { tip: TIP, _forkSave: true }, g3) !== D.key(rows, {}, { tip: TIP, _forkSave: true }, g4), 'the war gate acts while set (impure): set ahead of the tip it gets its own key and replays from the first burn');
  const P = names.indexOf('ACTIVATE_POOL_DIP_BLOCK');
  ok(P >= 0 && D.pure[P], 'the Pool Dip gate is only compared with blocks (pure): moved above a checkpoint it shares it');
  ok(D.pure.filter(x => !x).length < D.pure.length / 3, D.pure.filter(x => !x).length + ' of ' + D.pure.length + ' gates are impure'); }
if (/xcp-era-test-/.test(process.env.XP_FORK_DISK)) fs.rmSync(process.env.XP_FORK_DISK, { recursive: true, force: true });
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
