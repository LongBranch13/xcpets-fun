#!/usr/bin/env node
/* One-time gate actions happen at the same block in a resumed world as in a full replay (Dec 14 2026).
 *
 * Why: lookSweep keeps a per-world memory (a WeakMap keyed by the world object). A world resumed from a checkpoint is a new object,
 * so its first sweep took the full pass, which returned before the one-time Holo foil move (ACTIVATE_FOIL_HOME_BLOCK 980,085): a
 * resumed world moved the foils one sweep late and all four resume-equiv tests went red on main. resume-equiv only catches that when
 * a checkpoint happens to sit just before a gate, so this test makes every one-time action land just after one.
 *
 *  1. Finds every one-time action in js/v2-rules.js by its "done" flag (w.X = G / = ACTIVATE_..._BLOCK / = { block: ... }, M.X = at,
 *     or `|| w.X) return; w.X = true;`)
 *     and the gate(s) its function reads. Each must be called straight from the block loop or the tip sweeps, or from a function
 *     listed in VIA with a reason (never from inside a per-world memory's first-pass branch).
 *  2. Every new WeakMap / WeakSet in the rules (per-world memory that a resume does not carry) must be listed in CACHES with a reason.
 *  3. Live chain: every one-time gate moved to tip + 2. A full replay to tip + 3 (one world swept all along, in a child process)
 *     must equal a checkpoint at the tip resumed to tip + 3 (a new world object, as a page or the server resumes).
 *   node --max-old-space-size=9000 tools/resume-once-test.js [--boot FILE] [--static] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; return !!c; };
const SRC = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8'), L = SRC.split('\n');

/* per-world memory in the rules: a resumed world starts with none of it, so its first use must do everything a later use does */
const CACHES = {
  LSM: 'lookSweep: looks seen per pet; first pass checks every pet, then runs foilHome like a later pass (Dec 14 2026 fix)',
  LSD: 'lookSweep: pets changed since the last sweep',
  ECD: 'earnSweep: earn candidates; first pass checks every pet and runs earnDay like a later pass',
  GEN_CACHE: 'genOf: generation memo, a pure function of the parents',
  DRYW: 'dry-run views (never a replayed world)',
  PX: 'dryWorld proxy (pre-sign dry run only)', ISP: 'dryWorld proxy (pre-sign dry run only)', PT: 'dryWorld proxy (pre-sign dry run only)'
};
/* a one-time action called from somewhere other than the block loop / tip sweeps: why that caller always runs */
const VIA = {
  foilHome: 'lookSweep: both the first (full) pass and later passes call it',
  oneSeatOffSweep: 'mgSweep: its first statement after the Mythic gate and the w.cem.mg check (world state, carried by a resume)',
  grantJx: 'also called from the block loop', spinsGate: 'also called from the block loop', jackpotChildSweep: 'also called from the block loop',
  jackpotNobreedSweep: 'also called from the block loop', questLaunch: 'also called from the block loop'
};

