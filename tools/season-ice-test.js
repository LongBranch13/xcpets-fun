#!/usr/bin/env node
/* SEASON 1 ICE LOOK (js/season-ice.js, display only). node tools/season-ice-test.js
 * Checks: which pets are iced (Season 1 trait, not the season's own finds, not dead); freeze() ices over only the pet's pixels and keeps their own colours,
 * turns the darkest lines ice blue, adds a thin ice shell, adds head crystals (not on an Egg) and leaves the backdrop alone apart from a few snowflakes; the V2Render hook wraps
 * petFrames for an iced pet only, keeps frame count and size, caches, and never throws (a broken render returns the plain frames). */
'use strict';
const path = require('path');
const PC = require(path.join(__dirname, '..', 'js', 'pet-core.js'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
global.window = global; global.location = { search: '' };
require(path.join(__dirname, '..', 'js', 'season-ice.js'));
const I = global.SeasonIce;
ok(I && typeof I.freeze === 'function' && typeof I.hook === 'function', 'SeasonIce loads');
ok(I.iced({ season: 1 }) && !I.iced({ season: 2 }) && !I.iced({}) && !I.iced({ season: 1, kekmasFind: 'santa' }) && !I.iced({ season: 1, dead: true }), 'iced: Season 1 trait only, not the finds, not the dead');

const hash = s => require('crypto').createHash('sha256').update(s).digest('hex');
const nb = (m, p) => { const x = p & 31, y = p >> 5; return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && x + dx < 32 && y + dy >= 0 && y + dy < 32 && m[(y + dy) * 32 + x + dx]); };
let changedBg = 0, sat = 0, kept = 0, same = 0, petPx = 0, crystals = 0, eggCrystals = 0;
for (let i = 0; i < 20; i++) {
  const art = PC.generate({ blockHash: hash('ice' + i), petId: 'p' + i, blockHeight: 979100 });
  for (const st of [0, 3]) {
    const plain = PC.render(art, { stage: st, frame: 0 }), A = PC.render(Object.assign({}, art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }), { stage: st, frame: 0 }),
      B = PC.render(Object.assign({}, art, { background: 'solid', bgColor: '#00ff01', pattern: 'none' }), { stage: st, frame: 0 });
    const m = I.mask(A.data, B.data), o = new Uint8ClampedArray(plain.data); I.freeze(o, m, 0, st === 0);
    let top = 32; for (let p = 0; p < 1024; p++) if (m[p]) top = Math.min(top, p >> 5);
    for (let p = 0; p < 1024; p++) { const k = [o[p * 4], o[p * 4 + 1], o[p * 4 + 2]].join(','), was = [plain.data[p * 4], plain.data[p * 4 + 1], plain.data[p * 4 + 2]].join(',');
      if (m[p]) { petPx++; if (k === was) same++; const s0 = [plain.data[p * 4], plain.data[p * 4 + 1], plain.data[p * 4 + 2]], s1 = [o[p * 4], o[p * 4 + 1], o[p * 4 + 2]], mx = Math.max.apply(null, s0), mn = Math.min.apply(null, s0);
        if (mx - mn > 70 && mx > 90) { sat++; const top0 = s0.indexOf(mx), top1 = s1.indexOf(Math.max.apply(null, s1)); if (top0 === top1) kept++; } }
      if (!m[p] && k !== was) { if ((p >> 5) >= top - 2 && (p >> 5) <= top && (k === '214,240,255' || k === '120,190,240')) { if (st === 0) eggCrystals++; else crystals++; } else if (k !== '236,248,255' && !nb(m, p)) changedBg++; } }
  }
}
ok(same < petPx * 0.05, 'the pet is iced over (' + same + ' of ' + petPx + ' pixels unchanged)');
ok(sat > 200 && kept / sat > 0.7, 'pets keep their own colours under the ice (' + kept + ' of ' + sat + ' coloured pixels keep their main colour)');
ok(changedBg === 0, 'the backdrop only gets the ice shell (next to the pet), snowflakes and crystals (' + changedBg + ' other changes)');
ok(crystals > 0 && eggCrystals === 0, 'ice crystals on the head, none on an Egg (' + crystals + ')');

