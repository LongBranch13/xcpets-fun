/* V2HaloShrine: the halo scene (Dec 29 2026, Jake: "Adding halo points should be more fun"). Adding halo points was a slider and a line of
 * text. Now the zombie stands in a night graveyard under an unlit halo: every pet you give flies up as a little angel, pops into gold and
 * lights its share of the ring, the sky turns to morning, the zombie grows wings, and a full halo throws rays.
 * One scene for both places that add halo points: the Cemetery's zombie screen (js/cem-lean.js) and the Add halo points sheet
 * (js/v2-cem-sacrifice.js, pet page + classic Cemetery). Drawn with the cemetery animations' own kit (js/v2-cem-anim.js), 128x80 pixels.
 *   mount(box, { zombie, points, min, full }) -> { points(p), give(pet, pts), back(n), picked(pts), hold(on), stop(), state() } | null
 *     points = what the zombie has now (solid gold); picked = the points of the pets chosen but not signed (bright, twinkling)
 * DISPLAY ONLY: it knows no odds, costs or tags; the page tells it the points. It draws only while on screen, stops behind a sheet, and with
 * prefers-reduced-motion it draws one still picture per change. Sound = the site's one switch (V2Sound). Test: node tools/halo-shrine-test.js */
(function () {
  'use strict';
  var SEG = 40, MAX_FLY = 8, MAX_ORB = 8, STEP = 50; /* ms a frame: 20 a second */
  var PLACE = [[36, 42], [92, 42], [20, 34], [108, 34], [28, 24], [100, 24], [11, 48], [117, 48]];
  var TIER = ['#c8ccd4', '#7dff6a', '#6ac8ff', '#ffc93c'];
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function tone(f, d, at, type, vol) { if (!(window.V2Sound && V2Sound.on('fx'))) return; try { var a = V2Sound.ctx(), t = a.currentTime + (at || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(vol || 0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(V2Sound.out()); o.start(t); o.stop(t + d + 0.02); } catch (e) { } }
  var SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047]; /* the notes climb as the halo fills */
  /** level names, by points: only the highest one crossed is shown */
  function miles(min, full) { return [[min, 'IT CAN TRY!'], [full * 0.5, 'HOLY KEK'], [full * 0.75, 'BASED ANGEL'], [full, 'HALO FULL!']].filter(function (m, i, L) { return i === 0 || m[0] > min; }); }
  function mount(box, o) {
    var A = window.V2CemAnim, K = A && A.kit; if (!box || !K || !o || !o.zombie || !(o.full > 0)) return null;
    var W = K.W, H = K.H, GY = K.GY, CX = K.CX, C = K.C, px = K.px;
    box.innerHTML = '<div class="hs-wrap" style="position:relative;max-width:560px;margin:0 auto"><canvas class="hs-cv" role="img" style="display:block;box-sizing:border-box;width:100%;height:auto;aspect-ratio:128/80;image-rendering:pixelated;border:3px solid #000;border-radius:10px;background:#0b0a1f"></canvas></div>';
    var cv = box.querySelector('canvas'), g = cv.getContext('2d');
    var S = { base: +o.points || 0, picked: 0, show: +o.points || 0, fly: [], orb: [], pops: [], sparks: [], banner: null, hop: 0, f: 0, combo: 0, lastTap: 0, seq: 0, mile: -1, raf: 0, at: 0, off: false, held: false, dead: false }, M = miles(+o.min || 0, o.full);
    function mileOf(p) { var k = -1; M.forEach(function (m, i) { if (p + 1e-9 >= m[0]) k = i; }); return k; }
    S.mile = mileOf(S.show);
    function label() { cv.setAttribute('aria-label', 'Zombie under a halo: ' + Math.round(Math.min(o.full, S.base + S.picked)) + ' of ' + o.full + ' halo points lit'); }
    function size() { var r = cv.clientWidth || 384, k = clamp(Math.round(r * Math.min(2, window.devicePixelRatio || 1) / W), 2, 8); if (cv.width !== W * k) { cv.width = W * k; cv.height = H * k; } g.__k = k; }
    /* ---- the picture ---- */
    function dawn(lv) { /* night to a golden morning in 5 flat steps, no blur */
      if (lv <= 0) return; var bands = ['#3a2a6a', '#6a3a7a', '#b4567a', '#f08a5a', '#ffc96a']; g.save(); g.globalAlpha = Math.round(lv * 5) / 5 * 0.85; bands.forEach(function (c, i) { px(g, 0, i * 13, c, W, i === 4 ? GY - 52 : 13); }); g.restore(); }
    function rays(cy, f, lv) { if (lv < 1) return; g.save(); g.globalAlpha = 0.35; g.fillStyle = C.gold2; for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 + f * 0.012, b = a + 0.16; g.beginPath(); g.moveTo(CX, cy); g.lineTo(CX + Math.cos(a) * 110, cy + Math.sin(a) * 110); g.lineTo(CX + Math.cos(b) * 110, cy + Math.sin(b) * 110); g.fill(); } g.restore(); }
    function wings(lv, f, y) { var n = Math.round(clamp((lv - 0.2) / 0.8, 0, 1) * 9); if (!n) return; var up = (f >> 2) % 2; /* feathers: long at the shoulder, short at the tip, longer as the halo fills */
      for (var s = -1; s <= 1; s += 2) for (var i = 0; i < n; i++) { var h = Math.max(2, 13 - i - (up ? 1 : 0)), x = CX + s * (9 + i * 2) - (s < 0 ? 1 : 0), top = y - Math.round(i * 0.9) - (up ? Math.round(i / 3) : 0); px(g, x, top - 1, C.ol, 2, 1); px(g, x, top, i % 2 ? '#ffffff' : '#dfe6ff', 2, h); px(g, x, top + h, C.ol, 2, 1); if (i === n - 1) px(g, x + (s > 0 ? 2 : -1), top, C.ol, 1, h); } }
    function haloSeg(front, cy, f) { /* half the ring behind the head, half in front */
      var now = clamp(S.show / o.full, 0, 1) * SEG, have = clamp(S.base / o.full, 0, 1) * SEG, full = S.show + 1e-9 >= o.full;
      for (var i = 0; i < SEG; i++) { var a = Math.PI + (i + 0.5) / SEG * Math.PI * 2, back = Math.sin(a) < 0; if (back === front) continue;
        var x = Math.round(CX + Math.cos(a) * 17), y = Math.round(cy + Math.sin(a) * 5), on = i < Math.round(now) || (S.show > 0 && i === 0), old = i < Math.round(have);
        if (!on) { px(g, x, y, '#5d5a80', 2, 1); continue; }
        px(g, x - 1, y - 1, C.ol, 4, 4); }
      for (var j = 0; j < SEG; j++) { var a2 = Math.PI + (j + 0.5) / SEG * Math.PI * 2; if ((Math.sin(a2) < 0) === front) continue; if (!(j < Math.round(now) || (S.show > 0 && j === 0))) continue;
        var tw = !(j < Math.round(have)) && (j + (f >> 1)) % 4 === 0; px(g, Math.round(CX + Math.cos(a2) * 17), Math.round(cy + Math.sin(a2) * 5), full ? ((j + f) % 5 ? C.gold2 : '#ffffff') : tw ? '#ffffff' : j < Math.round(have) ? C.gold : C.gold2, 2, 2); } }
    function wisp(x, y, t, sz) { var r = Math.max(2, Math.round(sz / 4)); K.disc(g, x, y, r + 1, C.ol); K.disc(g, x, y, r, TIER[t]); px(g, x - 1, y - 1, '#ffffff', 1, 1); px(g, x + 1, y - 1, '#ffffff', 1, 1); }
    function angel(p, x, y, sz, f) { var t = clamp((p && p.tier) | 0, 0, 3), up = (f >> 1) % 2, w = Math.max(2, Math.round(sz / 4)); x = Math.round(x); y = Math.round(y);
      for (var s = -1; s <= 1; s += 2) for (var i = 0; i < w; i++) px(g, x + s * (Math.round(sz / 3) + i), y - (up ? i : -1) - 1, '#ffffff', 1, Math.max(1, w - i));
      if (p && p.art && window.V2Render && V2Render.drawSprite) V2Render.drawSprite(g, K.sprite(p, 'live', 0), Math.round(x - sz / 2), Math.round(y - sz / 2), sz, false, { x: 0, y: 0, w: W, h: H }); else wisp(x, y, t, sz);
      px(g, x - 2, Math.round(y - sz / 2) - 2, C.gold, 4, 1); }
    function draw() { size(); var k = g.__k, f = S.f, lv = clamp(S.show / o.full, 0, 1), full = lv >= 1; g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H);
      var spr = K.sprite(o.zombie, 'zombie', (f >> 3) % 4), hop = S.hop > 0 ? Math.round(Math.sin(S.hop / 8 * Math.PI) * 4) : 0, y0 = GY - 31 - hop - (full ? 3 + ((f >> 3) % 2) : 0), cy = Math.max(9, y0 + K.topY(spr) - 6);
      K.sky(g, f >> 1, 0); dawn(lv); rays(cy, f, lv); K.ground(g, 0);
      for (var c = 0; c < 4; c++) { var cx0 = [14, 32, 94, 112][c]; px(g, cx0 - 1, GY - 5, C.ol, 5, 8); px(g, cx0, GY - 4, C.wax, 3, 6); var fl = 2 + Math.round(lv * 3) + ((f + c) % 5 === 0 ? 1 : 0); px(g, cx0, GY - 5 - fl, C.gold, 3, fl); px(g, cx0 + 1, GY - 6 - fl, C.gold2, 1, 2); }
      haloSeg(false, cy, f); wings(lv, f, y0 + 15); K.drawSpr(g, spr, CX - 16, y0); haloSeg(true, cy, f);
      S.orb.forEach(function (q, i) { var s = PLACE[q.at]; angel(q.p, s[0] + Math.sin(f * 0.05 + i) * 1.6, s[1] + Math.sin(f * 0.09 + i * 2) * 2, 14, f + i); }); /* the choir: at its sides, never over its face */
      S.fly.forEach(function (q) { var u = clamp(q.t / q.d, 0, 1), e = u * u * (3 - 2 * u), x = q.x + (CX - q.x) * e, y = (H + 6) + (cy - H - 6) * e - Math.sin(u * Math.PI) * 14; for (var i = 1; i < 5; i++) px(g, x - (CX - q.x) * 0.03 * i, y + i * 3, i % 2 ? C.gold2 : TIER[q.tier], 1, 1); angel(q.p, x, y, 16, f); });
      S.sparks.forEach(function (s) { px(g, s.x, s.y, s.c, 1, 1); });
      S.pops.forEach(function (p) { K.text(g, p.s, p.x, p.y - p.t * 0.6, p.c, 8); });
      if (S.combo >= 3 && Date.now() - S.lastTap < 900) K.text(g, 'BLESSED x' + S.combo, 4, 4, C.gold2, 5, 'left');
      if (S.banner) K.text(g, S.banner.s, CX, GY + 6, (f >> 2) % 2 ? C.gold2 : C.gold, 8);
      else if (full) K.text(g, 'HALO FULL!', CX, GY + 6, C.gold2, 8); }
    /* ---- moving ---- */
    function flying() { return S.fly.reduce(function (a, q) { return a + q.pts; }, 0); }
    function want() { return clamp(S.base + S.picked - flying(), 0, o.full); }
    function reach() { var k = mileOf(S.show); if (k > S.mile) { S.banner = { s: M[k][1], t: 0 }; S.hop = 8; for (var i = 0; i < 26; i++) spark(CX, 30, C.gold2, 2.4); (k === M.length - 1 ? [523, 659, 784, 1047, 1319] : [523, 659, 784]).forEach(function (f, i) { tone(f, 0.28, i * 0.08); }); } S.mile = k; }
    function spark(x, y, c, v) { if (S.sparks.length > 90) return; S.sparks.push({ x: x, y: y, c: c, vx: (Math.random() - 0.5) * 2 * v, vy: (Math.random() - 0.8) * v, t: 0 }); }
    function join(p) { var at = 0, used = {}; if (S.orb.length >= MAX_ORB) S.orb.shift(); S.orb.forEach(function (q) { used[q.at] = 1; }); while (used[at]) at++; S.orb.push({ p: p, at: at }); }
    function land(q) { for (var i = 0; i < 9; i++) spark(CX, 32, i % 2 ? TIER[q.tier] : C.gold2, 1.8); S.hop = 8; S.pops.push({ s: '+' + q.pts, x: CX + [-28, 28, -50, 50][S.seq++ % 4], y: 24, t: 0, c: TIER[q.tier] });
      if (S.pops.length > 5) S.pops.shift(); join(q.p); tone(SCALE[Math.round(clamp(want() / o.full, 0, 1) * (SCALE.length - 1))], 0.22); }
    function step() { var got = []; S.f++; if (S.hop > 0) S.hop--; S.fly = S.fly.filter(function (q) { if (++q.t < q.d) return true; got.push(q); return false; }); got.forEach(land);
      S.sparks = S.sparks.filter(function (s) { s.t++; s.x += s.vx; s.y += s.vy; s.vy += 0.12; return s.t < 16; }); S.pops = S.pops.filter(function (p) { return ++p.t < 22; }); if (S.banner && ++S.banner.t > 34) S.banner = null;
      var w = want(), d = w - S.show; S.show = Math.abs(d) < 0.5 ? w : S.show + d * 0.3; reach(); }
    function tick(t) { S.raf = 0; if (S.dead || !cv.isConnected || S.off || S.held || document.hidden) return; if (t - S.at >= STEP) { S.at = t; step(); try { draw(); } catch (e) { S.dead = true; if (window.console) console.warn('halo scene', e); return; } } S.raf = requestAnimationFrame(tick); }
    function kick() { label(); if (S.dead) return; if (reduced()) { S.fly = []; S.show = want(); S.mile = mileOf(S.show); S.banner = null; draw(); return; } if (!S.raf && !S.off && !S.held) S.raf = requestAnimationFrame(tick); }
    function vis() { if (!document.hidden) kick(); }
    document.addEventListener('visibilitychange', vis); var io = null;
    if (window.IntersectionObserver) { io = new IntersectionObserver(function (es) { S.off = !es[es.length - 1].isIntersecting; if (!S.off) kick(); }); io.observe(cv); }
    try { draw(); } catch (e) { if (window.console) console.warn('halo scene', e); box.innerHTML = ''; S.dead = true; document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); return null; }
    kick();
    return {
      /** a new block: what the zombie really has now */
      points: function (p) { S.base = +p || 0; kick(); },
      /** the points of everything chosen now (call it before give) */
      picked: function (p) { S.picked = Math.max(0, +p || 0); if (!S.picked) { S.fly = []; S.orb = []; } kick(); },
      /** one pet flies up; pts = the points shown over it */
      give: function (p, pts) { var now = Date.now(), t = clamp((p && p.tier) | 0, 0, 3); S.combo = now - S.lastTap < 900 ? S.combo + 1 : 1; S.lastTap = now; tone(196 + t * 50, 0.1, 0, 'square', 0.03);
        if (reduced()) join(p); else if (S.fly.length < MAX_FLY) S.fly.push({ p: p, tier: t, pts: pts, t: 0, d: 13, x: 16 + t * 32 }); kick(); },
      /** n pets go home */
      back: function (n) { for (var i = 0; i < (n || 1) && S.orb.length; i++) S.orb.pop(); S.combo = 0; tone(180, 0.12); kick(); },
      hold: function (on) { S.held = !!on; if (!on) kick(); },
      stop: function () { S.dead = true; cancelAnimationFrame(S.raf); S.raf = 0; document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); },
      el: box.firstChild, state: function () { return { shown: S.show, base: S.base, picked: S.picked, flying: S.fly.length, angels: S.orb.length, running: !!S.raf, dead: S.dead }; }
    };
  }
  /** portrait(cv, pet): the pet alone, as big as whole pixels allow in a 32x32 canvas */
  function portrait(cv, p) { try { var s = V2CemAnim.kit.sprite(p, 'live', 0), n = s.width, a = s.rgba, x0 = n, y0 = n, x1 = 0, y1 = 0; for (var i = 0; i < n * n; i++) if (a[i * 4 + 3]) { var x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < x0) return;
    var w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.max(1, Math.floor(cv.width / Math.max(w, h))), g = cv.getContext('2d'); if (Math.max(w, h) > cv.width) k = cv.width / Math.max(w, h); g.imageSmoothingEnabled = false; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(s, x0, y0, w, h, Math.round((cv.width - w * k) / 2), Math.round((cv.height - h * k) / 2), w * k, h * k); } catch (e) { if (window.console) console.warn('halo portrait', e); } }
  /* ---- the picks (shared, pure): never more pets than the halo can use ----
   * Every pet costs the same XCPETS and once the halo is full the rules refuse a pet that adds nothing (V2Rules oneSacFeed, in pet number
   * order), so a pick holds only if it still adds something whichever pet is eaten last: total - the smallest one < full. */
  function sum(cnt, P) { return cnt.reduce(function (a, n, k) { return a + n * P[k]; }, 0); }
  function count(cnt) { return cnt[0] + cnt[1] + cnt[2] + cnt[3]; }
  /** trim(cnt, P, gap): send home the smallest pets that a full halo no longer needs. gap = points still missing before this pick. */
  function trim(cnt, P, gap) { var c = cnt.slice(); for (;;) { var k = 0; while (k < 4 && !c[k]) k++; if (k > 3 || count(c) < 2 || sum(c, P) - P[k] < gap) return c; c[k]--; } }
  /** fill(have, P, gap): the fewest pets (so the fewest XCPETS) that light gap points; the last bit takes the lowest rarity that does it. */
  function fill(have, P, gap) { var c = [0, 0, 0, 0], left = gap; while (left > 0) { var k = -1, i; for (i = 0; i < 4; i++) if (have[i] > c[i] && P[i] >= left) { k = i; break; } if (k < 0) for (i = 3; i >= 0; i--) if (have[i] > c[i]) { k = i; break; } if (k < 0) break; c[k]++; left -= P[k]; } return trim(c, P, gap); }
  window.V2HaloShrine = { mount: mount, portrait: portrait, trim: trim, fill: fill, sum: sum, count: count };
})();
