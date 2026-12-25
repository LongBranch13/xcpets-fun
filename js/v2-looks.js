/* looks-draw REAL (2026-10-24, owner 7:05 PM CT: "we had real looking stuff planned for this"). DISPLAY ONLY: no rule change, no gate, replay SAME.
 * The pet sprite stays 32x32 pixel art; the 13 cosmetic looks are rendered as realistic high-res effects (device resolution, not 32x32)
 * on an overlay canvas laid over the sprite canvas: holo foils = iridescent foil + specular sweep + sparkle glints (shine follows the pointer /
 * phone tilt, slow idle sweep otherwise), crown / laurels / halo = metallic gold and light with specular highlights, holo wings = iridescent
 * shimmering wings, galaxy skin = nebula + star field masked to the pet's silhouette, auras = smooth glowing fire / electric / neon / spell
 * particles, aurora = aurora-borealis backdrop.
 * WHICH looks: exactly V2Rules.shownLooks(w, p): one look per type; looks placed with pet:aura first (highest Flame tier first), then quest
 * looks in earned order. LAYERS (bottom to top): background -> BACK (aurora / holo wings, only where the background shows, so behind the pet)
 * -> pet + gear (pixel) -> SKIN (galaxy) -> FOIL (rainbow / black / gold holo; gold is a partial tint, the pet's own colours show through) -> AURA (flame / lightning / neon trail / spell sparkles) -> TOP
 * (laurels / halo / gold-foil crown). Galaxy and foil are separate types, so both can show (foil over galaxy).
 * One renderer (a per-pixel JS "shader") does both the live overlay and static bakes (t/<id>.png token images, Node), so they always match.
 * PERF: overlays render only while on screen (IntersectionObserver), at most MAX_LIVE animate at once (others keep their last frame), ~24 fps,
 * resolution capped (192 px on cards, 320 px on big canvases), particles capped at 24 per pet, paused when the tab is hidden,
 * prefers-reduced-motion = one still frame (no sweep, no particles moving). */
