#!/usr/bin/env node
/* HYBRID PARTS DRAW (Dec 3 2026, sprite-system audit). Display only, offline. A traded part that draws nothing is the worst kind of miss: the pet page
 * says "inherits DJ Pepe's flat brim" and the picture shows no brim. Before this audit DJ Pepe's cap and shades drew nothing on any body (his keyed
 * render called its eyes 'eyes' and kept his cap outside parts), and Snowman's and Mine Rat's eyes drew nothing (anatomy() drops eyes whose mouth
 * starts right under them), which would have hit every Kekmas Season 1 hybrid. This test grades every body x every part with tools/parts-matrix.js:
 *  1. every keyedRender key is one anatomy() reads (no private names like 'eyes')
 *  2. every part draws (6+ changed pixels) on at least 80% of the bodies the rules can give it to, at stages 3 and 5
 *  3. the parts this audit fixed draw on every body they can go to (DJ Pepe's cap + shades, Snowman's + Mine Rat's eyes)
 *   node tools/hybrid-parts-draw-test.js            (stage 3; --all for both)
 *   node tools/hybrid-parts-draw-5-test.js          (stage 5) */
'use strict';
const M = require('./parts-matrix.js');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const { BODIES, PARTS, V } = M, BLK = 978400;
const KNOWN = { eye: 1, pupil: 1, white: 1, brow: 1, frame: 1, lens: 1, mouth: 1, body: 1, belly: 1, accent: 1, hair: 1, top: 1, ink: 1, outline: 1, shell: 1, beak: 1, tear: 1, tongue: 1, gear: 1 }, known = x => KNOWN[x] || /^sp\d+$/.test(x);
/* parts known not to draw yet, each with its reason. Delete a line here when it draws. */
const GAPS = { 'homer:hair@5': 'Mythic Homer has no hairs; his Elder hairs looked like a blob on most bodies, needs its own look (sprite audit)' };
/* 1 */
const odd = [];
BODIES.concat(PARTS.map(q => q.sp)).filter((v, i, A) => A.indexOf(v) === i).forEach(sp => { let k; try { k = V._keyedRender(sp, M.art('pepe', sp, []), { stage: 3, frame: 0 }); } catch (e) { return; }
  const seen = {}; (k && k.keys || []).forEach(x => { if (x && !known(x)) seen[x] = 1; }); if (Object.keys(seen).length) odd.push(sp + ': ' + Object.keys(seen).join(',')); });
ok(!odd.length, 'every keyed render uses keys anatomy() reads' + (odd.length ? ' (private keys: ' + odd.join('; ') + ')' : ''));
/* 2 + 3 */
const FIXED = ['djpepe:cap', 'djpepe:shades', 'snowman:eyes', 'minerat:eyes'];
const STAGES = process.argv.includes('--stage5') ? [5] : process.argv.includes('--all') ? [3, 5] : [3]; /* stage 5 runs as hybrid-parts-draw-5-test.js: one file took ~10 min on CI */
for (const stage of STAGES) {
  const base = {}; /* the picture without the part depends only on body + other parent: drawn once, not once per part (CI time) */
  const grade = (b, q) => { const R = M.R, a1 = M.art(b, q.sp, [{ sp: q.sp, part: q.part }]), bk = b + '|' + q.sp; const W = R.framesWith(a1, stage, [], [])[0].data, N = base[bk] || (base[bk] = R.framesWith(M.art(b, q.sp, []), stage, [], [])[0].data); let ch = 0;
    for (let j = 0; j < 29 * 32; j++) { if ((j >> 5) < 5 && (j & 31) >= 26) continue; if (W[j * 4] !== N[j * 4] || W[j * 4 + 1] !== N[j * 4 + 1] || W[j * 4 + 2] !== N[j * 4 + 2]) ch++; } return ch; };
  for (const q of PARTS) { if (q.sp === 'rabbit' && q.part === 'ears') continue; /* the White Rabbit's ears are added at draw time to every earless rabbit hybrid (wrEarsFor), so with and without look alike */
    if (q.sp === 'viking' && q.part === 'horns') continue; /* same for the Viking horned helmet: vikHornsFor adds it at draw time to every Viking hybrid without a top part (PR 526, tools/viking-horns-test.js checks it draws) */
    if (q.sp === 'alleye' && q.part === 'eyes') continue; /* same for the one big eye: every hybrid with an All Seeing Eye parent has it with or without the part (Jake Dec 29 2026; tools/keeper-ones-test.js checks it on every body) */
    const bodies = BODIES.filter(b => b !== q.sp && V.partsFor(b, q.sp, BLK, 1).some(d => d.id === q.part)); if (!bodies.length) continue;
    const none = bodies.filter(b => { try { return grade(b, q) < (q.kind === 'eyes' ? 4 : 6); } catch (e) { return true; } }), key = q.sp + ':' + q.part;
    const gk = GAPS[key] ? key : GAPS[key + '@' + stage] ? key + '@' + stage : null; if (gk) { console.log('known ' + gk + ' (' + GAPS[gk] + '): nothing on ' + none.length + '/' + bodies.length); continue; }
    if (FIXED.indexOf(key) >= 0) ok(!none.length, 'stage ' + stage + ': ' + key + ' draws on all ' + bodies.length + ' bodies' + (none.length ? ' (nothing on ' + none.join(', ') + ')' : ''));
    else ok(none.length <= bodies.length * 0.2, 'stage ' + stage + ': ' + key + ' draws on ' + (bodies.length - none.length) + '/' + bodies.length + ' bodies' + (none.length ? ' (nothing on ' + none.join(', ') + ')' : '')); } }
console.log('\n' + (n - fails) + '/' + n + ' passed'); process.exit(fails ? 1 : 0);
