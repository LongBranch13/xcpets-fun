/* Gooby's Motel flow (Dec 3 2026, Motel + Spam City audit, proposals 1 and 2; Jake: build all four). Display only: no new burns, no rule change.
 *  1) GOOBY'S PICKS: the Matchmaker's best pairs (V2Matchmaker.suggest, cached per block) sit as swipe cards right under the motel, each with
 *     "Check in this pair" (V2Matchmaker.use: fills the same two guests the picker fills). A "Dip all" row shows while my pets rest (V2Matchmaker.dip).
 *  2) CHECK-IN TRAY: once both guests are picked, the check-in button (#ezBGo, the one real button) is mirrored in a tray pinned to the bottom of
 *     the screen while the real one is scrolled away. The tray's button presses #ezBGo, so every check before signing is the same.
 *  3) REQUEST BADGE: a 💌 count of live breed requests for my pets on the Places menu (Gooby's line) on every game page, opening the desk.
 *  4) YOUR ASKS: my own requests under the desk (waiting with hours left, said yes with the egg, expired with "ask again"). The "they said
 *     YES" moment is the game's own "IT'S AN EGG!" reveal, which already plays for the egg an accepted request brings.
 *  5) PLAIN WORDS: rules reasons on the motel page read as hours, not blocks ("resting, ~5 h left", "this pet already moved this block").
 *  6) PHONE: the motel scene is a short strip on narrow screens, so the picker starts near the top. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function U() { return window.V2UI; }
  function css() { if ($('mfCss')) return; var s = document.createElement('style'); s.id = 'mfCss'; s.textContent =
    '.mf-picks{margin:10px 0 4px}.mf-h{display:flex;justify-content:space-between;align-items:center;gap:8px;font:10px/1.6 "Press Start 2P",monospace;color:#ffd24a;margin:0 0 6px}' +
    '.mf-row{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;padding:2px 2px 6px}.mf-card{scroll-snap-align:start;flex:0 0 220px;min-width:0;border:3px solid #000;background:#2c1f49;color:#f6efe2;padding:8px;display:flex;flex-direction:column;gap:6px;box-shadow:3px 3px 0 #000}' +
    '.mf-goal{font:8px/1.5 "Press Start 2P",monospace;color:#ffd24a}.mf-pair{display:flex;align-items:center;gap:6px}.mf-pair canvas{width:48px;height:48px;image-rendering:pixelated;border:2px solid #000;background:#120b20}.mf-plus{font:22px Bangers,Impact,sans-serif;color:#ff4fa3}' +
    '.mf-nm{font-size:12px;line-height:1.3;min-width:0;overflow-wrap:anywhere}.mf-go{font:18px Bangers,Impact,sans-serif;letter-spacing:1px;border:3px solid #000;box-shadow:2px 2px 0 #000;background:#7df37a;color:#071a07;padding:6px;cursor:pointer}' +
    '.mf-dip{display:flex;justify-content:space-between;align-items:center;gap:8px;border:3px solid #000;background:#10405c;color:#eaf7ff;padding:6px 8px;margin:6px 0;font-size:14px}.mf-dip button{font:16px Bangers,Impact,sans-serif;border:3px solid #000;background:#bfe9ff;color:#06263a;padding:4px 10px;cursor:pointer}' +
    '.mf-tray{position:fixed;left:0;right:0;bottom:0;z-index:60;background:#1b1030;border-top:4px solid #ff4fa3;padding:8px max(12px,env(safe-area-inset-right,0px)) calc(8px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));display:grid;grid-template-columns:auto 1fr;grid-template-areas:"t t" "u g";align-items:center;gap:6px 8px;box-shadow:0 -4px 0 #000}' +
    '.mf-tray[hidden]{display:none}.mf-tray .mf-tl{grid-area:t;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;color:#f6efe2;line-height:1.3}.mf-tray .mf-tl b{font:9px/1.6 "Press Start 2P",monospace;color:#ffd24a;display:inline;margin-right:6px}.mf-tray button{font:20px Bangers,Impact,sans-serif;letter-spacing:1px;border:3px solid #000;box-shadow:3px 3px 0 #000;background:#7df37a;color:#071a07;padding:8px 12px;cursor:pointer;white-space:nowrap;grid-area:g;min-width:0;overflow:hidden;text-overflow:ellipsis}.mf-tray button:disabled{opacity:.5}' +
    '.mf-tray .mf-up{grid-area:u;background:#2c1f49;color:#f6efe2;font-size:16px;padding:8px}@media (min-width:700px){.mf-tray{grid-template-columns:1fr auto auto;grid-template-areas:"t u g"}}' +
    '.navplaces>summary{position:relative}.navplaces>summary .mf-badge{position:absolute;top:-8px;right:-8px;margin:0;pointer-events:none}.mf-badge{display:inline-block;margin-left:6px;background:#ff4fa3;color:#fff;border:2px solid #000;border-radius:10px;font:9px/1 "Press Start 2P",monospace;padding:3px 5px;vertical-align:middle}' +
    '.mf-asks{margin:8px 0;border:3px solid #000;background:#241638;color:#f6efe2;padding:8px;box-shadow:3px 3px 0 #000}.mf-asks h4{margin:0 0 6px;font:10px/1.6 "Press Start 2P",monospace;color:#ffd24a}' +
    '.mf-ask{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-top:1px dashed #5b4880;font-size:13px;line-height:1.35}.mf-ask:first-of-type{border-top:0}.mf-ask .mf-st{flex:none;font:8px/1.5 "Press Start 2P",monospace;padding:3px 5px;border:2px solid #000}' +
    '.mf-st.w{background:#cfe8ff;color:#06263a}.mf-st.y{background:#7df37a;color:#071a07}.mf-st.x{background:#555;color:#ddd}.mf-ask button{font:14px Bangers,Impact,sans-serif;border:2px solid #000;background:#ffd24a;color:#1b1030;padding:2px 8px;cursor:pointer}' +
    '@media (max-width:560px){#motelScene canvas{max-height:132px;width:auto!important;max-width:100%;display:block;margin:0 auto}}' +
    '@media (prefers-reduced-motion:reduce){.mf-row{scroll-behavior:auto}}';
    document.head.appendChild(s); }

  /* ---- 1) Gooby's picks + Dip all, under the motel scene ---- */
  var PK = { key: '' };
  function picks(w) { var M = window.V2Matchmaker, u = U(), box = $('motelScene'); if (!M || !M.suggest || !u || !u.ME || !box || !w) return;
    var tip = (u.S && u.S().tip) || w.tip, r = M.suggest(w, u.ME, tip), dr = M.dipRows ? M.dipRows(w) : null, nd = Array.isArray(dr) ? dr.filter(function (x) { return x.st === 'go'; }).length : 0;
    var key = tip + '|' + r.picks.map(function (x) { return x.A.id + ':' + x.B.id; }).join(',') + '|' + nd, el = $('mfPicks');
    if (el && PK.key === key) return; PK.key = key;
    if (!el) { el = document.createElement('div'); el.id = 'mfPicks'; el.className = 'mf-picks'; var after = $('mmSheet') || box; after.parentNode.insertBefore(el, after.nextSibling); }
    if (!r.picks.length && !nd) { el.innerHTML = ''; el.hidden = true; return; } el.hidden = false;
    var G = M.GOAL || {}, h = '';
    if (r.picks.length) h += '<div class="mf-h"><span>GOOBY’S PICKS</span><span>' + r.picks.length + ' room' + (r.picks.length === 1 ? '' : 's') + ' tonight</span></div><div class="mf-row" role="list">' + r.picks.map(function (x, i) {
      var od = x.od, T = od.tier, top = T.up > 0.05 ? ['⬆ ' + Math.round(T.up) + '% rarer'] : []; top.push(Math.round(T.hi) + '% ' + (['Common', 'Uncommon', 'Rare', 'Legendary'][od.hiT] || ''));
      return '<div class="mf-card" role="listitem"><span class="mf-goal">' + esc((G[x.goal] || [x.goal])[0]) + '</span><div class="mf-pair"><canvas width="32" height="32" data-mf="' + i + 'a" aria-hidden="true"></canvas><span class="mf-plus">+</span><canvas width="32" height="32" data-mf="' + i + 'b" aria-hidden="true"></canvas></div>' +
        '<span class="mf-nm">' + esc((x.A.name || 'Pet') + ' #' + x.A.id) + ' + ' + esc((x.B.name || 'Pet') + ' #' + x.B.id) + '</span><span class="mf-nm" style="color:#b7a9c9">egg: ' + esc(top.join(' · ')) + '</span><button type="button" class="mf-go" data-mf-go="' + i + '">PICK THIS PAIR</button></div>'; }).join('') + '</div>';
    if (nd) h += '<div class="mf-dip"><span>🛁 ' + nd + ' of your guests resting after a breed. A dip halves the cooldown left.</span><button type="button" id="mfDip">DIP</button></div>';
    el.innerHTML = h;
    el.querySelectorAll('canvas[data-mf]').forEach(function (c) { var k = c.getAttribute('data-mf'), x = r.picks[+k.slice(0, -1)]; if (x && M.sprite) M.sprite(c, k.slice(-1) === 'a' ? x.A : x.B, w); });
    el.querySelectorAll('[data-mf-go]').forEach(function (b) { b.onclick = function () { var x = r.picks[+b.getAttribute('data-mf-go')]; if (x && M.use) { M.use(x); setTimeout(tray, 300); } }; });
    if ($('mfDip')) $('mfDip').onclick = function () { var u2 = U(); if (M.dip && u2) M.dip(u2.world()); }; }

  /* ---- 2) the check-in tray ---- */
  var IO = null, seen = true;
  function tray() { var go = $('ezBGo'), t = $('mfTray'), a = $('bA'), b = $('bB'); if (!go) { if (t) t.hidden = true; return; }
    if (!t) { t = document.createElement('div'); t.id = 'mfTray'; t.className = 'mf-tray'; t.hidden = true; t.setAttribute('role', 'region'); t.setAttribute('aria-label', 'Check-in tray');
      t.innerHTML = '<div class="mf-tl"><b id="mfTrayH">READY TO CHECK IN</b><span id="mfTrayT"></span></div><button type="button" class="mf-up" id="mfTrayUp" aria-label="Show the pair">⬆</button><button type="button" id="mfTrayGo"></button>';
      document.body.appendChild(t); $('mfTrayGo').onclick = function () { var g = $('ezBGo'); if (g && !g.disabled) g.click(); };
      $('mfTrayUp').onclick = function () { var c = document.querySelector('.ez-checkin') || $('ezBGo'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }; }
    if (IO && IO.__el !== go) { IO.disconnect(); IO = null; }
    if (!IO && window.IntersectionObserver) { IO = new IntersectionObserver(function (es) { es.forEach(function (e) { seen = e.isIntersecting; }); tray(); }); IO.observe(go); IO.__el = go; }
    var pair = a && b && a.value && b.value, w = U() && U().world && U().world(), A = pair && w && w.byId[a.value], B = pair && w && w.byId[b.value];
    var show = !!(pair && A && B && !seen);
    t.hidden = !show; document.body.style.paddingBottom = show ? '110px' : '';
    if (!show) return;
    $('mfTrayT').textContent = (A.name || 'Pet') + ' #' + A.id + ' + ' + (B.name || 'Pet') + ' #' + B.id;
    var lbl = go.textContent.trim(); $('mfTrayGo').textContent = (lbl.length > 34 || (window.innerWidth || 999) < 520) ? lbl.replace(/\s*XCPETS$/, '') : lbl; $('mfTrayGo').disabled = !!go.disabled; }

  /* ---- 3) the 💌 request badge on the Places menu ---- */
  function badge() { var u = U(); if (!u || !u.ME || !u.world || !u.reqLive) return; var w = u.world(); if (!w || !w.byId) return; var tip = (u.S && u.S().tip) || w.tip, n = 0;
    (w.breedReqs || []).forEach(function (r) { var B = w.byId[r.b]; if (B && B.owner === u.ME && r.owner !== u.ME && u.reqLive(r, tip)) n++; });
    document.querySelectorAll('.np-motel, .navplaces > summary').forEach(function (a) { var bd = a.querySelector('.mf-badge'); if (!n) { if (bd) bd.remove(); return; }
      if (!bd) { bd = document.createElement('span'); bd.className = 'mf-badge'; a.appendChild(bd); } bd.textContent = '💌 ' + n; bd.title = n + ' breed request' + (n === 1 ? '' : 's') + ' for your pets'; });
    var m = document.querySelector('a.np-motel'); if (m && n && !/#no-tail-motel$/.test(m.getAttribute('href') || '')) m.setAttribute('href', 'breed.html#no-tail-motel'); }


  /* ---- 4) your own asks + the "they said YES" moment ---- */
  function hrs(n) { n = Math.max(0, n | 0); var m = n * 10; return m < 60 ? '~' + Math.max(10, m) + ' min' : '~' + Math.round(m / 60) + ' h'; }
  function eggOf(w, r) { var me = U().ME, L = window.V2Own && V2Own.ownerPets ? V2Own.ownerPets(w, me) : [];
    for (var i = 0; i < L.length; i++) { var p = L[i], pa = p.parents || []; if (pa.indexOf(r.a) >= 0 && pa.indexOf(r.b) >= 0 && (p.hatchBlock == null || p.hatchBlock >= r.block)) return p; } return null; }
  function asks(w) { var u = U(); if (!u || !u.ME || !w || !w.breedReqs) return []; var tip = (u.S && u.S().tip) || w.tip;
    return w.breedReqs.filter(function (r) { return r.owner === u.ME; }).slice(-12).reverse().map(function (r) {
      var st = r.used ? 'y' : u.reqLive && u.reqLive(r, tip) ? 'w' : 'x'; return { r: r, st: st, left: st === 'w' && u.reqLeft ? u.reqLeft(r, tip) : null, egg: st === 'y' ? eggOf(w, r) : null }; }); }
  function nm(w, id) { var p = w.byId[id]; return esc((p && p.name) || 'Pet') + ' #' + id; }
  function asksBox(w) { var at = $('motelReqs'); if (!at || !at.parentNode) return; var L = asks(w), el = $('mfAsks'), tip = (U().S && U().S().tip) || w.tip;
    var recent = L.filter(function (x) { return x.st === 'w' || tip - x.r.block < 432; }).slice(0, 5); /* waiting asks always; answered and expired ones for ~3 days; at most 5 rows */
    if (!el) { el = document.createElement('div'); el.id = 'mfAsks'; el.className = 'mf-asks'; at.parentNode.insertBefore(el, at.nextSibling); }
    if (!recent.length) { el.hidden = true; el.innerHTML = ''; return; } el.hidden = false;
    el.innerHTML = '<h4>📮 YOUR ASKS</h4>' + recent.map(function (x) { var r = x.r, who = nm(w, r.a) + ' asked ' + nm(w, r.b);
      if (x.st === 'w') return '<div class="mf-ask"><span>' + who + '<br><span style="color:#b7a9c9">waiting on their owner · ⏳ ' + (x.left != null ? hrs(x.left) + ' left' : 'open') + '</span></span><span class="mf-st w">WAITING</span></div>';
      if (x.st === 'y') return '<div class="mf-ask"><span>' + who + '<br><span style="color:#b7a9c9">they said yes 🎉' + (x.egg ? ' · <a href="pet.html?id=' + x.egg.id + '" style="color:#ffd24a">your egg #' + x.egg.id + '</a>' : '') + '</span></span><span class="mf-st y">SAID YES</span></div>';
      return '<div class="mf-ask"><span>' + who + '<br><span style="color:#b7a9c9">no answer in time</span></span><button type="button" data-mf-again="' + r.a + ':' + r.b + '">ASK AGAIN</button></div>'; }).join('');
    el.querySelectorAll('[data-mf-again]').forEach(function (b) { b.onclick = function () { var q = b.getAttribute('data-mf-again').split(':'), M = window.V2Matchmaker, A = w.byId[+q[0]], B = w.byId[+q[1]];
      if (M && M.use && A && B) { M.use({ A: A, B: B }); setTimeout(tray, 300); } }; }); }

  /* ---- 5) plain words for rules reasons on the motel page ---- */
  var PLAIN = [[/breeding cooldown \((\d+) blocks? left\)/g, function (m, n) { return 'resting (' + hrs(+n) + ' left)'; }],
    [/one move per pet per block/g, function () { return 'this pet already moved this block (try again in ~10 min)'; }],
    [/\bpartner: /g, function () { return 'their pet: '; }], [/block hash pending/g, function () { return 'waiting for the next block'; }],
    [/pet has a pending breed request/g, function () { return 'this pet is waiting on a breed request'; }]];
  function plain(s) { PLAIN.forEach(function (p) { s = s.replace(p[0], p[1]); }); return s; }
  function plainIn(root) { if (!root || !document.createTreeWalker) return; var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, t;
    while ((n = tw.nextNode())) { t = n.nodeValue; if (t && /cooldown|one move|partner: |hash pending|pending breed request/.test(t)) { var v = plain(t); if (v !== t) n.nodeValue = v; } } }
  var PO = null; function plainWatch() { var roots = ['breedPanel', 'ezCheck', 'motelReqs', 'toasts'].map($).filter(Boolean); roots.forEach(plainIn);
    if (PO || !window.MutationObserver || !roots.length) return; PO = new MutationObserver(function (ms) { ms.forEach(function (m) { plainIn(m.target.nodeType === 3 ? m.target.parentNode : m.target); }); });
    roots.forEach(function (r) { PO.observe(r, { childList: true, subtree: true, characterData: true }); }); }

  function after(w) { try { css(); picks(w); tray(); badge(); asksBox(w); plainWatch(); } catch (e) { if (window.console) console.warn('motel flow', e); } }
  function hook() { var E = window.V2Easy; if (!E || !E.breed || E.breed.__mf) return !!(E && E.breed && E.breed.__mf);
    var orig = E.breed; E.breed = function (w) { var r = orig.apply(this, arguments); after(w); return r; }; E.breed.__mf = true; return true; }
  if (!hook()) { var tries = 0, iv = setInterval(function () { if (hook() || ++tries > 60) clearInterval(iv); }, 500); }
  setInterval(function () { try { css(); badge(); } catch (e) { } }, 15000); /* the badge on pages without the motel, and after a new block */
  window.V2MotelFlow = { after: after, tray: tray, badge: badge, asks: asks, plain: plain, _hrs: hrs };
})();
