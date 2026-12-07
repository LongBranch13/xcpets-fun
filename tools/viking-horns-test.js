#!/usr/bin/env node
/* viking-horns (Jake Dec 2 2026, Pehubook #317725: "Horns works"): every hybrid with a Viking root on another body wears his horned helmet, even when the
 * breed gave it only the beard. Display only (V2Rules vikHornsFor, like the White Rabbit ears): the plan, the parts list and the replay are unchanged.
 *  1. a Viking hybrid with only the beard is drawn exactly like one with the beard and the horns, on every body at stages 1-5
 *  2. the helmet really shows (pixels change against the same pet without a Viking root)
 *  3. a pet that already wears a top part (a Wizard hat) keeps it; a hybrid with no Viking root gets nothing
 *   node tools/viking-horns-test.js */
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
function art(body, roots, parts) { const a = P.generate({ blockHash: '00'.repeat(32), petId: 'vh' + body, blockHeight: 978000 });
  Object.assign(a, { species: body, eyes: 'classic', background: 'solid', bgColor: '#1b2430', pattern: 'none', shades: false }); delete a.bgV2;
  ['band', 'armor', 'cape', 'weapon', 'crown', 'hat', 'eyewear', 'held', 'neck', 'face'].forEach(k => { if (k in a) a[k] = 'none'; });
  a.hybrid = { key: 'hyb:' + roots.join(':'), a: roots[0], b: roots[1], roots, name: 'x', shape: body, color: 'viking', feature: 'head', eyes: 'classic', fix: 1, parts }; return a; }
const same = (A, B) => { for (let j = 0; j < A.length; j++) if (A[j] !== B[j]) return false; return true; };
const frames = (a, s) => R.framesWith(a, s, [], []).map(f => f.data);
const BEARD = [{ sp: 'viking', part: 'beard' }], BOTH = [{ sp: 'viking', part: 'beard' }, { sp: 'viking', part: 'horns' }];
for (const b of ['pepe', 'wojak', 'bobo', 'mumu', 'snibby', 'kevin', 'lenny', 'chad', 'djpepe', 'dodo', 'doge']) { let eq = true, shows = true;
  for (let s = 1; s <= 5; s++) { const W = frames(art(b, ['viking', b], BEARD), s), H = frames(art(b, ['viking', b], BOTH), s), N = frames(art(b, ['chad', b], BEARD), s);
    W.forEach((d, f) => { if (!same(d, H[f % H.length])) eq = false; if (same(d, N[f % N.length])) shows = false; }); }
  ok(eq && shows, b + ': a Viking hybrid with only the beard wears the horned helmet at stages 1-5'); }
{ const hat = [{ sp: 'wizard', part: 'hat' }]; let eq = true; for (let s = 1; s <= 5; s++) { const W = frames(art('pepe', ['viking', 'wizard', 'pepe'], hat), s), N = frames(art('pepe', ['chad', 'wizard', 'pepe'], hat), s); W.forEach((d, f) => { if (!same(d, N[f % N.length])) eq = false; }); }
  ok(eq, 'a Wizard hat stays: no helmet over another top part'); }
{ const a = art('bobo', ['viking', 'bobo'], BEARD); frames(a, 3); ok(JSON.stringify(a.hybrid.parts) === JSON.stringify(BEARD), 'the pet\'s own parts list is unchanged (display only)'); }
console.log('viking-horns: ' + (n - fails) + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
