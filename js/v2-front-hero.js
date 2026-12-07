/* front-v3 (Jake, Nov 23 2026: "New front page: live hatches moving across the screen and one big Hatch your first pet button").
 * DISPLAY ONLY: reads the world the page already loads (V2Mock.world()), never burns, signs or changes a rule.
 * 1. The Hatch-O-Matic: a pixel conveyor at the top of Home. The newest real hatches pop out of the machine on the right and ride
 *    left, each in its own little crate (its real art, tier stripe on top). Until the world arrives it runs the cast, so the first
 *    paint is never empty. Tap a crate to open that pet. The ticker under it names the pet that just came out.
 * 2. The one big button: new visitors get "Hatch your first pet" (the free practice egg); a device that already played gets
 *    "Back to my pets" with "Hatch another" beside it.
 * 3. #cast / #gallery / #token / #how links open the "More about XCPETS" fold. */
(function () {
  'use strict';
  var d = document, w = window, cv = d.getElementById('hatchBelt');
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  var $ = function (id) { return d.getElementById(id); };

  /* ---------- 2. the one big button ---------- */
  (function cta() {
    var me = ls('xcpets-v2-me'), go = $('heroHatch'), tx = $('heroHatchTxt'), why = $('heroWhy'), real = $('heroReal');
    if (!go) return;
    if (me) {
      /* Jake Nov 23 2026: "the back to my pets button is too big and should just say play" */
      go.href = 'play.html'; tx.textContent = 'Play'; go.classList.add('fv3-back');
      why.textContent = 'Feed them, hatch more, send them to fight.';
      if (real) { real.href = 'play.html#hatchPanel'; real.textContent = '🥚 Hatch another'; }
    }
    var pk = $('heroPeek'), box = $('peek');
    if (pk && box) pk.addEventListener('click', function (e) { e.preventDefault(); box.open = true; var i = $('avAddr'); if (i) { try { i.focus({ preventScroll: true }); } catch (x) { i.focus(); } box.scrollIntoView({ block: 'center' }); } });
  })();

  /* the phone "Open in Casa Tookan" help (js/casa-connect.js #ccBar) sits under the hero's wallet line instead of above the conveyor */
  (function () { var n = 0, tm = setInterval(function () { var bar = $('ccBar'), alt = $('heroAlt'); if (bar && alt && bar.previousElementSibling !== alt) alt.parentNode.insertBefore(bar, alt.nextSibling); if (++n > 20) clearInterval(tm); }, 500); })();

  /* ---------- 3. hash links open the fold ---------- */
  function unfold() { var h = location.hash.slice(1), more = $('homeMore'); if (!h || !more) return; var t = $(h);
    if (t && more.contains(t)) { more.open = true; setTimeout(function () { t.scrollIntoView({ block: 'start' }); }, 30); } }
  w.addEventListener('hashchange', unfold); unfold();
  d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href*="#"]'); if (!a) return; var u; try { u = new URL(a.href); } catch (x) { return; }
    if (u.pathname === location.pathname && u.hash === location.hash) unfold(); });

  /* ---------- 1. the Hatch-O-Matic ---------- */
  if (!cv || !cv.getContext) return;
  var W = 320, H = 64, g = cv.getContext('2d'), still = w.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  g.imageSmoothingEnabled = false;
  var TIERC = ['#9aa0a6', '#3ddc84', '#4aa8ff', '#ffd23f'], TIERN = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  var MX = 278, GAP = 44, SPEED = 14; /* machine left edge, crate spacing, game px per second */
  var queue = [], qi = 0, riders = [], spark = [], live = false, lastOut = null, t0 = 0, last = 0, raf = 0, vis = true;

  function offFrames(list) { return list.map(function (f) { var c = d.createElement('canvas'); c.width = c.height = 32;
    if (f instanceof HTMLCanvasElement) { c.getContext('2d').drawImage(f, 0, 0); return c; }
    if (w.V2Render && V2Render.paint) { V2Render.paint(c, f); return c; }
    var x = c.getContext('2d'), im = x.createImageData(f.width, f.height); im.data.set(f.data); x.putImageData(im, 0, 0); return c; }); }
  /* placeholder crates: the cast, same art as the game. Dec 6 2026 (cheap-phone audit, light front page): drawn ahead of time by
   * tools/build-front-cast.js into one small picture sheet (4 frames across, one row per pet; same pixels as js/pet-core.js and the pets'
   * own sprite scripts), kept right here so it never waits behind the engine's downloads. So the conveyor runs at first paint instead of
   * waiting ~23 s for the game engine on a cheap phone.
   * EVERY PET (Dec 7 2026, Jake): CAST is every species in js/species-registry.js (written by that tool, never by hand). The 8 FIRST ride
   * inline; the whole cast (img/front-cast.png) joins once it has downloaded, shuffled, so each visit shows a different run of pets. */
  var CAST = ['pepe', 'wojak', 'chud', 'bobo', 'mumu', 'snibby', 'dodo', 'kevin', 'peepo', 'sarutobi', 'doge', 'lenny', 'chad', 'nakamoto', 'wizard', 'kek', 'funtrump', 'homer', 'rabbit', 'groyper', 'djpepe', 'bojackson', 'rarepigeon', 'borp', 'jacksonpepe', 'viking', 'orangedragon', 'aspie', 'santa', 'snowman', 'softreindeer', 'minerat', 'yeti', 'sasquatch', 'greypepe', 'chupacabra', 'starman', 'starlordkek', 'gooby', 'lukespam'], FIRST = [0, 5, 10, 15, 20, 25, 30, 35], SHEET_ALL = 'img/front-cast.png?v=5b2e616883', SHEET = 'data:image/png;base64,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';
  function castQueue(img, rows) { var out = []; if (!img) return out;
    rows.forEach(function (k, r) { var fr = []; for (var f = 0; f < 4; f++) { var c = d.createElement('canvas'); c.width = c.height = 32; c.getContext('2d').drawImage(img, f * 32, r * 32, 32, 32, 0, 0, 32, 32); fr.push(c); }
      out.push({ fr: fr, tier: k % 4, demo: true, sp: CAST[k] }); });
    return out; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function wholeCast() { if (!SHEET_ALL || !w.Image) return; var all = new Image();
    all.onload = function () { if (live) return; var q = shuffle(castQueue(all, CAST.map(function (_, k) { return k; })));
      if (q.length) { queue = q; qi = 0; } };
    all.src = SHEET_ALL; }
  function short(a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }
  function ago(blocks) { var m = Math.max(0, blocks) * 10; return m < 15 ? 'just now' : m < 90 ? '~' + m + ' min ago' : m < 60 * 36 ? '~' + Math.round(m / 60) + ' h ago' : '~' + Math.round(m / 1440) + ' days ago'; }
  function say(t) { var s = $('hatchTickTxt'); if (s && s.textContent !== t) s.textContent = t; }

  function emit() { if (!queue.length) return; var q = queue[qi % queue.length]; qi++;
    riders.push({ q: q, x: MX - 2, born: performance.now() });
    if (!still) for (var k = 0; k < 12; k++) spark.push({ x: MX - 4, y: 26, vx: -Math.random() * 40, vy: -20 - Math.random() * 30, life: 0.7 });
    lastOut = q; if (q.demo) say('warming up the hatchery…'); }
  function machine(t) {
    /* the Hatch-O-Matic: a purple box, a blinking lamp, a pipe with an egg dropping in */
    g.fillStyle = '#000'; g.fillRect(MX - 1, 4, W - MX + 2, 50);
    g.fillStyle = '#5b2a86'; g.fillRect(MX, 5, W - MX, 48); g.fillStyle = '#7a3fb0'; g.fillRect(MX, 5, W - MX, 6);
    g.fillStyle = '#1a1030'; g.fillRect(MX, 22, 8, 26); /* mouth */
    g.fillStyle = (Math.floor(t * 2) % 2) ? '#ff5a5a' : '#ffd23f'; g.fillRect(MX + 26, 13, 6, 4);
    g.fillStyle = '#3ddc84'; for (var i = 0; i < 3; i++) g.fillRect(MX + 14 + i * 7, 30, 4, 4 - ((Math.floor(t * 4) + i) % 3 === 0 ? 2 : 0));
    g.fillStyle = '#c9c1e6'; g.fillRect(MX + 20, 0, 8, 5);
    var p = (t % 3) / 3, ey = Math.round(-10 + p * 14); g.fillStyle = '#fff6dc'; g.fillRect(MX + 21, ey, 6, 8); g.fillStyle = '#f2c14e'; g.fillRect(MX + 22, ey + 2, 2, 2);
  }
  function belt(t) {
    g.fillStyle = '#000'; g.fillRect(0, 52, W, 12); g.fillStyle = '#2b2440'; g.fillRect(0, 54, W, 8);
    var off = still ? 0 : Math.floor(t * SPEED) % 8; g.fillStyle = '#4a3f6b'; for (var x = -8; x < W; x += 8) g.fillRect(x + off, 56, 4, 2);
    g.fillStyle = '#16121f'; for (var r = 4; r < W; r += 24) { g.fillRect(r, 60, 4, 4); }
  }
  function sky(t) { var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0d0a24'); gr.addColorStop(1, '#2a1c4f'); g.fillStyle = gr; g.fillRect(0, 0, W, 54);
    for (var i = 0; i < 26; i++) { var on = still || ((t * 1.5 + i * 0.37) % 3) > 0.5; if (on) { g.fillStyle = i % 5 ? '#cfc6ff' : '#ffd23f'; g.fillRect((i * 53 + 11) % (MX - 4), (i * 17 + 3) % 30, 1, 1); } } }
  function crate(r, t, k) {
    var x = Math.round(r.x - 34), y = 16, bob = still ? 0 : (Math.floor(t * 4 + k) % 2), f = still ? 0 : Math.floor(t * 4 + k) % r.q.fr.length;
    g.fillStyle = '#000'; g.fillRect(x - 1, y - 1 - bob, 36, 38); g.fillStyle = TIERC[r.q.tier]; g.fillRect(x, y - bob, 34, 3);
    g.drawImage(r.q.fr[f], x + 1, y + 3 - bob, 32, 32);
    if (r.q.tier === 3 && !still && (Math.floor(t * 3 + k) % 4 === 0)) { g.fillStyle = '#fff3b0'; g.fillRect(x + 30, y + 4 - bob, 2, 2); g.fillRect(x + 3, y + 30 - bob, 1, 1); }
  }
  function draw(now) {
    var t = (now - t0) / 1000, dt = last ? Math.min(0.2, (now - last) / 1000) : 0; last = now;
    sky(t); belt(t);
    if (!still) riders.forEach(function (r) { r.x -= SPEED * dt; });
    riders = riders.filter(function (r) { return r.x > -2; });
    var right = riders.length ? riders[riders.length - 1].x : -999;
    if (right < MX - GAP) emit();
    riders.forEach(function (r, k) { crate(r, t, k); });
    machine(t);
    spark = spark.filter(function (s) { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 60 * dt; if (s.life > 0) { g.fillStyle = s.life > 0.35 ? '#ffd23f' : '#ff7ad9'; g.fillRect(Math.round(s.x), Math.round(s.y), 2, 2); } return s.life > 0; });
  }
  function loop(now) { raf = 0; if (!vis || d.hidden) return; if (now - last >= 66 || !last) draw(now); raf = requestAnimationFrame(loop); }
  function prefill() { /* a full belt on the first paint */ for (var x = 14; x < MX - GAP + 1; x += GAP) { if (!queue.length) break; var q = queue[qi % queue.length]; qi++; riders.push({ q: q, x: x + 34 }); lastOut = q; } }
  /* index.html sets the same width at first paint (inline script after the canvas): change both together (tools/place-posters-test.js) */
  function start(img) { var cw = cv.clientWidth || 320; W = cw < 520 ? 200 : cw < 900 ? 260 : 320; MX = W - 42; cv.width = W; g.imageSmoothingEnabled = false; if (!live) queue = shuffle(castQueue(img, FIRST)); if (!queue.length) return; prefill(); t0 = performance.now(); draw(t0);
    if (still) return;
    if (w.IntersectionObserver) new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; if (vis && !raf) { last = 0; raf = requestAnimationFrame(loop); } }).observe(cv);
    d.addEventListener('visibilitychange', function () { if (!d.hidden && vis && !raf) { last = 0; raf = requestAnimationFrame(loop); } });
    raf = requestAnimationFrame(loop); }
  /* LIVE (Jake Nov 23 2026: "the live hatches dont seem live"). The fast world only holds the viewer's own pets, so the newest pets of
   * the whole game come from the published pet shards (view/p/NNNNN.json, 2,000 ids each): the burn rows the page already reads name
   * recent pet ids (pet:feed:205414 ...), so the shard with the newest ids is the one holding that id or the next. Hatch burns on the
   * chain (and in the mempool) that are newer than the newest pet shown ride in as cracking eggs, so a hatch shows up within a block.
   * Every item says how long ago it happened; nothing old is called live. Refreshes every 2 minutes. */
  var shown = {}, newestBlock = 0, folderP = null, lastShard = 0;
  function tipNow() { var t = 0; try { t = (w.V2Mock && V2Mock.state && V2Mock.state().tip) || 0; } catch (e) { } try { t = Math.max(t, (w.V2Split && V2Split.healthTip && V2Split.healthTip()) || 0); } catch (e) { } return t; }
  function tagOf(r) { var h = String(r && r.tag || ''), o = ''; if (!/^[0-9a-f]+$/i.test(h) || h.length % 2) return h; for (var i = 0; i < h.length; i += 2) o += String.fromCharCode(parseInt(h.substr(i, 2), 16)); return o; }
  function rows() { try { var S = V2Mock.state(); return { chain: S.rows || [], pool: S.mempool || [] }; } catch (e) { return { chain: [], pool: [] }; } }
  function eggCrate() { var c = d.createElement('canvas'); c.width = c.height = 32; var x = c.getContext('2d'), E = ['....XXXX....', '..XXWWWWXX..', '.XWWWWWWWWX.', '.XWWSWWWWSX.', 'XWWWWWWWWWWX', 'XWWWWWWWWWWX', 'XKWKWWWKWWWX', 'XWKWKWKWKWKX', 'XWWWWKWWWKWX', 'XWSWWWWWWWWX', '.XWWWWWWWSX.', '.XWWWWWWWWX.', '..XXWWWWXX..', '....XXXX....'], col = { X: '#000', W: '#fff6dc', S: '#f2c14e', K: '#2b2b2b' };
    x.fillStyle = '#241a3d'; x.fillRect(0, 0, 32, 32); E.forEach(function (row, y) { for (var i = 0; i < 12; i++) if (col[row[i]]) { x.fillStyle = col[row[i]]; x.fillRect(4 + i * 2, 2 + y * 2, 2, 2); } }); return c; }
  var EGG = null;
  function hatchBurns() { var R = rows(), out = [];
    function take(r, pend) { var t = tagOf(r), m = /^pet:hatch(\d*|zap)$/.exec(t); if (!m) return; var n = m[1] === 'zap' ? 1 : (+m[1] || 1);
      out.push({ tx: r.tx_hash, block: pend ? 0 : (r.block_index | 0), src: r.source, n: n, zap: m[1] === 'zap', pend: pend }); }
    R.pool.forEach(function (r) { take(r, true); }); for (var i = 0; i < R.chain.length && out.length < 40; i++) take(R.chain[i], false);
    return out; }
  function agoTxt(block, tip) { if (!block) return 'hatching now (waiting for a block)'; return 'hatched ' + ago(Math.max(0, tip - block)) + ' · block ' + block.toLocaleString('en-US'); }
  function eggItem(b, tip) { EGG = EGG || [eggCrate()]; return { fr: EGG, tier: 3, egg: true, key: 'tx' + b.tx, block: b.block || tip + 1,
    line: '🥚 ' + short(b.src) + ' ' + (b.zap ? 'cracked a ⚡ zap egg' : b.n > 1 ? 'hatched ' + b.n + ' eggs' : 'hatched an egg') + ' · ' + (b.block ? agoTxt(b.block, tip).replace(/^hatched /, '') : 'waiting for a block') }; }
  function petItem(p, wd, tip) { var V = w.V2Rules || {}, sp = V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species;
    if (/^hyb/.test(String(p.species))) sp = String(p.species).split(':').slice(1).map(function (x) { return V.speciesLabel ? V.speciesLabel(x) : x; }).join(' × ');
    var t = Math.max(0, Math.min(3, p.tier | 0));
    return { fr: offFrames(V2Render.petFrames(p, wd)), tier: t, id: p.id, key: 'p' + p.id, block: p.hatchBlock | 0,
      line: '#' + Number(p.id).toLocaleString('en-US') + (p.name ? ' ' + p.name : '') + ' · ' + TIERN[t] + ' ' + sp + ' · ' + agoTxt(p.hatchBlock | 0, tip) + (p.owner ? ' · ' + short(p.owner) : '') }; }
  function folder() { if (folderP) return folderP; var B = w.V2BootSync, root = B && B.base && B.base(); if (!root || !w.fetch) return Promise.resolve('');
    folderP = fetch(root + '/xp/v1/world/latest.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (l) {
      var u = l && (l.manifest || l.url); if (!u) return ''; u = /^https?:/.test(u) ? u : root + u; return u.slice(0, u.lastIndexOf('/') + 1); }, function () { return ''; });
    setTimeout(function () { folderP = null; }, 10 * 60e3); return folderP; }
  function refId() { var R = rows(), best = 0; R.chain.slice(0, 400).concat(R.pool).forEach(function (r) { var m = /^pet:[a-z]+:(\d{3,7})\b/.exec(tagOf(r)); if (m) best = Math.max(best, +m[1]); }); return best; }
  /* the newest ids in the shards, then V2Split.ensurePet for each (it decodes art and owners; the shard comes from the HTTP cache) */
  function newestPets() { var ref = refId(); if (!ref || !w.V2Split || !V2Split.ensurePet) return Promise.resolve([]);
    return folder().then(function (f) { if (!f) return [];
      var s0 = Math.max(lastShard, Math.floor(ref / 2000)), names = [s0, s0 + 1].map(function (s) { return ('00000' + s).slice(-5); });
      return Promise.all(names.map(function (nm) { return fetch(f + 'view/p/' + nm + '.json').then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }); })).then(function (packs) {
        var recs = []; packs.forEach(function (pk, k) { if (pk && pk.pets) { lastShard = Math.max(lastShard, s0 + k); Object.keys(pk.pets).forEach(function (id) { var r = pk.pets[id]; if (r && r.hatchBlock != null && !r.released) recs.push(r); }); } });
        recs.sort(function (a, b) { return (b.hatchBlock - a.hatchBlock) || (b.id - a.id); }); recs = recs.slice(0, 16);
        var out = [], chain = Promise.resolve();
        recs.forEach(function (r) { chain = chain.then(function () { return V2Split.ensurePet(r.id).then(function (p) { if (p) out.push(p); }, function () { }); }); });
        return chain.then(function () { return out; }); }); }); }
  function fullWorldPets(wd) { var ps = wd && wd.pets; if (!ps || ps.length < 50000) return []; var best = [];
    for (var i = 0; i < ps.length; i++) { var p = ps[i]; if (!p || p.hatchBlock == null || p.released) continue; if (best.length < 16 || cmp(p, best[best.length - 1]) < 0) { best.push(p); best.sort(cmp); if (best.length > 16) best.pop(); } }
    return best; function cmp(a, b) { return (b.hatchBlock - a.hatchBlock) || (b.id - a.id); } }
  var refreshing = false;
  function refresh() { if (refreshing || !w.V2Render || !V2Render.petFrames) return; var M = w.V2Mock, wd = null; try { wd = M && M.world && M.world(); } catch (e) { } if (!wd) return;
    refreshing = true; var full = fullWorldPets(wd);
    (full.length ? Promise.resolve(full) : newestPets()).then(function (pets) {
      var tip = tipNow(), items = [];
      pets.forEach(function (p) { try { items.push(petItem(p, wd, tip)); } catch (e) { } });
      var top = items.reduce(function (m, it) { return Math.max(m, it.block); }, 0);
      /* hatch burns newer than the newest pet shown (or all of them, when no pet art could be read) ride in as eggs */
      hatchBurns().forEach(function (b) { if (!b.block || b.block > top || !items.length) items.push(eggItem(b, tip)); });
      items.sort(function (a, b) { return b.block - a.block; }); /* newest first: it comes out of the machine next and the ticker names it */
      if (!items.length) return;
      items = items.slice(0, 16);
      var fresh = items.filter(function (it) { return !shown[it.key]; });
      if (!live) { live = true; queue = items; qi = 0; riders = riders.filter(function (r) { return r.x < MX - GAP * 2; }); if (!started) go(null); }
      else if (fresh.length) { queue = items; qi = 0; }
      items.forEach(function (it) { shown[it.key] = 1; });
      newestBlock = items[0].block;
      say(items[0].line); /* the ticker always names the newest hatch, not whichever crate is passing */
      if (fresh.length && fresh.length < items.length) { var tk = $('hatchTick'); if (tk) { tk.classList.remove('fv3-new'); void tk.offsetWidth; tk.classList.add('fv3-new'); } }
      var old = tip && newestBlock && tip - newestBlock > 144; /* nothing in the last day: say so, don't call it live */
      var lb = d.querySelector('#hatchTick b'); if (lb) lb.textContent = old ? 'LATEST HATCHES' : 'LIVE HATCHES';
      d.documentElement.classList.toggle('fv3-quiet', !!old);
      if (still) { riders = []; prefill(); draw(performance.now()); }
    }).then(function () { refreshing = false; }, function () { refreshing = false; }); }
  function goLive() { refresh(); return live; }
  cv.addEventListener('click', function (e) { var r = cv.getBoundingClientRect(), gx = (e.clientX - r.left) * W / r.width, hit = null;
    riders.forEach(function (x) { if (gx >= x.x - 35 && gx <= x.x) hit = x; }); if (hit && hit.q.id) location.href = 'pet.html?id=' + hit.q.id; else if (gx >= MX) location.href = $('heroHatch').href; });
  cv.style.cursor = 'pointer';
  /* the page loads this script right after the front page's own markup, before the engine: the conveyor starts as soon as the
   * sheet is in (a missing sheet still goes live once the engine has drawn the real hatches) */
  var started = false;
  function go(img) { if (started) return; started = true; start(img); }
  function boot() { var img = new Image(); img.onload = function () { go(img); wholeCast(); };  img.src = SHEET;
    var n = 0, tm = setInterval(function () { if (goLive() || ++n > 400) { clearInterval(tm); setInterval(refresh, 120000); } }, 3000); }
  boot();
  w.V2FrontHero = { live: function () { return live; }, refresh: refresh };
})();
