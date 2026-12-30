#!/usr/bin/env node
/* PARTS MATRIX (Dec 3 2026, sprite-system audit; Jake: "Santa beard, Lord Kek, FUNTRUMP, Groyper, Snowman and others still don't fit.
 * Do we need to audit the way we make sprites?"). Dev tooling only, offline, display only: it reads the rules and the renderer, changes nothing.
 *
 * Draws EVERY hybrid body x EVERY tradeable part (the rules' HYBRID_PARTS + HYBRID_PARTS_FIX + Chud's beard part) through the real
 * V2Render.framesWith, then grades each cell with simple fit checks:
 *   shows   the part changed at least 6 pixels (a part that draws nothing is a miss)
 *   kept    the body kept 88%+ of its own pixels (a part that erases the body is a miss; 'top' parts may replace the head top)
 *   joined  95%+ of the new pixels touch the body (no floating pieces)
 *   placed  eyes parts overlap the body's real eye box; mouth / face parts sit under the eyes inside the face columns;
 *           top parts reach the top of the head. The body's real eyes come from its own sprite grid (E / P letters) for drawn
 *           sprites, and from PetCore's keyed render for the core species (the same keys the rules read).
 * Output: a contact sheet PNG (green = all checks pass, amber = one fails, red = two or more, grey = the rules never give this part to
 * this body) and a JSON with every cell's numbers.
 *   node tools/parts-matrix.js [--stage 3] [--out DIR] [--json]
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const STAGE = +arg('--stage', 3), OUT = path.resolve(arg('--out', path.join(ROOT, 'tmp-parts-matrix')));
const REG = require(path.join(ROOT, 'js/species-registry.js'));
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js',
  'js/species-registry.js'].concat(REG.scripts(), ['js/block-hashes.js', 'js/v2-bg.js', 'js/v2-looks.js', 'js/v2-render.js']);
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const el = () => ({ getContext: () => null, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } }), nop = function () { return { observe() {}, disconnect() {} }; };
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/', pathname: '/' }, navigator: { userAgent: 'node' },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')),
  Uint8ClampedArray, Uint8Array, Int32Array, Float32Array, Float64Array, ArrayBuffer, Map, WeakMap, Set, MutationObserver: nop, ResizeObserver: nop, IntersectionObserver: nop };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, addEventListener() {}, body: null, documentElement: { style: {} }, readyState: 'complete', head: { appendChild() {} } };
win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const c = vm.createContext(win);
for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG};', c); continue; }
  const p = path.join(ROOT, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), c, { filename: f }); }
const P = c.PetCore, V = c.V2Rules, R = c.V2Render;
const BLK = 978400, isK = (d, j) => d[j * 4] === 255 && d[j * 4 + 1] === 0 && d[j * 4 + 2] === 255, badge = j => (j >> 5) < 5 && (j & 31) >= 26, GROUND = 29;

/* bodies: every core species + every species with a drawn sprite the rules can use as a hybrid body */
const CORE = P.SPECIES.map(s => s.id);
const DRAWN = REG.LIST.filter(e => e.sprite && e.sprite.draw && e.id !== 'orangedragon').map(e => e.id);
const BODIES = CORE.concat(DRAWN).filter((v, i, A) => A.indexOf(v) === i);
/* parts: every donor's every part */
const DONORS = Object.keys(V.HYBRID_PARTS).concat(['santa', 'snowman', 'softreindeer', 'minerat', 'djpepe', 'homer', 'rabbit', 'groyper', 'aspie', 'yeti', 'sasquatch', 'greypepe', 'chupacabra', 'starman', 'longbranch', 'alleye']).filter((v, i, A) => A.indexOf(v) === i);
const PARTS = []; DONORS.forEach(sp => { const ids = (V.HYBRID_PARTS[sp] || []).map(d => d.id); ['hat', 'eyes', 'tophat', 'antlers', 'helmet', 'cap', 'shades', 'hair', 'ears', 'lips', 'grin', 'fur', 'spines'].forEach(id => { if (ids.indexOf(id) < 0 && V.partDef(sp, id)) ids.push(id); });
  if (sp === 'chud' && ids.indexOf('beard') < 0) ids.push('beard'); ids.forEach(id => { const d = V.partDef(sp, id); if (d) PARTS.push({ sp, part: id, kind: d.kind, label: d.label }); }); });

function art(body, donor, parts) { const a = P.generate({ blockHash: '00'.repeat(32), petId: 'parts-matrix', blockHeight: 972700 });
  Object.assign(a, { species: body, eyes: 'classic', shades: false, background: 'solid', bgColor: '#ff00ff', pattern: 'none' }); delete a.bgV2;
  ['band', 'armor', 'cape', 'weapon', 'crown', 'hat', 'eyewear', 'held', 'neck', 'face'].forEach(k => { if (k in a) a[k] = 'none'; });
  a.hybrid = { key: V.hybridKey(body, donor), a: body, b: donor, roots: [body, donor], name: 'x', shape: body, color: body, feature: 'head', eyes: 'classic', fix: 1, parts }; return a; }

