#!/usr/bin/env node
/* links-test (Dec 26 2026, Jake: "under the places tab, kekfab is a broken link. audit the entire game for broken links. why does stuff
 * like this even happen?"). The Kekafab went live with its Places link and its Guide chapter but without its script: the <script> entry was
 * added to play.html, which tools/build-game-pages.js writes from templates/game.html, so the next rebuild dropped it. Every check stayed
 * green, because the old link checks only asked "does the page exist?" (play.html does) and nobody asked "does anything answer #kekafab?".
 *
 *  1. No orphan scripts: every js/*.js is loaded by a page, or by another script or worker that is.
 *  2. Every link inside the game lands: in every page and script (comments left out), "page.html#part" must be a page that exists, and
 *     #part must be answered THERE: an element with that id, or code that page really loads that listens for it. Old pages that forward
 *     (pets.html, how-it-works.html, cemetery.html ...) are followed with their own forwarding script.
 *  3. Every picture, script and style a page names exists.
 *   node tools/links-test.js [--list]   (--list prints every link with what answers it) */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
/* a script without its comments (strings and regexes kept whole, so '//' in a web address or a pattern is not a comment) */
function strip(src) { let out = '', i = 0, last = ''; const n = src.length;
  while (i < n) { const c = src[i], d = src[i + 1]; let j = i + 1;
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); i = e < 0 ? n : e; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'" || c === '`') { while (j < n && src[j] !== c) { if (src[j] === '\\') j++; else if (c !== '`' && src[j] === '\n') break; j++; } }
    else if (c === '/' && (!last || '(,=:[!&|?{};+-*%<>~^'.includes(last) || /\breturn\s*$/.test(out.slice(-10)))) { let cls = false; while (j < n && src[j] !== '\n') { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; } }
    else { out += c; if (!/\s/.test(c)) last = c; i++; continue; }
    out += src.slice(i, j + 1); i = j + 1; last = c; }
  return out; }
const LIST = process.argv.includes('--list');
let n = 0, fail = 0; const bad = m => { fail++; console.log('FAIL ' + m); };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), exists = f => fs.existsSync(path.join(ROOT, f));
const dir = (d, re) => exists(d) ? fs.readdirSync(path.join(ROOT, d)).filter(f => re.test(f)).map(f => d === '.' ? f : d + '/' + f) : [];
const PAGES = dir('.', /\.html$/), JS = dir('js', /\.js$/).filter(f => !/\.min\.js$/.test(f)), DEEP = ['tg/index.html', 'fund/index.html'].filter(exists);
const noComments = h => h.replace(/<!--[\s\S]*?-->/g, '');
const cache = {}; const code = f => cache[f] || (cache[f] = /\.html$/.test(f) ? noComments(read(f)).replace(/(<script[^>]*>)([\s\S]*?)(<\/script>)/g, (m, a, b, c) => a + (b.trim() && !/json/.test(a) ? strip(b) : b) + c) : strip(read(f)));

