#!/usr/bin/env node
/* Shiny Legendary look (Dec 3 2026, display only; the rules set art.shiny 1 in 200 Legendaries, tools/looks-bundle-test.js).
 *  V2Render.shinyFx: a warm foil tint, a rim light on the top / left edge, a sheen sweeping across, a soft gold glow ring and star twinkles that blink in turn OUTSIDE the silhouette, never over the pet's
 *  inside, its outline or its pupils. V2Render.rareInfo / rareChip: a Shiny with no weird look is a special find ("✨ Shiny"), a weird look wins.
 *  node tools/shiny-look-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load } = require('./lib/fork-replay');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const c = load(); c.setInterval = () => 0; c.clearInterval = () => { }; c.requestAnimationFrame = () => 0; c.document.readyState = 'loading'; c.ImageData = c.ImageData || function (d, w, h) { this.data = d; this.width = w; this.height = h; };
for (const js of ['js/species-registry.js', 'js/v2-render.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', js), 'utf8'), c); /* the registry first, like every page */
const R = c.V2Render;
ok(typeof R.shinyFx === 'function', 'V2Render.shinyFx is there');
/* a 32x32 pet: black outline box 10..21, red inside, a black pupil at (14,14); background green; key render on magenta */
const frame = bg => { const d = new Uint8ClampedArray(4096); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const i = (y * 32 + x) * 4, inP = x >= 10 && x <= 21 && y >= 10 && y <= 21, edge = inP && (x === 10 || x === 21 || y === 10 || y === 21);
  const col = !inP ? bg : edge || (x === 14 && y === 14) ? [0, 0, 0] : [200, 40, 40]; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; } return { data: d }; };
const fr = Array.from({ length: 6 }, () => frame([30, 120, 40])), kf = Array.from({ length: 6 }, () => frame([255, 0, 254]));
const out = R.shinyFx(fr, { id: 7, art: { shiny: 1 } }, () => kf);
const px = (f, x, y) => Array.from(f.data.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 3)).join(',');
ok(out.length === 6 && out.every(f => f.data.length === 4096), 'six frames back, same size');
const keepsHue = (f, x, y) => { const [r, g, b] = px(f, x, y).split(',').map(Number); return r > g + 60 && r > b + 60; };
ok(out.filter(f => keepsHue(f, 15, 15) && keepsHue(f, 20, 20)).length >= 4 && out.every(f => px(f, 15, 15) !== '200,40,40'), 'the pet gets a gold foil tint but keeps its own colours (outside the moving sheen)');
ok(out.every(f => px(f, 10, 10) === '0,0,0' && px(f, 14, 14) === '0,0,0'), 'outline and pupil keep their black');
const outsideChanged = out.map(f => { let n = 0; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const inP = x >= 10 && x <= 21 && y >= 10 && y <= 21; if (!inP && px(f, x, y) !== '30,120,40') n++; } return n; });
ok(outsideChanged.some(n => n > 0) && outsideChanged.some((n, i) => n !== outsideChanged[(i + 1) % 6] || n === 0), 'gold twinkles outside the pet, blinking across frames (' + outsideChanged.join(' ') + ' pixels)');
ok(fr.every(f => px(f, 15, 15) === '200,40,40') && out[0] !== fr[0], 'the input frames are not changed in place');
const shiny = { id: 9, art: { shiny: 1 } }, weird = { id: 10, art: { shiny: 1, rareHatch: { version: 1, kind: 'ghost' } } };
const i1 = R.rareInfo(shiny), i2 = R.rareInfo(weird);
ok(i1 && i1.shiny && i1.banner === 'SHINY!' && !i1.weird && !i1.legend, 'rareInfo: a Shiny is a special find (SHINY!)');
ok(i2 && i2.weird && !i2.shiny, 'rareInfo: a weird look wins over Shiny');
ok(/rare-shiny/.test(R.rareChip({}, shiny)) && /1 in 200/.test(R.rareChip({}, shiny)), 'chip: ✨ Shiny with its odds');
ok(R.rareInfo({ id: 11, art: {} }) === null, 'a plain pet is not a find');
const mut = R.rareInfo({ id: 12, art: { rareHatch: { version: 1, kind: 'tiny', origin: 'mutation' } } });
ok(mut && mut.mutation && /1 in 25 breeds/.test(R.rareChip({}, { id: 12, art: { rareHatch: { version: 1, kind: 'tiny', origin: 'mutation' } } })), 'a breed mutant\'s chip says 1 in 25 breeds');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
