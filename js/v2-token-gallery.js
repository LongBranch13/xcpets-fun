/* token-gallery (owner 1:17 AM CT Oct 25, 2026, pt1589u): tokens.html "Proof Parade", every tokenized pet in tokenize order.
 * Display only: reads api/ties.json, t/<id>.png and the replayed world (V2Mock.world()) for the current holder and open Spam City
 * listings. Never signs, no rule change, replay untouched. Shows the tied block only (token-gallery-2, Oct 26 2026: no per-block chain calls). Token links go to https://xcp.io/asset/<asset>.
 * proof-parade-alive-1102 (owner 12:37 AM CT Nov 2, 2026, pt2647u 'no dead pets in proof parade'): only LIVING pets march: dead, released and community
 * pets are left out (a risen zombie counts as alive, the same as the rules: p.dead is false until it crumbles). The rest keep token order, renumbered.
 * Ties the hourly feed has not drawn yet (not in api/ties.json, so t/<id>.png is the plain sprite) get the Proof of Pet badge drawn here with
 * js/v2-papers.js (same 'token' layout and pixels as tools/token-meta.js), so every tile shows its proof. */
(function () {
  'use strict';
  var M = window.V2Mock, V = window.V2Rules || {}, R = window.V2Render || {};
  function $(i) { return document.getElementById(i); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function short(a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  var RAR = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic'], TID = ['common', 'uncommon', 'rare', 'legendary', 'mythic'];
  var st = { newest: false, holder: '', rarity: '', species: '', list: [] };
  var ME = M && M.ME, P = window.V2Papers && window.V2Papers.render && window.V2Papers.info && window.V2Papers.tieOf ? window.V2Papers : null, byNo = {};

  function load() {
    return fetch('api/ties.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { ties: [] }; }).catch(function () { return { ties: [] }; });
  }
  /* alive(p): the rules' own flags. Dead (starved, eaten, crumbled zombie), released and community pets are out; a risen zombie is alive until it crumbles. */
  function alive(p) { return !!(p && !p.dead && !p.released && !p.community && !(p.art && p.art.community)); }
  function build(feed) {
    var w = null; try { w = M && M.world(); } catch (e) {}
    var tip = (M && M.state && M.state().tip) || (w && w.tip) || feed.lastBlock || 0, listed = {};
    if (w && V.openListings) try { V.openListings(w, tip + 1).forEach(function (S) { listed[S.petId] = S; }); } catch (e) {}
    var by = {}, out = [];
    (feed.ties || []).forEach(function (t, i) { by[t.id] = { idx: i, id: t.id, asset: t.asset, block: t.tiedBlock, tx: t.tiedTx, kind: t.kind, name: t.name, rarity: t.rarity, species: t.speciesLabel, stage: t.stage }; });
    /* ties newer than the feed (replayed live): same fields from the world */
    if (w && w.deeds) Object.keys(w.deeds).forEach(function (a) { var D = w.deeds[a], p = D && w.byId[D.petId]; if (!p || p.deed !== a || D.destroyed || by[p.id]) return;
      by[p.id] = { idx: Infinity, id: p.id, asset: a, block: D.block, tx: D.tx, kind: 'deed', name: p.name, rarity: RAR[p.tier], species: (p.species === 'kevin' ? 'KEVIN' : String(p.species || '').charAt(0).toUpperCase() + String(p.species || '').slice(1)), stage: p.stageName }; });
    Object.keys(by).forEach(function (k) { var e = by[k], p = w && w.byId && w.byId[e.id];
      if (p) { e.owner = p.owner; e.name = p.name || e.name; e.stage = p.stageName || e.stage; e.pet = p; if (p.deed && p.deed !== e.asset) e.asset = p.deed; }
      /* A partial view only holds one wallet. A pet that is not in it is not known to be dead, so the feed row stays.
         Once every living pet has been read, a missing pet is not alive and stays out of the parade. */
      if (p && !alive(p)) return;
      if (!p && w && (w._ranked || build.lead)) return;
      e.listed = !!listed[e.id]; out.push(e); });
    /* same block: api/ties.json order (its index); ties replayed past the feed come after, by tx then id */
    out.sort(function (a, b) { return a.block - b.block || (a.idx === b.idx ? 0 : a.idx === Infinity ? 1 : b.idx === Infinity ? -1 : a.idx - b.idx) || String(a.tx).localeCompare(String(b.tx)) || a.id - b.id; });
    out.forEach(function (e, i) { e.no = i + 1; byNo[e.id] = e; });
    return out;
  }
  function tile(e) {
    var rid = TID[RAR.indexOf(e.rarity)] || 'common', me = ME && e.owner === ME;
    var art = e.idx === Infinity && P ? '<canvas class="tg-art tg-pp" width="128" height="128" role="img" aria-label="Proof of Pet for ' + esc(e.name) + ' #' + e.id + '" data-id="' + e.id + '"></canvas>' :
      '<img class="tg-art" src="t/' + e.id + '.png" alt="Proof of Pet for ' + esc(e.name) + ' #' + e.id + '" loading="lazy" data-id="' + e.id + '">';
    return '<div class="tg-tile" id="tok-' + e.id + '"><div class="tg-no">' + ord(e.no) + '</div><a href="pet.html?id=' + e.id + '" aria-label="' + esc(e.name) + ' #' + e.id + ' pet card">' + art + '</a>' +
      '<h4><a href="pet.html?id=' + e.id + '">' + esc(e.name) + '</a> <span class="muted">#' + e.id + '</span></h4>' +
      '<div class="small"><span class="pill tier tier-' + rid + '">' + esc(e.rarity) + '</span>' + (e.species ? ' · ' + esc(e.species) : '') + '</div>' +
      (e.pet && R.eraChip ? R.eraChip(M.world(), e.pet) : '') +
      '<div class="small muted tg-asset" title="' + esc(e.asset) + '">🎟️ <a href="https://xcp.io/asset/' + encodeURIComponent(e.asset) + '" target="_blank" rel="noopener" aria-label="Token ' + esc(e.asset) + ' on xcp.io">' + esc(e.asset) + ' ↗</a></div>' +
      '<div class="small muted">⛓️ tied in block ' + fmt(e.block) + (e.stage ? ' · ' + esc(e.stage) : '') + '</div>' +
      '<div class="small" title="' + esc(e.owner || '') + '">holder ' + esc(short(e.owner) || 'unknown') + (me ? ' (you)' : '') + '</div>' +
      (e.listed ? '<a class="pill tg-spam" href="shop.html">🛒 Spam City</a>' : '') + '</div>';
  }
  /* drawProof(): Proof of Pet badge for ties the feed has not drawn yet (same as tools/token-meta.js: 'token' layout, looks baked at 4 pixels per badge pixel) */
  function drawProof(c) { var w = M && M.world(), e = byNo[c.getAttribute('data-id')], p = e && e.pet; if (!w || !p) return;
    var t = P.tieOf(w, p) || { asset: e.asset, block: e.block, tx: e.tx }, I = P.info(w, p, V, { tie: t }); if (!I) return;
    var fr = null; try { var use = R.petFramesRaw || R.petFrames, G = window.V2MythicGod; try { var lk = G && G.lookOf && G.lookOf(p, w); if (lk && lk.z === 'fed' && R.petFrames) use = R.petFrames; } catch (e2) {} fr = use(p, w, { noHunger: true }); } catch (x) { fr = null; } var f0 = fr && fr[0] && fr[0].data && fr[0].data.length === 4096 ? fr[0] : null;
    var r = P.render(I, f0 ? f0.data : null, 'token'); if (f0 && window.V2Looks && window.V2Looks.hasFx && window.V2Looks.hasFx(f0)) r = P.withLooks(P.scaleUp(r, 4), 4, f0);
    c.width = r.w; c.height = r.h; c.getContext('2d').putImageData(new ImageData(r.data, r.w, r.h), 0, 0); }
  function swapArt() {
    if (P) $('tgGrid').querySelectorAll('canvas.tg-pp').forEach(function (c) { if (window.IntersectionObserver) { var o = new IntersectionObserver(function (L) { if (L.some(function (x) { return x.isIntersecting; })) { o.disconnect(); try { drawProof(c); } catch (x) {} } }, { rootMargin: '400px' }); o.observe(c); } else try { drawProof(c); } catch (x) {} }); /* a pet with no Proof of Pet image falls back to its live pixel art */
    $('tgGrid').querySelectorAll('img.tg-art').forEach(function (im) { im.onerror = function () { var w = M && M.world(), p = w && w.byId[im.getAttribute('data-id')]; if (!p || !R.petFrames) { im.onerror = null; return; }
      var c = document.createElement('canvas'); c.width = 32; c.height = 32; c.className = 'tg-art'; im.replaceWith(c); R.lazy(c, function () { return R.petFrames(p, w); }, true); }; if (im.complete && !im.naturalWidth) im.onerror(); });
  }
  function render() {
    var q = st.holder.trim().toLowerCase();
    var show = st.list.filter(function (e) { return (!st.rarity || e.rarity === st.rarity) && (!st.species || e.species === st.species) && (!q || String(e.owner || '').toLowerCase().indexOf(q) >= 0); });
    if (st.newest) show = show.slice().reverse();
    var holders = {}; st.list.forEach(function (e) { if (e.owner) holders[e.owner] = 1; });
    $('status').textContent = fmt(st.list.length) + ' living tokenized pet' + (st.list.length === 1 ? '' : 's') + ' from ' + fmt(Object.keys(holders).length) + ' holder' + (Object.keys(holders).length === 1 ? '' : 's') + '.';
    $('tgCount').textContent = show.length === st.list.length ? 'Showing all ' + fmt(show.length) + '.' : 'Showing ' + fmt(show.length) + ' of ' + fmt(st.list.length) + '.';
    /* pages of tiles (Dec 4 2026, tap robot: Newest first / Oldest first froze 1.1-1.8 s at 4x CPU as gmoney): every tap rebuilt all ~600 tiles.
     * Now TG_STEP tiles and a Show more button that adds the next TG_STEP; a filter or order change starts again at the top. Display only. */
    var grid = $('tgGrid'), more = $('tgMore'), left = show.length - st.n;
    if (!more) { more = document.createElement('button'); more.type = 'button'; more.id = 'tgMore'; more.className = 'btn small'; more.style.margin = '12px auto'; more.style.display = 'block'; grid.parentNode.insertBefore(more, grid.nextSibling);
      more.onclick = function () { st.n += TG_STEP; render(); }; }
    more.style.display = left > 0 ? 'block' : 'none'; more.textContent = 'Show more (' + fmt(Math.max(0, left)) + ' left)';
    grid.innerHTML = show.length ? show.slice(0, st.n).map(tile).join('') : '<p class="muted small">No tokenized pets match.</p>';
    swapArt();
  }
  var TG_STEP = 60;
  function again() { st.n = TG_STEP; render(); }
  function wire() {
    var sel = $('tgRarity'); RAR.forEach(function (r) { if (st.list.some(function (e) { return e.rarity === r; })) { var o = document.createElement('option'); o.value = r; o.textContent = r; sel.appendChild(o); } });
    sel.onchange = function () { st.rarity = sel.value; again(); };
    var sp = $('tgSpecies'); st.list.map(function (e) { return e.species; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort().forEach(function (x) { var o = document.createElement('option'); o.value = x; o.textContent = x; sp.appendChild(o); });
    sp.onchange = function () { st.species = sp.value; again(); };
    $('tgHolder').oninput = function () { st.holder = this.value; again(); };
    var b = $('tgOrder'); b.onclick = function () { st.newest = !st.newest; b.setAttribute('aria-pressed', String(st.newest)); b.textContent = st.newest ? '⬇️ Newest first' : '⬆️ Oldest first'; again(); };
  }
  load().then(function (feed) {
    var went = 0; /* board-stall-1123: go() runs once, from the board read or from the 45 s safety below, and a failure shows on screen instead of a frozen 'Reading…' */
    function go() { if (went) return; went = 1; try { st.list = build(feed); wire(); render(); window.V2TokenGallery = { list: function () { return st.list; } }; } catch (e) { var s0 = $('status'); if (s0) s0.textContent = 'Proof Parade could not load. Refresh the page to try again.'; if (window.console) console.warn('[tokens]', e); } }
    var w = null; try { w = M && M.world(); } catch (e) {}
    /* lead-1123: the server's lead file holds every tokenized pet (dead ones too), so the parade needs that small file, not every pet */
    if (w && w._view && !w._ranked && window.V2Split && V2Split.loadLead && !go.leadTried) {
      go.leadTried = 1; var sL = $('status'); if (sL) sL.textContent = 'Getting the tokenized pets…';
      var lDone = 0, lNext = function (L) { if (lDone) return; lDone = 1; if (L) { build.lead = 1; go(); } else boardRead(); };
      V2Split.loadLead().then(lNext, function () { lNext(null); }); setTimeout(function () { lNext(null); }, 20000);
      return;
    }
    boardRead();
    function boardRead() {
    w = null; try { w = M && M.world(); } catch (e) {}
    if (w && w._view && !w._ranked && window.V2Split && V2Split.loadBoard) {
      var s = $('status'); if (s) s.textContent = 'Reading every living pet…';
      V2Split.loadBoard(function (i, n) { if (s) s.textContent = 'Reading every living pet… ' + i + ' files, ' + fmt(n) + ' pets'; }).then(go, go);
      setTimeout(go, 45000);
      return;
    }
    go();
    }
  });
})();
