/* build-front-cast (Dec 6 2026, cheap-phone audit "light front page"): the front page's hatch conveyor shows the cast until the
 * newest real hatches arrive. It used to draw them with js/pet-core.js, which only arrives with the whole game engine (~4 MB, ~23 s
 * on a cheap phone with slow 4G), so the conveyor sat empty that long. This draws the same pictures once, here, into one small
 * picture sheet (4 frames across, one row per cast pet) that the page shows at first paint.
 *   node tools/build-front-cast.js          write the sheet into js/v2-front-hero.js
 *   node tools/build-front-cast.js --check  exit 1 if the file is missing or out of date (tools/front-light-test.js runs this) */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
/* keep in step with CAST in js/v2-front-hero.js */
const CAST = ['pepe', 'doge', 'wojak', 'peepo', 'chud', 'nakamoto', 'bobo', 'lenny'], TIERS = ['common', 'uncommon', 'rare', 'legendary'], FR = 4, S = 32;
function crcTable() { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CT = crcTable(); function crc(b) { let c = 0xffffffff; for (const x of b) c = CT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }
function png(w, h, rgba) { const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; ih[10] = ih[11] = ih[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]); }
function build() { const P = require('../js/pet-core.js'), W = FR * S, H = CAST.length * S, px = Buffer.alloc(W * H * 4);
  CAST.forEach((id, row) => { const pet = P.characterPet(id, { tier: TIERS[row % 4] });
    for (let f = 0; f < FR; f++) { const im = P.render(pet, { stage: 3, frame: f });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = (y * im.width + x) * 4, d = ((row * S + y) * W + f * S + x) * 4; for (let k = 0; k < 4; k++) px[d + k] = im.data[s + k] || 0; } } });
  return png(W, H, px); }
/* the sheet rides INSIDE js/v2-front-hero.js as a data: URL (~4.5 KB). A separate picture file waited behind ~100 engine scripts on
 * a slow phone (images download last), so the conveyor still sat empty for 15+ s. */
const HERO = path.join(ROOT, 'js/v2-front-hero.js'), LINE = /SHEET = '[^']*'/;
const line = b => "SHEET = 'data:image/png;base64," + b.toString('base64') + "'";
if (require.main === module) {
  const b = build(), hero = fs.readFileSync(HERO, 'utf8');
  if (process.argv.includes('--check')) { const ok = (LINE.exec(hero) || [])[0] === line(b);
    console.log(ok ? 'front cast sheet is up to date' : 'the cast sheet in js/v2-front-hero.js is out of date: run node tools/build-front-cast.js'); process.exit(ok ? 0 : 1); }
  fs.writeFileSync(HERO, hero.replace(LINE, () => line(b)));
  console.log('wrote the cast sheet (' + b.length + ' bytes) into js/v2-front-hero.js (re-token the script in index.html)');
}
module.exports = { build, CAST, TIERS };
