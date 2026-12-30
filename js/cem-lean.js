/* The lean Pet Cemetery (Dec 4 2026, Jake: "I think the cemetery needs totally rebuilt. Its nearly unplayable. Freezes constantly").
 * The old page loaded the whole game and rebuilt burn plans over every pet on each tap; big wallets froze. Jake played the old page in a
 * clean browser and said "it was so fun. dont lose it in the re write!", so the fun stays, with the old page's own code (see "the fun" below).
 * This page holds no world at all. It shows one screen at a time and asks the game server for that screen only (js/xcp-lean.js,
 * tools/sync-server/places/cemetery.js):
 *   home        my zombies, seances I hold, my discard pile, and the grave finder (24 graves a page from GET /xp/v1/graves)
 *   #g=ID       one grave: pick how many discards of each rarity go in, see the zombie it makes and the XCPETS it costs, RAISE
 *   #z=ID       a zombie: mine = feed it, light its halo (js/v2-halo-shrine.js), Resurrect, Unleash (the Mythic God road); someone
 *               else's FERAL one = Hunt it with one of my pets (strongest first, 24 a page from the server)
 *   home also lists the feral zombies anyone can hunt now, and the zombie and grave screens show the Road to Mythic God panel (the old
 *   page's own js/v2-mg-road.js, drawn by the game server)
 * Every number a tap changes is worked out here from the few hundred numbers the server sent (no world walk, no plan rebuild per tap).
 * The exact burn comes from the server (the rules' own count burn + dry run) when the player presses the button, and the wallet window
 * opens only after the sign gate's server check (js/v2-wallet.js). No rule changes: the burns are the same count burns the old page sent.
 * The old page stays at cemetery.html?classic=1 for what this one does not do yet (gear offerings). Hunts and the Mythic God road moved
 * here on Dec 7 2026. */
