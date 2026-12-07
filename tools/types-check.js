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
 *   node tools/types-check.js --changed-from REF   a pull request: only files the PR changes (git diff REF HEAD) can fail it
 *   node tools/types-check.js --issue    main: open / update one GitHub issue labelled types-red when red, close it when green
 * Dec 7 2026, main went red minutes after this check landed: PRs whose checks had run BEFORE it existed (568, 600, 601) merged with
 * new warnings, and every later PR's check failed on files it never touched. Now a PR is judged only on its own files (the rest is
 * printed as "red on main, not this PR"), and main's own run keeps one types-red issue so the leftover gets fixed, like main-red.
 * A PR that changes the checker, its settings or globals.d.ts is judged on every file (those can move warnings anywhere).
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
/* the PR's own files; null = judge every file (the PR changes the checker itself, or git can't tell) */
function changedFiles(ref) {
  let out;
  try { out = cp.execFileSync('git', ['diff', '--name-only', ref, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) { console.log('types-check: no diff against ' + ref + ' (' + e.message.split('\n')[0] + '): judging every file'); return null; }
  const files = out.split('\n').filter(Boolean);
  if (files.some(f => /^tools\/types\/|^tools\/types-check\.js$/.test(f))) { console.log('types-check: this change touches the checker: judging every file'); return null; }
  return new Set(files);
}
/* split new warnings into the PR's own and the ones already on main */
function split(added, own) {
  if (!own) return { mine: added, main: [] };
  return { mine: added.filter(a => own.has(a.file)), main: added.filter(a => !own.has(a.file)) };
}
async function issue(added) {
  const REPO = process.env.GITHUB_REPOSITORY, TOKEN = process.env.GH_TOKEN, LABEL = 'types-red', RUN = process.env.RUN_URL || '';
  if (!REPO || !TOKEN) { console.log('types-check: no GH_TOKEN / GITHUB_REPOSITORY: issue skipped'); return; }
  const gh = async (p, o) => { const r = await fetch('https://api.github.com/repos/' + REPO + p, Object.assign({ headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'content-type': 'application/json' } }, o || {})); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
  const open = (await gh('/issues?state=open&labels=' + LABEL + '&per_page=5')).filter(i => !i.pull_request)[0];
  const FOOT = '\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_';
  if (!added.length) { if (open) { await gh('/issues/' + open.number + '/comments', { method: 'POST', body: JSON.stringify({ body: 'Main\'s type check is green again' + (RUN ? ' (' + RUN + ')' : '') + '.' + FOOT }) }); await gh('/issues/' + open.number, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) }); console.log('types-check: closed issue #' + open.number); } return; }
  const list = added.map(a => '- `' + a.file + '`: ' + a.key + ' (allowed ' + a.was + ', now ' + a.now + '; ' + a.at.slice(0, 4).map(e => 'line ' + e.line).join(', ') + ')').join('\n');
  const body = 'Main has type warnings the list in `tools/types/baseline.json` does not allow' + (RUN ? ' ([run](' + RUN + '))' : '') + '. Usually a pull request whose checks ran before a newer main. Pull requests are not blocked by these (each is judged on its own files); fix them, or if harmless run `node tools/types-check.js --write`.\n\n' + list + FOOT;
  if (open) { if ((open.body || '').indexOf(list.split('\n')[0]) < 0) await gh('/issues/' + open.number + '/comments', { method: 'POST', body: JSON.stringify({ body: body }) }); console.log('types-check: issue #' + open.number + ' kept open'); return; }
  try { await gh('/labels', { method: 'POST', body: JSON.stringify({ name: LABEL, color: 'b60205', description: 'Main\'s type check has new warnings (tools/types-check.js)' }) }); } catch (e) { /* already there */ }
  const i = await gh('/issues', { method: 'POST', body: JSON.stringify({ title: 'Main\'s type check is red: ' + Array.from(new Set(added.map(a => a.file.replace(/^.*\//, '')))).slice(0, 4).join(', '), body: body, labels: [LABEL] }) });
  console.log('types-check: opened issue #' + i.number);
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
async function main(argv) {
  if (argv.includes('--install')) install();
  const { list, ms } = run();
  console.log('types-check: ' + list.length + ' warnings in ' + new Set(list.map(e => e.file)).size + ' files (' + (ms / 1000).toFixed(1) + ' s)');
  if (argv.includes('--write')) {
    fs.writeFileSync(BASE, JSON.stringify(tally(list), null, 1) + '\n');
    console.log('types-check: baseline written (' + path.relative(ROOT, BASE) + ')'); return 0;
  }
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8')), { added, fixed } = compare(base, list);
  if (fixed) console.log('types-check: ' + fixed + ' known warnings are gone. Nice! Lock it in: node tools/types-check.js --write');
  if (argv.includes('--issue')) { try { await issue(added); } catch (e) { console.log('types-check: issue not updated (' + e.message + ')'); } }
  const at = argv.indexOf('--changed-from'), { mine, main: onMain } = split(added, at >= 0 ? changedFiles(argv[at + 1]) : null);
  if (onMain.length) console.log('types-check: red on main, NOT this change (see the types-red issue): ' + onMain.map(a => a.file + ' ' + a.key.slice(0, 60)).join(' | '));
  if (!mine.length) { console.log('types-check: PASS (no new warnings' + (onMain.length ? ' in the files this change touches' : '') + ')'); return 0; }
  console.log('types-check: FAIL, new warnings:');
  mine.forEach(a => {
    console.log('\n  ' + a.file + ': ' + a.key + '  (allowed ' + a.was + ', now ' + a.now + ')');
    a.at.slice(0, 8).forEach(e => console.log('    ' + e.file + ':' + e.line + ':' + e.col));
  });
  console.log('\nFix them (see tools/types/globals.d.ts for shared names). If one is really meant, say why in the PR and run --write.');
  return 1;
}
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(e); process.exit(2); });
module.exports = { parse, keyOf, tally, compare, split, PIN };
