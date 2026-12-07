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
   * tools/build-front-cast.js into one 3 KB picture sheet (4 frames across, one row per pet; same pixels as js/pet-core.js),
   * kept right here so it never waits behind the engine's downloads. So the conveyor runs at first paint instead of waiting ~23 s for the game engine on a cheap phone. */
  var CAST = ['pepe', 'doge', 'wojak', 'peepo', 'chud', 'nakamoto', 'bobo', 'lenny'], SHEET = 'data:image/png;base64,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';
  function castQueue(img) { var out = []; if (!img) return out;
    CAST.forEach(function (id, k) { var fr = []; for (var f = 0; f < 4; f++) { var c = d.createElement('canvas'); c.width = c.height = 32; c.getContext('2d').drawImage(img, f * 32, k * 32, 32, 32, 0, 0, 32, 32); fr.push(c); }
      out.push({ fr: fr, tier: k % 4, demo: true }); });
    return out; }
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
  function start(img) { var cw = cv.clientWidth || 320; W = cw < 520 ? 200 : cw < 900 ? 260 : 320; MX = W - 42; cv.width = W; g.imageSmoothingEnabled = false; if (!live) queue = castQueue(img); if (!queue.length) return; prefill(); t0 = performance.now(); draw(t0);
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
  function boot() { var img = new Image(); img.onload = function () { go(img); };  img.src = SHEET;
    var n = 0, tm = setInterval(function () { if (goLive() || ++n > 400) { clearInterval(tm); setInterval(refresh, 120000); } }, 3000); }
  boot();
  w.V2FrontHero = { live: function () { return live; }, refresh: refresh };
})();
