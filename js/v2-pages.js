/* XCPETS v2: the front page / ranking / cemetery / pet page, wired to the live chain via js/v2-chain.js (V2Mock interface).
 * Data comes from real XCPETS burns read from the Counterparty API. Nothing is signed here. */
(function () {
  'use strict';
  /* power-tooltip-values (Oct 25 2026, display only): hovers show the pet's real numbers (js/v2-power-tip.js) */
  function shardTot(p) { var S = (p && p.shards) || {}; return Object.keys(S).reduce(function (a, k) { return a + (S[k] || 0); }, 0); } /* POWER SHARDS (quest-shards-1103), display only */
  function shardSub(p) { var n = shardTot(p); return n ? '💠 ' + n + ' shard point' + (n === 1 ? '' : 's') + (p.shardsIn ? ' (' + p.shardsIn + ' from parents)' : '') : ''; }
  function ptA(p) { return window.V2PowerTip ? V2PowerTip.attr(V2PowerTip.power(p)) : ''; } 
  var V = window.V2Rules, M = window.V2Mock, R = window.V2Render, ME = M.ME, $ = function (id) { return document.getElementById(id); }, esc = R.esc;
  /* burnsN (Nov 28 2026): how many XCPETS burns the world was built from. A fast (published) world carries no burn rows (M.state().rows is empty),
   * so pages said "replayed from 0 XCPETS burns"; its summary count (w._counts.burns) is the real number. Full replays still count their rows. */
  function burnsN(w) { var c = w && w._counts; return c && c.burns != null ? c.burns : M.state().rows.length; }
  var fmt = (function () { var F2 = null, F8 = null; try { F2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }); F8 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }); } catch (e) {} /* freeze-hunt: one formatter each, not a new one per number (was the top cost of drawing big pet lists) */
    return function (n) { n = Number(n); var two = Math.abs(n) >= 1 || n === 0; if (F2) return (two ? F2 : F8).format(n); return n.toLocaleString('en-US', { maximumFractionDigits: two ? 2 : 8 }); }; })(); /* >= 1: 2 decimals (hides float noise like 1,335,328.99999996) */
  var TL = V.TIER_LABELS, TID = ['common', 'uncommon', 'rare', 'legendary'];
  function spLabel(id) { return id && typeof id === 'object' ? (V.petSpeciesLabel ? V.petSpeciesLabel(id) : V.speciesLabel(id.species)) : V.speciesLabel(id); } /* a pet object: its shown name (cross pets) */
  function streak(p, tip) { var d = V.day(tip), n = 0; if (!p.feedDays[d]) d--; while (p.feedDays[d]) { n++; d--; } return n; }
  function small(fr, c) { R.animate(c, fr); }
  function tagText(t) { t = t == null ? '' : String(t); if (/^([0-9a-f]{2})+$/i.test(t)) { try { return decodeURIComponent(t.replace(/(..)/g, '%$1')); } catch (e) { } } return t; }
  function burnAmt(r) { return r.amount != null ? Number(r.amount) || 0 : (Number(r.quantity) || 0) / 1e8; }
  /* intuitive-pass item 12 (display only): plain-language burn-history rows; the raw tag stays one tap away */
  function plainRes(res, tag) { var t = String(tag || ''), m = String(res || ''), body = m.replace(/^[a-zA-Z]+: /, ''), k = (/^pet:([a-z0-9]+)/i.exec(t) || [])[1] || '';
    var L = { feed: 'Fed', fm: 'Fed (bundle)', hatch: 'Hatched', hatch12: 'Hatched (Crack Pack)', hatch144: 'Hatched (Yolk Booster Box)', hatchzap: 'Hatched (Electric Shock Box)', hatchstentor: 'Hatched (Stentorian Shriek Ark)', roll: 'Gear roll', fight: 'Fight challenge', accept: 'Fight accepted', breed: 'Breed', rumble: 'Royal Rumble (retired)', rel: 'Released', fr: 'Free roll', of: 'Overflow roll', grave: 'Grave gear' }[k.toLowerCase()];
    if (/^before v2: /.test(m)) return (L ? L : 'Burn') + ' (before v2)'; if (/^born: /.test(m)) return 'Born: ' + m.slice(6); if (/^hatch: /.test(m)) return 'Hatched · ' + body;
    return L ? L + ' · ' + body : m; }
  var page = document.body.getAttribute('data-v2page');

  /** Cast gating: Nakamoto joins the live Cast (12 species) only once V2Rules.castShowsNakamoto(world) (stage >= NAKAMOTO_CAST_STAGE). */
  function cast(w) {
    var show = V.castShowsNakamoto(w), G = window.GenPetCore || PetCore, box = $('castRows'); if (!box) return show;
    // rarity no longer caps gear in v2: drop the legacy "(1/2/4/5 gear)" from the tier tabs (only if present: the cast cards carry markup)
    Array.prototype.forEach.call($('castTiers').children, function (b) { if (/, \d gear\)/.test(b.textContent)) b.textContent = b.textContent.replace(/, \d gear\)/, ')'); });
    function add() { if (!show || window.PromoLiveCast || box.querySelector('[data-sp="nakamoto"]')) return; /* live-rules cast (promo.js) has its own Nakamoto row on the Legendary tab */ var sp = G.SPECIES.filter(function (x) { return x.id === 'nakamoto'; })[0]; if (!sp) return;
      var on = $('castTiers').querySelector('.on'), tier = on ? on.getAttribute('data-tier') : 'legendary', pet = G.characterPet('nakamoto', { tier: tier });
      var row = document.createElement('div'); row.className = 'cast-row'; row.setAttribute('data-sp', 'nakamoto');
      row.innerHTML = '<div><h3 class="ch">Nakamoto</h3><p class="muted">Always Legendary · no longer hatched, existing ones kept</p><p class="muted">' + sp.arc.map(function (x) { return esc(x[0]); }).join(' → ') + '</p></div>';
      var strip = document.createElement('div'); strip.className = 'strip6';
      G.STAGES.forEach(function (name, si) { var d = document.createElement('div'), c = document.createElement('canvas'); c.width = c.height = 32; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Nakamoto, ' + name);
        R.paint(c, G.render(pet, { stage: si })); d.appendChild(c); d.appendChild(document.createTextNode(name)); strip.appendChild(d); });
      row.appendChild(strip); box.appendChild(row); }
    add(); new MutationObserver(add).observe(box, { childList: true });
    /* cast-cold-storage (owner 2026-10-24): every community pet in Cold Storage joins the cast automatically, read from the replay (V2Community.state):
     * a row on the Legendary tab (6-stage strip in its Cold Storage loadout) and a card on the Mythic tab. A new cold pet needs no edit here. */
    function coldPets() { var C = window.V2Community, st = C && C.state(w); return st ? st.cold.filter(function (x) { return x.no >= 2; }).map(function (x) {
      var p = C.byId(x.id), a = ARCHIVE.filter(function (e) { return e.id === x.id; })[0]; return { x: x, p: p, sp: (a && a.sp) || p.sp, lo: (a && a.loadout) || p.loadout || [] }; }) : []; }
    function coldFr(k, stage) { try { var f = R.coldFrames(k.sp, stage >= 3 ? k.lo : [], stage); return f && f.length ? f : null; } catch (e) { return null; } }
    function addCold() { if (!R || !R.coldFrames) return; var on = $('castTiers').querySelector('.on'), tier = on ? on.getAttribute('data-tier') : 'legendary', grid = box.querySelector('.mythgrid');
      coldPets().forEach(function (k) { var id = k.x.id, nm = k.p.name, sel = '[data-cold="' + id + '"]';
        if (grid) { if (grid.querySelector(sel)) return; var f = coldFr(k, 5); if (!f) return; var d = document.createElement('div'); d.className = 'mythcard'; d.setAttribute('data-sp', id); d.setAttribute('data-cold', id);
          var c = document.createElement('canvas'); c.width = c.height = 32; c.setAttribute('role', 'img'); c.setAttribute('aria-label', nm + ', Mythic'); d.appendChild(c);
          d.insertAdjacentHTML('beforeend', '<h3 class="ch">' + esc(nm) + '</h3><span class="muted small">Cold Storage</span>'); R.animate(c, f); grid.appendChild(d); return; }
        if (tier !== 'legendary' || box.querySelector(sel)) return;
        var row = document.createElement('div'); row.className = 'cast-row'; row.setAttribute('data-sp', id); row.setAttribute('data-cold', id);
        row.innerHTML = '<div><h3 class="ch">' + esc(nm) + '</h3><p class="muted">Community pet #' + k.x.no + ' · Mythic at block ' + fmt(k.x.block) + ' · in Cold Storage</p><p class="muted">' + (k.p.egg ? (window.V2Community && V2Community.state(w).egg && V2Community.state(w).egg.id === id ? 'Hatches from the 1 in 777 egg now (Rare or Legendary)' : 'Hatched from the 1 in 777 egg until the next community pet reached Mythic') : 'Kept in Cold Storage') + '</p></div>';
        var strip = document.createElement('div'); strip.className = 'strip6';
        (G.STAGES || V.STAGE_NAMES).forEach(function (name, si) { var d = document.createElement('div'), c = document.createElement('canvas'); c.width = c.height = 32; c.setAttribute('role', 'img'); c.setAttribute('aria-label', nm + ', ' + name);
          var f = coldFr(k, si); if (f) R.paint(c, f[0]); d.appendChild(c); d.appendChild(document.createTextNode(name)); strip.appendChild(d); });
        row.appendChild(strip); box.appendChild(row); }); }
    try { addCold(); } catch (e) { if (window.console) console.warn('cast cold', e); } new MutationObserver(function () { try { addCold(); } catch (e) {} }).observe(box, { childList: true, subtree: false });
    if (window.V2Community) window.V2Community.fromWorld(w);
    if (show) { var t = function (sel, a, b) { var e = document.querySelector(sel); if (e) e.innerHTML = e.innerHTML.replace(a, b); };
      t('#cast p.muted', 'one of twelve', 'one of thirteen'); t('.hero-copy .lede', 'Twelve pixel meme characters', 'Thirteen pixel meme characters'); t('.hero-copy .lede', 'Doge and Lenny.', 'Doge, Lenny and Nakamoto.'); }
    /* Hybrids (homepage-cast, 2026-10-19): ONE fixed-size card in the cast row with the count and a sample sprite, linking to hybrids.html.
     * Before this, every hybrid pair found on chain (V.castHybrids) was appended inline as its own cast row under a growing tab, so each
     * new hybrid stretched the home page and its multi-body rows fell out of the cast-row grid. The full list now lives on hybrids.html. */
    var hyb = V.castHybrids(w), hc = $('castHybCount'), ico = $('castHybIco'), card = $('castHybCard');
    if (hc) hc.textContent = hyb.length ? fmt(hyb.length) + ' so far →' : 'none yet →';
    if (card) card.setAttribute('aria-label', 'Hybrids: ' + (hyb.length ? hyb.length + ' so far' : 'none yet') + ', browse them all');
    if (ico) { if (hyb.length) { var s0 = hyb[0].builds ? hyb[0].builds[0] : hyb[0].plan, art0 = (window.GenPetCore || PetCore).characterPet(s0.shape, { tier: 'legendary' }); art0.hybrid = s0;
      R.paint(ico, R.framesWith ? R.framesWith(art0, 5, [], [])[0] : V.hybridRender(art0, { stage: 5, frame: 0 })); ico.title = hyb[0].name; } else ico.style.display = 'none'; }
    document.body.setAttribute('data-cast-hybrids', hyb.length ? 'yes' : 'no');
    document.body.setAttribute('data-cast-nakamoto', show ? 'yes' : 'no');
    return show;
  }
  // Hero grid (Jake 2026-10-14): v2 sprites in the same varied kits as the cast GIF (V2Gear.CAST_KITS; one crown in total), not the
  // live all-crowns legendary kit. The live promo.js grid is replaced by a fresh node so its timer paints nothing visible.
  // Elder or Mythic only: Wojak shows at Elder, where pet-core gives him the classic open sad eyes (his Mythic arc closes them into a ^^ smile)
  var HERO_STAGE = { wojak: 4 };
  /* EVERY PET (Dec 7 2026, Jake: "I want these 2 gifs from the front page to have versions of every current pet"). The front page grid, the
   * cast parade and the conveyor's warm-up (tools/build-front-cast.js) used to list pets of their own: pet-core's 14 egg pets, or 8 picked by
   * hand, so Aspie, the Kekmas pets, the 1 of 1s, DJ Pepe and the community pets after Nakamoto never showed. Now all three read the ONE species
   * list (js/species-registry.js, XcpSpecies): a pet added there shows up here with no edit. On top: a few hybrids (two real species bred, a new
   * random pair every visit) and a few egg pets in the Season 1 Ice look (js/season-ice.js). Display only; frames are drawn on demand and kept.
   * lineup(bg): [{ id, label, fr() }] in a fresh random order; bg = a solid backdrop colour (the parade keys it out), or none for the pet's own. */
  function lineup(bg) {
    var X = window.XcpSpecies, G = window.GenPetCore || PetCore, live = window.PetCore, core = {}, NONE = { band: 'none', crown: 'none', armor: 'none', cape: 'none', weapon: 'none' };
    live.SPECIES.forEach(function (sp) { core[sp.id] = 1; });
    var ids = X && X.ids ? X.ids() : live.SPECIES.map(function (sp) { return sp.id; }), out = [];
    function shuf(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function art(id, back) { return Object.assign(G.characterPet(core[id] ? id : 'pepe', { tier: 'legendary' }), NONE, { species: id }, back ? { background: 'solid', bgColor: back, pattern: 'none' } : {}); }
    function kit(id) { return ((V2Gear.CAST_KITS || {})[id] || []).filter(function (g) { var it = V.GEAR_BY_ID[g]; return it && V.eligible(it, id); }); }
    function draw(a, id, back, plain) { var fr = null; window.PetCore = G; try { fr = R.framesWith(Object.assign(a, back ? { background: 'solid', bgColor: back, pattern: 'none' } : {}), HERO_STAGE[id] || 5, plain ? [] : kit(id), !plain && id === 'peepo' ? ['v2-honk'] : [], 5); } catch (e) { fr = null; } finally { window.PetCore = live; } return fr && fr.length ? fr : null; }
    function once(f) { var done = false, v = null; return function () { if (!done) { done = true; try { v = f(); } catch (e) { v = null; } } return v; }; }
    ids.forEach(function (id) { out.push({ id: id, label: (X && X.name ? X.name(id) : V.speciesLabel(id)), fr: once(function () { return draw(art(id, bg), id, null); }) }); });
    /* hybrids: parents are the egg pets and the hatchable sprite pets (Aspie, Kekmas); never 1 of 1s (their babies are 1 of 1 crosses) */
    var par = ids.filter(function (id) { var s = X && X.get ? X.get(id) : null; return core[id] && id !== 'nakamoto' || (s && s.kind === 'contest' && s.sprite && s.sprite.draw); });
    if (V.hybridKey && V.hybridPlan && V.sha && par.length > 1) for (var n = 0; n < 6; n++) { (function () { var a = par[(Math.random() * par.length) | 0], b = par[(Math.random() * par.length) | 0]; if (a === b) return;
      var key = V.hybridKey(a, b); out.push({ id: key, label: (V.hybridName ? V.hybridName(key) : key) + ' (hybrid)', fr: once(function () { var plan = V.lookPlan ? V.lookPlan(key) : V.hybridPlan(V.sha('front:' + key), key), h = art(plan.shape, bg); h.hybrid = plan; return draw(h, plan.shape, null, true); }) }); })(); }
    /* the Season 1 Ice look on a few egg pets (the Kekmas finds keep their own colours, like in the game) */
    var IC = window.SeasonIce; if (IC && IC.freeze && IC.mask) shuf(Object.keys(core).filter(function (id) { return id !== 'nakamoto'; })).slice(0, 4).forEach(function (id) {
      out.push({ id: 'ice:' + id, label: V.speciesLabel(id) + ' (Ice)', fr: once(function () { var f = draw(art(id, bg), id), A = draw(art(id, '#ff00fe'), id), B = draw(art(id, '#00ff01'), id); if (!f || !A || !B) return null;
        return f.map(function (x, i) { var o = new Uint8ClampedArray(x.data); IC.freeze(o, IC.mask(A[i % A.length].data, B[i % B.length].data), i, false); return { width: 32, height: 32, data: o }; }); }) }); });
    return shuf(out);
  }
  /* Cast parade (P15, owner 2026-10-21 chose the parade): the cast section's GIF (img/xcpets-cast.gif, drawn with old sprites) is replaced by a live
   * canvas where every species marches across in its front-page kit at Mythic (Wojak Elder), drawn by the CURRENT renderer (V2Render.framesWith +
   * V2Gear.CAST_KITS), plus the Bitcoin Wizard in his Cold Storage loadout. 320x56 logical px, pixelated; ~8 fps; pauses off screen and when the tab is
   * hidden; prefers-reduced-motion = one still lineup. The <picture> stays as the no-JS fallback (it is only swapped out when this runs). */
  function castParade() { var pic = document.querySelector('#cast picture'), img = pic && pic.querySelector('img.cast-gif'); if (!pic || !img || !R || !R.framesWith || !V2Gear.CAST_KITS) return;
    var G = window.GenPetCore || PetCore, live = window.PetCore, NONE = { band: 'none', crown: 'none', armor: 'none', cape: 'none', weapon: 'none' }, LW = 320, LH = 56, list = [], normal = null, doomList = null, doomNow = false;
    /* Doom (owner Nov 23 2026): while the Doom look is on, the parade marches in Doom gear with the DOOM flag on a red-candle sky. */
    var DOOM_SKY = [[58, 10, 18], [36, 8, 14], [20, 6, 12]];
    function doomOn() { try { return !!((window.XCDoomWeek ? XCDoomWeek.isOn() : window.XcpBootLook && XcpBootLook.doom) && window.DoomGear && DoomGear.frames); } catch (e) { return false; } } /* boot-look: Doom art from the first draw */
    function doomCut(f) { var c = document.createElement('canvas'); c.width = c.height = 32; var x2 = c.getContext('2d'), d = new Uint8ClampedArray(f.data);
      for (var i = 0; i < d.length; i += 4) if (DOOM_SKY.some(function (k) { return d[i] === k[0] && d[i + 1] === k[1] && d[i + 2] === k[2]; })) d[i + 3] = 0; x2.putImageData(new ImageData(d, 32, 32), 0, 0); return c; }
    function buildDoom() { var out = [];
      live.SPECIES.forEach(function (sp) { var fr = null; window.PetCore = G; try { fr = DoomGear.frames(G.characterPet(sp.id, { tier: 'legendary' }), HERO_STAGE[sp.id] || 5); } catch (e) { fr = null; } finally { window.PetCore = live; }
        if (fr && fr.length) out.push({ id: sp.id, fr: fr, c: fr.map(doomCut) }); });
      return out; }
    /* EVERY PET (Dec 7 2026): the whole lineup (every species, a few hybrids, a few Ice pets; lineup() above), each pet in Cold Storage in
     * its Cold Storage loadout (from the replay). Frames are drawn a few at a time while the parade runs (each joins the line when ready),
     * so ~50 pets never cost one long freeze at load. */
    var CC = window.V2Community, cst = null; try { cst = CC && CC.state(M.world()); } catch (e) { cst = null; }
    var cold = {}; (cst ? cst.cold.filter(function (x) { return x.no >= 2; }).map(function (x) { return x.id; }) : ['wizard']).forEach(function (cid) { cold[cid] = 1; });
    function coldOf(cid) { var a = ARCHIVE.filter(function (e) { return e.id === cid; })[0], p = CC && CC.byId(cid), sp = (a && a.sp) || (p && p.sp), lo = (a && a.loadout) || (p && p.loadout) || [], wf = null;
      try { wf = sp && R.coldFrames ? R.coldFrames(sp, lo, COLD_STAGE) : null; } catch (e) { wf = null; } return wf && wf.length ? wf : null; }
    var todo = lineup('#ff00fe').map(function (q) { return cold[q.id] ? { id: q.id, label: q.label, fr: function () { return coldOf(q.id) || q.fr(); } } : q; });
    normal = list;
    function take(n) { while (n-- > 0 && todo.length) { var q = todo.shift(), fr = q.fr(); if (fr) normal.push({ id: q.id, label: q.label, fr: fr, c: fr.map(cut) }); }
      if (list === normal) LOOP = list.length * GAP; if (cv) cv.setAttribute('aria-label', 'The XCPETS cast marching by: ' + normal.map(function (q) { return q.label; }).join(', ')); }
    var cv = null, GAP = 40, LOOP = 0; take(10); if (!list.length) return;
    (function more() { if (!todo.length) return; setTimeout(function () { take(3); more(); }, 60); })();
    /* key out the backdrop (the render's own background colour, read from the top-left pixel of each frame) so pets walk on the scene */
    function cut(f) { var c = document.createElement('canvas'); c.width = c.height = 32; var x = c.getContext('2d'), d = new Uint8ClampedArray(f.data), r = d[0], g = d[1], b = d[2];
      for (var i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) < 24) d[i + 3] = 0; x.putImageData(new ImageData(d, 32, 32), 0, 0); return c; }
    function syncDoom() { var d = doomOn(); if (d === doomNow) return; doomNow = d;
      if (d) { if (!doomList) doomList = buildDoom(); if (doomList.length) list = doomList; } else list = normal;
      LOOP = list.length * GAP; }
    cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; cv.className = 'cast-parade'; cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'The XCPETS cast marching by: ' + list.map(function (q) { return q.label; }).join(', '));
    cv.style.cssText = 'display:block;width:100%;max-width:600px;height:auto;margin:6px auto 14px;image-rendering:pixelated;border:3px solid #000;box-shadow:4px 4px 0 #000;background:#0e0b16';
    pic.parentNode.replaceChild(cv, pic); var x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
    LOOP = list.length * GAP; var t = 0, vis = true, raf = 0, last = 0, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function scene() { x.fillStyle = doomNow ? '#14060c' : '#0e0b16'; x.fillRect(0, 0, LW, LH); x.fillStyle = doomNow ? '#5c0814' : '#2b1d3f'; for (var s2 = 0; s2 < 26; s2++) x.fillRect((s2 * 53 + 7) % LW, (s2 * 17 + 3) % 30, 1, 1);
      x.fillStyle = doomNow ? '#3a0a12' : '#2b1d3f'; x.fillRect(0, 46, LW, 10); x.fillStyle = doomNow ? '#c8102e' : '#ff7a1a'; x.fillRect(0, 45, LW, 1); x.fillStyle = '#161122'; for (var k = 0; k < LW; k += 8) x.fillRect((k - Math.floor(t / 2)) % LW < 0 ? (k - Math.floor(t / 2)) % LW + LW : (k - Math.floor(t / 2)) % LW, 50, 4, 1); }
    function frame() { scene(); list.forEach(function (q, i) { var px = still ? 4 + i * Math.floor((LW - 36) / Math.max(1, list.length - 1)) : ((i * GAP - t * 2) % LOOP + LOOP) % LOOP - 32, f = still ? 0 : (Math.floor(t / 3) + i) % q.c.length, hop = still ? 0 : ((Math.floor(t / 3) + i) % 2);
      if (px > -32 && px < LW) x.drawImage(q.c[f], Math.round(px), 14 - hop); }); }
    function loop(ts) { raf = 0; if (!vis || document.hidden) return; if (ts - last >= 120) { last = ts; t += 1; if (t % 20 === 1) syncDoom(); frame(); } raf = requestAnimationFrame(loop); }
    syncDoom(); frame(); if (still) return;
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop); }).observe(cv);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && vis && !raf) raf = requestAnimationFrame(loop); });
    raf = requestAnimationFrame(loop); }
  function heroGrid() { var old = $('heroPets'); if (!old || !V2Gear.CAST_KITS) return; var box = old.cloneNode(false); old.parentNode.replaceChild(box, old);
    var G = window.GenPetCore || PetCore, live = window.PetCore, ids = live.SPECIES.map(function (s) { return s.id; }), k = 0;
    var list = lineup(); /* EVERY PET (Dec 7 2026): every species + hybrids + Ice pets, a new order each visit */
    var slots = []; for (var i = 0; i < 9; i++) { var c = document.createElement('canvas'); c.width = c.height = 32; box.appendChild(c); slots.push(c); }
    /* Doom (owner Nov 23 2026: "needs doom flags and more variety of pets"): while the Doom look is on, each refill rolls 9 fresh
     * random-looking pets (any species, any tier, own colours, pattern and eyes) and dresses them in Doom gear with the DOOM flag.
     * Display only: rolled from a throwaway seed, never a real pet. Off again the moment Doom is off. */
    var TIERS = ['common', 'uncommon', 'rare', 'legendary'], roll = 0, dcache = {}, dn = 0;
    function doomOn() { try { return !!((window.XCDoomWeek ? XCDoomWeek.isOn() : window.XcpBootLook && XcpBootLook.doom) && window.DoomGear && DoomGear.frames); } catch (e) { return false; } } /* boot-look: Doom art from the first draw */
    function doomFrames(id) {
      var key = id + '|' + roll; if (dcache[key]) return dcache[key];
      var fr = null, n = roll++, pet;
      window.PetCore = G;
      try {
        pet = G.generate({ blockHash: 'doom-hero-' + Date.now().toString(36) + '-' + n, petId: n, overrides: { species: id, tier: TIERS[(Math.random() * 4) | 0] } });
        fr = DoomGear.frames(pet, HERO_STAGE[id] || 5);
      } catch (e) { fr = null; } finally { window.PetCore = live; }
      if (fr && fr.length) { if (++dn > 60) { dcache = {}; dn = 0; } dcache[key] = fr; }
      return fr && fr.length ? fr : null;
    }
    function shuffled() { var a = ids.slice(), i, j, t; for (i = a.length - 1; i > 0; i--) { j = (Math.random() * (i + 1)) | 0; t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function next() { for (var n = 0; n < list.length; n++) { var q = list[k % list.length]; k = (k + 1) % list.length; var fr = q.fr(); if (fr) return { q: q, fr: fr }; } return null; }
    function fill() {
      var doom = doomOn(), pick = doom ? shuffled() : null;
      slots.forEach(function (c, i) {
        var id = doom ? pick[i % pick.length] : null, fr = doom ? doomFrames(id) : null, n = fr ? null : next(); if (!fr && !n) return;
        var sp = fr ? id : n.q.id, lab = fr ? V.speciesLabel(id) + ' in the Doom look' : n.q.label + (/^(hyb|ice:)/.test(sp) ? '' : ' at ' + (HERO_STAGE[sp] === 4 ? 'Elder' : 'Mythic'));
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', lab); c.setAttribute('data-sp', sp);
        R.animate(c, fr || n.fr);
      });
    }
    fill(); setInterval(fill, 4200); }
  /* THE gravestone (option C): the dead pet's own stone, drawn at the top of its death note and in the old grave list */
  function withStone(cb) { if (window.V2Gravestone) return cb(); var q = withStone.q = withStone.q || []; q.push(cb); if (q.length > 1) return; var t = document.createElement('script'); t.src = 'js/v2-gravestone.js?v=0000000000'; t.onload = function () { withStone.q = []; q.forEach(function (f) { f(); }); }; t.onerror = function () { withStone.q = []; }; document.body.appendChild(t); }
  function withReturn(cb) { if (window.V2Return) return cb(); var t = document.createElement('script'); t.src = 'js/v2-return.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }
  /* Community Pets Archive (archive.html, Jake 2026-10-14): one box per COMPLETED community pet, from chain state. Registry: each community pet
   * brings its own Mythic sprite + Return animation; future pets (e.g. the next one) append an entry. Spoiler-free: empty until a cycle completes
   * (?preview=return shows Nakamoto's entry from current data). */
  /* Cold Storage rule (owner 2026-10-20, display only, general): every community pet in Cold Storage (Nakamoto, the Bitcoin Wizard, Lord Kek and any
   * future entry) is drawn at its MYTHIC stage art (COLD_STAGE). Nakamoto is bare; the others keep their best-gear loadout. New ARCHIVE entries must use COLD_STAGE. */
  var COLD_STAGE = 5;
  function nakaFrames() { var NG = window.GenPetCore || PetCore; if (V2Gear.reworkNakamoto) V2Gear.reworkNakamoto(NG);
    var nk = Object.assign(NG.characterPet('nakamoto', { tier: 'legendary' }), { band: 'none', crown: 'none', armor: 'none', cape: 'none', weapon: 'none', background: 'solid', bgColor: '#2a3a2e', pattern: 'none' });
    return [0, 1, 2, 3].map(function (f) { return NG.render(nk, { stage: COLD_STAGE, frame: f, gearOverride: {} }); }); }
  var ARCHIVE = [
    { id: 'nakamoto', name: 'Nakamoto', done: function (c) { return c.returned; }, block: function (c) { return c.returnBlock; }, tx: function (c) { return c.returnTx; },
      sprites: nakaFrames, play: function (info) { V2Return.play({ sprites: { nakamoto: nakaFrames(), egg: WizardSprite.frames(0, '#2a3a2e', { head: WizardSprite.WIZARD_HAT }, { community: true }) }, info: info }); } },
    /* #2 Bitcoin Wizard (Oct 19 2026): Mythic at 6,906,900 burned since The Return -> Cold Storage. Chain state = w.wizardMythic (V2Rules.replay, from history). */
    { id: 'wizard', name: 'Bitcoin Wizard', sp: 'wizard', loadout: ['wizard-hat', 'sig-wizard-staff', 'sig-wizard-sign'], /* signature loadout: pointy hat, Bitcoin staff, Join us sign */ putDown: ['sig-wizard-sign'], /* the story beat where he sets the sign down (farewell) */ done: function (c, w) { return !!(w && w.wizardMythic); }, block: function (c, w) { return w.wizardMythic.block; }, tx: function (c, w) { return w.wizardMythic.tx; },
      stats: function (w) { var x = w.wizardMythic || {}; return { total: x.total || 0, feeders: x.feeders || 0, top: x.top || [] }; }, watch: 'Watch the farewell', farewell: true,
      /* wizard-story-short 2026-10-21 (owner): short story, shown in the Cold Storage story pop-up (#archStory) */
      story: ['2013. Someone drew a wizard in MS Paint for a forum ad.', '"Magic Internet Money." "Join us."', '2026. Nakamoto went into Cold Storage and left an egg. Every burn fed it.',
        'At Mythic, the Wizard put down his sign and joined Nakamoto.', 'The sign stayed. So did an egg. Join us.'],
      sprites: function () { return coldEntryFrames(this); }, play: function (info) { withFarewell(function () { V2Farewell.play({ sprites: farewellSprites(M.world()), info: info }); }); } },
    /* #3 Lord Kek (halving-v1, owner Oct 22 2026): Mythic at 6,906,900 -> STAR LORD KEK defeats him -> Cold Storage. Chain state = w.kekMythic (pure replay record).
     * Same Cold Storage pattern as the Wizard: Mythic portrait in his signature loadout, story pop-up, farewell. Farewell = the 7 sacred artifacts beat + the STARLORDKEK card. */
    { id: 'kek', name: 'Lord Kek', sp: 'kek', loadout: ['kek-card'], done: function (c, w) { return !!(w && w.kekMythic); }, block: function (c, w) { return w.kekMythic.block; }, tx: function (c, w) { return w.kekMythic.tx; },
      stats: function (w) { var x = w.kekMythic || {}; return { total: x.total || 0, feeders: x.feeders || 0, top: x.top || [] }; }, watch: 'Watch the farewell', farewell: true,
      story: ['Lord Kek, Ruler of All Pepes. All Pepes worshipped him as the most powerful Pepe in existence.', 'The Bitcoin Wizard went into Cold Storage and left an egg. Every burn fed it, and Lord Kek rose.',
        'At Mythic, a sacrifice of 7 sacred artifacts was made, and Lord Kek was defeated.', 'After the great victory, the real and only ruler is STAR LORD KEK.', 'Lord Kek rests in Cold Storage. A new era begins: burns cost half.'],
      sprites: function () { return coldEntryFrames(this); }, play: function (info) { withKekFarewell(function () { V2KekFarewell.play({ sprites: kekFarewellSprites(M.world()), info: info }); }); } },
    /* #4 FUNTRUMP (site-audit 2026-10-27): Mythic -> Cold Storage at block 973,365 (w.funtrumpMythic, pure replay record). Same Cold Storage pattern as Lord Kek,
     * existing FUNTRUMP sprite at its Mythic stage; no farewell scene exists, so no replay button. */
    { id: 'funtrump', name: 'FUNTRUMP', sp: 'funtrump', loadout: [], done: function (c, w) { return !!(w && w.funtrumpMythic); }, block: function (c, w) { return w.funtrumpMythic.block; }, tx: function (c, w) { return w.funtrumpMythic.tx; },
      stats: function (w) { var x = w.funtrumpMythic || {}; return { total: x.total || 0, feeders: x.feeders || 0, top: x.top || [] }; },
      story: ['Lord Kek went into Cold Storage and left an egg. Every burn fed it, and FUNTRUMP rose.', 'At Mythic, FUNTRUMP went into Cold Storage and Homer Pepe became the community pet.', 'Six blocks later came the second halving: every burn costs a quarter of the base amount.'],
      sprites: function () { return coldEntryFrames(this); } },
    /* #5 HOMER PEPE: shows once w.homerMythic exists (Mythic -> Cold Storage). Farewell hands off to The White Rabbit (#6). */
    { id: 'homer', name: 'Homer Pepe', sp: 'homer', loadout: ['hp-donut', 'hard-hat', 'hp-rad-suit', 'hp-slippers'], done: function (c, w) { return !!(w && w.homerMythic); }, block: function (c, w) { return w.homerMythic.block; }, tx: function (c, w) { return w.homerMythic.tx; },
      stats: function (w) { var x = w.homerMythic || {}; return { total: x.total || 0, feeders: x.feeders || 0, top: x.top || [] }; }, watch: 'Watch the farewell', farewell: true,
      story: ['FUNTRUMP went into Cold Storage and left an egg. Every burn fed it, and Homer Pepe rose.', 'At Mythic, Homer Pepe went into Cold Storage. Right on time, a White Rabbit with a gold pocket watch hopped past, and the community followed him down the hole.', 'Six blocks later came the third halving: every burn costs an eighth of the base amount.'],
      sprites: function () { return coldEntryFrames(this); }, play: function (info) { withHomerFarewell(function () { V2HomerFarewell.play({ sprites: homerFarewellSprites(M.world()), info: info }); }); } },
    /* #6 THE WHITE RABBIT (Nov 24 2026): shows once w.rabbitMythic exists. Before this entry the Rabbit had no Cold Storage card and no farewell, so his
     * Mythic would have handed off in silence. Farewell = js/v2-cold-farewell.js (V2RabbitFarewell); its last line names Groyper only once his gate is set. */
    { id: 'rabbit', name: 'The White Rabbit', sp: 'rabbit', loadout: ['wr-pocket-watch', 'wr-waistcoat'], done: function (c, w) { return !!(w && w.rabbitMythic); }, block: function (c, w) { return w.rabbitMythic.block; }, tx: function (c, w) { return w.rabbitMythic.tx; },
      stats: function (w) { var x = w.rabbitMythic || {}; return { total: x.total || 0, feeders: x.feeders || 0, top: x.top || [] }; }, watch: 'Watch the farewell', farewell: true,
      story: ['Homer Pepe went into Cold Storage and left an egg. Every burn fed it, and out hopped a White Rabbit with a gold pocket watch, late as always.', 'At Mythic, the White Rabbit hopped into Cold Storage, right on time for once. Everyone who fed him got a Golden carrot; the top 3 got the Mad Hatter top hat.', 'Six blocks later came the next halving: every burn costs half again.'],
      sprites: function () { return coldEntryFrames(this); }, play: function (info) { withColdFarewell(function () { V2RabbitFarewell.play({ sprites: coldFarewellSprites(M.world(), 'rabbit'), info: info }); }); } },
    /* #7 GROYPER (Nov 24 2026, PREVIEW: V2Rules.ACTIVATE_GROYPER_BLOCK null). Shows once w.groyperMythic exists. */
    { id: 'groyper', name: 'Groyper', sp: 'groyper', loadout: ['gp-lily-pad'], done: function (c, w) { return !!(w && w.groyperMythic); }, block: function (c, w) { return w.groyperMythic.block; }, tx: function (c, w) { return w.groyperMythic.tx; },
      stats: function (w) { var x = w.groyperMythic || {}; return { total: x.total || 0, feeders: x.feeders || 0, top: x.top || [] }; }, watch: 'Watch the farewell', farewell: true,
      story: ['The White Rabbit went into Cold Storage and left an egg. Every burn fed it, and a very comfy frog floated in on a lily pad.', 'At Mythic, Groyper slid into Cold Storage on his lily pad, fingers together, one step ahead. Everyone who fed him got a Cozy cocoa mug; the top 3 got the Golden lily crown.', 'Six blocks later came the next halving: every burn costs half again.'],
      sprites: function () { return coldEntryFrames(this); }, play: function (info) { withColdFarewell(function () { V2GroyperFarewell.play({ sprites: coldFarewellSprites(M.world(), 'groyper'), info: info }); }); } }
  ];
  /* Lord Kek farewell (kek-farewell-v2, owner Oct 24 2026 12:09 AM CT): full 160x90x4 canvas scene in the Bitcoin Wizard farewell style
   * (js/v2-kek-farewell.js, lazy-loaded like the Wizard's). Replaces the halving-v1 .kekbye pop-up. The last sub-line hands off to FUNTRUMP, read from
   * V.ACTIVATE_FUNTRUMP_BLOCK (972880): 'FUNTRUMP is the new community pet' once reached, else 'Next: FUNTRUMP · community pet #4 · from block N'. Display only. */
  function kekNextLine(w) { var g = V.ACTIVATE_FUNTRUMP_BLOCK, tip = (w && w.tip) || 0;
    if (g == null) return 'Lord Kek rests in Cold Storage'; return tip >= g ? 'FUNTRUMP is the new community pet' : 'Next: FUNTRUMP · community pet #4 · from block ' + fmt(g); }
  function kekFarewellSprites(w) { var x = w.kekMythic, T = V.COMMUNITY_THRESHOLDS || [];
    return { kek: coldEntryFrames(entryOf('kek')), wizard: coldEntryFrames(entryOf('wizard')), nakamoto: nakaFrames(), egg: window.FuntrumpSprite ? FuntrumpSprite.frames(0, '#2a3a2e', {}, { community: true }) : (window.KekSprite ? KekSprite.frames(0, '#2a3a2e', {}, { community: true }) : null), /* owner Oct 24 12:26 AM CT: FUNTRUMP egg on the throne */
      funtrump: window.FuntrumpSprite ? FuntrumpSprite.frames(Math.max(3, (w.community && w.community.funtrumpStage) || 0), '#1f2a44', {}, { community: true }) : null, /* owner Oct 24 12:19 AM CT: show FUNTRUMP; Adult+ so he never shows as an egg */
      total: x ? x.total : (T[5] || 6906900), next: kekNextLine(w) }; }
  function withKekFarewell(cb) { if (window.V2KekFarewell) return cb(); var t = document.createElement('script'); t.src = 'js/v2-kek-farewell.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }

  /* HOMER PEPE farewell (whiterabbit-launch-1106): same lazy-load pattern as Lord Kek. Next = The White Rabbit. */
  function homerNextLine(w) { var g = V.ACTIVATE_RABBIT_BLOCK, tip = (w && w.tip) || 0, cur = w && w.community && w.community.current;
    if (cur === 'rabbit' || (g != null && tip >= g && w && w.homerMythic)) return 'The White Rabbit is the new community pet';
    return 'Next: The White Rabbit · community pet #6'; }
  function homerFarewellSprites(w) { var x = w.homerMythic, T = V.COMMUNITY_THRESHOLDS || [];
    return { frames: coldEntryFrames(entryOf('homer')), ghosts: [coldEntryFrames(entryOf('funtrump')), coldEntryFrames(entryOf('kek')), coldEntryFrames(entryOf('wizard'))].filter(Boolean),
      total: x ? x.total : (T[5] || 6906900), next: homerNextLine(w) }; }
  function withHomerFarewell(cb) { if (window.V2HomerFarewell) return cb(); var t = document.createElement('script'); t.src = 'js/v2-homer-farewell.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }
  function withRabbitArrival(cb) { if (window.V2RabbitArrival) return cb(); var t = document.createElement('script'); t.src = 'js/v2-rabbit-arrival.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }
  /* WHITE RABBIT + GROYPER farewells (Nov 24 2026): one scene maker, js/v2-cold-farewell.js. Ghosts = the earlier community pets inside the vault.
   * The Rabbit's last line hands off to Groyper only once V2Rules.ACTIVATE_GROYPER_BLOCK is set (else no footer: the gap card says what is next). */
  function rabbitNextLine(w) { var g = V.ACTIVATE_GROYPER_BLOCK, cur = w && w.community && w.community.current; if (cur === 'groyper') return 'Groyper is the new community pet';
    return g != null ? 'Next: Groyper · community pet #7' : null; }
  /* species-registry (Nov 25 2026): a farewell's ghosts are the four community pets before it (#2 onward), newest first */
  function coldGhosts(id) { var R = window.XcpSpecies, L = R ? R.coldOrder() : [], me = L.filter(function (x) { return x.id === id; })[0]; if (!me) return [];
    return L.filter(function (x) { return x.no < me.no && x.no >= me.no - 4; }).reverse().map(function (x) { return x.id; }); }
  function coldFarewellSprites(w, id) { var e = entryOf(id), x = w && w[id + 'Mythic'], T = V.COMMUNITY_THRESHOLDS || [];
    return { frames: coldEntryFrames(e), ghosts: coldGhosts(id).map(function (g) { var ge = entryOf(g); return ge ? coldEntryFrames(ge) : null; }).filter(Boolean),
      total: x ? x.total : (T[5] || 6906900), next: id === 'rabbit' ? rabbitNextLine(w) : null }; }
  function coldInfo(w, id, name) { var x = w && w[id + 'Mythic']; return x ? name + ' · Mythic at block ' + fmt(x.block) + ' · now in Cold Storage' : name + ' farewell (preview)'; }
  function withColdFarewell(cb) { if (window.V2ColdFarewell) return cb(); var t = document.createElement('script'); t.src = 'js/v2-cold-farewell.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }
  function withGroyperArrival(cb) { if (window.V2GroyperArrival) return cb(); var t = document.createElement('script'); t.src = 'js/v2-groyper-arrival.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }

  /* Cold Storage portrait (owner 2026-10-20): every community pet shows at Mythic (COLD_STAGE) in its full signature loadout, read from the entry's
   * sp + loadout (data only, no pet ids). Nakamoto is the exception (bare, nakaFrames). A future entry (e.g. Lord Kek: sp 'kek', loadout [...]) just
   * sets sp/loadout and sprites: function () { return coldEntryFrames(this); }. */
  function coldEntryFrames(e) { return (R && R.coldFrames && R.coldFrames(e.sp, e.loadout || [], COLD_STAGE)) || wizMythicFrames(M.world()); }
  function wizMythicFrames(w) { var g = R && R.wizardGear ? R.wizardGear(w) : { head: WizardSprite.WIZARD_HAT }; var fr = WizardSprite.frames(COLD_STAGE, '#2a3a2e', g, { community: true }); return R && R.mythFx && R.MYTH_PREVIEW ? R.mythFx(fr, function (bg) { return WizardSprite.frames(COLD_STAGE, bg, g, { community: true }); }, R.MYTH_PREVIEW) : fr; } /* mythic-look options */
  /* wizard-story-short P3 (owner 2026-10-21): the farewell Wizard wears exactly his Cold Storage look: the entry's Mythic signature loadout via
   * V2Render.coldFrames (data-driven, no pet ids); after the story beat where he puts the sign down, the same loadout minus e.putDown. */
  function entryOf(id) { return ARCHIVE.filter(function (e) { return e.id === id; })[0]; }
  function farewellSprites(w) { var x = w.wizardMythic, e = entryOf('wizard'), dn = (e.putDown || []), lo = (e.loadout || []).filter(function (id) { return dn.indexOf(id) < 0; }),
      noSign = (R && R.coldFrames && R.coldFrames(e.sp, lo, COLD_STAGE)) || null;
    return { wizard: coldEntryFrames(e), wizardDown: noSign, egg: WizardSprite.frames(0, '#2a3a2e', { head: WizardSprite.WIZARD_HAT }, {}), nakamoto: nakaFrames(), total: x ? x.total : V.WIZARD_THRESHOLDS[5] }; }
  function withFarewell(cb) { if (window.V2Farewell) return cb(); var t = document.createElement('script'); t.src = 'js/v2-wizard-farewell.js?v=0000000000'; t.onload = cb; document.body.appendChild(t); }
  function archiveEntries(w, preview) { var c = w.community, rows = M.state().rows;
    return ARCHIVE.map(function (e) { var done = e.done(c, w); if (e.stats && !done && preview !== e.id && preview !== true) return null; if (!done && !preview) return null;
      var blk = done ? e.block(c, w) : null, tot = {}, sum = 0;
      if (e.stats) { var st = e.stats(w); return { e: e, done: done, block: blk, tx: done ? e.tx(c, w) : null, total: done ? st.total : (c.wizardFed || 0), feeders: done ? st.feeders : 0, top: st.top, row: done ? rows.filter(function (r) { return r.tx_hash === e.tx(c, w); })[0] : null }; }
      /* a fast page holds no burn list (or only the newest burns): totals counted from it would read 0 (Dec 3 2026: Nakamoto '0 XCPETS burned, 0 feeders'),
       * so they read unknown unless the list reaches back past the entry's block */
      if (!rows.length || (blk != null && rows.reduce(function (m, r) { return Math.min(m, r.block_index); }, Infinity) > blk)) return { e: e, done: done, block: blk, tx: done ? e.tx(c, w) : null, total: null, feeders: null, top: [], row: null };
      rows.forEach(function (r) { if (blk != null && r.block_index > blk) return; var a = burnAmt(r); sum += a; tot[r.source] = (tot[r.source] || 0) + a; });
      var all = Object.keys(tot).map(function (k) { return { address: k, amount: tot[k] }; }).sort(function (x, y) { return y.amount - x.amount; });
      return { e: e, done: done, block: blk, tx: done ? e.tx(c, w) : null, total: sum, feeders: all.length, top: all.slice(0, 5), row: done ? rows.filter(function (r) { return r.tx_hash === e.tx(c, w); })[0] : null }; }).filter(Boolean); }
  /* Archive layout = Jake's Option C (gallery with featured player); styles in css/archive.css (.archive-*). Spoiler rules: nothing before The Return on chain
   * (neutral empty state); after it, Nakamoto (completed: Return blurb + replay) and the next community pet (in progress: one general line; never its sprite).
   * No placeholder for a next pet. */
  function shortAddr(s) { s = String(s || ''); return s.length > 14 ? s.slice(0, 6) + '…' + s.slice(-4) : s; }
  /* Cold Storage story pop-up (wizard-story-short 2026-10-21, owner): the entry's story in the site's pixel .reveal dialog; close button stays visible
   * (sticky), fits a 390 px phone without long scrolling, Esc / backdrop / Close all close it and focus returns to the button. */
  function storyPop(e, back) { var m = $('archStory'); if (!m) { m = document.createElement('div'); m.className = 'reveal archstory'; m.id = 'archStory'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'archStoryT'); document.body.appendChild(m); }
    m.innerHTML = '<div class="box"><div class="archstory-top"><h2 id="archStoryT">' + esc(e.name) + '</h2><button type="button" class="q archstory-x" id="archStoryX" aria-label="Close">Close ✕</button></div>' +
      '<div class="archstory-body">' + e.story.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div></div>';
    function close() { m.classList.remove('on'); document.removeEventListener('keydown', key); if (back && back.focus) back.focus(); }
    function key(ev) { if (ev.key === 'Escape') close(); }
    $('archStoryX').onclick = close; m.onclick = function (ev) { if (ev.target === m) close(); }; document.addEventListener('keydown', key); m.classList.add('on'); $('archStoryX').focus(); }
  /* P10/P11 (owner 2026-10-21): the owner's actions on the pet page. Burns (Feed, Roll for gear, Free roll, Overflow roll) open the game's own confirm +
   * wasted-burn guard via play.html#act-<a>-ID; ⭐ Keep toggles the same localStorage list as My Pets; 'More in the game' opens the full pet panel.
   * P11: a Mythic pet shows no Feed (Mythics are never fed) and, while MYTHIC_ROLL_OFF is on, no Roll for gear (gear rolling stays in the Lair:
   * 'Roll gear · pick pet'; the Rare Room took it over). */
  var MYTHIC_ROLL_OFF = true;
  function keepKey() { var N = (window.LiveEngine && LiveEngine.CFG && LiveEngine.CFG.network) || (M.prod ? 'mainnet' : 'v2demo'); return 'xcpets-keep-' + N + '-' + (ME || ''); }
  function kept(id) { try { return JSON.parse(localStorage.getItem(keepKey()) || '[]').indexOf(Number(id)) >= 0; } catch (e) { return false; } }
  function toggleKept(id) { var l = []; try { l = JSON.parse(localStorage.getItem(keepKey()) || '[]'); } catch (e) { } var i = l.indexOf(Number(id)); if (i >= 0) l.splice(i, 1); else l.push(Number(id)); try { localStorage.setItem(keepKey(), JSON.stringify(l)); } catch (e) { } return i < 0; }
  /* feed-return (Nov 2 2026): a feed started here returns as pet.html?id=ID&fed=<block>. Until the burn confirms the pet still reads hungry, so the
   * Feed button becomes '⏳ Feed sent' (no double meal) with a note; once confirmed it says fed. The note ends ~2 h (12 blocks) after the send. Display only. */
  function fedSent(w, p) { var f = +(new URLSearchParams(location.search).get('fed') || 0), t = w.tip || 0; if (!f || pagePetId() !== p.id || t > f + 12) return '';
    return p.hungry ? 'pending' : 'fed'; }
  /* pet-id-one (Dec 3 2026, pet card audit): the pet's number for ?id=N, /pet/N share links and the 404 loader (__XCPETS_PET_ID). ☆ Keep and
   * the fed note read ?id= alone, so on /pet/N links Keep did nothing and the fed note never showed. */
  function pagePetId() { var q = +(new URLSearchParams(location.search).get('id') || 0); if (q >= 1) return q; var m = String(location.pathname || '').match(/\/pet\/(\d+)\/?$/); if (m) return +m[1]; return window.__XCPETS_PET_ID >= 1 ? +window.__XCPETS_PET_ID : 0; }
  function viewOnlyHere() { return !!(window.V2View && V2View.viewOnly && V2View.viewOnly()); }
  function fedNote(w, p) { var s = fedSent(w, p); return !s ? '' : '<p class="small fed-note" id="fedNote">' + (s === 'pending' ? '⏳ Feed sent for #' + p.id + '. It shows as fed here once the burn confirms in a block (usually about 10 minutes).' : '✓ #' + p.id + ' is fed: the meal burn confirmed.') + '</p>'; }
  /* Nov 27 2026 (G Money: "the 3 Homers said on chain and were discards ... now I can't find those"). A pet in your Discard pile was hidden from
   * My Pets, its search and Last hatch, and this page still offered Feed (the pre-sign check refuses a meal for a discarded pet, so the button
   * led nowhere) and Discard, and never said where the pet was. Now the page says it is in your Discard pile and offers the one way back:
   * Add back (play.html#act-back-ID: the pile's own Restore, a 1-dander pet:hu burn through the confirm sheet for an on-chain discard, free for
   * a browser-only one). V2Own.discarded is the one answer to "is it discarded?". */
  function pileState(p) { return ME && typeof V2Own !== 'undefined' && V2Own.isLiving(p, ME) ? V2Own.discarded(p, ME) : null; }
  function pileNote(p, d) { var back = '<a class="btn" id="petAddBack" href="play.html#act-back-' + p.id + '" title="' + (d === 'chain' ? 'Signs one tiny Add back burn (1 dander). Nothing else is spent.' : 'Free: it was only hidden in this browser') + '">↩️ Add back to My Pets' + (d === 'chain' ? ' (1 dander)' : ' (free)') + '</a>';
    return '<div class="pilenote" id="pileNote" role="status"><p><b>🗑️ #' + p.id + ' is in your Discard pile' + (d === 'chain' ? ' (⛓ discarded on chain)' : d === 'pending' ? ' (your discard burn is still confirming)' : ' (only in this browser)') + '.</b> ' +
      (d === 'pending' ? 'Once the burn confirms (about 10 minutes) you can add it back from here or from 🗑️ Discard pile in My Pets.' : 'It is hidden from My Pets' + (d === 'chain' ? ', is never fed, and zombies or the Meat Grinder can use it' : '') + '. Add it back to keep it.') + '</p>' +
      '<div class="row petacts" id="petActs">' + (d === 'pending' ? '' : back + ' ') + '<a class="q" href="play.html#pile-' + p.id + '">Open my Discard pile</a></div></div>'; }
  function petActs(w, p) { var pd = pileState(p); if (pd) return pileNote(p, pd); var zb = !!(p.zombie && !p.zombie.end), myth = zb || !!p.mythicCare || p.stage >= 5, /* pet-page-zombies: a zombie eats pets (🧟 Zombie care), never a meal */ sent = fedSent(w, p) === 'pending', vo = viewOnlyHere() /* view-only: no Feed link that Play would refuse */, a = function (k, label, title, cls) { return '<a class="btn ' + (cls || '') + ' ico-flame" href="play.html#act-' + k + '-' + p.id + '" title="' + esc(title) + '">' + label + '</a> '; },
      fr = V.freeRolls ? V.freeRolls(w, ME, []) : null, of = V.overflowRolls ? V.overflowRolls(w, p, []) : null;
    return '<div class="row petacts" id="petActs">' + (myth ? '' : '<a class="btn ico-flame' + (p.hungry && !sent && !vo ? '' : ' disabled') + '"' + (p.hungry && !sent && !vo ? ' href="play.html#act-feed-' + p.id + '-pet"' : ' aria-disabled="true"') + ' title="' + (vo ? 'View only: connect the owner wallet on Play to feed' : 'One meal per chain day') + '">' + (sent ? '⏳ Feed sent' : p.hungry ? 'Feed (' + fmt(p.nextMeal || 0) + ')' : p.fedToday ? 'Fed today ✓' : 'Full') + '</a> ') +
      /* pet-card-page (owner 2026-10-24 5:08 AM CT): no Pepe Wheel spin / gear roll links here any more; the card's Rare Room / Breed / Battle buttons (js/v2-pet-card.js) go to play.html */
      /* favorite-star-restore (owner Oct 29 2026): the ☆ Keep / ★ Kept favorite button is back (same xcpets-keep list as My Pets) */
      '<button type="button" class="q keepbtn" id="petKeep" aria-pressed="' + kept(p.id) + '" title="Star this pet as a favorite. Starred pets are never discarded">' + (kept(p.id) ? '★ Kept' : '☆ Keep') + '</button>' + (zb ? '' : ' <a class="q" href="play.html#pet-' + p.id + '">More in the game</a>') + '</div>' + (myth ? '' : nextCycleNote(w)); }
  /* feed-countdown-1103 (player ask, display only): when the next chain day (one meal per pet per 144 blocks) starts; about 10 minutes per block */
  function nextCycleNote(w) { var t = +(w && w.tip) || 0; if (!t) return ''; var V = window.V2Rules, n = V && V.day && V.dayStart ? V.dayStart(V.day(t) + 1) : Math.ceil((t + 1) / 144) * 144, hr = (n - t) * 10 / 60, x = hr < 10 ? Math.round(hr * 10) / 10 : Math.round(hr);
    return '<p class="small muted feed-next" id="feedNext" title="One meal per pet per chain day (144 blocks). About 10 minutes per block.">⏳ Next feed cycle: block <b>' + fmt(n) + '</b> (about ' + x + (x === 1 ? ' hour' : ' hours') + ')</p>'; }
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('#petKeep'); if (!b) return; var pid = pagePetId(); if (!pid) return; var on = toggleKept(String(pid)); b.textContent = on ? '★ Kept' : '☆ Keep'; b.setAttribute('aria-pressed', String(on)); });
  function archive() {
    var w = M.world(), c = w.community, preview = /preview=return/.test(location.search) ? 'nakamoto' : /preview=wizard/.test(location.search) ? 'wizard' : /preview=kek/.test(location.search) ? 'kek' : false, list = archiveEntries(w, preview), box = $('archList');
    if (!list.length) { box.innerHTML = '<p class="muted archive-empty">No community pets in the archive yet.</p>'; return; }
    var items = list.map(function (x) { return { kind: 'done', x: x, id: x.e.id, name: x.e.name, done: x.done }; });
    /* the community pet being fed now (Dec 3 2026: this was hard-coded to the Bitcoin Wizard, so from Lord Kek on Cold Storage said
     * 'In progress (0)' while the home page showed the White Rabbit eating). c.current is the rules' own answer; numbers come from the same
     * readout as the home page (V2Render.communityStats). */
    var liveE = c.returned && ARCHIVE.filter(function (e) { return e.id === (c.current || 'wizard'); })[0];
    if (liveE && !liveE.done(c, w)) items.push({ kind: 'live', id: liveE.id, name: liveE.name + ' · community pet', done: false });
    function liveStage() { return liveSt; } var liveSt = (c.petStage != null ? c.petStage : c.wizardStage) || 0, liveFed = R && R.communityStats ? R.communityStats(w, 0).fed : Math.floor(c.wizardFed || 0);
    function num(n) { return n == null ? '<span title="Not in this page\'s burn list">unknown</span>' : fmt(Math.floor(n)); }
    var filt = 'all', sel = items[0].id;
    function sprites(it) { return it.kind === 'live' ? (liveStage() > 0 ? (R && R.communityFrames ? R.communityFrames(w) : WizardSprite.frames(liveStage(), '#2a3a2e', { head: WizardSprite.WIZARD_HAT }, { community: true })) : null) : it.x.e.sprites(); }
    function feat(it) {
      if (it.kind === 'live') return '<div class="archive-player"><span class="archive-cap">COMMUNITY PET · IN PROGRESS</span>' + (liveSt > 0 ? '<canvas class="archive-fsprite" width="32" height="32" id="archFeatCv"></canvas>' : '') +
        '</div><div class="archive-fdesc"><span class="archive-tag live">IN PROGRESS</span> <span class="archive-tag myth">' + esc(V.STAGE_NAMES[liveSt].toUpperCase()) + '</span>' +
        '<h2 class="archive-name">Community pet</h2><p>The community pet grows with every XCPETS burn, from anyone.</p><div class="archive-stats"><div class="archive-stat"><b>' + fmt(liveFed) + '</b><span>XCPETS burned so far</span></div><div class="archive-stat"><b>' + esc(V.STAGE_NAMES[liveSt]) + '</b><span>Stage</span></div></div>' + (R && R.communityWearing ? '<p class="small muted">' + esc(R.communityWearing(w)) + '</p>' : '') + '</div>';
      var x = it.x, dt = x.row && x.row.block_time ? new Date(x.row.block_time * 1000).toISOString().slice(0, 10) : '';
      return '<div class="archive-player"><span class="archive-cap">▶ REPLAY · ' + esc(x.e.name.toUpperCase()) + '</span><canvas class="archive-fsprite" width="32" height="32" id="archFeatCv"></canvas>' +
        (x.e.play ? '<div class="archive-play"><button class="btn archive-watch archplay" type="button">▶ ' + esc(x.e.watch || 'Watch the replay') + '</button></div>' : '') + '</div><div class="archive-fdesc"><span class="archive-tag done">' + (x.done ? 'COMPLETED' : 'PREVIEW') + '</span> <span class="archive-tag myth">MYTHIC</span>' +
        '<h2 class="archive-name">' + esc(x.e.name) + '</h2>' + (x.e.story ? '<p class="archive-story-lead">' + esc(x.e.story[0]) + '</p><p><button type="button" class="q archive-storybtn" id="archStoryBtn" aria-haspopup="dialog">📜 Read the story</button></p>' : '<p>The community cycle came full circle.</p>') + '<div class="archive-stats">' +
        '<div class="archive-stat"><b>' + (x.done ? '#' + fmt(x.block) : '—') + '</b><span>Completed at block</span></div><div class="archive-stat"><b class="archdate">' + (dt || '—') + '</b><span>Date (UTC)</span></div>' +
        '<div class="archive-stat"><b>' + num(x.total) + '</b><span>XCPETS burned total</span></div><div class="archive-stat"><b>' + num(x.feeders) + '</b><span>Feeders</span></div></div>' +
        (x.tx ? '<p class="small archive-tx">Triggering tx <code>' + esc(x.tx) + '</code></p>' : '') + '<h3 class="archive-h3">Top feeders</h3><ol class="archive-feed">' + x.top.map(function (t) { return '<li title="' + esc(t.address) + '">' + esc(shortAddr(t.address)) + ' · <span>' + fmt(Math.floor(t.amount)) + '</span></li>'; }).join('') + '</ol></div>'; }
    function card(it, i) { return '<button type="button" class="archive-card' + (it.id === sel ? ' sel' : '') + '" data-id="' + it.id + '">' + (sprites(it) ? '<canvas class="archive-csprite" width="32" height="32" id="archCv' + i + '"></canvas>' : '<div class="archive-csprite archive-nosprite"></div>') +
      '<h3>#' + (i + 1) + ' ' + esc(it.name) + '</h3><p>' + (it.kind === 'live' ? '<span class="archive-tag live">LIVE</span> The community pet grows with every XCPETS burn, from anyone.</p><p>' + fmt(liveFed) + ' burned' :
        '<span class="archive-tag done">' + (it.done ? 'DONE' : 'PREVIEW') + '</span> ' + num(it.x.total) + ' burned') + '</p></button>'; }
    function draw() {
      var vis = items.filter(function (it) { return filt === 'all' || (filt === 'done' ? it.kind === 'done' : it.kind === 'live'); });
      if (!vis.some(function (it) { return it.id === sel; }) && vis.length) sel = vis[0].id;
      var cur = items.filter(function (it) { return it.id === sel; })[0], nd = items.filter(function (it) { return it.kind === 'done'; }).length;
      box.innerHTML = '<p class="archive-intro">Every community pet is raised by everyone together: each XCPETS burn, from any player, feeds it. When a cycle ends, its story is kept here. Watch how each one finished.</p>' +
        '<div class="archive-tabs">' + [['all', 'All (' + items.length + ')'], ['done', '✔ Completed (' + nd + ')'], ['live', '⏳ In progress (' + (items.length - nd) + ')']].map(function (t) { return '<button type="button" class="archive-chip' + (t[0] === filt ? ' on' : '') + '" data-f="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        (cur ? '<section class="panel archive-feat archive-pet" id="arch-' + cur.id + '">' + feat(cur) + '</section>' : '') + '<h2 class="archive-h2">All community pets</h2><div class="archive-grid">' + vis.map(function (it) { return card(it, items.indexOf(it)); }).join('') + '</div>' +
        '<p><a class="archive-back" href="index.html">← Back to the community pet</a></p>';
      items.forEach(function (it, i) { var cv = $('archCv' + i), fr = cv && sprites(it); if (fr) R.animate(cv, fr); });
      if (cur && $('archFeatCv')) R.animate($('archFeatCv'), sprites(cur));
      Array.prototype.forEach.call(box.querySelectorAll('.archive-chip'), function (b) { b.onclick = function () { filt = b.dataset.f; draw(); }; });
      Array.prototype.forEach.call(box.querySelectorAll('.archive-card'), function (b) { b.onclick = function () { sel = b.dataset.id; draw(); }; });
      var sb = $('archStoryBtn'); if (sb && cur && cur.x) sb.onclick = function () { storyPop(cur.x.e, sb); };
      var pb = box.querySelector('.archplay'); if (pb && cur && cur.x) pb.onclick = function () { withReturn(function () { cur.x.e.play(cur.x.e.name + (cur.x.e.farewell ? "'s farewell" : "'s replay") + (cur.x.done ? ' · block ' + fmt(cur.x.block) : ' (preview)')); }); };
      if (cur && cur.x && cur.x.done && !(cur.x.row && cur.x.row.block_time) && window.LiveEngine && LiveEngine.Chain) try { new LiveEngine.Chain().getJson('/blocks/' + cur.x.block).then(function (j) { var bt = j && j.result && j.result.block_time, el = box.querySelector('.archdate'); if (bt && el) el.textContent = new Date(bt * 1000).toISOString().slice(0, 10); }, function () {}); } catch (e) { }
    }
    draw(); withReturn(function () {}); if (preview === 'wizard') withFarewell(function () { V2Farewell.play({ sprites: farewellSprites(w), info: 'Bitcoin Wizard farewell (preview)' }); });
    if (preview === 'kek') withKekFarewell(function () { V2KekFarewell.play({ sprites: kekFarewellSprites(w), info: w.kekMythic ? 'Lord Kek · Mythic at block ' + fmt(w.kekMythic.block) + ' · now in Cold Storage' : 'Lord Kek farewell (preview)' }); });
    if (preview === 'homer') withHomerFarewell(function () { V2HomerFarewell.play({ sprites: homerFarewellSprites(w), info: w.homerMythic ? 'Homer Pepe · Mythic at block ' + fmt(w.homerMythic.block) + ' · now in Cold Storage' : 'Homer Pepe farewell (preview)' }); });
    if (preview === 'rabbit') withColdFarewell(function () { V2RabbitFarewell.play({ sprites: coldFarewellSprites(w, 'rabbit'), info: coldInfo(w, 'rabbit', 'The White Rabbit') }); });
    if (preview === 'groyper') withColdFarewell(function () { V2GroyperFarewell.play({ sprites: coldFarewellSprites(w, 'groyper'), info: coldInfo(w, 'groyper', 'Groyper') }); });
  }
  function front() {
    heroGrid(); try { castParade(); } catch (e) { if (window.console) console.warn('cast parade', e); }
    var w = M.world(), c = w.community, T = V.WIZARD_THRESHOLDS, N = V.STAGE_NAMES, wiz = !!c.returned, st = c.petStage, rp = V.returnProgress(c.burned);
    // community pet (Jake 2026-10-14): Nakamoto at Mythic until The Return (1,111,111 burned in total); then the next community pet, grown by later burns
    var NG = window.GenPetCore || PetCore; if (NG.SPECIES.filter(function (x) { return x.id === 'nakamoto'; })[0] && V2Gear.reworkNakamoto) V2Gear.reworkNakamoto(NG);
    var nk = Object.assign(NG.characterPet('nakamoto', { tier: 'legendary' }), { band: 'none', crown: 'none', armor: 'none', cape: 'none', weapon: 'none', background: 'solid', bgColor: '#2a3a2e', pattern: 'none' });
    var nkFrames = [0, 1, 2, 3].map(function (f) { return NG.render(nk, { stage: 5, frame: f, gearOverride: {} }); }), eggFrames = WizardSprite.frames(0, '#2a3a2e', { head: WizardSprite.WIZARD_HAT }, { community: true });
    var gap = R.communityGap && R.communityGap(w); /* no community pet (Cold Storage gap): the card, feature tile and nav link STAY, with a coming-soon mystery egg (owner rule Oct 20 2026) */
    R.animate($('crCanvas'), gap ? R.comingSoonFrames() : R.communityFrames(w)); /* community roll gear: the community pet wears it (display only) */ if (R.bindCommunityTip) R.bindCommunityTip($('crCanvas'), w, ME); /* community-gear-hover: hover/tap shows what he wears */
    if ($('crGearTxt')) $('crGearTxt').textContent = ''; /* old 'Wearing:' line removed (owner 2026-10-29); hover/tap tooltip shows worn gear */ if (R.kekOn && R.kekOn(w) && window.V2KekArrival && $('crGearTxt')) { var kr = $('kekReplayRow'); if (!kr) { $('crGearTxt').insertAdjacentHTML('afterend', '<p class="small" id="kekReplayRow">' + V2KekArrival.LINK + '</p>'); kr = $('kekReplayRow'); } V2KekArrival.bindReplay(kr, M.world); V2KekArrival.watch($('crCanvas'), M.world); } /* Lord Kek arrival scene (display only) */ if (w.community && w.community.current === 'rabbit' && $('crGearTxt')) { withRabbitArrival(function () { var rr = $('rabbitReplayRow'); if (!rr) { $('crGearTxt').insertAdjacentHTML('afterend', '<p class="small" id="rabbitReplayRow">' + V2RabbitArrival.LINK + '</p>'); rr = $('rabbitReplayRow'); } V2RabbitArrival.bindReplay(rr, M.world); V2RabbitArrival.watch($('crCanvas'), M.world); }); } /* White Rabbit arrival (display only) */ if (w.community && w.community.current === 'groyper' && $('crGearTxt')) { withGroyperArrival(function () { var gr = $('gpReplayRow'); if (!gr) { $('crGearTxt').insertAdjacentHTML('afterend', '<p class="small" id="gpReplayRow">' + V2GroyperArrival.LINK + '</p>'); gr = $('gpReplayRow'); } V2GroyperArrival.bindReplay(gr, M.world); }); } /* Groyper arrival: replay link here; the once-per-player play runs at the end of the farewell chain below, after the Rabbit's farewell */ $('crCanvas').setAttribute('aria-label', 'Community pet: ' + c.petName + ', ' + N[st]);
    $('crName').textContent = c.petName; $('crStage').textContent = N[st]; $('crFed').textContent = fmt(Math.floor(wiz ? c.wizardFed : c.burned));
    var lo = wiz ? T[st] : 0, hi = wiz && st < 5 ? T[st + 1] : null, fed = wiz ? c.wizardFed : 0;
    $('crNext').textContent = hi ? fmt(Math.ceil(hi - fed - 1e-6)) + ' to ' + N[st + 1] : 'Mythic reached';
    $('crProg').style.width = (hi ? Math.min(100, 100 * (fed - lo) / (hi - lo)) : 100).toFixed(1) + '%';
    var rowsN = w._counts && w._counts.burns != null ? w._counts.burns : M.state().rows.length, petsN = w._counts ? w._counts.n : w.pets.length;
    if (c.current === 'groyper' && R.communityStats) { var gs2 = R.communityStats(w, rowsN); /* GROYPER (community pet #7, PREVIEW, gated): care = burns since the White Rabbit's Mythic */
      $('crFed').textContent = fmt(gs2.fed); $('crNext').textContent = gs2.next != null ? fmt(gs2.next) + ' to ' + gs2.nextName : 'Mythic reached'; $('crProg').style.width = gs2.pct.toFixed(1) + '%'; }
    if (c.current === 'rabbit' && R.communityStats) { var rs2 = R.communityStats(w, rowsN); /* THE WHITE RABBIT (community pet #6, PREVIEW, gated, inert): care = burns since Homer Pepe's Mythic */
      $('crFed').textContent = fmt(rs2.fed); $('crNext').textContent = rs2.next != null ? fmt(rs2.next) + ' to ' + rs2.nextName : 'Mythic reached'; $('crProg').style.width = rs2.pct.toFixed(1) + '%'; }
    if (c.current === 'homer' && R.communityStats) { var hs2 = R.communityStats(w, rowsN); /* HOMER PEPE (community pet #5, PREVIEW, gated, inert): care = burns since FUNTRUMP's Mythic */
      $('crFed').textContent = fmt(hs2.fed); $('crNext').textContent = hs2.next != null ? fmt(hs2.next) + ' to ' + hs2.nextName : 'Mythic reached'; $('crProg').style.width = hs2.pct.toFixed(1) + '%'; }
    if (c.current === 'funtrump' && R.communityStats) { var fs2 = R.communityStats(w, rowsN); /* FUNTRUMP (community pet #4, gated, inert): care = burns since Lord Kek's Mythic */
      $('crFed').textContent = fmt(fs2.fed); $('crNext').textContent = fs2.next != null ? fmt(fs2.next) + ' to ' + fs2.nextName : 'Mythic reached'; $('crProg').style.width = fs2.pct.toFixed(1) + '%'; }
    if (c.current === 'kek' && R.communityStats) { var ks = R.communityStats(w, rowsN); /* Lord Kek: care = burns since the Wizard's Mythic, 100x community thresholds */
      $('crFed').textContent = fmt(ks.fed); $('crNext').textContent = ks.next != null ? fmt(ks.next) + ' to ' + ks.nextName : 'Mythic reached'; $('crProg').style.width = ks.pct.toFixed(1) + '%'; }
    if (!gap && R.communityGoalFill) R.communityGoalFill($('crFed'), $('crNext'), w); /* same framing as the pop-up: 'of 6,906,900 for Mythic' + 'n to Mythic' (Jake Nov 23 2026) */
    if ($('crBurned')) $('crBurned').textContent = fmt(Math.floor(c.burned)); $('crBurns').textContent = fmt(rowsN); $('crPets').textContent = fmt(petsN);
    $('crQuest').style.width = (rp.pct * 100).toFixed(2) + '%';
    $('crQuestTxt').textContent = wiz ? 'Nakamoto\'s finished story' : fmt(Math.floor(rp.count)) + ' XCPETS burned by the community';
    if (gap) { var soon = R.comingSoonText(), nn = '#' + R.COMMUNITY_NEXT_NO; $('crName').textContent = nn + ' coming soon'; $('crCanvas').setAttribute('aria-label', soon);
      $('crStage').textContent = 'Coming soon'; $('crFed').textContent = '–'; $('crNext').textContent = 'Opens when pet ' + nn + ' arrives'; $('crProg').style.width = '0%';
      if ($('crGearTxt')) $('crGearTxt').innerHTML = '<b>' + esc(soon) + '</b>. ' + esc(R.lastColdName ? R.lastColdName(w) : 'The Bitcoin Wizard') + ' reached Mythic and is in Cold Storage. Community feeding opens when pet ' + nn + ' arrives.' + R.wizardTopHtml(w, esc, fmt);
      var ft = $('featCommunity') && $('featCommunity').querySelector('span'); if (ft) ft.textContent = soon + '. ' + (R.lastColdName ? R.lastColdName(w) : 'The Bitcoin Wizard') + ' reached Mythic and is in Cold Storage; everyone grows the next shared pet together.'; }
    var info = wiz ? 'Community cycle · block ' + fmt(c.returnBlock) + (c.returnTx ? ' · tx ' + String(c.returnTx).slice(0, 12) + '…' : '') : 'Preview (not reached yet)';
    var opts = { sprites: { nakamoto: nkFrames, egg: eggFrames }, info: info };
    var returning = false; try { returning = !!localStorage.getItem('xcpets-v2-return-seen'); } catch (e) { }
    function rabbitArrive() { if ((w.community && w.community.current === 'rabbit') || /preview=rabbit-arrival/.test(location.search)) withRabbitArrival(function () { V2RabbitArrival.watch($('crCanvas'), function () { return w; }); }); }
    function groyperArrive() { if ((w.community && w.community.current === 'groyper') || /preview=groyper-arrival/.test(location.search)) withGroyperArrival(function () { V2GroyperArrival.watch($('crCanvas'), function () { return w; }); }); }
    function rabbitAuto() { if (w.rabbitMythic || /preview=rabbit(&|$)/.test(location.search)) withColdFarewell(function () { if (!V2RabbitFarewell.maybeAutoplay(w, { sprites: coldFarewellSprites(w, 'rabbit'), onDone: groyperArrive, info: coldInfo(w, 'rabbit', 'The White Rabbit') }, returning)) groyperArrive(); }); else groyperArrive(); } /* White Rabbit farewell -> Groyper arrival */
    function homerAuto() { if (w.homerMythic || /preview=homer/.test(location.search)) withHomerFarewell(function () { if (!V2HomerFarewell.maybeAutoplay(w, { sprites: homerFarewellSprites(w), onDone: function () { rabbitArrive(); rabbitAuto(); }, info: w.homerMythic ? 'Homer Pepe · Mythic at block ' + fmt(w.homerMythic.block) + ' · now in Cold Storage' : 'Preview (not reached yet)' }, returning)) { rabbitArrive(); rabbitAuto(); } }); else { rabbitArrive(); rabbitAuto(); } } /* Homer farewell -> White Rabbit arrival (only while he is the community pet) -> his farewell (once he is in Cold Storage) */
    function kekAuto() { if (w.kekMythic || /preview=kek/.test(location.search)) withKekFarewell(function () { if (!V2KekFarewell.maybeAutoplay(w, { sprites: kekFarewellSprites(w), onDone: homerAuto, info: w.kekMythic ? 'Lord Kek · Mythic at block ' + fmt(w.kekMythic.block) + ' · now in Cold Storage' : 'Preview (not reached yet)' }, returning)) homerAuto(); }); else homerAuto(); } /* Nov 24 2026: a seen Kek farewell used to end the chain here, so later farewells never autoplayed */ /* Lord Kek farewell then Homer */
    if (w.wizardMythic || /preview=wizard/.test(location.search)) withFarewell(function () { if (!V2Farewell.maybeAutoplay(w, { sprites: farewellSprites(w), onDone: kekAuto, info: w.wizardMythic ? 'Bitcoin Wizard · Mythic at block ' + fmt(w.wizardMythic.block) + ' · now in Cold Storage' : 'Preview (not reached yet)' }, returning)) kekAuto(); }); else kekAuto(); /* farewell chain: Wizard -> Kek -> Homer -> Rabbit arrival */
    withReturn(function () {
      /* no Watch The Return button on the active community pet (Jake 2026-10-14): replays live only in Cold Storage (archive.html); the one-time autoplay stays */
      /* UX polish 2026-10-16 (owner): no full-screen autoplay for visitors, so new players see the game first; mark it seen (Cold Storage still replays it) */
      try { var ck = String(c.returnTx || c.returnBlock); if (c.returned && V2Return.seen() !== ck) localStorage.setItem(V2Return.SEEN_KEY, ck); } catch (e) { } if (V2Return.previewRequested()) V2Return.maybeAutoplay(w, opts);
    });
    if ($('crGear')) $('crGear').textContent = wiz ? 'Wizard hat, staff and robe grow with its stage (' + N[st] + ')' : '';
    $('crNet').textContent = ' chain'; $('crNote').textContent = window.V2DataLag && V2DataLag.note ? V2DataLag.note(burnsN(w), { dataTip: M.state().tip, chainTip: M.state().chainTip, feedTip: M.state().feedTip }) : 'Replayed from ' + fmt(burnsN(w)) + ' XCPETS burns on chain at block ' + fmt(M.state().tip) + '.'; /* stale-copy-fix: blocks behind */
    cast(w);
    var b = $('xcpConnect'); if (b) { b.removeAttribute('data-xcp-connect'); b.textContent = ME && !(window.V2View && V2View.viewOnly()) ? 'Connected: ' + ME.slice(0, 8) + '…' : 'Connect ' + (V2Wallet.label ? V2Wallet.label() : 'XCP Wallet'); /* address-lookup: a viewed address is not a connection. casa-connect: 'Connect Casa Tookan' inside Casa */ b.onclick = function () { $('xcpMsg').textContent = 'Looking for ' + (V2Wallet.label ? V2Wallet.label() : 'XCP Wallet') + '…'; V2Wallet.connect().then(function (a) { b.textContent = 'Connected: ' + a.slice(0, 8) + '…'; $('xcpMsg').innerHTML = 'Connected <b>' + esc(a) + '</b> · <a href="play.html">go play →</a>'; }, function (e) { $('xcpMsg').innerHTML = V2Wallet.errHtml(e); }); }; }
  }
  function dressCanvases(root, w) {
    if (!root) return;
    var ids = [], nodes = root.querySelectorAll('canvas[data-id]');
    Array.prototype.forEach.call(nodes, function (c) {
      var id = +c.getAttribute('data-id'), p = w.byId && w.byId[id];
      ids.push(id);
      if (p && p.art && R.lazy) R.lazy(c, function () { return R.petFrames(p, w); }, true);
    });
    if (!window.V2Split || !V2Split.dress) return;
    V2Split.dress(ids).then(function (n) {
      if (!n) return;
      Array.prototype.forEach.call(root.querySelectorAll('canvas[data-id]'), function (c) {
        var p = w.byId && w.byId[+c.getAttribute('data-id')];
        if (p && p.art && R.lazy) R.lazy(c, function () { return R.petFrames(p, w); }, true);
      });
    });
  }
  function ranking() {
    var w0 = M.world();
    /* lead-1123: the server's small lead file paints the first rows in a second or two; every living pet (rank.json) is read only when
     * a view needs more (a species, Show more past the file, Find, This week on Battle wins, Hall of Fame, Trait rarity, Rare finds). */
    if (w0 && w0._view && !w0._ranked && !ranking.gaveUp && !ranking.leadTried && window.V2Split && V2Split.loadLead) {
      ranking.leadTried = 1; var stL = $('status'); if (stL) stL.textContent = 'Getting the boards…';
      var lGo = 0; function lOnce(L) { if (lGo) return; lGo = 1; ranking.lead = L || null; ranking(); }
      V2Split.loadLead().then(lOnce, function () { lOnce(null); }); setTimeout(function () { lOnce(null); }, 20000);
      return;
    }
    if (w0 && w0._view && !w0._ranked && !ranking.gaveUp && !ranking.lead && window.V2Split && V2Split.loadBoard) {
      var st0 = $('status'); if (st0) st0.textContent = 'Reading every living pet for the boards…';
      var rkGo = 0; function rkOnce(ok) { if (rkGo) return; rkGo = 1; var nw = M.world(); if (!ok || !nw || !nw._ranked) ranking.gaveUp = 1; ranking(); } /* board-stall-1123: a stalled board read falls back after 45 s instead of 'Reading…' forever */
      V2Split.loadBoard(function (i, n) { var s = $('status'); if (s) s.textContent = 'Reading every living pet… ' + i + ' files, ' + fmt(n) + ' pets'; }).then(function () { rkOnce(true); }, function () { rkOnce(false); });
      setTimeout(function () { rkOnce(false); }, 45000);
      return;
    }
    /* rankings-species-1107: the boards stay on the same replayed world as Play (V2Mock.world). capture() re-reads it when the fresh world lands
     * and on the 60s poll, so an open Rankings tab does not keep the first saved copy. */
    var w, live, tip, burned, burnedWk, winsWk, score = function (p) { return p.stage * 1e7 + streak(p, w.tip) * 1e5 + Math.min(p.care, 99999); };
    /* ranking tabs (ux-batch 2026-10-16, UI only): every board is computed from the same replayed world; dead and released pets never count */
    var WEEK = 1008, RW = [1, 3, 10, 33];
    function capture() { rowGen = (typeof rowGen === 'number' ? rowGen : 0) + 1; w = M.world(); live = w.pets.filter(function (p) { return !p.dead && !p.released && !(ranking.lead && !w._ranked && (p.id | 0) === 1765); }); /* lead-1123: the full board leaves 1765 out, so the lead view does too */ tip = w.tip || M.state().tip || 0;
      burned = {}; burnedWk = {}; winsWk = {}; }
    capture();
    /* lead-1123: Q = the lead file while the full board is not read yet. needFull() reads it (once) and redraws the same view. */
    var Q = ranking.lead || null, fullP = null;
    function quick() { if (Q && w._ranked) Q = ranking.lead = null; return Q; }
    function needFull() { if (!quick()) return Promise.resolve(); if (fullP) return fullP; var s0 = $('status'); if (s0) s0.textContent = 'Reading every living pet for this view…';
      fullP = V2Split.loadBoard(function (i, n) { var s = $('status'); if (s) s.textContent = 'Reading every living pet… ' + fmt(n) + ' pets'; }).then(function () { Q = ranking.lead = null; refreshWorld(true); }, function () { Q = ranking.lead = null; ranking.gaveUp = 1; refreshWorld(true); });
      return fullP; }
    var power = function (p) { var s = p.stats || {}; return ['vigor', 'spark', 'grit', 'zoom', 'luck'].reduce(function (a, k) { return a + (s[k] || 0); }, 0); };
    var inWeek = function (b) { return b != null && b > tip - WEEK; };
    var BOARDS = [
      { id: 'wagmi', label: 'WAGMI → NGMI', note: 'Daily WAGMI check-in streaks: say WAGMI once a chain day (pet:wagmi, 1 dander; feeding does not count). The first 5 wallets each chain day are Day One Degens (+1 saved Pepe Wheel spin). Longest live streak at the top, then best ever. Missed a whole chain day? NGMI, see you at the bottom.', players: true },
      { id: 'pets', label: 'Most pets', note: 'Living pets owned.', players: true, week: true },
      { id: 'power', label: 'Most powerful', note: 'Power = Vigor + Spark + Grit + Zoom + Luck. Players: their single strongest pet.', pets: true, players: true },
      { id: 'rare', label: 'Rarest collection', note: 'Common 1 · Uncommon 3 · Rare 10 · Legendary 33 points per living pet.', players: true, week: true },
      { id: 'burn', label: 'Top burners', note: 'Total XCPETS burned, all actions.', players: true, week: true },
      { id: 'wins', label: 'Battle wins', note: 'Battles won. W/L = battle wins/losses.', pets: true, players: true, week: true },
      { id: 'leg', label: 'Legendary hunters', note: 'Living Legendary pets owned.', players: true, week: true },
      { id: 'old', label: 'Oldest pets', note: 'Living pets by hatch block, oldest first.', pets: true },
      /* breed-endgame (Dec 4 2026, players doc 6 "species leaderboards" for breeders): bred pets only (hatched from a Motel breed). Pick a species below for that species' board. */
      { id: 'bred', label: '🧬 Breeders', note: 'Bred pets only (hatched from a Motel breed). Pets: the strongest bred pets. Players: most living bred pets. Pick a species for its own board.', pets: true, players: true, week: true, bred: true },
      /* rankings-together (owner 4:55 PM CT Oct 24 2026): the Hall of Fame lives here with the other boards (hall-of-fame.html -> ranking.html?board=hof) */
      { id: 'hof', label: '🏛️ Hall of Fame', note: '', pets: true, hof: true },
      /* trait-rank-1101 (owner 8:14 PM CT Nov 1 2026, display only): every pet by its 💎 trait rarity '1 in N' (js/v2-trait-rank.js) */
      { id: 'trait', label: '💎 Trait rarity', note: '', pets: true, trait: true },
      /* rankings-finds (Jake Nov 23 2026): the Hall of Rare Finds (Legends, God pets, weird hatches) moved here from the Hatch page (js/v2-rare-hall.js) */
      { id: 'finds', label: '🏆 Rare finds', note: '', finds: true }
    ].filter(function (x) { return (!x.trait || (window.V2TraitRank && window.PetScore)) && (!x.finds || (window.V2RareHall && V2RareHall.mount)); });
    var STEP = window.matchMedia && matchMedia('(max-width: 640px)').matches ? 25 : 100; /* content-fixes 2026-10-19: one Show more button, 25 rows a page on phones */
    var q = new URLSearchParams(location.search), st = { board: q.get('board') || 'wagmi', mode: q.get('mode') || null, span: q.get('span') === 'week' ? 'week' : 'all', n: STEP, sp: (q.get('species') || (/^#[a-z0-9:_-]+$/i.test(location.hash) ? location.hash.slice(1) : '')).toLowerCase(), base: 'wagmi' };
    if (!BOARDS.some(function (x) { return x.id === st.board; })) st.board = 'wagmi';
    if (st.board !== 'hof') st.base = st.board;
    /* rank-burners-1124 (Jake: 'Top burners not showing in rankings'): a fast-loaded page paints from the published view, which has no
     * burn list (M.state().rows is empty) and no fight list, so Top burners and Battle wins 'This week' were empty for everyone. The
     * server now counts both with the same rules (tools/sync-server/split.js burnTotals / weekWins) and the view world carries them
     * (w._burnBy, w._winsWk). A full replay still counts from its own rows. tallyGap = no source at all: say so instead of an empty board. */
    var tallyGap = {};
    function tally() { burned = {}; burnedWk = {}; winsWk = {}; tallyGap = {};
      var rowsIn = M.state().rows || [], pubB = w._view && w._burnBy, pubW = w._view && w._winsWk;
      if (pubB) Object.keys(pubB).forEach(function (o) { var v = pubB[o] || []; if (v[0]) burned[o] = v[0]; if (v[1]) burnedWk[o] = v[1]; });
      else if (!rowsIn.length) tallyGap.burn = 1;
      if (pubW) Object.keys(pubW).forEach(function (id) { winsWk[id] = pubW[id]; });
      else if (w._view && !(w.fights || []).length) tallyGap.winsWk = 1;
      if (!pubB) rowsIn.forEach(function (r) { if (r.status != null && String(r.status).toLowerCase() !== 'valid') return; var a = r.amount != null ? Number(r.amount) || 0 : (Number(r.quantity) || 0) / 1e8; /* chain rows carry raw quantity (1e8 units), not amount */ burned[r.source] = (burned[r.source] || 0) + a; if (inWeek(r.block_index)) burnedWk[r.source] = (burnedWk[r.source] || 0) + a; });
      if (!pubW) (w.fights || []).forEach(function (f) { if (f.status === 'done' && inWeek(f.acceptBlock)) winsWk[f.winner] = (winsWk[f.winner] || 0) + 1; }); }
    tally();
    /* rankings-species-1107: '' = the existing overall board. 'hybrid' = every hybrid. Any other value is one species id. */
    function speciesMatch(p, sp) { if (!p || !sp) return !sp; if (sp === 'hybrid') return !!(V.isHybrid && V.isHybrid(p.species)); return p.species === sp; }
    function spOf(p) { return (V.isHybrid && V.isHybrid(p.species)) ? 'hybrid' : (p.species || ''); }
    function crewName(sp) { return sp === 'hybrid' ? 'Hybrids' : spLabel(sp); }
    function crewOne(sp) { return sp === 'hybrid' ? 'hybrid' : crewName(sp); }
    function speciesIds() { var has = {}, ids = [];
      (quick() ? Q.species.map(function (x) { return { species: x }; }) : (w.pets || [])).forEach(function (p) { if (p.released) return; var k = spOf(p); if (k) has[k] = 1; });
      (PetCore.SPECIES || []).forEach(function (s) { if (has[s.id]) { ids.push(s.id); has[s.id] = 2; } });
      Object.keys(has).filter(function (k) { return k !== 'hybrid' && has[k] === 1; }).sort(function (a, b) { return crewName(a).localeCompare(crewName(b)); }).forEach(function (k) { ids.push(k); });
      if (has.hybrid) ids.push('hybrid');
      if (st.sp && st.sp !== 'hybrid' && ids.indexOf(st.sp) < 0) { if ((w.pets || []).some(function (p) { return speciesMatch(p, st.sp); })) ids.push(st.sp); else st.sp = ''; }
      return ids; }
    function board() { return BOARDS.filter(function (x) { return x.id === st.board; })[0]; }
    function mode(B) { return B.pets && B.players ? (st.mode === 'players' ? 'players' : 'pets') : B.pets ? 'pets' : 'players'; }
    function petRows(B, wk) { var L = live.filter(function (p) { return speciesMatch(p, st.sp); }), sc;
      if (B.id === 'wagmi') { /* rank-speed-1123: score each pet once, then sort (the old sort re-scored on every compare: ~5 M streak walks, seconds on a phone) */
        L = L.map(function (p) { return { p: p, v: score(p) }; }).sort(function (a, b) { return b.v - a.v || a.p.id - b.p.id; }).map(function (r) { return r.p; }); return L.map(function (p) { var s = streak(p, tip); return { p: p, score: s ? '🔥 ' + s + '-day streak' : '<span class="badge bad">no streak</span>', sub: 'care ' + fmt(p.care) + ' · W' + (p.wins || 0) + '/L' + (p.losses || 0), subQ: window.IPQ ? IPQ.mythicQ(p) : '' }; }); }
      if (B.id === 'old') { L = L.filter(function (p) { return p.hatchBlock != null; }).sort(function (a, b) { return a.hatchBlock - b.hatchBlock || a.id - b.id; }); return L.map(function (p) { return { p: p, score: 'block ' + fmt(p.hatchBlock), sub: '~' + Math.max(0, Math.floor((tip - p.hatchBlock) / 144)) + ' days old' }; }); } /* game-day-ok: age as a rough duration */
      if (B.id === 'bred') { L = L.filter(function (p) { return p.parents && p.parents.length && (!wk || inWeek(p.hatchBlock)); }).map(function (p) { return { p: p, v: power(p) }; }).sort(function (a, b) { return b.v - a.v || b.p.tier - a.p.tier || a.p.id - b.p.id; });
        return L.map(function (r) { return { p: r.p, score: '<span' + ptA(r.p) + '>' + fmt(r.v) + ' power</span>', sub: TL[r.p.tier] + ' · bred' + (r.p.hatchBlock != null ? ' at block ' + fmt(r.p.hatchBlock) : '') }; }); } /* breed-endgame: strongest bred pets */
      sc = B.id === 'power' ? power : function (p) { return wk ? (winsWk[p.id] || 0) : (p.wins || 0); };
      L = L.map(function (p) { return { p: p, v: sc(p) }; }).filter(function (r) { return r.v > 0; }).sort(function (a, b) { return b.v - a.v || a.p.id - b.p.id; });
      return L.map(function (r) { return { p: r.p, score: B.id === 'power' ? '<span' + ptA(r.p) + '>' + fmt(r.v) + ' power</span>' : fmt(r.v) + ' win' + (r.v === 1 ? '' : 's'), sub: B.id === 'wins' ? 'W' + (r.p.wins || 0) + '/L' + (r.p.losses || 0) : B.id === 'power' ? shardSub(r.p) : '' }; }); }
    function playerRows(B, wk) { var m = {}, best = {}, pool = st.sp ? live.filter(function (p) { return speciesMatch(p, st.sp); }) : live;
      function add(o, v, p) { m[o] = (m[o] || 0) + v; if (p && (!best[o] || p.tier > best[o].tier || (p.tier === best[o].tier && p.stage > best[o].stage))) best[o] = p; }
      if (B.id === 'wagmi') { var WA = (w.wagmi || {}), ow = Object.keys(WA).map(function (o) { return { o: o, s: V.streakOf(w, o, tip) }; }).filter(function (x) { return x.s.days > 0; });
        if (st.sp) { var wagmiOwn = {}; pool.forEach(function (p) { if (p.owner) wagmiOwn[p.owner] = 1; }); ow = ow.filter(function (x) { return wagmiOwn[x.o]; }); }
        pool.forEach(function (p) { if (!best[p.owner] || p.tier > best[p.owner].tier || (p.tier === best[p.owner].tier && p.stage > best[p.owner].stage)) best[p.owner] = p; });
        if (quick() && !st.sp) ow.forEach(function (x) { var b = Q.best[x.o], p = b && w.byId[b[0]]; if (p) best[x.o] = p; }); /* lead-1123 */
        ow.sort(function (a, b) { return b.s.current - a.s.current || b.s.best - a.s.best || b.s.days - a.s.days || (a.o < b.o ? -1 : 1); });
        return ow.map(function (x) { return { owner: x.o, p: best[x.o] || null, score: x.s.current ? '🔥 ' + x.s.current + '-day WAGMI' : '<span class="badge bad">💀 NGMI</span>', sub: 'best ' + x.s.best + ' · ' + x.s.days + ' day' + (x.s.days === 1 ? '' : 's') + ' said' + (x.s.today ? ' · ✓ today' : '') }; }); }
      if (B.id === 'burn') { var burnOwn = null; if (st.sp) { burnOwn = {}; pool.forEach(function (p) { if (p.owner) burnOwn[p.owner] = 1; }); }
        Object.keys(wk ? burnedWk : burned).forEach(function (o) { if (burnOwn && !burnOwn[o]) return; add(o, (wk ? burnedWk : burned)[o]); }); }
      var QL = quick() && !st.sp && B.id !== 'burn' && Q.players[B.id + (wk ? ':week' : '')]; /* lead-1123: the server's totals per wallet */
      if (QL) QL.forEach(function (e) { m[e.o] = e.v; best[e.o] = w.byId[e.id] || null; });
      else pool.forEach(function (p) { var fresh = !wk || inWeek(p.hatchBlock);
        if (B.id === 'pets' && fresh) add(p.owner, 1, p);
        if (B.id === 'rare' && fresh) add(p.owner, RW[p.tier] || 0, p);
        if (B.id === 'leg' && fresh && p.tier === 3) add(p.owner, 1, p);
        if (B.id === 'bred' && fresh && p.parents && p.parents.length) { m[p.owner] = (m[p.owner] || 0) + 1; if (!best[p.owner] || power(p) > power(best[p.owner])) best[p.owner] = p; } /* breed-endgame: living bred pets, best = strongest bred pet */
        if (B.id === 'wins') add(p.owner, wk ? (winsWk[p.id] || 0) : (p.wins || 0), p);
        if (B.id === 'power') { var v = power(p); if (!m[p.owner] || v > m[p.owner]) { m[p.owner] = v; best[p.owner] = p; } }
        if (B.id === 'burn' && m[p.owner] && (!best[p.owner] || p.tier > best[p.owner].tier)) best[p.owner] = p; });
      if (B.id === 'burn' && quick() && !st.sp) Object.keys(m).forEach(function (o) { var b = Q.best[o], p = b && w.byId[b[1]]; if (p) best[o] = p; });
      var unit = { pets: ' pets', rare: ' pts', leg: ' Legendary', wins: ' wins', power: ' power', burn: ' XCPETS', bred: ' bred' }[B.id];
      return Object.keys(m).filter(function (o) { return m[o] > 0; }).sort(function (a, b) { return m[b] - m[a] || (a < b ? -1 : 1); }).map(function (o, i) { return { owner: o, p: best[o] || null, score: B.id === 'power' && best[o] ? '<span' + ptA(best[o]) + '>' + fmt(m[o]) + unit + '</span>' : fmt(Math.round(m[o] * 1e8) / 1e8) + unit, sub: B.id === 'power' && best[o] ? shardSub(best[o]) : B.id === 'burn' ? burnSub(o, i, wk) : undefined }; }); }
    /* THE FURNACE + the burn ladder (Jake Dec 2 2026, display only): the all-time #1 burner carries THE FURNACE, everyone else their rung (KINDLING 100K, TORCH 1M, WILDFIRE 5M, SUN EATER 10M), always from all-time totals */
    function burnSub(o, i, wk) { var BG = window.V2Badges; if (!BG || !BG.ladderOf || st.sp) return undefined; var r = BG.ladderOf(burned[o] || 0), F = BG.furnaceOf(burned), t = [];
      if (F && F.address === o) t.push('🔥 THE FURNACE'); if (r) t.push(BG.DEFS[r].name); return t.length ? t.join(' · ') : undefined; } /* sub is plain text: the row escapes it */
    /* the Hall of Fame statue: THE FURNACE, the #1 all-time burner (short wallet, no name), moves when someone burns more */
    function furnaceStatue() { var BG = window.V2Badges, F = BG && BG.furnaceOf && BG.furnaceOf(burned); if (!F) return '';
      var r = BG.ladderOf(F.amount), me = F.address === ME;
      return '<div class="rk-statue" role="group" aria-label="THE FURNACE statue"><img src="img/furnace-statue.png" alt="" width="96" height="96"><div><div class="rk-statue-t">🏛️ THE FURNACE</div>' +
        '<div><b title="' + esc(F.address) + '">' + esc(short(F.address)) + '</b>' + (me ? ' <span class="chip">you</span>' : '') + (r ? ' · ' + esc(BG.DEFS[r].name) : '') + '</div>' +
        '<div class="small">' + fmt(Math.floor(F.amount)) + ' XCPETS burned, more than anyone in history' + (F.times && F.times >= 1.5 ? ' (' + (Math.floor(F.times * 10) / 10) + '× the next burner)' : '') + '.</div>' +
        '<div class="small muted">The statue moves to whoever burns the most. Hottest wallet in the game.</div></div></div>'; }
    var MED = ['🥇', '🥈', '🥉'], TCOL = ['#9aa3b5', '#4fd18b', '#4f9dff', '#ffc93c'];
    function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }
    /* rank-speed-1123 (Jake: 'rankings page went unresponsive'): the rows of a board are built once per world copy and reused by every
     * render (Show more, Find me, Find a pet, the podium) instead of re-sorting every living pet on each tap. capture() starts a new copy. */
    var rowMemo = {}, rowGen = 0;
    /* lead-1123: which views the lead file answers exactly: every board's whole list (no species), all time, plus This week on the player
     * boards the server totals. Pet boards hold the true top 300 of that board; total = the board's real size, for the count. */
    function quickOK(B, md, wk) { if (!quick() || st.sp || B.hof || B.trait || B.finds || B.bred) return false; /* breed-endgame: the lead file has no Breeders board */
      if (md === 'pets') return !wk && !!Q.tops[B.id];
      return B.id === 'wagmi' || B.id === 'burn' || !!Q.players[B.id + (wk ? ':week' : '')]; }
    function cur() { var B = board(), md = mode(B), wk = !!B.week && st.span === 'week', q = quickOK(B, md, wk), k = rowGen + '|' + B.id + '|' + md + '|' + wk + '|' + st.sp + '|' + (q ? 'q' : 'f'), rows = rowMemo[k];
      if (!rows) { rowMemo = {}; rows = md === 'pets' ? petRows(B, wk) : playerRows(B, wk); if (q && md === 'pets') rows = rows.slice(0, Q.tops[B.id].length); rowMemo[k] = rows; }
      var total = rows.length, ck = 'players:' + B.id + (wk ? ':week' : '');
      if (q && md === 'pets' && Q.counts[B.id] != null) total = Q.counts[B.id];
      if (q && md === 'players' && B.id !== 'wagmi' && B.id !== 'burn' && Q.counts[ck] != null) total = Q.counts[ck];
      return { B: B, md: md, wk: wk, rows: rows, quick: q, total: Math.max(total, rows.length) }; }
    function wireBoards() { $('board').querySelectorAll('[data-board]').forEach(function (x) { x.onclick = function () { st.board = x.dataset.board; if (st.board !== 'hof') st.base = st.board; if (st.board !== 'hof' && st.hofAuto) { st.sp = ''; st.hofAuto = false; } /* rankings-tidy: the species the Hall of Fame picked by itself does not follow you to other boards */ st.n = STEP; st.hits = null; st.all = null; $('boardAll').onclick = more; try { var u = new URL(location.href); ['pets', 'alive', 'page', 'pet'].forEach(function (k) { u.searchParams.delete(k); }); history.replaceState(null, '', u); } catch (e) { } /* trait-rank-1101: the Trait rarity board's own params do not follow to other boards */ render(); }; }); }
    function tabsHtml(on) { return '<div class="pettabs rktabs" role="tablist">' + BOARDS.map(function (x) { var sel = x.id === on; return '<button type="button" role="tab" class="tab' + (sel ? ' on' : '') + '" data-board="' + x.id + '" aria-selected="' + sel + '">' + esc(x.label) + '</button>'; }).join('') + '</div>'; }
    function syncUrl() { try { var u = new URL(location.href), B = board(); u.searchParams.set('board', B.id);
      if (B.trait) { if (st.sp) u.searchParams.set('species', st.sp); else u.searchParams.delete('species'); history.replaceState(null, '', u); return; }
      ['pets', 'alive', 'page', 'pet'].forEach(function (k) { u.searchParams.delete(k); });
      if (B.pets && B.players) u.searchParams.set('mode', mode(B)); else u.searchParams.delete('mode');
      if (B.week && st.span === 'week') u.searchParams.set('span', 'week'); else u.searchParams.delete('span');
      if (st.sp) u.searchParams.set('species', st.sp); else u.searchParams.delete('species'); u.hash = ''; history.replaceState(null, '', u); } catch (e) { } }
    function crewNote(B) { if (!st.sp) return ''; var nm = crewOne(st.sp);
      if (B.id === 'wagmi') return ' Only wallets with a living ' + nm + '. The streak is that wallet\'s daily check-in.';
      if (B.id === 'burn') return ' Only wallets with a living ' + nm + '. The total is everything that wallet has burned.';
      return ' ' + crewName(st.sp) + ' only.'; }
    var icoMemo = {};
    /* rank-pick-1203 (Dec 3 2026, fresh-eyes replay audit: picking Wojak froze ranking.html ~0.9 s on a phone): each species icon walked
     * every pet (30 icons x 243k pets once the full board loaded), even on phones where the icon strip is hidden. Now one walk per world
     * picks the icon pet of every species, and hidden icons are not drawn. */
    var icoPick = null, icoPickW = null;
    function icoPets() { if (icoPick && icoPickW === w) return icoPick; var m = {}, sc = {};
      (w.pets || []).forEach(function (q) { if (!q || q.dead || q.released) return; var k = spOf(q); if (!k) return; var s = q.stage || 0, v = (s >= 2 && s <= 4 ? 20 : 0) + s; if (!m[k] || v > sc[k]) { m[k] = q; sc[k] = v; } });
      icoPick = m; icoPickW = w; return m; }
    function speciesFrame(id) { if (icoMemo[id]) return icoMemo[id]; var G = window.GenPetCore || window.PetCore, p = icoPets()[id] || null;
      try { if (p && R.petFrames) { var fr = R.petFrames(p, { items: {}, byId: w.byId || {}, tip: w.tip }); if (fr && fr[0] && fr[0].data && fr[0].data.length === 4096) { icoMemo[id] = fr[0]; return fr[0]; } } } catch (e) { }
      try { if (id !== 'hybrid' && G && G.characterPet && G.render) { var art = Object.assign(G.characterPet(id, { tier: 'rare', bgColor: '#0e1612' }), { band: 'none', crown: 'none', armor: 'none', cape: 'none', weapon: 'none', background: 'solid', bgColor: '#0e1612', pattern: 'none' });
        var img = G.render(art, { stage: id === 'wojak' ? 4 : 3, frame: 0, gearCap: 0, gearOverride: {} }); if (img && img.data) { icoMemo[id] = img; return img; } } } catch (e2) { }
      return null; }
    function paintSpecies(root) { var nodes = Array.prototype.slice.call(root.querySelectorAll('canvas[data-spico]')), i = 0;
      function step() { var c = nodes[i++]; if (!c || !c.isConnected || !c.offsetParent) { if (c) return step(); return; } var id = c.getAttribute('data-spico');
        if (c.getAttribute('data-done') !== id) { var fr = speciesFrame(id); if (fr) { try { R.paint(c, fr); c.setAttribute('data-done', id); } catch (e) { } } }
        if (i < nodes.length) (window.requestAnimationFrame || setTimeout)(step); }
      step(); }
    function paintBar() { var host = $('rkSpecies'); if (!host) { host = document.createElement('div'); host.id = 'rkSpecies'; host.className = 'rksp-wrap'; var anchor = $('status'); if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(host, anchor.nextSibling); else $('board').parentNode.insertBefore(host, $('board')); }
      var ids = speciesIds(), focus = document.activeElement && document.activeElement.getAttribute && document.activeElement.closest && document.activeElement.closest('#rkSpecies') ? document.activeElement.getAttribute('data-species') : null;
      host.innerHTML = '<p class="small muted rksp-lead" id="rkSpLabel">Whole board, or one species.</p><div class="rksp" role="tablist" aria-labelledby="rkSpLabel">' +
        '<button type="button" role="tab" class="rksp-btn rkall' + (!st.sp ? ' on' : '') + '" data-species="" aria-selected="' + (!st.sp) + '"><span class="rksp-mark" aria-hidden="true">★</span><span class="rksp-nm">All pets</span></button>' +
        ids.map(function (id) { var on = st.sp === id; return '<button type="button" role="tab" class="rksp-btn' + (on ? ' on' : '') + '" data-species="' + esc(id) + '" aria-selected="' + on + '"><canvas width="32" height="32" data-spico="' + esc(id) + '" aria-hidden="true"></canvas><span class="rksp-nm">' + esc(crewName(id)) + '</span></button>'; }).join('') + '</div>';
      host.querySelectorAll('[data-species]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-species') || ''; if (id === st.sp) return; st.sp = id; st.hofAuto = false; st.n = STEP; st.hits = null; st.all = null;
        /* hof-all (Dec 6 2026, playthrough audit): All pets is a Hall of Fame view too, it no longer jumps to another board */ try { var u = new URL(location.href); ['page', 'pet'].forEach(function (k) { u.searchParams.delete(k); }); history.replaceState(null, '', u); } catch (e) { } render(); }; });
      paintSpecies(host); if (focus != null) { var back = host.querySelector('[data-species="' + focus.replace(/"/g, '') + '"]'); if (back) back.focus(); } }
    function more() { st.n += STEP; render(); mark(); }
    /* rankings-tidy (Jake Nov 23 2026, display only): the board tabs sit at the top, above the species filter, instead of under it.
     * Every board still draws its tabs into #board (render, Hall of Fame, Trait rarity); this lifts them into #rkTabsHost once drawn. */
    function liftTabs() { var t = $('board') && $('board').querySelector('.rktabs'); if (!t) return; var h = $('rkTabsHost');
      if (!h) { h = document.createElement('div'); h.id = 'rkTabsHost'; var a = $('status'); a.parentNode.insertBefore(h, a); }
      h.innerHTML = ''; h.appendChild(t); var on = t.querySelector('.on'), prev = on && on.previousElementSibling;
      /* rank-tabs-edge-1203: the chosen tab lands whole with the tab before it peeking in under the ‹ fade, never sliced at the edge */
      if (on && t.scrollWidth > t.clientWidth) t.scrollLeft = Math.max(0, (prev ? prev.offsetLeft + prev.offsetWidth - 40 : on.offsetLeft) - t.offsetLeft);
      function edge() { h.classList.toggle('rk-l', t.scrollLeft > 4); h.classList.toggle('rk-r', t.scrollLeft + t.clientWidth < t.scrollWidth - 4); }
      t.addEventListener('scroll', edge, { passive: true }); edge(); }
    if (window.MutationObserver && !ranking.mo) { ranking.mo = new MutationObserver(liftTabs); ranking.mo.observe($('board'), { childList: true }); }
    function render() {
      /* lead-1123: a view the lead file cannot answer (a species, Show more past it, Battle wins this week, Hall of Fame, Trait rarity, Rare finds) reads every pet first */
      if (quick()) { var B0 = board(), c00 = quickOK(B0, mode(B0), !!B0.week && st.span === 'week') && cur();
        if (!c00 || (st.n > c00.rows.length && c00.total > c00.rows.length)) { needFull(); return; } }
      document.body.classList.toggle('rk-finds', !!board().finds);
      if (board().finds) { syncUrl(); var sh = $('rkSpecies'); if (sh) sh.innerHTML = '';
        $('status').textContent = '';
        $('board').innerHTML = tabsHtml('finds') + '<div id="rkFinds"></div>'; $('boardAll').style.display = 'none'; wireBoards(); V2RareHall.mount($('rkFinds')); return; }
      if (board().hof) { var groups = hofRank(w), order = hofOrder(groups); if (st.sp && order.indexOf(st.sp) < 0) { st.sp = ''; st.hofAuto = true; }
        syncUrl(); paintBar(); hallOfFame({ top: tabsHtml('hof') + furnaceStatue(), wire: wireBoards, noTabs: true, sp: st.sp }); return; }
      if (board().trait) { syncUrl(); paintBar();
        V2TraitRank.page({ top: tabsHtml('trait'), wire: wireBoards, w: w, ME: ME, esc: esc, fmt: fmt, spLabel: spLabel, TL: TL, R: R, V: V, status: function (t) { $('status').textContent = t; } }); return; }
      var c0 = cur(), B = c0.B, md = c0.md, wk = c0.wk, rows = c0.rows;
      syncUrl(); paintBar();
      var tabs = tabsHtml(B.id);
      var ctl = '<div class="row rkctl">' + (B.pets && B.players ? '<span class="seg"><button type="button" class="q' + (md === 'pets' ? ' on' : '') + '" data-mode="pets">Pets</button><button type="button" class="q' + (md === 'players' ? ' on' : '') + '" data-mode="players">Players</button></span>' : '') +
        (B.week ? '<span class="seg"><button type="button" class="q' + (wk ? ' on' : '') + '" data-span="week">This week</button><button type="button" class="q' + (!wk ? ' on' : '') + '" data-span="all">All time</button></span>' : '') +
        (ME ? '<button type="button" class="q" id="rkFind">📍 Find me</button>' : '') + '</div><p class="small muted rknote">' + esc(B.note + crewNote(B)) + (wk ? ' This week = the last 7 days (1,008 blocks): new pets, burns or wins in that time.' : '') + '</p>';
      var show = rows.slice(0, st.n), extra = (st.hits || []).filter(function (i) { return i >= st.n && i < rows.length; }), mineRank = -1; rows.forEach(function (r, i) { if (mineRank < 0 && (r.owner || (r.p && r.p.owner)) === ME) mineRank = i; });
      var rowHtml = function (r, i) { var p = r.p, own = r.owner || (p && p.owner), me = !!ME && own === ME, col = p ? TCOL[p.tier] : '#666';
        var who = md === 'pets' ? '<a href="pet.html?id=' + p.id + '"><b>' + esc(p.name) + '</b></a> <span class="muted">#' + p.id + ' · ' + esc(spLabel(p)) + ' · ' + (p && p.resurrected ? 'God' : TL[p.tier]) + ' · ' + (V.stageLabelOf ? V.stageLabelOf(p) : p.stageName) + '</span><div class="small muted">owner ' + esc(short(own)) + (me ? ' (you)' : '') + '</div>'
          : '<b title="' + esc(own) + '">' + esc(short(own)) + '</b>' + (me ? ' <span class="chip">you</span>' : '') + (p ? '<div class="small muted">top pet <a href="pet.html?id=' + p.id + '">#' + p.id + ' ' + esc(p.name) + '</a> · ' + TL[p.tier] + '</div>' : '');
        if (p && R.eraChip) who += ' ' + R.eraChip(w, p); /* rankings-tidy: era/rare chips inline, not on a line of their own */
        return '<tr id="rk' + i + '"' + (me ? ' class="me"' : '') + '><td class="rk">' + (i < 3 ? MED[i] + ' ' : '') + '#' + (i + 1) + '</td><td>' + (p ? '<canvas width="32" height="32" data-id="' + p.id + '" style="width:48px;height:48px;image-rendering:pixelated;border:2px solid ' + col + ';border-radius:4px"></canvas>' : '') + '</td><td>' + who + '</td><td class="num"><b>' + r.score + '</b>' + (r.sub ? '<div class="small muted">' + esc(r.sub) + (r.subQ || '') + '</div>' : '') + '</td></tr>'; };
      var hl = st.all ? st.all.length : 0, hn = st.hits ? st.hits.length : 0, hmore = hl > hn ? '<tr class="end"><td colspan="4"><span class="small">Showing ' + fmt(hn) + ' of ' + fmt(hl) + ' matches</span> <button type="button" class="q" id="rkMoreHits">Show more matches (' + fmt(hl - hn) + ' left)</button></td></tr>' : '';
      var body = show.map(rowHtml).join('') + (extra.length ? '<tr class="end"><td colspan="4">⋯ found further down</td></tr>' + extra.map(function (i) { return rowHtml(rows[i], i); }).join('') : '') + hmore;
      var head = B.id === 'wagmi' ? '<tr class="end"><td colspan="4">🚀 WAGMI</td></tr>' : '', foot = B.id === 'wagmi' ? '<tr class="end"><td colspan="4">💀 NGMI</td></tr>' : '';
      var f5 = ''; if (B.id === 'wagmi') { var fd = V.day ? V.day(tip) : Math.floor(tip / 144), F5 = V.wagmiFirst ? V.wagmiFirst(w, fd) : [], pOn = V.wagmiPrizeOn && V.wagmiPrizeOn(tip + 1); /* wagmi-daily: Today's first five (replay w.wagmiFirst) */
        f5 = '<div class="wf5" id="wagmiFirst5"><b>🌅 Today\'s first five</b> <span class="small muted">' + (pOn ? 'Day One Degen: the first 5 wallets to say WAGMI each chain day get +1 saved Pepe Wheel spin.' : 'Day One Degen prizes start at block ' + fmt(V.ACTIVATE_WAGMI_PRIZE_BLOCK) + '.') + '</span><ol>' +
          [0, 1, 2, 3, 4].map(function (i) { var a = F5[i]; return '<li' + (a && a === ME ? ' class="me"' : '') + '>' + (a ? '<b title="' + esc(a) + '">' + esc(short(a)) + '</b>' + (a === ME ? ' (you)' : '') : '<span class="muted">open</span>') + '</li>'; }).join('') + '</ol></div>'; }
      var gap = (B.id === 'burn' && tallyGap.burn) || (B.id === 'wins' && wk && tallyGap.winsWk);
      var empty = gap ? 'This board\u2019s totals did not load with the fast copy of the game. Reload in a minute; they come with the next published world.' : st.sp ? 'No living ' + esc(crewOne(st.sp)) + ' on this board yet.' : (B.id === 'wagmi' ? '🚀 Nobody has said WAGMI yet. Say it once a chain day on the <a href="play.html#petsPanel">My Pets</a> 🔥 bar and you\u2019re first on the board.' : 'Nobody on this board yet.');
      $('board').innerHTML = tabs + ctl + f5 + (rows.length ? '<div class="tw"><table class="board">' + head + body + foot + '</table></div>' : '<p class="muted small">' + empty + '</p>');
      var bAll = $('boardAll'), tot = c0.total || rows.length; bAll.style.display = tot > st.n ? '' : 'none'; bAll.textContent = 'Show more (' + fmt(tot - st.n) + ' left)';
      dressCanvases($('board'), w);
      wireBoards();
      $('board').querySelectorAll('[data-mode]').forEach(function (x) { x.onclick = function () { st.mode = x.dataset.mode; st.n = STEP; st.hits = null; st.all = null; render(); }; });
      $('board').querySelectorAll('[data-span]').forEach(function (x) { x.onclick = function () { st.span = x.dataset.span; st.n = STEP; st.hits = null; st.all = null; render(); }; });
      if ($('rkFind')) $('rkFind').onclick = function () { if (mineRank < 0 && quick()) { needFull().then(function () { var f = $('rkFind'); if (f) f.click(); }); return; } if (mineRank < 0) { $('rkFind').textContent = '📍 Not on this board yet'; return; } if (mineRank >= st.n) { st.n = mineRank + 1; render(); } var e = $('rk' + mineRank); if (e) { e.scrollIntoView({ block: 'center' }); e.classList.add('flash'); } };
      var tail = md === 'pets' ? (st.sp ? crewOne(st.sp) + ' pet' : 'pet') : 'player';
      var extra = md === 'players' && st.sp ? ' with a living ' + crewOne(st.sp) : '';
      var cnt = c0.total || rows.length; $('status').textContent = fmt(cnt) + ' ' + tail + (cnt === 1 ? '' : 's') + extra + ' on this board.'; /* owner Oct 28 2026: plain words, no burn count */
    }
    $('boardAll').onclick = more;
    /* content-fixes 2026-10-19: Find my pet searches EVERY row of the current board (not only the loaded ones), loads up to the first hit and highlights it.
     * q = { id: N } | { text: 'name' } | { owner: address }. Returns the number of matches. Used by js/ux-polish.js rankingFind(). */
    /* bigfix 2026-10-20: every match is highlighted; matches beyond the first 50 load with 'Show more matches (N left)' */
    function mark() { (st.hits || []).forEach(function (i) { var e = $('rk' + i); if (e) e.classList.add('uxp-hit'); }); var b = $('rkMoreHits'); if (b) b.onclick = function () { st.hits = st.all.slice(0, st.hits.length + 50); render(); mark(); }; }
    window.V2Ranking = { find: function (q) { if (quick()) return needFull().then(function () { return window.V2Ranking.find(q); }); /* lead-1123: Find searches every pet */ if (board().trait) return V2TraitRank.find ? V2TraitRank.find(q) : 0; var c = cur(), hits = [];
      c.rows.forEach(function (r, i) { var p = r.p, own = r.owner || (p && p.owner) || '';
        if (q.id != null ? p && p.id === q.id : q.owner ? own === q.owner : q.text ? (p && String(p.name).toLowerCase().indexOf(String(q.text).toLowerCase()) >= 0) || own.toLowerCase() === String(q.text).toLowerCase() : false) hits.push(i); });
      st.all = hits; st.hits = hits.slice(0, 50); render(); if (!hits.length) return 0; mark(); var e0 = $('rk' + hits[0]); if (e0) { e0.scrollIntoView({ block: 'center' }); e0.classList.add('flash'); } return hits.length; } };
    /* 'Your pets' summary removed from the rankings page (Jake 2026-10-15); your rows stay highlighted in the board */
    /* wagmi-daily (owner, Oct 22 2026): the NGMI panel (#nearDeath) used to list the 10 living pets closest to starving. It now lists wallets that own
     * living pets but have NOT said WAGMI in the current chain day ("didn't make it today"). Display only, from the replay (w.wagmi via streakOf).
     * Order: biggest live streak at risk first, then best streak ever, then most pets, then address. Starve warnings stay on Play and pet pages. */
    function paintNgmi() { if (!$('nearDeath')) return; var tipB = w.tip, npets = {}; if (quick()) Object.keys(Q.own).forEach(function (o) { if (o) npets[o] = Q.own[o]; }); else w.pets.forEach(function (p) { if (!p.dead && !p.released && !p.community && p.owner) npets[p.owner] = (npets[p.owner] || 0) + 1; });
      var miss = Object.keys(npets).map(function (o) { return { o: o, n: npets[o], s: V.streakOf(w, o, tipB) }; }).filter(function (x) { return !x.s.today; })
        .sort(function (a, b) { return b.s.current - a.s.current || b.s.best - a.s.best || b.n - a.n || (a.o < b.o ? -1 : 1); });
      var NG = { n: STEP }, ngRow = function (x, i) { var s = x.s, risk = s.current ? '🔥 ' + s.current + '-day streak ends if no WAGMI today' : s.days ? '💀 NGMI · best ' + s.best + '-day streak' : '💤 never said WAGMI';
        return '<tr' + (x.o === ME ? ' class="me"' : '') + '><td class="rk">' + (i + 1) + '</td><td><b title="' + esc(x.o) + '">' + esc(shortAddr(x.o)) + '</b>' + (x.o === ME ? ' <span class="chip">you</span>' : '') + '<div class="small muted">' + fmt(x.n) + ' living pet' + (x.n === 1 ? '' : 's') + '</div></td><td>' + risk + '</td></tr>'; };
      var gdV = window.V2Rules, gdN = gdV && gdV.day ? gdV.day(tipB) : Math.floor(tipB / 144), gdEnd = gdV && gdV.dayStart ? gdV.dayStart(gdN + 1) : (gdN + 1) * 144; /* the rules' game day (pause skipped), Nov 29 2026 */
      var ngPaint = function () { var more = miss.length - NG.n;
        $('nearDeath').innerHTML = '<h2 class="sec" data-ico="skull">NGMI</h2><p class="small muted">Wallets with living pets that have not said WAGMI yet this chain day (chain day ' + fmt(gdN) + ', ends in ~' + Math.max(1, Math.round((gdEnd - tipB) * 10 / 60)) + ' h). Say WAGMI on <a href="play.html#petsPanel">My Pets</a> to get off this list. Biggest streak at risk first.</p>' +
          (miss.length ? '<div class="tw"><table class="board">' + miss.slice(0, NG.n).map(ngRow).join('') + '</table></div>' + (more > 0 ? '<p><button type="button" class="btn ghost" id="ngMore">Show more (' + fmt(more) + ' left)</button></p>' : '') : '<p class="muted small">🚀 Every wallet with living pets has said WAGMI today. WAGMI!</p>');
        var nb = $('ngMore'); if (nb) nb.onclick = function () { NG.n += STEP; ngPaint(); }; };
      ngPaint(); }
    paintNgmi();
    /* rankings-species-1107: same refresh as Play (js/v2.js poll). onFresh repaints when the background chain read replaces the saved copy;
     * the 60s poll follows new blocks after that. A hidden tab does not read. */
    var refreshing = false, lastRows = (M.state().rows || []).length;
    /* rank-speed-1123: the view-world poll calls back every 60 s even when nothing changed (same world copy, same tip); redoing every board
     * over ~160,000 pets then froze the page for seconds (Jake tapped Home mid-refresh). Same copy = nothing to redo. */
    function refreshWorld(force) { var nw = M.world();
      if (Q && nw && !nw._ranked && Q.pets[0] && nw.byId && !nw.byId[Q.pets[0].id] && V2Split.remergeLead) { V2Split.remergeLead(); return; } /* lead-1123: a rebuilt view world gets the lead pets back (and comes here again) */
      if (!force && nw && nw === w && (nw.tip || 0) === (w.tip || 0) && (M.state().rows || []).length === lastRows) return; if (refreshing) return; refreshing = true; lastRows = (M.state().rows || []).length; try { capture(); tally(); icoMemo = {}; paintNgmi(); render(); } catch (e) { try { console.warn('[v2] ranking refresh', e); } catch (x) { } } refreshing = false; }
    if (M.onFresh) M.onFresh(refreshWorld);
    var lastPoll = Date.now();
    function poll() { if (!M.refresh || document.hidden) return; lastPoll = Date.now(); M.refresh(refreshWorld); }
    setInterval(function () { if (document.hidden) return; poll(); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastPoll > 60000) poll(); });
    render();
  }
  /* cemetery-paging 2026-10-20 (owner approved, list-cap audit finding 5): ~15,000 pets reach their death block within a week.
   * Graves render a page at a time (Show more, same as Ranking: 100 a page, 25 on phones) and a Find box searches EVERY grave
   * (#ID, name, species, owner address). Canvases paint lazily. The status count still uses the full dead list. Display only. */
  function cemetery() {
    if (window.V2CemAnim) try { V2CemAnim.watch(M.world(), ME, (M.state && M.state().tip) || 0); } catch (e) { if (window.console) console.warn('cem anim', e); } /* cemetery-animations: confirmed raise / Resurrection / meal results play once */
    if (window.V2CemeteryScene && V2CemeteryScene.page) return V2CemeteryScene.page({ w: M.world(), M: M, R: R, V: V, ME: ME, fmt: fmt, shortAddr: shortAddr }); /* cemetery-v2: perspective graveyard + all-graves list (js/v2-cemetery-scene.js) */
    var w = M.world(), dead = w.pets.filter(function (p) { return p.dead && !p.released; }).sort(function (a, b) { return b.deathBlock - a.deathBlock || b.id - a.id; });
    var STEP = window.matchMedia && matchMedia('(max-width: 640px)').matches ? 25 : 100, st = { n: STEP, q: '', mine: false, list: dead };
    $('status').textContent = fmt(dead.length) + ' pet' + (dead.length === 1 ? '' : 's') + ' in the Pet Cemetery, from ' + fmt(burnsN(M.world())) + ' XCPETS burns. A pet dies after 7 full chain days (144 blocks each) with no feed.';
    var tombs = $('tombs');
    if (window.V2CemeteryScene) V2CemeteryScene.mount(w, dead); /* cemetery-scene branch: pixel scene over the list (newest 12 graves) */
    if (!dead.length) { tombs.innerHTML = '<p class="muted">No pets have died yet. Pets starve after 7 full days with no meal: feed yours on <a href="play.html">Play</a>.</p>'; return; }
    var tomb = function (p) { var gc = R.graveCount(w, p);
      return '<div class="tomb gtomb" id="tomb-' + p.id + '"><canvas class="gstone" width="52" height="62" data-id="' + p.id + '" role="img" aria-label="gravestone of #' + p.id + '"></canvas><h4><a href="pet.html?id=' + p.id + '">' + esc(p.name) + '</a> <span class="muted">#' + p.id + '</span></h4>' +
        (R.eraChip ? R.eraChip(w, p) : '') + '<div class="small">' + esc(spLabel(p)) + ' · <span class="pill tier tier-' + (p.resurrected ? 'god' : TID[p.tier]) + '">' + (p.resurrected ? 'God' : TL[p.tier]) + '</span> · reached ' + esc((V.stageLabelOf ? V.stageLabelOf(p) : p.stageName)) + '</div><div class="small muted tombowner" title="' + esc(p.owner) + '" style="overflow-wrap:anywhere">owner ' + esc(shortAddr(p.owner)) + (ME && p.owner === ME ? ' (you)' : '') + '</div><div class="died">🪦 died at block ' + fmt(p.deathBlock) + '</div>' + (gc ? '<div class="small buried">' + R.graveLine(w, p) + '</div>' : '') + '</div>'; };
    var bar = document.createElement('div'); bar.className = 'uxp-find cemfind';
    bar.innerHTML = '<label class="small" for="cemFind">Find a grave</label><input id="cemFind" type="search" placeholder="Pet #, name, species or owner" autocomplete="off"><button type="button" class="btn" id="cemGo">Find</button>' + (ME ? '<button type="button" class="btn ghost" id="cemMine" aria-pressed="false">My graves</button>' : '') + '<span class="small muted" id="cemMsg" aria-live="polite"></span>';
    tombs.parentNode.insertBefore(bar, tombs);
    /* habits-ux (Oct 27 2026): graves of pets that were never fed fold into one collapsed group with its count (display only).
     * Fed pets that died stay listed one by one. A search (Find a grave) still looks through every grave. */
    var nfg = document.createElement('details'); nfg.className = 'hiddenbox nfgroup'; nfg.id = 'nfGroup'; nfg.style.display = 'none'; tombs.parentNode.insertBefore(nfg, tombs); st.nfOpen = false;
    nfg.addEventListener('toggle', function () { if (st.nfOpen === nfg.open) return; st.nfOpen = nfg.open; apply(); });
    function fold(list) { if (!window.V2Habits || st.q.trim()) { nfg.style.display = 'none'; return list; } var sp = V2Habits.splitNeverFed(list), n = sp.nf.length; nfg.style.display = n ? '' : 'none';
      if (n) { nfg.innerHTML = '<summary>🪦 Never fed <span class="chip">' + fmt(n) + '</span> <span class="muted">grave' + (n === 1 ? '' : 's') + ' of pets that died without a single meal' + (st.nfOpen ? ' · listed after the others, tap to fold' : ' · tap to show') + '</span></summary>'; nfg.open = st.nfOpen; }
      return st.nfOpen ? sp.shown.concat(sp.nf) : sp.shown; }
    var more = document.createElement('button'); more.type = 'button'; more.className = 'q'; more.id = 'tombsMore'; more.style.display = 'none'; tombs.parentNode.insertBefore(more, tombs.nextSibling);
    function paint(from, to) { var frag = st.list.slice(from, to).map(tomb).join(''); tombs.insertAdjacentHTML('beforeend', frag);
      var sl = st.list.slice(from, to); withStone(function () { sl.forEach(function (p) { var c = tombs.querySelector('canvas[data-id="' + p.id + '"]'); if (c && c.isConnected) V2Gravestone.draw(c, { art: p.art, stage: p.stage, tier: Math.max(0, Math.min(3, p.tier | 0)), state: p.graveState || (p.resurrected ? 'halo' : null), crumbles: p.zCrumbles || 0, mythic: !!p.mgDead }); }); });
      more.style.display = st.list.length > to ? '' : 'none'; if (st.list.length > to) more.textContent = 'Show more (' + fmt(st.list.length - to) + ' left)'; }
    function apply() { var q = st.q.trim().toLowerCase().replace(/^#/, ''), num = /^\d+$/.test(q);
      st.list = dead.filter(function (p) { if (st.mine && p.owner !== ME) return false; if (!q) return true;
        return num ? String(p.id) === q || String(p.id).indexOf(q) === 0 : String(p.name).toLowerCase().indexOf(q) >= 0 || String(spLabel(p)).toLowerCase().indexOf(q) >= 0 || String(p.owner).toLowerCase() === q || (q.length >= 6 && String(p.owner).toLowerCase().indexOf(q) >= 0); });
      if (num) st.list.sort(function (a, b) { return (String(b.id) === q) - (String(a.id) === q); });
      var found = st.list.length; st.list = fold(st.list); st.n = STEP; tombs.innerHTML = ''; paint(0, st.n);
      $('cemMsg').textContent = (q || st.mine) ? (found ? fmt(found) + ' grave' + (found === 1 ? '' : 's') + ' found' : 'No grave found' + (q ? ' for "' + st.q.trim() + '"' : '') + '.') : '';
      if (!found) tombs.innerHTML = '<p class="muted small">No grave matches. Try a pet number, a name, a species or a full owner address.</p>'; }
    more.onclick = function () { var a = st.n; st.n += STEP; paint(a, st.n); };
    var inp = $('cemFind'), tmr; inp.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { st.q = inp.value; apply(); }, 200); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') { clearTimeout(tmr); st.q = inp.value; apply(); } };
    $('cemGo').onclick = function () { clearTimeout(tmr); st.q = inp.value; apply(); };
    if ($('cemMine')) $('cemMine').onclick = function () { st.mine = !st.mine; this.setAttribute('aria-pressed', st.mine); this.classList.toggle('on', st.mine); this.textContent = st.mine ? 'All graves' : 'My graves'; apply(); };
    var deep = (location.hash.match(/^#tomb-(\d+)$/) || [])[1] || new URLSearchParams(location.search).get('id');
    if (deep && w.byId[deep] && w.byId[deep].dead) { inp.value = '#' + deep; st.q = deep; apply(); var e = $('tomb-' + deep); if (e) { e.scrollIntoView({ block: 'center' }); e.classList.add('flash'); } }
    else { st.list = fold(dead); paint(0, st.n); }
  }
  function pet() {
    $('page').style.display = 'block';
    var id = pagePetId(), w = M.world();
    if (!(id >= 1)) { var mineP = V2Own.ownerPets(w, ME).filter(function (p) { return p.owner === ME && !p.released; }); id = mineP.length ? mineP[0].id : 1; history.replaceState(null, '', 'pet.html?id=' + id); }
    var p = w.byId[id];
    if (!p) {
      /* smooth (Nov 26 2026): ask the server once per id. A pet it does not have (or #1765, which ensurePet leaves out) resolved null and pet() asked
       * again at once, forever, in promise callbacks: the tab froze for good (pet.html?id=1765 never answered). */
      pet.tried = pet.tried || {};
      if (window.V2Split && V2Split.ensurePet && !pet.loading && !pet.tried[id]) { pet.loading = 1; pet.tried[id] = 1; $('title').textContent = 'Loading pet #' + id + '…'; V2Split.ensurePet(id).then(function () { pet.loading = 0; pet(); }, function () { pet.loading = 0; pet(); }); return; }
      $('title').textContent = 'Pet #' + id + ' does not exist (yet).'; return; }
    if (p.parents && window.V2Split && V2Split.ensurePet && !pet.fams) {
      var miss = p.parents.filter(function (pid) { return !w.byId[pid]; });
      if (miss.length) pet.fams = Promise.all(miss.map(function (pid) { return V2Split.ensurePet(pid); })).then(function () { pet(); });
    }
    function draw(msg) {
      w = M.world(); p = w.byId[id];
      $('title').textContent = ($('pcNum') ? '' : '#' + p.id + ' ') + p.name; document.title = 'XCPETS #' + p.id + ' ' + p.name; /* card-banner (Dec 3 2026): the card's banner shows the number on its right (#pcNum), so the name stands alone (it read '#63120 Yuzepop  #63120') */
      var deadShow = !!(p.dead && p.id !== 1765); /* Sabo #1765 is never drawn dead */
      R.animate($('cv'), R.petFrames(p, w)); $('cv').style.filter = deadShow ? 'grayscale(1) brightness(.75)' : ''; if (R.giantStrip) try { R.giantStrip($('cv').parentNode, p, w); } catch (eXg) {} /* giant-look-1128 */
      var T = 0; $('stats').innerHTML = PetCore.STAT_KEYS.map(function (k) { var v = p.stats[k]; T += v; var sk = (p.shards && p.shards[k]) || 0; return '<div class="stat"><span class="sk">' + k.toUpperCase() + '</span><span class="sbar"><i style="width:' + Math.min(100, 100 * v / 31).toFixed(0) + '%"></i></span><b>' + v + '</b>' + (sk ? '<small class="shd" title="' + sk + ' of these are shard points from quests">💠+' + sk + '</small>' : '') + '</div>'; }).join('') + '<div class="stat tot"' + ptA(p) + '><span class="sk">TOTAL</span><b>' + T + '</b>' + (shardTot(p) ? '<small class="shd">💠 ' + shardTot(p) + ' shard pts</small>' : '') + '</div>';
      $('chips').innerHTML = [(p && p.resurrected ? 'God' : TL[p.tier]), spLabel(p), (V.stageLabelOf ? V.stageLabelOf(p) : p.stageName)].concat(['🎒 ' + V.wornOf(w, p.id).length + '/' + p.capacity + ' slots', 'W' + (p.wins || 0) + '/L' + (p.losses || 0)]).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + (p.blackEye ? '<span class="chip">🤕 black eye</span>' : '') + (p.burnedTo ? '<span class="chip" title="Its token went to a burn address in block ' + p.burnedTo.block + '. Nobody can use it.">🔥 sent to a burn address (out of play)</span>' : '') + (R.genChip ? R.genChip(w, p) : '') + (R.eraChip ? R.eraChip(w, p) : '') + (R.bredFrom ? R.bredFrom(w, p, false) : '') + (window.PetScore ? PetScore.badge(w, p) : '') + (window.PetScore && PetScore.rarityChip ? (function (c) { /* trait-rank-1101: the chip opens this pet's place on the 💎 Trait rarity board */ return c ? '<a class="prarlink" href="ranking.html?board=trait&pet=' + p.id + '" title="See where #' + p.id + ' ranks on the Trait rarity board">' + c + '</a>' : ''; })(PetScore.rarityChip(w, p)) : '');
      /* glitch-display-1102 (display only): origin chip for non-bred pets (jackpot, grants, Electric Eggs) and a mutation chip near the sprite */ if (R.originOf) { var og0 = R.originOf(w, p); if (og0.kind !== 'bred' && og0.kind !== 'hybrid') $('chips').insertAdjacentHTML('beforeend', '<span class="chip origin" title="' + esc(og0.title) + '">' + esc(og0.chip) + '</span>'); } if (R.traitChips) $('chips').insertAdjacentHTML('afterbegin', R.traitChips(w, p)); else if (R.mutationChip) $('chips').insertAdjacentHTML('afterbegin', R.mutationChip(p)); /* trait-badges-1126: every born special trait up top (Legendary Mix, twin, throwback, mutation...) */
      /* God-born (display only, owner Oct 31 2026 7:07 AM CT): halo badge for a baby of two Gods */ if (R.godBornChip) $('chips').insertAdjacentHTML('afterbegin', R.godBornChip(w, p)); /* MYTHIC GOD LOOP chips (display only) */ if (window.V2MythicGod) $('chips').insertAdjacentHTML('afterbegin', V2MythicGod.chips(p, w));
      /* nezu-card-fix (2026-10-30): a risen zombie gets its zombie chips (risen x times, hunger), as on My Pets; display only */ if (p.zombie && !p.zombie.end && window.V2Zombies) { var zH = V2Zombies.hunger(p, w); $('chips').insertAdjacentHTML('afterbegin', '<span class="chip zb-risen" title="Raised at the seance altar at block ' + fmt(p.zombie.raisedAt) + (zH ? ': ' + zH.times + ' times its death stats' : '') + '">🧟 Zombie' + (zH ? ' · ' + (zH.milestone ? esc(zH.milestone) + ' ' : '') + Number(zH.times).toFixed(2) + ' times' : '') + '</span>' + V2Zombies.hungerChip(p, w)); }
      /* who gave what (I084, Dec 7 2026, display only): a hybrid's parts by parent under the chips; a tap outlines the part on the drawing (js/v2-hyb-parts.js) */
      if (window.V2HybParts) { var hpEl = $('hybParts'); if (p.art && p.art.hybrid) { if (!hpEl) { hpEl = document.createElement('div'); hpEl.id = 'hybParts'; hpEl.className = 'pc-hyb'; $('chips').parentNode.insertBefore(hpEl, $('chips').nextSibling); } try { V2HybParts.mount(hpEl, p, w, $('cv')); } catch (eHp) { hpEl.hidden = true; } } else if (hpEl) hpEl.remove(); }
      /* grok-audit (Dec 3 2026): the 'On Rug Me' marker / 'Post on Rug Me' link was removed: Rug Me is retired since block 974,163 (RETIRED_ACTIONS ad/rug). */
      if (window.V2Rivals) { var rvEl = $('rivals'); if (!rvEl) { rvEl = document.createElement('div'); rvEl.id = 'rivals'; $('chips').parentNode.insertBefore(rvEl, $('chips').nextSibling); } rvEl.innerHTML = V2Rivals.strip(w, p.id, function (fid) { return 'fight.html#replay-' + fid; }); } /* rivals strip (battle-arena DRAFT, off-chain) */
      $('facts').innerHTML = (deadShow ? '<p class="deathnote" id="deathNote"><canvas class="gstone big" id="graveStone" width="60" height="74" role="img" aria-label="the gravestone of #' + p.id + '"></canvas>🪦 Died of neglect at block ' + fmt(p.deathBlock) + ' and rests in the <a href="cemetery.html">Pet Cemetery</a>. ' + (R.graveCount(w, p) ? 'Its ' + R.graveCount(w, p) + ' gear piece' + (R.graveCount(w, p) === 1 ? '' : 's') + ' stay' + (R.graveCount(w, p) === 1 ? 's' : '') + ' on its grave (the owner chose this on chain).' : 'Its gear went back to the owner\'s stash.') + '</p>' : '') +
        'Owner <code class="addr" tabindex="0" role="button" title="' + esc(p.owner) + '" data-full="' + esc(p.owner) + '" data-short="' + esc(String(p.owner).length > 16 ? String(p.owner).slice(0, 6) + '…' + String(p.owner).slice(-4) : p.owner) + '" onclick="this.textContent=this.textContent===this.dataset.full?this.dataset.short:this.dataset.full;this.classList.toggle(\'open\')">' + esc(String(p.owner).length > 16 ? String(p.owner).slice(0, 6) + '…' + String(p.owner).slice(-4) : p.owner) + '</code>' + (p.owner === ME ? ' (you)' + (p.dead || pileState(p) || viewOnlyHere() ? '' : ' <a class="btn" href="play.html#discard-' + p.id + '" title="' + esc(window.V2PetDiscard && V2PetDiscard.dw ? V2PetDiscard.dw(true) : 'Moves it to your Discard pile') + '">🗑️ Discard</a>') : '') + (p.burnedTo ? ' <b>🔥 sent to a burn address in block ' + fmt(p.burnedTo.block) + ' (out of play)</b>' : '') + ' · ' + esc(R.originOf ? R.originOf(w, p).line : 'hatched in block ' + fmt(p.hatchBlock)) + ' (tx ' + esc(String(p.hatchTx).slice(0, 12)) + '…) · care ' + fmt(p.care) + (R.careTarget(w, p, w.tip).done ? ' · Mythic for good' /* MYTHIC NEVER EATS (Nov 29 2026) */ : ' / ' + fmt(R.careTarget(w, p, w.tip).mythic) + (R.careTarget(w, p, w.tip).discount ? ' (Mythic shortcut)' : '')) + (p.parents && !p.jackpot ? ' · child of #' + p.parents.join(' × #') : '') +
        (p.owner === ME && !p.dead ? fedNote(w, p) + petActs(w, p) : '');
      if (deadShow && $('graveStone')) withStone(function () { var gs = $('graveStone'), A = w.cem && w.cem.altars && w.cem.altars[p.id]; if (gs) V2Gravestone.draw(gs, { art: p.art, stage: p.stage, tier: Math.max(0, Math.min(3, p.tier | 0)), state: p.graveState || (p.resurrected ? 'halo' : null), crumbles: p.zCrumbles || 0, open: !!(A && A.status === 'open'), mythic: !!p.mgDead }); });
      var g = $('gear');
      if (deadShow) g.innerHTML = R.graveCount(w, p) ? '<p class="small">' + R.graveLine(w, p) + ': ' + V.wornOf(w, p.id).map(function (x) { return esc(V.slotLabel(x.slot) + ': ' + x.label); }).join(' · ') + '. Left on the grave: they can\'t be worn or moved.</p>' : '<p class="small">A pet in the Pet Cemetery can\'t wear gear. Its gear went back to the owner\'s stash.</p>';
      else /* pet-card-page: gear is read-only on the pet page for everyone (equip / change it in the Rare Room on play.html) */ g.innerHTML = '<div class="chips">' + V.V2_SLOTS.map(function (sl) { var x = V.wornOf(w, p.id).filter(function (q) { return q.slot === sl; })[0]; return '<span class="chip">' + V.slotLabel(sl) + ': ' + (x ? esc(x.label) : p.openSlots.indexOf(sl) < 0 ? 'locked' : 'empty') + '</span>'; }).join('') + '</div><p class="small muted">' + (ME && p.owner === ME && window.V2Dress ? 'Change its gear with 👕 Dress on the card above (free), or spin for new gear in the <a href="rare-room.html#rare-room-' + p.id + '">Rare Room</a>.' : !ME || p.owner === ME ? 'Change this pet\'s gear in the <a href="rare-room.html#rare-room-' + p.id + '">Rare Room</a>.' : 'Only the owner can change this pet\'s gear.') + '</p>';
      if (window.V2Places && V2Places.stampRare) V2Places.stampRare(p.id, !ME || p.owner === ME);
      /* ANY-SLOT ROLLS (branch any-slot-rolls): the pet's BAG = pieces rolled for a slot this pet hasn't unlocked yet. Bound to this pet (lost with it);
       * each shows a lock + what opens the slot; once the slot opens the piece is worn (if the slot is empty) or goes to the stash. Shown to every viewer. */
      (function () { var bag = V.bagOf ? V.bagOf(w, p.id) : [], el = $('petBag'); if (!bag.length) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'petBag'; g.parentNode.insertBefore(el, g.nextSibling); }
        el.innerHTML = '<h3 class="pb-h">🎒 Bag · ' + bag.length + ' locked piece' + (bag.length === 1 ? '' : 's') + '</h3><p class="small muted">' + (p.dead || p.released ? 'This pet is gone, so its bag is lost with it.' : 'Rolled for a slot this pet hasn\'t unlocked yet. Only this pet can use them: each one is worn (or goes to the stash) as soon as its slot opens.') + '</p>' +
          '<div class="pb-grid">' + bag.map(function (x) { var u = V.slotUnlock(p, x.slot), t = x.legendary ? 3 : x.tier || 0;
            return '<div class="pb-it t' + t + '" title="' + esc(x.label + ' · ' + V.slotLabel(x.slot) + ' · ' + u.text) + '"><span class="pb-ic gi" data-icon="' + esc(x.item) + '"></span><span class="pb-lk" aria-label="locked">🔒</span>' +
              '<span class="pb-tx"><b>' + esc(x.label) + (x.legendary ? ' ★' : '') + '</b><small>' + esc(V.slotLabel(x.slot)) + ' · ' + esc((V.TIER_LABELS || [])[t] || '') + '</small><small class="pb-req">' + esc(u.text) + '</small></span></div>'; }).join('') + '</div>';
        el.querySelectorAll('.gi[data-icon]').forEach(function (s2) { if (!s2.firstChild && R.iconCanvas) s2.appendChild(R.iconCanvas(s2.getAttribute('data-icon'), '')); }); })();

      if ($('starveWarn')) { $('starveWarn').innerHTML = R.starveHtml(w, p, ME, { feedHref: 'play.html#pet-' + p.id, feedActHref: 'play.html#act-feed-' + p.id + '-pet' }); R.bindStarve($('starveWarn'), w, p, ME, {});
        if (fedSent(w, p) === 'pending') $('starveWarn').querySelectorAll('a[data-sfeed]').forEach(function (x) { x.removeAttribute('href'); x.classList.add('disabled'); x.setAttribute('aria-disabled', 'true'); x.textContent = '⏳ Feed sent'; }); }
      /* history (2026-10-16 fix): chain rows carry hex tags + raw quantity; decode them, match every log entry that names this pet
       * (petId / ids / '#ID' in the message incl. pack ranges and fights), add the hatch row and pre-v2 burns, in chain order. */
      histDraw();
    }
    /* pet-history-fast (Dec 7 2026, My Pets leftovers): a fast page's world has no burn log (the published view stores none, and this page does
     * not load js/v2-view-log.js), so History showed only the hatch row. On a fast world the table now reads the replay's own lines of the last
     * 432 blocks, published with the world (V2Split.recentLog, view/p/99903.json, the same file the Play page reads), asked once when the page
     * opens, and says how far back it reaches, with a link to the whole history (?split=0, the full replay: slower). Display only. */
    function histDraw() {
      w = M.world(); p = w.byId[id]; if (!p || !$('hist')) return;
      var PB = /** @type {any} */ (pet), fast = !!(w._view && !(w.log && w.log.length)), RP = fast ? PB.recent : null, LOG = w.log && w.log.length ? w.log : RP ? RP.log : [];
      if (fast && !PB.recentAsked && window.V2Split && V2Split.recentLog) { PB.recentAsked = 1; V2Split.recentLog().then(function (pk) { if (pk && pk.log) { PB.recent = pk; try { histDraw(); } catch (e) { } } }, function () { }); }
      var RW = M.state().rows || [], byTx = {}; RW.forEach(function (r) { byTx[r.tx_hash] = r; });
      var rx = new RegExp('#' + id + '(?![0-9])'), tagRx = new RegExp(':' + id + '(:|$)');
      function names(e) { if (e.petId === id || (e.ids && e.ids.indexOf(id) >= 0) || rx.test(e.msg || '')) return true;
        var m = /#(\d+)-#(\d+)/.exec(e.msg || ''); if (m && id >= +m[1] && id <= +m[2]) return true; return tagRx.test(tagText((byTx[e.tx] || {}).tag)); }
      var hist = LOG.filter(names).map(function (e) { return { block: e.block, tx: e.tx, res: e.kind + ': ' + (window.XcpSlots ? XcpSlots.text(e.msg) : e.msg) }; }), seen = {}; hist.forEach(function (h) { if (h.tx) seen[h.tx] = 1; });
      var cut = V.CUTOFF_BLOCK || 971500;
      RW.forEach(function (r) { if (seen[r.tx_hash] || r.block_index > cut) return; var t = tagText(r.tag);
        if (r.tx_hash === p.hatchTx) hist.push({ block: r.block_index, tx: r.tx_hash, res: 'hatch: hatched #' + id + ' (before v2)' });
        else if (tagRx.test(t)) hist.push({ block: r.block_index, tx: r.tx_hash, res: 'before v2: ' + t }); seen[r.tx_hash] = 1; });
      if (p.hatchBlock != null && !hist.some(function (h) { return /^hatch/.test(h.res) || (p.hatchTx && h.tx === p.hatchTx); })) hist.push({ block: p.hatchBlock, tx: p.hatchTx, res: p.jackpot ? 'born: quest jackpot egg from #' + p.jackpot.from + ' and a wild Legendary ' + (V.speciesLabel ? V.speciesLabel(p.jackpot.wild) : p.jackpot.wild) : p.parents ? 'born: egg from #' + p.parents.join(' and #') : R.originOf && /^(supreme|contest|burnLord|wizGrant)$/.test(R.originOf(w, p).kind) ? 'born: ' + R.originOf(w, p).line : 'hatch: hatched #' + id });
      hist.sort(function (x, y) { return x.block - y.block; });
      $('hist').innerHTML = '<tr><td>block</td><td>from</td><td>XCPETS</td><td>tag</td><td>result</td></tr>' + hist.map(function (e) { var r = byTx[e.tx] || {};
        return '<tr><td>' + e.block + '</td><td>' + esc(String(r.source || '').slice(0, 12)) + '</td><td>' + (e.tx && byTx[e.tx] ? fmt(burnAmt(r)) : '') + '</td><td>' + (tagText(r.tag) ? '<details class="ip-raw"><summary>tag</summary><code>' + esc(tagText(r.tag)) + '</code></details>' : '') + '</td><td>' + esc(plainRes(e.res, tagText(r.tag))) + '</td></tr>'; }).join('') +
        (fast ? '<tr><td colspan="5" class="small muted" id="histFast">⚡ Quick load: ' + (RP ? 'burns from block ' + fmt(RP.from || ((RP.tip | 0) - 431)) + ' on (about the last 3 days) are shown.' : 'reading the latest burns…') + ' <a href="pet.html?id=' + id + '&amp;split=0">Load the whole history</a> (slower: reads the whole game).</td></tr>' : '');
    }
    draw();
    // On-chain art (inscriptions): hosted by default, upgrade action + lineage
    (function () { var gs0 = $('gear').closest('section') || $('gear').parentNode, bt = $('bornTraits') || document.createElement('section'); bt.className = 'panel'; bt.id = 'bornTraits';
      bt.innerHTML = '<h2 class="sec" data-ico="egg">Born traits</h2><table class="small borntraits">' + V.bornTraits(p, p.stage).concat(R.bornExtraRows ? R.bornExtraRows(p) : []).map(function (r) { return '<tr><td class="muted">' + esc(r[0]) + '</td><td>' + (r[0] === 'Background colour' ? '<span style="display:inline-block;width:10px;height:10px;border:1px solid #000;background:' + esc(r[1]) + '"></span> ' : '') + esc(r[1]) + '</td></tr>'; }).join('') + '</table>';
      if (!bt.parentNode) gs0.parentNode.insertBefore(bt, gs0.nextSibling); })();
    /* family tree on the PUBLIC pet page for every visitor (2026-10-15, Jake): chart (V2Render turns ul.tree into the family chart) + parents / bred-with / breedings */
    function fam() { var fs = $('famTree') || document.createElement('section'); fs.className = 'panel'; fs.id = 'famTree';
      fs.innerHTML = '<h2 class="sec" data-ico="egg">Family tree</h2><ul class="tree"><li>#' + p.id + ' ' + esc(p.name) + '</li></ul>' + R.familyHtml(M.world(), M.world().byId[p.id], M.state().tip);
      if (!fs.parentNode) $('bornTraits').parentNode.insertBefore(fs, $('bornTraits').nextSibling); }
    fam();
    /* breeds-redraw-1103 (display only): a first visit shows the saved / feed world, and the fresh world from the background re-read used to land
     * without a repaint here (the 'New chain activity' bar only), so the Family tree (Breedings line), facts and history kept the old counts until
     * Refresh. Now the card + family tree redraw once when M.world() hands out a new finished world (same world object = nothing redrawn), never
     * while the visitor is typing or in a dialog, and only via peek() (never a main-thread replay). Replay, rules and data are unchanged. */
    (function () { var shown = M.world(), rev = shown && shown._rev | 0;
      function typing() { try { var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT|XC-SELECT)$/.test(a.tagName) && a.type !== 'button' && a.type !== 'checkbox') return true; return !!document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])'); } catch (e) { return false; } }
      /* live-in-place (Dec 14 2026, a player's pet page said 'Juvenile' in the card's banner but 'Hatchling' in the chips): a live block's changed
       * pets go into the SAME world object (js/v2-split.js diffInPlace bumps w._rev), so 'same world = nothing new' left the chips, stats and
       * rarity at the page's first block while the card banner (js/v2-pet-card.js, keyed on the pet's stage) moved on. _rev counts too. */
      function redraw() { if (document.hidden || typing()) return; var nw = M.peek ? M.peek() : null; if (!nw || (nw === shown && (nw._rev | 0) === rev) || nw.pending || !nw.byId || !nw.byId[id]) return;
        shown = nw; rev = nw._rev | 0; try { draw(); fam(); document.body.setAttribute('data-pet-redrawn', String(nw.tip || '')); } catch (e) { try { console.warn('[v2] pet redraw', e); } catch (x) {} } }
      /* redraw-once (Dec 3 2026, pet card audit): pet() runs again when missing parents arrive (fast worlds), and each run added one more listener +
       * 2.5 s timer, so every new world drew the card and family tree twice or more. One listener and one timer per page call the latest redraw. */
      pet.redraw = redraw; if (!pet.loop) { pet.loop = 1; window.addEventListener('xcpets-world-fresh', function () { setTimeout(function () { if (pet.redraw) pet.redraw(); }, 0); }); setInterval(function () { if (pet.redraw) pet.redraw(); }, 2500); }
      /* card-tidy: the Dress drawer (js/v2-dress.js) changes gear in place on this page's world, so it asks for a repaint (same draw, no replay) */
      window.__xcPetRedraw = function () { try { var nw = M.peek ? M.peek() : null; if (nw && nw.byId && nw.byId[id]) { shown = nw; rev = nw._rev | 0; } draw(); fam(); } catch (e) { try { console.warn('[v2] pet redraw', e); } catch (x) {} } }; })();
    if (window.V2InscribeEnv && window.V2InscribeUI) { var gs1 = $('gear').closest('section') || $('gear').parentNode, h1 = document.createElement('section'); h1.className = 'panel'; h1.id = 'inscPanel'; gs1.parentNode.insertBefore(h1, gs1.nextSibling); V2InscribeUI.petSection(h1, p, w, p.owner === ME); return; } // TEST LINK only (?inscribe=test)
  }
  /* Hybrids browser (hybrids.html, homepage-cast 2026-10-19): every hybrid mix that exists on chain (V.castHybrids, the same list the
   * home cast used to print inline), one fixed card per mix in a wrapping grid, each body it can hatch with shown at the picked stage. */
  function hybrids() {
    var w0 = M.world();
    if (w0 && w0._view && !w0._ranked && !hybrids.gaveUp && window.V2Split && V2Split.loadBoard) {
      var hs = $('hybStatus'); if (hs) hs.textContent = 'Reading every living pet…';
      V2Split.loadBoard(function (i) { if (hs) hs.textContent = 'Reading every living pet… ' + i + ' files'; }).then(function (w) { if (!w || !w._ranked) hybrids.gaveUp = 1; hybrids(); }, function () { hybrids.gaveUp = 1; hybrids(); });
      return;
    }
    /* Order + mine (Nov 28 2026, Jake: "the hybrid page shows Bitcoin Wizard mixes for no reason really"). The page used to end with a hard-coded
     * "Bitcoin Wizard mixes" block: an Oct 2026 launch preview of all 13 possible Wizard mixes, mostly "not bred yet", shown forever once Wizard
     * breeding opened. No other species had one, and the Wizard mixes that were really bred are already in the main list, so it is gone.
     * The main list was in first-ever-hatch order (oldest first); it now opens on the most bred mixes, with Newest and, for a wallet that owns
     * hybrids, "Yours" (your living pets of each mix). Display only. */
    var w = M.world(), all = V.castHybrids(w), n = {}, mine = {}, newest = {}, G = window.GenPetCore || PetCore, stage = 5, grid = $('hybGrid'), tabs = $('hybStages'), sortBar = $('hybSort');
    (w.pets || []).forEach(function (p) { if (!V.isHybrid(p.species) || p.released) return; if (!(newest[p.species] > p.id)) newest[p.species] = p.id;
      n[p.species] = (n[p.species] || 0) + 1; });
    /* gallery of looks (I084, Dec 7 2026): "yours" comes from the wallet's own pets (V2Own.ownerPets), and each body look you own is marked */
    var mineBody = {}; (window.V2Own && ME ? V2Own.ownerPets(w, ME) : []).forEach(function (p) { if (!V2Own.isLiving(p, ME) || !V.isHybrid(p.species)) return; mine[p.species] = (mine[p.species] || 0) + 1;
      var hh = (p.art && p.art.hybrid) || p.hybrid, sh = hh && typeof hh === 'object' && hh.shape; /* a light world's pet carries the plan on p.hybrid */ if (sh) mineBody[p.species + '|' + sh] = (mineBody[p.species + '|' + sh] || 0) + 1; });
    /* hybrids.html#mix=KEY&body=SHAPE (the pet sheet's "Every look of this mix" link): open on that mix, its body look marked */
    var focus = null; try { var fh = new URLSearchParams(location.hash.slice(1)); if (fh.get('mix')) focus = { key: fh.get('mix'), body: fh.get('body') || '' }; } catch (e) { focus = null; }
    var mineN = all.filter(function (e) { return mine[e.key]; }).length, ORDERS = { bred: 'Most bred', newest: 'Newest' };
    if (mineN) ORDERS.mine = 'Yours (' + fmt(mineN) + ')';
    var order = 'bred'; try { var so = sessionStorage.getItem('xcpets-hyb-order'); if (so && ORDERS[so]) order = so; } catch (e) {}
    if (focus && !all.some(function (e) { return e.key === focus.key; })) focus = null;
    function sorted() { var L = order === 'mine' ? all.filter(function (e) { return mine[e.key]; }) : all.slice(), pos = {}; all.forEach(function (e, i) { pos[e.key] = i; });
      return L.sort(function (x, y) { return order === 'newest' ? (newest[y.key] || 0) - (newest[x.key] || 0) : order === 'mine' ? (mine[y.key] - mine[x.key]) || ((n[y.key] || 0) - (n[x.key] || 0)) : ((n[y.key] || 0) - (n[x.key] || 0)) || pos[x.key] - pos[y.key]; }); }
    var list = all, three = all.filter(function (e) { return (e.roots || []).length > 2; }).length;
    $('hybStatus').textContent = all.length ? fmt(all.length) + ' hybrid mix' + (all.length === 1 ? '' : 'es') + ' so far' + (three ? ' (' + fmt(three) + ' three-way)' : '') + ', replayed from ' + fmt(burnsN(w)) + ' XCPETS burns' + (mineN ? '. You own ' + fmt(mineN) + ' of them (a gold frame = a look you own).' : '.') : 'No hybrids yet. Breed two different species to make the first one.';
    /* Pages of mixes (Nov 30 2026): every mix drew one canvas per body, so the grid grew with every new mix bred (403 canvases on a phone,
     * over the wallet ladder's 400 budget). It now shows HYB_STEP mixes and a Show more button adds the next HYB_STEP. Display only. */
    var HYB_STEP = 40, upto = HYB_STEP;
    var drawWent = 0;
    function draw() { list = sorted(); if (focus) { var fi = list.map(function (e) { return e.key; }).indexOf(focus.key); if (fi < 0 && order === 'mine') { order = 'bred'; list = sorted(); fi = list.map(function (e) { return e.key; }).indexOf(focus.key); } if (fi >= upto) upto = Math.ceil((fi + 1) / HYB_STEP) * HYB_STEP; }
      var more = list.length - upto, mb = $('hybMore');
      if (!mb) { mb = document.createElement('button'); mb.type = 'button'; mb.id = 'hybMore'; mb.className = 'btn small'; mb.style.margin = '12px auto'; mb.style.display = 'block'; grid.parentNode.insertBefore(mb, grid.nextSibling); }
      mb.onclick = function () { upto += HYB_STEP; draw(); };
      mb.style.display = more > 0 ? 'block' : 'none'; mb.textContent = 'Show more (' + fmt(Math.max(0, more)) + ' left)';
      grid.innerHTML = list.slice(0, upto).map(function (e, i) { var roots = e.roots || [e.a, e.b], k = n[e.key] || 0, my = mine[e.key] || 0;
        return '<div class="hybitem' + (my ? ' hybmine' : '') + (focus && focus.key === e.key ? ' hybfocus' : '') + '" data-hyb="' + esc(e.key) + '"' + (focus && focus.key === e.key ? ' style="border-color:#33d6ff"' : '') + '><h3 class="ch">' + esc((V.hybridLabel || V.hybridName)(e.key)) + ' <span class="chip hyb">' + (roots.length > 2 ? '3-WAY' : 'HYBRID') + '</span>' + (my ? ' <span class="chip hybyou">YOURS</span>' : '') + '</h3>' +
          '<p class="muted small">' + roots.map(function (r) { return esc(spLabel(r)); }).join(' × ') + (k ? ' · ' + fmt(k) + ' pet' + (k === 1 ? '' : 's') : '') + (my ? ' · <b>' + fmt(my) + ' yours</b>' : '') + '</p><div class="hybbodies">' +
          (e.builds || [e.plan]).map(function (pl, j) { var yb = mineBody[e.key + '|' + pl.shape] || 0, fb = focus && focus.key === e.key && focus.body === pl.shape; return '<figure' + (fb ? ' id="hybFocusBody"' : '') + '><canvas width="32" height="32" data-i="' + i + '" data-j="' + j + '" role="img"' + (yb || fb ? ' style="' + (yb ? 'border:2px solid #ffc93c;' : '') + (fb ? 'outline:3px solid #33d6ff;outline-offset:2px' : '') + '"' : '') + ' aria-label="' + esc(e.name + ', ' + spLabel(pl.shape) + ' body, ' + V.STAGE_NAMES[stage] + (yb ? ', you own ' + yb : '')) + '"></canvas><figcaption class="small muted"' + (yb ? ' title="You own ' + yb + ' with this look"' : '') + '>' + esc(spLabel(pl.shape)) + ' body</figcaption></figure>'; }).join('') + '</div></div>'; }).join('');
      /* draw only the bodies on screen (I084, Dec 7 2026): each canvas goes through V2Render.lazy + framesWith, so a hybrid (0.3-1.9 s) is drawn by the
       * picture worker when its card scrolls near, with the same fixes the pets themselves get (was: every body of the page on the main thread in 12 ms slices) */
      var cs = grid.querySelectorAll('canvas[data-i]');
      Array.prototype.forEach.call(cs, function (c) { var e = list[+c.getAttribute('data-i')], pl = (e.builds || [e.plan])[+c.getAttribute('data-j')], st0 = stage;
        var make = function () { var art = G.characterPet(pl.shape, { tier: 'legendary' }); art.hybrid = pl; return R.framesWith ? R.framesWith(art, st0, [], []) : [V.hybridRender(art, { stage: st0, frame: 0 })]; };
        if (R.lazy && R.framesWith) R.lazy(c, make, true); else R.paint(c, make()[0]); });
      if (focus && !drawWent) { drawWent = 1; var fe = $('hybFocusBody') || grid.querySelector('.hybfocus'); if (fe) setTimeout(function () { try { fe.scrollIntoView({ block: 'center' }); } catch (x) { } }, 0); }
      Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('on', +b.getAttribute('data-st') === stage); });
      if (sortBar) Array.prototype.forEach.call(sortBar.children, function (b) { b.classList.toggle('on', b.getAttribute('data-o') === order); });
    }
    tabs.innerHTML = V.STAGE_NAMES.map(function (nm, si) { return si ? '<button type="button" data-st="' + si + '">' + esc(nm) + '</button>' : ''; }).join('');
    tabs.onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; stage = +b.getAttribute('data-st'); draw(); };
    if (sortBar) { sortBar.innerHTML = all.length > 1 ? Object.keys(ORDERS).map(function (k) { return '<button type="button" data-o="' + k + '">' + esc(ORDERS[k]) + '</button>'; }).join('') : '';
      sortBar.onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; order = b.getAttribute('data-o'); upto = HYB_STEP; try { sessionStorage.setItem('xcpets-hyb-order', order); } catch (e) {} draw(); }; }
    draw(); document.body.setAttribute('data-hyb-ready', String(all.length));
  }
  function inscriptions() { if (window.V2InscribeEnv && window.V2InscribeUI) V2InscribeUI.page(); /* without the test flag the page redirects home (inscriptions.html) */ }
  /* species-ranks (owner Oct 24 2026, display only): Hall of Fame, the best pets within each species.
   * Order inside a species (owner Oct 28 2026): ⚡ Power first (stat total, no gear), then tier (Mythic > Legendary > Rare > Uncommon > Common; Mythic = a pet at the Mythic stage, whatever its hatch tier),
   * then gear (worn pieces, then the tier sum of those pieces), then battle wins, then the lowest pet number. Living, non-community pets only.
   * Gear = replayed items with .on === pet id (the same list api/pets.json shows). Hybrids get their own tab. Nothing is written or burned. */
  var HOF_TIER = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic', 'God', 'Mythic God'];
  function hofTier(p) { return window.XcFind ? XcFind.rank(p) : p.stage >= 5 ? 4 : (p.tier | 0); } /* Dec 6 2026 audit: the one rarity order (Mythic incl. Mythic-care, God, Mythic God) */
  function hofRank(w) { var worn = {};
    Object.keys(w.items || {}).forEach(function (k) { var g = w.items[k]; if (!g || g.on == null) return; var o = worn[g.on] || (worn[g.on] = { n: 0, t: 0 }); o.n++; o.t += g.legendary ? 3 : (g.tier | 0); });
    var groups = {};
    (w.pets || []).forEach(function (p) { if (p.dead || p.released || p.community) return; var k = V.isHybrid(p.species) ? 'hybrid' : p.species, g = worn[p.id] || p._hof || { n: 0, t: 0 };
      (groups[k] = groups[k] || []).push({ p: p, pw: V.petPower(p), t: hofTier(p), g: g.n, gt: g.t, w: p.wins || 0 }); });
    /* hof-power-first (owner Oct 28 2026, display only): ⚡ Power first (V2Rules.petPower, the stat total shown on pet cards; gear is NOT in it,
     * gear adds per hit in fights), then the old order: tier, gear worn, gear quality, battle wins, lowest pet number. */
    Object.keys(groups).forEach(function (k) { groups[k].sort(function (a, b) { return b.pw - a.pw || b.t - a.t || b.g - a.g || b.gt - a.gt || b.w - a.w || a.p.id - b.p.id; }); });
    return groups; }
  function hofOrder(groups) { var order = (PetCore.SPECIES || []).map(function (s) { return s.id; }).filter(function (id) { return groups[id]; });
    Object.keys(groups).forEach(function (k) { if (k !== 'hybrid' && order.indexOf(k) < 0) order.push(k); }); if (groups.hybrid) order.push('hybrid'); return order; }
  function hallOfFame(O) { O = O || {};
    var w = M.world(), groups = hofRank(w), order = hofOrder(groups);
    var STEP = window.matchMedia && matchMedia('(max-width: 640px)').matches ? 25 : 50, MED = ['🥇', '🥈', '🥉'], TCOL = ['#9aa3b5', '#4fd18b', '#4f9dff', '#ffc93c', '#ff8be0', '#fff3b0', '#fff3b0'];
    var q = new URLSearchParams(location.search), st = { sp: (O.sp || q.get('species') || location.hash.slice(1) || '').toLowerCase(), n: STEP };
    /* hof-all (Dec 6 2026, playthrough audit: "opens on Pepe, odd as a default"): no species = every species in one board ('all'), same order */
    if (order.indexOf(st.sp) < 0) st.sp = 'all';
    var allMemo = null;
    function rowsOf(k) { if (k !== 'all') return groups[k] || []; if (!allMemo) { allMemo = []; order.forEach(function (g) { allMemo = allMemo.concat(groups[g]); });
      allMemo.sort(function (a, b) { return b.pw - a.pw || b.t - a.t || b.g - a.g || b.gt - a.gt || b.w - a.w || a.p.id - b.p.id; }); } return allMemo; }
    function lbl(k) { return k === 'all' ? '★ All pets' : k === 'hybrid' ? '🧬 Hybrids' : spLabel(k); }
    function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }
    function render() {
      try { var u = new URL(location.href); if (st.sp === 'all') u.searchParams.delete('species'); else u.searchParams.set('species', st.sp); if (O.top) { u.searchParams.set('board', 'hof'); u.searchParams.delete('mode'); u.searchParams.delete('span'); } u.hash = ''; history.replaceState(null, '', u); } catch (e) { }
      var rows = rowsOf(st.sp), show = rows.slice(0, st.n);
      var tabs = O.noTabs ? '' : '<div class="pettabs rktabs hoftabs" role="tablist" aria-label="Species">' + ['all'].concat(order).map(function (k) { return '<button type="button" role="tab" class="tab' + (k === st.sp ? ' on' : '') + '" data-sp="' + esc(k) + '" aria-selected="' + (k === st.sp) + '">' + esc(lbl(k)) + ' <span class="muted small">' + fmt(rowsOf(k).length) + '</span></button>'; }).join('') + '</div>';
      var body = show.map(function (r, i) { var p = r.p, me = !!ME && p.owner === ME, col = TCOL[r.t];
        return '<tr id="hf' + i + '"' + (me ? ' class="me"' : '') + '><td class="rk">' + (i < 3 ? MED[i] + ' ' : '') + '#' + (i + 1) + '</td>' +
          '<td><a href="pet.html?id=' + p.id + '" aria-label="' + esc(p.name) + ' #' + p.id + ' pet card"><canvas width="32" height="32" data-id="' + p.id + '" style="width:48px;height:48px;image-rendering:pixelated;border:2px solid ' + col + ';border-radius:4px"></canvas></a></td>' +
          '<td><a href="pet.html?id=' + p.id + '"><b>' + esc(p.name) + '</b></a> <span class="muted">#' + p.id + (st.sp === 'hybrid' || st.sp === 'all' ? ' · ' + esc(spLabel(p)) : '') + ' · ' + esc((V.stageLabelOf ? V.stageLabelOf(p) : p.stageName)) + '</span><div class="small muted">owner <span title="' + esc(p.owner || '') + '">' + esc(short(p.owner)) + '</span>' + (me ? ' (you)' : '') + '</div>' + (R.eraChip ? R.eraChip(w, p) : '') + '</td>' +
          '<td class="num"><b class="hof-pw"' + ptA(p) + '>⚡ ' + fmt(r.pw) + ' power</b><div><b style="color:' + col + '">' + HOF_TIER[r.t] + '</b></div><div class="small muted">🎒 ' + r.g + ' gear · ⚔️ ' + fmt(r.w) + ' win' + (r.w === 1 ? '' : 's') + '</div></td></tr>'; }).join('');
      $('board').innerHTML = (O.top || '') + tabs + '<h2 class="sec hof-h" data-ico="trophy">' + (st.sp === 'all' ? 'Hall of Fame: every species' : esc(lbl(st.sp)) + ' Hall of Fame') + '</h2>' + (rows.length ? '<div class="tw"><table class="board">' + body + '</table></div>' : '<p class="muted small">No living pets here yet.</p>');
      var bAll = $('boardAll'); bAll.style.display = rows.length > st.n ? '' : 'none'; bAll.textContent = 'Show more (' + fmt(rows.length - st.n) + ' left)';
      dressCanvases($('board'), w);
      if (!O.noTabs) $('board').querySelectorAll('[data-sp]').forEach(function (x) { x.onclick = function () { st.sp = x.dataset.sp; st.n = STEP; render(); }; }); if (O.wire) O.wire();
      /* status line (owner Oct 28 2026: plain words, no burn or species-tab counts) */
      $('status').textContent = fmt(rows.length) + ' living ' + (st.sp === 'all' ? '' : st.sp === 'hybrid' ? 'hybrid ' : lbl(st.sp) + ' ') + 'pet' + (rows.length === 1 ? '' : 's') + ' on this board.';
    }
    $('boardAll').onclick = function () { st.n += STEP; render(); };
    window.V2HallOfFame = { rank: hofRank };
    render();
  }
  var go = { front: front, ranking: ranking, halloffame: hallOfFame, cemetery: cemetery, pantheon: function () { if (window.V2Pantheon) V2Pantheon.page({ w: M.world(), M: M, R: R, V: V, ME: ME, fmt: fmt, shortAddr: shortAddr }); }, pet: pet, inscriptions: inscriptions, archive: archive, hybrids: hybrids }[page]; if (go) go();
  /* smooth-perf (2026-10-19): in-page anchors (e.g. hybrids.html "Back to the cast" -> index.html#cast) land under the sticky nav, not behind it:
   * --navh = measured nav height feeds scroll-margin-top (css/style.css). The browser jumps to the anchor before the chain data fills the page, so
   * once it is drawn, the anchor is re-aligned instantly, unless the visitor already scrolled, tapped or used the keyboard. */
  (function () { function navH() { var n = document.querySelector('header.nav, .nav'); if (n) document.documentElement.style.setProperty('--navh', Math.ceil(n.getBoundingClientRect().height) + 'px'); }
    navH(); window.addEventListener('resize', navH);
    var moved = false, mark = function () { moved = true; }; ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (e) { window.addEventListener(e, mark, { passive: true, once: true }); });
    var h = location.hash && /^#[A-Za-z][\w-]*$/.test(location.hash) ? document.getElementById(location.hash.slice(1)) : null;
    if (h) setTimeout(function () { if (moved) return; var d = document.documentElement, o = d.style.scrollBehavior; d.style.scrollBehavior = 'auto'; h.scrollIntoView({ block: 'start' }); d.style.scrollBehavior = o; }, 60); })();
})();