(function () {
  'use strict';
  var L = window.XcpLean, $ = function (id) { return document.getElementById(id); }, root = null, cur = null, home = null, req = { crypt: 0, graves: 0, screen: 0, hunt: 0, hunters: 0, meals: 0 };
  var TIERS = ['Common', 'Uncommon', 'Rare', 'Legendary'], TC = ['#b9c2b0', '#5fd068', '#4aa8ff', '#ffb02e'], TK = ['C', 'U', 'R', 'L'];
  var CLASSIC = (document.body && document.body.getAttribute('data-classic')) || 'cemetery.html?classic=1'; /* the old page, for what this one does not do yet */
  var BIG_BURN = 1000; /* XCPETS: a second tap, as on every page (Dec 3 2026 overspend standard) */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { n = Number(n) || 0; var s = Math.abs(n) >= 100 || n === Math.round(n) ? String(Math.round(n)) : n.toFixed(Math.abs(n) >= 10 ? 1 : 2).replace(/\.?0+$/, ''); return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function xcp(n) { n = Math.round((Number(n) || 0) * 1000) / 1000; return fmt(n) + ' XCPETS'; }
  function pct(x) { return (Math.round(x * 1000) / 10) + '%'; }
  function short(a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }
  function days(blocks) { var d = blocks / 144; return d >= 1 ? (Math.round(d * 10) / 10) + ' days' : Math.max(1, Math.round(blocks / 6)) + ' h'; }
  function petName(p) { return (p && p.name ? p.name : 'Pet') + ' #' + (p ? p.id : '?'); }
  function tierChip(t) { return '<span class="cl-tier" style="--tc:' + TC[t] + '">' + TIERS[t] + '</span>'; }
  function busy(on, text) { var b = $('clBusy'); if (!b) return; b.hidden = !on; b.textContent = text || 'Digging…'; }
  /* the game server is reloading its check world: say so while xcp-lean asks again (about 2 minutes), never a bare spinner */
  function waitNote(el, my, mine) { return function (n, secs, err) { if (!el || my !== mine()) return; var p = el.querySelector('.cl-wait') || el.querySelector('p.muted'); if (!p) return;
    p.className = 'muted cl-wait'; p.textContent = err === 'not ready' ? '⏳ The game server is catching up with the newest block. Trying again in ' + secs + ' s…' : '⏳ No answer from the game server yet. Trying again in ' + secs + ' s…'; }; }
  function trouble(j, what) {
    var e = (j && j.error) || 'no answer';
    var plain = e === 'no server' ? 'This page needs the game server, and this copy of the site has none.' : e === 'not ready' || e === 'slow' ? 'The game server is catching up with the newest block.' : e === 'offline' ? 'The game server did not answer (weak connection?).' : e === 'off' ? 'The game server has not been updated for the new Cemetery yet.' : 'The game server said: ' + e + '.';
    return '<div class="cl-trouble"><p>⚠️ ' + esc(plain) + ' ' + esc(what || '') + '</p><p><button type="button" class="btn" data-retry>Try again</button> <a class="btn ghost" href="' + CLASSIC + '">Open the classic Cemetery</a></p></div>';
  }
  /* ---------- pictures (only what is on screen) ---------- */
  var stoneQ = [], stoneT = 0;
  function stone(cv, o) { stoneQ.push([cv, o]); if (!stoneT) stoneT = setTimeout(drainStones, 0); }
  function drainStones() { stoneT = 0; var t0 = Date.now(); while (stoneQ.length && Date.now() - t0 < 10) { var j = stoneQ.shift(); if (j[0].isConnected && window.V2Gravestone) try { V2Gravestone.draw(j[0], j[1]); } catch (e) { } } if (stoneQ.length) stoneT = setTimeout(drainStones, 16); }
  var FAKE_W = { pets: [], byId: {}, items: {}, deeds: {}, cem: { altars: {} }, tip: 0 };
  /* the drawing scripts (the same ones every page uses) load once, after the first screen is up, in order */
  var artQ = null, LIST_OK = /^(js|css)\/[\w.-]+\.(js|css)(\?v=[\w-]+)?(#\w+)?$/;
  function art(fn) { if (window.V2Render && V2Render.petFrames) { fn(); return; } if (artQ) { artQ.push(fn); return; } artQ = [fn];
    /* only file paths: a lost </script> once put <script ...> tags into this list (Dec 6 2026), every load asked for 'src="js/...' and
     * the script heal reloaded the page. tools/lean-lists-test.js checks the lists. */
    var el = $('clArt'), list = el ? el.textContent.trim().split(/\s+/).filter(function (u) { return LIST_OK.test(u); }) : [], left = list.length;
    function done() { if (--left > 0) return; var q = artQ; artQ = []; q.forEach(function (f) { try { f(); } catch (e) { } }); }
    if (!left) { left = 1; done(); return; }
    list.forEach(function (src) { var t = document.createElement('script'); t.src = src; t.async = false; t.onload = done; t.onerror = done; document.body.appendChild(t); }); }
  function petPic(cv, p, zombie) { if (!cv || !p) return; if (!(window.V2Render && V2Render.petFrames)) { art(function () { petPic(cv, p, zombie); }); return; }
    try { if (window.V2Render && V2Render.petFrames && p.art) { var q = { id: p.id, art: zombie ? p.art : Object.assign({}, p.art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }), stage: p.stage, tier: p.tier, owner: p.owner, species: p.species };
      if (zombie) q.zombie = { gen: 1, mfed: p.mfed ? 1 : 0 }; /* js/v2-zombies.js draws the zombie look (rotten skin, stitches, a fly) */
      var f = V2Render.petFrames(q, FAKE_W, { noHunger: true }); V2Render.paint(cv, f[0]);
      if (!zombie) try { var x2 = cv.getContext('2d'), d = x2.getImageData(0, 0, cv.width, cv.height), a = d.data; for (var i = 0; i < a.length; i += 4) if (a[i] > 240 && a[i + 1] < 16 && a[i + 2] > 240) a[i + 3] = 0; x2.putImageData(d, 0, 0); } catch (e2) { } /* the pet alone, no square behind it */
      return; } } catch (e) { if (window.console) console.warn('cem pic', e); }
    var s = window.XcpSpecies && XcpSpecies.get ? XcpSpecies.get(p.species) : null, x = cv.getContext('2d'); x.font = '22px serif'; x.textAlign = 'center'; x.fillText((s && s.emoji) || '🐾', cv.width / 2, cv.height / 2 + 8);
  }
  /* ---------- the sheet (every burn goes through here) ---------- */
  function sheet(o) {
    var S = $('clSheet'); S.hidden = false; document.documentElement.classList.add('cl-sheet-open'); if (stageApi) stageApi.hold(true); if (shrine) shrine.hold(true); /* one draw loop, and none behind the sheet */
    var warn = (o.warns || []).filter(Boolean), big = o.total >= BIG_BURN;
    S.innerHTML = '<div class="cl-sheet-card" role="dialog" aria-modal="true" aria-labelledby="clSheetT"><h2 id="clSheetT" class="meme">' + esc(o.title) + '</h2>' +
      '<p class="cl-what">' + o.what + '</p>' +
      '<div class="cl-cost"><span>You burn</span><b>' + xcp(o.total) + '</b><span class="small">' + o.plans.length + ' burn' + (o.plans.length === 1 ? '' : 's') + ' · plus the Bitcoin network fee</span></div>' +
      (warn.length ? '<ul class="cl-warn">' + warn.map(function (w) { return '<li>' + w + '</li>'; }).join('') + '</ul>' : '') +
      '<div id="clFee"></div>' +
      '<p class="cl-status small" id="clSheetSt" aria-live="polite"></p>' +
      '<div class="cl-sheet-btns"><button type="button" class="btn ghost" id="clNo">Cancel</button><button type="button" class="btn cl-go" id="clYes">' + (big ? '🩸 Burn ' + xcp(o.total) + '…' : '🩸 Sign in wallet') + '</button></div>' +
      '<p class="small muted" id="clFoot">Nothing is sent until you approve it in your wallet. The game server checks this exact burn against the rules first.</p></div>';
    if (window.WalletLook) WalletLook.on(S.firstChild, { place: 'cemetery', pet: o.up && o.pet ? Object.assign({}, o.pet, { zombie: { gen: 1, mfed: o.pet.mfed ? 1 : 0 } }) : o.pet, kind: o.up ? 'zombie' : '' });
    try { if (window.V2Wallet && V2Wallet.mountFeePicker) V2Wallet.mountFeePicker($('clFee')); } catch (e) { }
    var armed = !big, i = 0, st = $('clSheetSt'), yes = $('clYes'), stop = false;
    function close() { stop = true; try { if (window.V2Wallet && V2Wallet.cancel) V2Wallet.cancel(); } catch (e) { } S.hidden = true; S.innerHTML = ''; document.documentElement.classList.remove('cl-sheet-open'); if (stageApi) stageApi.hold(false); if (shrine) shrine.hold(false); setTimeout(playNext, 300); }
    $('clNo').onclick = close; S.onclick = function (e) { if (e.target === S) close(); };
    function step(k, n, what, x) { st.textContent = what === 'precheck' ? 'The game server is checking this burn…' : what === 'wallet' ? 'Opening your wallet…' : what === 'fee' ? 'Working out the network fee…' : what === 'sign' ? 'Approve it in your wallet (' + ((x && x.text) || '') + ')' : st.textContent; }
    function next() {
      if (stop) return; if (i >= o.plans.length) { st.innerHTML = '✅ Sent. It lands with the next Bitcoin block (about 10 minutes). This page updates by itself.'; yes.textContent = 'Done'; yes.disabled = false; yes.onclick = function () { close(); if (o.done) o.done(); }; $('clNo').hidden = $('clFee').hidden = $('clFoot').hidden = true; return; } /* sent: no Cancel, no fee to pick, no 'nothing is sent yet' */
      $('clFoot').hidden = i > 0; /* a burn of this run is already out */ var p = o.plans[i]; yes.disabled = true; st.textContent = (o.plans.length > 1 ? 'Burn ' + (i + 1) + ' of ' + o.plans.length + ': ' : '') + 'checking…';
      L.burn({ tag: p.tag, amount: p.amount, label: p.label }, step).then(function () { i++; next(); }, function (e) {
        if (stop) return; yes.disabled = false; yes.textContent = 'Retry'; st.innerHTML = '⚠️ ' + esc((e && e.message) || String(e)) + (i ? ' (' + i + ' of ' + o.plans.length + ' already sent: Retry sends the rest)' : '');
        if (e && e.retry === false) { yes.hidden = true; } });
    }
    yes.onclick = function () { if (!armed) { armed = true; yes.textContent = '🩸 Yes, burn ' + xcp(o.total); st.textContent = 'That is a big burn. Tap again to go on.'; return; } next(); };
  }
  function askPlan(q, cb) { busy(true, 'Packing your burn…'); L.place('cem', Object.assign({ view: 'plan' }, q)).then(function (j) { busy(false);
    if (!j || !j.ok) { flash('⚠️ ' + ((j && j.error) || 'The game server did not answer.') + ' Nothing was sent.'); return; }
    if (j.why) { flash('⚠️ The rules would refuse this burn: ' + j.why + '. Nothing was sent.'); return; }
    cb(j); }); }
  function flash(t) { var f = $('clFlash'); if (!f) return; f.innerHTML = esc(t); f.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(function () { f.hidden = true; }, 9000); }
  /* ---------- the fun, with the old page's own code (Dec 4 2026, Jake after playing the old page: "it was so fun. dont lose it in the re write!") ----------
   * the graveyard scene with Mort (js/v2-cemetery-scene.js mount: generic stones, it needs no world), the altar with the knife, gore and the
   * rise (js/v2-cemetery-altar.js stage), and the confirmed moments (js/v2-cem-anim.js play: raises, rolls, meals, pledges, hunts, Mythic God).
   * Only one of them draws at a time: the scene shows on the home screen, the altar on a grave, and each loop stops off screen. */
  var FUN = {}, funQ = {};
  function funJs(key, fn) { if (FUN[key]) return fn(); if (funQ[key]) { funQ[key].push(fn); return; } funQ[key] = [fn];
    var el = $('clFun'), all = el ? el.textContent.trim().split(/\s+/).filter(function (u) { return LIST_OK.test(u); }) : [], list = all.filter(function (u) { return u.split('#')[1] === key; }).map(function (u) { return u.split('#')[0]; }), left = list.length;
    function done() { if (--left > 0) return; FUN[key] = 1; var q = funQ[key]; funQ[key] = null; q.forEach(function (f) { try { f(); } catch (e) { if (window.console) console.warn('cem fun', e); } }); }
    if (!left) { left = 1; done(); return; }
    list.forEach(function (src) { if (/\.css(\?|$)/.test(src)) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = src; document.head.appendChild(l); done(); return; }
      var t = document.createElement('script'); t.src = src; t.async = false; t.onload = done; t.onerror = done; document.body.appendChild(t); }); }
  var sceneOn = false;
  function scene(show) { var box = $('cemScene'), card = $('cemCard'); if (!box) return; box.hidden = !show; if (!show) { if (card) card.hidden = true; return; }
    if (sceneOn) return; sceneOn = true;
    funJs('scene', function () { if (!window.V2CemeteryScene) return; var S = V2CemeteryScene._state();
      S.cemOn = true; S.openAltar = function () { var g = document.querySelector('#clGraves [data-g]'); if (g) location.hash = 'g=' + g.getAttribute('data-g'); };
      S.act = { altar: function () { var f = document.querySelector('.cl-find'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
        seance: function () { var c = $('clCrypt'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, mort: function () { } };
      V2CemeteryScene.mount(null, { length: 0 });
      var b = L.base(); if (b) fetch(b + '/xp/v1/graves/counts', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }).then(function (j) { if (j && j.dead > 0) { S.total = j.dead; if (V2CemeteryScene._select) V2CemeteryScene._select(S.sel); } }); }); }
  /* confirmed moments: the server finds them with the old page's own code (places/cem-anim.js); each plays once per browser, with the same
   * seen list the old page keeps (a moment seen there is not shown again), first visit only the last 432 blocks */
  var MOM = { q: [], busy: false, ask: 0 };
  function moments() { var me = L.me(); if (!me) return; var my = ++MOM.ask;
    L.place('cem', { view: 'moments' }).then(function (j) { if (my !== MOM.ask || !j || !j.ok || !j.anim || !Array.isArray(j.anim.events) || !j.anim.events.length) return;
      var k = 'xcpets-cem-anim-seen-' + me, seen = null; try { seen = JSON.parse(localStorage.getItem(k)); } catch (e) { } var first = !seen, dirty = first; seen = seen || {};
      var w = { byId: j.anim.pets || {}, pets: [], log: [], tip: j.tip };
      j.anim.events.forEach(function (ev) { if (!ev || !ev.key || seen[ev.key]) return; seen[ev.key] = 1; dirty = true; if (first && j.tip - (ev.block || j.tip) > 432) return; MOM.q.push({ ev: ev, w: w }); });
      if (dirty) try { localStorage.setItem(k, JSON.stringify(seen)); } catch (e) { }
      playNext(); }); }
  function playNext() { if (MOM.busy || !MOM.q.length || !$('clSheet').hidden) return; MOM.busy = true;
    art(function () { funJs('anim', function () { var x = MOM.q.shift(); if (!x || !window.V2CemAnim) { MOM.busy = false; return; }
      behind(true); try { V2CemAnim.play(x.ev, { w: x.w, done: function () { MOM.busy = false; behind(false); setTimeout(playNext, 400); } }); } catch (e) { MOM.busy = false; behind(false); if (window.console) console.warn('cem moment', e); } }); }); }
  /* a moment plays over the page: the scene and the altar under it stop drawing until it ends (one draw loop at a time) */
  function behind(on) { if (stageApi) stageApi.hold(on); if (shrine) shrine.hold(on); if (window.V2CemeteryScene && V2CemeteryScene._state) { var S = V2CemeteryScene._state(); S.hid = on ? true : !!document.hidden; if (on) { cancelAnimationFrame(S.raf); S.raf = 0; } else V2CemeteryScene.hooks(S.hook); } }
  /* the altar on a grave screen: the real pets in burn order fly onto the slab as the counts go up (the first 8 of each rarity the server sent) */
  var stageApi = null, stageFor = 0, thrown = null, keepWrap = null, lastMile = -1;
  function altarStage(G) { var box = $('clAltar'); if (!box) return;
    if (keepWrap && stageApi && stageFor === +G.grave.id) { box.appendChild(keepWrap); keepWrap = null; altarBtns(); throwTo(G, cur.cnt || [0, 0, 0, 0]); return; } /* a new block repainted the screen: the same altar stays */
    keepWrap = null;
    art(function () { funJs('altar', function () { if (!window.V2CemeteryAltar || !V2CemeteryAltar.stage || !cur || cur.G !== G || !$('clAltar')) return;
      var g = G.grave, by = {}; G.lists.forEach(function (Lk) { (Lk.pics || []).forEach(function (p) { by[p.id] = p; }); });
      stageApi = V2CemeteryAltar.stage($('clAltar'), { grave: Object.assign({}, g, { state: g.graveState || null }), byId: by, risen: function () { var m = raiseMath(G, cur.cnt || [0, 0, 0, 0]); return { name: g.name, total: m.power, times: m.times }; } });
      stageFor = +g.id; thrown = [0, 0, 0, 0]; lastMile = -1; throwTo(G, cur.cnt || [0, 0, 0, 0]); altarBtns(); }); }); }
  function altarBtns() {
      var snd = $('clSnd'); if (snd && stageApi) { var sh = function () { var on = stageApi.sound(); snd.textContent = on ? '🔊' : '🔇'; snd.setAttribute('aria-pressed', on ? 'true' : 'false'); }; snd.hidden = false; sh(); snd.onclick = function () { stageApi.sound(!stageApi.sound()); sh(); }; }
      var see = $('clSee'); if (see && stageApi) { see.hidden = false; see.onclick = function () { stageApi.rise(); }; } }
  function throwTo(G, cnt) { if (!stageApi || !thrown || stageFor !== +G.grave.id) return; var m = raiseMath(G, cnt), lv = Math.max(0, Math.min(1, (m.times - 1) / Math.max(0.01, G.cap - 1))), fly = [], k, j;
    for (k = 0; k < 4; k++) { var had = thrown[k], want = cnt[k], pics = G.lists[k].pics || [];
      if (want < had) for (j = 0; j < Math.min(3, had - want); j++) stageApi.take();
      for (j = had; j < want && fly.length < 6; j++) fly.push(pics.length ? pics[j % pics.length] : { id: -1 - k, tier: k }); thrown[k] = want; }
    stageApi.level(lv); var add = fly.length ? '⚡' + fmt(m.power) : '';
    var mi = -1; (G.miles || []).forEach(function (x, i) { if (m.times + 1e-9 >= x[0]) mi = i; }); if (mi > lastMile && m.n) setTimeout(function () { if (stageApi) stageApi.mile(mi); }, fly.length * 140 + 420); lastMile = m.n ? mi : -1;
    fly.forEach(function (p, i) { setTimeout(function () { if (stageApi) stageApi.offer(p, i === fly.length - 1 ? add : ''); }, i * 140); }); }
  /* ---------- home ---------- */
  var finder = { q: '', diff: '', sort: 'easiest', page: 0, mine: false };
  function showHome() {
    cur = { kind: 'home' }; var me = L.me(); scene(true);
    root.innerHTML = '<section class="cl-crypt" id="clCrypt"><p class="muted">' + (me ? 'Reading your crypt…' : '') + '</p></section>' +
      '<section class="cl-hunt" id="clHunt"></section>' +
      '<section class="cl-find"><h2 class="meme">⚰️ Raise a grave</h2><p class="small muted">Dead pets can come back as zombies. Pick a grave, feed it your discarded pets, and it rises with up to 3 times its old power.</p>' +
      '<div class="cl-search"><input id="clQ" type="search" placeholder="Pet #, name or species" autocomplete="off" value="' + esc(finder.q) + '"><button type="button" class="btn" id="clGo">Find</button></div>' +
      '<div class="cl-chips" role="group" aria-label="Which graves">' + [['', finder.closed ? 'All' : 'All open'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']].map(function (d) { return '<button type="button" class="cl-chip' + (finder.diff === d[0] && !finder.mine ? ' on' : '') + '" data-diff="' + d[0] + '">' + d[1] + '</button>'; }).join('') + (me ? '<button type="button" class="cl-chip' + (finder.mine ? ' on' : '') + '" data-mine="1">My graves</button>' : '') +
      '<select id="clSort" aria-label="Order">' + [['easiest', 'Easiest first'], ['newest', 'Newest'], ['rarest', 'Rarest'], ['strongest', 'Strongest']].map(function (s) { return '<option value="' + s[0] + '"' + (finder.sort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></div>' +
      '<div id="clGraves" class="cl-graves"></div><div class="cl-pager" id="clPager"></div></section>';
    $('clGo').onclick = function () { finder.q = $('clQ').value.trim(); finder.page = 0; graves(); };
    $('clQ').onkeydown = function (e) { if (e.key === 'Enter') { finder.q = this.value.trim(); finder.page = 0; graves(); } };
    root.querySelectorAll('[data-diff]').forEach(function (b) { b.onclick = function () { finder.diff = b.getAttribute('data-diff'); finder.mine = false; finder.closed = false; finder.page = 0; showHome(); }; });
    var mb = root.querySelector('[data-mine]'); if (mb) mb.onclick = function () { finder.mine = !finder.mine; finder.diff = ''; finder.page = 0; showHome(); }; /* the difficulty chips go dark under My graves, so their filter goes too (it used to stay on unseen) */
    $('clSort').onchange = function () { finder.sort = this.value; finder.page = 0; graves(); };
    crypt(); graves(); huntList();
  }
  /* ---------- hunts (Dec 7 2026: moved here from the classic page) ----------
   * home: other players' FERAL zombies (the only ones a hunt can take), most urgent first, and the Zombie Hunters board. A card opens the
   * zombie's screen, where the player picks a fighter (huntPick). */
  function huntList(quiet) {
    var box = $('clHunt'); if (!box) return; var my = ++req.hunt;
    L.place('cem', { view: 'hunt' }).then(function (j) { if (my !== req.hunt || !cur || cur.kind !== 'home' || !$('clHunt')) return; if (!j || !j.ok) { if (!quiet) box.innerHTML = ''; return; }
      var P = j.prey || [];
      box.innerHTML = '<h2 class="meme">⚔️ Hunt <span class="small muted">(' + fmt(P.length + (j.more || 0)) + ' feral now)</span></h2>' +
        '<p class="small">Only a FERAL (starving) zombie can be hunted. Pick your fighter: win and the zombie is yours' + (j.revised ? '' : '') + '. Lose and ' + (j.revised ? 'you get a Grudge bonus and some rematch credit' : 'your pet gets a black eye') + '. ' + xcp(j.cost) + ' a hunt.</p>' +
        ((j.top || []).length ? '<p class="small cl-hunters">🎯 <b>Zombie Hunters:</b> ' + j.top.map(function (t) { return esc(short(t.addr)) + (t.addr === L.me() ? ' (you)' : '') + ' · ' + fmt(t.n); }).join(' · ') + '</p>' : '') +
        (P.length ? '<div class="cl-zrow">' + P.map(function (z) { var v = z.view || {};
          return '<button type="button" class="cl-zcard hot" data-hz="' + z.id + '"><canvas width="32" height="32" data-hpic="' + z.id + '"></canvas><b>' + esc(petName(z)) + '</b>' + tierChip(z.tier) +
            '<span class="small">😡 FERAL · ⚡' + fmt(v.power) + ' · crumbles in ' + days(v.crumbleIn || 0) + '</span><span class="small muted">' + esc(short(z.owner)) + '</span></button>'; }).join('') + '</div>' +
          (j.more ? '<p class="small muted">and ' + fmt(j.more) + ' more.</p>' : '')
          : '<p class="muted">No zombie is feral right now' + (j.calm ? ': all ' + fmt(j.calm) + ' of the other players\' zombies are fed' : '') + '. A zombie goes feral after 3 days without a meal.</p>');
      box.querySelectorAll('[data-hz]').forEach(function (/** @type {HTMLElement} */ b) { b.onclick = function () { location.hash = 'z=' + b.getAttribute('data-hz'); }; });
      P.forEach(function (z) { petPic(box.querySelector('[data-hpic="' + z.id + '"]'), z, true); });
    });
  }
  /* the fighter list for someone else's feral zombie: my pets that can hunt it, strongest first (the server runs the rules' hunt check on
   * each page it sends), with the same verdict words as the classic picker; a tap plans the exact burn (pet:fight:A:Z) and opens the sheet */
  function huntPick(Z) {
    var z = Z.zombie, box = $('clHunters'); if (!box) return; var page = 0, rows = [], my = ++req.hunters, zp = 0, revised = false;
    box.hidden = false; box.innerHTML = '<h2 class="meme">⚔️ Pick your fighter</h2><p class="muted">Lining up your strongest pets…</p>';
    function more() { L.place('cem', { view: 'hunters', id: z.id, page: page }).then(function (j) { if (my !== req.hunters || !$('clHunters')) return;
      if (!j || !j.ok) { box.innerHTML = '<h2 class="meme">⚔️ Pick your fighter</h2><p>⚠️ ' + esc((j && j.error) || 'The game server did not answer.') + '</p>'; return; }
      zp = j.zpower; revised = j.revised; rows = rows.concat(j.rows || []); paint(j); }); }
    function tone(r) { return r.power >= zp ? ['good', 'Stronger'] : r.power >= zp * 0.8 ? ['meh', 'Close fight'] : ['bad', 'Weaker']; }
    function paint(j) {
      box.innerHTML = '<h2 class="meme">⚔️ Pick your fighter</h2><p class="small">' + esc(petName(z)) + ' fights with ⚡<b>' + fmt(zp) + '</b>' + (revised ? ' (a feral zombie fights at 90%)' : '') + '. ' +
        (revised ? 'Win: capture it and feed it. Lose: +5% Grudge (up to +15%) and a quarter of the burn back as rematch credit, for 432 blocks.' : 'A win lays the zombie to rest. A loss gives your hunter a black eye for 72 blocks.') + ' One fight per pet per chain day.</p>' +
        (rows.length ? '<div class="cl-fighters">' + rows.map(function (r) { var t = tone(r);
          return '<button type="button" class="cl-fighter ' + t[0] + '" data-hunt="' + r.id + '"><canvas width="32" height="32" data-fpic="' + r.id + '"></canvas><b>' + esc(petName(r)) + '</b>' + tierChip(r.tier) +
            '<span class="small">⚡' + fmt(r.power) + (r.grudge ? ' (Grudge +' + r.grudge + '%)' : '') + ' · ' + t[1] + '</span><span class="small cl-xcp">' + xcp(r.cost) + (r.credit ? ' (credit ' + xcp(r.credit) + ')' : '') + '</span></button>'; }).join('') + '</div>'
          : '<p class="muted">None of your pets can hunt right now' + (j && j.total ? ' (' + fmt(j.total) + ' pets: each one fights once a chain day, and a pet with a black eye or an open challenge waits)' : '') + '.</p>') +
        (j && j.more ? '<p><button type="button" class="btn ghost" id="clHMore">More fighters</button></p>' : '');
      box.querySelectorAll('[data-hunt]').forEach(function (/** @type {HTMLElement} */ b) { b.onclick = function () { var a = +b.getAttribute('data-hunt'), r = rows.filter(function (x) { return x.id === a; })[0]; if (!r) return;
        askPlan({ kind: 'hunt', id: z.id, 'with': a }, function (P) { var t = tone(r);
          sheet({ pet: z, up: 1, title: 'Hunt ' + petName(z), what: '<b>' + esc(petName(r)) + '</b> (⚡' + fmt(r.power) + ') fights <b>' + esc(petName(z)) + '</b> (⚡' + fmt(zp) + '). ' + (revised ? 'Win and the zombie is yours.' : 'Win and it is laid to rest.'),
            total: P.total, plans: P.plans, warns: [t[0] === 'bad' ? 'The zombie is stronger than ' + esc(petName(r)) + '. A stronger fighter has better odds.' : ''], done: function () { showZombie(z.id); } }); }); }; });
      rows.forEach(function (r) { petPic(box.querySelector('[data-fpic="' + r.id + '"]'), r, false); });
      var m = /** @type {HTMLButtonElement} */ ($('clHMore')); if (m) m.onclick = function () { m.disabled = true; page++; more(); };
    }
    more(); box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  /* PICK THE MEAL (Evan's idea, Dec 9 2026): my Mythics this zombie can be told to eat, strongest first; tap one -> pet:unleash:Z:M */
  function mealPick(Z) {
    var z = Z.zombie, box = $('clMeals'); if (!box) return; var page = 0, rows = [], my = ++req.meals, last = null;
    box.hidden = false; box.innerHTML = '<h2 class="meme">🍽️ Pick its Mythic meal</h2><p class="muted">Lining up your Mythics…</p>';
    function more() { L.place('cem', { view: 'meals', id: z.id, page: page }).then(function (j) { if (my !== req.meals || !$('clMeals')) return;
      if (!j || !j.ok) { box.innerHTML = '<h2 class="meme">🍽️ Pick its Mythic meal</h2><p>⚠️ ' + esc((j && j.error) || 'The game server did not answer.') + '</p>'; return; }
      last = j; rows = rows.concat(j.rows || []); paint(); }); }
    function paint() {
      box.innerHTML = '<h2 class="meme">🍽️ Pick its Mythic meal</h2><p class="small">Tap the Mythic ' + esc(petName(z)) + ' eats. Strongest first: a Mythic God rises from the eaten Mythic\'s own stats, so a stronger meal makes a stronger God. ' + xcp(last.cost) + ' for one burn.</p>' +
        (rows.length ? '<div class="cl-fighters">' + rows.map(function (r) {
          return '<button type="button" class="cl-fighter" data-meal="' + r.id + '"><canvas width="32" height="32" data-mpic="' + r.id + '"></canvas><b>' + esc(petName(r)) + '</b>' + tierChip(r.tier) +
            '<span class="small">⚡' + fmt(r.power) + (r.safe ? ' · 🛡️ marked safe' : '') + '</span></button>'; }).join('') + '</div>'
          : '<p class="muted">None of your Mythics can be eaten right now (1 of 1s, tokenized, listed, on a quest, in a fight or in Cold Storage never are).</p>') +
        (last.more ? '<p><button type="button" class="btn ghost" id="clMMore">More Mythics</button></p>' : '');
      box.querySelectorAll('[data-meal]').forEach(function (/** @type {HTMLElement} */ b) { b.onclick = function () { var m = +b.getAttribute('data-meal'), r = rows.filter(function (x) { return x.id === m; })[0]; if (!r) return;
        askPlan({ kind: 'unleash', id: z.id, 'with': m }, function (P) {
          sheet({ pet: z, up: 1, title: 'Unleash ' + petName(z), what: 'In 6 blocks <b>' + esc(petName(z)) + '</b> eats your Mythic <b>' + esc(petName(r)) + '</b> (⚡' + fmt(r.power) + ') and is cured forever. ' + esc(petName(r)) + ' leaves a violet grave you can raise as a Mythic zombie.', total: P.total, plans: P.plans,
            warns: ['<b>' + esc(petName(r)) + '</b> will be eaten. Don\'t move, list, tokenize or send it on a quest for 6 blocks, or the unleash is called off: nothing is eaten and its XCPETS go back to your Pantry.', r.safe ? 'You marked it safe: naming it here wins over the mark.' : ''], done: function () { showZombie(z.id); } }); }); }; });
      rows.forEach(function (r) { petPic(box.querySelector('[data-mpic="' + r.id + '"]'), r, false); });
      var mm = /** @type {HTMLButtonElement} */ ($('clMMore')); if (mm) mm.onclick = function () { mm.disabled = true; page++; more(); };
    }
    more(); box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  /* the Road to Mythic God panel the game server drew with the old page's own js/v2-mg-road.js (its look comes from that file too) */
  function roadBox(html) { if (!html) return ''; funJs('road', function () { }); return '<section class="cl-card cl-road">' + html + '</section>'; }
  function crypt(quiet) {
    var me = L.me(), box = $('clCrypt'); if (!box) return; quiet = quiet === true && !!home;
    if (!me) { box.innerHTML = '<div class="cl-card"><p>Connect your wallet to raise graves and care for your zombies. You can look around without one.</p><p><button type="button" class="btn" id="clConnect">Connect wallet</button></p></div>'; $('clConnect').onclick = connect; return; }
    var my = ++req.crypt; L.place('cem', { view: 'home' }, quiet ? null : waitNote(box, my, function () { return req.crypt; })).then(function (j) {
      if (my !== req.crypt || !cur || cur.kind !== 'home') return; if (quiet && !(j && j.ok)) return; home = j;
      if (!j || !j.ok) { box.innerHTML = trouble(j, 'Your zombies could not be read.'); box.querySelector('[data-retry]').onclick = crypt; return; }
      var Z = j.zombies || [], pile = j.pile || [0, 0, 0, 0], n = pile[0] + pile[1] + pile[2] + pile[3];
      box.innerHTML = '<h2 class="meme">🧟 Your crypt</h2>' +
        (Z.length ? '<div class="cl-zrow">' + Z.map(function (z) { var v = z.view || {}, h = v.mfed ? 1 : v.hunger || 0, hot = !v.mfed && (v.feral || h < 0.34);
          return '<button type="button" class="cl-zcard' + (hot ? ' hot' : '') + '" data-z="' + z.id + '"><canvas width="32" height="32" data-pic="' + z.id + '"></canvas><b>' + esc(petName(z)) + '</b>' + tierChip(z.tier) +
            '<span class="cl-bar" title="hunger"><i style="width:' + Math.round(h * 100) + '%"></i></span><span class="small">' + (v.mfed ? 'Mythic-fed: never hungry' : v.feral ? '😡 FERAL: feed it' : 'Hungry in ' + days(v.hungerLeft || 0)) + ' · ⚡' + fmt(v.power) + '</span></button>'; }).join('') + '</div>'
          : '<p class="muted">No zombies yet. Raise one from a grave below.</p>') +
        ((j.held || []).length ? '<p class="cl-held">⏳ Your offerings are waiting on ' + j.held.map(function (h) { return '<a href="#g=' + h.grave.id + '">' + esc(petName(h.grave)) + '</a> (' + h.n + ')'; }).join(', ') + '. Open the grave to finish the raise.</p>' : '') +
        '<p class="small muted">🗑️ Your discard pile can feed the dead: ' + (n ? pile.map(function (c, k) { return c ? fmt(c) + ' ' + TIERS[k] : ''; }).filter(Boolean).join(' · ') : 'empty. Discard pets on My Pets first.') + '</p>';
      box.querySelectorAll('[data-z]').forEach(function (b) { b.onclick = function () { location.hash = 'z=' + b.getAttribute('data-z'); }; });
      Z.forEach(function (z) { petPic(box.querySelector('[data-pic="' + z.id + '"]'), z, true); });
    });
  }
  function graves() {
    var host = $('clGraves'), pager = $('clPager'), b = L.base(); if (!host) return;
    if (!b) { host.innerHTML = trouble({ error: 'no server' }); return; }
    /* Dec 6 2026 (live probe at 4x CPU): a second read of the same list blanked the graves for a moment, so a tap landed on nothing. Rows on
     * screen stay (dimmed) until the new answer replaces them. */
    if (host.querySelector('[data-g]')) host.style.opacity = '0.6'; else host.innerHTML = '<p class="muted">Reading the graves…</p>';
    var per = window.matchMedia && matchMedia('(max-width: 640px)').matches ? 12 : 24, me = L.me();
    var qs = ['per=' + per, 'page=' + finder.page, 'sort=' + finder.sort];
    if (finder.diff) qs.push('diff=' + finder.diff); if (finder.q) qs.push('text=' + encodeURIComponent(finder.q)); if (finder.mine && me) qs.push('mine=1', 'owner=' + encodeURIComponent(me)); /* sort-filter audit (Dec 6 2026): the server's index filters by owner only with mine=1, so My graves listed everybody's graves */
    if (!finder.q && !finder.mine && !finder.closed) qs.push('raisable=1'); /* the plain list holds graves that can be raised now (chip says 'All open'); 'Show every grave' really shows every grave, closed ones too */
    var my = ++req.graves;
    fetch(b + '/xp/v1/graves?' + qs.join('&'), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : { error: 'server ' + r.status }; }, function () { return { error: 'offline' }; }).then(function (j) {
      if (my !== req.graves || !cur || cur.kind !== 'home') return;
      host.style.opacity = '';
      if (!j || j.error || !Array.isArray(j.rows)) { host.innerHTML = trouble(j, 'The graves could not be read.'); host.querySelector('[data-retry]').onclick = graves; return; }
      if (!j.rows.length) { host.innerHTML = '<p class="muted">No grave matches' + (finder.q ? ' "' + esc(finder.q) + '"' : '') + '. <button type="button" class="btn ghost" id="clAll">Show every grave</button></p>'; $('clAll').onclick = function () { finder = { q: '', diff: '', sort: 'easiest', page: 0, mine: false, closed: true }; showHome(); }; pager.innerHTML = ''; return; }
      host.innerHTML = j.rows.map(function (g) { var t = Math.max(0, Math.min(3, g.tier | 0));
        return '<button type="button" class="cl-grave" data-g="' + g.id + '"><canvas width="52" height="62" data-stone="' + g.id + '" aria-hidden="true"></canvas><span class="cl-gname">' + esc(g.name || '#' + g.id) + '</span><span class="small">#' + g.id + ' · ' + esc(g.spl || g.species) + '</span>' + tierChip(g.mythic ? 3 : t) +
          '<span class="small">' + (g.state ? '🔒 ' + esc(g.state) : g.open ? '🕯️ altar open' : 'needs 1 ' + esc(TIERS[g.need | 0]) + '+') + ' · ⚡' + fmt(g.power) + '</span></button>'; }).join('');
      host.querySelectorAll('[data-g]').forEach(function (el) { el.onclick = function () { location.hash = 'g=' + el.getAttribute('data-g'); }; });
      j.rows.forEach(function (g) { var c = host.querySelector('[data-stone="' + g.id + '"]'); stone(c, { id: g.id, art: { species: g.species }, stage: g.stage, tier: Math.max(0, Math.min(3, g.tier | 0)), state: g.state, crumbles: g.crumbles, open: !!g.open, mythic: !!g.mythic, ghost: true }); });
      pager.innerHTML = (j.page > 0 ? '<button type="button" class="btn ghost" data-pg="-1">← Back</button>' : '') + '<span class="small muted">Page ' + (j.page + 1) + ' of ' + j.pages + ' · ' + fmt(j.matched) + ' graves</span>' + (j.page + 1 < j.pages ? '<button type="button" class="btn ghost" data-pg="1">More →</button>' : '');
      pager.querySelectorAll('[data-pg]').forEach(function (x) { x.onclick = function () { finder.page = Math.max(0, finder.page + Number(x.getAttribute('data-pg'))); graves(); host.scrollIntoView({ block: 'start' }); }; });
    });
  }
  function connect() { if (!window.V2Wallet) return; V2Wallet.connect().then(function (a) { try { localStorage.setItem('xcpets-v2-me', a); } catch (e) { } route(); }, function (e) { flash('⚠️ ' + ((e && e.message) || 'The wallet did not connect.')); }); }
  /* ---------- one grave ---------- */
  /* the zombie a raise makes: the rules' cemPreview formula over the shares the server sent (times = 1 + 2 x (1 - keep), at most cap) */
  function raiseMath(G, cnt) {
    var keep = 1, k, j, n = 0; (G.held ? G.held.s : []).forEach(function (s) { keep *= 1 - s; }); (G.graveGear || []).forEach(function (s) { keep *= 1 - s; });
    for (k = 0; k < 4; k++) for (j = 0; j < cnt[k]; j++) { keep *= 1 - G.lists[k].s[j]; n++; }
    if (G.flat) keep = 1;
    var times = Math.min(G.cap, 1 + 2 * (1 - keep)); return { times: times, power: Math.round(G.deathPower * times), n: n, keep: keep };
  }
  function gain(G, cnt, k) { if (cnt[k] >= G.lists[k].s.length) return 0; var a = raiseMath(G, cnt); var c2 = cnt.slice(); c2[k]++; return raiseMath(G, c2).power - a.power + (raiseMath(G, c2).times - a.times) * 1e-3; }
  function meetsNeed(G, cnt) { if (G.held && G.held.pets.some(function (p) { return p.tier >= G.need; })) return true; for (var k = G.need; k < 4; k++) if (cnt[k] > 0) return true; return false; }
  /* the old altar's milestones (the rules' CEM.MILESTONES: Shambler 1.5x, Ghoul 2x, Revenant 2.5x, Dread 2.8x): the rank a raise reaches, and
   * "To Ghoul" picks like the old altar's buttons: the needed rarity first, then the lowest rarity (ripe first), until it gets there */
  function rankOf(G, m) { if (!m.n && !(G.held && G.held.n)) return 'NOT RISEN YET'; var r = 'Risen'; (G.miles || []).forEach(function (x) { if (m.times + 1e-9 >= x[0]) r = x[1]; }); return r; }
  function toMile(G, at) { if (G.flat || at > G.cap + 1e-9) return null; var cnt = preset(G, 'cheap'); if (!cnt) return null; var keep = raiseMath(G, cnt).keep, want = 1 - (at - 1) / 2 + 1e-12, k;
    if (keep <= want) return cnt;
    var pw = function (kp) { return G.deathPower * Math.min(G.cap, 1 + 2 * (1 - kp)); }; /* like the old altar: a pet that adds under 1 power is left out with the rest of its rarity */
    for (k = 0; k < 4; k++) while (cnt[k] < G.lists[k].s.length) { var k2 = keep * (1 - G.lists[k].s[cnt[k]]); if (pw(k2) - pw(keep) < 1) break; keep = k2; cnt[k]++; if (keep <= want) return cnt; }
    return null; }
  /* presets: cheapest (one pet of the needed rarity), best value (stop when the next pet adds under a quarter of what the first one did), max power (stop under 1 power) */
  function preset(G, how) {
    var cnt = [0, 0, 0, 0], k, first = 0;
    if (!meetsNeed(G, cnt)) { for (k = G.need; k < 4; k++) if (G.lists[k].s.length) { cnt[k] = 1; break; } if (!meetsNeed(G, cnt)) return null; }
    if (how === 'cheap') return cnt;
    for (var guard = 0; guard < 2400; guard++) {
      var best = -1, bg = 0; for (k = 0; k < 4; k++) { var g = gain(G, cnt, k); if (g > bg) { bg = g; best = k; } }
      if (best < 0) break; if (!first) first = bg;
      if (bg < 1 || (how === 'value' && bg < first / 4)) break;
      cnt[best]++;
    }
    return cnt;
  }
  /* quiet = a new block: the grave on screen stays as it is until the fresh answer is here, and a failed refresh keeps it (Dec 6 2026) */
  function showGrave(id, quiet) {
    if (!quiet) { cur = { kind: 'grave', id: id }; scene(false); root.innerHTML = '<p class="muted">Digging up grave #' + esc(id) + '…</p>'; }
    var my = ++req.screen; L.place('cem', { view: 'grave', id: id }, quiet ? null : waitNote(root, my, function () { return req.screen; })).then(function (G) {
      if (my !== req.screen || !cur || cur.id !== id) return;
      if (quiet && !(G && (G.ok || G.risen))) return;
      if (G && G.risen) { location.hash = 'z=' + G.risen; return; } /* it rose (maybe our own raise): its zombie screen */
      if (!G || !G.ok) { root.innerHTML = '<p><a href="#" class="btn ghost">← All graves</a></p>' + trouble(G, 'This grave could not be read.'); root.querySelector('[data-retry]').onclick = function () { showGrave(id); }; return; }
      cur.G = G; paintGrave(G);
    });
  }
  function paintGrave(G) {
    keepWrap = stageApi && stageFor === +G.grave.id ? document.querySelector('#clAltar .alt-cvwrap') : null;
    var g = G.grave, v = G.view || {}, me = L.me(), why = G.whyMe || v.why, A = v.altar, held = G.held, cnt = cur.cnt || [0, 0, 0, 0]; /* starts empty, as the old altar did: the player throws the pets */
    cur.cnt = cnt; var total0 = G.lists.reduce(function (a, x) { return a + x.n; }, 0);
    root.innerHTML = '<p><a href="#" class="btn ghost">← All graves</a></p><section class="cl-grave-hero">' + (why || !me ? '<div class="cl-pics"><canvas id="clStone" width="104" height="124"></canvas><canvas id="clGhost" width="32" height="32" class="cl-ghost"></canvas></div>' : '') + /* a grave you can raise shows on the altar below */
      '<div><h1 class="meme cl-h">🩸 ' + (why || !me ? esc(petName(g)) : 'Sacrifice for ' + esc(g.name || ('#' + g.id))) + '</h1><p>' + tierChip(g.tier) + ' ' + esc(g.spl || g.species) + (g.mgDead ? ' · <b class="cl-myth">Mythic grave</b>' : '') + (g.owner ? ' · was ' + (g.owner === me ? 'yours' : esc(short(g.owner))) : '') + '</p>' +
      '<p class="small">Power at death ⚡' + fmt(G.deathPower) + ' · a raise makes it up to ' + G.cap + '× stronger' + (v.ageFactor && v.ageFactor < 1 ? ' (an old grave gives ' + pct(v.ageFactor) + ' of the power per pet)' : '') + '.</p>' +
      (A ? '<p class="small">🕯️ An altar is open here (closes in ' + days(A.closesIn) + ').</p>' : '') + '</div></section>' +
      roadBox(G.road) +
      (why ? '<div class="cl-card cl-closed"><p>🔒 This grave can not be raised: ' + esc(why) + '.</p></div>' : !me ? '<div class="cl-card"><p>Connect your wallet to raise this grave.</p><button type="button" class="btn" id="clConnect">Connect wallet</button></div>' :
        '<section class="cl-raise"><div id="clAltar" class="cl-altar"></div><div class="cl-altar-btns"><button type="button" class="btn ghost" id="clSee" hidden>👁️ See the rise</button><button type="button" class="btn ghost cl-snd" id="clSnd" aria-label="Altar sounds" aria-pressed="false" hidden>🔇</button></div><div class="cl-meter"><div class="cl-meter-top"><b class="meme cl-rank" id="clRank"></b><b id="clPow"></b></div><div class="cl-blood"><i id="clFill"></i><em>BLOOD SPILLED</em>' + (G.miles || []).filter(function (x) { return x[0] < G.cap; }).map(function (x) { var at = Math.round((x[0] - 1) / Math.max(0.01, G.cap - 1) * 1000) / 10; return '<span class="cl-mile" style="left:' + at + '%" title="' + esc(x[1]) + ' at ' + x[0] + '×"><small>' + esc(x[1]) + '</small></span>'; }).join('') + '</div><p class="small" id="clTimes"></p></div>' +
        '<p class="cl-need' + (G.need >= 2 ? ' hard' : '') + '">' + (G.held && G.held.n ? '⏳ ' + G.held.n + ' of your offerings already wait here and count. ' : '') + 'Needs at least 1 <b>' + esc(G.needLabel) + '</b> or better.</p>' +
        '<div class="cl-presets" role="group" aria-label="Quick picks"><button type="button" class="cl-chip" data-pre="cheap">Cheapest</button>' + (G.miles || []).map(function (x, i) { var c = toMile(G, x[0]); return c ? '<button type="button" class="cl-chip" data-mile="' + i + '">To ' + esc(x[1]) + ' <small>' + fmt(c[0] + c[1] + c[2] + c[3]) + '</small></button>' : ''; }).join('') + '<button type="button" class="cl-chip" data-pre="value">⭐ Best value</button><button type="button" class="cl-chip" data-pre="max">Max power</button></div>' +
        '<div class="cl-rows">' + [0, 1, 2, 3].map(function (k) { var n = G.lists[k].n; return '<div class="cl-row' + (n ? '' : ' empty') + '" style="--tc:' + TC[k] + '"><span class="cl-rl">' + TIERS[k] + (k >= G.need ? ' ✓' : '') + '<small>' + fmt(n) + ' in your pile</small></span><button type="button" class="cl-step" data-k="' + k + '" data-d="-1" aria-label="one less ' + TIERS[k] + '">−</button><input type="number" inputmode="numeric" min="0" max="' + G.lists[k].s.length + '" value="0" data-n="' + k + '" aria-label="' + TIERS[k] + ' pets"' + (n ? '' : ' disabled') + '><button type="button" class="cl-step" data-k="' + k + '" data-d="1" aria-label="one more ' + TIERS[k] + '">+</button></div>'; }).join('') + '</div>' +
        '<p class="small muted">' + (total0 ? 'Only pets you discarded (🗑️ on chain) go in, ripe ones first (they count 1.5×). Mythics and tokenized pets never do.' : 'Your discard pile is empty. Discard pets you do not want on My Pets, then come back.') + '</p>' +
        '<div class="cl-dock"><div id="clSum" class="small"></div><button type="button" class="btn cl-go" id="clRaise">🔪 SACRIFICE</button></div></section>');
    if ($('clStone')) stone($('clStone'), { id: g.id, art: g.art || { species: g.species }, stage: g.stage, tier: g.tier, state: g.graveState, crumbles: g.crumbles, open: !!A, mythic: !!g.mgDead });
    if ($('clGhost')) petPic($('clGhost'), g, false);
    if ($('clConnect')) $('clConnect').onclick = connect;
    if (why || !me) return;
    root.querySelectorAll('[data-pre]').forEach(function (b) { b.onclick = function () { var c = preset(G, b.getAttribute('data-pre')); if (!c) { flash('You have no ' + G.needLabel + ' or better pet in your discard pile, and this grave needs one.'); return; } cur.cnt = c; upd(); }; });
    root.querySelectorAll('[data-mile]').forEach(function (b) { b.onclick = function () { var c = toMile(G, G.miles[+b.getAttribute('data-mile')][0]); if (c) { cur.cnt = c; upd(); } }; });
    root.querySelectorAll('.cl-step').forEach(function (b) { b.onclick = function () { var k = +b.getAttribute('data-k'); cur.cnt[k] = Math.max(0, Math.min(G.lists[k].s.length, cur.cnt[k] + Number(b.getAttribute('data-d')))); upd(); }; });
    root.querySelectorAll('[data-n]').forEach(function (inp) { inp.oninput = function () { var k = +inp.getAttribute('data-n'); cur.cnt[k] = Math.max(0, Math.min(G.lists[k].s.length, Math.floor(Number(inp.value) || 0))); upd(true); }; });
    $('clRaise').onclick = function () { raise(G); };
    upd(); altarStage(G);
  }
  function upd(typing) {
    var G = cur.G, cnt = cur.cnt, m = raiseMath(G, cnt), c = G.costs, cost = m.n ? c.seance0 + m.n * c.pledge : 0, ok = meetsNeed(G, cnt) && m.n > 0;
    if (!typing) root.querySelectorAll('[data-n]').forEach(function (inp) { inp.value = cnt[+inp.getAttribute('data-n')]; });
    $('clPow').innerHTML = '⚡' + fmt(G.deathPower) + ' → <span class="cl-big">' + fmt(m.power) + '</span>';
    $('clFill').style.width = Math.round(Math.max(0, (m.times - 1) / Math.max(0.01, G.cap - 1)) * 100) + '%';
    $('clTimes').textContent = (m.n ? m.times.toFixed(2) + '× its old power' : 'Pick pets to see how strong it rises') + (m.times >= G.cap - 0.01 ? ' (the top!)' : '');
    $('clRank').textContent = rankOf(G, m); var nx = (G.miles || []).filter(function (x) { return x[0] > m.times + 1e-9 && x[0] <= G.cap; })[0];
    if (nx && m.n) $('clTimes').textContent += ' · +' + fmt(Math.max(1, Math.round(G.deathPower * nx[0]) - m.power)) + ' power to reach ' + nx[1];
    var nextG = 0, k; for (k = 0; k < 4; k++) nextG = Math.max(nextG, gain(G, cnt, k));
    var burns = Math.max(1, Math.ceil(m.n / 2000));
    $('clSum').innerHTML = m.n ? '<b>' + fmt(m.n) + ' pet' + (m.n === 1 ? '' : 's') + '</b> · ' + burns + ' burn' + (burns === 1 ? '' : 's') + ' · <b class="cl-xcp">' + xcp(cost) + '</b><br><span class="muted">' + (ok ? (nextG < 1 ? 'One more pet would add almost nothing.' : 'One more pet adds about ⚡' + fmt(nextG) + '.') : 'Add at least 1 ' + esc(G.needLabel) + ' or better.') + '</span>' : 'Pick some discards above.';
    throwTo(G, cnt);
    var r = $('clRaise'); r.disabled = !ok; r.textContent = ok ? '🔪 SACRIFICE ' + fmt(m.n) + ' PET' + (m.n === 1 ? '' : 'S') + ' · ' + xcp(cost) : '🔪 SACRIFICE';
  }
  function raise(G) {
    var cnt = cur.cnt.slice(), m = raiseMath(G, cnt), id = G.grave.id;
    askPlan({ kind: 'seance', id: id, cnt: cnt.join('.') }, function (P) {
      var pv = P.preview || { power: m.power, times: m.times }, warns = [];
      if (Math.abs((pv.power || 0) - m.power) > Math.max(2, m.power * 0.02)) warns.push('The newest block changed the numbers a little: it now rises with ⚡' + fmt(pv.power) + '.');
      if (cnt[3] > 0) warns.push('This uses ' + cnt[3] + ' Legendary pet' + (cnt[3] === 1 ? '' : 's') + ' from your discard pile. They are gone for good.');
      if (m.times >= G.cap - 0.01) { var less = preset(G, 'max'); if (less && less.reduce(function (a, b) { return a + b; }, 0) < m.n) warns.push('Fewer pets would already reach the top power. Press Max power for the smallest pick.'); }
      sheet({ pet: G.grave, title: 'Raise ' + petName(G.grave), what: 'Offer <b>' + cnt.map(function (c, k) { return c ? c + ' ' + TIERS[k] : ''; }).filter(Boolean).join(' + ') + '</b> from your discard pile. It rises as your zombie with about <b>⚡' + fmt(pv.power) + '</b> (' + (pv.times || m.times).toFixed(2) + '×).',
        total: P.total, plans: P.plans, warns: warns, done: function () { cur.cnt = null; showGrave(id); } });
    });
  }
  /* ---------- one zombie ---------- */
  function showZombie(id, quiet) {
    if (!quiet) { cur = { kind: 'zombie', id: id }; scene(false); root.innerHTML = '<p class="muted">Calling zombie #' + esc(id) + '…</p>'; }
    var my = ++req.screen; L.place('cem', { view: 'zombie', id: id }, quiet ? null : waitNote(root, my, function () { return req.screen; })).then(function (Z) {
      if (my !== req.screen || !cur || cur.id !== id) return;
      if (quiet && !(Z && Z.ok)) return;
      if (!Z || !Z.ok) { root.innerHTML = '<p><a href="#" class="btn ghost">← Cemetery</a></p>' + trouble(Z, 'This zombie could not be read.'); root.querySelector('[data-retry]').onclick = function () { showZombie(id); }; return; }
      cur.Z = Z; paintZombie(Z);
    });
  }
  function paintZombie(Z) {
    var z = Z.zombie, v = Z.view || {}, c = Z.costs, H = Z.halo, h = v.mfed ? 1 : v.hunger || 0, res = v.res || {};
    var feedN = Z.feed ? Z.feed.map(function (x) { return x.n; }) : [0, 0, 0, 0], feedable = feedN.some(function (n) { return n > 0; });
    root.innerHTML = '<p><a href="#" class="btn ghost">← Cemetery</a></p><section class="cl-grave-hero"><div class="cl-pics"><canvas id="clZpic" width="32" height="32" class="cl-zbig"></canvas></div><div><h1 class="meme cl-h">🧟 ' + esc(petName(z)) + '</h1><p>' + tierChip(z.tier) + ' ' + esc(z.spl || z.species) + (v.mythic ? ' · <b class="cl-myth">Mythic zombie</b>' : '') + '</p>' +
      '<p>⚡<b class="cl-big">' + fmt(v.power) + '</b> power · ' + (v.times ? v.times.toFixed(2) + '× (top ' + v.cap + '×)' : '') + '</p>' +
      '<div class="cl-bar big"><i style="width:' + Math.round(h * 100) + '%"></i></div><p class="small">' + (v.mfed ? 'Mythic-fed: cured forever, never hungry.' : v.feral ? '😡 FERAL. Feed it now or it crumbles in ' + days(v.crumbleIn || 0) + '.' : 'Full for ' + days(v.hungerLeft || 0) + ' more.') + '</p></div></section>' +
      roadBox(Z.road) +
      (Z.mine && Z.unleash ? (Z.unleash.pick ? /* PICK THE MEAL (Evan, Dec 9 2026): name the Mythic, one burn */
        '<section class="cl-card"><h2 class="meme">🌕 Unleash it</h2><p class="small">The first step on the Road to Mythic God. Pick which of your ' + fmt(Z.unleash.pickable) + ' Mythic' + (Z.unleash.pickable === 1 ? '' : 's') + ' it eats: six blocks after the burn it eats exactly that one and is cured forever. The eaten Mythic leaves a violet grave, and a God can rise from it.</p><button type="button" class="btn" id="clMealPick">🍽️ Pick the Mythic it eats</button>' +
        (Z.unleash.edible ? ' <button type="button" class="btn ghost" id="clUnleash">🎲 Let the block hash pick · ' + xcp(Z.unleash.cost) + '</button>' : '') + '</section><section class="cl-card" id="clMeals" hidden></section>'
        : '<section class="cl-card"><h2 class="meme">🌕 Unleash it</h2><p class="small">The first step on the Road to Mythic God. Six blocks after the burn it eats one of your ' + fmt(Z.unleash.edible) + ' Mythic' + (Z.unleash.edible === 1 ? '' : 's') + ', picked by that block\'s hash (you don\'t choose which), and is cured forever. The eaten Mythic leaves a violet grave.</p><button type="button" class="btn" id="clUnleash">🌕 Unleash · ' + xcp(Z.unleash.cost) + '</button></section>') : '') +
      (!Z.mine ? '<section class="cl-card"><p>This zombie belongs to ' + esc(short(z.owner)) + '.</p>' +
        (Z.huntable === undefined ? '<p class="small muted">Hunts are on the <a href="' + CLASSIC + '">classic Cemetery</a> until the game server is updated.</p>' : /* an older game server sends no hunt fields */
        Z.huntable ? '<p class="small">It is FERAL: anyone can hunt it. If your pet wins, the zombie becomes yours.</p><button type="button" class="btn cl-red" id="clHunt1">⚔️ Hunt it · ' + xcp(Z.huntCost) + '</button>'
          : '<p class="small muted">' + (v.mfed ? 'Cured by a Mythic meal: it can never be hunted.' : !L.me() ? (v.feral ? 'Feral: connect a wallet to hunt it.' : 'Only a feral zombie can be hunted.') : v.feral ? 'It is waiting for its Mythic meal and can\'t be hunted until then.' : 'Fed, so it can\'t be hunted. It goes feral in ' + days(v.hungerLeft || 0) + ' unless its owner feeds it.') + '</p>') +
        '</section><section class="cl-card" id="clHunters" hidden></section>' : v.mfed ? '' :
        '<section class="cl-card"><h2 class="meme">🍖 Feed it</h2><p class="small">One meal fills its hunger again and adds a little power. A meal is one pet from your discard pile (' + xcp(c.zmeal) + ' each).</p>' +
        (feedable ? '<div class="cl-presets">' + [0, 1, 2, 3].map(function (k) { return feedN[k] ? '<button type="button" class="cl-chip" data-feed="' + k + '" style="--tc:' + TC[k] + '">Feed 1 ' + TIERS[k] + ' <small>(' + fmt(feedN[k]) + ')</small></button>' : ''; }).join('') + '</div>' : '<p class="muted">Your discard pile is empty.</p>') + '</section>' +
        (H ? '<section class="cl-card cl-halo" id="clHaloBox"><h2 class="meme">😇 Light the halo</h2><p class="muted">Chance to come back now: <b>' + pct(H.chance) + '</b>. Lighting the candles…</p></section>' : '') +
        '<section class="cl-card"><h2 class="meme">✨ Resurrect</h2><p class="small">Try to bring it back to life (' + pct(res.chance || 0) + ' chance with its halo points). If it fails, it turns to dust.</p><button type="button" class="btn" id="clRes">✨ Resurrect · ' + xcp(c.resurrect) + '</button></section>') +
      '<p class="small muted">Gear offerings are on the <a href="' + CLASSIC + '">classic Cemetery</a> for now.</p>';
    petPic($('clZpic'), z, true);
    if (!Z.mine) { var hb = /** @type {HTMLButtonElement} */ ($('clHunt1')); if (hb) hb.onclick = function () { hb.disabled = true; huntPick(Z); }; return; }
    if ($('clUnleash')) $('clUnleash').onclick = function () { askPlan({ kind: 'unleash', id: z.id }, function (P) { sheet({ pet: z, up: 1, title: 'Unleash ' + petName(z), what: 'In 6 blocks <b>' + esc(petName(z)) + '</b> eats one of your ' + fmt(Z.unleash.edible) + ' Mythics, picked by the block hash, and is cured forever. The eaten Mythic leaves a violet grave you can raise as a Mythic zombie.', total: P.total, plans: P.plans,
      warns: ['One of your Mythics will be eaten, and you don\'t choose which.' + (Z.unleash.pick ? ' Use "Pick the Mythic it eats" to choose.' : ' Move or use any Mythic you want to keep first.')], done: function () { showZombie(z.id); } }); }); };
    var mp = /** @type {HTMLButtonElement} */ ($('clMealPick')); if (mp) mp.onclick = function () { mp.disabled = true; mealPick(Z); };
    root.querySelectorAll('[data-feed]').forEach(function (b) { b.onclick = function () { var k = +b.getAttribute('data-feed'), cnt = [0, 0, 0, 0]; cnt[k] = 1;
      askPlan({ kind: 'zfeed', id: z.id, cnt: cnt.join('.') }, function (P) { sheet({ pet: z, up: 1, title: 'Feed ' + petName(z), what: 'Feed it <b>1 ' + TIERS[k] + '</b> from your discard pile (ripe first). Its hunger fills up again.', total: P.total, plans: P.plans, warns: [k === 3 ? 'This uses a Legendary pet. A Common fills the hunger just the same.' : ''], done: function () { showZombie(z.id); } }); }); }; });
    if (H) haloStart(Z);
    if ($('clRes')) $('clRes').onclick = function () { askPlan({ kind: 'resurrect', id: z.id }, function (P) { sheet({ pet: z, up: 1, title: 'Resurrect ' + petName(z), what: 'A <b>' + pct(res.chance || 0) + '</b> chance it lives again for good. A miss turns it to dust.', total: P.total, plans: P.plans, warns: [(res.chance || 0) < 0.3 ? 'The chance is low. Halo points raise it first.' : '', haloN() ? 'The ' + fmt(haloN()) + ' pet' + (haloN() === 1 ? '' : 's') + ' you picked for the halo ' + (haloN() === 1 ? 'is' : 'are') + ' not given yet, so ' + (haloN() === 1 ? 'it does' : 'they do') + ' not count in this try.' : '', haloWait(z.id).n ? 'Your last sacrifice is still on its way. Wait for it to land first, so its halo points count.' : ''], done: function () { showZombie(z.id); } }); }); };
  }
  /* ---------- the halo (Dec 29 2026, Jake: "Adding halo points should be more fun") ----------
   * It was a slider and a line of text. Now: tap a rarity and that pet flies up as an angel and lights its share of the halo over the zombie
   * (js/v2-halo-shrine.js); hold to send a stream; Fill it = the fewest pets. The odds are the rules' own V2Rules.cemResInfo at that many
   * points (the rules file is already here for drawing hybrids), the exact burn is still the server's plan. Picks survive a new block. */
  var shrine = null, shrineFor = 0, shrineEl = null;
  function haloN() { return cur && cur.halo ? V2HaloShrine.count(cur.halo) : 0; }
  /* my sacrifices to this zombie still on their way (count tags pet:rr / zr:Z:L3C1, Z in base 32): they light the halo first */
  function haloWait(id) { var o = { n: 0, cnt: [0, 0, 0, 0] }, key = Number(id).toString(32).toUpperCase(); try { L.pending().forEach(function (p) { var t = String(p.tag).split(':'); if (t[0] !== 'pet' || !/^(rr|zr|rpl|zfeed|rplg)$/.test(t[1]) || t[2] !== (/^(rr|zr)$/.test(t[1]) ? key : String(id))) return; o.n++;
    if (/^(rr|zr)$/.test(t[1]) && t.length === 4) t[3].replace(/([CURL])(\d+)/g, function (m, c, n) { o.cnt[TK.indexOf(c)] += +n; return m; }); }); } catch (e) { } return o; }
  function haloStop() { if (shrine) shrine.stop(); shrine = null; shrineFor = 0; shrineEl = null; }
  function haloStart(Z) { art(function () { funJs('anim', function () { funJs('halo', function () { if (!cur || cur.Z !== Z || !$('clHaloBox')) return; haloPaint(Z); }); }); }); }
  function haloPaint(Z) {
    var box = $('clHaloBox'), z = Z.zombie, H = Z.halo, c = Z.costs, V = window.V2Rules, S = window.V2HaloShrine;
    if (!V || !V.cemResInfo || !S) { box.innerHTML = '<h2 class="meme">😇 Halo points</h2><p>Part of this page did not load. Reload it, or use the <a href="' + CLASSIC + '">classic Cemetery</a>.</p>'; return; }
    var P = V.CEM.POINTS, b = (L._last.tip || 0) + 1, FW = { byId: {}, items: {}, pets: [], cem: { altars: {} } }, wait = haloWait(z.id), memo = {};
    function info(p) { return memo[p] || (memo[p] = V.cemResInfo(FW, { id: z.id, owner: z.owner, tier: z.tier, mgDead: z.mgDead, zombie: { halo: p, rpl: [] } }, b)); }
    var I0 = info(H.points), full = I0.full, min = I0.min, base = Math.min(full, H.points + S.sum(wait.cnt, P)), gap = full - base;
    var have = H.avail.map(function (n, k) { return Math.max(0, n - wait.cnt[k]); }), any = have.some(function (n) { return n > 0; });
    var cnt = (cur.halo || [0, 0, 0, 0]).map(function (n, k) { return Math.min(n, have[k]); }); cur.halo = cnt = S.trim(gap > 0 ? cnt : [0, 0, 0, 0], P, gap); var hist = [];
    box.innerHTML = '<h2 class="meme">😇 Light the halo</h2><div id="clShrine"></div>' +
      '<div class="cl-odds"><span class="small">Chance to come back to life</span><b id="clOdds"></b></div>' +
      '<div class="cl-hbar" role="img" id="clHbar"><i class="now"></i><i class="new"></i>' + (min < full ? '<span style="left:' + min / full * 100 + '%"><small>CAN TRY</small></span>' : '') + '</div><p class="small" id="clHpts"></p>' +
      (wait.n ? '<p class="cl-held">⏳ ' + (S.count(wait.cnt) ? 'Your last ' + fmt(S.count(wait.cnt)) + ' pet' + (S.count(wait.cnt) === 1 ? ' is' : 's are') + ' already counted here. They land' : 'A sacrifice for this zombie is on its way. It lands') + ' with the next Bitcoin block.</p>' : '') +
      (gap <= 0 ? '<p class="cl-hfull">The halo is full. These are the best odds it can get, so no more pets are needed.</p>' : !any ? '<p class="muted">Your discard pile is empty. Discard pets you do not want on My Pets, then come back.</p>' :
        '<div class="cl-jars">' + [3, 2, 1, 0].map(function (k) { return '<button type="button" class="cl-jar" data-jar="' + k + '" style="--tc:' + TC[k] + '"><canvas width="32" height="32" data-jpic="' + k + '" aria-hidden="true"></canvas><b>' + TIERS[k] + '</b><span class="cl-jp">+' + P[k] + '</span><small></small><em hidden></em></button>'; }).join('') + '</div>' +
        '<div class="cl-presets"><button type="button" class="cl-chip" id="clHFill">⭐ Fill it</button><button type="button" class="cl-chip" id="clHUndo">↩️ Undo</button><button type="button" class="cl-chip" id="clHNone">Clear</button></div><p class="small cl-warnx" id="clHTip" hidden></p>' +
        '<p class="small">Tap to send a pet up, hold for a stream. They all cost the same, so rarer pets light more for your XCPETS. It eats them for good, and that fills its hunger too.</p>' +
        '<div class="cl-dock"><span id="clHaloSum" class="small"></span><button type="button" class="btn cl-go cl-gold" id="clHaloGo"></button></div>') +
      '<button type="button" class="btn ghost cl-snd cl-hsnd" id="clHSnd" aria-label="Halo sounds"></button>';
    /* the scene stays the same through a new block's repaint: only its points move on */
    var host = $('clShrine'); if (shrine && shrineFor === z.id && shrineEl) { host.appendChild(shrineEl); shrine.points(base); shrine.picked(S.sum(cnt, P)); shrine.hold(false); }
    else { haloStop(); shrine = S.mount(host, { zombie: z, points: base, min: min, full: full }); shrineFor = z.id; shrineEl = host.firstChild; if (shrine) shrine.picked(S.sum(cnt, P)); }
    var snd = $('clHSnd'); if (window.V2Sound) { var sh = function () { var on = V2Sound.on('fx'); snd.textContent = on ? '🔊' : '🔇'; snd.setAttribute('aria-pressed', String(on)); }; sh(); snd.onclick = function () { V2Sound.speaker(!V2Sound.on('fx')); sh(); }; } else snd.hidden = true;
    function pic(k, i) { var L2 = ((H.pics || [])[k] || []).slice(wait.cnt[k]); return L2.length ? L2[i % L2.length] : { id: -1 - k, tier: k }; } /* an older game server sends no pictures: a little soul flies instead */
    function points() { return Math.min(full, base + S.sum(cnt, P)); }
    function show() { var n = S.count(cnt), p = points(), A = info(base), B = info(p), cost = n * c.rpl;
      $('clOdds').innerHTML = (n ? '<span class="was">' + pct(A.chance) + '</span> → ' : '') + '<span class="cl-big' + (p >= full ? ' max' : '') + '">' + pct(B.chance) + '</span>';
      var bar = /** @type {any} */ ($('clHbar')); bar.querySelector('.now').style.width = base / full * 100 + '%'; bar.querySelector('.new').style.width = (p - base) / full * 100 + '%'; $('clHbar').setAttribute('aria-label', p + ' of ' + full + ' halo points');
      $('clHpts').textContent = fmt(p) + ' of ' + fmt(full) + ' halo points' + (p < min ? ' · ' + fmt(min - p) + ' more to try' : p >= full ? ' · best odds' : '');
      if (!$('clHaloGo')) return;
      root.querySelectorAll('[data-jar]').forEach(function (e) { var k = +e.getAttribute('data-jar'), left = have[k] - cnt[k]; e.disabled = left <= 0 || p >= full; e.querySelector('small').textContent = fmt(left) + ' left'; var up = e.querySelector('em'); up.hidden = !cnt[k]; up.textContent = '×' + fmt(cnt[k]); e.classList.toggle('on', cnt[k] > 0); });
      [['clHFill', p >= full], ['clHUndo', !hist.length], ['clHNone', !n]].forEach(function (x) { /** @type {any} */ ($(x[0])).disabled = x[1]; });
      var better = n ? S.fill(have, P, p - base) : null, m = better ? S.count(better) : 0, tip = $('clHTip'); tip.hidden = !(m && n - m >= 3 && S.sum(better, P) >= p - base);
      if (!tip.hidden) { tip.innerHTML = 'The same halo takes only <b>' + fmt(m) + ' pet' + (m === 1 ? '' : 's') + '</b> (' + xcp(m * c.rpl) + ') if rarer ones go up. <button type="button" class="cl-chip" id="clHSwap">Swap to those</button>'; $('clHSwap').onclick = function () { put(better); }; }
      $('clHaloSum').innerHTML = n ? '<b>' + cnt.map(function (x, k) { return x ? fmt(x) + ' ' + TIERS[k] : ''; }).filter(Boolean).join(' + ') + '</b>' : 'No pets sent up yet.';
      var go = /** @type {any} */ ($('clHaloGo')); go.disabled = !n; go.textContent = n ? '😇 GIVE ' + fmt(n) + ' PET' + (n === 1 ? '' : 'S') + ' · ' + xcp(cost) : '😇 GIVE'; }
    /* put(next): change the picks and let the scene follow (at most 6 pets fly, the rest just light up) */
    function put(next, quiet) { var old = cnt; if (!quiet) hist.push(old.slice()); cur.halo = cnt = next.slice(); if (shrine) { shrine.picked(S.sum(cnt, P)); var fly = [], gone = 0;
        for (var k = 3; k >= 0; k--) { for (var j = old[k]; j < cnt[k] && fly.length < 6; j++) fly.push([pic(k, j), P[k]]); gone += Math.max(0, old[k] - cnt[k]); }
        if (gone) shrine.back(gone); var s0 = shrine; fly.forEach(function (f, i) { if (!i) s0.give(f[0], f[1]); else setTimeout(function () { if (shrine === s0 && S.count(cnt) > i) s0.give(f[0], f[1]); }, i * 130); }); }
      show(); }
    function add(k) { if (cnt[k] >= have[k] || points() >= full) return false; var nx = cnt.slice(); nx[k]++; put(S.trim(nx, P, gap)); return true; }
    show(); if (!$('clHaloGo')) return;
    root.querySelectorAll('[data-jar]').forEach(function (e) { var k = +e.getAttribute('data-jar'), t = /** @type {any} */ (0), held = false; if (pic(k, 0).art) V2HaloShrine.portrait(e.querySelector('canvas'), pic(k, 0));
      function stop() { clearTimeout(t); t = 0; } function more() { if (!e.isConnected || !$('clSheet').hidden || !add(k)) return stop(); held = true; t = setTimeout(more, 170); }
      e.onpointerdown = function (ev) { held = false; stop(); try { e.setPointerCapture(ev.pointerId); } catch (x) { } /* the hold goes on if the finger or the page slides a little */ t = setTimeout(more, 420); }; e.onpointerup = e.onpointerleave = e.onpointercancel = stop; e.oncontextmenu = function (ev) { ev.preventDefault(); };
      e.onclick = function () { stop(); if (held) { held = false; return; } add(k); }; });
    $('clHFill').onclick = function () { var f = S.fill(have, P, gap); put(f); };
    $('clHUndo').onclick = function () { var h = hist.pop(); if (h) put(h, true); }; $('clHNone').onclick = function () { put([0, 0, 0, 0]); hist = []; show(); };
    $('clHaloGo').onclick = function () { var pick = cnt.slice(), n = S.count(pick), A = info(base).chance, B = info(points()).chance, p = points(); if (!n) return; askPlan({ kind: 'rpl', id: z.id, cnt: pick.join('.') }, function (R) {
      sheet({ pet: z, up: 1, title: 'Light the halo of ' + petName(z), what: 'Give <b>' + pick.map(function (x, k) { return x ? x + ' ' + TIERS[k] : ''; }).filter(Boolean).join(' + ') + '</b> from your discard pile. Its chance to come back to life goes ' + pct(A) + ' → <b>' + pct(B) + '</b>.', total: R.total, plans: R.plans,
        warns: [p < min ? 'It still needs ' + fmt(min - p) + ' more halo points before it can try.' : '', pick[3] ? 'This uses ' + pick[3] + ' Legendary pet' + (pick[3] === 1 ? '' : 's') + '. They are gone for good.' : ''], done: function () { if (cur) cur.halo = null; showZombie(z.id); } }); }); };
  }
  /* ---------- routing + new blocks ---------- */
  function route() {
    if (shrine && String(location.hash || '') !== '#z=' + shrineFor) haloStop();
    if (stageApi && !/^#g=/.test(String(location.hash || ''))) { stageApi.stop(); stageApi = null; stageFor = 0; }
    var h = String(location.hash || ''), m;
    if ((m = /^#g=(\d+)$/.exec(h))) { if (!cur || cur.kind !== 'grave' || cur.id !== m[1]) { showGrave(m[1]); window.scrollTo(0, 0); } return; }
    if ((m = /^#z=(\d+)$/.exec(h))) { if (!cur || cur.kind !== 'zombie' || cur.id !== m[1]) { showZombie(m[1]); window.scrollTo(0, 0); } return; }
    showHome();
  }
  function onBlock() { if (!$('clSheet').hidden) return; /* never repaint under an open burn sheet */
    if (cur && cur.kind === 'grave') showGrave(cur.id, true); else if (cur && cur.kind === 'zombie') showZombie(cur.id, true); else crypt(true);
    var t = $('clTip'); if (t) t.textContent = 'Block ' + fmt(L._last.tip); moments(); }
  function start() {
    root = $('clMain'); if (!root || !L) return;
    window.addEventListener('hashchange', function () { route(); });
    root.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href="#"]'); if (a) { e.preventDefault(); history.pushState(null, '', location.pathname + location.search); cur = null; route(); } });
    L.onBlock(onBlock);
    route(); moments();
  }
  window.CemLean = { _raiseMath: raiseMath, _preset: preset, _state: function () { return cur; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