/* 1. one-time actions */
const LOOP = L.findIndex(l => /^\s+spinsGate\(w, e\.b\); mgSweep\(w, e\.b, blockHashes\);/.test(l)), TIPL = L.findIndex(l => /ROLL_BH = null; lookSweep\(w, tip\);/.test(l));
ok(LOOP > 0 && TIPL > 0, 'found the block loop sweeps (line ' + (LOOP + 1) + ') and the tip sweeps (line ' + (TIPL + 1) + ')');
const onMap = {}; for (const m of SRC.matchAll(/function (\w+On)\(b\) \{ return (ACTIVATE_\w+_BLOCK) != null/g)) onMap[m[1]] = m[2];
const FLAG = /\b[wM]\.(\w+) = (?:ACTIVATE_\w+_BLOCK|G;|at;|\{ block: (?:ACTIVATE_\w+_BLOCK|b)\b)/; /* w.X = G / = the gate / = { block: ... }, M.X = at */
const once = new Map();
const FLAGT = /\|\| w\.(\w+)\) return; w\.\1 = true;/; /* if (... || w.X) return; w.X = true; (mythicKeepSweep) */
L.forEach((l, i) => {
  if (!FLAG.test(l) && !FLAGT.test(l)) return;
  let j = i; while (j >= 0 && j > i - 40 && !/function \w+\(/.test(L[j])) j--;
  const fm = j >= 0 && /function (\w+)\(/.exec(L[j]); if (!fm) return;
  const text = L.slice(j, i + 1).join('\n'), gates = new Set();
  for (const g of text.matchAll(/\b(?:ACTIVATE_\w+_BLOCK|[A-Z][A-Z0-9_]*_(?:SNAPSHOT|GRANT)_BLOCK)\b/g)) gates.add(g[0]);
  for (const o of text.matchAll(/\b(\w+On)\(b\)/g)) if (onMap[o[1]]) gates.add(onMap[o[1]]);
  const prev = once.get(fm[1]) || new Set(); gates.forEach(g => prev.add(g)); once.set(fm[1], prev);
});
ok(once.size >= 20 && once.has('foilHome') && once.has('oneSeatOffSweep') && once.has('refundGrant'), once.size + ' one-time actions found (foilHome, oneSeatOffSweep, refundGrant among them)');
for (const [f, gates] of once) {
  const calls = []; L.forEach((l, i) => { if (new RegExp('\\b' + f + '\\(').test(l) && !new RegExp('function ' + f + '\\(').test(l)) calls.push(i); });
  const loop = calls.includes(LOOP) && calls.includes(TIPL);
  ok(gates.size > 0, f + ': reads its gate (' + [...gates].join(', ') + ')');
  ok(loop || VIA[f], f + ': runs from the block loop and the tip sweeps' + (VIA[f] && !loop ? ' (via: ' + VIA[f] + ')' : ''));
}

/* 2. per-world memory */
const made = [...SRC.matchAll(/\b(?:var )?(\w+) = (?:typeof Weak(?:Map|Set) [!=]== '(?:function|undefined)' \? )?new Weak(?:Map|Set)\(\)/g)].map(m => m[1]);
for (const m of SRC.matchAll(/, (\w+) = new Weak(?:Map|Set)\(\)/g)) made.push(m[1]);
const uniq = [...new Set(made)];
ok(uniq.length >= 5, uniq.length + ' WeakMap / WeakSet in the rules: ' + uniq.join(', '));
uniq.forEach(n => ok(CACHES[n], n + ': listed (' + (CACHES[n] || 'NEW per-world memory: its first use must do everything a later use does; add it to CACHES with why') + ')'));

if (A.includes('--static')) { console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0); }

/* 3. live chain: every one-time gate just after the tip */
function stateHash(world) {
  const h = crypto.createHash('sha256'), seen = new Set();
  (function canon(v) {
    if (!v || typeof v !== 'object') { h.update(JSON.stringify(v === undefined ? null : v)); h.update('\n'); return; }
    if (seen.has(v)) { h.update('"@"\n'); return; } seen.add(v);
    if (Array.isArray(v)) { h.update('['); for (let i = 0; i < v.length; i++) canon(v[i]); h.update(']'); return; }
    const ks = Object.keys(v).sort(); h.update('{');
    for (const k of ks) { if (typeof v[k] === 'function') continue; h.update(JSON.stringify(k)); h.update(':'); canon(v[k]); }
    h.update('}');
  })(world);
  return h.digest('hex');
}
const bootF = path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json'));
const boot = JSON.parse(fs.readFileSync(bootF, 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const G = tip + 2, END = tip + 3, GATES = new Set(); once.forEach(gs => gs.forEach(g => GATES.add(g)));
const HELD = { ACTIVATE_WAR_BLOCK: 'held by Jake (war launches last)' };
const moved = [...GATES].filter(g => !HELD[g]);
const edit = t => { let n = 0; for (const g of moved) { const re = new RegExp('((?:\\bvar |, )' + g + ' = )(?:\\d+|null)\\b'); if (re.test(t)) { t = t.replace(re, '$1' + G); n++; } } edit.n = n; return t; };
const ctx = require('./lib/fork-replay').load({ edit, disk: false }), V = ctx.V2Rules, E = ctx.LiveEngine;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
for (let b = tip; b <= END; b++) if (!hashes[b]) hashes[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0');
const opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });

if (process.env.XP_RESUME_ONCE_CHILD) { /* the world swept all along */
  const w = V.replay(rows, hashes, [], opts(END));
  console.log('REF ' + JSON.stringify({ h: stateHash(w) })); process.exit(0);
}
ok(edit.n === moved.length, moved.length + ' one-time gates moved to ' + G + ' (tip ' + tip + '): ' + moved.map(g => g.replace(/^ACTIVATE_|_BLOCK$/g, '')).join(', '));
const ref = new Promise(res => {
  const c = spawn(process.execPath, [process.execArgv.find(a => /max-old-space/.test(a)) || '--max-old-space-size=9000', __filename, '--boot', bootF], { env: Object.assign({}, process.env, { XP_RESUME_ONCE_CHILD: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; c.stdout.on('data', d => { out += d; });
  c.on('exit', code => { const m = /REF (\{.*\})\s*$/.exec(out); let got = null; try { got = m && JSON.parse(m[1]); } catch (e) { } res(code === 0 && got ? got.h : null); });
});
V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const wr = V.replay(rows, hashes, [], Object.assign(opts(END), { _forkUse: tip }));
const hr = stateHash(wr);
ok(wr.foilHome === G && wr.cem && wr.cem.mg && wr.cem.mg.oneSeatOff === G && wr.refundDone === G, 'the resumed world ran the one-time actions at ' + G + ' (foilHome ' + wr.foilHome + ', oneSeatOff ' + (wr.cem && wr.cem.mg && wr.cem.mg.oneSeatOff) + ', refund ' + wr.refundDone + ')');
ref.then(hf => {
  ok(!!hf, 'full replay (child) finished');
  ok(hf === hr, 'resumed at the tip == swept all along, every one-time gate at ' + G + ' (' + String(hf).slice(0, 12) + ' / ' + hr.slice(0, 12) + ')');
  console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0);
});
