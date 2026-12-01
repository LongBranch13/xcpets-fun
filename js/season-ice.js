/* SEASON 1 ICE LOOK (Jake Nov 30 2026: the Season 1 trait is "the Ice pet"). Display only: no rule, stat or replay change.
 * A pet with the Season 1 trait (p.season === 1: hatched from a Frozen Egg, or bred from one 1 time in 7) is drawn frozen: its own pixels are recoloured
 * onto an ice ramp by brightness (the darkest lines stay deep blue so the face still reads), with small diagonal glints, a little row of ice crystals on
 * its head and a few snowflakes drifting past. The season's own finds (Santa, Snowman, Softwar Reindeer, Mine Rat: p.kekmasFind) keep their own colours.
 * Wraps V2Render.petFrames after the Mythic signatures, so a Mythic's signature still plays around the frozen pet. Switch: ?ice=off for that page view. */
(function (root) {
  'use strict';
  var N = 32, ICE = [[14, 30, 70], [30, 70, 140], [56, 120, 196], [100, 170, 236], [160, 214, 252], [226, 246, 255]], DEEP = [8, 16, 44];
  var CR = ['..C...C...C..', '.CcC.CcC.CcC.', '..c..cCc..c..'], CRC = { C: [214, 240, 255], c: [120, 190, 240] };
  function iced(p) { return !!(p && p.season === 1 && !p.kekmasFind && !p.dead && !p.released && !(p.art && p.art.noIce)); }
  function hsh(a, b) { var h = (a * 374761393 + b * 668265263) >>> 0; h = (h ^ (h >>> 13)) * 1274126177 >>> 0; return (h ^ (h >>> 16)) >>> 0; }
  /* pet mask: pixels that match on two keyed renders (#ff00fe / #00ff01 backdrops) */
  function mask(A, B) { var m = new Uint8Array(N * N); for (var p = 0; p < N * N; p++) { var i = p * 4; if (A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2]) m[p] = 1; } return m; }
  /* freeze(o, m, f, egg): recolour the pet pixels of one 32x32 RGBA frame in place */
  function freeze(o, m, f, egg) { var top = N, cx = 0, cn = 0, p, x, y;
    for (p = 0; p < N * N; p++) { if (!m[p]) continue; var i = p * 4, l = (0.3 * o[i] + 0.59 * o[i + 1] + 0.11 * o[i + 2]) / 255, c;
      x = p & 31; y = p >> 5;
      if (l < 0.18) c = DEEP; else c = ICE[Math.max(0, Math.min(ICE.length - 1, Math.floor(Math.pow(l, 1.25) * (ICE.length - 0.01))))];
      if (l >= 0.35 && (x + y + (f >> 1)) % 9 === 0) c = [255, 255, 255];
      o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2];
      if (y < top) { top = y; cx = 0; cn = 0; } if (y === top) { cx += x; cn++; } }
    if (!egg && cn) { var x0 = Math.round(cx / cn) - 6, y0 = Math.max(0, top - 2);
      for (var r = 0; r < CR.length; r++) for (var k = 0; k < CR[r].length; k++) { var ch = CR[r][k]; if (ch === '.') continue; x = x0 + k; y = y0 + r; if (x < 0 || y < 0 || x >= N || y >= N) continue;
        if (r === CR.length - 1 && m[y * N + x]) continue; var q = (y * N + x) * 4, cc = CRC[ch]; o[q] = cc[0]; o[q + 1] = cc[1]; o[q + 2] = cc[2]; } }
    for (var s = 0; s < 5; s++) { x = 1 + hsh(s, 51) % 30; y = (hsh(s, 52) % 32 + f) % 32; p = y * N + x; if (m[p]) continue; var q2 = p * 4; o[q2] = 236; o[q2 + 1] = 248; o[q2 + 2] = 255; } }
  var OFF = (function () { try { return /[?&]ice=off/.test(root.location.search || ''); } catch (e) { return false; } })();
  function hook() { var R = root.V2Render; if (!R || R._ice || OFF || !R.petFrames || !R.petFramesRaw) return; R._ice = true;
    var base = R.petFrames, raw = R.petFramesRaw, cache = typeof WeakMap !== 'undefined' ? new WeakMap() : new Map();
    R.petFrames = function (p, w, extra) { var fr = base(p, w, extra); if (!iced(p) || !fr || !fr.length) return fr; var hit = cache.get(fr); if (hit) return hit;
      try { var kf = function (bg) { return raw(Object.assign({}, p, { mutation: null, shows: null, art: Object.assign({}, p.art, { background: 'solid', bgColor: bg, pattern: 'none' }) }), w, Object.assign({}, extra || {}, { noHunger: true })); };
        var A = kf('#ff00fe'), B = kf('#00ff01'), egg = p.stage === 0, L = root.V2Looks;
        var out = fr.map(function (src, i) { if (!src || !src.data || (src.width || N) !== N) return src; var a = A[i % A.length], b = B[i % B.length]; if (!a || !b) return src;
          var o = new Uint8ClampedArray(src.data.length); for (var q = 0; q < o.length; q++) o[q] = src.data[q]; freeze(o, mask(a.data, b.data), i, egg);
          var g = { width: N, height: N, data: Array.prototype.slice.call(o) }; if (L && L.carry) L.carry(src, g);
          Object.keys(src).forEach(function (key) { if (key !== 'data' && key !== 'width' && key !== 'height' && !(key in g)) g[key] = src[key]; }); return g; });
        cache.set(fr, out); return out; } catch (e) { return fr; } }; }
  root.SeasonIce = { iced: iced, freeze: freeze, mask: mask, hook: hook };
  if (root.V2Render && root.MythSig) hook(); else if (root.addEventListener) root.addEventListener('DOMContentLoaded', function () { setTimeout(hook, 0); });
})(typeof window !== 'undefined' ? window : this);