/* the body's real face: eye box (and the head top row) from its own grid */
function realFace(body) { const e = REG.get(body), g = e && e.sprite && e.sprite.draw && c[e.sprite.g];
  const eye = [];
  if (g && g.draw) { const grid = g.draw(STAGE, 0, {}); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const k = grid[y] && grid[y][x]; if (k === 'E' || k === 'P') eye.push(y * 32 + x); } }
  else { try { const r = P.render(Object.assign(art(body, body, []), { hybrid: null }), { stage: STAGE, frame: 0, withKeys: true }); (r.keys || []).forEach((k, j) => { if ((k === 'eye' || k === 'pupil' || k === 'white') && (j >> 5) < GROUND) eye.push(j); }); } catch (err) { /* none */ } }
  if (!eye.length) return null; const b = { t: 32, b: -1, l: 32, r: -1 }; eye.forEach(j => { const x = j & 31, y = j >> 5; b.t = Math.min(b.t, y); b.b = Math.max(b.b, y); b.l = Math.min(b.l, x); b.r = Math.max(b.r, x); }); return b; }

function grade(body, q) { const elig = q.sp !== body && V.partsFor(body, q.sp, BLK, 1).some(d => d.id === q.part);
  let W, N; try { W = R.framesWith(art(body, q.sp, [{ sp: q.sp, part: q.part }]), STAGE, [], [])[0]; N = R.framesWith(art(body, q.sp, []), STAGE, [], [])[0]; } catch (err) { return { elig, err: String(err && err.message || err) }; }
  const w = W.data, n = N.data, sil = []; let tot = 0, lost = 0; const ch = [];
  for (let j = 0; j < GROUND * 32; j++) { if (badge(j)) continue; const inN = !isK(n, j); sil[j] = inN; if (inN) { tot++; if (isK(w, j)) lost++; }
    if (!isK(w, j) && (w[j * 4] !== n[j * 4] || w[j * 4 + 1] !== n[j * 4 + 1] || w[j * 4 + 2] !== n[j * 4 + 2])) ch.push(j); }
  const newOut = ch.filter(j => !sil[j]), on = {}; ch.forEach(j => { on[j] = 1; });
  /* joined: grow from body pixels through changed pixels */
  const seen = {}, st2 = []; ch.forEach(j => { if (sil[j] || [j - 1, j + 1, j - 32, j + 32].some(m => m >= 0 && m < 1024 && sil[m] && !isK(w, m))) { seen[j] = 1; st2.push(j); } });
  while (st2.length) { const j = st2.pop(); [j - 1, j + 1, j - 32, j + 32].forEach(m => { if (on[m] && !seen[m] && Math.abs((m & 31) - (j & 31)) <= 1) { seen[m] = 1; st2.push(m); } }); }
  const floating = ch.filter(j => !seen[j]).length;
  const F = realFace(body); let placed = null, why = '';
  if (ch.length && F) { const xs = ch.map(j => j & 31), ys = ch.map(j => j >> 5), cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length, top = Math.min.apply(null, ys);
    let bodyTop = 32; for (let j = 0; j < GROUND * 32; j++) if (sil[j]) { bodyTop = j >> 5; break; }
    if (q.kind === 'eyes') { const hit = ch.filter(j => (j >> 5) >= F.t - 1 && (j >> 5) <= F.b + 1 && (j & 31) >= F.l - 1 && (j & 31) <= F.r + 1).length; placed = hit / ch.length >= 0.5; why = Math.round(100 * hit / ch.length) + '% on the eyes'; }
    else if (q.kind === 'mouth' || q.kind === 'face') { placed = cy > F.b && cx >= F.l - 4 && cx <= F.r + 4; why = 'centre ' + cx.toFixed(0) + ',' + cy.toFixed(0) + ' vs eyes rows ' + F.t + '-' + F.b + ' cols ' + F.l + '-' + F.r; }
    else if (q.kind === 'top') { placed = top <= bodyTop + 2 && cy < F.b; why = 'top row ' + top + ' (head ' + bodyTop + ')'; }
    else { placed = true; why = 'not checked'; } }
  const r = { elig, painted: ch.length, out: newOut.length, keptPct: tot ? Math.round(100 * (1 - lost / tot)) : 100, floating, placed, why };
  r.checks = { shows: r.painted >= 6, kept: q.kind === 'top' || q.kind === 'arms' || q.kind === 'tail' ? r.keptPct >= 75 : r.keptPct >= 88, joined: !ch.length || floating / ch.length <= 0.05, placed: placed !== false };
  r.fails = Object.keys(r.checks).filter(k => !r.checks[k]); r.img = W; return r; }

