#!/usr/bin/env node
/* Cache tokens are stamped at publish time, never kept in git (Dec 7 2026).
 *
 * Why: every page links its scripts as file.js?v=<token>, and every PR used to bump those tokens on ~35 pages. Any merge then
 * made every other open PR conflict on the token lines, GitHub runs no checks on a conflicting PR, and finished PRs piled up
 * (15 stuck on Dec 7; PR 580 had to bundle 19 by hand on Dec 6).
 *
 * Now: in git every local ?v= token is the same placeholder (PH). Nobody bumps a token, so token lines never conflict.
 * pages.yml runs `node tools/vtok.js --stamp _site` on the staged site: each linked file gets a token that is a hash of its own
 * published bytes AND of every file it links or loads by name (its whole reach), so a change anywhere a script reaches gives it a
 * new URL (the service worker keeps each full URL apart, so an old URL would keep serving the old copy).
 * Never stamped / never rewritten: the rule files (tools/fixtures/rules-pin.json; pages and the server hash them byte for byte)
 * and sw.js (its own VERSION).
 *
 *   node tools/vtok.js --zero          set every local ?v= token in the repo's pages and scripts to the placeholder
 *   node tools/vtok.js --check         exit 1 when any local ?v= token in the repo is not the placeholder
 *   node tools/vtok.js --stamp DIR     publish step: stamp DIR (a staged copy of the site) with content tokens; exit 1 when a
 *                                      linked file that exists is left with the placeholder
 * Catching up an old branch: `node tools/vtok.js --zero`, commit, then merge main (token lines then match main's exactly).
 * Test: node tools/vtok-test.js */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const PH = '0000000000'; /* hex, 10 characters: scripts that read their own token as a build id want [0-9a-f]{6,} */
const KEEP = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/rules-pin.json'), 'utf8'))).concat(['sw.js']));
const SKIP_DIRS = new Set(['.git', 'node_modules', 'api', 't', 'previews', 'tools', 'hatchbot', 'cloud', '.github', '_site', 'feed']);
const EXT = 'js|mjs|css|json|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp3|ogg|wav|m4a|mp4|webm|txt|webmanifest';
const REF = new RegExp('(["\'(=\\s,])((?:\\.{0,2}/)?[\\w@~%+-][\\w./@~%+-]*?\\.(?:' + EXT + '))\\?v=([0-9A-Za-z_.-]+)', 'g');
/* names a script builds a URL from at run time ('js/v2-replay-worker.js?v=' + BUILD, 'js/' + file, src + '?v=' + ver) */
const NAME = new RegExp('["\'`]((?:\\.{0,2}/)?[\\w@~%+-][\\w./@~%+-]*?\\.(?:' + EXT + '))(?:\\?v=)?["\'`]', 'g');
const DYN = /\?v=["'`]|[?&\[]v=\(|split\(["']\?v=/;

function walk(dir, rel, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name) || (rel && e.name === 't')) walk(path.join(dir, e.name), r, out); }
    else if (/\.(html|js|mjs|css)$/.test(e.name)) out.push(r);
  }
  return out;
}
const textFiles = base => walk(base, '', []).filter(f => !KEEP.has(f));
/* where a link in file `from` points: pages and page scripts resolve against the page (site root); worker scripts and css
 * against their own folder. First existing candidate wins. */