/* the scripts a file loads: a quoted path that ends in <name>.js, optionally with ?v= */
const loads = {}; function loadsOf(f) { return loads[f] || (loads[f] = [...new Set([...code(f).matchAll(/["'`(](?:https:\/\/xcpets\.fun)?(?:\.{0,2}\/)*((?:js|rjs|ljs|tg)\/)?([A-Za-z0-9_.-]+\.js)(?=[?"'`])/g)].map(m => (m[1] || (f.startsWith('tg/') ? 'tg/' : 'js/')) + m[2]))].filter(x => x !== f && exists(x))); }
function reach(f) { const seen = new Set([f]), q = [f]; while (q.length) loadsOf(q.pop()).forEach(x => { if (!seen.has(x)) { seen.add(x); q.push(x); } }); return seen; }

/* ---- 1. orphan scripts ---- */
/* not loaded on purpose: say why */
const ORPHAN_OK = {
  'js/v2-decode-worker.js': 'the saved-world decoder: the page opens the saved game on its own thread again (js/v2-chain.js idbRaw), nothing starts this worker',
};
const used = new Set(); PAGES.concat(DEEP, ['sw.js']).forEach(p => reach(p).forEach(f => used.add(f)));
const servers = ['tools/sync-server', 'tools/sync-server/places', 'hatchbot', 'cloud/world'].flatMap(d => dir(d, /\.m?js$/)).map(f => code(f)).join('\n');
for (const f of JS) { n++; const b = path.basename(f); if (used.has(f) || servers.includes(b)) { if (ORPHAN_OK[f]) bad(f + ' is loaded now: drop it from ORPHAN_OK'); continue; }
  if (!ORPHAN_OK[f]) bad(f + ' is not loaded by any page: nothing in it can ever run. Add it to templates/game.html (never to play.html, fight.html ...: tools/build-game-pages.js writes those) or to the page that needs it, then node tools/build-places.js && node tools/build-practice-page.js'); }

/* ---- 2. links ---- */
/* what a page does with a hash before anything else: run its own forwarding script with a pretend address bar */
function forward(page, search, hash) {
  for (const m of read(page).matchAll(/<script>([\s\S]*?)<\/script>/g)) { if (!/location\.replace\(/.test(m[1])) continue; let to = null;
    const store = { getItem: () => null, setItem() {}, removeItem() {} };
    const location = { search, hash, pathname: '/' + page, href: 'https://xcpets.fun/' + page + search + hash, replace(u) { to = String(u); } };
    try { vm.runInNewContext(m[1], { location, navigator: { webdriver: false }, localStorage: store, sessionStorage: store, URLSearchParams, document: { documentElement: { setAttribute() {}, classList: { add() {} } }, addEventListener() {}, querySelector: () => null }, addEventListener() {}, setTimeout() {} }, { timeout: 500 }); } catch (e) {}
    if (to) return to; }
  return null; }
const world = {}; function answers(page) { if (world[page]) return world[page]; const files = [...reach(page)], ids = new Set(), words = new Set(), res = [];
  files.forEach(f => { const c = code(f); 
    for (const m of c.matchAll(/\bid=\\?["']([A-Za-z0-9_-]+)\\?["']/g)) ids.add(m[1]);
    for (const m of c.matchAll(/\.id\s*=\s*["']([A-Za-z0-9_-]+)["']/g)) ids.add(m[1]);
    if (/\.html$/.test(f) || f.startsWith('js/')) { for (const m of c.matchAll(/["']#([A-Za-z0-9_=-]+)["']/g)) words.add(m[1]);
      for (const m of c.matchAll(/\/(\^?#(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n[])+)\/([a-z]*)/g)) try { res.push(new RegExp(m[1], m[2].replace('g', ''))); } catch (e) {} } });
  return (world[page] = { ids, words, res }); }
/* does the code this page loads read a value called x (?x= or #x=)? */
function reads(page, x) { const re = new RegExp('(?:get|has)\\(\\s*["\']' + x + '["\']|[?&)|(^]' + x + '(?:=|\\b)'); return [...reach(page)].some(f => re.test(code(f).replace(/\.html\?[a-z]+=/g, ''))); }
/* links whose #part is read by code this test cannot see through: page#part -> why */
const OK = {
};
const okUsed = new Set();
function land(page, search, hash, hop) { if (!exists(page)) return { no: 'no such page' };
  const to = forward(page, search || '', hash ? '#' + hash : ''); if (to && hash && !to.includes(hash) && to === forward(page, search || '', '#no-such-part')) return { no: 'it forwards to ' + to + ', the same as for any part it does not know' };
  if (to && hop < 4) { const u = new URL(to, 'https://xcpets.fun/' + page), h2 = decodeURIComponent(u.hash.slice(1)); if (hash && !h2 && !u.search.includes(hash)) return { no: 'it forwards to ' + to + ' and loses #' + hash }; return land(u.pathname.slice(1) || 'index.html', u.search, h2, hop + 1); }
  for (const m of (search || '').matchAll(/[?&]([a-z]+)=/g)) if (!reads(page, m[1])) return { no: 'nothing on ' + page + ' reads ?' + m[1] + '=' };
  if (!hash) return { by: 'page' }; const A = answers(page);
  if (A.ids.has(hash)) return { by: 'id' }; if (A.words.has(hash)) return { by: 'code' }; const r = A.res.find(x => x.test('#' + hash)); if (r) return { by: String(r) };
  const kv = /^([a-z]+)=/.exec(hash); if (kv && reads(page, kv[1])) return { by: 'reads ' + kv[1] };
  const k = page + '#' + hash; if (OK[k]) { okUsed.add(k); return { by: OK[k] }; } return { no: 'nothing on ' + page + ' answers #' + hash }; }
const seen = {};
const EXTRA = ['hatchbot/ask.js', 'hatchbot/faq.js', 'hatchbot/worker.js', 'hatchbot/announce.js', 'hatchbot/auto.js', 'hatchbot/fast.mjs', 'data/guide-index.json', 'sitemap.xml', 'templates/game.html'].filter(exists);
for (const f of PAGES.concat(DEEP, JS, dir('tg', /\.js$/), EXTRA)) { const c = /\.(json|xml)$/.test(f) ? read(f) : code(f);
  /* ./, ../, / and https://xcpets.fun/ in front are ours; any other site is not checked here. A template or a '+' after '#x-' gets a pretend number. */
  for (const m of c.matchAll(/(^|["'`(=>\s])((?:https:\/\/xcpets\.fun)?\/|\.\.?\/)?((?:tg\/|fund\/)?[a-z0-9-]+\.html)(\?[^"'`#\s<>)]*)?(?:#([A-Za-z0-9_=-]*))?(.?)/g)) {
    let page = m[3], hash = m[5] || ''; const quoted = /["'`]/.test(m[1]) || m[2]; if (!quoted) continue;
    if (m[5] === '' ) continue; /* '#' + something: the part is checked where that something is written */
    if (/[-=]$/.test(hash)) hash += '1';
    const k = page + (m[4] || '') + (hash ? '#' + hash : ''); (seen[k] = seen[k] || { page, search: m[4] || '', hash, from: new Set() }).from.add(f); } 
  /* in-page links */
  if (PAGES.includes(f)) for (const m of c.matchAll(/href="#([A-Za-z0-9_-]+)"/g)) { const k = f + '#' + m[1]; (seen[k] = seen[k] || { page: f, search: '', hash: m[1], from: new Set() }).from.add(f); } }
for (const k of Object.keys(seen).sort()) { n++; const L = seen[k], r = land(L.page, L.search, L.hash, 0), from = [...L.from]; if (LIST) console.log((r.no ? 'BAD ' : 'ok  ') + k + '  <- ' + from.slice(0, 3).join(' ') + (from.length > 3 ? ' +' + (from.length - 3) : '') + '  ' + (r.no || r.by));
  if (r.no) bad(k + ': ' + r.no + '. Linked from ' + from.slice(0, 5).join(', ') + (from.length > 5 ? ' and ' + (from.length - 5) + ' more' : '')); }
Object.keys(OK).forEach(k => { if (!okUsed.has(k)) bad('OK list: ' + k + ' is not needed any more, drop it'); });

/* ---- 3. files a page names ---- */
for (const f of PAGES.concat(DEEP)) for (const m of code(f).matchAll(/\b(?:src|href|poster)="([^"#]+?)(?:[?#][^"]*)?"/g)) { const u = m[1]; if (/^(?:[a-z]+:|\/\/|#)/i.test(u) || /[${}'+<]/.test(u)) continue; n++;
  const p = decodeURIComponent(u.startsWith('/') ? u.slice(1) : path.posix.join(path.posix.dirname(f), u)); if (!p || p === '.' || p === './') continue; if (!exists(p) && !exists(p + '/index.html') && !/^(api|t)\//.test(p)) bad(f + ' names ' + u + ', no such file'); }

console.log(fail ? 'links-test: ' + n + ' checks, ' + fail + ' failed' : 'links-test: ' + n + ' checks, all ok');
process.exit(fail ? 1 : 0);
