'use strict';
/* Hybrid sprites keep their body and their face (Dec 25 2026, Jake: Yetiking and Ayyking were a helmet with no body, "dj pepe rabbit ears dont work").
 * Draws every hand-drawn body with head-top parts from other parents in the colours a real pet gets, all four frames, and checks what a player would see:
 * the body is all there, the part shows, the eyes are not covered, the blink frame is the same pet. Also: the Hybrids page plans, the pink squiggles on
 * older Mythic hybrids, worn hats as wide as the head. Run: node tools/hybrid-headroom-test.js */
const M = require('./parts-matrix.js'), { V, R, c, art } = M;
let bad = 0, n = 0; const ok = (v, msg) => { n++; if (!v) { bad++; console.log('FAIL ' + msg); } };
const BODIES = ['djpepe', 'homer', 'rabbit', 'groyper', 'funtrump', 'santa', 'snowman', 'softreindeer', 'minerat', 'yeti', 'sasquatch', 'greypepe', 'chupacabra', 'starman', 'longbranch', 'alleye', 'viking', 'aspie'];
const TOPS = [['rabbit', 'ears'], ['bobo', 'ears'], ['viking', 'horns'], ['wizard', 'hat'], ['santa', 'hat'], ['softreindeer', 'antlers']];
const KEY = { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }, mark = j => { const x = j & 31, y = j >> 5; return x > 26 && y < 5; };
const px = d => { let k = 0; for (let j = 0; j < 928; j++) if (!mark(j) && !(d[j * 4] === 255 && d[j * 4 + 1] === 0 && d[j * 4 + 2] === 255)) k++; return k; };
const mk = (b, sp, parts) => { const a = Object.assign(art(b, sp, parts), KEY); a.hybrid.color = sp; a.hybrid.eyes = 'classic'; return a; };
for (const b of BODIES) for (const [sp, part] of TOPS) { if (sp === b) continue; for (const st of [1, 3, 5]) {
  const id = b + ' + ' + sp + ':' + part + ' @' + st, a = mk(b, sp, [{ sp, part }]), bare = mk(b, sp, []); bare.hybrid.roots = [b];
  const F = R.framesWith(a, st, [], []), B = R.framesWith(bare, st, [], []), p0 = px(F[0].data), b0 = px(B[0].data);
  ok(p0 > b0 * 0.72, id + ': the body is missing (' + p0 + ' of ' + b0 + ' pixels)');
  let diff = 0; for (let j = 0; j < 14 * 32; j++) if (F[0].data[j * 4] !== B[0].data[j * 4] || F[0].data[j * 4 + 1] !== B[0].data[j * 4 + 1]) diff++; let all = 0; for (let j = 0; j < 928; j++) if (F[0].data[j * 4] !== B[0].data[j * 4]) all++;
  ok(Math.max(diff, all) >= 8, id + ': the part does not show');
  /* the body colours of the open-eyed frame are the body colours of the blink frame */
  let blink = 0; for (let j = 0; j < 928; j++) if (Math.abs(F[0].data[j * 4] - F[2].data[j * 4]) + Math.abs(F[0].data[j * 4 + 1] - F[2].data[j * 4 + 1]) > 40) blink++;
  let was = 0; for (let j = 0; j < 928; j++) if (Math.abs(B[0].data[j * 4] - B[2].data[j * 4]) + Math.abs(B[0].data[j * 4 + 1] - B[2].data[j * 4 + 1]) > 40) was++;
  ok(blink <= was + 50, id + ': the blink frame is another picture (' + blink + ' pixels, ' + was + ' without the part)');
  /* the eyes: whatever the blink closes on the bare pet still blinks with the part on */
  if (was >= 4) ok(blink >= Math.min(3, was * 0.4), id + ': the eyes are covered'); } }
/* a Viking body keeps his horned helmet under another pet's ears (Loozali #393324: bonus Bobo ears took it off); another hat still takes its place */
[2, 3, 4, 5].forEach(st => { const fr = parts => R.framesWith(mk('viking', 'greypepe', parts), st, [], [])[0].data, B = fr([]), steel = d => { let k = 0; for (let j = 0; j < 480; j++) if (!mark(j) && d[j * 4] === B[j * 4] && d[j * 4 + 1] === B[j * 4 + 1] && d[j * 4 + 2] === B[j * 4 + 2] && !(d[j * 4] === 255 && d[j * 4 + 1] === 0)) k++; return k; }, all = steel(B);
  [['bobo', 'ears'], ['rabbit', 'ears'], ['doge', 'ears']].forEach(([sp, part]) => { const d = fr([{ sp, part }]); ok(steel(d) > all * 0.5, 'viking + ' + sp + ' ears @' + st + ': the horned helmet is gone (' + steel(d) + ' of ' + all + ')'); ok(steel(d) < all || px(d) > px(B), 'viking + ' + sp + ' ears @' + st + ': the ears do not show'); }); });
