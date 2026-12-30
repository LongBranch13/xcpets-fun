#!/usr/bin/env node
/* Smart checks (Dec 4 2026, Jake chose "Smart checks + merge line": PRs waited hours because every push ran the whole suite).
 * Given the files a pull request changes, picks the test files that can be affected; everything else runs on main after the
 * merge (batched) and nightly, with the main-red alert.
 *
 * A test is picked when it can reach a changed file: its own text, or any repo file it names (a basename such as 'v2-motel.js',
 * 'play.html', './lib/fork-replay'), and so on, transitively (an .html page reaches the scripts it loads).
 * EVERYTHING runs when the PR touches:
 *   - the rules / replay engine, the wallet, the sign gate and burn code, the fast-load layer and the workers (ALL below),
 *   - shared test code (tools/lib, run-tests, fixtures, this file) or CI (.github, package files),
 *   - a file reached by a third or more of the tests (shared code),
 *   - a file it cannot place (unknown kind of file, or outside the known folders).
 * A test always runs when it lists directories (readdirSync / glob: guard tests that scan the repo) or builds a file name from
 * pieces (its reach can't be read from its text).
 *
 *   node tools/ci-scope.js --base origin/main [--head HEAD] [--json OUT] [--why]
 *   node tools/ci-scope.js --files a.js,b.html | --files-file LIST   (names instead of a git diff; CI reads the PR's file list)
 * Prints {mode: 'all'|'some', tests: [...], parts, why: [...]}. Test: node tools/ci-scope-test.js */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..'), T = __dirname;

/* any change here runs every test */
const ALL = [
  /^js\/v2-rules\.js$/, /^rjs\//, /^js\/(pet-core|bonus-gear|v2-gear|v2-fit|block-hashes|v2-resume)\.js$/,
  /^js\/v2-(replay|verify|catchup|resume)-worker\.js$/, /^js\/v2-split\.js$/, /^js\/v2-art\.js$/,
  /^js\/v2-wallet\.js$/, /^js\/v2-chain\.js$/, /^js\/v2-sales\.js$/, /^js\/handoff\.js$/, /^js\/v2\.js$/,
  /^tools\/lib\//, /^tools\/run-tests/, /^tools\/fixtures\/(?!test-times\.json$)/, /^tools\/snapshots\//, /^tools\/ci-scope\.js$/,
  /^\.github\/workflows\/tests\.yml$/, /^\.github\/actions\/use-feed\//, /^package(-lock)?\.json$/
];
/* other workflows are placed like any file: the tests that read them (runner budget, feed dispatch) name them or list the folder */
/* folders and kinds of file the picker can place; anything else runs everything */
const PLACE = /^(js|css|tools|hatchbot|tg|cloud|templates|design|previews|hb-memes|img|pet|fonts|memes|token|data|shots|ljs|\.github\/workflows|\.github\/actions)\/|^[^/]+\.(md|txt|xml|json|js)$|\.html$/;
const TEXT = /\.(js|mjs|cjs|html|css|json|md|txt|yml|toml|py)$/;
const SHARED = 1 / 3;

function gitFiles(base, head) {
  const out = cp.execFileSync('git', ['diff', '--name-only', '--no-renames', base + '...' + (head || 'HEAD')], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').map(s => s.trim()).filter(Boolean);
}
let INDEX = null;
function index() { /* basename -> repo paths (tracked text files) */
  if (INDEX) return INDEX;
  const all = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(f => f && TEXT.test(f) && !/^(api|t)\//.test(f));
  INDEX = new Map();
  for (const f of all) { const b = path.basename(f); if (!INDEX.has(b)) INDEX.set(b, []); INDEX.get(b).push(f); }
  return INDEX;
}
const TOK = /[A-Za-z0-9_.\-\/]*[A-Za-z0-9_\-]\.(?:js|mjs|cjs|html|css|json|md|txt|yml|py)\b/g;
/* a name to repo files: 'pet/1258/index.html' is that file; a bare 'index.html' is the top-level one (not every pet page's) */
function resolve(tok) {
  const t = tok.replace(/^(\.{0,2}\/)+/, ''), c = index().get(path.basename(t)) || [];
  if (c.length < 2) return c;
  if (t.indexOf('/') >= 0) { const e = c.filter(g => g === t || g.endsWith('/' + t)); return e.length ? e : c; }
  const d = g => g.split('/').length, min = Math.min(...c.map(d));
  return c.filter(g => d(g) === min);
}
const CODE = /\.(js|mjs|cjs|html)$/;
/* In a script only names inside string literals, outside comments, are loads (require, importScripts, new Worker, a script tag,
 * readFileSync, a lazy-load list). v2-rules.js alone names dozens of pages and tests in comments, and following those made every test
 * reach every file. */
function codeOnly(src) {
  const lits = []; let i = 0, last = '';
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); i = e < 0 ? n : e; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; else if (c !== '`' && src[j] === '\n') break; j++; } lits.push(src.slice(i, j + 1)); i = j + 1; last = c; continue; }
    if (c === '/' && (!last || '(,=:[!&|?{};+-*%<>~^'.includes(last))) { /* a regex literal: skip it so a slash-star inside is not a comment */
      let j = i + 1, cls = false; while (j < n && src[j] !== '\n') { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; }
      i = j + 1; last = '/'; continue; }
    if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') last = c;
    i++;
  }
  /* only the string literals (a name in plain code is a variable, a name in a comment is talk), and never a web address
   * ('https://xcpets.fun/play.html' is the live site, not the repo file) */
  return lits.filter(l => l.indexOf('://') < 0).join('\n');
}
/* lists of file names that are data, not loads: the species registry names every sprite file for the pages' loaders (a page loads
 * them with its own script tags), and loading it in node loads none of them */
