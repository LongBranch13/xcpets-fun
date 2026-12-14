#!/usr/bin/env node
/* Cache tokens live only in the published site (Dec 7 2026, tools/vtok.js). Every merge used to bump ?v= tokens on ~35 pages, so
 * every open PR conflicted with main and GitHub ran no checks on it (15 PRs stuck on Dec 7).
 *  1. git holds only the placeholder token, so no PR can change a token line
 *  2. the publish step stamps every link with a content token, never touches the rule files or sw.js, and is the same every run
 *  3. a change to a file a script loads by name (a worker, a lazy script) gives that script a new token too
 *  4. pages.yml stamps the staged site and a failed stamp stops the deploy
 *   node tools/vtok-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const V = require('./vtok');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

const off = V.zero(ROOT, false);
ok(!off.length, 'every local ?v= token in git is the placeholder ' + V.PH + (off.length ? ' (' + off.length + ': ' + off.slice(0, 5).join('; ') + '; run node tools/vtok.js --zero)' : ''));

/* a staged copy of the site, like pages.yml's _site */
function stage() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vtok-'));
  const skip = new Set(['.git', 'node_modules', 'api', 't', 'previews', 'templates', '_site', 'tools', 'hatchbot', 'cloud', '.github']);
  (function cp(src, dst, top) {
    fs.mkdirSync(dst, { recursive: true });
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      if (top && skip.has(e.name)) continue;
      const s = path.join(src, e.name), t = path.join(dst, e.name);
      if (e.isDirectory()) cp(s, t, false); else if (e.isFile()) fs.copyFileSync(s, t);
    }
  })(ROOT, d, true);
  return d;
}
const toks = (d, f) => { const o = {}; for (const m of fs.readFileSync(path.join(d, f), 'utf8').matchAll(V.REF)) o[m[2]] = m[3]; return o; };

const A = stage();
const keepBefore = {}; for (const k of V.KEEP) if (fs.existsSync(path.join(A, k))) keepBefore[k] = fs.readFileSync(path.join(A, k), 'utf8');
const r = V.stamp(A);
ok(r.links > 1000 && !r.left.length, 'the publish step stamps every link (' + r.links + ' links in ' + r.files + ' files, ' + r.left.length + ' left with the placeholder' + (r.left.length ? ': ' + r.left.slice(0, 5).join('; ') : '') + ')');
ok(Object.keys(keepBefore).every(k => fs.readFileSync(path.join(A, k), 'utf8') === keepBefore[k]), 'the rule files and sw.js go out byte for byte as in git (' + Object.keys(keepBefore).length + ' files)');
const play = toks(A, 'play.html');
ok(play['js/v2-rules.js'] && play['js/v2-rules.js'] !== V.PH && /^[0-9a-f]{10}$/.test(play['js/v2-rules.js']), 'play.html links js/v2-rules.js with a hex content token (' + play['js/v2-rules.js'] + ')');
ok(play['js/v2-chain.js'] !== play['js/v2-wallet.js'], 'different files get different tokens');
const pages = fs.readdirSync(A).filter(f => f.endsWith('.html'));
const by = {}; pages.forEach(p => { const t = toks(A, p); for (const k in t) (by[k] = by[k] || new Set()).add(t[k]); });
const mixed = Object.keys(by).filter(k => by[k].size > 1);
ok(!mixed.length, 'every page links each file with the same token (' + Object.keys(by).length + ' files' + (mixed.length ? '; mixed: ' + mixed.slice(0, 5).join(', ') : '') + ')');
const sw = fs.readFileSync(path.join(A, 'js/v2-events.js'), 'utf8');
ok(/sw\.js\?v=sw/.test(sw), 'the service worker keeps its own registration URL');
const ow = fs.readFileSync(path.join(A, 'js/v2-own-worker.js'), 'utf8');
ok(/importScripts\([^)]*'v2-art\.js\?v=[0-9a-f]{10}'/.test(ow) && !ow.includes(V.PH), 'a worker\'s importScripts link (relative to js/) is stamped too');