/* the White Rabbit's ears keep their old shape on drawn bodies (Jake Dec 25 2026: "the bunny ear shape is better on the old versions"): one bent, one wide with three pink pixels across; and a Mythic's gold rim goes round both sides */
['djpepe', 'greypepe', 'chupacabra', 'viking'].forEach(b => [3, 5].forEach(st => { const d = R.framesWith(mk(b, 'dodo', [{ sp: 'rabbit', part: 'ears' }]), st, [], [])[0].data, pink = j => d[j * 4] === 255 && d[j * 4 + 1] === 158 && d[j * 4 + 2] === 196; let rows = 0; for (let y = 0; y < 16; y++) for (let x = 0; x < 29; x++) { const j = y * 32 + x; if (pink(j) && pink(j + 1) && pink(j + 2)) { rows++; break; } } ok(rows >= 3, b + ' @' + st + ': the wide pink ear is broken (' + rows + ' rows)'); }));
{ const d = R.framesWith(mk('djpepe', 'rabbit', [{ sp: 'rabbit', part: 'ears' }]), 5, [], [])[0].data; let l = 0, r = 0; for (let y = 8; y < 24; y++) for (let x = 0; x < 32; x++) { const j = (y * 32 + x) * 4; if (d[j] === 255 && d[j + 1] === 201 && d[j + 2] === 60) x < 16 ? l++ : r++; } ok(l > 10 && r > 10, 'djpepe Mythic: the gold rim is on both sides (' + l + ' / ' + r + ')'); }
/* Hybrids page: the plans are what a pet bred today gets, and a real pet's own plan wins */
const e = V.castHybrids({ pets: [{ species: V.hybridKey('yeti', 'viking') }] })[0];
e.builds.forEach(p => { ok(p.fix && Array.isArray(p.parts), 'Hybrids page: ' + e.name + ' ' + p.shape + ' has a current plan'); const a = Object.assign(art(p.shape, p.color, []), KEY); a.hybrid = p; ok(px(R.framesWith(a, 3, [], [])[0].data) > 300, 'Hybrids page: ' + e.name + ' ' + p.shape + ' has a body'); });
const real = { shape: 'yeti', color: 'viking', fix: 1, feature: 'head', eyes: 'classic', key: 'k', roots: ['yeti', 'viking'], parts: [{ sp: 'viking', part: 'beard' }] };
const e2 = V.castHybrids({ pets: [{ species: V.hybridKey('yeti', 'viking'), art: { hybrid: real } }] })[0]; ok(e2.builds.some(p => p.shape === 'yeti' && p.parts.length === 1 && p.parts[0].part === 'beard'), 'Hybrids page shows the real pet of a mix');
/* older Mythic hybrids (plans without parts): no pixel of the other parent's glow */
[['pepe', 'bobo'], ['wojak', 'doge'], ['peepo', 'kevin'], ['mumu', 'dodo']].forEach(([b, sp]) => ['head', 'side'].forEach(f => { const a = art(b, sp, []); delete a.hybrid.parts; delete a.hybrid.fix; a.hybrid.color = sp; a.hybrid.feature = f; Object.assign(a, { background: 'solid', bgColor: '#101820', pattern: 'none' });
  const d = V.hybridRender(a, { stage: 5, frame: 0 }).data; let k = 0; for (let j = 0; j < 1024; j++) if (d[j * 4] === 255 && d[j * 4 + 1] === 116 && d[j * 4 + 2] === 149) k++; ok(!k, b + ' x ' + sp + ' ' + f + ': ' + k + ' pink glow pixels'); }));
/* a worn hat is as wide as the head, not the raised arms */
['yeti', 'starman', 'snowman'].forEach(sp => [3, 5].forEach(st => { const A = c.KekmasSprites[sp].anchors(st, 0); ok(A.fx1 - A.fx0 + 1 <= 18, sp + ' @' + st + ': head box ' + (A.fx1 - A.fx0 + 1) + ' wide'); }));
console.log((bad ? 'FAIL ' : 'ok ') + (n - bad) + '/' + n + ' hybrid headroom checks'); process.exit(bad ? 1 : 0);
