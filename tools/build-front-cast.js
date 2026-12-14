/* build-front-cast (Dec 6 2026, cheap-phone audit "light front page"): the front page's hatch conveyor shows the cast until the
 * newest real hatches arrive. It used to draw them with js/pet-core.js, which only arrives with the whole game engine (~4 MB, ~23 s
 * on a cheap phone with slow 4G), so the conveyor sat empty that long. This draws the same pictures once, here, into one small
 * picture sheet (4 frames across, one row per cast pet) that the page shows at first paint.
 *   node tools/build-front-cast.js          write the sheet into js/v2-front-hero.js
 *   node tools/build-front-cast.js --check  exit 1 if the file is missing or out of date (tools/front-light-test.js runs this) */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
/* EVERY PET (Dec 7 2026, Jake: "I want these 2 gifs from the front page to have versions of every current pet"): the sheet holds one row per
 * species in js/species-registry.js (egg pets, community pets, legends, 1 of 1s, contest and Kekmas pets), in registry order, and this tool
 * writes the matching CAST list into js/v2-front-hero.js too. A new pet added to the registry joins the conveyor on the next build; the
 * --check run (tools/front-light-test.js) fails until it is rebuilt. Egg pets are drawn by js/pet-core.js, the rest by their own sprite script
 * (the registry's sprite.g; ContestSprite draws the 1 of 1s whose script has no frames()). */
const REG = require('../js/species-registry.js'), CAST = REG.ids(), TIERS = ['common', 'uncommon', 'rare', 'legendary'], FR = 4, S = 32, STAGE = 3, BG = '#2b1d3f';
function crcTable() { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CT = crcTable(); function crc(b) { let c = 0xffffffff; for (const x of b) c = CT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }
function png(w, h, rgba) { const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; ih[10] = ih[11] = ih[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]); }
/* the sprite scripts are browser globals: run them in one small sandbox (window = the sandbox) */
function sandbox() { const vm = require('vm'), win = { console }; win.window = win.self = win; const ctx = vm.createContext(win);
  ['js/pet-core.js'].concat(REG.scripts()).forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  return ctx; }
function framesOf(ctx, id, row) { const s = REG.get(id), P = ctx.PetCore;
  if (!s.sprite) { const pet = P.characterPet(id, { tier: TIERS[row % 4] }); return [0, 1, 2, 3].map(f => P.render(pet, { stage: STAGE, frame: f })); }
  const G = ctx[s.sprite.g]; if (G && G.frames && s.sprite.g !== 'ContestSprite') return G.frames(STAGE, BG, {}, {});
  return ctx.ContestSprite.frames(id, STAGE, BG, {}); }
/* sheet(rows): one picture, 4 frames across, one row per listed pet (row = its place in CAST, so its tier stripe stays the same) */
function sheet(ctx, rows) { const W = FR * S, H = rows.length * S, px = Buffer.alloc(W * H * 4);
  rows.forEach((k, r) => { const id = CAST[k], fr = framesOf(ctx, id, k); if (!fr || fr.length < FR) throw new Error('front cast: no frames for ' + id);
    for (let f = 0; f < FR; f++) { const im = fr[f];
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = (y * im.width + x) * 4, d = ((r * S + y) * W + f * S + x) * 4; for (let k2 = 0; k2 < 4; k2++) px[d + k2] = im.data[s + k2] || 0; } } });
  return png(W, H, px); }
/* FIRST: the 8 pets drawn inside js/v2-front-hero.js itself (every 5th or so of the registry, so the first crates already mix egg pets,
 * community pets, 1 of 1s and Kekmas pets). They ride INSIDE the script as a data: URL (~6 KB): a separate picture file waited behind
 * ~100 engine scripts on a slow phone (images download last), so the conveyor sat empty for 15+ s. The whole cast (~19 KB, too big to
 * carry inline on a cheap phone) is img/front-cast.png; it only has to arrive before those 8 crates have gone by (~25 s), and joins then. */
const NFIRST = 8, FIRST = Array.from({ length: Math.min(NFIRST, CAST.length) }, (_, i) => Math.floor(i * CAST.length / Math.min(NFIRST, CAST.length)));
function build() { const ctx = sandbox(); return { first: sheet(ctx, FIRST), all: sheet(ctx, CAST.map((_, k) => k)) }; }
const HERO = path.join(ROOT, 'js/v2-front-hero.js'), ALL = path.join(ROOT, 'img/front-cast.png'), LINE = /CAST = \[[^\]]*\], FIRST = \[[^\]]*\], SHEET_ALL = '[^']*', SHEET = '[^']*'/;
/* the ?v= token stays the placeholder in git; pages.yml stamps it at publish (tools/vtok.js, Dec 7 2026) */
const list = a => JSON.stringify(a).replace(/"/g, "'").replace(/,/g, ', ');
const line = o => 'CAST = ' + list(CAST) + ', FIRST = ' + list(FIRST) + ", SHEET_ALL = 'img/front-cast.png?v=0000000000', SHEET = 'data:image/png;base64," + o.first.toString('base64') + "'";
if (require.main === module) {
  const o = build(), hero = fs.readFileSync(HERO, 'utf8');
  if (process.argv.includes('--check')) { let onDisk = null; try { onDisk = fs.readFileSync(ALL); } catch (e) { }
    const ok = (LINE.exec(hero) || [])[0] === line(o) && onDisk && onDisk.equals(o.all);
    console.log(ok ? 'front cast sheet is up to date' : 'the cast list or sheets (js/v2-front-hero.js, img/front-cast.png) are out of date (a new pet in js/species-registry.js?): run node tools/build-front-cast.js'); process.exit(ok ? 0 : 1); }
  if (!LINE.test(hero)) { console.log('build-front-cast: the CAST / FIRST / SHEET_ALL / SHEET line is missing from js/v2-front-hero.js'); process.exit(1); }
  fs.writeFileSync(HERO, hero.replace(LINE, () => line(o))); fs.writeFileSync(ALL, o.all);
  console.log('wrote the cast: ' + CAST.length + ' pets, ' + FIRST.length + ' inline (' + o.first.length + ' bytes) + img/front-cast.png (' + o.all.length + ' bytes) (re-token the script in index.html)');
}
module.exports = { build, CAST, FIRST, TIERS };
