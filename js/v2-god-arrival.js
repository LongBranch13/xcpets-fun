/* XCPETS v2: A GOD HAS RISEN (Dec 2 2026, Jake: "Every pantheon seat is a huge deal in the game and on telegram"). DISPLAY ONLY, no rule change.
 * Until now a new Pantheon seat showed only on pantheon.html (its seat ceremony) and as one line on Live: a player on Home, Play or My Pets
 * never knew the first God ever (Zotoheboo #69000, Seat I, block 978,357) had risen. This plays a cutscene on EVERY page, once per player
 * per moment, for 3 days (MAX_AGE blocks) after it happens:
 *   - a God takes an empty seat: night over the Pantheon, lightning, the violet grave cracks, the God (in its seat look, js/v2-mythic-god.js)
 *     rises onto its golden throne with the seat's Roman number, a crown drops, Homer Pepe walks on with his lyre and sings (plucked notes
 *     when sound is on), captions: THE GRAVE OPENS... / A NEW GOD HAS RISEN (THE FIRST GOD for Seat I) / SEAT I OF XXI / the title / the name /
 *     HOMER SINGS BOOK I;
 *   - a seat battle: the challenger charges the throne, they clash, the loser greys out (FALLEN), the winner is crowned (or THE THRONE HOLDS).
 * Same frame as the community pet arrivals (160x90 canvas x4, 30 fps, Press Start 2P, one caption at a time). Buttons: "Hear Homer sing it"
 * (pantheon.html#seat-N, where Homer sings the whole book) and Skip / Close. Waits for no open sheet and no tapping (XcpDock), never on
 * pantheon.html itself (its own ceremony plays there). ?preview=god-arrival plays the newest moment (or seat I with any Mythic) on demand.
 * Reads only the world the page already has (V2Mock.peek(): w.cem.mg.seats and .battles ride in the fast world's summary.state).
 * window.V2GodArrival = { moments, pick, draw, play, start, FRAMES, SEEN_KEY, MAX_AGE } */
