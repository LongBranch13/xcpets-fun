#!/usr/bin/env node
/* palette-test (Dec 6 2026, art tools; Jake tapped "Build all"). The art/words/sound audit counted 2,546 different hex colours in
 * js/ and css/, with six look-alike yellows. data/palette.json now names the site's colours; this test is a ratchet:
 *   - a hex colour in a page script or stylesheet that is neither a palette colour nor already in the code
 *     (tools/fixtures/hex-ratchet.json) fails, and the message names the nearest palette colour;
 *   - pixel-art files (palette.json "art") keep their own palettes and are not counted;
 *   - every palette colour with a css name matches that CSS variable in css/style.css.
 *   node tools/palette-test.js           check
 *   node tools/palette-test.js --write   after removing colours: shrink the allowed list (it never grows by itself) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), FIX = 'tools/fixtures/hex-ratchet.json';
let n = 0, fails = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const P = JSON.parse(rd('data/palette.json')), pal = Object.values(P.colours).map(c => c.hex.toLowerCase());
const art = P.art.map(g => new RegExp('^' + g.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*') + '$'));
const files = ['js', 'css'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.(js|css)$/.test(f)).map(f => d + '/' + f)).filter(f => !art.some(r => r.test(f)));
const long = h => h.length === 4 ? '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h;
const used = new Map();
files.forEach(f => { for (const m of rd(f).matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g)) { const h = long(m[0].toLowerCase()); if (!used.has(h)) used.set(h, f); } });
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), near = h => { const a = rgb(h); let best = null, d = 1e9; for (const [k, c] of Object.entries(P.colours)) { const b = rgb(c.hex), e = a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0); if (e < d) { d = e; best = k + ' ' + c.hex; } } return best; };

if (process.argv.includes('--write')) {
  const old = fs.existsSync(path.join(ROOT, FIX)) ? new Set(JSON.parse(rd(FIX)).allowed) : null;
  const keep = [...used.keys()].filter(h => !pal.includes(h) && (!old || old.has(h))).sort();
  fs.writeFileSync(path.join(ROOT, FIX), JSON.stringify({ _about: 'Hex colours already in page code before the palette (Dec 6 2026). Only shrinks: node tools/palette-test.js --write. New code uses data/palette.json.', allowed: keep }, null, 0).replace(/","/g, '", "') + '\n');
  console.log('wrote ' + FIX + ' (' + keep.length + ' old colours' + (old ? ', was ' + old.size : '') + ')');
}
const allowed = new Set(JSON.parse(rd(FIX)).allowed);
const fresh = [...used].filter(([h]) => !pal.includes(h) && !allowed.has(h));
ok(!fresh.length, used.size + ' colours in ' + files.length + ' page scripts and stylesheets; no new colour outside the palette' +
  (fresh.length ? ':\n       ' + fresh.map(([h, f]) => h + ' in ' + f + ' -> use ' + near(h)).join('\n       ') : ''));
ok(allowed.size <= 1779, allowed.size + ' old colours still allowed (this number should only go down)');
const css = rd('css/style.css');
const wrong = Object.entries(P.colours).filter(([, c]) => c.css && !new RegExp(c.css + '\\s*:\\s*' + c.hex, 'i').test(css));
ok(!wrong.length, 'every palette colour with a css name matches css/style.css' + (wrong.length ? ' (' + wrong.map(w => w[0]).join(', ') + ')' : ''));
const dupes = pal.filter((h, i) => pal.indexOf(h) !== i);
ok(dupes.every(h => h === '#ffc93c'), 'the palette has no two names for one colour (gold = legendary on purpose)');
console.log(`palette: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
