/* wallet-scenes (Dec 29 2026): the small moving pixel scene of each place across the top of its burn windows (js/wallet-look.js draws them).
 * Pixel art, so it keeps its own colours (data/palette.json "art").
 *   window.WalletScenes[place](r, f, o)   r(x, y, w, h, colour) one box, f = frame (8 a second). 180 x 44.
 * o (Dec 29 2026, Jake tapped "Pets that react"): o.s = 'idle' the player reads | 'sign' the wallet is asking | 'sent' the burn is on its way,
 *   o.t = frames since that began, o.n = how many of the player's pets this burn is about, o.kind = what the burn does (home and cemetery),
 *   o.name = the first pet's name, o.top = its empty rows above its head (a hatchling is short), o.pet(i, x, y, { flip, mod: 'ghost' | 'dark', scale, alpha, clip: [x, y, w, h] }) draws pet i (32 x 32),
 *   o.move(dx) shakes everything drawn after it. A burn with no pet of its own draws a frog.
 * NEVER show a result in 'sent' (an egg, a winner, a prize, the risen pet's stats): only the next Bitcoin block decides it. */
(function (root) {
  'use strict';
  var W = 180, H = 44, HALF = Math.PI * 2;
  function rnd(i) { var v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }
  function stars(r, f, n, h) { for (var i = 0; i < n; i++) { if (((f >> 1) + i * 3) % 14 === 0) continue; r(Math.floor(rnd(i) * W), Math.floor(rnd(i + 90) * h), 1, 1, i % 4 ? '#8f8ab8' : '#fff'); } }
  function flame(r, x, y, f) { var k = (f >> 1) % 3; r(x, y + 2, 3, 3, '#ff6a2a'); r(x + 1 - (k === 1 ? 1 : 0), y + (k === 2 ? 1 : 0), 1 + (k === 0 ? 1 : 0), 4, '#ffd24a'); }
  function art(r, x, y, rows, pal, z) { z = z || 1; rows.forEach(function (s, j) { for (var i = 0; i < s.length; i++) if (pal[s[i]]) { var a = Math.round(i * z), b = Math.round(j * z); r(x + a, y + b, Math.round((i + 1) * z) - a, Math.round((j + 1) * z) - b, pal[s[i]]); } }); }
  function burst(r, x, y, t, n, cols) { for (var i = 0; i < n; i++) { var a = i / n * HALF, d = 3 + t * 2.4 * (0.6 + rnd(i) * 0.6); r(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.6), 2, 2, cols[i % cols.length]); } }
  function twinkle(r, x, y, c) { r(x, y - 2, 1, 5, c); r(x - 2, y, 5, 1, c); }
  function bob(f, k) { return ((f + (k || 0)) >> 2) % 2; }
  var EGG = ['..kkk..', '.kwwwk.', 'kwwgwwk', 'kwgwwwk', 'kwwwwgk', 'kwwgwwk', '.kwwwk.', '..kkk..'];
  var HEART = ['.pp.pp.', 'ppppppp', 'ppppppp', '.ppppp.', '..ppp..', '...p...'];
  var MINI = ['.p.p.', 'ppppp', '.ppp.', '..p..'];
  var HAND = ['g..g..g.', 'g.gg.gg.', 'ggggggg.', '.gggggg.', '..gggg..', '..gggg..', '..grgg..', '..gggg..', '..gggg..', '..gggg..', '..gggg..', '..gggg..', '..gggg..', '..gggg..', '..grgg..', '..gggg..'];
  var KEEPER = ['....ggg.', '...ggggg', '..kkkkk.', '.wwkwwkk', 'wwwwwwkk', 'k.wwwkk.', '..rrrr..', '.rrrrrr.', '.rrrrrr.', '.rrrrrr.', '.rrrrrr.'];
  var BURGER = ['..bbbbbbb..', '.bbbwbbwbb.', 'bbbbbbbbbbb', 'ggggggggggg', 'mmmmmmmmmmm', 'yyyyyyyyyyy', 'bbbbbbbbbbb', '.bbbbbbbbb.'];
  var BURGERC = { b: '#e0903a', w: '#fff3d6', g: '#5cd65a', m: '#6b2f1a', y: '#ffd24a' };
  function hearts(r, f, x, w, top) { for (var i = 0; i < 5; i++) { var u = (f + i * 7) % 28; art(r, Math.round(x + (i + 0.5) * w / 5 + Math.sin(i * 2 + f / 4) * 3) - 3, top + 24 - u, i % 2 ? HEART : MINI, { p: i % 2 ? '#ff3b6b' : '#ff8aa8' }); } }

  /** @type {Record<string, any>} */ var SCENES = {
    /* the pet on its lily pad. kind: hatch = eggs that shake, feed = a burger comes over the water, bye = it leaves with its bundle */
    home: function (r, f, o) { var s = o.s, t = o.t, i, sent = s === 'sent', q = f >> 1; r(0, 0, W, H, '#0c2a22'); r(0, 12, W, 32, '#12382a');
      for (i = 0; i < 13; i++) { var tx = i * 15 - 3; r(tx + 4, 4 + i % 3 * 2, 2, 24, '#0a1f18'); r(tx, 1 + i % 3 * 3, 10, 7, '#174a34'); }
      r(0, 30, W, 14, '#1f5f54'); for (i = 0; i < 14; i++) r((i * 17 + q) % W, 32 + i % 4 * 3, 6, 1, '#3a8f7c');
      [[12, 34], [38, 38], [136, 37], [160, 33]].forEach(function (p) { r(p[0], p[1], 16, 2, '#3ddc84'); r(p[0] + 2, p[1] + 2, 12, 1, '#1d8a50'); });
      r(66, 33, 48, 4, '#3ddc84'); r(70, 37, 40, 2, '#1d8a50');
      if (o.kind === 'hatch') [[16, 0], [42, 5], [132, 9], [158, 3]].forEach(function (e, j) { var x = e[0], y = [27, 31, 30, 26][j], sh = s === 'idle' ? (q + e[1]) % 12 === 0 ? 1 : 0 : (f + j) % 2; if (sent) y -= [0, 1, 2, 1][(f + j * 2 >> 1) % 4];
        if (sent) { r(x - 1, y - 1, 9, 10, (f + j) % 8 < 4 ? '#ffb23a' : '#ff7a2e'); } art(r, x + sh, y, EGG, { k: '#0a140d', w: '#fff3d6', g: j % 2 ? '#ff9ad5' : '#7dd3ff' }); if (s === 'sign' && (f + j * 3) % 6 < 2) twinkle(r, x + 9, y, '#fff'); });
      var bye = o.kind === 'bye' && sent, y = 3, x = 74; if (s === 'sign') y -= bob(f * 2); else if (sent && !bye) y -= [0, 2, 3, 2][t % 8 > 3 ? 0 : t % 4];
      if (bye) { x += t * 4; y -= t % 4 < 2 ? 0 : 3; } if (x < W) { o.pet(0, x, y); if (bye) { r(x - 6, y + 12, 14, 1, '#7a4a2c'); r(x - 11, y + 11, 7, 7, '#e23a2e'); r(x - 10, y + 13, 2, 2, '#fff'); } } else if (f % 8 < 6) word(r, 'BYE', 80, 18, '#eaff7a');
      if (o.kind === 'feed') { var bx = sent ? Math.max(109, 172 - t * 4) : 160; if (bx > 109 || !sent) r(bx - 3, 33, 17, 2, '#8a5a30'); art(r, bx, 25 - (sent && bx > 109 ? t % 2 : 0), BURGER, BURGERC); }
      if (sent && !bye) { if (t < 6) burst(r, 90, 20, t, 12, ['#eaff7a', '#ffd24a', '#fff']); if (o.kind === 'feed' && t > 14) hearts(r, f, 70, 40, 4); }
      for (i = 0; i < 9; i++) if ((q + i * 2) % 7 > 2) { var fx = 10 + i * 20 + q % 3, fy = 8 + i % 3 * 5; if (s === 'sign') { fx = Math.round(90 + Math.cos(f / 7 + i * 0.7) * 26); fy = Math.round(18 + Math.sin(f / 7 + i * 0.7) * 13); } r(fx, fy, s === 'sign' ? 2 : 1, s === 'sign' ? 2 : 1, '#eaff7a'); } },

    /* they lean in, walk through the door, and the sign flips to FULL */
    motel: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', gone = sent && t >= 14, rock = gone && f % 2 ? 1 : 0, two = o.n !== 1, i; r(0, 0, W, H, '#0b0920'); stars(r, f, 34, 22); r(0, 38, W, 6, '#2b2937'); r(0, 38, W, 1, '#3d3a4c');
      r(122, 12 - rock, 58, 27 + rock, '#e79fb6'); r(118, 9 - rock, 62, 4, '#5a3348'); r(158, 18, 17, 21, sent && !gone ? '#1a0c12' : '#2e8b8a'); if (!sent || gone) r(171, 28, 1, 2, '#ffd24a');
      r(127, 18, 26, 13, gone ? (f % 6 < 3 ? '#7a1f58' : '#a02a70') : '#ffe27a'); r(140, 18, 1, 13, '#7a4a2c'); r(125, 31, 30, 2, '#7a4a2c');
      if (gone) { r(127, 18, 26, 3, '#d0508f'); r(161, 24, 11, 6, '#fff3d6'); r(162, 26, 9, 1, '#e23a2e'); r(163, 28, 7, 1, '#e23a2e'); } else art(r, 129, 20, KEEPER, { g: '#4fae4a', k: '#111', w: '#fff', r: '#e23a2e' });
      var on = f % 46 > 1; r(8, 19, 2, 20, '#4a4a58'); r(3, 2, 58, 17, '#1a1730'); r(3, 2, 58, 1, '#ff4fd8'); r(3, 18, 58, 1, '#ff4fd8'); word(r, 'GOOBY\'S', 11, 4, on ? '#ff5fd8' : '#6a2a5e');
      if (gone) word(r, 'FULL', 20, 12, f % 8 < 6 ? '#ff4a52' : '#5a1a22'); else word(r, 'VACANCY', 11, 12, f % 16 < 12 ? '#7dff5a' : '#2c5a24');
      if (!gone) { var a = 54, b = 88, ay = 9, by = 9; if (s === 'sign') { a += Math.min(3, t); b -= Math.min(3, t); ay -= bob(f); by -= 1 - bob(f); } else if (sent) { a = 57 + t * 8; b = 85 + t * 8; ay -= t % 2 ? 2 : 0; by -= t % 2 ? 0 : 2; }
        var C = sent ? [0, 0, 173, H] : null; if (two) { if (a < 156) o.pet(0, a, ay, { clip: C }); if (b < 156) o.pet(1, b, by, { flip: 1, clip: C }); if (s === 'sign' || (s === 'idle' && f % 32 > 22)) art(r, 84, s === 'sign' ? 1 + bob(f) : 4, HEART, { p: f % 6 < 3 ? '#ff3b6b' : '#ff8aa8' }); } else { a = sent ? 72 + t * 7 : 72; if (a < 156) o.pet(0, a, ay, { clip: C }); } }
      else hearts(r, f, 122, 48, 4); },

    /* two fighters; sent = a dust cloud. Who wins is the block's business */
    circus: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', q = f >> 1, i, wild = s === 'idle' ? 9 : 3; r(0, 0, W, 25, '#2a2138');
      for (i = 0; i < 80; i++) { var row = i % 4, up = (q + i) % wild === 0 ? 1 : 0, cx = (i * 9 + row * 2) % W; r(cx, 3 + row * 5 - up, 2, 3, ['#ff5c5c', '#5cd6ff', '#ffc451', '#6be08a', '#fff'][i * 7 % 5]); r(cx, 2 + row * 5 - up, 2, 1, '#f0c49a'); }
      [0, 58, 118, 176].forEach(function (x) { r(x, 0, 4, 25, '#d8d0c0'); }); r(0, 25, W, 19, '#c99a5c'); r(0, 25, W, 1, '#6b4a26'); for (i = 0; i < 34; i++) r(Math.floor(rnd(i + 5) * W), 27 + Math.floor(rnd(i + 40) * 16), 2, 1, '#a87a42');
      [14, 163].forEach(function (x) { r(x + 1, 24, 1, 14, '#5a3a1c'); flame(r, x, 19, f + x); });
      var hit = sent && t >= 5, a = 40, b = 108; if (s === 'sign') { a = 40 + Math.min(12, t * 2); b = 108 - Math.min(12, t * 2); } else if (sent) { a = 52 + t * 4; b = 96 - t * 4; }
      if (!hit) { o.pet(0, a, 8 - (s === 'sign' ? bob(f * 2) : bob(f))); o.pet(1, b, 8 - (s === 'sign' ? 1 - bob(f * 2) : bob(f, 3)), { flip: 1, mod: o.n > 1 ? null : 'dark' });
        if (s === 'sign') { for (i = 0; i < 9; i++) { r(85 + i, 8 + i, 2, 1, '#eaf2ff'); r(94 - i, 8 + i, 2, 1, '#c8d4ea'); } if (f % 4 < 2) twinkle(r, 90, 12, '#fff7b0'); } else if (!sent) { word(r, 'VS', 85, 10, '#ffcb4d'); } }
      else { for (i = 0; i < 14; i++) { var an = i / 14 * HALF + f / 5, rx = 17 + (i % 3) * 3; r(Math.round(84 + Math.cos(an) * rx), Math.round(21 + Math.sin(an) * 9), 12, 9, i % 2 ? '#e8d2a8' : '#fff3d6'); } r(74, 16, 32, 17, '#fff3d6');
        for (i = 0; i < 5; i++) { var k = (f + i * 5) % 10, ab = i / 5 * HALF + (f / 10 | 0); r(Math.round(90 + Math.cos(ab) * (14 + k * 3)), Math.round(23 + Math.sin(ab) * (8 + k * 1.6)), 3, 3, ['#ff5c5c', '#ffd24a', '#5cd6ff'][i % 3]); }
        if (f % 8 < 6) word(r, '?!', 85, 22, '#a8302e'); var e = f % 6 < 3 ? 0 : 3; o.pet(0, 52 + e, 13, { scale: 0.5, clip: [0, 0, 74, H] }); o.pet(1, 112 - e, 13, { scale: 0.5, flip: 1, mod: o.n > 1 ? null : 'dark', clip: [106, 0, 74, H] }); } },

    /* the pet at the prize wheel; it spins up while the wallet asks and becomes a ? once sent */
    rare: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', q = f >> 1, i, j, x, y; r(0, 0, W, H, '#2c0f52'); for (i = 0; i < 60; i++) r(i * 9 % W + (i / 20 | 0) * 4, 4 + (i / 20 | 0) * 10, 2, 2, '#3d1a6e'); for (i = 0; i < 30; i++) for (j = 0; j < 2; j++) r(i * 6, 36 + j * 4, 6, 4, (i + j) % 2 ? '#f0e8ff' : '#1a0a30'); r(0, 35, W, 1, '#e8b33a');
      [8, 26, 90, 160].forEach(function (x, k) { r(x, 8, 13, 17, '#e8b33a'); r(x + 1, 9, 11, 15, ['#5cd68a', '#4a90ff', '#b07cff', '#ff5c7a'][k]); r(x + 4, 13, 5, 6, '#1a0a30'); if ((q + k * 3) % 12 === 0) twinkle(r, x + 6, 15, '#fff'); });
      var C = ['#ff3b5c', '#ffc93c', '#3ddc84', '#4a90ff', '#b07cff', '#20b8a8'], sp = s === 'idle' ? f / 12 : s === 'sign' ? f / 3 : f * 1.7, cx = 131, cy = 21; r(cx - 2, 36, 5, 5, '#8a5a30'); r(cx - 9, 40, 19, 3, '#6b4526');
      for (y = -17; y <= 17; y++) for (x = -17; x <= 17; x++) { var d = x * x + y * y; if (d > 300) continue; var c = d > 246 ? ((Math.floor(Math.atan2(y, x) * 4) + q) % 2 ? '#fff3d6' : '#e8b33a') : d < (sent ? 40 : 9) ? '#fff3d6' : C[(Math.floor(((Math.atan2(y, x) / Math.PI + 1) * 6 + sp) % 12) + 12) % 6]; r(cx + x, cy + y, 1, 1, c); }
      r(cx - 1, 1 + (s !== 'idle' ? f % 2 : 0), 3, 5, '#fff'); r(cx, 6, 1, 1, '#fff'); if (sent) word(r, '?', cx - 1, cy - 2, f % 6 < 3 ? '#a8302e' : '#2c0f52');
      o.pet(0, 50, 5 - (sent ? [0, 2, 3, 2][t % 4] : s === 'sign' ? bob(f * 2) : bob(f)));
      if (sent) for (i = 0; i < 12; i++) { x = Math.floor(rnd(i + 3) * W); y = (f * 2 + i * 11) % 48 - 4; r(x, y, f + i & 2 ? 3 : 1, 3, '#ffc93c'); } },

    /* the pet on the counter; sent = boxed up, SENT stamped on it. Not SOLD: that is the block's word */
    spam: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', i, k, q; r(0, 0, W, H, '#170f30'); stars(r, f, 16, 12); for (i = 0; i < 12; i++) { var h = 16 + Math.floor(rnd(i + 2) * 20), x = i * 15; r(x, H - h, 14, h, i % 2 ? '#2a1f52' : '#221845'); for (k = 0; k < h / 5 - 1; k++) for (q = 0; q < 3; q++) r(x + 2 + q * 4, H - h + 2 + k * 5, 2, 2, rnd(i * 31 + k * 7 + q + Math.floor((f + i * 9) / 52)) > 0.45 ? '#ffd166' : '#3a2f66'); }
      var on = f % 38 > 1; r(4, 4, 44, 26, '#d62028'); r(5, 5, 42, 24, '#0e0b14'); word(r, 'SPAM', 15, 10, on ? '#ff4a52' : '#6a1a1e'); word(r, 'CITY', 15, 19, '#fafaf5');
      art(r, 138, 6 - (s === 'sign' ? bob(f * 2) : 0), ['..rrrrrrr...', '.rrrrrrrrr..', '.rrrrrrrrrrr', '.ssssssss...', '.swkssswk...', '.ssssssss...', '.sooooos....', '..owwwo.....', '..ooooo.....', '...ooo......', 'nnnnnnnnnn..', 'nnnnnnnnnn..', 'nnnnnnnnnn..'], { r: '#e0262e', s: '#eebf98', w: '#fff', k: '#1b1b30', o: '#c8662a', n: '#27325c' }, 2);
      r(56, 34, 124, 10, '#6b3f22'); r(56, 34, 124, 2, '#9a6236'); for (i = 0; i < 5; i++) r(136 + i * 8, 37, 5, 7, ['#ffc93c', '#5cd6ff', '#b07cff', '#3ddc84', '#ff5c7a'][i]);
      var dn = sent ? Math.min(30, t * 4) : 0, box = sent || !o.n; if (o.n && dn < 30) o.pet(0, 76, 3 + dn - (s === 'sign' ? bob(f * 2) : bob(f)), { clip: [60, 0, 70, 34] });
      if (!sent && o.n) { r(108, 26, 14, 8, '#fff3d6'); r(110, 28, 10, 1, '#d62028'); r(110, 31, 7, 1, '#7a5a30'); }
      if (box) { var up = sent ? Math.min(20, t * 4) : 16, wob = sent && t < 14 ? t % 2 : 0; r(74 + wob, 34 - up, 36, up, '#c8904a'); r(74 + wob, 34 - up, 36, 1, '#e8b87a'); r(90 + wob, 34 - up, 4, up, '#e8d29a'); if (sent && t > 7) { r(72 + wob, 12, 40, 4, '#a87032'); r(72 + wob, 12, 40, 1, '#e8b87a'); }
        if (sent && t > 11) { r(77, 20, 30, 10, '#fff3d6'); r(77, 20, 30, 1, '#d62028'); r(77, 29, 30, 1, '#d62028'); word(r, 'SENT', 81, 23, '#d62028'); } if (sent && t > 11 && t < 16) burst(r, 92, 24, t - 11, 12, ['#ffd24a', '#fff']); }
      if (s === 'sign') { i = f % 16; r(124 - i, 30 - Math.round(Math.sin(i / 16 * Math.PI) * 9), 4, 4, '#ffd24a'); r(125 - i, 31 - Math.round(Math.sin(i / 16 * Math.PI) * 9), 1, 2, '#a87a22'); } },

    /* pet against dragon; sent = one leap, POW. No damage number: the block works that out */
    raid: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', q = f >> 1, i, h, hit = sent && t >= 7 && t < 14; r(0, 0, W, H, '#2a0c08'); for (i = 0; i < 30; i++) { h = 8 + Math.floor(rnd(i) * 18); r(i * 6, 36 - h, 6, h, '#3b140c'); } r(0, 34, W, 10, '#ff6a2a'); for (i = 0; i < 26; i++) r((i * 10 + q) % W, 36 + i % 4 * 2, 5, 1, '#ffd24a'); r(22, 33, 52, 5, '#5a2a1c'); r(26, 38, 44, 3, '#3b140c');
      var shy = hit ? (f % 2 ? 2 : -2) : 0; art(r, 116 + shy + (hit ? 4 : 0), 3 + bob(f, 2), ['g......................g', 'gg....................gg', '.gg.......dd.dd......gg.', '.ggg....dddddddd....ggg.', '..gggg.dddddddddd.gggg..', '..ggggddyyddddyyddgggg..', '...gggddkyddddkyddggg...', '....ggddddddddddddgg....', '.....gddnddddddnddg.....', '......dddddddddddd......', '......dwdwdwdwdwdd......', '.......kkkkkkkkkk.......', '......dwdwdwdwdwdd......', '.......dddddddddd.......'], { g: '#7a1f14', d: hit && f % 2 ? '#ff8a6a' : '#c8381e', y: s === 'sign' && f % 4 < 2 ? '#fff' : '#ffe27a', k: '#150402', n: '#5a1208', w: '#fff3d6' }, 2.4);
      var x = 30, y = 7 - bob(f); if (s === 'sign') { x = 26 + f % 2; for (i = 0; i < 10; i++) { h = (f + i * 3) % 12; r(28 + i * 4, 33 - h * 3, 2, 3, i % 2 ? '#ffd24a' : '#fff7b0'); } } else if (sent && t < 7) { x = 30 + t * 9; y = 7 - Math.round(Math.sin(t / 7 * Math.PI) * 6); } else if (sent && t < 14) { x = 93 - (t - 7) * 9; y = 7 - Math.round(Math.sin((t - 7) / 7 * Math.PI) * 8); } else if (sent) y = 7 - [0, 2, 3, 2][t % 8 > 3 ? 0 : t % 4]; o.pet(0, x, y);
      if (hit) { burst(r, 118, 20, t - 7, 16, ['#fff', '#ffd24a', '#ff6a2a']); r(98, 3, 26, 11, '#ffd24a'); word(r, 'POW', 102, 6, '#a8302e'); }
      else if (!sent || t > 20) { var L = f % 28; if (L < 14 && s !== 'sign') for (i = 0; i < 5; i++) { var fx = 118 - L * 3 - i * 5; if (fx > 74) r(fx, 27 + (i + f) % 3, 4, 3, i % 2 ? '#ffd24a' : '#ff6a2a'); } } for (i = 0; i < 12; i++) r(Math.floor(rnd(i + 60) * W), 33 - (q + i * 4) % 33, 1, 1, '#ffb24a'); },

    /* pack on, then off over the hills. Home time and loot come with the blocks */
    quests: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', q = f >> 1, i, h; r(0, 0, W, H, '#5fb7e8'); r(0, 0, W, 11, '#7ccbf2'); [[(q >> 1) % 200 - 20, 5], [((q / 3 | 0) + 90) % 210 - 20, 9]].forEach(function (c) { r(c[0], c[1], 16, 3, '#fff'); r(c[0] + 4, c[1] - 2, 8, 2, '#fff'); });
      for (i = 0; i < 60; i++) { h = 9 + Math.round(7 * Math.sin(i / 5) + 4 * Math.sin(i / 2.3)); r(i * 3, 32 - h, 3, h, '#4a7f9a'); if (h > 15) r(i * 3, 32 - h, 3, 3, '#f4fbff'); } r(0, 31, W, 13, '#4f9a4a'); r(0, 31, W, 1, '#7cc86a'); for (i = 0; i < 26; i++) { r(i * 7, 38 - Math.round(i / 5), 5, 2, '#e8d29a'); }
      r(24, 14, 2, 24, '#6b4526'); r(8, 6, 35, 15, '#8a5a30'); r(9, 7, 33, 13, '#e8d29a'); word(r, sent && t > 8 ? 'AWAY' : 'QUEST', sent && t > 8 ? 14 : 11, 11, '#6b4526'); r(163, 13, 2, 23, '#6b4526'); r(165, 13 + (f % 8 < 4 ? 0 : 1), 12, 7, '#e23a2e');
      var x = 60, y = 7, z = 1, pack = s !== 'idle'; if (s === 'sign') y -= bob(f * 2); else if (sent) { x = 60 + t * 3.6; z = Math.max(0.35, 1 - t * 0.025); y = 38 - t * 0.12 - 31 * z - (t % 4 < 2 ? 0 : 2); }
      if (x < 156) { x = Math.round(x); y = Math.round(y); if (pack && z > 0.6) { r(x - 1, y + 13, Math.round(9 * z), Math.round(11 * z), '#a8302e'); r(x, y + 15, Math.round(6 * z), 2, '#ffd24a'); } o.pet(0, x, y, { scale: z }); } else if (f % 16 < 10) { twinkle(r, 164, 10, '#fff'); }
      if (s === 'sign' && f % 6 < 4) { word(r, '!', 94, 6, '#e23a2e'); } },

    /* the pet's ghost waits behind its stone; sent = lightning, it is pulled down, hands and eyes. kind 'zombie': one that is up already */
    cemetery: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', zom = o.kind === 'zombie', bolt = sent && (t === 1 || t === 2 || t === 5), i, x, y; r(0, 0, W, H, bolt ? '#6a6aa8' : '#0d0a1a'); if (!bolt) stars(r, f, 30, 26); o.move(sent && t < 12 ? (t % 2 ? 1 : -1) : s === 'sign' && f % 4 === 0 ? 1 : 0);
      for (y = -8; y <= 8; y++) for (x = -8; x <= 8; x++) if (x * x + y * y < 66 && (x + 4) * (x + 4) + (y + 2) * (y + 2) > 50) r(156 + x, 12 + y, 1, 1, '#ffeeb8'); for (i = 0; i < 46; i++) r(i * 4, 27, 1, 10, '#262235'); r(-2, 29, W + 4, 1, '#262235');
      if (bolt) [96, 92, 97, 90, 94, 88, 91].forEach(function (b, k) { r(b, k * 4, 3, 5, '#fff'); r(b - 1, k * 4 + 1, 1, 3, '#cfe8ff'); }); r(-2, 36, W + 4, 8, '#16301f'); r(-2, 36, W + 4, 1, '#24502f');
      [[10, 22], [34, 25], [130, 24], [152, 26]].forEach(function (g) { r(g[0] + 1, g[1], 11, 1, '#a9a7c0'); r(g[0], g[1] + 1, 13, 36 - g[1], '#8a88a4'); r(g[0] + 6, g[1] + 3, 1, 5, '#2a2838'); r(g[0] + 4, g[1] + 4, 5, 1, '#2a2838'); });
      [54, 123].forEach(function (cx) { r(cx, 32, 3, 6, '#e8e0c8'); if (s !== 'idle') flame(r, cx, 26, f + cx); else if (f % 9 < 8) r(cx + 1, 30, 1, 2, '#ffd24a'); });
      var nm = fit(o.name), sw = Math.max(37, nm.length * 6 + 7), sx = 90 - (sw >> 1);
      var up = Math.min(18, Math.max(0, (o.top || 0) - 1)); /* a short pet stands higher behind the stone, so its face shows */
      function stone() { r(sx + 1, 24, sw - 2, 1, '#c8c6dc'); r(sx, 25, sw, 14, '#8a88a4'); r(sx, 25, 1, 14, '#c8c6dc'); r(sx + sw - 1, 25, 1, 14, '#5e5c78'); if (nm) word(r, nm, 90 - (nm.length * 6 - 2 >> 1), 28, '#1c1a2a'); else { r(89, 27, 2, 8, '#2a2838'); r(86, 29, 8, 2, '#2a2838'); } r(82, 35, 16, 1, '#5e5c78'); }
      if (zom) { y = s === 'sign' ? 6 - bob(f * 2) : 7 - bob(f); if (sent) y = 5; o.pet(0, 74, y, { mod: bolt ? 'dark' : null }); if (sent) { for (i = 0; i < 16; i++) r(66 + i * 3, 37 - (i * 5 + f * 2) % 30, 1, 2, i % 2 ? '#7dff5a' : '#c8ff9a'); if (t < 8) burst(r, 90, 20, t, 14, ['#7dff5a', '#fff']); } r(68, 38, 44, 2, '#0b1a10'); }
      else if (!sent) { o.pet(0, 74, (s === 'sign' ? 3 - f % 2 : 9) - up - [0, 1, 2, 3, 3, 3, 2, 1][s === 'sign' ? 0 : (f >> 1) % 8], { mod: 'ghost', clip: [58, 0, 64, 25] }); stone(); }
      else { if (t < 7) o.pet(0, Math.round(74 + t * 1.5), 4 + t * 4, { mod: 'ghost', scale: 1 - t * 0.09, alpha: 1 - t / 8, clip: [40, 0, 100, 36] }); if (t >= 9) o.pet(0, 74, Math.max(4, 22 - (t - 9) * 3) - up + (t % 8 < 4 ? 0 : 1), { mod: 'dark', clip: [58, 0, 64, 25] }); stone();
        if (t >= 5) { r(sx - 5, 38, sw + 10, 6, '#120a14'); for (i = 0; i < 9; i++) r(sx - 2 + i * 5, 38 + (i * 7 + f) % 4, 3, 1, '#5cff6a'); for (i = 0; i < 14; i++) r(Math.round(sx - 5 + i * 3.4), 37 - (i * 5 + f * 2) % 12, 1, 1, i % 2 ? '#7dff5a' : '#c8ff9a'); if (t >= 8) { var hh = Math.min(16, (t - 7) * 4) + (t > 12 ? (f % 4 < 2 ? 1 : 0) : 0); [[sx - 8, 0], [sx + sw + 1, 3]].forEach(function (h) { art(r, h[0], 42 - hh + h[1], HAND.slice(0, Math.max(0, hh - h[1])), { g: '#7dc36a', r: '#c3122f' }); }); }
          if (t < 16) for (i = 0; i < 16; i++) { var a = t - 5; r(Math.round(89 + (rnd(i) - 0.5) * 9 * a), Math.round(38 - (3 + rnd(i + 20) * 4) * a + 0.9 * a * a), 2, 2, i % 2 ? '#4e3222' : '#3a2418'); } } }
      o.move(0); for (i = 0; i < 26; i++) { var h = 1 + Math.floor(rnd(i + 7) * 4); r(i * 7, 0, 7, 1, '#c3122f'); r(i * 7 + 2, 0, 3, h + ((f + i * 5) % 30 > 24 ? 1 : 0), '#c3122f'); } },

    /* onto the belt, into the hopper, lid down. What comes out is the block's business: ? */
    grinder: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', i, j, x, sh = s === 'idle' ? 0 : f % 2, shut = sent && t >= 13; r(0, 0, W, H, '#f0dede'); for (i = 0; i < 23; i++) for (j = 0; j < 5; j++) r(i * 8, j * 8, 7, 7, '#e2c4c6'); r(0, 38, W, 6, '#7a2430'); r(0, 38, W, 1, '#4a0f18');
      r(0, 34, 92, 4, '#5a6272'); for (i = 0; i < 12; i++) r((i * 8 + (s === 'idle' ? 0 : f)) % 92, 35, 3, 2, '#aab4c4'); var a = sent ? t * 7 : 0;
      for (i = Math.min(2, Math.max(1, o.n)) - 1; i >= 0; i--) { x = 40 - i * 34 + a; if (sent) x = Math.min(x, 104); var y = 3 - (s === 'sign' ? (f + i) % 2 : 0); if (sent && x > 68) y = 3 - Math.min(12, Math.round((x - 68) / 3)); if (sent && x === 104) y = -9 + (t - Math.ceil((64 + i * 34) / 7)) * 9; if (y < 30) o.pet(i, x, y, { clip: x > 90 ? [0, 0, W, 12] : null }); }
      r(98 + sh, 8, 44, 4, '#5a6272'); r(102 + sh, 12, 36, 4, '#7a8494'); r(106 + sh, 16, 28, 4, '#7a8494'); r(100, 20, 44, 16, '#aab4c4'); r(100, 20, 44, 2, '#dfe7f2'); r(144, 22, 6, 11, '#5a6272'); r(106, 36, 5, 4, '#5a6272'); r(132, 36, 5, 4, '#5a6272');
      [[107, 0], [123, 1]].forEach(function (e) { r(e[0], 24, 10, 8, '#ffd24a'); r(e[0] + 3 + (s === 'idle' ? 0 : (f >> 1) % 3), 26, 3, 4, '#111'); }); if (shut) { r(96 + sh, 5, 48, 4, '#7a2430'); r(117 + sh, 2, 6, 3, '#4a0f18'); }
      var k = (s === 'idle' ? f >> 2 : f) % 4; r(90, 27, 10, 2, '#5a6272'); r([86, 90, 94, 90][k], [27, 21, 27, 33][k], 5, 4, '#e23a2e');
      if (shut) { for (i = 0; i < 6; i++) { var u = (f + i * 4) % 12; r(100 + i * 7 + (u >> 2), 3 - u, 4, 4, '#fff'); r(142 + (u >> 1) + i % 3 * 4, 20 - u, 5, 4, '#fff'); } r(154, 19, 14, 14, '#fff3d6'); r(154, 19, 14, 1, '#e23a2e'); r(154, 32, 14, 1, '#e23a2e'); if (f % 8 < 6) word(r, '?', 159, 24, '#e23a2e'); } else [156, 166].forEach(function (hx, n) { r(hx, 4, 1, 8, '#5a6272'); r(hx - 2, 12, 5, 13 + n * 3, '#e8606e'); r(hx - 1, 14, 1, 9, '#f8b4ba'); }); },

    /* the ring charges; sent = pulled together in a flash, and one humming ball of light */
    fab: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', i, a, x, y, sp = s === 'idle' ? 0.17 : s === 'sign' ? 0.4 : 0.7; if (sent && (t === 9 || t === 11)) { r(0, 0, W, H, '#e6ffff'); return; }
      r(0, 0, W, H, '#081a2a'); for (i = 0; i < 12; i++) r(i * 16, 0, 1, H, '#0f2c44'); for (i = 0; i < 4; i++) r(0, i * 11 + 4, W, 1, '#0f2c44'); r(0, 40, W, 4, '#1c3a52');
      for (i = 0; i < 110; i++) { a = i / 110 * HALF; r(Math.round(90 + Math.cos(a) * 62) - 1, Math.round(22 + Math.sin(a) * 17) - 1, 3, 3, i % 10 < 2 ? '#ffb23a' : '#3f6a8a'); } for (i = 0; i < 110; i++) { a = i / 110 * HALF; r(Math.round(90 + Math.cos(a) * 62), Math.round(22 + Math.sin(a) * 17), 1, 1, '#0a1622'); }
      [6, 162].forEach(function (x, j) { r(x, 12, 12, 28, '#2a4a66'); r(x + 2, 15, 8, 7, (f + j * 3) % 10 < 6 ? '#3ddc84' : '#1c7a4a'); r(x + 2, 26, 3, 2, s !== 'idle' && f % 4 < 2 ? '#ff4a5b' : '#5a1a22'); r(x + 7, 26, 3, 2, '#ffd24a'); });
      var n = Math.min(3, Math.max(1, o.n)), base = n === 1 ? [74] : n === 2 ? [46, 102] : [38, 74, 110]; if (!sent || t < 9) base.forEach(function (bx, k) { x = bx; y = 6 - (s === 'sign' ? (f + k) % 2 : bob(f, k * 2)); var z = 1; if (sent) { x = Math.round(bx + (74 - bx) * t / 9 + t * 1.1); z = 1 - t * 0.07; y = Math.round(6 + t * 1.1); } o.pet(k, x, y, { scale: z, flip: k === n - 1 && n > 1 }); });
      else { var g = f % 6 < 3 ? 1 : 0; for (y = -11; y <= 11; y++) for (x = -11; x <= 11; x++) { var d = x * x + y * y; if (d < 60 + g * 16) r(90 + x, 22 + y, 1, 1, d < 30 ? '#fff' : '#b8ff5c'); else if (d < 120 && (x + y + f) % 3 === 0) r(90 + x, 22 + y, 1, 1, '#38e1ff'); } word(r, '?', 89, 20, '#0a1622'); }
      for (var k = 0; k < 2; k++) for (i = 0; i < 8; i++) { a = (k ? -1 : 1) * f * sp - (k ? -1 : 1) * i * 0.07 + k * Math.PI; r(Math.round(90 + Math.cos(a) * 62) - (i < 2 ? 1 : 0), Math.round(22 + Math.sin(a) * 17), i < 2 ? 3 : 1, i < 2 ? 3 : 1, k ? (i < 2 ? '#ffd0ff' : '#ff5fd2') : (i < 2 ? '#fff' : '#38e1ff')); }
      if (s === 'sign') for (i = 0; i < 4; i++) { x = 28 + Math.floor(rnd(f + i * 9) * 124); r(x, 6 + Math.floor(rnd(f + i) * 32), 2, 2, '#e6ffff'); } },

    /* the moon picks the pet up. It does not sit on the throne yet */
    pantheon: function (r, f, o) { var s = o.s, t = o.t, sent = s === 'sent', q = f >> 1, x, y, i; r(0, 0, W, H, '#12123a'); stars(r, f, 44, 32); for (y = -11; y <= 11; y++) for (x = -11; x <= 11; x++) if (x * x + y * y < 126) r(74 + x, 9 + y, 1, 1, (x === -4 && y > -4 && y < 1) || (x > 2 && x < 5 && y === 4) || (x === 3 && y === -4) ? '#dcc98a' : '#fff0c0');
      r(0, 38, W, 6, '#4a4a78'); r(0, 38, W, 1, '#c8c4e8'); r(100, 35, 40, 3, '#6a6a9a'); r(100, 35, 40, 1, '#c8c4e8'); [8, 32, 146, 164].forEach(function (x) { r(x - 1, 6, 12, 2, '#fff8e4'); r(x + 1, 8, 8, 28, '#d8d2ea'); r(x + 3, 8, 1, 28, '#a8a2c8'); r(x + 6, 8, 1, 28, '#a8a2c8'); r(x - 1, 36, 12, 2, '#fff8e4'); });
      r(108, 9, 24, 27, '#e8b33a'); r(111, 12, 18, 14, '#a8302e'); r(109, 5, 3, 5, '#ffd98a'); r(119, 3, 3, 7, '#ffd98a'); r(128, 5, 3, 5, '#ffd98a'); r(111, 25, 18, 4, '#ffd98a'); r(104, 22, 5, 14, '#ffd98a'); r(131, 22, 5, 14, '#ffd98a'); if (f % 20 < 3) twinkle(r, 120, 6, '#fff');
      [48, 98].forEach(function (x, j) { if (j) return; r(x, 28, 4, 10, '#e8b33a'); flame(r, x, 22 - (s !== 'idle' ? 2 : 0), f + x); if (s !== 'idle') flame(r, x, 25, f); });
      if (sent) for (y = 0; y < 38; y++) { var bw = Math.min(17, t * 3) + (y >> 3); if (y % 2 === f % 2) r(74 - bw, y, bw * 2, 1, '#8a84b8'); r(74 - bw, y, 1, 1, '#fff0c0'); r(74 + bw, y, 1, 1, '#fff0c0'); }
      y = sent ? 8 - Math.min(7, t >> 1) + (t > 14 ? bob(f) : 0) : s === 'sign' ? 7 - bob(f * 2) : 8 - bob(f); o.pet(0, 58, y); if (sent) { for (i = 0; i < 14; i++) r(56 + Math.floor(rnd(i) * 36), 38 - (f + i * 5) % 38, i % 3 ? 1 : 2, i % 3 ? 1 : 2, i % 2 ? '#ffd98a' : '#fff'); if (t < 8) burst(r, 74, 22, t, 16, ['#ffe27a', '#fff']); }
      for (i = 0; i < 6; i++) if ((q + i * 3) % 10 < 5) r(54 + i * 8, 3 + i % 2 * 5, 1, 1, '#fff'); }
  };
  /* tiny 4x5 letters: the signs, and the pet's own name on its stone */
  var FONT = { A: '01101001111110011001', B: '11101001111010011110', C: '01111000100010000111', D: '11101001100110011110', E: '11111000111010001111', F: '11111000111010001000', G: '01111000101110010111', H: '10011001111110011001', I: '11100100010001001110', J: '00110001000110010110', K: '10011010110010101001', L: '10001000100010001111',
    M: '10011111111110011001', N: '10011101101110011001', O: '01101001100110010110', P: '11101001111010001000', Q: '01101001100110110111', R: '11101001111010101001', S: '01111000011000011110', T: '11100100010001000100', U: '10011001100110010110', V: '10011001100101100110', W: '10011001111111111001', X: '10011001011010011001', Y: '10011001011100010110', Z: '11110010010010001111',
    0: '01101011110110010110', 1: '01001100010001001110', 2: '11100001011010001111', 3: '11100001011000011110', 4: '10011001111100010001', 5: '11111000111000011110', 6: '01101000111010010110', 7: '11110001001001000100', 8: '01101001011010010110', 9: '01101001011100010110', '\'': '01000100000000000000', '#': '01011111010111110101', '?': '11100001011000000100', '!': '01000100010000000100', '-': '00000000111000000000', '.': '00000000000000000100', ' ': '00000000000000000000' };
  function word(r, s, x, y, c) { for (var k = 0; k < s.length; k++) { var g = FONT[s[k]]; if (g) for (var i = 0; i < 20; i++) if (g[i] === '1') r(x + k * 6 + i % 4, y + (i >> 2), 1, 1, c); } }
  /** fit(name): the name as the stone can carve it, 9 letters at most; '' when it has none of our letters */
  function fit(name) { var s = String(name || '').toUpperCase().replace(/[^A-Z0-9#'!?. -]/g, '').trim(); if (s.length > 9) s = s.split(' ')[0].slice(0, 9); return s; }
  /* the stand-in when a burn names no pet, and the colour a pet's backdrop is painted with before it is cut out */
  SCENES.frog = { rows: ['..ww...ww..', '.wkkw.wkkw.', '.wkkwgwkkw.', 'ggggggggggg', 'ggggggggggg', 'ggrrrrrrrgg', '.ggggggggg.', '..bbbbbbb..', '.gbbbbbbbg.', '.gbbbbbbbg.', '..bbbbbbb..', '..gg...gg..'], pal: { w: '#fff', k: '#111', g: '#4fae4a', r: '#b5533c', b: '#2f57c8' }, key: '#ff00fe' };
  SCENES.motel.pets = 2; SCENES.circus.pets = 2; SCENES.grinder.pets = 2; SCENES.fab.pets = 3;
  root.WalletScenes = SCENES;
})(typeof window !== 'undefined' ? window : globalThis);