/* the hook */
let rawCalls = 0;
const fake = (n, bg) => Array.from({ length: n }, () => ({ width: 32, height: 32, data: new Array(4096).fill(0).map((_, j) => j % 4 === 3 ? 255 : (bg && (j >> 2) < 512 ? bg : 200)) }));
global.V2Render = { petFrames: () => fake(4), petFramesRaw: (p) => { rawCalls++; return fake(4, p.art.bgColor === '#ff00fe' ? 7 : 9); } };
global.MythSig = {}; I.hook();
const R = global.V2Render, plainP = { id: 1, season: 0, art: {} }, iceP = { id: 2, season: 1, stage: 3, art: {} };
const a = R.petFrames(plainP), b = R.petFrames(iceP);
ok(a.length === 4 && a[0].data[0] === 200, 'a pet without the trait is untouched');
ok(b.length === 4 && b.every(f => f.width === 32 && f.data.length === 4096), 'an iced pet keeps 4 frames of 32x32');
ok(b[0].data[600 * 4] !== 200 && [200, 236].indexOf(b[0].data[100 * 4]) >= 0, 'only the pet half (same on both backdrops) is recoloured');
R.petFramesRaw = () => { throw new Error('boom'); }; const c = R.petFrames({ id: 3, season: 1, art: {} });
ok(c.length === 4 && c[0].data[0] === 200, 'a render error gives the plain frames back');
/* SEASONS 2-4 looks (Dec 6 2026): Rugged, Laser Eyes, Canned */
ok(I.lookOf({ season: 2 }) === 2 && I.lookOf({ season: 3 }) === 3 && I.lookOf({ season: 4 }) === 4 && I.lookOf({ season: 1 }) === 1 && !I.lookOf({ season: 5 }) && !I.lookOf({ season: 2, dead: true }) && !I.lookOf({ season: 3, seasonFind: 'x' }), 'lookOf: seasons 1-4, never the dead or a season find');
for (const [name, fn] of [['rug', (o, m, st) => I.rug(o, m, 1, st === 0)], ['laser', (o, m, st) => I.laser(o, m, 2, st === 0, null)], ['spam', (o, m, st) => I.spam(o, m, 1, st === 0)]]) {
  let changed = 0, px = 0, far = 0;
  for (let i = 0; i < 6; i++) { const art = PC.generate({ blockHash: hash('s' + name + i), petId: 'q' + i, blockHeight: 979100 });
    for (const st of [0, 3]) { const plain = PC.render(art, { stage: st, frame: 0 }), A = PC.render(Object.assign({}, art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }), { stage: st, frame: 0 }),
        B = PC.render(Object.assign({}, art, { background: 'solid', bgColor: '#00ff01', pattern: 'none' }), { stage: st, frame: 0 }), m = I.mask(A.data, B.data), o = new Uint8ClampedArray(plain.data);
      let threw = false; try { fn(o, m, st); } catch (e) { threw = true; } ok(!threw, name + ' never throws');
      for (let p = 0; p < 1024; p++) { const d = o[p * 4] !== plain.data[p * 4] || o[p * 4 + 1] !== plain.data[p * 4 + 1] || o[p * 4 + 2] !== plain.data[p * 4 + 2]; if (m[p]) { px++; if (d) changed++; } else if (d && (p & 31) >= 26 && (p >> 5) < 5) far++; } } }
  ok(changed > px * (name === 'laser' ? 0.02 : 0.4), name + ' look changes the pet (' + changed + ' of ' + px + ')');
  ok(far === 0, name + ' never paints the badge corner');
}
/* RUG PULL (Jake Dec 25 2026): 16 frames, the rug is yanked, the pet flips and lands on its back, then gets back up */
{ const art = PC.generate({ blockHash: hash('rugpull'), petId: 'r1', blockHeight: 979100 }), base = [], masks = [];
  for (let f = 0; f < 4; f++) { const pl = PC.render(art, { stage: 3, frame: f }), A = PC.render(Object.assign({}, art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }), { stage: 3, frame: f }),
      B = PC.render(Object.assign({}, art, { background: 'solid', bgColor: '#00ff01', pattern: 'none' }), { stage: 3, frame: f }); base.push(new Uint8ClampedArray(pl.data)); masks.push(I.mask(A.data, B.data)); }
  const seq = I.rugSeq(base, masks), same = (a, b) => a.every((v, i) => v === b[i]);
  ok(seq.length === 16 && seq.length === I.RUG_SEQ.length, 'rug pull: 16 frames (' + seq.length + ')');
  const on = I.RUG_SEQ.map(s => s[1]); ok(on.indexOf(180) > 0 && on.lastIndexOf(180) > on.indexOf(180) + 3 && on[on.length - 1] === 0 && on[0] === 0, 'the pet flips upside down, lies on its back a while, and ends standing');
  ok(!same(seq[9], seq[0]) && !same(seq[7], seq[0]), 'the flip and the landing are drawn (frames differ from standing)');
  let rugOff = 0; for (let x = 0; x < 32; x++) { const j = (30 * 32 + x) * 4; if (seq[10][j] === 0xb3 && seq[10][j + 1] === 0x20) rugOff++; } ok(rugOff === 0, 'the rug is gone while the pet lies on its back'); }
console.log('season-ice: ' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