(function (root) {
  'use strict';
  var GOLD_TINT = 0.5; /* gold foil strength: 0.5 = half gold, half the pet's own colour (was about 0.7 gold, which hid the pet) */
  var INFO = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function fract(x) { return x - Math.floor(x); }
  function hash(x, y) { var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y) { var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y) { return 0.55 * vnoise(x, y) + 0.3 * vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) + 0.15 * vnoise(x * 4.3 + 9.1, y * 4.3 + 3.7); }
  /* iridescent palette (thin-film look): cos palette */
  function irid(t, o) { var p = 6.2832 * t; o[0] = 0.5 + 0.5 * Math.cos(p); o[1] = 0.5 + 0.5 * Math.cos(p - 2.1); o[2] = 0.5 + 0.5 * Math.cos(p - 4.2); return o; }
  var TYPES = ['back', 'galaxy', 'foil', 'aura', 'top'];
  function byType(looks) { var by = {}; (looks || []).forEach(function (L) { if (L && L.type && !by[L.type]) by[L.type] = L.id; }); return by; }
  /** info(fr, A, B, looks): silhouette masks from the two keyed renders (equal pixels = pet + gear) + geometry; one per frame. */
  function geom(a, b) { var m = new Uint8Array(1024), p, x, y; for (p = 0; p < 1024; p++) { var i = p * 4; if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) m[p] = 1; }
    var g = dims(m); if (!g) return null;
    var bdg = badgeOf(a, m), bm = m; if (bdg) { bm = new Uint8Array(m); for (p = 0; p < 1024; p++) if (bdg[p]) bm[p] = 0; }
    var cnt = {}, top = null, tn = 0; for (p = 0; p < 1024; p++) if (bm[p]) { var i2 = p * 4, L = 0.3 * a[i2] + 0.59 * a[i2 + 1] + 0.11 * a[i2 + 2]; if (L < 48) continue; var k2 = a[i2] + ',' + a[i2 + 1] + ',' + a[i2 + 2]; cnt[k2] = (cnt[k2] || 0) + 1; if (cnt[k2] > tn) { tn = cnt[k2]; top = [a[i2], a[i2 + 1], a[i2 + 2]]; } }
    g.m = m; g.sd = sdOf(m); g.body = top || [128, 128, 128]; g.bdg = bdg; g.b = bdg ? dims(bm) || g : g; g.sdb = bdg ? sdOf(bm) : g.sd; g.wa = wingAnchor(bm); return g; }
  /* BADGE vs BODY (owner Oct 28 2026 'fix that and find anything else like that'): a hybrid's keyed render ends with the DNA badge (V2Rules hybridRender:
   * a 21 px diamond at x27-31 y0-4, dark #1a1020 backing), and it is in the mask like the body. g keeps the whole-mask numbers (the lightning aura sparks
   * and glow, the foil glints: kept as they are, owner wants the electric look unchanged); g.b / g.sdb / g.wa are the same numbers on the body only
   * (badge pixels removed), used by the crown, halo, laurels, spell sparkles + glow, neon trail and holo wings. Non-hybrids: no badge, g.b === g. */
  function badgeOf(a, m) { var D = [[29, 0], [28, 1], [30, 1], [27, 2], [31, 2], [29, 4]];
    for (var n = 0; n < D.length; n++) { var p = D[n][1] * 32 + D[n][0], i = p * 4; if (!m[p] || a[i] !== 26 || a[i + 1] !== 16 || a[i + 2] !== 32) return null; }
    var bd = new Uint8Array(1024); for (var y = 0; y < 5; y++) for (var x = 27; x < 32; x++) if (Math.abs(x - 29) + Math.abs(y - 2) <= 3) bd[y * 32 + x] = 1; return bd; }
  function dims(m) { var p, x, y, x0 = 32, x1 = -1, y0 = 32, y1 = -1; for (p = 0; p < 1024; p++) if (m[p]) { x = p & 31; y = p >> 5; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    var yh = y0; for (y = y0; y <= y1; y++) { var cn = 0; for (x = 0; x < 32; x++) cn += m[y * 32 + x]; if (cn >= 4) { yh = y; break; } }
    var r2 = Math.min(31, yh + 1), sx = 0, sn = 0, rx0 = 32, rx1 = -1; for (x = 0; x < 32; x++) if (m[r2 * 32 + x]) { sx += x; sn++; if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; }
    return { x0: x0, x1: x1, y0: y0, y1: y1, yh: yh, cx: sn ? sx / sn : 16, hw: sn ? rx1 - rx0 + 1 : 8, cy: (y0 + y1) / 2 }; }
  /* signed distance on the 32 grid (pixel centres), brute force once per mask: outside > 0, inside < 0 */
  function sdOf(m) { var p, x, y, edge = []; for (p = 0; p < 1024; p++) { x = p & 31; y = p >> 5; var e = 0; if (m[p]) { if (x === 0 || x === 31 || y === 0 || y === 31 || !m[p - 1] || !m[p + 1] || !m[p - 32] || !m[p + 32]) e = 1; } if (e) edge.push(x, y); }
    var sd = new Float32Array(34 * 34); for (y = -1; y < 33; y++) for (x = -1; x < 33; x++) { var best = 1e9; for (var k = 0; k < edge.length; k += 2) { var dx = edge[k] - x, dy = edge[k + 1] - y, dd = dx * dx + dy * dy; if (dd < best) best = dd; }
      var inn = x >= 0 && y >= 0 && x < 32 && y < 32 && m[y * 32 + x]; sd[(y + 1) * 34 + x + 1] = inn ? -Math.sqrt(best) - 0.5 : Math.sqrt(best) - 0.5; }
    return sd; }
  /* HOLO WINGS ANCHOR (owner Oct 28 2026 'just the holo wings are too far off'): the wings hang on the pet's BODY, not on the whole mask. The whole mask
   * also holds detached pieces (the hybrid DNA badge in the top-right corner, 5x5 at x27-31 y0-4), and its first 4-wide row is that badge, so every
   * hybrid had cx = 29 and its wings flew off the right edge. Here: the largest 8-connected piece of the mask = the body; wings centre = median of the
   * row midpoints of its wide rows (>= 60% of the widest, so a leaning wizard hat or a held item does not pull it sideways); height = its middle.
   * Runs on the body mask (badge removed, see BADGE vs BODY), so a badge that touches the art is not counted either. */
  function wingAnchor(m) { var lab = new Int16Array(1024), best = 0, bl = 0, n = 0, st = [], p, q, x, y;
    for (p = 0; p < 1024; p++) if (m[p] && !lab[p]) { n++; var c = 0; st.length = 0; st.push(p); lab[p] = n;
      while (st.length) { q = st.pop(); c++; x = q & 31; y = q >> 5; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var X = x + dx, Y = y + dy, r = Y * 32 + X; if (X < 0 || Y < 0 || X > 31 || Y > 31 || !m[r] || lab[r]) continue; lab[r] = n; st.push(r); } }
      if (c > best) { best = c; bl = n; } }
    var ry0 = 32, ry1 = -1, wd = [], mx = 0, hw = 0; for (y = 0; y < 32; y++) { var a = 32, b = -1, cn = 0; for (x = 0; x < 32; x++) if (lab[y * 32 + x] === bl) { cn++; if (x < a) a = x; if (x > b) b = x; }
      if (b >= 0) { if (y < ry0) ry0 = y; ry1 = y; wd.push([b - a + 1, (a + b) / 2]); if (b - a + 1 > mx) mx = b - a + 1; if (!hw && cn >= 4 && y < 31) hw = -1 - y; } }
    if (hw < 0) { y = -hw; var h0 = 32, h1 = -1; for (x = 0; x < 32; x++) if (lab[y * 32 + x] === bl) { if (x < h0) h0 = x; if (x > h1) h1 = x; } hw = h1 - h0 + 1; } /* same width rule as g.hw (row under the first 4-wide row), body only */
    var mids = wd.filter(function (r) { return r[0] >= mx * 0.6; }).map(function (r) { return r[1]; }).sort(function (u, v) { return u - v; });
    return { cx: mids.length ? mids[mids.length >> 1] : 16, cy: ry1 >= 0 ? (ry0 + ry1) / 2 : 16, hw: hw || 8 }; }
  function attachInfo(fr, A, B, looks, seed) { if (!INFO || !looks || !looks.length) return fr; var by = byType(looks), key = TYPES.map(function (t) { return by[t] || ''; }).join('|');
    var gs = A.map(function (f, i) { return geom(f.data, (B[i] || B[0]).data); });
    fr.forEach(function (f, i) { var g = gs[i % gs.length]; if (g && f && typeof f === 'object') INFO.set(f, { by: by, key: key, g: g, seed: (seed | 0) % 997 }); });
    return fr; }
  function infoOf(img) { return INFO && img ? INFO.get(img) || null : null; }
  /* carry(from, to): a frame rebuilt by another effect (js/mythic-sig.js makes new frame objects) keeps the looks of the frame it was made from */
  function carry(from, to) { var i = infoOf(from); if (i && to && typeof to === 'object') INFO.set(to, i); return to; }
  function sdAt(g, X, Y) { /* bilinear signed distance at sprite coords (pixel centre = i + 0.5) */ var x = clamp(X - 0.5, -1, 32), y = clamp(Y - 0.5, -1, 32), xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    var i = (yi + 1) * 34 + xi + 1, s = g.sd; if (xi < -1 || yi < -1 || xi > 31 || yi > 31) return 9; var a = s[i], b = s[i + 1], c = s[i + 34], d = s[i + 35]; return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy; }
  var tmp = [0, 0, 0], tmp2 = [0, 0, 0];
  /** render(img32, info, S, t, ptr, out): full composite (pixel sprite, nearest, + effects) into out (S*S*4). ptr = [x,y] 0..1 or null. */
  function render(img, info, S, t, ptr, out) {
    var native=info.plain?img:(img.rareScene||img),srcN=info.plain?32:(native.width||32),src=info.plain||native.data, by = info.by, g = info.g, seed = info.seed, k = 32 / S, still = ptr === false;
    var shine = ptr ? ptr[0] * 1.3 - 0.15 + ptr[1] * 0.25 : fract(t * 0.07 + seed * 0.013) * 1.8 - 0.4; /* foil light position */
    var back = by.back, gal = by.galaxy, foil = by.foil, aura = by.aura, top = by.top, B = g.body, gb = g.b || g, ownB = aura === 'spell-sparkles' || aura === 'neon-trail', SG = ownB && g.sdb ? { sd: g.sdb } : g; /* body-only aura distance (badge left out) */
    for (var py = 0; py < S; py++) { var Y = (py + 0.5) * k, iy = Y | 0, v = py / S;
      for (var px = 0; px < S; px++) { var X = (px + 0.5) * k, ix = X | 0, u = px / S, si = (Math.floor((py+.5)*srcN/S)*srcN+Math.floor((px+.5)*srcN/S))*4, o = (py * S + px) * 4;
        var r = src[si] / 255, gg = src[si + 1] / 255, b = src[si + 2] / 255, inside = g.m[iy * 32 + ix] === 1, isB = !!(g.bdg && g.bdg[iy * 32 + ix]), d = 9;
        if (!inside || aura) d = sdAt(SG, X, Y);
        if (!inside) {
          if (back === 'aurora') { /* aurora borealis: night sky + flowing curtains with vertical rays */
            r = r * 0.35 + 0.01; gg = gg * 0.35 + 0.03; b = b * 0.35 + 0.09; var ac = 0;
            for (var c = 0; c < 3; c++) { var yc = 5 + c * 4.5 + 2.6 * Math.sin(X * 0.21 + t * 0.5 + c * 1.7) + 1.2 * Math.sin(X * 0.53 - t * 0.8 + c); var dy = Y - yc;
              var ray = 0.55 + 0.45 * fbm(X * 0.9 + c * 7, t * 0.6 + c), curt = dy < 0 ? Math.exp(-dy * dy * 1.6) : Math.exp(-dy * 0.22) * (dy < 14 ? 1 : 0); var I = curt * ray * (0.9 - c * 0.18);
              r += I * (0.15 + 0.5 * Math.max(0, -dy) / 3 * (c === 2 ? 1 : 0.3)); gg += I * (0.95 - 0.25 * c); b += I * (0.45 + 0.2 * c); ac += I; }
            var st = hash(px, py + seed); if (st > 0.996 - ac * 0.003) { var tw = 0.5 + 0.5 * Math.sin(t * 3 + st * 50); r += tw * 0.7; gg += tw * 0.7; b += tw * 0.8; }
          } else if (back === 'holo-wings') { /* iridescent wings behind the body, flapping */
            var fl = still ? 0 : Math.sin(t * 3.2) * 0.18, wa = g.wa, wy = wa.cy - 1;
            for (var s2 = -1; s2 <= 1; s2 += 2) { var wx = (X - wa.cx) * s2 - wa.hw * 0.25, wyy = Y - wy; if (wx < 0) continue; var ang = Math.atan2(-wyy, wx) - 0.45 - fl, rad = Math.sqrt(wx * wx + wyy * wyy);
              var reach = 13.5 * (0.55 + 0.45 * Math.cos(ang * 1.25)) * (Math.abs(ang) < 1.35 ? 1 : 0), fe = Math.abs(Math.sin(ang * 4.5)); reach *= 0.8 + 0.2 * fe;
              if (rad < reach) { var e = rad / reach; irid(e * 0.9 + ang * 0.25 + shine * 0.6 + t * 0.03, tmp); var sh = 0.6 + 0.4 * Math.pow(Math.max(0, Math.cos((ang - shine * 1.5) * 2)), 6), vein = 0.82 + 0.18 * Math.cos(rad * 2.2 + ang * 9);
                var al = clamp((reach - rad) * 1.2, 0, 1) * 0.92; r = r * (1 - al) + al * (tmp[0] * 0.7 + 0.35) * vein * sh; gg = gg * (1 - al) + al * (tmp[1] * 0.7 + 0.35) * vein * sh; b = b * (1 - al) + al * (tmp[2] * 0.7 + 0.4) * vein * sh;
                if (reach - rad < 0.35) { r += 0.35; gg += 0.35; b += 0.4; } } } } }
        else if (!isB) { /* the hybrid DNA badge keeps its own colours (no galaxy / foil skin on it) */
          var L = 0.3 * r + 0.59 * gg + 0.11 * b;
          if (gal === 'galaxy-skin') { var dr = src[si] - B[0], dg = src[si + 1] - B[1], db = src[si + 2] - B[2];
            if (dr * dr + dg * dg + db * db < 8100) { var shade = clamp(L / (0.3 * B[0] / 255 + 0.59 * B[1] / 255 + 0.11 * B[2] / 255 + 0.01), 0.55, 1.3), n = fbm(X * 0.28 + t * 0.03, Y * 0.28), n2 = fbm(X * 0.5 + 11, Y * 0.5 - t * 0.02);
              r = (0.05 + 0.55 * n * n + 0.35 * n2 * n2 * n2) * shade; gg = (0.03 + 0.12 * n + 0.15 * n2 * n2) * shade; b = (0.16 + 0.6 * n + 0.2 * n2) * shade;
              var sv = hash(px * 3 + 1, py * 7 + seed); if (sv > 0.985) { var tw2 = still ? 1 : 0.6 + 0.4 * Math.sin(t * 4 + sv * 90); r += tw2; gg += tw2; b += tw2; } } }
          if (foil) { /* holo foil: thin-film iridescence + moving specular band + sparkle glints */
            var ph = u * 0.9 + v * 0.55 - shine * 0.8, band = Math.exp(-Math.pow((u + v * 0.6) - shine * 1.1, 2) * 60), Lm = 0.3 * r + 0.59 * gg + 0.11 * b;
            var ink = Lm < 0.16, keep = ink ? 0.92 : 0.62; /* dark outline / eye pixels keep the sprite readable */
            if (foil === 'rainbow-holo') { irid(ph * 1.6 + L * 0.5, tmp); var fa = (1 - keep) * (0.7 + band * 0.8); r = r * (1 - fa) + tmp[0] * fa * (0.55 + Lm); gg = gg * (1 - fa) + tmp[1] * fa * (0.55 + Lm); b = b * (1 - fa) + tmp[2] * fa * (0.55 + Lm); }
            else if (foil === 'black-holo') { irid(ph * 1.3 + 0.5, tmp); var dk = ink ? 1 : 0.42; r = r * dk * 0.55 + (ink ? 0 : tmp[0] * 0.22 * (0.35 + band * 2)); gg = gg * dk * 0.55 + (ink ? 0 : tmp[1] * 0.22 * (0.35 + band * 2)); b = b * dk * 0.6 + (ink ? 0 : tmp[2] * 0.28 * (0.35 + band * 2)); }
            else if (!ink) { /* gold foil = partial tint (owner Oct 29 2026: "let some original color through"): GOLD_TINT of a shaded gold blended over the
               pet's own colour, so its colours and shading still show; sheen band + sparkle glints below are kept */
              var gl = 0.22 + Lm * 0.95 + 0.08 * Math.sin(ph * 9), ga = GOLD_TINT; r = r * (1 - ga) + gl * 1.0 * ga; gg = gg * (1 - ga) + gl * 0.74 * ga; b = b * (1 - ga) + gl * 0.24 * ga; }
            if (!ink) { r += band * 0.32; gg += band * 0.32; b += band * 0.36; }
            var gh = hash((px / 3) | 0, ((py / 3) | 0) + seed * 7); if (gh > 0.94) { var gp = Math.max(0, 1 - Math.abs(fract(gh * 13 + shine * 1.5) - 0.5) * 6); var cxp = (px % 3) - 1, cyp = (py % 3) - 1; var star = (cxp === 0 || cyp === 0) ? (cxp === 0 && cyp === 0 ? 1 : 0.5) : 0; var gv = gp * star * 1.2; r += gv; gg += gv; b += gv; } } }
        if (aura && d > 0 && d < 8 && !(isB && ownB)) {
          if (aura === 'flame-aura') { var up = clamp((g.cy - Y) / 12 + 0.6, 0.3, 1.6), fn = fbm(X * 0.45, Y * 0.32 + t * 2.6) , fi = Math.exp(-d / (1.3 + 1.6 * up * fn)) * (0.55 + 0.9 * fn) * up;
            fi = clamp(fi * 1.4 - 0.25, 0, 1.4); r += fi * 1.0; gg += fi * fi * 0.62; b += fi * fi * fi * 0.25; }
          else if (aura === 'lightning-aura') { var glow = Math.exp(-d / 1.1) * 0.55; r += glow * 0.25; gg += glow * 0.6; b += glow * 1.0;
            var en = vnoise(X * 0.55 + t * 5.3, Y * 0.55 - t * 4.1), arc = Math.abs(en - 0.5); if (d < 5 && arc < 0.035) { var ai = (1 - arc / 0.035) * (1 - d / 5) * 1.6; r += ai * 0.8; gg += ai * 0.95; b += ai; } }
          else if (aura === 'neon-trail') { var tr = 0; for (var q = 1; q <= 6; q++) { var dd2 = sdAt(SG, X + q * 1.4, Y); if (dd2 < 0.5) { tr = Math.max(tr, (1 - q / 7)); } } var ng = Math.exp(-d / 0.9) * 0.6; var hue = fract(Y / 32 * 1.5 - t * 0.25);
            irid(hue * 0.35 + 0.75, tmp); var I2 = ng + tr * 0.75 * (0.75 + 0.25 * Math.sin(Y * 1.7 + t * 6)); r += I2 * (tmp[0] * 0.6 + 0.5); gg += I2 * (tmp[1] * 0.5 + 0.15); b += I2 * (tmp[2] * 0.6 + 0.6); }
          else if (aura === 'spell-sparkles') { var sg = Math.exp(-d / 1.4) * 0.35; r += sg * 0.75; gg += sg * 0.45; b += sg * 1.0; } }
        if(src[si+3]<255){var alpha=src[si+3]/255;r=r*alpha+src[0]/255*(1-alpha);gg=gg*alpha+src[1]/255*(1-alpha);b=b*alpha+src[2]/255*(1-alpha);}
        out[o] = clamp(r, 0, 1) * 255; out[o + 1] = clamp(gg, 0, 1) * 255; out[o + 2] = clamp(b, 0, 1) * 255; out[o + 3] = 255; } }
    if (info.ice) iceFx(out, S, info, t, still); /* SEASON 1 ICE (real): a clear ice block over the pet, under the aura sparks and crowns */
    /* particles (capped at 24) splatted with a soft glow */
    var parts = [];
    if (aura === 'spell-sparkles') for (var i = 0; i < 18; i++) { var hh = hash(i, seed + 3), a0 = hh * 6.283 + t * (0.4 + hh * 0.5), rr = gb.hw * 0.55 + 5 + 3 * hash(i, 9), life = fract(t * 0.5 + hh * 7);
      parts.push([gb.cx + Math.cos(a0) * rr, gb.cy + Math.sin(a0) * rr * 0.9, 1.3 + hh, Math.sin(life * 3.1416), [0.85, 0.6, 1.0], 1]); }
    if (aura === 'flame-aura') for (var j = 0; j < 14; j++) { var h2 = hash(j, seed + 5), lf = fract(t * (0.5 + h2 * 0.4) + h2 * 3), ex = g.x0 + h2 * (g.x1 - g.x0 + 1) + Math.sin(t * 3 + j) * 1.2;
      parts.push([ex, g.y1 - lf * (g.y1 - g.y0 + 8), 0.6 + h2 * 0.5, (1 - lf) * 0.9, [1, 0.55, 0.15], 0]); }
    if (aura === 'lightning-aura') for (var j2 = 0; j2 < 6; j2++) { var h3 = hash(j2, seed + Math.floor(t * 6)), aa = h3 * 6.283; parts.push([g.cx + Math.cos(aa) * (g.hw * 0.6 + 3), g.cy + Math.sin(aa) * (g.y1 - g.y0) * 0.55, 0.8, 0.9, [0.6, 0.85, 1], 1]); }
    if (foil) { /* a few large lens glints near the shine line */ for (var j3 = 0; j3 < 3; j3++) { var h4 = hash(j3, seed + 11); var gx = g.x0 + h4 * (g.x1 - g.x0), gy = g.y0 + hash(j3, 4) * (g.y1 - g.y0); var near = Math.exp(-Math.pow((gx + gy * 0.6) / 32 - shine * 1.1, 2) * 30); if (near > 0.2 && g.m[(gy | 0) * 32 + (gx | 0)]) parts.push([gx, gy, 1.6, near, [1, 1, 1], 1]); } }
    parts.slice(0, 24).forEach(function (P) { splat(out, S, P[0], P[1], P[2], P[3], P[4], P[5]); });
    if (top) drawTop(out, S, gb, top, t, shine, still); /* body-only anchors (badge left out) */
    return out; }
  /* ULTRA-REAL ICE (Jake Dec 7 2026: "Can we use ultra realism on the ice pet?", then "Make it icier", then "Yes, build this one"). Display only.
   * A Season 1 Ice pet (js/season-ice.js) is drawn inside a clear block of ice at device resolution: the pixel pet stays crisp under it, the block is
   * rounded around the silhouette (blurred mask), thicker and brighter at its edges (fresnel), lit from the top left with a shadow side, glass-like
   * refraction of the pet's colours near the surface, a cyan / white prism line on the surface, crystal facets, frost, cracks, air bubbles, a snow
   * crust on top, icicles under the block (they always end inside the picture, so they fit small cards) and a cold glow. Moving parts: a light streak
   * sweeping across, water drips falling off the icicles, star glints. The still part is worked out once per frame shape and size (ICE_CACHE), so a
   * shimmer frame only adds the moving parts. Reduced motion: one still frame. */
  var ICE_CACHE = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function vor(x, y) { var xi = Math.floor(x), yi = Math.floor(y), d1 = 9, d2 = 9; for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) { var cx = xi + i + hash(xi + i, yi + j), cy = yi + j + hash(yi + j + 91, xi + i + 17), dx = cx - x, dy = cy - y, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return d2 - d1; }
  function iceShape(g) { var N = 32, m = new Float32Array(N * N), p, x, y, k; for (p = 0; p < N * N; p++) m[p] = g.m[p] ? 1 : 0;
    var bl = function (src) { var d = new Float32Array(N * N); for (y = 0; y < N; y++) for (x = 0; x < N; x++) { var s0 = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) s0 += src[Y * N + X]; } d[y * N + x] = s0 / 9; } return d; };
    var bm = bl(bl(bl(bl(m)))), y1 = g.y1, top = g.y0; for (y = 0; y < N; y++) for (x = 0; x < N; x++) { var cut = y - (y1 + 0.1); if (cut > 0) bm[y * N + x] *= Math.max(0, 1 - cut / 1.0); } /* the block sits on the pet's feet: room for icicles below */
    var bot = []; for (x = 0; x < N; x++) { bot[x] = -1; for (y = N - 1; y >= 0; y--) if (bm[y * N + x] >= ICE_TH + 0.05) { bot[x] = y + 0.5; break; } }
    return { bm: bm, bot: bot, top: top, y1: y1 }; }
  var ICE_TH = 0.1;
  function iceIcicle(X, sd) { return X % 2 === 0 && hash(X + sd, 77) > 0.25; } /* every other column, a few left out: spikes, not a comb */
  function iceStatic(g, S, seed) { var c = ICE_CACHE && ICE_CACHE.get(g); if (c && c[S]) return c[S]; var sh = (c && c.sh) || iceShape(g), bm = sh.bm, N = 32, k = N / S;
    var samp = function (x, y) { x -= 0.5; y -= 0.5; var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, G = function (X, Y) { return X < 0 || Y < 0 || X >= N || Y >= N ? 0 : bm[Y * N + X]; }; return G(x0, y0) * (1 - fx) * (1 - fy) + G(x0 + 1, y0) * fx * (1 - fy) + G(x0, y0 + 1) * (1 - fx) * fy + G(x0 + 1, y0 + 1) * fx * fy; };
    var col = new Float32Array(S * S * 4), edgeA = new Float32Array(S * S), nrm = new Float32Array(S * S * 2), idx = [], top = sh.top, sd = seed || 0;
    for (var py = 0; py < S; py++) for (var px = 0; px < S; px++) { var u = (px + 0.5) * k, v = (py + 0.5) * k, q = py * S + px, b = samp(u, v), a = 0, R = 0, G2 = 0, B2 = 0;
      if (b >= ICE_TH) { var edge = Math.max(0, 1 - (b - ICE_TH) / 0.3), gx = samp(u + 0.4, v) - samp(u - 0.4, v), gy = samp(u, v + 0.4) - samp(u, v - 0.4), gl = Math.sqrt(gx * gx + gy * gy) + 1e-6, nx = -gx / gl, ny = -gy / gl;
        var fr = fbm(u * 0.55 + sd, v * 0.55), frost = Math.max(0, fbm(u * 1.6 + 3, v * 1.6 + sd) * 1.4 - 0.55), cr = vor(u * 0.32 + fbm(u * 0.3, v * 0.3) * 0.8 + sd * 0.1, v * 0.32), crack = cr < 0.045 ? 1 - cr / 0.045 : 0;
        a = 0.10 + 0.50 * edge * edge + 0.30 * frost * edge + 0.06 * fr; R = 170 + 40 * fr; G2 = 215 + 25 * fr; B2 = 248;
        var lit = Math.max(0, -nx * 0.6 - ny * 0.8), rim = edge * edge * lit; R += 70 * rim; G2 += 40 * rim; a += 0.35 * rim;
        var shd = Math.max(0, nx * 0.6 + ny * 0.8) * edge; R -= 60 * shd; G2 -= 35 * shd; B2 -= 10 * shd; a += 0.15 * shd;
        var fu = u * 0.22, fv = v * 0.22, fxi = Math.floor(fu), fyi = Math.floor(fv), best = 9, cid = 0; for (var j2 = -1; j2 <= 1; j2++) for (var i2 = -1; i2 <= 1; i2++) { var ccx = fxi + i2 + hash(fxi + i2, fyi + j2), ccy = fyi + j2 + hash(fyi + j2 + 91, fxi + i2 + 17), ddx = ccx - fu, ddy = ccy - fv, dd2 = ddx * ddx + ddy * ddy; if (dd2 < best) { best = dd2; cid = hash(fxi + i2 + 3, fyi + j2 + 5); } }
        var fac = (cid - 0.5) * 0.5; R += fac * 60; G2 += fac * 50; B2 += fac * 20; a += Math.abs(fac) * 0.18; /* crystal facets */
        var hb = (u + v * 0.7) - (top + 12), band = Math.exp(-hb * hb / 6) * (v < top + 14 ? 1 : 0.35); R += band * 80; G2 += band * 60; B2 += band * 20; a += band * 0.28; /* glossy highlight */
        var deep = Math.max(0, (v - top) / Math.max(1, N - top)) * 0.5; R -= deep * 60; G2 -= deep * 25; a += deep * 0.12;
        R += frost * 80; G2 += frost * 60; B2 += frost * 20;
        if (crack) { R = R * (1 - crack * 0.5) + 255 * crack * 0.5; G2 = G2 * (1 - crack * 0.5) + 255 * crack * 0.5; B2 = 255; a += crack * 0.35 * (0.4 + edge); }
        if (edge > 0.82) { var pr = (edge - 0.82) / 0.18; R = R * (1 - pr) + (lit > 0.2 ? 255 : 150) * pr; G2 = G2 * (1 - pr) + 250 * pr; B2 = 255; a = Math.max(a, 0.55 + 0.4 * pr); } /* prism line */
        var cap = Math.max(0, -ny - 0.1) * Math.min(1, edge * 1.6); if (cap > 0.15) { var cc = Math.min(1, (cap - 0.15) * 2.6 * (0.55 + 0.7 * fbm(u * 2.5, v * 2.5))); R = R * (1 - cc) + 252 * cc; G2 = G2 * (1 - cc) + 254 * cc; B2 = 255; a = Math.max(a, 0.4 + 0.55 * cc); } /* snow crust */
        var bx = u * 2.2, by = v * 2.2, hb2 = hash(Math.floor(bx) + sd, Math.floor(by)); if (hb2 > 0.985 && edge < 0.6) { var dx2 = bx - Math.floor(bx) - 0.5, dy2 = by - Math.floor(by) - 0.5, d3 = dx2 * dx2 + dy2 * dy2; if (d3 < 0.06) { var ring = d3 > 0.035 ? 1 : 0.3; R += 90 * ring; G2 += 90 * ring; B2 += 60 * ring; a += 0.3 * ring; } } /* air bubbles */
        edgeA[q] = edge > 0.15 ? edge : 0; nrm[q * 2] = nx; nrm[q * 2 + 1] = ny; idx.push(q); }
      else { /* icicles under the block: a tapering spike per column, ending inside the picture */ var X = Math.floor(u), bt = X >= 0 && X < N ? sh.bot[X] : -1;
        if (bt > 0 && iceIcicle(X, sd)) { var L = Math.min(2.6 + hash(X, 5) * 4.6, 31.9 - bt), w0 = 0.55 + hash(X, 9) * 0.3, dyc = v - bt; if (L > 0.6 && dyc > -0.3 && dyc < L) { var half = w0 * (1 - dyc / L); if (Math.abs(u - (X + 0.5)) < half) { var lx = (u - (X + 0.5)) / Math.max(0.05, half); a = 0.85 - 0.6 * dyc / L; R = 200 + 55 * Math.max(0, -lx); G2 = 238; B2 = 255; if (lx < -0.35 && lx > -0.75) { R = 255; G2 = 255; a = Math.max(a, 0.8); } idx.push(q); } } } }
      col[q * 4] = R; col[q * 4 + 1] = G2; col[q * 4 + 2] = B2; col[q * 4 + 3] = a; }
    var out = { col: col, edge: edgeA, nrm: nrm, idx: idx, sh: sh }; c = c || { sh: sh }; c[S] = out; if (ICE_CACHE) ICE_CACHE.set(g, c); return out; }
  function iceFx(out, S, info, t, still) { var st = iceStatic(info.g, S, info.seed), col = st.col, ed = st.edge, idx = st.idx, k = 32 / S, src = info.plain, sh = st.sh, top = sh.top, tt = still ? 1.3 : t;
    var sweep = (tt * 14) % 60 - 20;
    for (var n = 0; n < idx.length; n++) { var q = idx[n], o = q * 4, a = col[o + 3], R = col[o], G = col[o + 1], B = col[o + 2], px = q % S, py = (q / S) | 0, u = (px + 0.5) * k, v = (py + 0.5) * k, e = ed[q];
      if (e && src) { /* refraction: near the surface the pet's colours bend in, like through glass */ var nx = st.nrm[q * 2], ny = st.nrm[q * 2 + 1], off = e * e * 2.4, su = Math.floor(u - nx * off), sv = Math.floor(v - ny * off);
        if (su >= 0 && sv >= 0 && su < 32 && sv < 32 && info.g.m[sv * 32 + su]) { var fi = (sv * 32 + su) * 4, mx = 0.55 * e; R = R * (1 - mx) + (src[fi] * 0.7 + 36) * mx; G = G * (1 - mx) + (src[fi + 1] * 0.7 + 57) * mx; B = B * (1 - mx) + (src[fi + 2] * 0.6 + 102) * mx; a = Math.max(a, 0.55 * e + 0.2); } }
      var sw = (u + v) * 0.5 - sweep, stk = Math.exp(-sw * sw / 1.2) * 0.8 + Math.exp(-(sw + 3) * (sw + 3) / 0.15) * 0.6; if (e || a > 0.3) { R += stk * 120; G += stk * 90; B += stk * 40; a += stk * 0.35; } /* light streak */
      a = a < 0 ? 0 : a > 1 ? 1 : a; out[o] = out[o] * (1 - a) + (R > 255 ? 255 : R) * a; out[o + 1] = out[o + 1] * (1 - a) + (G > 255 ? 255 : G) * a; out[o + 2] = out[o + 2] * (1 - a) + (B > 255 ? 255 : B) * a; }
    for (var d = 0; d < 32; d++) { var bt = sh.bot[d]; if (bt < 0 || !iceIcicle(d, info.seed || 0) || hash(d, 31) <= 0.5) continue; var L = Math.min(2.6 + hash(d, 5) * 4.6, 31.9 - bt); if (L <= 0.6) continue; /* water drips falling off the icicles */
      var ph = still ? 0.4 : (tt * 0.7 + hash(d, 3)) % 1, dy = bt + L + 0.4 + ph * 3; if (dy < 31.6) splat(out, S, d + 0.5, dy, 0.28, 0.8 * (1 - ph * 0.6), [0.78, 0.94, 1], 0); }
    for (var s2 = 0; s2 < 5; s2++) { var p2 = (tt * 1.3 + s2 * 0.37) % 1, al = Math.sin(p2 * Math.PI); if (al < 0.25) continue; var gx = 4 + hash(s2, 1 + (info.seed || 0)) * 24, gy = top + hash(s2, 2) * Math.max(2, sh.y1 - top); if (sh.bm[(gy | 0) * 32 + (gx | 0)] < ICE_TH) continue; splat(out, S, gx, gy, 0.7 + al * 0.6, al * 0.9, [1, 1, 1], 1); } } /* star glints */
  /** addIce(frames, plainFrames, A, B, seed): mark frames as Season 1 Ice (real ice); a frame that already has looks keeps them (same key + ice). */
  function addIce(fr, plain, A, B, seed) { if (!INFO || !fr) return fr; fr.forEach(function (f, i) { if (!f || typeof f !== 'object') return; var base = infoOf(f), pl = plain && (plain[i] || plain[0]), g = base ? base.g : null;
      if (!g) { var a = A && (A[i % A.length]), b = B && (B[i % B.length]); if (!a || !b) return; g = geom(a.data, b.data); if (!g) return; }
      INFO.set(f, { by: base ? base.by : {}, key: (base ? base.key : '') + '|ice', g: g, seed: base ? base.seed : (seed | 0) % 997, ice: 1, plain: pl && pl.data && pl.data.length === 4096 ? pl.data : null }); }); return fr; }
  function add(out, o, c, a) { out[o] = Math.min(255, out[o] + c[0] * a * 255); out[o + 1] = Math.min(255, out[o + 1] + c[1] * a * 255); out[o + 2] = Math.min(255, out[o + 2] + c[2] * a * 255); }
  function splat(out, S, X, Y, R, A, col, starry) { if (A <= 0.01) return; var k = S / 32, cx = X * k, cy = Y * k, rr = R * k * 2.2, x0 = Math.max(0, Math.floor(cx - rr)), x1 = Math.min(S - 1, Math.ceil(cx + rr)), y0 = Math.max(0, Math.floor(cy - rr)), y1 = Math.min(S - 1, Math.ceil(cy + rr));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) { var dx = (x - cx) / (R * k), dy = (y - cy) / (R * k), d2 = dx * dx + dy * dy, a = Math.exp(-d2 * 2.2) * 0.9;
      if (starry) a += (Math.exp(-dy * dy * 40) * Math.exp(-Math.abs(dx) * 1.6) + Math.exp(-dx * dx * 40) * Math.exp(-Math.abs(dy) * 1.6)) * 0.7; a *= A; if (a < 0.01) continue; var o = (y * S + x) * 4; add(out, o, col, a); add(out, o, [1, 1, 1], a * a * 0.6); } }
  /* metallic gold: brightness ramp by surface normal + specular that follows the light */
  function gold(n, spec, o3) { var b = clamp(0.35 + 0.65 * n, 0, 1); o3[0] = 0.55 + 0.45 * b; o3[1] = 0.33 + 0.5 * b; o3[2] = 0.08 + 0.2 * b; o3[0] += spec; o3[1] += spec * 0.95; o3[2] += spec * 0.75; return o3; }
  function blend(out, o, c, a) { out[o] = out[o] * (1 - a) + clamp(c[0], 0, 1) * 255 * a; out[o + 1] = out[o + 1] * (1 - a) + clamp(c[1], 0, 1) * 255 * a; out[o + 2] = out[o + 2] * (1 - a) + clamp(c[2], 0, 1) * 255 * a; }
  function drawTop(out, S, g, id, t, shine, still) { var k = S / 32, c3 = [0, 0, 0], ty = g.y0, cx = g.cx;
    if (id === 'gold-crown') { var w = Math.max(6, Math.min(9, g.hw * 0.7)), h = 4.2, baseY = ty + 1.2, x0 = (cx - w / 2) * k, x1 = (cx + w / 2) * k, yb = baseY * k, yt = (baseY - h) * k;
      for (var y = Math.max(0, Math.floor(yt)); y <= Math.min(S - 1, Math.ceil(yb)); y++) for (var x = Math.max(0, Math.floor(x0)); x <= Math.min(S - 1, Math.ceil(x1)); x++) {
        var fx = (x - x0) / (x1 - x0), fy = (yb - y) / (yb - yt); /* 0 bottom .. 1 top */ var tip = 0.42 + 0.58 * Math.pow(Math.abs(Math.cos(fx * Math.PI * 2)), 1.6); if (fy > tip || fy < 0 || fx < 0 || fx > 1) continue;
        var band = fy < 0.3, nrm = band ? 0.75 - Math.abs(fy - 0.15) * 3 : 0.45 + 0.5 * Math.cos((fx - 0.5) * 3) * (1 - fy * 0.4), spec = Math.pow(Math.max(0, 1 - Math.abs(fx - shine) * 3.5), 6) * 0.9 + (band && Math.abs(fy - 0.2) < 0.05 ? 0.25 : 0);
        gold(nrm, spec, c3); var edge = Math.min(fy, tip - fy, fx, 1 - fx) * (yb - yt); var a = clamp(edge * 1.5, 0, 1); var o = (y * S + x) * 4; blend(out, o, c3, a);
        if (band) { for (var gi = 0; gi < 3; gi++) { var gx = 0.2 + gi * 0.3, gdx = (fx - gx) * (x1 - x0), gdy = (fy - 0.15) * (yb - yt), gr = k * 0.75; if (gdx * gdx + gdy * gdy < gr * gr) { var gc = gi === 1 ? [0.85, 0.08, 0.2] : [0.1, 0.35, 0.95]; var hl = gdx < 0 && gdy > 0 ? 0.5 : 0; blend(out, o, [gc[0] + hl, gc[1] + hl, gc[2] + hl], 0.95); } } } }
      for (var j = 0; j < 3; j++) splat(out, S, cx - w / 2 + (j + 0.5) * w / 3 + (j === 1 ? 0 : 0), baseY - h * (j === 1 ? 1 : 0.95), 0.5, 0.5 + 0.5 * Math.sin(t * 2 + j * 2), [1, 0.95, 0.7], 1); }
    else if (id === 'halo') { var hy = Math.max(1.6, ty - 2.2), rx = Math.max(4, g.hw * 0.42), ry = 1.25;
      for (var y2 = Math.max(0, Math.floor((hy - 4) * k)); y2 <= Math.min(S - 1, Math.ceil((hy + 4) * k)); y2++) for (var x2 = Math.max(0, Math.floor((cx - rx - 4) * k)); x2 <= Math.min(S - 1, Math.ceil((cx + rx + 4) * k)); x2++) {
        var ex = (x2 / k - cx) / rx, ey = (y2 / k - hy) / ry, rr = Math.sqrt(ex * ex + ey * ey), dring = Math.abs(rr - 1) * Math.min(rx, ry * 3), core = Math.exp(-dring * dring * 9), glow = Math.exp(-dring * 0.9) * 0.45 * (0.85 + 0.15 * Math.sin(t * 2));
        var ang = Math.atan2(ey, ex), spec = Math.pow(Math.max(0, Math.cos(ang - (shine - 0.5) * 4 + 1.6)), 12) * core; var o2 = (y2 * S + x2) * 4;
        add(out, o2, [1, 0.85, 0.45], glow); blend(out, o2, [1, 0.88, 0.5 + spec * 0.5], clamp(core * 1.2, 0, 1)); add(out, o2, [1, 1, 1], spec * 0.9); } }
    else if (id === 'laurels') { var lcy = (g.y0 + g.y1) / 2 + 1.5, R = Math.min(15.6, Math.max(9, (g.x1 - g.x0) / 2 + 2.2)); cx = (g.x0 + g.x1) / 2;
      for (var s0 = -1; s0 <= 1; s0 += 2) for (var j = 0; j <= 80; j++) { var a0 = Math.PI * (-0.36 + j * 0.0088), sx0 = cx - R * Math.cos(a0) * s0, sy0 = lcy - R * Math.sin(a0) + 2.2, px0 = Math.round(sx0 * k), py0 = Math.round(sy0 * k), rad = Math.max(1, Math.round(k * 0.28));
        for (var yy = -rad; yy <= rad; yy++) for (var xx = -rad; xx <= rad; xx++) { var X = px0 + xx, Y = py0 + yy; if (X < 0 || Y < 0 || X >= S || Y >= S || xx * xx + yy * yy > rad * rad) continue; gold(0.55 - yy / (rad + 1) * 0.3, 0, c3); blend(out, (Y * S + X) * 4, c3, 1); } }
      for (var s = -1; s <= 1; s += 2) for (var i = 0; i < 12; i++) { var a = Math.PI * (-0.34 + i * 0.058), ax = Math.cos(a) * s, ay = -Math.sin(a) * 1.0, lx = cx + R * ax * -1, lyy = lcy + R * ay + 2.2;
        var side = i % 2 ? 1 : -1, tx = Math.sin(a) * s * -1, tyv = -Math.cos(a) * 1.0, tl = Math.sqrt(tx * tx + tyv * tyv); tx /= tl; tyv /= tl; /* tangent, pointing up the wreath */
        var nx = -tyv * side, ny = tx * side, la = Math.atan2(tyv + ny * 0.9, tx + nx * 0.9), L = 2.3 - i * 0.08, Wd = 0.85 - i * 0.03; lx += nx * 1.0 + tx * 1.1; lyy += ny * 1.0 + tyv * 1.1;
        var bx0 = Math.floor((lx - 2.2) * k), bx1 = Math.ceil((lx + 2.2) * k), by0 = Math.floor((lyy - 2.2) * k), by1 = Math.ceil((lyy + 2.2) * k);
        for (var y3 = Math.max(0, by0); y3 <= Math.min(S - 1, by1); y3++) for (var x3 = Math.max(0, bx0); x3 <= Math.min(S - 1, bx1); x3++) { var dx = x3 / k - lx, dy = y3 / k - lyy, ca = Math.cos(la), sa = Math.sin(la), p = dx * ca + dy * sa, q = -dx * sa + dy * ca;
          var wq = Wd * (1 - Math.pow(p / L, 2)); if (Math.abs(p) > L || Math.abs(q) > wq) continue; var e = Math.abs(q) / (wq + 1e-3); var nrm = 0.95 - e * 0.45 + (q * side > 0 ? -0.2 : 0.15), spec = Math.pow(Math.max(0, 1 - Math.abs((x3 / S) - shine) * 4), 5) * 0.8 * (1 - e); gold(nrm, spec, c3); if (e < 0.12) { c3[0] *= 0.72; c3[1] *= 0.7; c3[2] *= 0.6; }
          blend(out, (y3 * S + x3) * 4, c3, clamp((1 - e) * 5, 0, 1)); } } } }
  /* ---------------- live overlays (browser) ---------------- */
  var STILL = (function () { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } })();
  var MAX_LIVE = 8, FPS = 24, live = typeof Set !== 'undefined' ? new Set() : null, ptr = null, tilt = null, raf = 0, last = 0, listening = false;
  var vis = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (es) { es.forEach(function (e) { var o = e.target._lkx; if (o) { o._vis = e.isIntersecting; if (o._vis) kick(); } }); }) : null;
  var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function (es) { es.forEach(function (e) { place(e.target); }); }) : null;
  function imp(o, k, v) { var st = o.style; if (st.setProperty) st.setProperty(k, v, 'important'); else st[k] = v; }
  function place(c) { var o = c._lkx; if (!o) return; var w = c.offsetWidth, h = c.offsetHeight; o.style.display = w ? '' : 'none'; if (!w) return; /* guest-book-smear (Dec 4 2026): page rules like the guest book's picture-box canvas rule (100% width, !important) hit this overlay too and stretched it across the
   * whole row; inline !important beats any stylesheet rule, so the overlay always sits exactly on its pet */ imp(o, 'left', c.offsetLeft + 'px'); imp(o, 'top', c.offsetTop + 'px'); imp(o, 'width', w + 'px'); imp(o, 'height', h + 'px');
    var cs = root.getComputedStyle ? getComputedStyle(c) : null; if (cs) { o.style.borderRadius = cs.borderRadius; o.style.borderLeftWidth = cs.borderLeftWidth; o.style.borderTopWidth = cs.borderTopWidth; o.style.borderRightWidth = cs.borderRightWidth; o.style.borderBottomWidth = cs.borderBottomWidth; o.style.borderStyle = 'solid'; o.style.borderColor = 'transparent'; o.style.boxSizing = cs.boxSizing; o.style.padding = cs.padding; }
    var dpr = Math.min(2, root.devicePixelRatio || 1), cap = w >= 240 ? 320 : 192, S = Math.max(64, Math.min(cap, Math.round(w * dpr / 32) * 32)); if (o.width !== S) { o.width = o.height = S; o._id = null; o._dirty = 1; } o._pos = c.offsetLeft + ',' + c.offsetTop + ',' + w; }
  function detach(c) { var o = c._lkx; if (!o) return; if (o.parentNode) o.parentNode.removeChild(o); c._lkx = null; if (ro) ro.unobserve(c); if (vis) vis.unobserve(c); if (live) live.delete(c); }
  /** attach(canvas, frame32): called from V2Render.paint for every painted frame. */
  function attach(c, img) { if (!c || c.nodeType !== 1 || typeof document === 'undefined') return; var info = infoOf(img);
    if (!info) { if (c._lkx) detach(c); return; } if (!c.parentNode) return;
    var o = c._lkx; if (!o || !o.isConnected || o.parentNode !== c.parentNode) { if (o) detach(c); o = document.createElement('canvas'); o.className = 'lkx'; o.setAttribute('aria-hidden', 'true');
      o.style.cssText = 'position:absolute!important;pointer-events:none;image-rendering:auto;margin:0!important;padding:0!important;border:0!important;max-width:none!important;max-height:none!important;background:transparent;box-shadow:none;outline:0;'; c.parentNode.insertBefore(o, c.nextSibling); c._lkx = o; o._c = c; o._vis = !vis; place(c); if (ro) ro.observe(c); if (vis) vis.observe(c); if (live) live.add(c); listen(); }
    else if (o._pos !== c.offsetLeft + ',' + c.offsetTop + ',' + c.offsetWidth) place(c);
    if (o._img !== img) { o._img = img; o._info = info; o._dirty = 1; } kick(); }
  function draw(o, t) { var S = o.width; if (!S || !o._img) return; var x = o.getContext('2d'); if (!o._id) o._id = x.createImageData(S, S);
    var p = null; if (!STILL) { var r = o.getBoundingClientRect(); if (ptr && r.width) { var px = (ptr[0] - r.left) / r.width, py = (ptr[1] - r.top) / r.height; if (px > -0.3 && px < 1.3 && py > -0.3 && py < 1.3) p = [clamp(px, 0, 1), clamp(py, 0, 1)]; } if (!p && tilt) p = tilt; }
    render(o._img, o._info, S, STILL ? 1.3 : t, STILL ? false : p, o._id.data); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.putImageData(o._id, 0, 0); o._dirty = 0; }
  /* smooth (Nov 26 2026, play-test: the foil used ~25% CPU on a pet page): a frame budget, like a game keeps decoration off the main thread's
   * busy time. 24 fps while the pointer or a tilt steers the shine (it follows your hand), 12 fps for the slow automatic shimmer (the light
   * band takes ~8 s to cross), and never more than ~8% of the page's time: a slow phone simply gets fewer shimmer frames. Same pixels per frame. */
  var BUDGET = 0.08, cost = 0, steerAt = -1e9;
  function gap(now) { var g = 1000 / (now - steerAt < 1200 ? FPS : FPS / 2); return Math.max(g, cost / BUDGET); }
  function tick(now) { raf = 0; if (!live || (typeof document !== 'undefined' && document.hidden)) return; if (now - last < gap(now)) { raf = requestAnimationFrame(tick); return; } last = now; var t = now / 1000, n = 0, any = false, t0 = (root.performance && performance.now()) || now;
    /* smooth (Nov 26 2026): while the list is scrolling, only overlays that still need their first frame are drawn (the shine pauses for
     * a moment, like a game pausing decoration during a fast pan), and visibility comes from the IntersectionObserver alone: the old
     * getBoundingClientRect fallback ran for every attached overlay on every frame (a forced layout each time; ~1.7 s of a 8 s scroll on
     * a 40,000-pet wallet). */
    var moving = now - scrolledAt < 180;
    live.forEach(function (c) { var o = c._lkx; if (!o || !c.isConnected) { detach(c); return; } if (vis ? !o._vis : !onScreen(o)) return; if (STILL || moving) { if (o._dirty) draw(o, t); if (moving) any = true; return; } if (n < MAX_LIVE || o._dirty) { draw(o, t); n++; any = true; } });
    var spent = ((root.performance && performance.now()) || now) - t0; cost = cost ? cost * 0.8 + spent * 0.2 : spent;
    if (any && !STILL) raf = requestAnimationFrame(tick); }
  var scrolledAt = 0; if (typeof root.addEventListener === 'function') root.addEventListener('scroll', function () { scrolledAt = (root.performance && performance.now()) || Date.now(); }, { passive: true, capture: true });
  function onScreen(o) { var r = o.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < (root.innerHeight || 0) && r.left < (root.innerWidth || 0); }
  function kick() { if (!raf && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(tick); }
  function listen() { if (listening || typeof root.addEventListener !== 'function') return; listening = true;
    root.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; ptr = [e.clientX, e.clientY]; steerAt = (root.performance && performance.now()) || 0; }, { passive: true });
    document.addEventListener('pointerleave', function () { ptr = null; }, { passive: true });
    root.addEventListener('deviceorientation', function (e) { if (e.gamma == null) return; var nt = [0.5 + clamp(e.gamma, -30, 30) / 60, 0.5 + clamp((e.beta || 45) - 45, -30, 30) / 60]; if (!tilt || Math.abs(nt[0] - tilt[0]) + Math.abs(nt[1] - tilt[1]) > 0.01) steerAt = (root.performance && performance.now()) || 0; tilt = nt; }, { passive: true });
    document.addEventListener('visibilitychange', kick); }
  /** bake(frame32, size, t) -> RGBA (size*size*4) still of the realistic effect (token PNGs, GIFs, papers); null when the frame has no looks. */
  function bake(img, size, t) { var info = infoOf(img); if (!info) return null; size = size || 128; var out = new Uint8ClampedArray(size * size * 4); render(img, info, size, t == null ? 1.3 : t, t == null ? [0.42, 0.35] : null, out); return out; }
  /* MYTHIC ELECTRIC OUTLINE (aura5) for bakes (papers PNG / print, GIF, token papers). The live page draws it as CSS layers (js/v2-render.js
   * mythBuild 'aura5' + .mfx-aura5 rules); this is the same recipe in pixels, driven by the same rim (V2Render mythRimOf, per frame) and the same
   * timings: blue-white line (135deg gradient #7fe8ff,#e8fbff 30%,#3fc8ff 55%,#c8f4ff 80%,#5ad6ff), white core thread at .85, blue glow
   * (drop-shadow .35cqw / .9cqw), flicker (mfxFlk5 .9s), crackle (repeating conic, mfxCrk5 .45s steps 3), zap sweep (mfxZap5 5.3s) and 5 jagged arcs
   * (mfxArc5) that hop to rim pixels each cycle (seeded here so a bake is repeatable). One-time pieces (first-show flash, spark burst) are left out. */
  var E5 = [[0, [127, 232, 255]], [0.3, [232, 251, 255]], [0.55, [63, 200, 255]], [0.8, [200, 244, 255]], [1, [90, 214, 255]]];
  function e5col(f) { for (var i = 1; i < E5.length; i++) if (f <= E5[i][0]) { var a = E5[i - 1], b = E5[i], k = (f - a[0]) / (b[0] - a[0]); return [a[1][0] + (b[1][0] - a[1][0]) * k, a[1][1] + (b[1][1] - a[1][1]) * k, a[1][2] + (b[1][2] - a[1][2]) * k]; } return E5[4][1]; }
  function kf(t, P, step) { for (var i = P.length - 1; i >= 0; i--) if (t >= P[i][0]) { if (step || i === P.length - 1) return P[i][1]; var n = P[i + 1], k = (t - P[i][0]) / (n[0] - P[i][0]); return P[i][1] + (n[1] - P[i][1]) * k; } return P[0][1]; }
  function segD(px, py, ax, ay, bx, by) { var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, k = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0, ex = ax + dx * k - px, ey = ay + dy * k - py; return Math.sqrt(ex * ex + ey * ey); }
  function scr(out, o, c, a) { out[o] = 255 - (255 - out[o]) * (1 - c[0] / 255 * a); out[o + 1] = 255 - (255 - out[o + 1]) * (1 - c[1] / 255 * a); out[o + 2] = 255 - (255 - out[o + 2]) * (1 - c[2] / 255 * a); }
  function mix(out, o, c, a) { out[o] += (c[0] - out[o]) * a; out[o + 1] += (c[1] - out[o + 1]) * a; out[o + 2] += (c[2] - out[o + 2]) * a; }
  function electric(out, S, rim, t, seed, sick) { if (!rim) return out; /* sick (zombie-dead-look 2026-10-29): a risen zombie keeps the Mythic aura, but dim and rot-green */
    var sk = function (c) { var l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [Math.round(l * 0.5), Math.round(l * 0.62), Math.round(l * 0.26)]; }, mx = sick ? function (a, o, c, f) { mix(a, o, sk(c), f * 0.45); } : mix, sc = sick ? function (a, o, c, f) { scr(a, o, sk(c), f * 0.4); } : scr; var on = function (x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32 && rim[y * 32 + x]; }, pts = [], p;
    for (p = 0; p < 1024; p++) if (rim[p]) pts.push(p); if (!pts.length) return out; var k = 32 / S, cx = 16, cy = 16;
    var flk = kf(t % 0.9 / 0.9, [[0, 0], [0.12, 0.55], [0.16, 0], [0.41, 0.3], [0.44, 0], [0.7, 0.7], [0.73, 0.1], [0.76, 0]], true);
    var cs = Math.floor(t % 0.45 / 0.15), crot = [0, 127, 251][cs], cop = [0.5, 0.9, 0.35][cs];
    var zt = t % 5.3 / 5.3, zr = zt < 0.25 ? 360 * (zt / 0.25) * (zt / 0.25) * (3 - 2 * zt / 0.25) : 360, zop = kf(zt, [[0, 0], [0.03, 1], [0.22, 1], [0.25, 0], [1, 0]]);
    var g1 = 0.35 / 100 * 32, g2 = 0.9 / 100 * 32;
    for (var py = 0; py < S; py++) { var Y = (py + 0.5) * k, iy = Y | 0; for (var px = 0; px < S; px++) { var X = (px + 0.5) * k, ix = X | 0, o = (py * S + px) * 4;
        if (on(ix, iy)) { var u = px / S, v = py / S; mx(out, o, e5col(clamp((u + v) / 2, 0, 1)), 1);
          var cxp = ix + 0.5, cyp = iy + 0.5, dc = Math.sqrt((X - cxp) * (X - cxp) + (Y - cyp) * (Y - cyp)) - 0.1;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if ((!dx && !dy) || !on(ix + dx, iy + dy)) continue; if (dx && dy && (on(ix + dx, iy) || on(ix, iy + dy))) continue; dc = Math.min(dc, segD(X, Y, cxp, cyp, cxp + dx, cyp + dy) - 0.1); }
          if (dc < 0.04) mx(out, o, [255, 255, 255], 0.85 * clamp((0.04 - dc) / 0.08 + 0.5, 0, 1));
          if (flk) sc(out, o, [223, 248, 255], flk);
          var ang = (Math.atan2(X - cx, cy - Y) * 57.2958 + 720 - crot) % 23, cr = ang < 9 || ang > 13 ? 0 : 0.95 * (1 - Math.abs(ang - 11) / 2); if (cr) sc(out, o, [255, 255, 255], cr * cop);
          if (zop) { var za = (Math.atan2(X - cx, cy - Y) * 57.2958 + 720 - zr) % 360, zw = za < 300 ? 0 : za < 335 ? 0.7 * (za - 300) / 35 : za < 350 ? 0.7 + 0.3 * (za - 335) / 15 : za < 357 ? 1 : (360 - za) / 3; if (zw) mx(out, o, za < 340 ? [150, 235, 255] : [255, 255, 255], zw * zop); }
        } else { var bd = 9; for (var yy = iy - 1; yy <= iy + 1; yy++) for (var xx = ix - 1; xx <= ix + 1; xx++) if (on(xx, yy)) { var ddx = Math.max(xx - X, 0, X - xx - 1), ddy = Math.max(yy - Y, 0, Y - yy - 1); bd = Math.min(bd, Math.sqrt(ddx * ddx + ddy * ddy)); }
          if (bd < 2) { sc(out, o, [140, 230, 255], 0.95 * Math.exp(-bd * bd / (2 * g1 * g1))); sc(out, o, [60, 170, 255], 0.55 * Math.exp(-bd * bd / (2 * g2 * g2))); } } } }
    for (var a = 0; a < 5; a++) { var d = 0.9 + hash(a, seed + 71) * 1.4, w0 = hash(a, seed + 73) * 1.2, tt = t - w0; if (tt < 0) continue; var cyc = Math.floor(tt / d), ph = tt / d - cyc;
      var op = kf(ph, [[0, 1], [0.08, 0.3], [0.12, 1], [0.24, 0.6], [0.28, 0]], true); if (!op) continue;
      var h = function (n) { return hash(a * 131 + n, seed * 7 + cyc * 17 + 5); }, gp = pts[Math.floor(h(1) * pts.length)], bx = (gp & 31) + 0.5, by = (gp >> 5) + 0.5, U = 22 / 100 * 32 / 10;
      var an = h(2) * 6.283, L = 5 + h(3) * 2.5, n = 4 + Math.floor(h(4) * 3), V = [];
      for (var q = 0; q <= n; q++) V.push([bx + (-Math.cos(an) * L / 2 + Math.cos(an) * L * q / n + (q && q < n ? (h(10 + q) - 0.5) * 2.4 : 0)) * U, by + (-Math.sin(an) * L / 2 + Math.sin(an) * L * q / n + (q && q < n ? (h(20 + q) - 0.5) * 2.4 : 0)) * U]);
      var x0 = Math.max(0, Math.floor((bx - 4.5) / k)), x1 = Math.min(S - 1, Math.ceil((bx + 4.5) / k)), y0 = Math.max(0, Math.floor((by - 4.5) / k)), y1 = Math.min(S - 1, Math.ceil((by + 4.5) / k));
      for (py = y0; py <= y1; py++) for (px = x0; px <= x1; px++) { X = (px + 0.5) * k; Y = (py + 0.5) * k; o = (py * S + px) * 4; var sd = 9; for (q = 0; q < n; q++) sd = Math.min(sd, segD(X, Y, V[q][0], V[q][1], V[q + 1][0], V[q + 1][1]));
        var aw = 0.85 / 2 * U, cw = 0.4 / 2 * U; if (sd < aw + 1.2) { sc(out, o, [159, 234, 255], op * 0.9 * Math.exp(-Math.pow(Math.max(0, sd - aw) / (0.4 / 100 * 32 + 0.15), 2))); sc(out, o, [70, 180, 255], op * 0.8 * Math.exp(-Math.pow(Math.max(0, sd - aw) / (0.9 / 100 * 32 + 0.3), 2)));
          if (sd < aw) mx(out, o, sd < cw ? [255, 255, 255] : [127, 220, 255], op * clamp((aw - sd) / (k * 0.75), 0, 1)); } } }
    return out; }
  /** compose(frame32, S, t, ptr, out): the full baked picture of a pet frame: looks (when worn, else the nearest-scaled sprite) + the Mythic electric
   *  outline when V2Render tagged the frame (V2Looks.myth hook set by js/v2-render.js). Every bake (papers, GIF, token papers) goes through this. */
  function compose(img, S, t, ptr, out) { var info = infoOf(img), native=img.rareScene||img,nativeN=native.width||32,d = native.data, my = API.myth ? API.myth(img) : null; out = out || new Uint8ClampedArray(S * S * 4);
    if (info) render(img, info, S, t, ptr, out); else for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { var si = (((y * nativeN / S) | 0) * nativeN + ((x * nativeN / S) | 0)) * 4, o = (y * S + x) * 4; out[o] = d[si]; out[o + 1] = d[si + 1]; out[o + 2] = d[si + 2]; out[o + 3] = 255; }
    if (my) electric(out, S, my.rim, t, my.seed || 0, my.sick); return out; }
  function hasFx(img) { return !!(infoOf(img) || (API.myth && API.myth(img))); }
  function bakeAll(img, size, t) { if (!hasFx(img)) return null; return compose(img, size || 128, t == null ? 1.3 : t, t == null ? [0.42, 0.35] : null); }
  var API = root.V2Looks = { addIce: addIce, attachInfo: attachInfo, info: infoOf, carry: carry, attach: attach, detach: detach, render: render, bake: bake, STILL: STILL, electric: electric, compose: compose, hasFx: hasFx, bakeAll: bakeAll, myth: null };
})(typeof window !== 'undefined' ? window : this);
