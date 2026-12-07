/* XCPETS Gooby's No-Tail Motel (UI-only mockup, owner 7:12-7:38 PM CT; branch no-tail-motel, NOT LIVE). Replaces the Breeding section's look; breeding
 * rules and burns are UNCHANGED: "Check in" = the existing pet:breed:A:B burn (690, 135 from ACTIVATE_BREED_135_BLOCK); a partner on another wallet "checks in" with the existing
 * mirrored accept (pet:breed:B:A, 690, within 144 blocks). The door shows both room numbers (= pet IDs), opens on the scene when both pets have
 * checked in (the child exists), and the egg appears at the door. Gooby (the "Gooby pls" dog) runs the desk with PG-13 one-liners.
 * Odds peek on the door: computed from the engine's own constants (v2-rules.js: RARITY_UP_10K 500 / RARITY_HIGH_10K 3000, HYBRID_RATE_1E9
 * 684773435, HYBRID_RARITY_UP_10K 1000, hybrid-parent breeds always hybrid). In place, no pop-ups; reduced motion = static. */
(function () {
  'use strict';
  /* power-tooltip-values (Oct 25 2026, display only): hovers show the pet's real numbers (js/v2-power-tip.js) */
  function ptA(p) { return window.V2PowerTip ? V2PowerTip.attr(V2PowerTip.power(p)) : ''; } 
  var W = 320, H = 196, RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var LINES = ['Gooby pls. One room, two guests.', 'No questions. No tails.', 'Ice machine\u2019s broke. Romance ain\u2019t.', 'Checkout? When the egg says so.',
    'We don\u2019t ask, you don\u2019t tell.', 'Do Not Disturb signs: free.', 'Rooms by the hour. Eggs by the block.', 'Two keys, one door, zero shame.', 'Gooby sees nothing. Gooby pls.',
    'Mints on the pillow. Wink.', 'Cable\u2019s out. Make your own fun.', 'Vacancy! Bring a friend.'];
  var S = { c: null, x: null, raf: 0, line: 0, lt: 0, A: null, B: null, state: 'empty', kid: null, open: 0, t0: 0, bubble: null, walk: {}, rooms: [], w: null };
  function reduced() { return !!RM.matches || !!window.__motelReduced; }
  function px(x, c, a, b, w, h) { x.fillStyle = c; x.fillRect(a, b, w, h); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** odds(V, A, B, blk) -> { hyb, sp: [[label, pct]], tier: { up, hi, lo } } from the engine's numbers */
  function odds(V, A, B) { var hy = V.isHybrid, hi = Math.max(A.tier, B.tier), lo = Math.min(A.tier, B.tier), lab = function (s) { return V.speciesLabel(s); };
    var roots = function (s) { return hy(s) ? s.replace(/^hyb3?:/, '').split(':') : [s]; }, ph, sp;
    if (hy(A.species) || hy(B.species)) { var U = roots(A.species); roots(B.species).forEach(function (r) { if (U.indexOf(r) < 0) U.push(r); }); ph = 1; /* hybrid3Species: always a hybrid */
      sp = U.length === 2 ? [[(V.hybridLabel || V.hybridName)(hy(A.species) ? A.species : B.species), 100]] : [['3-way hybrid', 50], ['2-way hybrid', 50]]; }
    else if (A.species === B.species) { ph = 0; sp = [[lab(A.species), 100]]; }
    else { ph = V.HYBRID_RATE_1E9 / 1e9; var pu = (1 - ph) / 2; sp = [[(V.hybridLabel || V.hybridName)('hyb:' + A.species + ':' + B.species), ph * 100], [lab(A.species), pu * 100], [lab(B.species), pu * 100]]; }
    /* tiers: purebred child 5% hi+1 / 30% hi / 65% lo (RARITY_*_10K); hybrid child 10% hi+1 / 90% hi (HYBRID_RARITY_UP_10K) */
    var up = ph * 0.10 + (1 - ph) * 0.05, h = ph * 0.90 + (1 - ph) * 0.30, l = (1 - ph) * 0.65; if (hi === 3) { h += up; up = 0; } if (hi === lo) { h += l; l = 0; }
    return { hyb: ph * 100, sp: sp, tier: { up: up * 100, hi: h * 100, lo: l * 100 }, hiT: hi, loT: lo }; }
  function dog(x, ox, oy, t, o) { o = o || {}; var wag = reduced() ? 0 : Math.floor(t / (o.sleep ? 900 : o.excited ? 120 : 250)) % 2, blink = o.sleep || (!reduced() && Math.floor(t / 2600) % 7 === 0); /* gooby-guestbook: o = { sleep, talk, excited } (desk only; arena/front card pass none) */ /* Gooby (xcp.fun/GOOBY): green hat, black head, white muzzle, droopy ear, red turtleneck */
    px(x, '#111', ox + 8, oy - 1, 3, 1); px(x, '#111', ox + 12, oy - 1, 3, 1); px(x, '#6ef04a', ox + 8, oy, 3, 1); px(x, '#6ef04a', ox + 12, oy, 3, 1); px(x, '#6ef04a', ox + 8, oy + 1, 7, 1); /* hat crown, notched top */
    px(x, '#111', ox + 8, oy + 2, 7, 1); px(x, '#6ef04a', ox + 7, oy + 3, 8, 1); px(x, '#111', ox + 7, oy + 4, 8, 1); /* black band, brim */
    px(x, '#111', ox + 6, oy + 5, 10, 4); px(x, '#111', ox + 15, oy + 5, 4, 2); px(x, '#111', ox + 17, oy + 7 + wag, 2, 3); /* head + droopy ear (bobs) */
    px(x, '#f5f5f0', ox + 5, oy + 6, 3, 3); px(x, '#f5f5f0', ox + 9, oy + 6, 3, 3); if (!blink) { px(x, '#111', ox + 6, oy + 7, 1, 1); px(x, '#111', ox + 10, oy + 7, 1, 1); } /* small dot eyes on white */
    px(x, '#111', ox + 12, oy + 9, 4, 5); px(x, '#f5f5f0', ox + 1, oy + 9, 11, 3); px(x, '#f5f5f0', ox + 3, oy + 12, 7, 1); px(x, '#111', ox + 1, oy + 12, 2, 1); /* neck, long white muzzle */
    px(x, '#111', ox, oy + 11, 2, 4); if (o.talk && !reduced() && Math.floor(t / 140) % 2) { px(x, '#5a1010', ox + 3, oy + 12, 6, 2); px(x, '#f5f5f0', ox + 5, oy + 12, 2, 1); } else { px(x, '#f5f5f0', ox + 5, oy + 13, 2, 1); px(x, '#111', ox + 4, oy + 13, 1, 1); px(x, '#111', ox + 7, oy + 13, 1, 1); } /* big black nose, buck tooth (mouth flaps while he talks) */
    px(x, '#e8352a', ox + 9, oy + 14, 10, 4); px(x, '#e8352a', ox + 8, oy + 13, 4, 1); px(x, '#b0221a', ox + 12, oy + 14, 2, 4); px(x, '#111', ox + 16, oy + 16, 1, 2); } /* red turtleneck */
  function bubble(x, s, bx, by, maxW, tailX) { x.font = '5px "Press Start 2P", monospace'; var lines = [s];
    if (maxW && x.measureText(s).width > maxW - 8) { var wd = s.split(' '), a = ''; lines = []; wd.forEach(function (q) { var t2 = a ? a + ' ' + q : q; if (a && x.measureText(t2).width > maxW - 8) { lines.push(a); a = q; } else a = t2; }); if (a) lines.push(a); lines = lines.slice(0, 2); }
    var w = Math.ceil(Math.max.apply(null, lines.map(function (l) { return x.measureText(l).width; }))) + 8, h = 4 + lines.length * 7; bx = Math.max(2, Math.min(W - w - 2, bx)); if (lines.length > 1) by -= 7;
    px(x, '#000', bx + 1, by + 1, w, h); px(x, '#fff8e1', bx, by, w, h); var tx = tailX == null ? bx + 6 : Math.max(bx + 2, Math.min(bx + w - 5, tailX)); px(x, '#fff8e1', tx, by + h, 3, 3); x.fillStyle = '#1b1b1b'; lines.forEach(function (l, i) { x.fillText(l, bx + 4, by + 8 + i * 7); }); return { x: bx, y: by, w: w + 1, h: h + 3 }; }
  function neon(x, s, cx, y, col, on, size) { x.font = (size || 9) + 'px "Press Start 2P", monospace'; x.textAlign = 'center'; if (on) { x.fillStyle = col; x.globalAlpha = .35; x.fillText(s, cx + 1, y + 1); x.fillText(s, cx - 1, y - 1); x.globalAlpha = 1; x.fillStyle = col; } else x.fillStyle = '#3a2a3a'; x.fillText(s, cx, y); x.textAlign = 'left'; }
  /* REDESIGN (owner 8:23 PM CT): no road/car; landscaping; guests WALK in. Real pet sprites from V2Render.petFrames (32x32), drawn 16x16. */
  var PETL = ['gm. Room for two?', 'One key pls.', 'Cash. No receipt.', 'Just a nap. Swear.'];
  var SPR = {};
  /* one new sprite per frame (Nov 27 2026): a hybrid's first drawing takes 40-500 ms, and the scene built every guest, lounger and room
   * pet in its first frame, so breed.html froze 2-3 s on load. A pet not built yet is skipped for that frame and appears a frame later. */
  var SPRN = 0;
  function spr(p, sil) { var k = p.id + (sil ? 's' : ''); if (SPR[k]) return SPR[k]; if (SPRN++ > 0) return []; var out = [];
    try { var fr = window.V2Render.petFramesSoon ? window.V2Render.petFramesSoon(p, S.w) : window.V2Render.petFrames(p, S.w); if (!fr) return []; /* picture worker (Dec 3 2026): a hybrid is drawn in the background; this pet appears when it is ready */ fr.forEach(function (f) { var c = document.createElement('canvas'); c.width = c.height = 32; window.V2Render.paint(c, f); var g0 = c.getContext('2d'), id = g0.getImageData(0, 0, c.width, c.height), d = id.data, r0 = d[0], g1 = d[1], b0 = d[2]; /* key out the sprite's backdrop (corner colour) */
      for (var q = 0; q < d.length; q += 4) if (Math.abs(d[q] - r0) + Math.abs(d[q + 1] - g1) + Math.abs(d[q + 2] - b0) < 12) d[q + 3] = 0; g0.putImageData(id, 0, 0);
      if (sil) { var g = c.getContext('2d'); g.globalCompositeOperation = 'source-in'; g.fillStyle = sil; g.fillRect(0, 0, c.width, c.height); } out.push(c); }); } catch (e) { out = []; }
    if (Object.keys(SPR).length > 80) SPR = {}; return (SPR[k] = out); }
  function putPet(x, p, cx, by, sz, t, sil, alpha) { var f = spr(p, sil); if (!f.length) return; var c = f[Math.floor(t / 300) % f.length]; x.save(); if (alpha != null) x.globalAlpha = alpha; V2Render.drawSprite(x,c,Math.round(cx-sz/2),Math.round(by-sz),sz,false,{x:0,y:24,w:x.canvas.width,h:x.canvas.height-24}); x.restore(); }
  function door(x, dx, col) { px(x, '#1a1010', dx - 1, 79, 24, 41); px(x, col, dx, 80, 22, 40); px(x, '#00000033', dx + 3, 84, 16, 14); px(x, '#00000033', dx + 3, 102, 16, 15); px(x, '#ffd166', dx + 17, 100, 2, 2); } /* ONE door size for office + rooms = the red room door (22x40, owner 8:39 PM CT) */
  function lerp(a, b, k) { return a + (b - a) * Math.max(0, Math.min(1, k)); }
  var OD = 151, WY = 140, SLA = 200, SLB = 238; /* office door x, walkway feet y, room slots */
  /* pose(who, t) -> { x, y, a (alpha), key, talk, gooby } from the guest's own timeline */
  function pose(who, t) { var m = S.walk[who]; if (!m) return null; var slot = who === 'A' ? SLA : SLB, e = reduced() ? 1e9 : t - m.t0;
    if (e < 0) return { hide: 1 };
    var walk = function (k) { return Math.floor(e / 160) % 2; };
    if (e < 1800) return { x: OD, y: lerp(H + 16, WY, e / 1800), bob: walk() };
    if (who === 'A') { if (e < 3400) return { x: OD, y: WY, talk: PETL[m.id % PETL.length] };
      if (e < 5200) return { x: OD, y: WY, gooby: LINES[(m.id + 3) % LINES.length] };
      if (e < 6200) return { x: OD, y: WY, keyFly: (e - 5200) / 1000 };
      if (e < 8000) return { x: lerp(OD, slot, (e - 6200) / 1800), y: WY, bob: walk(), key: 1 };
      return { x: slot, y: WY, key: 1 }; }
    if (e < 2400) return { x: OD, y: WY, a: 1 - (e - 1800) / 600 }; /* through the office door */
    if (e < 3600) return { x: OD, y: WY, a: 0, gooby: 'Room ' + (S.A ? '#' + S.A.id : '?') + '. Knock twice.' };
    if (e < 4000) return { x: OD, y: WY, a: (e - 3600) / 400, key: 1 };
    if (e < 6000) return { x: lerp(OD, slot, (e - 4000) / 2000), y: WY, bob: walk(), key: 1 };
    return { x: slot, y: WY, key: 1 }; }
  function keyPx(x, kx, ky) { px(x, '#000', kx - 1, ky - 1, 8, 5); px(x, '#ffd166', kx, ky, 3, 3); px(x, '#140f24', kx + 1, ky + 1, 1, 1); px(x, '#ffd166', kx + 3, ky + 1, 3, 1); px(x, '#ffd166', kx + 5, ky + 2, 1, 1); }
  function palm(x, bx, by, t) { for (var i = 0; i < 26; i++) px(x, i % 4 < 2 ? '#8a5a2b' : '#6e4520', bx + Math.round(Math.sin(i / 9) * 3), by - i, 3, 1);
    var sw = reduced() ? 0 : Math.round(Math.sin(t / 700)); var tx = bx + 2 + Math.round(Math.sin(26 / 9) * 3), ty = by - 26;
    [[-12, 3], [-8, -3], [0, -6], [8, -3], [12, 3]].forEach(function (d, j) { for (var s = 0; s < 6; s++) px(x, j % 2 ? '#2f9e44' : '#3ddc84', tx + Math.round(d[0] * s / 6) + (s > 3 ? sw : 0), ty + Math.round(d[1] * s / 6) + (s > 3 ? Math.abs(d[0]) / 6 : 0), 3, 2); });
    px(x, '#6e4520', tx - 1, ty + 1, 2, 2); px(x, '#6e4520', tx + 2, ty + 2, 2, 2); }
  function bush(x, bx, by, w) { px(x, '#1f6e3a', bx, by - 5, w, 5); px(x, '#2f9e44', bx + 1, by - 7, w - 2, 3); px(x, '#3ddc84', bx + 2, by - 6, 2, 1); px(x, '#3ddc84', bx + w - 4, by - 4, 2, 1); }
  function flowers(x, bx, by, w) { px(x, '#4a2d1e', bx, by - 3, w, 3); for (var i = 1; i < w - 1; i += 3) { px(x, '#2f9e44', bx + i, by - 5, 1, 2); px(x, ['#ff4fd8', '#ffd166', '#ff6b6b', '#c9c9ff'][(i / 3 | 0) % 4], bx + i - 1 + (i % 2), by - 7, 2, 2); } }
  /* speed2-1101: others() ran every animation frame (filter + sort of every pet); cached per world + picked pair */
  var OC = { w: null, k: '', v: null };
  function others(w) { var k = (S.A && S.A.id) + ':' + (S.B && S.B.id); if (OC.w === w && OC.k === k && OC.v) return OC.v; OC = { w: w, k: k, v: others0(w) }; return OC.v; }
  function others0(w) { /* real recent breeding pairs: live pending check-ins first, then the guestbook */ var seen = {}, out = [], skip = [S.A && S.A.id, S.B && S.B.id];
    var add = function (a, b) { var A = w.byId[a], B = w.byId[b]; if (!A || !B || skip.indexOf(A.id) >= 0 || skip.indexOf(B.id) >= 0) return; var k = [A.id, B.id].sort().join(':'); if (seen[k]) return; seen[k] = 1; out.push([A, B]); };
    (w.breedReqs || []).slice().sort(function (p, q) { return q.block - p.block; }).forEach(function (r) { if (!r.used) add(r.a, r.b); });
    bredKids(w).slice(0, 12).forEach(function (c) { add(c.parents[0], c.parents[1]); });
    return out; }
  /* gooby-guestbook (2026-10-21, owner 10:07 PM CT): Gooby reacts to real motel activity and to the player. Display only, nothing on chain.
   * - Lines alternate: a FACT read from the replayed chain (newest egg, eggs today, guests waiting, busy rooms, total stays) then a JOKE (LINES).
   * - Moods: talks (mouth flaps) while his line is new; leans out when you pick guests; excited ear wag on days with eggs; dozes (Zzz) after
   *   40 s with no taps, no picks and no eggs in the last 144 blocks; any tap/pick wakes him.
   * - Taps on the scene: Gooby (hop + '!' + a reply), the can machine (a can drops, Gooby sells it), a room window (who's in there), the door.
   * - His current line is mirrored in plain text under the scene (#motelGooby) so it reads at phone size. */
    var TAPL = ['Gooby pls. I\u2019m working.', 'No tails, no tales.', 'Ring the bell, not Gooby.', 'Gooby pls. Pick two guests.', 'Hat stays on. House rule.', 'Boop accepted. Room fee not.'];
  var CANS = [['GOOBY Cola. Tastes like regret.', '#6ef04a'], ['Diet Pls. Zero calories, zero questions.', '#ff4fd8'], ['Cherry Fizz. Warm, like the pool.', '#e8352a'], ['Last can. Again. Gooby restocks never.', '#4fe0ff']];
  var G = { it: 0, tap: 0, can: 0, canCol: '#6ef04a', cans: 0, said: '', saidAt: 0, f: [], fi: 0, ft: null,
    nm: function (p) { return '#' + p.id + (p.name ? ' ' + p.name : ''); },
    facts: function () { var w = S.w; if (!w) return []; if (G.ft === w) return G.f; var V = window.V2Rules || {}, tip = w.tip || 0, out = [];
      var kids = bredKids(w);
      var today = 0; for (var ti = 0; ti < kids.length; ti++) if (tip && tip - (kids[ti].hatchBlock || 0) <= 144) today++; var live = (w.breedReqs || []).filter(function (r) { return reqLive(r, tip); });
      if (kids[0]) { var k = kids[0], hy = V.isHybrid && V.isHybrid(k.species); out.push('Newest egg: ' + G.nm(k) + ', ' + (V.petSpeciesLabel ? V.petSpeciesLabel(k) : k.species) + (hy ? ' hybrid!' : '.')); }
      out.push(today ? today + (today === 1 ? ' egg' : ' eggs') + ' checked out today.' : 'No eggs today. Slow night, pls.');
      if (live.length) out.push(live.length + (live.length === 1 ? ' guest is' : ' guests are') + ' waiting on a date.');
      var O = others(w); if (O[0]) out.push('Room 101: ' + G.nm(O[0][0]) + ' + ' + G.nm(O[0][1]) + '.');
      out.push(kids.length + ' eggs born here. Gooby kept count.');
      G.today = today; G.ft = w; return (G.f = out); },
    line: function () { if (G.mode(performance.now()).sleep) return 'Zzz\u2026 (tap Gooby)'; var f = G.facts(); return S.line % 2 === 0 && f.length ? f[(S.line / 2) % f.length] : LINES[((S.line - 1) / 2 | 0) % LINES.length]; },
    mode: function (t, rm) { var idle = performance.now() - G.it, picked = !!(S.A || S.B), hop = G.tap && t - G.tap < 500 ? (t - G.tap) / 500 : 0;
      var sleep = !picked && !S.party && !G.today && idle > 40000 && !hop; return { sleep: sleep, talk: !sleep && t - G.saidAt < 1600, excited: !sleep && (!!G.today || !!S.party), lean: picked && !sleep, hop: hop }; },
    say: function (l) { if (l === G.said) return; G.said = l; G.saidAt = performance.now(); var el = document.getElementById('motelGooby');
      if (!el) { var sc = document.getElementById('motelScene'); if (!sc || !sc.parentNode) return; el = document.createElement('p'); el.id = 'motelGooby'; el.className = 'mg-cap'; sc.parentNode.insertBefore(el, sc.nextSibling); }
      var tip = ''; try { tip = localStorage.getItem('xcpets-gooby-tapped') ? '' : '<span class="mg-tip">Tap Gooby or his guest book, a room window or the can machine</span>'; } catch (e) { }
      el.innerHTML = '<b class="mg-who">GOOBY</b><span class="mg-say">' + esc(l) + '</span>' + tip; },
    wake: function (l) { var n = performance.now(); G.it = n; S.bubble = l; S.lt = n; try { localStorage.setItem('xcpets-gooby-tapped', '1'); } catch (e) { } G.said = ''; if (!S.raf && S.c) draw(n); },
    hit: function (lx, ly) { if (lx >= 125 && lx <= 140 && ly >= 88 && ly <= 103) return 'book'; /* guestbook-close: the little ledger on the desk */ if (lx >= 112 && lx <= 139 && ly >= 70 && ly <= 100) return 'gooby'; if (lx >= 70 && lx <= 86 && ly >= 108 && ly <= 141) return 'can';
      var R = [194, 266, 306]; for (var j = 0; j < 3; j++) if (lx >= R[j] - 1 && lx <= R[j] + 13 && ly >= 84 && ly <= 103) return 'room' + j; if (lx >= 206 && lx <= 232 && ly >= 70 && ly <= 121) return 'door'; if (lx >= POOL.x - 3 && lx <= POOL.x + POOL.w + 3 && ly >= POOL.y - 10 && ly <= POOL.y + POOL.h + 3) return 'pool'; return null; },
    click: function (e) { var c = S.c; if (!c) return; var r = c.getBoundingClientRect(), lx = (e.clientX - r.left) / r.width * W, ly = (e.clientY - r.top) / r.height * H, h = G.hit(lx, ly), n = performance.now(); if (!h) return;
      if (h === 'book') { G.tap = n; G.wake('The guest book. Every stay is on Bitcoin.'); openBook(true); }
      else if (h === 'gooby') { openBook(true); var wasAsleep = G.mode(n).sleep; G.tap = n; G.wake(wasAsleep ? 'Huh? Gooby\u2019s up. Gooby\u2019s up.' : (G.taps = (G.taps || 0) + 1) % 2 ? TAPL[(G.taps >> 1) % TAPL.length] : (G.facts()[(G.taps >> 1) % Math.max(1, G.facts().length)] || TAPL[0])); }
      else if (h === 'can') { var cn = CANS[G.cans++ % CANS.length]; G.can = n; G.canCol = cn[1]; G.wake(cn[0]); }
      else if (h === 'pool') { splash(null); var pd = !(S.A && S.B) && window.V2Matchmaker && V2Matchmaker.dip && S.w ? V2Matchmaker.dip(S.w) : null; if (pd) { G.wake(pd); return; } /* POOL DIP: pets resting after a breed can take a dip */ var mm = !(S.A && S.B) && window.V2Matchmaker && S.w ? V2Matchmaker.open(S.w) : null; if (mm) { G.wake(mm); return; } G.wake(poolLine()); var qc = !(S.A && S.B) && (S.lounge || []).length && document.querySelector('.qc-h'); if (qc && qc.scrollIntoView) qc.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); }
      else if (h === 'door') G.wake(S.A && S.B ? 'Room #' + S.A.id + ' + #' + S.B.id + '. Ring the bell below.' : 'Pick two guests below. Gooby has keys.');
      else { var rm0 = S.rooms[+h.slice(4)]; G.wake(!rm0 ? 'Empty room. Clean sheets. Probably.' : 'Room ' + rm0.room + ': #' + rm0.a + ' + #' + rm0.b + (rm0.mode === 'sil' ? '. DND sign up.' : '. Real guests, real burns.')); } },
    move: function (e) { var c = S.c; if (!c) return; var r = c.getBoundingClientRect(); var hh = G.hit((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H); c.style.cursor = hh ? 'pointer' : ''; c.title = hh === 'book' || hh === 'gooby' ? 'Guest book' : ''; } };
  G.it = typeof performance !== 'undefined' ? performance.now() : 0;
  /* GENE POOL + COOLDOWN LOUNGE (living-scenes, Nov 22 2026; display only). The pool finally has a job:
   * 1) pick two guests and the pool fills with rubber ducks, one duck per ~1/8 of the baby's species odds (the same odds() as the desk card);
   *    a hybrid outcome is a golden duck. 2) your own pets that are resting after a breed float on rings, each with the blocks left until they can
   *    check in again (the same breedable()/lastBreed math as "My cooldowns"). Tap the pool = Gooby reads the odds or the lounge. */
  var DUCK = ['#ffd84a', '#7dff6a', '#4fe0ff', '#ff9ad5', '#ff8a3d', '#c9a8ff'], POOL = { x: 239, y: 159, w: 58, h: 24 };
  function duckCol(label, i) { var h = 0; label = String(label || ''); for (var k = 0; k < label.length; k++) h = (h * 31 + label.charCodeAt(k)) >>> 0; return DUCK[(h + i) % DUCK.length]; }
  function ducks(od) { if (!od || !od.sp || !od.sp.length) return []; var out = [], n = 8, left = n;
    od.sp.forEach(function (q, i) { var k = i === od.sp.length - 1 ? left : Math.max(q[1] > 0 ? 1 : 0, Math.round(q[1] / 100 * n)); k = Math.min(k, left); left -= k;
      var gold = /hybrid/i.test(q[0]) || (od.hyb > 0 && i === 0 && od.sp.length === 3); for (var j = 0; j < k; j++) out.push({ c: gold ? '#ffd700' : duckCol(q[0], i), gold: gold, lab: q[0] }); }); return out; }
  function lounge(w, ME, tip) { var R = window.V2Rules, U = window.V2UI; if (!R || !ME || !U || !U.mine || !R.breedable) return [];
    var b = (tip || w.tip || 0) + 1, out = []; try { U.mine(w).forEach(function (p) { if (p.released || p.dead || p.lastBreed == null) return; var why = R.breedable(p, b); if (!why || !/cooldown/.test(why)) return;
      var cool = R.mgBreedCool ? R.mgBreedCool(p) : R.BREED_COOLDOWN, left = Math.max(0, R.span ? cool - R.span(b, p.lastBreed) : p.lastBreed + cool - b); if (left > 0) out.push({ p: p, left: left }); }); } catch (e) { return []; }
    return out.sort(function (a, c) { return a.left - c.left; }); }
  var POOL_DEMO = typeof location !== 'undefined' && /[?&]pooldemo=1\b/.test(location.search); /* previews only: fake odds + the first pets in the world as loungers */
  function pool(x, t, rm) { if (POOL_DEMO && !(S.A && S.B)) demoPool(); var P = POOL, D = (S.A && S.B) || S.demoOd ? ducks(S.od || S.demoOd) : [], L = (S.lounge || []).slice(0, D.length ? 2 : 3), i;
    var lx0 = D.length ? P.x + 34 : P.x + 6, lstep = 18;
    L.forEach(function (o, n) { var cx = lx0 + n * lstep + 6, fy = rm ? 0 : Math.round(Math.sin(t / 520 + n * 1.7)), cy = P.y + 17 + fy;
      px(x, '#ff4fd8', cx - 6, cy - 1, 12, 4); px(x, '#1e90c8', cx - 3, cy, 6, 2); px(x, '#fff', cx - 5, cy - 1, 2, 1);
      if (o.p && V2Render) try { putPet(x, o.p, cx, cy + 1, 12, t); } catch (e) { }
      if (o.p && o.p.dipFor != null && o.p.dipFor === o.p.lastBreed) { var dd = rm ? 0 : Math.floor(t / 260 + n) % 4; px(x, '#4fe0ff', cx - 7, cy - 8 + dd, 1, 2); px(x, '#4fe0ff', cx + 6, cy - 6 + ((dd + 2) % 4), 1, 2); } /* POOL DIP: a dipped pet drips */
      x.font = '4px "Press Start 2P", monospace'; x.textAlign = 'center'; var lab = o.left > 99 ? Math.round(o.left / 6) / 1 + 'h' : String(o.left);
      px(x, '#140f24', cx - 6, cy - 19, 12, 6); x.fillStyle = '#ffd166'; x.fillText(lab, cx, cy - 14); x.textAlign = 'left'; });
    if (!L.length && !D.length) { var fy0 = rm ? 0 : Math.round(Math.sin(t / 500)); px(x, '#ff4fd8', 258, 168 + fy0, 10, 6); px(x, '#1e90c8', 261, 170 + fy0, 4, 2); px(x, '#fff', 259, 168 + fy0, 2, 1); }
    D.forEach(function (d, n) { var col = n % 4, row = n >> 2, dx = P.x + 3 + col * 7 + (row ? 3 : 0) + (rm ? 0 : Math.round(Math.sin(t / 700 + n) * 1.5)), dy = P.y + 6 + row * 9 + (rm ? 0 : Math.round(Math.sin(t / 380 + n * 2)));
      px(x, d.c, dx, dy + 1, 5, 3); px(x, d.c, dx + 3, dy - 1, 3, 3); px(x, '#ff8a00', dx + 6, dy, 2, 1); px(x, '#140f24', dx + 4, dy - 1, 1, 1); px(x, 'rgba(255,255,255,.35)', dx, dy + 4, 5, 1);
      if (d.gold && !rm && Math.floor(t / 220 + n) % 5 === 0) { px(x, '#fff', dx + 2, dy - 3, 1, 1); px(x, '#fff', dx + 1, dy - 2, 3, 1); } });
    if (D.length) { px(x, '#140f24', P.x + 2, P.y - 9, 38, 7); x.font = '4px "Press Start 2P", monospace'; x.fillStyle = '#4fe0ff'; x.fillText('GENE POOL', P.x + 4, P.y - 4); }
    else if (L.length) { px(x, '#140f24', P.x + 2, P.y - 9, 34, 7); x.font = '4px "Press Start 2P", monospace'; x.fillStyle = '#ff9ad5'; x.fillText('LOUNGE', P.x + 9, P.y - 4); } }
  function demoPool() { S.demoOd = { hyb: 0.07, sp: [['Pepe x Doge hybrid', 0.07], ['Pepe', 49.97], ['Doge', 49.97]] };
    if (!S.lounge || !S.lounge.length) { var w = S.w || (window.V2UI && V2UI.world && V2UI.world()); if (w && w.pets) S.lounge = w.pets.filter(function (p) { return p.stage >= 2 && !p.dead; }).slice(0, 2).map(function (p, i) { return { p: p, left: 37 + i * 52 }; }); } }
  function poolLine() { var D = S.A && S.B && S.od, L = S.lounge || [];
    if (D) return 'Gene pool: ' + S.od.sp.map(function (q) { return q[0] + ' ' + (q[1] === 100 ? '100' : q[1].toFixed(1)) + '%'; }).join(', ') + '. Golden duck = hybrid.';
    if (L.length) return L.length + (L.length === 1 ? ' guest is' : ' guests are') + ' resting. Next back: #' + L[0].p.id + ' in ' + L[0].left + ' blocks.' + (window.V2Rules && V2Rules.dipOn && V2Rules.dipOn(((S.w && S.w.tip) || 0) + 1) ? ' A dip halves the wait (tap the pool).' : '');
    return 'The pool. Pick two guests and the gene pool fills up.'; }
  /* POOL DIP SPLASH (Nov 28 2026, display only): tapping the pool makes a ripple; a signed dip (V2QuestClarity.dipGo) sends the pet off the ladder
   * in a cannonball arc, a water column, droplets and rings, then the pet bobs up. Reduced motion: one still splash frame for 1.6 s. */
  var SPL_X = 268, SPL_Y = 171;
  function splash(p) { var s = S.spl = { t0: performance.now(), p: p || null }; if (window.V2Sfx && V2Sfx.splash) try { V2Sfx.splash(!!p); } catch (e) { }
    if (p && S.c && S.c.scrollIntoView) { var r = S.c.getBoundingClientRect(); if (r.bottom < 0 || r.top > (window.innerHeight || 0)) S.c.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); }
    if (!S.x) return; if (reduced()) { draw(performance.now()); setTimeout(function () { if (S.spl === s) { S.spl = null; if (S.x) draw(performance.now()); } }, 1600); } else kick(); }
  function drawSplash(x, t, rm) { var s = S.spl; if (!s) return; var big = !!s.p, land = big ? 520 : 0, dur = big ? 1800 : 900, e = rm ? (big ? 860 : 300) : t - s.t0, cx = SPL_X, cy = SPL_Y, P = POOL;
    if (e > dur) { S.spl = null; return; }
    if (big && e < land) { var f = e / land; try { putPet(x, s.p, Math.round(lerp(294, cx, f)), Math.round(lerp(152, cy, f) - Math.sin(f * Math.PI) * 28), 16, t); } catch (er) { } return; }
    var g = (e - land) / (dur - land), T = (e - land) / 1000, i;
    for (var r = 0; r < (big ? 3 : 2); r++) { var rg = g * 1.3 - r * 0.22; if (rg <= 0 || rg >= 1) continue; var rx = 3 + rg * (big ? 26 : 15), ry = Math.max(1, rx * 0.36), col = rg < 0.55 ? '#e8fbff' : '#7fd4ff';
      for (i = 0; i < 24; i++) { var an = i / 24 * Math.PI * 2, xx = Math.round(cx + Math.cos(an) * rx), yy = Math.round(cy + Math.sin(an) * ry); if (xx > P.x && xx < P.x + P.w - 1 && yy > P.y && yy < P.y + P.h - 1) px(x, col, xx, yy, 1, 1); } }
    if (big && g < 0.42) { var hg = Math.round(Math.sin(g / 0.42 * Math.PI) * 20); px(x, '#bff4ff', cx - 4, cy - hg, 8, hg); px(x, '#ffffff', cx - 1, cy - hg, 2, hg); px(x, '#ffffff', cx - 5, cy - hg - 1, 3, 2); px(x, '#ffffff', cx + 2, cy - hg - 2, 3, 2); }
    var n = big ? 18 : 8; for (i = 0; i < n; i++) { var ang = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.4, v = (big ? 72 : 40) * (0.55 + ((i * 37) % 10) / 22), dx = cx + Math.cos(ang) * v * T, dy = cy + Math.sin(ang) * v * T + 80 * T * T;
      if (dy > cy + 1 || T <= 0) continue; px(x, i % 3 ? '#bff4ff' : '#ffffff', Math.round(dx), Math.round(dy), big && i % 2 ? 2 : 1, 2); }
    if (big && g > 0.42) { var by = cy + 4 + (rm ? 0 : Math.round(Math.sin(t / 180))); try { putPet(x, s.p, cx, by, 14, t); } catch (er) { } px(x, '#1e90c8', cx - 8, cy + 2, 16, 3); px(x, '#7fd4ff', cx - 7, cy + 2, 14, 1);
      var dd = rm ? 0 : Math.floor(t / 200) % 4; px(x, '#4fe0ff', cx - 6, by - 12 + dd, 1, 2); px(x, '#4fe0ff', cx + 5, by - 10 + ((dd + 2) % 4), 1, 2); } }
  function draw(t) { var x = S.x; if (!x) return; SPRN = 0; if (window.V2Sharp) V2Sharp.begin(x, S.k); else x.imageSmoothingEnabled = false; /* scene-sharp: logical units at k x */ var rm = reduced();
    px(x, '#0b0a1f', 0, 0, W, H); for (var i = 0; i < 40; i++) px(x, (i * 7 + Math.floor(t / 600)) % 11 ? '#c9c9ff' : '#555', (i * 53) % W, (i * 29) % 60, 1, 1); px(x, '#f5efc0', 286, 10, 10, 10); px(x, '#0b0a1f', 290, 9, 8, 9); /* stars + moon */
    /* ground: grass, sidewalk path to the office, walkway */ px(x, '#14301f', 0, 140, W, H - 140); for (var g = 0; g < 60; g++) px(x, '#1f4a2c', (g * 37) % W, 146 + (g * 13) % (H - 148), 1, 2);
    px(x, '#8d8a99', OD - 9, 140, 18, H - 140); for (var sy = 146; sy < H; sy += 8) px(x, '#6f6c7d', OD - 9, sy, 18, 1); px(x, '#a9a6b6', 100, 120, 220, 20); px(x, '#7f7c8c', 100, 139, 220, 1);
    /* Gooby's No-Tail Motel sign (3 lines, owner rename 2026-10-19 9:36 PM CT) + VACANCY (flicker kept) */ px(x, '#444', 30, 30, 3, 110); px(x, '#1a1a2a', 4, 2, 120, 35); px(x, '#000', 4, 2, 120, 2); px(x, '#000', 4, 36, 120, 1);
    var fl = rm ? 1 : (Math.floor(t / 90) % 23 !== 0); var tl = rm ? 1 : (Math.floor(t / 130) % 17 > 1);
    neon(x, 'GOOBY\u2019S', 64, 13, '#ffd166', true, 8); neon(x, 'NO-' + (tl ? 'TAIL' : 'T IL'), 64, 24, '#ff4fd8', fl, 8); neon(x, 'MOTEL', 64, 34, '#4fe0ff', true, 8);
    px(x, '#1a1a2a', 34, 40, 62, 12); neon(x, 'VACANCY', 65, 49, '#7dff6a', rm ? true : (Math.floor(t / 400) % 5 !== 0), 6);
    px(x, '#3ddc84', 6, 4, 4, 4); px(x, '#3ddc84', 118, 4, 4, 4); /* tiny laurels */
    /* lamp post */ px(x, '#333', 60, 92, 2, 48); px(x, '#333', 57, 140, 8, 2); px(x, '#555', 56, 88, 10, 4); x.save(); x.globalAlpha = rm ? .16 : .13 + .04 * Math.sin(t / 300); x.fillStyle = '#ffd166'; x.beginPath(); x.moveTo(58, 92); x.lineTo(64, 92); x.lineTo(76, 140); x.lineTo(46, 140); x.fill(); x.restore(); px(x, '#fff2b0', 58, 92, 6, 2);
    /* vending + ice machines */ px(x, '#c8102e', 72, 110, 12, 30); px(x, '#9fe8ff', 74, 113, 8, 12); for (var v = 0; v < 3; v++) px(x, ['#ffd166', '#7dff6a', '#ff4fd8'][v], 75 + v * 2, 116 + v * 3, 2, 2); px(x, '#000', 75, 130, 6, 3);
    if (G.can) { var ce = rm ? 1 : Math.min(1, (t - G.can) / 500), cy = Math.round(lerp(126, 134, ce)); px(x, '#000', 75, cy - 1, 6, 7); px(x, G.canCol, 76, cy, 4, 5); px(x, '#c0c0c0', 76, cy, 4, 1); if (t - G.can > 4000) G.can = 0; } /* gooby-guestbook: tapped can drops into the slot */
    px(x, '#d8e6f0', 86, 118, 13, 22); px(x, '#4fe0ff', 87, 120, 11, 6); x.font = '4px "Press Start 2P", monospace'; x.fillStyle = '#0b2a4a'; x.fillText('ICE', 87, 125); px(x, '#8aa', 88, 130, 9, 1); px(x, '#c8102e', 94, 132, 2, 2); /* ice machine (broke, per Gooby) */
    /* building */ px(x, '#e8a0b4', 104, 58, 216, 62); px(x, '#c47a92', 104, 58, 216, 4); px(x, '#5a3a4a', 100, 54, 220, 5);
    /* string lights */ for (var sx = 102; sx < W; sx += 3) { var sag = 6 * Math.sin(((sx - 102) % 54) / 54 * Math.PI); px(x, '#222', sx, 57 + sag, 3, 1); if ((sx - 102) % 9 === 0) { var on = rm || (Math.floor(t / 500) + sx / 9) % 4 !== 0; px(x, on ? ['#ffd166', '#ff4fd8', '#4fe0ff', '#7dff6a'][(sx / 9 | 0) % 4] : '#333', sx, 58 + sag, 2, 2); } }
    /* office: Roman columns, Gooby at the desk window, office door */ px(x, '#f2d7a0', 108, 66, 60, 54); [108, 163].forEach(function (cx) { px(x, '#f5efe0', cx, 64, 5, 56); px(x, '#d8cdb0', cx + 2, 66, 1, 52); });
    px(x, '#1a2b4a', 113, 78, 25, 20); var gm = G.mode(t, rm), hop = gm.hop ? -Math.round(3 * Math.sin(Math.PI * gm.hop)) : 0; x.save(); x.beginPath(); x.rect(113, 72, 25, 26); x.clip(); dog(x, 115, 80 + hop + (gm.lean ? -1 : 0), t, gm); x.restore(); px(x, '#7a4f2a', 112, 98, 26, 4);
    /* guestbook-close: 8-bit guest book on the desk ledge (tap = open the book below); 1px bob + sparkle hint, still under reduced motion */ var bb = rm ? 0 : (Math.floor(t / 700) % 4 === 0 ? -1 : 0); px(x, '#000', 127, 93 + bb, 12, 6); px(x, '#c8102e', 128, 94 + bb, 10, 4); px(x, '#f5efe0', 128, 97 + bb, 10, 1); px(x, '#ffd166', 132, 94 + bb, 1, 4); px(x, '#ffd166', 134, 95 + bb, 3, 1); if (!rm && Math.floor(t / 350) % 6 === 0) { px(x, '#fff2b0', 139, 90, 1, 3); px(x, '#fff2b0', 138, 91, 3, 1); }
    if (gm.sleep) { x.fillStyle = '#c9c9ff'; x.font = '4px "Press Start 2P", monospace'; var zq = rm ? 0 : Math.floor(t / 600) % 3; for (var zi = 0; zi <= zq; zi++) x.fillText('z', 133 + zi * 3, 80 - zi * 4); }
    if (gm.hop && !rm) { px(x, '#ffd166', 113, 72, 2, 4); px(x, '#ffd166', 113, 77, 2, 1); } /* '!' when tapped */
    door(x, OD - 11, '#3a2414'); px(x, '#ffd166', OD - 8, 84, 16, 10); px(x, '#1a1a2a', 112, 104, 26, 12); px(x, '#000', 112, 115, 26, 1); neon(x, 'OFFICE', 125, 112, '#ffb347', rm ? true : (Math.floor((t + 1700) / 350) % 7 !== 0), 4); /* neon OFFICE under Gooby's desk (flicker offset from VACANCY) */
    /* other rooms (every door = the red door's size, bottom on the walkway): real recent pairs; 101 lit, 103 dark, 104 silhouettes */
    var O = S.w ? others(S.w) : [];
    [[170, '101', 'lit', 0], [242, '103', 'dark', 2], [282, '104', 'sil', 1]].forEach(function (r, j) { var rx = r[0], pr = O[r[3]], wx = rx + 24;
      door(x, rx, '#2e8a8a'); x.font = '4px "Press Start 2P", monospace'; x.fillStyle = '#fff'; x.fillText(r[1], rx + 5, 77);
      px(x, '#1a1010', wx - 1, 85, 14, 17); px(x, r[2] === 'dark' ? '#14122a' : r[2] === 'sil' ? '#b8507e' : '#ffb3d9', wx, 86, 12, 15);
      if (pr && r[2] !== 'dark') { var bob = rm ? 0 : Math.round(Math.sin(t / 400 + j)); putPet(x, pr[0], wx + 3, 101 + (r[2] === 'lit' ? bob : 0), 8, t, r[2] === 'lit' ? null : '#3a1030'); putPet(x, pr[1], wx + 9, 101 - (r[2] === 'lit' ? bob : 0), 8, t, r[2] === 'lit' ? null : '#3a1030'); }
      if (r[2] === 'dark') { x.fillStyle = '#c9c9ff'; x.font = '4px "Press Start 2P", monospace'; var zz = rm ? 0 : Math.floor(t / 500) % 3; x.fillText('z', wx + 4, 95 - zz); }
      px(x, '#7a3a3a', wx, 86, 2, 15); px(x, '#7a3a3a', wx + 10, 86, 2, 15); /* curtains */
      S.rooms[j] = pr ? { room: r[1], a: pr[0].id, b: pr[1].id, mode: r[2] } : null; });
    /* THE room door: plate with both IDs, odds sign, open animation */
    var dx0 = 208, dy0 = 80, dw = 22, dh = 40; px(x, '#1a1010', dx0 - 1, dy0 - 1, dw + 2, dh + 1);
    var k = S.state === 'open' ? (rm ? 1 : Math.min(1, (t - S.open) / 1200)) : 0; px(x, '#3a1020', dx0, dy0, dw, dh); if (k > 0) { px(x, '#ffd1e8', dx0 + 2, dy0 + 2, dw - 4, dh - 2); }
    px(x, '#c8102e', dx0 + Math.round(k * (dw - 4)), dy0, dw - Math.round(k * (dw - 4)), dh); px(x, '#ffd166', dx0 + Math.round(k * (dw - 4)) + 2, dy0 + 20, 2, 2);
    x.font = '4px "Press Start 2P", monospace'; px(x, '#ffd166', dx0 - 6, dy0 - 10, dw + 12, 8); x.fillStyle = '#140f24'; x.textAlign = 'center';
    x.fillText((S.A ? '#' + S.A.id : '#?') + ' + ' + (S.B ? '#' + S.B.id : '#?'), dx0 + dw / 2, dy0 - 4); x.textAlign = 'left';
    var lit = S.state === 'half' || S.state === 'invite' || S.state === 'both' || S.state === 'open'; px(x, lit ? '#ffd166' : '#333', dx0 + dw + 3, dy0 + 4, 3, 3); px(x, S.state === 'open' ? '#ffd166' : '#333', dx0 + dw + 3, dy0 + 10, 3, 3); /* check-in lights */
    if (S.state === 'open') { for (var hz = 0; hz < 4; hz++) { var yy = dy0 - 6 - ((rm ? 10 : (t - S.open) / 30) + hz * 9) % 30; px(x, '#ff4fd8', dx0 + 4 + hz * 5, yy, 2, 2); px(x, '#ff4fd8', dx0 + 6 + hz * 5, yy, 2, 2); px(x, '#ff4fd8', dx0 + 5 + hz * 5, yy + 1, 2, 2); }
      if (k >= 1 || rm) { px(x, '#f5efe0', dx0 + 7, WY - 9, 8, 9); px(x, '#f5efe0', dx0 + 8, WY - 10, 6, 1); px(x, '#e8c38a', dx0 + 9, WY - 6, 2, 2); } } /* the egg at the door */
    /* front: bushes, flower beds, pool, palm */ bush(x, 104, 146, 14); flowers(x, 120, 146, 18); flowers(x, 162, 146, 40); bush(x, 204, 146, 12); flowers(x, 218, 146, 30); bush(x, 300, 146, 16); bush(x, 2, 150, 18); flowers(x, 40, 150, 22);
    px(x, '#d8d4c8', 236, 156, 64, 30); px(x, '#1e90c8', 239, 159, 58, 24); for (var wv = 0; wv < 5; wv++) px(x, '#7fd4ff', 243 + ((wv * 13 + (rm ? 0 : Math.floor(t / 200))) % 50), 163 + (wv * 5) % 18, 4, 1);
    pool(x, t, rm); /* gene-pool (Nov 22 2026): odds ducks + the cooldown lounge, or the lone floatie */
    px(x, '#c0c0c0', 292, 152, 1, 6); px(x, '#c0c0c0', 296, 152, 1, 6); px(x, '#c0c0c0', 292, 152, 5, 1); /* pool ladder */ drawSplash(x, t, rm); palm(x, 306, 160, t); palm(x, 12, 168, t + 900); bush(x, 170, 168, 14); flowers(x, 180, 186, 26); flowers(x, 100, 186, 30);
    /* guests: A then B (the date) walk in */ var talk = null, gline = null;
    ['A', 'B'].forEach(function (who) { var p = S[who]; if (!p || !S.walk[who] || S.walk[who].id !== p.id) return; var q = pose(who, t); if (!q || q.hide) return;
      if (q.a !== 0) putPet(x, p, q.x, q.y - (q.bob ? 1 : 0), 18, t, null, q.a == null ? null : Math.max(0, q.a));
      if (q.key && !(S.state === 'open')) keyPx(x, q.x + 6, q.y - 8); if (q.keyFly != null) { var kf = q.keyFly; keyPx(x, Math.round(lerp(128, q.x + 6, kf)), Math.round(lerp(94, q.y - 8, kf) - Math.sin(kf * Math.PI) * 14)); }
      if (q.talk) talk = [q.talk, q.x - 10, q.y - 34]; if (q.gooby) gline = q.gooby; });
    var top = []; if (talk) top.push(bubble(x, talk[0], talk[1], talk[2])); var gl = gline || S.bubble || G.line(); G.say(gl); top.push(bubble(x, gl, 104, 46, 156, 124));
    if (window.V2Sharp && V2Sharp.top) V2Sharp.top(S.c, W, top); /* scene-top: Gooby's and the guests' words stay above the Doom Week decoration layer */
    if (S.party && !rm) party(x, t);
    if (window.V2MotelReqs) V2MotelReqs.drawNote(x, t); /* tonight bundle: Gooby holds up a '1 waiting' note when breed requests wait at the desk */
    if (!rm && placeOn()) S.raf = requestAnimationFrame(frame); else { S.raf = 0; if (SPRN > 1 && placeOn()) setTimeout(function () { if (!S.raf && S.x) draw(performance.now()); }, 30); } /* still motion: keep drawing until every sprite is built */ }
  /* speed2-1101: the scene redraws at most ~20 fps, and not at all while it is off screen or the tab is hidden (it used to redraw every frame, ~15% of a core).
   * places-perf: once it is off screen or the tab is hidden the loop STOPS (Spam City already cancels its scene). The old loop kept scheduling frames forever. */
  var FRAME_MS = 50, motelVis = true, motelObs = null;
  function placeOn() { var p = document.getElementById('breedPanel'); return !!(p && !p.hidden && !p.classList.contains('split-off')); }
  function halt() { if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } }
  /* reduced motion: the scene is still and every draw is made directly (early, render), so kick starts no frame (it used to cost a frame and a
   * second identical draw each time the scene was shown). Turning reduced motion off starts the loop. */
  function kick() { if (!S.raf && !reduced() && motelVis && !document.hidden && placeOn()) S.raf = requestAnimationFrame(frame); }
  try { if (RM.addEventListener) RM.addEventListener('change', function () { kick(); }); } catch (e) { }
  function watchVis(c) { if (motelObs || typeof IntersectionObserver === 'undefined') return; try { motelObs = new IntersectionObserver(function (es) { es.forEach(function (e) { motelVis = e.isIntersecting; }); if (motelVis) kick(); else halt(); }); motelObs.observe(c); } catch (e) { motelObs = null; } }
  function frame(n) { if (S.c && S.c !== (motelObs && motelObs._c)) { if (motelObs) { try { motelObs.disconnect(); } catch (e) { } motelObs = null; } watchVis(S.c); if (motelObs) motelObs._c = S.c; }
    if (document.hidden || !motelVis || !placeOn()) { S.raf = 0; return; }
    if (n - (S.drawn || 0) < FRAME_MS) { S.raf = requestAnimationFrame(frame); return; } S.drawn = n;
    if (n - S.lt > 4200) { S.lt = n; S.line++; S.bubble = null; } draw(n); }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (document.hidden) halt(); else kick(); });
  /* One breedPicker for this world + owner + parent A. Rare Room and every other place used to run it on each refresh even when Gooby was hidden. */
  var PK = { w: null, k: '', v: null };
  /* motel audit (Dec 3 2026): the breed price with every decimal. V2Rules.uiBreedFeeStr keeps 3 (5.23125 -> 5.231) and the halving script wrote 5.23125 on the same button, so the label flipped; both rounded amounts were underpaid at block 978,109. */
  function feeStr() { var V = window.V2Rules; return V && V.uiBreedFee ? Number(V.uiBreedFee()).toLocaleString('en-US', { maximumFractionDigits: 8 }) : '690'; }
  function reqLive(r, tip) { return window.V2UI && V2UI.reqLive ? V2UI.reqLive(r, tip) : !!r && !r.used && !(tip && tip - r.block > ((window.V2Rules && V2Rules.BREED_WINDOW) || 144)); } /* motel audit (Dec 3 2026): the rules' own request window (landing block, game clock), one function in v2.js */
  function picker(w, owner, tip, selA, pend) { var V = window.V2Rules; if (!V || !V.breedPicker || !w) return { mine: [], partners: [] };
    var pk = ''; if (pend) { var ks = Object.keys(pend); if (ks.length) pk = ks.sort().join(','); }
    var k = (tip || 0) + '|' + (owner || '') + '|' + (selA == null ? '' : selA) + '|' + pk + '|' + (window.V2Lookup ? V2Lookup.rev() : 0) + '|' + (w.pets ? w.pets.length : 0); /* one-search (Nov 24 2026): a looked-up pet is pushed into this same world object, so the cache must notice it (it used to keep the old partner list, and the pet never showed) */
    if (PK.w === w && PK.k === k && PK.v) return PK.v;
    /* pair-pick-fast (Dec 7 2026): picking a pair changed parent A, and breedPicker walked every living pet again (~0.4 s at phone speed on a
     * 100,000-pet wallet). The part that doesn't depend on parent A (each pet's breedable reason) is kept per world / tip / owner; a new parent A
     * only adds the rules' own pair checks on top, in the same order as V2Rules.breedPicker (already parent A, kinWhy, resPairWhy). */
    var bk = k.replace(/^([^|]*\|[^|]*\|)[^|]*/, '$1'), base = PB.w === w && PB.k === bk && PB.v ? PB.v : null;
    if (!base) { base = V.breedPicker(w, owner, tip, null, pend); PB = { w: w, k: bk, v: base }; }
    if (selA == null || !V.kinWhy || !V.resPairWhy || !V.breedV2On) { PK = { w: w, k: k, v: selA == null ? base : V.breedPicker(w, owner, tip, selA, pend) }; return PK.v; }
    var PA = w.byId[selA], sa = String(selA), t1 = (tip || 0) + 1, kinOn = !!(PA && V.breedV2On(t1));
    PK = { w: w, k: k, v: { mine: base.mine, partners: base.partners.map(function (x) { var p = x.p, r = x.why; if (!r && String(p.id) === sa) r = 'already parent A'; if (!r && kinOn) r = V.kinWhy(PA, p); if (!r && PA) r = V.resPairWhy(PA, p, t1); return { p: p, why: r || null }; }) } }; return PK.v; }
  var PB = { w: null, k: '', v: null };
  /* One newest-first list of bred pets per world. The guest book, Gooby's facts and the other-room windows used to each sort every egg. */
  var bredMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null, bredFallback = null;
  function bredKids(w) { if (!w) return []; var hit = bredMap ? bredMap.get(w) : (bredFallback && bredFallback.w === w ? bredFallback.v : null); if (hit) return hit;
    var all = []; (w.pets || []).forEach(function (p) { if (p.parents && p.parents.length === 2) all.push(p); });
    all.sort(function (a, b) { return (b.hatchBlock || 0) - (a.hatchBlock || 0) || b.id - a.id; });
    if (bredMap) bredMap.set(w, all); else bredFallback = { w: w, v: all }; return all; }
  var kidMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function kidOf(w, pair) { if (!w || !pair) return null; var ix = kidMap && kidMap.get(w); if (!ix) { ix = {}; (w.pets || []).forEach(function (p) { if (!p.parents || p.parents.length !== 2) return; var k = p.parents.map(String).sort().join(':'), c = ix[k]; if (!c || (p.hatchBlock || 0) > (c.hatchBlock || 0) || ((p.hatchBlock || 0) === (c.hatchBlock || 0) && p.id > c.id)) ix[k] = p; }); if (kidMap) kidMap.set(w, ix); } return ix[pair] || null; }
  function state(w, a, b, ME) { var A = a ? w.byId[a] : null, B = b ? w.byId[b] : null, kid = null, st = 'empty';
    if (A && B) { var pair = [String(A.id), String(B.id)].sort().join(':');
      kid = kidOf(w, pair);
      var tip = w.tip, live = function (r) { return reqLive(r, tip); }, req = (w.breedReqs || []).some(function (r) { return live(r) && r.a === A.id && r.b === B.id; }), inc = (w.breedReqs || []).some(function (r) { return live(r) && r.a === B.id && r.b === A.id; });
      st = kid && S.fresh === pair ? 'open' : req ? 'half' : inc ? 'invite' : 'both'; }
    else if (A || B) st = 'one';
    return { A: A, B: B, kid: kid, st: st }; }
  /* breed-picker-fix: one chip per pet = #ID name, owner badge (My Pets / Other Pets bc1q…j6n), species, rarity pill (site .pill.tier colors), ⭐ Pet Score */
  function shortA(a) { a = String(a || ''); return a.length > 12 ? a.slice(0, 4) + '\u2026' + a.slice(-3) : a; }
  function ownerBadge(p, ME) { return p.owner && p.owner === ME ? '<em class="bk-own me">My Pets</em>' : '<em class="bk-own" title="' + esc(p.owner || '') + '">Other Pets<br>' + esc(shortA(p.owner)) + '</em>'; }
  function breedChip(w, ME) { var V = window.V2Rules, TL = V.TIER_LABELS || ['Common', 'Uncommon', 'Rare', 'Legendary'], TID = ['common', 'uncommon', 'rare', 'legendary'];
    return function (r, sort) { var p = r.pets[0], sc = window.PetScore && (PetScore.peek || PetScore.of)(w, p), /* peek: big worlds score in the background and repaint (Nov 25 2026) */ sp = V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species;
      return '<b>#' + p.id + '</b><span class="bk-nm">' + esc(p.name || '') + '</span>' + ownerBadge(p, ME) + '<span class="bk-sp">' + esc(sp) + '</span>' +
        '<span class="bk-row"><span class="pill tier tier-' + (p.resurrected ? 'god' : TID[p.tier] || 'common') + '">' + esc((p.resurrected ? 'God' : TL[p.tier]) || '') + '</span>' + (sort === 'power' ? '<span class="bk-sc"' + ptA(p) + '>⚡ ' + (window.UXB && UXB.power ? UXB.power(p) : window.V2Picker ? V2Picker.pow(p) : '–') : '<span class="bk-sc" title="Pet Score (display only)">⭐ ' + (sc ? sc.score : '–')) + '</span></span>' + /* fix-display-mismatch: number follows the sort */
        (V.breedsLeft ? (function () { var cd = window.V2Render && V2Render.breedCool ? V2Render.breedCool(p, w.tip) : null, t = 'Lifetime breeds used' + (cd ? ' · cooldown ' + cd.left.toLocaleString('en-US') + ' blocks left (' + cd.text + ')' : ''); /* Evan Dec 4 2026: the cooldown on hover */ return '<span class="bk-br" title="' + esc(t) + '">💞 ' + V.breedsLeft(p, w.tip).used + '/' + V.BREED_CAP_V2 + (cd ? ' ⏳' : '') + '</span>'; })() : '') + ''; }; }
  if (typeof document !== 'undefined' && !document.getElementById('bkCss')) { var bs = document.createElement('style'); bs.id = 'bkCss';
    bs.textContent = '.bk-br{font-size:12px;color:#ff9ad5;white-space:nowrap}.pk-breed .pk-keys{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.pk-breed .pk-key{padding:6px 4px;gap:3px}.pk-breed .pk-key .bk-nm{font-size:14px}' +
      '.bk-sp{font-size:13px;color:#fff;font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bk-row{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;align-items:center}.bk-row .pill.tier{font-size:11px;white-space:nowrap}' +
      '.bk-sc{font-size:12px;color:#ffd166;white-space:nowrap}.bk-own{font-style:normal;font-weight:700;font-size:11px;letter-spacing:.5px;line-height:1.25;padding:2px 4px;border:1px solid #000;background:#4b3f7a;color:#fff;max-width:100%;text-align:center;white-space:nowrap}.bk-own.me{background:#4fd18b;color:#0d1a12}' +
      '.pk-keys .bk-none{grid-column:1/-1}.bk-none.bk-res{color:#ffe58a;border-color:#c9b24a}.bk-none{margin:6px 0;padding:8px;border:2px solid #4b3f7a;background:#120e22;color:#9fe8ff;font-size:14px}.pk-key.sel .bk-sp,.pk-key.sel .bk-sc{color:#140f24}' +
      '@media (max-width:520px){.pk-breed .pk-keys{grid-template-columns:repeat(2,minmax(0,1fr))}.pk-breed .pk-key .bk-nm{font-size:15px}.bk-sp{font-size:14px}.bk-row .pill.tier{font-size:12px}.bk-sc{font-size:13px}}';
    (document.head || document.documentElement).appendChild(bs); }
  function render(w) { var U = window.V2UI, V = window.V2Rules, box = document.getElementById('motelScene'); if (!box || !U || !w) return; if (!placeOn()) { halt(); return; } if (window.V2MotelReqs) V2MotelReqs.render(w); var ME = U.ME, tip = (U.S && U.S().tip) || w.tip;
    var a = document.getElementById('bA').value, b = document.getElementById('bB').value; if ((!a || !b) && S.fresh) { var fp = S.fresh.split(':'); a = fp[0]; b = fp[1]; } /* the pair just checked in may now be on breed cooldown; keep showing their door */ var s = state(w, a, b, ME); S.w = w; S.A = s.A; S.B = s.B; S.kid = s.kid; var now = performance.now(); ['A', 'B'].forEach(function (k) { var p = s[k]; if (!p) { delete S.walk[k]; return; } if (!S.walk[k] || S.walk[k].id !== p.id) S.walk[k] = { id: p.id, t0: k === 'B' && S.walk.A && S.walk.A.id === (s.A && s.A.id) ? Math.max(now, S.walk.A.t0 + 6200) : now }; }); if (s.st !== S.state) { S.state = s.st; if (s.st === 'open') { S.open = performance.now(); if (S.c && window.V2Sfx) V2Sfx.creak(); } }
    var c = box.querySelector('canvas'); if (!c) { box.innerHTML = '<canvas width="' + W + '" height="' + H + '" role="img" aria-label="Gooby\u2019s No-Tail Motel at night: Gooby at the desk, your guests walk in, other rooms busy"></canvas>'; c = box.querySelector('canvas'); }
    S.c = c; S.x = c.getContext('2d'); if (!c.dataset.gb) { c.dataset.gb = '1'; c.addEventListener('click', G.click); c.addEventListener('mousemove', G.move); } if (window.V2Sharp) { S.k = V2Sharp.fit(c, W, H); if (!S.rs) { S.rs = 1; V2Sharp.watch(function () { if (!S.c) return; var k0 = S.k; S.k = V2Sharp.fit(S.c, W, H); if (S.k !== k0 && !S.raf) draw(performance.now()); }); } } cancelAnimationFrame(S.raf); draw(performance.now());
    book(w); var desk = document.getElementById('motelDesk'); if (!desk) return; var ezOn = document.getElementById('breedPanel') && document.getElementById('breedPanel').classList.contains('ez-on');
    var L = ezOn ? { mine: [], partners: [] } : picker(w, ME, tip, a, window.V2UI && V2UI.pendingBreedIds ? V2UI.pendingBreedIds() : null), okA = ezOn ? [] : L.mine.filter(function (x) { return !x.why && x.p.stage >= 3; }), okB = ezOn ? [] : L.partners.filter(function (x) { return !x.why && x.p.stage >= 3; });
    /* breed-picker-fix (2026-10-19 10:20 PM CT): the picker lists only pets that can breed now (owner 10:23 PM CT: not-eligible pets stay out);
     * each chip now shows species, rarity, Pet Score and an owner badge. If none can, one short line with the main reason replaces the empty box. */
    var mainWhy = function () { var c = {}; L.mine.forEach(function (x) { var r = x.why || (x.p.stage >= 3 ? '' : 'needs Adult+'); if (!r) return; r = /cooldown/.test(r) ? 'on breeding cooldown' : /Adult|young|stage/i.test(r) ? 'too young (Adult+)' : r; c[r] = (c[r] || 0) + 1; });
      var k = Object.keys(c).sort(function (p, q) { return c[q] - c[p]; })[0]; return k ? ' · mostly ' + k : (L.mine.length ? '' : ' · no live pets at this address'); };
    var step = !a ? 'A' : !b ? 'B' : null, od = s.A && s.B ? odds(V, s.A, s.B) : null, T = ['Common', 'Uncommon', 'Rare', 'Legendary']; S.od = od; S.lounge = window.V2Own && V2Own.memo && ME ? V2Own.memo(w, ME, 'lounge|' + tip, function () { return lounge(w, ME, tip); }) : lounge(w, ME, tip); /* pair-pick-fast (Dec 7 2026): once per stamp + block, not every repaint */ /* gene-pool */
    var side0 = S.pickSide || step, resX = function (p) { return !!(s.A && V.resPairWhy && V.resPairWhy(s.A, p, (tip || 0) + 1)); }, resHid = !ezOn && V.RES_BREED_WHY && s.A ? L.partners.filter(function (x) { return (!x.why || x.why === V.RES_BREED_WHY) && x.p.stage >= 3 && resX(x.p); }).length : 0; /* resurrected-breed-only: one line with the reason when the rule hides mates */
    var flip = s.A && s.B && s.st !== 'open' && U.breedFlip ? U.breedFlip(w, s.A.id, s.B.id) : null; /* two-owner flip: warn before Check in when this burn would accept their request */
    var hint = flip ? U.breedFlipText(flip) : !ME ? 'Connect your wallet to check in' : step === 'A' ? '1 · Pick your guest' : step === 'B' ? '2 · Pick the date (yours or anyone\u2019s)' : s.st === 'half' ? 'Checked in · waiting for #' + s.B.id + '\u2019s owner' : s.st === 'invite' ? '💌 #' + s.B.id + ' already checked in · ring to join' : s.st === 'open' ? '🥚 Door\u2019s open: egg #' + (s.kid && s.kid.id) : '3 · Ring the bell';
    desk.innerHTML = (flip ? U.breedFlipNote(flip) : '') + '<div class="mt-hint">' + esc(hint) + '</div>' +
      '<div class="mt-guests"><button type="button" class="mt-g' + (step === 'A' || S.pickSide === 'A' ? ' on' : '') + '" data-side="A">' + (s.A ? 'Room #' + s.A.id + ' · ' + esc(s.A.name) : 'Guest 1 ?') + '</button><span>+</span><button type="button" class="mt-g' + (step === 'B' || S.pickSide === 'B' ? ' on' : '') + '" data-side="B">' + (s.B ? 'Room #' + s.B.id + ' · ' + esc(s.B.name) : 'Guest 2 ?') + '</button></div>' +
      (od ? '<div class="mt-odds" aria-label="Odds"><b>ODDS</b> ' + od.sp.map(function (q) { return esc(q[0]) + ' ' + q[1].toFixed(q[1] === 100 ? 0 : 1) + '%'; }).join(' · ') + '<br>' + (od.tier.up ? '⬆ ' + T[Math.min(3, od.hiT + 1)] + ' ' + od.tier.up.toFixed(1) + '% · ' : '') + T[od.hiT] + ' ' + od.tier.hi.toFixed(1) + '%' + (od.tier.lo ? ' · ' + T[od.loT] + ' ' + od.tier.lo.toFixed(1) + '%' : '') + '</div>' : '') +
      (ME && window.UXB && UXB.browsePets && s.st !== 'open' ? '<div class="mt-browse" style="text-align:center;margin:6px 0"><button type="button" class="q" id="mtBrowse" title="Browse all your pets (or partners) with search, sort, filters and thumbnails">📋 Browse pets</button></div>' : '') +
      (side0 === 'B' && resHid ? '<p class="bk-none bk-res" role="note">😇 ' + (s.A && s.A.resurrected ? '#' + s.A.id + ' is a God (resurrected). ' : '') + 'Resurrected pets only breed with other resurrected pets: ' + resHid + ' ' + (s.A && s.A.resurrected ? 'non-resurrected pet' + (resHid === 1 ? '' : 's') : resHid === 1 ? 'God' : (V.GOD_PLURAL || 'Gods')) + ' hidden.</p>' : '') +
      '<div id="motelPick"></div>';
    var side = S.pickSide || step; desk.querySelectorAll('[data-side]').forEach(function (bt) { bt.onclick = function () { S.pickSide = bt.dataset.side; S.fresh = null; render(U.world()); }; });
    /* P13 (2026-10-21): 'Browse pets' opens the fight picker's pet browser (UXB.browsePets) for the current guest slot: every pet in the breed list
     * (mine for Guest 1, partners for Guest 2), not-eligible ones disabled with the reason (breedPicker why / needs Adult+). Picking sets bA/bB the
     * same way the chips do; the walk-in animation and the room chips are untouched. */
    var mb = document.getElementById('mtBrowse'); if (mb) mb.onclick = function () { var sd = S.pickSide || step || 'A', src = sd === 'A' ? L.mine : L.partners.filter(function (x) { return !resX(x.p); }), why = {}; /* gods-breed-gods-1102: Browse pets leaves out mixed God and non-God mates (rule since block 973,982) */
      src.forEach(function (x) { why[x.p.id] = x.why || (x.p.stage >= 3 ? '' : 'needs Adult+'); });
      UXB.browsePets('br' + sd, { title: sd === 'A' ? 'Pick Guest 1 (your pet)' : 'Pick Guest 2 (the date)', okLabel: '✅ Can breed now', pets: src.map(function (x) { return x.p; }), why: function (p) { return why[p.id] || null; },
        onPick: function (id) { var k = String(id); S.fresh = null; document.getElementById(sd === 'A' ? 'bA' : 'bB').value = k; if (sd === 'A' && document.getElementById('bB').value === k) document.getElementById('bB').value = '';
          S.pickSide = sd === 'A' && !document.getElementById('bB').value ? 'B' : null; S.bubble = 'Room #' + k + '? Gooby pls.'; S.lt = G.it = performance.now(); U.render(); } }); };
    var bell = document.getElementById('bGo'); if (bell) { var acc = s.st === 'invite'; bell.setAttribute('data-breed-accept', acc ? '1' : '0'); bell.textContent = (acc ? 'Accept check-in · ' : 'Check in · ') + feeStr(); bell.disabled = !(s.A && s.B) || s.st === 'open'; }
    /* easy flow is the visible picker (48 cards). The desk picker used to build a record for every breedable pet.
     * v2.js renders once before v2-easy-flows.js adds .ez-on, so the mount waits one turn and then skips if the easy flow claimed the desk. */
    if (document.getElementById('breedPanel') && document.getElementById('breedPanel').classList.contains('ez-on')) return;
    if (S.deskWait) return; S.deskWait = 1; setTimeout(function () { S.deskWait = 0; var bp = document.getElementById('breedPanel'); if (!bp || bp.classList.contains('ez-on') || !document.getElementById('motelPick')) return;
    if (side && window.V2Picker) { var list = side === 'A' ? okA : okB; if (!list.length) { document.getElementById('motelPick').innerHTML = '<p class="bk-none">No pets can breed right now' + esc(side === 'A' ? mainWhy() : '') + '</p>'; return; }
      /* breed-empty-fix (2026-10-19 ~11 PM CT): the empty line used to fire only when the UNFILTERED list was empty; a picker filter (My Pets chip in the
     * partner picker, search, species, rarity) that left nothing fell through to the generic 'No matches' box. Now the filtered-empty case shows the same line. */
      V2Picker.mount(document.getElementById('motelPick'), { cls: 'pk-breed', noWho: side === 'A', labels: { mine: 'My Pets', others: 'Other Pets', mineFirst: 'My Pets first' },
        empty: function (st) { var why = st.who === 'mine' && !list.some(function (x) { return x.p.owner === ME; }) ? 'None of my pets can breed right now' + esc(mainWhy()) : st.who === 'others' && !list.some(function (x) { return x.p.owner !== ME; }) ? 'No other pets can breed right now' : 'No breedable pets match these filters';
          return '<p class="bk-none">' + why + '</p>'; }, sorts: ['score', 'rarity', 'power', 'newest'], dir: true, w: w, me: ME, selected: side === 'A' ? a : b, per: 8, records: function () { return list.map(function (x) { return { key: String(x.p.id), pets: [x.p], newest: x.p.hatchBlock, html: breedChip(w, ME) }; }); },
        onPick: function (r) { S.fresh = null; document.getElementById(side === 'A' ? 'bA' : 'bB').value = r.key; if (side === 'A') document.getElementById('bB').value = document.getElementById('bB').value === r.key ? '' : document.getElementById('bB').value;
          S.pickSide = side === 'A' && !document.getElementById('bB').value ? 'B' : null; S.bubble = 'Room #' + r.key + '? Gooby pls.'; S.lt = G.it = performance.now(); U.render(); } }); } }, 0); }
  /* after a check-in burn the existing code clears bA/bB and plays playBreed; we keep the pair so the door can open in place when the egg lands */
  /* GUESTBOOK (owner 7:58 PM CT): past breeding results from the replayed world, one short PG-13 note per egg, newest first, paged on the desk. */
  var NOTES = ['Left the DND sign up all night.', 'Room service: one egg.', 'Gooby heard nothing. Gooby pls.', 'Five stars. Would nest again.', 'Ice bucket never got used.', 'Checked out early. Glowing.',
    'Towels: missing. Egg: present.', 'Asked for late checkout. Got an egg.', 'The walls are thin. Congrats.', 'Paid cash. Left a hatchling.', 'Mint on the pillow, egg on the bed.', 'Swore it was "just a nap".'];
  /* GUESTBOOK v3 (Nov 22 2026, owner: 'can Gooby's book be better too'): display only, every row is still a real breed from the replayed chain.
   * - Looks like a real book: red cover, ruled cream paper, a two-page spread on wide screens (one page on phones), Gooby doodled in the corner.
   * - Chapter bookmarks: All stays / Big moments (God eggs, the first pet ever of a species, lucky rarity-up rolls) / Hybrids / My stays / Regulars (who checks in most: pets, wallets, busiest night).
   * - Each stay: both parents -> the egg drawn big, with a rubber stamp (LEGENDARY, GOD, HYBRID), names, rough age (block number on hover) and
   *   Gooby's note, which now fits the stay (legendary, hybrid, two wallets, my pet) and is labelled as his joke.
   * - NEW sticky note on stays that arrived since this device last opened the book; the closed cover shows how many.
   * - Rare/God pets paint a 64 px scene that used to double their size in the list; frames are fixed-size now. Page turn, close/open fold, swipe,
   *   Esc and tap-outside close are unchanged (they work on the .gb element). */
  var BK = { page: 0, ch: 'all', seen0: null };
  try { var ch0 = localStorage.getItem('xcpets-gb-ch'); if (/^(all|wow|hyb|first|mine|egg|reg)$/.test(ch0 || '')) BK.ch = ch0; } catch (e) { }
  function ago(tip, b) { if (!tip || !b) return ''; var m = Math.max(0, tip - b) * 10; return m < 60 ? 'just now' : m < 1440 ? '~' + Math.round(m / 60) + ' h ago' : '~' + Math.round(m / 1440) + ' d ago'; }
  function gbSpr(p, big) { return p ? '<span class="gb-fr' + (big ? ' gb-big' : '') + '"><canvas width="32" height="32" data-gbp="' + p.id + '" title="#' + p.id + ' ' + esc(p.name || '') + '"></canvas></span>' : '<span class="gb-fr gb-q' + (big ? ' gb-big' : '') + '">?</span>'; }
  function gbName(w, id) { var p = w.byId[id]; return '<a href="pet.html?id=' + id + '">#' + id + '</a>' + (p && p.name ? ' ' + esc(p.name) : ''); }
  var NOTE_LEG = ['Legendary egg. Gooby changed the sheets twice.', 'Gold egg. Gooby called his mom.', 'Framed the receipt. Legendary stay.', 'Room glowed all night. Gooby saw nothing.'],
    NOTE_GOD = ['A god checked in. Gooby bowed. Twice.', 'Holy egg. Gooby put on a clean hat.'],
    NOTE_HYB = ['Two species, one room. Science.', 'Mixed-up kid. Gooby approves.', 'Hybrid! Nobody asked questions.', 'New species just dropped. Room 4B.'],
    NOTE_TWO = ['Two wallets, one key. Modern love.', 'Met at the pool. Now look.', 'Long-distance wallets. Short stay.'],
    NOTE_MINE = ['Your guest. Gooby kept the porch light on.', 'Regular customer. Free mint.'],
    NOTE_FIRST = ['Never seen one of these. Gooby checked twice.', 'A brand-new species. In MY motel. Gooby pls.', 'First of its kind. Gooby is telling everybody.'],
    NOTE_LUCKY = ['Rarer than both parents. Lucky room.', 'Rolled up a rarity. Gooby smelled luck.', 'Lucky egg. Gooby wants to know your secret.'];
  /* big moments: most motel eggs are Legendary (Legendary parents), so a Legendary stamp on every row meant nothing. Stamps mark what is rare here:
   * a God egg, the FIRST pet ever of its species (a brand-new hybrid), or a LUCKY roll (egg rarer than both parents). */
  var firstMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function firstOf(w) { var hit = firstMap && firstMap.get(w); if (hit) return hit; var f = {}; (w.pets || []).forEach(function (p) { var o = f[p.species]; if (!o || (p.hatchBlock || 0) < (o.hatchBlock || 0) || ((p.hatchBlock || 0) === (o.hatchBlock || 0) && p.id < o.id)) f[p.species] = p; });
    var ids = {}; Object.keys(f).forEach(function (k) { ids[f[k].id] = 1; }); if (firstMap) firstMap.set(w, ids); return ids; }
  /* guest book v4 (Dec 4 2026, Jake's screenshot: "?" boxes where the parents should be; "yes build it all"): a stay is a small record
   * { id, parents: [a, b], hatchBlock, f, ko, ao, bo } (f: 1 hybrid, 2 first ever, 4 lucky, 8 God; ko/ao/bo: kid / parent owners). On a fast
   * page the list is the whole game's (V2Split.guestBook: view/p/99904.json) plus any newer stays the page has; a full replay lists its own
   * pets. A pet a page has not loaded is asked for (gbFill) instead of drawn as "?". */
  function stayOf(w, c, firsts) { var V = window.V2Rules || {}, A = w.byId[c.parents[0]], B = w.byId[c.parents[1]];
    var f = (V.isHybrid && V.isHybrid(c.species) ? 1 : 0) | (firsts[c.id] ? 2 : 0) | (A && B && (c.tier || 0) > Math.max(A.tier || 0, B.tier || 0) ? 4 : 0) | (c.resurrected ? 8 : 0);
    return { id: c.id, parents: c.parents, hatchBlock: c.hatchBlock || 0, f: f, ko: c.owner || '', ao: (A && A.owner) || '', bo: (B && B.owner) || '' }; }
  var stayMemo = { w: null, pub: null, n: -1, v: null };
  function stayList(w) { var kids = bredKids(w), pub = BK.pub; if (stayMemo.w === w && stayMemo.pub === pub && stayMemo.n === kids.length) return stayMemo.v;
    var firsts = firstOf(w), out;
    if (pub) { var O = pub.owners || [], ow = function (i) { return i >= 0 ? O[i] || '' : ''; }, newer = kids.filter(function (c) { return (c.hatchBlock || 0) > (pub.tip || 0); }).map(function (c) { return stayOf(w, c, firsts); });
      out = newer.concat(pub.rows.map(function (r) { return { id: r[0], parents: [r[1], r[2]], hatchBlock: r[4], f: r[3], ko: ow(r[5]), ao: ow(r[6]), bo: ow(r[7]) }; })); }
    else out = kids.map(function (c) { return stayOf(w, c, firsts); });
    stayMemo = { w: w, pub: pub, n: kids.length, v: out }; return out; }
  /* Wall of Firsts: the first pet ever bred of every hybrid species, oldest first */
  function firstsList(w) { if (BK.pub && BK.pub.firsts) return BK.pub.firsts; var V = window.V2Rules || {}, f = firstOf(w), out = [];
    Object.keys(f).forEach(function (id) { var p = w.byId[id]; if (p && p.parents && p.parents.length === 2 && V.isHybrid && V.isHybrid(p.species)) out.push(p.id); });
    return out.sort(function (a, b) { return ((w.byId[a] || {}).hatchBlock || 0) - ((w.byId[b] || {}).hatchBlock || 0) || a - b; }); }
  function gbMoment(w, s) { return s.f & 8 ? 'god' : s.f & 2 ? 'first' : s.f & 4 ? 'lucky' : ''; }
  function gbNote(w, s, mine) { var K = w.byId[s.id], n = s.id, pick = function (L) { return L[n % L.length]; };
    var m = gbMoment(w, s); if (m === 'god') return pick(NOTE_GOD); if (m === 'first') return pick(NOTE_FIRST); if (m === 'lucky') return pick(NOTE_LUCKY); if (K && K.tier === 3 && n % 4 === 1) return pick(NOTE_LEG); if ((s.f & 1) && n % 2) return pick(NOTE_HYB);
    if (mine && n % 2) return pick(NOTE_MINE); if (s.ao && s.bo && s.ao !== s.bo && n % 2 === 0) return pick(NOTE_TWO); return NOTES[n % NOTES.length]; }
  function gbStamp(w, s) { var m = gbMoment(w, s); if (m === 'god') return '<b class="gb-stamp gb-st-god">GOD!</b>'; if (m === 'first') return '<b class="gb-stamp gb-st-first">FIRST EVER!</b>'; if (m === 'lucky') return '<b class="gb-stamp gb-st-lucky">LUCKY!</b>';
    return s.f & 1 ? '<b class="gb-stamp gb-st-hyb">HYBRID</b>' : ''; }
  function gbShort(a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }
  function gbSeen(all) { var top = 0; for (var i = 0; i < all.length; i++) if (all[i].id > top) top = all[i].id;
    if (BK.seen0 == null && top) { var s = null; try { s = localStorage.getItem('xcpets-gb-seen'); } catch (e) { } BK.seen0 = s == null ? top : +s || 0; BK.seenFirst = s == null; } /* first visit ever: nothing is "new" */
    return top; }
  function gbMarkSeen(top) { if (!top) return; try { if ((+localStorage.getItem('xcpets-gb-seen') || 0) < top) localStorage.setItem('xcpets-gb-seen', String(top)); } catch (e) { } }
  function gbDoodle(cv, t) { try { var x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); dog(x, 2, 1, t || 0, { talk: false }); } catch (e) { } }
  /* gbFill: ask for the pets this page shows but the world has not loaded (each one once), then draw the page again */
  function gbFill(ids) { var S2 = window.V2Split, w = BK.w; if (!S2 || !S2.ensurePet || !w) return; BK.asked = BK.asked || {};
    var need = []; ids.forEach(function (id) { id = +id; if (id && !w.byId[id] && !BK.asked[id]) { BK.asked[id] = 1; need.push(id); } }); if (!need.length) return;
    Promise.all(need.map(function (id) { return S2.ensurePet(id).then(null, function () { return null; }); })).then(function (got) { if (!got.some(Boolean)) return;
      var el = document.getElementById('motelBook'), w2 = (window.V2Mock && V2Mock.world && V2Mock.world()) || BK.w; BK.gen = (BK.gen || 0) + 1; if (el && !BK.closed) { el._gk = null; book(w2); } }); }
  function regulars(w, all, ME) { var byPet = {}, byOwn = {}, byDay = {};
    all.forEach(function (c) { c.parents.forEach(function (id) { byPet[id] = (byPet[id] || 0) + 1; }); if (c.ko) byOwn[c.ko] = (byOwn[c.ko] || 0) + 1; var d = window.V2Rules && V2Rules.day ? V2Rules.day(c.hatchBlock || 0) : Math.floor((c.hatchBlock || 0) / 144); byDay[d] = (byDay[d] || 0) + 1; });
    var top = function (o, n) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); }).slice(0, n); };
    var pets = top(byPet, 5), owns = top(byOwn, 5), day = top(byDay, 1)[0], medal = ['🥇', '🥈', '🥉', '4.', '5.'];
    BK.need = BK.need.concat(pets.map(function (r) { return r[0]; }));
    var h = '<div class="gb-page"><div class="gb-sec">🏆 Gooby’s regulars <small>(most eggs as a parent)</small></div>' + (pets.length ? pets.map(function (r, i) { var p = w.byId[r[0]];
      return '<div class="gb-row gb-reg"><span class="gb-medal">' + medal[i] + '</span>' + gbSpr(p) + '<div class="gb-txt"><span class="gb-main">' + gbName(w, r[0]) + (p && ME && p.owner === ME ? ' <em class="bk-own me">My Pets</em>' : '') + '</span><span class="gb-meta">' + r[1] + (r[1] === 1 ? ' egg' : ' eggs') + ' at the motel</span></div></div>'; }).join('') : '<div class="gb-row gb-empty">No regulars yet.</div>') + '</div>';
    h += '<div class="gb-page"><div class="gb-sec">🧳 Best customers <small>(wallets with the most eggs)</small></div>' + owns.map(function (r, i) { var me = ME && r[0] === ME;
      return '<div class="gb-row gb-reg' + (me ? ' gb-me' : '') + '"><span class="gb-medal">' + medal[i] + '</span><div class="gb-txt"><span class="gb-main" title="' + esc(r[0]) + '">' + (me ? 'You' : esc(gbShort(r[0]))) + '</span><span class="gb-meta">' + r[1] + (r[1] === 1 ? ' egg' : ' eggs') + '</span></div></div>'; }).join('') +
      (day ? '<div class="gb-sec">🌙 Busiest night</div><div class="gb-row gb-reg"><span class="gb-medal">🔥</span><div class="gb-txt"><span class="gb-main">' + day[1] + ' eggs in one night</span><span class="gb-meta">around block ' + Number(day[0] * 144).toLocaleString('en-US') + (w.tip ? ' · ' + ago(w.tip, day[0] * 144) : '') + '</span></div></div>' : '') +
      '<div class="gb-note gb-hand">Gooby: “Regulars get a free mint. Everybody else gets a mint too. Gooby is nice.”</div></div>';
    return h; }
  /* Breed again / Feed to hatch (Dec 4 2026): one tap from a stay of mine. Breed again = the same pet:breed burn as the Breed button (my pet
   * first), through the normal confirm sheet and its sign check; the price is the rules' own breed price at the next block. An egg of mine
   * gets the normal egg feed (V2FeedEgg). Both buttons only show what the rules say is possible right now. */
  function gbAgain(w, s, ME, tip) { var V = window.V2Rules || {}; if (!ME) return null; var a = s.parents[0], b = s.parents[1], A = w.byId[a], B = w.byId[b];
    if (!A || !B || A.dead || B.dead) return null; var mA = A.owner === ME, mB = B.owner === ME; if (!mA && !mB) return null; var x = mA ? a : b, y = mA ? b : a;
    var tag = V.buildTag ? V.buildTag('breed', { a: x, b: y }) : 'pet:breed:' + x + ':' + y; if (!tag) return null;
    var cost = V.costsAt ? (V.costsAt(w, tip + 1) || {}).breed : null, b1 = tip + 1, bw = function (id, r) { return r ? '#' + id + (/^breeding cooldown/.test(r) ? ' is on ' + r : ': ' + r) : ''; };
    /* the pets' own reasons (cooldown, lifetime cap, kin, God pairs); the full check before signing (sendBlock + signGate) runs on the tap.
     * sendBlock here cost seconds per row on a 180,000-pet world (places-perf stress), so it is never run while drawing. */
    var why = V.breedable ? bw(x, V.breedable(w.byId[x], b1)) || bw(y, V.breedable(w.byId[y], b1)) : ''; if (!why && V.kinWhy && V.kinWhy(A, B)) why = V.kinWhy(A, B) + ' (no inbreeding)'; if (!why && V.resPairWhy && V.resPairWhy(A, B, b1)) why = V.resPairWhy(A, B, b1);
    return { x: x, y: y, tag: tag, cost: cost, why: why || '', ask: !(mA && mB) }; }
  function gbEgg(w, s, ME, tip) { var K = w.byId[s.id], V = window.V2Rules || {}; if (!ME || !K || K.owner !== ME || K.dead || (K.stage | 0) !== 0 || !window.V2FeedEgg) return null;
    return { id: K.id, cost: V.costsAt ? (V.costsAt(w, tip + 1) || {}).feedMin : null }; }
  function xc(n) { return n == null ? '' : ' · ' + Number(n).toLocaleString('en-US') + ' XCPETS'; }
  function book(w) { var el = document.getElementById('motelBook'); if (!el) return; var V = window.V2Rules || {}, ME = window.V2UI && V2UI.ME, tip = w.tip || 0, TL = V.TIER_LABELS || ['Common', 'Uncommon', 'Rare', 'Legendary'], TID = ['common', 'uncommon', 'rare', 'legendary'];
    if (w._view && window.V2Split && V2Split.guestBook) V2Split.guestBook().then(function (pack) { if (!pack || pack === BK.pub) return; BK.pub = pack; if (BK.seenFirst) pack.rows.forEach(function (r) { if (r[0] > BK.seen0) BK.seen0 = r[0]; }); /* first visit: the whole book arrived, still nothing "new" */ var w2 = (window.V2Mock && V2Mock.world && V2Mock.world()) || w; el._gk = null; book(w2); });
    var mineP = function (id) { var p = w.byId[id]; return !!(p && ME && p.owner === ME); };
    var all = stayList(w), topId = gbSeen(all), fresh = function (c) { return BK.seen0 != null && c.id > BK.seen0; }, nNew = all.filter(fresh).length;
    if (BK.ch === 'mine' && !ME) BK.ch = 'all';
    var isHy = function (c) { return !!(c.f & 1); }, myStay = function (c) { return !!ME && (c.ko === ME || c.ao === ME || c.bo === ME || mineP(c.id)); };
    var isWow = function (c) { return !!(c.f & 14); }, isEgg = function (c) { var K = w.byId[c.id]; return !!(ME && K && K.owner === ME && !K.dead && (K.stage | 0) === 0); };
    var eggN = ME ? all.filter(isEgg).length : 0; if (BK.ch === 'egg' && !eggN) { BK.ch = 'mine'; BK.wantEgg = 1; } else if (BK.wantEgg && eggN && BK.ch === 'mine') { BK.ch = 'egg'; BK.wantEgg = 0; } /* my pets may load after the book */
    var fl = BK.ch === 'first' ? firstsList(w) : null;
    var L = BK.ch === 'wow' ? all.filter(isWow) : BK.ch === 'hyb' ? all.filter(isHy) : BK.ch === 'mine' ? all.filter(myStay) : BK.ch === 'egg' ? all.filter(isEgg) : BK.ch === 'first' ? fl : all;
    var live = (w.breedReqs || []).filter(function (r) { return reqLive(r, tip); });
    var wait = live.filter(function (r) { return BK.ch !== 'mine' || mineP(r.a) || mineP(r.b); }).sort(function (p, q) { var fm = function (r) { return mineP(r.b) && !mineP(r.a) ? 1 : 0; }; return fm(q) - fm(p) || q.block - p.block; }); /* requests for my pets first */
    var today = all.filter(function (c) { return tip && tip - (c.hatchBlock || 0) <= 144; }).length, hyb = all.filter(isHy).length, wowN = all.filter(isWow).length, firstN = (fl || firstsList(w)).length;
    var wide = (el.clientWidth || (el.parentNode && el.parentNode.clientWidth) || 0) >= 720, per = BK.ch === 'first' ? 8 : wide ? 10 : 8; /* tighter rows (Dec 4 2026): 8 stays a page on phones (was 6), 10 on a wide spread */
    BK.w = w; BK.wide = wide; var gk = [tip, all.length, (w.breedReqs || []).length, wait.length, BK.page, BK.ch, ME, BK.closed, wide, BK.seen0, BK.pub ? BK.pub.tip : 0, BK.gen || 0, eggN].join('|'); if (el._gk === gk && el.firstChild) return; el._gk = gk; /* re-renders often: keep the sprite canvases unless something changed */
    if (BK.closed) { el.innerHTML = '<div class="gb gb-cover"><button type="button" class="gb-open" data-gbo="1" aria-expanded="false" aria-controls="motelBook"><canvas class="gb-dood" width="24" height="20" aria-hidden="true"></canvas><span class="gb-ct"><b class="gb-title">Gooby’s Guest Book</b><span class="gb-ot">Open book ▸</span></span>' + (nNew ? '<span class="gb-newb">' + nNew + ' new</span>' : '') + '</button><span class="gb-sub">🥚 ' + all.length + ' eggs · ' + hyb + ' hybrids · ' + wowN + ' big moments' + (eggN ? ' · 🍼 ' + eggN + ' of your eggs to hatch' : '') + ' · tap Gooby or the book on his desk</span></div>';
      gbDoodle(el.querySelector('.gb-dood')); el.querySelector('[data-gbo]').onclick = function () { openBook(false); }; el.ontouchstart = el.ontouchend = null; return; }
    gbMarkSeen(topId); BK.need = [];
    var reg = BK.ch === 'reg', pages = reg ? 1 : Math.max(1, Math.ceil(L.length / per)); BK.page = Math.min(BK.page, pages - 1); var P = reg ? [] : L.slice(BK.page * per, BK.page * per + per);
    var tabs = [['all', '📖', 'All stays', all.length], ['wow', '🎉', 'Big moments', wowN], ['hyb', '🧬', 'Hybrids', hyb], ['first', '🌟', 'Wall of Firsts', firstN]].concat(ME ? [['mine', '⭐', 'My stays', all.filter(myStay).length]] : []).concat(eggN ? [['egg', '🍼', 'Eggs to hatch', eggN]] : []).concat([['reg', '🏆', 'Regulars', null]]);
    var acts = {}, ai = 0;
    var stay = function (c) { var K = w.byId[c.id], A = w.byId[c.parents[0]], B = w.byId[c.parents[1]], sp = K ? (V.petSpeciesLabel ? V.petSpeciesLabel(K) : K.species) : '', nw = fresh(c), hy = isHy(c);
      BK.need.push(c.id, c.parents[0], c.parents[1]);
      var ag = gbAgain(w, c, ME, tip), eg = gbEgg(w, c, ME, tip), btn = '';
      if (eg) { acts[++ai] = { egg: eg.id }; btn += '<button type="button" class="gb-act gb-feed" data-gba="' + ai + '" title="Feed egg #' + eg.id + ' to hatch it (the normal egg feed)">🍼 Feed to hatch' + xc(eg.cost) + '</button>'; }
      if (ag && ag.why) btn += '<span class="gb-why">' + (ag.ask ? '💌 Ask again' : '🔁 Breed again') + ' later: ' + esc(ag.why) + '</span>'; /* no greyed-out button: the rules' reason in one small line */
      else if (ag) { acts[++ai] = ag; btn += '<button type="button" class="gb-act gb-again" data-gba="' + ai + '" title="' + esc(ag.ask ? 'Ask #' + ag.y + ' to breed with your #' + ag.x + ' again (its owner accepts)' : 'Breed #' + ag.x + ' × #' + ag.y + ' again') + '">' + (ag.ask ? '💌 Ask again' : '🔁 Breed again') + xc(ag.cost) + '</button>'; }
      return '<div class="gb-row gb-stay' + (nw ? ' gb-isnew' : '') + (isWow(c) ? ' gb-gold' : '') + '">' + (nw ? '<span class="gb-new">NEW</span>' : '') +
        '<div class="gb-pics">' + gbSpr(A) + '<span class="gb-op">♥</span>' + gbSpr(B) + '<span class="gb-op gb-arw">→</span><span class="gb-kidpic">' + gbSpr(K, true) + gbStamp(w, c) + '</span></div>' +
        '<div class="gb-txt"><span class="gb-kid">🥚 <a href="pet.html?id=' + c.id + '">#' + c.id + (K && K.name ? ' ' + esc(K.name) : '') + '</a>' + (sp ? ' · ' + esc(sp) : '') + (K ? ' <span class="pill tier tier-' + (K.resurrected ? 'god' : TID[K.tier] || 'common') + '">' + esc((K.resurrected ? 'God' : TL[K.tier]) || '') + '</span>' : '') + (hy && !/hybrid/i.test(sp) ? ' <span class="gb-hyb">🧬 Hybrid</span>' : '') + (ME && c.ko === ME ? ' <em class="bk-own me">My Pets</em>' : '') + (K && K.dead ? ' <span class="gb-meta">🪦</span>' : '') + '</span>' +
        '<span class="gb-main">' + gbName(w, c.parents[0]) + ' × ' + gbName(w, c.parents[1]) + '</span>' +
        '<span class="gb-meta">' + (ago(tip, c.hatchBlock) ? ago(tip, c.hatchBlock) + ' · ' : '') + 'block ' + Number(c.hatchBlock || 0).toLocaleString('en-US') + '</span>' +
        '<span class="gb-note gb-hand">Gooby: “' + esc(gbNote(w, c, ME && c.ko === ME)) + '”</span>' + (btn ? '<span class="gb-acts">' + btn + '</span>' : '') + '</div></div>'; };
    var trophy = function (id, i) { var K = w.byId[id], ps = (K && K.parents) || [], sp = K ? (V.petSpeciesLabel ? V.petSpeciesLabel(K) : K.species) : '', n = BK.page * per + i + 1, row = null;
      for (var j = 0; j < all.length && !row; j++) if (all[j].id === id) row = all[j];
      BK.need.push(id); ps.forEach(function (x) { BK.need.push(x); }); var who = row ? row.ko : K && K.owner, bred = row && who && (who === row.ao || who === row.bo);
      return '<div class="gb-row gb-trophy' + (ME && who === ME ? ' gb-me' : '') + '"><span class="gb-plaque">#' + n + '</span><span class="gb-kidpic">' + gbSpr(K, true) + '</span><div class="gb-txt"><span class="gb-kid">🌟 ' + (sp ? esc(sp) : 'New species') + '</span>' +
        '<span class="gb-main"><a href="pet.html?id=' + id + '">#' + id + (K && K.name ? ' ' + esc(K.name) : '') + '</a>' + (ps.length === 2 ? ' · ' + gbName(w, ps[0]) + ' × ' + gbName(w, ps[1]) : '') + '</span>' +
        '<span class="gb-meta">' + (who ? (bred ? 'bred by ' : 'now with ') + (ME && who === ME ? '<b>You</b>' : '<span title="' + esc(who) + '">' + esc(gbShort(who)) + '</span>') + ' · ' : '') + (K && K.hatchBlock ? 'block ' + Number(K.hatchBlock).toLocaleString('en-US') + (ago(tip, K.hatchBlock) ? ' · ' + ago(tip, K.hatchBlock) : '') : '') + '</span></div></div>'; };
    var empty = { all: 'No guests yet. Be the first.', wow: 'No big moments yet. Gooby is waiting.', hyb: 'No hybrids yet. Mix two species to make one.', mine: 'None of my pets have stayed here yet. Pick two guests above.', egg: 'No eggs waiting. Gooby checked under the bed.', first: 'No new species yet. Mix two species to put one on the wall.' }[BK.ch] || '';
    var body;
    if (reg) body = regulars(w, all, ME);
    else { var waitH = BK.page === 0 && wait.length && BK.ch !== 'first' && BK.ch !== 'egg' ? '<div class="gb-post"><b>🛎️ Waiting at the desk</b>' + wait.slice(0, 3).map(function (r) { var left = tip && window.V2UI && V2UI.reqLeft ? V2UI.reqLeft(r, tip) : tip ? Math.max(0, (V.BREED_WINDOW || 144) - (tip - r.block)) : null; BK.need.push(r.a, r.b);
        var forMe = mineP(r.b) && !mineP(r.a); return '<div class="gb-row gb-wait' + (forMe ? ' gb-me' : '') + '"><div class="gb-pics">' + gbSpr(w.byId[r.a]) + '<span class="gb-op">♥</span>' + gbSpr(w.byId[r.b]) + '</div><div class="gb-txt"><span class="gb-main">' + (forMe ? '💌 <b>For you:</b> ' : '') + gbName(w, r.a) + ' is waiting for ' + (forMe ? 'your ' : '') + gbName(w, r.b) + '</span><span class="gb-meta">' + (left != null ? 'key expires in ' + left + ' blocks (~' + Math.max(1, Math.round(left / 6)) + ' h)' : 'checked in at block ' + Number(r.block).toLocaleString('en-US')) + '</span></div></div>'; }).join('') + '</div>' : '';
      var wallH = BK.ch === 'first' && BK.page === 0 ? '<div class="gb-note gb-hand gb-wallnote">Gooby: “Every new species started in one of my rooms. Wall of fame. Wall of shame. Same wall.”</div>' : '';
      var rows = BK.ch === 'first' ? P.map(trophy) : P.map(stay), half = wide ? Math.ceil(per / 2) : per;
      body = !rows.length ? '<div class="gb-page">' + waitH + '<div class="gb-row gb-empty">' + empty + '</div></div>' : '<div class="gb-page">' + wallH + waitH + rows.slice(0, half).join('') + '</div>' + (wide ? '<div class="gb-page">' + (rows.slice(half).join('') || '<div class="gb-row gb-empty gb-end">The end. For now. Gooby pls.</div>') + '</div>' : ''); }
    var pgLbl = reg ? 'Regulars' : wide ? 'Pages ' + (BK.page * 2 + 1) + '–' + (BK.page * 2 + 2) + ' of ' + pages * 2 : 'Page ' + (BK.page + 1) + ' of ' + pages;
    var h = '<div class="gb' + (wide ? ' gb-wide' : '') + '"><div class="gb-tabs" role="tablist" aria-label="Guest book chapters">' + tabs.map(function (t) { var on = BK.ch === t[0]; return '<button type="button" role="tab" class="gb-tab gb-t-' + t[0] + (on ? ' on' : '') + '" data-gbc="' + t[0] + '" aria-selected="' + on + '"><span aria-hidden="true">' + t[1] + '</span> ' + t[2] + (t[3] != null ? ' <small>' + t[3] + '</small>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="gb-paper"><div class="gb-top"><canvas class="gb-dood" width="24" height="20" aria-hidden="true"></canvas><div class="gb-hd"><b class="gb-title">Gooby’s Guest Book</b><span class="gb-sub">Every stay is a real breed burn on Bitcoin</span></div><button type="button" class="gb-x" data-gbx="1" aria-expanded="true" aria-label="Close guest book" title="Close (Esc)">✕ Close</button></div>' +
      '<div class="gb-stats"><span class="gb-stk">🥚 <b>' + all.length + '</b> eggs</span><span class="gb-stk">🌙 <b>' + today + '</b> today</span><span class="gb-stk">🧬 <b>' + hyb + '</b> hybrids</span><span class="gb-stk">🎉 <b>' + wowN + '</b> big moments</span><span class="gb-stk">🛎️ <b>' + live.length + '</b> waiting</span>' + (nNew ? '<span class="gb-stk gb-stk-new">✨ <b>' + nNew + '</b> new since last visit</span>' : '') + '</div>' +
      '<div class="gb-spread">' + body + '</div>' +
      (reg ? '' : '<div class="gb-pg"><button type="button" class="pk-arr" data-gb="-1" aria-label="Newer"' + (BK.page ? '' : ' disabled') + '>◀</button><span class="gb-pgn">' + pgLbl + '</span><button type="button" class="pk-arr" data-gb="1" aria-label="Older"' + (BK.page < pages - 1 ? '' : ' disabled') + '>▶</button>' + (BK.page > 1 ? '<button type="button" class="gb-first" data-gb0="1">⏮ ' + (BK.ch === 'first' ? 'Oldest' : 'Newest') + '</button>' : '') + '</div>') + '</div></div>';
    el.innerHTML = h; gbDoodle(el.querySelector('.gb-dood'));
    var R = window.V2Render; el.querySelectorAll('canvas[data-gbp]').forEach(function (cv) { var p = w.byId[cv.dataset.gbp]; if (!p || !R) return; var mk = function () { return R.petFrames(p, w); }; if (R.lazy) R.lazy(cv, mk, true); else try { R.paint(cv, mk()[0]); } catch (e) { } });
    el.querySelectorAll('[data-gba]').forEach(function (b) { var a = acts[b.dataset.gba]; if (!a) return; b.onclick = function () { var U = window.V2UI; if (b.disabled) return;
      if (a.egg) return window.V2FeedEgg(a.egg);
      if (!U || !U.confirmPlans) return; U.confirmPlans((a.ask ? 'Ask again: your #' : 'Breed again: #') + a.x + ' × #' + a.y, [{ tag: a.tag, amount: a.cost || 690 }], function () { checkedIn(a.x, a.y); if (celebrate) celebrate(U.S && U.S().lastTx); if (U.toast) U.toast(a.ask ? '💌 Breed request sent again: #' + a.x + ' → #' + a.y + '. Its owner can accept for 144 blocks.' : '⏳ Breeding #' + a.x + ' × #' + a.y + ' again: your egg appears once this confirms.', 9000); if (U.render) U.render(); }); }; });
    el.querySelectorAll('[data-gb]').forEach(function (b) { b.onclick = function () { turn(w, +b.dataset.gb, BK.page + +b.dataset.gb); }; });
    var g0 = el.querySelector('[data-gb0]'); if (g0) g0.onclick = function () { turn(w, -1, 0); };
    el.querySelector('[data-gbx]').onclick = function () { closeBook(); };
    el.querySelectorAll('[data-gbc]').forEach(function (b) { b.onclick = function () { BK.wantEgg = 0; if (BK.ch === b.dataset.gbc) return; var dir = tabs.map(function (t) { return t[0]; }).indexOf(b.dataset.gbc) > tabs.map(function (t) { return t[0]; }).indexOf(BK.ch) ? 1 : -1; BK.ch = b.dataset.gbc; try { localStorage.setItem('xcpets-gb-ch', BK.ch); } catch (e) { } if (window.V2Sfx && V2Sfx.creak) try { V2Sfx.creak(); } catch (e) { } turn(w, dir, 0); }; });
    var x0 = null; el.ontouchstart = function (e) { x0 = e.touches[0].clientX; }; el.ontouchend = function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) { var np = Math.max(0, Math.min(pages - 1, BK.page + (dx < 0 ? 1 : -1))); if (np !== BK.page) turn(w, dx < 0 ? 1 : -1, np); } };
    gbFill(BK.need); }
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', function () { var el = document.getElementById('motelBook'); if (!el || !BK.w || BK.closed) return; var wide = (el.clientWidth || 0) >= 720; if (wide !== BK.wide) { BK.page = 0; el._gk = null; book(BK.w); } });
  /* guestbook-close (owner Oct 22 2026 ~11:29 PM CT: 'we should be able to close Gooby's guest book'): ✕ Close book, Esc, or a tap outside the book on a phone
   * closes it to a cover (fold toward the spine, same 8-step leaf as the page turn), and puts the player back at the scroll spot they had when it opened
   * (or keeps the cover in view). Open again with the cover button, Gooby, or the little book on his desk. Remembered per device. Display only. */
  try { BK.closed = localStorage.getItem('xcpets-gb-closed') === '1'; } catch (e) { }
  function gbSave() { try { localStorage.setItem('xcpets-gb-closed', BK.closed ? '1' : '0'); } catch (e) { } }
  function fold(el, old, dir) { if (!old || reduced() || !el.animate) return; var r = old.getBoundingClientRect(), er = el.getBoundingClientRect(), front = old.cloneNode(true), cs = old.querySelectorAll('canvas'), cc = front.querySelectorAll('canvas');
    cc.forEach(function (c, i) { try { c.getContext('2d').drawImage(cs[i], 0, 0); } catch (e) { } c.removeAttribute('data-gbp'); }); front.classList.add('gb-front'); front.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    return function () { var leaf = document.createElement('div'); leaf.className = 'gb-leaf ' + (dir > 0 ? 'gb-fwd' : 'gb-back'); leaf.setAttribute('aria-hidden', 'true');
      leaf.style.cssText = 'left:' + (r.left - er.left) + 'px;top:' + (r.top - er.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; var shade = document.createElement('div'); shade.className = 'gb-shade';
      front.style.margin = '0'; front.style.height = '100%'; front.style.overflow = 'hidden'; leaf.appendChild(front); front.appendChild(shade); if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(leaf);
      var an = leaf.animate([{ transform: 'scale(1, 1)', opacity: 1 }, { transform: 'scale(0, 1)', opacity: .6 }], { duration: 480, easing: 'steps(8, end)', fill: 'forwards' }); shade.animate([{ opacity: 0 }, { opacity: .55 }], { duration: 240, easing: 'steps(4, end)', fill: 'forwards' });
      var done = function () { if (leaf.parentNode) leaf.remove(); }; an.onfinish = done; an.oncancel = done; }; }
  function closeBook() { var el = document.getElementById('motelBook'); if (!el || BK.closed || !BK.w) return; var top0 = el.getBoundingClientRect().top, go = fold(el, el.querySelector('.gb'), 1), prev = el.querySelector('.gb-leaf'); if (prev) prev.remove();
    BK.closed = true; gbSave(); el._gk = null; book(BK.w); if (go) go();
    if (BK.sy != null) window.scrollTo(0, BK.sy); else if (top0 < 0) window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 80); BK.sy = null;
    var ob = el.querySelector('[data-gbo]'); if (ob) try { ob.focus({ preventScroll: true }); } catch (e) { } }
  function openBook(fromScene) { var el = document.getElementById('motelBook'); if (!el || !BK.w) return; if (!BK.closed) { if (fromScene) el.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); return; }
    BK.sy = window.scrollY; var go = fold(el, el.querySelector('.gb'), -1); BK.closed = false; gbSave(); el._gk = null; book(BK.w); if (go) go();
    if (fromScene) { var r = el.getBoundingClientRect(); if (r.top > window.innerHeight - 120) window.scrollTo({ top: window.scrollY + r.top - 80, behavior: reduced() ? 'auto' : 'smooth' }); } }
  if (typeof document !== 'undefined') { document.addEventListener('keydown', function (e) { if (e.key !== 'Escape' || BK.closed) return; var ep = document.getElementById('eggPop'); if (ep && ep.getClientRects().length) return; /* an open egg popup takes Esc first */ var el = document.getElementById('motelBook'); if (!el || !el.firstChild) return; var r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) return; closeBook(); });
    document.addEventListener('click', function (e) { if (BK.closed || !(window.matchMedia && matchMedia('(max-width: 640px), (pointer: coarse)').matches)) return; var el = document.getElementById('motelBook'); if (!el || !el.firstChild || el.contains(e.target)) return;
      if (e.target.closest && e.target.closest('a,button,input,select,xc-select,textarea,summary,label,canvas,[role=dialog],.eggpop,[data-gb]')) return; var r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) return; closeBook(); }); }
  /* guestbook-pageturn (owner voice call, Oct 22 2026): ◀ / ▶ and swipe flip the page like a real guest book. The old page is copied (sprites too)
   * into a leaf over the book, the new page renders underneath at once (links work right away), and the leaf curls away in 8 hard steps:
   * older (▶ / swipe left) lifts off to the left, newer (◀ / swipe right) to the right. Transform + opacity only (smooth on phones). guestbook-stretch-fix: the leaf folds flat with a 2D scaleX toward the spine (transform-origin on the spine edge, height locked, no perspective/rotateY, which ballooned the near edge on wide desktop pages); pixel sprites stay image-rendering:pixelated.
   * prefers-reduced-motion: no animation, the page just changes. Display only. */
  function turn(w, dir, np) { var el = document.getElementById('motelBook'), old = el && el.querySelector('.gb');
    if (!old || reduced() || !el.animate) { BK.page = np; book(w); return; }
    var prev = el.querySelector('.gb-leaf'); if (prev) prev.remove();
    var r = old.getBoundingClientRect(), er = el.getBoundingClientRect(), front = old.cloneNode(true), cs = old.querySelectorAll('canvas'), cc = front.querySelectorAll('canvas');
    cc.forEach(function (c, i) { try { c.getContext('2d').drawImage(cs[i], 0, 0); } catch (e) { } c.removeAttribute('data-gbp'); });
    front.classList.add('gb-front'); front.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    BK.page = np; book(w);
    var leaf = document.createElement('div'); leaf.className = 'gb-leaf ' + (dir > 0 ? 'gb-fwd' : 'gb-back'); leaf.setAttribute('aria-hidden', 'true');
    leaf.style.cssText = 'left:' + (r.left - er.left) + 'px;top:' + (r.top - er.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    var back = document.createElement('div'); back.className = 'gb-backface'; var shade = document.createElement('div'); shade.className = 'gb-shade';
    front.style.margin = '0'; front.style.height = '100%'; front.style.overflow = 'hidden'; leaf.appendChild(front); leaf.appendChild(back); front.appendChild(shade);
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(leaf);
    var E = 'steps(8, end)', T = 560;
    var an = leaf.animate([{ transform: 'scale(1, 1)' }, { transform: 'scale(0, 1)' }], { duration: T, easing: E, fill: 'forwards' });
    shade.animate([{ opacity: 0 }, { opacity: .55 }], { duration: T / 2, easing: 'steps(4, end)', fill: 'forwards' });
    var done = function () { if (leaf.parentNode) leaf.remove(); }; an.onfinish = done; an.oncancel = done; }
  /* breed-picker-fix (owner 10:24 PM CT): breed celebration in two stages. (a) celebrate(tx): right after the breed burn is broadcast, ~2.5 s of 8-bit
   * hearts + sparkles round Gooby and a wobbling egg at the desk, plus a line 'Breed sent! Your egg appears when the block confirms' + tx link
   * (reduced motion = the line only). Nothing about the outcome is shown before the block. (b) eggPop(w, kid): called once per new pet by
   * notifyBreeds (which already stores seen ids in localStorage) when the replay first sees the egg: sprite, #, species, rarity, Pet Score, parents. */
  function party(x, t) { var e = t - S.party; if (e > 2600) { S.party = 0; return; } var hx = [104, 150, 120, 160, 96, 136], sp = ['#ff4fd8', '#ff9ad5', '#ffd166', '#4fe0ff'];
    for (var i = 0; i < hx.length; i++) { var yy = Math.round(100 - ((e / 18 + i * 13) % 60)), xx = hx[i] + Math.round(Math.sin(e / 200 + i) * 3); px(x, '#000', xx - 1, yy - 1, 7, 6); px(x, sp[i % 2], xx, yy, 2, 2); px(x, sp[i % 2], xx + 3, yy, 2, 2); px(x, sp[i % 2], xx, yy + 1, 5, 2); px(x, sp[i % 2], xx + 1, yy + 3, 3, 1); px(x, sp[i % 2], xx + 2, yy + 4, 1, 1); }
    for (var j = 0; j < 8; j++) { if ((Math.floor(e / 120) + j) % 3) continue; var sx = 92 + (j * 37) % 80, sy = 50 + (j * 23) % 50; px(x, sp[2 + j % 2], sx, sy - 2, 1, 5); px(x, sp[2 + j % 2], sx - 2, sy, 5, 1); }
    var wob = Math.round(Math.sin(e / 90) * 2), ex = 124 + wob, ey = 70; px(x, '#000', ex - 1, ey - 1, 12, 15); px(x, '#fff6e0', ex, ey + 2, 10, 11); px(x, '#fff6e0', ex + 2, ey, 6, 2); px(x, '#ff9ad5', ex + 2, ey + 6, 2, 2); px(x, '#4fe0ff', ex + 6, ey + 9, 2, 2); }
  function celebrate(tx) { S.party = performance.now(); S.bubble = 'Ooh! Gooby saw nothing. Egg soon.'; S.lt = S.party; if (window.V2Sfx && V2Sfx.creak) V2Sfx.creak();
    var desk = document.getElementById('motelDesk'), el = document.getElementById('motelSent'); if (desk) { if (!el) { el = document.createElement('p'); el.id = 'motelSent'; el.className = 'bk-sent'; desk.parentNode.insertBefore(el, desk); }
      el.innerHTML = '💞 Breed sent! Your egg appears when the block confirms.' + (tx ? ' <a target="_blank" rel="noopener" href="https://mempool.space/tx/' + esc(tx) + '">tx ' + esc(String(tx).slice(0, 8)) + '… ↗</a>' : ''); }
    if (!reduced() && S.c && !S.raf) draw(performance.now()); }
  function eggPop(w, k) { if (!k || document.getElementById('eggPop')) return; var V = window.V2Rules, R = window.V2Render, TID = ['common', 'uncommon', 'rare', 'legendary'], sc = window.PetScore && (PetScore.peek || PetScore.of)(w, k), A = w.byId[k.parents[0]], B = w.byId[k.parents[1]];
    var nm = function (p, id) { return '#' + id + (p ? ' ' + esc(p.name || '') : ''); }, d = document.createElement('div'); d.id = 'eggPop'; d.className = 'eggpop' + (reduced() ? ' rm' : ''); d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'New egg hatched');
    d.innerHTML = '<div class="ep-box"><div class="ep-fx" aria-hidden="true">💞 ✨ 🥚 ✨ 💞</div><b class="ep-h">IT\u2019S AN EGG!</b><span class="ep-sp"></span><div class="ep-nm">#' + k.id + ' ' + esc(k.name || '') + '</div>' +
      '<div>' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(k) : V.speciesLabel(k.species))) + ' <span class="pill tier tier-' + (TID[k.tier] || 'common') + '">' + esc((V.TIER_LABELS || [])[k.tier] || '') + '</span> <span class="ep-sc">⭐ ' + (sc ? sc.score : '–') + '</span></div>' +
      '<div class="small">Parents: ' + nm(A, k.parents[0]) + ' × ' + nm(B, k.parents[1]) + '</div><div class="row" style="justify-content:center;margin-top:8px"><a class="btn" href="pet.html?id=' + k.id + '">See #' + k.id + '</a><button type="button" class="q" id="epClose">Close</button></div></div>';
    document.body.appendChild(d); if (R && R.lazy) { var c = document.createElement('canvas'); c.width = c.height = 32; c.className = 'sprite'; d.querySelector('.ep-sp').appendChild(c); R.lazy(c, function () { return R.petFrames(k, w); }, true); }
    /* Nov 25 2026 (robot: breed page froze ~250 ms on a 40,000-pet wallet): peek scores big worlds in the background; fill the star in when ready */
    if (!sc && window.PetScore && PetScore.peek) document.addEventListener('xcpets-score-ready', function f() { document.removeEventListener('xcpets-score-ready', f); var s2 = PetScore.peek(w, k), e2 = d.querySelector('.ep-sc'); if (s2 && e2) e2.textContent = '⭐ ' + s2.score; });
    var x = function () { d.remove(); }; d.querySelector('#epClose').onclick = x; d.onclick = function (e) { if (e.target === d) x(); }; }
  if (typeof document !== 'undefined' && !document.getElementById('gbCss')) { var gs = document.createElement('style'); gs.id = 'gbCss'; /* gooby-guestbook */
    gs.textContent = '.mg-cap{margin:-2px 0 8px;padding:6px 8px;border:3px solid #000;background:#fff8e1;color:#1b1b1b;box-shadow:4px 4px 0 #000;font-size:14px;line-height:1.35;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline;overflow-wrap:anywhere}' +
      '.mg-who{font-family:"Press Start 2P",monospace;font-size:9px;color:#fff;background:#111;padding:3px 5px;border-bottom:2px solid #6ef04a}.mg-say{flex:1 1 180px;font-weight:700}.mg-tip{flex-basis:100%;font-size:12px;color:#6a4a5a}' +
      '.gb-leaf{position:absolute;z-index:3;pointer-events:none;will-change:transform}.gb-fwd{transform-origin:0 50%}.gb-back{transform-origin:100% 50%}' +
      '.gb-leaf>.gb-front,.gb-backface{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.gb-leaf>.gb-front{box-shadow:none}' +
      '.gb-backface{transform:rotateY(180deg);border:3px solid #000;background:#e9dfc6 repeating-linear-gradient(#e9dfc6 0 15px,#c9b996 15px 17px);box-shadow:inset 6px 0 0 #d6c7a6}' +
      '.gb-shade{position:absolute;inset:0;pointer-events:none;opacity:0;background:linear-gradient(90deg,rgba(0,0,0,0) 0 50%,rgba(42,21,48,.12) 50% 75%,rgba(42,21,48,.28) 75% 100%)}.gb-back .gb-shade{transform:scaleX(-1)}' +
      /* guestbook v3 (Nov 22 2026): a real book. Overrides the old flat card from css/v2.css (.motel-book .gb). */
      '.motel-book .gb{margin:10px 9px 14px;padding:0;background:none;border:0;box-shadow:none;color:#2a1530;font-size:13px;position:relative}' +
      '.gb-tabs{display:flex;gap:4px;padding:0 10px;overflow-x:auto;scrollbar-width:none;position:relative;z-index:1;margin:0 0 -1px}.gb-tabs::-webkit-scrollbar{display:none}' +
      '.gb-tab{flex:0 0 auto;min-height:40px;padding:6px 10px 6px;border:3px solid #000;border-bottom:0;border-radius:8px 8px 0 0;font:700 13px var(--comic,"Comic Neue"),"Comic Sans MS",sans-serif;color:#2a1530;cursor:pointer;transform:translateY(6px);filter:saturate(.75) brightness(.95);transition:transform .12s steps(2),filter .12s}' +
      '.gb-tab small{font:9px "Press Start 2P",monospace;margin-left:2px;opacity:.75}.gb-tab:hover,.gb-tab:focus-visible{transform:translateY(2px);filter:none}.gb-tab.on{transform:none;filter:none;padding-bottom:12px;box-shadow:3px 0 0 #000}' +
      '.gb-t-all{background:#ffd166}.gb-t-wow{background:#ffb627}.gb-t-hyb{background:#d4b3ff}.gb-t-mine{background:#4fd18b}.gb-t-reg{background:#7fe7ff}.gb-t-first{background:#ffe27a}.gb-t-egg{background:#ffffff}' +
      '.gb-paper{position:relative;padding:12px;background:#fbf3dc repeating-linear-gradient(180deg,rgba(0,0,0,0) 0 23px,rgba(79,120,200,.16) 23px 24px);border:3px solid #000;border-radius:2px 6px 6px 2px;box-shadow:0 0 0 6px #c8102e,0 0 0 9px #000,7px 7px 0 9px #000}' +
      '.gb-top{display:flex;align-items:center;gap:10px;flex-wrap:nowrap;padding:0}.gb-dood{width:48px;height:40px;image-rendering:pixelated;flex:0 0 auto}.gb-hd{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}' +
      '.gb-title{font-family:var(--meme,"Bangers"),Impact,cursive;font-weight:400;font-size:clamp(22px,4.2vw,32px);letter-spacing:1px;line-height:1;color:#c8102e;text-shadow:2px 2px 0 #ffd166,3px 3px 0 #000}' +
      '.gb-x{flex:0 0 auto;align-self:flex-start;min-height:40px;padding:4px 10px;font-family:"Press Start 2P",monospace;font-size:9px;background:#2a1530;color:#ffd1ec;border:2px solid #000;box-shadow:2px 2px 0 #000;cursor:pointer}.gb-x:hover,.gb-x:focus-visible{background:#c8102e;color:#fff}.gb-x:active{transform:translate(2px,2px);box-shadow:none}' +
      '.gb-sub{font-size:12px;color:#6a4a5a}.gb-stats{display:flex;flex-wrap:wrap;gap:6px 8px;margin:10px 0 6px}.gb-stk{display:inline-flex;align-items:baseline;gap:4px;padding:2px 8px;background:#fff;border:2px solid #000;border-radius:12px;box-shadow:2px 2px 0 #000;font-size:12px;white-space:nowrap;transform:rotate(-1.2deg)}.gb-stk:nth-child(even){transform:rotate(1deg)}.gb-stk-new{background:#ffeb3b}' +
      '.gb-spread{display:grid;grid-template-columns:minmax(0,1fr)}.gb-wide .gb-spread{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.gb-page{min-width:0}' +
      '.gb-wide .gb-page:first-child{padding-right:14px;border-right:2px solid #cdb88a;box-shadow:inset -16px 0 14px -14px rgba(70,35,10,.35)}.gb-wide .gb-page+.gb-page{padding-left:14px;box-shadow:inset 16px 0 14px -14px rgba(70,35,10,.35)}' +
      '.gb-sec{margin:8px 0 4px;font-weight:700;color:#2a1530;border-bottom:2px solid #2a1530}.gb-sec small{font-weight:400;color:#6a4a5a}' +
      '.motel-book .gb-row{flex-direction:row;gap:8px;align-items:center;position:relative;padding:5px 4px;border-bottom:2px dashed #d3c19a}.motel-book .gb-page>.gb-row:last-child{border-bottom:0}' +
      '.gb-gold{background:linear-gradient(90deg,rgba(255,200,60,.38),rgba(255,200,60,0) 75%)}.gb-isnew{background:linear-gradient(90deg,rgba(255,235,59,.45),rgba(255,235,59,0) 80%)}' +
      '.gb-pics{display:flex;align-items:center;gap:3px;flex:0 0 auto}.gb-fr{width:32px;height:32px;display:inline-block;flex:0 0 auto;border:2px solid #000;background:#1a2b4a;overflow:hidden;vertical-align:middle}.gb-fr canvas:not(.lkx){display:block;width:100%!important;height:100%!important;max-width:none!important;image-rendering:pixelated}' +
      '.gb-big{width:48px;height:48px;border-width:3px;box-shadow:3px 3px 0 #000}.gb-q{color:#fff;text-align:center;line-height:28px}.gb-big.gb-q{line-height:42px}.gb-op{font-weight:700;color:#c8102e;font-size:13px}.gb-arw{margin:0 2px}' +
      '.gb-kidpic{position:relative;display:inline-block;margin-right:22px}.gb-stamp{position:absolute;left:50%;bottom:-9px;transform:translateX(-50%) rotate(-9deg);font-family:var(--meme,"Bangers"),Impact,cursive;font-weight:400;font-size:12px;letter-spacing:1px;line-height:1.15;padding:0 3px;border:2px solid currentColor;border-radius:3px;background:rgba(255,248,225,.93);white-space:nowrap;pointer-events:none}' +
      '.gb-st-first{color:#c8102e}.gb-st-lucky{color:#1f8a4c}.gb-st-god{color:#8a2be2}.gb-st-rare{color:#2e5aa8}.gb-st-hyb{color:#7a2a8a}' +
      '.gb-new{position:absolute;top:4px;right:2px;z-index:1;background:#ffeb3b;color:#000;font:8px "Press Start 2P",monospace;padding:3px 5px;border:2px solid #000;box-shadow:2px 2px 0 #000;transform:rotate(6deg)}' +
      '.gb-txt{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}.gb-kid{font-size:14px;font-weight:700;padding-right:40px}.gb-kid .pill.tier{font-size:11px}.gb-kid a,.gb-main a{color:#2e5aa8}.gb-main{font-size:13px}.gb-hyb{font-size:12px;font-weight:700;color:#7a2a8a;white-space:nowrap}.gb-meta{font-size:12px;color:#6a6a6a}' +
      '.gb-hand{font-family:var(--comic,"Comic Neue"),"Comic Sans MS",cursive;font-weight:700;font-style:normal;color:#1f4fa8;font-size:12.5px;line-height:1.2}.gb-acts{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px}#motelBook .gb-act{display:inline-flex;align-items:center;width:auto;min-width:0;max-width:100%;margin:0;min-height:38px;padding:3px 10px;border:2px solid #000;border-radius:3px;box-shadow:2px 2px 0 #000;background:#4fd18b;color:#111a14;font:700 13px/1.2 var(--comic,"Comic Neue"),"Comic Sans MS",sans-serif;letter-spacing:0;text-transform:none;cursor:pointer}#motelBook .gb-act:hover,#motelBook .gb-act:focus-visible{filter:brightness(1.08)}#motelBook .gb-act:active{transform:translate(2px,2px);box-shadow:none}#motelBook .gb-feed{background:#ffd166}.gb-act[disabled]{opacity:.55;cursor:not-allowed;box-shadow:none;transform:none}.gb-why{font-size:11.5px;color:#2a3a2e;flex-basis:100%}.gb-trophy .gb-plaque{flex:0 0 auto;font:9px "Press Start 2P",monospace;background:#2a1530;color:#ffd166;padding:4px 5px;border:2px solid #000;box-shadow:2px 2px 0 #000}.gb-trophy .gb-big{box-shadow:0 0 0 3px #ffd166,3px 3px 0 3px #000}.gb-trophy .gb-kidpic{margin:0 6px 0 4px}.gb-wallnote{margin:2px 0 6px}.gb-page>.gb-note{margin-top:8px}.gb-empty{font-style:italic;color:#6a4a5a}.gb-end{text-align:center;padding-top:30px}' +
      '.gb-post{margin:4px 0 8px;padding:6px 8px;background:#ffd6ea;border:2px solid #000;box-shadow:3px 3px 0 #000;transform:rotate(-.6deg)}.gb-post>b{font-size:13px}.motel-book .gb-post .gb-row{border-bottom:0;padding:4px 0}' +
      '.gb-reg .gb-medal{font-size:20px;width:30px;text-align:center;flex:0 0 auto}.gb-me{background:rgba(79,209,139,.25)}' +
      '.motel-book .gb-pg{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:10px;margin-top:10px;padding-top:8px;border-top:2px solid #cdb88a}.gb-pgn{font:9px "Press Start 2P",monospace;color:#2a1530}.motel-book .gb-pg .pk-arr{min-height:40px;min-width:44px}' +
      '.gb-first{min-height:40px;padding:4px 10px;background:#f5efe0;color:#2a1530;border:2px solid #000;box-shadow:2px 2px 0 #000;font:700 13px var(--comic,"Comic Neue"),sans-serif;cursor:pointer}' +
      '.motel-book .gb.gb-cover{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}.gb-open{display:flex;align-items:center;gap:10px;min-height:58px;padding:8px 16px 8px 20px;background:#c8102e;color:#fff;border:3px solid #000;border-radius:3px 10px 10px 3px;box-shadow:inset 9px 0 0 #7a0a1c,inset 11px 0 0 #000,4px 4px 0 #000;cursor:pointer;font:inherit;position:relative}' +
      '.gb-open .gb-title{color:#ffd166;font-size:24px;text-shadow:2px 2px 0 #000}.gb-ct{display:flex;flex-direction:column;align-items:flex-start;gap:3px}.gb-ot{font-family:"Press Start 2P",monospace;font-size:9px}.gb-open:hover,.gb-open:focus-visible{filter:brightness(1.12)}.gb-open:active{transform:translate(2px,2px);box-shadow:inset 9px 0 0 #7a0a1c,inset 11px 0 0 #000}' +
      '.gb-cover>.gb-sub{color:#e4d4ec}.gb-newb{position:absolute;top:-10px;right:-10px;background:#ffeb3b;color:#000;font:8px "Press Start 2P",monospace;padding:4px 6px;border:2px solid #000;box-shadow:2px 2px 0 #000;transform:rotate(8deg)}' +
      '@media (prefers-reduced-motion:no-preference){.gb-paper .gb-stamp{animation:gbSlam .42s steps(4,end) both}.gb-paper .gb-row:nth-child(2) .gb-stamp{animation-delay:.08s}.gb-paper .gb-row:nth-child(3) .gb-stamp{animation-delay:.16s}.gb-paper .gb-row:nth-child(4) .gb-stamp{animation-delay:.24s}.gb-newb,.gb-stk-new{animation:gbBob 1.2s steps(2,end) infinite}}' +
      '@keyframes gbSlam{0%{opacity:0;transform:translateX(-50%) rotate(-24deg) scale(2.4)}70%{opacity:1;transform:translateX(-50%) rotate(-7deg) scale(.88)}100%{opacity:1;transform:translateX(-50%) rotate(-9deg) scale(1)}}@keyframes gbBob{50%{translate:0 -2px}}' +
      '@media (max-width:520px){.motel-book .gb{margin:10px 9px 14px}.gb-paper{padding:10px 8px}.gb-dood{width:36px;height:30px}.motel-book .gb-row.gb-stay{align-items:flex-start;gap:6px}.gb-stay .gb-fr{width:24px;height:24px;border-width:2px}.gb-stay .gb-fr.gb-big{width:42px;height:42px}.gb-stay .gb-q{line-height:20px;font-size:11px}.gb-stay .gb-big.gb-q{line-height:36px}.gb-stay .gb-pics{gap:2px}.gb-stay .gb-op{font-size:11px}.gb-stay .gb-arw{margin:0}.gb-stay .gb-kidpic{margin-right:4px}.gb-stay .gb-stamp{font-size:10px;bottom:-8px}.gb-kid{padding-right:40px;font-size:13px}.gb-main{font-size:12.5px}.gb-tab{padding:6px 8px;font-size:12px}.gb-tab small{display:none}.gb-x{padding:4px 8px}.mg-cap{font-size:13px}}';
    (document.head || document.documentElement).appendChild(gs); }
  if (typeof document !== 'undefined' && !document.getElementById('epCss')) { var es = document.createElement('style'); es.id = 'epCss';
    es.textContent = '.bk-sent{margin:6px 0;padding:8px;border:2px solid #000;background:#2a1530;color:#ffd1ec;font-size:14px;box-shadow:3px 3px 0 #000;overflow-wrap:anywhere}.bk-sent a{color:#9fe8ff}' +
      '.eggpop{position:fixed;inset:0;z-index:9000;background:rgba(10,6,20,.72);display:flex;align-items:center;justify-content:center;padding:12px}.ep-box{max-width:340px;width:100%;text-align:center;border:3px solid #000;background:#2a1530;color:#fff;padding:12px;box-shadow:4px 4px 0 #000;font-size:14px}' +
      '.ep-h{display:block;font-family:"Press Start 2P",monospace;font-size:14px;color:#ff9ad5;margin:4px 0}.ep-sp canvas{width:96px;height:96px;image-rendering:pixelated}.ep-nm{font-weight:700;font-size:16px}.ep-sc{color:#ffd166;white-space:nowrap}.ep-fx{font-size:18px;letter-spacing:4px}' +
      '.eggpop:not(.rm) .ep-fx{animation:epb .6s steps(3) 4}.eggpop:not(.rm) .ep-sp{display:inline-block;animation:epw .5s steps(2) 5}@keyframes epb{50%{transform:translateY(-6px)}}@keyframes epw{50%{transform:rotate(6deg)}}@media (prefers-reduced-motion:reduce){.eggpop .ep-fx,.eggpop .ep-sp{animation:none!important}}';
    (document.head || document.documentElement).appendChild(es); }
  function checkedIn(a, b) { S.fresh = [String(a), String(b)].sort().join(':'); if (window.V2Sfx) V2Sfx.creak(); S.bubble = 'Keys out. Door opens when both are in.'; S.lt = performance.now(); }
  /* living-scenes (Nov 22 2026): paint the motel the moment the page opens (Gooby at the desk, the pool, the rooms), before the chain is read.
   * render(w) takes over the same canvas when the world arrives. */
  function early() { if (S.c || !placeOn()) return; var box = document.getElementById('motelScene'); if (!box || box.querySelector('canvas')) return;
    box.innerHTML = '<canvas width="' + W + '" height="' + H + '" role="img" aria-label="Gooby\u2019s No-Tail Motel at night: Gooby at the desk, the rooms and the gene pool"></canvas>'; var c = box.querySelector('canvas');
    S.c = c; S.x = c.getContext('2d'); c.dataset.gb = '1'; c.addEventListener('click', G.click); c.addEventListener('mousemove', G.move);
    if (window.V2Sharp) S.k = V2Sharp.fit(c, W, H); draw(performance.now()); kick(); }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', early); else setTimeout(early, 0); }
  window.V2Motel = { drawGooby: dog, neon: neon, render: render, book: book, NOTES: NOTES, odds: odds, checkedIn: checkedIn, celebrate: celebrate, eggPop: eggPop, LINES: LINES, picker: picker, placeOn: placeOn, bredKids: bredKids, _state: function () { return S; }, splash: splash };
})();