/* the same site gives the same tokens; a change reaches every script that loads the file */
const B = stage();
fs.appendFileSync(path.join(B, 'js/v2-replay-worker.js'), '\n');
fs.appendFileSync(path.join(B, 'js/v2-clip.js'), '\n');
fs.appendFileSync(path.join(B, 'js/v2-art.js'), '\n');
V.stamp(B);
const C = stage(); V.stamp(C);
const pc = toks(C, 'play.html'), pb = toks(B, 'play.html');
ok(JSON.stringify(pc) === JSON.stringify(play), 'two stamps of the same site give the same tokens (a re-run deploy keeps every cached file)');
ok(pb['css/v2.css'] === play['css/v2.css'] && pb['js/v2-rules.js'] === play['js/v2-rules.js'], 'a file whose reach did not change keeps its token (css/v2.css, js/v2-rules.js)');
ok(pb['js/v2-chain.js'] !== play['js/v2-chain.js'], 'a new replay worker gives js/v2-chain.js a new token (it starts the worker with its own token)');
const arenaPage = pages.find(p => toks(A, p)['js/v2-arena.js']);
ok(arenaPage && toks(B, arenaPage)['js/v2-arena.js'] !== toks(A, arenaPage)['js/v2-arena.js'], 'a new js/v2-clip.js gives js/v2-arena.js a new token (it loads the clip maker with its own token)');
const splitPage = pages.find(p => toks(A, p)['js/v2-split.js']);
ok(splitPage && toks(B, splitPage)['js/v2-split.js'] !== toks(A, splitPage)['js/v2-split.js'], 'a new js/v2-art.js reaches js/v2-split.js through the own-worker it starts');
/* 5. a feed publish (api/, t/ change every ~15 min) never changes a script's token: with a feed in the staged copy, the same code
 *    gives the same tokens whatever the feed says (Dec 9 2026: v2-chain names 'api/boot.json', so every feed deploy re-sent five core
 *    scripts to every player and told every open tab 'Update ready' with no update) */
const feedIn = (d, extra) => { fs.mkdirSync(path.join(d, 'api'), { recursive: true }); fs.mkdirSync(path.join(d, 't'), { recursive: true });
  for (const f of ['api/boot.json', 'api/meta.json', 'api/pets.json', 't/index.json']) fs.writeFileSync(path.join(d, f), '{"tip":979000' + extra + '}'); };
const F1 = stage(), F2 = stage(); feedIn(F1, ''); feedIn(F2, ',"x":1'); V.stamp(F1); V.stamp(F2);
const f1 = toks(F1, 'play.html'), f2 = toks(F2, 'play.html');
const moved = Object.keys(f1).filter(k => f1[k] !== f2[k]);
ok(!moved.length && JSON.stringify(f1) === JSON.stringify(play), 'a new feed (api/, t/) changes no token on play.html' + (moved.length ? ' (moved: ' + moved.slice(0, 6).join(', ') + ')' : ''));
ok(V.FEED.test('api/boot.json') && V.FEED.test('t/x.json') && !V.FEED.test('js/api.js'), 'the feed folders are api/ and t/ only');
[A, B, C, F1, F2].forEach(d => fs.rmSync(d, { recursive: true, force: true }));

const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8');
const st = yml.indexOf('node tools/vtok.js --stamp _site'), pk = yml.indexOf('node tools/site-pack.js _site'), up = yml.indexOf('upload-pages-artifact');
ok(st > pk && st < up, 'pages.yml stamps the staged site after packing and before the upload');
ok(!/vtok\.js --stamp _site[^\n]*\|\|/.test(yml), 'a failed stamp stops the deploy (never publishes placeholder tokens the service worker would keep forever)');

console.log(`vtok: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
