#!/usr/bin/env node
/* asset-list-test (Dec 6 2026, art tools; Jake tapped "Build all" on the art/words/sound audit). data/assets.json is the one list of
 * every picture the site serves. Before it, pictures were added by hand with no record: ~1.8 MB of them were never shown anywhere
 * (old GIFs, a wizard sheet, Doom gear PNGs the code draws itself), and one 252 KB raid boss was ten times its neighbours.
 * Fails when:
 *   - a picture under img/ or token/ is not on the list, or the list names a file that is not there;
 *   - a page, stylesheet or script names an img/... picture that does not exist;
 *   - a raid boss in the rules has no img/raids/<art>.png, or a badge has no img/badges/ picture (worked out from the code);
 *   - a family folder holds a file the code never builds (a picture nobody can see);
 *   - a listed picture is named by no page or script (needs keep: <reason>);
 *   - a picture is over maxKB (needs big: <reason>).
 *   node tools/asset-list-test.js            check
 *   node tools/asset-list-test.js --list     print every picture with its size and use
 *   node tools/asset-list-test.js --write    refresh the family file lists after adding a badge or raid picture */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fails = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const PIC = /\.(png|gif|jpe?g|webp|svg|ico)$/i;
const L = JSON.parse(rd('data/assets.json')), fams = Object.keys(L.families), maxB = (L.maxKB || 150) * 1024;

/* every picture the site serves: img/, token/ and the site root (dev folders like previews/ and design/ are not served to players) */
function walk(d) { const p = path.join(ROOT, d); if (!fs.existsSync(p)) return []; return fs.readdirSync(p, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + e.name + '/') : PIC.test(e.name) ? [d + e.name] : []); }
const files = walk('img/').concat(walk('token/'), fs.readdirSync(ROOT).filter(f => PIC.test(f) && fs.statSync(path.join(ROOT, f)).isFile()));
const famOf = f => fams.find(p => f.startsWith(p));

/* what the code builds for each family */
const want = {};
{ const w = {}; w.window = w; vm.createContext(w); vm.runInContext(rd('js/v2-badges.js'), w); const B = w.V2Badges;
  want['img/badges/'] = new Set(Object.keys(B.DEFS).flatMap(id => [0, 1, 2].map(tier => B.img({ id, tier })))); }
{ const R = rd('js/v2-rules.js'), arts = new Set([...R.matchAll(/\b(?:art|champion):\s*'([A-Z0-9_]+)'/g)].map(m => m[1]));
  want['img/raids/'] = new Set([...arts].map(a => 'img/raids/' + a + '.png')); }
/* species heads: every species key the shop / raid / press code can ask for is a file in img/theme; Doom Week needs the same set */
want['img/theme/sp-'] = new Set(files.filter(f => f.startsWith('img/theme/sp-')));
want['img/doom/sp-'] = new Set([...want['img/theme/sp-']].map(f => f.replace('img/theme/', 'img/doom/')));

const listed = Object.keys(L.pictures);
const unlisted = files.filter(f => !famOf(f) && !L.pictures[f]);
ok(!unlisted.length, files.length + ' pictures served; every one is in data/assets.json' + (unlisted.length ? ' (add: ' + unlisted.join(', ') + ')' : ''));
const gone = listed.filter(f => !files.includes(f));
ok(!gone.length, 'every listed picture exists' + (gone.length ? ' (missing: ' + gone.join(', ') + ')' : ''));
listed.forEach(f => { const e = L.pictures[f]; if (!e.kind || !e.use || !e.by) ok(false, f + ' needs kind, use and by'); });

for (const p of fams) {
  const have = new Set(files.filter(f => f.startsWith(p))), need = want[p] || new Set();
  const missing = [...need].filter(f => !have.has(f)), extra = [...have].filter(f => !need.has(f));
  ok(!missing.length, p + '*: every picture the code builds exists (' + need.size + ')' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''));
  ok(!extra.length, p + '*: no picture the code never builds' + (extra.length ? ' (unused: ' + extra.join(', ') + ')' : ''));
  /* the family's file list (read by studio.html, which cannot list a folder): kept equal to the folder; --write refreshes it */
  const names = [...have].sort().map(f => f.slice(p.lastIndexOf('/') + 1));
  if (process.argv.includes('--write')) L.families[p].files = names;
  ok(JSON.stringify(L.families[p].files || []) === JSON.stringify(names), p + '*: its files list in data/assets.json matches the folder (node tools/asset-list-test.js --write)');
}
if (process.argv.includes('--write')) fs.writeFileSync(path.join(ROOT, 'data/assets.json'), JSON.stringify(L, null, 1) + '\n');

/* the site's own files: pages, styles, scripts, the bot, the mini app, app listings */
const SKIP = /^(node_modules|previews|design|shots|api|t|hb-memes|\.git)\//;
function srcs(d) { return fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => { const r = d + e.name; if (e.isDirectory()) return SKIP.test(r + '/') ? [] : srcs(r + '/'); return /\.(html|css|js|mjs|json|webmanifest)$/.test(e.name) && r !== 'data/assets.json' ? [r] : []; }); }
const code = srcs('').filter(f => !/^tools\/.*-test\.js$/.test(f)), text = code.map(f => [f, rd(f)]);
const broken = [];
text.forEach(([f, s]) => { for (const m of s.matchAll(/(?:^|["'(\s/=])((?:img|token)\/[A-Za-z0-9_./-]+\.(?:png|gif|jpe?g|webp|svg|ico))\b/g)) if (!fs.existsSync(path.join(ROOT, m[1]))) broken.push(f + ' -> ' + m[1]); });
ok(!broken.length, 'every img/ picture a page, style or script names exists' + (broken.length ? ' (' + [...new Set(broken)].slice(0, 12).join('; ') + ')' : ''));

const all = text.map(t => t[1]).join('\n');
const unused = listed.filter(f => !L.pictures[f].keep && !all.includes(f) && !all.includes(f.replace(/^img\//, '')));
ok(!unused.length, 'every listed picture is shown somewhere (or says keep: why)' + (unused.length ? ' (unused: ' + unused.join(', ') + ')' : ''));

const big = files.filter(f => fs.statSync(path.join(ROOT, f)).size > maxB && !(L.pictures[f] && L.pictures[f].big));
ok(!big.length, 'no picture over ' + (maxB / 1024) + ' KB without big: <reason>' + (big.length ? ' (' + big.map(f => f + ' ' + Math.round(fs.statSync(path.join(ROOT, f)).size / 1024) + ' KB').join(', ') + ')' : ''));

if (process.argv.includes('--list')) files.sort().forEach(f => { const e = L.pictures[f] || L.families[famOf(f)] || {}; console.log(String(Math.round(fs.statSync(path.join(ROOT, f)).size / 1024)).padStart(5) + ' KB  ' + f + '  ' + (e.use || '')); });
console.log(`asset-list: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
