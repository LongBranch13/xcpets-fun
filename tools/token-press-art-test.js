#!/usr/bin/env node
/* TOKEN PRESS ART (Grok audit A6, Dec 3 2026). Display only, offline. The Token Press drew the pet from img/theme/sp-<species>.png, a third
 * species list (14 PNGs), so Homer, FUNTRUMP, Nakamoto, Viking, Aspie, the Kekmas and Top Burner pets slid into the press as nothing.
 *  1. a pet with art is drawn by V2Render (petFrames -> spriteCanvas), whatever its species, and that picture reaches the canvas
 *  2. without the renderer the PNG is used, and a species with no PNG falls back to the Pepe picture (never a blank press)
 *   node tools/token-press-art-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-press-anim.js'), 'utf8');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
function load(render) {
  const imgs = [];
  function Image() { const me = this; imgs.push(me); me.complete = false; me.naturalWidth = 0; Object.defineProperty(me, 'src', { get() { return me._src; }, set(v) { me._src = v; } }); }
  const win = { V2Render: render, requestAnimationFrame() {}, matchMedia: () => ({ matches: false }) };
  const ctx = { window: win, Image, Math, String, Promise, WeakMap, document: { createElement: () => ({}) } }; ctx.self = win; vm.createContext(ctx);
  vm.runInContext(SRC.replace(/window\./g, 'window.'), ctx); return { A: win.V2PressAnim, imgs };
}
function canvas() { const drawn = []; const x = { imageSmoothingEnabled: true, fillRect() {}, set fillStyle(v) {}, drawImage(i) { drawn.push(i); }, save() {}, restore() {}, translate() {}, scale() {}, globalAlpha: 1, beginPath() {}, arc() {}, fill() {}, strokeRect() {}, set strokeStyle(v) {}, set lineWidth(v) {} };
  return { width: 0, height: 0, getContext: () => x, drawn }; }
const SPECIES = ['homer', 'funtrump', 'nakamoto', 'viking', 'aspie', 'yeti', 'pepe', 'hyb:homer:viking'];
{ const frames = []; const R = { petFrames(p) { frames.push(p.species); return [{ sp: p.species }]; }, spriteCanvas(f) { return { live: f.sp, width: 32, height: 32 }; } };
  const { A, imgs } = load(R);
  for (const sp of SPECIES) { const cv = canvas(), pet = { id: 1, species: sp, stage: 3, art: { species: sp } };
    A.frameAt(cv, 400, pet, { world: {} }); const live = cv.drawn.filter(d => d && d.live === sp);
    ok(live.length >= 1, sp + ': the press draws the pet V2Render draws (' + cv.drawn.length + ' drawImage calls)'); }
  ok(!imgs.length, 'no PNG is fetched while the renderer draws every pet (' + imgs.length + ')'); }
{ const { A, imgs } = load(null); const cv = canvas(); A.frameAt(cv, 400, { id: 2, species: 'homer', stage: 3, art: {} }, {});
  ok(imgs.length === 1 && /sp-homer\.png$/.test(imgs[0].src), 'no renderer: the species PNG is asked for (' + (imgs[0] && imgs[0].src) + ')');
  if (imgs[0] && imgs[0].onerror) imgs[0].onerror(); ok(imgs[0] && /sp-pepe\.png$/.test(imgs[0].src), 'a species with no PNG falls back to the Pepe picture'); }
console.log('\n' + (n - fails) + '/' + n + ' passed'); process.exit(fails ? 1 : 0);