const NOFOLLOW = new Set(['js/species-registry.js']);
const textCache = new Map();
function text(f) { if (!textCache.has(f)) { let s = ''; try { s = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) {} textCache.set(f, s); } return textCache.get(f); }
/* the repo files one file names (its direct edges) */
const edgeCache = new Map();
function edges(f) {
  if (edgeCache.has(f)) return edgeCache.get(f);
  const out = new Set(), ix = index();
  if (NOFOLLOW.has(f)) { edgeCache.set(f, out); return out; }
  const s = /\.(js|mjs|cjs)$/.test(f) ? codeOnly(text(f)) : text(f);
  /* game code never loads tools/ or a test, so a tools/ name in it is not a load */
  /* and a page name in game code is a link to it, not a load (v2-wallet.js names play.html) */
  const game = !/^tools\//.test(f) && /\.(js|mjs|cjs)$/.test(f);
  const ok = g => !(!/^tools\//.test(f) && /^tools\//.test(g)) && !(game && /\.html$/.test(g));
  for (const m of new Set(s.match(TOK) || [])) for (const g of resolve(m)) if (ok(g)) out.add(g);
  for (const lit of s.split('\n')) { const m = /^['"`](\.{1,2}\/[^'"`]+)['"`]$/.exec(lit); if (!m) continue; const p = path.join(path.dirname(f), m[1]); for (const g of [p, p + '.js', path.join(p, 'index.js')]) if (fs.existsSync(path.join(ROOT, g)) && fs.statSync(path.join(ROOT, g)).isFile()) { out.add(g); break; } }
  out.delete(f); edgeCache.set(f, out); return out;
}
/* every repo file a file can reach by name, itself included. Data and docs are reached, not followed (test-times.json names every test). */
const reachCache = new Map();
function reach(start) {
  if (reachCache.has(start)) return reachCache.get(start);
  const seen = new Set([start]), q = [start];
  while (q.length) for (const g of edges(q.pop())) if (!seen.has(g)) { seen.add(g); if (CODE.test(g)) q.push(g); }
  reachCache.set(start, seen);
  return seen;
}
/* a test whose reach can't be read from its text: it lists directories, or builds a file name from pieces */
function opaque(f) {
  const s = text(f);
  if (/readdirSync|readdir\(|\bglob\b|globSync|opendirSync/.test(s)) return 'lists a directory';
  if (/['"`]\s*\+\s*[A-Za-z_$][\w$.]*\s*\+\s*['"`]\.(?:js|html|css|json)['"`]|\$\{[^}]+\}\.(?:js|html|css|json)\b|\+\s*['"`]\.(?:js|html|css|json)['"`]/.test(s)) return 'builds file names';
  return null;
}
function testFiles() { return fs.readdirSync(T).filter(f => /-test\.js$/.test(f)).sort().map(f => 'tools/' + f); }

/* held tests (tools/fixtures/held-tests.json, Dec 20 2026): a feature still being built and not launched. A pull request runs them only
 * when it changes one of their files; every other PR leaves them out, also when it runs everything (skip list for run-tests). */
function held() { try { const h = JSON.parse(fs.readFileSync(path.join(T, 'fixtures', 'held-tests.json'), 'utf8')); delete h._doc; return h; } catch (e) { return {}; } }
function heldSkip(changed) { const H = held(); return Object.keys(H).filter(t => !changed.some(f => f === 'tools/' + t || (H[t].files || []).includes(f))); }
function scope(changed, opts) {
  const r = scope0(changed, opts), skip = changed.length ? heldSkip(changed) : [];
  r.tests = r.tests.filter(t => !skip.includes(t)); r.skip = skip;
  const H = held(); Object.keys(H).forEach(t => { if (!skip.includes(t) && changed.length && !r.tests.includes(t)) { r.tests.push(t); r.why.push(t + ': held, and this change touches its files'); } });
  if (skip.length) r.why.push('held (not launched, tools/fixtures/held-tests.json): ' + skip.join(', '));
  return r;
}
function scope0(changed, opts) {
  opts = opts || {};
  const tests = testFiles(), why = [];
  if (!changed.length) return { mode: 'all', tests: tests.map(t => path.basename(t)), why: ['no changed files found: run everything'] };
  for (const f of changed) {
    const hit = ALL.find(r => r.test(f));
    if (hit) return { mode: 'all', tests: tests.map(t => path.basename(t)), why: [f + ': core or shared code (' + hit + ')'] };
    if (!PLACE.test(f) && !TEXT.test(f)) return { mode: 'all', tests: tests.map(t => path.basename(t)), why: [f + ': can\'t place this file'] };
    if (!PLACE.test(f)) return { mode: 'all', tests: tests.map(t => path.basename(t)), why: [f + ': outside the known folders'] };
  }
  const reached = new Map(tests.map(t => [t, reach(t)]));
  for (const f of changed) {
    const n = tests.filter(t => reached.get(t).has(f)).length;
    if (n >= tests.length * SHARED) return { mode: 'all', tests: tests.map(t => path.basename(t)), why: [f + ': shared code (' + n + ' of ' + tests.length + ' tests reach it)'] };
  }
  const pick = [];
  for (const t of tests) {
    const o = opaque(t), hits = changed.filter(f => reached.get(t).has(f));
    if (changed.includes(t)) { pick.push(t); why.push(path.basename(t) + ': changed'); }
    else if (hits.length) { pick.push(t); why.push(path.basename(t) + ': reaches ' + hits.slice(0, 3).join(', ')); }
    else if (o) { pick.push(t); if (opts.why) why.push(path.basename(t) + ': always (' + o + ')'); }
  }
  return { mode: 'some', tests: pick.map(t => path.basename(t)), why };
}
/* how many machines: by the picked tests' CI time (same times as run-tests --shard), at most 3 */
function parts(list, timesFile) {
  let ct = {}; try { ct = JSON.parse(fs.readFileSync(path.join(T, 'fixtures', 'test-times.json'), 'utf8')); } catch (e) {}
  if (timesFile) try { Object.assign(ct, JSON.parse(fs.readFileSync(timesFile, 'utf8'))); } catch (e) {}
  const v = Object.values(ct).sort((a, b) => a - b), med = v.length ? v[v.length >> 1] : 30;
  const sec = list.reduce((s, f) => s + (ct[f] || med), 0) / 4; /* --jobs 4 */
  return { seconds: Math.round(sec), parts: sec <= 15 * 60 ? 1 : sec <= 30 * 60 ? 2 : 3 };
}
module.exports = { scope, parts, reach, edges, opaque, ALL, held, heldSkip };

if (require.main === module) {
  const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
  let changed;
  try { changed = opt('--files') != null ? opt('--files').split(',').map(s => s.trim()).filter(Boolean)
    : opt('--files-file') != null ? fs.readFileSync(opt('--files-file'), 'utf8').split('\n').map(s => s.trim()).filter(Boolean)
    : gitFiles(opt('--base') || 'origin/main', opt('--head')); }
  catch (e) { console.error('ci-scope: git diff failed (' + (e.message || e).toString().split('\n')[0] + '): run everything'); changed = []; }
  const r = scope(changed, { why: A.includes('--why') }), p = parts(r.tests, opt('--times'));
  r.changed = changed.length; r.parts = r.mode === 'all' ? 3 : p.parts; r.estSeconds = p.seconds;
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(r));
  console.log(r.mode + ': ' + r.tests.length + ' test file(s), ~' + Math.round(p.seconds / 60) + ' min of tests on ' + r.parts + ' machine(s), ' + changed.length + ' changed file(s)');
  (A.includes('--why') ? r.why : r.why.slice(0, 40)).forEach(w => console.log('  ' + w));
}
