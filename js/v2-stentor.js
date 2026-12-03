/* STENTORIAN SHRIEK ARK stage (Jake Dec 2 2026: the box bigger than the Shock Box, "name it for sound but in that style"): an 8-bit stage drawn on a canvas around
 * #stentorBtn, like the Shock Box's electric fence (js/v2-zap.js). Two speaker stacks, one at each end, with a cone that thumps on the beat, pixel sound
 * waves rolling out of them, and an equalizer along the bottom. A big SHRIEK on hover / tap and when a pet:hatchstentor burn is confirmed (window event
 * 'xcpets:stentor'). No endless loop: it draws one beat every ~0.6 s at most while the page is visible, and only while the button is live.
 * prefers-reduced-motion: the stage is drawn once, still. Display only, never touches replay. */
/* FACE MELT (Jake Dec 2 2026: "A melting pet face would be cool somewhere"): when a Stentorian Shriek Ark opens, the reveal shows your best new pet,
 * then its face melts: each pixel column slides down at its own speed and smears into drips, like opening the Ark. window.XcpMelt(canvas) melts what is
 * already painted on the canvas (~1.6 s, 12 fps, then stops). prefers-reduced-motion: no melt. */
(function () {
  'use strict';
  window.XcpMelt = function (c, done) { var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; if (!c || still) { if (done) done(); return; }
    var x2 = c.getContext('2d'), W = c.width, H = c.height, src, f = 0, N = 20, sp = [];
    try { src = x2.getImageData(0, 0, W, H); } catch (e) { if (done) done(); return; }
    for (var i = 0; i < W; i++) sp.push(0.35 + Math.random() * 0.9 + (i % 3 === 0 ? Math.random() * 0.6 : 0));
    var tops = [], bots = []; for (var cx = 0; cx < W; cx++) { var tp = -1, bt = -1; for (var cy = 0; cy < H; cy++) if (src.data[(cy * W + cx) * 4 + 3]) { if (tp < 0) tp = cy; bt = cy; } tops.push(tp); bots.push(bt); }
    (function step() { if (!c.isConnected) return; f++; var out = x2.createImageData(W, H), s = src.data, o = out.data, k = f / N;
      for (var x = 0; x < W; x++) { var tp = tops[x], bt = bots[x]; if (tp < 0) continue; var off = H * 0.5 * sp[x] * k * k, nt = tp + off * 0.35, nb = Math.min(H - 1 + off * 0.2, bt + off), span = Math.max(1, nb - nt);
        for (var y = Math.ceil(nt); y <= Math.min(H - 1, Math.floor(nb)); y++) { var sy = Math.min(bt, Math.max(tp, Math.round(tp + (y - nt) * (bt - tp) / span))), si = (sy * W + x) * 4, di = (y * W + x) * 4; if (!s[si + 3]) continue;
          o[di] = Math.min(255, s[si] + f * 2); o[di + 1] = Math.max(0, s[si + 1] - f * 3); o[di + 2] = Math.max(0, s[si + 2] - f * 3); o[di + 3] = s[si + 3]; } }
      x2.putImageData(out, 0, 0); if (f < N) setTimeout(step, 83); else if (done) done(); })(); };
})();
(function () {
  'use strict';
  var cv = document.getElementById('stentorCv'), box = document.getElementById('stentorStage'), btn = document.getElementById('stentorBtn'); if (!cv || !box || !btn) return;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, P = 4, ctx = cv.getContext('2d'), W = 0, H = 0, live = null, timer = null, beat = 0;
  var PINK = '#ff4fd8', CYAN = '#4ff0ff', LIME = '#b6ff4f', DARK = '#1b1024', GREY = '#3a2f44';
  function px(x, y, c, w, h) { ctx.fillStyle = c; ctx.fillRect(Math.round(x / P) * P, Math.round(y / P) * P, w || P, h || P); }
  function size() { var r = box.getBoundingClientRect(); W = Math.max(60, Math.round(r.width / P) * P); H = Math.max(40, Math.round(r.height / P) * P); cv.width = W; cv.height = H; }
  /* one speaker stack at x (its left edge): a box with a big cone, a small tweeter, and the cone pushed out by `push` pixels */
  function speaker(x, push, dim) { var bw = P * 5, top = P, bh = H - P * 2;
    px(x, top, dim ? GREY : '#120a18', bw, bh); px(x, top, dim ? '#4b4256' : '#5a3d6b', bw, P); px(x, top + bh - P, '#000', bw, P);
    var cy = top + Math.round(bh * 0.62 / P) * P; px(x + P, cy - P - push, dim ? '#5b5266' : PINK, P * 3, P * 3 + push * 2); px(x + P * 2, cy - push, dim ? '#2a2233' : '#fff', P, P + push * 2);
    px(x + P * 2, top + P * 2, dim ? '#4b4256' : CYAN); }
  /* pixel sound waves ')))' going out from a speaker, k = how far this beat has rolled */
  function waves(x0, dir, k, c) { var cy = Math.round(H / 2 / P) * P; for (var i = 0; i < 3; i++) { var r = ((k + i * 2) % 5) * P; if (r <= 0 || r > P * 4) continue; var x = x0 + dir * r;
      px(x, cy - P * 2, c); px(x + dir * P, cy - P, c); px(x + dir * P, cy, c); px(x, cy + P, c); } }
  function eq(dim, f) { var n = Math.floor((W - P * 14) / (P * 2)); for (var i = 0; i < n; i++) { var h = dim ? 1 : 1 + ((Math.sin(i * 1.7 + f * 1.3) + 1) * 1.2 | 0) + (f % 2 && i % 3 === 0 ? 1 : 0);
      for (var j = 0; j < h; j++) px(P * 7 + i * P * 2, H - P * 2 - j * P, dim ? GREY : j >= 2 ? PINK : j ? CYAN : LIME); } }
  function stage(push, f) { var dim = btn.disabled; ctx.clearRect(0, 0, W, H); speaker(0, dim ? 0 : push, dim); speaker(W - P * 5, dim ? 0 : push, dim); eq(dim, f || 0); }
  function frame() { if (!live) return; var f = live.f++, dim = btn.disabled;
    stage(f % 2 ? 0 : 1, f + beat); if (!dim) { waves(P * 6, 1, f, f % 2 ? PINK : CYAN); waves(W - P * 7, -1, f, f % 2 ? CYAN : PINK); }
    if (live.big && !dim) { var a = Math.max(0, .5 - f * .06); ctx.fillStyle = 'rgba(255,79,216,' + a + ')'; ctx.fillRect(0, 0, W, H);
      if (f < 4) { ctx.fillStyle = f % 2 ? '#fff' : LIME; ctx.font = 'bold ' + (P * 4) + 'px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.fillText('SHRIEK!', W / 2, P * 5); } }
    if (live.f >= live.n) { live = null; stage(0, beat); return; } setTimeout(frame, 90); }
  function thump(big) { if (still) return; beat++; live = big ? { big: 1, f: 0, n: 9 } : { f: 0, n: 4 }; frame(); }
  function loop() { clearTimeout(timer); timer = setTimeout(function () { if (!document.hidden && !live && !btn.disabled) thump(false); loop(); }, 600 + Math.random() * 300); }
  size(); stage(0, 0); if (!still) loop();
  window.addEventListener('resize', function () { size(); stage(0, beat); });
  if (window.ResizeObserver) new ResizeObserver(function () { var r = box.getBoundingClientRect(); if (Math.round(r.width / P) * P !== W || Math.round(r.height / P) * P !== H) { size(); stage(0, beat); } }).observe(box);
  box.addEventListener('mouseenter', function () { thump(true); }); box.addEventListener('pointerdown', function () { thump(true); });
  window.addEventListener('xcpets:stentor', function () { thump(true); setTimeout(function () { thump(true); }, 1000); });
  window.XCPETS_STENTOR = thump; /* preview / screenshots */
})();
