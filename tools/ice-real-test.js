#!/usr/bin/env node
/* ULTRA-REAL ICE (Jake Dec 7 2026: "Can we use ultra realism on the ice pet?" ... "Yes, build this one"). Display only.
 * js/season-ice.js tags a Season 1 Ice pet's frames for js/v2-looks.js, which draws a clear ice block over the pet's own pixels at device resolution.
 * Checks on the real display code: ice pets (and only they) get the effect; the pet stays readable under the ice (its own colours); the block,
 * frost and icicles stay inside the picture; a Mythic Ice pet keeps its outline; a pet with looks keeps them plus the ice; the still part is worked
 * out once (a shimmer frame is cheap); reduced-motion frames are identical; a pet the effect layer never draws still shows the pixel ice. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const { load } = require('./lib/load-rules');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok   ' + m); };
const c = load(); c.document.readyState = 'loading'; c.document.head = { appendChild() {} }; c.setInterval = () => 0; c.clearInterval = () => {};
for (const f of ['js/v2-bg.js', 'js/v2-looks.js', 'js/v2-render.js', 'js/mythic-sig.js', 'js/season-ice.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f });
const R = c.V2Render, L = c.V2Looks, P = c.PetCore;
if (c.MythSig && !R._sig) c.MythSig.hook(); c.SeasonIce.hook();
ok(typeof L.addIce === 'function' && R._ice, 'display code loaded (ice hook + real ice effect)');
const W = { tip: 979500, pets: [], byId: {} };
const pet = (sp, i, o) => Object.assign({ id: 880000 + i, species: sp, stage: 4, hatchBlock: 979200, season: 1,
  art: P.generate({ blockHash: '1ce' + '1'.repeat(59) + i, petId: 'ir' + i, overrides: { species: sp, tier: 'legendary', background: 'solid', bgColor: '#243049', pattern: 'none' } }) }, o);
const S = 128, render = (f, t, still) => { const out = new Uint8ClampedArray(S * S * 4); L.render(f, L.info(f), S, t, still ? false : null, out); return out; };
['pepe', 'chad', 'doge'].forEach((sp, i) => {
  const p = pet(sp, i), fr = R.petFrames(p, W), info = L.info(fr[0]), plain = R.petFrames(Object.assign({}, p, { season: 0 }), W);
  ok(fr.every(f => L.info(f) && L.info(f).ice), sp + ': every frame of an Ice pet gets the real ice');
  ok(plain.every(f => !L.info(f)), sp + ': the same pet without the trait gets none');
  ok(info.plain && info.plain.length === 4096 && Array.prototype.some.call(info.plain, (v, k) => v !== fr[0].data[k]), sp + ': the ice is drawn over the pet\'s own pixels, not the pixel ice');
  const out = render(fr[0], 1.3), m = info.g.m; let near = 0, cnt = 0;
  for (let p2 = 0; p2 < 1024; p2++) { if (!m[p2]) continue; const x = p2 & 31, y = p2 >> 5; if (x < 1 || y < 1 || x > 30 || y > 30 || !m[p2 - 1] || !m[p2 + 1] || !m[p2 - 32] || !m[p2 + 32]) continue;
    const o = (((y + 0.5) * S / 32 | 0) * S + ((x + 0.5) * S / 32 | 0)) * 4, s = p2 * 4; cnt++; if (Math.abs(out[o] - info.plain[s]) + Math.abs(out[o + 1] - info.plain[s + 1]) + Math.abs(out[o + 2] - info.plain[s + 2]) < 150) near++; }
  ok(cnt > 50 && near / cnt > 0.7, sp + ': the pet stays readable under the ice (' + near + ' of ' + cnt + ' inner pixels keep their colour)');
  let changedOut = 0; for (let q = 0; q < S * S; q++) { const x = q % S, y = (q / S) | 0, X = (x + 0.5) * 32 / S | 0, Y = (y + 0.5) * 32 / S | 0; if (m[Y * 32 + X]) continue; const s = (Y * 32 + X) * 4; if (Math.abs(out[q * 4] - info.plain[s]) + Math.abs(out[q * 4 + 2] - info.plain[s + 2]) > 30) changedOut++; }
  ok(changedOut > S * 2, sp + ': the block, frost and icicles show around the pet (' + changedOut + ' pixels)');
  const s1 = render(fr[0], 1.3, true), s2 = render(fr[0], 7.9, true); ok(Array.prototype.every.call(s1, (v, k) => v === s2[k]), sp + ': reduced motion draws one still frame');
  ok(fr[0].data.length === 4096, sp + ': the frame itself (what a page without the effect layer shows) is still the 32x32 pixel ice');
});
/* Mythic Ice keeps its outline */
const my = R.petFrames(pet('pepe', 7, { stage: 5 }), W);
ok(my.every(f => L.myth(f) && L.info(f) && L.info(f).ice), 'a Mythic Ice pet has both the real ice and its Mythic outline');
/* a pet with looks keeps them */
const fr0 = R.petFrames(pet('doge', 8), W), A = fr0.map(f => ({ data: f.data })), info0 = L.info(fr0[0]);
const withLook = fr0.map(f => ({ width: 32, height: 32, data: f.data })); L.attachInfo(withLook, A, A, [{ id: 'halo', type: 'top' }], 5); L.addIce(withLook, fr0, A, A, 5);
ok(L.info(withLook[0]).ice && L.info(withLook[0]).by.top === 'halo', 'a pet with looks keeps them and gets the ice too');
/* cost: the still part is cached */
let t0 = Date.now(); render(fr0[1], 0.1); const first = Date.now() - t0; t0 = Date.now(); for (let i = 0; i < 10; i++) render(fr0[1], i * 0.3); const each = (Date.now() - t0) / 10;
ok(each <= Math.max(8, first), 'a shimmer frame reuses the still ice (' + first + ' ms first, ' + each.toFixed(1) + ' ms after)');
ok(info0 && info0.g, 'geometry present');
console.log('ice-real: ' + n + ' passed');
