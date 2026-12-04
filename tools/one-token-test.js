#!/usr/bin/env node
/* One cache token per file (Dec 3 2026, cheap-phone audit). Every page links its scripts and styles with ?v=<token>, and the
 * service worker keeps each full URL apart. When two PRs bump the same file and a merge keeps both tokens, the file is
 * linked under two URLs: a phone downloads it twice. Found at 978,582: 19 files had two or three tokens, and play.html,
 * fight.html, breed.html, raid.html and rare-room.html had a stale "prefetch" hint for js/v2.js and js/v2-render.js
 * (~270 KB gzipped downloaded twice on a first visit), and 4 pages linked js/v2-rules.js (325 KB) under a second token.
 * This test fails when any file is linked with more than one token across the HTML pages and templates/.
 * It does not care WHICH token a file has (no pins): only that every page agrees.
 *   node tools/one-token-test.js          check
 *   node tools/one-token-test.js --fix    give each mixed file one new token everywhere (a hash of its bytes: never cached before
 *                                         under another content, so no player keeps an old copy), then rebuild the generated
 *                                         pages with tools/build-game-pages.js and tools/build-practice-page.js */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const FIX = process.argv.includes('--fix');
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))
  .concat(fs.existsSync(path.join(ROOT, 'templates')) ? fs.readdirSync(path.join(ROOT, 'templates')).filter(f => f.endsWith('.html')).map(f => 'templates/' + f) : []);
const REF = /(["'(])((?:js|css|rjs|ljs|fonts|img|data)\/[^"'?)\s]+)\?v=([^"'&)\s]+)/g;
function scan() {
  const by = {};
  for (const f of pages) {
    const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of h.matchAll(REF)) { const t = (by[m[2]] = by[m[2]] || {}); (t[m[3]] = t[m[3]] || new Set()).add(f); }
  }
  return Object.keys(by).filter(k => Object.keys(by[k]).length > 1).map(k => ({ file: k, tokens: by[k] }));
}
let mixed = scan();
if (FIX && mixed.length) {
  const fresh = {};
  for (const m of mixed) {
    const src = path.join(ROOT, m.file);
    fresh[m.file] = fs.existsSync(src) ? crypto.createHash('md5').update(fs.readFileSync(src)).digest('hex').slice(0, 10) : Object.keys(m.tokens)[0];
  }
  for (const f of pages) {
    const p = path.join(ROOT, f), h = fs.readFileSync(p, 'utf8');
    const out = h.replace(REF, (all, q, file, tok) => fresh[file] ? q + file + '?v=' + fresh[file] : all);
    if (out !== h) { fs.writeFileSync(p, out); console.log('fixed ' + f); }
  }
  for (const b of ['tools/build-game-pages.js', 'tools/build-practice-page.js']) if (fs.existsSync(path.join(ROOT, b))) require('child_process').execFileSync(process.execPath, [path.join(ROOT, b)], { stdio: 'inherit' });
  mixed = scan();
}
mixed.forEach(m => console.log('  ' + m.file + ': ' + Object.keys(m.tokens).map(t => t + ' (' + [...m.tokens[t]].slice(0, 4).join(', ') + (m.tokens[t].size > 4 ? ' ...' : '') + ')').join(' / ')));
const ok = mixed.length === 0;
console.log((ok ? 'ok   ' : 'FAIL ') + 'every script and style is linked with one ?v= token across ' + pages.length + ' pages' + (ok ? '' : ' (' + mixed.length + ' files mixed: node tools/one-token-test.js --fix)'));
console.log((ok ? 1 : 0) + ' passed, ' + (ok ? 0 : 1) + ' failed');
process.exit(ok ? 0 : 1);
