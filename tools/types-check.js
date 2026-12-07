#!/usr/bin/env node
/* Type checks (Dec 7 2026, Jake chose "Burn files first, ratchet"). We keep JavaScript; TypeScript's free checker (tsc, no build
 * step, nothing shipped to players) reads js/, rjs/ and tools/sync-server/ and reports mistakes like maths on a word, a field that
 * doesn't exist or a misspelled shared name (V2SFX for V2Sfx) before a player sees them.
 *
 * RATCHET: today's warnings are written down per file in tools/types/baseline.json. A change fails only when it ADDS a warning
 * (same file, same kind and wording, more of them than the list allows). Fixing old ones never fails: run --write to lock the
 * smaller list in. A file with no warnings in the list stays clean for good.
 * The rule files (js/v2-rules.js, rjs/*) are checked exactly as they are and are NEVER edited for type checks (their MD5 is the
 * rsig, and the workers patch their text): a rules PR just may not add a warning.
 *
 *   node tools/types-check.js            check (needs tsc: TSC=path, ./node_modules, or tools/types/.tsc after --install)
 *   node tools/types-check.js --install  put the pinned checker in tools/types/.tsc (git-ignored), then check
 *   node tools/types-check.js --write    rewrite the baseline from this run (after fixing warnings, or with a reason in the PR)
 * Workflow: .github/workflows/types.yml. Test of this script's logic: node tools/types-check-test.js */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..'), DIR = path.join(__dirname, 'types');
const BASE = path.join(DIR, 'baseline.json'), PIN = { typescript: '5.9.3', '@types/node': '22.20.7' };

/* tsc's plain output -> [{file, line, col, code, msg}] (continuation lines that explain a warning are skipped) */
function parse(text, root) {
  const out = [], rel = root ? String(root).replace(/\\/g, '/').replace(/\/?$/, '/') : null;
  String(text).split(/\r?\n/).forEach(l => {
    const m = /^(\S[^(]*)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(l);
    if (m) out.push({ file: m[1].replace(/\\/g, '/'), line: +m[2], col: +m[3], code: m[4], msg: rel ? m[5].split(rel).join('') : m[5] }); /* wording names files by full path: keep it the same on every machine */
  });
  return out;
}
/* line numbers move with every edit, so a warning is known by its file, kind and wording (long wording cut) */
const keyOf = e => e.code + ' ' + (e.msg.length > 160 ? e.msg.slice(0, 160) + '…' : e.msg);
function tally(list) {
  const t = {};
  list.forEach(e => { const f = t[e.file] || (t[e.file] = {}), k = keyOf(e); f[k] = (f[k] || 0) + 1; });
  const sorted = {}; Object.keys(t).sort().forEach(f => { sorted[f] = {}; Object.keys(t[f]).sort().forEach(k => { sorted[f][k] = t[f][k]; }); });
  return sorted;
}
/* -> { added: [{file, key, was, now, at: [entries]}], fixed: number } */
function compare(base, list) {
  const now = tally(list), added = []; let fixed = 0;
  Object.keys(now).forEach(f => Object.keys(now[f]).forEach(k => {
    const was = (base[f] && base[f][k]) || 0;
    if (now[f][k] > was) added.push({ file: f, key: k, was, now: now[f][k], at: list.filter(e => e.file === f && keyOf(e) === k) });
  }));
  Object.keys(base).forEach(f => Object.keys(base[f]).forEach(k => { const n = (now[f] && now[f][k]) || 0; if (n < base[f][k]) fixed += base[f][k] - n; }));
  return { added, fixed };
}
function findTsc() {
  const c = [process.env.TSC, path.join(ROOT, 'node_modules/typescript/bin/tsc'), path.join(DIR, '.tsc/node_modules/typescript/bin/tsc')];
  return c.find(p => p && fs.existsSync(p)) || null;
}
function typeRoots() {
  const c = [path.join(ROOT, 'node_modules/@types'), path.join(DIR, '.tsc/node_modules/@types')];
  return c.find(p => fs.existsSync(path.join(p, 'node'))) || null;
}
function install() {
  fs.mkdirSync(path.join(DIR, '.tsc'), { recursive: true });
  const pk = Object.keys(PIN).map(k => k + '@' + PIN[k]);
  cp.execFileSync('npm', ['install', '--prefix', path.join(DIR, '.tsc'), '--no-save', '--no-audit', '--no-fund', '--no-package-lock'].concat(pk), { stdio: 'inherit' });
}
function run() {
  const tsc = findTsc(), roots = typeRoots();
  if (!tsc || !roots) { console.error('types-check: no checker found. Run: node tools/types-check.js --install'); process.exit(2); }
  const t0 = Date.now();
  const r = cp.spawnSync(process.execPath, [tsc, '-p', path.join(DIR, 'tsconfig.json'), '--pretty', 'false', '--typeRoots', roots], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 << 20 });
  const text = (r.stdout || '') + (r.stderr || ''), list = parse(text, ROOT);
  if (r.status !== 0 && !list.length) { console.error(text.slice(0, 4000)); console.error('types-check: the checker itself failed'); process.exit(2); }
  return { list, ms: Date.now() - t0 };
}
function main(argv) {
  if (argv.includes('--install')) install();
  const { list, ms } = run();
  console.log('types-check: ' + list.length + ' warnings in ' + new Set(list.map(e => e.file)).size + ' files (' + (ms / 1000).toFixed(1) + ' s)');
  if (argv.includes('--write')) {
    fs.writeFileSync(BASE, JSON.stringify(tally(list), null, 1) + '\n');
    console.log('types-check: baseline written (' + path.relative(ROOT, BASE) + ')'); return 0;
  }
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8')), { added, fixed } = compare(base, list);
  if (fixed) console.log('types-check: ' + fixed + ' known warnings are gone. Nice! Lock it in: node tools/types-check.js --write');
  if (!added.length) { console.log('types-check: PASS (no new warnings)'); return 0; }
  console.log('types-check: FAIL, new warnings:');
  added.forEach(a => {
    console.log('\n  ' + a.file + ': ' + a.key + '  (allowed ' + a.was + ', now ' + a.now + ')');
    a.at.slice(0, 8).forEach(e => console.log('    ' + e.file + ':' + e.line + ':' + e.col));
  });
  console.log('\nFix them (see tools/types/globals.d.ts for shared names). If one is really meant, say why in the PR and run --write.');
  return 1;
}
if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { parse, keyOf, tally, compare, PIN };
