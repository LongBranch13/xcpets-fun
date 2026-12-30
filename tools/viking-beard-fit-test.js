#!/usr/bin/env node
/* VIKING BEARD FITS THE BODY (Dec 3 2026, Jake: "Horns works beard doesn't. Like it could replace Chad's beard. Hybrids inherited parts can change shape").
 * Display only (V2Render.framesWith, vikingBeardFits): the rules paste one fixed ginger wedge over the child's mouth; the page leaves it out and draws
 * Chad's fitted beard (drawBeard: moustache, jaw, mouth left showing) in Ragnar's ginger with his two beaded braids. On a Chad body it REPLACES Chad's
 * own blond beard, same shape. Bodies where the fitted beard does not read (VIKING_BEARD_KEEP) and bodies with their own sprite keep the rules' beard.
 *  1. fitted bodies, stages 1-5: the wedge is gone, a ginger beard is drawn, only beard colours change, and no eye pixel changes
 *  2. a Chad body: none of Chad's blond beard is left under the eyes, Ragnar's ginger is in its place
 *  3. kept bodies (Dodo, Snibby, Sarutobi, Mumu, sprite bodies): exactly the rules' picture
 *  4. the rules' plan is untouched (the part is still in art.hybrid.parts)
 *   node tools/viking-beard-fit-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js',
  'js/species-registry.js'].concat(require(path.join(ROOT, 'js/species-registry.js')).scripts(), ['js/block-hashes.js', 'js/v2-bg.js', 'js/v2-looks.js', 'js/v2-render.js']);
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const el = () => ({ getContext: () => null, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } }), nop = function () { return { observe() {}, disconnect() {} }; };
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/', pathname: '/' }, navigator: { userAgent: 'node' },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')), Uint8ClampedArray, Map, WeakMap, Set, MutationObserver: nop, ResizeObserver: nop };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, addEventListener() {}, body: null, documentElement: { style: {} }, readyState: 'complete', head: { appendChild() {} } };
win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const c = vm.createContext(win);
for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', c); continue; } const p = path.join(ROOT, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), c, { filename: f }); }
const P = c.PetCore, V = c.V2Rules, R = c.V2Render, VB = [{ sp: 'viking', part: 'beard' }];
function art(body, parts) { const a = P.generate({ blockHash: '11'.repeat(32), petId: 'viking-beard-fit', blockHeight: 972700 });
  Object.assign(a, { species: body, eyes: 'classic', shades: false, background: 'solid', bgColor: '#1c2130', pattern: 'none' }); delete a.bgV2;
  ['band', 'armor', 'cape', 'weapon', 'crown', 'hat', 'eyewear', 'held', 'neck', 'face'].forEach(k => { if (k in a) a[k] = 'none'; });
  a.hybrid = { key: V.hybridKey(body, 'viking'), a: body, b: 'viking', roots: [body, 'viking'], name: 'x', shape: body, color: body, feature: 'head', eyes: 'classic', fix: 1, parts }; return a; }
const rgb = (d, j) => d[j * 4] + ',' + d[j * 4 + 1] + ',' + d[j * 4 + 2];
const BEARD = new Set(['204,90,30', '138,52,16', '238,138,58', '176,122,58', '90,32,8', '74,22,4']); /* Ragnar's ginger, dark, highlight, bronze bead; auburn dark on orange faces; deep auburn edge over an orange shirt */
const FIT = ['pepe', 'wojak', 'chud', 'bobo', 'kevin', 'peepo', 'doge', 'lenny', 'nakamoto', 'chad'];
for (const b of FIT) { let worst = 1e9, stray = 0, eyeHit = 0;
  for (let s = 1; s <= 5; s++) { const W = R.framesWith(art(b, VB), s, [], []), N = V.hybridFrames(art(b, []), { stage: s });
    const E = V.hybridFrames(Object.assign(art(b, []), { eyes: 'star' }), { stage: s });
    W.forEach((F, f) => { const w = F.data, nn = N[f].data, e = E[f].data; let g = 0;
      for (let j = 0; j < 1024; j++) { const ch = rgb(w, j) !== rgb(nn, j); if (!ch) continue; if (BEARD.has(rgb(w, j))) g++; else stray++; if (rgb(e, j) !== rgb(nn, j)) eyeHit++; }
      worst = Math.min(worst, g); }); }
  ok(worst >= 4 && stray === 0 && eyeHit === 0, b + ': a fitted ginger beard at every stage (min ' + worst + ' px), only beard colours change (' + stray + ' other), eyes untouched (' + eyeHit + ')'); }
/* 2: Chad's own beard becomes Ragnar's */
for (const s of [2, 3, 5]) { const w = R.framesWith(art('chad', VB), s, [], [])[0].data, nn = V.hybridFrames(art('chad', []), { stage: s })[0].data; let blond = 0, before = 0, ginger = 0;
  for (let j = 14 * 32; j < 29 * 32; j++) { if (rgb(nn, j) === '215,182,107' || rgb(nn, j) === '152,123,70') before++; if (rgb(w, j) === '215,182,107' || rgb(w, j) === '152,123,70') blond++; if (BEARD.has(rgb(w, j))) ginger++; }
  ok(before > 10 && blond === 0 && ginger >= before, 'Chad stage ' + s + ': his blond beard (' + before + ' px) is replaced by Ragnar\'s (' + ginger + ' ginger px, ' + blond + ' blond left)'); }
