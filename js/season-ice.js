/* SEASON 1 ICE LOOK (Jake Nov 30 2026: the Season 1 trait is "the Ice pet"). Display only: no rule, stat or replay change.
 * A pet with the Season 1 trait (p.season === 1: hatched from a Frozen Egg, or bred from one 1 time in 7) is drawn encased in ice: it keeps its own
 * colours under a pale ice tint, its outlines turn deep ice blue, frost caps its top edges, glint streaks sweep across, a little row of ice crystals on
 * its head and a few snowflakes drifting past. The season's own finds (Santa, Snowman, Softwar Reindeer, Mine Rat: p.kekmasFind) keep their own colours.
 * Wraps V2Render.petFrames after the Mythic signatures, so a Mythic's signature still plays around the frozen pet. Switch: ?ice=off for that page view. */
(function (root) {
  'use strict';
  var N = 32, PALE = [196, 236, 255], TINT = 0.26, OUT = [24, 66, 120], FROST = [236, 250, 255], SHELL = [150, 210, 245];
  var CR = ['..C...C...C..', '.CcC.CcC.CcC.', '..c..cCc..c..'], CRC = { C: [214, 240, 255], c: [120, 190, 240] };
  function iced(p) { return !!(p && p.season === 1 && !p.kekmasFind && !p.dead && !p.released && !(p.art && p.art.noIce)); }
  function hsh(a, b) { var h = (a * 374761393 + b * 668265263) >>> 0; h = (h ^ (h >>> 13)) * 1274126177 >>> 0; return (h ^ (h >>> 16)) >>> 0; }
  /* pet mask: pixels that match on two keyed renders (#ff00fe / #00ff01 backdrops) */
  function mask(A, B) { var m = new Uint8Array(N * N); for (var p = 0; p < N * N; p++) { var i = p * 4; if (A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2]) m[p] = 1; } return m; }
  /* freeze(o, m, f, egg): recolour the pet pixels of one 32x32 RGBA frame in place */
  /* freeze(o, m, f, egg): encase the pet pixels of one 32x32 RGBA frame in ice, in place. Jake Dec 1 2026: "icier but retain their original
   * color, but looks like ice": each pixel keeps its own hue, tinted toward pale ice and lifted (translucent ice over the pet), outlines turn
   * deep ice blue, the top edge of every column gets a frost cap, and diagonal glint streaks sweep across. */
  function freeze(o, m, f, egg) { var top = N, cx = 0, cn = 0, p, x, y, src = new Uint8ClampedArray(o);
    function on(x2, y2) { return x2 >= 0 && y2 >= 0 && x2 < N && y2 < N && m[y2 * N + x2]; }
    for (p = 0; p < N * N; p++) { if (!m[p]) continue; var i = p * 4, l = (0.3 * src[i] + 0.59 * src[i + 1] + 0.11 * src[i + 2]) / 255, c;
      x = p & 31; y = p >> 5;
      if (l < 0.12) c = OUT; /* outlines and the darkest lines: deep ice blue */
      else { var t = TINT * Math.min(1, 0.35 + l); /* dark colours take less tint so they keep their colour */ c = [0, 1, 2].map(function (k) { var v = src[i + k] * (1 - t) + PALE[k] * t; return Math.min(255, Math.round(v * 0.96 + 10)); }); }
      if (!on(x, y - 1) && l >= 0.12) c = FROST; /* frost cap on top edges */
      var g = (x + y - f * 2 + 64) % 13; if (l >= 0.12 && (g === 0 || (g === 1 && (x + f) % 2 === 0))) c = [255, 255, 255]; /* glint streaks sweep across */
      else if (l >= 0.12 && g === 2) c = c.map(function (v, k) { return Math.round(v * 0.55 + PALE[k] * 0.45); });
      o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2];
      if (y < top) { top = y; cx = 0; cn = 0; } if (y === top) { cx += x; cn++; } }
    for (p = 0; p < N * N; p++) { if (m[p]) continue; x = p & 31; y = p >> 5; if (!(on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) continue; /* a thin ice shell around the pet */
      var q0 = p * 4; for (var k0 = 0; k0 < 3; k0++) o[q0 + k0] = Math.round(src[q0 + k0] * 0.45 + SHELL[k0] * 0.55); }
    if (!egg && cn) { var x0 = Math.round(cx / cn) - 6, y0 = Math.max(0, top - 2);
      for (var r = 0; r < CR.length; r++) for (var k = 0; k < CR[r].length; k++) { var ch = CR[r][k]; if (ch === '.') continue; x = x0 + k; y = y0 + r; if (x < 0 || y < 0 || x >= N || y >= N) continue;
        if (r === CR.length - 1 && m[y * N + x]) continue; var q = (y * N + x) * 4, cc = CRC[ch]; o[q] = cc[0]; o[q + 1] = cc[1]; o[q + 2] = cc[2]; } }
    for (var s = 0; s < 5; s++) { x = 1 + hsh(s, 51) % 30; y = (hsh(s, 52) % 32 + f) % 32; p = y * N + x; if (m[p]) continue; var q2 = p * 4; o[q2] = 236; o[q2 + 1] = 248; o[q2 + 2] = 255; } }
  /* ===== SEASONS 2-4 TRAIT LOOKS (Jake Dec 6 2026 "Start the art for Seasons 2-4"). Same idea as the Ice: display only, the pet keeps its own colours.
   *   2 Rug Season    RUGGED: woven into a rug (a diamond weave over its own colours, deep maroon outlines, gold knots) standing on a little fringed rug
   *                   that keeps getting pulled out from under it (the rug slides 1 px a frame and snaps back).
   *   3 Laser Eyes    LASER EYES: its own eyes glow red and fire beams out of the head at eye height (the Dynast kekamozard beam on the real eyes),
   *                   dark lines go deep crimson. An egg gets two red eyes glowing through a crack.
   *   4 Spam Season   CANNED: luncheon-meat pink over its own colours with fat specks, a jelly shine on top and a can's pull-tab ring on its head.
   *                   An egg is tin-plated with a pull tab on top. */
  function hx(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) { return [0, 1, 2].map(function (k) { return Math.round(a[k] * (1 - t) + b[k] * t); }); }
  function lumOf(o, i) { return (0.3 * o[i] + 0.59 * o[i + 1] + 0.11 * o[i + 2]) / 255; }
  function setPx(o, x, y, c) { if (x < 0 || y < 0 || x >= N || y >= N || (x >= 26 && y < 5)) return; var q = (y * N + x) * 4; o[q] = c[0]; o[q + 1] = c[1]; o[q + 2] = c[2]; }
  function box(m) { var b = { l: N, r: -1, t: N, b: -1 }; for (var p = 0; p < N * N; p++) if (m[p]) { var x = p & 31, y = p >> 5; if (x < b.l) b.l = x; if (x > b.r) b.r = x; if (y < b.t) b.t = y; if (y > b.b) b.b = y; } return b; }
  var RUG = { out: hx('#4a0f1c'), knot: hx('#f2c14e'), red: hx('#b3202e'), dred: hx('#6e1220'), gold: hx('#e8b23a'), blue: hx('#1f4e8c'), fringe: hx('#f3e6c8'), fr2: hx('#cbb88f') };
  function rug(o, m, f, egg) { var src = new Uint8ClampedArray(o), p, x, y, B = box(m); if (B.r < 0) return;
    for (p = 0; p < N * N; p++) { if (!m[p]) continue; var i = p * 4, l = lumOf(src, i), c = [src[i], src[i + 1], src[i + 2]]; x = p & 31; y = p >> 5;
      if (l < 0.12) c = RUG.out; /* outlines: deep rug maroon */
      else { var a = (x + y) % 6, b = ((x - y) % 6 + 6) % 6; /* a diamond weave: the lattice lines take a darker thread of the pet's own colour, knots in gold */
        if (a === 0 && b === 0) c = mix(c, RUG.knot, 0.6); else if (a === 0 || b === 0) c = mix(c, [60, 14, 24], 0.2); else c = mix(c, [255, 236, 200], 0.1); }
      o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; }
    /* the rug under its feet: from one column left of the pet to one right, 2 rows (the ground rows), fringe at both ends; it slides with the frame */
    var gy = Math.min(N - 2, B.b + 1), shift = [0, 1, 2, -1][f % 4], x0 = B.l - 2 + shift, x1 = B.r + 2 + shift;
    if (egg) { x0 = B.l - 1; x1 = B.r + 1; }
    for (x = x0; x <= x1; x++) { var end = x === x0 || x === x1; for (y = gy; y <= gy + 1; y++) { if (m[y * N + x]) continue; var cc = end ? ((x + y) % 2 ? RUG.fringe : RUG.fr2) : y === gy ? ((x - x0) % 3 === 1 ? RUG.gold : RUG.red) : ((x - x0) % 2 ? RUG.blue : RUG.dred); setPx(o, x, y, cc); } }
    if (egg) for (x = B.l + 1; x <= B.r - 1; x += 2) if (!m[(B.b) * N + x - 0] || true) { /* a tassel fringe hangs off the egg's bottom edge */ } }
  var LZ = { R: [255, 42, 58], W: [255, 255, 255], Pk: [255, 179, 184], Y: [255, 242, 122], crim: [92, 8, 20] };
  function laser(o, m, f, egg, A) { var src = new Uint8ClampedArray(o), p, x, y, B = box(m); if (B.r < 0) return;
    for (p = 0; p < N * N; p++) { if (!m[p]) continue; var i = p * 4; if (lumOf(src, i) < 0.12) { o[i] = LZ.crim[0]; o[i + 1] = LZ.crim[1]; o[i + 2] = LZ.crim[2]; } } /* dark lines go deep crimson */
    var eyes = A && A.eyes && A.eyes.length ? A.eyes : null;
    if (egg || !eyes) { /* an egg (or a body with no eyes found): two red eyes glow through a crack across the egg's middle */
      var cy = Math.round(B.t + (B.b - B.t) * 0.42), cx = Math.round((B.l + B.r) / 2), crack = [[-4, 0], [-3, -1], [-2, 0], [-1, 1], [0, 0], [1, -1], [2, 0], [3, 1], [4, 0]];
      crack.forEach(function (q) { if (m[(cy + q[1]) * N + cx + q[0]]) setPx(o, cx + q[0], cy + q[1], [30, 6, 12]); });
      eyes = [{ l: cx - 2, r: cx - 2, cy: cy, px: [cy * N + cx - 2] }, { l: cx + 2, r: cx + 2, cy: cy, px: [cy * N + cx + 2] }]; }
    var k = [0, 1, 2, 2][f % 4]; /* 0 glow, 1 short beam, 2 full beam with sparks (two frames) */
    eyes.forEach(function (e, ei) { var y0 = e.cy; e.px.forEach(function (q) { var qx = q & 31, qy = q >> 5; if (Math.abs(qy - y0) <= 1) setPx(o, qx, qy, qy === y0 && k ? LZ.W : LZ.R); });
      if (!k) return; var dirs = eyes.length === 2 ? [ei === 0 ? -1 : 1] : A && A.face ? [A.face] : [-1, 1];
      dirs.forEach(function (dir) { var run = 0, len = k === 1 ? 5 : 40; for (x = dir < 0 ? e.l - 1 : e.r + 1; x >= 0 && x < N; x += dir) { if (m[y0 * N + x]) { if (run) break; continue; } run++; if (run > len) break;
          setPx(o, x, y0, k === 2 && run % 2 ? LZ.W : LZ.Pk); if (!m[(y0 - 1) * N + x]) setPx(o, x, y0 - 1, LZ.R); if (!m[(y0 + 1) * N + x]) setPx(o, x, y0 + 1, LZ.R); }
        if (k === 2 && f % 4 === 2) { var ex = dir < 0 ? 0 : 31; setPx(o, ex, y0 - 3, LZ.Y); setPx(o, ex - dir, y0 + 3, LZ.Y); } }); }); }
  var SP = { pink: hx('#e98a98'), dpink: hx('#b04a5e'), out: hx('#5a1428'), fat: hx('#fbe3d6'), shine: hx('#fff4f2'), tin: hx('#c3ccd6'), tin2: hx('#8a96a6'), tinD: hx('#56606e') };
  function spam(o, m, f, egg) { var src = new Uint8ClampedArray(o), p, x, y, B = box(m); if (B.r < 0) return;
    function on(x2, y2) { return x2 >= 0 && y2 >= 0 && x2 < N && y2 < N && m[y2 * N + x2]; }
    for (p = 0; p < N * N; p++) { if (!m[p]) continue; var i = p * 4, l = lumOf(src, i), c = [src[i], src[i + 1], src[i + 2]]; x = p & 31; y = p >> 5;
      if (l < 0.12) c = SP.out;
      else if (egg) { c = mix(c, SP.tin, 0.62); if ((y - B.t) % 5 === 4) c = SP.tin2; if (x === B.l + 2 || x === B.l + 3) c = mix(c, [255, 255, 255], 0.5); } /* tin-plated egg with can ridges and a shine */
      else { c = mix(c, l > 0.55 ? SP.pink : SP.dpink, 0.5); if (hsh(x * 7 + 3, y * 13 + 1) % 11 === 0) c = SP.fat; } /* luncheon pink over its own colours, fat specks */
      if (!on(x, y - 1) && l >= 0.12 && !egg) c = SP.shine; /* jelly shine on top edges */
      o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; }
    /* the pull-tab ring on its head (a little floating ring + tab), bobbing with the frame */
    var cx = Math.round((B.l + B.r) / 2), ty = B.t - 4 + (f % 4 === 1 ? -1 : 0), RING = ['.TTT..', 'T...T.', 'T...TT', '.TTTTt'], ox = cx - 3;
    if (ty < 0) ty = 0;
    RING.forEach(function (r, ry) { for (var rx = 0; rx < r.length; rx++) { var ch = r.charAt(rx); if (ch === '.') continue; var X = ox + rx, Y = ty + ry; if (on(X, Y)) continue; setPx(o, X, Y, ch === 'T' ? SP.tin : SP.tinD); } }); }
  var LOOKS = { 2: rug, 3: laser, 4: spam }, LOOK_NAME = { 1: 'ice', 2: 'rug', 3: 'laser', 4: 'spam' };
  function lookOf(p) { if (!p || !p.season || p.kekmasFind || p.seasonFind || p.dead || p.released || (p.art && p.art.noIce)) return 0; return LOOKS[p.season] || p.season === 1 ? p.season : 0; }
  var OFF = (function () { try { return /[?&]ice=off/.test(root.location.search || ''); } catch (e) { return false; } })();
  function hook() { var R = root.V2Render; if (!R || R._ice || OFF || !R.petFrames || !R.petFramesRaw) return; R._ice = true;
    var base = R.petFrames, raw = R.petFramesRaw, cache = typeof WeakMap !== 'undefined' ? new WeakMap() : new Map();
    R.petFrames = function (p, w, extra) { var fr = base(p, w, extra), lk = lookOf(p); if (!lk || !fr || !fr.length) return fr; var hit = cache.get(fr); if (hit) return hit;
      try { var kf = function (bg) { return raw(Object.assign({}, p, { mutation: null, shows: null, art: Object.assign({}, p.art, { background: 'solid', bgColor: bg, pattern: 'none' }) }), w, Object.assign({}, extra || {}, { noHunger: true })); };
        var A = kf('#ff00fe'), B = kf('#00ff01'), egg = p.stage === 0, L = root.V2Looks;
        var out = fr.map(function (src, i) { if (!src || !src.data || (src.width || N) !== N) return src; var a = A[i % A.length], b = B[i % B.length]; if (!a || !b) return src;
          var o = new Uint8ClampedArray(src.data.length); for (var q = 0; q < o.length; q++) o[q] = src.data[q]; var mk = mask(a.data, b.data); if (lk === 1) freeze(o, mk, i, egg); else if (lk === 3) laser(o, mk, i, egg, egg ? null : eyesAt(p, i)); else LOOKS[lk](o, mk, i, egg);
          var g = { width: N, height: N, data: Array.prototype.slice.call(o) }; if (L && L.carry) L.carry(src, g);
          Object.keys(src).forEach(function (key) { if (key !== 'data' && key !== 'width' && key !== 'height' && !(key in g)) g[key] = src[key]; }); return g; });
        cache.set(fr, out); return out; } catch (e) { return fr; } }; }
  function eyesAt(p, f) { var V = root.V2Rules; if (!V || !V._dynastAnchor || !p.art) return null; try { var st = Math.max(1, Math.min(5, p.stage | 0)), A = V._dynastAnchor(p.art, { stage: st, frame: f % 4 });
      if ((!A || !A.eyes || !A.eyes.length) && f % 4) A = V._dynastAnchor(p.art, { stage: st, frame: 0 }); return A && A.eyes && A.eyes.length ? A : null; } catch (e) { return null; } }
  root.SeasonIce = { iced: iced, freeze: freeze, mask: mask, hook: hook, lookOf: lookOf, rug: rug, laser: laser, spam: spam, LOOK_NAME: LOOK_NAME };
  if (root.V2Render && root.MythSig) hook(); else if (root.addEventListener) root.addEventListener('DOMContentLoaded', function () { setTimeout(hook, 0); });
})(typeof window !== 'undefined' ? window : this);
