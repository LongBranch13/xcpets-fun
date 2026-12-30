/* KEKMAS PETS sprites (Season 1 "Kekmas in Cold Storage", Jake Nov 30 2026): the rare pets hidden in the 690 Frozen Eggs.
 *   Santa Claus (1 of 1), Snowman, Softwar Reindeer, Mine Rat (Jake: the "rats in the mines" meme, holding coal "for your booty hole").
 * Original 8-bit art, drawn with shapes in tools/art/kekmas-sprite-gen.py and baked into the key grids below (regenerate with that script).
 * Same API as AspieSprite / VikingSprite: draw(stage, frame, gear) -> 32x32 key grid; render(stage, frame, bg, gear, opts) -> {width,height,data:[RGBA]};
 * frames(stage, bg, gear, opts) -> 4 frames; anchors(stage, frame). Stages 0 Egg..5 Mythic: the Egg is the shared Frozen Egg (ice, red gift ribbon)
 * with a hint of the pet frozen inside; Hatchling / Juvenile are the Adult drawn smaller; Elder adds a prop (Santa's spectacles + gift sack,
 * the Snowman's broom, extra antler tines and a brighter Bitcoin heart in the ribs, the Mine Rat's pickaxe and lamp beam); Mythic = the Elder pose; its look is the Mythic signature aura (no gold rim, one aura per pet).
 * Idle: 0 stand, 1 a little bounce (feet stay down), 2 blink, 3 stand; D.glow keys (the Reindeer's nose) brighten on frames 1 and 3. Display only: the rules never read this file.
 * TOP BURNER 1 OF 1s (Jake Dec 2 2026, a thank-you to the #1 burner, from Jake's own concept art tools/art/ref/burner-ones-ref.png): Abominable Snowman (yeti),
 *   Sasquatch, Grey Pepe (greypepe), Chupacabra, Starman live here too, same API, drawn by tools/art/burner-ones-gen.py (which runs after
 *   kekmas-sprite-gen.py and writes this file); their eggs are gift eggs with a gold ribbon instead of the Frozen Egg.
 * JAKE'S OWN 1 OF 1s (Dec 27 2026): LongBranch (longbranch) and All Seeing Eye (alleye), same script and API; D.lid = the eyelid's key on the blink frame.
 * Globals: SantaSprite, SnowmanSprite, SoftReindeerSprite, MineRatSprite, YetiSprite, SasquatchSprite, GreyPepeSprite, ChupacabraSprite, StarmanSprite, LongBranchSprite, AllEyeSprite
 *   (one per species-registry entry) and KekmasSprites { santa, snowman, softreindeer, minerat, yeti, sasquatch, greypepe, chupacabra, starman, longbranch, alleye }. */