/* 3: kept bodies draw exactly the rules' picture */
for (const b of ['dodo', 'snibby', 'sarutobi', 'mumu', 'wizard']) { let same = true;
  for (const s of [2, 5]) { const W = R.framesWith(art(b, VB), s, [], []), Rw = V.hybridFrames(art(b, VB), { stage: s }); W.forEach((F, f) => { if (Buffer.compare(Buffer.from(F.data), Buffer.from(Rw[f].data))) same = false; }); }
  ok(same, b + ': keeps the rules\' Viking beard'); }
/* 6: drawn-sprite bodies (Jake: "Santa, Lord Kek, FUNTRUMP, Groyper, Snowman and others still don't fit"): fitted from the sprite's face map
 * (species-registry sprite.faceKeys): a ginger beard, the rules' wedge gone, no eye pixel touched, the mouth left showing */
/* roots = the body alone, so no Viking helmet joins in: with one, V2Render makes room by moving the face down (tools/hybrid-headroom-test.js checks that) and the sprite grid's eye rows no longer match */
const bareArt = (b, parts) => { const a = art(b, parts); a.hybrid.roots = [b]; return a; };
const SPR = ['kek', 'funtrump', 'homer', 'djpepe', 'rabbit', 'groyper', 'santa', 'snowman', 'aspie', 'softreindeer', 'minerat'];
for (const b of SPR) { let worst = 1e9, eyeHit = 0, st0 = 0;
  for (let s = 1; s <= 5; s++) { const F = R._spriteFace(b, s, 0); if (!F || !F.mouth.length) continue; st0++;
    const W = R.framesWith(bareArt(b, VB), s, [], [])[0].data, N = R.framesWith(bareArt(b, []), s, [], [])[0].data, Rw = V.hybridFrames(bareArt(b, VB), { stage: s })[0].data; let g = 0;
    const Kd = R.framesWith(Object.assign(bareArt(b, []), { bgColor: '#ff00ff' }), s, [], [])[0].data, isBg = j => Kd[j * 4] === 255 && Kd[j * 4 + 1] === 0 && Kd[j * 4 + 2] === 255;
    let dy = 0, bs = -1; for (let d = 0; d <= 2; d++) { let sc = 0; Object.keys(F.sil).forEach(q => { const j = +q + d * 32; if (j < 1024 && !isBg(j)) sc++; }); if (sc > bs) { bs = sc; dy = d; } } /* where the frame sits against the sprite grid (frame fit) */
    for (let j = 0; j < 1024; j++) { if (rgb(W, j) === rgb(N, j)) continue; if (BEARD.has(rgb(W, j))) g++; if (F.eye[j - dy * 32]) eyeHit++; }
    worst = Math.min(worst, g); }
  ok(st0 >= 4 && worst >= 6 && eyeHit === 0, b + ': fitted to its own face at ' + st0 + ' stages (min ' + worst + ' ginger px), eyes untouched (' + eyeHit + ')'); }
for (const s of [2, 3, 5]) { const F = R._spriteFace('santa', s, 0), W = R.framesWith(art('santa', VB), s, [], [])[0].data, N = R.framesWith(art('santa', []), s, [], [])[0].data; let white = 0;
  white = Math.min.apply(null, [0, 1, 2].map(dy => F.beard.filter(q => q + dy * 32 < 1024 && rgb(N, q + dy * 32) === rgb(W, q + dy * 32)).length)); /* every pixel of his beard changed colour (the frame may sit 1-2 rows lower: frame fit) */
  ok(F.beard.length > 20 && white === 0, 'Santa stage ' + s + ': his white beard (' + F.beard.length + ' px) becomes Ragnar\'s, none of it left as it was'); }
/* 7: Chad's and Chud's beard parts on a drawn-sprite body (the PetCore beard overlay never reached them: nothing was drawn) */
for (const [sp, col] of [['chad', '215,182,107'], ['chud', '107,62,28']]) for (const b of ['groyper', 'santa', 'snowman', 'aspie']) {
  const q = [{ sp, part: 'beard' }], a = art(b, q); a.hybrid.b = sp; a.hybrid.roots = [b, sp];
  const W = R.framesWith(a, 3, [], [])[0].data, N = R.framesWith(art(b, []), 3, [], [])[0].data; let g = 0; for (let j = 0; j < 1024; j++) if (rgb(W, j) !== rgb(N, j) && rgb(W, j) === col) g++;
  ok(g >= 8, sp + '\'s beard on a ' + b + ' body is drawn on its face (' + g + ' px)'); }
/* 4: display only */
{ const a = art('bobo', VB); R.framesWith(a, 3, [], []); ok(a.hybrid.parts.length === 1 && a.hybrid.parts[0].sp === 'viking', 'the pet\'s plan keeps its Viking beard part (display only)'); }
/* 5: the beard bobs with the body: every frame has the same beard shape */
{ const W = R.framesWith(art('wojak', VB), 3, [], []), cnt = W.map(F => { let g = 0; for (let j = 0; j < 1024; j++) if (BEARD.has(rgb(F.data, j))) g++; return g; });
  ok(Math.max.apply(null, cnt) - Math.min.apply(null, cnt) <= 2, 'the beard keeps its shape on every frame (' + cnt.join('/') + ' px)'); }
console.log(`viking-beard-fit: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
