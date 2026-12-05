/* v2-moments.js (Dec 4 2026, ideas inventory #3, #7, #8, #10; Jake approved the audit docs). DISPLAY ONLY: nothing here signs, prices or
 * changes a rule. It reads the shown world, this browser's sent-burn list (V2Mock.myPending) and the rules' own price functions.
 *
 * 1. RESULTS WHEN THE BLOCK LANDS (flow audit, "the game feels quiet exactly when a player has just paid"): feeding, chores, community meals,
 *    Daily Loot and gear showed nothing for 75-150 s after the block. Fast pages have no w.log, so the feed scene never played there either.
 *    Now: while a burn of this wallet is on its way, the wallet's own pets are remembered (V2Own index, never the whole world). The moment
 *    the shown world holds the burn's block (it leaves myPending), what changed is shown in one card: pets that ate, eggs that hatched,
 *    stage-ups, new Mythics, the nearest pet's days to Mythic, the community pet's meal. Tap ▶ for the feed scene (it plays on its own on a
 *    fast page, where the replay log that drives it is missing). It waits for the shared idle answer (js/v2-dock.js whenIdle), never over a sheet.
 * 2. SHARE CARDS: a new Mythic (or God) in that card gets 📸 Share: one picture (js/v2-pull-card.js) for Telegram or X.
 * 3. SIGN-SHEET NOTES (js/v2.js confirmPlans):
 *    - boxNote: a Shock Box / Ark / pack is 12-1,000 EGGS that each need a meal, and an egg or pet with no meal for 7 chain days starves (the
 *      rules start every bought egg's clock at its hatch block: liveAt). Four of the nine players who quit lost ~1,000 pets each this way
 *      (win-back plan, idea 7). The note gives the hatch meal, the daily meal and what feeding them all costs a day, from the rules' prices.
 *    - commonNote: Mythic costs the same care for every rarity, and a Common Mythic ends up weaker than an unfed Legendary (pet-type audit:
 *      62 Commons fed to Mythic for ~160k XCPETS since 975,500). When Commons past Hatchling ride in a feed burn, one calm line says so
 *      (hide it for good with one tap).
 * Tests: node tools/big-moments-test.js */
