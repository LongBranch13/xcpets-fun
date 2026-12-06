/* Price weather (Dec 6 2026): run any test as if a live chain event were happening right where the tests burn.
 *
 * Why: tests read the live chain (api/boot.json) and burn at tip + 1. A real Fire Sale at 979,016-979,052 turned main red on
 * three tests in one morning (halving-keep, breed-ask, and one in the checks thread): each assumed normal prices. The same will
 * happen at the next halving. Jake's rule is to fix the root cause everywhere, so every test must pass in every price weather,
 * and this file lets CI prove it before the chain does.
 *
 * Use: `node tools/run-tests --weather sale` (or nosale, halving, sale+halving, saleend; each takes an optional @BLOCK, default
 * the feed tip + 1). run-tests passes XP_WEATHER and `--require` this file to every test process. Here we patch the text of
 * js/v2-rules.js as it is read from disk (fs.readFileSync), so every way a test loads the rules (tools/lib/load-rules.js,
 * fork-replay, its own vm) sees the same weather. Nothing in js/ or the real game changes.
 *
 *   sale     a Fire Sale starts at BLOCK (36 blocks, then the 6-block grace), real sales from BLOCK on are dropped
 *   saleend  a Fire Sale that ends 3 blocks after BLOCK (prices go back up while a test is still burning)
 *   nosale   no Fire Sale from BLOCK on
 *   halving  prices halve at BLOCK (one more halving on top of the chain's own)
 * Blocks before BLOCK are never touched, so the replay of the real chain is the same.
 * Test: node tools/price-weather-test.js (anchors match once; each weather moves the prices it should). */
'use strict';
const fs = require('fs'), path = require('path');

function parse(spec, root) {
  if (!spec) return null;
  const m = String(spec).trim().match(/^([a-z+]+)(?:@(\d+))?$/);
  if (!m) throw new Error('price-weather: bad XP_WEATHER ' + spec + ' (want e.g. sale, nosale@979030, sale+halving)');
  const kinds = m[1].split('+'), ok = ['sale', 'saleend', 'nosale', 'halving'];
  kinds.forEach(k => { if (ok.indexOf(k) < 0) throw new Error('price-weather: unknown weather ' + k + ' (' + ok.join(', ') + ')'); });
  let from = m[2] ? +m[2] : null;
  if (from == null) { /* the feed tip + 1: where the live-chain tests burn */
    const meta = path.join(root || path.resolve(__dirname, '..', '..'), 'api', 'meta.json');
    try { from = JSON.parse(fs.readFileSync(meta, 'utf8')).blockHeight + 1; } catch (e) { throw new Error('price-weather: no block given and api/meta.json unreadable (run node tools/feed-pull.js)'); }
  }
  return { sale: kinds.indexOf('sale') >= 0 ? 1 : kinds.indexOf('saleend') >= 0 ? 2 : 0, nosale: kinds.indexOf('nosale') >= 0, halv: kinds.indexOf('halving') >= 0, from };
}

function patch(text, wx) {
  if (!wx) return text;
  const swap = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error('price-weather: js/v2-rules.js anchor found ' + n + ' times (want 1): ' + from); return src.replace(from, () => to); };
  const W = 'var __WX = ' + JSON.stringify(wx) + '; ';
  /* the fake sale: arm 6 blocks before it starts like a real one (FIRE_WARN), 36 blocks long (FIRE_LEN); saleend starts it so it
   * ends 3 blocks after BLOCK. Real sales still decide everything before BLOCK. */
  const fake = 'function __wxSale() { var st = __WX.sale === 2 ? __WX.from + 3 - FIRE_LEN : __WX.from; return { arm: st - FIRE_WARN, start: st, end: st + FIRE_LEN, weather: true }; } ';
  let t = swap(text, 'function saleAt(w, b) {', W + fake + 'function saleAt(w, b) { if (b != null && b >= __WX.from && (__WX.sale || __WX.nosale)) { if (!fireOn(b) || !__WX.sale) return null; var __s = __wxSale(); return b >= __s.start && b < __s.end ? __s : null; }');
  t = swap(t, 'function graceSale(w, b) {', 'function graceSale(w, b) { if (b != null && b >= __WX.from && (__WX.sale || __WX.nosale)) { if (!fireGraceOn(b) || !fireOn(b) || !__WX.sale) return null; var __s = __wxSale(); return b >= __s.end && b < __s.end + FIRE_GRACE ? __s : null; }');
  t = swap(t, 'function halvingBlocks(w) {', 'function halvingBlocks(w) { var __o = __halvingBlocks0(w); if (__WX.halv && halving1Block(w) != null && (!__o.length || __o[__o.length - 1] < __WX.from)) __o = __o.concat([__WX.from]); return __o; } function __halvingBlocks0(w) {');
  return t;
}

/* A test that makes its own price event (halving-keep builds its own Cold Storage + halving) says so on one line of its own source:
 *   price-weather-skip: halving (why)
 * and that part of the weather is left out for its process. Every skip needs a reason; tools/price-weather-test.js lists them. */
function skips(file) { try { const m = fs.readFileSync(file, 'utf8').match(/price-weather-skip:\s*([a-z, +]+)\(/); return m ? m[1].split(/[ ,+]+/).filter(Boolean) : []; } catch (e) { return []; } }
const wx = (function () { const w = parse(process.env.XP_WEATHER); if (!w || !process.argv[1]) return w; const sk = skips(process.argv[1]);
  if (sk.indexOf('halving') >= 0) w.halv = false; if (sk.indexOf('sale') >= 0) { w.sale = 0; w.nosale = false; } return w.halv || w.sale || w.nosale ? w : null; })();
if (wx && !global.__xpWeather) {
  global.__xpWeather = wx;
  const orig = fs.readFileSync;
  fs.readFileSync = function (p, enc) {
    const out = orig.apply(this, arguments);
    if (typeof p === 'string' && /(^|[\\/])js[\\/]v2-rules\.js$/.test(p)) {
      const s = Buffer.isBuffer(out) ? out.toString('utf8') : String(out), t = patch(s, wx);
      return Buffer.isBuffer(out) ? Buffer.from(t, 'utf8') : t;
    }
    return out;
  };
  process.stderr.write('price-weather: ' + process.env.XP_WEATHER + ' from block ' + wx.from + '\n');
}

module.exports = { parse, patch, skips };
