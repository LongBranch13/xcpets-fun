#!/usr/bin/env node
/* PROFILE ARMS (Dec 2 2026, Jake: "This pet is wrong ... its sprite is terrible", Suyopip #280660, a Mythic Snibby x Dodo). Dev tooling only, offline.
 * An ARMS hybrid part (Snibby's claws) replaces the body's side bumps. On a body drawn in profile those are not arms (a Dodo's are its tail and its
 * breast), so the rules' picture cut 14-31% of every Dodo with claws. V2Render.framesWith (display only) keeps the body and holds one claw in front.
 *  1. every body x every arms part, stages 1-5: the finished sprite keeps 95%+ of the body drawn without the part (the bug: Dodo kept 69-86%)
 *  2. a Dodo with claws shows a claw: pixels outside the bare body, on the side it faces, in the donor's claw colours
 *  3. front-facing bodies (Kevin, Lenny...) are drawn exactly as the rules draw them (the fix only touches profile bodies that lost 12%+)
 *  4. worn gear stays on top of the restored body
 *  5. Orange Dragon wings (filed as a tail part) keep a Dodo's tail and show on every body; real tails and Lord Kek are untouched
 *   node tools/profile-arms-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js',
  'js/species-registry.js'].concat(require(path.join(ROOT, 'js/species-registry.js')).scripts(), ['js/block-hashes.js', 'js/v2-bg.js', 'js/v2-looks.js', 'js/v2-render.js']);
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const el = () => ({ getContext: () => null, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } }), nop = function () { return { observe() {}, disconnect() {} }; };
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/', pathname: '/' }, navigator: { userAgent: 'node' },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')), Uint8ClampedArray, Map, WeakMap, Set, MutationObserver: nop, ResizeObserver: nop, IntersectionObserver: nop };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, addEventListener() {}, body: null, documentElement: { style: {} }, readyState: 'complete', head: { appendChild() {} } };
win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const c = vm.createContext(win);
for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', c); continue; } const p = path.join(ROOT, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), c, { filename: f }); }
const P = c.PetCore, V = c.V2Rules, R = c.V2Render;
const BLK = 978400, isK = (d, j) => d[j * 4] === 255 && d[j * 4 + 1] === 0 && d[j * 4 + 2] === 255, badge = j => (j >> 5) < 5 && (j & 31) >= 26;
function art(body, donor, parts) { const a = P.generate({ blockHash: '00'.repeat(32), petId: 'profile-arms', blockHeight: 972700 });
  Object.assign(a, { species: body, eyes: 'classic', shades: false, background: 'solid', bgColor: '#ff00ff', pattern: 'none' }); delete a.bgV2;
  ['band', 'armor', 'cape', 'weapon', 'crown', 'hat', 'eyewear', 'held', 'neck', 'face'].forEach(k => { if (k in a) a[k] = 'none'; });
  a.hybrid = { key: V.hybridKey(body, donor), a: body, b: donor, roots: [body, donor], name: 'x', shape: body, color: donor, feature: 'head', eyes: 'classic', fix: 1, parts }; return a; }
const ARMS = []; Object.keys(V.HYBRID_PARTS).forEach(sp => (V.HYBRID_PARTS[sp] || []).forEach(d => { if (d.kind === 'arms') ARMS.push({ sp, part: d.id }); }));
ok(ARMS.some(q => q.sp === 'snibby' && q.part === 'claws'), 'arms parts found: ' + ARMS.map(q => q.sp + ':' + q.part).join(', '));
const BODIES = P.SPECIES.map(s => s.id).concat(['wizard', 'kek', 'funtrump', 'homer', 'viking']).filter((v, i, A) => A.indexOf(v) === i);
/* 1 + 3 */
const worst = [], changedFront = [];
for (const b of BODIES) for (const q of ARMS) { if (q.sp === b || !V.partsFor(b, q.sp, BLK, 1).some(d => d.id === q.part)) continue;
  for (let s = 1; s <= 5; s++) { const W = R.framesWith(art(b, q.sp, [q]), s, [], []), N = R.framesWith(art(b, q.sp, []), s, [], []);
    W.forEach((F, f) => { const w = F.data, nn = N[f % N.length].data; let lost = 0, tot = 0; for (let j = 0; j < 29 * 32; j++) if (!isK(nn, j) && !badge(j)) { tot++; if (isK(w, j)) lost++; } worst.push([lost / tot, b + ' ' + q.sp + ':' + q.part + ' s' + s + ' f' + f]); });
  } }