(function (root) {
  'use strict';
  var W = 160, H = 90, S = 4, FRAMES = 360, SEEN_KEY = 'xcpets-v2-god-arrival-seen', MAX_AGE = 432; /* 3 chain days */
  var ROMAN = 'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(' ');
  var C = { bg: '#0b0618', sky: '#1c0e38', sky2: '#3a1a5c', col: '#4a3c74', colL: '#7a6aa8', ground: '#22143a', ground2: '#5a3c82', gold: '#ffc93c', goldL: '#fff0aa', goldD: '#9a6410',
    plum: '#46185e', violet: '#7846aa', violetL: '#d2b4ff', ink: '#f4eeff', grey: '#9a96a8', white: '#ffffff', pink: '#ff7ab8', cyan: '#7ae6ff' };
  /* beats (frame ends): dark + lightning | grave cracks, God rises | on the throne, crown | Homer walks on and sings | name, the end */
  var B1 = 40, B2 = 120, B3 = 170, B4 = 260;
  function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w || 1, h || 1); }
  function ease(t) { t = Math.max(0, Math.min(1, t)); return 1 - Math.pow(1 - t, 3); }
  function roman(n) { return ROMAN[n - 1] || String(n); }
  /* a sprite = { w, h, px: [[x, y, css]] } (transparent pixels left out) */
  /* the pet is drawn on a solid magenta key (#ff00fe, never a pet colour); anything magenta-ish (the key and its blended edges) is left out */
  function keyish(r, g, b) { return r > 170 && b > 170 && g < 110 && Math.abs(r - b) < 70; }
  function fromImage(img) { if (!img || !img.data) return null; var d = img.data, w = img.width, h = img.height, out = [];
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) { var k = 4 * (j * w + i); if (d[k + 3] < 20 || keyish(d[k], d[k + 1], d[k + 2])) continue;
      out.push([i, j, 'rgb(' + d[k] + ',' + d[k + 1] + ',' + d[k + 2] + ')']); }
    return out.length ? { w: w, h: h, px: out } : null; }
  function bounds(sp) { var y0 = 99, y1 = -1, x0 = 99, x1 = -1; (sp && sp.px || []).forEach(function (p) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }); return { x0: x0, x1: x1, y0: y0, y1: y1 }; }
  /* draw a sprite with its feet at (cx, by); o: { alpha, grey, tint, clipY, flip, sh } */
  function sprite(ctx, sp, cx, by, o) { if (!sp) return null; o = o || {}; var b = sp.b || (sp.b = bounds(sp)), w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, x0 = Math.round(cx - w / 2), y0 = Math.round(by - h);
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    for (var i = 0; i < sp.px.length; i++) { var p = sp.px[i], x = o.flip ? b.x1 - p[0] : p[0] - b.x0, y = p[1] - b.y0; if (o.clipY != null && y0 + y > o.clipY) continue;
      var c = p[2]; if (o.grey) { var m = /(\d+),(\d+),(\d+)/.exec(c); if (m) { var l = Math.round(0.3 * m[1] + 0.59 * m[2] + 0.11 * m[3]); c = 'rgb(' + l + ',' + l + ',' + l + ')'; } }
      px(ctx, x0 + x + (o.sh ? Math.round(o.sh * (h - y) / h) : 0), y0 + y, 1, 1, c); }
    ctx.globalAlpha = 1; return { x: x0, y: y0, w: w, h: h }; }
  function glowSprite(ctx, sp, cx, by, c, a) { [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { var b = sp && (sp.b || bounds(sp)); if (!b) return;
    ctx.globalAlpha = a; var w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, x0 = Math.round(cx - w / 2) + d[0], y0 = Math.round(by - h) + d[1];
    sp.px.forEach(function (p) { px(ctx, x0 + p[0] - b.x0, y0 + p[1] - b.y0, 1, 1, c); }); ctx.globalAlpha = 1; }); }
  function caption(ctx, s, y, c, size, cx) { if (!s || !ctx.fillText) return; size = size || 6; cx = cx == null ? 80 : cx;
    ctx.font = size + 'px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    while (size > 4 && ctx.measureText && ctx.measureText(s).width > W - 10) { size--; ctx.font = size + 'px "Press Start 2P", monospace'; }
    var m = ctx.measureText(s), wd = (m && m.width) || 0, yy = Math.round(y);
    ctx.globalAlpha = 0.55; px(ctx, Math.max(2, cx - wd / 2 - 4), yy - 2, Math.min(W - 4, wd + 8), size + 5, '#05030a'); ctx.globalAlpha = 1;
    ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.strokeText(s, cx, yy); ctx.fillStyle = c || C.ink; ctx.fillText(s, cx, yy); }
  var GY = 80, TX = 92; /* ground line, throne centre */
  function backdrop(ctx, t, lit, flash) { px(ctx, 0, 0, W, H, flash ? '#8a72c8' : C.bg); if (!flash) { px(ctx, 0, 20, W, 30, C.sky); px(ctx, 0, 50, W, 30, lit ? C.sky2 : C.sky); }
    for (var s = 0; s < 22; s++) { var sx = (s * 37 + 11) % W, sy = (s * 13 + 4) % 46; if ((s + (t >> 3)) % 6) px(ctx, sx, sy, 1, 1, s % 4 ? '#6a5a9a' : C.white); }
    if (lit) { ctx.globalAlpha = 0.14 + 0.05 * Math.sin(t / 6); for (var r = 0; r < 12; r++) { var a = t / 60 + r * Math.PI / 6; ctx.beginPath && (function () { ctx.fillStyle = C.gold; ctx.beginPath(); ctx.moveTo(TX, 44); ctx.lineTo(TX + Math.cos(a) * 140, 44 + Math.sin(a) * 140); ctx.lineTo(TX + Math.cos(a + 0.18) * 140, 44 + Math.sin(a + 0.18) * 140); ctx.closePath(); ctx.fill(); })(); } ctx.globalAlpha = 1; }
    [[10, 36], [26, 42], [136, 42], [150, 36]].forEach(function (c) { px(ctx, c[0] - 3, GY - c[1], 7, c[1], C.col); px(ctx, c[0] - 3, GY - c[1], 1, c[1], C.colL); px(ctx, c[0] - 5, GY - c[1] - 3, 11, 3, C.colL); });
    px(ctx, 0, GY, W, H - GY, C.ground); for (var x = 0; x < W; x += 3) px(ctx, x, GY, 2, 1, C.ground2); }
  function throne(ctx, n, t) { var bw = 30, bh = 40, x0 = TX - bw / 2, top = GY - 8 - bh;
    px(ctx, x0, top + 6, bw, bh - 6, C.gold); px(ctx, x0 + 4, top, bw - 8, 8, C.gold); px(ctx, x0 + 2, top + 3, bw - 4, 5, C.gold);
    px(ctx, x0 + 4, top + 10, bw - 8, bh - 22, C.plum); px(ctx, x0 + 1, top + 6, 1, bh - 6, C.goldL); px(ctx, x0 + bw - 2, top + 6, 1, bh - 6, C.goldD);
    px(ctx, x0 - 5, GY - 20, 6, 3, C.goldL); px(ctx, x0 - 4, GY - 17, 4, 17, C.gold); px(ctx, x0 + bw - 1, GY - 20, 6, 3, C.goldL); px(ctx, x0 + bw, GY - 17, 4, 17, C.gold);
    px(ctx, x0 + 2, GY - 10, bw - 4, 3, C.goldL); px(ctx, x0 + 2, GY - 7, bw - 4, 7, C.goldD);
    if (ctx.fillText) { ctx.font = '6px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = C.plum; ctx.fillText(roman(n), TX, top + 2); }
    for (var k = -2; k <= 2; k++) if ((t + k * 3) % 12 < 6) px(ctx, TX + k * 6, top - 3 - (k % 2 ? 0 : 2), 1, 1, C.goldL); }
  function crown(ctx, cx, y) { px(ctx, cx - 5, y - 3, 11, 3, C.gold); [-5, -2, 1, 4].forEach(function (d, i) { px(ctx, cx + d, y - 6 - (i % 2 ? 1 : 0), 1, 3, C.goldL); }); px(ctx, cx, y - 2, 1, 1, C.pink); px(ctx, cx - 3, y - 2, 1, 1, C.cyan); px(ctx, cx + 3, y - 2, 1, 1, C.cyan); }
  function grave(ctx, cx) { px(ctx, cx - 6, GY - 14, 12, 14, C.violet); px(ctx, cx - 4, GY - 16, 8, 2, C.violet); px(ctx, cx - 6, GY - 14, 1, 14, C.violetL);
    if (ctx.fillText) { ctx.font = '4px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = C.plum; ctx.fillText('RIP', cx, GY - 11); } }
  function bolt(ctx, x, seed) { var xx = x + ((seed * 7) % 9) - 4; for (var y = 0; y < GY - 14; y++) { xx += ((seed * 13 + y * 7) % 5) - 2 + (x - xx) * 0.1; px(ctx, xx, y, 1, 1, C.white); px(ctx, xx + 1, y, 1, 1, C.violetL); } }
  var LYRE = ['.oo......oo.', 'oAo......oAo', 'oA........Ao', '.oA......Ao.', '.oA......Ao.', '..oAAAAAAo..', '..o.s.s.s.o.', '..o.s.s.s.o.', '..o.s.s.s.o.', '..oAAAAAAo..', '...oAAAAo...'];
  function lyre(ctx, x, y, on) { LYRE.forEach(function (r, j) { for (var i = 0; i < r.length; i++) { var c = r[i]; if (c !== '.') px(ctx, x + i, y + j, 1, 1, c === 'o' ? '#8a5a12' : c === 'A' ? C.gold : on ? '#fff6c8' : '#e6d8a8'); } }); }
  function note(ctx, x, y, c, a) { ctx.globalAlpha = Math.max(0, a); ['..##', '..#.', '..#.', '###.', '##..'].forEach(function (r, j) { for (var i = 0; i < 4; i++) if (r[i] === '#') px(ctx, x + i, y + j, 1, 1, c); }); ctx.globalAlpha = 1; }
  function confetti(ctx, t) { var cols = [C.gold, C.pink, C.cyan, C.violetL, C.white]; for (var i = 0; i < 40; i++) { var x = (i * 41 + Math.sin((t + i) * 0.3) * 3) % W, y = ((i * 23 + t * (0.6 + (i % 5) * 0.25)) % (H + 10)) - 8; px(ctx, x, y, 2, 1, cols[i % cols.length]); } }

  /** draw(ctx, t, o): one frame. o = { ev (a moment from moments()), god, homer, other (sprites: the God / the winner, Homer, the loser / holder) } */
  function draw(ctx, t, o) { o = o || {}; var ev = o.ev || { kind: 'seat', n: 1 }, n = ev.n || 1; t = Math.max(0, Math.min(FRAMES - 1, t | 0));
    if (ev.kind === 'battle') return drawBattle(ctx, t, o);
    var flash = t === 12 || t === 16 || t === 70, lit = t >= B2, god = o.god, gb = god && (god.b || bounds(god)), gh = gb ? gb.y1 - gb.y0 + 1 : 24;
    backdrop(ctx, t, lit, flash); throne(ctx, n, t);
    if (t < 76) grave(ctx, TX);
    if (flash) bolt(ctx, t === 70 ? TX : (t === 12 ? 40 : 124), t);
    var up = ease((t - B1) / (B2 - B1 - 10)), seatY = GY - 8, by = Math.round(GY + (1 - up) * (gh + 2) - up * (GY - seatY));
    if (t >= B1 && god) { if (t > 70) glowSprite(ctx, god, TX, by, lit ? C.goldL : C.violetL, 0.45 + 0.2 * Math.sin(t / 5)); sprite(ctx, god, TX, by, { clipY: t < 100 ? GY - 1 : null }); }
    if (t >= B2) { var drop = Math.round((1 - ease((t - B2) / 12)) * 18), top = by - gh; crown(ctx, TX, top - 1 - drop); }
    if (t >= B2 + 12 && t < B2 + 15) { ctx.globalAlpha = 0.5; px(ctx, 0, 0, W, H, C.white); ctx.globalAlpha = 1; }
    if (t >= B2 + 12) confetti(ctx, t - B2);
    if (t >= B3 && o.homer) { var hx = Math.round(-20 + ease((t - B3) / 30) * 64), strum = t % 8 < 4, hb = sprite(ctx, o.homer, hx, GY, {});
      if (hb) { lyre(ctx, hb.x + hb.w - 4, GY - 18, strum && t > B3 + 30); if (t > B3 + 30) for (var k = 0; k < 3; k++) { var q = ((t * 0.7 + k * 13) % 30) / 30; note(ctx, hb.x + hb.w + 6 + Math.round(Math.sin((t + k * 9) / 6) * 3), Math.round(GY - 22 - q * 26), [C.goldL, C.white, C.pink][k], 1 - q); } } }
    var cap = t < B1 ? ['THE GRAVE OPENS...', C.violetL] : t < B2 ? ['SOMETHING RISES...', C.violetL] : t < B2 + 40 ? [n === 1 && ev.first !== false ? 'THE FIRST GOD!' : 'A NEW GOD HAS RISEN!', C.goldL]
      : t < B3 ? ['SEAT ' + roman(n) + ' OF XXI', C.goldL] : t < B3 + 45 ? [String(ev.title || '').toUpperCase(), C.ink] : t < B4 ? ['HOMER SINGS BOOK ' + roman(n), C.goldL] : [String(ev.name || '').toUpperCase(), C.goldL];
    caption(ctx, cap[0], 4, cap[1], 6); }
  function drawBattle(ctx, t, o) { var ev = o.ev, n = ev.seat || 1, won = ev.won !== false, A = o.god, Lsp = o.other, flash = t === 60 || t === 76 || t === 92;
    backdrop(ctx, t, t >= 130, flash); throne(ctx, n, t); if (flash) bolt(ctx, TX - 10 + (t % 3) * 8, t);
    var seatY = GY - 8; /* A = the winner, other = the loser; the holder starts on the throne */
    var holder = ev.won === false ? A : Lsp, challenger = ev.won === false ? Lsp : A;
    if (t < 120) { var hx = TX, hy = seatY, cx = Math.round(-14 + ease(t / 54) * 70), cy = GY;
      if (t >= 56) { var j = Math.round(Math.sin(t * 1.9) * 2); cx = TX - 16 + j; hx = TX + 6 - j; hy = GY; } else if (t >= 50) hy = Math.round(seatY + (GY - seatY) * (t - 49) / 6);
      var hb = sprite(ctx, holder, hx, hy, {}); if (t < 50 && hb) crown(ctx, hx, hb.y - 1); sprite(ctx, challenger, cx, cy, {});
      if (t >= 56 && t % 4 < 2) for (var s = 0; s < 8; s++) px(ctx, TX - 5 + Math.cos(s + t) * (4 + s), GY - 18 + Math.sin(s * 2 + t) * (3 + s), 1, 1, [C.white, C.goldL, C.pink][s % 3]); }
    else { var k = ease((t - 120) / 24), wy = Math.round(GY - (GY - seatY) * k);
      var lx = Math.round(TX + 26 + k * 18); sprite(ctx, ev.won === false ? challenger : holder, lx, GY, { grey: true, flip: true, sh: Math.round(k * 3) });
      glowSprite(ctx, A, TX, wy, C.goldL, 0.45); var wb = sprite(ctx, A, TX, wy, {}); if (t >= 150 && wb) crown(ctx, TX, wb.y - 1 - Math.round((1 - ease((t - 150) / 12)) * 16));
      if (t >= 160) confetti(ctx, t - 160); if (ctx.fillText && t >= 140) caption(ctx, 'FALLEN', GY - 30, C.grey, 4, Math.min(W - 16, lx)); }
    var cap = t < 56 ? ['SEAT BATTLE!', C.pink] : t < 120 ? ['FOR SEAT ' + roman(n) + '!', C.pink] : t < 220 ? [won ? (ev.walkover ? 'FREE THRONE!' : 'THE THRONE HAS FALLEN!') : 'THE THRONE HOLDS!', C.goldL] : [String(ev.name || '').toUpperCase() + (won ? ' RULES' : ' KEEPS IT'), C.goldL];
    caption(ctx, cap[0], 4, cap[1], 6); }

  /* ------------------------------------------------------------------ the moments in a world */
  function nameOf(w, id) { var p = w && w.byId && w.byId[id]; return (p && p.name) || ('#' + id); }
  function seatTitle(n) { try { return root.V2MythicGod && root.V2MythicGod.seatTitle ? root.V2MythicGod.seatTitle(n) : ''; } catch (e) { return ''; } }
  /** moments(w): every Pantheon moment, newest last: { key, kind: 'seat' | 'battle', n / seat, petId, block, name, title, won, ... } */
  function moments(w) { var M = w && w.cem && w.cem.mg, out = []; if (!M) return out;
    (M.seats || []).forEach(function (s) { if (!s || !s.n || s.won) return; out.push({ key: 'seat-' + s.n + '-' + (s.tx || s.block), kind: 'seat', n: s.n, petId: s.petId, block: s.block || 0, name: s.name || nameOf(w, s.petId), title: seatTitle(s.n) }); });
    (M.battles || []).forEach(function (B) { if (!B || !B.seat) return; var won = B.winner === B.challenger;
      out.push({ key: 'battle-' + (B.n || 0) + '-' + (B.tx || B.block), kind: 'battle', seat: B.seat, n: B.seat, petId: B.winner, other: B.loser, won: won, walkover: !!B.walkover, block: B.block || 0, name: nameOf(w, B.winner), title: seatTitle(B.seat) }); });
    return out.sort(function (a, b) { return a.block - b.block; }); }
  function hasPlayed() { try { return !!root.localStorage.getItem('xcpets-v2-me'); } catch (e) { return true; } }
  function seenList() { try { return JSON.parse(root.localStorage.getItem(SEEN_KEY) || '[]') || []; } catch (e) { return []; } }
  function markSeen(keys) { try { var s = seenList(); keys.forEach(function (k) { if (s.indexOf(k) < 0) s.push(k); }); root.localStorage.setItem(SEEN_KEY, JSON.stringify(s.slice(-200))); } catch (e) { } }
  function unsee(key) { try { root.localStorage.setItem(SEEN_KEY, JSON.stringify(seenList().filter(function (k) { return k !== key; }))); } catch (e) { } }
  /** pick(list, tip, seen): the newest moment of the last MAX_AGE blocks this player has not seen (null = nothing to play) */
  function pick(list, tip, seen) { seen = seen || []; var fresh = (list || []).filter(function (m) { return m.block && tip - m.block <= MAX_AGE && seen.indexOf(m.key) < 0; }); return fresh.length ? fresh[fresh.length - 1] : null; }

  /* ------------------------------------------------------------------ sprites */
  /* soon (Dec 4 2026, tap robot: pressing "God" froze play.html 1,346 ms, all of it drawing a geared Mythic God in pet-core on the main thread):
   * with soon, a picture the background picture worker can draw (V2Render.petFramesSoon) is asked for and null comes back; the scene asks
   * again on later frames and the God steps in when it is ready. Without the worker it is drawn here, as before. */
  function petSprite(w, id, soon) { var R = root.V2Render, p = w && w.byId && w.byId[id]; if (!R || !p || !p.art) return null;
    try { var k = Object.assign({}, p, { art: Object.assign({}, p.art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }) }), fr = soon && R.petFramesSoon ? R.petFramesSoon(k, w, { noHunger: true }) : R.petFrames(k, w, { noHunger: true }); return fr ? fromImage(fr[0]) : null; } catch (e) { return null; } }
  function homerSprite() { var HS = root.HomerSprite; if (!HS || !HS.draw) return null; try { var g = HS.draw(5, 0, null), out = [];
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) { var key = g[y] && g[y][x]; if (key) out.push([x, y, HS.PAL[key] || key]); } return out.length ? { w: 32, h: 32, px: out } : null; } catch (e) { return null; } }
  /* the lyre's plucks (same notes as the Pantheon stage), only when the player has sound on */
  var actx = null;
  /* one sound switch (Dec 4 2026): V2Sound (xc-select.js, on every page) decides, so pages without v2-sfx.js play the lyre too */
  function pluck(i) { try { var S = root.V2Sound; if (!(S ? S.on('fx') : root.V2Sfx && root.V2Sfx.on && root.V2Sfx.on())) return; var Ctx = root.AudioContext || root.webkitAudioContext; if (!Ctx) return;
      actx = actx || (S && S.ctx && S.ctx()) || (root.V2Sfx && root.V2Sfx.ctx && root.V2Sfx.ctx()) || new Ctx(); if (!actx) return; var f = [523.25, 587.33, 659.25, 783.99, 880][i % 5], t0 = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t0); g.gain.setValueAtTime(0.08, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9); o.connect(g); g.connect((S && S.out && S.out()) || actx.destination); o.start(t0); o.stop(t0 + 0.95); } catch (e) { } }

  /* ------------------------------------------------------------------ the pop-up */
  function reduced() { try { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var open = null;
  function play(w, ev, o) { o = o || {}; if (open || !ev) return open; var doc = root.document;
    var soon = !!(root.V2Render && root.V2Render.petFramesSoon), sp = { ev: ev, god: petSprite(w, ev.petId, soon), homer: homerSprite(), other: ev.other != null ? petSprite(w, ev.other, soon) : null };
    function fill(f, now) { if (!soon || (f % 6 && !now)) return; if (!sp.god) sp.god = petSprite(w, ev.petId, true); if (!sp.other && ev.other != null) sp.other = petSprite(w, ev.other, true); } /* a picture still being drawn: ask again */
    var head = ev.kind === 'battle' ? (ev.won ? '⚔️ The throne of Seat ' + roman(ev.seat) + ' has fallen' : '🛡️ The throne of Seat ' + roman(ev.seat) + ' holds') : (ev.n === 1 ? '🌕 The first God has risen' : '🌕 A new God has risen');
    var line = ev.kind === 'battle' ? esc(ev.name) + (ev.won ? ' now sits on Seat ' + roman(ev.seat) : ' kept Seat ' + roman(ev.seat)) + (ev.title ? ', ' + esc(ev.title) : '') + '.'
      : esc(ev.name) + ' #' + ev.petId + ' sits on Seat ' + roman(ev.n) + ' of XXI' + (ev.title ? ': ' + esc(ev.title) : '') + '. Homer Pepe has written Book ' + roman(ev.n) + ' of the Pantheon Odyssey.';
    var ov = doc.createElement('div'); ov.className = 'reveal on returnov godarr'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', head.replace(/^\W+/, ''));
    ov.innerHTML = '<div class="box wide" style="text-align:center"><h3 style="margin:0 0 8px">' + esc(head) + '</h3><canvas width="' + (W * S) + '" height="' + (H * S) + '" class="returncv" style="width:' + (W * S) + 'px;max-width:100%;image-rendering:pixelated"></canvas>' +
      '<p class="small retinfo" style="margin:8px 0">' + line + '</p><div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">' +
      '<a class="btn" href="pantheon.html#' + (ev.kind === 'battle' ? 'seat-' + ev.seat : 'book-' + ev.n) + '">🎵 Hear Homer sing it</a>' +
      '<button class="btn ghost retclose" type="button">' + (reduced() ? 'Close' : 'Skip') + '</button></div></div>';
    doc.body.appendChild(ov); var cv = ov.querySelector('canvas'), ctx = cv.getContext('2d'), t = 0, stop = false, last = 0, btn = ov.querySelector('.retclose');
    function done() { if (stop) return; stop = true; doc.removeEventListener('keydown', esc2); ov.remove(); open = null; if (o.onDone) o.onDone(); }
    function esc2(e) { if (e.key === 'Escape') done(); }
    btn.onclick = done; ov.addEventListener('click', function (e) { if (e.target === ov) done(); }); doc.addEventListener('keydown', esc2); btn.focus();
    open = { el: ov, close: done };
    /* it opened by itself: the moment the player opens a sheet (the Grinder from play.html#grinder, a burn sheet, a picker...), it steps
     * aside instead of covering what they asked for (playtest Dec 2 2026: the cutscene sat over the Grinder's GRIND button) */
    try { if (!o.manual && root.XcpDock && root.XcpDock.stepAside) root.XcpDock.stepAside(ov, function () { unsee(ev.key); done(); }); } catch (e) { }  /* stepped aside = not seen: plays on the next page */
    function paint(f) { fill(f); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false; draw(ctx, f, sp); }
    if (reduced()) { (function still(k) { if (stop) return; fill(0, true); paint(ev.kind === 'battle' ? 200 : B2 + 30); if (soon && k < 40 && (!sp.god || (ev.other != null && !sp.other))) setTimeout(function () { still(k + 1); }, 250); })(0); return open; }
    (function step(ts) { if (stop) return; if (!last || ts - last >= 33) { last = ts || 0; paint(t); if (ev.kind !== 'battle' && t > B3 + 30 && t < B4 && t % 16 === 0) pluck(t / 16); t++; if (t >= FRAMES) btn.textContent = 'Close'; } if (t < FRAMES) root.requestAnimationFrame(step); })();
    return open; }
  function previewRequested() { try { return new URLSearchParams(root.location.search).get('preview') === 'god-arrival'; } catch (e) { return false; } }
  function onPantheon() { try { return /pantheon\.html$/.test(root.location.pathname); } catch (e) { return false; } }
  function sheetUp() { try { if (root.XcpDock && root.XcpDock.sceneUp) return root.XcpDock.sceneUp(); /* Dec 6 2026: never over another pop-up, scenes count too */ if (root.XcpDock && root.XcpDock.sheetUp) return root.XcpDock.sheetUp(); } catch (e) { } return !!root.document.querySelector('.reveal.on:not(.godarr)'); }
  /* the God look (petFrames' seat crown + seat titles) lives in js/v2-mythic-god.js, which some pages (index, ranking, shop...) do not load.
   * It wraps V2Render when it loads, so it must come AFTER js/v2-render.js, and a page that loads it itself (most game pages, from the
   * boot list) must be left to do so: injecting the same src early made the boot loader skip it and broke the page (cemetery, Dec 2 2026).
   * So: wait for the page's own copy when the page names it anywhere; fetch it only on pages that never do, and only once V2Render is up. */
  var GOD_JS = 'js/v2-mythic-god.js?v=0000000000';
  function pageLoadsGod(doc) { try { if (doc.querySelector('script[src*="v2-mythic-god.js"]')) return true;
      var ss = doc.getElementsByTagName('script'); for (var i = 0; i < ss.length; i++) if (!ss[i].src && (ss[i].textContent || '').indexOf('v2-mythic-god.js') >= 0) return true; } catch (e) { } return false; }
  function needGod(cb, o) { o = o || {}; var doc = root.document, T0 = Date.now(), fired = false, ask = false;
    function go() { if (!fired) { fired = true; cb(); } }
    if (!doc) return go();
    (function wait() { if (fired) return; if (root.V2MythicGod) return go(); var waited = Date.now() - T0;
      if (waited > (o.maxMs || 20000)) return go();                                 /* never hold the moment back for good */
      if (!ask && root.V2Render && !pageLoadsGod(doc)) { ask = true; var t = doc.createElement('script'); t.src = GOD_JS; t.async = true; t.onload = go; t.onerror = go; doc.head.appendChild(t); }
      setTimeout(wait, o.stepMs || 300); })(); }
  function playFree(w, ev) { if (sheetUp() || (!previewRequested() && root.XcpDock && root.XcpDock.busy && root.XcpDock.busy())) { setTimeout(function () { playFree(w, ev); }, 1500); return; } play(w, ev); }
  /** start(): wait for the page's world, then play the newest unseen moment once (all moments it covers are marked seen). */
  function start() { var T0 = Date.now(), done = false;
    function look() { if (done) return true; var w = null; try { w = root.V2Mock && root.V2Mock.peek ? root.V2Mock.peek() : null; } catch (e) { w = null; }
      if (!w || !w.cem || !w.cem.mg) return Date.now() - T0 > 180000; done = true;
      var list = moments(w), tip = w.tip || 0, pv = previewRequested();
      if (onPantheon() && !pv) { markSeen(list.map(function (m) { return m.key; })); return true; } /* the Pantheon plays its own seat ceremony */
      if (!pv && !hasPlayed()) { markSeen(list.map(function (m) { return m.key; })); return true; } /* new-player audit (Dec 3 2026): a first-time visitor with no wallet got "The first God has risen" over the welcome card; seat news stays quiet until this browser has a wallet */
      var ev = pv ? (list[list.length - 1] || demo(w)) : pick(list, tip, seenList()); if (!ev) return true;
      if (!pv) markSeen(list.filter(function (m) { return m.block <= ev.block; }).map(function (m) { return m.key; }));
      needGod(function () { ev.title = ev.title || seatTitle(ev.n); playFree(w, ev); }); return true; }
    if (look()) return; var iv = setInterval(function () { if (look()) clearInterval(iv); }, 2000);
    try { root.addEventListener('xcpets-world-fresh', function () { if (look()) clearInterval(iv); }); } catch (e) { } }
  function demo(w) { var p = (w.pets || []).filter(function (q) { return q && !q.dead && (q.stage | 0) >= 5 && q.art; })[0]; return p ? { key: 'demo', kind: 'seat', n: 1, petId: p.id, block: w.tip, name: p.name || ('#' + p.id), title: seatTitle(1) } : null; }
  var api = { W: W, H: H, S: S, FRAMES: FRAMES, SEEN_KEY: SEEN_KEY, MAX_AGE: MAX_AGE, B1: B1, B2: B2, B3: B3, B4: B4, moments: moments, pick: pick, needGod: needGod, GOD_JS: GOD_JS, draw: draw, play: play, start: start, fromImage: fromImage, homerSprite: homerSprite };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.V2GodArrival = api; if (root.document) { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start); else start(); } }
})(typeof window !== 'undefined' ? window : globalThis);