/* --- run --- */
if (require.main !== module) { module.exports = { BODIES, PARTS, grade, V, R, P, c, art }; return; }
const cells = {}; let done = 0;
for (const b of BODIES) for (const q of PARTS) { if (q.sp === b) continue; cells[b + '|' + q.sp + ':' + q.part] = grade(b, q); done++; }
const bare = {}; BODIES.forEach(b => { try { bare[b] = R.framesWith(art(b, b === 'pepe' ? 'wojak' : 'pepe', []), STAGE, [], [])[0]; } catch (e) { bare[b] = null; } });

/* --- sheet --- */
const SC = 3, CW = 32 * SC + 6, LBL = 0, cols = PARTS.length + 1, rows = BODIES.length + 1, W0 = cols * CW, H0 = rows * CW;
const px = new Uint8Array(W0 * H0 * 3).fill(24);
function rect(x0, y0, w, h, rgb) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { if (x < 0 || y < 0 || x >= W0 || y >= H0) continue; const i = (y * W0 + x) * 3; px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2]; } }
function blit(img, x0, y0) { if (!img) return; for (let j = 0; j < 1024; j++) { const d = img.data, k = isK(d, j); const rgb = k ? [44, 44, 52] : [d[j * 4], d[j * 4 + 1], d[j * 4 + 2]]; rect(x0 + (j & 31) * SC, y0 + (j >> 5) * SC, SC, SC, rgb); } }
const GOOD = [40, 160, 80], AMB = [230, 160, 30], BAD = [220, 50, 50], OFF = [70, 70, 70];
/* header row: the donor's own sprite (part shown on its own body) */
PARTS.forEach((q, i) => { let img = null; try { img = R.framesWith(Object.assign(art(q.sp, 'pepe', []), { hybrid: null, species: q.sp }), STAGE, [], [])[0]; } catch (e) { /* none */ } rect((i + 1) * CW, 0, CW, CW, [30, 30, 60]); blit(img, (i + 1) * CW + 3, 3); });
BODIES.forEach((b, r) => { rect(0, (r + 1) * CW, CW, CW, [30, 30, 60]); blit(bare[b], 3, (r + 1) * CW + 3);
  PARTS.forEach((q, i) => { const cell = cells[b + '|' + q.sp + ':' + q.part], x = (i + 1) * CW, y = (r + 1) * CW; if (!cell) { rect(x, y, CW, CW, [16, 16, 16]); return; }
    const col = !cell.elig ? OFF : cell.err ? BAD : cell.fails.length === 0 ? GOOD : cell.fails.length === 1 ? AMB : BAD; rect(x, y, CW, CW, col); if (cell.img) blit(cell.img, x + 3, y + 3); }); });
function png(w, h, rgb) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const crc = (b) => { let c2 = ~0; for (let i = 0; i < b.length; i++) { c2 ^= b[i]; for (let k = 0; k < 8; k++) c2 = (c2 >>> 1) ^ (0xEDB88320 & -(c2 & 1)); } return ~c2 >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), cc = Buffer.alloc(4); cc.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cc]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'parts-matrix-s' + STAGE + '.png'), png(W0, H0, px));
const json = { stage: STAGE, bodies: BODIES, parts: PARTS.map(q => q.sp + ':' + q.part + ' (' + q.kind + ')'), cells: {} };
Object.keys(cells).forEach(k => { const x = Object.assign({}, cells[k]); delete x.img; json.cells[k] = x; });
fs.writeFileSync(path.join(OUT, 'parts-matrix-s' + STAGE + '.json'), JSON.stringify(json, null, 1));
/* summary */
const elig = Object.keys(cells).filter(k => cells[k].elig), bad = elig.filter(k => cells[k].err || cells[k].fails.length);
const byBody = {}; bad.forEach(k => { const b = k.split('|')[0]; (byBody[b] = byBody[b] || []).push(k.split('|')[1] + '[' + (cells[k].err ? 'error' : cells[k].fails.join('+')) + ']'); });
console.log('stage ' + STAGE + ': ' + BODIES.length + ' bodies x ' + PARTS.length + ' parts; ' + elig.length + ' pairs the rules can make; ' + bad.length + ' fail a fit check');
BODIES.forEach(b => { const n = elig.filter(k => k.split('|')[0] === b).length; console.log((b + '            ').slice(0, 13) + ' ' + ((byBody[b] || []).length + '/' + n + '      ').slice(0, 8) + (byBody[b] || []).join(' ')); });
console.log('sheet: ' + path.join(OUT, 'parts-matrix-s' + STAGE + '.png'));
