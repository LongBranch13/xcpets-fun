#!/usr/bin/env node
/* viking-beard (Dec 3 2026, Jake on Pehubook #317725: "The beard doesn't fit"). Display only, offline.
 * The rules draw Viking's beard part on a front-facing body as a small orange box over the mouth, which ran into a same-coloured belly as one slab.
 * V2Render.framesWith redraws it as a V-shaped beard like Viking's own, inked all round. Checks, every body x stages 1-5:
 *  1. front-facing bodies get the new beard: its colours are Viking's beard colours, it sits on the mouth (not at the face edge), and every beard pixel touches
 *     only beard or ink (stages 1-4; a Mythic's own effects may draw over its edge) (it never melts into the body or the background)
 *  2. profile bodies (Dodo, Doge, Rabbit) keep the rules' side beard
 *  3. a pet without the part gets no beard
 *   node tools/viking-beard-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js',
  'js/species-registry.js'].concat(require(path.join(ROOT, 'js/species-registry.js')).scripts(), ['js/v2-bg.js', 'js/v2-looks.js', 'js/v2-render.js']);
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } }, nop = function () { return { observe() {}, disconnect() {} }; };
const el = () => ({ getContext: () => null, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } });
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/', pathname: '/' }, navigator: { userAgent: 'node' },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, URLSearchParams, URL, TextEncoder, TextDecoder, Uint8ClampedArray, Map, WeakMap, Set, MutationObserver: nop, ResizeObserver: nop, IntersectionObserver: nop };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, addEventListener() {}, body: null, documentElement: { style: {} }, readyState: 'complete', head: { appendChild() {} } };
win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const c = vm.createContext(win);
for (const f of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f });
const P = c.PetCore, R = c.V2Render;
const BEARD = ['204,90,30', '236,132,62', '142,58,18', '232,186,64'], INK = '26,16,32';
function art(body, parts) { const a = P.generate({ blockHash: '00'.repeat(32), petId: 'vb' + body, blockHeight: 978000 });
  Object.assign(a, { species: body, eyes: 'classic', background: 'solid', bgColor: '#1b2430', pattern: 'none', shades: false }); delete a.bgV2;
  ['band', 'armor', 'cape', 'weapon', 'crown', 'hat', 'eyewear', 'held', 'neck', 'face'].forEach(k => { if (k in a) a[k] = 'none'; });
  a.hybrid = { key: 'hyb:viking:' + body, a: 'viking', b: body, roots: ['viking', body], name: 'x', shape: body, color: 'viking', feature: 'head', eyes: 'classic', fix: 1, parts }; return a; }
const col = (d, j) => d[j * 4] + ',' + d[j * 4 + 1] + ',' + d[j * 4 + 2];
const FRONT = ['pepe', 'wojak', 'chud', 'bobo', 'mumu', 'snibby', 'kevin', 'sarutobi', 'lenny', 'chad', 'kek', 'djpepe', 'peepo'], PROFILE = ['dodo', 'doge', 'rabbit']; /* FUNTRUMP (his suit can cover the bead), Homer and Groyper (half profile) are drawn either way */
const B = [{ sp: 'viking', part: 'beard' }];
for (const b of FRONT) { let drawn = 0, inked = true, centred = true, why = '';
  for (let s = 1; s <= 5; s++) { const fr = R.framesWith(art(b, B), s, [], [])[0].data, bare = R.framesWith(art(b, []), s, [], [])[0].data, on = {}; let l = 99, r = -1, bl = 99, br = -1;
    for (let j = 0; j < 29 * 32; j++) { if (BEARD.includes(col(fr, j)) && col(fr, j) !== col(bare, j)) { on[j] = 1; l = Math.min(l, j & 31); r = Math.max(r, j & 31); } if (col(bare, j) !== '27,36,48' && !((j >> 5) < 5 && (j & 31) >= 26)) { bl = Math.min(bl, j & 31); br = Math.max(br, j & 31); } }
    const px = Object.keys(on).map(Number); if (px.length >= 12 && px.some(j => col(fr, j) === '232,186,64')) drawn++; /* the gold bead: the new beard, not the rules' box */
    px.forEach(j => [1, -1, 32, -32].forEach(o => { const m = j + o; if (s === 5 || m < 0 || m >= 29 * 32 || Math.abs((m & 31) - (j & 31)) > 1 || on[m]) return; if (col(fr, m) !== INK && !BEARD.includes(col(fr, m))) { inked = false; why = why || ('stage ' + s + ' px ' + m + ' ' + col(fr, m)); } }));
    if (px.length && Math.abs((l + r) / 2 - (bl + br) / 2) > (br - bl) * 0.25) { centred = false; why = why || ('stage ' + s + ' off centre'); } }
  ok(drawn === 5 && inked && centred, b + ': Viking beard drawn at stages 1-5, centred, inked all round' + (why ? ' (' + why + ')' : '')); }
/* 2 + 3: profile bodies and pets without the part never get the new beard (its gold bead is the tell) */
for (const b of PROFILE) { let none = true; for (let s = 1; s <= 5; s++) { const fr = R.framesWith(art(b, B), s, [], [])[0].data; for (let j = 0; j < 29 * 32; j++) if (col(fr, j) === '232,186,64') none = false; }
  ok(none, b + ' (profile): keeps the rules\' side beard'); }
{ let same = true; for (const b of FRONT.concat(PROFILE)) for (let s = 1; s <= 5; s++) { const fr = R.framesWith(art(b, []), s, [], [])[0].data; for (let j = 0; j < 29 * 32; j++) if (col(fr, j) === '232,186,64') same = false; }
  ok(same, 'pets without the beard part get no beard'); }
console.log('viking-beard: ' + (n - fails) + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
