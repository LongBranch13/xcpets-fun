/* ⚛️ THE KEKAFAB screen: Fusion + Fission (Jake Dec 16 2026: "I like the idea of pet fusion", "We could have fission too",
 * "We need a place like elons terafab with a particle accelerator", "Build it"). UI only: the rules are pet:fusion:A:B:C and
 * pet:fission:ID in js/v2-rules.js (ACTIVATE_FAB_BLOCK, V2Rules.fabFuseWhy / fabFusePreview / fabFusePlan / fabFissionWhy / fabFissionPlan / fabFuseGroups /
 * fabFissionList). The Fab is a place like the Meat Grinder: 🗺️ Places → ⚛️ The Kekafab opens play.html#kekafab, which opens this screen once My
 * Pets has loaded (a ⚛️ Kekafab button sits next to 🥩 Meat Grinder too). ?fab=preview shows it before the Fab opens, read-only.
 * The screen: the particle accelerator (a pixel ring on a canvas) with the picked pets waiting at the injectors, two modes:
 *   ⚛️ FUSION: your groups of 3+ same species + same rarity pets; tap a group, then tap pets to change the three (the first picked stays and
 *     levels up, the others are used up); the result card shows the new rarity, each stat (best of the three + the rarity step) and power.
 *   💥 FISSION: your Uncommon / Rare / Legendary pets; tap one: it splits into 3 fresh eggs one rarity down.
 * The FIRE button spins the ring up (pets orbit faster and faster, then collide / split, about 3 s), then the usual sign sheet opens
 * (V2UI.confirmPlans). The game never signs. Pets that would be used up go through V2SacGuard first like the Grinder.
 * Which pets are mine = V2Own.ownerPets(w, me) (never a walk of the whole world in a tap). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var NF = new Intl.NumberFormat('en-US');
  function fmt(n) { return NF.format(Number(n) || 0); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var HASH = '#kekafab'; /* play.html#kekafab (a bare hash 'fab' reads as a colour to the palette check) */
  var PREVIEW = /[?&]fab=preview/.test(location.search);
  var RM = false; try { RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { }
  function D() { return window.__demo; } function V() { return window.V2Rules || {}; } function U() { return window.V2UI || {}; }
  function me() { return window.V2Mock && V2Mock.ME; }
  function tipB(w) { return ((w && w.tip) || 0) + 1; }
  function open_(w) { var v = V(); return !!(v.fabOn && v.fabOn(tipB(w))); }
  function viewOnly() { return !!(U().viewOnly && U().viewOnly()); }
  function sfx(k, a) { try { if (window.V2Sfx && V2Sfx[k]) V2Sfx[k](a); } catch (e) { } }
  var T = ['Common', 'Uncommon', 'Rare', 'Legendary'], TC = ['#c9c9c9', '#7be07b', '#5ab4ff', '#ffd166'], SK = ['vigor', 'spark', 'grit', 'zoom', 'luck'], SL = ['Vigor', 'Spark', 'Grit', 'Zoom', 'Luck'];
  function spName(sp) { var v = V(); try { if (v.speciesLabel) return v.speciesLabel(sp); } catch (e) { } return String(sp || '?').replace(/^./, function (c) { return c.toUpperCase(); }); }
  function pw(p) { var s = (p && p.stats) || {}; return SK.reduce(function (a, k) { return a + (s[k] || 0); }, 0); }
  function myPets(w) { var a = me(); if (!a || !w) return []; try { if (window.V2Own && V2Own.ownerPets) return V2Own.ownerPets(w, a) || []; } catch (e) { } return []; }
  function ice(p) { return !!(p && p.season); }

  function css() { if ($('fabCss')) return; var s = document.createElement('style'); s.id = 'fabCss';
    s.textContent = '.fab-bg{position:fixed;inset:0;z-index:10050;background:rgba(3,6,14,.88);display:flex;align-items:center;justify-content:center;padding:10px}' +
      '.fab{position:relative;width:100%;max-width:880px;max-height:96vh;overflow:auto;background:#0b1020;color:#e8f5ec;border:3px solid #000;box-shadow:0 0 0 3px #9fe8ff,7px 7px 0 #000;padding:14px;font-family:"Comic Neue","Comic Sans MS",sans-serif;box-sizing:border-box}' +
      '.fab h3{margin:0;font-family:Bangers,Impact,sans-serif;font-weight:400;font-size:40px;line-height:.95;letter-spacing:2px;color:#9fe8ff;text-shadow:3px 3px 0 #000}.fab h3 small{display:block;font-size:.42em;color:#ffd166;letter-spacing:1px}' +
      '.fab-sub{margin:4px 0 10px;font-size:15px}.fab-x{position:absolute;top:10px;right:10px;width:36px;height:36px;font:700 20px sans-serif;color:#e8f5ec;background:#18221b;border:3px solid #000;box-shadow:2px 2px 0 #000;cursor:pointer;line-height:1}' +
      '.fab-cols{display:block}@media (min-width:760px){.fab-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}}' +
      '.fab-ring{display:block;width:100%;height:auto;image-rendering:pixelated;border:3px solid #000;box-shadow:0 0 0 3px #2a3a2e,5px 5px 0 #000;background:#0d1117;margin:6px 0 10px}' +
      '.fab-tabs{display:flex;gap:6px;margin:0 0 8px}.fab-tabs button{flex:1;font:700 15px "Comic Neue",sans-serif;padding:8px;border:3px solid #000;background:#18221b;color:#e8f5ec;cursor:pointer;box-shadow:2px 2px 0 #000}' +
      '.fab-tabs button[aria-pressed="true"]{background:#9fe8ff;color:#0d1117}' +
      '.fab-box{border:2px solid #000;background:#18221b;padding:8px 10px;margin:8px 0;font-size:14px}.fab-small{font-size:13px;opacity:.88}' +
      '.fab-list{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;max-height:260px;overflow:auto}' +
      '.fab-grp,.fab-pet{display:flex;align-items:center;gap:6px;border:2px solid #000;background:#18221b;color:#e8f5ec;padding:4px 8px 4px 4px;cursor:pointer;font:700 13px "Comic Neue",sans-serif;box-shadow:2px 2px 0 #000}' +
      '.fab-grp[aria-pressed="true"],.fab-pet[aria-pressed="true"]{background:#2a3a2e;box-shadow:0 0 0 2px #9fe8ff,2px 2px 0 #000}.fab-pet .fab-k{font:9px "Press Start 2P",monospace;color:#ffd166}' +
      '.fab-grp canvas,.fab-pet canvas{width:34px;height:34px;image-rendering:pixelated;border:2px solid #000;background:#0f0d1e}' +
      '.fab-out{display:grid;grid-template-columns:auto 1fr;gap:8px;align-items:center}.fab-out canvas{width:72px;height:72px;image-rendering:pixelated;border:3px solid #000;background:#0f0d1e}' +
      '.fab-st{width:100%;border-collapse:collapse;font-size:13px}.fab-st td{padding:1px 4px}.fab-st td:last-child{text-align:right;color:#7be07b;font-weight:700}' +
      '.fab-go{display:block;width:100%;margin:10px 0 0;font:400 30px Bangers,Impact,sans-serif;letter-spacing:2px;padding:8px;border:3px solid #000;background:#9fe8ff;color:#0d1117;box-shadow:4px 4px 0 #000;cursor:pointer}' +
      '.fab-go[disabled]{opacity:.45;cursor:not-allowed}.fab-no{display:block;margin:8px auto 0;background:none;border:0;color:#e8f5ec;text-decoration:underline;cursor:pointer;font:700 14px "Comic Neue",sans-serif}';
    document.head.appendChild(s); }
  function sprite(c, p, w) { try { if (window.V2Render && V2Render.lazy && V2Render.petFrames) V2Render.lazy(c, function () { return V2Render.petFrames(p, w); }, true); } catch (e) { } }
  function paintSprites(box, w) { box.querySelectorAll('[data-fp]').forEach(function (c) { var p = w.byId[c.getAttribute('data-fp')]; if (p) sprite(c, p, w); }); }

  /* ---- the accelerator (display only): a pixel ring with magnets; pets wait at the injectors; FIRE spins them up and smashes them ---- */
  var RING = { cx: 160, cy: 92, r: 62 };
  function ringScene(c, w, ids, mode, t, phase) { var x = c.getContext('2d'), W = 320, H = 180, i; x.imageSmoothingEnabled = false;
    x.fillStyle = '#0d1117'; x.fillRect(0, 0, W, H);
    for (i = 0; i < 60; i++) { var sx = (i * 53) % W, sy = (i * 97) % H; x.fillStyle = i % 7 ? '#2a3a2e' : '#33d6ff'; x.fillRect(sx, sy, 1, 1); }
    /* fab floor + sign */
    x.fillStyle = '#1a0d1f'; x.fillRect(0, 150, W, 30); x.fillStyle = '#000'; x.fillRect(0, 150, W, 2);
    for (i = 0; i < W; i += 16) { x.fillStyle = '#2a3a2e'; x.fillRect(i, 158, 10, 2); }
    x.font = '8px "Press Start 2P",monospace'; x.fillStyle = '#ffd166'; x.fillText('KEKAFAB', 6, 14); x.fillStyle = '#9fe8ff'; x.fillText(mode === 'fission' ? 'FISSION' : 'FUSION', W - 70, 14);
    /* the ring: thick pipe with magnets, the beam glows brighter as it spins up */
    var spin = phase === 'fire' ? Math.min(1, t / 2200) : 0.15, glow = phase === 'fire' ? 0.35 + 0.65 * spin : 0.3 + 0.1 * Math.sin(t / 400);
    for (i = 0; i < 360; i += 2) { var a = i * Math.PI / 180, px = RING.cx + Math.cos(a) * RING.r, py = RING.cy + Math.sin(a) * RING.r * 0.62;
      x.fillStyle = '#000'; x.fillRect(Math.round(px) - 4, Math.round(py) - 4, 8, 8); x.fillStyle = '#2a3a2e'; x.fillRect(Math.round(px) - 3, Math.round(py) - 3, 6, 6); }
    for (i = 0; i < 12; i++) { var m = i * Math.PI / 6, mx = RING.cx + Math.cos(m) * RING.r, my = RING.cy + Math.sin(m) * RING.r * 0.62;
      x.fillStyle = '#000'; x.fillRect(Math.round(mx) - 5, Math.round(my) - 6, 10, 12); x.fillStyle = i % 2 ? '#ff4d4d' : '#4f9dff'; x.fillRect(Math.round(mx) - 4, Math.round(my) - 5, 8, 10); }
    x.globalAlpha = glow; x.fillStyle = '#9fe8ff';
    var head = (t / (phase === 'fire' ? 90 - 70 * spin : 260)) % (Math.PI * 2);
    for (i = 0; i < 26; i++) { var b = head - i * 0.08, bx = RING.cx + Math.cos(b) * RING.r, by = RING.cy + Math.sin(b) * RING.r * 0.62; x.globalAlpha = glow * (1 - i / 26); x.fillRect(Math.round(bx) - 2, Math.round(by) - 2, 4, 4); }
    x.globalAlpha = 1;
    /* the core in the middle */
    x.fillStyle = '#000'; x.fillRect(RING.cx - 14, RING.cy - 10, 28, 20); x.fillStyle = phase === 'boom' ? '#fff' : '#2a3a2e'; x.fillRect(RING.cx - 12, RING.cy - 8, 24, 16);
    return x; }
  function petAt(x, img, px, py, sz) { if (!img) { x.fillStyle = '#9fe8ff'; x.fillRect(px - 3, py - 3, 6, 6); return; } try { x.drawImage(img, Math.round(px - sz / 2), Math.round(py - sz / 2), sz, sz); } catch (e) { } }
  function frameOf(p, w) { try { var f = V2Render.petFrames(p, w); var fr = f && (f[0] || f); if (!fr) return null; if (fr.width && fr.data) { var c = document.createElement('canvas'); c.width = fr.width; c.height = fr.height; c.getContext('2d').putImageData(fr, 0, 0); return c; } return fr; } catch (e) { return null; } }
  var anim = 0;
  function stopAnim() { if (anim) cancelAnimationFrame(anim); anim = 0; }
  /** run the ring: phase 'idle' (pets parked at injectors) or 'fire' (spin up, collide, flash). done() after the flash. */
  function runRing(c, w, ids, mode, phase, done) { stopAnim(); var imgs = ids.map(function (id) { var cv = bg && bg.querySelector('canvas[data-fp="' + id + '"]'); return cv || (w.byId[id] ? frameOf(w.byId[id], w) : null); }) /* the pet pictures the screen already drew */, t0 = performance.now(), fired = false;
    function step(now) { if (!c.isConnected) { stopAnim(); return; } var t = now - t0, x = ringScene(c, w, ids, mode, t, phase === 'fire' && t > 2600 ? 'boom' : phase), n = imgs.length, i;
      if (phase === 'idle' || RM) { for (i = 0; i < n; i++) { var ia = (mode === 'fission' ? -Math.PI / 2 : -Math.PI / 2 + i * 2 * Math.PI / n), ix = mode === 'fission' ? RING.cx : RING.cx + Math.cos(ia) * RING.r, iy = mode === 'fission' ? RING.cy : RING.cy + Math.sin(ia) * RING.r * 0.62; petAt(x, imgs[i], ix, iy - 4, 24); } }
      else if (t < 2600) { var sp = Math.min(1, t / 2200), ang = (t / 1000) * (2 + 14 * sp * sp);
        if (mode === 'fission') { petAt(x, imgs[0], RING.cx + (Math.random() - .5) * 4 * sp, RING.cy - 4, 24); var hx = RING.cx + Math.cos(ang) * RING.r, hy = RING.cy + Math.sin(ang) * RING.r * 0.62; x.fillStyle = '#ffd166'; x.fillRect(Math.round(hx) - 3, Math.round(hy) - 3, 6, 6); }
        else for (i = 0; i < n; i++) { var a = ang + i * 2 * Math.PI / n, rr = RING.r * (1 - 0.85 * Math.max(0, (t - 1700) / 900)); petAt(x, imgs[i], RING.cx + Math.cos(a) * rr, RING.cy + Math.sin(a) * rr * 0.62 - 4, 20); } }
      else { var k = Math.min(1, (t - 2600) / 700); x.globalAlpha = 1 - k; x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 180); x.globalAlpha = 1;
        if (mode === 'fission') for (i = 0; i < 3; i++) { var ea = -Math.PI / 2 + i * 2 * Math.PI / 3, ed = 18 + 40 * k; egg(x, RING.cx + Math.cos(ea) * ed, RING.cy + Math.sin(ea) * ed * 0.7); }
        else { petAt(x, imgs[0], RING.cx, RING.cy - 4, 24 + 16 * k); }
        x.font = '12px Bangers,Impact,sans-serif'; x.fillStyle = '#ffd166'; x.fillText(mode === 'fission' ? 'KA-SPLIT!' : 'KA-FUSE!', RING.cx - 26, 40);
        if (!fired) { fired = true; sfx(mode === 'fission' ? 'crack' : 'reveal', 3); } if (t > 3400) { stopAnim(); if (done) done(); return; } }
      anim = requestAnimationFrame(step); }
    anim = requestAnimationFrame(step); }
  function egg(x, px, py) { x.fillStyle = '#000'; x.fillRect(Math.round(px) - 6, Math.round(py) - 8, 12, 16); x.fillStyle = '#e8f5ec'; x.fillRect(Math.round(px) - 5, Math.round(py) - 7, 10, 14); x.fillStyle = '#9fe8ff'; x.fillRect(Math.round(px) - 3, Math.round(py) - 4, 3, 4); }

  /* the wallet's groups + split list, worked out once per world stamp (a giant wallet: one pass when the screen opens, never one per tap) */
  var LC = { k: null };
  function lists(w, a, b, mine) { var v = V(), k = [a, b, mine.length, window.V2Own && V2Own.stamp ? V2Own.stamp(w, a) : ''].join('|');
    if (LC.w !== w || LC.k !== k) LC = { w: w, k: k, groups: a ? v.fabFuseGroups(w, a, b, mine) : [], splits: a ? v.fabFissionList(w, a, b, mine) : [] }; return LC; }
  var bg = null, MODE = 'fusion', PICK = { key: null, ids: [] }, SPLIT = null;
  function close() { stopAnim(); if (bg) bg.remove(); bg = null; document.removeEventListener('keydown', onKey);
    if (location.hash === HASH) try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function shell() { css(); var keep = bg; if (keep) { stopAnim(); keep.remove(); } bg = document.createElement('div'); bg.className = 'fab-bg'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-labelledby', 'fabT');
    bg.innerHTML = '<div class="fab"></div>'; document.body.appendChild(bg); bg.onclick = function (e) { if (e.target === bg) close(); }; if (!keep) document.addEventListener('keydown', onKey); return bg.querySelector('.fab'); }

  function petBtn(p, on, k) { return '<button type="button" class="fab-pet" data-pid="' + p.id + '" aria-pressed="' + !!on + '"><canvas width="32" height="32" data-fp="' + p.id + '"></canvas><span>#' + p.id + ' ' + esc(p.name || spName(p.species)) +
    '<br><span class="fab-small" style="color:' + TC[p.tier | 0] + '">' + T[p.tier | 0] + (ice(p) ? ' ❄️' : '') + ' · ⚡' + pw(p) + (p.hd ? ' · 🗑️' : '') + '</span></span>' + (k ? '<span class="fab-k">' + k + '</span>' : '') + '</button>'; }

  /* the 3 picked for the player: the rules never let a discarded pet be the one that stays (it can be fuel), so the first pet that isn't discarded stays */
  function pick3(w, g) { var s = g.ids.filter(function (id) { return !w.byId[id].hd; })[0]; if (s == null) s = g.ids[0]; return [s].concat(g.ids.filter(function (id) { return id !== s; }).slice(0, 2)); }
  function open() { var d = D(), v = V(); if (!d || !d.world || !v.fabFuseGroups) return; var w = d.world(), a = me(), b = tipB(w), on = open_(w), box = shell();
    var mine = a ? myPets(w) : [], L2 = lists(w, a, b, mine), groups = L2.groups, splits = L2.splits /* before the gate: a read-only look (the Places link works from day one) */, cost = v.fabCost ? v.fabCost(w, b) : 69;
    if (MODE === 'fusion') { var g = groups.filter(function (x) { return x.species + ':' + x.tier === PICK.key; })[0];
      if (!g && groups.length) { g = groups.filter(function (x) { return !w.byId[pick3(w, x)[0]].hd; })[0] || groups[0]; PICK = { key: g.species + ':' + g.tier, ids: pick3(w, g) }; }
      if (g) PICK.ids = PICK.ids.filter(function (id) { return g.ids.indexOf(id) >= 0; }); else PICK = { key: null, ids: [] }; }
    if (MODE === 'fission' && splits.indexOf(SPLIT) < 0) SPLIT = null; /* never picked for the player: splitting uses a pet up */
    var ids = MODE === 'fusion' ? PICK.ids.slice() : SPLIT != null ? [SPLIT] : [];
    var why = !a ? 'Connect your wallet to use the Kekafab.' : MODE === 'fusion' ? (ids.length === 3 ? v.fabFuseWhy(w, a, ids, b) : groups.length ? 'Pick 3 pets of the group.' : 'You need 3 living pets of the same species and the same rarity (Common, Uncommon or Rare).') : (SPLIT != null ? v.fabFissionWhy(w, a, SPLIT, b) : splits.length ? 'Tap the pet to split.' : 'You need an Uncommon, Rare or Legendary pet to split.');
    var can = on && !why && !viewOnly() && !PREVIEW;
    var left = '<canvas class="fab-ring" id="fabRing" width="320" height="180" role="img" aria-label="The Kekafab particle accelerator: a glowing ring of magnets with your pets at the injectors"></canvas>' +
      '<div class="fab-tabs"><button type="button" data-fm="fuse" aria-pressed="' + (MODE === 'fusion') + '">⚛️ Fusion: 3 → 1</button><button type="button" data-fm="fission" aria-pressed="' + (MODE === 'fission') + '">💥 Fission: 1 → 3</button></div>';
    var out = '';
    if (MODE === 'fusion' && ids.length === 3 && !why) { var pv = v.fabFusePreview(w, ids), A0 = w.byId[ids[0]];
      out = '<div class="fab-box"><div class="fab-out"><canvas width="32" height="32" data-fp="' + A0.id + '"></canvas><div><b style="color:' + TC[pv.tier] + '">#' + A0.id + ' ' + esc(A0.name || spName(A0.species)) + ' becomes ' + T[pv.tier] + (pv.season ? ' ❄️ Ice' : '') + '</b>' +
        '<br><span class="fab-small">Power ⚡' + pw(A0) + ' → <b style="color:#7be07b">⚡' + pv.power + '</b> · keeps its number, name, look and gear</span></div></div>' +
        '<table class="fab-st">' + SK.map(function (k, i) { return '<tr><td>' + SL[i] + '</td><td class="fab-small">' + ids.map(function (id) { return (w.byId[id].stats || {})[k] || 0; }).join(' / ') + ' → best + ' + pv.up + '</td><td>' + pv.stats[k] + '</td></tr>'; }).join('') + '</table>' +
        '<p class="fab-small" style="margin:6px 0 0">#' + ids.slice(1).join(' and #') + ' go into the ring and are used up (their gear goes back to your bag).</p></div>'; }
    if (MODE === 'fission' && SPLIT != null && !why) { var P = w.byId[SPLIT];
      out = '<div class="fab-box"><div class="fab-out"><canvas width="32" height="32" data-fp="' + P.id + '"></canvas><div><b>#' + P.id + ' ' + esc(P.name || spName(P.species)) + ' splits into 3 ' + T[(P.tier | 0) - 1] + ' eggs' + (ice(P) ? ' ❄️' : '') + '</b>' +
        '<br><span class="fab-small">Fresh pets of any species, new stats, hatched like normal eggs. #' + P.id + ' is used up (its gear goes back to your bag).</span></div></div></div>'; }
    var right;
    if (MODE === 'fusion') right = '<div class="fab-box"><b>YOUR GROUPS</b> <span class="fab-small">(same species + same rarity, 3 or more)</span><div class="fab-list">' +
        (groups.length ? groups.slice(0, 40).map(function (g) { var k = g.species + ':' + g.tier; return '<button type="button" class="fab-grp" data-gk="' + k + '" aria-pressed="' + (k === PICK.key) + '"><canvas width="32" height="32" data-fp="' + g.ids[0] + '"></canvas><span style="color:' + TC[g.tier] + '">' + T[g.tier] + ' ' + esc(spName(g.species)) + ' ×' + g.ids.length + '</span></button>'; }).join('') : '<span class="fab-small">No group of 3 yet.</span>') + '</div>' +
        (PICK.key ? '<b>PICK 3</b> <span class="fab-small">The first one picked stays and levels up.</span><div class="fab-list">' + (groups.filter(function (g) { return g.species + ':' + g.tier === PICK.key; })[0] || { ids: [] }).ids.slice(0, 60).map(function (id) { var i = PICK.ids.indexOf(id); return petBtn(w.byId[id], i >= 0, i === 0 ? 'STAYS' : i > 0 ? 'FUEL' : ''); }).join('') + '</div>' : '') + '</div>';
    else right = '<div class="fab-box"><b>PICK A PET TO SPLIT</b> <span class="fab-small">(Uncommon, Rare or Legendary)</span><div class="fab-list">' + (splits.length ? splits.slice(0, 60).map(function (id) { return petBtn(w.byId[id], id === SPLIT, ''); }).join('') : '<span class="fab-small">Nothing to split.</span>') + '</div></div>';
    box.innerHTML = '<button type="button" class="fab-x" aria-label="Close">✕</button><h3 id="fabT">THE KEKAFAB<small>PARTICLE ACCELERATOR · EST. BLOCK ' + (v.fabGate && v.fabGate() ? fmt(v.fabGate()) : '???') + '</small></h3>' +
      '<p class="fab-sub">' + (MODE === 'fusion' ? 'Smash 3 matching pets into 1 pet a rarity up, with the best stats of all three.' : 'Split 1 pet into 3 fresh eggs a rarity down.') + '</p>' +
      '<div class="fab-cols"><div>' + left + out + '</div><div>' + right +
      (why ? '<div class="fab-box">' + esc(why) + '</div>' : '') +
      '<button type="button" class="fab-go"' + (can ? '' : ' disabled') + '>' + (!on ? 'OPENS SOON' : (MODE === 'fusion' ? '⚛️ FUSE' : '💥 SPLIT') + ' · ' + fmt(cost) + ' XCPETS') + '</button>' +
      '<p class="fab-small" style="margin:8px 0 0">One burn, the price of one hatch. Used-up pets are gone for good. Mythics, Gods, zombies, 1 of 1s, Wizards and tokenized pets never go in.' + (viewOnly() ? ' View only: nothing can be fused from here.' : '') + (!on ? ' The Kekafab is not open yet: this is a look at what your pets could do.' : '') + '</p>' +
      '<button type="button" class="fab-no">Not now</button></div></div>';
    paintSprites(box, w);
    var ring = $('fabRing'); runRing(ring, w, ids, MODE === 'fusion' ? 'fusion' : 'fission', 'idle');
    /** @type {any} */ (box.querySelector('.fab-x')).onclick = close; /** @type {any} */ (box.querySelector('.fab-no')).onclick = close;
    box.querySelectorAll('[data-fm]').forEach(function (/** @type {any} */ c) { c.onclick = function () { MODE = c.getAttribute('data-fm') === 'fission' ? 'fission' : 'fusion'; sfx('blip'); open(); }; });
    box.querySelectorAll('[data-gk]').forEach(function (/** @type {any} */ c) { c.onclick = function () { var k = c.getAttribute('data-gk'), g = groups.filter(function (x) { return x.species + ':' + x.tier === k; })[0]; PICK = { key: k, ids: g ? pick3(w, g) : [] }; sfx('blip'); open(); }; });
    box.querySelectorAll('[data-pid]').forEach(function (/** @type {any} */ c) { c.onclick = function () { var id = +c.getAttribute('data-pid'); sfx('blip');
      if (MODE === 'fission') { SPLIT = id; return open(); }
      var i = PICK.ids.indexOf(id); if (i >= 0) PICK.ids.splice(i, 1); else { if (PICK.ids.length >= 3) PICK.ids.pop(); PICK.ids.push(id); } open(); }; });
    var go = /** @type {any} */ (box.querySelector('.fab-go'));
    go.onclick = function () { if (!can) return; var cp = d.confirmPlans || U().confirmPlans; if (!cp) return;
      var plan = MODE === 'fusion' ? v.fabFusePlan(w, ids, b) : v.fabFissionPlan(w, SPLIT, b), gone = MODE === 'fusion' ? ids.slice(1) : [SPLIT];
      if (window.V2SacGuard && !go._sg) return V2SacGuard.check({ w: w, ids: gone, me: a, verb: MODE === 'fusion' ? 'use them up in a fusion' : 'split it', all: true,
        allNote: MODE === 'fusion' ? 'To keep one, cancel and pick a different pet.' : 'To keep it, cancel and pick a different pet.', onGo: function () { go._sg = true; try { go.onclick(); } finally { go._sg = false; } } });
      go.disabled = true; sfx('blip');
      runRing(ring, w, ids, MODE === 'fusion' ? 'fusion' : 'fission', 'fire', function () { close();
        cp(MODE === 'fusion' ? '⚛️ Kekafab fusion: #' + ids.join(' + #') : '💥 Kekafab fission: #' + SPLIT, [{ tag: plan.tag, amount: plan.amount, label: plan.label }], function () { if (U().toast) U().toast(MODE === 'fusion' ? '⚛️ Into the ring! Your fused pet levels up when the burn confirms.' : '💥 Into the ring! Your 3 eggs show up when the burn confirms.', 8000); }); }); }; }

  /* play.html#kekafab (🗺️ Places → ⚛️ The Kekafab): open once My Pets has finished loading */
  var wantHash = false;
  function settled(w) { if (!w || w.pending) return false; var pg = w._pages; return !(pg && !w._full && (pg.got || 1) < (pg.pages || 1)); }
  function fromHash(w) { if (!wantHash || bg) return; if (me() && !settled(w)) return; wantHash = false; open(); }
  function place() { var d = D(); if (!d || !d.world) return; var w; try { w = d.world(); } catch (e) { return; } if (!w || !w.pets) return;
    var show = open_(w) || PREVIEW, b = /** @type {any} */ ($('fabOpen'));
    try { fromHash(w); } catch (e) { } /* the Places link opens the screen even before the Fab opens (a read-only look) */
    if (!show) { if (b) b.remove(); return; }
    if (!b) { b = /** @type {any} */ (document.createElement('button')); b.type = 'button'; b.className = 'q'; b.id = 'fabOpen'; b.onclick = open; b.textContent = '⚛️ Kekafab'; b.title = 'Fuse 3 matching pets into 1 a rarity up, or split 1 into 3 eggs'; }
    var mg = $('mgOpen'), care = $('mpcCare'), anc = $('bulkAnchor');
    if (mg && mg.parentNode) { if (b.previousSibling !== mg) mg.parentNode.insertBefore(b, mg.nextSibling); }
    else if (care) { if (b.parentNode !== care) care.appendChild(b); }
    else if (anc && anc.parentNode && b.parentNode !== anc.parentNode) anc.parentNode.insertBefore(b, anc.nextSibling); }
  var tick = /** @type {any} */ (0);
  function onHash() { if (location.hash !== HASH) return; wantHash = true; place();
    clearInterval(tick); var k = 0; tick = setInterval(function () { if (!wantHash || ++k > 120) { clearInterval(tick); return; } place(); }, 1000); }
  function init() { if (!$('bulkAnchor') && !$('petsPanel')) return; place(); setInterval(place, 4000); window.addEventListener('hashchange', onHash); onHash(); }
  window.V2Fab = { open: open, place: place, ringScene: ringScene };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