function resolve(base, from, p) {
  const clean = p.replace(/^\.\//, '');
  const dir = path.posix.dirname(from);
  const c = p.startsWith('/') ? [p.slice(1)] : from.endsWith('.html') ? [path.posix.join(dir, clean), clean] : from.endsWith('.css') ? [path.posix.join(dir, clean), clean] : [clean, path.posix.join(dir, clean), 'js/' + clean];
  for (const x of c) { const n = path.posix.normalize(x); if (!n.startsWith('..') && fs.existsSync(path.join(base, n)) && fs.statSync(path.join(base, n)).isFile()) return n; }
  return null;
}

function zero(base, write) {
  const off = [];
  for (const f of textFiles(base)) {
    const p = path.join(base, f), h = fs.readFileSync(p, 'utf8');
    const out = h.replace(REF, (all, q, file, tok) => { const t = resolve(base, f, file); if (!t || KEEP.has(t) || tok === PH) return all; off.push(f + ': ' + file + '?v=' + tok); return q + file + '?v=' + PH; });
    if (write && out !== h) fs.writeFileSync(p, out);
  }
  return off;
}

/* Dec 9 2026 (soak: four open tabs said 'stale code' 30 min after a deploy that changed no script): the game feed (api/, t/) is
 * republished every ~15 min. js/v2-chain.js names 'api/boot.json', so the feed's bytes were in the reach of v2-chain and of every script
 * that loads it (v2-split, v2-wallet, v2-status, v2-places): each feed deploy gave them new URLs, every player downloaded them again, and
 * an open tab's 'Update ready' check fired with no update. Feed files are data with their own freshness (fetched with no-cache, never
 * by token), so they are never part of a script's reach. */
const FEED = /^(api|t)\//;
function stamp(base) {
  const files = textFiles(base), raw = {}, deps = {};
  const bytes = f => raw[f] || (raw[f] = fs.readFileSync(path.join(base, f)));
  const depsOf = f => {
    if (deps[f]) return deps[f];
    const s = new Set(); deps[f] = s;
    if (!/\.(html|js|mjs|css)$/.test(f)) return s;
    const h = bytes(f).toString('utf8');
    for (const m of h.matchAll(REF)) { const t = resolve(base, f, m[2]); if (t && !FEED.test(t)) s.add(t); }
    if (/\.m?js$/.test(f) && DYN.test(h)) for (const m of h.matchAll(NAME)) { const t = resolve(base, f, m[1]); if (t && t !== f && !FEED.test(t)) s.add(t); }
    return s;
  };
  const tokCache = {};
  const token = f => {
    if (tokCache[f]) return tokCache[f];
    const seen = new Set([f]), todo = [f];
    while (todo.length) for (const d of depsOf(todo.pop())) if (!seen.has(d)) { seen.add(d); todo.push(d); }
    const hsh = crypto.createHash('sha256');
    for (const x of [...seen].sort()) { hsh.update(x + '\0'); hsh.update(bytes(x)); hsh.update('\0'); }
    let t = hsh.digest('hex').slice(0, 10);
    if (t === PH) t = '0000000001';
    return (tokCache[f] = t);
  };
  let n = 0; const left = [], changed = [];
  for (const f of files) {
    const p = path.join(base, f), h = bytes(f).toString('utf8');
    const out = h.replace(REF, (all, q, file, tok) => {
      const t = resolve(base, f, file);
      if (!t || t === 'sw.js') return all;
      n++; return q + file + '?v=' + token(t);
    });
    if (out !== h) { fs.writeFileSync(p, out); changed.push(f); }
  }
  for (const f of textFiles(base)) {
    const h = fs.readFileSync(path.join(base, f), 'utf8');
    for (const m of h.matchAll(REF)) if (m[3] === PH && resolve(base, f, m[2])) left.push(f + ': ' + m[2]);
  }
  return { links: n, files: changed.length, left, token };
}

module.exports = { PH, REF, KEEP, FEED, zero, stamp, resolve };

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === '--stamp') {
    const dir = path.resolve(a[1] || '_site');
    const r = stamp(dir);
    console.log('vtok: stamped ' + r.links + ' links in ' + r.files + ' files');
    if (r.left.length) { console.log('vtok: FAIL ' + r.left.length + ' links kept the placeholder: ' + r.left.slice(0, 10).join('; ')); process.exit(1); }
  } else if (a[0] === '--zero') {
    const off = zero(ROOT, true);
    console.log('vtok: set ' + off.length + ' tokens to the placeholder');
  } else {
    const off = zero(ROOT, false);
    if (off.length) { console.log('vtok: FAIL ' + off.length + ' tokens in git are not the placeholder (run node tools/vtok.js --zero): ' + off.slice(0, 10).join('; ')); process.exit(1); }
    console.log('vtok: ok, every local ?v= token in git is the placeholder');
  }
}
