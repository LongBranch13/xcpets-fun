/* XCPETS v2 shared rendering (every page): pet frames with v2 gear, STANDALONE 8-bit gear icons, and the
 * click-to-equip gear picker. LOCAL ONLY: no network. Needs PetCore, BonusGear, V2Gear, V2Rules. */
(function () {
  'use strict';
  var V = window.V2Rules;
  /* species-registry (Nov 25 2026): the species lists below (faces, sprite looks, Cold Storage order, raise tips, sprite renderers) come from
   * js/species-registry.js (window.XcpSpecies), the one place a new pet is added. Empty lists if a page forgot to load it (tools/species-registry-test.js checks every page). */
  var SPX = window.XcpSpecies || { LIST: [], get: function () { return null; }, map: function () { return {}; }, coldOrder: function () { return []; }, community: function () { return []; }, shortName: String };
  /* t3176u: a kept hybrid top (FUNTRUMP windblown hair, Lord Kek nemes, Viking horns) is fitted once
   * against the frame margin. It stays still while the body bobs, and the pixels that stick out past
   * that fit miss the ink outline. Shift the layer by the body's own bounce and close the outline.
   * Display only: the part list, the plan and the roll are untouched.
   * hair-bob-1123 (Jake Nov 23 2026, Keknibtrump #154188 "glitched", "Trump hair doesn't move on the gif of many pets"): the bounce
   * used to be guessed on the full picture, so a patterned background, a blink or a wing flap made the guess fail and the hair
   * froze (most FUNTRUMP-hair hybrids), or got pasted from the wrong pose over the eyes (Kek bodies). Now the body and the layer are
   * measured on the magenta-keyed renders (no background), on the head columns only, and every frame takes the SAME layer from one
   * reference frame, moved by the body's bob. A body whose pose changes between frames (Kek wings + Snibby claws) bobs one whole pose. */
  var hybridFramesBare = V.hybridFrames;
  function hairFollowsBody(art, opts, fr) {
    var h = art && art.hybrid, parts = h && h.parts;
    if (!h || !parts || !parts.length || !fr || fr.length < 2 || !hybridFramesBare) return fr;
    var keep = {};
    parts.forEach(function (q) { var d = V.partDef && V.partDef(q.sp, q.part); if (d && ((d.keep && d.kind === 'top') || (d.kind === 'arms' && h.shape === 'kek'))) keep[q.sp + ':' + q.part] = 1; }); /* kek-wings-1123: Snibby claws on Lord Kek erased his spread wings every other frame; the claws ride the body like a kept top */
    if (!Object.keys(keep).length) return fr;
    var armsK = Object.keys(keep).filter(function (k2) { var d2 = V.partDef(k2.split(':')[0], k2.split(':')[1]); return d2 && d2.kind === 'arms'; });
    var rest = parts.filter(function (q) { return !keep[q.sp + ':' + q.part]; }), KEY = { background: 'solid', bgColor: '#ff00ff', pattern: 'none' };
    var hRest = Object.assign({}, h, { parts: rest });
    var bare = hybridFramesBare(Object.assign({}, art, { hybrid: hRest }), opts);
    var bareK = hybridFramesBare(Object.assign({}, art, KEY, { hybrid: hRest }), opts);
    var fullK = hybridFramesBare(Object.assign({}, art, KEY), opts);
    var N = fr.length;
    if (!bare || !bareK || !fullK || bare.length !== N || bareK.length !== N || fullK.length !== N) return fr;
    var INK = [26, 16, 32], LOW = 28; /* rows from LOW down are the ground line: never moved */
    function corner(j) { return (j & 31) > 25 && (j >> 5) < 6; } /* the hybrid badge */
    function isKey(d, q) { return d[q] === 255 && d[q + 1] === 0 && d[q + 2] === 255; }
    function isInk(d, q) { return Math.abs(d[q] - INK[0]) + Math.abs(d[q + 1] - INK[1]) + Math.abs(d[q + 2] - INK[2]) <= 8; }
    function layer(f) { var a = fullK[f].data, b = bareK[f].data, m = new Uint8Array(1024), n = 0, l = 32, r = -1;
      for (var j = 0; j < 1024; j++) { if (corner(j) || (j >> 5) >= LOW) continue; var q = j * 4;
        if (a[q] !== b[q] || a[q + 1] !== b[q + 1] || a[q + 2] !== b[q + 2]) { m[j] = 1; n++; if (!isKey(a, q)) { l = Math.min(l, j & 31); r = Math.max(r, j & 31); } } } /* columns: where the layer paints (not where it only took the old top away) */
      m.n = n; m.l = l; m.r = r; return m; }
    function silOf(K) { var d = K.data, s = new Uint8Array(1024), n = 0; for (var j = 0; j < 1024; j++) if (!corner(j) && (j >> 5) < LOW && !isKey(d, j * 4)) { s[j] = 1; n++; } s.n = n; return s; }
    var Sb = bareK.map(silOf), Sf = fullK.map(silOf);
    /* reference pose: frame 0, unless the body changes pose between frames; then the fullest pose (most body pixels) */
    function fit(S, f, ref, l, r) { var best = null, area = 0, K = S === Sb ? bareK : fullK; /* shape AND colour: eyes and mouth move with the body, a ground shadow does not */
      for (var y0 = 0; y0 < LOW; y0++) for (var x0 = l; x0 <= r; x0++) if (S[ref][y0 * 32 + x0]) area++;
      for (var s = -2; s <= 2; s++) { var mis = 0, shp = 0;
        for (var y = 0; y < LOW; y++) for (var x = l; x <= r; x++) { var Y = y - s, j1 = y * 32 + x, j2 = Y * 32 + x, a = S[f][j1], b = (Y < 0 || Y >= LOW) ? 0 : S[ref][j2];
          if (a !== b) { mis++; shp++; } else if (a) { var p = K[f].data, o = K[ref].data, q1 = j1 * 4, q2 = j2 * 4; if (p[q1] !== o[q2] || p[q1 + 1] !== o[q2 + 1] || p[q1 + 2] !== o[q2 + 2]) mis++; } }
        if (!best || mis < best[1] || (mis === best[1] && Math.abs(s) < Math.abs(best[0]))) best = [s, mis, 0, shp]; }
      best[2] = area; return best; }
    var L0 = layer(0); if (L0.n < 8) return fr;
    var cl = Math.max(0, L0.l), cr = Math.min(31, L0.r);
    var rigid = true, f, k;
    for (f = 1; f < N; f++) { k = fit(Sb, f, 0, cl, cr); if (k[3] > Math.max(6, k[2] * 0.12)) rigid = false; } /* rigid = the same outline, moved (a blink or a mouth is fine) */
    var ref = 0;
    if (!rigid) { for (f = 1; f < N; f++) if (Sb[f].n > Sb[ref].n + 4) ref = f; }
    if (armsK.length) { rigid = true; ref = 1; } /* Lord Kek flaps his wings (KekSprite: spread on frames 0/3, folded on 1/2): keep the flap, take the claws from a wings-folded frame, measure the bob on his middle */
    var L = layer(ref); if (L.n < 8) return fr;
    cl = Math.max(0, L.l); cr = Math.min(31, L.r); if (armsK.length) { cl = 12; cr = 19; }
    var shift = []; for (f = 0; f < N; f++) shift[f] = f === ref ? 0 : fit(rigid ? Sb : Sf, f, ref, cl, cr)[0];
    if (shift.every(function (s, i) { return i === ref || s === 0; }) && rigid) { /* the body does not bob: the frames are already right */
      var same = true; for (f = 0; f < N && same; f++) { var Lf = layer(f); for (var j0 = 0; j0 < 1024; j0++) if (Lf[j0] !== L[j0]) { same = false; break; } } if (same) return fr; }
    function closeOutline(data, hair, bg) {
      var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]], add = [];
      function at(x, y) { return (x < 0 || y < 0 || x > 31 || y >= LOW || (x > 25 && y < 6)) ? -1 : y * 32 + x; }
      for (var j = 0; j < 1024; j++) if (hair[j] && !bg[j] && !isInk(data, j * 4)) { var x = j & 31, y = j >> 5;
        nb.forEach(function (dv) { var n = at(x + dv[0], y + dv[1]); if (n < 0 || hair[n] || !bg[n]) return; add.push(n); }); }
      add.forEach(function (n) { var q = n * 4; data[q] = INK[0]; data[q + 1] = INK[1]; data[q + 2] = INK[2]; data[q + 3] = 255; hair[n] = 1; bg[n] = 0; });
    }
    var srcK = fullK[ref].data, src = fr[ref].data, eraseK = srcK;
    /* kek-wings-1123: the claws take nothing away (his wings stay behind them); only a kept top may take the old top off */
    if (armsK.length) { var topOnly = hybridFramesBare(Object.assign({}, art, KEY, { hybrid: Object.assign({}, h, { parts: parts.filter(function (q) { return armsK.indexOf(q.sp + ':' + q.part) < 0; }) }) }), opts); eraseK = topOnly && topOnly[ref] ? topOnly[ref].data : null; }
    var topK = armsK.length ? topOnly : fullK;
    var out = fr.map(function (F, f) {
      var s = shift[f], data, hair = new Uint8Array(1024), bg = new Uint8Array(1024), j, q, t, y, x;
      if (rigid) {
        /* this frame's own body (blink, flap) + the reference layer moved with it */
        data = new Uint8ClampedArray(bare[f].data);
        for (j = 0; j < 1024; j++) bg[j] = isKey(bareK[f].data, j * 4) ? 1 : 0;
        /* what the kept top took away in THIS frame (Lord Kek's nemes ornament moves on its own) goes too */
        if (topK && topK[f]) for (j = 0; j < LOW * 32; j++) { if (bg[j] || corner(j) || !isKey(topK[f].data, j * 4)) continue; var fk0 = fullK[f].data, rd = fr[f].data, bj = j;
          if (!isKey(fk0, j * 4)) { for (var dd = 1; dd < 32 && bj === j; dd++) for (var sg0 = -1; sg0 <= 1 && bj === j; sg0 += 2) { var xx0 = (j & 31) + sg0 * dd; if (xx0 >= 0 && xx0 < 32 && isKey(fk0, ((j >> 5) * 32 + xx0) * 4)) bj = (j >> 5) * 32 + xx0; } }
          data[j * 4] = rd[bj * 4]; data[j * 4 + 1] = rd[bj * 4 + 1]; data[j * 4 + 2] = rd[bj * 4 + 2]; data[j * 4 + 3] = 255; bg[j] = 1; }
        for (j = 0; j < 1024; j++) { if (!L[j]) continue; y = (j >> 5) + s; x = j & 31; if (y < 0 || y >= LOW) continue; t = y * 32 + x; if (corner(t)) continue; q = j * 4;
          if (isKey(srcK, q)) { if (!eraseK || !isKey(eraseK, q)) continue; /* the layer took this pixel away (the old top came off): show the background here */
            var bq = isKey(fullK[f].data, t * 4) ? [fr[f].data, t * 4] : [src, q];
            data[t * 4] = bq[0][bq[1]]; data[t * 4 + 1] = bq[0][bq[1] + 1]; data[t * 4 + 2] = bq[0][bq[1] + 2]; data[t * 4 + 3] = 255; bg[t] = 1;
            continue; }
          data[t * 4] = src[q]; data[t * 4 + 1] = src[q + 1]; data[t * 4 + 2] = src[q + 2]; data[t * 4 + 3] = 255; hair[t] = 1; bg[t] = 0; }
      } else {
        /* the pose changes between frames: the whole reference pose bobs (no half-and-half bodies) */
        data = new Uint8ClampedArray(F.data);
        var fk = fullK[f].data;
        var bgPix = function (t2) { var x2 = t2 & 31, y2 = t2 >> 5; if (isKey(fk, t2 * 4)) return t2;
          for (var d = 1; d < 32; d++) for (var sg = -1; sg <= 1; sg += 2) { var xx = x2 + sg * d; if (xx >= 0 && xx < 32 && isKey(fk, (y2 * 32 + xx) * 4)) return y2 * 32 + xx; } return t2; };
        var clean = new Uint8ClampedArray(F.data);
        for (j = 0; j < LOW * 32; j++) if (!corner(j)) { var b0 = bgPix(j) * 4; clean[j * 4] = F.data[b0]; clean[j * 4 + 1] = F.data[b0 + 1]; clean[j * 4 + 2] = F.data[b0 + 2]; clean[j * 4 + 3] = 255; bg[j] = 1; }
        data = clean;
        for (j = 0; j < LOW * 32; j++) { if (isKey(srcK, j * 4) || corner(j)) continue; y = (j >> 5) + s; x = j & 31; if (y < 0 || y >= LOW) continue; t = y * 32 + x; if (corner(t)) continue; q = j * 4;
          data[t * 4] = src[q]; data[t * 4 + 1] = src[q + 1]; data[t * 4 + 2] = src[q + 2]; data[t * 4 + 3] = 255; bg[t] = 0; if (L[j]) hair[t] = 1; }
      }
      closeOutline(data, hair, bg);
      return Object.assign({}, F, { data: data });
    });
    return out;
  }
  V.hybridFrames = function (art, opts) { var fr = hybridFramesBare.apply(V, arguments); try { return hairFollowsBody(art, opts, fr); } catch (eHair) { return fr; } };
  V2Gear.install(BonusGear);
  BonusGear.DEFS['v2-black-eye'] = BonusGear.DEFS['v2-black-eye'] || { slot: 'face', tier: 0, label: 'Black eye', at: 'eyes', map: ['nVVn.....', 'VnnV.....', 'nVVn.....'] };
  /* black eye fit (2026-10-15, Jake: on Dodo it sat on the back of the head): traced on the real eye pixels of this species/stage/frame (drawEyeGear 'shiner'),
   * a bruise ring around the viewer-right eye, like eyewear; the old fixed 'eyes'-anchor map is only the fallback when no eye can be found. */
  BonusGear.DEFS['v2-black-eye'].v2eye = { s: 'shiner' };
  /* gear-fit 2026-11-23 (Jake: "these glasses don't fit", Poyofu #23620 Wojak Mythic, Pope #4528 Nakamoto Mythic): Rabbit-hole shades and the Teardrop gem
   * had no eye trace (v2-gear.js EYE_GEAR is a rule file, so it is set here, render only), so they were stamped as a fixed 9-px map at a guessed eye row:
   * a black blob between/above the eyes on tall or off-centre faces. Now traced on the real eyes like every other pair of shades. The map stays the icon. */
  if (BonusGear.DEFS['sig-nakamoto-face']) BonusGear.DEFS['sig-nakamoto-face'].v2eye = { s: 'shadow' }; /* sprite-qa 2026-11-24: traced hood shadow (drawEyeGear 'shadow'); the map below stays the icon + fallback */
  [['wr-shades', { s: 'glasses', f: 'n', l: ['n', 'Z'], drop: 1, up: 1, wide: 1 }], ['v2-teardrop-gem', { s: 'tear' }]].forEach(function (e) { var d0 = BonusGear.DEFS[e[0]]; if (d0 && !d0.v2eye) BonusGear.DEFS[e[0]] = Object.assign({}, d0, { v2eye: e[1] }); });
  /* shadow-face-1123 (Jake Nov 23 2026: "this black spot is like a shadowed face... it could look way cooler"): Nakamoto's ★ Shadowed face
   * was a flat grey-black block. Same size and slot, drawn here at render time only (the rule file v2-gear.js keeps its map, so no rsig change):
   * a deep void under a dark rim, two glowing Bitcoin-orange eyes and two little stars. Who is Satoshi? Nobody knows. */
  if (BonusGear.DEFS['sig-nakamoto-face'] && BonusGear.DEFS['sig-nakamoto-face'].map && BonusGear.DEFS['sig-nakamoto-face'].map.length === 8)
    BonusGear.DEFS['sig-nakamoto-face'].map = ['.jjjjj.', 'jnnnnWj', 'jnnnnnj', 'jYEnYEj', 'jnnnnnj', 'jcnnnnj', 'jnnnnnj', '.jjjjj.'];
  BonusGear.DEFS['v2-rumble-crown'] = BonusGear.DEFS['v2-rumble-crown'] || { slot: 'head', tier: 3, label: 'Rumble crown', at: 'head', dy: -1, map: ['y.y.y', 'yyyyy', 'yQyQy'] };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  /* Unfreeze hotfix (2026-10-14): with thousands of pets the old 300 ms tick repainted EVERY animated canvas (on screen or not, allocating a
   * new ImageData each time) and animate() re-filtered the whole list per canvas (O(n^2) on render). Now: ImageData cached per frame,
   * animate() is O(1) (Map), and the tick only repaints canvases that are connected AND on screen (IntersectionObserver), never when the tab is hidden. */
  var idCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function imgOf(img) { var d = idCache && idCache.get(img); if (!d) { d = new ImageData(new Uint8ClampedArray(img.data), 32, 32); if (idCache && img && typeof img === 'object') idCache.set(img, d); } return d; }
  /* giant-look-1128 (Jake: 'giant pets dont actually look giant', picked all 3 looks). DISPLAY ONLY.
   * A Giant's 64 px scene used to be squeezed back into the same box as a normal pet, so it looked normal-sized.
   * Now any card canvas 48 px or wider keeps its box but the Giant is drawn 1.6x bigger from the box's bottom edge,
   * so it bursts out over the top of its card, with a heavy shadow and an occasional stomp.
   * The scene's background stays only inside the card's own box; outside it is see-through. Clicks pass through to the card.
   * Smaller canvases (icons, table rows) keep the old squeezed view. A container with class xg-off opts out. */
  var XG_MIN = 48, xgCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null, xgCssOn = false;
  function xgCss() { if (xgCssOn || typeof document === 'undefined') return; xgCssOn = true; var st = document.createElement('style'); st.id = 'xgGiantCss';
    /* 1.6x from the box's bottom edge: about half again as tall as the pets around it, head over the card's top; the card's
     * content-visibility (paint containment) would clip it, so a card holding a Giant paints normally (39 Giants: no cost). */
    st.textContent = 'canvas.xg-giant{transform:scale(1.6);transform-origin:50% 100%;background:transparent!important;border-radius:0!important;box-shadow:none!important;outline:0!important;overflow:visible!important;pointer-events:none;position:relative;z-index:1;animation:xgStomp 7s ease-out infinite}'
      + '*:has(>canvas.xg-giant){content-visibility:visible!important;contain:none!important;overflow:visible!important}'
      + '.pet:has(>canvas.xg-giant){padding-top:max(8px,22%)}' /* a My Pets / breed card makes room so the head pops over its own top edge, not over the row above */
      + '@keyframes xgStomp{0%,84%,100%{transform:scale(1.6)}87%{transform:translateY(-4%) scale(1.6)}90%{transform:translateY(0) scale(1.648,1.552)}92%{transform:translateX(-1.2%) scale(1.6)}94%{transform:translateX(1.2%) scale(1.6)}96%{transform:translateX(-.6%) scale(1.6)}98%{transform:scale(1.6)}}'
      + '.pc-art:has(>canvas.xg-giant){overflow:visible!important;overflow-x:clip!important}.pc-art>canvas.xg-giant{transform:scale(1.2);animation-name:xgStompP}'
      + '@keyframes xgStompP{0%,84%,100%{transform:scale(1.2)}87%{transform:translateY(-2%) scale(1.2)}90%{transform:translateY(0) scale(1.236,1.164)}92%{transform:translateX(-1.2%) scale(1.2)}94%{transform:translateX(1.2%) scale(1.2)}96%{transform:translateX(-.6%) scale(1.2)}98%{transform:scale(1.2)}}'
      + '.xg-strip{display:block;width:100%!important;height:auto!important;aspect-ratio:auto!important;max-width:340px!important;margin:0 auto 8px;image-rendering:pixelated;border:3px solid #000;border-radius:4px;background:linear-gradient(#2a2346,#171329)}.xg-cap{text-align:center;font-size:12px;margin:-4px 0 8px;opacity:.9}'
      + '@media (prefers-reduced-motion:reduce){canvas.xg-giant{animation:none}}';
    (document.head || document.documentElement).appendChild(st); }
  function xgData(rs) { var hit = xgCache && xgCache.get(rs); if (hit) return hit;
    var d = new Uint8ClampedArray(rs.data), bg = [d[0], d[1], d[2]], x, y, i, x0 = 64, x1 = -1, y1 = -1;
    var isBg = function (j) { return Math.abs(d[j] - bg[0]) + Math.abs(d[j + 1] - bg[1]) + Math.abs(d[j + 2] - bg[2]) < 24; };
    for (y = 0; y < 64; y++) for (x = 0; x < 64; x++) if (!isBg((y * 64 + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (x1 >= 0) { /* heavy ground shadow + floor cracks, inside the card's own box (columns 16-47, rows 32-63) */
      var cx = (x0 + x1 + 1) / 2, hw = Math.min(17, (x1 - x0 + 1) / 2 + 3), sy = Math.min(62, y1);
      for (y = sy - 1; y < 64; y++) for (x = 16; x < 48; x++) { var ex = (x + .5 - cx) / hw, ey = (y + .5 - (sy + 1.5)) / 2.6; i = (y * 64 + x) * 4;
        if (ex * ex + ey * ey <= 1 && isBg(i)) { d[i] = Math.round(d[i] * .35); d[i + 1] = Math.round(d[i + 1] * .35); d[i + 2] = Math.round(d[i + 2] * .35); } }
      [[17, 63], [18, 62], [19, 62], [20, 61], [21, 61], [46, 63], [45, 62], [44, 62], [43, 61], [42, 61]].forEach(function (q) { i = (q[1] * 64 + q[0]) * 4; if (isBg(i)) { d[i] = 10; d[i + 1] = 8; d[i + 2] = 14; } }); }
    for (y = 0; y < 64; y++) for (x = 0; x < 64; x++) { if (x >= 16 && x < 48 && y >= 32) continue; i = (y * 64 + x) * 4; if (isBg(i)) d[i + 3] = 0; }
    var out = typeof ImageData !== 'undefined' ? new ImageData(d, 64, 64) : { data: d, width: 64, height: 64 }; if (xgCache) xgCache.set(rs, out); return out; }
  function giantOff(c) { if (!c._xg) return; c._xg = 0; c.classList.remove('xg-giant'); c.style.animationDelay = ''; }
  function giantPaint(c, img, rs) {
    if (c._xgSmall || (c.closest && c.closest('.xg-off'))) return false;
    var w0 = c.offsetWidth; if (w0 && w0 < XG_MIN) { c._xgSmall = 1; return false; }
    if (c._rareStyle) { c.style.width = c._rareStyle.width; c.style.height = c._rareStyle.height; c.style.maxWidth = c._rareStyle.maxWidth; c._rareStyle = null; }
    xgCss(); if (c.width !== 64 || c.height !== 64) c.width = c.height = 64;
    c.getContext('2d').putImageData(xgData(rs), 0, 0);
    if (!c._xg) { c._xg = 1; c.classList.add('xg-giant'); c.style.animationDelay = (-Math.random() * 7).toFixed(2) + 's'; /* giants never stomp in step */
      if (!w0 && typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(function () { var w1 = c.offsetWidth; if (c._xg && w1 && w1 < XG_MIN) { c._xgSmall = 1; giantOff(c); paint(c, img); } }); }
    if (c._mfx) mythDetach(c); if (window.V2Looks && (c._lkx || V2Looks.info(img))) V2Looks.attach(c, img); if (window.V2Weird && (img.wl || c._wlx)) V2Weird.attach(c, img);
    return true; }
  /* giant-look-1128 pet page: the Giant on a strip of grass next to two normal pets (the owner's own when it has some) and a tree,
   * all at the same pixel size, with a height ruler, so 'twice as tall' is plain to see. Display only; nothing here touches the rules. */
  function xgCut(p, w) { var mk = function (bg) { var q = Object.assign({}, p, { art: Object.assign({}, p.art, { background: 'solid', bgColor: bg, pattern: 'none' }) }); var f = petFrames(q, w, { noHunger: true }); return f && f[0] ? nativeFrame(f[0]) : null; };
    var A = mk('#ff00fe'), B = mk('#00ff01'); if (!A || !B || (A.width || 32) !== (B.width || 32)) return null; var S = A.width || 32, d = new Uint8ClampedArray(A.data), x0 = S, y0 = S, x1 = -1, y1 = -1, x, y, i;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) { i = (y * S + x) * 4; if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 60 || (S === 32 && x >= 27 && y < 5)) d[i + 3] = 0; else { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) return null; var c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').putImageData(new ImageData(d, S, S), -x0, -y0, x0, y0, c.width, c.height); return c; }
  function xgBuddies(p, w) { var list = (w && w.pets) || [], same = [], any = [], n = 0;
    for (var i = list.length - 1; i >= 0 && n < 60000 && (same.length < 2); i--, n++) { var q = list[i]; if (!q || q === p || !q.art || q.dead || q.released || q.zombie || (q.art.rareHatch) || (q.stage || 0) < 3 || q.owner !== p.owner) continue; if (q.species === p.species) same.push(q); else if (any.length < 2) any.push(q); }
    var out = same.concat(any).slice(0, 2); if (out.length < 2) for (var j = list.length - 1; j >= 0 && out.length < 2 && j > list.length - 4000; j--) { var r = list[j]; if (r && r !== p && r.art && !r.art.rareHatch && !r.dead && !r.zombie && (r.stage || 0) >= 3 && out.indexOf(r) < 0) out.push(r); }
    return out; }
  function giantStrip(box, p, w) { if (!box || !box.parentNode) return; var old = box.parentNode.querySelector('.xg-strip-wrap'), rh = p && p.art && p.art.rareHatch;
    if (!rh || rh.version !== 1 || rh.kind !== 'giant' || !p.stage || p.dead) { if (old) old.parentNode.removeChild(old); return; }
    var key = p.id + ':' + p.stage + ':' + (w && w.tip); if (old && old._k === key) return;
    var G = xgCut(p, w); if (!G) return; xgCss(); var buds = xgBuddies(p, w).map(function (q) { return { p: q, c: xgCut(q, w) }; }).filter(function (b) { return b.c; });
    var GY = 54, H = 62, W = 156, c = document.createElement('canvas'); c.width = W; c.height = H; c.className = 'xg-strip'; var g = c.getContext('2d');
    g.fillStyle = '#3c7a3a'; g.fillRect(0, GY, W, H - GY); g.fillStyle = '#000'; g.fillRect(0, GY, W, 1); g.fillStyle = '#2f6430'; for (var x = 1; x < W; x += 4) g.fillRect(x, GY + 3 + (x % 8 ? 0 : 2), 2, 1);
    var top = GY - G.height; g.fillStyle = '#000'; g.fillRect(2, top - 1, 5, GY - top + 1); for (var y = GY - 1, k = 0; y >= top; y -= 4, k++) { g.fillStyle = k % 2 ? '#000' : '#ffd166'; g.fillRect(3, Math.max(top, y - 3), 3, Math.min(4, y - top + 1)); }
    var bx = 12; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); if (g.ellipse) g.ellipse(bx + G.width / 2, GY + 1, G.width * .42, 2.2, 0, 0, Math.PI * 2); g.fill(); g.drawImage(G, bx, GY - G.height + 1); bx += G.width + 6;
    buds.forEach(function (b) { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); if (g.ellipse) g.ellipse(bx + b.c.width / 2, GY + 1, b.c.width * .42, 1.5, 0, 0, Math.PI * 2); g.fill(); g.drawImage(b.c, bx, GY - b.c.height + 1); bx += b.c.width + 4; });
    if (bx + 14 <= W) { g.fillStyle = '#000'; g.fillRect(bx + 4, GY - 9, 4, 9); g.fillStyle = '#6b3f1d'; g.fillRect(bx + 5, GY - 8, 2, 8); g.fillStyle = '#000'; g.fillRect(bx, GY - 20, 12, 12); g.fillStyle = '#2f8f3a'; g.fillRect(bx + 1, GY - 19, 10, 10); g.fillStyle = '#49b04f'; g.fillRect(bx + 2, GY - 18, 4, 3); }
    var wrap = document.createElement('div'); wrap.className = 'xg-strip-wrap'; wrap._k = key; wrap.appendChild(c);
    var cap = document.createElement('div'); cap.className = 'xg-cap'; cap.textContent = 'GIANT: twice as tall as a normal pet' + (buds.length ? ' (next to ' + buds.map(function (b) { return '#' + b.p.id; }).join(' and ') + ')' : '');
    wrap.appendChild(cap); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'This Giant on the grass next to normal pets: twice as tall');
    if (old) old.parentNode.replaceChild(wrap, old); else box.parentNode.insertBefore(wrap, box.nextSibling); }
  function paint(c, img) { if (!img || !img.data || img.data.length !== 4096) { if (window.console) console.warn('paint: skipped a malformed frame'); return; } if (img.rareScene) {
      var rs=img.rareScene;
      if(!rs.data||rs.width!==64||rs.height!==64||rs.data.length!==16384)throw new Error('invalid expanded rare scene');
      if(rs.kind==='giant'&&giantPaint(c,img,rs))return;
      giantOff(c);
      if(!c._rareStyle){var cs=window.getComputedStyle?getComputedStyle(c):null;c._rareStyle={width:c.style.width,height:c.style.height,maxWidth:c.style.maxWidth};c._rareBasePx=(cs&&parseFloat(cs.width))||c.clientWidth||32;}
      c.width=c.height=64;c.style.width='min(100%, '+Math.round(c._rareBasePx*2)+'px)';c.style.height='auto';c.style.maxWidth='100%';
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rs.data),64,64),0,0);
      if(c._mfx)mythDetach(c);if(window.V2Looks&&(c._lkx||V2Looks.info(img)))V2Looks.attach(c,img);if(window.V2Weird&&(img.wl||c._wlx))V2Weird.attach(c,img); /* weird-looks-1128 */return;
    }
    giantOff(c);
    if(c._rareStyle){c.style.width=c._rareStyle.width;c.style.height=c._rareStyle.height;c.style.maxWidth=c._rareStyle.maxWidth;c._rareStyle=null;c.width=c.height=32;}
    /* goobys-grid-1107: a card canvas that was a 64px rare scene, or that still holds a previous frame, must be cleared before the 32px sprite is drawn or the old pixels smear across the card */
    if (c.width !== 32 || c.height !== 32) { c.width = c.height = 32; }
    var pg = c.getContext('2d'); pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, c.width, c.height); pg.putImageData(imgOf(img), 0, 0); if (MYTH_MODE || c._mfx) mythAttach(c, img); if (window.V2Looks && (c._lkx || V2Looks.info(img))) V2Looks.attach(c, img); if (window.V2Weird && (img.wl || c._wlx)) V2Weird.attach(c, img); /* weird-looks-1128 */ } /* wiz-black-fix: never throw on a bad frame */
  var animated = new Map(), seen = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (es) { es.forEach(function (e) { var a = animated.get(e.target); if (!a) return; var was = a.vis; a.vis = e.isIntersecting; if (a.vis && !was) ensureOutline(e.target); }); }) : null;
  /* shared clock (Nov 26 2026, smooth): the 300 ms sprite step runs inside requestAnimationFrame, so every pet flips in the same frame the browser
   * paints anyway (and the same frame the Mythic outlines draw in), instead of a separate timer that forced its own extra paint between frames. */
  var animRaf = 0, animT = 0, ANIM_STILL = (function () { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } })(); /* reduced motion: plain timer, no animation frames requested */
  function animTick() { animRaf = 0; if (typeof document !== 'undefined' && document.hidden) return; if (!animated.size) return;
    animated.forEach(function (a, c) { if (!c.isConnected) { animated.delete(c); if (seen) seen.unobserve(c); return; } if (seen && !a.vis) return; a.f = (a.f + 1) % a.fr.length; paint(c, a.fr[a.f]); });
    animKick(); } /* wake for one frame every 300 ms, no frame loop in between */
  function animKick() { if (animRaf || animT) return; animT = setTimeout(function () { animT = 0; if (ANIM_STILL || typeof requestAnimationFrame === 'undefined') animTick(); else animRaf = requestAnimationFrame(animTick); }, 300); }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', function () { if (!document.hidden) animKick(); });
  function animate(c, fr) { c._fr = fr; c._frStill = false; paint(c, fr[0]); if (fr.length > 1) { var o = animated.get(c); animated.set(c, { fr: fr, f: 0, vis: o ? o.vis : !seen }); if (seen && !o) seen.observe(c); animKick(); } else if (animated.has(c)) { animated.delete(c); if (seen) seen.unobserve(c); } return c; }

  // ---------------------------------------------------------------- v2 face spots (2026-10-14): nose + mouth found on the ACTUAL bare sprite
  /** faceSpots(bareImg, a) -> { ey, ex, nose:{x0,x1,y0,y1}|null, mouth:{x,y,src} }. bareImg = the gear-less render on the magenta key; a = BonusGear.anchors().
   * mouth: first row under the eyes with >= 2 mouth-pink (#e04060) silhouette pixels near the face centre; else the first dark run (>= 3 px)
   * under the eyes / nose; else a per-species fallback. nose: dark (#1a1020) pixels between the eyes and the row above the mouth, near the centre. */
  var FACE_FALLBACK = { /* rows below the eye line when nothing is detected (eyeless poses, beaks, masks) */ dodo: { nose: 2, mouth: 4 }, wojak: { nose: 3, mouth: 5 }, chud: { nose: 3, mouth: 5 }, chad: { nose: 3, mouth: 5 } };
  function faceSpots(img, a, species) {
    var d = img.data, px = function (x, y) { var i = (y * 32 + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    var isC = function (x, y, c) { if (x < 0 || y < 0 || x > 31 || y > 31 || !a.isSil(x, y)) return false; var p = px(x, y); return Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 24; };
    var PINK = [0xe0, 0x40, 0x60], LIPRED = [0xcd, 0x00, 0x00], INK = [0x1a, 0x10, 0x20], eL = a.eyeL, eR = a.eyeR, ey, ex, eyePx = {};
    [eL, eR].forEach(function (e) { if (e) e[2].forEach(function (q) { eyePx[q[0] + ',' + q[1]] = 1; }); });
    if (eL && eR) { ey = Math.round((eL[1] + eR[1]) / 2); ex = (eL[0] + eR[0]) / 2; }
    else if (eL || eR) { var e1 = eL || eR; ey = e1[1]; ex = e1[0] + (e1[0] < 16 ? 3 : -3); }
    else { ey = a.minY + Math.round((a.maxY - a.minY) * 0.35); ex = (a.minX + a.maxX) / 2; }
    var fb = FACE_FALLBACK[species] || { nose: 3, mouth: 5 }, mouth = null, nose = null, x, y;
    for (y = ey + 2; y <= Math.min(28, ey + 12) && !mouth; y++) { var xs = []; for (x = Math.round(ex - 7); x <= Math.round(ex + 7); x++) if (isC(x, y, PINK) || isC(x, y, LIPRED)) xs.push(x); /* naka-face-card: Nakamoto's card-red lips count as the mouth */
      if (xs.length >= 2) mouth = { x: Math.round(xs.reduce(function (s, v) { return s + v; }, 0) / xs.length), y: y, src: 'pink' }; }
    function noseIn(y0, y1) { var b = null; for (var yy = y0; yy <= y1; yy++) for (var xx = Math.round(ex - 3); xx <= Math.round(ex + 3); xx++) if (isC(xx, yy, INK) && !eyePx[xx + ',' + yy] && a.isSil(xx - 1, yy) && a.isSil(xx + 1, yy) && a.isSil(xx, yy - 1) && a.isSil(xx, yy + 1)) { /* interior dark pixels only (not the outline) */
      b = b || { x0: 99, x1: -1, y0: 99, y1: -1 }; b.x0 = Math.min(b.x0, xx); b.x1 = Math.max(b.x1, xx); b.y0 = Math.min(b.y0, yy); b.y1 = Math.max(b.y1, yy); } return b; }
    if (mouth) nose = noseIn(ey + 2, mouth.y - 2);
    else { // no pink: mouth = first dark run >= 3 under the eyes; anything dark above it (and below the eyes) is the nose
      // dark runs (>= 3 px) under the eyes, grouped by touching rows: one group = the mouth line; two or more = nose (first) + mouth (last; e.g. Bobo)
      var runs = [], yMax = Math.min(28, ey + Math.max(5, Math.round((a.maxY - a.minY) * 0.3))); // stay on the face (not the body / feet lines)
      for (y = ey + 2; y <= yMax; y++) { var run = 0, best = null; for (x = Math.round(ex - 6); x <= Math.round(ex + 6) + 1; x++) { if (isC(x, y, INK) && !eyePx[x + ',' + y]) { run++; if (run >= 3) best = [x - run + 1, x]; } else run = 0; }
        if (best) runs.push({ y: y, x0: best[0], x1: best[1] }); }
      var groups = []; runs.forEach(function (r) { var g = groups[groups.length - 1]; if (g && r.y - g[g.length - 1].y <= 1) g.push(r); else groups.push([r]); });
      groups = groups.slice(0, 3);
      if (groups.length) { var mg = groups.length > 1 ? groups[groups.length - 1] : groups[0], mr = mg[0]; mouth = { x: Math.round((mr.x0 + mr.x1) / 2), y: mr.y, src: groups.length > 1 ? 'line+nose' : 'line' }; }
      if (mouth) nose = noseIn(ey + 2, mouth.y - 2);
      if (!mouth) mouth = { x: Math.round(ex), y: Math.min(28, ey + fb.mouth), src: 'fallback' }; }
    if (species === 'dodo' && (eL || eR)) { // beak = the dodo's nose: red pixels just right of the eye; the ring goes through the beak's upper edge
      var ee = eR || eL, bk = null; for (y = ee[1] - 1; y <= ee[1] + 3; y++) for (x = ee[0] + 1; x < 32; x++) { if (!a.isSil(x, y)) continue; var q = px(x, y); if (q[0] >= 0xa0 && q[1] < 0x70 && q[2] < 0x70) {
        bk = bk || { x0: 99, x1: -1, y0: 99, y1: -1 }; bk.x0 = Math.min(bk.x0, x); bk.x1 = Math.max(bk.x1, x); bk.y0 = Math.min(bk.y0, y); bk.y1 = Math.max(bk.y1, y); } }
      if (bk) { nose = bk; nose.beak = true; ex = bk.x1 - 3; if (mouth.y <= bk.y1 + 1) mouth = { x: Math.round((bk.x0 + bk.x1) / 2), y: bk.y1 + 1, src: 'beak' }; } }
    /* Peepo nostrils are dark green (#2d5b18), not the ink the nose pass looks for, so the hoop was landing above the holes. */
    if (species === 'peepo') {
      for (y = ey + 2; y <= Math.min(28, ey + 14); y++) { var reds = []; for (x = 0; x < 32; x++) { if (!a.isSil(x, y)) continue; var lp = px(x, y); if (Math.abs(lp[0] - 214) + Math.abs(lp[1] - 48) + Math.abs(lp[2] - 49) < 36) reds.push(x); }
        if (reds.length >= 3) { mouth = { x: Math.round(reds.reduce(function (s, v) { return s + v; }, 0) / reds.length), y: y, src: 'peepo' }; break; } }
      var hits = [], yN0 = ey + 1, yN1 = mouth ? mouth.y - 1 : ey + 8;
      var dark = function (x2, y2) { var qn = px(x2, y2); return Math.abs(qn[0] - 45) + Math.abs(qn[1] - 91) + Math.abs(qn[2] - 24) <= 18; };
      for (y = yN0; y <= yN1; y++) for (x = 1; x < 31; x++) { if (!a.isSil(x, y) || !dark(x, y)) continue; if (dark(x - 1, y) || dark(x + 1, y)) continue; if (a.isSil(x, y - 1) && a.isSil(x, y + 1)) hits.push([x, y]); }
      var bestY = -1; hits.forEach(function (q) { if (q[1] > bestY) bestY = q[1]; }); /* the pair closest to the mouth */
      var dots = hits.filter(function (q) { return q[1] === bestY; });
      if (dots.length >= 1 && dots.length <= 4) { nose = { x0: 99, x1: -1, y0: 99, y1: -1, peepo: true };
        dots.forEach(function (q) { nose.x0 = Math.min(nose.x0, q[0]); nose.x1 = Math.max(nose.x1, q[0]); nose.y0 = Math.min(nose.y0, q[1]); nose.y1 = Math.max(nose.y1, q[1]); }); } }
    return { ey: ey, ex: ex, nose: nose, mouth: mouth, fallbackNoseY: Math.min(mouth.y - 2, ey + fb.nose) };
  }
  /** fit audit 2026-10-14 (v2 only; bonus-gear.js untouched): keep held/hat maps inside the 32x32 canvas. Hands sit at armor row + 2, which pushes tall
   * held pieces off the bottom on bottom-heavy sprites (Wojak, KEVIN...); tall hats on big Mythic heads poke off the top. We hand BonusGear.apply a view of
   * the anchors that lifts the hand row / lowers the head top just enough. */
  /* core pieces redrawn v2-side (2026-10-14, Jake; pet-core / token art untouched): drawn as v2 overlays on the detected head instead of pet-core's crown map.
   * Laurel wreath: two leafy green branches (paired leaves, light M / dark m) curving up round the crown, open at the top, tied with a gold knot at the front. */
  var CORE_OVERLAY = { laurel: { slot: 'crown', tier: 0, label: 'Laurel wreath', at: 'head', dy: 4, v2core: true,
    map: ['.M.........M.', 'Mm.........mM', 'mM.........Mm', 'Mm.........mM', '.mM.......Mm.', '..mMm.g.mMm..'] } };
  var HAT_SIT = { 'pimp-hat': 1, 'hard-hat': 2, 'mcd-visor': 1, 'based-cap': 1, 'short-hat': 1, 'moon-cap': 1, 'shell-helm': 2, 'bino-hat': 1, 'party-hat': 1, 'smug-cap': 1,
    'v2-wojak-hat': 1, 'v2-chud-hat': 1, 'v2-bobo-hat': 1, 'v2-mumu-hat': 1, 'v2-snibby-hat': 1, 'v2-dodo-hat': 1, 'v2-kevin-hat': 1, 'v2-doge-hat': 1, 'v2-sarutobi-hat': 1, 'v2-lenny-hat': 1, 'v2-peepo-hat': 1 };
  function fitAnchors(id, a) { var d = BonusGear.DEFS[id]; if (!d || !d.map || !d.map.length || !a) return a; var h = d.map.length;
    if (d.at === 'handR' || d.at === 'handL') { var r0 = a.row, row = function (r) { var y = r0(r); return r === a.gear.armor[0] ? Math.min(y, 32 - h + Math.floor(h / 2) - 2) : y; };
      // the hand sits at the body's edge on the rows the piece covers (not the widest point of the sprite, e.g. Dodo's beak), so it never floats in the air
      var hy = row(a.gear.armor[0]) + 2, y0, mx = -1, mn = 99, x, y;
      /* gear-fit 2026-10-16 (owner approved): Nakamoto's bust-style body (Hatchling-Adult only) ends above the armour row, so low held pieces hung below it;
       * keep the held piece's bottom on the body's lowest rows. */
      if (a.spId === 'nakamoto' && a.stage >= 1 && a.stage <= 3 && hy + Math.ceil(h / 2) > a.maxY - 1) { var hy2 = Math.max(a.minY + h, a.maxY - 1 - Math.ceil(h / 2)); /* audit fix 2026-10-20: one row higher, so long blades (Black Swan quill) stay on the body in the up frame */ row = (function (r1, d1) { return function (r) { return r === a.gear.armor[0] ? r1(r) - d1 : r1(r); }; })(row, hy - hy2); hy = hy2; }
      y0 = hy - Math.floor(h / 2);
      var yA = Math.max(0, y0); if (a.spId === 'nakamoto' && a.stage >= 1 && a.stage <= 3) yA = Math.max(yA, y0 + h - 4); /* audit fix 2026-10-20: on his bust body the wide head bobs into the piece's top rows in the up frame; fit the grip to the body rows only */
      for (y = yA; y < Math.min(a.maxY - 1, y0 + h); y++) for (x = 0; x < 32; x++) if (a.isSil(x, y)) { mx = Math.max(mx, x); mn = Math.min(mn, x); }
      var v = Object.assign({}, a, { row: row }); if (mx >= 0 && d.at === 'handR' && mx < a.maxX - 1) v.maxX = mx + 1; if (mn < 99 && d.at === 'handL' && mn > a.minX + 1) v.minX = mn - 1;
      /* one pixel in from the frame when a held piece would touch the edge */
      var hw = d.map[0].length; if (d.at === 'handR' && Math.min(32 - hw, v.maxX - 1) + hw - 1 >= 31 && v.maxX > 2) v.maxX -= 1;
      if (d.at === 'handL' && Math.max(0, v.minX - hw + 2) <= 0 && v.minX < 30) v.minX += 1; return v; }
    if (d.at === 'tallR') { var tm = -1, ty; for (ty = 28 - h; ty < Math.min(a.maxY - 1, 28); ty++) for (var tx = 0; tx < 32; tx++) if (a.isSil(tx, ty)) tm = Math.max(tm, tx);
      if (tm >= 0 && tm < a.maxX - 1) return Object.assign({}, a, { maxX: tm + 1 }); }
    if (d.at === 'head' && HAT_SIT[id] != null) { /* hat-height pass 2026-10-14 (Jake): brimmed / cone / cap hats rest ON the head: the brim row sits HAT_SIT[id] rows into
       * the topmost silhouette pixel under the hat's bottom-row columns (dy used to sink them into the head, e.g. Pepe's hat between his eyes). Crowns, headsets,
       * bands and the snug beanie are untouched. The view keeps the hat's horizontal centre (headCx reads isSil at minY+1..3, so isSil is shifted with minY). */
      var hcx = 16, sx0 = 0, n0 = 0, yy, xx; for (yy = a.minY + 1; yy <= a.minY + 3; yy++) for (xx = 0; xx < 32; xx++) if (a.isSil(xx, yy)) { sx0 += xx; n0++; } if (n0) hcx = Math.round(sx0 / n0) + 0.5;
      var w = d.map[0].length, hx0 = Math.floor(hcx - w / 2), last = d.map[h - 1], crown = 99;
      for (xx = 0; xx < w; xx++) if (last[xx] !== '.') for (yy = 0; yy < 32; yy++) if (a.isSil(hx0 + xx, yy)) { crown = Math.min(crown, yy); break; }
      var k = crown < 99 ? a.minY + (d.dy || 0) - (crown + HAT_SIT[id]) : 0, base = a.minYTop != null ? a.minYTop : a.minY; if (k < 0) k = 0;
      var t2 = base - k - h + 1 + (d.dy || 0); if (t2 < 0) k += t2; /* never off the top (constant across frames) */
      if (k > 0) { var src = a; return liftHeadAnchor(Object.assign({}, a, { minY: a.minY - k, isSil: function (x2, y2) { return src.isSil(x2, y2 + k); } }), id); } }
    if (d.at === 'head') { /* hat-bob fix 2026-10-14: clamp from the highest head top across the animation (a.minYTop) so the shift is constant and tall hats bob with the head */ var top = (a.minYTop != null ? a.minYTop : a.minY) - h + 1 + (d.dy || 0); if (top < 0) return liftHeadAnchor(Object.assign({}, a, { minY: a.minY - top }), id); }
    return liftHeadAnchor(a, id); }
  /* Per-species head lift for overlay hats/crowns that cross the eyes. Peepo is placed separately (placePeepoHead). */
  var HEAD_LIFT = { wojak: 2, mumu: 2, snibby: 2, doge: 1, rabbit: 1 };
  function headLiftFor(sp, id) { if (sp === 'dodo' && /crown/.test(id || '')) return 2; return HEAD_LIFT[sp] || 0; }
  function liftHeadAnchor(a, id) { var n = a && headLiftFor(a.spId, id); if (!n) return a; var d = BonusGear.DEFS[id], h = d && d.map ? d.map.length : 4, dy = (d && d.dy) || 0;
    var lift = n, top = a.minY - lift - h + 1 + dy; if (top < 1) lift = Math.max(0, lift - (1 - top)); if (!lift) return a;
    var src = a; return Object.assign({}, a, { minY: a.minY - lift, isSil: function (x2, y2) { return src.isSil(x2, y2 + lift); } }); }
  function scaleMap(map, k) { if (!map || !map.length || k >= 0.98) return map; var h = map.length, w = map[0].length, nh = Math.max(3, Math.round(h * k)), nw = Math.max(3, Math.round(w * k)); if (nh === h && nw === w) return map; var out = [], y, x, sy, row;
    for (y = 0; y < nh; y++) { sy = Math.min(h - 1, Math.floor(y * h / nh)); row = ''; for (x = 0; x < nw; x++) row += map[sy].charAt(Math.min(w - 1, Math.floor(x * w / nw))); out.push(row); } return out; }
  function eyeTopOf(a) { var t = 99; [a.eyeL, a.eyeR].forEach(function (e) { if (e && e[2]) e[2].forEach(function (p) { if (p[1] < t) t = p[1]; }); }); return t > 40 ? null : t; }
  /* Peepo: brim sits one row above the eye whites, scaled slightly so tall hats (party, pimp) stay inside the frame. */
  function placePeepoHead(id, a) { var d = BonusGear.DEFS[id]; if (!d || d.at !== 'head' || !d.map || !d.map.length) return null;
    var et = eyeTopOf(a); if (et == null) et = a.minY + 3; var space = Math.max(3, et - 2), map = d.map;
    if (map.length > space) map = scaleMap(map, space / map.length); else map = scaleMap(map, 0.86);
    var h = map.length, brim = Math.max(0, et - 2), guard = 0;
    while (brim - h + 1 < 2 && h > 4 && guard++ < 5) { map = scaleMap(map, 0.75); h = map.length; }
    if (brim - h + 1 < 2) brim = h + 1; /* room for the ink outline under the frame */
    var tmp = id + '~peepo'; BonusGear.DEFS[tmp] = Object.assign({}, d, { map: map, dy: 0 });
    return { id: tmp, a: Object.assign({}, a, { minY: brim }) }; }
  /* Sarutobi's feather cap is taller than the frame. Shrink it so the feathers stay on the canvas. */
  function placeScaled(id, k) { var d = BonusGear.DEFS[id]; if (!d || !d.map) return null; var map = scaleMap(d.map, k), tmp = id + '~s' + k; if (map === d.map) return null;
    BonusGear.DEFS[tmp] = Object.assign({}, d, { map: map }); return tmp; }
  /** where a v2 face piece goes: 'v2mouth' (grill: centred on the mouth row, never above the nose) / 'v2nose' (hoop through the nose's right edge). */
  function facePos(at, map, sp) {
    var w = map[0].length, h = map.length, n = sp.nose, m = sp.mouth;
    if (at === 'v2mouth') return [m.x - Math.floor(w / 2), Math.max(m.y, n ? n.y1 + 1 : 0)];
    // polish pass: septum pieces hang from the nose bottom (centred on the nose); a stud sits on the nose's right edge; the cig's bottom row is the mouth row, starting at the mouth
    var noM = !n && m && m.src !== 'fallback', ncx = n ? Math.round((n.x0 + n.x1) / 2) : noM ? m.x : Math.round(sp.ex), nyb = n ? n.y1 : noM ? m.y - 2 : sp.fallbackNoseY; /* redraw-3 2026-10-14 (Jake): no detected nose (Doge, Nakamoto) -> the nose sits just above the mouth */
    if (at === 'v2septum') return [ncx - Math.floor(w / 2), Math.max(n ? n.y0 : 0, Math.min(nyb, m.y - h))]; /* redraw-3: the hoop's bottom row stays ABOVE the mouth row (it used to hang over the mouth on Wojak/Chud) */
    if (at === 'v2stud') { var r = map.map(function (row) { return row.replace(/\.+$/, '').length; }), rw = Math.max.apply(null, r); return [(n ? n.x1 : Math.round(sp.ex) + 1) - rw + 1, n ? n.y0 : nyb - 1]; }
    if (at === 'v2cig') return [m.x, m.y - h + 1];
    // nose ring: hoop hooked through the nose's right edge, bottom row level with the nose bottom (+1), never down into the mouth row
    var x = n && n.beak ? n.x1 - 1 : n ? Math.min(n.x1, Math.round(sp.ex) + 3) : noM ? m.x + 1 : Math.round(sp.ex) + 1, yb = n ? n.y1 : noM ? m.y - 1 : sp.fallbackNoseY + 1; /* redraw-3: hoop bottom = nose bottom row (was +1, touching the mouth) */
    yb = Math.min(yb, m.y - 1); return [x, yb - h + 1];
  }
  /* Display-only nose nudge (rows). Positive moves the piece down. Peepo uses the real nostril dots instead. */
  var NOSE_DY = { doge: -3, pepe: -2, mumu: -2, lenny: -2, djpepe: 2, orangedragon: 2 };
  var MOUTH_DY = { peepo: 1, bobo: 1, snibby: 2, doge: 1, djpepe: 1, orangedragon: 1 };
  function nudgeFace(p, at, map, sp, species) {
    var dy = 0;
    if (/nose|septum|stud/.test(at) || at === 'v2nose' || at === 'v2septum' || at === 'v2stud') dy = NOSE_DY[species] || 0;
    else if (at === 'v2mouth') dy = MOUTH_DY[species] || 0;
    if (!dy) return p;
    var h = map.length, y = p[1] + dy;
    if (species !== 'snibby' && sp.mouth && sp.ey != null && sp.mouth.y > sp.ey + 3 && y + h > sp.mouth.y && (at === 'v2nose' || at === 'v2septum' || at === 'v2stud')) y = sp.mouth.y - h;
    if (y < 0) y = 0; if (y > 31) y = 31;
    return [p[0], y];
  }
  /** drawFace: paints only on face pixels (inside the silhouette, never over the eyes): a piece can never float off the head or blind the pet. */
  /* face polish 2026-10-14 (Jake): the Gold grill spans the WHOLE detected mouth (corner to corner on the mouth row), teeth gG.. on top, solid gold below. */
  function mouthSpan(img, sp, a) { var d = img.data, m = sp.mouth, y = m.y, px = function (x) { var i = (y * 32 + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    var isM = function (x) { if (x < 0 || x > 31 || !a.isSil(x, y)) return false; var c = px(x); return (c[0] > 0xc0 && c[1] < 0x70 && c[2] > 0x40 && c[2] < 0x90) || (c[0] + c[1] + c[2] < 0x70) || (c[0] > 0xa0 && c[1] < 0x50 && c[2] < 0x50); };
    var x0 = m.x, x1 = m.x; if (!isM(m.x)) return null; while (isM(x0 - 1) && a.isSil(x0 - 2, y)) x0--; while (isM(x1 + 1) && a.isSil(x1 + 2, y)) x1++; return x1 - x0 >= 2 ? [x0, x1] : null; }
  /* CHUD'S BEARD (owner Oct 22 2026): fitted to THIS face. Moustache row over the mouth, the mouth row (mouth pixels stay visible), then the jaw rows
   * down to a tapered chin, all inside the face outline (1 px outline kept), with sideburns up the cheek edges; never on eye pixels. */
  function drawBeard(img, sp, a) { var D = img.data, m = sp.mouth, eye = {}, VK = a && a.vikingBeard, BR = VK ? [0xcc, 0x5a, 0x1e] : a && a.chadBeard ? [215,182,107] : [0x6b, 0x3e, 0x1c], DK = VK ? [0x8a, 0x34, 0x10] : a && a.chadBeard ? [152,123,70] : [0x48, 0x28, 0x10], HL = VK ? [0xee, 0x8a, 0x3a] : a && a.chadBeard ? [243,220,151] : [0x8c, 0x56, 0x2a];
    [a.eyeL, a.eyeR].forEach(function (e) { if (e) e[2].forEach(function (q) { eye[q[0] + ',' + q[1]] = 1; }); });
    var px = function (x, y) { var i = (y * 32 + x) * 4; return [D[i], D[i + 1], D[i + 2]]; }, key = function (x, y) { return px(x, y).join(','); };
    var nPut = 0, put = function (x, y, c) { if (x < 0 || y < 0 || x > 31 || y > 31 || eye[x + ',' + y] || !a.isSil(x, y)) return; var i = (y * 32 + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; nPut++; };
    var run = function (y) { var c = Math.round(m.x); if (y < 0 || y > 31 || !a.isSil(c, y)) return null; var l = c, r = c; while (a.isSil(l - 1, y)) l--; while (a.isSil(r + 1, y)) r++; return [l, r]; };
    var dark = function (c) { return c[0] + c[1] + c[2] < 0x80; }, mouthy = function (c) { return dark(c) || (c[0] > 0xa0 && c[1] < 0x70); };
    /* the face skin = the commonest non-dark colours on the rows just above the mouth; the beard only replaces skin (never shirt, belly, eyes) */
    var cnt = {}; for (var ys = m.y - 3; ys <= m.y; ys++) { var rr0 = run(ys); if (!rr0) continue; for (var xs = rr0[0] + 1; xs < rr0[1]; xs++) { var c0 = px(xs, ys); if (!mouthy(c0) && !eye[xs + ',' + ys]) cnt[c0.join(',')] = (cnt[c0.join(',')] || 0) + 1; } }
    var skinK = Object.keys(cnt).sort(function (p, q) { return cnt[q] - cnt[p]; }).slice(0, 2), skin = {}; skinK.forEach(function (k) { if (cnt[k] >= 3) skin[k] = 1; });
    if (skinK[0]) { var sc = skinK[0].split(',').map(Number), dist = Math.abs(sc[0] - BR[0]) + Math.abs(sc[1] - BR[1]) + Math.abs(sc[2] - BR[2]); if (VK && dist < 220) { BR = [0x8a, 0x34, 0x10]; HL = [0xcc, 0x5a, 0x1e]; DK = [0x5a, 0x20, 0x08]; } /* Viking on an orange / tan face (Mumu, Sarutobi, Doge): auburn, still his colours */ else if (VK) {} else if (dist < 140) { /* brown-on-brown (Bobo, Mumu...): a darker beard; a dark face gets a lighter one */
      var lum = sc[0] + sc[1] + sc[2], k2 = lum > 300 ? 0.55 : null; if (k2) { BR = BR.map(function (n) { return Math.round(n * k2); }); HL = HL.map(function (n) { return Math.round(n * k2); }); DK = DK.map(function (n) { return Math.round(n * k2); }); }
      else { BR = [0x2c, 0x18, 0x0c]; HL = [0x4a, 0x2a, 0x14]; DK = [0x1e, 0x10, 0x08]; if (lum < 200) { BR = [0x9a, 0x62, 0x30]; HL = [0xb8, 0x7c, 0x40]; DK = [0x7a, 0x4a, 0x22]; } } } }
    if (VK) { var sh = {}, shN = 0; for (var ys2 = m.y + 1; ys2 <= Math.min(30, m.y + 8); ys2++) for (var xs2 = Math.round(m.x) - 3; xs2 <= Math.round(m.x) + 3; xs2++) if (xs2 >= 0 && xs2 < 32 && a.isSil(xs2, ys2)) { var c2 = px(xs2, ys2); if (Math.abs(c2[0] - 0xcc) + Math.abs(c2[1] - 0x5a) + Math.abs(c2[2] - 0x1e) < 110) shN++; }
      if (shN >= 6) { BR = [0x8a, 0x34, 0x10]; HL = [0xcc, 0x5a, 0x1e]; DK = [0x4a, 0x16, 0x04]; } } /* an orange (Viking-coloured) shirt under the face: his darker auburn with a near-black edge, so it reads */
    var isSkin = function (x, y) { return skin[key(x, y)] && a.isSil(x - 1, y) && a.isSil(x + 1, y); };
    if (VK && a.spId === 'chad' && a.bareAt) { /* Chad's body: Ragnar's beard REPLACES Chad's own (same shape, ginger, two bronze beads at the tip) */
      var eyB = -1, CB = { '215,182,107': BR, '243,220,151': HL, '152,123,70': DK }, low = {}; [a.eyeL, a.eyeR].forEach(function (e) { if (e) e[2].forEach(function (q) { eyB = Math.max(eyB, q[1]); }); });
      for (var yc = Math.max(0, eyB + 1); yc < 31; yc++) for (var xc = 0; xc < 32; xc++) { var cc = CB[a.bareAt(xc, yc)]; if (cc && a.isSil(xc, yc)) { put(xc, yc, cc); low[xc] = yc; } }
      [Math.round(m.x) - 2, Math.round(m.x) + 2].forEach(function (xb) { if (low[xb] != null) put(xb, low[xb], [0xb0, 0x7a, 0x3a]); }); return [m.x, m.y]; }
    var full = a.spId === 'lenny' ? 1 : 0 /* owner Oct 22: a little fuller on Lenny */, hH = a.maxY - a.minY, depth = Math.max(2, Math.round(hH * 0.18)) + full, y0 = m.y - 1, yEnd = Math.min(31, m.y + depth), lastY = y0;
    var skinW = function (y) { var r = run(y), n = 0; if (r) for (var x = r[0]; x <= r[1]; x++) if (skin[key(x, y)]) n++; return n; }, w0 = Math.max(skinW(m.y), skinW(m.y - 1)), hwB = Math.max(3, Math.round(w0 / 2) + 1) + full;
    for (var y = y0; y <= yEnd; y++) { var r = run(y); if (!r) break; var any = false; if (y > m.y && (skinW(y) > w0 * 1.3 + 2 || (sp.chinY != null && y > sp.chinY))) break; /* the face ends: a wider skin row is the chest/belly (Sarutobi, Doge) */
      for (var x = r[0] + 1; x < r[1]; x++) { if (!isSkin(x, y) || Math.abs(x - m.x) > hwB) continue; if (y === y0 && Math.abs(x - m.x) > 3 + full && x > r[0] + 2 && x < r[1] - 2) continue; /* top row: moustache + sideburns only */
        put(x, y, VK ? ((x - y + 99) % 3 === 0 ? HL : BR) : (x + 2 * y) % 5 === 0 ? HL : BR); any = true; } /* Viking: diagonal braid strands like Ragnar's own beard */
      if (!any && y > m.y) break; lastY = y; }
    for (var yb = y0 - 2; yb < y0; yb++) { var rs = run(yb); if (!rs) continue; [rs[0] + 1, rs[1] - 1].forEach(function (x2) { if (isSkin(x2, yb)) put(x2, yb, BR); }); } /* sideburns up the cheeks */
    var rl = run(lastY); if (rl) for (var x3 = rl[0] + 1; x3 < rl[1]; x3++) { var c3 = px(x3, lastY); if (c3[0] === BR[0] && c3[1] === BR[1] && c3[2] === BR[2] || c3[0] === HL[0] && c3[1] === HL[1]) put(x3, lastY, DK); } /* darker chin edge */
    if (VK && (nPut < 8 || lastY <= m.y)) { /* no jaw skin under the mouth (frogs, Snibby, Dodo...): the beard hangs from the mouth over the chest, mouth corners framed */
      var ms = a.isSil ? mouthSpan(img, sp, a) : null, mx0 = ms ? ms[0] : Math.round(m.x) - 2, mx1 = ms ? ms[1] : Math.round(m.x) + 2, dep = Math.max(3, Math.round(hH * 0.22));
      if (mx1 - mx0 > 8) { var mc = (mx0 + mx1) / 2; mx0 = Math.round(mc - 4); mx1 = Math.round(mc + 4); }
      for (var yh = m.y + 1; yh <= Math.min(30, m.y + dep); yh++) { var rh = run(yh); if (!rh) break; var k4 = yh - m.y - 1, xl = mx0 + (k4 > 1 ? k4 - 1 : 0) - (k4 === 0 ? 1 : 0), xr = mx1 - (k4 > 1 ? k4 - 1 : 0) + (k4 === 0 ? 1 : 0); if (xr - xl < 1) break;
        for (var xh = Math.max(xl, rh[0] + 1); xh <= Math.min(xr, rh[1] - 1); xh++) put(xh, yh, yh === m.y + dep || xh === xl || xh === xr ? DK : (xh - yh + 99) % 3 === 0 ? HL : BR); lastY = yh; }
      [mx0 - 1, mx1 + 1].forEach(function (x5) { if (a.isSil(x5 - 1, m.y) && a.isSil(x5 + 1, m.y)) { put(x5, m.y, BR); put(x5, m.y - 1, BR); } }); w0 = Math.max(w0, mx1 - mx0); }
    if (VK && nPut >= 8 && lastY > m.y) { /* Ragnar's beard is long: below the jaw it hangs on over the chest, tapering, with a dark edge so it reads on any shirt */
      var rj = [32, -1]; for (var xj = 0; xj < 32; xj++) { var cj = px(xj, lastY); if ((cj[0] === BR[0] && cj[1] === BR[1] && cj[2] === BR[2]) || (cj[0] === HL[0] && cj[1] === HL[1] && cj[2] === HL[2]) || (cj[0] === DK[0] && cj[1] === DK[1] && cj[2] === DK[2])) { rj[0] = Math.min(rj[0], xj); rj[1] = Math.max(rj[1], xj); } }
      var msH = mouthSpan(img, sp, a); if (msH) { rj[0] = Math.min(rj[0], msH[0] - 1); rj[1] = Math.max(rj[1], msH[1] + 1); }
      var hang = Math.max(2, Math.round(hH * 0.16)); if (rj[1] >= rj[0]) for (var k5 = 1; k5 <= hang; k5++) { var yy = lastY + 1; if (yy > 30) break; var ro = run(yy); if (!ro) break; var l5 = Math.max(rj[0] + k5 - 1, ro[0] + 1), r5 = Math.min(rj[1] - k5 + 1, ro[1] - 1); if (r5 - l5 < 1) break;
        for (var x6 = l5; x6 <= r5; x6++) put(x6, yy, k5 === hang || x6 === l5 || x6 === r5 ? DK : (x6 - yy + 99) % 3 === 0 ? HL : BR); lastY = yy; } }
    if (VK && lastY > m.y) { var RB = [0xb0, 0x7a, 0x3a], hw = Math.max(1, Math.min(2, Math.round(w0 / 4))); /* VIKING BEARD (Dec 3 2026, Jake: the Viking beard takes Chad's beard shape): Chad's fitted beard in Ragnar's ginger, plus his two braids with bronze beads under the chin */
      [m.x - hw, m.x + hw].forEach(function (bx) { bx = Math.round(bx); var yb = lastY + 1, n = 0; while (n < 2 && yb <= 31 && a.isSil(bx, yb) && !eye[bx + ',' + yb]) { put(bx, yb, n === 1 || !a.isSil(bx, yb + 1) ? RB : BR); n++; yb++; } if (n === 1) put(bx, lastY, BR); }); }
    return [m.x, m.y]; }
  function drawFace(id, img, sp, a) { var d = typeof id === 'string' ? BonusGear.DEFS[id] : id;
    if (d && d.beard && a) { var bx = (V && V.BEARD_EXCLUDE) || {}, bsp = String(a.spId || ''), bsh = /^hyb/.test(bsp) || a.vikingBeard ? null : bsp; if (bsh && bx[bsh]) return [0, 0]; return drawBeard(img, sp, a); } /* excluded bodies never show it (the rules also block rolling / wearing) */
    if (id === 'v2-gold-grill' && a) { var ms = mouthSpan(img, sp, a); if (ms) { var tw = ms[1] - ms[0] + 1, t0 = '', t1 = ''; for (var ti = 0; ti < tw; ti++) { t0 += ti % 2 ? 'G' : 'g'; t1 += 'g'; } d = Object.assign({}, d, { map: [t0, t1] }); sp = Object.assign({}, sp, { mouth: Object.assign({}, sp.mouth, { x: ms[0] + Math.floor(tw / 2) }) }); } }
    if (a && d.at === 'v2stud' && d.map && d.map.length < 3) d = Object.assign({}, d, { map: a.spId === 'peepo' ? ['.W.', 'WcW', '.g.'] : ['.W.', 'WcW', '.c.'] }); /* gear-sprites 2026-11-22: every pet gets the 3x3 sparkle stud (the 1x2 stud was 2 px) */ /* two pixels did not read; a 5px diamond does */
    var p = nudgeFace(facePos(d.at, d.map, sp), d.at, d.map, sp, a && a.spId), C = BonusGear.COLORS, eye = {}, painted = 0;
    if (a) [a.eyeL, a.eyeR].forEach(function (e) { if (e) e[2].forEach(function (q) { eye[q[0] + ',' + q[1]] = 1; }); });
    /* stud fallback (2026-10-16): if the stud would paint nothing (e.g. Nakamoto Juvenile: no nose, the spot lands on his glasses/eye row),
     * put it one row under the eye line, beside the centre of the mouth (the nose spot). Only used when the normal spot paints nothing. */
    for (var pass = 0; pass < 2; pass++) { if (pass === 1) { if (painted || d.at !== 'v2stud' || !sp.mouth) break; p = [Math.round(sp.mouth.x) + 1, Math.max((sp.ey || 0) + 1, sp.mouth.y - 2)]; }
    d.map.forEach(function (row, j) { for (var i = 0; i < row.length; i++) { var k = row[i]; if (k === '.') continue; var x = p[0] + i, y = p[1] + j; if (x < 0 || y < 0 || x > 31 || y > 31) continue;
      if (a && ((!d.free && !a.isSil(x, y)) || eye[x + ',' + y])) continue; if (/^v2(septum|nose)$/.test(d.at) && sp.mouth && y >= sp.mouth.y) continue; /* redraw-3: nose rings never paint on/below the mouth row */ /* d.free (the cig): may stick out past the face, still never over an eye */
      var c = C[k].replace('#', ''), q = (y * 32 + x) * 4; img.data[q] = parseInt(c.slice(0, 2), 16); img.data[q + 1] = parseInt(c.slice(2, 4), 16); img.data[q + 2] = parseInt(c.slice(4, 6), 16); painted++; } }); }
    return p; }
  /* mouth-held pieces (Fetch Stick, id 'stick', 2026-10-16, owner approved): the map's longest row lies ON the detected mouth row, centred on the mouth (faceSpots: pink
   * lips, dark mouth line, or the fallback rows). Dodo: the stick is held in the beak corner (beak bottom row, starting at the beak's face-side edge).
   * Never paints over the eyes; clipped to the canvas. Replaces BonusGear's fixed 'eye line + 4' spot (bonus-gear.js untouched). */
  function drawMouthHeld(d, img, sp, a) { var m = d.map, w = m[0].length, C = BonusGear.COLORS, eye = {}, main = 0, best = -1;
    m.forEach(function (row, j) { var n = row.replace(/\./g, '').length; if (n > best) { best = n; main = j; } });
    [a.eyeL, a.eyeR].forEach(function (e) { if (e) e[2].forEach(function (q) { eye[q[0] + ',' + q[1]] = 1; }); });
    var my = sp.mouth ? sp.mouth.y : sp.ey + 4, mx = sp.mouth ? sp.mouth.x : Math.round(sp.ex);
    if (sp.nose && sp.nose.beak) { my = sp.nose.y1; mx = sp.nose.x0 + Math.floor(w / 2) - 1; }
    var x0 = Math.max(0, Math.min(32 - w, mx - Math.floor(w / 2) + (d.dx || 0))), y0 = my - main;
    m.forEach(function (row, j) { for (var i = 0; i < row.length; i++) { var k = row[i]; if (k === '.' || !C[k]) continue; var x = x0 + i, y = y0 + j; if (x < 0 || y < 0 || x > 31 || y > 31 || eye[x + ',' + y]) continue;
      var c = C[k].replace('#', ''), q = (y * 32 + x) * 4; img.data[q] = parseInt(c.slice(0, 2), 16); img.data[q + 1] = parseInt(c.slice(2, 4), 16); img.data[q + 2] = parseInt(c.slice(4, 6), 16); img.data[q + 3] = 255; } }); }
  /* eye anchors (2026-10-16): stages whose expression closes the eyes (Wojak/Chud Mythic, Mumu Adult...) left eye gear (Beam eyes) with no anchor;
   * if the star-eye pass finds no eye pixels, re-render it with the eyes open (render option openEyes) so the piece knows where the eyes are. */
  function eyeRender(eyes, o) { var r = PetCore.render(eyes, o), d = r.data;
    for (var i = 0; i < d.length; i += 4) if (d[i] === 255 && (d[i + 1] === 210 && d[i + 2] === 63 || d[i + 1] === 241 && d[i + 2] === 168)) return r;
    return PetCore.render(eyes, Object.assign({}, o, { openEyes: true })); }
  /* arena-injury (2026-10-19, display only): battle scars shown while blackEye is on (same blackEyeUntil window). 1) a BOLD shiner: a 2 px bruise
   * around the viewer-right eye (deep purple inner ring, near-black outer ring on the sides and below, a lilac highlight at the top-left), so it
   * reads at 1x on a phone; the eye pixels stay. 2) a pixel head BANDAGE: a white forehead wrap (grey lower edge, red stripe, a loose tail at the
   * viewer-left edge) 2-3 rows above the eyes. It is drawn BEFORE worn headwear (extraOv comes first), so hats sit on top; injureAfter() re-draws it
   * over the hat brim only when the hat hid almost all of it, so both read. Used by every species / hybrid / stage and the player Bitcoin Wizard. */
  var INJ = { ring1: [112, 40, 168], ring2: [52, 14, 78], hi: [200, 160, 255], wrap: [244, 244, 236], wrapS: [190, 192, 184], red: [214, 16, 32] };
  function injure(img, isSil, B, a) { var D = img.data, shin = [], sb = B[B.length - 1], other = B.length > 1 ? B[0] : null, x, y, i, band = [];
    var inBox = function (b, X, Y) { return b && X >= b.x0 && X <= b.x1 && Y >= b.y0 && Y <= b.y1; };
    var px = function (X, Y, c, rec) { if (X < 0 || Y < 0 || X > 31 || Y > 31) return; i = (Y * 32 + X) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; if (rec) band.push([X, Y, c]); };
    for (y = sb.y0 - 2; y <= sb.y1 + 2; y++) for (x = sb.x0 - 2; x <= sb.x1 + 2; x++) { if (inBox(sb, x, y) || inBox(other, x, y) || !isSil(x, y)) continue;
      var dd = Math.max(sb.x0 - x, x - sb.x1, sb.y0 - y, y - sb.y1); if (dd === 2 && y < sb.y0) continue; /* no outer ring on the brow */
      if (other && dd === 2 && x < sb.x0 && x <= other.x1 + 1) continue; /* keep a gap to the other eye */
      px(x, y, dd === 1 ? INJ.ring1 : INJ.ring2); shin.push([x, y, dd === 1 ? INJ.ring1 : INJ.ring2]); }
    if (isSil(sb.x0 - 1, sb.y0 - 1)) px(sb.x0 - 1, sb.y0 - 1, INJ.hi); else if (isSil(sb.x0, sb.y0 - 1)) px(sb.x0, sb.y0 - 1, INJ.hi);
    /* bandage: forehead rows above the eyes, across the head run that holds the face centre */
    var eTop = Math.min.apply(null, B.map(function (b) { return b.y0; })), cx = Math.round((B[0].x0 + sb.x1) / 2), rows = [];
    for (y = eTop - 3; y <= eTop - 2; y++) if (y >= 0 && isSil(cx, y)) rows.push(y);
    if (!rows.length) for (y = eTop - 4; y >= Math.max(0, eTop - 6); y--) if (isSil(cx, y)) { rows.push(y); break; }
    if (!rows.length) { /* eyes on stalks with nothing above them (Snibby): wrap the top of the head just under the shiner */
      var eBot = Math.max.apply(null, B.map(function (b) { return b.y1; }));
      for (y = eBot + 3; y <= Math.min(31, eBot + 7) && rows.length < 2; y++) { var wd = 0; for (x = B[0].x0 - 2; x <= sb.x1 + 2; x++) if (isSil(x, y)) wd++; if (wd >= 4 && (!rows.length || y === rows[0] + 1)) { rows.push(y); if (!isSil(cx, y)) cx = B[0].x0 + 1; } } }
    var lim0 = B[0].x0 - 4, lim1 = sb.x1 + 4;
    rows.forEach(function (Y, n) { var st = cx; for (var dx = 0; dx < 8 && !isSil(st, Y); dx++) st = isSil(cx - dx, Y) ? cx - dx : isSil(cx + dx, Y) ? cx + dx : st; var x0 = st, x1 = st; while (x0 - 1 >= lim0 && isSil(x0 - 1, Y)) x0--; while (x1 + 1 <= lim1 && isSil(x1 + 1, Y)) x1++;
      if (x0 < x1) { x0++; x1--; } /* keep the ink outline */
      for (var X = x0; X <= x1; X++) px(X, Y, n === rows.length - 1 && rows.length > 1 ? INJ.wrapS : INJ.wrap, true);
      var rs = x0 + Math.max(1, Math.round((x1 - x0) * 0.3)); px(rs, Y, INJ.red, true); if (n === 0 && rows.length === 1) px(rs + 1, Y, INJ.red, true);
      if (n === 0) { var tx = x0 - 2; px(tx, Y, INJ.wrap, true); if (!isSil(tx - 1, Y + 1)) px(tx - 1, Y + 1, INJ.wrap, true); } });
    if (a) { a._band = band; a._shin = shin; } if (window.__V2INJ) window.__V2INJ.push({ sb: sb, rows: rows, n: band.length }); return band; }
  function injureAfter(img, a) { var band = a && a._band, D = img.data, vis = 0, sh = (a && a._shin) || [], sv = 0;
    sh.forEach(function (q) { var i = (q[1] * 32 + q[0]) * 4; if (D[i] === q[2][0] && D[i + 1] === q[2][1] && D[i + 2] === q[2][2]) sv++; });
    if (sh.length && sv < Math.ceil(sh.length * 0.7)) sh.forEach(function (q) { var i = (q[1] * 32 + q[0]) * 4; D[i] = q[2][0]; D[i + 1] = q[2][1]; D[i + 2] = q[2][2]; D[i + 3] = 255; }); /* eyewear hid the bruise: it shows around the lens */
    if (!band || !band.length) return;
    band.forEach(function (q) { var i = (q[1] * 32 + q[0]) * 4; if (D[i] === q[2][0] && D[i + 1] === q[2][1] && D[i + 2] === q[2][2]) vis++; });
    var redVis = band.some(function (q) { var i = (q[1] * 32 + q[0]) * 4; return q[2] === INJ.red && D[i] === INJ.red[0] && D[i + 1] === INJ.red[1] && D[i + 2] === INJ.red[2]; });
    if (vis >= Math.min(4, band.length) && !redVis) { /* hat covers the red stripe: move it onto a wrap pixel that still shows */
      var wv = band.filter(function (q) { var i = (q[1] * 32 + q[0]) * 4; return q[2] === INJ.wrap && D[i] === INJ.wrap[0] && D[i + 1] === INJ.wrap[1] && D[i + 2] === INJ.wrap[2]; });
      if (wv.length) { var q0 = wv[Math.floor(wv.length / 3)], j = (q0[1] * 32 + q0[0]) * 4; D[j] = INJ.red[0]; D[j + 1] = INJ.red[1]; D[j + 2] = INJ.red[2]; return; } }
    if (vis >= Math.min(4, band.length) && redVis) return; /* hat hid the wrap: put it back over the brim so both read */
    band.forEach(function (q) { var i = (q[1] * 32 + q[0]) * 4; D[i] = q[2][0]; D[i + 1] = q[2][1]; D[i + 2] = q[2][2]; D[i + 3] = 255; }); }
  /* sprite-fixes 2026-10-20: which way each species' face looks (side-view sprites). Headband knots and tails go to the BACK of the head: pet-core and the
   * band fits put them on the viewer's right, which is the back for front/left-facers but the FRONT for right-facers (Wojak, Chud, Dodo). Rule: on a
   * right-facer, the band pixels that stick out past the right edge of the head are mirrored to the left edge. (The McDonald's visor facing on left-facers is
   * handled separately on branch naka-flag-fix; this table can feed it.) */
  var FACING = { wojak: 'right', chud: 'right', chad: 'right', dodo: 'right', doge: 'left', nakamoto: 'left', kevin: 'left' };
  function isKnotBand(id) { var d = BonusGear.DEFS[id], it = V.GEAR_BY_ID[id] || {}; return !!(d && it.slot === 'head' && (d.at === 'ninja' || (d.kind === 'band' && d.at === 'head'))); }
  function knotToBack(D, before, a) { var ch = [], p, x, y, L = 99, R = -1; for (p = 0; p < 1024; p++) { var i = p * 4; if (D[i] !== before[i] || D[i + 1] !== before[i + 1] || D[i + 2] !== before[i + 2]) ch.push(p); }
    if (!ch.length) return; var y0 = 99, y1 = -1; ch.forEach(function (q) { y = (q / 32) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    var cnt = {}, mr = -1; ch.forEach(function (q) { y = (q / 32) | 0; cnt[y] = (cnt[y] || 0) + 1; if (mr < 0 || cnt[y] > cnt[mr]) mr = y; });
    ch.forEach(function (q) { x = q % 32; y = (q / 32) | 0; if (y === mr && a.isSil(x, y)) { L = Math.min(L, x); R = Math.max(R, x); } }); if (R < 0) return; /* the band's own span across the head (its widest row) */
    var mv = ch.filter(function (q) { return q % 32 > R; }).map(function (q) { var i = q * 4; return [q, D[i], D[i + 1], D[i + 2], D[i + 3]]; });
    mv.forEach(function (m) { var i = m[0] * 4; D[i] = before[i]; D[i + 1] = before[i + 1]; D[i + 2] = before[i + 2]; D[i + 3] = before[i + 3]; });
    mv.forEach(function (m) { var X = L + R - m[0] % 32; if (X < 0) return; var i = (((m[0] / 32) | 0) * 32 + X) * 4; D[i] = m[1]; D[i + 1] = m[2]; D[i + 2] = m[3]; D[i + 3] = m[4]; }); }
  /* gear-sprites 2026-11-22 (Jake): the DJ Pepe headwear was drawn as small fixed maps that floated above every other species' head.
   * Studio headphones now hug the head: a band over the crown and padded gold cups over the ears at eye height. The Flat-brim cap gets a real brim and sits on the head.
   * Render-only (v2-gear.js, a rule file, is untouched; the cap uses a render-side copy of its DEF). */
  var FLAT_CAP = ['...nnnnnnn...', '..nZZZZZZZn..', '.nZZZGGZZZZn..', '.nZZZZZZZZZn..', 'nnnnnnnnnnnnnnn', '.nZZZZZZZZZZZZn', '..nnnnnnnnnnnn.'];
  function drawStudioPhones(img, a) { var C = BonusGear.COLORS, D = img.data, hex = function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }, INK = hex(C.n), BAND = hex(C.Z), GOLD = hex(C.G), HI = hex(C.g);
    var ey = a.eyeL ? a.eyeL[1] : a.eyeR ? a.eyeR[1] : a.minY + 5, L = 99, R = -1, x, y; for (x = 0; x < 32; x++) if (a.isSil(x, ey)) { L = Math.min(L, x); R = Math.max(R, x); } if (R < 0) return false;
    var put = function (x2, y2, c) { if (x2 < 0 || y2 < 0 || x2 > 31 || y2 > 31) return; var i = (y2 * 32 + x2) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; };
    var cx0 = (L + R) >> 1, top = 0; while (top < ey && !a.isSil(cx0, top)) top++; top -= 1; var l = L - 1, r = R + 1;
    for (y = top; y <= ey; y++) { var rl = 99, rr = -1; for (x = 0; x < 32; x++) if (a.isSil(x, y)) { rl = Math.min(rl, x); rr = Math.max(rr, x); }
      if (y === top) { var sl = 99, sr = -1; for (x = 0; x < 32; x++) if (a.isSil(x, y + 1)) { sl = Math.min(sl, x); sr = Math.max(sr, x); } for (x = sl; x <= sr; x++) { put(x, y, BAND); put(x, y - 1, INK); } put(sl - 1, y, INK); put(sr + 1, y, INK); } else if (rr >= 0) { put(rl - 1, y, INK); put(rr + 1, y, INK); } }
    [l - 1, r - 1].forEach(function (cx) { for (y = ey - 2; y <= ey + 2; y++) for (x = cx; x < cx + 3; x++) { var edge = y === ey - 2 || y === ey + 2 || x === cx || x === cx + 2; put(x, y, edge ? INK : (y === ey - 1 ? HI : GOLD)); } });
    return true; }
  /* gear-sprites 2026-11-22 (Jake): a cape hangs behind the body, so on most species only two small corners showed at the feet and every cape looked the same.
   * Cloak edge (render-only; V2Fit.cape in the rule file v2-fit.js is untouched): from just under the eyes down to the hem, the cloth also shows as a
   * 1-2 px band hugging both sides of the silhouette (lit on the left, shaded on the right, ink outside), so the cape's colour reads around the pet.
   * Behind only: nothing is painted over the pet. Hoodies keep their own look. */
  /* Star-cloak (wizard gear) is not a V2Fit cape and its own map sat wholly behind wide bodies (Pepe, Bobo, Doge showed nothing): it gets the same cloak edge in its purple and gold. */
  var STAR_CLOAK = { base: '#8e44d1', hi: '#b07ae0', dark: '#5b2a86', shade: '#6d3399', trim: '#ffd23f' };
  function capeDrape(img, a, id, pre, pal) { var F = window.V2Fit, C = pal ? { p: pal } : F && F.CAPES && F.CAPES[id]; if (!C || C.hood || !a || a.maxX < 0) return; var p = C.p, D = img.data;
    var hex = function (h) { h = String(h || '#000000'); return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
    var free = function (x, y) { if (x < 1 || y < 0 || x > 30 || y > 31) return false; if (a.isFg ? a.isFg(x, y) : a.isSil(x, y)) return false; var i = (y * 32 + x) * 4; return D[i] === pre[i] && D[i + 1] === pre[i + 1] && D[i + 2] === pre[i + 2]; };
    var put = function (x, y, c) { var i = (y * 32 + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; };
    var ey = a.eyeL ? a.eyeL[1] : a.eyeR ? a.eyeR[1] : a.minY + 4, y0 = ey + 2, bot = Math.min(29, a.maxY), INK = [0x1a, 0x10, 0x20], HI = hex(p.hi), BASE = hex(p.base), DK = hex(p.dark), TRIM = hex(p.trim), y, x;
    var spanAt = function (y2) { var l = -1, r = -1; for (x = 0; x < 32; x++) if (a.isSil(x, y2)) { if (l < 0) l = x; r = x; } return l < 0 ? null : [l, r]; };
    for (y = y0; y <= bot; y++) { var s = spanAt(y); if (!s) continue; var w = y - y0 < 2 ? 1 : 2;
      [[-1, HI], [1, DK]].forEach(function (o) { var edge = o[0] < 0 ? s[0] : s[1], k, painted = 0; for (k = 1; k <= w; k++) { var xx = edge + o[0] * k; if (!free(xx, y)) break; put(xx, y, y === y0 ? TRIM : k === 1 ? BASE : o[1]); painted = k; }
        if (painted) { var xi = edge + o[0] * (painted + 1); if (free(xi, y)) put(xi, y, INK); } });
      if (y === y0) for (x = s[0] - 2; x <= s[1] + 2; x++) if (free(x, y - 1) && (x <= s[0] || x >= s[1])) put(x, y - 1, INK); } }
  /* gear-sprites 2026-11-22 (Jake): held items and weapons were pushed against the canvas edge (Rare Pepe card at x 0, charts and mugs at x 31), where the
   * card frame / rounded tile clips them. Keep a 1 px margin so a held piece sits in the hand, inside the picture. Boards keep their own fit (boardOut). */
  function inFrame(id, fa) { var d = BonusGear.DEFS[id], m = d && d.map; if (!m || !m.length || !fa) return fa; var w = m[0].length;
    if (d.at === 'handR' || d.at === 'tallR') return fa.maxX > 32 - w ? Object.assign({}, fa, { maxX: 32 - w }) : fa;
    if (d.at === 'handL') return fa.minX < w - 1 ? Object.assign({}, fa, { minX: w - 1 }) : fa; return fa; }
  /* neck-fit (Jake Nov 28 2026: "scarf doesnt really fit", display only): a front neck piece (scarf, bandana, amulet) was one fixed picture centred on
   * the middle of the canvas at a row from a coarse table, so on a narrow or off-centre body it hung past both sides, below the body or in the air (Dodo).
   * It now sits on the body itself: centred on the body at its row, at most as wide as the body there (1 px in from each edge, shrunk with the same
   * pixel scaler the hats use), and lifted so it never hangs below the body's lowest row. Pieces that already fit draw exactly as before. */
  var NECK_FIT = {};
  function isNeckFront(id) { var d = BonusGear.DEFS[id]; return !!(d && d.at === 'neck' && !d.behind && d.map); }
  /* a neck piece stays on the body: any pixel it painted off the body's silhouette is put back (a chain that would hang in the air reads as going behind the neck) */
  function onBodyOnly(img, snap, a) { var D = img.data; for (var q = 0; q < 1024; q++) { var i = q * 4; if (D[i] === snap[i] && D[i + 1] === snap[i + 1] && D[i + 2] === snap[i + 2]) continue; if (!a.isSil(q & 31, q >> 5)) { D[i] = snap[i]; D[i + 1] = snap[i + 1]; D[i + 2] = snap[i + 2]; D[i + 3] = snap[i + 3]; } } }
  /* a front neck piece wider than the body is redrawn as a kerchief of that width in its own two main colours (cloth + pattern): a full band, a dotted
   * band, then a point. Shrinking the picture squashed the lettering ("WOW" read as "LIOW" on Wojak); a kerchief keeps the piece's look at any width. */
  function kerchief(m, tw) { var n = {}; m.forEach(function (row) { for (var i = 0; i < row.length; i++) { var c = row.charAt(i); if (c !== '.') n[c] = (n[c] || 0) + 1; } });
    var cs = Object.keys(n).sort(function (a2, b2) { return n[b2] - n[a2]; }), Q = cs[0] || 'R', H = cs[1] || Q, out = [], y, x, row, rep = function (c, k) { return new Array(k + 1).join(c); };
    out.push(rep(Q, tw)); row = ''; for (x = 0; x < tw; x++) row += x % 3 === 1 ? H : Q; out.push(row);
    for (y = 1; tw - 2 * y >= 1; y++) { var k = tw - 2 * y; out.push(rep('.', y) + (k >= 5 && y === 1 ? Q + rep(H, 1) + rep(Q, k - 4) + H + Q : rep(Q, k)) + rep('.', y)); if (out.length >= 6) break; }
    return out; }
  function neckFit(id, a) { var d = BonusGear.DEFS[id], m = d && d.map; if (!m || !m.length || d.at !== 'neck' || d.behind || !a || !a.isSil || !a.gear || a.gear.scarf == null) return null;
    var y = a.row(a.gear.scarf), x, l = -1, r = 99, w = m[0].length, h = m.length; /* the body's width on the piece's top row (its longest run of body: Dodo's beak is not his neck) */
    for (var yy = y; yy < y + 1; yy++) { var l1 = -1, r1 = -2, s0 = -1; for (x = 0; x <= 32; x++) { var on = x < 32 && a.isSil(x, yy); if (on && s0 < 0) s0 = x; if (!on && s0 >= 0) { if (x - 1 - s0 > r1 - l1) { l1 = s0; r1 = x - 1; } s0 = -1; } } /* the longest run of body on the row */ if (l1 < 0) continue; l = Math.max(l, l1); r = Math.min(r, r1); }
    if (l < 0 || r < l) return null; var span = r - l + 1, tw = Math.max(7, span - 2), map = m, band = m[0].replace(/\./g, '').length >= 0.8 * w;
    if (w > tw) map = band ? kerchief(m, tw) : scaleMap(m, tw / w); var w2 = map[0].length, h2 = map.length, cx = (l + r + 1) / 2, x0 = Math.round(cx - w2 / 2), dx = x0 - (16 - Math.ceil(w2 / 2)), bottom = a.maxY != null ? a.maxY : 28, y2 = Math.min(y, bottom - h2 + 1);
    if (map === m && dx === 0 && y2 === y) return null;
    var key = id + '~neck' + w2; if (!NECK_FIT[key]) { NECK_FIT[key] = 1; BonusGear.DEFS[key] = Object.assign({}, d, { map: map }); }
    var tmp = key + (dx ? 'x' + dx : ''); if (dx && !BonusGear.DEFS[tmp]) BonusGear.DEFS[tmp] = Object.assign({}, BonusGear.DEFS[key], { dx: (d.dx || 0) + dx });
    var row0 = a.row; return { id: dx ? tmp : key, a: Object.assign({}, a, { row: function (q) { return q === a.gear.scarf ? y2 : row0(q); } }) }; }
  function isV2Face(id) { var d = BonusGear.DEFS[id]; return !!(d && /^v2(nose|mouth|septum|stud|cig)$/.test(d.at)); }
  /** eye-gear fit (2026-10-14, v2 only): draw glasses / mask / eye bags around the detected eyes (BonusGear star-eye pixels) so they track every
   * species, stage and pose. Lenses cover the eye box, frame rims it, bridge joins the lenses, arms run to the head edge. Eyeless poses fall back to the map. */
  function drawEyeGear(img, a, d, sp) { var g = d.v2eye, C = BonusGear.COLORS, D = img.data, E = [a.eyeL, a.eyeR].filter(Boolean);
    /* gear-fit 2026-11-03 (display only): BonusGear.anchors splits the eye pixels at x=16, so a face whose centre is off x=16 (Doge: eyes at x7-10 and
     * x14-17) got its right eye's inner half counted as the LEFT eye -> one 9-px-wide left lens + a 2-px right lens (Lulu #228's oversized glasses).
     * Re-split the same eye pixels into their two column-connected groups; faces already split right are unchanged. */
    if (a.eyeL && a.eyeR) { var allP = a.eyeL[2].concat(a.eyeR[2]), cols = {}; allP.forEach(function (q) { cols[q[0]] = 1; });
      var cx = Object.keys(cols).map(Number).sort(function (p, q) { return p - q; }), grp = [[cx[0]]];
      for (var ci = 1; ci < cx.length; ci++) { if (cx[ci] === cx[ci - 1] + 1) grp[grp.length - 1].push(cx[ci]); else grp.push([cx[ci]]); }
      if (grp.length === 2 && grp[0][grp[0].length - 1] !== Math.max.apply(null, a.eyeL[2].map(function (q) { return q[0]; }))) {
        var cut = grp[1][0], mk = function (p) { var sx = 0, sy = 0; p.forEach(function (q) { sx += q[0]; sy += q[1]; }); return [Math.round(sx / p.length), Math.round(sy / p.length), p]; };
        E = [mk(allP.filter(function (q) { return q[0] < cut; })), mk(allP.filter(function (q) { return q[0] >= cut; }))]; } }
    if (!E.length && g.s === 'bags') { // closed (^ ^) eyes: bags go one row under the first dark interior marks on each side of the face
      var ink = function (x, y) { var q = (y * 32 + x) * 4; return a.isSil(x - 1, y) && a.isSil(x + 1, y) && D[q] + D[q + 1] + D[q + 2] < 200; }, cxm = (a.minX + a.maxX) / 2, done = 0;
      [-1, 1].forEach(function (sd) { for (var yy = a.minY + 3; yy < a.minY + Math.round((a.maxY - a.minY) * 0.6); yy++) { var xs = []; for (var xx = 0; xx < 32; xx++) if ((xx - cxm) * sd > 0 && ink(xx, yy)) xs.push(xx); if (xs.length) { var yb = yy; while (xs.some(function (v) { return ink(v, yb + 1) || ink(v - 1, yb + 1) || ink(v + 1, yb + 1); })) yb++; for (var k = Math.min.apply(null, xs); k <= Math.max.apply(null, xs); k++) put(k, yb + 2, g.f); done++; return; } } });
      return done ? true : false; }
    /* eyewear fix 2026-10-14 (Jake): Wojak + Chud. Their eyes are small dark dots low on a tall head, and some poses (Wojak s2/s5, Chud s5) give no
     * star-eye anchors, so the generic guess (head top + 5) put glasses on the forehead. For these two, find the eyes as the first row (from 40% of
     * the head height down) with dark marks on BOTH sides of the face centre, and box them. */
    var spid = a.spId || (sp && sp.id), FIT2 = spid === 'wojak' || spid === 'chud' || spid === 'chad', dk = function (x2, y2) { if (!a.isSil(x2, y2)) return false; var q = (y2 * 32 + x2) * 4; return D[q] + D[q + 1] + D[q + 2] < 150; };
    if (!E.length && FIT2 && g.s !== 'bags') { var cxm2 = Math.round((a.minX + a.maxX) / 2), y2;
      for (y2 = a.minY + Math.round((a.maxY - a.minY) * 0.4); y2 < a.minY + Math.round((a.maxY - a.minY) * 0.7); y2++) {
        var Ls = [], Rs = []; for (var x3 = a.minX + 2; x3 <= a.maxX - 2; x3++) if (dk(x3, y2) && a.isSil(x3 - 1, y2) && a.isSil(x3 + 1, y2)) (x3 < cxm2 ? Ls : Rs).push([x3, y2]);
        var run = function (L2) { var m = 0, r2 = 0; L2.forEach(function (q, k2) { r2 = k2 && q[0] === L2[k2 - 1][0] + 1 ? r2 + 1 : 1; m = Math.max(m, r2); }); return m; }; // eye dots, not a glasses frame / brow line
        if (Ls.length && Rs.length && run(Ls) <= 3 && run(Rs) <= 3) { E = [[0, y2, Ls], [0, y2, Rs]]; break; } } }
    if (!E.length) { // eyeless pose (closed / ^^ eyes): two lens boxes guessed from the head width at the usual eye row
      var gy = Math.min(a.minY + 5, a.minY + Math.round((a.maxY - a.minY) * 0.3)), lo = 99, hi = -1, gx; for (gx = 0; gx < 32; gx++) if (a.isSil(gx, gy)) { lo = Math.min(lo, gx); hi = Math.max(hi, gx); } if (hi < 0) return false;
      var hw = hi - lo + 1, lw = Math.max(2, Math.round(hw * 0.22)), mid = (lo + hi) / 2, gap = Math.max(1, Math.round(hw * 0.08)), px = []; [Math.floor(mid - gap / 2) - lw + 1, Math.ceil(mid + gap / 2)].forEach(function (x0) { for (var i = 0; i < lw; i++) { px.push([x0 + i, gy]); px.push([x0 + i, gy + 1]); } });
      E = [[0, gy, px.slice(0, lw * 2)], [0, gy, px.slice(lw * 2)]]; }
    function put(x, y, k) { if (!k || x < 0 || y < 0 || x > 31 || y > 31 || !a.isSil(x, y)) return; var c = C[k].replace('#', ''), q = (y * 32 + x) * 4; D[q] = parseInt(c.slice(0, 2), 16); D[q + 1] = parseInt(c.slice(2, 4), 16); D[q + 2] = parseInt(c.slice(4, 6), 16); }
    var B = E.map(function (e) { var b = { x0: 99, x1: -1, y0: 99, y1: -1 }; e[2].forEach(function (q) { b.x0 = Math.min(b.x0, q[0]); b.x1 = Math.max(b.x1, q[0]); b.y0 = Math.min(b.y0, q[1]); b.y1 = Math.max(b.y1, q[1]); }); return b; }).sort(function (p, q) { return p.x0 - q.x0; });
    var x, y, eyeAt = {}; if (a.eyeL || a.eyeR) E.forEach(function (e) { e[2].forEach(function (q) { eyeAt[q[0] + ',' + q[1]] = 1; }); });
    if (g.s === 'shiner') { injure(img, a.isSil, B, a); return; }
    if (g.s === 'bags') { B.forEach(function (b) { for (x = b.x0; x <= b.x1; x++) put(x, b.y1 + 1, g.f); }); return; }
    var ecy = Math.round(E.reduce(function (t, e) { return t + e[1]; }, 0) / E.length), top = Math.max(ecy - 1, Math.min.apply(null, B.map(function (b) { return b.y0; }))) - (g.up || 0), bot = Math.min(ecy + 1, Math.max.apply(null, B.map(function (b) { return b.y1; }))) + (g.drop || 0); // lenses stay on the eye line (tall eyes, e.g. Peepo, are not boxed whole)
    if (g.s === 'shadow') { /* sprite-qa 2026-11-24 (Jake: "it doesnt work whatever it is", Yetememi #114875): Nakamoto's Shadowed face was a 7x8 block over the
       * whole face. Now the pet's own face sinks into the hood's shadow: the brow and eye rows go near-black and fade out over the cheeks, the eyes become
       * two glowing Bitcoin-orange embers, and the mouth stays in the half-light. Traced on this frame's real eyes, so it fits every face and bobs with it. */
      var sx0 = B[0].x0 - 2, sx1 = B[B.length - 1].x1 + 2, y0s = Math.max(a.minY + 1, top - 2), y1s = Math.min(31, bot + 2), cxs = (sx0 + sx1) / 2, rx = (sx1 - sx0) / 2 + 0.6, ry = (y1s - y0s) / 2 + 0.6, cys = (y0s + y1s) / 2 - 0.5;
      for (y = y0s; y <= y1s; y++) for (x = Math.max(0, sx0); x <= Math.min(31, sx1); x++) { if (!a.isSil(x, y)) continue; /* a rounded pool of shadow, darkest at the brow, soft at its rim */
        var e2 = Math.pow((x - cxs) / rx, 2) + Math.pow((y - cys) / ry, 2); if (e2 > 1.05) continue; var f = e2 > 0.72 ? 0.55 : y > bot ? 0.38 : 0.16;
        var q = (y * 32 + x) * 4; D[q] = Math.round(D[q] * f + 14 * (1 - f)); D[q + 1] = Math.round(D[q + 1] * f + 8 * (1 - f)); D[q + 2] = Math.round(D[q + 2] * f + 24 * (1 - f)); }
      var glow = function (x2, y2, c) { if (x2 < 0 || y2 < 0 || x2 > 31 || y2 > 31 || !a.isSil(x2, y2)) return; var q = (y2 * 32 + x2) * 4; D[q] = c[0]; D[q + 1] = c[1]; D[q + 2] = c[2]; };
      B.forEach(function (b) { var w = b.x1 - b.x0 + 1, cx = Math.round((b.x0 + b.x1) / 2), gy = Math.max(b.y0, Math.min(b.y1, ecy)), x2 = w >= 3 ? cx - (w >= 4 ? 1 : 0) : cx;
        glow(x2 - 1, gy, [120, 40, 8]); glow(x2 + (w >= 4 ? 2 : 1), gy, [120, 40, 8]); glow(x2, gy, [255, 176, 46]); if (w >= 4) glow(x2 + 1, gy, [255, 214, 120]); glow(x2, gy + 1, [150, 60, 10]); });
      return; }
    if (spid === 'chud' && (g.s === 'glasses' || g.s === 'visor')) { /* Chud's built-in dark-framed glasses: equipped eyewear covers them whole (no double frame) */
      var bx0 = B[0].x0, bx1 = B[B.length - 1].x1, cx2 = Math.round((bx0 + bx1) / 2), rowDark = function (yy) { var n2 = 0; for (var xx = bx0; xx <= bx1; xx++) if (dk(xx, yy)) n2++; return n2 >= (bx1 - bx0 + 1) * 0.5; };
      while (top - 1 > a.minY && rowDark(top - 1) && ecy - top < 2) top--; while (bot + 1 < a.maxY && rowDark(bot + 1) && bot - ecy < 3) bot++;
      if (bot - top < 2) bot = Math.min(bot + 1, ecy + 2);
      B.forEach(function (b, n) { if (n === 0) { while (b.x0 - 1 > a.minX && dk(b.x0 - 1, ecy - 1)) b.x0--; } else { while (b.x1 + 1 < a.maxX && dk(b.x1 + 1, ecy - 1)) b.x1++; } }); }
    if (FIT2 && B.length === 2) { /* Wojak + Chud (Jake 2026-10-14): both lenses exactly the same size, each centred on its own eye */
      var cxs = E.slice().sort(function (p, q) { return p[2][0][0] - q[2][0][0]; }).map(function (e) { var xs = e[2].map(function (q) { return q[0]; }); return (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2; }),
        lw2 = Math.max(B[0].x1 - B[0].x0 + 1, B[1].x1 - B[1].x0 + 1);
      if (spid === 'wojak' && lw2 < 3) lw2 = 3;
      lw2 = Math.max(2, Math.min(lw2, Math.floor(cxs[1] - cxs[0]) - 1)); // lenses never overlap: a 1 px bridge stays between them, so each can sit centred on its eye
      B.forEach(function (b, n) { b.x0 = Math.round(cxs[n] - (lw2 - 1) / 2); b.x1 = b.x0 + lw2 - 1; });
      if (B[0].x1 >= B[1].x0) { var mid2 = Math.floor((cxs[0] + cxs[1]) / 2); B[0].x1 = mid2 - 1; B[0].x0 = B[0].x1 - lw2 + 1; B[1].x0 = mid2 + 1; B[1].x1 = B[1].x0 + lw2 - 1; }
      var mL = 0, mR = 0; while (a.isSil(B[0].x0 - mL - 1, ecy)) mL++; while (a.isSil(B[1].x1 + mR + 1, ecy)) mR++;
      if (g.wide) g = Object.assign({}, g, { wide: Math.max(0, Math.min(g.wide, mL - 1, mR - 1)) }); /* same widening both sides, never clipped by a narrow head */ }
    if (g.s === 'mask') { var mx0 = B[0].x0 - 2, mx1 = B[B.length - 1].x1 + 2; for (y = top - 1; y <= bot + 1; y++) for (x = mx0; x <= mx1; x++) { if (eyeAt[x + ',' + y]) continue; put(x, y, (y === top - 1 || y === bot + 1 || x === mx0 || x === mx1) ? g.f : g.l[1]); } return; }
    if (g.s === 'visor') { var vx0 = B[0].x0 - 1, vx1 = B[B.length - 1].x1 + 1; for (y = top; y <= bot; y++) for (x = vx0; x <= vx1; x++) put(x, y, g.l[1]);
      for (x = vx0 - 1; x <= vx1 + 1; x++) { put(x, top - 1, g.f); put(x, bot + 1, g.f); } for (y = top; y <= bot; y++) { put(vx0 - 1, y, g.f); put(vx1 + 1, y, g.f); }
      for (x = vx0 - 2; x >= 0 && a.isSil(x, top); x--) put(x, top, g.f); for (x = vx1 + 2; x <= 31 && a.isSil(x, top); x++) put(x, top, g.f); return; }
    /* face polish 2026-10-14 (Jake): eye-traced brows / side-eye / blush / brow piercing / ninja mask (they used to be fixed maps on a guessed eye row) */
    var putAny = function (x2, y2, k) { if (!k || x2 < 0 || y2 < 0 || x2 > 31 || y2 > 31) return; var c = C[k].replace('#', ''), q = (y2 * 32 + x2) * 4; D[q] = parseInt(c.slice(0, 2), 16); D[q + 1] = parseInt(c.slice(2, 4), 16); D[q + 2] = parseInt(c.slice(4, 6), 16); D[q + 3] = 255; };
    var putF = function (x2, y2, k) { if (!eyeAt[x2 + ',' + y2]) put(x2, y2, k); };
    if (g.s === 'sideeye') { /* classic Doge side-eye: white sclera over each eye box, pupils pushed to the right edge, a raised brow above each eye (outer end up) */
      B.forEach(function (b, n) { var y0 = Math.max(top, b.y0), y1 = Math.min(bot, Math.max(b.y1, y0 + 1)); for (y = y0; y <= y1; y++) { for (x = b.x0 - 1; x <= b.x1; x++) put(x, y, 'w'); put(b.x1, y, 'n'); }
        for (x = b.x0 - 1; x <= b.x1; x++) put(x, y0 - 2, g.f || 'n'); put(n ? b.x1 + 1 : b.x0 - 2, y0 - 3, g.f || 'n'); }); return; }
    if (g.s === 'brows') { /* smug brows: one angled stroke just above each eye, high at the outer end, dipping toward the nose; never on the eye */
      B.forEach(function (b, n) { var y0 = b.y0, w = b.x1 - b.x0 + 3; for (var i = 0; i < w; i++) { var xx = n ? b.x1 + 1 - i : b.x0 - 1 + i; putF(xx, y0 - 2 + (i >= Math.ceil(w / 2) ? 1 : 0), g.f || 'n'); } }); return; }
    if (g.s === 'blush') { /* soft cheek blush: a 3x1 pink patch (rose corner) under and just outside each eye */
      /* redraw-3 2026-10-14 (Jake): centred under each eye and only on light skin (Wojak's narrow head, Chud's glasses + beard) */ var lit = function (x2, y2) { if (x2 < 0 || y2 < 0 || x2 > 31 || y2 > 31 || !a.isSil(x2, y2) || eyeAt[x2 + ',' + y2]) return false; var q2 = (y2 * 32 + x2) * 4, bs = a.bareAt ? a.bareAt(x2, y2).split(',').map(Number) : [D[q2], D[q2 + 1], D[q2 + 2]]; return bs[0] + bs[1] + bs[2] > 260; };
      B.forEach(function (b, n) { var cx = Math.round((b.x0 + b.x1) / 2), xs = n ? [cx - 1, cx, cx + 1] : [cx - 1, cx, cx + 1] /* gear-sprites 2026-11-22: 3 px patches (were 2) */, yy = -1; for (var dy = 1; dy <= 3 && yy < 0; dy++) if (xs.every(function (xx) { return lit(xx, b.y1 + dy); })) yy = b.y1 + dy; if (yy < 0) yy = b.y1 + 2; /* dark-skinned faces (Bobo, Dodo, Nakamoto): old row */
        xs.forEach(function (xx, i) { put(xx, yy, (n ? i === 2 : i === 0) ? 'k' : 'K'); }); }); return; }
    if (g.s === 'piercing') { /* eyebrow piercing: two silver studs at the outer end of the pet's left brow (viewer-right eye), on the brow line above the eye */
      var pb = B[B.length - 1]; /* gear-sprites 2026-11-22: was 2 lone pixels; now a small silver hoop through the brow (bright top, ring round the brow end) */ put(pb.x1, pb.y0 - 3, 's'); put(pb.x1 + 1, pb.y0 - 3, 'W'); put(pb.x1 + 2, pb.y0 - 2, 's'); put(pb.x1 + 1, pb.y0 - 1, 's'); put(pb.x1, pb.y0 - 2, 'D'); return; }
    if (g.s === 'ninja') { /* cloth band below the eyes over nose + mouth, contoured to the head width on every row, a fold line, two tails flying off the back of the head */
      /* redraw-3 2026-10-14 (Jake): it was a 3-row band across the middle of the face (cut between nose and mouth). Now a proper lower-face mask: from the row under the eyes down past the mouth (max 6 rows), contoured per row */
      var ny0 = bot + 1, my = sp && sp.mouth ? sp.mouth.y + 1 : ny0 + 3, rows3 = []; for (y = ny0; y <= Math.min(my, ny0 + 5); y++) rows3.push(y); var lx = 99, fold = rows3[Math.floor(rows3.length / 2)];
      var cl = B[0].x0 - 3, cr = B[B.length - 1].x1 + 3, edge = true; /* redraw-3: clamp to the face (eyes +3 px): wide heads/bodies (Doge) no longer get a full-width block */
      rows3.forEach(function (yy, j) { var l = 99, r = -1; for (x = 0; x < 32; x++) if (a.isSil(x, yy)) { l = Math.min(l, x); r = Math.max(r, x); } if (r < 0) return; if (l < cl) { l = cl; if (j === 0) edge = false; } r = Math.min(r, cr); lx = Math.min(lx, l);
        for (x = l; x <= r; x++) if (!eyeAt[x + ',' + yy]) put(x, yy, yy === fold && (x - l) % 4 === 2 ? g.l[0] : g.f); });
      if (lx < 99 && edge) { putAny(lx - 1, ny0, g.f); putAny(lx - 2, ny0 + 1, g.f); putAny(lx - 1, ny0 + 1, g.f); putAny(lx - 3, ny0 + 2, g.f); } return; }
    if (g.s === 'laser') { /* redraw-2 (Jake): the restored 2-row Laser eyes, eye-traced: top row red over each eye box with a white core, second row red under it;
       * from the pet's left eye (viewer-right) both rows fire right to the canvas edge, past the head. Same 2-row weight as before, never thicker. */
      B.forEach(function (b, n) { var ly = Math.max(top, Math.round((b.y0 + b.y1) / 2) - 0), last = n === B.length - 1;
        for (x = b.x0; x <= b.x1; x++) { putAny(x, ly, x === b.x0 + 1 ? 'w' : 'R'); if (x > b.x0) putAny(x, ly + 1, 'R'); }
        if (last) for (x = b.x1 + 1; x <= 31; x++) { putAny(x, ly, 'R'); putAny(x, ly + 1, 'R'); } }); return; }
    if (g.s === 'tear') { /* redraw-2: Single tear: one drop under the pet's right eye (viewer-left), light top, deep middle, light tail, on the cheek only */
      var tb = B[0], tx = tb.x0 + Math.floor((tb.x1 - tb.x0) / 2); /* gear-sprites 2026-11-22: was 3 px; a fuller drop (thin top, 2 px belly, light glint) */ putF(tx, tb.y1 + 1, 'c'); putF(tx, tb.y1 + 2, 'C'); putF(tx, tb.y1 + 3, 'C'); putF(tx + 1, tb.y1 + 3, 'C'); putF(tx, tb.y1 + 4, 'c'); putF(tx + 1, tb.y1 + 4, 'C'); putF(tx, tb.y1 + 3, 'W'); return; }
    if (g.s === 'monocle') { var m = g.side === 'L' ? B[0] : B[B.length - 1]; if (m.x1 - m.x0 < 2) { var mcx = Math.round((m.x0 + m.x1) / 2); m = { x0: mcx - 1, x1: mcx + 1, y0: m.y0, y1: m.y1 }; } /* audit fix 2026-10-20: a 1-2 px eye anchor (Nakamoto Juvenile) gets a full 3 px lens, so the ring sits on the eye, not beside it */ var cxo = g.side === 'L' ? m.x0 - 1 : m.x1 + 1; /* side 'L' (2026-10-14): the pet's right eye = viewer-left; chain trails from the outer edge down the cheek */
      for (x = m.x0 - 1; x <= m.x1 + 1; x++) { put(x, top - 1, g.f); put(x, bot + 1, g.f); } for (y = top; y <= bot; y++) { put(m.x0 - 1, y, g.f); put(m.x1 + 1, y, g.f); }
      if (!g.chain) { for (y = bot + 2; y <= bot + 4; y++) put(cxo, y, g.f); return; }
      /* sprite-leftovers 2026-10-20 (owner): a monocle ON A CHAIN drapes. The chain leaves the lens's lower outer corner, sags in a curve and clips onto the
       * chest at the body's centre line (armour row), links alternating light/dark gold; only on the pet (never in the air). Drawn once and moved with the
       * bounce (rigid, see isRigid). Every species/stage: anchors come from the traced eye and the body rows. */
      var ax = cxo, ay = bot + 1, sx2 = 0, sn2 = 0, cyc = Math.min(a.maxY - 2, Math.max(bot + 4, a.row(a.gear.armor[0]) + 1));
      for (x = 0; x < 32; x++) if (a.isSil(x, cyc)) { sx2 += x; sn2++; } var bx2 = sn2 ? Math.round(sx2 / sn2) : 16, by2 = cyc;
      var kx = ax + (bx2 - ax) * 0.15, ky = by2 + 2, seen = {}, n2 = 0;
      for (var t2 = 0; t2 <= 1.0001; t2 += 0.02) { var u2 = 1 - t2, px2 = Math.round(u2 * u2 * ax + 2 * u2 * t2 * kx + t2 * t2 * bx2), py2 = Math.round(u2 * u2 * ay + 2 * u2 * t2 * ky + t2 * t2 * by2); if (py2 > a.maxY - 1) py2 = a.maxY - 1;
        if (seen[px2 + ',' + py2] || (px2 === ax && py2 === ay)) continue; seen[px2 + ',' + py2] = 1; if (eyeAt[px2 + ',' + py2]) continue; put(px2, py2, n2++ % 2 ? g.f : (g.l2 || 'g')); }
      put(bx2, by2, g.f); return; }
    if (FIT2) drawEyeGear.last = { sp: spid, lenses: B.map(function (b) { return { x0: b.x0 - (g.wide || 0), x1: b.x1 + (g.wide || 0), w: b.x1 - b.x0 + 1 + 2 * (g.wide || 0) }; }), eyes: E.map(function (e) { var xs = e[2].map(function (q) { return q[0]; }); return (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2; }).sort(function (p, q) { return p - q; }) }; // test hook
    B.forEach(function (b) { var x0 = b.x0 - (g.wide || 0), x1 = b.x1 + (g.wide || 0);
      for (y = top; y <= bot; y++) for (x = x0; x <= x1; x++) put(x, y, y === top ? g.l[0] : g.l[1]);
      for (y = top; y <= bot; y++) { put(x0 - 1, y, g.f); put(x1 + 1, y, g.f); }
      for (x = x0 - 1; x <= x1 + 1; x++) put(x, top - 1, g.f); for (x = x0; x <= x1; x++) put(x, bot + 1, g.f); });
    if (B.length > 1) for (x = B[0].x1 + 1 + (g.wide || 0); x <= B[1].x0 - 1 - (g.wide || 0); x++) put(x, top - 1, g.f);
    var L = B[0].x0 - 2 - (g.wide || 0), R = B[B.length - 1].x1 + 2 + (g.wide || 0); /* audit fix 2026-10-20: arms stop inside the head outline (the edge pixel stays) and run at most 3 px, so they never poke past the head/hair */ for (x = L; x >= L - 2 && a.isSil(x - 1, top); x--) put(x, top, g.f); for (x = R; x <= R + 2 && a.isSil(x + 1, top); x++) put(x, top, g.f);
    if (g.brows) B.forEach(function (b, n) { var x0 = b.x0 - (g.wide || 0), x1 = b.x1 + (g.wide || 0); if (n) { put(x1, top - 2, g.brows); put(x1 + 1, top - 2, g.brows); } else { put(x0 - 1, top - 2, g.brows); put(x0, top - 2, g.brows); } }); }
  /** wojak fix 2026-10-14 (v2 only): knit beanie traced from the head silhouette, so it hugs every stage/pose: covers the dome down to a rib cuff
   * 4 rows below the crown (never lower than 4 rows above the eyes), 1 px proud of the skull on the cuff, face untouched. */
  function drawSnugBeanie(img, a) { var C = BonusGear.COLORS, K = C.Z, R = C.j || C.d, d = img.data || img, y0 = a.minY, ey = a.eyeL ? a.eyeL[1] : a.eyeR ? a.eyeR[1] : 99, y1 = Math.min(y0 + 3, ey - 4), y, x;
    function span(y) { var lo = 99, hi = -1; for (var x = 0; x < 32; x++) if (a.isSil(x, y)) { lo = Math.min(lo, x); hi = Math.max(hi, x); } return hi < 0 ? null : [lo, hi]; }
    function put(x, y, c) { if (x < 0 || y < 0 || x > 31 || y > 31 || !c) return; var q = (y * 32 + x) * 4, h = typeof c === 'string' ? c : null; if (h) { d[q] = parseInt(h.substr(1, 2), 16); d[q + 1] = parseInt(h.substr(3, 2), 16); d[q + 2] = parseInt(h.substr(5, 2), 16); } else { d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; } d[q + 3] = 255; }
    var top = span(y0); if (!top || y1 < y0) return img; var mid = (top[0] + top[1]) / 2;
    for (x = Math.ceil(mid - 1); x <= Math.floor(mid + 1); x++) put(x, y0 - 1, K); // folded crown
    for (y = y0; y <= y1; y++) { var s = span(y); if (!s) continue; var cuff = y >= y1 - 1, lo = s[0] - (cuff ? 1 : 0), hi = s[1] + (cuff ? 1 : 0);
      for (x = lo; x <= hi; x++) put(x, y, cuff && (x & 1) ? R : K); }
    return img; }
  /** frames for a pet wearing an explicit list of item ids (core items via gearOverride, overlays via BonusGear.apply) */
  /** headband pass 2026-10-14 (Jake): every v2 headband-type piece (kind 'band' worn on the head) uses the RED HEADBAND's fit as the reference: the pixels
   * pet-core's red-headband covers on this exact species/stage/frame (forehead rows + knot) are repainted with the piece's own band rows (pattern tiled across
   * the forehead); the piece's ornament rows (horns, feathers, clips, tails) keep their column offsets from the band's centre, just above / below it. */
  function bandLikeRed(img, key, stage, f, bare, d) {
    var rh = PetCore.render(key, { stage: stage, frame: f, gearOverride: { band: 'red-headband' } }).data, bd = bare.data, D = img.data, C = BonusGear.COLORS, x, y, rows = {};
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { var i = (y * 32 + x) * 4; if (rh[i] !== bd[i] || rh[i + 1] !== bd[i + 1] || rh[i + 2] !== bd[i + 2]) (rows[y] = rows[y] || []).push(x); }
    var ys = Object.keys(rows).map(Number).sort(function (p, q) { return p - q; }); if (!ys.length) return false;
    var m = d.map, w = m[0].length, full = m.map(function (r) { return r.indexOf('.') < 0; }), b0 = full.indexOf(true), b1 = full.lastIndexOf(true); if (b0 < 0) { b0 = 0; b1 = 0; }
    var main = ys.reduce(function (p, q) { return rows[q].length > rows[p].length ? q : p; }, ys[0]), mx0 = Math.min.apply(null, rows[main]), mx1 = Math.max.apply(null, rows[main]), cx = Math.floor((mx0 + mx1 + 1) / 2);
    var put = function (x2, y2, k) { if (!k || k === '.' || !C[k] || x2 < 0 || y2 < 0 || x2 > 31 || y2 > 31) return; var c = C[k].replace('#', ''), q = (y2 * 32 + x2) * 4; D[q] = parseInt(c.slice(0, 2), 16); D[q + 1] = parseInt(c.slice(2, 4), 16); D[q + 2] = parseInt(c.slice(4, 6), 16); D[q + 3] = 255; };
    var fy0 = ys[0], fy1 = ys[ys.length - 1], nb = b1 - b0 + 1;
    ys.forEach(function (yy) { var r = m[b0 + Math.min(nb - 1, Math.round((yy - fy0) * (nb - 1) / Math.max(1, fy1 - fy0)))]; rows[yy].forEach(function (xx) { put(xx, yy, r.charAt(((xx - mx0) % w + w) % w)); }); });
    for (var k = 0; k < m.length; k++) { if (k >= b0 && k <= b1) continue; var ty = k < b0 ? fy0 - (b0 - k) : fy1 + (k - b1);
      for (x = 0; x < w; x++) { var ch = m[k].charAt(x); if (ch === '.') continue; var tx = cx - Math.floor(w / 2) + x; if (k > b1 && !bd[(ty * 32 + tx) * 4 + 3]) continue; put(tx, ty, ch); } }
    return true; }
  /* Bands that were sitting on the eyes, or on the neck because the species wears headbands as scarves. */
  var BROW = { peepo: 2, kevin: 2, nakamoto: 2, wojak: 2, chud: 2, chad: 2, mumu: 2, snibby: 2, doge: 2 };
  var CROWN_LIFT = { peepo: 2, wojak: 2, mumu: 2, snibby: 2, wizard: 1, rabbit: 1, jacksonpepe: 2, starlordkek: 2 };
  function paintHex(img, x, y, rgb) { if (x < 0 || y < 0 || x > 31 || y > 31) return; var i = (y * 32 + x) * 4; img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255; }
  function drawBrowBand(img, a, d, gap) { var C = BonusGear.COLORS, m = d.map, best = -1, bi = 0, i, n;
    for (i = 0; i < m.length; i++) { n = m[i].replace(/\./g, '').length; if (n > best) { best = n; bi = i; } }
    var y0 = Math.max(0, a.minY); void gap;
    var eye = {}; [a.eyeL, a.eyeR].forEach(function (e) { if (e && e[2]) e[2].forEach(function (q) { eye[q[0] + ',' + q[1]] = 1; }); });
    var put = function (x, y, k) { if (!k || k === '.' || !C[k] || eye[x + ',' + y] || x < 0 || y < 0 || x > 31 || y > 31) return; var c = C[k].replace('#', ''), q = (y * 32 + x) * 4; img.data[q] = parseInt(c.slice(0, 2), 16); img.data[q + 1] = parseInt(c.slice(2, 4), 16); img.data[q + 2] = parseInt(c.slice(4, 6), 16); img.data[q + 3] = 255; };
    var painted = false, xs = [], x;
    for (x = 0; x < 32; x++) if (a.isSil(x, y0) && !eye[x + ',' + y0]) xs.push(x);
    if (!xs.length && y0 > 0) { y0--; for (x = 0; x < 32; x++) if (a.isSil(x, y0)) xs.push(x); }
    if (!xs.length) return false;
    var row = m[bi], w = row.length, x0 = xs[0];
    xs.forEach(function (xx) { put(xx, y0, row.charAt(((xx - x0) % w + w) % w)); painted = true; });
    var cx = Math.floor((xs[0] + xs[xs.length - 1]) / 2);
    var etBand = eyeTopOf(a);
    for (i = 0; i < m.length; i++) { if (i === bi) continue; var ty = y0 + (i - bi); if (ty < 0 || ty > 31 || (etBand != null && ty >= etBand)) continue;
      for (x = 0; x < m[i].length; x++) { var ch = m[i].charAt(x); if (ch === '.') continue; put(cx - Math.floor(m[i].length / 2) + x, ty, ch); painted = true; } }
    return painted; }
  function shiftPaint(img, on, off, dy, shrink) { var moves = [], p, i, x, y;
    for (p = 0; p < 1024; p++) { i = p * 4; if (on[i] === off[i] && on[i + 1] === off[i + 1] && on[i + 2] === off[i + 2]) continue; moves.push([p % 32, (p / 32) | 0, img.data[i], img.data[i + 1], img.data[i + 2]]); }
    if (!moves.length) return;
    var x0 = 99, x1 = -1; moves.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); });
    moves.forEach(function (q) { var j = (q[1] * 32 + q[0]) * 4; if (img.data[j] === q[2] && img.data[j + 1] === q[3] && img.data[j + 2] === q[4]) { var s = (q[1] * 32 + q[0]) * 4; img.data[s] = off[s]; img.data[s + 1] = off[s + 1]; img.data[s + 2] = off[s + 2]; } });
    moves.forEach(function (q) { if (shrink && (q[0] === x0 || q[0] === x1)) return; var ny = q[1] - dy; if (ny < 0) return; paintHex(img, q[0], ny, [q[2], q[3], q[4]]); }); }
  /* Doge black eye (2026-10-14): the battle-loser 'v2-black-eye' overlay lands on the 'eyes' anchor, which on Doge's
   * 3/4-view face is the gap between his eyes. v2 moves the shiner onto Doge's right eye (viewer's right) per stage (DOGE_SHINER dx/dy) (the shiner keeps its own pupil),
   * matching how it surrounds the eye on Pepe and the others. Other species are unchanged. */
  var DOGE_SHINER = {}; /* 2026-10-15: retired, the eye-traced shiner lands on Doge's real eye */ /* 2026-10-14: his RIGHT eye as seen by the viewer */
  /* BO BABY MARK (branch bo-1of1): a child of Bo Jackson, and every later generation of his line (art.boMark), wears Bo's eye black. Looks only.
   * v2 placement (owner Oct 26 2026: 'pepe wojack nakamoto and other don't have the black in the correct spot under eyes'): the eyes are the REAL eye pixels
   * of this body/stage/frame: the keyed render's eye keys (eye, pupil, white, lens...) for PetCore species and hybrid shapes, or V2Rules._spriteEyes for the
   * sprite-drawn bodies. The eye pixels are split into the two eyes at the widest x gap; under each eye a dark stripe exactly as wide as that eye is painted
   * on the first row below the eye's lowest pixel whose pixels are face skin (glasses rims, ink lines, brows, the mouth and tears are skipped, so on
   * Nakamoto it lands under his wire-rims). Painted only inside the pet's own silhouette. */
  var BO_EYE_KEYS = { eye: 1, pupil: 1, white: 1, lens: 1, iris: 1, sclera: 1, shine: 1 }, BO_SKIP_KEYS = { ink: 1, mouth: 1, brow: 1, frame: 1, tear: 1, eye: 1, pupil: 1, white: 1, lens: 1, iris: 1, sclera: 1, shine: 1, glasses: 1 };
  function boEyeGroups(eyes) { var xs = eyes.map(function (j) { return j & 31; }).filter(function (x, i, A) { return A.indexOf(x) === i; }).sort(function (p, q) { return p - q; }), cut = null, gap = 1;
    for (var i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; cut = xs[i]; }
    if (cut == null) return [eyes]; return [eyes.filter(function (j) { return (j & 31) < cut; }), eyes.filter(function (j) { return (j & 31) >= cut; })]; }
  /* PLACEMENT (owner Oct 26 2026 ~10:32 PM CT): per eye, exactly ONE skin row between the eye's lowest pixel (by) and the stripe (row by + 2),
   * the stripe as wide as that eye. Pixels that are not skin on the stripe row (outline, mouth, off the face) are left alone. */
  function boSkin(k, q) { return !!k[q] && !BO_SKIP_KEYS[k[q]]; }
  function boMarkPlan(k, eyes) { var isEye = {}; eyes.forEach(function (j) { isEye[j] = 1; });
    var EDGE = { ink: 1, frame: 1, lens: 1, tear: 1 }; /* the eye's own rim: outline ring (Nakamoto), glasses frame (Chud), tear (Wojak) directly below an eye pixel */
    return boEyeGroups(eyes).filter(function (L) { return L.length; }).map(function (L) { var lx = 32, rx = -1, by = -1; L.forEach(function (j) { lx = Math.min(lx, j & 31); rx = Math.max(rx, j & 31); });
      var mine = {}; L.forEach(function (j) { mine[j] = 1; }); for (var it = 0, grew = true; grew && it < 3; it++) { grew = false; Object.keys(mine).forEach(function (j) { var n = +j + 32; if (n < 32 * 32 && !mine[n] && EDGE[k[n]]) { mine[n] = 1; isEye[n] = 1; grew = true; } }); }
      Object.keys(mine).forEach(function (j) { by = Math.max(by, j >> 5); });
      var y = by + 2, row = [], gap = [], x; for (x = lx; x <= rx; x++) { var q = y * 32 + x, g = (by + 1) * 32 + x; if (y < 32 && boSkin(k, q) && !isEye[q]) row.push(q); if (by + 1 < 32) gap.push(boSkin(k, g) && !isEye[g] ? 1 : 0); }
      return { lx: lx, rx: rx, by: by, y: y, row: row, gapSkin: gap.reduce(function (a, v) { return a + v; }, 0), w: rx - lx + 1, keys: row.map(function (q) { return k[q]; }) }; }); }
  function boMarkSpots(k, eyes) { var out = []; boMarkPlan(k, eyes).forEach(function (E) { out = out.concat(E.row); }); return out; }
  function boStyleEyes(sh, art, o0, k) { var ka = Object.assign({}, art, { species: sh, background: 'solid', bgColor: '#ff00ff', pattern: 'none', crown: 'none', band: 'none', armor: 'none', cape: 'none', weapon: 'none' }), L, M = [], j, real = [];
    try { L = ['classic', 'beady', 'tinted', 'star', 'laser'].map(function (e) { return PetCore.render(Object.assign({}, ka, { eyes: e }), o0).data; }); } catch (e) { return []; }
    for (j = 0; j < 29 * 32; j++) if (L.some(function (D) { return D[j * 4] !== L[0][j * 4] || D[j * 4 + 1] !== L[0][j * 4 + 1] || D[j * 4 + 2] !== L[0][j * 4 + 2]; })) M.push(j);
    M.forEach(function (q) { if (k[q] === 'ink' || BO_EYE_KEYS[k[q]]) real.push(q); }); if (!real.length) return M;
    var on = {}; real.forEach(function (q) { on[q] = 1; }); real.slice().forEach(function (q) { var x = q & 31, y = q >> 5; [[-1, 1], [0, 1], [1, 1]].forEach(function (dd) { var n = (y + dd[1]) * 32 + x + dd[0]; if (x + dd[0] >= 0 && x + dd[0] < 32 && !on[n] && k[n] === 'ink' && M.indexOf(n) < 0) { on[n] = 1; real.push(n); } }); }); /* the ink tail of a drawn eye just below the style area (Wojak Mythic ^ ^) */
    return real; }
  function boMarkFrames(fr, art, stage) { if (!fr || !art || !art.boMark || stage < 1 || !V._keyedRender) return fr; var sh = art.hybrid ? art.hybrid.shape : art.species, INK = [0x12, 0x10, 0x16];
    return fr.map(function (img, f) { var k, o0 = { stage: stage, frame: f, gearOverride: {} }; try { k = V._keyedRender(sh, art, o0).keys; } catch (e) { return img; } if (!k) return img;
      var eyes = [], j, SE = V._spriteEyes ? V._spriteEyes(sh, o0) : null;
      var mT = 29; for (j = 0; j < 29 * 32; j++) if (k[j] === 'mouth') { mT = j >> 5; break; } /* eye keys at or below the mouth's top row are teeth (Chud's 'white'), not eyes */
      for (j = 0; j < mT * 32; j++) if (BO_EYE_KEYS[k[j]]) eyes.push(j);
      if (!eyes.length && SE) eyes = SE.list.filter(function (q) { return (q >> 5) < 29; });
      if (!eyes.length) eyes = boStyleEyes(sh, art, o0, k); /* closed / drawn-line eyes (Pepe Elder lids, Wojak Mythic): the pixels that change with the eye style alone */
      if (!eyes.length) return img; if (V._boMarkLog) V._boMarkLog.push({ sh: sh, stage: stage, frame: f, plan: boMarkPlan(k, eyes) });
      var spots = boMarkSpots(k, eyes); if (!spots.length) return img; var d = new (img.data.constructor === Array ? Array : Uint8ClampedArray)(img.data.length); for (j = 0; j < d.length; j++) d[j] = img.data[j];
      spots.forEach(function (q) { d[q * 4] = INK[0]; d[q * 4 + 1] = INK[1]; d[q * 4 + 2] = INK[2]; d[q * 4 + 3] = 255; });
      return Object.assign({}, img, { data: d }); }); }
  if (V) { V._boMarkSpots = boMarkSpots; V._boMarkPlan = boMarkPlan; }
  /* RAREPIGEON BABY MARK (branch rarepigeon-1of1): a child of Rarepigeon, and every later generation of its line (art.rpMark), wears a small teal neck sheen
   * (Rarepigeon's neck band). Looks only. Placement: eyes found the same way as Bo's mark; the sheen is two rows starting 2 rows below the lower of the
   * eyes' lowest pixel and the mouth's lowest pixel, at most 7 px wide centred between the eyes, painted only on skin pixels inside the pet's silhouette. */
  var RP_SHEEN = [[0x2e, 0xc4, 0xb6], [0x1f, 0x8a, 0x80]];
  function rpMarkSpots(k, eyes) { if (!eyes.length) return []; var lx = 32, rx = -1, by = -1, mb = -1, j; eyes.forEach(function (q) { lx = Math.min(lx, q & 31); rx = Math.max(rx, q & 31); by = Math.max(by, q >> 5); });
    for (j = 0; j < 29 * 32; j++) if (k[j] === 'mouth' && (j >> 5) <= by + 6) mb = Math.max(mb, j >> 5);
    var cx = Math.round((lx + rx) / 2), y0 = Math.max(by, mb) + 2, out = [];
    for (var r = 0; r < 2; r++) { var y = y0 + r; if (y >= 29) break; for (var x = cx - 3; x <= cx + 3; x++) { var q = y * 32 + x; if (x >= 0 && x < 32 && boSkin(k, q)) out.push({ q: q, r: r }); } }
    return out; }
  function rpMarkFrames(fr, art, stage) { if (!fr || !art || !art.rpMark || stage < 1 || !V._keyedRender) return fr; var sh = art.hybrid ? art.hybrid.shape : art.species;
    return fr.map(function (img, f) { var k, o0 = { stage: stage, frame: f, gearOverride: {} }; try { k = V._keyedRender(sh, art, o0).keys; } catch (e) { return img; } if (!k) return img;
      var eyes = [], j, SE = V._spriteEyes ? V._spriteEyes(sh, o0) : null, mT = 29;
      for (j = 0; j < 29 * 32; j++) if (k[j] === 'mouth') { mT = j >> 5; break; }
      for (j = 0; j < mT * 32; j++) if (BO_EYE_KEYS[k[j]]) eyes.push(j);
      if (!eyes.length && SE) eyes = SE.list.filter(function (q) { return (q >> 5) < 29; });
      if (!eyes.length) eyes = boStyleEyes(sh, art, o0, k);
      var spots = rpMarkSpots(k, eyes); if (V._rpMarkLog) V._rpMarkLog.push({ sh: sh, stage: stage, frame: f, n: spots.length }); if (!spots.length) return img;
      var d = new (img.data.constructor === Array ? Array : Uint8ClampedArray)(img.data.length); for (j = 0; j < d.length; j++) d[j] = img.data[j];
      spots.forEach(function (S) { var c = RP_SHEEN[S.r], q = S.q; d[q * 4] = c[0]; d[q * 4 + 1] = c[1]; d[q * 4 + 2] = c[2]; d[q * 4 + 3] = 255; });
      return Object.assign({}, img, { data: d }); }); }
  if (V) V._rpMarkSpots = rpMarkSpots;
  /* PIGEON + BO LOOKS (branch supreme-lineage, owner Oct 31 2026 'Needs more pigeon in them'; proposal): drawn only for art.rpLook / art.boLook, which
   * nothing sets until V2Rules ACTIVATE_ONEOFONE_LOOKS_BLOCK is set. Looks only, 8-bit, no aura, no crown, no frame. Placement comes from the body's
   * keyed render + V2Rules anatomy (silhouette, eye box, mouth box, core columns), so it lands the same way on every body, hybrids included:
   *   rpLook  NECK  = an iridescent pigeon collar (teal / green / violet, a highlight that walks one pixel per frame) 2 rows deep across the whole neck,
   *                   on the narrowest row under the face (eyes, mouth, beak, beard), skin pixels only (outline, eyes and mouth stay);
   *           WINGS = rock-pigeon wings (grey, white edge, two black wing bars) folded on the body sides below the collar: both sides on a front-facing
   *                   body, the back side on a profile body (Dodo, Doge, Nakamoto, FUNTRUMP, Homer); half outside the silhouette so they read on any body colour;
   *           FEET  = Rarepigeon's red feet on the bottom row of the body (Stage 2+).
   *   boLook  EYE BLACK = 2 rows under each eye, 1 px wider than the eye, with a 1 px light rim when the skin is dark (Wizard, Dodo, Kek) so it never vanishes;
   *           #34 = Bo's black Raiders jersey patch with a white 34 (3x5 digits) and a silver trim on the chest (Stage 2+, when the chest has room;
   *                 otherwise a black / silver jersey stripe). Replaces the old 1-row boMark / rpMark when present. */
  var PG = { a: [0x14, 0x14, 0x1a], w: [0xf4, 0xf6, 0xfa], d: [0xb8, 0xc0, 0xce], b: [0x9a, 0xa3, 0xb4], c: [0x7a, 0x83, 0x96], e: [0x2a, 0x2d, 0x36] };
  var PG_IRI = [[0x3f, 0xb8, 0xa0], [0x2e, 0x8a, 0x5a], [0x8a, 0x5a, 0xc8], [0x5e, 0x3a, 0x96]], PG_HI = [0xb8, 0xf0, 0xe0];
  var PG_WING = ['.aaa.', 'awdba', 'adbba', 'aeeea', 'abbba', 'aeeea', '.aba.', '..a..'], PG_WING_S = ['.aa.', 'awda', 'aeea', 'abba', 'aeea', '.aa.'];
  var BO34 = { '3': ['###', '..#', '.##', '..#', '###'], '4': ['#.#', '#.#', '###', '..#', '..#'] }, BO34S = { '3': ['###', '.##', '..#', '###'], '4': ['#.#', '###', '..#', '..#'] }, BO34T = { '3': ['###', '.##', '###'], '4': ['#.#', '###', '..#'] }, BO_C = { k: [0x2c, 0x2c, 0x36], d: [0x20, 0x20, 0x28], w: [0xf4, 0xf4, 0xee], s: [0xb9, 0xc3, 0xcf], p: [0x8d, 0x96, 0xa8] };
  var LOOK_FACE = SPX.map('face'); /* species-registry: dodo 1, doge -1, nakamoto -1, funtrump / homer / rabbit / groyper 1 */
  function lookLum(c) { return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; }
  function lookCtx(sh, art, stage, f) { var o0 = { stage: stage, frame: f, gearOverride: {} }, kr, A; try { kr = V._keyedRender(sh, art, o0); } catch (e) { return null; } if (!kr || !kr.keys || !V._anatomy) return null;
    try { A = V._anatomy(kr.keys); } catch (e) { return null; } if (!A || !A.bb || A.bb.b < 0) return null; var k = kr.keys, j, eyes = [], mT = 29, SE = V._spriteEyes ? V._spriteEyes(sh, o0) : null;
    for (j = 0; j < 29 * 32; j++) if (k[j] === 'mouth') { mT = j >> 5; break; }
    for (j = 0; j < mT * 32; j++) if (BO_EYE_KEYS[k[j]]) eyes.push(j);
    if (!eyes.length && SE) eyes = SE.list.filter(function (q) { return (q >> 5) < 29; });
    if (!eyes.length) eyes = boStyleEyes(sh, art, o0, k);
    var eb = eyes.length ? { l: 32, r: -1, t: 32, b: -1 } : null; eyes.forEach(function (q) { eb.l = Math.min(eb.l, q & 31); eb.r = Math.max(eb.r, q & 31); eb.t = Math.min(eb.t, q >> 5); eb.b = Math.max(eb.b, q >> 5); });
    /* the face bottom: eyes, then the mouth / beak and any top-part (beard, hat brim) pixels that hang under the eyes in the head */
    var bb = A.bb, faceB = eb ? eb.b : bb.t + Math.round(bb.h * 0.4), mb = -1; (A.mouth || []).forEach(function (q) { if (!eb || (q >> 5) <= eb.b + 7) mb = Math.max(mb, q >> 5); }); faceB = Math.max(faceB, mb);
    var top = (kr.parts && kr.parts.top) || [], tb = -1; top.forEach(function (q) { if ((q >> 5) <= faceB + 6) tb = Math.max(tb, q >> 5); });
    return { k: k, A: A, s: A.s, bb: bb, eb: eb, eyes: eyes, faceB: faceB, beardB: tb, sh: sh, spr: LOOK_SPR[sh] ? lookSprRegion(sh, stage, f) : null }; }
  /* sprite-drawn bodies (all keys 'body' in the keyed render): the clothes / torso come from the sprite's own colour keys. Rows: [first row allowed] */
  var LOOK_SPR = {}; SPX.LIST.forEach(function (s) { if (s.look && s.sprite) LOOK_SPR[s.id] = Object.assign({ g: s.sprite.g }, s.look); }); /* species-registry: { g, k, below, min } per sprite body */
  function lookSprRegion(sh, stage, f) { var D = LOOK_SPR[sh], S = D && window[D.g]; if (!S || !S.draw) return null; var g; try { g = S.draw(stage, f, {}); } catch (e) { return null; } if (!g) return null;
    var y0 = 0, y, x, on = {}, neck = -1; if (D.below) for (y = 0; y < 29; y++) for (x = 0; x < 32; x++) if (g[y] && g[y][x] === D.below) y0 = y + 2;
    for (y = y0; y < 29; y++) { var n = 0; for (x = 0; x < 32; x++) { var kk = g[y] && g[y][x]; if (kk && D.k.indexOf(kk) >= 0) { on[y * 32 + x] = 1; n++; } } if (neck < 0 && n >= D.min) neck = y; }
    if (neck < 0) return null; Object.keys(on).forEach(function (q) { if ((q >> 5) < neck) delete on[q]; }); return { on: on, neck: neck }; }
  function lookRows(C) { var s = C.s, W = []; for (var y = 0; y < 29; y++) { var l = -1, r = -1; for (var x = 0; x < 32; x++) if (s[y * 32 + x]) { if (l < 0) l = x; r = x; } W[y] = l < 0 ? null : { l: l, r: r, w: r - l + 1 }; } return W; }
  function lookNeckY(C) { if (C.spr) return C.spr.neck; var W = lookRows(C), bb = C.bb, y0 = C.faceB + 1, y1 = Math.min(bb.b - 3, bb.t + Math.round(bb.h * 0.78)), best = -1, bw = 99;
    if (C.beardB > C.faceB && C.beardB < y1) y0 = Math.max(y0, C.beardB + 1); /* never across a beard / hood hanging under the face (Bitcoin Wizard) */
    for (var y = y0; y <= Math.min(y1, y0 + 3); y++) if (W[y] && W[y].w < bw) { bw = W[y].w; best = y; }
    return best < 0 ? Math.min(y0, bb.b - 3) : best; }
  function lookCopy(img) { var d = new (img.data.constructor === Array ? Array : Uint8ClampedArray)(img.data.length); for (var j = 0; j < d.length; j++) d[j] = img.data[j]; return d; }
  function lookPut(d, q, c) { if (q < 0 || q >= 29 * 32) return; d[q * 4] = c[0]; d[q * 4 + 1] = c[1]; d[q * 4 + 2] = c[2]; d[q * 4 + 3] = 255; }
  function lookSkinRgb(d, C, list) { var n = {}, best = null, bn = 0; list.forEach(function (q) { if (!boSkin(C.k, q)) return; var key = d[q * 4] + ',' + d[q * 4 + 1] + ',' + d[q * 4 + 2]; n[key] = (n[key] || 0) + 1; if (n[key] > bn) { bn = n[key]; best = key; } }); return best ? best.split(',').map(Number) : [128, 128, 128]; }
  function lookBodyBelow(C, y0) { var out = [], eyeOn = {}, mouthOn = {}; C.eyes.forEach(function (q) { eyeOn[q] = 1; }); (C.A.mouth || []).forEach(function (q) { mouthOn[q] = 1; });
    for (var q = Math.max(0, y0) * 32; q < 29 * 32; q++) if (C.s[q] && boSkin(C.k, q) && !eyeOn[q] && !mouthOn[q] && (!C.spr || C.spr.on[q])) out.push(q); return out; }
  function rpLookPaint(d, C, stage, f, art) { var W = lookRows(C), bb = C.bb, ny = lookNeckY(C), face = LOOK_FACE[C.sh] || 0, painted = 0, y, x, q;
    /* BODY: every skin pixel under the collar turns pigeon grey (shade kept: light / mid / dark by the pixel's own brightness) */
    var body = lookBodyBelow(C, ny + 2);
    body.forEach(function (q) { var L = lookLum([d[q * 4], d[q * 4 + 1], d[q * 4 + 2]]); lookPut(d, q, L > 165 ? PG.d : L > 95 ? PG.b : L > 45 ? PG.c : PG.e); painted++; });
    /* WING BARS: two black rock-pigeon bars on the wing (the body side, both sides when front-facing, the back side in profile) */
    var by0 = ny + 4; [0, 2].forEach(function (o) { y = by0 + o; if (y > bb.b - 1 || !W[y]) return; var row = body.filter(function (q) { return (q >> 5) === y; }); if (row.length < 4) return;
      var xs = row.map(function (q) { return q & 31; }), lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs), len = Math.max(2, Math.min(4, Math.floor((hi - lo + 1) / 3)));
      row.forEach(function (q) { var xq = q & 31, back = face > 0 ? xq - lo < len + 1 : face < 0 ? hi - xq < len + 1 : (xq - lo < len || hi - xq < len); if (back) { lookPut(d, q, PG.e); painted++; } }); });
    /* NECK: 2 rows, teal-green over violet, one bright pixel walking along the collar with the frame (iridescence) */
    for (var r = 0; r < 2; r++) { y = ny + r; if (y >= 29 || !W[y]) continue; var row2 = lookBodyBelow(C, y).filter(function (q) { return (q >> 5) === y; });
      row2.forEach(function (q, i) { var c = r === 0 ? PG_IRI[(i + f) % 3 === 0 ? 1 : 0] : PG_IRI[(i + f) % 3 === 0 ? 3 : 2]; if (r === 0 && row2.length > 2 && i === (f * 2 + 1) % row2.length) c = PG_HI; lookPut(d, q, c); painted++; }); }
    /* TUFT: Rarepigeon's white head feather (3 px) on the top of the head, unless the crown mark sits there */
    if (bb.t >= 3) { var tx = -1, tops = []; for (x = 0; x < 32; x++) if (C.s[bb.t * 32 + x]) tops.push(x); if (tops.length) { tx = tops[Math.floor(tops.length / 2)] + (face > 0 ? -1 : face < 0 ? 1 : 0);
        [[0, -3, PG.a], [1, -3, PG.a], [-1, -2, PG.a], [0, -2, PG.w], [1, -2, PG.w], [2, -2, PG.a], [-1, -1, PG.a], [0, -1, PG.w], [1, -1, PG.a], [0, 0, PG.w]].forEach(function (t) { var X = tx + t[0], Y = bb.t + t[1]; if (X < 0 || X > 31 || Y < 0) return; var qq = Y * 32 + X; if (t[1] === 0 && !C.s[qq]) return; lookPut(d, qq, t[2]); painted++; }); } }
    return painted; }
  function boLookPaint(d, C, stage, f, art) { var painted = 0, W = lookRows(C), bb = C.bb;
    /* EYE BLACK: per eye cluster, 2 rows directly below, 1 px wider each side; silver rim under it on dark skin */
    if (C.eyes.length) { var plan = boMarkPlan(C.k, C.eyes); plan.forEach(function (E) { var y0 = E.by + 1, sk = [], x, y, q; for (y = y0; y < y0 + 2; y++) for (x = E.lx - 1; x <= E.rx + 1; x++) { q = y * 32 + x; if (y < 29 && x >= 0 && x < 32 && C.s[q] && boSkin(C.k, q) && C.eyes.indexOf(q) < 0) sk.push(q); }
        if (!sk.length) return; var skin = lookSkinRgb(d, C, sk), dark = lookLum(skin) < 95;
        sk.forEach(function (q) { lookPut(d, q, BO_C.k); painted++; });
        if (dark) { y = y0 + 2; for (x = E.lx - 1; x <= E.rx + 1; x++) { q = y * 32 + x; if (y < 29 && x >= 0 && x < 32 && C.s[q] && boSkin(C.k, q) && C.eyes.indexOf(q) < 0) { lookPut(d, q, BO_C.s); painted++; } } } }); }
    if (stage < 2) return painted;
    var ny = lookNeckY(C), cl = C.A.core ? C.A.core[0] : bb.l, cr = C.A.core ? C.A.core[1] : bb.r, cx = Math.round((cl + cr) / 2);
    /* JERSEY: Bo's black Raiders jersey under the neck (silver collar trim), unless the pigeon body is there (Bo x Rarepigeon line: grey pigeon + #34 patch) */
    if (!art.rpLook) { var body = lookBodyBelow(C, ny), on = {}, yb = ny; body.forEach(function (q) { on[q] = 1; yb = Math.max(yb, q >> 5); }); var hgt = yb - ny + 1, pantsY = hgt >= 8 ? ny + Math.ceil(hgt * 0.6) : 99;
      body.forEach(function (q) { var y = q >> 5, x = q & 31, L = lookLum([d[q * 4], d[q * 4 + 1], d[q * 4 + 2]]), edge = [q - 1, q + 1, q - 32, q + 32].some(function (n) { return n < 0 || n >= 29 * 32 || Math.abs((n & 31) - x) > 1 || !C.s[n]; });
        lookPut(d, q, y >= pantsY ? (L > 110 ? BO_C.s : BO_C.p) : y === ny ? BO_C.s : L > 60 || edge ? BO_C.k : BO_C.d); painted++; }); }
    /* #34: white 3x5 digits on a black 9 x 7 patch (silver trim on the pigeon body) centred on the chest, when the chest has room */
    /* tries the full 9 x 7 patch first, then a tight 7 x 5 one (digits on black, no margin), then 7 x 4 with 3 x 4 digits for the short chests (Pepe, Bobo; Wojak, Chud, Lenny start it on the collar row), then 7 x 3 with 3 x 3 digits (Kevin); a few columns either side of centre */
    var reg = {}, regN = {}, best = null; lookBodyBelow(C, ny + 1).forEach(function (q) { reg[q] = 1; }); lookBodyBelow(C, ny).forEach(function (q) { regN[q] = 1; });
    [[9, 7, 5], [7, 5, 8], [7, 4, 8], [7, 4, 8, 1], [7, 3, 8]].some(function (P) { var PW = P[0], PH = P[1], R = P[3] ? regN : reg;
      for (var y0 = P[3] ? ny : ny + 1; y0 <= Math.min(bb.b - PH + 1, ny + P[2]); y0++) for (var o = 0; o <= 4; o++) for (var sg = -1; sg <= 1; sg += 2) { if (!o && sg > 0) continue; var x0 = cx - (PW >> 1) + o * sg, all = true;
        for (var yy = 0; yy < PH && all; yy++) for (var xx = 0; xx < PW; xx++) { var X = x0 + xx, q = (y0 + yy) * 32 + X; if (X < 0 || X > 31 || !R[q]) { all = false; break; } }
        if (all) { best = { x: x0, y: y0, w: PW, h: PH }; return true; } } return false; });
    if (best) { var m = best.w === 9 ? 1 : 0; for (var yy2 = 0; yy2 < best.h; yy2++) for (var xx2 = 0; xx2 < best.w; xx2++) { var q2 = (best.y + yy2) * 32 + best.x + xx2, edge = m && art.rpLook && (yy2 === 0 || yy2 === best.h - 1 || xx2 === 0 || xx2 === best.w - 1); lookPut(d, q2, edge ? BO_C.s : BO_C.k); painted++; }
      var FONT = best.h === 3 ? BO34T : best.h === 4 ? BO34S : BO34; ['3', '4'].forEach(function (dg, i) { FONT[dg].forEach(function (rw, yy3) { for (var xx3 = 0; xx3 < 3; xx3++) if (rw[xx3] === '#') lookPut(d, (best.y + m + yy3) * 32 + best.x + m + i * 4 + xx3, BO_C.w); }); }); }
    else if (art.rpLook) { /* no room for the patch: a black jersey stripe with a silver edge across the pigeon chest */ var sy = Math.min(bb.b - 1, ny + 2); [0, 1].forEach(function (r) { lookBodyBelow(C, sy + r).filter(function (q) { return (q >> 5) === sy + r; }).forEach(function (q) { lookPut(d, q, r ? BO_C.s : BO_C.k); painted++; }); }); }
    return painted; }
  function oneOfOneLookFrames(fr, art, stage) { if (!fr || !art || !(art.rpLook || art.boLook) || stage < 1 || !V._keyedRender) return fr; if (art.species === 'borp' && !art.hybrid) return fr; /* Bo Pigeon body (branch borp-twins, if it merges) already IS the pigeon in Bo's kit: never paint the looks on top */ var sh = art.hybrid ? art.hybrid.shape : art.species;
    return fr.map(function (img, f) { var C = lookCtx(sh, art, stage, f); if (!C) return img; var d = lookCopy(img), n = 0;
      if (art.rpLook) n += rpLookPaint(d, C, stage, f, art); if (art.boLook) n += boLookPaint(d, C, stage, f, art);
      if (V._lookLog) V._lookLog.push({ sh: sh, stage: stage, frame: f, n: n, neck: lookNeckY(C) }); return n ? Object.assign({}, img, { data: d }) : img; }); }
  if (V) V._oneOfOneLookFrames = oneOfOneLookFrames;
  /* RARE HYBRID TIER MARKS (branch lineage-tiers, owner Oct 31 2026 9:48 AM CT "build all"; PREVIEW). Drawn only for art.rareTier, which V2Rules sets
   * only from ACTIVATE_RARE_TIERS_BLOCK (null = nothing sets it = every pet draws exactly as before). ONE mark per pet (the rules pick it by priority).
   * Looks only. Every mark stays out of the DNA badge corner (x >= 26, y < 5) and uses the pet's own silhouette (two keyed renders: pixels equal on a
   * magenta and a green background = the pet). Not a fire aura, flame crown, gold frame, crown, halo or wings.
   *   chimera  : prismatic 1 px rim (dark outline pixels recoloured in a 5-hue cycle that moves per frame) + 4 px prism crest top left
   *   heirloom : two-tone pedigree rosette (royal blue | crimson, white centre, two tails) pinned bottom left
   *   seraph   : ascension beam: dithered pale-blue light column on background pixels only + three rising white motes
   *   gravekin : violet-grey grave mist over the feet and ground + one lilac will-o-wisp
   *   gemini   : split coral heart: twin A (art.rareSide 'A') the left half on its right edge, twin B the right half on its left edge
   *   dynast   : the Ancestor Channel (dynastFrames below) */
  var RT_HUES = [[255, 80, 80], [255, 200, 60], [80, 230, 120], [60, 200, 255], [170, 110, 255]];
  function rtHex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function rtSil(art, stage, itemIds, extraOv, cap, baseGo) { var mk = function (c) { var a = Object.assign({}, art, { background: 'solid', bgColor: c, pattern: 'none', rareTier: null }); delete a.bgV2; return framesWithB(a, stage, itemIds, extraOv, cap, baseGo); };
    var A, B; try { A = mk('#ff00fe'); B = mk('#00ff01'); } catch (e) { return null; } if (!A || !B) return null;
    return A.map(function (fa, f) { var fb = B[f] || fa, on = new Uint8Array(1024); for (var j = 0; j < 1024; j++) { var i = j * 4; on[j] = (fa.data[i] === fb.data[i] && fa.data[i + 1] === fb.data[i + 1] && fa.data[i + 2] === fb.data[i + 2]) ? 1 : 0; } return on; }); }
  function rareTierPaint(kind, side, d, on, f) { var badge = function (x, y) { return x >= 26 && y < 5; }, isOn = function (x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32 && !!on[y * 32 + x]; };
    var n = 0, put = function (x, y, c) { if (x < 0 || y < 0 || x > 31 || y > 31 || badge(x, y)) return; var j = (y * 32 + x) * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; n++; };
    var x0 = 32, y0 = 32, x1 = -1, y1 = -1, x, y; for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) if (isOn(x, y) && !badge(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return 0; var cx = Math.round((x0 + x1) / 2), ph = f || 0, src = new Uint8ClampedArray(d);
    if (kind === 'chimera') { for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { if (!isOn(x, y) || badge(x, y)) continue; var edge = !isOn(x + 1, y) || !isOn(x - 1, y) || !isOn(x, y + 1) || !isOn(x, y - 1), j = (y * 32 + x) * 4;
        if (edge && 0.3 * src[j] + 0.59 * src[j + 1] + 0.11 * src[j + 2] < 70) put(x, y, RT_HUES[(x + y + ph) % 5]); }
      [[1, 1, [255, 255, 255]], [0, 2, [255, 80, 200]], [1, 2, [80, 200, 255]], [2, 2, [255, 220, 60]]].forEach(function (q) { put(q[0], q[1], q[2]); }); }
    else if (kind === 'heirloom') { var BL = rtHex('#2f62e0'), BD = rtHex('#173a8f'), RD = rtHex('#d8344a'), RK = rtHex('#7c1426'), W = [255, 255, 255];
      ['..ddd..', '.dbbrd.', 'dbbbrrd', 'dbbWrrd', 'dbbbrrd', '.dbbrd.', '..ddd..', '..b.r..', '.b...r.'].forEach(function (row, yy) { for (var xx = 0; xx < row.length; xx++) { var ch = row.charAt(xx); if (ch === '.') continue;
        put(xx, 22 + yy, ch === 'd' ? (xx < 3 ? BD : xx > 3 ? RK : (yy < 3 ? BD : RK)) : ch === 'b' ? BL : ch === 'r' ? RD : W); } }); }
    else if (kind === 'seraph') { var P1 = rtHex('#eaf6ff'), P2 = rtHex('#a9d4ff'), P3 = rtHex('#6f9fd8'), M = [255, 255, 255];
      for (y = 0; y < 32; y++) for (x = cx - 7; x <= cx + 7; x++) { if (isOn(x, y)) continue; var dx = Math.abs(x - cx); if (dx <= 2 && (x + y) % 2 === 0) put(x, y, P1); else if (dx <= 4 && (x + y) % 2 === 0) put(x, y, P2); else if (dx > 4 && dx <= 7 && (x + y) % 4 === 0) put(x, y, P3); }
      [[cx - 9, (y0 + 4 + ph) % 32], [cx + 9, (y0 + 11 + ph) % 32], [cx - 8, (y0 + 18 + ph) % 32]].forEach(function (q) { if (!isOn(q[0], q[1])) put(q[0], q[1], M); }); }
    else if (kind === 'gravekin') { var M1 = rtHex('#8e80ad'), M2 = rtHex('#c4b8de'), Wp = rtHex('#e4d6ff'), Wc = [255, 255, 255], yb = Math.min(31, y1 + 1);
      for (y = yb - 3; y <= yb; y++) for (x = x0 - 3; x <= x1 + 3; x++) { var r = yb - y, m = (((x + 2 * y + ph) % 3) + 3) % 3; if (r === 0 && m !== 2) put(x, y, M2); else if (r === 1 && m === 0) put(x, y, M2); else if (r === 2 && m === 0 && x % 2 === 0) put(x, y, M1); else if (r === 3 && (((x + ph) % 6) + 6) % 6 === 0) put(x, y, M1); }
      var wx = Math.max(1, x0 - 2), wy = Math.max(6, y1 - 9); if (!isOn(wx, wy)) { put(wx, wy, Wc); put(wx, wy + 1, Wp); put(wx + 1, wy, Wp); put(wx + 1, wy + 1, Wc); put(wx - 1, wy + 1, M2); put(wx + 2, wy, M2); put(wx, wy - 1, M2); } }
    else if (kind === 'gemini') { var H = ['.XX.XX.', 'XHXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'], C1 = rtHex('#ff4f86'), HL = rtHex('#ffc6d8'), OL = rtHex('#6e1232'), cols = side === 'B' ? [3, 4, 5, 6] : [0, 1, 2, 3], ox = side === 'B' ? -3 : 28, cells = [];
      H.forEach(function (row, yy) { cols.forEach(function (xx) { if (row.charAt(xx) !== '.') cells.push([xx, yy, row.charAt(xx)]); }); });
      var has = function (a, b) { return cells.some(function (c) { return c[0] === a && c[1] === b; }); };
      cells.forEach(function (c) { var xx = c[0], yy = c[1], edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (q) { var nx = xx + q[0], ny = yy + q[1]; return !has(nx, ny) && !(cols.indexOf(nx) < 0 && nx >= 0 && nx <= 6 && H[ny] && H[ny].charAt(nx) !== '.'); });
        put(ox + xx, 19 + yy, c[2] === 'H' ? HL : edge ? OL : C1); }); }
    return n; }
  /* DYNAST: the ANCESTOR CHANNEL. An 8-frame loop: frames 0-3 channel ancestor A (art.dynast[0]), frames 4-7 ancestor B. Every power lands on THIS body's
   * anchors (V2Rules dynastAnchor: the real eyes; the head top and the silhouette from this frame):
   *   kekamozard : red laser eyes: the eyes glow, the beams leave the head at eye height (never painted over the face)
   *   kekamoto   : deal-with-it shades sized to the real eyes, glint at the end
   *   rarepigeon : a pigeon flies in (clear of the body) and lands on top of the head, coos a heart
   *   bo         : a football spirals past, its whole path clear of the body
   * Key renders (marker backgrounds) get the 8 frames with no effect, so lookFx / looks stay frame-aligned. */
  var DYN_C = { R: rtHex('#ff2a3a'), Pk: rtHex('#ffb3b8'), W: [255, 255, 255], Y: rtHex('#fff27a'), K: rtHex('#101014'), Kh: rtHex('#3a3a46'), PP: rtHex('#9e98c4'), PL: rtHex('#d4cdf2'), Pk2: rtHex('#101014'), Po: rtHex('#f08a3c'), H: rtHex('#ff5c8a'), Fb: rtHex('#7a4a28'), Fw: [255, 255, 255], Fl: rtHex('#dfe3ee') };
  var DYN_PIG = [['..PPP..', '.PPkPo.', '.PPPPoo', '.PPPP..', 'PPLLPP.', 'PPLLLPP', '.PPPPP.', '..o.o..'], ['.PPP.', 'PPkPo', 'PPPP.', 'PLLP.', '.o.o.'], ['.PP.', 'PkPo', 'PLP.', '.oo.']];
  var DYN_PIGFLY = [['L.....L', 'LL...LL', '.LPPPL.', '.PPkPo.', '.PPPPoo', '..PPP..'], ['L...L', 'LPPPL', 'PPkPo', '.PPP.'], ['L..L', 'PkPo', '.PP.']];
  var DYN_BALL = [['..bbb..', '.bwwwbb', 'bbbbbbb', '.bbbbb.'], ['..bb..', '.bbbb.', 'bbwbbb', '.bbbb.', '..bb..'], ['.bb.', 'bwwb', '.bb.']];
  var DYN_HEART = ['P.P', 'PPP', '.P.'];
  function dynSprite(rows) { var L = []; rows.forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r.charAt(x) !== '.') L.push([x, y, r.charAt(x)]); }); return { w: rows[0].length, h: rows.length, px: L }; }
  function dynastPaint(anc, k, d, on, A, log) { var badge = function (x, y) { return x >= 26 && y < 5; }, inF = function (x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32; }, isOn = function (x, y) { return inF(x, y) && !!on[y * 32 + x]; };
    var put = function (x, y, c, role) { if (!inF(x, y) || badge(x, y)) return false; var j = (y * 32 + x) * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; if (log) log.px.push([x, y, role]); return true; };
    var putOff = function (x, y, c, role) { return isOn(x, y) ? false : put(x, y, c, role); }; /* never over the pet */
    var x, y, i, G = 31 - 2; /* ground row 29 and below is the shadow */
    var colTop = function (xx) { for (var yy = 0; yy < 29; yy++) if (isOn(xx, yy) && !badge(xx, yy)) return yy; return 99; };
    var eyes = A.eyes || []; if (!eyes.length) return 0;
    var eL = eyes[0], eR = eyes[eyes.length - 1], eT = Math.min.apply(null, eyes.map(function (e) { return e.t; })), eB = Math.max.apply(null, eyes.map(function (e) { return e.b; }));
    var hx0 = eL.l, hx1 = eR.r, hcx = Math.round((hx0 + hx1) / 2);
    /* clear spot for a free-flying sprite: nearest to (tx, ty), sprite + 1 px margin clear of the pet, the badge, inside the frame, above the ground */
    var clearAt = function (S, x0, y0) { for (var q = 0; q < S.px.length; q++) { var px = x0 + S.px[q][0], py = y0 + S.px[q][1]; if (!inF(px, py) || py >= 28 || badge(px, py)) return false; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (isOn(px + dx, py + dy)) return false; } return true; };
    var findClear = function (S, tx, ty, maxD) { var best = null; for (var yy = 0; yy <= 28 - S.h; yy++) for (var xx = 0; xx <= 32 - S.w; xx++) { var dd = Math.abs(xx - tx) + Math.abs(yy - ty) * 1.5; if (maxD != null && dd > maxD) continue; if ((!best || dd < best.d) && clearAt(S, xx, yy)) best = { x: xx, y: yy, d: dd }; } return best; };
    var stamp = function (S, x0, y0, pal, role, off) { S.px.forEach(function (p) { (off ? putOff : put)(x0 + p[0], y0 + p[1], pal[p[2]], role); }); };
    if (anc === 'kekamozard') { var C = DYN_C;
      eyes.forEach(function (e, ei) { var y0 = e.cy, dirs = eyes.length === 2 ? [ei === 0 ? -1 : 1] : A.face ? [A.face] : [-1, 1];
        e.px.forEach(function (q) { var qx = q & 31, qy = q >> 5; if (Math.abs(qy - y0) <= 1) put(qx, qy, k === 0 ? C.R : (qy === y0 ? C.W : C.R), 'glow'); });
        if (k === 0) return; dirs.forEach(function (dir) { var xs = dir < 0 ? e.l - 1 : e.r + 1, len = k === 1 ? 6 : 40, run = 0;
          for (x = xs; x >= 0 && x <= 31; x += dir) { if (isOn(x, y0)) { if (run) break; continue; } /* through the face to its edge, then out: a beam stops at the next body part it would hit */
            run++; if (run > len) break; if (k === 3 && run % 2 === 0) { putOff(x, y0, C.R, 'beam'); continue; }
            putOff(x, y0, k === 2 && run % 2 ? C.W : C.Pk, 'beam'); if (k !== 3) { putOff(x, y0 - 1, C.R, 'beam'); putOff(x, y0 + 1, C.R, 'beam'); } }
          if (k === 2) { var ex = dir < 0 ? 0 : 31; putOff(ex, y0 - 3, C.Y, 'spark'); putOff(ex - dir, y0 + 3, C.Y, 'spark'); } }); }); }
    else if (anc === 'kekamoto') { var C2 = DYN_C, hh = Math.max(2, Math.min(4, eB - eT + 1)), yt = eT + Math.max(0, Math.floor((eB - eT + 1 - hh) / 2)), sx0 = eL.l - 1, sx1 = eR.r + 1, gap0 = eyes.length === 2 ? eL.r + 1 : 99, gap1 = eyes.length === 2 ? eR.l - 1 : -1;
      if (eyes.length === 1 && A.face) { if (A.face > 0) sx0 = Math.max(0, eL.l - 3); else sx1 = Math.min(31, eR.r + 3); } /* profile: one lens + the arm back over the cheek */
      var rows = []; for (y = 0; y < hh; y++) { var r = ''; for (x = sx0; x <= sx1; x++) { var bridge = x >= gap0 && x <= gap1, arm = eyes.length === 1 && (x < eL.l - 1 || x > eR.r + 1); r += (bridge || arm) ? (y === 0 ? 'K' : '.') : 'K'; } rows.push(r); }
      var SH = dynSprite(rows), yy0 = yt;
      if (k === 0) { var up = findClear(SH, sx0, Math.max(0, yt - hh - 6), 12); if (up && up.y < yt - hh) yy0 = up.y; } /* k0: the shades hover above the head when there is room, else they are already on */
      stamp(SH, sx0, yy0, { K: C2.K }, yy0 === yt ? 'shades' : 'shades-air', yy0 !== yt);
      if (yy0 === yt) { put(sx0 + 1, yt, C2.Kh, 'shades'); if (k >= 2 && hh > 1) put(sx0 + 1, yt + 1, C2.Kh, 'shades');
        if (k === 3) { var gx = sx1 - 1; put(gx, yt, C2.W, 'shades'); putOff(gx + 1, yt - 1, C2.W, 'glint'); putOff(gx + 2, yt - 2, C2.Y, 'glint'); putOff(gx - 1, yt - 1, C2.W, 'glint'); } } }
    else if (anc === 'rarepigeon') { var C3 = DYN_C, pal = { P: C3.PP, L: C3.PL, k: C3.Pk2, o: C3.Po }, pick = null;
      /* perch: biggest pigeon whose feet rest on the head top (the silhouette under its columns) without touching the eyes */
      /* perch: biggest pigeon that rests on the head (lowest drop that touches the pet), feet on it if possible, near the head centre, clear of the badge */
      var restAt = function (S, bx) { var by = 99, q; for (q = 0; q < S.px.length; q++) by = Math.min(by, colTop(bx + S.px[q][0]) - 1 - S.px[q][1]); if (by < 0 || by > 28) return null;
          if (S.px.some(function (p) { return badge(bx + p[0], by + p[1]); })) return null; var feet = S.px.filter(function (p) { return p[2] === 'o' && p[1] === S.h - 1 && isOn(bx + p[0], by + p[1] + 1); }).length;
          return { y: by, feet: feet, touch: S.px.some(function (p) { return isOn(bx + p[0], by + p[1] + 1); }) }; };
      for (i = 0; i < DYN_PIG.length && !pick; i++) { var S = dynSprite(DYN_PIG[i]), best = null;
        for (var dx = -6; dx <= 6; dx++) { var bx = hcx - (S.w >> 1) + dx; if (bx < 0 || bx + S.w > 32) continue; var cx = bx + (S.w - 1) / 2; if (cx < hx0 - 2 || cx > hx1 + 2) continue;
          var r0 = restAt(S, bx); if (!r0 || !r0.touch || r0.y + S.h > eT - 1) continue; var sc = (r0.feet >= 2 ? 0 : r0.feet ? 1 : 3) + Math.abs(dx) * 0.4; if (!best || sc < best.sc) best = { sc: sc, x: bx, y: r0.y }; }
        if (best) pick = { S: S, x: best.x, y: best.y, i: i, sit: 0 }; }
      if (!pick) { var S2 = dynSprite(DYN_PIG[2]), bx2 = Math.max(0, Math.min(28, hcx - 2)), by2 = 0; pick = { S: S2, x: bx2, y: by2, i: 2, sit: 1 }; } /* no room above (Homer s4): it sits in the hair, still above the eyes */
      var land = pick, FL = dynSprite(DYN_PIGFLY[pick.i]);
      if (k >= 2) { stamp(land.S, land.x, land.y, pal, land.sit ? 'pigeon-sit' : 'pigeon'); if (log) log.perch = { x: land.x, y: land.y, w: land.S.w, h: land.S.h, sit: land.sit };
        if (k === 3) { var HS = dynSprite(DYN_HEART), hp = findClear(HS, land.x - 4, land.y - 2, 10) || findClear(HS, land.x + land.S.w + 1, land.y - 2, 12); if (hp) stamp(HS, hp.x, hp.y, { P: C3.H }, 'heart'); } }
      else { var tgt = k === 0 ? [24, 6] : [Math.round((24 + land.x) / 2), Math.max(0, Math.round((6 + land.y) / 2) - 2)], fp = findClear(FL, tgt[0], tgt[1]); if (!fp && pick.i < 2) { FL = dynSprite(DYN_PIGFLY[2]); fp = findClear(FL, tgt[0], tgt[1]); } if (fp) stamp(FL, fp.x, fp.y, pal, 'pigeon-air'); } }
    else if (anc === 'bo') { var C4 = DYN_C, tx = [1, 8, 17, 24][k], top = 99; for (x = 0; x < 32; x++) top = Math.min(top, colTop(x));
      var tries = [DYN_BALL[k % 2], DYN_BALL[2]], bp = null, BS = null; for (i = 0; i < tries.length * 2 && !bp; i++) { BS = dynSprite(tries[i % 2]); var ty = Math.max(0, Math.min(28 - BS.h, top - BS.h - 2 + [3, 0, 0, 3][k])); bp = findClear(BS, tx, ty, i < 2 ? 14 : null); } /* a spiral over the head, left to right; the second pass takes the nearest clear spot anywhere */
      if (bp) { stamp(BS, bp.x, bp.y, { b: C4.Fb, w: C4.Fw }, 'ball'); var ly = bp.y + (BS.h >> 1); for (i = 1; i <= 5; i += 2) putOff(bp.x - i - 1, ly + (i % 4 === 1 ? 0 : 1), C4.Fl, 'speed');
        if (k === 3) [[bp.x - 1, bp.y - 2], [bp.x + BS.w, bp.y - 2], [bp.x + BS.w + 1, bp.y + BS.h]].forEach(function (q) { putOff(q[0], q[1], C4.Y, 'spark'); }); if (log) log.ball = { x: bp.x, y: bp.y, w: BS.w, h: BS.h }; } }
    return log ? log.px.length : 1; }
  function dynastFrames(fr, art, stage, itemIds, extraOv, cap, baseGo) { if (!fr || !fr.length) return fr; var two = [0, 1, 2, 3, 4, 5, 6, 7].map(function (t) { return fr[t % fr.length]; });
    var D = art.dynast; if (!D || D.length !== 2 || stage < 1 || !V || !V._dynastAnchor) return fr;
    if (art.background === 'solid' && (art.bgColor === '#ff00fe' || art.bgColor === '#00ff01')) return two; /* key render: same 8-frame clock, no effect */
    var S = rtSil(art, stage, itemIds, extraOv, cap, baseGo); if (!S) return two;
    var silTop = function (on) { for (var j = 0; j < 1024; j++) if (on[j] && !((j & 31) >= 26 && (j >> 5) < 5)) return j >> 5; return 0; };
    var anc = function (f) { var A = V._dynastAnchor(art, { stage: stage, frame: f }); if (A && A.eyes && A.eyes.length) return A;
      for (var g = 0; g < fr.length; g++) { if (g === f) continue; var B = V._dynastAnchor(art, { stage: stage, frame: g }); if (!B || !B.eyes || !B.eyes.length) continue; /* blink frame: the open eyes of another frame, moved with the bob */
        var dy = silTop(S[f] || S[0]) - silTop(S[g] || S[0]), on = S[f] || S[0], mv = function (q) { return q + dy * 32; };
        var eyes = B.eyes.map(function (e) { return { l: e.l, r: e.r, t: e.t + dy, b: e.b + dy, cx: e.cx, cy: e.cy + dy, px: e.px.map(mv).filter(function (q) { return q >= 0 && q < 1024 && on[q]; }) }; });
        return Object.assign({}, B, { frame: f, eyes: eyes, mouthTop: B.mouthTop == null ? null : B.mouthTop + dy, src: B.src + '+blink' }); } return A; };
    return two.map(function (img, t) { var f = t % fr.length, on = S[f] || S[0], A; try { A = anc(f); } catch (e) { return img; }
      if (A && A.eyes) A = Object.assign({}, A, { eyes: A.eyes.map(function (e) { var k = e.px.filter(function (q) { return on[q]; }); return k.length ? Object.assign({}, e, { px: k }) : e; }) }); /* eye pixels on this frame's real silhouette only */
      var d = new Uint8ClampedArray(img.data), log = V._dynLog ? { t: t, f: f, anc: D[t < 4 ? 0 : 1], k: t % 4, stage: stage, px: [], A: A, on: on } : null;
      dynastPaint(D[t < 4 ? 0 : 1], t % 4, d, on, A, log); if (log) V._dynLog.push(log); return Object.assign({}, img, { data: d }); }); }
  function rareTierFrames(fr, art, stage, itemIds, extraOv, cap, baseGo) { if (art && art.rareTier === 'dynast') return dynastFrames(fr, art, stage, itemIds, extraOv, cap, baseGo); if (!fr || !art || !art.rareTier || stage < 1) return fr; var S = rtSil(art, stage, itemIds, extraOv, cap, baseGo); if (!S) return fr;
    return fr.map(function (img, f) { var on = S[f] || S[0], d = new Uint8ClampedArray(img.data); var n = rareTierPaint(art.rareTier, art.rareSide, d, on, f); if (V && V._rareLog) V._rareLog.push({ t: art.rareTier, stage: stage, frame: f, n: n }); return n ? Object.assign({}, img, { data: d }) : img; }); }
  if (V) { V._rareTierPaint = rareTierPaint; V._rareTierFrames = rareTierFrames; V._dynastPaint = dynastPaint; V._dynastFrames = dynastFrames; }
  function clownWanted(ids, ov) { var a = (ids || []).concat(ov || []), i; for (i = 0; i < a.length; i++) if (a[i] === 'v2-honk') return true; return false; }
  /* no-feet-shoes (Jake Nov 28 2026: "pets dont have feet shouldnt have shoes", display only): most pets are drawn as a bust (one solid bottom edge), so
   * shoes were stamped onto the bottom corners of the body. A pet's footwear is drawn only when its own drawn body has feet: two or more separate runs
   * of body on its lowest row, none wider than 60% of the row (Lenny, Sarutobi, Dodo, Snibby, hybrids with their legs...; not Doge's tail tip). Read from the pixels, so a new species or hybrid needs no list.
   * Ground pieces (skateboard, lily pad, sats, coin) still show: anything can stand on them. The piece stays worn (fights count it); only the drawing skips it. */
  var GROUND_FEET = { 'ft-skateboard': 1, 'gp-lily-pad': 1 }, feetMemo = new Map();
  function isShoe(id) { var it = V && V.GEAR_BY_ID && V.GEAR_BY_ID[id], d = BonusGear.DEFS[id]; return !!(it && it.slot === 'feet' && d && d.at === 'feetBoth' && !GROUND_FEET[id]); }
  function hasFeet(art, stage) { var k = (art.species || '') + '|' + (stage | 0) + '|' + (art.hybrid ? JSON.stringify(art.hybrid.parts || art.hybrid) : '') + '|' + (art.cross ? JSON.stringify(art.cross) : ''), v = feetMemo.get(k);
    if (v != null) return v; v = true;
    try { var D = framesWithB(Object.assign({}, art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }), stage, [], null, null, null)[0].data, on = function (x, y) { var i = (y * 32 + x) * 4; return !(D[i] === 255 && D[i + 1] === 0 && D[i + 2] === 254); }, y, x, my = -1;
      for (y = 0; y < 29; y++) for (x = 0; x < 32; x++) if (on(x, y)) my = y;
      if (my >= 0) { var runs = [], prev = false; for (x = 0; x < 32; x++) { var o = on(x, my); if (o && !prev) runs.push([x, x]); else if (o) runs[runs.length - 1][1] = x; prev = o; }
        var span = runs.length ? runs[runs.length - 1][1] - runs[0][0] + 1 : 0, widest = runs.reduce(function (m, r) { return Math.max(m, r[1] - r[0] + 1); }, 0); v = runs.length >= 2 && widest <= 0.6 * span; /* a tail tip beside a solid bottom (Doge) is not a pair of feet */ } } catch (e) { v = true; }
    if (feetMemo.size > 400) feetMemo.clear(); feetMemo.set(k, v); return v; }
  /* rides (Jake Nov 28 2026, gear plan "Footwear becomes Ride", display only): ground pieces (skateboard, lily pad, coin) used to go through
   * BonusGear feetBoth, which stamps the map once per foot, so a skateboard came out as two half boards. A ride is now drawn ONCE, under the whole
   * body: as wide as the body's lowest rows plus 2 px each side (12-30 px), its deck on the row just under the body, so any body (bust or legs)
   * stands on it. The map is built for that width (ends kept, middle repeated). Same palette and ink outline as BonusGear; the body is never painted
   * over. FUNTRUMP and Groyper draw their own board / pad in their sprites (RIDE_OWN). Nothing in the rules changes: the piece, its slot and its power are the same. */
  var RIDES = { 'ft-skateboard': 1, 'gp-lily-pad': 1, 'xcp-coin': 1 }, RIDE_OWN = { funtrump: 1, groyper: 1 };
  function rideMap(id, W) { var r = function (c, n) { return new Array(Math.max(0, n) + 1).join(c); }, k, deck = '';
    if (id === 'ft-skateboard') { for (k = 0; k < W - 2; k++) deck += (k % 4 === 2 ? 'y' : 'i'); return { deck: 1, map: ['i' + r('.', W - 2) + 'i', 'i' + deck + 'i', '.' + 'dd' + r('.', W - 6) + 'dd' + '.'] }; }
    if (id === 'gp-lily-pad') { var top = '.' + r('m', W - 2) + '.', n = Math.max(2, Math.floor(W / 3)); top = top.slice(0, n) + '..' + top.slice(n + 2); top = top.slice(0, W - 4) + 'pi' + top.slice(W - 2);
      for (k = 0; k < W - 2; k++) deck += (k % 5 === 3 ? 'm' : 'M'); return { deck: 1, map: [top, 'm' + deck + 'm', '..' + r('m', W - 4) + '..'] }; }
    for (k = 0; k < W - 2; k++) deck += (k % 3 === 1 ? 'G' : 'g'); return { deck: 0, map: ['.' + r('g', W - 2) + '.', 'G' + deck + 'G', '.' + r('G', W - 2) + '.'] }; }
  function drawRide(img, a, id) { if (!a || !a.isSil || a.maxY < 0) return false; var x, y, lo = 99, hi = -1, C = BonusGear.COLORS, INK = [26, 16, 32];
    for (y = Math.max(0, a.maxY - 2); y <= a.maxY; y++) for (x = 0; x < 32; x++) if (a.isSil(x, y)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    if (hi < 0) return false; var W = Math.max(12, Math.min(30, hi - lo + 1 + 4)), x0 = Math.round((lo + hi + 1) / 2 - W / 2); x0 = Math.max(1, Math.min(31 - W, x0));
    var R0 = rideMap(id, W), m = R0.map, y0 = Math.min(a.maxY + 1 - R0.deck, 31 - m.length) /* last row at 30: its ink stays on the canvas; a tall body overlaps the deck and stays in front */, L = {}, hexOf = function (h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    m.forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (row[i] !== '.' && C[row[i]]) L[(y0 + j) * 32 + x0 + i] = row[i]; });
    var has = function (x2, y2) { return x2 >= 0 && y2 >= 0 && x2 < 32 && y2 < 32 && !!L[y2 * 32 + x2]; };
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { if (a.isSil(x, y)) continue; var k2 = L[y * 32 + x];
      if (k2) paintHex(img, x, y, hexOf(C[k2])); else if (has(x + 1, y) || has(x - 1, y) || has(x, y + 1) || has(x, y - 1)) paintHex(img, x, y, INK); }
    return true; }
  function shoesOff(art, stage, ids) { if (!art || !stage || !ids || !ids.length || !ids.some(isShoe)) return ids; return hasFeet(art, stage) ? ids : ids.filter(function (id) { return !isShoe(id); }); }
  /* picture worker (Dec 3 2026, cheap-phone audit): a hybrid's picture costs 0.3-1.9 s on a fast computer (about 4x that on a cheap phone), almost all
   * of it in the rules' hybridRender and pet-core's render, and it ran on the page's main thread, so one hybrid card froze the page (Motel 1.7 s).
   * A Mythic wearing gear is drawn 3-4 times (backdrops for the outline / god look), ~1 s on a cheap phone: gear goes to the worker too.
   *  - picMemo keeps every finished hybrid / geared picture: the same arguments give the same pixels, so the keyed copies that petFrames, hunger, the Mythic
   *    signature, ice and god looks ask for are drawn once. Every caller gets its own copy of the pixels.
   *  - A card painted through lazy() never waits: a missing hybrid / geared picture gets a blank stand-in, the card is not painted, and js/v2-pic-worker.js
   *    draws the picture in the background with the same script files (same URLs, so no new download); the card paints when it comes back.
   *  - Anything outside lazy() (share images, a pet's own page, previews) draws at once, as before. No Worker, a worker that fails to load or a
   *    picture the worker can't draw: drawn on the page as before.
   * tools/pic-worker-test.js: the worker's pictures are pixel-identical to the page's, and a card paints the same pixels either way. */
  var picMemo = new Map(), PIC_MAX = 500, fwDepth = 0, picPass = null, picW = null, picDead = false, picList = null, picN = -1, picWaiters = new Map(), picSent = new Map(), picSync = {}, picIdleT = 0, picReadyT = 0;
  try { if (/[?&]pic=0(?:&|$)/.test(location.search || '')) picDead = true; } catch (e) {} /* ?pic=0: no worker, draw on the page as before (comparisons) */
  function picHeavy(art, ids) { return !!(art && (art.hybrid || (ids && ids.length))); } /* a hybrid (0.3-1.9 s) or a pet wearing gear (20-30 ms a drawing on a fast computer, a Mythic needs 3-4 of them: ~1 s on a cheap phone); a bare pet stays on the page (2-7 ms) */
  function picKey(a) { try { return JSON.stringify(a, function (k, v) { return v === undefined ? '~u' : v; }); } catch (e) { return null; } }
  function picCopy(fr) { return fr.map(function (f) { if (!f || typeof f !== 'object' || !f.data) return f; var o = Object.assign({}, f); o.data = f.data.slice ? f.data.slice() : f.data; return o; }); }
  function picPut(k, fr) { if (picMemo.size >= PIC_MAX) picMemo.delete(picMemo.keys().next().value); picMemo.set(k, fr); }
  function picBlank() { var o = [], i; for (i = 0; i < 4; i++) o.push({ data: new Uint8ClampedArray(4096), width: 32, height: 32 }); return o; }
  function framesWith(art, stage, itemIds, extraOv, cap, baseGo) {
    var fr; if (fwDepth || !picHeavy(art, itemIds)) { fwDepth++; try { return framesWithMain(art, stage, itemIds, extraOv, cap, baseGo); } finally { fwDepth--; } }
    var args = [art, stage, itemIds, extraOv, cap, baseGo], k = picKey(args), m = k && picMemo.get(k); if (m) return picCopy(m);
    if (k && picPass && !picSync[k] && picOn()) { picPass.need[k] = args; picPass.waited = true; return picBlank(); }
    fwDepth++; try { fr = framesWithMain(art, stage, itemIds, extraOv, cap, baseGo); } finally { fwDepth--; }
    if (k && okFrames(fr)) { picPut(k, fr); return picCopy(fr); } return fr; }
  /* the script files the worker loads: the page's own copies (same ?v= tokens), in page order */
  var PIC_SRC = /\/js\/(?:species-registry|pet-core|bonus-gear|v2-gear|v2-fit|v2-rules|v2-clown-hair|v2-render|[a-z0-9-]+-sprites?)\.js(?:[?#]|$)/;
  function picScripts() { var ss = document.scripts || document.getElementsByTagName('script'), out = [], i; for (i = 0; i < ss.length; i++) if (ss[i].src && PIC_SRC.test(ss[i].src)) out.push(ss[i].src);
    var has = function (re) { return out.some(function (u) { return re.test(u); }); };
    return has(/\/js\/pet-core\.js/) && has(/\/js\/v2-rules\.js/) && has(/\/js\/v2-render\.js/) ? out : null; }
  function picOn() { if (picDead || typeof Worker === 'undefined' || typeof document === 'undefined' || !document.scripts) return false;
    if (document.scripts.length !== picN) { picN = document.scripts.length; var L = picScripts(); if (!L) return false; if (picW && picList && L.join() !== picList.join()) picStop(); picList = L; } /* a sprite file added later: start over with it */
    if (!picList) return false; if (picW) return true;
    try { var me = picList.filter(function (u) { return /\/js\/v2-render\.js/.test(u); })[0]; picW = new Worker(me.replace(/v2-render\.js(\?[^#]*)?/, 'v2-pic-worker.js?v=0000000000')); } catch (e) { picKill('no worker: ' + (e && e.message)); return false; }
    picW.onmessage = picGot; picW.onerror = function (e) { picKill('worker error: ' + ((e && e.message) || '')); };
    picW.postMessage({ init: picList }); picReadyT = setTimeout(function () { picKill('worker did not start'); }, 30000);
    picSent.forEach(function (a, k) { picW.postMessage({ k: k, a: a }); }); return true; }
  function picGot(e) { var m = e.data || {}; picIdle(); if ('ready' in m) { clearTimeout(picReadyT); if (!m.ready) picKill('worker load: ' + m.err); return; } if (!m.k) return;
    picSent.delete(m.k); if (m.err || !(/^@eyes/.test(m.k) ? Array.isArray(m.fr) : okFrames(m.fr))) { picSync[m.k] = 1; if (window.console) console.warn('picture worker: drawing on the page', m.err || 'bad frames'); } else picPut(m.k, m.fr); picWake(m.k); }
  function picStop() { if (picW) try { picW.terminate(); } catch (e) {} picW = null; clearTimeout(picReadyT); clearTimeout(picIdleT); }
  function picKill(why) { if (picDead) return; picDead = true; picStop(); if (window.console) console.warn('picture worker off (' + why + '): pictures are drawn on the page'); picSent.clear(); picWaiters.forEach(function (_, k) { picWake(k); }); }
  function picIdle() { clearTimeout(picIdleT); picIdleT = setTimeout(function () { if (!picSent.size) picStop(); else picIdle(); }, 60000); } /* a worker with nothing to do for a minute is closed (memory); the next hybrid starts it again */
  function picAsk(need, c, run) { var now = [];
    Object.keys(need).forEach(function (k) { var L = picWaiters.get(k); if (!L) picWaiters.set(k, L = []); L.push({ c: c, run: run }); if (picMemo.has(k) || picSync[k] || picDead) { now.push(k); return; }
      if (!picSent.has(k)) { picSent.set(k, need[k]); try { if (picW || picOn()) picW.postMessage({ k: k, a: need[k] }); } catch (e) { picSent.delete(k); picSync[k] = 1; now.push(k); } } });
    picIdle(); now.forEach(picWake); }
  /* petFramesSoon(p, w, extra): for a scene that draws pets itself, frame by frame (the Motel): the pet's frames if they can be had without drawing a
   * hybrid on the page, else null and the worker draws it; ask again on a later frame. */
  function petFramesSoon(p, w, extra) { if (picPass) return window.V2Render.petFrames(p, w, extra); var P = picPass = { need: {}, waited: false, keys: [] }, fr;
    try { fr = window.V2Render.petFrames(p, w, extra); } finally { picPass = null; }
    if (!P.waited) return fr; P.keys.forEach(function (k) { frCache.delete(k); }); picAsk(P.need, null, null); return null; }
  /* petFramesThen(p, w, extra, cb) (Dec 26 2026, breed.html froze 3 s+ on the breed-request pop-up: two hybrids drawn at once on the page): for a
   * pop-up or an animation that needs a pet's frames now. cb(frames) runs at once when they are ready, else as soon as the worker has drawn them
   * (then from the shared paint queue, one pet at a time). */
  function petFramesThen(p, w, extra, cb) { var tok = { isConnected: true }; if (!lazyObs) { cb(window.V2Render.petFrames(p, w, extra)); return; }
    var run = tok._picRun = function () { var P = picPass = { need: {}, waited: false, keys: [] }, fr; try { fr = window.V2Render.petFrames(p, w, extra); } finally { picPass = null; }
      if (P.waited) { P.keys.forEach(function (k) { frCache.delete(k); }); picAsk(P.need, tok, run); return; } cb(fr); };
    run(); }
  /* eyesSoon(art, stage, n): where the eyes are on each of the pet's n frames (V2Rules._dynastAnchor, for the God look). On a hybrid that is one more
   * full hybrid drawing per frame, so inside lazy() / petFramesSoon it goes to the picture worker too: null = asked, wait for it. */
  function eyesNow(art, stage, n) { var o = [], f; for (f = 0; f < n; f++) { var r = null; try { r = V._dynastAnchor(art, { stage: stage, frame: f }); } catch (e) { } o.push(r && r.eyes ? r.eyes.map(function (e) { return (e.px || []).slice(); }) : []); } return o; }
  function eyesSoon(art, stage, n) { if (!art || !V || !V._dynastAnchor) return []; var a = ['@eyes', art, stage, n], k = '@eyes' + picKey(a), m = picMemo.get(k); if (m) return m;
    if (picPass && picHeavy(art) && !picSync[k] && picOn()) { picPass.need[k] = a; picPass.waited = true; return null; }
    m = eyesNow(art, stage, n); picPut(k, m); return m; }
  function picWake(k) { var L = picWaiters.get(k); if (!L) return; picWaiters.delete(k);
    L.forEach(function (x) { if (!x.c || x.c._picRun !== x.run || lazyQ.has(x.c)) return; /* no card: petFramesSoon asked (the caller asks again) */ lazyQ.set(x.c, x.run); lazyRun.push(x.c); }); if (lazyRun.length && !lazyT) lazyT = setTimeout(lazyDrain, 0); }
  function framesWithMain(art, stage, itemIds, extraOv, cap, baseGo) { itemIds = shoesOff(art, stage, itemIds); var fr = framesWithB(art, stage, itemIds, extraOv, cap, baseGo); if (!(art && art.cross && art.cross.body && window.ContestSprite && ContestSprite.CROSS)) { /* 1 OF 1 CROSS body already carries its look */ if (art && art.boMark && !art.boLook) fr = boMarkFrames(fr, art, stage); if (art && art.rpMark && !art.rpLook) fr = rpMarkFrames(fr, art, stage); if (art && (art.rpLook || art.boLook)) fr = oneOfOneLookFrames(fr, art, stage); if (art && art.rareTier) fr = rareTierFrames(fr, art, stage, itemIds, extraOv, cap, baseGo); if (art && !stage && art.rareHatch) fr = rareEggFrames(fr, art, itemIds, extraOv, cap, baseGo); }
    if (window.V2ClownHair && stage && clownWanted(itemIds, extraOv)) fr = window.V2ClownHair.apply(fr, art, stage | 0);
    if (art && art.hybrid && stage && !hatBusy) fr = keptTopHat(fr, art, stage, itemIds, extraOv, cap, baseGo);
    if (art && art.hybrid && stage && Array.isArray(art.hybrid.parts) && art.hybrid.parts.some(function (q) { return q.sp === 'dodo' && q.part === 'beak'; })) fr = dodoBeak(fr, art, stage);
    if (art && art.hybrid && art.hybrid.shape === 'kek' && stage && Array.isArray(art.hybrid.parts) && art.hybrid.parts.some(function (q) { return q.sp === 'nakamoto' && q.part === 'glasses'; })) fr = kekGlassArms(fr, art, stage);
    if (art && art.hybrid && art.hybrid.shape === 'kek' && stage && Array.isArray(art.hybrid.parts) && art.hybrid.parts.some(function (q) { return q.sp === 'orangedragon' && q.part === 'wings'; })) fr = kekDragonWings(fr, art, stage); if (art && art.hybrid && stage && Array.isArray(art.hybrid.parts) && art.hybrid.shape !== 'kek' /* Lord Kek has his own wings (kekDragonWings) */ && art.hybrid.parts.some(function (q) { return isArmsPart(q) && (PROFILE_FACE[art.hybrid.shape] || isDrawnTail(q)); })) fr = profileArms(fr, art, stage); return fr; }
  /* sprite-qa 2026-12-02 (Jake: "This pet is wrong ... its sprite is terrible", Suyopip #280660, a Mythic Snibby x Dodo): an ARMS part (Snibby's claws)
   * replaces the body's side bumps, and on a body drawn in profile those bumps are not arms: on a Dodo they are its tail and its breast. The rules erased
   * both and pasted claws on each side, so every Dodo with Snibby claws became a thin pole (14-31% of the body gone at every stage; 10 living pets).
   * The same body lost its tail to the Orange Dragon wings (a TAIL part drawn from a small picture) and the wing itself landed nowhere (Dopeegon #218476).
   * Display only, read from the pixels: when such a part cuts 12%+ of a profile body, every pixel the part changed comes back as the body draws it without
   * the part; then an arms part holds one claw (the donor's own claw pixels + their ink) at the front of the chest, the side the pet faces, and a tail part
   * that drew nothing visible is drawn from its picture on the pet's back, pointing backwards. A tail part that really replaced the tail (Sarutobi's) is left
   * alone. Gear drawn over the body stays on top. */
  var PROFILE_FACE = { dodo: 1, doge: -1 }, armsMemo = {}, ARMS_CUT = 0.12;
  function isArmsPart(q) { var d = V.partDef && V.partDef(q.sp, q.part); return !!(d && (d.kind === 'arms' || (d.kind === 'tail' && q.part === 'wings'))); }
  function isDrawnTail(q) { var d = V.partDef && V.partDef(q.sp, q.part); return !!(d && d.kind === 'tail' && q.part === 'wings' && d.draw && d.draw.big); } /* wings filed as a tail part (Orange Dragon); real tails (Dodo, Sarutobi) are drawn by the rules */
  function profileArms(fr, art, stage) {
    try { if (!fr || !fr.length || (fr[0].width || 32) !== 32 || !V._keyedRender || !V._anatomy) return fr;
      var mk = JSON.stringify([art, stage]), plan = armsMemo[mk];
      if (plan === undefined) plan = armsMemo[mk] = profileArmsPlan(art, stage);
      if (!plan) return fr;
      return fr.map(function (F, f) { var P = plan[f % plan.length]; if (!P) return F; var d = new Uint8ClampedArray(F.data), w = P.w, q;
        var bare = function (j) { q = j * 4; return d[q] === w[q] && d[q + 1] === w[q + 1] && d[q + 2] === w[q + 2]; }; /* only pixels no gear or effect drew over */
        var ok = {}; P.back.forEach(function (b) { ok[b[0]] = bare(b[0]); }); P.put.forEach(function (b) { if (!(b[0] in ok)) ok[b[0]] = bare(b[0]); });
        P.back.forEach(function (b) { if (ok[b[0]]) { q = b[0] * 4; d[q] = b[1][0]; d[q + 1] = b[1][1]; d[q + 2] = b[1][2]; d[q + 3] = 255; } });
        P.put.forEach(function (b) { if (ok[b[0]]) { q = b[0] * 4; d[q] = b[1][0]; d[q + 1] = b[1][1]; d[q + 2] = b[1][2]; d[q + 3] = 255; } });
        return Object.assign({}, F, { data: d }); });
    } catch (e) { return fr; } }
  function profileArmsPlan(art, stage) {
    var h = art.hybrid, face = PROFILE_FACE[h.shape] || 0, key = function (a) { return Object.assign({}, a, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }); };
    var bareKey = function (a) { return Object.assign(key(a), { band: 'none', armor: 'none', cape: 'none', weapon: 'none', crown: 'none' }); }, without = function (L) { return Object.assign({}, art, { hybrid: Object.assign({}, h, { parts: h.parts.filter(function (q) { return L.indexOf(q) < 0; }) }) }); };
    var isK = function (D, j) { return D[j * 4] === 255 && D[j * 4 + 1] === 0 && D[j * 4 + 2] === 255; }, badge = function (j) { return (j >> 5) < 5 && (j & 31) >= 26; }, INK = [26, 16, 32];
    var cut = function (A, B) { var lost = 0, tot = 0; for (var j = 0; j < 29 * 32; j++) if (!isK(B, j) && !badge(j)) { tot++; if (isK(A, j)) lost++; } return tot ? lost / tot : 0; };
    var KW = framesWithB(key(art), stage, [], []);
    /* which parts to redo: arms parts that cut the body, and tail parts that cut it while drawing (almost) nothing of their own */
    var redo = h.parts.filter(isArmsPart).filter(function (q) { return face || isDrawnTail(q); }).filter(function (q) { var kd = V.partDef(q.sp, q.part).kind, KO = framesWithB(key(without([q])), stage, [], []);
      return KW.some(function (F, f) { var a = F.data, b = KO[f % KO.length].data, c0 = cut(a, b); if (kd === 'arms') return c0 >= ARMS_CUT; if (face && isDrawnTail(q) && c0 >= 0.03) return true; /* a profile body's own tail goes for a picture part: always redrawn on the back */ if (c0 < 0.03 && !isDrawnTail(q)) return false; /* a tail part that took the tail away, or a drawn one (dragon wing), and drew (almost) nothing */
        var own = 0; for (var j = 0; j < 29 * 32; j++) if (isK(b, j) && !isK(a, j)) own++; return own < 6; }); });
    if (!redo.length) return null;
    var noA = without(redo), KN = framesWithB(key(noA), stage, [], []), KB = framesWithB(bareKey(noA), stage, [], []), RW = framesWithB(art, stage, [], []), RN = framesWithB(noA, stage, [], []);
    return KW.map(function (kwF, f) { var kn = KN[f % KN.length].data, kb = KB[f % KB.length].data, w = RW[f % RW.length].data, n = RN[f % RN.length].data, j, q, x;
      var back = [], put = [], on = {};
      for (j = 0; j < 1024; j++) { q = j * 4; if (w[q] === n[q] && w[q + 1] === n[q + 1] && w[q + 2] === n[q + 2]) continue; back.push([j, [n[q], n[q + 1], n[q + 2]]]); }
      var bt = 99, bb = -1, bl = 99, br = -1; for (j = 0; j < 29 * 32; j++) if (!isK(kb, j) && !badge(j)) { bt = Math.min(bt, j >> 5); bb = Math.max(bb, j >> 5); bl = Math.min(bl, j & 31); br = Math.max(br, j & 31); }
      if (bb < 0) return { w: w, back: back, put: put };
      var stampAt = function (pix) { pix.forEach(function (p) { var X = p[0] & 31, Y = p[0] >> 5; if (X < 1 || X > 30 || Y < 0 || Y > 28) return; on[p[0]] = 1; put.push(p); }); };
      redo.forEach(function (rq) { var def = V.partDef(rq.sp, rq.part), kF = V._keyedRender(rq.sp, art, { stage: Math.max(2, stage), frame: f }), kd = kF.data, l = 99, r = -1, t = 99, b = -1;
        if (def.kind === 'arms') { /* the donor's claw on the side the pet faces: its non-skin, non-ink arm pixels, plus the ink touching them, at the front of the chest */
          var DA = V._anatomy(kF.keys), Dl = DA.arms || []; if (DA.bb.b < 0 || Dl.length < 2) return;
          var ck = function (i) { return kd[i * 4] + ',' + kd[i * 4 + 1] + ',' + kd[i * 4 + 2]; }, cnt = {}; for (j = 0; j < 1024; j++) if (kF.keys[j] === 'body') cnt[ck(j)] = (cnt[ck(j)] || 0) + 1;
          var skin = Object.keys(cnt).sort(function (p2, q2) { return cnt[q2] - cnt[p2]; }).slice(0, 3), cx = (DA.bb.l + DA.bb.r) / 2, isInk = function (i) { return kd[i * 4] + kd[i * 4 + 1] + kd[i * 4 + 2] < 120; };
          var onSide = function (i) { return face > 0 ? (i & 31) > cx : (i & 31) < cx; };
          var fill = Dl.filter(function (i) { return onSide(i) && skin.indexOf(ck(i)) < 0 && !isInk(i); }); if (fill.length < 3) fill = Dl.filter(onSide); if (!fill.length) return;
          var FS = {}, claw = fill.slice(); fill.forEach(function (i) { FS[i] = 1; });
          fill.forEach(function (i) { [1, -1, 32, -32, 31, 33, -31, -33].forEach(function (o) { var m = i + o; if (m >= 0 && m < 1024 && !FS[m] && Math.abs((m & 31) - (i & 31)) <= 1 && isInk(m)) { FS[m] = 1; claw.push(m); } }); });
          fill.forEach(function (i) { l = Math.min(l, i & 31); r = Math.max(r, i & 31); t = Math.min(t, i >> 5); b = Math.max(b, i >> 5); });
          var yc = Math.round(bt + (bb - bt) * 0.62), ex = -1; for (x = 0; x < 32; x++) if (!isK(kb, yc * 32 + x)) { if (face < 0) { ex = x; break; } ex = x; } if (ex < 0) return;
          var dx = face > 0 ? ex - l : ex - r, dy = yc - Math.round((t + b) / 2);
          stampAt(claw.map(function (i) { var X = (i & 31) + dx, Y = (i >> 5) + dy; return [Y * 32 + X, [kd[i * 4], kd[i * 4 + 1], kd[i * 4 + 2]], X]; }).filter(function (p) { return p[2] >= 0 && p[2] < 32 && p[0] >= 0; })); return; }
        if (!def.draw || !def.draw.big) return; /* a tail part from a picture (dragon wing): on the back, pointing away from the face */
        var cnt2 = {}, best = null; for (j = 0; j < 1024; j++) if (kF.keys[j] === 'body' && kd[j * 4] + kd[j * 4 + 1] + kd[j * 4 + 2] >= 150) { var c2 = kd[j * 4] + ',' + kd[j * 4 + 1] + ',' + kd[j * 4 + 2]; cnt2[c2] = (cnt2[c2] || 0) + 1; if (!best || cnt2[c2] > cnt2[best]) best = c2; }
        var B = best ? best.split(',').map(Number) : [200, 90, 40], pal = { B: B, d: B.map(function (v) { return Math.round(v * 0.55); }), n: INK, w: [244, 244, 238], p: INK };
        var rows0 = (bb - bt) < 15 ? def.draw.small : def.draw.big, flip = function (R0) { return R0.map(function (s) { return s.split('').reverse().join(''); }); }, ww = rows0[0].length, hh = rows0.length;
        var stampRows = function (R0, x0, y0, behind) { var pix = []; x0 = Math.max(1, Math.min(31 - ww, x0)); y0 = Math.max(0, Math.min(28 - hh, y0));
          R0.forEach(function (s, yy) { for (var xx = 0; xx < ww; xx++) { var ch = s.charAt(xx), T = (y0 + yy) * 32 + x0 + xx; if (ch === '.' || !pal[ch] || (behind && !isK(kb, T))) continue; pix.push([T, pal[ch]]); } }); stampAt(pix); };
        if (face) { var xb = face > 0 ? Math.round(bl + (br - bl) * 0.3) : Math.round(br - (br - bl) * 0.3), top = -1; /* profile: one wing on the back, pointing away from the face */
          for (j = 0; j < 29; j++) if (!isK(kb, j * 32 + xb)) { top = j; break; } if (top < 0) return;
          stampRows(face > 0 ? flip(rows0) : rows0, face > 0 ? xb - ww + 2 : xb - 1, top - hh + 4, false); return; }
        /* front-facing: a pair behind the body, each from the body's side edge at chest height, out and up */
        var yw = Math.round(bt + (bb - bt) * 0.45), le = -1, re = -1; for (x = 0; x < 32; x++) if (!isK(kb, yw * 32 + x)) { if (le < 0) le = x; re = x; } if (le < 0) return;
        var ys = yw - hh + 2; stampRows(flip(rows0), le - ww + 2, ys, true); stampRows(rows0, re - 1, ys, true); });
      put.slice().forEach(function (p) { [1, -1, 32, -32].forEach(function (o) { var m = p[0] + o; if (m < 0 || m > 1023 || on[m] || Math.abs((m & 31) - (p[0] & 31)) > 1 || !isK(kn, m)) return; on[m] = 1; put.push([m, INK]); }); }); /* ink where a part meets the background */
      return { w: w, back: back, put: put.map(function (p) { return [p[0], p[1]]; }) }; }); }
  /* sprite-qa 2026-11-24 (potential-hybrid sweep): on a Kek body the Orange Dragon wings part erased Kek's own wings on the wings-down frames and
   * drew a stub (half of it past the canvas edge), so the pet flickered between two full wings and a stub; on the other frames the part already looks
   * like Kek's wings. Display only: every frame shows the wings as the body draws them without the part, so both wings stay and flap together. */
  function kekDragonWings(fr, art, stage) {
    try { var nh = Object.assign({}, art.hybrid, { parts: art.hybrid.parts.filter(function (q) { return !(q.sp === 'orangedragon' && q.part === 'wings'); }) });
      var RW = framesWithB(art, stage, [], []), RN = framesWithB(Object.assign({}, art, { hybrid: nh }), stage, [], []); /* the bare pet with and without the part, on its real background */
      return fr.map(function (F, f) { var w = RW[f % RW.length].data, n = RN[f % RN.length].data, D = F.data, d = null;
        for (var i = 0; i < 1024; i++) { var q = i * 4; if (w[q] === n[q] && w[q + 1] === n[q + 1] && w[q + 2] === n[q + 2]) continue;
          if (D[q] !== w[q] || D[q + 1] !== w[q + 1] || D[q + 2] !== w[q + 2]) continue; /* gear drawn here: leave it */
          if (!d) d = new Uint8ClampedArray(D); d[q] = n[q]; d[q + 1] = n[q + 1]; d[q + 2] = n[q + 2]; d[q + 3] = 255; }
        return d ? Object.assign({}, F, { data: d }) : F; });
    } catch (e) { return fr; } }
  /* sprite-qa 2026-11-24: on a Kek body the rules run the Nakamoto glasses' side arms along the whole row, so a black line crossed both wings
   * (#46072, #46074). Display only: the arms stop 3 px past the lenses (the edge of the face) and the wing pixels under the rest come back. */
  function kekGlassArms(fr, art, stage) {
    try { var key = Object.assign({}, art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }), nb = Object.assign({}, key, { hybrid: Object.assign({}, key.hybrid, { parts: key.hybrid.parts.filter(function (q) { return !(q.sp === 'nakamoto' && q.part === 'glasses'); }) }) });
      var KW = framesWithB(key, stage, [], []), KN = framesWithB(nb, stage, [], []);
      return fr.map(function (F, f) { var w = KW[f % KW.length].data, n = KN[f % KN.length].data, L = 99, R = -1, i, q, d = null;
        for (i = 0; i < 1024; i++) { q = i * 4; if (w[q] === n[q] && w[q + 1] === n[q + 1] && w[q + 2] === n[q + 2]) continue; if (w[q + 2] > 140 && w[q + 2] > w[q] + 40) { L = Math.min(L, i & 31); R = Math.max(R, i & 31); } } /* the blue lenses */
        if (R < 0) return F;
        for (i = 0; i < 1024; i++) { var x = i & 31; if (x >= L - 3 && x <= R + 3) continue; q = i * 4; if (w[q] === n[q] && w[q + 1] === n[q + 1] && w[q + 2] === n[q + 2]) continue;
          if (F.data[q] !== w[q] || F.data[q + 1] !== w[q + 1] || F.data[q + 2] !== w[q + 2]) continue; if (!d) d = new Uint8ClampedArray(F.data); d[q] = n[q]; d[q + 1] = n[q + 1]; d[q + 2] = n[q + 2]; }
        return d ? Object.assign({}, F, { data: d }) : F; });
    } catch (e) { return fr; } }
  /* sprite-qa 2026-11-24 (Jake: "that kekdodo beak doesnt look great", Chafokak #89552): the Dodo beak hybrid part is drawn by the rules on a front-facing
   * face as a flat 7-px red triangle, which read as a bib or a gem, not a beak (22 living pets, every body shape). Display only: that drawing is found by
   * rendering the same hybrid with and without the beak part, covered with the face's skin, and a real beak goes in its place: a hooked bill in a
   * three-quarter view with a lit top, an open-mouth line and a dark tip, in the same beak colour. Gear drawn over the face stays on top. */
  var beakMemo = {};
  function dodoBeak(fr, art, stage) {
    try { if (!fr || !fr.length || (fr[0].width || 32) !== 32) return fr;
      var mk = JSON.stringify([art, stage]), plan = beakMemo[mk];
      if (!plan) { var key = Object.assign({}, art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }), nb = Object.assign({}, key, { hybrid: Object.assign({}, key.hybrid, { parts: key.hybrid.parts.filter(function (q) { return !(q.sp === 'dodo' && q.part === 'beak'); }) }) });
        var KW = framesWithB(key, stage, [], []), KN = framesWithB(nb, stage, [], []); /* the same body path as the pet (Kek, Wizard, Viking bodies have their own) */
        plan = beakMemo[mk] = KW.map(function (w, f) { var a = w.data, b = KN[f].data, red = {}, ms = [], rx0 = 99, rx1 = -1, ry0 = 99, i, cnt = {}, best = null, sk = {}, skin = null;
          for (i = 0; i < 1024; i++) { var q = i * 4; if (a[q] === b[q] && a[q + 1] === b[q + 1] && a[q + 2] === b[q + 2]) continue; ms.push(i);
            if (a[q] > 70 && a[q] > a[q + 1] * 1.6 && a[q] > a[q + 2] * 1.6) { /* every shade of the beak (its dark tip too) */ red[i] = 1; rx0 = Math.min(rx0, i & 31); rx1 = Math.max(rx1, i & 31); ry0 = Math.min(ry0, i >> 5); var c = a[q] + ',' + a[q + 1] + ',' + a[q + 2]; cnt[c] = (cnt[c] || 0) + (a[q] > 150 ? 1 : 0.01); if (!best || cnt[c] > cnt[best]) best = c; } }
          if (!best) return null; var dark = function (q) { return a[q] + a[q + 1] + a[q + 2] < 120; }, clr = [];
          ms.forEach(function (j) { var q = j * 4; if (red[j]) { clr.push(j); return; } if (dark(q) && (red[j + 1] || red[j - 1] || red[j + 32] || red[j - 32])) { clr.push(j); return; } var c = a[q] + ',' + a[q + 1] + ',' + a[q + 2]; if (!dark(q)) { sk[c] = (sk[c] || 0) + 1; if (!skin || sk[c] > sk[skin]) skin = c; } });
          var A = best.split(',').map(Number), S = skin ? skin.split(',').map(Number) : A;
          var rows = rx1 - rx0 + 1 >= 6 ? ['.hhhh..', 'hAAAAAd', 'hAAAAdt', 'nnnnntt', '.AAAd.t', '..dd...'] : ['.hhh.', 'hAAAt', 'nnntt', '.Ad..'];
          /* a dodo's bill: bone-pale with a dark hooked tip, so the face reads "beak", not "red lips" */
          var pal = { A: [232, 208, 140], h: [255, 242, 196], d: [176, 136, 78], t: [112, 76, 44], n: [20, 16, 24] };
          var w0 = rows[0].length, x0 = Math.round((rx0 + rx1) / 2 - (w0 - 1) / 2), y0 = ry0, put = [], on = {};
          rows.forEach(function (r, yy) { for (var xx = 0; xx < w0; xx++) { var ch = r.charAt(xx), X = x0 + xx, Y = y0 + yy; if (ch === '.' || X < 0 || Y < 0 || X > 31 || Y > 31) continue; on[Y * 32 + X] = 1; put.push([Y * 32 + X, pal[ch]]); } });
          put.slice().forEach(function (p) { [1, -1, 32, -32].forEach(function (d) { var n = p[0] + d, q = n * 4; if (n < 0 || n > 1023 || on[n] || Math.abs((n & 31) - (p[0] & 31)) > 1) return; if (b[q] > 240 && b[q + 1] < 16 && b[q + 2] > 240) return; on[n] = 1; put.push([n, pal.n]); }); });
          return { w: a, clr: clr, skin: S, put: put }; }); }
      return fr.map(function (F, f) { var P = plan[f % plan.length]; if (!P) return F; var d = new Uint8ClampedArray(F.data), w = P.w, same = function (j) { var q = j * 4; return d[q] === w[q] && d[q + 1] === w[q + 1] && d[q + 2] === w[q + 2]; }, ok = {};
        P.clr.concat(P.put.map(function (p) { return p[0]; })).forEach(function (j) { ok[j] = same(j); }); /* only pixels the gear layer left as the bare face */
        P.clr.forEach(function (j) { if (ok[j]) { var q = j * 4; d[q] = P.skin[0]; d[q + 1] = P.skin[1]; d[q + 2] = P.skin[2]; } });
        P.put.forEach(function (p) { if (ok[p[0]]) { var q = p[0] * 4; d[q] = p[1][0]; d[q + 1] = p[1][1]; d[q + 2] = p[1][2]; d[q + 3] = 255; } });
        return Object.assign({}, F, { data: d }); });
    } catch (e) { return fr; } }
  /* sprite-qa 2026-11-24 (Jake: "yes if it fits right"): a hybrid that keeps a parent's top (Wizard hat, FUNTRUMP hair, Kek nemes) drew no worn
   * headwear at all: the kept top covered it or the body's gear layer skipped it (5 living pets: a laurel, a party hat, three crowns). When a worn
   * head piece changes no pixel, a small version is drawn on the pet's own top on every frame, measured on that frame, so it bobs with the pet:
   * crowns/tiaras/laurels sit where the top first gets wide enough (a crowned Wizard hat, a crown on the hair), bands wrap that row, other hats
   * get a small cone. Display only. */
  /* tap-robot-1204: the two key renders below carry no rare-tier mark. With it, each ran the mark's own two silhouette renders again (a hybrid with a
   * rare tier and a hat was drawn 9 times; the Breed picker froze 4 s for gmoney), and a seraph beam on the magenta key read as the pet's top. */
  var hatBusy = false;
  function keptTopHat(fr, art, stage, itemIds, extraOv, cap, baseGo) {
    var heads = (itemIds || []).filter(function (id) { var it = V.GEAR_BY_ID[id]; return it && it.slot === 'head' && id !== 'wizard-hat'; }); if (!heads.length || !fr || !fr.length || (fr[0].width || 32) !== 32) return fr;
    hatBusy = true; try {
      var key = Object.assign({}, art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none', rareTier: null }), rest = (itemIds || []).filter(function (id) { return heads.indexOf(id) < 0; });
      var id = heads[0], it = V.GEAR_BY_ID[id] || {}, lab = String(it.label || id).toLowerCase(), cols = itemCols(id), m = /\b(gold|golden|silver|brown|black|white|red|green|blue|midnight|purple|pink|orange|iron|wooden|denim)\b/i.exec(lab); if (m) cols = [WORD_COL[m[1].toLowerCase()]].concat(cols);
      var keptTop = ((art.hybrid && art.hybrid.parts) || []).some(function (q) { var d0 = V.partDef && V.partDef(q.sp, q.part); return (d0 && d0.kind === 'top') || q.part === 'hat' || q.part === 'nemes'; });
      var K0 = framesWith(key, stage, rest, extraOv, cap, baseGo), K1 = framesWith(key, stage, itemIds, extraOv, cap, baseGo), hits = 0, diff = 0, f, i, pal = cols.slice(0, 4).map(hexRgbR);
      /* shown = the piece's own colours appear where it changed pixels (a crown under FUNTRUMP hair only nudges the hair colours) */
      for (f = 0; f < 1; f++) for (i = 0; i < 4096; i += 4) { var A1 = K1[f].data, A0 = K0[f].data; if (A1[i] === A0[i] && A1[i + 1] === A0[i + 1] && A1[i + 2] === A0[i + 2]) continue; diff++;
        if (pal.some(function (c) { return Math.abs(c[0] - A1[i]) + Math.abs(c[1] - A1[i + 1]) + Math.abs(c[2] - A1[i + 2]) < 60; })) hits++; }
      if (hits >= 4 || (diff && !keptTop)) return fr; /* drawn and visible, or drawn on a hybrid with no kept top: leave it */
      var c0 = hexRgbR(cols[0] || '#ffd23f'), c1 = hexRgbR(cols[1] || cols[0] || '#c49a1a'), ink = [20, 16, 24], laurel = /laurel|wreath/.test(lab), crown = laurel || /crown|tiara|circlet/.test(lab), band = /band|bandana|hachimaki|scarf/.test(lab);
      if (laurel) { c0 = [255, 210, 63]; c1 = [120, 200, 70]; } /* golden laurel: a green one vanished into the green Mythic glow */
      return fr.map(function (F, fi) { var k = K0[fi % K0.length].data, isS = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return false; var q = (y * 32 + x) * 4; return !(k[q] > 240 && k[q + 1] < 16 && k[q + 2] > 240); };
        var span = function (y) { var l = -1, r = -1; for (var x = 2; x < (y < 7 ? 25 : 30); x++) if (isS(x, y)) { if (l < 0) l = x; r = x; } return [l, r]; }; /* x 25-31 on the top rows = the hybrid DNA badge */
        var top = -1, y, row = -1, sp; for (y = 0; y < 26 && top < 0; y++) if (span(y)[0] >= 0) top = y; if (top < 0) return F;
        var need = crown ? 7 : 6; for (y = top; y < Math.min(top + 12, 26); y++) { sp = span(y); if (sp[0] >= 0 && sp[1] - sp[0] + 1 >= need) { row = y; break; } } if (row < 0) return F;
        var d = Array.isArray(F.data) ? F.data.slice() : new F.data.constructor(F.data), o = Object.assign({}, F, { data: d }), put = {};
        var set = function (x, yy, c) { if (x < 0 || yy < 0 || x > 31 || yy > 31) return; var q = (yy * 32 + x) * 4; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255; put[yy * 32 + x] = 1; };
        var cx = Math.round((sp[0] + sp[1]) / 2), w = Math.min(sp[1] - sp[0] + 1, crown ? 9 : 8), x0 = cx - Math.floor(w / 2), x;
        if (crown) { var by = Math.max(1, row); for (x = x0; x < x0 + w; x++) { set(x, by, c0); if (laurel ? (x - x0) % 2 === 0 : ((x - x0) % 2 === 0)) set(x, by - 1, laurel ? c1 : c0); } if (!laurel) set(cx, by, c1); }
        else if (band) { for (x = sp[0]; x <= sp[1]; x++) set(x, row + 1, c0); set(sp[1] + 1, row + 2, c1); }
        else { var hy = Math.max(3, row); for (var h = 0; h < 4; h++) for (x = cx - (3 - h); x <= cx + (3 - h); x++) set(x, hy - h, h === 0 ? c1 : ((x + h) % 2 ? c0 : c1)); set(cx, hy - 4, [255, 255, 255]); }
        Object.keys(put).forEach(function (j) { j = +j; var px = j % 32, py = (j / 32) | 0; [[1, 0], [-1, 0], [0, -1]].forEach(function (q) { var X = px + q[0], Y = py + q[1]; if (X >= 0 && Y >= 0 && X < 32 && Y < 32 && !put[Y * 32 + X] && !isS(X, Y)) set2(X, Y); }); });
        function set2(X, Y) { var q = (Y * 32 + X) * 4; d[q] = ink[0]; d[q + 1] = ink[1]; d[q + 2] = ink[2]; d[q + 3] = 255; }
        return o; });
    } catch (e) { return fr; } finally { hatBusy = false; } }
  function hexRgbR(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; }
  /* dj-sign (display only, 2026-11-11): DjPepeSprite paints signature Grip/Headwear and a one-row Guise tint.
   * It never paints Drip. A banner (Number go up, Burn it, WAGMI, HODL, the other signs and flags) can be
   * equipped and still be missing on the sprite. Draw that one class with the same BonusGear banner pass
   * every other pet uses: pole just left of the body, cloth across the top, pole tucked behind the body.
   * Eggs stay bare. Slot rules, what can be equipped, and the sprite's other gear are unchanged. */
  function djRgb(h) { h = String(h || '').replace('#', ''); return h.length >= 6 ? [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] : [42, 58, 46]; }
  function djPx(img, x, y) { var i = (y * 32 + x) * 4, d = img.data; return [d[i], d[i + 1], d[i + 2]]; }
  function djSame(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }
  function djDripSign(fr, art, stage, itemIds, extraOv) {
    if (!fr || !fr.length || !stage || !window.BonusGear) return fr;
    var ids = (extraOv || []).concat(itemIds || []).map(function (id) { return V.resolveItem ? V.resolveItem(id) : id; }), ban = null, i;
    for (i = 0; i < ids.length; i++) { var def = BonusGear.DEFS[ids[i]]; if (def && def.at === 'banner') ban = ids[i]; }
    if (!ban) return fr;
    var want = djRgb(art && art.bgColor || '#2a3a2e'), c0 = djPx(fr[0], 0, 0), bg = djSame(c0, want) ? want : c0, map = BonusGear.DEFS[ban].map, w = map && map[0] ? map[0].length : 18;
    var minX = 32, y, x;
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) if (!djSame(djPx(fr[0], x, y), bg)) minX = Math.min(minX, x);
    var bx = minX >= 32 ? 0 : Math.max(0, minX - 2); if (bx + w > 32) bx = Math.max(0, 32 - w);
    return fr.map(function (img) {
      var data = img.data && img.data.slice ? img.data.slice() : img.data, sil = new Uint8Array(1024), out = Object.assign({}, img, { data: data }), p;
      for (p = 0; p < 1024; p++) if (data[p * 4] !== bg[0] || data[p * 4 + 1] !== bg[1] || data[p * 4 + 2] !== bg[2]) sil[p] = 1;
      try { BonusGear.apply(ban, out, { minX: 0, maxX: 31, minY: 0, maxY: 31, bannerX: bx, isSil: function (x2, y2) { return x2 >= 0 && y2 >= 0 && x2 < 32 && y2 < 32 && !!sil[y2 * 32 + x2]; } }, 0); } catch (e) {}
      return out;
    });
  }
  /* SPRITE FACES (Dec 3 2026, Jake: "Santa, Lord Kek, FUNTRUMP, Groyper, Snowman and others still don't fit. Do we need to audit the way we make sprites?").
   * Root cause: a body drawn by its own sprite never told the game where its face is, so a face part (the Viking beard) was pasted at a guess.
   * Every draw sprite now names its face letters in js/species-registry.js (sprite.faceKeys: skin, mouth, eyes, own beard) and spriteFace reads
   * them off the sprite's own grid for that stage and frame: the one face map face parts are fitted to. Display only. */
  function spriteFace(sp, stage, f) { var X = SPX.get(sp), S = X && X.sprite, G = S && S.draw && window[S.g], K = S && S.faceKeys; if (!G || !G.draw || !K) return null;
    var g; try { g = G.draw(stage, f, {}); } catch (e) { return null; } if (!g) return null; var at = function (x, y) { return (g[y] && g[y][x]) || ''; }, has = function (L, c) { return !!c && c !== '.' && (L || '').indexOf(c) >= 0; };
    var F = { g: g, sil: {}, skin: {}, eye: {}, mouth: [], beard: [], eyB: -1 }, x, y, j;
    for (y = 0; y < 29; y++) for (x = 0; x < 32; x++) { var c = at(x, y); if (!c || c === '.') continue; j = y * 32 + x; F.sil[j] = 1; if (has(K.skin, c)) F.skin[j] = 1; if (has(K.eyes, c)) { F.eye[j] = 1; } }
    Object.keys(F.eye).forEach(function (q) { q = +q; var nearSkin = false; for (var d1 = -2; d1 <= 2; d1++) for (var d2 = -2; d2 <= 2; d2++) if (F.skin[q + d1 * 32 + d2]) nearSkin = true; if (!nearSkin) delete F.eye[q]; }); /* eye letters away from the face (a Mythic crown's jewel) are not its eyes */
    var ey0 = 99; Object.keys(F.eye).forEach(function (q) { ey0 = Math.min(ey0, q >> 5); });
    Object.keys(F.eye).forEach(function (q) { if ((q >> 5) > ey0 + 5) delete F.eye[q]; }); /* eye letters below the face (DJ Pepe's black tee, a snowman's buttons) are not eyes */
    Object.keys(F.eye).forEach(function (q) { F.eyB = Math.max(F.eyB, q >> 5); });
    for (y = F.eyB + 1; y < Math.min(29, F.eyB + 11); y++) for (x = 0; x < 32; x++) if (has(K.mouth, at(x, y))) F.mouth.push(y * 32 + x); /* Homer's long muzzle puts his lips 6-9 rows under the eyes */
    if (F.mouth.length) { var my0 = F.mouth[0] >> 5; F.mouth = F.mouth.filter(function (q) { return (q >> 5) <= my0 + 2; }); } /* the first mouth below the eyes (a snowman's coal buttons are further down) */
    if (K.beard && F.mouth.length) { /* the pet's own beard = the beard-letter pixels joined to the mouth, below the eyes (Santa's hat trim and cuffs are not his beard) */
      var on = {}, st = []; F.mouth.forEach(function (q) { [q - 1, q + 1, q - 32, q + 32, q + 64, q + 96].forEach(function (n) { if (n >= 0 && n < 928 && !on[n] && has(K.beard, at(n & 31, n >> 5)) && (n >> 5) > F.eyB) { on[n] = 1; st.push(n); } }); });
      while (st.length) { var q0 = st.pop(); [q0 - 1, q0 + 1, q0 - 32, q0 + 32].forEach(function (n) { if (n < 0 || n >= 928 || on[n] || Math.abs((n & 31) - (q0 & 31)) > 1 || (n >> 5) <= F.eyB || !has(K.beard, at(n & 31, n >> 5))) return; on[n] = 1; st.push(n); }); }
      F.beard = Object.keys(on).map(Number); }
    return F; }
  /* fit Ragnar's beard on a sprite face: his own beard recoloured where the body has one (Santa, DJ Pepe), else Chad's shape: moustache, the mouth
   * framed (left showing), the jaw, a chin hanging over the chest with a dark edge, two bronze beads. Only on pixels the bare body drew (worn gear
   * stays on top) and never on an eye. dy = how far the hybrid frame sits below the sprite grid (frame fit). */
  function spriteBeard(img, F, bare, dy, who) { var D = img.data, mine = function (j) { return j >= 0 && j < 1024 && (!bare || (D[j * 4] === bare[j * 4] && D[j * 4 + 1] === bare[j * 4 + 1] && D[j * 4 + 2] === bare[j * 4 + 2])); };
    var VK = who !== 'chad' && who !== 'chud', BR = [0xcc, 0x5a, 0x1e], HL = [0xee, 0x8a, 0x3a], DK = [0x8a, 0x34, 0x10], RB = [0xb0, 0x7a, 0x3a], n = 0;
    if (who === 'chad') { BR = [215, 182, 107]; HL = [243, 220, 151]; DK = [152, 123, 70]; } else if (who === 'chud') { BR = [0x6b, 0x3e, 0x1c]; HL = [0x8c, 0x56, 0x2a]; DK = [0x48, 0x28, 0x10]; } /* Chad's blond / Chud's brown beard parts fit the same way */
    var col = function (j) { return [D[j * 4], D[j * 4 + 1], D[j * 4 + 2]]; }, near = function (c) { return c[1] > 0x38 && Math.abs(c[0] - 0xcc) + Math.abs(c[1] - 0x5a) + Math.abs(c[2] - 0x1e) < 150; }; /* orange, not Santa's red suit */
    var put = function (q, c) { if (q < 0 || q >= 928 || F.eye[q] || !F.sil[q]) return; var j = q + dy * 32; if (!mine(j)) return; D[j * 4] = c[0]; D[j * 4 + 1] = c[1]; D[j * 4 + 2] = c[2]; n++; };
    var probe = F.mouth.concat(F.beard), pOn = {}, orangeN = 0; probe.forEach(function (q) { pOn[q] = 1; }); probe.forEach(function (q) { [q - 2, q + 2, q + 64, q + 96].forEach(function (p) { if (p >= 0 && p < 928 && F.sil[p] && !pOn[p] && near(col(p + dy * 32))) orangeN++; }); });
    if (VK && orangeN >= 4) { BR = [0x8a, 0x34, 0x10]; HL = [0xcc, 0x5a, 0x1e]; DK = [0x4a, 0x16, 0x04]; } /* an orange face or shirt: his darker auburn, so the beard reads */
    var bot = {}, strand = function (x, y) { return (x - y + 99) % 3 === 0; };
    if (F.beard.length) { var lum = function (q) { var c = col(q + dy * 32); return c[0] + c[1] + c[2]; }, L = F.beard.map(lum).sort(function (a, b) { return a - b; }), med = L[L.length >> 1];
      F.beard.forEach(function (q) { var l = lum(q); put(q, l < med ? DK : l > med ? HL : BR); /* his main beard colour -> Ragnar's ginger, its shading -> dark / highlight */ var x = q & 31; if (bot[x] == null || q > bot[x]) bot[x] = q; }); }
    else { if (!F.mouth.length) return 0; var xs = F.mouth.map(function (q) { return q & 31; }), ys = F.mouth.map(function (q) { return q >> 5; }), ml = Math.min.apply(null, xs), mr = Math.max.apply(null, xs), mt = Math.min.apply(null, ys), mb = Math.max.apply(null, ys), mOn = {};
      F.mouth.forEach(function (q) { mOn[q] = 1; }); if (mr - ml > 9) { var mc = (ml + mr) >> 1; ml = mc - 4; mr = mc + 4; } if (mr - ml < 4) { var mc2 = (ml + mr) >> 1; ml = mc2 - 2; mr = mc2 + 2; } /* a tiny mouth (FUNTRUMP, the Rabbit) still gets a full beard */
      var row = function (y, l, r, edge) { for (var x = l; x <= r; x++) { var q = y * 32 + x; if (mOn[q] || !F.sil[q] || !F.sil[q - 1] || !F.sil[q + 1]) continue; put(q, edge && (x === l || x === r) ? DK : strand(x, y) ? HL : BR); if (bot[x] == null || q > bot[x]) bot[x] = q; } };
      for (var x0 = ml - 1; x0 <= mr + 1; x0++) { var qm = (mt - 1) * 32 + x0; if (F.skin[qm]) { put(qm, BR); } } /* moustache */
      for (var y = mt; y <= mb; y++) row(y, ml - 2, mr + 2, false); /* the mouth framed: cheeks beside it, the mouth itself left showing */
      var y2 = mb + 1, l2 = ml - 2, r2 = mr + 2, jaw = 0; while (y2 < 28 && jaw < 3) { var any = false; for (var x2 = l2; x2 <= r2; x2++) if (F.skin[y2 * 32 + x2]) any = true; if (!any) break; row(y2, l2, r2, false); y2++; jaw++; }
      var hang = Math.min(4, Math.max(2, Math.round((mb - Math.max(0, F.eyB)) * 0.9))); for (var k = 0; k < hang && y2 < 28; k++, y2++) { var l3 = l2 + k, r3 = r2 - k; if (r3 - l3 < 1) break; row(y2, l3, r3, true); } }
    var bx = Object.keys(bot).map(Number).sort(function (a, b) { return a - b; }); if (VK && bx.length >= 3) { var mid = bx[bx.length >> 1]; [mid - 2, mid + 2].forEach(function (x) { if (bot[x] != null) put(bot[x], RB); }); }
    return n; }
  function spriteBeardWho(art, stage) { var h = art && art.hybrid; if (!h || !(stage >= 1) || !Array.isArray(h.parts) || !SPX.get(h.shape) || !((SPX.get(h.shape).sprite || {}).faceKeys)) return null;
    var F0 = spriteFace(h.shape, stage, 0); if (!F0 || !F0.mouth.length) return null;
    if (vikingBeardFits(art, stage)) return 'viking';
    var cb = h.parts.filter(function (q) { return (q.sp === 'chad' || q.sp === 'chud') && q.part === 'beard'; })[0]; return cb ? cb.sp : null; } /* Chad's / Chud's beard part: the PetCore overlay never reached a drawn-sprite body */
  /* ROOM FOR EARS, HORNS AND HATS (Dec 25 2026, Jake: "dj pepe rabbit ears dont work. should we shrink sprites if we need too, like to fit rabbit ears"; display only).
   * The drawn species (DJ Pepe, Homer, Santa, Yeti ...) fill the 32 x 32 frame up to the top row, so a head-top part from the other parent had nowhere to go and
   * landed on the face. On those bodies the part is drawn here instead of in the rules:
   *  1. the body is drawn without it, its own headgear off (a Viking's nose guard by the rules, parts [{..., bald: 1}]), and a small rounded skull is closed over the gap;
   *  2. the part is lifted from a pet it fits (a Wojak head at the same stage), with its colours and shading;
   *  3. room is made: the body gets up to a fifth shorter by leaving out the rows that look most like their neighbours (never eye or mouth rows), feet stay
   *     where they are; if that is not enough the part shrinks a little;
   *  4. the outline is drawn again (and the gold Mythic rim), worn gear stays in front, the hybrid mark stays in its corner.
   * All sizes are read from the bare first frame, so every frame, every gear set and the see-through copies agree. Test: tools/hybrid-headroom-test.js. */
  var TOPFIT = { djpepe: 1, homer: 1, rabbit: 1, groyper: 1, funtrump: 1, santa: 1, snowman: 1, softreindeer: 1, minerat: 1, yeti: 1, sasquatch: 1, greypepe: 1, chupacabra: 1, starman: 1, longbranch: 1, alleye: 1, viking: 1, aspie: 1 };
  var TOPFIT_KEEP = { funtrump: 1, aspie: 1, sasquatch: 1, starman: 1 }; /* hair, fur and the space helmet are the pet's look: the part goes on top of them. DJ Pepe's cap comes off, there is no room for ears on top of it */
  var topMemo = new Map(), topBusy = false;
  function topParts(art) { var h = art.hybrid, e = V.vikHornsFor ? V.vikHornsFor(V.wrEarsFor(h)) : h; return (e.parts || []).filter(function (q) { return (V.partDef(q.sp, q.part) || {}).kind === 'top'; }); }
  function onKey(d, j) { return d[j * 4] === 255 && d[j * 4 + 1] === 0 && d[j * 4 + 2] === 255; }
  function isMark(j) { var x = j & 31, y = j >> 5; return x > 26 && y < 5 && Math.abs(x - 29) + Math.abs(y - 2) <= 3; } /* the hybrid mark's corner */
  function isInk(d, j) { return d[j * 4] + d[j * 4 + 1] + d[j * 4 + 2] < 100; }
  function isGold(d, j) { return d[j * 4] === 255 && d[j * 4 + 1] === 201 && d[j * 4 + 2] === 60; }
  var KEYBG = { background: 'solid', bgColor: '#ff00ff', pattern: 'none' };
  /* the part as it sits on a Wojak: [{dx, dy, c}] around the middle of the skull's top row (dy < 0 = above the skull) */
  /* the White Rabbit's ears as they sit on a Peepo or a Pepe, one bent and one wide and pink (Jake Dec 25 2026: "the bunny ear shape is better on the old versions").
   * Kept as a drawing: lifted and scaled, the thin lines broke. a = shaded fur, b = white fur, c = pink */
  var BUNNY = { big: ['.a......bbb.', 'aca....bcccb', 'accaa..bcccb', '.acaa..bcccb', '.acaa..bcccb', '.acca..bcccb', '..aa...bbbb.'], small: ['a...bb.', 'ca.bccb', 'aca.bcb', '.aa.bbb'] }, BUNNY_C = { a: [207, 202, 220], b: [246, 244, 250], c: [255, 158, 196] };
  function bunnyEars(stage) { var G = stage <= 2 ? BUNNY.small : BUNNY.big, W = G[0].length, out = []; G.forEach(function (r, y) { for (var x = 0; x < W; x++) if (BUNNY_C[r[x]]) out.push({ dx: x - (W - 1) / 2, dy: y - G.length + 1, c: BUNNY_C[r[x]] }); }); return { px: out, w: W, fixed: true }; }
  function topPiece(q, art, stage) { if (q.sp === 'rabbit' && q.part === 'ears') return bunnyEars(stage); var st = Math.min(4, Math.max(1, stage)), h = art.hybrid, base = PetCore.SPECIES.filter(function (s) { return s.id === 'wojak'; })[0]; if (!base) return null;
    var mk = function (parts) { return V.hybridRender(Object.assign({}, art, KEYBG, { species: 'wojak', hybrid: { key: h.key, shape: 'wojak', color: h.color, featSp: h.featSp, roots: ['wojak'], feature: 'head', eyes: 'classic', fix: 1, parts: parts } }), { stage: st, frame: 0, gearOverride: {} }).data; };
    var a = mk([]), b = mk([{ sp: q.sp, part: q.part }]), t = 32, l = 32, r = -1, x, y, j, out = [];
    for (j = 0; j < 928; j++) if (!isMark(j) && !onKey(a, j) && !isInk(a, j)) { t = j >> 5; break; }
    var sh = 0, hit = 1e9; for (y = 0; y < 7; y++) { var ms = 0; for (j = 480; j < 928; j++) if (b[j * 4] !== a[(j - y * 32) * 4] || b[j * 4 + 1] !== a[(j - y * 32) * 4 + 1]) ms++; if (ms < hit) { hit = ms; sh = y; } } /* a tall hat slides the whole Wojak down into the frame */
    for (x = 0; x < 32; x++) { j = (t + 2) * 32 + x; if (!onKey(a, j) && !isInk(a, j)) { l = Math.min(l, x); r = Math.max(r, x); } } if (r < 0) return null;
    for (j = 0; j < 928; j++) { if (isMark(j) || onKey(b, j)) continue; x = j & 31; y = (j >> 5) - sh; var i = y * 32 + x; if (i >= 0 && a[i * 4] === b[j * 4] && a[i * 4 + 1] === b[j * 4 + 1] && a[i * 4 + 2] === b[j * 4 + 2]) continue; if (y > 25 && sh) continue;
      out.push({ dx: x - (l + r) / 2, dy: y - t, c: [b[j * 4], b[j * 4 + 1], b[j * 4 + 2]] }); }
    return out.length ? { px: out, w: r - l + 1 } : null; }
  function scalePiece(P, kx, ky) { var m = {}, l = 99, r = -99, t = 99, b = -99; P.forEach(function (p) { var X = Math.round(p.dx * 2); m[X + ',' + p.dy] = p.c; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, p.dy); b = Math.max(b, p.dy); });
    var W = (r - l) / 2 + 1, H = b - t + 1, w = Math.max(3, Math.round(W * kx)), n = Math.max(2, Math.round(H * ky)), out = [], mid = (l + r) / 4;
    for (var y = 0; y < n; y++) for (var x = 0; x < w; x++) { var sx = l + 2 * Math.min(W - 1, Math.floor((x + 0.5) * W / w)), sy = t + Math.min(H - 1, Math.floor((y + 0.5) * H / n)), c = m[sx + ',' + sy]; if (c) out.push({ dx: mid * kx + x - (w - 1) / 2, dy: Math.round(b * ky) - n + 1 + y, c: c }); }
    return out; }
  /* where the head is on the bare body, what comes off it, which rows go */
  function rowsOf(L) { var y = L.map(function (j) { return j >> 5; }), x = L.map(function (j) { return j & 31; }); return { t: Math.min.apply(null, y), b: Math.max.apply(null, y), l: Math.min.apply(null, x), r: Math.max.apply(null, x) }; }
  /* the pet's own pixels in a see-through frame, without the gold Mythic rim, the hybrid mark and the headgear that comes off; s = this frame's bounce */
  function bodyMask(d, off, eyeT, s) { var m = new Uint8Array(1024), g = [], j, x, a, b, n; for (j = 0; j < 928; j++) m[j] = !isMark(j) && !onKey(d, j) ? 1 : 0;
    var rim = function (to) { var n = []; for (j = 0; j < to; j++) if (m[j] && isGold(d, j)) { x = j & 31; if (j < 32 || x === 0 || x === 31 || !m[j - 1] || !m[j + 1] || !m[j - 32] || (j < 896 && !m[j + 32])) n.push(j); } n.forEach(function (q) { m[q] = 0; }); g = g.concat(n); return n.length; };
    rim(928); if (off.length) { off.forEach(function (q) { q += s * 32; if (q >= 0) m[q] = 0; }); /* its outline goes with it */
      for (var again = 0; again < 4; again++) { rim((eyeT + s) * 32); for (j = 0; j < (eyeT + s) * 32; j++) if (m[j] && isInk(d, j)) { var on = false; for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) { n = j + a * 32 + b; if (n >= 0 && Math.abs((n & 31) - (j & 31)) <= 1 && m[n] && !isInk(d, n)) on = true; } if (!on) m[j] = 0; } } }
    if (off.length) { var seen = {}; for (j = 0; j < (eyeT + s) * 32; j++) if (m[j] && !seen[j]) { var L = [j], low = 0; seen[j] = 1; for (var i = 0; i < L.length; i++) { low = Math.max(low, L[i] >> 5); for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) { n = L[i] + a * 32 + b; if (n >= 0 && n < 928 && m[n] && !seen[n] && Math.abs((n & 31) - (L[i] & 31)) <= 1) { seen[n] = 1; L.push(n); } } } if (low < eyeT + s) L.forEach(function (q) { m[q] = 0; }); } } /* bits that hung on the headgear (the miner's lamp light) */
    return { m: m, gold: g.length > 12 }; }
  function headPlan(P, bare) { var B = bodyMask(bare, P.off, P.eye.t, 0).m, ec = Math.round((P.eye.l + P.eye.r) / 2), solid = function (x, y) { return x >= 0 && x < 32 && y >= 0 && y < 29 && B[y * 32 + x] && !isInk(bare, y * 32 + x); }, x, y, k;
    var run = function (y) { var c = -1; for (var o = 0; o < 3 && c < 0; o++) { if (solid(ec - o, y)) c = ec - o; else if (solid(ec + o, y)) c = ec + o; } if (c < 0) return null; var l = c, r = c, gap = function (x) { return B[y * 32 + x] && x >= 0 && x < 32; }; while (gap(l - 1)) l--; while (gap(r + 1)) r++; while (!solid(l, y)) l++; while (!solid(r, y)) r--; return [l, r]; };
    var top = P.eye.t; for (y = P.eye.t; y >= 0; y--) { var q = run(y); if (!q || q[1] - q[0] < 2) break; top = y; }
    var cnt = {}, sk = null; P.skin.forEach(function (j) { if (!B[j] || isInk(bare, j)) return; var c = bare[j * 4] + ',' + bare[j * 4 + 1] + ',' + bare[j * 4 + 2]; cnt[c] = (cnt[c] || 0) + 1; if (!sk || cnt[c] > cnt[sk]) sk = c; });
    P.dome = []; if (P.off.length) { var R0 = run(top) || [P.eye.l, P.eye.r]; for (k = 1; top > Math.max(1, P.eye.t - (P.stage > 1 ? 3 : 2)); k++) { top--; for (x = R0[0] + k; x <= R0[1] - k; x++) P.dome.push(top * 32 + x); if (R0[1] - R0[0] - 2 * k < 3) break; } }
    var W = run(Math.min(P.eye.t, top + 2)) || [P.eye.l, P.eye.r]; P.top = top; P.cx = (W[0] + W[1]) / 2; P.w = W[1] - W[0] + 1; for (y = top; y <= P.eye.t; y++) { q = run(y); if (q) P.w = Math.max(P.w, Math.min(q[1] - q[0] + 1, P.eye.r - P.eye.l + 8)); }
    var tall = function (i) { return Math.min(1, P.fit[i]); }, inkC = function (p) { return p.c[0] + p.c[1] + p.c[2] < 100; };
    if (P.perch) P.piece = P.piece.map(function (q) { /* ears stand full size on the helmet, moved together between its horns: its dome stays in sight */
      var L = q.px.filter(function (p) { return !inkC(p); }), side = function (g) { return L.filter(function (p) { return p.dx * g > 0; }); }, a = side(-1), b = side(1); if (!a.length || !b.length) return q;
      var ends = function (A, g) { var v = A.map(function (p) { return p.dx * g; }), w = A.map(function (p) { return p.dy; }); return { i: Math.min.apply(null, v), o: Math.max.apply(null, v), b: Math.max.apply(null, w) }; }, A = ends(a, -1), B = ends(b, 1);
      var half = (P.eye.r - P.eye.l + 3) / 2, move = function (e) { return Math.max(0, Math.min(e.i - 1, Math.ceil(e.o - half))); }, ma = move(A), mb = move(B);
      return { w: P.w, fixed: q.fixed, px: a.map(function (p) { return { dx: p.dx + ma, dy: p.dy - A.b + 1, c: p.c }; }).concat(b.map(function (p) { return { dx: p.dx - mb, dy: p.dy - B.b + 1, c: p.c }; })) }; });
    P.fit = P.piece.map(function (q) { return q.fixed ? 1 : Math.max(0.55, Math.min(1.25, P.w / q.w)); });
    var up = 0; P.piece.forEach(function (q, i) { var low = 0, half = (P.eye.r - P.eye.l) / 2 + 1; q.px.forEach(function (p) { if (Math.abs(p.dx * P.fit[i] + P.cx - (P.eye.l + P.eye.r) / 2) <= half) low = Math.max(low, Math.round(p.dy * tall(i))); });
      q.lift = Math.max(0, low - Math.max(0, P.eye.t - 2 - top)); /* the brim stops above the eyes */ q.px.forEach(function (p) { up = Math.max(up, Math.round(-p.dy * tall(i)) + q.lift); }); });
    var H = 28 - top, lack = up + 1 - top, max = Math.round(H * 0.2), cost = []; P.drop = [];
    for (y = top + 1; y < 27; y++) { if (y >= P.eye.t - 1 && y <= P.mouthB + 1) continue; var n = 0; for (x = 0; x < 32; x++) { var j = y * 32 + x, u = j - 32; if (B[j] !== B[u] || (B[j] && (bare[j * 4] !== bare[u * 4] || bare[j * 4 + 1] !== bare[u * 4 + 1]))) n++; } cost.push([n, y]); }
    cost.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; }); [1, 0].forEach(function (gap) { cost.forEach(function (c) { if (P.drop.length >= Math.min(lack, max) || P.drop.indexOf(c[1]) >= 0) return; if (gap && (P.drop.indexOf(c[1] - 1) >= 0 || P.drop.indexOf(c[1] + 1) >= 0)) return; P.drop.push(c[1]); }); });
    var room = top + P.drop.length - 1, ky = up > room ? Math.max(0.6, room / up) : 1; P.sink = Math.max(0, Math.round(up * ky) - room);
    P.px = []; P.piece.forEach(function (q, i) { P.px = P.px.concat(scalePiece(q.px, P.fit[i] * (ky < 1 ? Math.max(0.8, ky) : 1), tall(i) * ky).map(function (p) { return { dx: p.dx, dy: p.dy - Math.round(q.lift * ky), c: p.c }; })); }); return P; }
  function topPlan(art, stage) { var h = art.hybrid, tops = topParts(art), S = h.shape, k = picKey([art.traits, art.eyes, h, stage]), got = topMemo.get(k); if (got !== undefined) return got;
    var a0 = Object.assign({}, art, KEYBG, { eyes: 'classic' }), keep = TOPFIT_KEEP[S] || (S === 'viking' && tops.every(function (q) { return q.part === 'ears'; })); /* every Viking hybrid keeps his horned helmet (Jake Dec 2 2026): ears stand on it, only another hat or crown takes its place (Loozali #393324) */
    var rest = (h.parts || []).filter(function (q) { return (V.partDef(q.sp, q.part) || {}).kind !== 'top'; }), parts = S !== 'viking' || keep ? rest : rest.concat([{ sp: tops[0].sp, part: tops[0].part, bald: 1 }]);
    var ears = S === 'rabbit' && tops.every(function (q) { return !(V.partDef(q.sp, q.part) || {}).pair; }); /* a White Rabbit under a hat keeps his long ears, in front of it */
    var hy = Object.assign({}, h, { roots: [S], parts: ears ? rest : parts }), plan = null, bare = V.hybridRender(Object.assign({}, a0, { hybrid: Object.assign({}, hy, { eyes: 'classic', color: S, featSp: undefined, parts: S === 'viking' && !keep ? [parts[parts.length - 1]] : [] }) }), { stage: stage, frame: 0 }).data;
    var F = spriteFace(S, stage, 0), own = [], kr = null; if (!keep) { try { kr = V._keyedRender(S, a0, { stage: stage, frame: 0 }); } catch (e) {} own = (kr && ((kr.parts && kr.parts.top) || kr.top)) || []; }
    var piece = tops.map(function (q) { return topPiece(q, art, stage); }).filter(Boolean);
    var eyes = F ? Object.keys(F.eye).map(Number) : [];
    if (eyes.length && piece.length) { var E = rowsOf(eyes), fit = 0, best = -1, dy; /* the rules may slide a tall pet a row or two down into the frame */
      for (dy = 0; dy <= 3; dy++) { var sc = 0; Object.keys(F.sil).forEach(function (q) { var j = +q + dy * 32; if (j < 928 && !onKey(bare, j)) sc++; }); if (sc > best) { best = sc; fit = dy; } }
      var face = E.t; for (dy = E.t; dy >= 0; dy--) { var sn = 0; for (var fx = E.l; fx <= E.r; fx++) if (F.skin[dy * 32 + fx]) sn++; if (sn >= (E.r - E.l + 1) * 0.4) face = dy; } /* the first row of face: white brows or coal brows share a hat's letters */
      plan = headPlan({ hy: hy, ears: ears, perch: keep && S === 'viking', off: own.filter(function (q) { return (q >> 5) < face; }).map(function (q) { return q + fit * 32; }), eye: { t: E.t + fit, b: E.b + fit, l: E.l, r: E.r }, mouthB: F.mouth.length ? rowsOf(F.mouth).b + fit : E.b + fit + 2, skin: Object.keys(F.skin).map(function (q) { return +q + fit * 32; }), piece: piece, stage: stage }, bare); }
    if (topMemo.size > 300) topMemo.clear(); topMemo.set(k, plan); return plan; }
  function framesWithB(art, stage, itemIds, extraOv, cap, baseGo) { var h = art && art.hybrid, P = null;
    if (h && stage > 0 && !topBusy && TOPFIT[h.shape] && V.partDef && SPX.get(h.shape) && window[(SPX.get(h.shape).sprite || {}).g] && topParts(art).length) { topBusy = true; try { P = topPlan(art, stage); } finally { topBusy = false; } }
    if (!P) return framesWithBeard(art, stage, itemIds, extraOv, cap, baseGo);
    var a = Object.assign({}, art, { hybrid: P.hy }), worn = (itemIds && itemIds.length) || (extraOv && extraOv.length), k = Object.assign({}, a, KEYBG, { eyes: 'classic' });
    var real = framesWithBeard(a, stage, itemIds, extraOv, cap, baseGo), bare = framesWithBeard(k, stage, [], [], cap, null), full = worn ? framesWithBeard(k, stage, itemIds, extraOv, cap, baseGo) : bare, d0 = bare[0].data;
    return real.map(function (img, f) { if ((img.width || 32) !== 32) return img; var b = bare[f % bare.length].data, g = full[f % full.length].data, s = 0, best = 1e9, j, x, y, o;
      for (o = -2; o <= 2; o++) { var miss = Math.abs(o) * 0.1; for (j = 0; j < (P.eye.b + 3) * 32; j++) { var n = j + o * 32; if (isMark(j) || n < 0 || isMark(n)) continue; if (b[n * 4] !== d0[j * 4] || b[n * 4 + 1] !== d0[j * 4 + 1]) miss++; } if (miss < best) { best = miss; s = o; } }
      var M0 = bodyMask(b, P.ears ? [] : P.off, P.eye.t, s), M = M0.m, src = img.data, out = new Uint8ClampedArray(src), lay = new Uint8Array(1024), any = function (j) { return !onKey(b, j) || !onKey(g, j); };
      var put = function (j, c, i, v) { out[j * 4] = c[i]; out[j * 4 + 1] = c[i + 1]; out[j * 4 + 2] = c[i + 2]; out[j * 4 + 3] = 255; lay[j] = v; };
      for (j = 0; j < 928; j++) if (any(j)) for (o = 1; o < 32; o++) { x = j & 31; var L = x - o >= 0 && !any(j - o) ? j - o : x + o < 32 && !any(j + o) ? j + o : -1; if (L >= 0) { put(j, src, L * 4, 0); break; } } /* the background without the pet */
      var from = [], sy = 28, dropAt = {}; P.drop.forEach(function (r) { dropAt[r + s] = 1; }); for (y = 28; y >= 0; y--) { while (sy >= 0 && dropAt[sy]) sy--; from[y] = sy--; }
      var down = function (r) { for (var t = 28; t >= 0; t--) if (from[t] === r) return t; return -1; };
      for (y = 0; y < 29; y++) if (from[y] >= 0) for (x = 0; x < 32; x++) { var q = from[y] * 32 + x; if (M[q]) put(y * 32 + x, src, q * 4, 1); }
      var skc = '', cnt = {}, bc = 0; P.skin.forEach(function (q) { q += s * 32; if (q < 0 || q >= 928 || !M[q] || isInk(b, q)) return; var c = src[q * 4] + ',' + src[q * 4 + 1] + ',' + src[q * 4 + 2]; cnt[c] = (cnt[c] || 0) + 1; if (cnt[c] > bc) { bc = cnt[c]; skc = c; } });
      var up = s + P.drop.length, front = {}; if (P.ears) P.off.forEach(function (q) { [q, q - 1, q + 1, q - 32].forEach(function (n) { if (n + s * 32 >= 0 && M[n + s * 32]) front[n + up * 32] = 1; }); }); if (skc) { var skn = skc.split(',').map(Number); P.dome.forEach(function (q) { q += up * 32; if (q >= 0 && q < 928) put(q, skn, 0, 1); }); }
      var et = down(P.eye.t + s), eb = down(P.eye.b + s), topY = P.top + up + P.sink; if (topY < 1) topY = 1;
      P.px.forEach(function (p) { x = Math.round(P.cx + p.dx); y = topY + p.dy; if (x < 1 || x > 30 || y < 0 || y > 27) return; if (y >= et && y <= eb + 1 && x >= P.eye.l - 1 && x <= P.eye.r + 1) return; if (front[y * 32 + x]) return; put(y * 32 + x, p.c, 0, 2); });
      var edge = function (test, c, v) { var A = []; for (var j = 0; j < 928; j++) { if (lay[j]) continue; var x = j & 31; if ((x > 0 && test(j - 1)) || (x < 31 && test(j + 1)) || (j > 31 && test(j - 32)) || (j < 896 && test(j + 32))) A.push(j); } A.forEach(function (j) { put(j, c, 0, v); }); };
      edge(function (j) { return (lay[j] === 1 || lay[j] === 2) && !isInk(out, j); }, [26, 16, 32], 3); if (M0.gold) { var sea = new Uint8Array(1024), Q = [896, 927]; sea[896] = sea[927] = 1; /* from both sides: tall ears touch the top edge */ while (Q.length) { q = Q.pop(); [q - 1, q + 1, q - 32, q + 32].forEach(function (n) { if (n >= 0 && n < 928 && !sea[n] && !lay[n] && Math.abs((n & 31) - (q & 31)) <= 1) { sea[n] = 1; Q.push(n); } }); } /* the rim goes round the outside only, not into the gap between two ears */
        for (j = 0; j < 928; j++) if (!lay[j] && !sea[j]) lay[j] = 7; edge(function (j) { return lay[j] > 0 && lay[j] < 4; }, [255, 201, 60], 4); }
      if (worn) for (y = 0; y < 29; y++) if (from[y] >= 0) for (x = 0; x < 32; x++) { q = from[y] * 32 + x; if (!isMark(q) && !onKey(g, q) && (g[q * 4] !== b[q * 4] || g[q * 4 + 1] !== b[q * 4 + 1] || g[q * 4 + 2] !== b[q * 4 + 2])) put(y * 32 + x, src, q * 4, 5); }
      for (j = 0; j < 160; j++) if (isMark(j)) put(j, src, j * 4, 6);
      return Object.assign({}, img, { data: out }); }); }
  function framesWithBeard(art, stage, itemIds, extraOv, cap, baseGo) { var h = art && art.hybrid, who = spriteBeardWho(art, stage); /* a beard part on a sprite body, fitted to the sprite's own face */
    if (!who) return framesWithB0(art, stage, itemIds, extraOv, cap, baseGo);
    var a2 = who !== 'viking' ? art : Object.assign({}, art, { hybrid: Object.assign({}, h, { parts: h.parts.filter(function (q) { return !(q.sp === 'viking' && q.part === 'beard'); }) }) }); /* the rules' Viking wedge left out */
    var fr = framesWithB0(a2, stage, itemIds, extraOv, cap, baseGo), bare = (itemIds && itemIds.length) || (extraOv && extraOv.length) ? framesWithB0(a2, stage, [], [], cap, null) : null;
    var key = framesWithB0(Object.assign({}, a2, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }), stage, [], [], cap, null);
    return fr.map(function (img, f) { var F = spriteFace(h.shape, stage, f); if (!F) return img; var kd = key[f % key.length].data, best = 0, bs = -1;
      for (var dy = 0; dy <= 2; dy++) { var sc = 0; Object.keys(F.sil).forEach(function (q) { var j = +q + dy * 32; if (j < 1024 && !(kd[j * 4] === 255 && kd[j * 4 + 1] === 0 && kd[j * 4 + 2] === 255)) sc++; }); if (sc > bs) { bs = sc; best = dy; } }
      var out = Object.assign({}, img, { data: new Uint8ClampedArray(img.data) }); spriteBeard(out, F, bare ? bare[f % bare.length].data : null, best, who); return out; }); }
  function framesWithB0(art, stage, itemIds, extraOv, cap, baseGo) {
    if (art && !stage && art.rareHatch && art.rareHatch.kind === 'wrong-egg') art = Object.assign({}, art, { species: art.rareHatch.expected, hybrid:null, cross:null });
    if (art && art.hybrid && art.hybrid.shape === 'djpepe' && window.DjPepeSprite) return djDripSign(djHybFrames(art, stage, itemIds), art, stage, itemIds, extraOv);
    if (art && art.species === 'djpepe' && !art.hybrid && window.DjPepeSprite) return djDripSign(DjPepeSprite.frames(stage || 0, art.bgColor || '#2a3a2e', wizGearOf(itemIds), {}), art, stage, itemIds, extraOv);
    if (art && art.cross && art.cross.body && window.ContestSprite && ContestSprite.CROSS) return ContestSprite.CROSS.frames(art.cross, stage || 0, art.bgColor || '#14101e', wizGearOf(itemIds)); /* 1 OF 1 CROSS (branch allpets-crosses-1101 PREVIEW, inert: V2Rules.ACTIVATE_ONEOFONE_CROSS_BLOCK null) */
    if (art && window.ContestSprite && ContestSprite.SPECIES.indexOf(art.species) >= 0 && !art.hybrid) return contestFrames(art, stage, itemIds); /* contest eggs (branch contest-eggs, DRAFT; ContestSprite not loaded by any page yet = inert) */
    if (art && art.species === 'orangedragon' && !art.hybrid && window.DragonSprite) return DragonSprite.frames(stage || 0, (art && art.bgColor) || '#1b2430', wizGearOf(itemIds), {}); /* the ORANGE DRAGON 1 of 1 (inert: V2Rules.ACTIVATE_DRAGON_BLOCK null) */
    if (art && art.species === 'viking' && !art.hybrid && window.VikingSprite) return VikingSprite.frames(stage || 0, (art && art.bgColor) || '#1b2430', wizGearOf(itemIds), {}); /* the VIKING 1 of 1 (branch viking-1of1 PREVIEW, inert: V2Rules.ACTIVATE_VIKING_BLOCK null) */
    if (art && art.hybrid && art.hybrid.shape === 'viking' && window.VikingSprite) return vikHybFrames(art, stage, itemIds); /* VIKING-body hybrid: VikingSprite gear layer */
    if (art && art.species === 'groyper' && !art.hybrid && window.GroyperSprite) return GroyperSprite.frames(stage || 0, (art && art.bgColor) || '#2a3a2e', wizGearOf(itemIds), {}); /* player GROYPER (PREVIEW, inert: none exist while V2Rules.ACTIVATE_GROYPER_BLOCK is null) */
    if (art && art.hybrid && art.hybrid.shape === 'groyper' && window.GroyperSprite) return gpHybFrames(art, stage, itemIds); /* GROYPER-body hybrid: GroyperSprite gear layer */
    if (art && art.species === 'rabbit' && !art.hybrid && window.RabbitSprite) return RabbitSprite.frames(stage || 0, (art && art.bgColor) || '#2a3a2e', wizGearOf(itemIds), {}); /* player THE WHITE RABBIT (branch whiterabbit-community PREVIEW, inert: none exist) */
    if (art && art.hybrid && art.hybrid.shape === 'rabbit' && window.RabbitSprite) return wrHybFrames(art, stage, itemIds); /* RABBIT-body hybrid: RabbitSprite gear layer */
    if (art && art.species === 'homer' && !art.hybrid && window.HomerSprite) return HomerSprite.frames(stage || 0, (art && art.bgColor) || '#2a3a2e', wizGearOf(itemIds), {}); /* player HOMER PEPE (branch homerpepe-community PREVIEW, inert: none exist) */
    if (art && art.hybrid && art.hybrid.shape === 'homer' && window.HomerSprite) return hpHybFrames(art, stage, itemIds); /* HOMER-body hybrid: HomerSprite gear layer */
    if (art && art.species === 'funtrump' && !art.hybrid && window.FuntrumpSprite) return ftPetFrames(art, stage, itemIds); /* player FUNTRUMP (branch funtrump-community, inert: none exist) */
    if (art && art.hybrid && art.hybrid.shape === 'funtrump' && window.FuntrumpSprite) return ftHybFrames(art, stage, itemIds); /* FUNTRUMP-body hybrid: FuntrumpSprite gear layer */
    if (art && art.species === 'kek' && !art.hybrid && window.KekSprite) return kekPetFrames(art, stage, itemIds); /* player Lord Kek (gated, after his Cold Storage) */
    if (art && art.hybrid && art.hybrid.shape === 'kek' && window.KekSprite) return kekHybFrames(art, stage, itemIds); /* Kek-BODY hybrid: KekSprite gear layer (PetCore has no Kek anchors) */
    if (art && art.hybrid && art.hybrid.shape === 'wizard' && window.WizardSprite) return wizardHybridFrames(art, stage, itemIds, extraOv); /* Wizard-bodied hybrid (wizard-hybrids branch) */
    if (art && art.species === 'wizard' && !art.hybrid && window.WizardSprite) return wizardPetFrames(art, stage, itemIds, extraOv); /* player Bitcoin Wizard (Cold Storage rules): blue palette, own sprite */
    var GX = art && SPX.get(art.hybrid ? art.hybrid.shape : art.species), GS = GX && GX.sprite && GX.sprite.draw && window[GX.sprite.g]; /* species-registry: a NEW pet with its own sprite needs no code here */
    if (GS && !art.hybrid && GS.frames) return GS.frames(stage || 0, art.bgColor || '#2a3a2e', wizGearOf(itemIds), {});
    if (GS && art.hybrid && GX.sprite.hybGear !== false) return sprHybFrames(art, stage, itemIds, GS, sprPal(GS, GX.sprite.pal));
    var fb = framesWith0(art, stage, itemIds, extraOv, cap, baseGo), k = (extraOv || []).indexOf('v2-black-eye'), off = DOGE_SHINER[stage];
    if (k < 0 || !art || art.species !== 'doge' || !off) return fb;
    var ov2 = extraOv.slice(); ov2.splice(k, 1); var fa = framesWith0(art, stage, itemIds, ov2, cap, baseGo);
    return fb.map(function (f, n) { var A = fa[n] ? fa[n].data : f.data, B = f.data, d = new Uint8ClampedArray(A), x, y;
      for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { var i = (y * 32 + x) * 4; if (A[i] === B[i] && A[i + 1] === B[i + 1] && A[i + 2] === B[i + 2]) continue;
        var X = x + off[0], Y = y + off[1]; if (X < 0 || Y < 0 || X > 31 || Y > 31) continue; var j = (Y * 32 + X) * 4;
        d[j] = B[i]; d[j + 1] = B[i + 1]; d[j + 2] = B[i + 2]; d[j + 3] = 255; }
      return Object.assign({}, f, { data: d }); }); }
  /* naka-flag-fix 2026-10-20 (display only, owner): side-brim caps point the way the species faces. The McDonald's visor's brim is drawn to the right;
   * species that face LEFT (Nakamoto: bun at the back, on the right; Doge: snout left) wear a mirrored copy. Applies to every pet of that species
   * (hybrids use their body-shape species); front-facing and right-facing species are unchanged. */
  /* rarity-sort 2026-10-20 (owner): every side-brim cap follows the same rule (bill / brim drawn to one side): mirrored on left-facers, right-facers unchanged. */
  var BRIM_SIDE = { 'mcd-visor': 1, 'based-cap': 1, 'smug-cap': 1, 'v2-kevin-hat': 1, 'v2-dodo-newsboy': 1, 'v2-chud-hat': 1 };
  function facedId(id, art) { if (!BRIM_SIDE[id] || !art) return id; var sp = art.hybrid ? art.hybrid.shape : art.species; if (FACING[sp] !== 'left') return id; /* sprite-fixes V2Render.FACING (shared table) */
    var fid = id + '~faceL', d = BonusGear.DEFS[id]; if (!BonusGear.DEFS[fid] && d && d.map) { BonusGear.DEFS[fid] = Object.assign({}, d, { map: d.map.map(function (r) { return r.split('').reverse().join(''); }) }); if (HAT_SIT[id] != null) HAT_SIT[fid] = HAT_SIT[id]; }
    return BonusGear.DEFS[fid] ? fid : id; }
  /* naka-flag-fix 2026-10-20 (display only, owner): a back flag (at:'banner', pole on the left, cloth to its right at the top) was hidden behind wide
   * heads + headwear (e.g. Nakamoto Adult in a McDonald's visor). General rule for every pet: if any cloth pixel of the flag would be hidden by the pet or
   * its gear in any frame, slide the pet (body + all other gear, background stays put) right by the smallest step that shows the whole cloth (pole at
   * x 1, else x 0), never past x 30; if no step clears it fully, the step that hides the fewest cloth pixels. Pets whose flag already shows are unchanged. */
  function framesWith0(art, stage, itemIds, extraOv, cap, baseGo) {
    var full = framesWithCore(art, stage, itemIds, extraOv, cap, baseGo);
    if (!art || stage < 1 || !full.length || (art.species === 'kek' || art.species === 'wizard' || art.species === 'funtrump' || art.species === 'homer' || art.species === 'rabbit' || art.species === 'groyper' || art.species === 'viking' || art.species === 'orangedragon')) return full;
    var ids = (itemIds || []).map(function (id) { return V.resolveItem ? V.resolveItem(id) : id; }), all = ids.concat(extraOv || []), ban = null;
    all.forEach(function (id) { var it = V.GEAR_BY_ID[id], d = BonusGear.DEFS[(it && it.id) || id]; if (d && d.at === 'banner' && d.map) ban = (it && it.id) || id; });
    if (!ban) return full;
    var BN = BonusGear.DEFS[ban].map, W = BN[0].length, y0 = Math.max(0, 28 - BN.length + 1), C = BonusGear.COLORS, cloth = [], r, c;
    for (r = 0; r < BN.length && BN[r].length > 1; r++) for (c = 1; c < BN[r].length; c++) if (BN[r][c] !== '.') cloth.push([c, y0 + r, BN[r][c]]);
    var hexc = function (k) { var h = String(C[k] || '#000000').replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    var sp = PetCore.SPECIES.filter(function (s) { return s.id === art.species; })[0], key = Object.assign({}, art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' });
    var px0 = Math.max(1, BonusGear.anchors(PetCore.render(key, { stage: stage, frame: 0, gearOverride: {} }), PetCore.render(key, { stage: stage, frame: 0, gearOverride: {} }), sp || PetCore.SPECIES[0]).minX - 2);
    var hidden0 = 0; full.forEach(function (img) { var n = 0; cloth.forEach(function (q) { var x = px0 + q[0], i = (q[1] * 32 + x) * 4, k = hexc(q[2]); if (x < 32 && (img.data[i] !== k[0] || img.data[i + 1] !== k[1] || img.data[i + 2] !== k[2])) n++; }); hidden0 = Math.max(hidden0, n); });
    if (!hidden0) return full;
    var rest = all.filter(function (id) { var it = V.GEAR_BY_ID[id]; return ((it && it.id) || id) !== ban; }), restIds = (itemIds || []).filter(function (id) { return rest.indexOf(V.resolveItem ? V.resolveItem(id) : id) >= 0; }), restOv = (extraOv || []).filter(function (id) { return rest.indexOf(id) >= 0; });
    var km = framesWithCore(key, stage, restIds, restOv, cap, baseGo), KB = [255, 0, 255];
    var fg = km.map(function (img) { var m = new Uint8Array(1024), i; for (i = 0; i < 1024; i++) m[i] = Math.abs(img.data[i * 4] - KB[0]) + Math.abs(img.data[i * 4 + 1] - KB[1]) + Math.abs(img.data[i * 4 + 2] - KB[2]) > 40 ? 1 : 0; return m; });
    var maxX = -1; fg.forEach(function (m) { for (var i = 0; i < 1024; i++) if (m[i]) maxX = Math.max(maxX, i % 32); });
    var best = null; [1, 0].forEach(function (bx) { for (var dx = 1; dx <= 30 - maxX; dx++) { var n = 0; fg.forEach(function (m) { var h = 0; cloth.forEach(function (q) { var x = bx + q[0] - dx; if (x >= 0 && x < 32 && m[q[1] * 32 + x]) h++; }); n = Math.max(n, h); });
      if (!best || n < best.n) best = { n: n, dx: dx, bx: bx }; if (!n) break; } });
    /* naka-combined 2026-10-20 (owner: "do whatever looks best"): wide pets (Doge, hybrids on wide bodies) whose cloth stays over a quarter hidden even after the
     * best slide get the flag drawn IN FRONT of the pet, unslid (pole at its usual spot). Only in that case; pets whose flag already shows are unchanged. */
    if ((best ? best.n : hidden0) * 4 > cloth.length) { /* on top of the normal render (flag already behind), so every other piece keeps its place */
      var cyMax = cloth.reduce(function (m2, q) { return Math.max(m2, q[1]); }, 0);
      return full.map(function (img, f) { var out = Object.assign({}, img, { data: new Uint8ClampedArray(img.data) }); BonusGear.apply(ban, out, { minX: 0, maxX: 31, minY: 0, maxY: 31, bannerX: px0, isSil: function (x2, y2) { return y2 > cyMax + 1; } }, f); return out; }); }
    if (!best || best.n >= hidden0) return full;
    var real = framesWithCore(art, stage, restIds, restOv, cap, baseGo), dx = best.dx;
    return real.map(function (img, f) { var bg = PetCore.render(art, { stage: stage, frame: f, bgOnly: true }).data, m = fg[f], d = new Uint8ClampedArray(bg), sm = new Uint8Array(1024), x, y;
      for (y = 0; y < 32; y++) for (x = dx; x < 32; x++) { var j = y * 32 + x - dx; if (!m[j]) continue; var i = y * 32 + x; sm[i] = 1; d[i * 4] = img.data[j * 4]; d[i * 4 + 1] = img.data[j * 4 + 1]; d[i * 4 + 2] = img.data[j * 4 + 2]; d[i * 4 + 3] = 255; }
      var out = Object.assign({}, img, { data: d }), a = { minX: 0, maxX: 31, minY: 0, maxY: 31, bannerX: best.bx, bannerBehind: true, isSil: function (x2, y2) { return x2 >= 0 && y2 >= 0 && x2 < 32 && y2 < 32 && !!sm[y2 * 32 + x2]; } };
      BonusGear.apply(ban, out, a, f); return out; }); }
  /* sprite-leftovers 2026-10-20 (owner): held cards and signs (any held piece whose map is a closed rectangle: Rare Pepe card, Satoshi Card, tickets,
   * Join us sign...) are drawn LAST, after headwear, face pieces and their ink outlines, so nothing of the pet or its other gear covers them. */
  function isBoard(id) { var d = BonusGear.DEFS[id], m = d && d.map; if (!m || !m.length || !/^hand/.test(d.at || '')) return false; var w = m[0].length, h = m.length;
    return m[0].indexOf('.') < 0 && m[h - 1].indexOf('.') < 0 && m.every(function (r) { return r.charAt(0) !== '.' && r.charAt(w - 1) !== '.'; }); }
  /* ...and they sit just outside the body: the board's own edge stops one pixel short of the pet's outline, so its ink frame lands ON the pet's outline
   * (one shared line) instead of the pet's outline running over the card's edge. Only as far as the canvas allows. */
  function boardOut(id, fa) { var d = BonusGear.DEFS[id], w = d.map[0].length, k; /* keeps a 1px margin for the board's ink at the canvas edge */
    if (d.at === 'handL') { k = Math.min(2, fa.minX - w + 2 - 1); return k > 0 ? Object.assign({}, fa, { minX: fa.minX - k }) : fa; }
    k = Math.min(2, 30 - (fa.maxX - 1 + w - 1)); return k > 0 ? Object.assign({}, fa, { maxX: fa.maxX + k }) : fa; }
  var Z_ORDER = ['back', 'body', 'feet', 'hand', 'head', 'face'];
  function zOf(id) { return isBoard(id) ? Z_ORDER.length : Z_ORDER.indexOf((V.GEAR_BY_ID[id] || BonusGear.DEFS[id] || {}).slot); }
  var VIKING_BEARD_KEEP = { dodo: 1, snibby: 1, sarutobi: 1, mumu: 1, wizard: 1 }; /* the fitted beard does not read on these faces (Dodo in profile, Snibby's bar mouth, Sarutobi's and Mumu's orange muzzles): they keep the rules' beard */ /* bodies that keep the rules' pasted Viking beard (the fitted one does not read there) */
  function vikingBeardFits(art, stage) { var h = art && art.hybrid; if (!h || !Array.isArray(h.parts) || stage < 1) return false; if (!h.parts.some(function (q) { return q.sp === 'viking' && q.part === 'beard'; })) return false;
    if (h.parts.some(function (q) { return (q.sp === 'chud' || q.sp === 'chad') && q.part === 'beard'; })) return false; return !VIKING_BEARD_KEEP[h.shape]; }
  function framesWithCore(art, stage, itemIds, extraOv, cap, baseGo) {
    itemIds = (itemIds || []).map(function (id) { return V.resolveItem ? V.resolveItem(id) : id; }); 
    if (art) { var roots0 = V.hybridRoots ? V.hybridRoots(art.hybrid ? art.hybrid.key : art.species) : [art.species], LK = V.SPECIES_LOCK || { 'lenny-monocle': { sp: 'lenny' } }; /* species-locked pieces (Lenny monocle; KEVIN name tag) never draw on other species */
      if (art.hybrid) itemIds = itemIds.filter(function (id) { return id !== 'wizard-hat'; }); /* hat rule: hybrids wear parents' ★ pieces except the hat (Wizard Hat included) */
      itemIds = itemIds.filter(function (id) { var L = LK[id]; return !L || roots0.indexOf(L.sp) >= 0 || (L.from != null && V.eligBlock && (V.eligBlock() || 0) < L.from); }); } /* retired ids (Heart crown, swan mask, Laser eyes) render as their current item */
    var go = Object.assign({}, baseGo || {}), ov = (extraOv || []).slice(); /* baseGo: optional gear override that must actually be drawn */
    /* VIKING BEARD = CHAD'S BEARD SHAPE (Dec 3 2026, Jake: "horns works beard doesn't ... it could replace Chad's beard"; display only, the plan/replay keep the part):
     * the rules paste a fixed wedge over the mouth that fits no face. On bodies where the fitted beard reads (vikingBeardFits) the wedge is left out of the
     * hybrid's picture and the fitted beard (drawBeard, Chad's shape) is drawn in Ragnar's ginger with his two beaded braids. */
    var vkBeard = vikingBeardFits(art, stage);
    if (vkBeard) { art = Object.assign({}, art, { hybrid: Object.assign({}, art.hybrid, { parts: art.hybrid.parts.filter(function (q) { return !(q.sp === 'viking' && q.part === 'beard'); }) }) }); if (ov.indexOf('v2-chud-beard') < 0 && (itemIds || []).indexOf('v2-chud-beard') < 0) ov.push('v2-chud-beard'); }
    /* Chud's beard as a HYBRID PART (Oct 22 2026): a hybrid with part {sp:'chud', part:'beard'} gets the fitted beard drawn on its own face (same drawBeard as the old gear) */
    if (art && art.hybrid && Array.isArray(art.hybrid.parts) && art.hybrid.parts.some(function (q) { return (q.sp === 'chud' || q.sp === 'chad') && q.part === 'beard'; }) && !((V.BEARD_EXCLUDE || {})[art.hybrid.shape]) && !((V.BEARD_PART_EXCLUDE || {})[art.hybrid.shape]) && ov.indexOf('v2-chud-beard') < 0 && (itemIds || []).indexOf('v2-chud-beard') < 0) ov.push('v2-chud-beard');
    (itemIds || []).forEach(function (id) { var it = V.GEAR_BY_ID[id]; if (!it) return; if (it.src === 'core' && !CORE_OVERLAY[id]) go[it.coreSlot] = it.id; else { if (CORE_OVERLAY[id] && !BonusGear.DEFS[id]) BonusGear.DEFS[id] = CORE_OVERLAY[id]; ov.push(it.id); } });
    stage = Math.max(0, stage); var F = window.V2Fit;
    // Fit pass (2026-10-14): base-game capes + armour are drawn by V2Fit (flowing capes behind the body; armour in the torso box), not pet-core
    var fitCape = null, fitArmor = null;
    if (F && stage > 0) { ov.forEach(function (id) { if (F.isCape(id)) fitCape = id; }); if (go.cape && F.isCape(go.cape)) { if (!fitCape) fitCape = go.cape; delete go.cape; }
      if (go.armor) { fitArmor = PetCore.ARMORS.filter(function (x) { return x.id === go.armor; })[0] || null; if (fitArmor) delete go.armor; } }
    if (fitCape) ov = ov.filter(function (id) { return !F.isCape(id); });
    /* gear-fit 2026-11-03 (display only): Laser-eye beams run from the eyes to the canvas edges, so under shades / a visor / a mask they stuck out of the
     * lens sides as a stray red bar across the face (Lulu #228). Eyewear that covers the eyes hides the beams (frames drawn with classic eyes). */
    var lzr = art && art.eyes === 'laser' && ov.some(function (id) { var d0 = BonusGear.DEFS[id]; return d0 && d0.v2eye && /^(glasses|visor|mask)$/.test(d0.v2eye.s); }), artF = lzr ? Object.assign({}, art, { eyes: 'classic' }) : art;
    var fr = art.hybrid ? V.hybridFrames(artF, { stage: stage, gearOverride: go, gearCap: cap }) : PetCore.renderFrames(artF, { stage: stage, gearOverride: go, gearCap: cap }); // hybrids: assembled art + badge
    if ((ov.length || fitCape || fitArmor) && stage > 0) { var sp = PetCore.SPECIES.filter(function (s) { return s.id === art.species; })[0];
      var key = Object.assign({}, art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }, art.eyes === 'laser' ? { eyes: 'classic' } : {}), eyes = Object.assign({}, key, { eyes: 'star' }), KB = [255, 0, 255]; /* sprite-fixes 2026-10-20: gear anchors are measured on a laser-free key (Laser-eye beams run to the canvas edges and used to stretch the silhouette: headset bar, feet, held pieces, hoodie off the edge); the drawn frames keep their lasers */
      var order = ['back', 'body', 'feet', 'hand', 'head', 'face']; // z-order: cape (behind) < outfit/armour < feet < held < headwear < face
      ov.sort(function (a, b) { return zOf(a) - zOf(b); }); /* sprite-leftovers 2026-10-20 (owner): flat held boards (cards, signs, tickets) go in front of everything */
      var minYTop = Math.min.apply(null, fr.map(function (_, f) { var o = { stage: stage, frame: f, gearOverride: {} }; return BonusGear.anchors(PetCore.render(key, o), eyeRender(eyes, o), sp).minY; }));
      /* sprite-fixes 2026-10-20 (rigid bounce): worn pieces on the head, face and body are drawn ONCE on frame 0 and then moved with the body's own bounce
       * (the shift that maps the bare frame onto frame 0), so they bob with the pet and keep their exact shape on every frame instead of being re-fitted per
       * frame (Obsidian armour not bobbing / reshaping, face pieces not following the 1px bounce, KEVIN/Lenny Mythic outfits flickering, Mythic tags and bands
       * stuck in place). Capes (sway), held pieces, footwear (planted) and Beam eyes (intended flicker) keep their per-frame drawing. */
      var RIGID_SLOT = { head: 1, face: 1, body: 1 }, RIGID_SKIP = { 'beam-eyes': 1 }, rigidD = {}, bare0 = null, feetKeep = {};
      function isRigid(id) { if (/^fit:/.test(id)) return true; var d2 = BonusGear.DEFS[id] || {}, s2 = (V.GEAR_BY_ID[id] || d2).slot; return (!!RIGID_SLOT[s2] || !!d2.v2eye) && !RIGID_SKIP[id]; } /* sprite-leftovers: pieces traced on the eyes (monocle on a chain, a held item) bob with the face too */
      function bounceDy(bd2) { if (!bare0) return null; var best = null; for (var s3 = -2; s3 <= 2; s3++) { var m3 = 0; for (var y3 = 0; y3 < 28; y3++) for (var x3 = 0; x3 < 32; x3++) { var Y3 = y3 - s3, i3 = (y3 * 32 + x3) * 4; if (Y3 < 0 || Y3 > 31) { if (bd2[i3] !== 255 || bd2[i3 + 2] !== 255) m3++; continue; } var j3 = (Y3 * 32 + x3) * 4; if (bd2[i3] !== bare0[j3] || bd2[i3 + 1] !== bare0[j3 + 1] || bd2[i3 + 2] !== bare0[j3 + 2]) m3++; } if (!best || m3 < best[1]) best = [s3, m3]; } return best[1] <= 40 ? best[0] : null; }
      function grab(before, after) { var out = []; for (var p3 = 0; p3 < 1024; p3++) { var i4 = p3 * 4; if (before[i4] !== after[i4] || before[i4 + 1] !== after[i4 + 1] || before[i4 + 2] !== after[i4 + 2] || before[i4 + 3] !== after[i4 + 3]) out.push(p3, after[i4], after[i4 + 1], after[i4 + 2], after[i4 + 3]); } return out; }
      function paste(dst, L3, dy3) { for (var q3 = 0; q3 < L3.length; q3 += 5) { var y5 = ((L3[q3] / 32) | 0) + dy3; if (y5 < 0 || y5 > 31) continue; var i5 = (y5 * 32 + L3[q3] % 32) * 4; dst[i5] = L3[q3 + 1]; dst[i5 + 1] = L3[q3 + 2]; dst[i5 + 2] = L3[q3 + 3]; dst[i5 + 3] = L3[q3 + 4]; } }
      fr.forEach(function (img, f) { var o = { stage: stage, frame: f, gearOverride: {} }, bare = PetCore.render(key, o); var a = BonusGear.anchors(bare, eyeRender(eyes, o), sp); a.minYTop = minYTop; a.chadBeard = art.hybrid && (art.hybrid.parts || []).some(function (p) {return p.sp === 'chad' && p.part === 'beard';}); a.vikingBeard = !!vkBeard; a.spId = art.species; a.stage = stage;
        if (go.crown && CROWN_LIFT[art.species]) { try { var cOn = PetCore.render(key, { stage: stage, frame: f, gearOverride: { crown: go.crown } }).data, cOff = PetCore.render(key, { stage: stage, frame: f, gearOverride: {} }).data; shiftPaint(img, cOn, cOff, CROWN_LIFT[art.species], art.species === 'peepo'); } catch (eC) {} }
        if (go.band && BROW[art.species]) { try { var bOn = PetCore.render(key, { stage: stage, frame: f, gearOverride: { band: go.band } }).data, bOff = PetCore.render(key, { stage: stage, frame: f, gearOverride: {} }).data; var cols = [], bp, bi, tally = {}; for (bp = 0; bp < 1024; bp++) { bi = bp * 4; if (bOn[bi] === bOff[bi] && bOn[bi + 1] === bOff[bi + 1] && bOn[bi + 2] === bOff[bi + 2]) continue; var ck = bOn[bi] + ',' + bOn[bi + 1] + ',' + bOn[bi + 2]; tally[ck] = (tally[ck] || 0) + 1; cols.push(ck); img.data[bi] = bOff[bi]; img.data[bi + 1] = bOff[bi + 1]; img.data[bi + 2] = bOff[bi + 2]; }
          if (cols.length) { var win = Object.keys(tally).sort(function (p, q) { return tally[q] - tally[p]; })[0].split(',').map(Number), yB = Math.max(0, a.minY), xb; for (xb = 0; xb < 32; xb++) if (a.isSil(xb, yB)) paintHex(img, xb, yB, win); } } catch (eB) {} }
        if (f === 0) bare0 = bare.data; var fdy = f === 0 ? 0 : bounceDy(bare.data);
        function rigidDraw(id, draw) { if (f > 0 && fdy != null && rigidD[id]) { paste(img.data, rigidD[id], fdy); return; } var kb = isKnotBand(id) && FACING[art.species] === 'right', snap = (f === 0 && isRigid(id)) || kb ? new Uint8ClampedArray(img.data) : null; draw(); if (kb) knotToBack(img.data, snap, a); if (snap && f === 0 && isRigid(id)) rigidD[id] = grab(snap, img.data); }
        var geared = PetCore.render(key, { stage: stage, frame: f, gearOverride: go, gearCap: cap }), gd = geared.data, bd = bare.data;
        a.isFg = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return false; var i = (y * 32 + x) * 4; return a.isSil(x, y) || Math.abs(gd[i] - KB[0]) + Math.abs(gd[i + 1] - KB[1]) + Math.abs(gd[i + 2] - KB[2]) > 40; };
        var arm = PetCore.render(key, { stage: stage, frame: f, gearOverride: { armor: 'gold' } }).data; // where pet-core puts armour (face-safe torso seed)
        a.armorAt = function (x, y) { var i = (y * 32 + x) * 4; return arm[i] !== bd[i] || arm[i + 1] !== bd[i + 1] || arm[i + 2] !== bd[i + 2]; };
        a.bareAt = function (x, y) { var i = (y * 32 + x) * 4; return bd[i] + ',' + bd[i + 1] + ',' + bd[i + 2]; };
        var fpr = PetCore.render(key, { stage: stage, frame: f, gearOverride: {}, faceProbe: true }).data; /* marked face skin (Sarutobi small maps, 2026-10-16): armour/outfits never cover it */
        a.isFaceSkin = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return false; var i = (y * 32 + x) * 4; return fpr[i] === 255 && fpr[i + 1] === 0 && fpr[i + 2] === 254; };
        a.isGear = function (x, y) { var i = (y * 32 + x) * 4; return gd[i] !== bd[i] || gd[i + 1] !== bd[i + 1] || gd[i + 2] !== bd[i + 2]; };
        if (fitCape) { F.cape(img, a, fitCape, f); capeDrape(img, a, fitCape, new Uint8ClampedArray(img.data)); } else if (ov.indexOf('wiz-star-cloak') >= 0 && a.spId !== 'wizard') capeDrape(img, a, null, new Uint8ClampedArray(img.data), STAR_CLOAK);
        if (fitArmor) rigidDraw('fit:' + fitArmor.id, function () { F.armor(img, a, fitArmor); });
        // headwear redo (2026-10-14): headwear never hides the eyes. Snapshot before the first head piece, restore the eye pixels after the last one
        // (face pieces such as shades come after and may still cover them).
        var eyePx = [].concat(a.eyeL ? a.eyeL[2] : [], a.eyeR ? a.eyeR[2] : []), headSnap = null, slotOf = function (id) { return (V.GEAR_BY_ID[id] || BonusGear.DEFS[id] || {}).slot; };
        function restoreEyes() { if (!headSnap) return; eyePx.forEach(function (q) { var i = (q[1] * 32 + q[0]) * 4; img.data[i] = headSnap[i]; img.data[i + 1] = headSnap[i + 1]; img.data[i + 2] = headSnap[i + 2]; }); headSnap = null; }
        ov.forEach(function (id) { if (slotOf(id) === 'head' && !headSnap) headSnap = new Uint8ClampedArray(img.data); else if (slotOf(id) !== 'head' && headSnap) restoreEyes();
          try { var d = BonusGear.DEFS[id], it = V.GEAR_BY_ID[id] || {}, feetSnap = slotOf(id) === 'feet' ? new Uint8ClampedArray(img.data) : null;
          rigidDraw(id, function () { if (RIDES[id] && !RIDE_OWN[art.species] && drawRide(img, a, id)) return; if (id === 'dj-headphones' && drawStudioPhones(img, a)) return; if (id === 'dj-flat-cap') { if (!BonusGear.DEFS['dj-flat-cap~v2']) BonusGear.DEFS['dj-flat-cap~v2'] = Object.assign({}, BonusGear.DEFS['dj-flat-cap'], { dy: 2, map: FLAT_CAP }); id = 'dj-flat-cap~v2'; d = BonusGear.DEFS[id]; }
          if (F && it.slot === 'body' && d && d.map && d.at === 'chest' && !d.fitSil) F.outfit(img, a, d.map, BonusGear.COLORS); else if (isV2Face(id)) drawFace(id, img, faceSpots(bare, a, art.species), a); else if (d && d.at === 'mouth' && d.map && d.slot !== 'face') drawMouthHeld(d, img, faceSpots(bare, a, art.species), a); else if (d && d.v2snug) drawSnugBeanie(img, a); else if (d && d.kind === 'band' && d.at === 'head' && d.map && (BROW[a.spId] ? drawBrowBand(img, a, d, BROW[a.spId]) : bandLikeRed(img, key, stage, f, bare, d))) { /* brow, or the red headband footprint */ } else if (d && d.v2eye && drawEyeGear(img, a, d, d.v2eye.s === 'ninja' ? faceSpots(bare, a, art.species) : null) !== false) { /* traced */ } else { var fid = facedId(id, art), fa, placed = a.spId === 'peepo' ? placePeepoHead(fid, a) : null;
            if (!placed && BonusGear.DEFS[fid] && BonusGear.DEFS[fid].at === 'head' && (a.spId === 'sarutobi' || a.spId === 'wojak' || a.spId === 'mumu')) { var hd = BonusGear.DEFS[fid], fa0 = fitAnchors(fid, a), hh = hd.map ? hd.map.length : 0, htop = fa0.minY - hh + 1 + (hd.dy || 0); /* gear-sprites 2026-11-22: shrink a hat only when it would leave the canvas, and only as much as needed (a fixed 58%/85% shrink turned hats into smudges and broke lettering) */ if (hh && htop < 0) { var tid = placeScaled(fid, Math.max(0.6, (hh + htop) / hh)); if (tid) fid = tid; } }
            fa = placed ? placed.a : fitAnchors(fid, a); if (placed) fid = placed.id; if (isBoard(fid)) fa = boardOut(fid, fa); else fa = inFrame(fid, fa); var nk = neckFit(fid, fa), nkSnap = null; if (nk) { fid = nk.id; fa = nk.a; } if (nk || isNeckFront(fid)) nkSnap = new Uint8ClampedArray(img.data); BonusGear.apply(fid, img, fa, f); if (nkSnap) onBodyOnly(img, nkSnap, fa); } if (d && d.v2cig && ov.indexOf('v2-wojak-cig') < 0) { restoreEyes(); drawFace(d.v2cig, img, faceSpots(bare, a, art.species), a); } }); if (feetSnap) { var fL = grab(feetSnap, img.data); (feetKeep[id] = feetKeep[id] || [])[f] = { L: fL, n: fL.length / 5, bare: bd, post: new Uint8ClampedArray(img.data), img: img }; } } catch (e) {} }); restoreEyes(); injureAfter(img, a); });
      plantFeet(feetKeep); }
    return fr;
  }
  /* sprite-qa 2026-11-24 (display only): footwear is planted, drawn per frame. On a Mythic Dodo the fit lost the second shoe on frames 0 and 3 (one shoe
   * blinked on and off in every GIF, 27 footwear pieces). When a frame drew clearly fewer shoe pixels than the fullest frame and the ground rows under the
   * shoes are the same bare pixels (the Dodo squats on those frames, hiding its legs), the fullest frame's shoes are copied in, only where nothing drawn after the shoes (held items, faces) has painted. */
  function plantFeet(keep) { Object.keys(keep).forEach(function (id) { var L = keep[id], best = null, f, q;
    for (f = 0; f < L.length; f++) if (L[f] && (!best || L[f].n > best.n)) best = L[f];
    if (!best || best.n < 6) return; var y0 = 0; for (q = 0; q < best.L.length; q += 5) y0 = Math.max(y0, ((best.L[q] / 32) | 0) + 1); /* the ground under the shoes */
    for (f = 0; f < L.length; f++) { var t = L[f]; if (!t || t === best || t.n >= 0.8 * best.n) continue; var same = true;
      for (var i = y0 * 128; i < 4096 && same; i++) if (t.bare[i] !== best.bare[i]) same = false; if (!same) continue;
      var D = t.img.data; for (q = 0; q < best.L.length; q += 5) { var j = best.L[q] * 4; if (D[j] !== t.post[j] || D[j + 1] !== t.post[j + 1] || D[j + 2] !== t.post[j + 2]) continue; D[j] = best.L[q + 1]; D[j + 1] = best.L[q + 2]; D[j + 2] = best.L[q + 3]; D[j + 3] = best.L[q + 4]; } } }); }
  /* Counterparty logo override (2026-10-14): pet-core's 'xcp' / 'bxmix' backgrounds draw a 5x5 X-in-a-circle glyph.
   * v2 swaps it for the real Counterparty mark (infinity loop, from counterparty.io/favicon.svg) as a 9x5 pixel infinity glyph, same tint, same
   * 10px grid. pet-core.js is untouched; only pets hatched at/after the cutoff are repainted, so pre-cutoff pets look exactly like live. */
  var OLD_XCP = ['.###.', '#.#.#', '##.##', '#.#.#', '.###.'], CP_LOGO = ['.##...##.', '#..#.#..#', '#...#...#', '#..#.#..#', '.##...##.'];
  function cpHex(c) { c = String(c || '#000000').replace('#', ''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }
  function cpMix(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function cpLogo(img, art) { var bg = art && art.background; if (bg !== 'xcp' && bg !== 'bxmix') return img;
    var base = cpHex(art.bgColor), ink = cpMix(base, [0x33, 0xd6, 0xff], 0.22), d = new Uint8ClampedArray(img.data), x, y;
    function is(i, c) { return d[i] === c[0] && d[i + 1] === c[1] && d[i + 2] === c[2]; } function put(i, c) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; }
    for (var cy = 0; cy < 32; cy += 10) for (var cx = 0; cx < 32; cx += 10) { if (bg === 'bxmix' && !((cx / 10 + cy / 10) % 2)) continue;
      for (y = 0; y < 5; y++) for (x = 0; x < 5; x++) { var X = cx + 2 + x, Y = cy + 2 + y, i = (Y * 32 + X) * 4; if (X < 32 && Y < 32 && OLD_XCP[y].charAt(x) === '#' && is(i, ink)) put(i, base); }
      for (y = 0; y < 5; y++) for (x = 0; x < 9; x++) { var X2 = cx + x, Y2 = cy + 2 + y, j = (Y2 * 32 + X2) * 4; if (X2 < 32 && Y2 < 32 && CP_LOGO[y].charAt(x) === '#' && is(j, base)) put(j, ink); } }
    return Object.assign({}, img, { data: d }); }
  /* Hotfix 2 (2026-10-14): first-load freeze. worn(w, id) = V.wornOf via a per-world index (a replayed world is cached and not mutated
   * by the UI); petFrames results are cached by pet look (id, stage, worn gear, black eye, crown, art), so re-renders / sort toggles reuse
   * them; lazy(c, make[, still]) draws a grid sprite only when its canvas scrolls near the screen. */
  var wornIx = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function worn(w, id) { if (!wornIx || !w || !w.items) return V.wornOf(w, id); var ix = wornIx.get(w);
    if (!ix) { ix = {}; Object.keys(w.items).forEach(function (k) { var g = w.items[k]; if (g.on != null) (ix[g.on] = ix[g.on] || []).push(g); }); wornIx.set(w, ix); }
    return (ix[id] || []).slice(); }
  /* gear-show (Jake Nov 28 2026: "all my pets are covered with gear i didnt put on", display only): the player can hide gear slots from view on this
   * device (like "hide helmet" in the big RPGs). localStorage 'xcpets-gear-show' = { hide: { head: 1, feet: 1, ... } } or { hide: { all: 1 } }.
   * The pieces stay worn and keep counting in fights; other players still see them. Gear pages (Dress drawer, shop try-on) draw what you pick there. */
  var GS_KEY = 'xcpets-gear-show', gsPref = null;
  function gsGet() { if (gsPref) return gsPref; try { gsPref = JSON.parse(localStorage.getItem(GS_KEY) || 'null'); } catch (e) { gsPref = null; } if (!gsPref || typeof gsPref !== 'object') gsPref = {}; if (!gsPref.hide || typeof gsPref.hide !== 'object') gsPref.hide = {}; return gsPref; }
  function gsSet(slot, hide) { var P = gsGet(); if (hide) P.hide[slot] = 1; else delete P.hide[slot]; try { localStorage.setItem(GS_KEY, JSON.stringify(P)); } catch (e) { } frCache.clear(); return P; }
  function gsHidden(slot) { var H = gsGet().hide; return !!(H.all || H[slot]); }
  function shownWorn(w, id, p) { if (p && p.id === id && p._fightGear) return p._fightGear.slice(); /* fight-gear (Dec 4 2026): a fight replay draws the gear the pet wore IN that fight (the rules' snapshot), not what it wears today */ var L = wardrobe(w, p && p.id === id ? p : (w && w.byId && w.byId[id]), worn(w, id)), H = gsGet().hide; if (H.all) return []; return L.filter(function (g) { return !H[g.slot]; }); }
  /* Wardrobe (gear-closet, Jake Nov 28 2026 "I love all your suggestions": Outfits you save + Wardrobe / transmog, display only). A pet can show another
   * piece's LOOK in a slot while it keeps the piece it really wears (power, fights and other players are unchanged: fights read on-chain gear).
   * localStorage 'xcpets-wardrobe-v1' = { v: 1, w: { <owner address>: { pets: { <pet id>: { <slot>: <item id> | '-' } }, fits: [ saved outfits ] } } }.
   * '-' hides that slot. A look shows only on a pet its address owns, in an unlocked slot. The UI (js/v2-closet.js) offers only pieces the wallet
   * owns (any copy, worn or spare: a look is not a piece, so one copy dresses any number of pets). Drawing does NOT re-check ownership: the pet page
   * and the Petdex load only part of a big wallet's gear, and a look must look the same on every page. */
  var WD_KEY = 'xcpets-wardrobe-v1', wdPref = null, wdVer = 0;
  function wdGet() { if (wdPref) return wdPref; try { wdPref = JSON.parse(localStorage.getItem(WD_KEY) || 'null'); } catch (e) { wdPref = null; } if (!wdPref || typeof wdPref !== 'object' || typeof wdPref.w !== 'object' || !wdPref.w) wdPref = { v: 1, w: {} }; return wdPref; }
  function wdSave(P) { wdPref = P || wdGet(); try { localStorage.setItem(WD_KEY, JSON.stringify(wdPref)); } catch (e) { } wdVer++; frCache.clear(); return wdPref; }
  function wdMap(p) { if (!p || p.owner == null || p.dead || p.released) return null; var W = wdGet().w[p.owner]; return W && W.pets ? W.pets[p.id] || null : null; }
  function wardrobe(w, p, L) { var M = wdMap(p); if (!M) return L; var by = (V && V.GEAR_BY_ID) || {}, out = L.slice(), sl;
    for (sl in M) { var want = M[sl], k = -1, i; for (i = 0; i < out.length; i++) if (out[i].slot === sl) { k = i; break; }
      if (want === '-') { if (k >= 0) out.splice(k, 1); continue; }
      var it = by[want]; if (!it || it.slot !== sl) continue; if (k >= 0 && out[k].item === want) continue;
      if (k < 0 && V && V.slotOpen && !V.slotOpen(p, sl)) continue;
      var g = { item: want, slot: sl, on: p.id, look: true, gid: k >= 0 ? out[k].gid : null }; if (k >= 0) out[k] = g; else out.push(g); }
    return out; }
  try { window.addEventListener('storage', function (e) { if (e.key === GS_KEY) { gsPref = null; frCache.clear(); } if (e.key === WD_KEY) { wdPref = null; wdVer++; frCache.clear(); } }); } catch (e) { }
  var frCache = new Map(), FR_MAX = 6000;
  function frKey(p, w, extra) { return p.id + '|' + p.stage + '|' + shownWorn(w, p.id, p).map(function (g) { return g.item; }).join(',') + '|' + !!(p.blackEye || (extra && extra.blackEye)) + '|' + !!p.crowned + '|' + p.hatchBlock + '|' + JSON.stringify(p.art) + '|h' + (extra && extra.noHunger ? 0 : hungerDays(p, w)) + '|L' + looksOf(p, w, extra).map(function (L) { return L.id; }).join(',') + '|S' + (setGlowOf(p, w) || '') + '|B' + (p.bg || ''); }
  function petFramesC(p, w, extra) { var k = frKey(p, w, extra), f = frCache.get(k); if (f) return f; f = petFrames(p, w, extra); if (picPass) { if (picPass.waited) return f; picPass.keys.push(k); } /* picture worker: a card still waiting for a picture keeps nothing */ if (frCache.size >= FR_MAX) frCache.clear(); frCache.set(k, f); return f; }
  /* page-unresponsive-fix (2026-10-27, owner: 'the arena freezes while picking fighters'): the observer used to paint EVERY sprite that came into view
   * in one task (a search in the Arena picker = dozens of Mythic sprites = 1.8 s on the owner's laptop). It now queues them and paints in ~12 ms
   * slices with a break for input in between. Same pixels, a few frames later. A canvas that left the page before its turn waits for the observer again. */
  var lazyQ = new Map(), lazyRun = [], lazyT = 0;
  function lazyDrain() { lazyT = 0; var t0 = Date.now(); while (lazyRun.length) { var c = lazyRun.shift(), j = lazyQ.get(c); if (!j) continue;
      if (!c.isConnected) { lazyObs.observe(c); continue; } lazyQ.delete(c); try { j(); } catch (e) { if (window.console) console.error(e); } if (Date.now() - t0 > 12) break; }
    if (lazyRun.length && !lazyT) lazyT = setTimeout(lazyDrain, 0); }
  var lazyObs = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting || !lazyQ.has(e.target)) return; lazyObs.unobserve(e.target); lazyRun.push(e.target); }); if (lazyRun.length && !lazyT) lazyDrain(); }, { rootMargin: '300px' }) : null;
  function lazy(c, make, still) { if (!c) return; c._lazyMake = make; c._lazyStill = !!still;
    var run = function () { var fr, P = lazyObs ? (picPass = { need: {}, waited: false, keys: [] }) : null; /* picture worker: hybrid pictures this card needs and nobody has drawn yet */
      try { fr = make(); } finally { picPass = null; }
      if (P && P.waited) { P.keys.forEach(function (k) { frCache.delete(k); }); picAsk(P.need, c, run); return; } /* not painted: painted when the worker's pictures come back (same pixels) */
      if (still) { c._fr = fr; c._frStill = true; paint(c, fr[0]); } else animate(c, fr); };
    c._picRun = run; if (!lazyObs) return run(); lazyQ.set(c, run); lazyObs.observe(c); }
  /* blank-sprite-1123 (Jake Nov 23 2026: "missing sprite", a new Egg-stage hybrid on My Pets): a card canvas could stay empty for good when its
   * observer callback never came (the card was built, moved or reused while the list was being rebuilt). Every 1.5 s, any queued canvas that is
   * on the page and near the screen is painted anyway. Same frames, same queue; it only catches the ones the observer missed. */
  /* smooth-select (Nov 26 2026, play-test robot: Select froze Evan's page): reading every queued canvas's box right after the page changed (Select
   * adds a tick box to thousands of cards) made the browser redo the whole layout inside this timer (190-380 ms on a phone). The sweep now waits
   * for the next painted frame, when the layout is already done, and skips cards the browser is not laying out (far off screen), so the reads
   * are cheap. Same canvases, same queue. */
  function lazySweep() { if (document.hidden || !lazyQ.size) return; var H = window.innerHeight || 800, add = 0, inRun = new Set(lazyRun);
    /* grok-audit (Dec 3 2026): a canvas that left the page (a list rebuilt, a search keystroke) stayed queued forever with its closure, which
     * holds the world it was drawn from (~570 MB for a full world), and this timer walked the growing queue every 1.5 s. Off the page for two
     * sweeps in a row = gone: it leaves the queue. A reused card that comes back is queued again by revive() from c._lazyMake. */
    lazyQ.forEach(function (j, c) { if (!c.isConnected) { if ((c._lzOff = (c._lzOff || 0) + 1) >= 2 && !inRun.has(c)) { lazyQ.delete(c); lazyObs.unobserve(c); } return; } c._lzOff = 0; if (inRun.has(c)) return; if (c.checkVisibility && !c.checkVisibility({ contentVisibilityAuto: true })) return; /* a card the browser skips (content-visibility:auto, far off screen): asking for its box would lay it out */ var r = c.getBoundingClientRect(); if (r.width > 0 && r.bottom > -300 && r.top < H + 300) { lazyObs.unobserve(c); lazyRun.push(c); add++; } });
    if (add && !lazyT) lazyDrain(); }
  if (lazyObs) setInterval(function () { if (document.hidden || !lazyQ.size) return; if (window.requestAnimationFrame) requestAnimationFrame(function () { setTimeout(lazySweep, 0); }); else lazySweep(); }, 1500);
  /* mypets-first3-1103 (owner Nov 3 2026 [pt2760u] 'the first 3 here are buggy', display only): a grid card reused by the speed2 card cache (js/v2.js
   * mk/put) skips its repaint, but while it was off the page the 300 ms tick dropped its canvas from the animation list and mythTick removed its
   * Mythic electric outline, so it came back frozen and without the outline. revive(c) re-runs the same frames the canvas last got (same pixels,
   * same outline); it only does work when the animation or the outline is actually missing. */
  function revive(c) { var fr = c && c._fr; if (c && !fr && c._lazyMake && !lazyQ.has(c)) { lazy(c, c._lazyMake, c._lazyStill); return; } /* blank-sprite-1123: a reused card whose sprite was never painted gets painted now */ if (!fr || !okFrames(fr) || !c.isConnected) return; var info = MYTH_INFO && MYTH_INFO.get(fr[0]);
    var lostAnim = !c._frStill && fr.length > 1 && !animated.has(c), lostMyth = !!(info && MYTH_MODE && !(c._mfx && c._mfx.isConnected));
    if (!lostAnim && !lostMyth) return; if (c._frStill || fr.length < 2) paint(c, fr[0]); else animate(c, fr); }
  /* wiz-black-fix 2026-10-21 (display only): a frame is drawable only if it is a full 32x32 RGBA buffer. */
  function okFrames(fr) { return !!(fr && fr.length && fr.every(function (f) { return f && f.data && f.data.length === 4096; })); }
  /* mythic-look HOLO pass (2026-10-24, owner: 'no i mean the holo art etc not be pixel but a real looking holo' + 'real shine'; DESIGN OPTIONS, display only,
   * default OFF, not deployed). The pet sprite stays crisp pixel art: its pixels are NOT changed. A Mythic pet's frames are tagged (MYTH_INFO) with the
   * option + the pet/gear silhouette (two keyed renders, magenta / green: pixels equal in both = pet + gear), and paint() lays a smooth DOM/CSS effect
   * over the canvas: real holo foil (gradients + color-dodge/overlay/screen blends + foil texture), a glossy specular glare streak that follows the
   * pointer (or phone tilt) and sweeps on its own otherwise, and twinkling glitter. Works for every sprite path that paints through V2Render
   * (player pets incl. hybrids + all gear, Wizard/Kek/FUNTRUMP sprite pets, Cold Storage portraits). Only transform/opacity animate (GPU, phones);
   * off-screen overlays pause; prefers-reduced-motion => static shine. Switch ?mythic=a|b|c|d|aura1|aura2|aura3|aura4|aura5 (localStorage xcpets-mythic-look; ?mythic=off clears).
   * a = iridescent holo foil, b = glowing halo + light sparkles, c = iridescent aura + orbiting light stars, d = metallic gold-foil laurels; aura1-3 (TRACE pass, owner 2:20 AM CT 'i want it to trace the pet like it does now') = today's look where only the MATERIAL of today's Mythic rim line changes: the overlay is masked to exactly the rim pixels (same path/thickness/position, per frame) with holo colour, a white core thread, glints running along it and glitter; no halo (at most a tight drop-shadow): 1 subtle, 2 strong, 3 prism chrome; aura4 (rare holo card pull) = aura2's exact traced line with a brighter saturated shifting rainbow, a bold white light sweep running round the outline every 3.6 s, star glints sitting on rim pixels and a one-time sparkle burst when the card first shows (very tight glow, no halo); aura5 (owner: 'too much rainbow should be electricity maybe') = the same exact traced line as electricity: blue-white/cyan core with a tight glow, flickering crackle, small jagged lightning arcs jumping to random rim pixels, an occasional bright zap sweep round the outline and an electric flash + spark burst on first show (reduced motion: static bright electric line, no arcs/animation). No rule/replay change. */
  /* mythic-aura5-live 2026-10-24 (owner 'love it, send it'): the electric aura5 is the DEFAULT live look for every player Mythic (replaces the gold rim line, same trace).
   * ?mythic=off = opt-out for that page view; ?mythic=a|b|c|d|aura1-5 = preview for that page view only. Nothing is stored any more: the old
   * xcpets-mythic-look localStorage key from preview days is removed so it can never force another look. Community / Cold Storage pets keep today's look
   * (no aura overlay) unless a preview value is in the URL. */
  var MYTH_URL = (function () { try { var q = /[?&]mythic=([a-z0-9]+)/.exec((window.location && window.location.search) || ''); try { window.localStorage.removeItem('xcpets-mythic-look'); } catch (e) {} return q ? q[1] : null; } catch (e) { return null; } })();
  var MYTH_PREVIEW = /^([abcd]|aura[12345])$/.test(MYTH_URL || '') ? MYTH_URL : null;
  var MYTH_MODE = MYTH_URL === 'off' ? null : (MYTH_PREVIEW || 'aura5');
  var MYTH_STILL = (function () { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } })();
  var MYTH_INFO = typeof WeakMap !== 'undefined' ? new WeakMap() : null, MYTH_FI = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  /* mythRimOf(a, b): today's live Mythic aura rim, pixel for pixel, from the two keyed renders. pet-core draws it as mix(bg, #ffd23f, .55) one ring
   * outside the ink outline (so it reads (255,116,149) on the magenta key and (140,230,35) on the green key); the Wizard / Lord Kek / FUNTRUMP sprites
   * draw it as the opaque palette gold #ffc93c ring around their ink outline (found by growing in from the background). Nothing else is touched. */
  function mythRimOf(a, b) { var r = new Uint8Array(1024), p, i, near = function (d, i, R, G, B) { return Math.abs(d[i] - R) <= 2 && Math.abs(d[i + 1] - G) <= 2 && Math.abs(d[i + 2] - B) <= 2; };
    for (p = 0; p < 1024; p++) { i = p * 4; if (near(a, i, 255, 116, 149) && near(b, i, 140, 230, 35)) r[p] = 1; }
    var bg = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return true; var j = (y * 32 + x) * 4; return (a[j] !== b[j] || a[j + 1] !== b[j + 1] || a[j + 2] !== b[j + 2]) || r[y * 32 + x]; };
    for (var it = 0, ch = true; ch && it < 40; it++) { ch = false; for (p = 0; p < 1024; p++) { if (r[p]) continue; i = p * 4; if (a[i] !== 255 || a[i + 1] !== 201 || a[i + 2] !== 60 || b[i] !== 255 || b[i + 1] !== 201 || b[i + 2] !== 60) continue;
      var x = p & 31, y = p >> 5; if (bg(x + 1, y) || bg(x - 1, y) || bg(x, y + 1) || bg(x, y - 1)) { r[p] = 1; ch = true; } } }
    return mythRimOuter(a, b, r); }
  /* goobys-grid-1107: pet-core's gold reach also fills the narrow gaps BETWEEN parts (laser beams, star eyes, a split brow). Those pixels read as rim, so the electric
   * line drew a light-blue/white bar through the face and the glow spilled onto the next card. A real outline pixel has pet on one side only. A pixel
   * with pet both left and right is a bridge across a gap: drop it. If that would erase the whole line, keep the original. */
  function mythRimOuter(a, b, r) { var body = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return false; var q = y * 32 + x; if (r[q]) return false; var j = q * 4; return a[j] === b[j] && a[j + 1] === b[j + 1] && a[j + 2] === b[j + 2]; };
    var o = new Uint8Array(1024), p, x, y, d, L, R, any = false;
    for (p = 0; p < 1024; p++) if (r[p]) { x = p & 31; y = p >> 5; L = false; R = false; for (d = 1; d < 32; d++) { if (body(x - d, y)) L = true; if (body(x + d, y)) R = true; } if (L && R) continue; o[p] = 1; any = true; }
    return any ? o : r; }
  /* mythRingOf(a, b): fallback rim for sprites that draw no Mythic rim: every background pixel (differs between the keyed renders) that touches the
   * pet (same in both) on a side, rows 0-29 like pet-core's rim. */
  function mythRingOf(a, b) { var r = new Uint8Array(1024), pet = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return false; var j = (y * 32 + x) * 4; return a[j] === b[j] && a[j + 1] === b[j + 1] && a[j + 2] === b[j + 2]; };
    for (var p = 0; p < 1024; p++) { var x = p & 31, y = p >> 5; if (y > 29 || pet(x, y)) continue; if (pet(x + 1, y) || pet(x - 1, y) || pet(x, y + 1) || pet(x, y - 1)) r[p] = 1; }
    return mythRimOuter(a, b, r); }
  /* mythRimUrls(r): crisp hi-res masks of that same rim: line = every rim pixel as a full square (same path / thickness / position as today),
   * core = a thin centre thread joining neighbouring rim pixels (the white hot highlight inside the line). */
  function mythRimUrls(r) { var k = 'r' + r.k; if (mythMasks[k]) return mythMasks[k]; var S = 12, W = 32 * S, on = function (x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32 && r[y * 32 + x]; };
    /* naka-gif-speed-1102: the same two masks as tiny SVG data URLs (row runs of squares, round dots + threads) instead of two 384x384 canvas PNG
     * encodes per rim per frame; same squares / thread size / position, so the outline looks the same but appears without the encode wait. */
    var line = '', core = '', x, y;
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) if (on(x, y)) { var x0 = x; while (on(x + 1, y)) x++; line += 'M' + x0 * S + ' ' + y * S + 'h' + (x - x0 + 1) * S + 'v' + S + 'h-' + (x - x0 + 1) * S + 'z'; }
    for (var p = 0; p < 1024; p++) if (r[p]) { x = p & 31; y = p >> 5; var cx = (x + 0.5) * S, cy = (y + 0.5) * S; core += 'M' + cx + ' ' + cy + 'h0';
      [[1, 0], [0, 1], [1, 1], [-1, 1]].forEach(function (d) { if (!on(x + d[0], y + d[1])) return; if (d[0] && d[1] && (on(x + d[0], y) || on(x, y + d[1]))) return;
        core += 'M' + cx + ' ' + cy + 'l' + d[0] * S + ' ' + d[1] * S; }); }
    var svg = function (b) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + W + '" viewBox="0 0 ' + W + ' ' + W + '">' + b + '</svg>'); };
    var out = { line: svg('<path fill="#fff" shape-rendering="crispEdges" d="' + line + '"/>'), core: svg('<path fill="none" stroke="#fff" stroke-width="' + S * 0.2 + '" stroke-linecap="round" d="' + core + '"/>') };
    if (Object.keys(mythMasks).length > 300) mythMasks = { _g: mythMasks._g }; mythMasks[k] = out; return out; }
  function mythFrame(c, img, info, force) { var o = c._mfx; if (!o || !info.rims) return; var r = info.rims[(MYTH_FI && MYTH_FI.get(img)) || 0] || info.rims[0]; if (!force && c._mfxR === r.k) return; c._mfxR = r.k;
    if (o._info) { o._rim = r; o._dirty = 1; if (cvSet) { cvSet.add(o); if (o._pos && !o.classList.contains('mfx-off') && typeof performance !== 'undefined') cvDraw(o, performance.now()); else cvKick(); } return; } /* canvas outline: drawn now (this runs inside the shared sprite frame), or in the next shared frame when not placed yet */
    var U = mythRimUrls(r); o.style.setProperty('--rl', 'url(' + U.line + ')'); o.style.setProperty('--rc', 'url(' + U.core + ')'); }
  function mythFx(fr, keyed, mode) { mode = mode || MYTH_MODE; if (!mode || !MYTH_INFO || !okFrames(fr) || typeof keyed !== 'function') return fr;
    var A, B; try { A = keyed('#ff00fe'); B = keyed('#00ff01'); } catch (e) { return fr; } if (!okFrames(A) || !okFrames(B)) return fr;
    var a = A[0].data, b = B[0].data, m = new Uint8Array(1024), bb = { x0: 32, x1: -1, y0: 32, y1: -1 }, key = mode;
    for (var p = 0; p < 1024; p++) { var i = p * 4; if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) { m[p] = 1; var x = p & 31, y = p >> 5; if (x < bb.x0) bb.x0 = x; if (x > bb.x1) bb.x1 = x; if (y < bb.y0) bb.y0 = y; if (y > bb.y1) bb.y1 = y; } }
    if (bb.x1 < 0) return fr;
    if (/^aura/.test(mode) && MYTH_FI) { /* aura1-3 TRACE pass: the line is exactly today's Mythic rim pixels, found per frame (it bobs with the pet) */
      var rims = [], rk = mode, any = false;
      for (var f = 0; f < fr.length; f++) { var Af = (A[f] || A[0]).data, Bf = (B[f] || B[0]).data, r = mythRimOf(Af, Bf), s2 = '';
        for (p = 0; p < 1024; p += 32) { var rw = 0; for (var q2 = 0; q2 < 32; q2++) { rw = rw * 2 + r[p + q2] >>> 0; if (r[p + q2]) any = true; } s2 += '.' + rw.toString(36); }
        r.k = s2; rims.push(r); rk += '|' + s2; }
      if (!any) { /* mythic-outline-1102: a sprite with no gold Mythic rim of its own (FUNTRUMP body, FUNTRUMP-body hybrids) gets the same one-pixel ring
         * just outside its silhouette, found from the two keyed renders. Display only: the sprite pixels are not changed, only the aura5 line mask. */
        rims = []; rk = mode;
        for (f = 0; f < fr.length; f++) { r = mythRingOf((A[f] || A[0]).data, (B[f] || B[0]).data); s2 = '';
          for (p = 0; p < 1024; p += 32) { rw = 0; for (q2 = 0; q2 < 32; q2++) { rw = rw * 2 + r[p + q2] >>> 0; if (r[p + q2]) any = true; } s2 += '.' + rw.toString(36); }
          r.k = s2; rims.push(r); rk += '|' + s2; } }
      if (!any) return fr; var ainfo = { mode: mode, m: m, bb: bb, key: rk, rims: rims };
      return fr.map(function (f, i) { var g = { width: 32, height: 32, data: f.data }; MYTH_INFO.set(g, ainfo); MYTH_FI.set(g, i); return g; }); }
    bb.yh = bb.y0; for (var yy = bb.y0; yy <= bb.y1; yy++) { var cnt = 0; for (var xx = 0; xx < 32; xx++) cnt += m[yy * 32 + xx]; if (cnt >= 4) { bb.yh = yy; break; } } /* head top (skips a lone badge/gear pixel) */
    for (p = 0; p < 1024; p += 32) { var row = 0; for (var q = 0; q < 32; q++) row = row * 2 + m[p + q] >>> 0; key += '.' + row.toString(36); }
    var info = { mode: mode, m: m, bb: bb, key: key };
    return fr.map(function (f) { var g = { width: 32, height: 32, data: f.data }; MYTH_INFO.set(g, info); return g; }); }
  var mythCss = false, mythLive = typeof Set !== 'undefined' ? new Set() : null, mythMasks = {}, mythUid = 0, mythPtr = null, mythTilt = null, mythRaf = 0;
  var mythVis = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (es) { es.forEach(function (e) { var o = e.target._mfx; if (o) o.classList.toggle('mfx-off', !e.isIntersecting); if (e.isIntersecting) { ensureOutline(e.target); if (o && o._info) cvKick(); } }); }) : null;
  /* goobys-grid-1107: scrolling a card off and back used to leave the electric line off. The lazy pass paints once, the 300ms tick skips off-screen canvases, and a detached overlay is unobserved, so nothing put the line back. When the canvas is on screen again, redraw a missing line and re-apply the mask (a browser can drop an off-screen mask). */
  function ensureOutline(c) { var fr = c && c._fr; if (!fr || !okFrames(fr) || !c.isConnected || !MYTH_MODE || !MYTH_INFO) return; var slot = animated.get(c), img = (slot && fr[slot.f]) || fr[0], info = MYTH_INFO.get(img) || MYTH_INFO.get(fr[0]); if (!info) return;
    if (!(c._mfx && c._mfx.isConnected && c._mfx.parentNode === c.parentNode)) { paint(c, img); return; } mythFrame(c, img, info, true);
    if (c._mfx._info) { c._mfx._needPlace = 1; cvKick(); return; } /* canvas outline: placed in the shared frame, reads first then writes (no forced layout per card while scrolling) */ mythPlace(c); }
  function mythStyle() { if (mythCss || !document.head) return; mythCss = true; var s = document.createElement('style'); s.id = 'mfx-css';
    s.textContent = '.mfx{position:absolute;pointer-events:none;overflow:clip}.mfx.mfx-cv{overflow:visible;transform-origin:50% 50%;image-rendering:auto}.mfx>*{position:absolute;pointer-events:none}' +
      '.mfx .pm{inset:0;-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;overflow:hidden}' +
      '.mfx .holo{inset:0;background:linear-gradient(115deg,#ff3a6e,#ffb13a,#fff36a,#4dff9a,#3ad8ff,#7a6bff,#ff5ad8,#ff3a6e,#ffb13a,#fff36a,#4dff9a);background-size:400% 400%;mix-blend-mode:color-dodge;opacity:.38}' +
      '.mfx .holo2{inset:0;background:repeating-linear-gradient(65deg,rgba(255,255,255,.0) 0 2px,rgba(160,255,255,.35) 3px,rgba(255,160,255,.0) 5px),repeating-linear-gradient(-25deg,rgba(255,255,255,0) 0 3px,rgba(255,255,200,.22) 4px,rgba(255,255,255,0) 6px);mix-blend-mode:overlay;opacity:.8}' +
      '.mfx .glit{inset:0;background-size:24px 24px;mix-blend-mode:color-dodge;opacity:.9}' +
      '.mfx .gw{mix-blend-mode:overlay}.mfx .gw2{mix-blend-mode:screen;opacity:.4}.mfx .glare{top:-60%;bottom:-60%;width:46%;left:0;background:linear-gradient(100deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.05) 28%,rgba(255,255,255,.55) 44%,rgba(255,255,255,.95) 50%,rgba(255,255,255,.55) 56%,rgba(255,255,255,.05) 72%,rgba(255,255,255,0) 100%);transform:translateX(-120%) rotate(12deg);will-change:transform}' +
      '.mfx .gloss{inset:0;background:radial-gradient(120% 70% at 30% 0%,rgba(255,255,255,.32),rgba(255,255,255,0) 60%);mix-blend-mode:screen}' +
      '.mfx .halo{border-radius:50%;border:2px solid rgba(255,244,190,.95);box-shadow:0 0 6px 2px rgba(255,214,80,.9),0 0 16px 6px rgba(255,190,40,.45),inset 0 0 5px 1px rgba(255,255,230,.8);background:radial-gradient(closest-side,rgba(255,230,120,0) 55%,rgba(255,230,120,.35) 80%,rgba(255,230,120,0));will-change:transform,opacity}' +
      '.mfx .hglow{border-radius:50%;background:radial-gradient(closest-side,rgba(255,236,150,.55),rgba(255,200,60,.18) 55%,rgba(255,200,60,0));mix-blend-mode:screen}' +
      '.mfx .spk{width:16%;aspect-ratio:1;margin:-8% 0 0 -8%;background:radial-gradient(closest-side,#fff 0,rgba(255,255,255,.95) 12%,rgba(255,230,140,.6) 30%,rgba(255,200,80,0) 70%);clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%);filter:drop-shadow(0 0 2px #ffe680);opacity:0;transform:scale(.2);will-change:transform,opacity}' +
      '.mfx .aura{inset:-12%;-webkit-mask-size:100% 100%;mask-size:100% 100%;background:conic-gradient(from 0deg,#ff5ad8,#ffb13a,#fff36a,#4dff9a,#3ad8ff,#7a6bff,#ff5ad8);mix-blend-mode:screen;will-change:transform}' +
      '.mfx .auraw{inset:-12%;-webkit-mask-size:100% 100%;mask-size:100% 100%;overflow:hidden}.mfx .auraw>i{position:absolute;inset:-40%;background:conic-gradient(from 0deg,#ff5ad8,#ffb13a,#fff36a,#4dff9a,#3ad8ff,#7a6bff,#ff5ad8);will-change:transform}' +
      '.mfx .orbit{width:0;height:0}.mfx .orbit>b{position:absolute;left:0;top:0;animation:mfxOx 3.2s ease-in-out infinite alternate;will-change:transform}' +
      '.mfx .orbit>b>i{position:absolute;left:0;top:0;animation:mfxOy 3.2s ease-in-out infinite alternate;will-change:transform,opacity;width:var(--s);height:var(--s);margin:calc(var(--s)/-2) 0 0 calc(var(--s)/-2);border-radius:50%;background:radial-gradient(closest-side,#fff,rgba(255,255,255,.9) 25%,rgba(150,240,255,.5) 50%,rgba(150,240,255,0));box-shadow:0 0 6px 2px rgba(180,240,255,.7)}' +
      '.mfx .laurel{overflow:visible}' +
      '.mfx .al{inset:0}.mfx .ln{position:absolute;inset:0;-webkit-mask-image:var(--rl);mask-image:var(--rl);-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;overflow:hidden}' +
      '.mfx .ln.core{-webkit-mask-image:var(--rc);mask-image:var(--rc);background:#fff;opacity:.7}.mfx .ln>i{position:absolute;inset:-45%;will-change:transform}' +
      '.mfx .ln.holo>i{background:conic-gradient(from 0deg,#ff4fd8,#ff9a3c,#fff46a,#5dffa8,#3cdcff,#8a6bff,#ff4fd8,#ff9a3c,#fff46a,#5dffa8,#3cdcff,#8a6bff,#ff4fd8);animation:mfxSpin 7s linear infinite}' +
      '.mfx .ln.sheen{background:linear-gradient(115deg,rgba(255,255,255,0) 30%,rgba(255,255,255,.75) 45%,rgba(190,255,255,.35) 50%,rgba(255,255,255,0) 62%);background-size:300% 300%;mix-blend-mode:screen;animation:mfxHolo 3.2s ease-in-out infinite}' +
      '.mfx .ln.glint>i{background:conic-gradient(from 0deg,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 322deg,rgba(255,255,255,.75) 342deg,#fff 352deg,rgba(255,255,255,0) 360deg);animation:mfxSpin 2.6s linear infinite}' +
      '.mfx .ln.glint2>i{background:conic-gradient(from 180deg,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 330deg,rgba(255,250,215,.95) 350deg,rgba(255,255,255,0) 360deg);animation:mfxSpin 3.7s linear infinite reverse}' +
      '.mfx .ln.glit{background-size:9cqw 9cqw;mix-blend-mode:screen;animation:mfxGlit 1.5s linear infinite}' +
      '.mfx-aura1 .ln.holo>i{background:conic-gradient(from 0deg,#ffe08a,#ffc6e8,#c9f3ff,#d8ffc9,#fff1a8,#e6d2ff,#ffe08a);animation-duration:9s}.mfx-aura1 .ln.core{opacity:.45}.mfx-aura1 .ln.sheen{opacity:.6}.mfx-aura1 .ln.glit{opacity:.35}.mfx-aura1 .ln.glint{opacity:.8}' +
      '.mfx-aura2 .ln.holo{filter:saturate(1.35) brightness(1.1)}.mfx-aura2 .ln.core{opacity:.55}.mfx-aura2 .al{filter:drop-shadow(0 0 .45cqw rgba(255,255,255,.6))}' +
      '.mfx-aura4 .ln.holo{filter:saturate(2.2) contrast(1.15)}.mfx-aura4 .ln.holo>i{background:conic-gradient(from 0deg,#ff2bd6,#ff7a1a,#ffe600,#29ff7a,#00e5ff,#3d7bff,#b44dff,#ff2bd6,#ff7a1a,#ffe600,#29ff7a,#00e5ff,#3d7bff,#b44dff,#ff2bd6,#ff7a1a,#ffe600,#29ff7a,#00e5ff,#3d7bff,#b44dff,#ff2bd6);animation-duration:4s}'+'.mfx-aura4 .ln.hue{background:linear-gradient(90deg,#ff2bd6,#ffe600,#29ff7a,#00e5ff,#b44dff,#ff2bd6,#ffe600,#29ff7a);background-size:300% 100%;mix-blend-mode:hue;opacity:.5;animation:mfxHue 2.4s linear infinite}'+'.mfx-aura4 .ln.core{opacity:.32}.mfx-aura4 .ln.sheen{opacity:.5}.mfx-aura4 .ln.glint{opacity:.7}.mfx-aura4 .ln.glit{opacity:.8}.mfx-aura4 .al{filter:drop-shadow(0 0 .22cqw rgba(255,255,255,.55)) saturate(1.2)}'+'.mfx-aura4 .ln.sweep>i{inset:-60%;background:conic-gradient(from 0deg,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 290deg,rgba(255,255,255,.6) 325deg,#fff 345deg,#fff 357deg,rgba(255,255,255,0) 360deg);opacity:0;animation:mfxSweep4 3.6s cubic-bezier(.5,0,.5,1) infinite}'+'.mfx-aura4 .ln.flash{background:#fff;opacity:0;animation:mfxFlash4 1.1s ease-out 1 both}'+'.mfx-aura4 .sg{width:9cqw;height:9cqw;margin:-4.5cqw 0 0 -4.5cqw;filter:drop-shadow(0 0 .3cqw #fff);background:radial-gradient(closest-side,#fff 0,#fff 18%,rgba(255,255,255,.7) 34%,rgba(255,255,255,0) 72%);clip-path:polygon(50% 0,57% 43%,100% 50%,57% 57%,50% 100%,43% 57%,0 50%,43% 43%);opacity:0;animation:mfxTw4 2.8s ease-in-out infinite}'+'.mfx-aura4 .bs{width:8cqw;height:8cqw;margin:-4cqw 0 0 -4cqw;background:radial-gradient(closest-side,#fff 0,#fff 20%,var(--bc) 45%,rgba(255,255,255,0) 75%);clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%);opacity:0;animation:mfxBurst4 1.5s cubic-bezier(.2,.7,.3,1) 1 both}'+'@keyframes mfxSweep4{0%{transform:rotate(0deg);opacity:0}5%{opacity:1}55%{opacity:1}60%{transform:rotate(360deg);opacity:0}100%{transform:rotate(360deg);opacity:0}}'+'@keyframes mfxHue{to{background-position:300% 0}}@keyframes mfxFlash4{0%{opacity:0}18%{opacity:.95}100%{opacity:0}}'+'@keyframes mfxTw4{0%,100%{opacity:0;transform:scale(.3) rotate(0deg)}45%{opacity:0;transform:scale(.3)}60%{opacity:1;transform:scale(1.15) rotate(45deg)}75%{opacity:0;transform:scale(.4) rotate(90deg)}}'+'@keyframes mfxBurst4{0%{opacity:0;transform:translate(0,0) scale(.2)}15%{opacity:1;transform:translate(calc(var(--dx)*.3),calc(var(--dy)*.3)) scale(1.4) rotate(20deg)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.3) rotate(120deg)}}'+'@media (prefers-reduced-motion:reduce){.mfx-aura4 .ln.sweep,.mfx-aura4 .ln.flash,.mfx-aura4 .bs{display:none}.mfx-aura4 .sg{opacity:.95;transform:scale(.8)}.mfx-aura4 .sg:nth-of-type(even){opacity:0}}'+
      '.mfx-aura5 .ln.e5{background:linear-gradient(135deg,#7fe8ff,#e8fbff 30%,#3fc8ff 55%,#c8f4ff 80%,#5ad6ff)}'+'.mfx-aura5 .ln.core{opacity:.85;background:#fff}'+'.mfx-aura5 .ln.e5f{background:#dff8ff;opacity:0;mix-blend-mode:screen;animation:mfxFlk5 .9s steps(1,end) infinite}'+'.mfx-aura5 .ln.e5n>i{inset:-60%;background:repeating-conic-gradient(from 0deg,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 9deg,rgba(255,255,255,.95) 11deg,rgba(255,255,255,0) 13deg,rgba(255,255,255,0) 23deg);mix-blend-mode:screen;animation:mfxCrk5 .45s steps(3,end) infinite}'+'.mfx-aura5 .al{filter:drop-shadow(0 0 .35cqw rgba(140,230,255,.95)) drop-shadow(0 0 .9cqw rgba(60,170,255,.55))}'+'.mfx-aura5 .ln.sweep>i{inset:-60%;background:conic-gradient(from 0deg,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 300deg,rgba(150,235,255,.7) 335deg,#fff 350deg,#fff 357deg,rgba(255,255,255,0) 360deg);opacity:0;animation:mfxZap5 5.3s cubic-bezier(.6,0,.4,1) infinite}'+'.mfx-aura5 .ln.flash{background:#fff;opacity:0;animation:mfxFlash5 .9s steps(6,end) 1 both}'+'.mfx-aura5 .e5a{position:absolute;width:22cqw;height:22cqw;margin:-11cqw 0 0 -11cqw;overflow:visible;pointer-events:none;opacity:0;filter:drop-shadow(0 0 .4cqw #9feaff) drop-shadow(0 0 .9cqw rgba(70,180,255,.8));animation:mfxArc5 var(--d) steps(1,end) infinite;animation-delay:var(--w)}'+'.mfx-aura5 .e5s{position:absolute;width:2.2cqw;height:2.2cqw;margin:-1.1cqw 0 0 -1.1cqw;background:#fff;box-shadow:0 0 .8cqw .3cqw #7fe2ff;opacity:0;animation:mfxSpk5 .8s cubic-bezier(.2,.7,.3,1) 1 both}'+'@keyframes mfxFlk5{0%{opacity:0}12%{opacity:.55}16%{opacity:0}41%{opacity:.3}44%{opacity:0}70%{opacity:.7}73%{opacity:.1}76%{opacity:0}}'+'@keyframes mfxCrk5{0%{transform:rotate(0deg);opacity:.5}33%{transform:rotate(127deg);opacity:.9}66%{transform:rotate(251deg);opacity:.35}100%{transform:rotate(360deg);opacity:.5}}'+'@keyframes mfxZap5{0%{transform:rotate(0deg);opacity:0}3%{opacity:1}22%{opacity:1}25%{transform:rotate(360deg);opacity:0}100%{transform:rotate(360deg);opacity:0}}'+'@keyframes mfxFlash5{0%{opacity:0}15%{opacity:1}30%{opacity:.2}45%{opacity:.9}100%{opacity:0}}'+'@keyframes mfxArc5{0%{opacity:1}8%{opacity:.3}12%{opacity:1}24%{opacity:.6}28%{opacity:0}100%{opacity:0}}'+'@keyframes mfxSpk5{0%{opacity:0;transform:translate(0,0) scale(.5)}10%{opacity:1;transform:translate(calc(var(--dx)*.2),calc(var(--dy)*.2)) scale(1.3)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.3)}}'+'@media (prefers-reduced-motion:reduce){.mfx-aura5 .ln.e5f,.mfx-aura5 .ln.e5n,.mfx-aura5 .ln.sweep,.mfx-aura5 .ln.flash,.mfx-aura5 .e5a,.mfx-aura5 .e5s{display:none}}'+
      '.mfx-aura3 .ln.holo>i{background:conic-gradient(from 0deg,#ffffff,#8fa3b8,#e9f9ff,#9ff0ff,#5b6b80,#f4e8ff,#c8a2ff,#ffffff,#7d8da2,#d6fff2,#ffd6f4,#ffffff);animation-duration:3.4s}.mfx-aura3 .ln.sheen{opacity:1}.mfx-aura3 .ln.core{opacity:.85}.mfx-aura3 .al{filter:drop-shadow(0 0 .45cqw rgba(190,240,255,.65))}' +
      '@keyframes mfxSweep{0%{transform:translateX(-140%) rotate(12deg)}55%,100%{transform:translateX(330%) rotate(12deg)}}' +
      '@keyframes mfxHolo{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}' +
      '@keyframes mfxGlit{0%{opacity:.25;background-position:0 0}20%{opacity:.95}40%{opacity:.4;background-position:7px 3px}60%{opacity:1}80%{opacity:.3;background-position:3px 9px}100%{opacity:.25;background-position:0 0}}' +
      '@keyframes mfxSpk{0%,100%{opacity:0;transform:scale(.2) rotate(0)}45%{opacity:1;transform:scale(1) rotate(45deg)}70%{opacity:.7;transform:scale(.6) rotate(70deg)}}' +
      '@keyframes mfxHalo{0%,100%{transform:translateY(0);opacity:.9}50%{transform:translateY(-6%);opacity:1}}' +
      '@keyframes mfxSpin{to{transform:rotate(360deg)}}@keyframes mfxPulse{0%,100%{opacity:.55}50%{opacity:.95}}' +
      '.mfx .glare{animation:mfxSweep 3.6s cubic-bezier(.45,.05,.35,1) infinite}.mfx .holo{animation:mfxHolo 6s ease-in-out infinite}.mfx .glit{animation:mfxGlit 1.7s linear infinite}.mfx .glit.g2{animation-duration:2.3s;animation-delay:-.8s;background-size:31px 31px}' +
      '.mfx .spk{animation:mfxSpk 2.4s ease-in-out infinite}.mfx .halo,.mfx .hglow{animation:mfxHalo 3s ease-in-out infinite}.mfx .auraw>i{animation:mfxSpin 5s linear infinite}.mfx .auraw{animation:mfxPulse 2.4s ease-in-out infinite}' +
      '@keyframes mfxOx{from{transform:translateX(calc(var(--rx)*-1))}to{transform:translateX(var(--rx))}}@keyframes mfxOy{from{transform:translateY(calc(var(--ry)*-1)) scale(.55);opacity:.55}to{transform:translateY(var(--ry)) scale(1.15);opacity:1}}' +
      '.mfx.ptr .glare{animation:none}.mfx.ptr .holo{animation:none}.mfx.mfx-off *{animation-play-state:paused!important}' +
      '@media (prefers-reduced-motion:reduce){.mfx *{animation:none!important}.mfx .ln.glint>i{transform:rotate(40deg)}.mfx .ln.glint2>i{transform:rotate(200deg)}.mfx .ln.sheen{background-position:50% 50%}.mfx .ln.glit{opacity:.5}.mfx .glare{transform:translateX(70%) rotate(12deg)}.mfx .spk{opacity:.9;transform:scale(.8)}.mfx .glit{opacity:.6}}';
    document.head.appendChild(s); }
  function mythGlitUrl() { if (mythMasks._g) return mythMasks._g; var c = document.createElement('canvas'); c.width = c.height = 48; var g = c.getContext('2d'), r = 7;
    for (var i = 0; i < 70; i++) { r = (r * 9301 + 49297) % 233280; var x = r / 233280 * 48; r = (r * 9301 + 49297) % 233280; var y = r / 233280 * 48; r = (r * 9301 + 49297) % 233280; var t = r / 233280;
      var gr = g.createRadialGradient(x, y, 0, x, y, 0.6 + t * 1.6); gr.addColorStop(0, 'rgba(255,255,255,' + (0.5 + t / 2) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - 3, y - 3, 6, 6); }
    return (mythMasks._g = c.toDataURL()); }
  function mythMaskUrls(info) { var k = info.key; if (mythMasks[k]) return mythMasks[k]; var c = document.createElement('canvas'); c.width = c.height = 32; var g = c.getContext('2d'), id = g.createImageData(32, 32);
    for (var p = 0; p < 1024; p++) if (info.m[p]) { id.data[p * 4] = id.data[p * 4 + 1] = id.data[p * 4 + 2] = 255; id.data[p * 4 + 3] = 255; } g.putImageData(id, 0, 0);
    var pet = c.toDataURL(), R = document.createElement('canvas'), S = 160, o = Math.round(S * 0.12 / 1.24); R.width = R.height = S; var h = R.getContext('2d'), sc = (S - 2 * o) / 32; h.imageSmoothingEnabled = false;
    h.shadowColor = '#fff'; h.shadowBlur = 9; for (var n = 0; n < 3; n++) h.drawImage(c, o, o, 32 * sc, 32 * sc); h.shadowBlur = 0; h.globalCompositeOperation = 'destination-out'; h.drawImage(c, o, o, 32 * sc, 32 * sc);
    var band = function (rad, soft) { var E = document.createElement('canvas'); E.width = E.height = S; var e = E.getContext('2d'); e.imageSmoothingEnabled = false; if (soft) { e.shadowColor = '#fff'; e.shadowBlur = soft; }
      for (var a = 0; a < 16; a++) e.drawImage(c, o + Math.cos(a / 8 * Math.PI) * rad * sc, o + Math.sin(a / 8 * Math.PI) * rad * sc, 32 * sc, 32 * sc);
      e.shadowBlur = 0; e.globalCompositeOperation = 'destination-out'; e.drawImage(c, o, o, 32 * sc, 32 * sc); return E.toDataURL(); };
    var out = { pet: pet, ring: R.toDataURL() }; var ks = Object.keys(mythMasks); if (ks.length > 300) mythMasks = { _g: mythMasks._g }; mythMasks[k] = out; return out; }
  function el(tag, cls, st) { var e = document.createElement(tag); if (cls) e.className = cls; if (st) e.setAttribute('style', st); return e; }
  function mythLaurel(side, uid) { var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 20 60'); s.setAttribute('class', 'laurel');
    var gid = 'mfxg' + uid + side, wid = 'mfxw' + uid + side, leaves = '', i;
    for (i = 0; i < 7; i++) { var y = 54 - i * 7.2, x = 13 - Math.sin(i / 6 * 2.6) * 6; leaves += '<ellipse cx="' + (x - 3.2).toFixed(1) + '" cy="' + (y - 2).toFixed(1) + '" rx="3.6" ry="1.5" transform="rotate(-38 ' + (x - 3.2).toFixed(1) + ' ' + (y - 2).toFixed(1) + ')"/>' +
      '<ellipse cx="' + (x + 2.6).toFixed(1) + '" cy="' + (y - 3).toFixed(1) + '" rx="3.4" ry="1.4" transform="rotate(-62 ' + (x + 2.6).toFixed(1) + ' ' + (y - 3).toFixed(1) + ')"/>'; }
    var anim = MYTH_STILL ? '' : '<animateTransform attributeName="gradientTransform" type="translate" values="0 70;0 -70;0 -70" keyTimes="0;0.6;1" dur="3.2s" repeatCount="indefinite"/>';
    s.innerHTML = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a4a08"/><stop offset=".3" stop-color="#e8b23a"/><stop offset=".48" stop-color="#fff2b0"/><stop offset=".62" stop-color="#d79a22"/><stop offset="1" stop-color="#6a3e06"/></linearGradient>' +
      '<linearGradient id="' + wid + '" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="34"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>' + anim + '</linearGradient></defs>' +
      '<g style="filter:drop-shadow(0 0 1.2px rgba(255,210,80,.9))"><path d="M14 58 C 4 44, 4 22, 13 4" fill="none" stroke="url(#' + gid + ')" stroke-width="1.6" stroke-linecap="round"/><g fill="url(#' + gid + ')" stroke="#5a3404" stroke-width=".35">' + leaves + '</g>' +
      '<g fill="url(#' + wid + ')" style="mix-blend-mode:screen"><path d="M14 58 C 4 44, 4 22, 13 4" fill="none" stroke="url(#' + wid + ')" stroke-width="1.6"/>' + leaves + '</g></g>';
    if (side === 'r') s.style.transform = 'scaleX(-1)'; return s; }
  /* aura4 extras: rainbow hue drift + white sweep + one-time flash on the traced line, star glints and the burst placed ON rim pixels (frame 0) */
  function mythAura4(o, al, info) { var r = (info.rims && info.rims[0]) || [], pts = [], P = function (v) { return (v / 32 * 100).toFixed(2) + '%'; }, cx = (info.bb.x0 + info.bb.x1 + 1) / 2, cy = (info.bb.y0 + info.bb.y1 + 1) / 2;
    [['ln hue', 0], ['ln sweep', 1], ['ln flash', 0]].forEach(function (q) { var e = el('div', q[0]); if (q[1]) e.appendChild(el('i')); al.appendChild(e); });
    for (var p = 0; p < 1024; p++) if (r[p]) pts.push([(p & 31) + 0.5, (p >> 5) + 0.5]); if (!pts.length) return;
    pts.sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); });
    var G = 7; for (var k = 0; k < G; k++) { var g = pts[Math.floor((k + 0.37) / G * pts.length)]; o.appendChild(el('div', 'sg', 'left:' + P(g[0]) + ';top:' + P(g[1]) + ';animation-delay:-' + (k * 0.83 % 2.8).toFixed(2) + 's')); }
    if (MYTH_STILL) return; var C = ['#ff4fd8', '#ffe600', '#29ff7a', '#00e5ff', '#b44dff', '#ff9a3c'], N = 18;
    for (k = 0; k < N; k++) { var b = pts[Math.floor(k / N * pts.length)], dx = b[0] - cx, dy = b[1] - cy, d = Math.sqrt(dx * dx + dy * dy) || 1;
      o.appendChild(el('div', 'bs', 'left:' + P(b[0]) + ';top:' + P(b[1]) + ';--bc:' + C[k % 6] + ';--dx:' + (dx / d * 5 / 32 * 100).toFixed(2) + 'cqw;--dy:' + (dy / d * 5 / 32 * 100).toFixed(2) + 'cqw;animation-delay:' + (0.15 + (k % 5) * 0.06).toFixed(2) + 's')); } }
  /* aura5 (electric): blue-white line + flicker/crackle + zap sweep + one-time flash, jagged arcs that hop to random rim pixels each cycle, spark burst */
  function mythAura5(o, al, info) { var r = (info.rims && info.rims[0]) || [], pts = [], P = function (v) { return (v / 32 * 100).toFixed(2) + '%'; }, cx = (info.bb.x0 + info.bb.x1 + 1) / 2, cy = (info.bb.y0 + info.bb.y1 + 1) / 2;
    for (var p = 0; p < 1024; p++) if (r[p]) pts.push([(p & 31) + 0.5, (p >> 5) + 0.5]); if (!pts.length || MYTH_STILL) return;
    [['ln e5f', 0], ['ln e5n', 1], ['ln sweep', 1], ['ln flash', 0]].forEach(function (q) { var e = el('div', q[0]); if (q[1]) e.appendChild(el('i')); al.appendChild(e); });
    var NS = 'http://www.w3.org/2000/svg', bolt = function (s) { var a = Math.random() * 6.283, L = 5 + Math.random() * 2.5, n = 4 + (Math.random() * 3 | 0), d = '', k, x, y, ox = 5 - Math.cos(a) * L / 2, oy = 5 - Math.sin(a) * L / 2;
        for (k = 0; k <= n; k++) { x = ox + Math.cos(a) * L * k / n + (k && k < n ? (Math.random() - 0.5) * 2.4 : 0); y = oy + Math.sin(a) * L * k / n + (k && k < n ? (Math.random() - 0.5) * 2.4 : 0); d += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2); }
        s.innerHTML = '<path d="' + d + '" fill="none" stroke="#7fdcff" stroke-width=".85" stroke-linejoin="bevel"/><path d="' + d + '" fill="none" stroke="#fff" stroke-width=".4" stroke-linejoin="bevel"/>'; },
      hop = function (s) { var g = pts[Math.random() * pts.length | 0]; s.style.left = P(g[0]); s.style.top = P(g[1]); bolt(s); };
    for (var k = 0; k < 5; k++) { var s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'e5a'); s.setAttribute('viewBox', '0 0 10 10');
      s.style.setProperty('--d', (0.9 + Math.random() * 1.4).toFixed(2) + 's'); s.style.setProperty('--w', (Math.random() * 1.2).toFixed(2) + 's'); hop(s);
      s.addEventListener('animationiteration', function (e) { hop(e.currentTarget); }); o.appendChild(s); }
    var N = 16; for (k = 0; k < N; k++) { var b = pts[Math.floor((k + Math.random() * 0.6) / N * pts.length) % pts.length], dx = b[0] - cx, dy = b[1] - cy, dd = Math.sqrt(dx * dx + dy * dy) || 1, f = 4 + Math.random() * 4;
      o.appendChild(el('div', 'e5s', 'left:' + P(b[0]) + ';top:' + P(b[1]) + ';--dx:' + (dx / dd * f / 32 * 100).toFixed(2) + 'cqw;--dy:' + (dy / dd * f / 32 * 100).toFixed(2) + 'cqw;animation-delay:' + (0.05 + Math.random() * 0.25).toFixed(2) + 's')); } }
  /* ---------------------------------------------------------------- Mythic electric outline on ONE canvas (Nov 26 2026, Jake: "still when scrolling it has
   * a hard time keeping the gifs loaded"). The aura5 look used to be ~40 DOM nodes per Mythic card: six masked layers (two 384 px SVG masks swapped every
   * 300 ms as the pet bobs), a double drop-shadow filter over animating children (re-rasterised every frame), five SVG arcs rebuilt by innerHTML on every
   * animation cycle and sixteen spark divs. A screen of Mythics was hundreds of filtered, masked, animating layers, which is what made scrolling stutter.
   * Same look, same recipe (colours, timings, the per-frame rim the line traces, the arcs that hop to rim pixels, the first-show flash and spark burst),
   * now painted by one shared clock into one small canvas per Mythic, only while it is on screen, at 30 fps. The CSS keyframes are evaluated here
   * exactly (steps() and cubic-bezier() per keyframe segment). ?mythic=dom draws the old DOM layers for a side-by-side check. Display only. */
  var MYTH_DOM = MYTH_URL === 'dom', CVM = 0.14, CV_FPS = 30, cvSet = typeof Set !== 'undefined' ? new Set() : null, cvRaf = 0, cvLast = 0, cvPaths = new Map();
  function cvBez(x1, y1, x2, y2) { return function (x) { if (x <= 0) return 0; if (x >= 1) return 1; var lo = 0, hi = 1, t = x, i, bx;
      for (i = 0; i < 24; i++) { t = (lo + hi) / 2; bx = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t; if (bx < x) lo = t; else hi = t; }
      return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t; }; }
  function cvSteps(n) { return function (x) { return x >= 1 ? 1 : Math.floor(x * n) / n; }; }
  /* kf: [[offset, value], ...] for one property; ease applies inside each segment (CSS keyframe timing) */
  function cvKf(kf, p, ease) { if (p <= kf[0][0]) return kf[0][1]; for (var i = 1; i < kf.length; i++) if (p < kf[i][0] || i === kf.length - 1) { var a = kf[i - 1], b = kf[i], u = (p - a[0]) / ((b[0] - a[0]) || 1); u = ease ? ease(Math.max(0, Math.min(1, u))) : u; return a[1] + (b[1] - a[1]) * u; } return kf[kf.length - 1][1]; }
  var E_FLK = cvSteps(1), E_CRK = cvSteps(3), E_ZAP = cvBez(0.6, 0, 0.4, 1), E_FLASH = cvSteps(6), E_SPK = cvBez(0.2, 0.7, 0.3, 1);
  var K_FLK = [[0, 0], [0.12, 0.55], [0.16, 0], [0.41, 0.3], [0.44, 0], [0.70, 0.7], [0.73, 0.1], [0.76, 0], [1, 0]];
  var K_CRK_R = [[0, 0], [0.33, 127], [0.66, 251], [1, 360]], K_CRK_O = [[0, 0.5], [0.33, 0.9], [0.66, 0.35], [1, 0.5]];
  var K_ZAP_R = [[0, 0], [0.25, 360], [1, 360]], K_ZAP_O = [[0, 0], [0.03, 1], [0.22, 1], [0.25, 0], [1, 0]];
  var K_FLASH = [[0, 0], [0.15, 1], [0.30, 0.2], [0.45, 0.9], [1, 0]], K_ARC = [[0, 1], [0.08, 0.3], [0.12, 1], [0.24, 0.6], [0.28, 0], [1, 0]];
  var K_SPK_O = [[0, 0], [0.1, 1], [1, 0]], K_SPK_M = [[0, 0], [0.1, 0.2], [1, 1]], K_SPK_S = [[0, 0.5], [0.1, 1.3], [1, 0.3]];
  /* the rim as two Path2Ds in 32-grid units: line = every rim pixel as a full square (the old --rl mask), core = the thin thread (the old --rc mask) */
  function cvPath(r) { var p = cvPaths.get(r.k); if (p) return p; var on = function (x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32 && r[y * 32 + x]; }, line = new Path2D(), core = new Path2D(), x, y;
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) if (on(x, y)) { var x0 = x; while (on(x + 1, y)) x++; line.rect(x0, y, x - x0 + 1, 1); }
    for (var q = 0; q < 1024; q++) if (r[q]) { x = q & 31; y = q >> 5; var cx = x + 0.5, cy = y + 0.5; core.moveTo(cx, cy); core.lineTo(cx, cy);
      [[1, 0], [0, 1], [1, 1], [-1, 1]].forEach(function (d) { if (!on(x + d[0], y + d[1])) return; if (d[0] && d[1] && (on(x + d[0], y) || on(x, y + d[1]))) return; core.moveTo(cx, cy); core.lineTo(cx + d[0], cy + d[1]); }); }
    p = { line: line, core: core }; if (cvPaths.size > 600) cvPaths.clear(); cvPaths.set(r.k, p); return p; }
  function cvCanvas(info) { var o = document.createElement('canvas'); o.className = 'mfx mfx-' + info.mode + ' mfx-cv'; o.setAttribute('aria-hidden', 'true');
    o.style.cssText = 'position:absolute!important;left:0;top:0;width:0!important;height:0!important;pointer-events:none;background:transparent;border:0!important;box-shadow:none;outline:0;margin:0!important;padding:0!important;border-radius:0;max-width:none!important;max-height:none!important;image-rendering:auto'; /* page CSS styles every canvas (card frames, black backs): none of it applies to the overlay. Zero-sized until mythPlace sizes it in the next frame: a bare canvas is 300x150, and while it waited hidden it pushed phone pages 47 px sideways (rankings, Dec 2 2026) */ o._info = info; o._arcs = []; o._spk = [];
    var r = (info.rims && info.rims[0]) || [], pts = [], cx = (info.bb.x0 + info.bb.x1 + 1) / 2, cy = (info.bb.y0 + info.bb.y1 + 1) / 2, k, p;
    for (p = 0; p < 1024; p++) if (r[p]) pts.push([(p & 31) + 0.5, (p >> 5) + 0.5]); o._pts = pts;
    if (pts.length && !MYTH_STILL) {
      for (k = 0; k < 5; k++) o._arcs.push({ d: 0.9 + Math.random() * 1.4, w: Math.random() * 1.2, it: -1 });
      for (k = 0; k < 16; k++) { var b = pts[Math.floor((k + Math.random() * 0.6) / 16 * pts.length) % pts.length], dx = b[0] - cx, dy = b[1] - cy, dd = Math.sqrt(dx * dx + dy * dy) || 1, f = 4 + Math.random() * 4;
        o._spk.push({ x: b[0], y: b[1], dx: dx / dd * f, dy: dy / dd * f, dl: 0.05 + Math.random() * 0.25 }); } }
    return o; }
  function cvHop(o, a) { var pts = o._pts, g = pts[Math.random() * pts.length | 0], an = Math.random() * 6.283, L = 5 + Math.random() * 2.5, n = 4 + (Math.random() * 3 | 0), ox = 5 - Math.cos(an) * L / 2, oy = 5 - Math.sin(an) * L / 2, pp = [];
    for (var k = 0; k <= n; k++) pp.push([ox + Math.cos(an) * L * k / n + (k && k < n ? (Math.random() - 0.5) * 2.4 : 0), oy + Math.sin(an) * L * k / n + (k && k < n ? (Math.random() - 0.5) * 2.4 : 0)]);
    a.x = g[0]; a.y = g[1]; a.pp = pp; }
  /* size the canvas to the sprite's box on screen plus a margin for the glow and arcs (CSS scale keeps the layout box = the sprite box) */
  function cvPlace(o, w) { var dpr = Math.min(2, window.devicePixelRatio || 1), S = Math.max(48, Math.min(256, Math.round(w * (1 + 2 * CVM) * dpr))); if (o.width !== S) { o.width = o.height = S; o._dirty = 1; }
    o.style.transform = 'scale(' + (1 + 2 * CVM) + ')'; }
  function cvConic(g, W, a0, stops, rot) { var cx = W / 2; g.save(); if (g.createConicGradient) { var cg = g.createConicGradient(a0 + rot - Math.PI / 2, cx, cx); stops.forEach(function (s) { cg.addColorStop(s[0], s[1]); }); g.fillStyle = cg; g.fillRect(0, 0, W, W); } g.restore(); }
  var CRK_STOPS = (function () { var s = [], per = 23 / 360, n = Math.ceil(1 / per), i; for (i = 0; i < n; i++) { var b = i * per; [[0, 'rgba(255,255,255,0)'], [9 / 23, 'rgba(255,255,255,0)'], [11 / 23, 'rgba(255,255,255,.95)'], [13 / 23, 'rgba(255,255,255,0)']].forEach(function (q) { var o2 = b + q[0] * per; if (o2 <= 1) s.push([o2, q[1]]); }); } return s; })();
  var ZAP_STOPS = [[0, 'rgba(255,255,255,0)'], [300 / 360, 'rgba(255,255,255,0)'], [335 / 360, 'rgba(150,235,255,.7)'], [350 / 360, '#fff'], [357 / 360, '#fff'], [1, 'rgba(255,255,255,0)']];
  function cvDraw(o, now) { var info = o._info, r = o._rim; if (!r || !info) return; var W = o.width, U = W / (1 + 2 * CVM), O = CVM * U, cell = U / 32, cq = U / 100, g = o._g || (o._g = o.getContext('2d', { willReadFrequently: true })), P = cvPath(r); /* software canvas: no GPU layer of its own per Mythic (each one cost a share of every frame's commit) */
    if (o._t0 == null) o._t0 = now; var t = (now - o._t0) / 1000;
    /* draw only when something on it changes: most layers are stepped (flicker, crackle, arcs), so most frames are the same picture and a
     * redrawn canvas costs an upload to the GPU even when its pixels did not change */
    if (!MYTH_STILL) { var zp0 = (t % 5.3) / 5.3, sig = r.k + '|' + W + '|' + cvKf(K_FLK, (t % 0.9) / 0.9, E_FLK) + '|' + Math.floor((t % 0.45) / 0.45 * 9) + '|' + (zp0 < 0.26 ? Math.round(zp0 * 400) : 'z') + '|' + (t < 1.2 ? Math.round(t * 60) : 'x');
      o._arcs.forEach(function (a) { var e = t - a.w; sig += e < 0 ? '|-' : '|' + Math.floor(e / a.d) + ':' + cvKf(K_ARC, (e % a.d) / a.d, E_FLK); });
      if (!o._dirty && sig === o._sig) return; o._sig = sig; }
    o._dirty = 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W);
    var grid = function (x) { x.setTransform(cell, 0, 0, cell, O, O); };
    /* the line: 135deg blue-white gradient through the rim squares, with the .al double glow (drop-shadow .35cqw then .9cqw) */
    var lg = g.createLinearGradient(0, 0, 32, 32); [[0, '#7fe8ff'], [0.3, '#e8fbff'], [0.55, '#3fc8ff'], [0.8, '#c8f4ff'], [1, '#5ad6ff']].forEach(function (s) { lg.addColorStop(s[0], s[1]); });
    grid(g); g.fillStyle = lg; g.shadowColor = 'rgba(60,170,255,.55)'; g.shadowBlur = 0.9 * cq * 2; g.fill(P.line); g.shadowColor = 'rgba(140,230,255,.95)'; g.shadowBlur = 0.35 * cq * 2; g.fill(P.line); g.shadowBlur = 0; g.shadowColor = 'transparent';
    /* white core thread */
    g.globalAlpha = 0.85; g.strokeStyle = '#fff'; g.lineWidth = 0.2; g.lineCap = 'round'; g.stroke(P.core); g.globalAlpha = 1;
    if (!MYTH_STILL) {
      /* flicker (mfxFlk5 .9s steps(1,end), #dff8ff, screen) */
      var fa = cvKf(K_FLK, (t % 0.9) / 0.9, E_FLK); if (fa > 0) { g.globalCompositeOperation = 'screen'; g.globalAlpha = fa; g.fillStyle = '#dff8ff'; g.fill(P.line); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      /* crackle (mfxCrk5 .45s steps(3,end), repeating conic spokes, screen) and zap sweep (mfxZap5 5.3s), both inside the line only */
      /* clipped to the line itself (no scratch canvas: copying one canvas into another cost more than everything else here) */
      var cp = (t % 0.45) / 0.45, zp = (t % 5.3) / 5.3, zo = cvKf(K_ZAP_O, zp, E_ZAP);
      [[cvKf(K_CRK_R, cp, E_CRK), cvKf(K_CRK_O, cp, E_CRK), CRK_STOPS, 'screen'], [cvKf(K_ZAP_R, zp, E_ZAP), zo, ZAP_STOPS, 'source-over']].forEach(function (L) { if (!(L[1] > 0.01)) return;
        g.save(); grid(g); g.clip(P.line); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = L[3]; g.globalAlpha = L[1]; cvConic(g, W, 0, L[2], L[0] * Math.PI / 180); g.restore(); });
      /* one-time flash when the outline first shows (mfxFlash5 .9s steps(6,end)) */
      if (t < 0.9) { grid(g); g.globalAlpha = cvKf(K_FLASH, t / 0.9, E_FLASH); g.fillStyle = '#fff'; g.fill(P.line); g.globalAlpha = 1; }
      /* five jagged arcs that hop to a random rim pixel every cycle (mfxArc5, own duration and delay each), with their blue glow */
      g.setTransform(1, 0, 0, 1, 0, 0); g.lineJoin = 'bevel'; g.lineCap = 'butt';
      o._arcs.forEach(function (a) { var e = t - a.w; if (e < 0) return; var it = Math.floor(e / a.d); if (it !== a.it) { a.it = it; cvHop(o, a); } var op = cvKf(K_ARC, (e % a.d) / a.d, E_FLK); if (op <= 0) return;
        var k = 0.22 * U / 10, bx = O + a.x * cell - 5 * k, by = O + a.y * cell - 5 * k; g.globalAlpha = op;
        g.beginPath(); a.pp.forEach(function (q, i) { var X = bx + q[0] * k, Y = by + q[1] * k; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
        g.shadowColor = 'rgba(70,180,255,.8)'; g.shadowBlur = 0.9 * cq * 2; g.strokeStyle = '#7fdcff'; g.lineWidth = 0.85 * k; g.stroke();
        g.shadowColor = '#9feaff'; g.shadowBlur = 0.4 * cq * 2; g.strokeStyle = '#fff'; g.lineWidth = 0.4 * k; g.stroke(); g.shadowBlur = 0; g.shadowColor = 'transparent'; });
      g.globalAlpha = 1;
      /* the spark burst on first show (mfxSpk5 .8s cubic-bezier(.2,.7,.3,1), fill both) */
      if (t < 1.2) o._spk.forEach(function (s) { var e = (t - s.dl) / 0.8; if (e <= 0 || e >= 1) return; var op = cvKf(K_SPK_O, e, E_SPK), m = cvKf(K_SPK_M, e, E_SPK), sc = cvKf(K_SPK_S, e, E_SPK); if (op <= 0) return;
        var sz = 2.2 * cq * sc, X = O + (s.x + s.dx * m) * cell, Y = O + (s.y + s.dy * m) * cell; g.globalAlpha = op; g.shadowColor = '#7fe2ff'; g.shadowBlur = 0.8 * cq * 2 * sc; g.fillStyle = '#fff';
        g.fillRect(X - sz / 2 - 0.3 * cq * sc, Y - sz / 2 - 0.3 * cq * sc, sz + 0.6 * cq * sc, sz + 0.6 * cq * sc); g.shadowBlur = 0; g.shadowColor = 'transparent'; });
      g.globalAlpha = 1; }
    g.setTransform(1, 0, 0, 1, 0, 0); }
  /* the one shared clock: every visible Mythic outline is drawn in the same animation frame, nothing runs while the tab is hidden or none is on screen */
  function cvTick(now) { cvRaf = 0; if (!cvSet || document.hidden) return; var due = now - cvLast >= 1000 / CV_FPS - 2, any = false, moved = [];
    cvSet.forEach(function (o) { if (!o._needPlace) return; o._needPlace = 0; var c = o._c; if (c && c.isConnected && o._pos !== c.offsetLeft + ',' + c.offsetTop + ',' + c.offsetWidth + ',' + c.offsetHeight) moved.push(c); });
    moved.forEach(mythPlace);
    cvSet.forEach(function (o) { if (!o.isConnected) { cvSet.delete(o); return; } if (o.classList.contains('mfx-off') || o.style.display === 'none') return; if (!MYTH_STILL) any = true; if (due || o._dirty) cvDraw(o, now); });
    if (due) cvLast = now; if (any) cvRaf = requestAnimationFrame(cvTick); }
  function cvKick() { if (!cvRaf && typeof requestAnimationFrame !== 'undefined') cvRaf = requestAnimationFrame(cvTick); }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', function () { if (!document.hidden) cvKick(); });
  function mythBuild(info) { if (info.mode === 'aura5' && !MYTH_DOM && cvSet && typeof Path2D !== 'undefined') return cvCanvas(info); /* one canvas, one clock (above) */
    var o = el('div', 'mfx mfx-' + info.mode), bb = info.bb, U = mythMaskUrls(info), P = function (v) { return (v / 32 * 100).toFixed(2) + '%'; }, uid = ++mythUid, mode = info.mode;
    var mk = function (cls, st) { var e = el('div', 'pm ' + cls, st); e.style.webkitMaskImage = e.style.maskImage = 'url(' + U.pet + ')'; return e; }, pm = [];
    var glit = 'background-image:url(' + mythGlitUrl() + ')';
    if (mode === 'aura5') { var al5 = el('div', 'al'); [['ln e5', 0], ['ln core', 0]].forEach(function (q) { al5.appendChild(el('div', q[0])); }); mythAura5(o, al5, info); o.appendChild(al5); return o; }
    if (/^aura/.test(mode)) { var al = el('div', 'al'); [['ln holo', 1], ['ln sheen', 0], ['ln core', 0], ['ln glint', 1], ['ln glint2', 1], ['ln glit', 0]].forEach(function (q) {
        if (mode === 'aura1' && /glint2/.test(q[0])) return; var e = el('div', q[0], /glit/.test(q[0]) ? glit : ''); if (q[1]) e.appendChild(el('i')); al.appendChild(e); });
      if (mode === 'aura4') mythAura4(o, al, info); o.appendChild(al); return o; }
    if (mode === 'a') { pm.push(mk('holo'), mk('holo2'), mk('glit', glit), mk('glit g2', glit)); } else pm.push(mk('glit', glit + ';opacity:.7'));
    pm.push(mk('gloss')); var gw = mk('gw'), gw2 = mk('gw2'); gw.appendChild(el('div', 'glare')); gw2.appendChild(el('div', 'glare')); pm.push(gw, gw2);
    var cx = (bb.x0 + bb.x1 + 1) / 2, w = bb.x1 - bb.x0 + 1, hgt = bb.y1 - bb.y0 + 1;
    if (mode === 'c') { var aw = el('div', 'auraw'); aw.style.webkitMaskImage = aw.style.maskImage = 'url(' + U.ring + ')'; aw.appendChild(el('i')); o.appendChild(aw); }
    pm.forEach(function (e) { o.appendChild(e); });
    if (mode === 'b') { var hw = Math.max(8, Math.min(16, w * 0.6)), hy = Math.max(0.4, bb.yh - 1.6);
      o.appendChild(el('div', 'hglow', 'left:' + P(cx - hw * 0.8) + ';width:' + P(hw * 1.6) + ';top:' + P(hy - 3) + ';height:' + P(8)));
      o.appendChild(el('div', 'halo', 'left:' + P(cx - hw / 2) + ';width:' + P(hw) + ';top:' + P(hy) + ';height:' + P(2.6)));
      [[bb.x0 - 2, bb.y0 + hgt * 0.3, 0], [bb.x1 + 2, bb.y0 + hgt * 0.15, 0.6], [bb.x1 + 1.5, bb.y0 + hgt * 0.65, 1.2], [bb.x0 - 1.5, bb.y0 + hgt * 0.75, 1.8], [cx + 3, bb.y0 + 2, 0.9], [cx - 5, bb.y0 + hgt * 0.5, 1.5]].forEach(function (q) {
        o.appendChild(el('div', 'spk', 'left:' + P(Math.max(1, Math.min(31, q[0]))) + ';top:' + P(Math.max(1, Math.min(31, q[1]))) + ';animation-delay:-' + q[2] + 's')); }); }
    if (mode === 'c') { var ob = el('div', 'orbit', 'left:' + P(cx) + ';top:' + P(bb.y0 + hgt * 0.45) + ';--rx:' + (Math.min(15, w / 2 + 3) / 32 * 100).toFixed(1) + 'cqw;--ry:' + (3.2 / 32 * 100).toFixed(1) + 'cqw;--s:9cqw');
        [0, -3.2].forEach(function (dl) { var b = el('b', '', 'animation-delay:' + dl + 's'), i = el('i', '', 'animation-delay:' + (dl - 1.6) + 's'); b.appendChild(i); ob.appendChild(b); }); o.appendChild(ob); }
    if (mode === 'd') { var lh = Math.min(16, hgt + 2); [['l', bb.x0 - 4.6], ['r', bb.x1 + 1.6]].forEach(function (q) { var s = mythLaurel(q[0], uid); s.setAttribute('style', (s.getAttribute('style') || '') + ';position:absolute;left:' + P(q[1]) + ';top:' + P(bb.y1 + 1 - lh) + ';width:' + P(lh / 3) + ';height:' + P(lh) + (q[0] === 'r' ? ';transform:scaleX(-1)' : '')); o.appendChild(s); }); }
    return o; }
  function mythClipCard(c) { var card = c.closest ? c.closest('.pet.card,.lf-p,.fpc,.ez-c,.pk-key,.dcard,.brv-pet') : null; if (!card) card = c.parentNode; if (!card || !card.style || card === document.body || card === document.documentElement || card._mclip) return; card._mclip = 1; /* once per card: getComputedStyle forces a style pass */
    var cs = window.getComputedStyle ? getComputedStyle(card) : null; if (!cs) return; if (cs.position === 'static') card.style.position = 'relative'; if (cs.overflow === 'visible') card.style.overflow = 'clip'; }
  function mythPlace(c) { var o = c._mfx; if (!o) return; mythClipCard(c); var w = c.offsetWidth, h = c.offsetHeight; o.style.display = w ? '' : 'none'; if (!w) return;
    /* rankings-outline-fix 2026-10-28: a canvas inside a static <td>/<th>/<table> gets that cell as its offsetParent, but the absolute overlay's containing block is the
     * nearest POSITIONED ancestor (often the page itself). The line was then pinned to a page coordinate and stayed behind when anything above it moved (banners,
     * fonts, the board re-rendering), drawing over the rows above. Make the cell the overlay's containing block so offsetLeft/offsetTop and the overlay agree. */
    var op = c.offsetParent; if (op && /^(TD|TH|TABLE)$/.test(op.tagName) && window.getComputedStyle && getComputedStyle(op).position === 'static') op.style.position = 'relative';
    /* guest-book-smear (Dec 4 2026): inline !important, so a page canvas rule with !important (the guest book's picture boxes) can't stretch the overlay */
    [['left', c.offsetLeft + 'px'], ['top', c.offsetTop + 'px'], ['width', w + 'px'], ['height', h + 'px']].forEach(function (kv) { var st = o.style; if (st.setProperty) st.setProperty(kv[0], kv[1], 'important'); else st[kv[0]] = kv[1]; }); o.style.containerType = 'size'; o._pos = c.offsetLeft + ',' + c.offsetTop + ',' + w + ',' + h; if (o._info) { cvPlace(o, w); o.style.visibility = ''; } if (window.getComputedStyle && getComputedStyle(c).transform !== 'none') { /* the sprite breathes (pet-tap scaleY .985 about its foot): its box on screen moves 2 px each breath. Snapping to that froze the outline 2 px off: keep the layout position */ } else try { var cr = c.getBoundingClientRect(), orr = o.getBoundingClientRect(), k = cr.width ? cr.width / w : 1, dx = ((cr.left + cr.width / 2) - (orr.left + orr.width / 2)) / k, dy = ((cr.top + cr.height / 2) - (orr.top + orr.height / 2)) / k; /* sub-pixel exact: the line must sit on the rim pixels.
     * mythic-aura-offset (Nov 27 2026): compare CENTRES, in layout px. The canvas outline is scale(1.28) about its centre, so its box on screen starts 14% further
     * up-left than the sprite's; matching the left/top edges pushed the whole outline 14% down-right (gold rim bare, line and arcs across the face, spilling past the art). */
    if (Math.abs(dx) > 0.01) o.style.left = (c.offsetLeft + dx) + 'px'; if (Math.abs(dy) > 0.01) o.style.top = (c.offsetTop + dy) + 'px'; } catch (e) {}
    if (o._info) return; /* canvas outline: no child decorations to fit */
    var orb = o.querySelector('.orbit'); if (orb && orb._r == null) orb._r = 1; if (orb) { var r2 = parseFloat(orb.getAttribute('data-r') || 0); } 
    mythFit(); }
  /* decorations (aura ring, orbit stars, laurels) may poke past the screen edge on phones: never let them create a sideways scroll */
  var mythFitRaf = 0; function mythFit() { if (mythFitRaf || typeof requestAnimationFrame === 'undefined') return; mythFitRaf = requestAnimationFrame(function () { mythFitRaf = 0; var W = document.documentElement.clientWidth; if (!W) return;
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', function () { mythFit(); });
    document.querySelectorAll('.mfx:not(.mfx-cv)').forEach(function (o) { var r = o.getBoundingClientRect(); if (!r.width) return; var room = Math.floor(Math.min(r.left + scrollX, W - r.right - scrollX) - 2);
      /* rankings-outline-fix: small thumbnails (list rows, under 64 px) keep the arcs/sparks tight around the sprite so they never spill into the next row */
      if (r.width < 64) room = Math.min(room, Math.max(2, Math.round(r.width * 0.08)));
      if (room < r.width * 0.3) { o.style.overflow = 'clip'; o.style.overflowClipMargin = Math.max(0, room) + 'px'; } else { o.style.overflow = ''; o.style.overflowClipMargin = ''; } }); }); }
  var mythRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function (es) { es.forEach(function (e) { mythPlace(e.target); }); }) : null;
  function mythDetach(c) { var o = c._mfx; if (!o) return; if (cvSet) cvSet.delete(o); if (o.parentNode) o.parentNode.removeChild(o); c._mfx = null; c._mfxKey = null; c._mfxR = null; if (mythRO) mythRO.unobserve(c); if (mythVis) mythVis.unobserve(c); if (mythLive) mythLive.delete(c); }
  /* bakes (papers / GIF / token papers) read the same per-frame rim the live electric outline traces */
  /* mythCarry(from, to) (Dec 7 2026, Jake: an Ice Mythic showed no Mythic outline): the outline info lives on the frame OBJECT (MYTH_INFO), so an effect
   * that hands back new frame objects (js/season-ice.js) silently dropped it. An effect that re-skins a Mythic but is not an aura of its own calls this for
   * every new frame; an effect that IS the pet's aura (signature, God look, Shiny) drops it on purpose and says so (tools/myth-carry-test.js). */
  function mythCarry(from, to) { if (MYTH_INFO && from && to && typeof to === 'object') { var i = MYTH_INFO.get(from); if (i) { MYTH_INFO.set(to, i); if (MYTH_FI && MYTH_FI.has(from)) MYTH_FI.set(to, MYTH_FI.get(from)); } } return to; }
  if (window.V2Looks && MYTH_INFO) window.V2Looks.myth = function (img) { var i = img && MYTH_INFO.get(img); if (!i || i.mode !== 'aura5' || !i.rims) return null; return { rim: i.rims[(MYTH_FI && MYTH_FI.get(img)) || 0] || i.rims[0], seed: (img.pid || 0) }; };
  function mythAttach(c, img) { if (!MYTH_INFO || !c || c.nodeType !== 1) return; var info = MYTH_INFO.get(img);
    if (!info) { if (c._mfx) mythDetach(c); return; } if (c._mfxKey === info.key && c._mfx && c._mfx.parentNode === c.parentNode && c._mfx.isConnected) { var o0 = c._mfx, nw = Date.now(); if (!o0._info || nw - (o0._chk || 0) > 1000) { o0._chk = nw; if (o0._pos !== c.offsetLeft + ',' + c.offsetTop + ',' + c.offsetWidth + ',' + c.offsetHeight) mythPlace(c); } /* follow layout shifts (canvas outline: checked at most once a second, each check is a forced layout; size changes come from the ResizeObserver) */ mythFrame(c, img, info); return; }
    if (!c.parentNode || typeof document === 'undefined') return; try { mythStyle(); if (c._mfx) mythDetach(c); var o = mythBuild(info); c._mfx = o; c._mfxKey = info.key; o._c = c;
      c._mfxR = null; c.parentNode.insertBefore(o, c.nextSibling); mythFrame(c, img, info);
      if (o._info) { o.style.visibility = 'hidden'; o._needPlace = 1; cvKick(); } else mythPlace(c); /* canvas outline: placed (and shown) in the next shared frame, batched with the others */
      if (mythRO) mythRO.observe(c); if (mythVis) mythVis.observe(c); if (mythLive) mythLive.add(c); mythListen(); } catch (e) { if (window.console) console.warn('mythic look failed', e); } }
  function mythTick() { mythRaf = 0; if (!mythLive) return; mythLive.forEach(function (c) { var o = c._mfx; if (!o || !c.isConnected) { mythDetach(c); return; } if (o.classList.contains('mfx-off')) return;
      var r = c.getBoundingClientRect(), fx = null; if (!r.width) return;
      if (mythPtr) { var px = (mythPtr[0] - r.left) / r.width, py = (mythPtr[1] - r.top) / r.height; if (px > -0.25 && px < 1.25 && py > -0.25 && py < 1.25) fx = [px, py]; }
      if (!fx && mythTilt) fx = mythTilt;
      var gl = o.querySelector('.glare'), ho = o.querySelector('.holo');
      if (fx) { o.classList.add('ptr'); var X = Math.max(-0.2, Math.min(1.2, fx[0])); if (gl) gl.style.transform = 'translateX(' + ((X * 2.6 - 1.15) * 100).toFixed(0) + '%) rotate(12deg)'; if (ho) ho.style.backgroundPosition = (X * 100).toFixed(0) + '% ' + (Math.max(0, Math.min(1, fx[1])) * 100).toFixed(0) + '%'; }
      else if (o.classList.contains('ptr')) { o.classList.remove('ptr'); if (gl) gl.style.transform = ''; if (ho) ho.style.backgroundPosition = ''; } }); }
  var mythListening = false;
  function mythListen() { if (mythListening || MYTH_STILL || (MYTH_MODE === 'aura5' && !MYTH_DOM) || /* aura5 has no pointer/tilt effects: no layout read per scroll frame */ typeof window.addEventListener !== 'function') return; mythListening = true; var q = function () { if (!mythRaf) mythRaf = (window.requestAnimationFrame || setTimeout)(mythTick); };
    window.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; mythPtr = [e.clientX, e.clientY]; q(); }, { passive: true });
    document.addEventListener('pointerleave', function () { mythPtr = null; q(); }, { passive: true });
    window.addEventListener('deviceorientation', function (e) { if (e.gamma == null) return; mythTilt = [0.5 + Math.max(-30, Math.min(30, e.gamma)) / 60, 0.5 + Math.max(-30, Math.min(30, (e.beta || 45) - 45)) / 60]; q(); }, { passive: true });
    window.addEventListener('scroll', q, { passive: true }); }
  /* BURN LORD / 1 OF 1 / CONTEST FIRE AURA REMOVED Oct 27, 2026 (owner: 'Just take it off'). Edition pets (p.burnLord, p.supreme, p.contest) now draw the
   * plain sprite like any pet; their chips/badges/info lines stay. burnLordFx is kept as a no-op so old callers still work. Do not add the aura, crown or frame back. */
  function burnLordFx(fr) { return fr; }
  /* playtest (Nov 25 2026): fast pages carry other players' pets without their art until V2Split.dress() fetches it (and a pet the page
   * never loaded at all comes in as undefined). Drawing such a pet threw "Cannot read properties of undefined (reading 'hybrid')" deep in
   * framesWithCore and killed whatever was drawing (the robot hit it on the fight-result replay of a pet's last battle). The one chokepoint:
   * no art = a plain egg placeholder, and the art is asked for once so the next paint shows the real pet. Display only. */
  var artAsked = {}, EGG_FR = null;
  function eggFrames() { if (EGG_FR) return EGG_FR; var d = new Uint8ClampedArray(4096), x, y, i;
    for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { i = (y * 32 + x) * 4; var dx = (x - 15.5) / 8.5, dy = (y - 17) / (y < 17 ? 11 : 9), r = dx * dx + dy * dy;
      var c = r <= 0.78 ? [232, 220, 192] : r <= 1 ? [20, 20, 20] : [29, 42, 34]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
    EGG_FR = [{ data: d }, { data: d }]; return EGG_FR; }
  function artless(p) { if (p && p.id != null && !artAsked[p.id] && window.V2Split && V2Split.dress) { artAsked[p.id] = 1; try { V2Split.dress([p.id]); } catch (e) { } } return eggFrames(); }
  function petFrames(p, w, extra) { if (!p || !p.art) return artless(p); var fr = petFrames0(p, w, extra);
    if (p && (p.mutation || p.shows) && V.lookFx) try { var mk2 = petFrames0(Object.assign({}, p, { art: Object.assign({}, p.art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }) }), w, extra), pre0 = fr; fr = V.lookFx(fr, mk2, p); if (p.shows === 'oddeyes') fr = oddEyeGlint(pre0, fr, p.mutation ? V.lookFx(pre0, mk2, Object.assign({}, p, { mutation: null })) : fr); } catch (e) { if (window.console) console.warn('breed look failed #' + p.id, e); } /* breeding v2: mutation + throwback looks */
    /* smooth-select (Nov 26 2026): a Mythic with looks drew the same two keyed sprites (magenta / green background, no mutation) twice, once for
     * the Mythic outline and once for the looks. They are made once per petFrames call now and shared: same inputs, same pixels. */
    var KEYED = {}; function keyed0(bg) { return KEYED[bg] || (KEYED[bg] = petFrames0(Object.assign({}, p, { mutation: null, shows: null, art: Object.assign({}, p.art, { background: 'solid', bgColor: bg, pattern: 'none' }) }), w, extra)); }
    var bare = fr, cut = V.CUTOFF_BLOCK || 971500, hd = extra && extra.noHunger ? 0 : hungerDays(p, w);
    try { if (hd) fr = hungerLook(fr, p, w, extra, hd);
      fr = p && p.art && p.hatchBlock > cut ? fr.map(function (f, i) { return window.V2Bg ? V2Bg.apply(f, p.art, i, cpLogo) : cpLogo(f, p.art); }) : fr; } catch (e) { fr = null; if (window.console) console.warn('petFrames look step failed for #' + (p && p.id), e); }
    /* fail safe: if the hunger / background steps break a frame, draw the bare sprite instead of an empty (black) canvas */
    fr = okFrames(fr) ? fr : bare;
    if (p.bg && window.V2Bg && V2Bg.backdrop) try { var bdf = V2Bg.backdrop(fr, keyed0('#ff00fe'), p.bg); if (okFrames(bdf)) fr = bdf; } catch (e) { if (window.console) console.warn('backdrop failed #' + p.id, e); } /* EVENT BACKDROPS (pet:bg): behind the pet, under any aura */
    if (p.stage !== 5 && !(p.art && p.art.rareHatch) && !looksOf(p, w, extra).length) try { fr = setGlow(fr, p, w, keyed0); } catch (e) { if (window.console) console.warn('set glow failed #' + p.id, e); } /* GEAR SETS: a Mythic, a weird hatch (its own look) or a pet with looks keeps only that aura */
    if (MYTH_MODE && p && p.stage === 5 && !p.dead && !p.released && !(p.art && p.art.rareHatch && ['tiny','giant','two-headed','backwards'].indexOf(p.art.rareHatch.kind)>=0)) fr = mythFx(fr, function (bg) { var kf = keyed0(bg); return fr.length === kf.length ? kf : fr.map(function (_, i) { return kf[i % kf.length]; }); }); /* mythic-look options */
    if (p && p.art && p.art.rareHatch) fr = rareHatchFrames(fr, p, w, extra);
    var lk = looksOf(p, w, extra); /* looks-draw REAL (display only): realistic look overlays on top of the pixel sprite, see js/v2-looks.js */
    if (lk.length) try { var lkKey = function (bg) { var kf = keyed0(bg); return fr.map(function (_, i) { return kf[i % kf.length]; }); };
      var A0 = lkKey('#ff00fe'), B0 = lkKey('#00ff01');if(p.art.rareHatch){A0=rareHatchFrames(A0,Object.assign({},p,{art:Object.assign({},p.art,{bgColor:'#ff00fe'})}),w,extra);B0=rareHatchFrames(B0,Object.assign({},p,{art:Object.assign({},p.art,{bgColor:'#00ff01'})}),w,extra);} window.V2Looks.attachInfo(fr, A0, B0, lk, p.id); } catch (e) { if (window.console) console.warn('looks failed #' + (p && p.id), e); }
    if (p.art && p.art.shiny && !p.dead) try { fr = shinyFx(fr, p, keyed0); } catch (e) { } /* SHINY (Dec 3 2026): gold foil, rim light, sheen, glow ring + star twinkles */
    if (window.V2Weird) try { V2Weird.tag(fr, p, w); } catch (e) {} /* weird-looks-1128: card overlays for weird hatches, mutations and throwbacks (js/weird-looks.js) */
    return fr; }
  /* SHINY LEGENDARY look (Dec 3 2026, display only; rules set art.shiny 1 in 200 Legendaries). Jake: "needs to be way shinier" (v2):
   * a gold foil over the body (the pet keeps its own colours, eye whites stay white), a bright rim light on the top / left edges, a wide sheen that
   * sweeps across frame by frame with a thin second streak behind it, a pulsing gold glow ring just OUTSIDE the silhouette, and five four-point
   * star twinkles around the pet that blink in turn (diagonal glints at their peak). Outline and pupils keep their black.
   * Silhouette = pixels that are not the magenta key in the keyed render. */
  var SHINY_RIM = [255, 250, 215], SHINY_GOLD = [255, 209, 102], SHINY_HOT = [255, 236, 140];
  /* myth-aura: replaces (the Shiny gold glow ring is the pet's aura; one aura per pet) */
  function shinyFx(fr, p, keyed0) { var kf = keyed0('#ff00fe'); if (!kf || !kf.length) return fr; var hsh = (p.id * 2654435761) >>> 0, nF = fr.length || 1;
    return fr.map(function (f, fi) { var m = (kf[fi % kf.length] || kf[0]).data, d = Array.isArray(f.data) ? f.data.slice() : new f.data.constructor(f.data), sil = [], t = 32, b = -1, l = 32, r = -1, j, x, y;
      for (j = 0; j < 1024; j++) { sil[j] = !(m[j * 4] === 255 && m[j * 4 + 1] === 0 && m[j * 4 + 2] === 254); if (sil[j]) { x = j & 31; y = j >> 5; if (y < t) t = y; if (y > b) b = y; if (x < l) l = x; if (x > r) r = x; } }
      if (b < 0) return f;
      var mix = function (j2, c, a) { d[j2 * 4] = Math.round(d[j2 * 4] + (c[0] - d[j2 * 4]) * a); d[j2 * 4 + 1] = Math.round(d[j2 * 4 + 1] + (c[1] - d[j2 * 4 + 1]) * a); d[j2 * 4 + 2] = Math.round(d[j2 * 4 + 2] + (c[2] - d[j2 * 4 + 2]) * a); d[j2 * 4 + 3] = 255; };
      var inkAt = function (q) { return d[q * 4] + d[q * 4 + 1] + d[q * 4 + 2] < 110; }, out = function (q) { return q < 0 || !sil[q]; }, edgeQ = function (q, st) { return out(q) || (inkAt(q) && out(q - st >= 0 && (st === 32 || (q & 31) > 0) ? q - st : -1)); };
      var span = (r - l) + (b - t) + 12, band = Math.round(((fi / nF) + (hsh % 7) / 7) * span) % span, pulse = [0.4, 0.6, 0.8, 0.6][fi % 4];
      for (j = 0; j < 1024; j++) { if (!sil[j]) continue; x = j & 31; y = j >> 5; if (inkAt(j)) continue; /* outline and pupils stay */
        var pale = Math.min(d[j * 4], d[j * 4 + 1], d[j * 4 + 2]) > 205; if (!pale) mix(j, SHINY_GOLD, 0.3); /* gold foil (eye whites stay white) */
        if (edgeQ(y ? j - 32 : -1, 32) || edgeQ(x ? j - 1 : -1, 1)) mix(j, SHINY_RIM, 0.75); /* rim light, top and left */
        var dg = ((x - l) + (y - t) - band + 2 * span) % span; if (dg < 4) mix(j, [255, 255, 255], [0.35, 0.7, 0.7, 0.35][dg]); else if (dg === 6) mix(j, SHINY_HOT, 0.4); } /* wide sheen + a thin streak behind */
      /* a gold glow ring just outside the pet, pulsing */
      var near = function (q, set) { var qx = q & 31, qy = q >> 5; return (qx > 0 && set[q - 1]) || (qx < 31 && set[q + 1]) || (qy > 0 && set[q - 32]) || (qy < 31 && set[q + 32]); }, ring1 = [];
      for (j = 0; j < 1024; j++) if (!sil[j] && near(j, sil)) ring1[j] = 1;
      for (j = 0; j < 1024; j++) { if (sil[j]) continue; if (ring1[j]) mix(j, SHINY_GOLD, pulse); else if (near(j, ring1)) mix(j, SHINY_GOLD, pulse * 0.35); } /* soft two-pixel glow, not a hard outline */
      var spots = [[l - 2, t + 1], [r + 2, t + 3 + (hsh % 3)], [l - 1 + (hsh % 2), Math.min(30, b - 3)], [r + 1, Math.min(30, b - 1)], [((l + r) >> 1) + (hsh % 3) - 1, t - 2]];
      spots.forEach(function (s0, k) { var ph = (fi + k * 2 + (hsh >> 4) % 4) % 5; if (ph > 2) return; var cx = Math.max(1, Math.min(30, s0[0])), cy = Math.max(1, Math.min(30, s0[1])), big = ph === 1;
        var put = function (px, py, c, a) { if (px < 0 || px > 31 || py < 0 || py > 31) return; var q = py * 32 + px; if (sil[q]) return; mix(q, c, a); };
        put(cx, cy, [255, 255, 255], 1); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) { put(cx + o[0], cy + o[1], big ? [255, 255, 255] : SHINY_HOT, 1); put(cx + 2 * o[0], cy + 2 * o[1], SHINY_GOLD, big ? 1 : 0.5); if (big) put(cx + 3 * o[0], cy + 3 * o[1], SHINY_GOLD, 0.5); });
        if (big) [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (o) { put(cx + o[0], cy + o[1], SHINY_GOLD, 0.6); }); });
      return Object.assign({}, f, { data: d }); }); }
  /* odd-eye-glint (Dec 3 2026, Jake: "This hybrid doesn't look great", Pehubook #317725, a Vikbo with Odd eyes): the rules' Odd eyes look (V2Rules.lookFx)
   * paints the odd eye one flat colour with a darker pupil. Where the hand-placed spot has no glint ('g'), as on Bobo bodies, the eye read as a flat pink
   * block next to a normal eye. Display only: when the recoloured eye has 6+ pixels and no white in it, its top-left odd pixel becomes a white glint, so it
   * reads as a shiny eye. pre = frames before the look, odd = the frames with only the Odd eyes look (no mutation), fr = the frames shown. */
  function oddEyeGlint(pre, fr, odd) {
    try { return fr.map(function (F, f) { var a = pre[f] && pre[f].data, b = odd[f] && odd[f].data; if (!a || !b || a.length !== 4096 || b.length !== 4096) return F; var S = [], j, q;
      for (j = 0; j < 1024; j++) { q = j * 4; if (a[q] !== b[q] || a[q + 1] !== b[q + 1] || a[q + 2] !== b[q + 2]) S.push(j); }
      if (S.length < 6 || S.length > 60) return F; /* nothing recoloured, or not an eye */
      if (S.some(function (i) { return Math.min(b[i * 4], b[i * 4 + 1], b[i * 4 + 2]) > 225; })) return F; /* it already has a glint */
      var lum = function (i) { return b[i * 4] + b[i * 4 + 1] + b[i * 4 + 2]; }, top = 99; S.forEach(function (i) { top = Math.min(top, i >> 5); });
      var row = S.filter(function (i) { return (i >> 5) === top; }), bright = Math.max.apply(null, row.map(lum)), g = row.filter(function (i) { return lum(i) === bright; })[0];
      var d = new Uint8ClampedArray(F.data); q = g * 4; if (d[q] !== b[q] || d[q + 1] !== b[q + 1] || d[q + 2] !== b[q + 2]) return F; /* something else drew over the eye */
      d[q] = d[q + 1] = d[q + 2] = 255; d[q + 3] = 255; return Object.assign({}, F, { data: d }); }); } catch (e) { return fr; } }
  /* GEAR SETS glow (Jake Nov 28 2026, display only): a pet that shows all 3 pieces of a set (V2Rules.GEAR_SETS) gets a 1-pixel rim in the set's colour
   * just OUTSIDE its silhouette, blended into the background like the old Mythic rim, so it never covers the pet. Silhouette = pixels that are the same
   * on the magenta and the green keyed render. Two sets: the first set's colour. Off before the gate (V2Rules.stashOn). */
  function setGlowOf(p, w) { if (!V.setsIn || !V.stashOn || !w || !V.stashOn((w.tip || 0) + 1)) return null; var sh = {}; shownWorn(w, p.id, p).forEach(function (g) { sh[g.item] = 1; }); /* the set must be really worn (wardrobe looks are looks only, no bonus) AND shown */
    var k = V.setsIn(worn(w, p.id)).filter(function (key) { return V.GEAR_SETS.some(function (S) { return S.key === key && S.items.every(function (id) { return sh[id]; }); }); })[0]; if (!k) return null;
    var S = V.GEAR_SETS.filter(function (x) { return x.key === k; })[0]; return S ? S.glow : null; }
  function setGlow(fr, p, w, keyed0) { var col = setGlowOf(p, w); if (!col || !okFrames(fr)) return fr; var A = keyed0('#ff00fe'), B = keyed0('#00ff01'); if (!okFrames(A) || !okFrames(B)) return fr;
    var R = parseInt(col.slice(1, 3), 16), G = parseInt(col.slice(3, 5), 16), Bl = parseInt(col.slice(5, 7), 16);
    return fr.map(function (f, i) { var a = A[i % A.length].data, b = B[i % B.length].data, pet = function (x, y) { if (x < 0 || y < 0 || x > 31 || y > 31) return false; var j = (y * 32 + x) * 4; return a[j] === b[j] && a[j + 1] === b[j + 1] && a[j + 2] === b[j + 2]; };
      var d = Array.prototype.slice.call(f.data), any = false, out = new Uint8Array(1024), st = [], q0;
      /* only the OUTSIDE: background reached from the frame edge, so holes between the body and a held piece stay clean */
      for (q0 = 0; q0 < 32; q0++) st.push(q0, 992 + q0, q0 * 32, q0 * 32 + 31);
      while (st.length) { var q1 = st.pop(), x1 = q1 % 32, y1 = (q1 / 32) | 0; if (out[q1] || pet(x1, y1)) continue; out[q1] = 1;
        if (x1 > 0) st.push(q1 - 1); if (x1 < 31) st.push(q1 + 1); if (y1 > 0) st.push(q1 - 32); if (y1 < 31) st.push(q1 + 32); }
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) { if (!out[y * 32 + x]) continue; if (!(pet(x - 1, y) || pet(x + 1, y) || pet(x, y - 1) || pet(x, y + 1))) continue;
        var q = (y * 32 + x) * 4; d[q] = Math.round(d[q] * 0.35 + R * 0.65); d[q + 1] = Math.round(d[q + 1] * 0.35 + G * 0.65); d[q + 2] = Math.round(d[q + 2] * 0.35 + Bl * 0.65); d[q + 3] = 255; any = true; }
      if (!any) return f; var o = Object.assign({}, f); o.data = f.data && f.data.constructor === Uint8ClampedArray ? new Uint8ClampedArray(d) : d; o.setGlow = col; return o; }); }
  function looksOf(p, w, extra) { if (extra && extra.looks && window.V2Looks) return extra.looks; /* look picker previews: draw exactly these looks */
    if (!p || p.released || !w || (extra && extra.noLooks) || !window.V2Looks || !V.shownLooks || !(p.flameLooks || p.questLooks || p.earn || w.lookCopies)) return [];
    try { return V.shownLooks(w, p) || []; } catch (e) { return []; } }
  function petFrames0(p, w, extra) {
    var ids = shownWorn(w, p.id, p).map(function (g) { return g.item; }), ov = [];
    if (p.blackEye || (extra && extra.blackEye)) ov.push('v2-black-eye'); if (p.crowned) ov.push('v2-rumble-crown');
    try { if (typeof location !== 'undefined' && /(?:^|[?&])honk=1(?:&|$)/.test(location.search || '')) ov.push('v2-honk'); } catch (e) {}
    return framesWith(p.art, p.stage, ids, ov);
  }
  /* Hunger look (2026-10-16, visual only): an unfed pet's sprite deteriorates day by day, derived from the rules' own clock
   * (deathBlock = (day(lastFed)+NEGLECT_DAYS+1)*BLOCKS_PER_DAY, so day(lastFed) = deathBlock/BPD - NEGLECT_DAYS - 1). Days unfed = day(tip) - day(lastFed),
   * capped at 7. Mythic (deathBlock null), dead and released pets are never touched; a meal moves lastFed, so the look resets. No rule changes. */
  function hungerDays(p, w) { if (!p || p.dead || p.released || p.mythicCare || p.deathBlock == null || !w || w.tip == null) return 0;
    var B = V.BLOCKS_PER_DAY || 144, N = V.NEGLECT_DAYS || 7, G = V.iceChillGate ? V.iceChillGate() : null;
    /* ICE CHILL (rules ACTIVATE_ICE_CHILL_BLOCK): a chilled Ice pet's line is 14 days, and only such a line can sit past the gate + 7 days */
    if (p.season === 1 && G != null && V.clock && p.deathBlock > V.clock(G) + N * B) N = V.ICE_CHILL_DAYS || 14;
    var d = V.day(w.tip) - (Math.round(p.deathBlock / B) - N - 1); return d > 0 ? Math.min(7, Math.ceil(d * 7 / N)) : 0; }
  /* hunger palette (2026-10-16 sprite cleanup): faded colours snap to these; blotches use HP entries too */
  var HP = [[38, 40, 44], [70, 74, 66], [96, 104, 84], [118, 130, 96], [96, 168, 56], [70, 130, 40], [150, 190, 70], [146, 152, 128], [178, 182, 160], [210, 212, 192], [236, 236, 222], [150, 96, 80], [196, 140, 120]];
  function snapHP(r, g, b) { var best = HP[0], bd = 1e9; for (var i = 0; i < HP.length; i++) { var c = HP[i], dd = (c[0] - r) * (c[0] - r) + (c[1] - g) * (c[1] - g) + (c[2] - b) * (c[2] - b); if (dd < bd) { bd = dd; best = c; } } return best; }
  function hungerLook(fr, p, w, extra, days) { if (!days) return fr;
    var mp = Object.assign({}, p, { art: Object.assign({}, p.art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }) }), mk = petFrames0(mp, w, extra), t = days / 7;
    return fr.map(function (f, fi) { var m = (mk[fi] || mk[0]).data, s = f.data, d = Array.isArray(s) ? s.slice() : new s.constructor(s) /* wiz-show-fix 2026-10-21: WizardSprite/KekSprite frames carry a plain Array; new Array(arr) made a 1-element array (blank sprite + ImageData error on hungry Wizards) */, o = Object.assign({}, f, { data: d }), i, x, y, minX = 32, maxX = -1, minY = 32, sil = [];
      var dk = function (x, y) { var q = (y * 32 + x) * 4; return m[q] === 26 && m[q + 1] === 16 && m[q + 2] === 32; }, bdg = dk(29, 0) && dk(28, 1) && dk(30, 1) && dk(27, 2) && dk(31, 2) && dk(29, 4); /* hybrid DNA badge (x27-31 y0-4): not body (owner Oct 28 2026: the sweat drop sat under it, it got washed out) */
      var isS = function (q) { var p = q >> 2, bx = p & 31, by = p >> 5; if (bdg && by < 5 && bx >= 27 && Math.abs(bx - 29) + Math.abs(by - 2) <= 3) return false; return !(m[q] === 255 && m[q + 1] === 0 && m[q + 2] === 254); };
      for (y = 0; y < 32; y++) for (x = 0; x < 32; x++) { i = (y * 32 + x) * 4; if (!isS(i)) continue; sil.push(i); if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; }
      var de = Math.min(0.8, 0.12 + t * 0.7), gr = Math.max(0, t - 0.15) * 0.45, dim = days >= 5 ? (days - 4) * 0.07 : 0;
      sil.forEach(function (q) { var r = d[q], g = d[q + 1], b = d[q + 2], L = 0.3 * r + 0.59 * g + 0.11 * b;
        r += (L - r) * de; g += (L - g) * de; b += (L - b) * de;           /* washed out */
        r += (118 - r) * gr; g += (150 - g) * gr; b += (78 - b) * gr;        /* sickly green cast */
        r *= 1 - dim; g *= 1 - dim; b *= 1 - dim;                            /* dull, low energy */
        var c = snapHP(r, g, b); d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; }); /* 2026-10-16: snapped to the fixed hunger palette (nothing off-palette) */
      function put(x, y, c) { if (x < 0 || y < 0 || x > 31 || y > 31) return; var q = (y * 32 + x) * 4; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255; }
      if (days >= 3 && maxX >= 0) { var sx = Math.min(31, maxX + 1), sy = minY + 3 + (fi % 2), SW = [150, 210, 255], SH = [235, 250, 255]; /* sweat drop, bobbing with the frames */
        put(sx, sy, SH); put(sx, sy + 1, SW); put(sx, sy + 2, SH); put(sx + 1, sy + 2, SW); put(sx, sy + 3, SW); put(sx + 1, sy + 3, SW);
        if (days >= 6) { var lx = Math.max(0, minX - 1); put(lx, sy + 1, SH); put(lx, sy + 2, SW); put(lx, sy + 3, SW); } }
      if (days >= 4) { var n = Math.round(sil.length * (days - 3) * 0.018), h = (p.id * 2654435761) >>> 0, SK = [[96, 168, 56], [70, 130, 40], [150, 190, 70]]; /* sick blotches */
        var inS = {}; sil.forEach(function (q) { inS[q] = 1; }); n = Math.max(1, Math.round(n / 4)); /* 2x2 blotches, inside the silhouette only */
        for (var k = 0; k < n && sil.length; k++) { h = (h * 1103515245 + 12345) >>> 0; var q = sil[h % sil.length], c = SK[(h >>> 8) % 3]; [0, 4, 128, 132].forEach(function (o) { if (inS[q + o]) { d[q + o] = c[0]; d[q + o + 1] = c[1]; d[q + o + 2] = c[2]; } }); } }
      if (days >= 6) for (x = minX; x <= maxX; x++) { var top = -1; for (y = 0; y < 32; y++) if (isS((y * 32 + x) * 4)) { top = y; break; } /* droop: the top line sags */
        if (top >= 0 && Math.floor((x - minX) / 3 + fi) % 2 === 0) { /* droop in 3px chunks */ var q2 = (top * 32 + x) * 4, q3 = ((top + 1) * 32 + x) * 4; d[q2] = d[q3]; d[q2 + 1] = d[q3 + 1]; d[q2 + 2] = d[q3 + 2]; } }
      return o; }); }
  /* Explicit native scene boundary: legacy anatomy helpers remain 32px. */
  var xgRM=null;function xgReduced(){if(xgRM==null)try{xgRM=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);}catch(e){xgRM=false;}return xgRM;}
  function nativeFrame(f) { return f && (f.rareScene || f); }
  function exportFrame(f) { var a=nativeFrame(f),d=new Uint8ClampedArray(a.data),bg=[d[0],d[1],d[2]];for(var i=0;i<d.length;i+=4){var alpha=d[i+3]/255;if(alpha<1){for(var k=0;k<3;k++)d[i+k]=Math.round(d[i+k]*alpha+bg[k]*(1-alpha));d[i+3]=255;}}return {width:a.width||32,height:a.height||32,data:d}; }
  function spriteCanvas(f,keyed) { var a=nativeFrame(f),c=document.createElement('canvas');c.width=a.width||32;c.height=a.height||32;var d=new Uint8ClampedArray(a.data);if(keyed)for(var i=0;i<d.length;i+=4)if((d[i]>240&&d[i+1]<16&&d[i+2]>240)||(d[i]===153&&d[i+1]===0&&d[i+2]===152))d[i+3]=0;c.getContext('2d').putImageData(new ImageData(d,c.width,c.height),0,0);if(a.kind==='giant')c._xgKind='giant';return c; }
  function drawSprite(g,source,x,y,size,flip,bounds) { var c=source&&source.data&&typeof source.data!=='function'&&source.data.length?spriteCanvas(source,false):source;if(!c)return; /* a real canvas has no pixel buffer on .data; node-canvas exposes data() as a method */size=size||32;var n=(c.width||32)/32,sw=size*n,sh=size*((c.height||32)/32),dx=x+(size-sw)/2,dy=y+size-sh;
    if(n!==1){var b=bounds||{x:0,y:0,w:g.canvas.width,h:g.canvas.height},fit=Math.min(1,b.w/sw,b.h/sh);sw*=fit;sh*=fit;dx=Math.max(b.x,Math.min(b.x+b.w-sw,dx));dy=Math.max(b.y,Math.min(b.y+b.h-sh,dy));}
    var xgK=n!==1&&(c._xgKind||(source&&source!==c&&nativeFrame(source).kind))==='giant'; /* giant-look-1128: a Giant in a scene stomps (lift, thud, dust) on a heavy shadow */
    if(xgK){var xt=(typeof performance!=='undefined'?performance.now():Date.now())+(dx*37%1600),ph=xgReduced()?.5:(xt%1600)/1600,lift=ph<.12?Math.round(sh*.05*Math.sin(ph/.12*Math.PI)):0,fy=dy+sh;
      g.save();g.fillStyle='rgba(0,0,0,.38)';g.beginPath();if(g.ellipse)g.ellipse(dx+sw/2,fy-sh*.03,sw*.36,Math.max(1.5,sh*.045),0,0,Math.PI*2);g.fill();
      if(ph>=.12&&ph<.32){var k=(ph-.12)/.2,r=Math.max(1,Math.round(sw*.035));g.globalAlpha=1-k;g.fillStyle='#d9cfe9';[[-1,0],[1,0],[-1,-1],[1,-1]].forEach(function(o,j){g.fillRect(Math.round(dx+sw/2+o[0]*(sw*.3+k*sw*.18)-r/2),Math.round(fy-sh*.04+o[1]*(r+k*r*2)-r),r,r);});}
      g.restore();dy-=lift;}
    g.save();g.imageSmoothingEnabled=false;if(flip){g.translate(dx+sw,dy);g.scale(-1,1);g.drawImage(c,0,0,sw,sh);}else g.drawImage(c,dx,dy,sw,sh);g.restore();return {x:dx,y:dy,w:sw,h:sh}; }
  function displayFramesWith(art, stage, ids, ov, cap, go) {
    var fr=framesWith(art,stage,ids,ov,cap,go);if(!art||!art.rareHatch)return fr;
    return rareHatchFrames(fr,{id:0,art:art,species:art.species,stage:stage||0},{items:{}},{rareKey:function(bg,naked){return framesWith(Object.assign({},art,{background:'solid',bgColor:bg,pattern:'none'}),stage,naked?[]:ids,naked?[]:ov,cap,naked?{}:go);}});
  }
  function rareEggFrames(fr, art, ids, ov, cap, go) {
    var kind=art.rareHatch.kind==='wrong-egg'?'wrong-egg':art.rareHatch.legend||art.rareHatch.kind; /* WEIRD SPECIALS: a weird Legend keeps its Legend egg; a Wrong egg stays an ordinary shell */ if(['god','djpepe','wizard','kek'].indexOf(kind)<0)return fr;
    var key=function(bg){return framesWithB(Object.assign({},art,{background:'solid',bgColor:bg,pattern:'none'}),0,ids,ov,cap,go);},a=key('#ff00fe'),b=key('#00ff01');
    return fr.map(function(f,fi){var d=new Uint8ClampedArray(f.data),A=a[fi%a.length].data,B=b[fi%b.length].data;
      for(var i=0;i<4096;i+=4){if(A[i]!==B[i]||A[i+1]!==B[i+1]||A[i+2]!==B[i+2])continue;var v=Math.round((d[i]+d[i+1]+d[i+2])/3);if(v<45)continue;
        d[i]=Math.round(v*(kind==='god'?.45:.55));d[i+1]=Math.round(v*(kind==='god'?.38:.95));d[i+2]=Math.min(255,v+35);
        if((i/4+fi*17)%31===0){d[i]=220;d[i+1]=255;d[i+2]=255;}}
      return {width:32,height:32,data:d};});
  }
  /* Rare presentation operates AFTER gear/background helpers, which stay 32px.
   * Native 64px scenes are explicit metadata, never a surprise helper buffer.
   * Consumers supporting expanded scenes should read rareScene; the legacy
   * 32px thumbnail is bounded, with no spill over card controls. */
  function rareHatchFrames(fr, p, w, extra) {
    var r = p.art.rareHatch, kind = r.kind, noBadge = r.origin === 'special'; /* WEIRD SPECIALS: never a hybrid, so the corner is the pet itself (antlers, a saucer), not the badge */
    if (!r || r.version !== 1) return fr;
    var key = function (bg, naked) { if (extra && extra.rareKey) return extra.rareKey(bg,naked); return petFrames0(Object.assign({}, p, { art: Object.assign({}, p.art, { background: 'solid', bgColor: bg, pattern: 'none' }) }), naked ? { items: [], byId: {} } : w, extra); };
    var a = key('#ff00fe'), b = key('#00ff01'), nakedA = key('#ff00fe', true), nakedB = key('#00ff01', true), nakedReal = kind === 'two-headed' ? key(p.art.bgColor || '#14101e',true) : null;
    return fr.map(function (f, fi) {
      var maskA = a[fi % a.length].data, maskB = b[fi % b.length].data, na = nakedA[fi % nakedA.length].data, nb = nakedB[fi % nakedB.length].data;
      var data = new Uint8ClampedArray(f.data), mask = [], body = [], nakedBody = [], x, y, q;
      for (q = 0; q < 1024; q++) {
        var i = q * 4;
        // A dual background key distinguishes body pixels from background effects.
        var solid = Math.abs(maskA[i]-maskB[i]) + Math.abs(maskA[i+1]-maskB[i+1]) + Math.abs(maskA[i+2]-maskB[i+2]) < 700;
        // Never transform the hybrid/semantic corner badge.
        if (solid && (noBadge || !(q % 32 >= 27 && Math.floor(q / 32) < 5))) mask.push(q);
        var noGear = na[i] === nb[i] && na[i+1] === nb[i+1] && na[i+2] === nb[i+2] && maskA[i] === na[i] && maskA[i+1] === na[i+1] && maskA[i+2] === na[i+2];
        if (noGear && solid) body.push(q);
        if(Math.abs(na[i]-nb[i])+Math.abs(na[i+1]-nb[i+1])+Math.abs(na[i+2]-nb[i+2])<700 && (noBadge || !(q%32>=27&&Math.floor(q/32)<5)))nakedBody.push(q);
      }
      if (!p.stage || ['god','djpepe','wizard','kek','wrong-egg'].indexOf(kind)>=0) return f;
      if (kind==='inverted') { body.forEach(function(q){var i=q*4;data[i]=255-data[i];data[i+1]=255-data[i+1];data[i+2]=255-data[i+2];});return {width:32,height:32,data:data}; }
      if (kind==='ghost') { /* weird-looks-1128: see-through and pale blue (blended into the backdrop, not just faded), the feet fade into a wispy tail, a faint afterimage trails behind */
        var gbg=[f.data[0],f.data[1],f.data[2]],gin={},gmk={},gy1=-1;
        /* a sprite drawn on a key colour (magenta / green) is cut out by its caller (cemetery, movies, scenes): blending into the key would
         * tint the ghost pink once cut out, so there it stays see-through the old way, by its alpha */
        if((gbg[0]>240&&gbg[1]<16&&gbg[2]>240)||(gbg[0]<16&&gbg[1]>240&&gbg[2]<16)){body.forEach(function(q){data[q*4+3]=Math.round(data[q*4+3]*.38);});return {width:32,height:32,data:data};}mask.forEach(function(q){gmk[q]=1;});body.forEach(function(q){gin[q]=1;gy1=Math.max(gy1,Math.floor(q/32));});
        body.forEach(function(q){var i=q*4,yy=Math.floor(q/32),xx=q%32,l=(f.data[i]*.3+f.data[i+1]*.59+f.data[i+2]*.11),tc=[l*.55+95,l*.62+120,l*.5+150],k=.52;
          var up=gy1-yy;if(up<5){k*=up/5;if((xx+yy)%2&&up<3)k=0;}for(var c3=0;c3<3;c3++)data[i+c3]=Math.round(gbg[c3]+(tc[c3]-gbg[c3])*k);});
        body.forEach(function(q){var xx=q%32,yy=Math.floor(q/32),t=q-2;if(xx<2||gin[t]||gin[t+1]||gmk[t]||gy1-yy<4)return;var i=t*4,l=(f.data[q*4]*.3+f.data[q*4+1]*.59+f.data[q*4+2]*.11);for(var c3=0;c3<3;c3++)data[i+c3]=Math.round(data[i+c3]+([l*.55+95,l*.62+120,l*.5+150][c3]-data[i+c3])*.16);});
        return {width:32,height:32,data:data}; }
      var x0=32,y0=32,x1=-1,y1=-1;mask.forEach(function(q){x0=Math.min(x0,q%32);x1=Math.max(x1,q%32);y0=Math.min(y0,Math.floor(q/32));y1=Math.max(y1,Math.floor(q/32));});
      if(x1<0)return f;
      var bg = [f.data[0],f.data[1],f.data[2],255];
      // Remove old silhouette only. UI, background and badges remain outside transforms.
      mask.forEach(function(q){for(var k=0;k<4;k++)data[q*4+k]=bg[k];});
      var size=kind==='giant'||kind==='two-headed'?64:32, out=new Uint8ClampedArray(size*size*4);
      if(size===32)out.set(data);else for(y=0;y<64;y++)for(x=0;x<64;x++){q=(y*64+x)*4;for(var k=0;k<4;k++)out[q+k]=bg[k];}
      var cx=(x0+x1+1)/2,baseline=y1+1,scale=kind==='tiny'?.5:kind==='giant'?2:1;
      function put(px,py,rgba){if(px<0||py<0||px>=size||py>=size)return;out.set(rgba,(py*size+px)*4);}
      var bx0=size,by0=size,bx1=-1,by1=-1; /* weird-looks-1128: where the stamped pet sits (frame.wlBox) */
      /* weird-looks-1128: any scale (Two-headed is stamped bigger now); a source pixel fills [floor(a*sc), floor((a+1)*sc)), at least 1 px: same pixels as before for 0.5x and 2x */
      function stamp(points,sc,dx,source,headOnly){var by=size===64?62:baseline;points.forEach(function(q){var sx=q%32,sy=Math.floor(q/32),flip=kind==='backwards',tx=flip?x0+x1-sx:sx;
        var ax=(tx-cx)*sc+size/2+dx,ay=(sy-baseline)*sc+by,xx=Math.floor(ax),yy=Math.floor(ay),nx=Math.max(1,Math.floor(ax+sc)-xx),ny=Math.max(1,Math.floor(ay+sc)-yy);
        var pixel=Array.prototype.slice.call(source,q*4,q*4+4);for(var oy=0;oy<ny;oy++)for(var ox=0;ox<nx;ox++)put(xx+ox,yy+oy,pixel);
        bx0=Math.min(bx0,xx);by0=Math.min(by0,yy);bx1=Math.max(bx1,xx+nx-1);by1=Math.max(by1,yy+ny-1);
      });}
      if(kind==='two-headed'){
        var split=Math.max(y0+1,y1-4),head=mask.filter(function(q){return Math.floor(q/32)<split;}),torso=mask.filter(function(q){return Math.floor(q/32)>=split;});
        var headOffset=Math.ceil((x1-x0+1)*.36),span=(x1-x0+1)+2*headOffset,ths=Math.min(2,Math.floor(58/span*8)/8,Math.floor(56/(y1-y0+1)*8)/8); /* leaves 3 px around it for the Mythic aura */ /* weird-looks-1128: heads closer together and the whole pet stamped big enough to fill its card (was 1x in the 64 px scene, so it showed as two tiny twins) */
        stamp(torso,ths,0,f.data);stamp(head,ths,-headOffset*ths,f.data); // primary = LEFT, receives the one headgear slot
        var secondary=nakedBody.filter(function(q){return Math.floor(q/32)<split;});stamp(secondary,ths,headOffset*ths,nakedReal[fi%nakedReal.length].data);
      } else stamp(mask,scale,0,f.data);
      var wlBox=bx1<0?null:[bx0/size,by0/size,(bx1+1)/size,(by1+1)/size];
      if(size===32)return {width:32,height:32,data:out,wlBox:wlBox};
      // Explicit expanded scene; legacy callers get a safe bounded thumbnail.
      var thumb=new Uint8ClampedArray(4096);for(y=0;y<32;y++)for(x=0;x<32;x++)thumb.set(out.slice((y*2*64+x*2)*4,(y*2*64+x*2)*4+4),(y*32+x)*4);
      return {width:32,height:32,data:thumb,wlBox:wlBox,rareScene:{width:64,height:64,data:out,worldPixelScale:1,primaryHead:'left',kind:kind}};
    });
  }
  // ---------------------------------------------------------------- standalone gear icons (the piece alone, not on a pet)
  var iconCache = {}, NONE = { band: 'none', armor: 'none', cape: 'none', weapon: 'none', crown: 'none' };
  function bare(sp) { return Object.assign(PetCore.characterPet(sp, { tier: 'common', bgColor: '#000000' }), { background: 'solid', bgColor: '#000000', pattern: 'none' }); }
  /** itemIcon(itemId) -> ImageData-like {data} 32x32: renders the piece on a pet, keeps ONLY the pixels the piece changed,
   * crops them and centres them (integer-scaled) on a dark tile. Works for core, bonus and v2 pieces alike. */
  function itemIcon(id) {
    if (iconCache[id]) return iconCache[id];
    var it = V.GEAR_BY_ID[id] || {}, art = bare(it.origin && it.origin !== 'nakamoto' && it.origin !== 'wizard' ? it.origin : 'pepe'), go = Object.assign({}, NONE), with_;
    var base = PetCore.render(art, { stage: 5, frame: 0, gearOverride: go, gearCap: 5 });
    if (it.src === 'core') { var g2 = Object.assign({}, go); g2[it.coreSlot] = id; with_ = PetCore.render(art, { stage: 5, frame: 0, gearOverride: g2, gearCap: 5 }); }
    else if (id === 'sig-nakamoto-cape') { /* picker tile only: behind:true cloak sits wholly on the Mythic body, so the crop was empty. Draw the map on a flat tile, in front. Worn pets still use V2Fit.cape. */
      var tile = new Uint8ClampedArray(32 * 32 * 4), pi; for (pi = 0; pi < tile.length; pi += 4) { tile[pi] = 20; tile[pi + 1] = 32; tile[pi + 2] = 24; tile[pi + 3] = 255; }
      base = { data: new Uint8ClampedArray(tile) }; with_ = { data: new Uint8ClampedArray(tile) };
      try { BonusGear.apply(id, with_, { maxX: 31, minX: 0, maxY: 31, minY: 0, isSil: function () { return false; }, gear: { scarf: 12, armor: [16, 22, 0] }, row: function () { return 12; } }, 0); } catch (eTile) {} }
    else { with_ = { data: new Uint8ClampedArray(base.data) }; var sp = PetCore.SPECIES.filter(function (s) { return s.id === art.species; })[0];
      var key = Object.assign({}, art, { bgColor: '#ff00ff' }), eyes = Object.assign({}, key, { eyes: 'star' }), o = { stage: 5, frame: 0, gearOverride: go, gearCap: 5 };
      try { var kb = PetCore.render(key, o), an = BonusGear.anchors(kb, eyeRender(eyes, o), sp); an.spId = art.species; if (isV2Face(id)) drawFace(id, with_, faceSpots(kb, an, art.species), an); else if (BonusGear.DEFS[id] && BonusGear.DEFS[id].v2snug) drawSnugBeanie(with_, an); else if (BonusGear.DEFS[id] && BonusGear.DEFS[id].v2eye && drawEyeGear(with_, an, BonusGear.DEFS[id], BonusGear.DEFS[id].v2eye.s === 'ninja' ? faceSpots(kb, an, art.species) : null) !== false) { /* traced */ } else BonusGear.apply(id, with_, fitAnchors(id, an), 0); var dd = BonusGear.DEFS[id]; if (dd && dd.v2cig) drawFace(dd.v2cig, with_, faceSpots(kb, an, art.species), an); } catch (e) {} }
    var x0 = 32, y0 = 32, x1 = -1, y1 = -1, mask = [];
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) { var i = (y * 32 + x) * 4, d = base.data[i] !== with_.data[i] || base.data[i + 1] !== with_.data[i + 1] || base.data[i + 2] !== with_.data[i + 2];
      mask.push(d); if (d) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
    var out = new Uint8ClampedArray(32 * 32 * 4); for (var k = 0; k < 32 * 32; k++) { out[k * 4] = 20; out[k * 4 + 1] = 32; out[k * 4 + 2] = 24; out[k * 4 + 3] = 255; }
    if (x1 >= 0) { var w = x1 - x0 + 1, h = y1 - y0 + 1, sc = Math.max(1, Math.min(3, Math.floor(28 / Math.max(w, h)))), ox = Math.floor((32 - w * sc) / 2), oy = Math.floor((32 - h * sc) / 2);
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { if (!mask[(y0 + yy) * 32 + x0 + xx]) continue; var s = ((y0 + yy) * 32 + x0 + xx) * 4;
        for (var a = 0; a < sc; a++) for (var b = 0; b < sc; b++) { var t = ((oy + yy * sc + a) * 32 + ox + xx * sc + b) * 4; out[t] = with_.data[s]; out[t + 1] = with_.data[s + 1]; out[t + 2] = with_.data[s + 2]; } } }
    return (iconCache[id] = { data: out, empty: x1 < 0 });
  }
  function iconCanvas(id, cls) { var c = document.createElement('canvas'); c.width = c.height = 32; c.className = cls || 'gicon'; paint(c, itemIcon(id)); return c; }
  // ---------------------------------------------------------------- click-to-equip picker
  var TID = ['common', 'uncommon', 'rare', 'legendary'];
  /** gearPicker(box, {world, owner, pet, onEquip(op), onEquipMany(ops, msg)?, onMsg(text)}): slot-name buttons; clicking one opens a grid of that slot's pieces as
   * standalone icons. Click an equippable icon to equip on this pet; others say why not. Free: no burn (a local equip op). */
  function gearPicker(box, o) {
    var w = o.world, p = o.pet, open = box.getAttribute('data-open') || '';
    var worn = {}; V.wornOf(w, p.id).forEach(function (g) { worn[g.slot] = g; });
    // compact (pet pop-up): only slots with gear on, or unlocked slots where an owned piece could be worn; unwearable pieces are hidden (no reasons shown)
    var usable = function (x) { return x.check.worn || (x.check.ok && x.owned > 0); };
    var slots = o.compact ? V.V2_SLOTS.filter(function (sl) { return worn[sl] || (p.openSlots.indexOf(sl) >= 0 && !p.dead && V.pickerPieces(w, o.owner, p.id, sl).some(usable)); }) : V.V2_SLOTS;
    if (o.compact && open && slots.indexOf(open) < 0) open = '';
    if (p.dead) { box.innerHTML = '<p class="small muted">A pet in the Pet Cemetery can\'t wear gear.</p>'; return; } /* content-fixes 2026-10-19: dead pets (gear already back in the owner's bag) */
    if (o.compact && !slots.length) { box.innerHTML = '<p class="small muted">No gear to wear yet.</p>'; return; }
    var h = '<div class="gp-slots" role="tablist" aria-label="Gear slots">' + slots.map(function (sl) { var locked = p.openSlots.indexOf(sl) < 0, g = worn[sl];
      return '<button type="button" class="gp-slot' + (open === sl ? ' on' : '') + (locked ? ' locked' : '') + '" data-gslot="' + sl + '" role="tab" aria-selected="' + (open === sl) + '"><b>' + V.slotLabel(sl) + '</b><span class="small">' + (locked ? 'locked' : g ? esc(g.label) : 'empty') + '</span></button>'; }).join('') + '</div>';
    /* Unequip all (2026-10-19): one free local action that takes every worn piece off this pet (same op as "Take off", gid null, per slot); all go to your stock */
    /* unequip-owner-fix (2026-10-19): owner only. Same check as equip/unequip (equipCheck), feed and Release: a wallet is connected, it owns the pet, the pet is not released.
     * The community pet (Bitcoin Wizard, auto-equips) has no owner, so this also hides it there unless it is owner-controlled by the connected wallet. */
    /* address-lookup (2026-10-19): o.viewOnly (an address viewed without its wallet) shows the gear but never offers equip / take off / Unequip all */
    var ownsP = function () { var q = (o.world && o.world.byId && o.world.byId[p.id]) || p; return !o.viewOnly && !!o.owner && q.owner === o.owner && !q.released; };
    var wornSlots = Object.keys(worn), canOffAll = wornSlots.length && !p.dead && ownsP(), asking = box.getAttribute('data-offall') === '1' && canOffAll;
    if (canOffAll) h += '<div class="gp-offall">' + (asking ? '<span class="small">' + (wornSlots.length === 1 ? 'Take the 1 piece off #' + p.id + '? It goes' : 'Take all ' + wornSlots.length + ' pieces off #' + p.id + '? They go') + ' back to your stash (free).</span> <button type="button" class="q" data-offyes="1">Yes, take them off</button> <button type="button" class="q" data-offno="1">Cancel</button>'
      : '<button type="button" class="q" data-offall="1" title="Take every piece off this pet at once. Free; they go back to your stash.">Unequip all (' + wornSlots.length + ')</button>') + '</div>';
    h += '<div class="gp-grid-wrap" id="gpWrap"></div><div class="small gp-msg" aria-live="polite"></div>';
    box.innerHTML = h;
    var oa = box.querySelector('[data-offall]'), oy = box.querySelector('[data-offyes]'), on = box.querySelector('[data-offno]');
    var notOwner = function () { box.removeAttribute('data-offall'); say('Only the owner can take gear off #' + p.id + '. Connect the wallet that owns it.', true); };
    var viewMsg = function () { say('👀 View only: connect the ' + (window.V2Wallet && V2Wallet.label ? V2Wallet.label() : 'XCP Wallet') + ' that owns #' + p.id + ' to change its gear.', true); if (o.onBlocked) o.onBlocked(); };
    if (oa) oa.onclick = function () { if (!ownsP()) return notOwner(); box.setAttribute('data-offall', '1'); gearPicker(box, o); };
    if (on) on.onclick = function () { box.removeAttribute('data-offall'); gearPicker(box, o); };
    if (oy) oy.onclick = function () { if (!ownsP()) return notOwner(); box.removeAttribute('data-offall'); var ops = wornSlots.map(function (sl) { return { kind: 'equip', owner: o.owner, petId: p.id, slot: sl, gid: null }; }), m = 'Took ' + ops.length + ' piece' + (ops.length === 1 ? '' : 's') + ' off #' + p.id + ': back in your stock';
      if (o.onEquipMany) o.onEquipMany(ops, m); else ops.forEach(function (op, i) { o.onEquip(op, i === ops.length - 1 ? m : ''); }); };
    var wrap = box.querySelector('.gp-grid-wrap'), msg = box.querySelector('.gp-msg');
    function say(t, bad) { msg.textContent = t; msg.className = 'small gp-msg' + (bad ? ' warn' : ''); }
    if (open) {
      var pcs = V.pickerPieces(w, o.owner, p.id, open), locked = p.openSlots.indexOf(open) < 0; if (o.compact) pcs = pcs.filter(usable);
      wrap.innerHTML = '<div class="gp-head small"><b>' + V.slotLabel(open) + '</b>' + (o.compact ? '' : ' · ' + pcs.length + ' pieces · ' + pcs.filter(function (x) { return x.owned; }).length + ' owned' + (locked ? ' · <span class="warn">slot locked: capacity ' + p.capacity + '/6 (grows with age + care)</span>' : '')) +
        (worn[open] && !p.dead && !o.viewOnly ? ' <button type="button" class="q" data-goff="1">Take off ' + esc(worn[open].label) + '</button>' : '') + '</div><div class="gp-grid"></div>';
      var grid = wrap.querySelector('.gp-grid');
      pcs.forEach(function (x) { var b = document.createElement('button'); b.type = 'button';
        b.className = 'gp-item t' + x.tier + (x.check.worn ? ' worn' : x.check.ok ? ' ok' : ' no');
        b.title = x.label + ' · ' + V.TIER_LABELS[x.tier] + (x.legendary ? ' · legendary' : '') + (V.lockHint && V.lockHint(x.id) ? ' · ' + V.lockHint(x.id) : '') + ' · ' + (x.check.worn ? 'worn' : x.check.ok ? 'click to equip' : o.compact ? 'not available' : 'cannot equip: ' + x.check.why) + ' · own ' + x.owned + ' (' + x.free + ' free)';
        b.setAttribute('aria-label', b.title); b.dataset.gid = x.id;
        b.appendChild(iconCanvas(x.id));
        b.insertAdjacentHTML('beforeend', '<span class="gp-n">' + (x.owned ? '×' + x.owned : '') + '</span>' + (x.legendary ? '<span class="gp-star">★</span>' : '') + (x.check.worn ? '<span class="gp-on">ON</span>' : ''));
        b.onclick = function () { if (o.viewOnly) return viewMsg();
          var c = V.equipCheck(o.world, o.owner, p.id, x.id);
          if (!c.ok && o.compact) return; if (!c.ok) return say(x.label + ': ' + (c.worn ? 'already worn by #' + p.id : 'can\'t equip — ' + c.why), !c.worn);
          o.onEquip({ kind: 'equip', owner: o.owner, petId: p.id, slot: open, gid: c.gid }, 'Equipped ' + x.label + ' on #' + p.id + (c.from ? ' (moved from #' + c.from + ')' : ''));
        };
        grid.appendChild(b); });
      var off = wrap.querySelector('[data-goff]'); if (off) off.onclick = function () { if (o.viewOnly) return viewMsg(); o.onEquip({ kind: 'equip', owner: o.owner, petId: p.id, slot: open, gid: null }, 'Took ' + worn[open].label + ' off #' + p.id); };
    }
    box.querySelectorAll('[data-gslot]').forEach(function (b) { b.onclick = function () { box.setAttribute('data-open', open === b.dataset.gslot ? '' : b.dataset.gslot); gearPicker(box, o); }; });
    if (o.msg) say(o.msg);
  }
  /** communityFrames(w): the community pet Nakamoto (Mythic) wearing its community-roll gear (newest roll per slot); no gear => the plain sprite as before. */
  /** itemCols(id): the two most common body colours of a gear icon (skips the background and the dark ink outline), for the Wizard overlays. Display only. */
  var colCache = {};
  function itemCols(id) { if (colCache[id]) return colCache[id]; var out = [];
    try { var im = itemIcon(id), d = im.data, n = {}, bg = d[0] + ',' + d[1] + ',' + d[2];
      for (var i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; var k = d[i] + ',' + d[i + 1] + ',' + d[i + 2]; if (k === bg || d[i] + d[i + 1] + d[i + 2] < 90) continue; n[k] = (n[k] || 0) + 1; }
      out = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 2).map(function (k) { return '#' + k.split(',').map(function (v) { return ('0' + Number(v).toString(16)).slice(-2); }).join(''); }); } catch (e) { }
    return (colCache[id] = out); }
  /** wizardGear(w): the community pet's worn community-roll pieces in the WizardSprite gear format ({slot: {label, item, cols}}). */
  function wizardGear(w) { var g = (w && w.community && w.community.gear) || {}, o = {}; (V.V2_SLOTS || []).forEach(function (sl) { if (g[sl]) { var c = itemCols(g[sl].item).slice(), m = /\b(gold|golden|silver|brown|black|white|red|green|blue|midnight|purple|pink|orange|iron|wooden|denim)\b/i.exec(g[sl].label || ''); if (m) c.unshift(WORD_COL[m[1].toLowerCase()]); o[sl] = { label: g[sl].label, item: g[sl].item, cols: c }; } });
    /* Wizard Hat (2026-10-19): his signature Headwear piece, always worn while the community Headwear slot is empty; a community roll for
     * Headwear replaces it (newest roll wins). Synthetic, display only: never added to w.community.gear, so replay/gear state is unchanged. */
    if (!o.head && window.WizardSprite && WizardSprite.WIZARD_HAT) o.head = WizardSprite.WIZARD_HAT; return o; }
  /** wizardPetFrames: a player-hatched Bitcoin Wizard (species 'wizard', from the Cold Storage block) drawn by WizardSprite in the normal BLUE palette
   * (purple stays the community pet's), wearing its own worn pieces; the Wizard Hat piece draws the pointy hat. Mythic gets the gold rim like every Mythic. */
  function wizGearOf(ids) { var o = {}; (ids || []).forEach(function (id) { var it = V.GEAR_BY_ID[id] || (BonusGear.DEFS[id] ? { slot: BonusGear.DEFS[id].slot, label: BonusGear.DEFS[id].label } : null); if (!it) return;
      var sl = it.slot === 'weapon' ? 'hand' : it.slot; if (id === 'wizard-hat') { o.head = WizardSprite.WIZARD_HAT; return; } if (id === 'sig-wizard-staff') { o.weapon = { label: it.label, item: id, cols: ['#9a4a12', '#f7931a'] }; return; } /* Bitcoin staff: own weapon slot, right hand */
      var c = itemCols(id).slice(), m = /\b(gold|golden|silver|brown|black|white|red|green|blue|midnight|purple|pink|orange|iron|wooden|denim)\b/i.exec(it.label || ''); if (m) c.unshift(WORD_COL[m[1].toLowerCase()]); o[sl] = { label: it.label, item: id, cols: c }; });
    return o; }
  /** wizardHybridFrames: a hybrid whose body shape is the Wizard. Assembled by V2Rules.hybridRender (colours/feature from the other roots) with the
   * pet's worn pieces drawn by WizardSprite's gear layer (same anchors as a player Wizard). Hat rule: hybrids may wear their parents' ★ pieces EXCEPT
   * the hat, so the Wizard Hat is never drawn on a hybrid. Black eye + bandage traced on the Wizard eye cells, exactly like wizardPetFrames. */
  /** wizardHybridFrames: a hybrid whose body shape is the Wizard. Assembled by V2Rules.hybridRender (colours/feature from the other roots) with the
   * pet's worn pieces drawn by WizardSprite's gear layer (same anchors as a player Wizard). Hat rule: hybrids may wear their parents' ★ pieces EXCEPT
   * the hat, so the Wizard Hat is never drawn on a hybrid. Black eye + bandage traced on the Wizard eye cells, exactly like wizardPetFrames.
   * A head part (Kek nemes, and the same kind) tucks the raised flame and skips the phantom hat, and an arm part (Snibby claws) is moved
   * off the fist onto the robe. Display only: Hematoopo #74349's headdress was a torn cluster where those three overlapped. */
  function wizKind(art, kind) { return !!((art && art.hybrid && art.hybrid.parts) || []).some(function (q) { var d = V.partDef && V.partDef(q.sp, q.part); return d && d.kind === kind; }); }
  function shiftClawFrame(full, bare) { var A = full.data, B = bare.data, diff = [], j, i, top = 99, eye = 0, nEye = 0;
    for (j = 0; j < 1024; j++) { i = j * 4; if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) diff.push(j); if ((j >> 5) < 18 && B[i] < 20 && B[i + 1] < 30 && B[i + 2] > 40) { eye += j >> 5; nEye++; } }
    if (diff.length < 4) return full; diff.forEach(function (p) { if ((p >> 5) < top) top = p >> 5; });
    var yArm = nEye ? Math.round(eye / nEye) + 3 : 14; if (top >= yArm) return full; var drop = yArm - top, out = new Uint8ClampedArray(B);
    diff.forEach(function (p) { var y = (p >> 5) + drop, x = p & 31; if (y < 0 || y > 28) return; var t = (y * 32 + x) * 4, s = p * 4; out[t] = A[s]; out[t + 1] = A[s + 1]; out[t + 2] = A[s + 2]; out[t + 3] = 255; });
    return Object.assign({}, full, { data: out }); }
  function shiftWizardClaws(art, stage, G, fr) { var rest = art.hybrid.parts.filter(function (q) { var d = V.partDef(q.sp, q.part); return !d || d.kind !== 'arms'; });
    var art2 = Object.assign({}, art, { hybrid: Object.assign({}, art.hybrid, { parts: rest }) });
    var bare = [0, 1, 2, 3].map(function (f) { return V.hybridRender(art2, { stage: stage || 0, frame: f, wizGear: G }); });
    return fr.map(function (f, i) { return shiftClawFrame(f, bare[i]); }); }
  function wizardHybridFrames(art, stage, ids, extraOv) { var G = wizGearOf((ids || []).filter(function (id) { return id !== 'wizard-hat'; }));
    var top = wizKind(art, 'top'), arms = wizKind(art, 'arms'), fr;
    if (top && window.WizardSprite && WizardSprite.tuck) WizardSprite.tuck(1);
    try {
      fr = [0, 1, 2, 3].map(function (f) { return V.hybridRender(art, { stage: stage || 0, frame: f, wizGear: G }); });
      if (arms) fr = shiftWizardClaws(art, stage, G, fr);
    } finally { if (window.WizardSprite && WizardSprite.tuck) WizardSprite.tuck(0); }
    return wizardShiner(fr, stage, G, extraOv); }
  function wizardPetFrames(art, stage, ids, extraOv) { var G = wizGearOf(ids), fr = WizardSprite.frames(stage || 0, (art && art.bgColor) || '#2a3a2e', G, art && art.rareHatch ? {pal:{O:'#e11d2e',o:'#9b0f1c'}} : {});
    return wizardShiner(fr, stage, G, extraOv); }
  function wizardShiner(fr, stage, G, extraOv) {
    if ((extraOv || []).indexOf('v2-black-eye') < 0 || !WizardSprite.draw) return fr;
    /* arena-injury: the player Wizard wears the same shiner + bandage, traced on his 'k' eye cells; his hat stays on top (re-draw only if hidden) */
    return fr.map(function (f, n) { var g = WizardSprite.draw(stage || 0, n, G), g0 = WizardSprite.draw(stage || 0, n, {}), E = [], img = { width: 32, height: 32, data: new Uint8ClampedArray(f.data) };
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) if (g0[y] && g0[y][x] === 'k' && y < 20) E.push({ x0: x, x1: x, y0: y, y1: y });
      if (!E.length) return f; E.sort(function (p, q) { return p.x0 - q.x0; }); E = [E[0], E[E.length - 1]];
      var sil = function (X, Y) { return X >= 0 && Y >= 0 && X < 32 && Y < 32 && !!(g0[Y] && g0[Y][X]); }, a = {}; injure(img, sil, E, a);
      var hat = function (X, Y) { return g[Y] && g0[Y] && g[Y][X] !== g0[Y][X]; }, keep = new Uint8ClampedArray(f.data);
      (a._band || []).forEach(function (q) { if (hat(q[0], q[1])) { var i = (q[1] * 32 + q[0]) * 4; img.data[i] = keep[i]; img.data[i + 1] = keep[i + 1]; img.data[i + 2] = keep[i + 2]; } });
      injureAfter(img, a); return Object.assign({}, f, { data: img.data }); }); }
  var WORD_COL = { gold: '#ffd23f', golden: '#ffd23f', silver: '#c9ced8', brown: '#8a5a2b', black: '#2a2630', white: '#f2f2f2', red: '#d8433a', green: '#3ddc84', blue: '#2f6fe0', midnight: '#2a3170', purple: '#8a4fd8', pink: '#ff8fc8', orange: '#f7931a', iron: '#8a8f99', wooden: '#9a6a3a', denim: '#3b5ba8' };
  /** communityGap(w) (owner rule Oct 19 2026): true when the community pet has gone into Cold Storage (the Bitcoin Wizard at Mythic, w.wizardMythic)
   * and no newer community pet exists yet. The spots then show the coming-soon placeholder (see comingSoonFrames). Display only. */
  /* COLD_ORDER (Nov 24 2026): every community pet with a Cold Storage record, in order (#2..#7). The gap placeholder reads the next number and
   * names the latest pet in Cold Storage from it, so a pet that reaches Mythic before the next one's rule gate is set never shows a stale '#4' / 'Lord Kek'. */
  var COLD_ORDER = SPX.coldOrder().map(function (x) { return [x.key, x.no, x.name]; }); /* species-registry: [mythic key, number, name] for #2..#N */
  function lastCold(w) { var o = null; COLD_ORDER.forEach(function (x) { if (w && w[x[0]]) o = x; }); return o; }
  function lastColdName(w) { var o = lastCold(w); return o ? o[2] : 'The Bitcoin Wizard'; }
  function communityGap(w) { var o = lastCold(w); if (o && COMMUNITY_NEXT_NO < o[1] + 1) setNextNo(o[1] + 1); /* after pet #N's Cold Storage: 'Community pet #N+1 coming soon' everywhere */ return !!(w && w.wizardMythic && !(w.community && w.community.nextPet)); }
  /** Coming-soon rule (owner, Oct 20 2026; replaces the show-nothing rule): during a communityGap the community spots STAY visible with an 8-bit
   * mystery egg + 'Community pet #N coming soon'. N = COMMUNITY_NEXT_NO (#1 Nakamoto, #2 Bitcoin Wizard, so the next is #3). Feed/gear stay disabled. Display only. */
  var COMMUNITY_NEXT_NO = 3, soonCache = null;
  /** setNextNo(n): after Lord Kek's Cold Storage (gated) the placeholder reads #4. Display only. */
  function setNextNo(n) { COMMUNITY_NEXT_NO = n; if (window.V2Render) window.V2Render.COMMUNITY_NEXT_NO = n; }
  function comingSoonText() { return 'Community pet #' + COMMUNITY_NEXT_NO + ' coming soon'; }
  function comingSoonFrames() { if (soonCache) return soonCache;
    var EGG = ['..........XXXXXXXXXXXX..........', '........XXooooooooooooXX........', '.......XooooooooooooooooX.......', '......XooooooooooooooooooX......', '.....XooooooooooooooooooooX.....', '....XooooooooooooooooooooooX....', '....XooooooooooooooooooooooX....', '...XooooooooooooooooooooooooX...', '...XooooooooooooooooooooooooX...', '...XooooooooooooooooooooooooX...', '..XooooooooooooooooooooooooooX..', '..XooooooooooooooooooooooooooX..', '..XooooooooooooooooooooooooooX..', '..XooooooooooooooooooooooooooX..', '..XooooooooooooooooooooooooooX..', '..XooooooooooooooooooooooooooX..', '..XooooooooooooooooooooooooooX..', '...XooooooooooooooooooooooooX...', '...XooooooooooooooooooooooooX...', '....XooooooooooooooooooooooX....', '.....XooooooooooooooooooooX.....', '......XXooooooooooooooooXX......', '........XXXXXXXXXXXXXXXX........'];
    var Q = ['.QQQQ.', 'QQ..QQ', '....QQ', '...QQ.', '..QQ..', '..QQ..', '......', '..QQ..', '..QQ..'];
    function fr(dy, qc) { var d = new Uint8ClampedArray(32 * 32 * 4), C = { bg: [42, 58, 46], X: [26, 16, 32], o: [58, 52, 78], h: [84, 76, 110], Q: qc, sh: [30, 42, 34] };
      function px(x, y, c) { if (x < 0 || y < 0 || x > 31 || y > 31) return; var i = (y * 32 + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) px(x, y, C.bg);
      for (var sx = 9; sx < 23; sx++) px(sx, 29, C.sh); for (var sx2 = 7; sx2 < 25; sx2++) px(sx2, 30, C.sh);
      var top = 6 + dy; EGG.forEach(function (row, r) { for (var x = 0; x < 32; x++) { var ch = row[x]; if (ch === 'X') px(x, top + r, C.X); else if (ch === 'o') px(x, top + r, (x < 9 && r > 2 && r < 12) ? C.h : C.o); } });
      Q.forEach(function (row, r) { for (var x = 0; x < 6; x++) if (row[x] === 'Q') px(13 + x, top + 7 + r, C.Q); });
      return { data: d, width: 32, height: 32 }; }
    soonCache = [fr(0, [255, 210, 63]), fr(0, [255, 210, 63]), fr(-1, [255, 236, 150]), fr(0, [255, 210, 63])]; return soonCache; }
  /** wizardTop(w, n): the Bitcoin Wizard's top feeders recorded at Cold Storage (w.wizardMythic.top) as a short html list ('' if none). */
  function wizardTopHtml(w, esc, fmt) { var t = (w && w.wizardMythic && w.wizardMythic.top) || []; if (!t.length) return '';
    var sh = function (a) { a = String(a || ''); return a.length > 12 ? a.slice(0, 6) + '…' + a.slice(-4) : a; };
    return '<div class="small soon-top"><b>🏆 Bitcoin Wizard top ' + t.length + ' feeders</b><ol class="lb">' + t.map(function (x) { return '<li title="' + esc(x.address) + '">' + esc(sh(x.address)) + ' · ' + fmt(Math.floor(x.amount)) + '</li>'; }).join('') + '</ol></div>'; }
  /** showEl(el, on): hide/show an element completely (display:none beats any panel/grid display rule). */
  function showEl(el, on) { if (el) el.style.display = on ? '' : 'none'; }
  /** communityFrames(w): the Bitcoin Wizard (after the switch) at its stage wearing its community-roll gear; before it, Nakamoto as below. */
  /* LORD KEK (community pet #3, gated by V2Rules ACTIVATE_KEK_BLOCK, off by default): c.current === 'kek' only once the gate is reached.
   * He wears community rolls made from the gate on (the Wizard's old rolls stay in gearLog, unworn). His nemes is part of him: Headwear rolls are
   * recorded as usual but never drawn on him (owner Oct 20 ~6:07 PM CT). */
  function kekOn(w) { return !!(w && w.community && w.community.current === 'kek' && window.KekSprite); }
  function kekGear(w) { var V = window.V2Rules, gate = V.kekActivation ? V.kekActivation() : null, g = (w.community && w.community.gear) || {}, o = {};
    (V.V2_SLOTS || []).forEach(function (sl) { var x = g[sl]; if (x && sl !== 'head' && gate != null && x.block >= gate) { var c = itemCols(x.item).slice(); o[sl] = { label: x.label, item: x.item, cols: c }; } });
    return o; }
  /** kekHybFrames: a hybrid with the Kek body (gated). Base = V2Rules.hybridFrames (no PetCore gear: no Kek anchors); worn pieces are drawn by
   * KekSprite's gear layer and pasted where they differ from the bare Kek grid (same pixels a player Kek would show), so gear sits on his body. */
  function kekHybFrames(art, stage, ids) { var fr = V.hybridFrames(art, { stage: stage }), G = wizGearOf(ids); delete G.head; if ((ids || []).indexOf('kek-card') >= 0) G.hand = KekSprite.KEK_CARD;
    if (!Object.keys(G).length) return fr; var P = KekSprite.PAL;
    return fr.map(function (f, n) { var a = KekSprite.draw(stage || 0, n, G), z = KekSprite.draw(stage || 0, n, {}), d = new Uint8ClampedArray(f.data);
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) { var k = a[y][x]; if (!k || k === z[y][x]) continue; var c = P[k] || k; if (c[0] !== '#') continue; var i = (y * 32 + x) * 4;
        d[i] = parseInt(c.slice(1, 3), 16); d[i + 1] = parseInt(c.slice(3, 5), 16); d[i + 2] = parseInt(c.slice(5, 7), 16); d[i + 3] = 255; }
      return { width: 32, height: 32, data: d }; }); }
  /** coldFrames(sp, ids, stage) (2026-10-20, owner): a community pet's Cold Storage portrait. Every community pet in Cold Storage shows at Mythic in
   * its full signature loadout (ARCHIVE entry .loadout in v2-pages.js, data only; Nakamoto is the bare exception). Sprite-sheet species are drawn
   * by their own sprite module in the community palette; the loadout goes through the same gear mapping as a player pet of that species. */
  /* FUNTRUMP (community pet #4; LIVE from V2Rules ACTIVATE_FUNTRUMP_BLOCK = 972,880): c.current === 'funtrump' only once
   * the gate is reached AND Lord Kek is in Cold Storage. His hair is part of him (Headwear sits on top of the fringe). Every slot is drawn by
   * FuntrumpSprite's gear layer (anchors measured on his own frames). Player FUNTRUMPs / FUNTRUMP-body hybrids use the same mapping (ftGearOf). */
  function ftOn(w) { return !!(w && w.community && w.community.current === 'funtrump' && window.FuntrumpSprite); }
  function ftGearOf(ids) { ids = ids || []; var G = wizGearOf(ids.filter(function (id) { return id !== 'ft-samurai-sword'; }));
    if (ids.indexOf('ft-hairspray') >= 0 && window.FuntrumpSprite) G.hand = FuntrumpSprite.FT_SPRAY; /* FUNTRUMP gear pieces: drawn by FuntrumpSprite by item id */
    if (ids.indexOf('ft-samurai-sword') >= 0) G.weapon = { label: 'Samurai sword', item: 'ft-samurai-sword', cols: ['#c8d0da', '#ffd23f'] }; return G; }
  function ftLookOf(art) { return (art && art.ftLook) || (art && art.tierIndex >= 3 ? 'hoodie' : 'suit'); }
  function ftGear(w) { var V = window.V2Rules, gate = V.ACTIVATE_FUNTRUMP_BLOCK, g = (w.community && w.community.gear) || {}, o = {};
    (V.V2_SLOTS || []).forEach(function (sl) { var x = g[sl]; if (x && gate != null && x.block >= gate) o[sl] = { label: x.label, item: x.item, cols: itemCols(x.item).slice() }; }); return o; }
  function ftPetFrames(art, stage, ids) { return FuntrumpSprite.frames(stage || 0, (art && art.bgColor) || '#1f2a44', ftGearOf(ids), { look: ftLookOf(art) }); } /* Rare = suit, Legendary = hoodie */
  function ftHybFrames(art, stage, ids) { var fr = V.hybridFrames(art, { stage: stage }), G = ftGearOf(ids); if (!Object.keys(G).length) return fr; var P = FuntrumpSprite.PAL;
    return fr.map(function (f, n) { var a = FuntrumpSprite.draw(stage || 0, n, G), z = FuntrumpSprite.draw(stage || 0, n, {}), d = new Uint8ClampedArray(f.data);
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) { var k = a[y][x]; if (!k || k === z[y][x]) continue; var c = P[k] || k; if (c[0] !== '#') continue; var i = (y * 32 + x) * 4;
        d[i] = parseInt(c.slice(1, 3), 16); d[i + 1] = parseInt(c.slice(3, 5), 16); d[i + 2] = parseInt(c.slice(5, 7), 16); d[i + 3] = 255; }
      return { width: 32, height: 32, data: d }; }); }
  /* HOMER PEPE (community pet #5, PREVIEW, V2Rules.ACTIVATE_HOMER_BLOCK null): c.current === 'homer' only once the gate is set AND FUNTRUMP is in Cold Storage.
   * No built-in hat: every slot is drawn by HomerSprite's gear layer (anchors on his own frames). */
  function hpOn(w) { return !!(w && w.community && w.community.current === 'homer' && window.HomerSprite); }
  function hpGear(w) { var V = window.V2Rules, gate = V.ACTIVATE_HOMER_BLOCK, g = (w.community && w.community.gear) || {}, o = {};
    (V.V2_SLOTS || []).forEach(function (sl) { var x = g[sl]; if (x && gate != null && x.block >= gate) o[sl] = { label: x.label, item: x.item, cols: itemCols(x.item).slice() }; }); return o; }
  /* sprHybFrames (species-registry, Nov 25 2026): ONE gear layer for every sprite-bodied hybrid (Homer, Rabbit, Groyper, DJ Pepe, Viking and any new pet):
   * the hybrid frames plus only the pixels the sprite's gear changes, in the sprite's palette (S.PAL + optional extra palette). Same pixels as the five copies it replaced. */
  function sprHybFrames(art, stage, ids, S, P, noHead) { var fr = V.hybridFrames(art, { stage: stage }), G = wizGearOf(ids); if (noHead) delete G.head; if (!Object.keys(G).length) return fr; P = P || S.PAL;
    return fr.map(function (f, n) { var a = S.draw(stage || 0, n, G), z = S.draw(stage || 0, n, {}), d = new Uint8ClampedArray(f.data);
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) { var k = a[y][x]; if (!k || k === z[y][x]) continue; var c = P[k] || k; if (c[0] !== '#') continue; var i = (y * 32 + x) * 4;
        d[i] = parseInt(c.slice(1, 3), 16); d[i + 1] = parseInt(c.slice(3, 5), 16); d[i + 2] = parseInt(c.slice(5, 7), 16); d[i + 3] = 255; }
      return { width: 32, height: 32, data: d }; }); }
  function sprPal(S, ex) { return ex && S[ex] ? Object.assign({}, S.PAL, S[ex]) : S.PAL; }
  function hpHybFrames(art, stage, ids) { return sprHybFrames(art, stage, ids, HomerSprite); }
  /* THE WHITE RABBIT (community pet #6, PREVIEW, V2Rules.ACTIVATE_RABBIT_BLOCK null): c.current === 'rabbit' only once the gate is set AND Homer is in Cold Storage.
   * No built-in hat: every slot is drawn by RabbitSprite's gear layer (anchors on his own frames). Same shape as Homer's. */
  function wrOn(w) { return !!(w && w.community && w.community.current === 'rabbit' && window.RabbitSprite); }
  function wrGear(w) { var V = window.V2Rules, gate = V.ACTIVATE_RABBIT_BLOCK, g = (w.community && w.community.gear) || {}, o = {};
    (V.V2_SLOTS || []).forEach(function (sl) { var x = g[sl]; if (x && gate != null && x.block >= gate) o[sl] = { label: x.label, item: x.item, cols: itemCols(x.item).slice() }; });
    /* owner Nov 6 7:04 AM CT: community White Rabbit never wears shades / glasses; open ruby eyes (wr-shades stays in the player drop pool) */
    if (o.face && (o.face.item === 'wr-shades' || /shade|sunglass|glass/i.test(String(o.face.label || o.face.item || '')))) delete o.face;
    return o; }
  function wrHybFrames(art, stage, ids) { return sprHybFrames(art, stage, ids, RabbitSprite, Object.assign({}, RabbitSprite.PAL, RabbitSprite.WRC || {})); }
  /* GROYPER (community pet #7, PREVIEW, V2Rules.ACTIVATE_GROYPER_BLOCK null): c.current === 'groyper' only once the gate is set AND the White Rabbit is in Cold Storage.
   * Drawn bare on the community panel (raise-tip rule); player Groypers and Groyper-body hybrids get GroyperSprite's gear layer. */
  function gpOn(w) { return !!(w && w.community && w.community.current === 'groyper' && window.GroyperSprite); }
  function gpHybFrames(art, stage, ids) { return sprHybFrames(art, stage, ids, GroyperSprite, Object.assign({}, GroyperSprite.PAL, GroyperSprite.GPC || {})); }
  /* VIKING-body hybrid (viking-1of1 PREVIEW, inert): the hybrid frames plus VikingSprite's gear layer (only pixels gear changes), like Homer's */
  function djHybFrames(art, stage, ids) { return sprHybFrames(art, stage, ids, DjPepeSprite); }
  /* VIKING-body hybrid (viking-1of1 PREVIEW, inert): the hybrid frames plus VikingSprite's gear layer (only pixels gear changes), like Homer's */
  function vikHybFrames(art, stage, ids) { return sprHybFrames(art, stage, ids, VikingSprite, null, true); }
  var COLD_SPRITES = {}; SPX.community().forEach(function (s) { if (s.sprite && s.sprite.draw) COLD_SPRITES[s.id] = function () { return window[s.sprite.g]; }; }); /* species-registry: every community pet with its own sprite */
  function coldFrames(sp, ids, stage) { var S = COLD_SPRITES[sp] && COLD_SPRITES[sp](); if (!S) return null; var G = wizGearOf(ids);
    if (sp === 'funtrump') G = ftGearOf(ids);
    if (sp === 'kek' && (ids || []).indexOf('kek-card') >= 0 && S.KEK_CARD) G.hand = S.KEK_CARD; /* nemes stays; a worn head piece is drawn on it */
    var fr = S.frames(stage, '#2a3a2e', G, { community: true }); return stage === 5 && MYTH_PREVIEW ? mythFx(fr, function (bg) { return S.frames(stage, bg, G, { community: true }); }, MYTH_PREVIEW) : fr; }
  function contestFrames(art, stage, ids) { var G = wizGearOf(ids); return ContestSprite.frames(art.species, stage || 0, (art && art.bgColor) || '#14101e', G); } /* contest pets: worn gear drawn by ContestSprite.gearLayer */
  function kekPetFrames(art, stage, ids) { var G = wizGearOf(ids); if ((ids || []).indexOf('kek-card') >= 0) G.hand = KekSprite.KEK_CARD; return KekSprite.frames(stage || 0, (art && art.bgColor) || '#2a3a2e', G, {}); }
  /** Card flavour (owner Q4): shown as a tap-to-see line on his card only, no game effect. */
  var KEK_CARD = 'Card: ⚔ 25 · 🛡 38 · ❤ 42 · Element: Eye · Rareness: ∞ · "All Pepes worship Lord Kek as the most powerful Pepe in existence. ~Godhead~" (flavour only)';
  function communityFrames(w) { var c = w && w.community; if (gpOn(w)) return GroyperSprite.frames(c.groyperStage || 0, '#2a3a2e', {}, { community: true }); /* GROYPER (PREVIEW, inert): drawn bare like the Rabbit */ if (wrOn(w)) return RabbitSprite.frames(c.rabbitStage || 0, '#2a3a2e', {}, { community: true }); /* raise-tip (Nov 24 2026): community gear rolls retired from the page, he is drawn bare (wrGear kept for reference) */ /* THE WHITE RABBIT (PREVIEW, inert) */ if (hpOn(w)) return HomerSprite.frames(c.homerStage || 0, '#2a3a2e', hpGear(w), { community: true }); if (ftOn(w)) return FuntrumpSprite.frames(c.funtrumpStage || 0, '#1f2a44', ftGear(w), { community: true }); if (kekOn(w)) return KekSprite.frames(c.kekStage || 0, '#2a3a2e', kekGear(w), { community: true }); if (c && c.returned && window.WizardSprite) return WizardSprite.frames(c.wizardStage || 0, '#2a3a2e', c.wizardStage > 0 ? wizardGear(w) : { head: WizardSprite.WIZARD_HAT }, { community: true }); /* purple = community-pet-only palette */
    return nakaFrames(w); }
  function nakaFrames(w) { var NG = window.GenPetCore || PetCore, live = window.PetCore; if (V2Gear.reworkNakamoto) V2Gear.reworkNakamoto(NG);
    var nk = Object.assign(NG.characterPet('nakamoto', { tier: 'legendary' }), { band: 'none', crown: 'none', armor: 'none', cape: 'none', weapon: 'none', background: 'solid', bgColor: '#2a3a2e', pattern: 'none' });
    var ids = w && V.communityGear ? V.communityGear(w) : [];
    if (!ids.length) return [0, 1, 2, 3].map(function (f) { return NG.render(nk, { stage: 5, frame: f, gearOverride: {} }); });
    window.PetCore = NG; try { return framesWith(nk, 5, ids, [], 6); } finally { window.PetCore = live; } }
  /** communityGearText(w): 'Headwear: X · Grip: Y' (or '' when Nakamoto has no community gear yet). */
  function communityGearText(w) { var g = (w && w.community && w.community.gear) || {}; return (V.V2_SLOTS || []).filter(function (s) { return g[s]; }).map(function (s) { return V.slotLabel(s) + ': ' + g[s].label + (g[s].legendary ? ' ★' : ''); }).join(' · '); }
  /* community-gear-hover (owner Oct 29 2026 [pt2180u]: "just hovering on Homer should be the fix"). DISPLAY ONLY. Hover (desktop) or tap (phone) the
   * community pet sprite: a small tooltip lists only the pieces his sprite draws, item name + rarity. Same gates as hpGear/ftGear/kekGear. */
  function communityTipItems(w) { var g = (w && w.community && w.community.gear) || {}, gate = gpOn(w) ? V.ACTIVATE_GROYPER_BLOCK : wrOn(w) ? V.ACTIVATE_RABBIT_BLOCK : hpOn(w) ? V.ACTIVATE_HOMER_BLOCK : ftOn(w) ? V.ACTIVATE_FUNTRUMP_BLOCK : kekOn(w) ? (V.kekActivation ? V.kekActivation() : null) : undefined;
    return (V.V2_SLOTS || []).filter(function (sl) { var x = g[sl]; return x && (gate === undefined || (gate != null && x.block >= gate)) && !(kekOn(w) && sl === 'head'); })
      .map(function (sl) { var x = g[sl], t = x.legendary ? 3 : (x.tier || 0); return { slot: sl, slotName: V.slotLabel ? V.slotLabel(sl) : sl, label: x.label, t: t, tierName: (V.TIER_LABELS || [])[t] || '', legendary: !!x.legendary, tx: x.tx, block: x.block }; }); }
  /* community-roll-tip (Nov 1 2026, rework of community-roll-clarity 17d5564f to fit this hover/tap tooltip). DISPLAY ONLY, no rule touched.
   * communityTipHtml(w, me): '<pet> wears' + each worn piece as slot: name + rarity pill, then 'Your recent community rolls' (last 3 by this wallet,
   * newest first) with where each one is now. */
  function ctPill(t, nm, leg) { return '<span class="pill tier tier-' + TID[t] + '">' + esc(nm) + (leg ? ' ★' : '') + '</span>'; }
  /* raise-tip (Jake Nov 24 2026: "this pop up is odd, he doesnt look like he has any gear ... do something cooler for players to engage with it").
   * DISPLAY ONLY, no rule touched. Community gear rolls are retired from the page: the current community pet is drawn bare and the tooltip
   * becomes a 'raise him together' card: stage + bar to Mythic, what Mythic unlocks, YOUR share of his care (every burn feeds him) and the top raisers.
   * Shares come from the rules' own per-wallet care map (w[<pet key>].by = what each wallet burned since the last pet's Mythic); the fast world
   * reads the same map from summary.community.raisers (tools/sync-server/split.js). No map yet => the share lines are left out. */
  var RAISE_PETS = {}; SPX.community().forEach(function (s) { if (s.community.no >= 3) RAISE_PETS[s.id] = s.community.eggs ? { emoji: s.emoji, eggs: SPX.shortName(s.id) + ' eggs start hatching (1 in 777)' } : { emoji: s.emoji }; }); /* species-registry: Lord Kek (#3) onward */
  function raisersOf(w) { var c = (w && w.community) || {}, k = c.current, R = w && k && w[k], out;
    if (R && R.by) out = Object.keys(R.by).map(function (a) { return { address: a, amount: R.by[a] }; });
    else if (c.raisers && c.raisers.pet === k && c.raisers.list) out = c.raisers.list.map(function (x) { return { address: x[0], amount: x[1] }; });
    if (!out) return null; out = out.filter(function (x) { return x.amount > 0; }); out.sort(function (a, b) { return b.amount - a.amount || (a.address < b.address ? -1 : 1); }); return out; }
  function shortAddr(a) { a = String(a || ''); return a.length > 12 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }
  function bigN(n) { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : Math.floor(n).toLocaleString('en-US'); }
  /* raise-today (Dec 3 2026, pet-type audit fun lens). DISPLAY ONLY. 'Your burns fed him X today': this browser keeps, per community pet and
   * local day, what the wallet and everyone had fed him when the day's first look happened (the rules' per-wallet map is a running total). The
   * first look of a day is the baseline, so the line counts from then; the day before's last look is used when it is from yesterday. */
  var RT_KEY = 'xcpets-raise-today-v1';
  function raiseToday(pet, me, mine, fed) { if (!pet || !me) return null; var day = new Date(), d = day.getFullYear() + '-' + (day.getMonth() + 1) + '-' + day.getDate(), m = {};
    try { m = JSON.parse(localStorage.getItem(RT_KEY) || '{}') || {}; } catch (e) { return null; }
    var k = pet + '|' + me, r = m[k];
    if (!r || r.d !== d) r = { d: d, m0: r && r.yd === d ? r.lm : mine, f0: r && r.yd === d ? r.lf : fed };
    var y = new Date(day.getTime() + 864e5); r.yd = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate(); r.lm = mine; r.lf = fed; /* tomorrow's baseline = this last look */
    Object.keys(m).forEach(function (q) { if (q.indexOf(pet + '|') !== 0) delete m[q]; }); m[k] = r; try { localStorage.setItem(RT_KEY, JSON.stringify(m)); } catch (e) { }
    return { mine: Math.max(0, mine - r.m0), all: Math.max(0, fed - r.f0) }; }
  function raiseTipHtml(w, me) { var c = (w && w.community) || {}, P = RAISE_PETS[c.current], V2 = window.V2Rules || V; if (!P || !V2.COMMUNITY_THRESHOLDS) return null;
    var N = V2.STAGE_NAMES || [], st = c.petStage || 0, G = communityGoal(w), fed = G.fed, left = G.toMythic, pct = G.pct;
    var h = '<div class="rt-top"><b>' + P.emoji + ' ' + esc(c.petName || 'The community pet') + '</b> <span class="pill">' + esc(N[st] || '') + '</span></div>';
    h += '<div class="rt-bar" aria-hidden="true"><i style="width:' + pct.toFixed(1) + '%"></i>' + (G.nextPct != null && G.nextName !== 'Mythic' ? '<s style="left:' + G.nextPct.toFixed(1) + '%" title="' + esc(G.nextName) + '"></s>' : '') + '</div>';
    h += '<div class="small"><b>' + fmtN(fed) + '</b> of ' + fmtN(G.goal) + ' XCPETS fed (' + Math.floor(pct) + '%)</div>';
    h += '<div class="small">' + (left ? (G.toNext && G.nextName !== 'Mythic' ? esc(G.nextName) + ' in ' + fmtN(G.toNext) + ' · ' : '') + '<b>Mythic</b> in ' + fmtN(left) : '<b>Mythic reached!</b>') + '</div>';
    h += '<div class="small muted">Every XCPETS burn feeds him: hatches, meals, fights, breeding, all of it.</div>';
    if (left) h += '<div class="ctip-h small">🌕 <b>At Mythic:</b> every burn costs half (the next halving)' + (P.eggs ? ' and ' + esc(P.eggs) : '') + '.</div>';
    var PZ = V2.raisersOn && V2.raisersOn() && V2.RAISER_PRIZES && V2.RAISER_PRIZES[c.current], gl = function (id) { var x = ((window.V2Gear && V2Gear.WR_RAISER_GEAR) || []).filter(function (g) { return g[0] === id; })[0]; return x ? x[1] : id; };
    if (PZ && left) h += '<div class="ctip-h small">🎁 <b>Raiser prizes at Mythic:</b> everyone who fed him ' + fmtN(V2.RAISER_MIN) + '+ gets a <b>' + esc(gl(PZ.all)) + '</b>; the top ' + V2.RAISER_TOP + ' also get the <b>' + esc(gl(PZ.top)) + '</b>.</div>'; /* community raiser prizes (rules grantRaisers, gated) */
    var rs = raisersOf(w);
    if (rs) { var i = -1, mine = 0; rs.forEach(function (x, n) { if (me && x.address === me) { i = n; mine = x.amount; } });
      h += '<div class="ctip-h small">🫵 ' + (!me ? 'Connect a wallet to see your share.' : i >= 0 ? 'You raised <b>' + bigN(mine) + '</b> (' + (100 * mine / Math.max(fed, 1e-9)).toFixed(mine / fed >= 0.1 ? 0 : 1) + '%) · <b>#' + (i + 1) + '</b> of ' + rs.length + ' raisers' : 'You have not fed him yet. Any burn counts!') + '</div>';
      var td = me && i >= 0 ? raiseToday(c.current, me, mine, fed) : null;
      if (td && td.mine > 0) h += '<div class="small rt-today">🔥 Today your burns fed him <b>' + bigN(td.mine) + '</b>' + (td.all > td.mine ? ' (' + Math.round(100 * td.mine / td.all) + '% of today\'s ' + bigN(td.all) + ')' : td.all > 0 ? ' (all of today\'s!)' : '') + '</div>';
      else if (td && td.all > 0) h += '<div class="small rt-today muted">Today the herd fed him ' + bigN(td.all) + '. Any burn of yours joins in.</div>';
      if (rs.length) h += '<div class="small rt-lb"><b>🏆 Top raisers</b>' + rs.slice(0, 3).map(function (x, n) { return '<div' + (me && x.address === me ? ' class="rt-me"' : '') + '>' + ['🥇', '🥈', '🥉'][n] + ' ' + esc(shortAddr(x.address)) + ' · ' + bigN(x.amount) + '</div>'; }).join('') + '</div>'; }
    return h; }
  function communityTipHtml(w, me) { var rt = raiseTipHtml(w, me); if (rt) return rt; /* raise-tip: the current community pet (gear rolls retired) */
    var c = (w && w.community) || {}, nm = c.petName || 'The community pet', it = communityTipItems(w), worn = {}, vis;
    vis = {}; it.forEach(function (e) { if (e.tx) worn[e.tx] = 1; vis[e.slot] = e; });
    var h = '<div><b>' + esc(nm) + (it.length ? ' wears' : ': no gear yet') + '</b></div>' + it.map(function (e) { return '<div>' + esc(e.slotName) + ': ' + esc(e.label) + ' ' + ctPill(e.t, e.tierName, e.legendary) + '</div>'; }).join('');
    var mine = me ? (c.gearLog || []).filter(function (g) { return g.by === me; }).slice(-3).reverse() : [];
    if (mine.length) h += '<div class="ctip-h"><b>🎲 Your recent community rolls</b></div>' + mine.map(function (g) { var t = g.legendary ? 3 : (g.tier || 0), cur = vis[g.slot]; /* only a piece the sprite draws can 'replace' a roll */
      var st = worn[g.tx] ? '✓ worn now' : cur && cur.tx !== g.tx && cur.block >= g.block ? 'replaced by ' + esc(cur.label) : 'not worn now';
      return '<div>' + esc(g.label) + ' ' + ctPill(t, (V.TIER_LABELS || [])[t] || '', !!g.legendary) + ' <span class="muted">' + st + '</span></div>'; }).join('');
    return h; }
  function bindCommunityTip(cv, w, me) { if (!cv) return; cv._ctipW = w; cv._ctipMe = me; if (cv._ctip) return; cv._ctip = 1;
    var tip = document.createElement('div'); tip.className = 'ctip small'; tip.setAttribute('role', 'tooltip'); tip.id = 'ctip' + (cv.id ? '-' + cv.id : ''); tip.hidden = true; document.body.appendChild(tip); cv.setAttribute('aria-describedby', tip.id);
    function show() { var w2 = cv._ctipW, it = communityTipItems(w2); if (!w2 || (communityGap && communityGap(w2))) return;
      tip.innerHTML = communityTipHtml(w2, cv._ctipMe); /* community-roll-tip: slot + rarity per worn piece, your recent community rolls */
      tip.hidden = false; place(); }
    function place() { var r = cv.getBoundingClientRect(), tw = tip.offsetWidth, x = r.left + r.width / 2 - tw / 2;
      tip.style.left = Math.max(6, Math.min(x, document.documentElement.clientWidth - tw - 6)) + 'px'; tip.style.top = (r.bottom + 6) + 'px'; }
    function hide() { tip.hidden = true; }
    var pt = 'mouse'; cv.addEventListener('pointerdown', function (e) { pt = e.pointerType; }); cv.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') show(); }); cv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    cv.addEventListener('click', function (e) { e.stopPropagation(); if (tip.hidden) show(); else if (pt !== 'mouse') hide(); }); /* tap toggles on phones */
    document.addEventListener('click', function (e) { if (e.target !== cv) hide(); }); ['resize', 'scroll'].forEach(function (ev) { window.addEventListener(ev, function () { if (!tip.hidden) place(); }, true); }); }
  /** communityWearing(w): 'Wearing: Headwear: X · …' or 'Wearing: no gear yet' (always shown for the community pet). */
  function communityWearing(w) { if (kekOn(w)) { var kg = kekGear(w), kt = Object.keys(kg).map(function (sl) { return kg[sl].label + (kg[sl].signature ? ' ★' : ''); }).join(' · '); return 'Wearing: ' + (kt || 'his nemes (part of him)'); }
    var t = communityGearText(w), c = w && w.community, g = (c && c.gear) || {};
    if (c && c.returned && !g.head && window.WizardSprite) t = 'Headwear: Wizard Hat ★ (signature)' + (t ? ' · ' + t : ''); /* synthetic signature piece, display only */
    return 'Wearing: ' + (t || 'no gear yet'); }
  /** familyHtml(w, p): the family line for the pet popup AND the public pet page (2026-10-15, Jake). Parents linked ('none (hatched from a mint)' for
   * minted pets), every breeding partner with block and the resulting egg/pet linked, breedings n/max (+ cooldown). Display only. */
  /* family-tree-fix (2026-10-19, display only): dead / released parents, partners and children are marked (🪦 / released); 'Bred with' is grouped by
   * partner with a count, and after FAM_SHOW children the rest fold away behind a 'Show all' toggle (reads well at 390px). */
  var FAM_SHOW = 6;
  function goneOf(q) { if (q && q.id === 1765) return ''; return !q ? '' : q.dead ? 'dead' : q.released ? (/^offered to\b/i.test(String(q.usedUp || '')) ? 'sacrificed' : 'released') : ''; }
  function goneMark(q) { var g = goneOf(q); return g === 'dead' ? ' <span class="fgone" title="Died">🪦</span>' : g === 'sacrificed' ? ' <span class="fgone">(sacrificed)</span>' : g === 'released' ? ' <span class="fgone">(released)</span>' : ''; }
  function familyHtml(w, p, tip) { var V2 = window.V2Rules, L = function (id) { var q = w.byId[id]; return '<a href="pet.html?id=' + id + '"' + (goneOf(q) ? ' class="fgonelink"' : '') + '>' + (q ? esc(q.name) + ' ' : '') + '#' + id + '</a>' + goneMark(q); }, out = [];
    var og = originOf(w, p); /* glitch-display-1102: a quest jackpot egg has one parent and was not bred; grant eggs were not minted by a burn */
    out.push('<b>Parents:</b> ' + (p.jackpot ? L(p.jackpot.from) + ' × a wild Legendary ' + esc(spName(p.jackpot.wild)) + ' <span class="muted">(' + esc(og.line) + ')</span>' : p.parents && p.parents.length ? p.parents.map(L).join(' × ') + ' <span class="muted">(bred at block ' + Number(p.hatchBlock).toLocaleString('en-US') + ')</span>' : 'none <span class="muted">(' + esc(og.line) + ')</span>'));
    var groups = [], byMate = {}, nKids = 0;
    (p.children || []).forEach(function (cid) { var c = w.byId[cid]; if (!c || !c.parents || c.jackpot) return; var mate = c.parents.filter(function (x) { return String(x) !== String(p.id); })[0], k = String(mate);
      if (!byMate[k]) { byMate[k] = { mate: mate, kids: [] }; groups.push(byMate[k]); } byMate[k].kids.push(c); nKids++; });
    var jks = (w.pets || []).filter(function (c) { return c && c.jackpot && String(c.jackpot.from) === String(p.id); }); /* the rules do not add jackpot eggs to children, so find them by jackpot.from */
    if (jks.length) out.push('<b>Quest jackpot eggs:</b> ' + jks.map(function (c) { return L(c.id) + ' <span class="muted">(block ' + nfmt(c.hatchBlock) + ', with a wild Legendary ' + esc(spName(c.jackpot.wild)) + ')</span>'; }).join(', '));
    if (!groups.length) out.push('<b>Bred with:</b> nobody yet');
    else { var shown = 0, gh = groups.map(function (g) { var first = shown;
        var ks = g.kids.map(function (c, i) { var hide = shown++ >= FAM_SHOW; return '<span class="fbkid' + (hide ? ' fmore' : '') + '">' + (i ? ', ' : '') + '<a href="pet.html?id=' + c.id + '" title="block ' + Number(c.hatchBlock).toLocaleString('en-US') + '"' + (goneOf(c) ? ' class="fgonelink"' : '') + '>' + (c.stage === 0 ? 'Egg ' : '') + '#' + c.id + ' ' + esc(c.name) + '</a>' + goneMark(c) + '</span>'; });
        var hid = ks.filter(function (x) { return x.indexOf('fbkid fmore') >= 0; }).length, vis = ks.length - hid;
        return '<div class="fbgroup' + (first >= FAM_SHOW ? ' fmore' : '') + '">' + (g.mate != null ? L(g.mate) : '?') + ' <span class="fbcount">' + g.kids.length + (g.kids.length === 1 ? ' child' : ' children') + '</span>: ' + ks.join('') +
          (hid && vis ? ' <span class="fbless muted">+' + hid + ' more</span>' : '') + '</div>'; }).join('');
      out.push('<b>Bred with:</b> ' + groups.length + ' partner' + (groups.length === 1 ? '' : 's') + ', ' + nKids + ' ' + (nKids === 1 ? 'child' : 'children') + '<div class="fbred">' + gh +
        (nKids > FAM_SHOW ? '<button type="button" class="fbtoggle" onclick="this.parentNode.classList.toggle(\'open\')"><span class="fbmore">Show all ' + nKids + ' children ▾</span><span class="fbfew">Show fewer ▴</span></button>' : '') + '</div>'); }
    if (p.carried && p.carried.length) out.push('<b>Carries:</b> ' + p.carried.map(function (c) { return esc(V2 && V2.speciesLabel ? V2.speciesLabel(c.species) : c.species) + ' traits from ' + L(c.from) + ' <span class="muted">(' + esc(String(c.stat).toUpperCase()) + ' ' + c.value + ' floor for its future children)</span>'; }).join(' · '));
    var cdCool = V2 && (V2.mgBreedCool ? V2.mgBreedCool(p, tip + 1) : V2.BREED_COOLDOWN), cdLeft = V2 && p.lastBreed != null && tip != null ? cdCool - (V2.span ? V2.span(tip, p.lastBreed) : (tip - p.lastBreed)) : 0;
    var cd = cdLeft > 0 ? ' · cooldown ' + cdLeft + ' blocks' : '';
    var jkn = jks.filter(function (c) { return c.jackpot.child && (c.twinOf == null || c.id < c.twinOf); }).length; /* JACKPOT CHILD (gated in v2-rules): counted jackpot eggs, a twin pair once; JACKPOT NO-BREED (gated): from that gate they use no lifetime breed */
    out.push('<b>Breedings:</b> ' + (p.breeds || 0) + (V2 && V2.breedCapOn && V2.breedCapOn(tip) ? '/' + V2.BREED_MAX : '') + (jkn ? ' <span class="muted">(' + jkn + ' from ' + (jkn === 1 ? 'a quest jackpot egg' : 'quest jackpot eggs') + (V2 && V2.jackpotNobreedOn && V2.jackpotNobreedOn(tip) ? (jkn === 1 ? ', which doesn\u2019t use a lifetime breed' : ', which don\u2019t use lifetime breeds') : '') + ')</span>' : '') + cd);
    if (V2 && V2.breedsLeft) { var bl = V2.breedsLeft(p, tip); out.push('<b>Lifetime breeds:</b> <span class="brused' + (bl.left ? '' : ' brcap') + '">' + bl.used + '/' + bl.cap + '</span> used · ' + (bl.left ? bl.left + ' left' : 'no breeds left') + ' <span class="muted">(Gen ' + genOf(w, p) + ')</span>'); }
    var xb = breedExtrasHtml(w, p); if (xb) out.push(xb);
    return '<div class="small famline">' + out.map(function (x) { return '<div>' + x + '</div>'; }).join('') + '</div>'; }
  /** breedExtrasHtml(w, p): breeding v2 display: traded body parts, mutation, throwback trait and breeder badges (display only). */
  function breedExtrasHtml(w, p) { var V2 = window.V2Rules; if (!V2 || !V2.breederBadges) return ''; var out = [];
    if (p.hybrid && p.hybrid.parts && p.hybrid.parts.length) out.push('<b>Traded parts:</b> ' + p.hybrid.parts.map(function (q) { return esc(V2.partLabel(q)); }).join(', '));
    if (p.mutation && V2.mutationLabel) { var ml = V2.mutationLabel(p.mutation).split(': '); out.push('<b>' + esc(ml[0]) + (ml[1] ? ':</b> ' + esc(ml[1]) : '</b>') + ' <span class="muted">' + esc(mutationWhat(p.mutation) + '. Looks only. ' + mutationOdds(p)) + '</span>'); }
    if (p.shows && V2.hiddenLabel) out.push('<b>Throwback:</b> ' + esc(V2.hiddenLabel(p.shows)) + (p.shows === 'oddeyes' && p.oddEye && V2.ODD_EYE_COLOURS ? ' (' + esc(V2.ODD_EYE_COLOURS[p.oddEye.col % V2.ODD_EYE_COLOURS.length].id) + ')' : ''));
    if (p.supreme) out.push('<b>' + p.supreme.title + ':</b> <span class="chip brbadge">\uD83D\uDC51 ' + (p.supreme.first ? 'First ever' : '1 of 1') + '</span> <span class="muted">' + (p.supreme.ow ? 'one-time egg for the game\'s keeper, its babies are hybrids' : p.supreme.jx ? 'one-time thank-you egg for the #1 all-time XCPETS burner, its babies are hybrids' : p.supreme.id === 'bo' ? 'Bo Jackson, granted once as an egg' : p.supreme.id === 'rarepigeon' ? 'Rarepigeon, the first rare pigeon, granted once as an egg with its bread, scroll, leg tube and courier cap' : 'one-time egg for the ' + (p.supreme.id === 'archmage' ? '#1 all-time XCPETS burner' : 'top XCPETS holder')) + ' at block ' + Number(p.supreme.gate).toLocaleString('en-US') + '. Feed it to hatch; it grows through every stage and its look is fixed' + (V2.grantBreedOn && V2.grantBreedOn((w && w.tip || 0) + 1) ? '; it can breed, fight and wear gear like any pet.' : ' and it can\'t breed.') + '</span>');
    if (p.contest) out.push('<b>' + esc(p.contest.title) + ':</b> <span class="chip brbadge">\uD83C\uDFC6 1 of 1</span> <span class="muted">one-time prize egg granted at block ' + Number(p.contest.gate).toLocaleString('en-US') + '. Feed it to hatch; it grows through every stage, breeds, fights and wears gear. Its babies are normal pets.</span>');
    if (p.burnLord) out.push('<b>Burn Lord edition:</b> <span class="chip brbadge">\uD83D\uDD25 ' + p.burnLord.n + ' of ' + p.burnLord.of + '</span> <span class="muted">one-time grant to the top ' + p.burnLord.of + ' burners (rank ' + p.burnLord.rank + ', ' + Math.round(p.burnLord.total).toLocaleString('en-US') + ' XCPETS burned to the end of block ' + Number(p.burnLord.gate).toLocaleString('en-US') + '). Granted as an egg: feed it to hatch; it grows through every stage and its look is fixed' + (V2.grantBreedOn && V2.grantBreedOn((w && w.tip || 0) + 1) ? '; it can breed, fight and wear gear like any pet.' : ' and it can\'t breed.') + '</span>');
    /* glitch-display-1102: stat and tier changes made by rules after birth, so a pet's numbers are not a mystery (display only) */
    var TN = ['Common', 'Uncommon', 'Rare', 'Legendary'], ch = [];
    [p.wizTier, p.wizTier2].forEach(function (t) { if (t) ch.push('Bitcoin Wizard tier rule at block ' + nfmt(t.block) + ': ' + (TN[t.from] || t.from) + ' to ' + (TN[t.to] || t.to) + ' (each stat ' + (t.bonus >= 0 ? '+' : '') + t.bonus + ', looks kept)'); });
    if (p.grantPower) ch.push('grant power boost at block ' + nfmt(p.grantPower.block) + ': total power ' + p.grantPower.from + ' to ' + p.grantPower.to + ' (rule for 1 of 1 and Burn Lord eggs)');
    if (p.findPower) ch.push('rare find power at block ' + nfmt(p.findPower.block) + ': total power ' + p.findPower.from + ' to ' + p.findPower.to + ' (' + ({ star: 'Star-Lord Kek, about 1 in 78,000 eggs', top: 'Wizard, Lord Kek or DJ Pepe egg', slot: '1 in 777 slot pet or weird hatch' }[p.findPower.band] || 'rare find') + ')');
    var shN = p.shards ? Object.keys(p.shards).reduce(function (a, k) { return a + (p.shards[k] || 0); }, 0) : 0; /* POWER SHARDS (quest-shards-1103), display only */
    if (shN) ch.push('+' + shN + ' shard point' + (shN === 1 ? '' : 's') + ' (' + Object.keys(p.shards).filter(function (k) { return p.shards[k]; }).map(function (k) { return k.charAt(0).toUpperCase() + k.slice(1) + ' +' + p.shards[k]; }).join(', ') + ')' + (p.shardsIn ? ', ' + p.shardsIn + ' passed down from its parents at half strength' : '') + ' (15 at most, 8 in one stat)');
    if (p.questBoost) ch.push('+' + p.questBoost + ' stat point' + (p.questBoost === 1 ? '' : 's') + ' from Legendary Haul quests (3 at most)');
    if (ch.length) out.push('<b>Stat changes:</b> <span class="muted">' + esc(ch.join('; ')) + '.</span>');
    var bd = badgesOf(w, p); if (bd.length) out.push('<b>Badges:</b> ' + bd.map(function (x) { return '<span class="chip brbadge" title="' + esc(x.tip) + '">' + x.icon + ' ' + esc(x.name) + '</span>'; }).join(' '));
    return out.join('</div><div>'); }
  /** God-born (display only, owner Oct 31 2026 7:07 AM CT): a small pixel halo badge plus 'God-born' for a baby of two Gods (V2Rules.godBornOf). No stat effect. */
  var HALO_PX = ['...xxxxxxx...', '.xxHHHHHHHxx.', 'xHHx.....xHHx', 'xHHx.....xHHx', '.xxHHHHHHHxx.', '...xxxxxxx...'];
  function haloSvg() { var r = ''; HALO_PX.forEach(function (row, y) { for (var x = 0; x < row.length; x++) { var c = row[x]; if (c !== '.') r += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + (c === 'H' ? '#ffe58a' : '#c9a227') + '"/>'; } });
    return '<svg class="gb-halo" viewBox="0 0 13 6" width="20" height="10" shape-rendering="crispEdges" aria-hidden="true">' + r + '</svg>'; }
  function godBornChip(w, p, cls) { var V2 = window.V2Rules; if (!V2 || !V2.godBornOf || !V2.godBornOf(w, p)) return '';
    return '<span class="' + (cls || 'chip') + ' godborn" title="Bred from two Gods (resurrected parents #' + p.parents[0] + ' and #' + p.parents[1] + '). Display only.">' + haloSvg() + ' ' + (V2.GOD_BORN_LABEL || 'God-born') + '</span>'; }
  /* glitch-display-1102 (owner Nov 1 2026 11:03 PM CT 'fix all that', display only, no rule change): how a pet came to be (originOf), its generation
   * counting a quest jackpot egg (one parent) as one more than that parent (genOf; V2Rules.genOf only counts two-parent breeds and stays as it is),
   * its mutation explained (mutationChip / mutationTip / mutationRow) with the odds of the roll that actually made it (badgesOf fixes the MUTANT tip).
   * JACKPOT_ODDS mirrors v2-rules.js JACKPOT (not exported); tools/glitch-display-test.js fails if they drift. */
  var JACKPOT_ODDS = { twin1In: 5, mutation1In: 5, hidden1In: 3, legMix1In: 2 };
  var NFMT = null; try { NFMT = new Intl.NumberFormat('en-US'); } catch (e) {}
  function nfmt(n) { return NFMT ? NFMT.format(Number(n)) : Number(n).toLocaleString('en-US'); } /* freeze-hunt: one shared formatter */
  /* genOf: like V2Rules.genOf but a one-parent quest jackpot egg counts too (parent gen + 1); memoised per world, cycle-safe */
  var GEN_MEMO = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function genOf(w, p) { if (!p) return 0; var m = GEN_MEMO && w ? GEN_MEMO.get(w) : null; if (!m) { m = {}; if (GEN_MEMO && w) GEN_MEMO.set(w, m); }
    var go = function (q, d) { if (!q || !q.parents || !q.parents.length || d > 400) return 0; if (q.genN != null) return q.genN; /* fast pages: the server's whole-game count (split.js genCounter) */ if (m[q.id] != null) return m[q.id]; var g = 0;
      q.parents.forEach(function (id) { var r = w && w.byId && w.byId[id]; g = Math.max(g, 1 + (r ? go(r, d + 1) : 0)); }); m[q.id] = g; return g; };
    return go(p, 0); }
  function spName(s) { var V2 = window.V2Rules; return V2 && V2.speciesLabel ? V2.speciesLabel(s) : s; }
  /** originOf(w, p): { kind, chip, title, line } for any pet. kind: jackpot | bred | hybrid | supreme | contest | burnLord | wizGrant | electric | live | hatched */
  function originOf(w, p) { if (!p) return { kind: 'hatched', chip: '🥚 Hatched', title: '', line: '' };
    var ps = p.parents || [], b = p.hatchBlock, tw = p.twinOf ? ', a twin of #' + p.twinOf : '';
    if (p.jackpot) { var j = p.jackpot; return { kind: 'jackpot', chip: '🎰 Quest jackpot', line: 'from a quest jackpot at block ' + nfmt(j.block != null ? j.block : b) + tw,
      title: 'A Jackpot Egg from #' + j.from + '\'s quest at block ' + nfmt(j.block != null ? j.block : b) + ': #' + j.from + ' crossed with a wild Legendary ' + spName(j.wild) + '. One parent, so it is one generation after #' + j.from + '. Jackpot Eggs roll boosted extras: mutation 1 in ' + JACKPOT_ODDS.mutation1In + ', twins 1 in ' + JACKPOT_ODDS.twin1In + ', hidden trait 1 in ' + JACKPOT_ODDS.hidden1In + ', Legendary three-way look 1 in ' + JACKPOT_ODDS.legMix1In + ' (hybrids).' }; }
    if (ps.length >= 2) { var hy = !!(p.hybrid || (p.art && p.art.hybrid)); return { kind: hy ? 'hybrid' : 'bred', chip: hy ? '🧬 Hybrid' : '💞 Bred', line: 'bred at block ' + nfmt(b) + ' from #' + ps[0] + ' and #' + ps[1] + tw, title: 'Bred from #' + ps[0] + ' and #' + ps[1] + ' at block ' + nfmt(b) + tw }; }
    if (p.supreme) return { kind: 'supreme', chip: '👑 Granted', line: 'granted as a ' + (p.supreme.first ? 'first ever' : '1 of 1') + ' egg at block ' + nfmt(p.supreme.gate != null ? p.supreme.gate : b), title: (p.supreme.title || '1 of 1') + ': a one-time egg granted by the game, not hatched from a burn' };
    if (p.contest) return { kind: 'contest', chip: '🏆 Granted', line: 'granted as a contest prize egg at block ' + nfmt(p.contest.gate != null ? p.contest.gate : b), title: (p.contest.title || 'Contest prize') + ': a one-time prize egg granted by the game' };
    if (p.burnLord) return { kind: 'burnLord', chip: '🔥 Granted', line: 'granted as Burn Lord egg ' + p.burnLord.n + ' of ' + p.burnLord.of + ' at block ' + nfmt(p.burnLord.gate != null ? p.burnLord.gate : b), title: 'Burn Lord edition: a one-time egg granted to the top ' + p.burnLord.of + ' burners' };
    if (p.top3Grant) return { kind: 'wizGrant', chip: '🧙 Granted', line: 'granted as a Bitcoin Wizard egg at block ' + nfmt(b) + ', top 3 Wizard egg burner rank ' + p.top3Grant.rank, title: 'A Bitcoin Wizard egg granted to a top 3 Wizard egg burner' };
    if (p.priorityGrant) return { kind: 'wizGrant', chip: '🧙 Granted', line: 'granted as a Bitcoin Wizard egg at block ' + nfmt(b) + ', honouring the Wizard egg burn made before the Wizard egg opened', title: 'A Bitcoin Wizard egg granted once for the Wizard egg burn made before the Wizard egg opened' };
    if (p.stentor) return { kind: 'electric', chip: '🔊 Stentorian Shriek Ark egg', line: 'hatched from a Stentorian Shriek Ark burn at block ' + nfmt(b), title: 'Hatched from a Stentorian Shriek Ark: 1,000 eggs in one burn, about 40% Legendary, no Commons' };
    if (p.electric || (p.art && p.art.electric)) return { kind: 'electric', chip: '⚡ Electric Egg', line: 'hatched from an Electric Shock Box burn at block ' + nfmt(b), title: 'Hatched from an Electric Shock Box burn (1,000 Electric Eggs per burn, boosted tier ladder)' };
    if (p.fromLive) return { kind: 'live', chip: '🥚 Hatched', line: 'hatched in block ' + nfmt(b) + ', before v2', title: 'Hatched from an egg burn before v2' };
    return { kind: 'hatched', chip: '🥚 Hatched', line: 'hatched in block ' + nfmt(b), title: 'Hatched from an egg burn' }; }
  /** mutationTip(p): what the mutation is, that it is looks only, and the odds of the roll that made it (jackpot egg or breed). */
  function mutationOdds(p) { var V2 = window.V2Rules, M = (V2 && V2.MUTATION_1_IN) || 100;
    if (p && p.jackpot) return 'Rolled on a quest Jackpot Egg: 1 in ' + JACKPOT_ODDS.mutation1In + ' for a mutation, then half glitch, half palette (1 in ' + JACKPOT_ODDS.mutation1In * 2 + ' for this kind).';
    return 'Rolled when bred: 1 in ' + M + ' for a mutation, then half glitch, half palette (1 in ' + M * 2 + ' for this kind)' + (p && p.twinOf ? '; twins share it' : '') + '.'; }
  function mutationWhat(m) { return m && m.kind === 'glitch' ? 'its sprite flickers: rows slip sideways and the edges split cyan and magenta' : 'its colours are swapped for a different palette'; }
  function mutationTip(p) { var V2 = window.V2Rules, m = p && p.mutation; if (!m) return ''; return (V2 && V2.mutationLabel ? V2.mutationLabel(m) : m.kind) + ': ' + mutationWhat(m) + '. Looks only: no effect on stats, fights or breeding. ' + mutationOdds(p); }
  function mutationName(m) { return m.kind === 'glitch' ? 'Glitch mutation' : m.kind === 'palette' ? 'Palette mutation' : (String(m.kind || 'Odd').charAt(0).toUpperCase() + String(m.kind || 'odd').slice(1)) + ' mutation'; }
  function mutationChip(p, cls) { if (!p || !p.mutation) return ''; return '<span class="' + (cls || 'chip') + ' mutchip" title="' + esc(mutationTip(p)) + '">🧬 ' + esc(mutationName(p.mutation)) + '</span>'; } /* kept for old callers; pages use traitChips (trait-badges-1126) */
  /** bornExtraRows(p): Born traits rows the rules table leaves out: mutation and a throwback hidden trait (carriers stay a secret). */
  function bornExtraRows(p) { var V2 = window.V2Rules, out = []; if (!p) return out;
    if (p.mutation) { var lab = V2 && V2.mutationLabel ? V2.mutationLabel(p.mutation).split(': ') : []; out.push(['Mutation', mutationName(p.mutation).replace(' mutation', '') + (lab[1] ? ' (' + lab[1] + ')' : '') + ': ' + mutationWhat(p.mutation) + '. Looks only.']); }
    if (p.shows && V2 && V2.hiddenLabel) out.push(['Throwback', V2.hiddenLabel(p.shows) + (p.shows === 'oddeyes' && p.oddEye && V2.ODD_EYE_COLOURS ? ' (' + V2.ODD_EYE_COLOURS[p.oddEye.col % V2.ODD_EYE_COLOURS.length].id + ')' : '') + ': a hidden trait from a grandparent line that shows on this pet. Looks only.']);
    return out; }
  /** badgesOf(w, p): V2Rules.breederBadges with the MUTANT tip giving the real odds for this pet's source. */
  function badgesOf(w, p) { var V2 = window.V2Rules; if (!V2 || !V2.breederBadges) return []; return V2.breederBadges(w, p).map(function (x) { return x.id === 'mutant' ? Object.assign({}, x, { tip: mutationTip(p) }) : x; }); }
  /* trait-badges-1126 (Jake Nov 26 2026: Yaboli #216448 had White Rabbit ears and only a line far down the page said why, while a Glitch pet had a clear
   * chip up top). ONE list of the special things a pet was BORN with (traitsOf) and ONE chip maker (traitChips), used by the pet page chip row, My Pets
   * cards, the pet card pop-up and the hover card, so every special trait shows the same way everywhere. Tap (phone) or click a chip for a plain
   * explainer (traitPop); hover shows the same words. A new born trait = one more entry in traitsOf. Display only: reads the pet, never the rules' tables. */
  function traitsOf(w, p) { var V2 = window.V2Rules || {}, out = []; if (!p) return out; var jk = !!p.jackpot, h = p.hybrid || (p.art && p.art.hybrid) || null;
    if (p.mutation) { var m = p.mutation, pal = m.kind === 'palette' && V2.mutationLabel ? V2.mutationLabel(m).split(': ')[1] : '';
      out.push({ id: 'mutant', kind: m.kind === 'glitch' ? 'glitch' : 'palette', icon: '🧬', name: mutationName(m), short: m.kind === 'glitch' ? 'Glitch' : 'Palette',
        tip: mutationName(m) + (pal ? ' (' + pal + ')' : '') + ': ' + mutationWhat(m) + '. Looks only: no effect on stats, fights or breeding. ' + mutationOdds(p) }); }
    if (h && h.legMix) { var third = spName(h.legMix), bits = (h.parts || []).filter(function (q) { return q.sp === h.legMix; }).map(function (q) { var d = V2.partLabel ? V2.partLabel(q) : q.part; return d.replace(/^.*’s /, ''); });
      out.push({ id: 'leg-mix', kind: 'legmix', icon: '👑', name: 'Legendary Mix', short: 'Legendary Mix',
        tip: 'Legendary Mix: a three-species hybrid. On top of its two parents’ looks it ' + (bits.length ? 'borrowed the ' + bits.join(' and ') + ' of' : 'mixed in the look of') + ' a third species picked at random: ' + third + '. ' +
          (jk ? 'Rolled on a quest Jackpot Egg (1 in ' + JACKPOT_ODDS.legMix1In + ' for a hybrid).' : 'Only a hybrid of two Legendary parents can roll it: 1 in ' + (V2.LEGMIX_1_IN || 4) + '.') + ' Looks only.' }); }
    if (p.twinOf) out.push({ id: 'twin', kind: 'twin', icon: '♊', name: 'Twin', short: 'Twin',
      tip: 'Twin: hatched from the same egg as #' + p.twinOf + (p.twinAlike && p.twinAlike.trait ? ', identical but for its ' + p.twinAlike.trait : '') + '. ' + (jk ? 'Rolled on a quest Jackpot Egg (1 in ' + JACKPOT_ODDS.twin1In + ').' : '1 in ' + (V2.TWIN_1_IN || 50) + ' breeds hatch twins.') });
    if (p.shows) { var hl = V2.hiddenLabel ? V2.hiddenLabel(p.shows) : p.shows, oc = p.shows === 'oddeyes' && p.oddEye && V2.ODD_EYE_COLOURS ? ' (' + V2.ODD_EYE_COLOURS[p.oddEye.col % V2.ODD_EYE_COLOURS.length].id + ')' : '';
      out.push({ id: 'throwback', kind: 'throwback', icon: '🕰️', name: 'Throwback: ' + hl, short: hl,
        tip: 'Throwback: ' + hl + oc + '. A hidden trait that skipped a generation in its family and shows on this pet. Looks only.' }); }
    if (p.art && p.art.cross) out.push({ id: 'cross', kind: 'cross', icon: '✨', name: '1 of 1 Cross', short: '1 of 1 Cross', tip: '1 of 1 Cross: ' + (V2.crossLabel ? V2.crossLabel(p.art.cross) : 'a one-of-a-kind') + ' body. No other pet has this look.' });
    if (p.art && p.art.rareTier && V2.RARE_TIER_LABEL && V2.RARE_TIER_LABEL[p.art.rareTier]) { var rl = V2.RARE_TIER_LABEL[p.art.rareTier]; out.push({ id: 'rare-' + p.art.rareTier, kind: 'raretier', icon: '✨', name: rl, short: rl, tip: rl + ': a rare hybrid tier.' }); }
    var en = endangered(w, p); if (en) out.push(en);
    return out; }
  /** endangered(w, p): the Endangered chip (Jake Dec 15 2026, "make common pets and common ice pets more desirable"): a living Common is one of
   * fewer pets than the living Legendaries. Counts come from PetScore.liveCounts (the server's published count on fast pages, counted once per
   * full world), so no tap ever walks the pets. Ice (Season 1) Commons count among themselves. Display only. */
  function endangered(w, p) { var PS = window.PetScore, V2 = window.V2Rules || {}; if (!p || p.tier !== 0 || p.dead || p.released || p.community || (p.zombie && !p.zombie.end) || !PS || !PS.liveCounts) return null;
    var c = null; try { c = PS.liveCounts(w); } catch (e) { c = null; } if (!c || !c.t || !c.ice) return null;
    var ice = p.season === 1, n = ice ? c.ice[0] : c.t[0] + c.ice[0], L = c.t[3] + c.ice[3]; if (!(n > 0) || !(n < L)) return null;
    var G = V2.fabGate ? V2.fabGate() : null, IC = V2.iceChillGate ? V2.iceChillGate() : null, f = function (x) { return Number(x).toLocaleString('en-US'); };
    return { id: 'endangered', kind: 'endangered', icon: ice ? '\u2744\ufe0f' : '\ud83d\udc3c', name: ice ? 'Endangered Ice' : 'Endangered', short: 'Endangered',
      tip: 'Endangered: one of only ' + f(n) + ' living ' + (ice ? 'Ice ' : '') + 'Commons in the whole game, fewer than the ' + f(L) + ' living Legendaries.' +
        (G != null ? ' Fuse 3 of the same species in the Kekafab for 1 Uncommon with the best stats of all three.' : '') + (ice && IC != null ? ' Ice pets go ' + (V2.ICE_CHILL_DAYS || 14) + ' days without food before they starve.' : '') }; }
  /** traitChips(w, p, mode): the chips for traitsOf. mode 'card' = short names (My Pets cards, pet card pop-up). Tap or click one for its explainer. */
  function traitChips(w, p, mode, only) { var L = traitsOf(w, p); if (only) L = L.filter(function (t) { return t.id === only; }); return L.map(function (t) {
    return '<span class="chip trait trait-' + t.kind + '" role="button" tabindex="0" data-trait-tip="' + esc(t.tip) + '" title="' + esc(t.tip) + '" aria-label="' + esc(t.tip) + '">' + t.icon + ' ' + esc(mode === 'card' ? t.short : t.name) + '</span>'; }).join(''); }
  /* traitPop: one tap/click explainer bubble for every .trait chip on any page (capture phase, so a card's own click does not open the pet too) */
  (function () { if (typeof document === 'undefined' || typeof document.addEventListener !== 'function' || typeof window.addEventListener !== 'function') return; var pop = null, at = null;
    function close() { if (pop && pop.parentNode) pop.parentNode.removeChild(pop); pop = null; at = null; }
    function open(el) { close(); at = el; pop = document.createElement('div'); pop.className = 'trait-pop'; pop.setAttribute('role', 'tooltip'); pop.textContent = el.getAttribute('data-trait-tip'); document.body.appendChild(pop);
      var r = el.getBoundingClientRect(), W = document.documentElement.clientWidth || window.innerWidth, pw = Math.min(300, W - 24); pop.style.width = pw + 'px';
      var x = Math.max(12, Math.min(W - pw - 12, r.left + r.width / 2 - pw / 2)), ph = pop.offsetHeight, y = r.bottom + 8; if (y + ph > (window.innerHeight || 0) - 8 && r.top - ph - 8 > 8) y = r.top - ph - 8;
      pop.style.left = (x + (window.scrollX || 0)) + 'px'; pop.style.top = (y + (window.scrollY || 0)) + 'px'; }
    document.addEventListener('click', function (e) { var el = e.target && e.target.closest ? e.target.closest('.trait[data-trait-tip]') : null;
      if (!el) { if (pop && !(e.target && e.target.closest && e.target.closest('.trait-pop'))) close(); return; }
      e.preventDefault(); e.stopPropagation(); if (at === el) close(); else open(el); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') return close(); var el = e.target; if ((e.key === 'Enter' || e.key === ' ') && el && el.classList && el.classList.contains('trait') && el.hasAttribute('data-trait-tip')) { e.preventDefault(); e.stopPropagation(); if (at === el) close(); else open(el); } }, true);
    window.addEventListener('scroll', function () { if (pop) close(); }, { passive: true }); })();
  // Read-only mini portraits from the canonical era's existing adult sprite. No RNG or pet writes.
  // Resolve names case-insensitively: a future DJPepeSprite needs no renderer switch case.
  var eraIconCache = Object.create(null);
  var eraKeyOf = Object.create(null);
  function eraIcon(e) {
    var C = window.V2Community, q = C && C.byId(e.id), sp = q && (q.sp || q.id), S, NG;
    if (!sp) return '';
    var wanted = String(q.eraSprite || (sp + 'Sprite')).toLowerCase();
    /* freeze-hunt: the sprite's global name is looked up once (scanning every window property per card was a top cost on big lists). A miss is not
     * remembered, so a sprite script that loads later is still found. */
    var key = eraKeyOf[wanted]; if (!key || !window[key]) { key = Object.keys(window).filter(function (k) { return k.toLowerCase() === wanted; })[0]; if (key) eraKeyOf[wanted] = key; }
    if (key) S = window[key];
    NG = sp === 'nakamoto' && window.PetCore;
    var source = S || NG, cached = eraIconCache[sp];
    if (source && cached && cached.source === source) return cached.html;
    var grid, pal, image;
    try {
      if (S && typeof S.draw === 'function') { grid = S.draw(3, 0, S.WIZARD_HAT ? { head: S.WIZARD_HAT } : {}, { community: true }); pal = Object.assign({}, S.PAL, S.PAL_COMMUNITY); }
      else if (NG && NG.characterPet && NG.render) {
        var art = Object.assign({}, NG.characterPet('nakamoto'), { background: 'solid', bgColor: '#102d3d', band: 'none', armor: 'none', cape: 'none', weapon: 'none', crown: 'none' });
        image = NG.render(art, { stage: 3, frame: 0, gearCap: 0, gearOverride: {} });
      }
      var paths = Object.create(null), pixels = 0;
      // Native 24-pixel head/upper-body crop, drawn at 24 CSS pixels: no fractional resampling.
      for (var y = 0; y < 24; y++) for (var x = 4; x < 28; x++) {
        var col = null;
        if (grid && grid[y]) col = pal[grid[y][x]] || grid[y][x];
        else if (image && image.data && image.data.length === 4096) {
          var i = (y * 32 + x) * 4, d = image.data;
          if (d[i + 3] && !(d[i] === 16 && d[i + 1] === 45 && d[i + 2] === 61)) col = '#' + [d[i], d[i + 1], d[i + 2]].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
        }
        if (typeof col !== 'string' || !/^#[0-9a-f]{6}$/i.test(col)) continue;
        paths[col] = (paths[col] || '') + 'M' + (x - 4) + ' ' + y + 'h1v1h-1z'; pixels++;
      }
      if (pixels) {
        var html = '<svg class="era-pet-icon" data-era-icon="' + esc(sp) + '" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" shape-rendering="crispEdges">' + Object.keys(paths).map(function (col) { return '<path fill="' + col + '" d="' + paths[col] + '"/>'; }).join('') + '</svg>';
        eraIconCache[sp] = { source: source, html: html }; return html;
      }
    } catch (ignore) { /* Missing/late sprite never breaks the card; retry on the next render. */ }
    return '<svg class="era-pending-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="currentColor" d="M1 0h10v2H1zM1 10h10v2H1zM2 2h2v2H2zM8 2h2v2H8zM4 4h4v2H4zM5 6h2v1H5zM4 7h4v1H4zM2 8h8v2H2z"/></svg>';
  }
  /** Small pixel era label in normal text flow, never over the art. No stored pet field. */
  /* rare-discover-1107: Legend / weird hatch labels (display only; reads art.rareHatch set by V2Rules rareApply). */
  var RARE_LEG = { djpepe: 'DJ Pepe', wizard: 'Wizard', kek: 'Lord Kek', god: 'Starlord Kek' }, RARE_ODDS = { djpepe: 3888, wizard: 7777, kek: 7777, god: 77777 };
  var RARE_WEIRD = { tiny: 'Tiny', giant: 'Giant', 'two-headed': 'Two-headed', inverted: 'Inverted', ghost: 'Ghost', backwards: 'Backwards', 'wrong-egg': 'Wrong egg' };
  function rareInfo(p) { var r = p && ((p.art && p.art.rareHatch) || p.rareHatch); if ((!r || r.version !== 1) && p && p.art && p.art.shiny) return SHINY_INFO; if (!r || r.version !== 1) return null; /* SHINY (Dec 3 2026): a Shiny Legendary with no weird look counts as a special find */ var V2 = window.V2Rules, sl = function (s) { return V2 && V2.speciesLabel ? V2.speciesLabel(s) : s; };
    if (r.legend && RARE_LEG[r.legend] && RARE_WEIRD[r.kind]) { /* WEIRD SPECIALS (Dec 31 2026): a Legend egg that also hatched weird is both */
      var L = rareInfo({ rareHatch: { version: 1, kind: r.legend, block: r.block } }), wk = RARE_WEIRD[r.kind];
      return Object.assign(L, { kind: r.kind, weird: true, special: true, name: L.name, label: L.label + ' · ' + wk + (r.kind === 'wrong-egg' && r.expected ? ' (' + sl(r.expected) + ' egg)' : ''), sub: (wk + ' ' + L.name).toUpperCase() }); }
    if (RARE_LEG[r.kind]) { var god = r.kind === 'god'; return { kind: r.kind, legend: true, god: god, name: RARE_LEG[r.kind], label: (god ? 'God' : 'Legend') + ' · ' + RARE_LEG[r.kind], banner: god ? 'GOD PET!' : 'LEGEND!', sub: RARE_LEG[r.kind].toUpperCase(), odds: RARE_ODDS[r.kind], block: r.block, icon: god ? '🌌' : r.kind === 'djpepe' ? '🎧' : r.kind === 'wizard' ? '🧙' : '🐸' }; }
    if (RARE_WEIRD[r.kind]) { var wn = RARE_WEIRD[r.kind]; return { kind: r.kind, legend: false, weird: true, name: wn, label: 'Weird · ' + wn + (r.kind === 'wrong-egg' && r.expected ? ' (' + sl(r.expected) + ' egg)' : ''), banner: wn.toUpperCase() + '!', sub: r.kind === 'wrong-egg' && r.expected ? 'FROM A ' + String(sl(r.expected)).toUpperCase() + ' EGG' : 'WEIRD HATCH', odds: 5400, block: r.block, icon: '🌀', inherited: !!r.inherited, mutation: r.origin === 'mutation', special: r.origin === 'special' }; }
    return null; }
  var SHINY_INFO = { kind: 'shiny', legend: false, weird: false, shiny: true, name: 'Shiny', label: 'Shiny Legendary', banner: 'SHINY!', sub: 'SHINY LEGENDARY', odds: 200, icon: '✨' };
  function rareChip(w, p) { var i = rareInfo(p); if (!i) return '';
    if (i.shiny) return '<span class="rare-badge rare-shiny" data-rare="shiny" title="Shiny Legendary: about 1 in 200 Legendaries hatch Shiny. Looks only."><span aria-hidden="true">✨</span><span>Shiny</span></span>';
    var tip = i.legend ? i.name + ' Legend egg, about 1 in ' + i.odds.toLocaleString('en-US') + ' hatches' : (i.mutation ? 'Breed mutation (' + i.name.toLowerCase() + '), about 1 in 25 breeds. Looks only' : i.special ? 'Weird special hatch (' + i.name.toLowerCase() + '), about 1 in ' + ((window.V2Rules && V2Rules.WEIRD_SPECIAL_ODDS) || 776) + ' special pets. Looks only' : 'Weird hatch (' + i.name.toLowerCase() + '), about 1 in 5,400 hatches') + '. A weird parent passes it to a baby 1 in 77 times';
    return '<span class="rare-badge rare-' + (i.legend ? (i.god ? 'god' : 'legend') : 'weird') + '" data-rare="' + esc(i.kind) + '" title="' + esc(tip + (i.block ? '. Hatched at block ' + Number(i.block).toLocaleString('en-US') : '')) + '"><span aria-hidden="true">' + i.icon + '</span><span>' + esc(i.label) + '</span></span>'; }
  /* SEASON BADGE (Dec 7 2026, Jake discarded his Frozen Egg pets: "i didnt know they were made of ice"). Display only. A pet with a season trait
   * (p.season: hatched from a season egg, or bred from a season parent 1 time in 7) was drawn in ice but said so nowhere, so it looked like
   * any other Common. seasonInfo(p) is the ONE answer to "is this a limited season pet": the badge here, the discard / sacrifice warning
   * (js/v2-sac-guard.js flags), the hatch review's protected list (v2.js dudGuard / revWarn), Clear the pile's keepers and Save the best all
   * read it. SEASON_TRAITS names each season's trait; a season without one yet shows as "Season N". */
  var SEASON_TRAITS = { 1: { icon: '\u2744\ufe0f', name: 'Ice', season: 'Kekmas', egg: 'Frozen Egg', look: 'Drawn in ice, keeps its own colours. ' },
    /* Seasons 2-4 looks (js/season-ice.js, Dec 2026) */
    2: { icon: '\ud83e\uddf6', name: 'Rugged', season: 'Rug Season', egg: 'Rugged Egg', look: 'Woven like a rug, and the rug keeps getting pulled out from under it. ' },
    3: { icon: '\ud83d\udd34', name: 'Laser Eyes', season: 'Laser Eyes Season', egg: 'Laser Egg', look: 'Its eyes glow red and fire lasers. ' },
    4: { icon: '\ud83e\udd6b', name: 'Canned', season: 'Spam Season', egg: 'Spam Can Egg', look: 'Canned-meat pink with a pull-tab ring on its head. ' } };
  function seasonInfo(p) { if (!p || !(p.season > 0)) return null; var n = p.season | 0, T = SEASON_TRAITS[n] || { icon: '\ud83d\uddd3\ufe0f', name: 'Season ' + n, season: 'Season ' + n, egg: 'season egg' }, V2 = window.V2Rules, sup = (V2 && V2.SEASON_EGG_SUPPLY) || 690;
    var find = p.kekmasFind ? String((V2 && V2.speciesLabel ? V2.speciesLabel(p.kekmasFind) : p.kekmasFind)) : null, how = p.seasonGift ? 'gift' : p.seasonFrom != null ? 'bred' : 'egg';
    var label = (T.name === 'Season ' + n ? T.name : T.name + ' \u00b7 Season ' + n) + (find ? ' find' : '');
    var tip = (find ? find + ': one of Season ' + n + '\u2019s rare finds hidden in the ' + sup + ' ' + T.egg + 's. '
      : how === 'bred' ? 'Season ' + n + ' trait, passed down from #' + p.seasonFrom + ' (a season parent passes it 1 time in 7). '
      : how === 'gift' ? 'Season ' + n + ' reward egg. '
      : 'Hatched from a ' + T.egg + ': only ' + sup + ' are sold in Season ' + n + ' (' + T.season + '). ') + (T.look && !find ? T.look : '') + 'Season pets never come back once the season ends, so think twice before discarding one.';
    return { n: n, icon: T.icon, name: T.name, label: label, find: find, how: how, legend: !!p.seasonLegend, tip: tip, flag: (T.icon + ' ' + (find ? 'SEASON ' + n + ' FIND' : T.name === 'Season ' + n ? 'SEASON ' + n : T.name.toUpperCase() + ' \u00b7 SEASON ' + n)) }; }
  function seasonChip(w, p) { var s = seasonInfo(p); if (!s) return '';
    return '<span class="rare-badge rare-season rare-s' + s.n + '" data-season="' + s.n + '" title="' + esc(s.tip) + '"><span aria-hidden="true">' + s.icon + '</span><span>' + esc(s.label) + '</span></span>'; }
  function eraChip(w, p) { return rareChip(w, p) + seasonChip(w, p) + eraChip0(w, p); }
  function eraChip0(w, p) {
    var C = window.V2Community, e = C && C.eraOf(w, p); if (!e) return '';
    var label = e.name + ' era';
    var tip = label + '. Born in block ' + e.birth.toLocaleString('en-US') + '. Community pet era: ' + e.name +
      (e.start ? ' (from block ' + e.start.toLocaleString('en-US') + ')' : '') + '. The hand-off block belongs to the new era. Looks only.';
    return '<span class="era-badge" data-era="' + esc(e.id) + '" role="img" title="' + esc(tip) + '" aria-label="' + esc(label) + '">' + eraIcon(e) + '</span>' + mythicEraChip(w, p);
  }
  /* MYTHIC ERA (fairness check Dec 3 2026, Jake: "We have an era badge"): a Mythic also shows the era it REACHED Mythic in, as words beside its
   * birth-era face, so a Mythic raised when it cost 69,069 XCPETS reads differently from one raised at 2,625. Reads w.everMythic. Display only. */
  function mythicEraChip(w, p) { var C = window.V2Community, m = C && C.mythicEraOf && C.mythicEraOf(w, p); if (!m) return '';
    var tip = 'Reached Mythic at block ' + m.birth.toLocaleString('en-US') + ', in the ' + m.name + ' era' + (m.start ? ' (from block ' + m.start.toLocaleString('en-US') + ')' : '') + '. Each halving makes Mythics cheaper, so an early era means it cost more to raise.';
    return '<span class="era-badge mythic-era" data-mythic-era="' + esc(m.id) + '" title="' + esc(tip) + '">' + eraIcon(m) + '<span class="mythic-era-t">Mythic \u00b7 ' + esc(m.name) + ' era</span></span>'; }
  /** genChip(w, p): 'Gen N' chip (Gen 0 = hatched) plus 'n/6 breeds' for cards. Display only. */
  /** breedCool(p, tip): the breeding cooldown still to go at the next block, the rules' own sum (V2Rules breed check: mgBreedCool - span, so a God's
   * longer cooldown, a Pool Dip cut and the downtime pause all count). { left: blocks, text: 'about 3 hours' } or null when it can breed again.
   * Evan (Dec 4 2026, via Jake): "when scrolling over the #breeds left (ie 1/6) it displays how many cooldown blocks are left". Display only. */
  function aboutBlocks(n) { var h = n / 6; return h < 1 ? 'under an hour' : h < 48 ? 'about ' + Math.round(h) + ' hour' + (Math.round(h) === 1 ? '' : 's') : 'about ' + Math.round(h / 24) + ' days'; }
  function breedCool(p, tip) { var V2 = window.V2Rules; if (!V2 || !p || p.lastBreed == null || tip == null) return null; var nb = tip + 1;
    var cool = V2.mgBreedCool ? V2.mgBreedCool(p, nb) : V2.BREED_COOLDOWN, left = cool - (V2.span ? V2.span(nb, p.lastBreed) : nb - p.lastBreed);
    return left > 0 ? { left: left, text: aboutBlocks(left) } : null; }
  function genChip(w, p) { var V2 = window.V2Rules; if (!V2 || !V2.genOf) return ''; var bl = V2.breedsLeft(p, w && w.tip), cd = p.stage >= 3 && !p.dead && bl.left ? breedCool(p, w && w.tip) : null;
    var tt = 'Lifetime breeds used: ' + bl.used + ' of ' + bl.cap + (bl.left ? '. ' + (cd ? 'Breeding cooldown: ' + cd.left.toLocaleString('en-US') + ' block' + (cd.left === 1 ? '' : 's') + ' left (' + cd.text + ')' : 'Ready to breed') : '. No breeds left');
    return '<span class="chip gen" title="Generation: Gen 0 = hatched or granted; a baby is one more than its older parent (a quest jackpot egg is one more than its one parent)">Gen ' + genOf(w, p) + '</span>' + (p.stage >= 3 && !p.dead ? '<span class="chip brk' + (cd ? ' brk-cd' : '') + '" title="' + esc(tt) + '" aria-label="' + esc(tt) + '">💞 ' + bl.used + '/' + bl.cap + (cd ? ' ⏳' : '') + '</span>' : ''); }
  /** bredFrom(w, p, jump): '💞 Bred from #A Name × #B Name' chip for any bred pet/egg (p.parents); '' otherwise. jump adds data-jump for in-page jumps. Display only. */
  function bredFrom(w, p, jump) { if (!p || !p.parents || p.parents.length < 2) return ''; var L = function (id) { var q = w.byId[id]; return '<a href="pet.html?id=' + id + '"' + (jump ? ' data-jump="' + id + '"' : '') + '>#' + id + (q ? ' ' + esc(q.name) : '') + '</a>'; };
    return '<span class="chip origin bred bredfrom">💞 Bred from ' + L(p.parents[0]) + ' × ' + L(p.parents[1]) + '</span>'; }
  /** communityGoal(w) (Jake Nov 23 2026 'should the 3 million number match'): the current community pet's care, the Mythic target and what is left,
   * so the panel and the pop-up say it the same way ('3,861,208 of 6,906,900 fed', '3,045,692 to Mythic'). null for the Wizard / Nakamoto. Display only. */
  function communityGoal(w) { var c = (w && w.community) || {}, V2 = window.V2Rules || V, T = V2.COMMUNITY_THRESHOLDS, N = V2.STAGE_NAMES || [];
    if (!T || !RAISE_PETS[c.current]) return null; var fed = Number(c[c.current + 'Fed']) || 0, st = c.petStage || 0, goal = T[5];
    return { fed: Math.floor(fed), goal: goal, toMythic: Math.max(0, Math.ceil(goal - fed - 1e-6)), pct: Math.max(0, Math.min(100, 100 * fed / goal)), stage: st,
      nextName: st < 4 ? N[st + 1] : null, toNext: st < 4 ? Math.max(0, Math.ceil(T[st + 1] - fed - 1e-6)) : null, nextPct: st < 4 ? 100 * T[st + 1] / goal : null }; }
  /** communityGoalFill(fedEl, nextEl, w): adds the 'of <target> for Mythic' and '<n> to Mythic' sub-lines under the panel tiles (home + play). */
  function communityGoalFill(fedEl, nextEl, w) { var g = communityGoal(w); if (!g) return;
    if (fedEl) fedEl.innerHTML = fmtN(g.fed) + '<small class="cgoal">of ' + fmtN(g.goal) + ' for Mythic</small>';
    if (nextEl && g.toMythic && g.nextName && g.nextName !== 'Mythic') nextEl.innerHTML = fmtN(g.toNext) + ' to ' + esc(g.nextName) + '<small class="cgoal">' + fmtN(g.toMythic) + ' to Mythic</small>'; }
  /** communityStats(w, rowsN): the home page community-pet readout numbers (same formulas as v2-pages.js front()), for the play page. Display only. */
  function communityStats(w, rowsN) { var V = window.V2Rules, c = w.community, T = V.WIZARD_THRESHOLDS, N = V.STAGE_NAMES, wiz = !!c.returned, st = c.petStage;
    var petsN = w && w._counts ? w._counts.n : (w.pets || []).length, burnN = w && w._counts && w._counts.burns != null ? w._counts.burns : rowsN;
    if (c.current === 'rabbit' || c.current === 'groyper') { T = V.COMMUNITY_THRESHOLDS || T; var rf = c[c.current + 'Fed'] || 0, rh = st < 5 ? T[st + 1] : null; return { stage: N[st], fed: Math.floor(rf), next: rh ? Math.ceil(rh - rf - 1e-6) : null, nextName: rh ? N[st + 1] : null, pct: rh ? Math.min(100, 100 * (rf - T[st]) / (rh - T[st])) : 100, burns: burnN, pets: petsN }; } /* THE WHITE RABBIT / GROYPER (#7, gated, inert): the standard community target */
    if (c.current === 'homer') { T = V.COMMUNITY_THRESHOLDS || T; var hf = c.homerFed || 0, hh = st < 5 ? T[st + 1] : null; return { stage: N[st], fed: Math.floor(hf), next: hh ? Math.ceil(hh - hf - 1e-6) : null, nextName: hh ? N[st + 1] : null, pct: hh ? Math.min(100, 100 * (hf - T[st]) / (hh - T[st])) : 100, burns: burnN, pets: petsN }; } /* HOMER PEPE (gated, inert) */
    if (c.current === 'funtrump') { T = V.COMMUNITY_THRESHOLDS || T; var ff = c.funtrumpFed || 0, fh = st < 5 ? T[st + 1] : null; return { stage: N[st], fed: Math.floor(ff), next: fh ? Math.ceil(fh - ff - 1e-6) : null, nextName: fh ? N[st + 1] : null, pct: fh ? Math.min(100, 100 * (ff - T[st]) / (fh - T[st])) : 100, burns: burnN, pets: petsN }; } /* FUNTRUMP (gated, inert) */
    if (c.current === 'kek') { T = V.COMMUNITY_THRESHOLDS || T; var kf = c.kekFed || 0, kh = st < 5 ? T[st + 1] : null; return { stage: N[st], fed: Math.floor(kf), next: kh ? Math.ceil(kh - kf - 1e-6) : null, nextName: kh ? N[st + 1] : null, pct: kh ? Math.min(100, 100 * (kf - T[st]) / (kh - T[st])) : 100, burns: burnN, pets: petsN }; }
    var lo = wiz ? T[st] : 0, hi = wiz && st < 5 ? T[st + 1] : null, fed = wiz ? c.wizardFed : 0;
    return { stage: N[st], fed: Math.floor(wiz ? c.wizardFed : c.burned), next: hi ? Math.ceil(hi - fed - 1e-6) : null, nextName: hi ? N[st + 1] : null, pct: hi ? Math.min(100, 100 * (fed - lo) / (hi - lo)) : 100, burns: burnN, pets: petsN }; }
  /** careTarget(w, p, tip): the care line pet p is actually growing toward, from the SAME per-pet thresholds the rules engine stages it with
   * (V2Rules.petThresholds: species scale + the owner's Mythic discount; the community pet keeps its own scale). Display only (2026-10-19, build mythic-target-fix):
   * every care target / Mythic line / progress bar uses this so the My Pets card, detail panel and pet page agree. pct = care toward Mythic, capped at 100. */
  function careTarget(w, p, tip) { var V = window.V2Rules, th = V.petThresholds ? V.petThresholds(w, p, tip) : V.thresholdsFor(p.species, tip), base = V.thresholdsFor(p.species, tip);
    /* MYTHIC NEVER EATS (Nov 29 2026, Jacob): a Mythic for good (moved Mythic on a wallet without the shortcut: 21,000 of 69,069) is done growing,
     * so its bar is full and done = true (cards say "· Mythic" instead of a line it never needs to reach). The pet's own state decides, never the ladder. */
    var done = V.mythicNoMeal ? V.mythicNoMeal(p) : !!(p && (p.ascended || p.mythicCare || p.stage === 5));
    return { th: th, mythic: th[5], discount: th[5] < base[5], pct: done ? 100 : Math.min(100, 100 * p.care / th[5]), done: done }; }
  /* starve-warning (2026-10-19, owner option B 7:34 AM CT; replaces the burial-choice draft): display only, NO rule changes.
   * A living, non-Mythic, non-released, non-community pet that is neglected (3+ chain days unfed, V2Rules liveAt p.neglected) and wears gear gets a
   * starvation warning: countdown = the engine's own death block (liveAt: deathBlock = (day(last feed or hatch, or the live clock anchor) + NEGLECT_DAYS + 1) x 144)
   * minus the tip, at ~10 min a block, in days + hours (like the ranking NGMI board), the worn pieces, and the true rule: at death V2Rules finish() takes every
   * worn piece off and it stays with the owner (back in the bag). Feed = the existing feed flow (owner only); visitors / non-owners see it read-only.
   * The Bitcoin Wizard is not in w.pets and community pets are skipped. */
  function starveLeft(n) { var H = Math.round(n * 10 / 60), d = Math.floor(H / 24), h = H % 24;
    if (H < 1) return { long: (n * 10) + ' min', short: (n * 10) + 'm' };
    return { long: (d ? d + ' day' + (d === 1 ? '' : 's') : '') + (d && h ? ' ' : '') + (h ? h + ' h' : ''), short: (d ? d + 'd' : '') + (d && h ? ' ' : '') + (h ? h + 'h' : '') }; }
  function starveInfo(w, p) {
    if (!w || !p || w.tip == null || p.dead || p.released || p.community || p.mythicCare || !p.neglected || p.deathBlock == null || p.deathBlock <= w.tip) return null;
    var S = V.V2_SLOTS, g = V.wornOf(w, p.id).slice().sort(function (a, b) { return S.indexOf(a.slot) - S.indexOf(b.slot); }); if (!g.length) return null;
    var n = p.deathBlock - w.tip, L = starveLeft(n);
    return { blocks: n, at: p.deathBlock, left: L.long, short: L.short, unfed: hungerDays(p, w), gear: g, grave: p.graveGear != null, graveBlock: p.graveGear, graveTx: p.graveTx, graveLive: !!(V.graveOn && V.graveOn(w.tip)) }; }
  function fmtN(n) { return Number(n).toLocaleString('en-US'); }
  /** starveHtml(w, p, owner, o): the warning ('' when the pet does not qualify). owner = connected address ('' = none).
   *  o.feedHref: owner CTA is a link (pet.html -> play.html#pet-ID; o.feedActHref, when given, is the feed link: play.html#act-feed-ID-pet, back to the pet page after); otherwise it is a button wired by bindStarve to the existing feed flow. */
  function starveHtml(w, p, owner, o) {
    var b = starveInfo(w, p); if (!b) return ''; o = o || {};
    var own = !!owner && p.owner === owner && !p.released, n = b.gear.length, pcs = n + ' gear piece' + (n === 1 ? '' : 's'), bag = own ? 'your stash' : 'the owner\'s stash';
    var cta = own ? (p.hungry && p.nextMeal > 0 ? (o.feedHref ? '<a class="btn ico-flame" data-sfeed="1" href="' + esc(o.feedActHref || o.feedHref) + '">Feed #' + p.id + ' (' + fmtN(p.nextMeal) + ')</a>' : '<button type="button" class="btn ico-flame" data-sfeed="1">Feed #' + p.id + ' (' + fmtN(p.nextMeal) + ')</button>') + ' <span class="small muted">one meal resets the clock</span>' : '<span class="small muted">No meal is due right now.</span>')
      : '<span class="small">Only the owner can feed #' + p.id + '.</span>' + (!owner ? ' <span class="small">Your pet? <button type="button" class="q" data-sconn="1">Connect wallet</button> to feed it.</span>' : ' <span class="small muted">The connected wallet does not own #' + p.id + '.</span>');
    return '<div class="starve" data-starve="' + p.id + '" role="region" aria-label="Starvation warning for #' + p.id + '"><h3 class="sec" data-ico="skull">Starvation warning</h3>' +
      '<p class="bcount">💀 #' + p.id + ' dies of hunger in <b>~' + b.left + '</b> <span class="small muted">(' + fmtN(b.blocks) + ' block' + (b.blocks === 1 ? '' : 's') + ', at block ' + fmtN(b.at) + ')</span> unless it is fed.</p>' +
      '<p class="small">Neglected: ' + b.unfed + ' chain day' + (b.unfed === 1 ? '' : 's') + ' without a meal. Feed it to save it.</p>' +
      '<p class="small">It wears ' + pcs + ':</p><ul class="small bgear">' + b.gear.map(function (g) { return '<li>' + esc(V.slotLabel(g.slot)) + ': ' + esc(g.label) + (g.legendary ? ' ★' : '') + '</li>'; }).join('') + '</ul>' +
      (b.grave ? '<p class="small">If it dies, the gear it wears then stays on its grave (the owner chose this on chain). Pieces taken off before that go to ' + bag + '.</p>'
        : '<p class="small">If it dies, its gear comes back to ' + bag + ' automatically, so no gear is lost.</p>') +
      '<div class="scta">' + cta + '</div>' + graveRow(p, b, own, o) + '</div>'; }
  /* grave gear (2026-10-19, review branch): status for everyone; the owner gets Leave gear on the grave / Cancel, each one pet:grave burn signed in their own wallet
   * (V2Rules.gravePlan via the existing confirm flow; on pet.html a link to the pet on Play). Hidden before ACTIVATE_GRAVE_GEAR_BLOCK. */
  function graveRow(p, b, own, o) { if (!b.graveLive) return '';
    var st = b.grave ? '<b>on</b>: set at block ' + fmtN(b.graveBlock) + (b.graveTx ? ' (tx ' + esc(String(b.graveTx).slice(0, 8)) + '…)' : '') : '<b>off</b> (default: gear back to the stash)';
    var vo = !!(window.V2View && V2View.viewOnly()); /* address-lookup: view only hides the grave buttons too */
    var btn = !own || vo ? '' : o.feedHref ? ' <a class="q" data-sgrave="' + (b.grave ? 'off' : 'on') + '" href="' + esc(o.feedHref) + '">' + (b.grave ? 'Cancel on Play' : '🪦 Leave gear on the grave on Play') + '</a>'
      : ' <button type="button" class="q" data-sgrave="' + (b.grave ? 'off' : 'on') + '">' + (b.grave ? 'Cancel (gear back to your stash)' : '🪦 Leave gear on the grave') + '</button>';
    return '<p class="small sgrave">Grave gear: ' + st + '.' + btn + (own && !vo && !o.feedHref ? ' <span class="muted">One tiny burn (0.00000001 XCPETS + network fee) signed in your wallet.</span>' : '') + '</p>'; }
  /** bindStarve(root, w, p, owner, {feed()}): wires the Feed and Connect buttons inside root. */
  function bindStarve(root, w, p, owner, o) { if (!root) return; o = o || {};
    var own = function () { var q = (w && w.byId && w.byId[p.id]) || p; return !!owner && q.owner === owner && !q.released; };
    root.querySelectorAll('[data-starve="' + p.id + '"] button[data-sfeed]').forEach(function (b) { b.onclick = function () { if (!own()) return; if (o.feed) o.feed(); }; });
    root.querySelectorAll('[data-starve="' + p.id + '"] button[data-sgrave]').forEach(function (b) { b.onclick = function () { if (window.V2View && V2View.viewOnly()) return; if (!own()) return; if (o.grave) o.grave(b.getAttribute('data-sgrave') === 'on'); }; });
    root.querySelectorAll('[data-starve="' + p.id + '"] [data-sconn]').forEach(function (b) { b.onclick = function () { if (window.XcpHeader) return XcpHeader.connect(); var c = document.getElementById('wconnect'); if (c) { try { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { } c.click(); } else location.href = 'play.html'; }; }); }
  /** starveChip(w, p): small My Pets card badge. */
  function starveChip(w, p) { var b = starveInfo(w, p); if (!b) return '';
    return '<span class="chip warn schip" title="Neglected: dies of hunger in ~' + b.left + ' unless fed. Its ' + b.gear.length + ' gear piece' + (b.gear.length === 1 ? '' : 's') + ' would come back to your stash.">🪦 starves in ' + b.short + (b.grave ? ' · grave gear' : '') + '</span>'; }
  /** graveCount / graveLine (grave gear): a dead pet that kept its gear (the owner's on-chain choice). */
  function graveCount(w, p) { return p && p.dead ? V.wornOf(w, p.id).length : 0; }
  function graveLine(w, p) { var n = graveCount(w, p); return n ? '🪦 Buried with ' + n + ' gear piece' + (n === 1 ? '' : 's') : ''; }
  window.V2Render = { _spriteFace: function (sp, st, f) { return spriteFace(sp, st, f || 0); }, _profileArmsPlan: function (art, stage) { return art && art.hybrid && PROFILE_FACE[art.hybrid.shape] && (art.hybrid.parts || []).some(isArmsPart) ? profileArmsPlan(art, stage) : null; }, lastColdName: lastColdName, communityGoal: communityGoal, communityGoalFill: communityGoalFill, eraChip: eraChip, eraChip0: eraChip0, rareInfo: rareInfo, rareChip: rareChip, seasonInfo: seasonInfo, seasonChip: seasonChip, SEASON_TRAITS: SEASON_TRAITS, RARE_LEG: RARE_LEG, RARE_WEIRD: RARE_WEIRD, anatomyFramesWith:framesWith,nativeFrame:nativeFrame,exportFrame:exportFrame,spriteCanvas:spriteCanvas,drawSprite:drawSprite,giantStrip:giantStrip, rareHatchFrames: rareHatchFrames, originOf: originOf, genOf: genOf, mutationChip: mutationChip, traitsOf: traitsOf, traitChips: traitChips, mutationTip: mutationTip, mutationOdds: mutationOdds, bornExtraRows: bornExtraRows, badgesOf: badgesOf, JACKPOT_ODDS: JACKPOT_ODDS, frKey: frKey, gearShow: { get: gsGet, set: gsSet, hidden: gsHidden, shownWorn: shownWorn, hasFeet: hasFeet, isShoe: isShoe }, wardrobe: { get: wdGet, save: wdSave, apply: wardrobe, map: wdMap, ver: function () { return wdVer; }, KEY: WD_KEY }, godBornChip: godBornChip, haloSvg: haloSvg, burnLordFx: burnLordFx, FACING: FACING, setNextNo: setNextNo, kekOn: kekOn, KEK_CARD: KEK_CARD, communityTipHtml: communityTipHtml, raiseToday: raiseToday, shinyFx: shinyFx, communityGap: communityGap, comingSoonFrames: comingSoonFrames, comingSoonText: comingSoonText, wizardTopHtml: wizardTopHtml, COMMUNITY_NEXT_NO: COMMUNITY_NEXT_NO, showEl: showEl, careTarget: careTarget, communityStats: communityStats, communityWearing: communityWearing, bindCommunityTip: bindCommunityTip, wizardGear: wizardGear, coldFrames: coldFrames, genChip: genChip, breedCool: breedCool, breedExtrasHtml: breedExtrasHtml, bredFrom: bredFrom, communityFrames: communityFrames, communityGearText: communityGearText, drawSnugBeanie: drawSnugBeanie, drawEyeGear: drawEyeGear, fitAnchors: fitAnchors, drawFace: drawFace, faceSpots: faceSpots, facePos: facePos, isV2Face: isV2Face, paint: paint, animate: animate, framesWith: displayFramesWith, petFrames: petFramesC, petFramesRaw: petFrames, petFramesSoon: petFramesSoon, petFramesThen: petFramesThen, eyesSoon: eyesSoon, picWaiting: function () { return !!(picPass && picPass.waited); }, _picDraw: function (a) { if (a[0] === '@eyes') return eyesNow(a[1], a[2], a[3]); fwDepth++; try { return framesWithMain.apply(null, a); } finally { fwDepth--; } }, _pic: function () { return { memo: picMemo.size, sent: picSent.size, waiting: picWaiters.size, on: !!picW, dead: picDead }; }, revive: revive, mythFx: mythFx, mythCarry: mythCarry, MYTH_MODE: MYTH_MODE, MYTH_PREVIEW: MYTH_PREVIEW, hungerDays: hungerDays, worn: worn, lazy: lazy, itemIcon: itemIcon, cpLogo: cpLogo, iconCanvas: iconCanvas, gearPicker: gearPicker, starveInfo: starveInfo, starveHtml: starveHtml, bindStarve: bindStarve, starveChip: starveChip, graveCount: graveCount, graveLine: graveLine, esc: esc, TID: TID, familyHtml: familyHtml };
})();
/* Launch (Jake 2026-10-14): "Share to Telegram" + branching family tree (parents + grandparents) on the pet detail dialog and pet page. Opens t.me/share with the pet's deep link (pet.html?id=N) and a short brag. */
(function () {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  var TL = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  /* content-fixes 2026-10-19: a dead pet is shared with cemetery wording, not a brag */
  function memorial(p) { var V = window.V2Rules, sp = V && V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species, t = (p.resurrected ? 'God' : TL[p.tier]) || '';
    return 'Remembering ' + (p.name || ('#' + p.id)) + ' #' + p.id + ', ' + (/^[AEIOU]/.test(t) ? 'an ' : 'a ') + t + ' ' + sp + ', resting in the XCPETS Pet Cemetery.'; }
  function quietDead(p) { return !!(p && p.id === 1765); } /* Sabo #1765 is never described as dead */
  function shareUrl(p) { var V = window.V2Rules, link = petLink(p);
    var sp = V && V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species, text = p.dead && !quietDead(p) ? memorial(p) + ' 🪦 @XCPets' : 'Meet ' + (p.name || ('#' + p.id)) + ' #' + p.id + ': a ' + ((p.resurrected ? 'God' : TL[p.tier]) || '') + ' ' + sp + ' (' + (p.stageName || '') + ') on XCPETS. Burned with love. 🔥 @XCPets';
    return 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text); }
  /* P9 (wizard-story-short 2026-10-21): 'Share to Telegram' sends the pet's dancing GIF to the XCPets group, client-side only (no bot token in the site):
   * phones with file sharing -> the share sheet with the GIF (the player picks the XCPets group); otherwise the GIF downloads and t.me/xcpets opens
   * so it can be dropped into the group. The old t.me/share link stays as the href (no-JS fallback). */
  var TG_GROUP = 'https://t.me/xcpets';
  function button(p) { var a = document.createElement('a'); a.className = 'btn tgshare'; a.target = '_blank'; a.rel = 'noopener'; a.href = shareUrl(p); a.textContent = '📣 Share to Telegram'; a.setAttribute('data-pet', p.id);
    a.onclick = function (e) { e.preventDefault(); shareTelegram(p); }; return a; }
  function withGif(p, fn) { function go() { try { fn(window.XCPGif.petGif(p, window.V2Mock.world(), 8), 'xcpets-' + p.id + '.gif'); } catch (e) { toast('Could not make the GIF'); } }
    if (window.XCPGif) return go(); var t = document.createElement('script'); t.src = '/js/v2-gif.js?v=0000000000'; t.onload = go; t.onerror = function () { toast('Could not load the GIF maker'); }; document.head.appendChild(t); }
  function shareTelegram(p) { var popup = null, phone = !!(navigator.canShare && navigator.share);
    if (!phone) popup = window.open('about:blank', '_blank'); /* opened inside the click so it is not blocked; pointed at the group once the GIF is saved */
    withGif(p, function (blob, name) { var file = null; try { file = new File([blob], name, { type: 'image/gif' }); } catch (e) {}
      if (file && phone && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], text: shortText(p) + ' 🔥 @XCPets ' + petLink(p) }).then(function () { toast('Pick the XCPets group to send it'); }, function (e) { if (!e || e.name !== 'AbortError') desk(); }); return; }
      desk(); function desk() { download(blob, name); if (popup && !popup.closed) popup.location.href = TG_GROUP; else window.open(TG_GROUP, '_blank', 'noopener'); toast('GIF saved: drop it into the XCPets group'); } }); }
  function saveGif(p) { withGif(p, function (blob, name) { download(blob, name); toast('GIF saved'); }); }
  function petById(id) { try { return window.V2Mock.world().byId[id]; } catch (e) { return null; } }
  /* Share image (Jake 2026-10-15, UI only): renders the pet card to a PNG (crisp nearest-neighbour sprite + name/#id/tier/species/stage) and shares the FILE
   * via navigator.share({files}) when canShare allows; otherwise copies the PNG to the clipboard (ClipboardItem) and downloads it. Toast says which happened. */
  /* Nov 24 2026: the same 1200x630 layout as the server's share card (tools/sync-server/card.js), used when that card is not reachable */
  function cardCanvas(p) { var W = 1200, H = 630, c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'), V = window.V2Rules;
    var TCOL = ['#cdcdd7', '#60dc5a', '#5ac8ff', '#ffc93c'], col = p.resurrected ? '#ffc93c' : (TCOL[p.tier] || '#cdcdd7'), F = "'Press Start 2P', monospace", gone = p.dead && !quietDead(p);
    g.fillStyle = '#14121f'; g.fillRect(0, 0, W, H); g.strokeStyle = '#f5c518'; g.lineWidth = 6; g.strokeRect(11, 11, W - 22, H - 22);
    g.fillStyle = '#0b0a12'; g.fillRect(44, 56, 518, 518); g.lineWidth = 4; g.strokeRect(46, 58, 514, 514);
    var s = document.createElement('canvas'); s.width = s.height = 32; try { var w = window.V2Mock.world(); window.V2Render.paint(s, window.V2Render.petFrames(p, w)[0]); } catch (e) {}
    if (gone) g.filter = 'grayscale(1)'; g.imageSmoothingEnabled = false; g.drawImage(s, 63, 75, 480, 480); g.filter = 'none';
    var sp = V && V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species, stg = (V && V.stageLabelOf ? V.stageLabelOf(p) : p.stageName) || '';
    function fit(t, px, max) { var z = px; do { g.font = z + 'px ' + F; } while (g.measureText(t).width > max && --z > 10); return z; }
    g.textAlign = 'left'; g.textBaseline = 'top'; g.lineJoin = 'round';
    function txt(t, y, px, fill) { fit(t, px, 540); g.lineWidth = 8; g.strokeStyle = '#000'; g.strokeText(t, 610, y); g.fillStyle = fill; g.fillText(t, 610, y); }
    txt(String(p.name || 'Pet').toUpperCase().slice(0, 18), 70, 52, '#ffe9a0'); txt('#' + p.id, 150, 40, '#ffffff');
    txt([(p.resurrected ? 'God' : TL[p.tier]) || '', sp, stg].filter(Boolean).join(' - ').toUpperCase(), 222, 22, col);
    if (gone) txt('IN LOVING MEMORY', 262, 22, '#9696a0');
    var st = p.stats || {}, tot = 0; ['vigor', 'spark', 'grit', 'zoom', 'luck'].forEach(function (k, i) { var v = Math.max(0, st[k] | 0), y = 310 + i * 40; tot += v;
      g.font = '22px ' + F; g.fillStyle = '#cdc8e1'; g.fillText(k.toUpperCase(), 610, y); g.fillStyle = '#22202f'; g.fillRect(760, y, 330, 24); g.fillStyle = '#60dc5a'; g.fillRect(760, y, Math.round(330 * Math.min(1, v / 40)), 24);
      g.fillStyle = '#fff'; g.fillText(String(v), 1106, y); });
    g.font = '22px ' + F; g.fillStyle = '#f5c518'; g.fillText('TOTAL ' + tot, 610, 512); txt('XCPETS.FUN', 556, 30, '#f5c518'); return c; }
  function toast(msg) { var t = document.createElement('div'); t.className = 'shtoast'; t.textContent = msg; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#18221b;color:#fff;border:2px solid #3ddc84;border-radius:10px;padding:10px 16px;z-index:99999;font-size:14px;max-width:90vw;text-align:center';
    document.body.appendChild(t); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4000); }
  /* Pet share (Jake 2026-10-15): row sits under the stats (pet page #stats, play dialog #dStats). Share image = native share sheet with the PNG file
   * + text + pet URL when navigator.canShare({files}) (mobile: pick X / Telegram / ...); else copy PNG to clipboard + download (as before).
   * Post on X = copy PNG (ClipboardItem) then open x.com/intent/post with text + url; no clipboard -> download + toast. Save image = download. */
  function petLink(p) { return 'https://xcpets.fun/pet.html?id=' + p.id; } /* /pet/<id> was a 404 ("page not found" preview) for all but 24 pets */
  function shortText(p) { if (p.dead && !quietDead(p)) return memorial(p); return (p.name || ('#' + p.id)) + ' #' + p.id + ' on XCPETS'; }
  function withBlob(p, fn) { cardCanvas(p).toBlob(function (blob) { if (!blob) { toast('Could not make the image'); return; } fn(blob, 'xcpets-' + p.id + '.png'); }, 'image/png'); }
  function download(blob, name) { var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.parentNode.removeChild(a); setTimeout(function () { URL.revokeObjectURL(url); }, 10000); }
  function copyPng(blob) { return window.ClipboardItem && navigator.clipboard && navigator.clipboard.write ? navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]) : Promise.reject(new Error('no clipboard')); }
  function shareImage(p) { var link = petLink(p), text = shortText(p) + (p.dead && !quietDead(p) ? ' 🪦 @XCPets' : ' 🔥 @XCPets');
    withBlob(p, function (blob, name) { var file = null; try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: text + ' ' + link, url: link }).then(function () { toast('Image shared'); }, function (e) { if (!e || e.name !== 'AbortError') fallback(); }); return; }
      fallback();
      function fallback() { download(blob, name); copyPng(blob).then(function () { toast('Image copied to clipboard and downloaded'); }, function () { toast('Image downloaded'); }); } }); }
  function postX(p) { /* (2026-10-16) open the X intent right away with text + link (no blank tab), then try to put the card image on the clipboard; never auto-downloads */
    var intent = 'https://x.com/intent/post?text=' + encodeURIComponent(shortText(p) + ' @XCPets') + '&url=' + encodeURIComponent(petLink(p));
    window.open(intent, '_blank', 'noopener');
    withBlob(p, function (blob) { copyPng(blob).then(function () { toast('Image copied: paste it into your post (Ctrl/Cmd+V)'); }, function () { toast('Tip: use 💾 Save image to attach the pet card to your post'); }); }); }
  function saveImage(p) { withBlob(p, function (blob, name) { download(blob, name); toast('Image saved'); }); }
  function btn(cls, label, aria, fn, p) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.textContent = label; b.title = aria; b.setAttribute('aria-label', aria); b.setAttribute('data-pet', p.id); b.onclick = function () { fn(p); }; return b; }
  /* Nov 24 2026: the share buttons are one quiet "Share" button with a small sheet (js/v2-share.js fills this placeholder). */
  function shareRow(p) { var d = document.createElement('div'); d.className = 'petshare'; d.setAttribute('data-pet', p.id); return d; }
  function gifBlob(p, fn) { function go() { var b = null; try { b = window.XCPGif.petGif(p, window.V2Mock.world(), 8); } catch (e) { b = null; } fn(b); }
    if (window.XCPGif) return go(); var t = document.createElement('script'); t.src = '/js/v2-gif.js?v=0000000000'; t.onload = go; t.onerror = function () { fn(null); }; document.head.appendChild(t); }
  window.XCPShare = { saveGif: saveGif, gifBlob: gifBlob, shareTelegram: shareTelegram, cardCanvas: cardCanvas, shareImage: shareImage, postX: postX, saveImage: saveImage, shareRow: shareRow };
  var TC = ['common', 'uncommon', 'rare', 'legendary'];
  /* family-tree-fix (2026-10-19, display only). Chart layout: ancestors ABOVE the pet (parents, grandparents; the ancestor block is drawn as the old
   * top-down tree flipped with scaleY(-1), nodes flipped back), the pet, then its own children as a row UNDER it (so a parent with no parents of its own,
   * e.g. #891 or #4248, no longer gets an empty box). A grandparent that has parents of its own gets a '+ older ancestors' link to its own page.
   * Dead / released pets: greyed sprite + 🪦 / 'released'. More than FT_SHOW children fold behind a '+N more' toggle. Legendary/Uncommon boxes use dark text. */
  var FT_SHOW = 6;
  function goneOf(q) { if (q && q.id === 1765) return ''; return !q ? '' : q.dead ? 'dead' : q.released ? (/^offered to\b/i.test(String(q.usedUp || '')) ? 'sacrificed' : 'released') : ''; }
  function node(t, opts) { opts = opts || {}; var w = null, p = null; try { w = window.V2Mock.world(); p = w.byId[t.id]; } catch (e) {}
    var g = goneOf(p), d = document.createElement('div'); d.className = 'ftnode tier-' + (TC[t.tier] || '') + (g ? ' ftgone ft-' + g : '') + (opts.self ? ' ftself' : '');
    if (opts.older) { var o = document.createElement('a'); o.className = 'ftolder'; o.href = 'pet.html?id=' + t.id; o.textContent = '+ older ancestors'; o.title = 'Open #' + t.id + ' to see its parents'; d.appendChild(o); }
    var c = document.createElement('canvas'); c.width = c.height = 32; c.className = 'ftsprite';
    try { window.V2Render.paint(c, window.V2Render.petFrames(p, w)[0]); } catch (e) {}
    var sp = window.V2Rules && window.V2Rules.petSpeciesLabel ? window.V2Rules.petSpeciesLabel(t) : t.species, a = document.createElement('a'); a.href = 'pet.html?id=' + t.id; a.appendChild(c);
    var s = document.createElement('span'); s.innerHTML = '<b></b><br><span class="muted"></span>'; s.firstChild.textContent = (p && p.stage === 0 && opts.kid ? 'Egg ' : '') + (t.name || '') + ' #' + t.id; s.lastChild.textContent = sp + ' · ' + (TL[t.tier] || ''); a.appendChild(s);
    if (g) { var m = document.createElement('span'); m.className = 'ftgonetag'; m.textContent = g === 'dead' ? '🪦 died' : (g === 'sacrificed' ? 'sacrificed' : 'released'); a.appendChild(m); a.title = g === 'dead' ? 'This pet died' : (g === 'sacrificed' ? 'This pet was sacrificed' : 'This pet was released'); }
    if (p && window.V2Render.eraChip) a.insertAdjacentHTML('beforeend', window.V2Render.eraChip(w, p));
    d.appendChild(a); return d; }
  function hasParents(id) { try { var q = window.V2Mock.world().byId[id]; return !!(q && q.parents && q.parents.length); } catch (e) { return false; } }
  function branch(t, lvl) { var li = document.createElement('li'); li.appendChild(node(t, { self: lvl === 0, older: lvl === 2 && hasParents(t.id) }));
    if (lvl < 2 && t.parents && t.parents.length) { var ul = document.createElement('ul'); t.parents.forEach(function (x) { if (x) ul.appendChild(branch(x, lvl + 1)); }); li.appendChild(ul); } return li; }
  function kidsRow(w, p) { var kids = (p.children || []).map(function (id) { return w.byId[id]; }).filter(Boolean); if (!kids.length) return null;
    var box = document.createElement('div'); box.className = 'ftkids'; var h = document.createElement('div'); h.className = 'ftkidshead small muted'; h.textContent = kids.length === 1 ? 'Child' : 'Children (' + kids.length + ')'; box.appendChild(h);
    var row = document.createElement('div'); row.className = 'ftkidsrow';
    kids.forEach(function (k, i) { var n = node({ id: k.id, name: k.name, species: k.species, tier: k.tier }, { kid: true }); if (i >= FT_SHOW) n.classList.add('ftmore'); row.appendChild(n); });
    box.appendChild(row);
    if (kids.length > FT_SHOW) { var b = document.createElement('button'); b.type = 'button'; b.className = 'fttoggle'; b.innerHTML = '<span class="fbmore">+' + (kids.length - FT_SHOW) + ' more ▾</span><span class="fbfew">Show fewer ▴</span>'; b.onclick = function () { box.classList.toggle('open'); }; box.appendChild(b); }
    return box; }
  function chart(id) { var V = window.V2Rules, w; try { w = window.V2Mock.world(); } catch (e) { return null; } var t = V && V.familyTree && V.familyTree(w, id, 2); if (!t) return null;
    var p = w.byId[id], box = document.createElement('div'); box.className = 'ftchart'; var anc = t.parents && t.parents.length, kids = kidsRow(w, p);
    if (!anc && !kids) return box; /* no parents and no children: the family line under it says 'Parents: none (hatched from a mint)' (2026-10-15) */
    if (anc) { var up = document.createElement('div'); up.className = 'ftup'; var ul = document.createElement('ul'); ul.appendChild(branch(t, 0)); up.appendChild(ul); box.appendChild(up); }
    else { var me = document.createElement('div'); me.className = 'ftme'; me.appendChild(node(t, { self: true })); box.appendChild(me); }
    if (kids) box.appendChild(kids);
    return box; }
  function trees() { document.querySelectorAll('ul.tree').forEach(function (u) { if (u.parentNode && u.parentNode.closest && u.parentNode.closest('ul.tree')) return; var m = /#(\d+)/.exec(u.textContent); var c = m && chart(+m[1]); if (c) u.parentNode.replaceChild(c, u); }); }
  var LINE = '#6b5';
  function css() { if (!document.getElementById('ftcss')) { var st = document.createElement('style'); st.id = 'ftcss'; st.textContent = '.ftchart{overflow-x:auto;padding:6px 0}.ftchart ul{display:flex;justify-content:center;padding:14px 0 0;margin:0;position:relative;list-style:none}.ftchart>ul,.ftup>ul{padding-top:0}.ftchart li{display:flex;flex-direction:column;align-items:center;position:relative;padding:14px 4px 0}.ftchart>ul>li,.ftup>ul>li{padding-top:0}.ftchart li::before,.ftchart li::after{content:"";position:absolute;top:0;width:50%;height:14px;border-top:2px solid #6b5;}.ftchart li::before{right:50%}.ftchart li::after{left:50%;border-left:2px solid #6b5}.ftchart li:only-child::before,.ftchart li:only-child::after{border-top:0}.ftchart li:first-child::before,.ftchart li:last-child::after{border-top:0}.ftchart li:last-child::before{border-right:2px solid #6b5;border-top:2px solid #6b5;width:50%}.ftchart li:last-child::after{border:0}.ftchart li:first-child::after{border-top:2px solid #6b5}.ftchart>ul>li::before,.ftchart>ul>li::after,.ftup>ul>li::before,.ftup>ul>li::after{display:none}.ftchart ul ul::before{content:"";position:absolute;top:0;left:50%;height:14px;border-left:2px solid #6b5}.ftchart ul ul{padding-top:28px}.ftchart ul ul::before{height:14px}.ftnode a{display:flex;flex-direction:column;align-items:center;text-decoration:none;color:inherit;border:2px solid #444;border-radius:6px;padding:4px 6px;background:rgba(0,0,0,.25);font-size:11px;text-align:center;min-width:72px}.ftsprite{width:48px;height:48px;image-rendering:pixelated}.ftnode.tier-rare a{border-color:#4af}.ftnode.tier-legendary a{border-color:#fb3}.ftnode.tier-uncommon a{border-color:#5c5}'
      /* family-tree-fix additions */
      + '.ftup{transform:scaleY(-1)}.ftup ul ul::before{height:28px}.ftup .ftnode{transform:scaleY(-1)}.ftchart .ftnode{display:flex;flex-direction:column;align-items:center;background:none}.ftchart .ftnode.tier-common a{background:#737a88}.ftchart .ftnode.tier-rare a{background:#3b76bf}'
      + '.ftchart .ftnode.tier-legendary a{background:#ffc93c;color:#1a1020}.ftchart .ftnode.tier-legendary a .muted{color:#4a3200}.ftchart .ftnode.tier-uncommon a{background:#4fd18b;color:#0d1a12}.ftchart .ftnode.tier-uncommon a .muted{color:#173d27}.ftnode.tier-rare a .muted,.ftnode.tier-common a .muted{color:rgba(255,255,255,.88)}'
      + '.ftnode.ftself a{box-shadow:0 0 0 2px #fff}.ftchart .ftnode.ftgone a{background:#55555c;color:#e8e8ec;border-color:#888;border-style:dashed}.ftchart .ftnode.ftgone a .muted{color:#d0d0d6}.ftnode.ftgone .ftsprite{filter:grayscale(1);opacity:.55}.ftgonetag{display:block;margin-top:2px;font-size:10px;font-weight:bold;background:#1a1020;color:#fff;border-radius:4px;padding:1px 5px}'
      + '.ftchart .ftnode a.ftolder{display:block;font-size:11px;margin:0 0 3px;padding:0;min-width:0;border:0;background:none;color:#7fd;white-space:nowrap;text-decoration:underline}'
      + '.ftme{display:flex;justify-content:center}.ftkids{position:relative;padding-top:18px;text-align:center}.ftkids::before{content:"";position:absolute;top:0;left:50%;height:16px;border-left:2px solid #6b5}.ftkidshead{margin:0 0 4px}.ftkidsrow{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;border-top:2px solid #6b5;padding-top:8px;margin:0 auto;width:fit-content;max-width:min(640px,100%)}.ftkids:not(.open) .ftmore{display:none}'
      + '.fttoggle,.fbtoggle{margin:6px auto 0;display:block;background:none;border:1px solid #6b5;color:inherit;border-radius:6px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}.fbtoggle{margin:4px 0 0}.fttoggle .fbfew,.fbtoggle .fbfew,.open>.fttoggle .fbmore,.open>.fbtoggle .fbmore{display:none}.open>.fttoggle .fbfew,.open>.fbtoggle .fbfew{display:inline}'
      + '.famline .fbred{margin:2px 0 0}.fbgroup{margin:2px 0 2px 10px;overflow-wrap:anywhere}.fbcount{font-weight:bold;color:#ffc93c}.fbred:not(.open) .fmore{display:none}.fbred.open .fbless{display:none}.fgone{white-space:nowrap}.fgonelink{opacity:.8}'
      + '@media(max-width:520px){.ftnode a{min-width:56px;font-size:10px}.ftsprite{width:32px;height:32px}.ftchart li{padding-left:2px;padding-right:2px}.ftkidsrow{gap:4px}.fbgroup{margin-left:4px}}'; (document.head || document.body).appendChild(st); } }
  function inject() { trees();
    var st = document.getElementById('stats'), m = /[?&]id=(\d+)/.exec(location.search) || /\/pet\/(\d+)\/?$/.exec(location.pathname || '');
    if (!m && window.__XCPETS_PET_ID >= 1) m = [0, String(window.__XCPETS_PET_ID)];
    if (st && document.getElementById('page') && m && !document.querySelector('.petshare[data-pet="' + m[1] + '"]')) { var p = petById(+m[1]); if (p) { st.parentNode.insertBefore(shareRow(p), st.nextSibling); } }
    var ds = document.getElementById('dStats'), idm = ds && document.getElementById('dTitle') && /#(\d+)/.exec(document.getElementById('dTitle').textContent);
    if (ds && !document.getElementById('page') && idm) { var cur = ds.parentNode.querySelector('.petshare');
      if (cur && cur.getAttribute('data-pet') !== idm[1]) { cur.parentNode.removeChild(cur); cur = null; }
      if (!cur) { var q = petById(+idm[1]); if (q) ds.parentNode.insertBefore(shareRow(q), ds.nextSibling); } }
  }
  var injQ = 0; function start() { css(); new MutationObserver(function () { if (!injQ) injQ = setTimeout(function () { injQ = 0; inject(); }, 60); }).observe(document.body, { childList: true, subtree: true }); inject(); } /* smooth: at most once per 60 ms, not once per DOM change */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