(function (root, factory) { var o = factory(); if (typeof module === 'object' && module.exports) module.exports = o;
  else { root.KekmasSprites = o; root.SantaSprite = o.santa; root.SnowmanSprite = o.snowman; root.SoftReindeerSprite = o.softreindeer; root.MineRatSprite = o.minerat; root.YetiSprite = o.yeti; root.SasquatchSprite = o.sasquatch; root.GreyPepeSprite = o.greypepe; root.ChupacabraSprite = o.chupacabra; root.StarmanSprite = o.starman; root.LongBranchSprite = o.longbranch; root.AllEyeSprite = o.alleye; } })(this, function () {
  'use strict';
  var N = 32, RIM = '#ffc93c', STAGES = ['Egg', 'Hatchling', 'Juvenile', 'Adult', 'Elder', 'Mythic'];
  var DATA = __DATA__;
  var RGB_ = {}; function hexRgb(c) { var v = RGB_[c]; if (v) return v; return (RGB_[c] = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]); } /* parsed once per colour (cheap-phone audit, Dec 3 2026: hybrid pictures parsed it again for every pixel of every pass); read-only */
  function make(id) {
    var D = DATA[id], PAL = Object.assign({}, D.pal), EGG = Object.assign({}, D.pal, D.egg), SKIN = {}, SUIT = {}, CACHE = {};
    D.skin.split('').forEach(function (k) { SKIN[k] = 1; }); D.suit.split('').forEach(function (k) { SUIT[k] = 1; });
    function grid(rows) { return rows.map(function (r) { return r.split('').map(function (k) { return k === '.' ? null : k; }); }); }
    function base(stage, frame) { var s = Math.max(0, Math.min(5, stage | 0)), f = ((frame | 0) % 4 + 4) % 4, key = s + ':' + f, x, y;
      if (CACHE[key]) return CACHE[key].map(function (r) { return r.slice(); });
      var g = grid(D.grids[s] || D.grids[4]);
      if (f === 1) { /* bounce: everything above the bottom two rows rises 1px */ var bot = -1; for (y = 0; y < N; y++) if (g[y].some(Boolean)) bot = y;
        var o = g.map(function (r) { return r.slice(); }); for (y = 0; y < (s === 5 && D.hover ? D.hover : bot - 2); y++) g[y] = o[y + 1].slice(); } /* hover: a floating top bobs alone (All Seeing Eye) */
      if (f === 2 && s > 0) for (y = 1; y < N; y++) for (x = 0; x < N; x++) if (g[y][x] === 'E' || g[y][x] === 'P' || (D.lid && (g[y][x] === 'I' || g[y][x] === 'i'))) { var up = D.lid || g[y - 1][x]; g[y][x] = up && up !== 'E' && up !== 'P' && up !== 'n' ? up : 'n'; }
      /* Mythic (stage 5) is drawn as the Elder: no gold rim, the Mythic signature (js/mythic-sig.js: sleigh, blizzard, softwar, coalmine) is its one aura (Jake Nov 27 2026: one aura per pet) */
      CACHE[key] = g.map(function (r) { return r.slice(); }); return g; }
    function faceNear(g, x, y) { for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (g[y + dy] && SKIN[g[y + dy][x + dx]]) return true; return false; } /* eye letters away from the face (Starman's sparkle) are not eyes */
    /** anchors(stage, frame): head box, eyes, body box, hands, ground (same fields as AspieSprite.anchors) */
    function anchors(stage, frame) { var g = base(stage, frame === 2 ? 0 : frame), a = { fy0: 99, fy1: -1, fx0: 99, fx1: -1, by0: 99, by1: -1, bx0: 99, bx1: -1, ey: -1, ey1: -1, ex0: 99, ex1: -1, top: 99, gy: -1, my: -1, hx: -1, hy: -1, lhx: 99, lhy: -1 };
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) { var k = g[y][x]; if (!k || k === RIM) continue; a.top = Math.min(a.top, y); if (y <= 29) a.gy = Math.max(a.gy, y);
        if (SUIT[k] && y > 12) { a.by0 = Math.min(a.by0, y); a.by1 = Math.max(a.by1, y); a.bx0 = Math.min(a.bx0, x); a.bx1 = Math.max(a.bx1, x); }
        if ((k === 'E' || k === 'P') && faceNear(g, x, y)) { if (a.ey < 0) a.ey = y; a.ey1 = y; a.ex0 = Math.min(a.ex0, x); a.ex1 = Math.max(a.ex1, x); }
        if (k === 'm') a.my = Math.max(a.my, y); }
      a.fy0 = a.top; a.fy1 = a.my >= 0 ? a.my + 1 : a.top + 10; var ey = a.ey >= 0 ? a.ey : a.top + 6;
      for (var x3 = 0; x3 < N; x3++) if (g[ey][x3] && g[ey][x3] !== RIM) { a.fx0 = Math.min(a.fx0, x3); a.fx1 = Math.max(a.fx1, x3); }
      if (a.ex1 >= 0) { a.fx0 = Math.max(a.fx0, a.ex0 - 4); a.fx1 = Math.min(a.fx1, a.ex1 + 4); if (a.fx1 < a.fx0) a.fx0 = 99; } /* the head, not raised arms or a waving hand in the same row (Dec 25 2026: hats on Yeti, Starman and Snowman were a plank as wide as their arms) */
      if (a.fx0 === 99) { a.fx0 = 9; a.fx1 = 23; }
      if (a.by0 === 99) { a.by0 = a.fy1 + 2; a.by1 = Math.min(29, a.fy1 + 6); a.bx0 = a.fx0 + 2; a.bx1 = a.fx1 - 2; }
      if (a.hx < 0) { a.hx = Math.min(30, a.bx1 + 1); a.hy = a.by1 - 2; } if (a.lhx === 99) { a.lhx = Math.max(1, a.bx0 - 1); a.lhy = a.by1 - 2; }
      if (a.ey < 0) { a.ey = a.fy0 + 6; a.ey1 = a.ey; a.ex0 = a.fx0 + 3; a.ex1 = a.fx1 - 3; } if (a.my < 0) a.my = a.ey1 + 4; return a; }
    /* gear: the same simple layer as AspieSprite (back, body recolour, face, head, hand), never on the Egg */
    function draw(stage, frame, gear) { var g = base(stage, frame), Gr = gear || {}; stage = Math.max(0, Math.min(5, stage | 0));
      if (stage === 0 || !Object.keys(Gr).length) return g;
      var A = anchors(stage, frame), orig = g.map(function (r) { return r.slice(); }), put = {};
      function set(x, y, k) { if (x >= 0 && y >= 0 && x < N && y < N && k) { g[y][x] = k; put[y * N + x] = 1; } }
      function under(x, y, k) { if (x >= 0 && y >= 0 && x < N && y < N && !g[y][x]) set(x, y, k); }
      function kind(sl) { return Gr[sl] ? String(Gr[sl].label || Gr[sl].item || '').toLowerCase() : ''; }
      function col(sl, i) { var x = Gr[sl], c = x && x.cols; return (c && (c[i || 0] || c[0])) || (i ? '#c98a00' : '#ffd23f'); }
      var cx = Math.round((A.fx0 + A.fx1) / 2), fw = A.fx1 - A.fx0 + 1;
      if (Gr.back) { var c0 = col('back'), c1 = col('back', 1); for (var yb = A.by0 + 1; yb <= Math.min(29, A.gy - 1); yb++) { var fl = Math.round((yb - A.by0) / 4), row = g[yb], L1 = -1, R1 = -1;
          for (var xb = 0; xb < N; xb++) if (row[xb] && row[xb] !== RIM) { if (L1 < 0) L1 = xb; R1 = xb; } if (L1 < 0) continue; for (var dd = 1; dd <= 1 + fl; dd++) { under(L1 - dd, yb, dd === 1 + fl ? c1 : c0); under(R1 + dd, yb, dd === 1 + fl ? c1 : c0); } } }
      if (Gr.body) { var b0 = col('body'), b1 = col('body', 1); for (var y2 = A.by0; y2 <= A.by1; y2++) for (var x2 = A.bx0; x2 <= A.bx1; x2++) if (SUIT[g[y2][x2]]) set(x2, y2, (y2 - A.by0) % 3 === 0 ? b1 : b0); }
      if (Gr.face) { var gk = kind('face'), g0 = col('face'), g1 = col('face', 1);
        if (/shade|sunglass|goggle|visor|laser|beam|glass|monocle|mask/.test(gk)) { for (var xe = A.ex0 - 1; xe <= A.ex1 + 1; xe++) for (var yy = A.ey; yy <= A.ey1; yy++) set(xe, yy, xe === A.ex0 - 1 || xe === A.ex1 + 1 ? g1 : g0); }
        else if (/cig|pipe|cigar|joint|straw|lolli/.test(gk)) { set(cx + 4, A.my, g0); set(cx + 5, A.my, g0); set(cx + 6, A.my - (frame % 2), g1); }
        else { set(A.ex0, A.ey1 + 2, g0); set(A.ex1, A.ey1 + 2, g0); } }
      if (Gr.head) { var hk = kind('head'), h0 = col('head'), h1 = col('head', 1), ht = A.top + 1;
        if (/crown|tiara/.test(hk)) { for (var xc = cx - 4; xc <= cx + 4; xc++) { set(xc, ht, h0); if ((xc - cx) % 2 === 0) set(xc, ht - 1, h0); } set(cx, ht, h1); }
        else if (/band|hachimaki|halo|bandana|headband/.test(hk)) { for (var xh = A.fx0 + 2; xh <= A.fx1 - 2; xh++) set(xh, /halo/.test(hk) ? Math.max(0, ht - 2) : ht + 3, h0); }
        else { var hw = Math.max(9, fw - 6), hx0 = cx - (hw >> 1); for (var yh = ht - 1; yh <= ht + 1; yh++) for (var xk = hx0; xk < hx0 + hw; xk++) set(xk, yh, (yh === ht - 1 && (xk === hx0 || xk === hx0 + hw - 1)) ? null : h0);
          for (var xb3 = hx0 - 1; xb3 <= hx0 + hw; xb3++) set(xb3, ht + 2, h1); } }
      if (Gr.hand) { var hx = Math.min(29, A.hx + 1), hy = A.hy, ak = kind('hand'), a0 = col('hand'), a1 = col('hand', 1);
        if (/sword|staff|stick|dagger|wand|torch|spear|candle|bat|banner|flag|axe|hammer|pole|rod|lance|scepter|sceptre|club|cane/.test(ak)) { for (var t = 0; t < 9; t++) set(hx, hy - t + 1, t > 6 ? a1 : a0); }
        else { for (var xq = hx; xq <= hx + 2; xq++) for (var yq = hy - 2; yq <= hy; yq++) set(xq, yq, a0); set(hx + 1, hy - 1, a1); } }
      Object.keys(put).forEach(function (j) { j = +j; var x = j % N, y = (j / N) | 0; if (!g[y][x]) return; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (q) { var X = x + q[0], Y = y + q[1]; if (X >= 0 && Y >= 0 && X < N && Y < N && !g[Y][X] && !orig[Y][X]) g[Y][X] = 'n'; }); });
      return g; }
    function render(stage, frame, bg, gear, opts) { var g = draw(stage, frame, gear), P = Object.assign({}, (stage | 0) === 0 ? EGG : PAL, (stage | 0) > 0 && (frame | 0) % 2 && D.glow ? D.glow : {}, (opts && opts.pal) || {}), B = hexRgb(typeof bg === 'string' ? bg : '#2a3a2e'), d = [];
      if (Array.isArray(bg)) B = bg.slice(0, 3);
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) { var k = g[y][x], c = k ? hexRgb(P[k] || k) : B; d.push(c[0], c[1], c[2], 255); } return { width: N, height: N, data: d }; }
    function frames(stage, bg, gear, opts) { return [0, 1, 2, 3].map(function (f) { return render(stage, f, bg, gear, opts); }); }
    return { id: id, STAGES: STAGES, PAL: PAL, SKIN: SKIN, SUIT: SUIT, render: render, frames: frames, draw: draw, anchors: anchors };
  }
  var out = {}; Object.keys(DATA).forEach(function (id) { out[id] = make(id); }); return out;
});
