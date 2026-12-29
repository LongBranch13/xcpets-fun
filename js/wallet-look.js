/* wallet-look (Dec 29 2026, Jake: "can we make all our wallet windows cool like this one? maybe the windows are themed according to the place").
 * ONE look for every window that asks the player to burn or order (display only: nothing here reads a price, builds a burn or signs).
 * Each place has its colours (THEMES) and a small pixel scene of itself across the top (SCENES). A window is themed by what the burn does
 * (pet:breed is the Motel wherever it was pressed), else by the page it opens on, else the Swamp.
 *   WalletLook.on(box, { plans | tag | place })   dress a window's box; calling it again on the same box changes the place
 *   WalletLook.place({ plans | tag | place })     which place that is
 * New window: js/v2-wallet.js mountFeePicker / mountFeeSlots dress the dialog around any fee picker by themselves; a window with no fee
 * picker calls on(). New place: add it to THEMES + SCENES + PAGES. Test: node tools/wallet-look-test.js */
(function (root) {
  'use strict';
  /* bg / bg2 the window, ink the words, edge the frame, title, num the XCPETS number, go / goInk the main button, well the dark boxes */
  var THEMES = {
    home:     { name: '\ud83d\udc38 The Swamp',             bg: '#14281c', bg2: '#0b1710', ink: '#eaf7ea', edge: '#3ddc84', title: '#7dff9a', num: '#ffd24a', go: '#3ddc84', goInk: '#04140a', well: '#08110b' },
    motel:    { name: '\ud83c\udfe8 Gooby\u2019s No-Tail Motel', sign: 1, bg: '#2a1232', bg2: '#140a20', ink: '#ffeafc', edge: '#ff4fd8', title: '#ff7be4', num: '#5cf0ff', go: '#ff5fd2', goInk: '#26041d', well: '#10061a' },
    circus:   { name: '\u2694\ufe0f X Circus Kekimus',        bg: '#33210f', bg2: '#1a1008', ink: '#fff1d8', edge: '#e0a33e', title: '#ffc451', num: '#ffe27a', go: '#ff7a2e', goInk: '#1f0a00', well: '#120a04' },
    rare:     { name: '\ud83d\uddbc\ufe0f The Rare Room',     bg: '#291048', bg2: '#150726', ink: '#f6ecff', edge: '#e8b33a', title: '#ffd166', num: '#ffd166', go: '#ffc93c', goInk: '#221400', well: '#10051f' },
    spam:     { name: '\ud83d\uded2 Spam City Games', sign: 1, bg: '#17121f', bg2: '#0c0912', ink: '#fafaf5', edge: '#ff3b46', title: '#ff5a62', num: '#ffd24a', go: '#ffd24a', goInk: '#1d1200', well: '#07050b' },
    raid:     { name: '\ud83d\udc09 Raid Boss',               bg: '#31130c', bg2: '#170805', ink: '#ffeade', edge: '#ff6a2a', title: '#ff8a4a', num: '#ffd24a', go: '#ff6a2a', goInk: '#1d0700', well: '#100402' },
    quests:   { name: '\ud83d\uddfa\ufe0f The Quest Board',   bg: '#15293a', bg2: '#0b1722', ink: '#eaf6ff', edge: '#d9a962', title: '#ffd89a', num: '#ffe27a', go: '#6fd3ff', goInk: '#04182a', well: '#071019' },
    cemetery: { name: '\ud83e\udea6 Pet Cemetery',            bg: '#1f1424', bg2: '#110b15', ink: '#efe6d2', edge: '#c3122f', title: '#ff4a5b', num: '#ffcf4a', go: '#c3122f', goInk: '#ffffff', well: '#0b070d' },
    grinder:  { name: '\ud83e\udd69 The Meat Grinder',        bg: '#33141b', bg2: '#19090d', ink: '#ffeaea', edge: '#ff7d8f', title: '#ff9aa8', num: '#ffd24a', go: '#ff7d8f', goInk: '#2a0409', well: '#100406' },
    fab:      { name: '\u269b\ufe0f The Kekafab',             bg: '#0d2436', bg2: '#07131f', ink: '#e4fbff', edge: '#38e1ff', title: '#6bedff', num: '#b8ff5c', go: '#38e1ff', goInk: '#03202a', well: '#040d15' },
    pantheon: { name: '\ud83c\udf15 The Pantheon',            bg: '#1b1c40', bg2: '#0e0e24', ink: '#f2efff', edge: '#f3dfa0', title: '#ffe9ad', num: '#ffe27a', go: '#f3dfa0', goInk: '#221a04', well: '#080818' }
  };
  var PAGES = { 'breed': 'motel', 'practice-breed': 'motel', 'fight': 'circus', 'practice-fight': 'circus', 'rare-room': 'rare', 'practice-rare': 'rare', 'shop': 'spam', 'tokens': 'spam',
    'raid': 'raid', 'quests': 'quests', 'cemetery': 'cemetery', 'cemetery-lean': 'cemetery', 'pantheon': 'pantheon' };
  /* what a burn does -> its place. Anything else (hatch, feed, discard...) belongs to the page it was pressed on. */
  var TAGS = { BREED: 'motel', ACCEPT: 'motel', DIP: 'motel', FIGHT: 'circus', RUMBLE: 'circus', SD: 'circus', TT: 'circus', RAID: 'raid', QUEST: 'quests', QP: 'quests', GRIND: 'grinder',
    FUSION: 'fab', FISSION: 'fab', THRONE: 'pantheon', RAISE: 'cemetery', RESURRECT: 'cemetery', UNLEASH: 'cemetery', ALTM: 'cemetery', ZFM: 'cemetery', GRAVE: 'cemetery',
    ROLL: 'rare', SPIN: 'rare', USESPIN: 'rare', OF: 'rare', RW: 'rare', WEAR: 'rare', GEAROFF: 'rare', GEARUP: 'rare', SMASH: 'rare', FUSE: 'rare', LOOK: 'rare', AURA: 'rare', BG: 'rare',
    GIVE: 'spam', GIVES: 'spam', SWAP: 'spam', SWAPOK: 'spam', SWAPNO: 'spam', UNSELL: 'spam', DEED: 'spam' };
  function ofTag(tag) { var p = String(tag || '').toUpperCase().split(':'); if (p[0] !== 'PET') return null;
    if (p[1] === 'FR') return p.length === 3 ? 'rare' : null; /* pet:fr:ID = a face roll, pet:fr:XX:... = a feed run */
    return Object.prototype.hasOwnProperty.call(TAGS, p[1]) ? TAGS[p[1]] : null; }
  function page() { var f = ''; try { f = String(root.location.pathname || '').split('/').pop().replace(/\.html$/, ''); } catch (e) { } return Object.prototype.hasOwnProperty.call(PAGES, f) ? PAGES[f] : 'home'; }
  function place(o) { o = o || {}; if (o.place && THEMES[o.place]) return o.place;
    var tags = (o.plans || []).map(function (p) { return p && p.tag; }); if (o.tag) tags.push(o.tag);
    var hit = tags.length ? ofTag(tags[0]) : null; if (hit && tags.every(function (t) { return ofTag(t) === hit; })) return hit; /* a mixed run keeps the page's own look */
    return page(); }

  /* ---------- the pixel scenes: 180 x 30, f = frame number (4 a second), r(x, y, w, h, colour) ---------- */
  var W = 180, H = 30;
  function rnd(i) { var v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }
  function stars(r, f, n, h) { for (var i = 0; i < n; i++) { if ((f + i * 3) % 14 === 0) continue; r(Math.floor(rnd(i) * W), Math.floor(rnd(i + 90) * h), 1, 1, i % 4 ? '#8f8ab8' : '#fff'); } }
  function flame(r, x, y, f) { var k = f % 3; r(x, y + 2, 3, 3, '#ff6a2a'); r(x + 1 - (k === 1 ? 1 : 0), y + (k === 2 ? 1 : 0), 1 + (k === 0 ? 1 : 0), 4, '#ffd24a'); }
  function art(r, x, y, rows, pal) { rows.forEach(function (s, j) { for (var i = 0; i < s.length; i++) if (pal[s[i]]) r(x + i, y + j, 1, 1, pal[s[i]]); }); }
  var EGG = ['..kkk..', '.kwwwk.', 'kwwgwwk', 'kwgwwwk', 'kwwwwgk', 'kwwgwwk', '.kwwwk.', '..kkk..'];
  var SCENES = {
    home: function (r, f) { r(0, 0, W, H, '#0c2a22'); r(0, 9, W, 21, '#12382a'); for (var i = 0; i < 13; i++) { var tx = i * 15 - 3; r(tx + 4, 3 + i % 3 * 2, 2, 16, '#0a1f18'); r(tx, 1 + i % 3 * 2, 10, 5, '#174a34'); }
      r(0, 20, W, 10, '#1f5f54'); for (i = 0; i < 12; i++) r((i * 17 + f) % W, 22 + i % 3 * 3, 6, 1, '#3a8f7c'); [34, 82, 128].forEach(function (x) { r(x, 20, 16, 2, '#3ddc84'); r(x + 2, 22, 12, 1, '#1d8a50'); });
      var b = f % 16 === 0; art(r, 84, 11, ['.ww...ww.', 'wkkw.wkkw', 'ggggggggg', 'ggggggggg', 'grrrrrrrg', '.ggggggg.', 'bbbbbbbbb', 'bbbbbbbbb'], { w: b ? '#4fae4a' : '#fff', k: b ? '#2c6e2c' : '#111', g: '#4fae4a', r: '#b5533c', b: '#2f57c8' });
      [38, 132].forEach(function (x, j) { art(r, x + ((f + j * 5) % 12 === 0 ? 1 : 0), 12, EGG, { k: '#0a140d', w: '#fff3d6', g: j ? '#ff9ad5' : '#7dd3ff' }); });
      for (i = 0; i < 6; i++) if ((f + i * 2) % 7 > 2) r(10 + i * 31 + f % 3, 6 + i % 3 * 4, 1, 1, '#eaff7a'); },
    motel: function (r, f) { r(0, 0, W, H, '#0b0920'); stars(r, f, 26, 16); r(0, 26, W, 4, '#2b2937'); r(98, 9, 82, 17, '#e79fb6'); r(95, 7, 85, 3, '#5a3348'); r(116, 12, 24, 11, '#0f2036'); r(114, 22, 28, 2, '#7a4a2c'); r(150, 13, 10, 13, '#2e8b8a'); r(158, 19, 1, 1, '#ffd24a');
      r(166, 13, 9, 8, f % 20 < 14 ? '#ffe27a' : '#0f2036'); art(r, 122, 12, ['....ggg.', '...ggggg', '..kkkkk.', '.wwkwwkk', 'wwwwwwkk', 'k.wwwkk.', '..rrrr..', '.rrrrrr.', '.rrrrrr.', '.rrrrrr.'], { g: '#7dff5a', k: '#111', w: '#fff', r: '#e23a2e' });
      var on = f % 23 !== 0 && f % 23 !== 2; r(8, 3, 74, 21, '#1a1730'); r(8, 3, 74, 1, on ? '#ff4fd8' : '#6a2a5e'); r(8, 23, 74, 1, on ? '#ff4fd8' : '#6a2a5e'); r(44, 24, 2, 3, '#4a4a58');
      word(r, 'GOOBY\'S', 14, 6, on ? '#ff5fd8' : '#6a2a5e'); word(r, 'VACANCY', 14, 15, f % 8 < 6 ? '#7dff5a' : '#2c5a24'); art(r, 60, 7, ['.pp.pp.', 'ppppppp', 'ppppppp', '.ppppp.', '..ppp..', '...p...'], { p: f % 6 < 3 ? '#ff3b6b' : '#ff8aa8' }); r(66, 16, 10, 5, f % 4 < 2 ? '#5cf0ff' : '#2a7f8a'); },
    circus: function (r, f) { r(0, 0, W, 17, '#2a2138'); for (var i = 0; i < 60; i++) { var row = i % 3, c = ['#ff5c5c', '#5cd6ff', '#ffc451', '#6be08a', '#fff'][i * 7 % 5], up = (f + i) % 9 === 0 ? 1 : 0; r((i * 3 + row) % W, 3 + row * 5 - up, 2, 3, c); r((i * 3 + row) % W, 2 + row * 5 - up, 2, 1, '#f0c49a'); }
      for (i = 0; i < 5; i++) r(i * 44, 0, 4, 17, '#d8d0c0'); r(0, 17, W, 13, '#c99a5c'); r(0, 17, W, 1, '#6b4a26'); for (i = 0; i < 26; i++) r(Math.floor(rnd(i + 5) * W), 19 + Math.floor(rnd(i + 40) * 10), 2, 1, '#a87a42');
      [58, 118].forEach(function (x) { r(x + 1, 16, 1, 10, '#5a3a1c'); flame(r, x, 11, f + x); }); var s = f % 6 < 3 ? 0 : 1;
      for (i = 0; i < 12; i++) { r(82 + i + s, 13 + i, 2, 1, '#eaf2ff'); r(97 - i - s, 13 + i, 2, 1, '#c8d4ea'); } r(80 + s, 23, 5, 1, '#ffc451'); r(95 - s, 23, 5, 1, '#ffc451'); if (!s) { r(89, 17, 3, 3, '#fff7b0'); r(90, 15, 1, 7, '#fff7b0'); } },
    rare: function (r, f) { r(0, 0, W, H, '#2c0f52'); for (var i = 0; i < 40; i++) r(i * 9 % W + (i / 20 | 0) * 4, 4 + (i / 20 | 0) * 9, 2, 2, '#3d1a6e'); for (i = 0; i < 30; i++) for (var j = 0; j < 2; j++) r(i * 6, 24 + j * 3, 6, 3, (i + j) % 2 ? '#f0e8ff' : '#1a0a30'); r(0, 23, W, 1, '#e8b33a');
      [12, 28, 44, 126, 142, 158].forEach(function (x, k) { r(x, 5, 11, 14, '#e8b33a'); r(x + 1, 6, 9, 12, ['#5cd68a', '#4a90ff', '#ffc93c', '#b07cff', '#ff5c7a', '#5cd6ff'][k]); r(x + 3, 9, 5, 5, '#1a0a30'); if ((f + k * 2) % 12 === 0) { r(x + 5, 8, 1, 7, '#fff'); r(x + 2, 11, 7, 1, '#fff'); } });
      var C = ['#ff3b5c', '#ffc93c', '#3ddc84', '#4a90ff', '#b07cff', '#20b8a8']; for (var y = -12; y <= 12; y++) for (var x = -12; x <= 12; x++) { var d = x * x + y * y; if (d > 150) continue; if (d > 118) { r(90 + x, 14 + y, 1, 1, '#e8b33a'); continue; } if (d < 9) { r(90 + x, 14 + y, 1, 1, '#fff3d6'); continue; }
        r(90 + x, 14 + y, 1, 1, C[Math.floor(((Math.atan2(y, x) / Math.PI + 1) * 6 + f / 6) % 12) % 6]); } r(89, 0, 3, 4, '#fff'); r(90, 4, 1, 1, '#fff'); },
    spam: function (r, f) { r(0, 0, W, H, '#170f30'); stars(r, f, 14, 10); for (var i = 0; i < 12; i++) { var h = 10 + Math.floor(rnd(i + 2) * 14), x = i * 15; r(x, H - h, 14, h, i % 2 ? '#2a1f52' : '#221845'); for (var k = 0; k < h / 5 - 1; k++) for (var q = 0; q < 3; q++) r(x + 2 + q * 4, H - h + 2 + k * 5, 2, 2, rnd(i * 31 + k * 7 + q + Math.floor((f + i * 9) / 26)) > .45 ? '#ffd166' : '#3a2f66'); }
      var on = f % 19 !== 0; r(54, 2, 72, 26, '#d62028'); r(55, 3, 70, 24, '#0e0b14'); word(r, 'SPAM', 59, 6, on ? '#ff4a52' : '#6a1a1e'); word(r, 'CITY', 59, 16, '#fafaf5');
      art(r, 94, 6, ['..rrrrrrr...', '.rrrrrrrrr..', '.rrrrrrrrrrr', '.ssssssss...', '.swkssswk...', '.ssssssss...', '.sooooos....', '..owwwo.....', '..ooooo.....', '...ooo......', 'nnnnnnnnnn..', 'nnnnnnnnnn..'], { r: '#e0262e', s: '#eebf98', w: '#fff', k: '#1b1b30', o: '#c8662a', n: '#27325c' }); r(90, 18, 34, 9, '#6b3f22'); r(90, 18, 34, 1, '#9a6236'); for (i = 0; i < 4; i++) r(94 + i * 7, 20, 5, 6, ['#ffc93c', '#5cd6ff', '#b07cff', '#3ddc84'][i]); },
    raid: function (r, f) { r(0, 0, W, H, '#2a0c08'); for (var i = 0; i < 30; i++) { var h = 5 + Math.floor(rnd(i) * 12); r(i * 6, 24 - h, 6, h, '#3b140c'); } r(0, 23, W, 7, '#ff6a2a'); for (i = 0; i < 20; i++) r((i * 10 + f) % W, 24 + i % 3 * 2, 5, 1, '#ffd24a');
      art(r, 74, 2, ['g......................g', 'gg....................gg', '.gg.......dd.dd......gg.', '.ggg....dddddddd....ggg.', '..gggg.dddddddddd.gggg..', '..ggggddyyddddyyddgggg..', '...gggddykddddkyddggg...', '....ggddddddddddddgg....', '.....gddnddddddnddg.....', '......dddddddddddd......', '......dwdwdwdwdwdd......', '.......kkkkkkkkkk.......', '......dwdwdwdwdwdd......', '.......dddddddddd.......'], { g: '#7a1f14', d: '#c8381e', y: '#ffe27a', k: '#150402', n: '#5a1208', w: '#fff3d6' });
      var L = f % 14; if (L < 7) { for (i = 0; i < 5; i++) { var fx = 98 + L * 4 + i * 5; if (fx < W) r(fx, 13 + (i + f) % 3, 4, 3, i % 2 ? '#ffd24a' : '#ff6a2a'); } } for (i = 0; i < 9; i++) r(Math.floor(rnd(i + 60) * W), 22 - (f + i * 4) % 22, 1, 1, '#ffb24a'); },
    quests: function (r, f) { r(0, 0, W, H, '#5fb7e8'); r(0, 0, W, 8, '#7ccbf2'); [[(f / 2 | 0) % 200 - 20, 3], [((f / 3 | 0) + 90) % 210 - 20, 6]].forEach(function (c) { r(c[0], c[1], 16, 3, '#fff'); r(c[0] + 4, c[1] - 2, 8, 2, '#fff'); });
      for (var i = 0; i < 60; i++) { var h = 6 + Math.round(5 * Math.sin(i / 5) + 3 * Math.sin(i / 2.3)); r(i * 3, 22 - h, 3, h, '#4a7f9a'); if (h > 11) r(i * 3, 22 - h, 3, 2, '#f4fbff'); } r(0, 21, W, 9, '#4f9a4a'); r(0, 21, W, 1, '#7cc86a'); for (i = 0; i < 24; i++) r(i * 8 + 2, 26, 4, 1, '#e8d29a');
      r(26, 10, 2, 14, '#6b4526'); r(18, 5, 22, 11, '#8a5a30'); r(19, 6, 20, 9, '#e8d29a'); r(22, 8, 7, 1, '#b5533c'); r(22, 10, 12, 1, '#7a5a30'); r(22, 12, 9, 1, '#7a5a30'); r(146, 6, 2, 18, '#6b4526'); r(148, 6 + (f % 4 < 2 ? 0 : 1), 11, 6, '#e23a2e');
      var x = 50 + f % 90, b = f % 2; art(r, x, 13 - b, ['.ww.ww.', 'wkwwkw.', 'ggggggg', 'grrrrrg', '.ggggg.', 'bbbbbbb', '.bbbbb.', b ? '.k...k.' : '..k.k..'], { w: '#fff', k: '#111', g: '#4fae4a', r: '#b5533c', b: '#7a4a2c' }); },
    cemetery: function (r, f) { r(0, 0, W, H, '#0d0a1a'); stars(r, f, 24, 18); for (var y = -7; y <= 7; y++) for (var x = -7; x <= 7; x++) if (x * x + y * y < 50 && (x + 4) * (x + 4) + (y + 2) * (y + 2) > 40) r(156 + x, 9 + y, 1, 1, '#ffeeb8'); for (var i = 0; i < 46; i++) r(i * 4, 17, 1, 8, '#262235'); r(0, 19, W, 1, '#262235'); r(0, 24, W, 6, '#16301f'); r(0, 24, W, 1, '#24502f');
      [[14, 11], [44, 14], [110, 13], [134, 15]].forEach(function (g) { r(g[0] + 1, g[1], 11, 1, '#a9a7c0'); r(g[0], g[1] + 1, 13, 25 - g[1] - 1, '#8a88a4'); r(g[0] + 6, g[1] + 3, 1, 5, '#2a2838'); r(g[0] + 4, g[1] + 4, 5, 1, '#2a2838'); r(g[0] - 1, 25, 15, 1, '#3a2418'); });
      var u = [6, 5, 3, 1, 0, 0, 0, 1, 0, 0, 1, 3, 5, 6, 8, 8][f % 32 >> 1]; art(r, 78, 12 + u, ['g..g..g.', 'g.gg.gg.', 'ggggggg.', '.gggggg.', '..gggg..', '..gggg..', '..grgg..', '..gggg..', '..gggg..', '..gggg..', '..gggg..', '..gggg..'], { g: '#7dc36a', r: '#c3122f' }); r(72, 25, 20, 5, '#3a2418'); r(74, 24, 16, 1, '#4e3222'); r(0, 26, 72, 4, '#16301f'); r(92, 26, 88, 4, '#16301f');
      for (i = 0; i < 26; i++) { var h = 1 + Math.floor(rnd(i + 7) * 4); r(i * 7, 0, 7, 1, '#c3122f'); r(i * 7 + 2, 0, 3, h + ((f + i * 5) % 30 > 24 ? 1 : 0), '#c3122f'); } },
    grinder: function (r, f) { r(0, 0, W, H, '#f0dede'); for (var i = 0; i < 23; i++) for (var j = 0; j < 4; j++) { r(i * 8, j * 8, 7, 7, '#e2c4c6'); } r(0, 24, W, 6, '#7a2430'); r(0, 24, W, 1, '#4a0f18'); var s = f % 2;
      r(76 + s, 1, 28, 3, '#5a6272'); r(79 + s, 4, 22, 3, '#7a8494'); r(82 + s, 7, 16, 3, '#7a8494'); r(80, 10, 34, 11, '#aab4c4'); r(80, 10, 34, 2, '#dfe7f2'); r(114, 11, 5, 9, '#5a6272'); r(88, 21, 4, 4, '#5a6272'); r(102, 21, 4, 4, '#5a6272'); r(85, 13, 6, 5, '#ffd24a'); r(87, 14, 2, 3, '#111');
      var a = f % 4; r(72, 14, 8, 2, '#5a6272'); r([68, 71, 74, 71][a], [14, 9, 14, 19][a], 4, 3, '#e23a2e'); for (i = 0; i < 5; i++) { var x = 119 + ((i * 12 + f * 2) % 60); r(x, 15 + Math.min(8, Math.floor((x - 119) / 4)), 7, 3, i % 2 ? '#e8606e' : '#f08a94'); }
      [[16, 0], [34, 4], [52, 8]].forEach(function (p) { art(r, p[0], 13 - ((f + p[1]) % 6 < 3 ? 1 : 0), ['.ww.ww.', 'wkwwkw.', 'ggggggg', 'gkkkkkg', '.ggggg.', 'bbbbbbb', '.bbbbb.', '.k...k.'], { w: '#fff', k: '#222', g: p[1] === 4 ? '#c8a24a' : '#6aa85a', b: '#7a5a8a' }); r(p[0] - 3, 23, 13, 1, '#4a0f18'); }); },
    fab: function (r, f) { r(0, 0, W, H, '#081a2a'); for (var i = 0; i < 12; i++) r(i * 16, 0, 1, H, '#0f2c44'); for (i = 0; i < 3; i++) r(0, i * 11 + 4, W, 1, '#0f2c44'); r(0, 27, W, 3, '#1c3a52');
      for (i = 0; i < 80; i++) { var a = i / 80 * Math.PI * 2, x = 90 + Math.cos(a) * 46, y = 15 + Math.sin(a) * 10; r(Math.round(x) - 1, Math.round(y) - 1, 3, 3, i % 8 < 2 ? '#ffb23a' : '#3f6a8a'); } for (i = 0; i < 80; i++) { a = i / 80 * Math.PI * 2; r(Math.round(90 + Math.cos(a) * 46), Math.round(15 + Math.sin(a) * 10), 1, 1, '#0a1622'); }
      for (var k = 0; k < 2; k++) for (i = 0; i < 6; i++) { a = (k ? -1 : 1) * f * .35 - (k ? -1 : 1) * i * .09 + k * Math.PI; r(Math.round(90 + Math.cos(a) * 46) - (i < 2 ? 1 : 0), Math.round(15 + Math.sin(a) * 10), i < 2 ? 2 : 1, i < 2 ? 2 : 1, k ? (i < 2 ? '#ffd0ff' : '#ff5fd2') : (i < 2 ? '#fff' : '#38e1ff')); }
      art(r, 86, 11, EGG, { k: '#041019', w: f % 6 < 3 ? '#b8ff5c' : '#e6ffb8', g: '#38e1ff' }); [14, 156].forEach(function (x, j) { r(x, 8, 12, 19, '#2a4a66'); r(x + 2, 10, 8, 5, (f + j) % 5 < 3 ? '#3ddc84' : '#1c7a4a'); r(x + 2, 18, 3, 2, f % 4 < 2 ? '#ff4a5b' : '#5a1a22'); r(x + 7, 18, 3, 2, '#ffd24a'); }); },
    pantheon: function (r, f) { r(0, 0, W, H, '#12123a'); stars(r, f, 34, 22); for (var y = -9; y <= 9; y++) for (var x = -9; x <= 9; x++) if (x * x + y * y < 84) r(90 + x, 10 + y, 1, 1, (x === -4 && y > -4 && y < 1) || (x > 2 && x < 5 && y === 4) || (x === 3 && y === -4) ? '#dcc98a' : '#fff0c0'); r(0, 25, W, 5, '#4a4a78'); r(0, 25, W, 1, '#c8c4e8');
      [18, 42, 126, 150].forEach(function (x) { r(x - 1, 5, 12, 2, '#fff8e4'); r(x + 1, 7, 8, 17, '#d8d2ea'); r(x + 3, 7, 1, 17, '#a8a2c8'); r(x + 6, 7, 1, 17, '#a8a2c8'); r(x - 1, 23, 12, 2, '#fff8e4'); }); [66, 111].forEach(function (x) { r(x, 18, 4, 7, '#e8b33a'); flame(r, x, 13, f + x); });
      r(83, 15, 15, 11, '#e8b33a'); r(85, 13, 11, 8, '#a8302e'); r(85, 20, 11, 3, '#ffd98a'); r(82, 19, 3, 6, '#ffd98a'); r(96, 19, 3, 6, '#ffd98a'); for (var i = 0; i < 5; i++) if ((f + i * 3) % 10 < 5) r(78 + i * 6, 3 + i % 2 * 5, 1, 1, '#fff'); }
  };
  /* tiny 4x5 letters for the neon signs */
  var FONT = { 'A': '01101001111110011001', 'B': '11101001111010011110', 'C': '01111000100010000111', 'G': '01111000101110010111', 'I': '11100100010001001110', 'M': '10011111111110011001', 'N': '10011101101110011001', 'O': '01101001100110010110', 'P': '11101001111010001000', 'S': '01111000011000011110', 'T': '11100100010001000100', 'V': '10011001100101100110', 'Y': '10011001011100010110', '\'': '01000100000000000000' };
  function word(r, s, x, y, c) { for (var k = 0; k < s.length; k++) { var g = FONT[s[k]]; if (g) for (var i = 0; i < 20; i++) if (g[i] === '1') r(x + k * 6 + i % 4, y + (i >> 2), 1, 1, c); } }

  var CSS =
    /* the window */
    '.ww{background:linear-gradient(180deg,var(--ww-bg),var(--ww-bg2))!important;color:var(--ww-ink)!important;border:3px solid var(--ww-edge)!important;border-radius:16px!important;box-shadow:0 0 0 3px #000,0 0 26px -4px var(--ww-edge)!important;scrollbar-width:thin;scrollbar-color:var(--ww-edge) transparent;overflow-x:hidden}' +
    '.ww::-webkit-scrollbar{width:10px}.ww::-webkit-scrollbar-track{background:transparent}.ww::-webkit-scrollbar-thumb{background:var(--ww-edge);border-radius:6px}' +
    '.ww-ban{position:relative;flex:none;height:76px;overflow:hidden;border-bottom:3px solid var(--ww-edge);background:#000;border-radius:12px 12px 0 0}' +
    '.ww-ban canvas{display:block;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;margin:0;border:0;background:none;border-radius:0}' +
    '.ww-ban span{position:absolute;left:8px;bottom:6px;background:#000c;color:#fff;font:700 12px/1 "Comic Neue",system-ui,sans-serif;padding:4px 8px;border-radius:8px}' +
    '.ww-ban span[hidden]{display:none}@media (max-height:620px){.ww-ban{height:48px!important}}' +
    /* words */
    '.ww h2:not(#_),.ww h3:not(#_),.ww .ww-t:not(#_){font-family:Bangers,Impact,system-ui,sans-serif;font-weight:400;font-size:30px;line-height:1.12;letter-spacing:1.5px;color:var(--ww-title);text-shadow:2px 2px 0 #000,3px 3px 0 #000;border:0;background:none;overflow-wrap:anywhere}' +
    '.ww h2.cf-long:not(#_){font-size:21px;letter-spacing:1px}@media (max-width:600px){.ww h2:not(#_),.ww h3:not(#_),.ww .ww-t:not(#_){font-size:26px}.ww h2.cf-long:not(#_){font-size:19px}}' +
    '.ww p,.ww .small,.ww label{color:var(--ww-ink)}.ww .muted{color:var(--ww-ink)!important;opacity:.72}.ww code{background:var(--ww-well);color:var(--ww-num);padding:1px 6px;border-radius:6px;overflow-wrap:anywhere}' +
    /* the price */
    '.ww .bigamt{background:var(--ww-well);border-radius:12px;padding:10px;margin:10px 0;color:var(--ww-num);font-family:Bangers,Impact,system-ui,sans-serif;font-weight:400;font-size:34px;line-height:1.15;letter-spacing:1px;text-align:center;text-shadow:2px 2px 0 #000}' +
    '.ww .bigamt::before{content:"You burn";display:block;font:700 15px/1.5 "Comic Neue",system-ui,sans-serif;letter-spacing:0;color:var(--ww-ink);text-shadow:none}' +
    '.ww .cl-cost{background:var(--ww-well)}.ww .cl-cost b,.ww .dz-num b{color:var(--ww-num)}.ww .logbox{background:var(--ww-well);border-color:#000;color:var(--ww-ink)}' +
    /* the network fee: every choice readable, the picked one in the place's colour */
    '.ww .nfee{background:var(--ww-well);border:2px solid color-mix(in srgb,var(--ww-edge) 45%,transparent);border-radius:12px;box-shadow:none;color:var(--ww-ink)}.ww .nfee-h{color:var(--ww-title)}' +
    '.ww .nfee .nfee-seg .q{background:var(--ww-bg);color:var(--ww-ink);opacity:1}.ww .nfee .nfee-seg .q.on{background:var(--ww-go);color:var(--ww-goink);box-shadow:inset 0 0 0 2px #000}' +
    /* the buttons */
    '.ww .btn:not(.ghost),.ww .sh-btn:not(.sh-ghost),.ww .pn-yes{background:var(--ww-go)!important;color:var(--ww-goink)!important}.ww .btn.ghost{background:var(--ww-bg);color:var(--ww-ink);border:3px solid #000}' +
    '.ww .q:not(.on){background:var(--ww-bg);color:var(--ww-ink)}.ww .btn:disabled{opacity:.55;filter:grayscale(.4)}.ww .btn:focus-visible,.ww .q:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
    '.ww .pn-dlg-btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.ww .bar{background:var(--ww-well)}.ww .bar i{background:var(--ww-go)}html body .reveal .ww.box .gf-bar,html body .reveal .ww.box>.row:last-child{background:var(--ww-bg2)!important;border-top-color:var(--ww-edge)!important}#confirmBox .ww #cfTitle:not(.cf-long){font-size:30px}#confirmBox .ww #cfTitle.cf-long{font-size:20px}@media (max-width:600px){#confirmBox .ww #cfTitle:not(.cf-long){font-size:26px}#confirmBox .ww #cfTitle.cf-long{font-size:18px}}.ww .dz-head h3:not(#_){border:0}' +
    '@media (prefers-reduced-motion:no-preference){.ww.ww-in{animation:wwIn .22s ease-out}}@keyframes wwIn{from{transform:translateY(14px) scale(.97);opacity:.4}}';
  function css(d) { if (d.getElementById('ww-css') || !d.head) return; var s = d.createElement('style'); s.id = 'ww-css'; s.textContent = CSS; d.head.appendChild(s); }

  /* ---------- drawing: only while the window is open, 4 frames a second, one still picture with reduced motion ---------- */
  var live = [], timer = /** @type {any} */ (0), frame = 7;
  function still() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function draw(c, id, f) { var x = c.getContext && c.getContext('2d'); if (!x) return; SCENES[id](function (a, b, w, h, col) { x.fillStyle = col; x.fillRect(a, b, w, h); }, f); }
  function tick() { live = live.filter(function (c) { return c.isConnected; }); if (!live.length) { clearInterval(timer); timer = 0; return; }
    frame++; if (root.document.hidden) return; live.forEach(function (c) { if (c.offsetParent !== null || c.getClientRects().length) draw(c, c.getAttribute('data-ww-scene'), frame); }); }
  function on(box, o) { try { if (!box || !box.classList) return null; var d = box.ownerDocument, id = place(o), T = THEMES[id], ban = null, k; css(d);
      for (k = box.firstElementChild; k; k = k.nextElementSibling) if (k.classList.contains('ww-ban')) { ban = k; break; }
      if (!ban) { ban = d.createElement('div'); ban.className = 'ww-ban'; ban.setAttribute('aria-hidden', 'true'); ban.innerHTML = '<canvas width="' + W + '" height="' + H + '"></canvas><span></span>'; box.insertBefore(ban, box.firstChild); }
      box.classList.add('ww'); box.setAttribute('data-ww', id);
      ['bg', 'bg2', 'ink', 'edge', 'title', 'num', 'go', 'goInk', 'well'].forEach(function (n) { box.style.setProperty('--ww-' + n.toLowerCase(), T[n]); });
      /* the scene reaches the window's edges whatever its padding */
      var cs = root.getComputedStyle ? root.getComputedStyle(box) : null; if (cs) ban.style.margin = '-' + (cs.paddingTop || '0px') + ' -' + (cs.paddingRight || '0px') + ' 12px -' + (cs.paddingLeft || '0px');
      ban.style.height = box.clientWidth > 600 ? '110px' : ''; /* a wide window shows the whole scene, not a slice */
      var c = ban.firstChild; c.setAttribute('data-ww-scene', id); ban.lastChild.textContent = T.name; ban.lastChild.hidden = !!T.sign; /* the scene already has its name on a sign */ draw(c, id, frame);
      if (!still()) { if (live.indexOf(c) < 0) live.push(c); if (!timer) timer = setInterval(tick, 250); box.classList.remove('ww-in'); void box.offsetWidth; box.classList.add('ww-in'); }
      return id; } catch (e) { return null; } } /* a look must never stop a burn window from opening */
  /** auto(el): el sits inside a window (a fee picker's host): dress that window once, unless it is dressed already or is not a window */
  function auto(el) { try { var w = el && el.closest && el.closest('[role="dialog"]'); if (!w || w.id === 'nfeePop' || el.closest('.ww')) return;
      var box = w; if (w.classList.contains('reveal')) box = w.querySelector('.box'); on(box); } catch (e) { } }
  root.WalletLook = { on: on, auto: auto, place: place, THEMES: THEMES, SCENES: SCENES, PAGES: PAGES, TAGS: TAGS, _css: CSS };
})(typeof window !== 'undefined' ? window : globalThis);