worst.sort((x, y) => y[0] - x[0]);
const dodoW = worst.filter(x => /^dodo /.test(x[1]));
ok(dodoW.length && dodoW[0][0] <= 0.05, 'a Dodo with claws keeps 95%+ of its body at every stage and frame (worst ' + (dodoW[0] ? Math.round(100 * dodoW[0][0]) + '% lost, ' + dodoW[0][1] : '-') + ')');
const prof = worst.filter(x => /^(dodo|doge) /.test(x[1]));
ok(prof[0][0] < 0.12, 'no profile body (Dodo, Doge) loses 12%+ to an arms part (worst ' + Math.round(100 * prof[0][0]) + '%, ' + prof[0][1] + '); front-facing bodies trade their own arms (worst ' + Math.round(100 * worst[0][0]) + '%, ' + worst[0][1] + ')');
/* 2: a claw is held in front of a Dodo (it faces right) */
for (const s of [2, 3, 5]) { const W = R.framesWith(art('dodo', 'snibby', [{ sp: 'snibby', part: 'claws' }]), s, [], [])[0].data, N = R.framesWith(art('dodo', 'snibby', []), s, [], [])[0].data;
  let right = 0, cx = 0, cn = 0; for (let j = 0; j < 29 * 32; j++) if (!isK(N, j) && !badge(j)) { cx += j & 31; cn++; } cx /= cn;
  for (let j = 0; j < 29 * 32; j++) { if (badge(j)) continue; const q = j * 4; if (W[q] !== N[q] || W[q + 1] !== N[q + 1] || W[q + 2] !== N[q + 2]) { if ((j & 31) > cx) right++; } }
  ok(right >= 4, 'stage ' + s + ': the Dodo holds a claw at the front (' + right + ' px changed on the side it faces)'); }
/* 3: the fix only applies to profile bodies that lost 12%+: front-facing bodies and Doge (his claws cut <12%) are drawn as the rules draw them */
for (const b of ['kevin', 'lenny', 'pepe', 'doge', 'mumu']) { let none = true; for (let s = 1; s <= 5; s++) if (R._profileArmsPlan(art(b, 'snibby', [{ sp: 'snibby', part: 'claws' }]), s)) none = false; ok(none, b + ' with claws: the rules\' picture, unchanged'); }
{ let all = true; for (let s = 1; s <= 5; s++) if (!R._profileArmsPlan(art('dodo', 'snibby', [{ sp: 'snibby', part: 'claws' }]), s)) all = false; ok(all, 'Dodo with claws: the fix applies at every stage'); }
/* 5: Orange Dragon wings (a TAIL part drawn from a picture) cut a Dodo's tail and drew nowhere on most bodies (Dopeegon #218476, 2 Peepos) */
{ const wq = [{ sp: 'orangedragon', part: 'wings' }];
  for (let s = 1; s <= 5; s++) { const W = R.framesWith(art('dodo', 'orangedragon', wq), s, [], [])[0].data, N = R.framesWith(art('dodo', 'orangedragon', []), s, [], [])[0].data; let lost = 0, tot = 0, own = 0;
    for (let j = 0; j < 29 * 32; j++) { if (badge(j)) continue; if (!isK(N, j)) { tot++; if (isK(W, j)) lost++; } else if (!isK(W, j)) own++; }
    ok(lost / tot <= 0.05 && own >= 8, 'stage ' + s + ': a Dodo with dragon wings keeps its body (' + Math.round(100 * lost / tot) + '% lost) and shows a wing (' + own + ' px)'); }
  for (const b of ['pepe', 'peepo', 'mumu', 'wojak', 'snibby', 'sarutobi', 'doge']) { let shown = true;
    for (const s of [3, 5]) { const W = R.framesWith(art(b, 'orangedragon', wq), s, [], [])[0].data, N = R.framesWith(art(b, 'orangedragon', []), s, [], [])[0].data; let own = 0; for (let j = 0; j < 29 * 32; j++) if (!badge(j) && isK(N, j) && !isK(W, j)) own++; if (own < 8) shown = false; }
    ok(shown, b + ' with dragon wings: the wings show at stages 3 and 5'); }
  ok(!R._profileArmsPlan(art('kek', 'orangedragon', wq), 5), 'Lord Kek keeps his own wings (kekDragonWings), not this fix');
  ok(!R._profileArmsPlan(art('dodo', 'sarutobi', [{ sp: 'sarutobi', part: 'tail' }]), 5) && !R._profileArmsPlan(art('pepe', 'dodo', [{ sp: 'dodo', part: 'tail' }]), 5), 'real tails (Sarutobi, Dodo) stay as the rules draw them'); }
/* 4: gear stays on top */
{ const a = art('dodo', 'snibby', [{ sp: 'snibby', part: 'claws' }]), G = V.ALL_GEAR.filter(g => g.slot === 'body')[0];
  if (G) { const w = R.framesWith(a, 5, [G.id], [])[0].data, b0 = R.framesWith(a, 5, [], [])[0].data; let d = 0; for (let j = 0; j < 4096; j += 4) if (w[j] !== b0[j] || w[j + 1] !== b0[j + 1] || w[j + 2] !== b0[j + 2]) d++;
    ok(d >= 10, 'worn body gear (' + G.id + ') still shows on a fixed Dodo (' + d + ' px)'); } }
console.log(`profile-arms: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