(function (root) {
  'use strict';
  var d = root.document;
  function R() { return root.V2Rules; }
  function fmt(n) { var x = Number(n) || 0; return x.toLocaleString('en-US', { maximumFractionDigits: x >= 100 ? 0 : x >= 1 ? 2 : 8 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plural(n, w) { return fmt(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function ls(k, v) { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { } return null; }
  function mine(w, me) { return w && me ? (root.V2Own && root.V2Own.ownerPets ? root.V2Own.ownerPets(w, me) : (w.pets || [])).filter(function (p) { return p && p.owner === me; }) : []; }
  function tierOf(p) { return p && p.art ? p.art.tierIndex | 0 : 0; }
  function stageOf(p) { return p ? (p.ascended ? 5 : p.stage | 0) : 0; }
  function nameOf(p) { var V = R(); return '#' + p.id + ' ' + (p.name || (V && V.speciesLabel ? V.speciesLabel(p.species) : p.species) || 'Pet'); }
  var STAGES = ['Egg', 'Hatchling', 'Juvenile', 'Adult', 'Elder', 'Mythic'];
  function stName(s) { var V = R(); return (V && V.STAGE_NAMES && V.STAGE_NAMES[s]) || STAGES[s] || 'stage ' + s; }

  /* ------------------------------------------------------------------ 3. sign-sheet notes */
  var NEGLECT = 7;
  /** eggCosts(w, me, b): { hatch, day } XCPETS of an egg's hatching meal and of a fresh Hatchling's next meal at block b (full price, no sale), or null */
  function eggCosts(w, me, b) { var V = R(); if (!V || !V.mealFor || !V.mealCost || !V.petThresholds) return null;
    try { var sp = 'pepe', p = { species: sp, owner: me, care: 0 }, th = V.petThresholds(w, p, b), h = V.mealFor(0, sp, b, th), dc = V.mealFor(h, sp, b, th);
      if (!(h > 0) || !(dc > 0)) return null; return { hatch: V.mealCost(w, p, h, b, true), day: V.mealCost(w, p, dc, b, true) }; } catch (e) { return null; } }
  /** boxNote(plans, w, me, tip): the warning for a burn that buys 12+ eggs ('' otherwise) */
  function boxNote(plans, w, me, tip) { var V = R(); if (!V || !V.parseTag) return ''; var n = 0;
    (plans || []).forEach(function (p) { var t = V.parseTag(p && p.tag); if (t && (t.action === 'pack' || t.action === 'zap')) n += t.n | 0; });
    if (n < 12) return ''; var c = eggCosts(w, me, (tip | 0) + 1), all = c ? Math.round(n * c.day) : 0;
    return '<div class="warn mo-box" id="cfBoxDie" role="note"><p><b>🥚 ' + fmt(n) + ' eggs: each one needs a meal within ' + NEGLECT + ' days, or it starves.</b></p>' +
      '<p class="small">An egg hatches on its first meal' + (c ? ' (' + fmt(c.hatch) + ' XCPETS)' : '') + '. After that a pet eats once a day' + (c ? ' (about ' + fmt(c.day) + ' a meal)' : '') +
      ', and any egg or pet that goes ' + NEGLECT + ' chain days without a meal dies.' + (all ? ' Feeding all ' + fmt(n) + ' every day would cost about <b>' + fmt(all) + ' XCPETS a day</b>.' : '') + '</p>' +
      '<p class="small">Most keepers hatch only their best: on the reveal tap <b>⭐ Keep the best</b>, feed those, and discard the rest. Discarded pets never ask for food.</p></div>'; }
  var COMMON_OK = 'xcpets-common-myth-ok';
  function planIds(V, p) { if (p && p.petIds && p.petIds.length) return p.petIds; var t = V.parseTag(p && p.tag); return t && t.action === 'feed' ? [t.petId] : []; }
  /** commonNote(plans, w): one line when Commons past Hatchling ride in a feed burn ('' otherwise, or once hidden) */
  function commonNote(plans, w) { var V = R(); if (!V || !V.parseTag || !w || !w.byId || ls(COMMON_OK)) return ''; var seen = {}, n = 0, x = 0;
    (plans || []).forEach(function (p) { planIds(V, p).forEach(function (id) { var q = w.byId[id]; if (!q || seen[id] || q.community || q.dead || tierOf(q) !== 0) return; var s = stageOf(q); if (s < 2 || s >= 5) return; seen[id] = 1; n++; x += Number(q.nextMeal) || 0; }); });
    if (!n) return ''; return '<p class="small mo-common" id="cfCommon">⚪ ' + plural(n, 'Common') + ' in this burn ' + (n === 1 ? 'is' : 'are') + ' on the road to Mythic' + (x > 0 ? ' (about ' + fmt(x) + ' XCPETS of it)' : '') +
      '. Mythic costs the same for every rarity, and a Common Mythic ends up weaker than an unfed Legendary. To raise only your best, feed picked pets from My Pets. <a href="#" data-mo-common-ok>Got it, don\'t show again</a></p>'; }
  function cfNotes(plans, w, me, tip) { try { return boxNote(plans, w, me, tip) + commonNote(plans, w); } catch (e) { return ''; } }

  /* ------------------------------------------------------------------ 1. results when the block lands */
  var KEY = 'xcpets-landed-v1-', watch = {}, done = {}, snap = null, last = { w: null, tip: -1 }, loaded = null, timer = 0;
  function me() { return (root.V2UI && root.V2UI.ME) || (root.V2Mock && root.V2Mock.ME) || null; }
  function world() { try { return root.V2Mock && root.V2Mock.world ? root.V2Mock.world() : null; } catch (e) { return null; } }
  function load(m) { if (loaded === m) return; loaded = m; watch = {}; done = {}; snap = null; var o = null; try { o = JSON.parse(ls(KEY + m) || 'null'); } catch (e) { }
    if (o) { watch = o.w || {}; done = o.d || {}; } }
  function save(m) { var dk = Object.keys(done); if (dk.length > 300) dk.sort(function (a, b) { return done[a] - done[b]; }).slice(0, dk.length - 200).forEach(function (k) { delete done[k]; });
    ls(KEY + m, JSON.stringify({ w: watch, d: done })); }
  /** take(w, me): compact picture of the wallet's pets: id -> [stage, care, dead, tier] */
  function take(w, m) { var o = {}; mine(w, m).forEach(function (p) { o[p.id] = [stageOf(p), Number(p.care) || 0, p.dead ? 1 : 0, tierOf(p)]; }); return { tip: w.tip || 0, pets: o, cfed: cfed(w) }; }
  function cfed(w) { var c = w && w.community; return c && c.current ? Number(c[c.current + 'Fed']) || 0 : 0; }
  /** diff(a, w, me): what changed for the wallet between snapshot a and world w */
  function diff(a, w, m) { var out = { fed: [], hatched: [], grew: [], mythic: [], born: [], care: {} }, P = (a && a.pets) || {};
    mine(w, m).forEach(function (p) { var o = P[p.id], s = stageOf(p), c = Number(p.care) || 0; if (p.dead || p.released) return;
      if (!o) { if (a) out.born.push(p); return; }
      if (c > o[1] + 1e-9) { out.fed.push(p); out.care[p.id] = [o[1], c]; if (o[0] === 0 && s >= 1) out.hatched.push(p); }
      if (s > o[0]) { if (s >= 5) out.mythic.push(p); else if (o[0] >= 1) out.grew.push(p); } });
    out.cfed = cfed(w) - ((a && a.cfed) || 0); return out; }
  function best(L) { return L.slice().sort(function (a, b) { return stageOf(b) - stageOf(a) || tierOf(b) - tierOf(a) || a.id - b.id; }); }
  /** nearest(w, L): the pet in L with the fewest days to Mythic (js/v2-intuitive.js mythicDays) -> { p, m } or null */
  function nearest(w, L) { var I = root.IPQ, b = null; if (!I || !I.mythicDays) return null; L.slice(0, 400).forEach(function (p) { var m = I.mythicDays(w, p); if (m && (!b || m.meals < b.m.meals)) b = { p: p, m: m }; }); return b; }
  /** lines(df, w, tags, block): the card's lines (HTML) -> { html, mythic: [pets], feed: life-scene event or null } */
  function lines(df, w, tags, block) { var L = [], V = R(), ev = null;
    if (df.mythic.length) { var mp = best(df.mythic)[0]; L.push('<b class="mo-myth">🌕 MYTHIC! ' + esc(nameOf(mp)) + '</b>' + (df.mythic.length > 1 ? ' +' + (df.mythic.length - 1) + ' more' : '') + ' · never starves again'); }
    var ate = df.fed.filter(function (p) { return df.hatched.indexOf(p) < 0; });
    if (ate.length || df.hatched.length) L.push((ate.length ? '🍼 ' + plural(ate.length, 'pet') + ' ate' : '') + (ate.length && df.hatched.length ? ' · ' : '') + (df.hatched.length ? '🐣 ' + plural(df.hatched.length, 'egg') + ' hatched' : ''));
    if (df.grew.length) { var g = best(df.grew)[0]; L.push('⬆️ ' + esc(nameOf(g)) + ' grew to <b>' + esc(stName(stageOf(g))) + '</b>' + (df.grew.length > 1 ? ' (+' + (df.grew.length - 1) + ' more grew)' : '')); }
    var nx = nearest(w, df.grew.concat(ate)); if (nx) L.push(esc(nx.m.text.replace('🌕 Mythic', '🌕 ' + nameOf(nx.p) + ': Mythic')));
    if (df.born.length) L.push('🥚 ' + plural(df.born.length, 'new pet') + ' in your wallet');
    var cf = tags.some(function (t) { var q = V && V.parseTag ? V.parseTag(t) : null; return q && q.action === 'cfeed'; });
    if (cf) { var cg = root.V2Render && root.V2Render.communityGoal ? root.V2Render.communityGoal(w) : null; L.push('💛 The community pet ate your meal' + (df.cfed > 0 ? ' (+' + fmt(df.cfed) + ' care)' : '') + (cg && cg.toMythic ? ' · ' + fmt(cg.toMythic) + ' to its Mythic' : '')); }
    if (df.fed.length) { var lp = best(df.fed)[0], cc = df.care[lp.id], th5 = 0; try { th5 = root.V2Render.careTarget(w, lp, w.tip).th[5]; } catch (e) { }
      ev = { kind: 'feed', ids: best(df.fed).slice(0, 5).map(function (p) { return p.id; }), n: df.fed.length, block: block, care: th5 && cc ? { a: Math.min(1, cc[0] / th5), b: Math.min(1, cc[1] / th5), mythic: stageOf(lp) >= 5 } : null }; }
    return { html: L, mythic: df.mythic, feed: ev }; }
  function labelOf(tag) { var V = R(), t = V && V.parseTag ? V.parseTag(tag) : null, a = t && t.action;
    return { feed: 'Meal', feedm: 'Meals', feedr: 'Meals', chores: 'Daily chores', cfeed: 'Community meal', hatch: 'Egg', pack: 'Egg pack', zap: 'Box', spin: 'Gear spin', usespin: 'Saved spins', loot: 'Daily Loot', wagmi: 'WAGMI', breed: 'Breed', fight: 'Fight', accept: 'Fight', raid: 'Raid hit', quest: 'Quest', pantry: 'Pantry top-up' }[a] || 'Burn'; }
  /** landed(list, w, m): show the card for burns that just reached the shown world */
  function landed(list, w, m) { var df = diff(snap, w, m), block = 0, tags = list.map(function (x) { block = Math.max(block, x.block || 0); return x.tag; });
    var L = lines(df, w, tags, block), refused = list.filter(function (x) { return x.bad; });
    if (L.feed) markFeedSeen(m, list, block);
    var head = refused.length === list.length ? '⚠️ ' + (list.length === 1 ? labelOf(tags[0]) + ' was' : list.length + ' burns were') + ' not accepted by the game'
      : '✅ ' + (list.length === 1 ? labelOf(tags[0]) : list.length + ' burns') + ' landed' + (block ? ' · block ' + fmt(block) : '');
    if (!L.html.length && !refused.length) L.html.push(list.length === 1 && /^(Burn)$/.test(labelOf(tags[0])) ? 'Your burn is in the game now.' : 'Done. It is in the game now.');
    if (refused.length) L.html.push('See <a href="play.html#burnsPanel">Your burns</a> for why. Rejected meals usually go to your Pantry as meal money.');
    var id = 'mo' + Date.now(), btn = (L.feed ? '<button type="button" class="q" data-mo-watch="' + id + '">▶ Watch</button>' : '') + (L.mythic.length && root.V2PullCard ? '<button type="button" class="btn" data-mo-share="' + id + '">📸 Share</button>' : '');
    CARDS[id] = { feed: L.feed, mythic: L.mythic.map(function (p) { return p.id; }) }; if (Object.keys(CARDS).length > 20) delete CARDS[Object.keys(CARDS)[0]];
    var html = '<div class="mo-card' + (L.mythic.length ? ' mo-big' : '') + '"><b>' + head + '</b>' + L.html.map(function (x) { return '<div class="mo-l">' + x + '</div>'; }).join('') + (btn ? '<div class="mo-btns">' + btn + '</div>' : '') + '</div>';
    var show = function () { if (root.V2UI && root.V2UI.toast) root.V2UI.toast(html, L.mythic.length ? 30000 : 14000); };
    if (root.XcpDock && root.XcpDock.whenIdle) root.XcpDock.whenIdle(show, { quiet: 1500, max: 60000 }); else show();
    /* the feed scene is driven by the replay log; a fast page has none, so it plays here (a full page's own life scenes play it there) */
    if (L.feed && w._view && root.V2LifeShow) root.V2LifeShow(L.feed, true);
    return { head: head, lines: L.html, feed: L.feed, mythic: L.mythic }; }
  var CARDS = {};
  /* the life scenes play a feed once per tx ('f:<tx>' in 'xcpets-life-seen-<me>'); mark these so a full page never replays the same meal */
  function markFeedSeen(m, list, block) { var k = 'xcpets-life-seen-' + m, o = null; try { o = JSON.parse(ls(k) || 'null'); } catch (e) { } if (!o) return; list.forEach(function (x) { o['f:' + x.tx] = block || 1; }); ls(k, JSON.stringify(o)); }
  /** rowOf(tx): the confirmed burn row for tx (V2Mock state rows), or null */
  function rowOf(tx) { var S = root.V2Mock && root.V2Mock.state ? root.V2Mock.state() : null, r = (S && S.rows) || []; for (var i = 0; i < r.length && i < 3000; i++) if (r[i] && r[i].tx_hash === tx) return r[i]; return null; }
  /** tick(): one look. Burns this wallet has on their way join the watch list; a watched burn that left the list and is in a confirmed row at or
   *  below the shown tip has landed. Burns that vanished without a row (dropped, replaced) leave quietly after 3 hours. */
  function tick() { var m = me(), w = world(); if (!m || !w || !(w.tip > 0) || !root.V2Mock || !root.V2Mock.myPending) return null; load(m);
    var pend = [], now = Date.now(), dirty = false; try { pend = root.V2Mock.myPending(m) || []; } catch (e) { return null; }
    var on = {}; pend.forEach(function (x) { if (!x || !x.tx) return; on[x.tx] = 1; if (!watch[x.tx] && !done[x.tx]) { watch[x.tx] = { tag: x.tag, at: x.at || now, seen: now }; dirty = true; } else if (watch[x.tx]) watch[x.tx].seen = now; });
    var out = []; Object.keys(watch).forEach(function (tx) { if (on[tx]) return; var r = rowOf(tx), W = watch[tx];
      if (r && (r.block_index | 0) > 0 && r.block_index <= w.tip) { out.push({ tx: tx, tag: W.tag, block: r.block_index, bad: String(r.status || 'valid') !== 'valid' }); delete watch[tx]; done[tx] = r.block_index; dirty = true; }
      else if (!r && now - (W.seen || W.at || 0) > 3 * 3600e3) { delete watch[tx]; dirty = true; } });
    var res = null; if (out.length && snap) res = landed(out, w, m); else if (out.length) dirty = true;
    if (!Object.keys(watch).length) snap = null; else if (!snap || out.length || last.w !== w || last.tip !== w.tip) snap = take(w, m);
    last.w = w; last.tip = w.tip; if (dirty) save(m); return res; }
  function soon() { clearTimeout(timer); timer = setTimeout(tick, 300); }
  function boot() { if (!d || d.documentElement.getAttribute('data-mo')) return; d.documentElement.setAttribute('data-mo', '1');
    ['xcpets-live', 'xcpets-world-fresh', 'xcpets-verified', 'xcpets-top'].forEach(function (e) { try { root.addEventListener(e, soon); } catch (x) { } });
    setInterval(tick, 5000); setTimeout(tick, 1500);
    d.addEventListener('click', function (e) { var t = e.target && e.target.closest ? e.target.closest('[data-mo-watch],[data-mo-share],[data-mo-common-ok]') : null; if (!t) return; e.preventDefault();
      if (t.hasAttribute('data-mo-common-ok')) { ls(COMMON_OK, '1'); var cn = d.getElementById('cfCommon'); if (cn) cn.remove(); return; }
      var c = CARDS[t.getAttribute('data-mo-watch') || t.getAttribute('data-mo-share')]; if (!c) return;
      if (t.hasAttribute('data-mo-watch') && c.feed && root.V2LifeShow) root.V2LifeShow(c.feed, false);
      if (t.hasAttribute('data-mo-share')) shareMythic(c.mythic, t); }); }

  /* ------------------------------------------------------------------ 2. share a new Mythic */
  /** mythicCard(w, ids) -> V2PullCard options for one picture of new Mythics */
  function mythicCard(w, ids) { var V = R(), L = ids.map(function (id) { return w && w.byId ? w.byId[id] : null; }).filter(Boolean).slice(0, 4), TN = ['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY'];
    var pics = L.map(function (p) { var c = root.V2PetPic ? root.V2PetPic(p) : null;
      return { img: c, t: tierOf(p), tag: (p.resurrected ? 'GOD' : 'MYTHIC') + ' · ' + TN[tierOf(p)], name: nameOf(p), odd: p.ageDays != null ? 'raised in ' + p.ageDays + ' day' + (p.ageDays === 1 ? '' : 's') : '' }; });
    var caps = ['NEVER STARVES AGAIN.', 'GM, LEGEND.', 'WE ARE SO BACK.', 'MYTHIC. NO CAP.'];
    return { title: L.length > 1 ? '🌕 ' + L.length + ' new Mythics!' : '🌕 MYTHIC!', sub: L.length ? nameOf(L[0]) + ' reached Mythic' : '', noTally: true, best: pics, cap: caps[(L[0] ? L[0].id : 0) % caps.length], luck: '' }; }
  function shareMythic(ids, btn) { var w = world(); if (!w || !ids || !ids.length || !root.V2PullCard) return; var o = mythicCard(w, ids); btn.disabled = true;
    root.V2PullCard.blob(o).then(function (bl) { btn.disabled = false; if (!bl) return; var txt = '🌕 ' + o.sub + ' on XCPETS. ' + o.cap + ' @XCPets';
      if (root.V2Share && root.V2Share.open) root.V2Share.open(ids[0], btn, { card: bl, title: '📸 Share your Mythic', text: txt, noGif: true, name: 'xcpets-mythic.png' });
      else { var a = d.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'xcpets-mythic.png'; d.body.appendChild(a); a.click(); a.remove(); } }); }

  root.V2Moments = { cfNotes: cfNotes, boxNote: boxNote, commonNote: commonNote, eggCosts: eggCosts, take: take, diff: diff, lines: lines, tick: tick, landed: landed, mythicCard: mythicCard,
    _reset: function () { loaded = null; snap = null; last = { w: null, tip: -1 }; } };
  if (d && !root.V2MomentsNoBoot) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot(); }
})(typeof window !== 'undefined' ? window : this);
