/* XCPETS quest-clarity-1103 (UI only; owner OK "Put it live" Nov 3 2026 5:37 PM CT). Display only: no burns, no rule changes.
 *  1) V2QuestClarity.outcomes(w, p, code, b): what a quest can bring home, with this pet's odds from V2Rules.questOdds (js/v2-rules.js).
 *  2) V2QuestClarity.lastLine(w, p): the last Homecoming result, kept on the pet card after the 1-day Homecoming box is gone.
 *  3) "My cooldowns" in Gooby's No-Tail Motel (#breedPanel): every pet of the connected wallet with breed-ready and quest-ready timers.
 * The three numbers below are not exported by V2Rules; they MIRROR js/v2-rules.js and tools/quest-clarity-test.js fails if they ever differ:
 *   QUEST_STAT_CAP = 3, AMBUSH_1_IN = 69 (FUNTRUMP's own quests: 2 in 69), JACKPOT = { twin1In: 5, mutation1In: 5, hidden1In: 3, legMix1In: 2 }. */
(function () {
  'use strict';
  var MIRROR = { QUEST_STAT_CAP: 3, AMBUSH_1_IN: 69, AMBUSH_FT: 2, JACKPOT: { twin1In: 5, mutation1In: 5, hidden1In: 3, legMix1In: 2 } };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var pct = function (bp) { return String(Number((bp / 100).toFixed(2))) + '%'; };
  var hrs = function (blocks) { var h = blocks / 6; return h < 1 ? 'under an hour' : h < 48 ? 'about ' + Math.round(h) + ' hours' : 'about ' + Math.round(h / 24) + ' days'; };
  var STAT = { vigor: 'Vigor', spark: 'Spark', grit: 'Grit', zoom: 'Zoom', luck: 'Luck' };
  function V() { return window.V2Rules; }
  function world() { var M = window.V2Mock; try { return M && M.world ? M.world() : null; } catch (e) { return null; } }
  function tip() { var M = window.V2Mock, S = M && M.state && M.state(); return S && S.tip ? S.tip : 0; }
  function me() { return (window.V2Mock && V2Mock.ME) || ''; }
  /* what each tier brings, per quest (read from questHome in js/v2-rules.js: Haul n = 2, Loot n = 1; Cold Haul = 1 Jackpot Egg, Cold Loot = 1 saved spin) */
  function prize(code, tier) {
    var two = tier === 'haul';
    if (code === 'spam') return two ? '2 everyday gear pieces' : '1 everyday gear piece';
    if (code === 'kek') return two ? '2 rare gear pieces' : '1 rare gear piece';
    if (code === 'mine') return two ? '2 gold rare gear pieces (a rare piece if no gold piece fits)' : '1 gold rare gear piece (a rare piece if no gold piece fits)';
    if (code === 'wiz') return two ? '6 saved spins' : '3 saved spins';
    if (code === 'cold') return two ? '1 Jackpot Egg' : '1 saved spin';
    return ''; }
  /* POWER SHARDS (quest-shards-1103, gated by V2Rules.shardsOn; numbers read from V2Rules.QUEST_SHARDS / SHARD_CAP / SHARD_STAT_MAX, not mirrored) */
  function shardsOn(b) { var R = V(); return !!(R && R.shardsOn && R.shardsOn(b) && R.QUEST_SHARDS); }
  function shardWord(n) { return n + ' Power Shard' + (n === 1 ? '' : 's'); }
  function prizeS(code, tier) { var R = V(), n = R.QUEST_SHARDS[code][tier === 'haul' ? 0 : 1];
    if (code === 'cold' && tier === 'loot') return shardWord(n); /* Cold Loot: the shard replaces the saved spin */
    return prize(code, tier) + ' + ' + shardWord(n); }
  function eggNote(b) { var R = V(), J = MIRROR.JACKPOT, s = 'Jackpot Egg = a free Legendary hybrid egg (twins 1 in ' + J.twin1In + ', mutation 1 in ' + J.mutation1In + ', hidden trait 1 in ' + J.hidden1In + ', three-way look 1 in ' + J.legMix1In + ').';
    var cap = R.breedsLeft ? R.breedsLeft({}, b).cap : 6;
    if (R.jackpotNobreedOn && R.jackpotNobreedOn(b)) s += ' It counts as a child of this pet but uses none of its ' + cap + ' lifetime breeds. No cooldown, and the egg comes even when the pet has no breeds left.'; /* jackpot-nobreed-1103 (gated) */
    else if (R.jackpotChildOn && R.jackpotChildOn(b)) s += ' It counts as a child: it uses 1 of this pet\u2019s ' + cap + ' lifetime breeds (twins count once). No cooldown, and the egg comes even when the pet has no breeds left.';
    return s; }
  function outcomes(w, p, code, b) { var R = V(); if (!R || !R.QUESTS || !R.QUESTS[code] || !R.questOdds) return '';
    var Q = R.QUESTS[code], od = R.questOdds(w, p, code, b), T = R.QUEST_TIERS, base = Q.odds, isFT = p && p.species === 'funtrump' && !p.community;
    var boostLeft = Math.max(0, MIRROR.QUEST_STAT_CAP - ((p && p.questBoost) || 0)), favs = Q.fav.map(function (k) { return STAT[k] || k; }).join(' or '), sh = shardsOn(b), room = sh && R.shardRoom ? R.shardRoom(p || {}) : 0;
    var roomTxt = sh ? (room ? ' (this pet can still gain ' + room + ')' : ' (this pet already has all ' + R.SHARD_CAP + ' shard points; the shards are skipped)') : '';
    var row = function (ico, name, bp, b0, what) { return '<li><span class="qc-t">' + ico + ' ' + esc(name) + '</span><b class="qc-p">' + pct(bp) + '</b>' + (bp !== b0 ? '<span class="qc-base">base ' + pct(b0) + '</span>' : '') + '<span class="qc-w">' + what + '</span></li>'; };
    var h = '<details class="qc-out"><summary>What it can bring home</summary><ul>' +
      (sh ? row('🏆', T.haul, od.haul, base[0], esc(prizeS(code, 'haul')) + esc(roomTxt)) + row('🎒', T.loot, od.loot, base[1], esc(prizeS(code, 'loot')) + esc(roomTxt)) :
      row('🏆', T.haul, od.haul, base[0], esc(prize(code, 'haul')) + ' + 1 ' + esc(favs) + (boostLeft ? ' (this pet can still gain ' + boostLeft + ')' : ' (this pet already has the most stat gains: ' + MIRROR.QUEST_STAT_CAP + ')')) +
      row('🎒', T.loot, od.loot, base[1], esc(prize(code, 'loot')))) +
      row('🕳️', T.empty, od.empty, base[2], 'nothing') + '</ul>';
    h += '<p class="qc-n">Any result: ' + (isFT ? MIRROR.AMBUSH_FT : 1) + ' in ' + MIRROR.AMBUSH_1_IN + ' FUNTRUMP Ambush = a bonus Jackpot Egg' + (isFT ? ' (FUNTRUMP\u2019s badge always)' : ' + FUNTRUMP badge') + '. Always: the ' + esc(Q.badge) + ' and ' + (Q.look.by === 'haul' ? esc(Q.look.name) + ' progress on a ' + esc(T.haul) : esc(Q.look.name) + ' progress') + '. No pet dies on a quest.</p>';
    if (sh) h += '<p class="qc-n qc-sh">💠 Power Shard = +1 to ' + esc(favs) + ' for good, spread across both stats. Up to ' + R.SHARD_CAP + ' per pet, ' + R.SHARD_STAT_MAX + ' in one stat. Shard points count in Power, fights and rankings, and pass to eggs at half strength.</p>';
    if (od.shift) h += '<p class="qc-n">This pet\u2019s boost: +' + pct(od.shift) + ' moved from ' + esc(T.empty) + ' to ' + esc(T.haul) + ' (' + esc(favs) + ' above the Mythic average' + (od.gearPts ? ', ' + esc(Q.slot) + ' gear' : '') + ').</p>';
    else h += '<p class="qc-n">Raise the odds: ' + esc(favs) + ' above the Mythic average, or wear ' + esc(Q.slot) + ' gear.</p>';
    if (code === 'cold') h += '<p class="qc-n">' + esc(eggNote(b)) + '</p>';
    h += '<p class="qc-n">Away ' + fmt(Q.len) + ' blocks (' + hrs(Q.len) + '), then Nap Time ' + fmt(Q.len / 2) + ' blocks (no quests; fights, breeding and feeding are fine).</p></details>';
    return h; }
  function rewardWord(r) { return r.kind === 'gear' ? (r.star ? '★ ' : '') + r.label : r.kind === 'spins' ? r.n + ' saved spin' + (r.n > 1 ? 's' : '') : r.kind === 'egg' ? (r.ambush ? 'FUNTRUMP Ambush Jackpot Egg #' : 'Jackpot Egg #') + r.petId : r.kind === 'stat' ? '+1 ' + (STAT[r.stat] || r.stat) : r.kind === 'shards' ? '💠 ' + shardWord(r.n) + ' (' + Object.keys(r.stats || {}).map(function (k) { return (STAT[k] || k) + ' +' + r.stats[k]; }).join(', ') + ')' : ''; }
  function lastLine(w, p) { var R = V(), H = p && p.questHist; if (!R || !H || !H.length) return ''; var q = H[H.length - 1], Q = R.QUESTS[q.code] || {};
    var got = (q.rewards || []).map(rewardWord).filter(Boolean);
    return '<p class="qc-last"><b>Last quest:</b> ' + esc(Q.name || q.code) + ', ' + esc(R.QUEST_TIERS[q.tier]) + (got.length ? ': ' + esc(got.join(', ')) : ' (nothing this time)') + ' <span class="muted">(home at block ' + fmt(q.end) + ')</span>' + (H.length > 1 ? ' · ' + H.length + ' quests in all' : '') + '</p>'; }
  /* ---- My cooldowns ---- */
  function timers(w, p, b) { var R = V(), out = { breed: null, bWhy: '', quest: null, qWhy: '', left: null };
    var bl = R.breedsLeft ? R.breedsLeft(p, b) : null; if (bl && bl.on) out.left = bl;
    var why = R.breedable ? R.breedable(p, b) : null, cool = R.mgBreedCool ? R.mgBreedCool(p, b) : R.BREED_COOLDOWN;
    if (bl && bl.on && bl.left <= 0) out.bWhy = 'no breeds left';
    else if (!why) out.breed = 0;
    else if (/cooldown/.test(why) && p.lastBreed != null) out.breed = Math.max(0, R.span ? cool - R.span(b, p.lastBreed) : p.lastBreed + cool - b);
    else if (/quest/.test(why) && p.quest) { out.breed = Math.max(0, p.quest.end - b); out.bWhy = 'away on a quest'; }
    else out.bWhy = why;
    if (!R.questOn || !R.questOn(b)) out.qWhy = 'quests not open';
    else if (!R.isMythic(p)) out.qWhy = 'not Mythic';
    else { var I = (window.V2Own && V2Own.questState ? V2Own.questState(p, b) : R.questInfo(w, p, b)) || {}; /* never questInfo per pet: it sorts every look copy */
      if (I.away) { out.quest = I.away.end - b + (R.QUESTS[I.away.code].len / 2); out.qWhy = 'away: ' + I.away.name + ', home in ' + fmt(I.away.left) + ' blocks, then Nap Time'; }
      else if (I.napUntil) { out.quest = I.napUntil - b; out.qWhy = 'Nap Time'; }
      else out.quest = 0; }
    return out; }
  function cell(n, why) { if (n === 0) return '<span class="qc-ok">Ready</span>' + (why ? '<small>' + esc(why) + '</small>' : '');
    if (n == null) return '<span class="qc-no">—</span><small>' + esc(why) + '</small>';
    return '<b>' + fmt(n) + ' blocks</b><small>' + hrs(n) + (why ? ' · ' + esc(why) : '') + '</small>'; }
  /* POOL DIP (Nov 23 2026): pet:dip:ID halves the breed cooldown left, once per cooldown, from ACTIVATE_POOL_DIP_BLOCK. The wallet signs as usual. */
  /* dip-cap (Dec 3 2026 flow audit): a dip only shortens the breed cooldown, so a pet that used every lifetime breed gains nothing from one; DIP ALL used to pay for them. */
  function dipCapWhy(p, b) { var R = V(); if (!R || !R.breedsLeft) return null; var BL = R.breedsLeft(p, b); return BL && BL.on && !(BL.left > 0) ? 'breeding cap reached, a dip can\u2019t help' : null; }
  function dipBtn(w, p, b, t) { var R = V(); if (!R.dipInfo || !(t.breed > 0)) return ''; var I = R.dipInfo(w, p, b); if (!I || !I.on) return '';
    if (I.dipped) return '<small class="qc-dipped">💦 dipped (−' + fmt(p.dipCut || 0) + ' blocks)</small>';
    if (dipPending()[p.id]) return '<small class="qc-dipped">💦 dip waiting to confirm</small>';
    if (I.why || dipCapWhy(p, b)) return ''; return '<button type="button" class="qc-dip" data-dip="' + p.id + '" title="Burn ' + I.cost + ' XCPETS: cooldown ' + fmt(I.left) + ' → ' + fmt(I.after) + ' blocks">🛁 DIP ' + I.cost + '</button>'; }
  /* pets with a pet:dip burn sent but not confirmed yet (sendBlock refuses a second one; the buttons say so before anyone presses) */
  function dipPending() { var o = {}, U = window.V2UI; try { (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []).forEach(function (g) { var m = /^pet:dip:(\d+)$/.exec(String(g)); if (m) o[m[1]] = 1; }); } catch (e) { } return o; }
  /* dipGo(ids, done): the one Pool Dip path (My cooldowns DIP, the pool sheet in js/v2-motel-match.js, Dip all). Every pet is judged again with
   * dipInfo at the next block; the burns go through V2UI.confirmPlans (sendBlock pre-sign checks, price at the next block). After signing, the pet
   * cannonballs into Gooby's pool (V2Motel.splash). */
  function dipGo(ids, done) { ids = [].concat(ids).map(Number); var R = V(), U = window.V2UI, w = world(); if (!R || !R.dipInfo || !U || !U.confirmPlans || !w || !w.byId) return; var b = tip() + 1, pd = dipPending(), plans = [], bad = [];
    ids.forEach(function (id) { var p = w.byId[id], I = p ? R.dipInfo(w, p, b) : null; if (p && p.owner !== (U.ME || me())) { bad.push('#' + id + ' is not your pet'); return; } if (pd[id]) { bad.push('#' + id + ' already has a dip waiting to confirm'); return; } var cw = I && !I.why && dipCapWhy(p, b); if (!I || I.why || cw) { bad.push('#' + id + ': ' + ((I && I.why) || cw || 'not found')); return; }
      plans.push({ tag: I.tag, amount: R.DIP_COST, petIds: [id], label: 'Dip #' + id + ': cooldown ' + fmt(I.left) + ' → ' + fmt(I.after) + ' blocks' }); });
    if (!plans.length) { if (U.toast) U.toast('🛁 ' + (bad[0] || 'no pet to dip')); return; }
    var first = w.byId[plans[0].petIds[0]], n = plans.length;
    U.confirmPlans(n === 1 ? '🛁 Pool Dip #' + plans[0].petIds[0] : '🛁 Pool Dip × ' + n + ' pets', plans, function () { if (U.toast) U.toast('🛁 Splash! ' + (n === 1 ? '#' + first.id + ' dips' : n + ' pets dip') + ' when the burn confirms.'); if (window.V2Motel && V2Motel.splash) try { V2Motel.splash(first); } catch (e) { } if (done) done(); }); }
  /* MY COOLDOWNS, Evan's list (Dec 10 2026, Evan via Jake: "not display discards ... a sort option for dip eligible only ... cant sort by cooldown
   * time remaining highest / lowest ... if a pet has never bred it doesnt need to show up on that list at all ... the species type (or thumbnail pic)").
   * Root causes: (1) the rows came from ownerPets + isLiving, which keeps every kind of discard; V2Own.kept is the one "pets you still deal with" list
   * (on-chain discards, discard burns confirming, this browser's Discard pile all left out). (2) Every order was "soonest" with Ready (0) on top, so
   * on a big wallet the 25 rows shown were all Ready pets and no order put the most (or least) cooldown left first. Breed cooldown orders now
   * rank only pets that are resting, Ready pets after them. (3) "Dip eligible" reads the pool sheet's own list (V2Matchmaker.dipRows), so the
   * filter, the pool's DIP ALL and the 🛁 line under Gooby's picks always name the same pets. Display only: no rule changes. */
  var SORTS = { either: 'Soonest ready (breed or quest)', breed: 'Soonest breed-ready', cdLow: 'Breed cooldown: least time left', cdHigh: 'Breed cooldown: most time left', quest: 'Soonest quest-ready', rare: 'Rarest first', species: 'Species A-Z', id: 'Pet number' };
  var SHOWS = { bred: 'Pets that have bred', rest: 'Resting (on breed cooldown)', dip: '🛁 Dip eligible now', quest: 'Mythics (quest timers)', all: 'Every pet' };
  var st = { sort: 'either', show: 'bred', more: false }, lastKey = '', jumped = false;
  try { var sv = localStorage.getItem('xcpets-cooldowns-sort'); if (SORTS[sv]) st.sort = sv; var sw = localStorage.getItem('xcpets-cooldowns-show'); if (SHOWS[sw]) st.show = sw; } catch (e) {}
  function key(t, k) { var x = k === 'either' ? [t.breed, t.quest].filter(function (v) { return v != null; }) : [t[k]]; x = x.filter(function (v) { return v != null; }); return x.length ? Math.min.apply(null, x) : Infinity; }
  /* breed cooldown orders: resting pets (time left > 0) first, by time left; then Ready; then pets that can't breed. dir 1 = least first, -1 = most first */
  function cdCmp(x, y, dir) { var a = x.t.breed, c = y.t.breed, ga = a > 0 ? 0 : a === 0 ? 1 : 2, gc = c > 0 ? 0 : c === 0 ? 1 : 2; return ga - gc || (ga === 0 ? dir * (a - c) : 0); }
  function spName(p) { var R = V(); try { return R.petSpeciesLabel ? R.petSpeciesLabel(p) : p.species || ''; } catch (e) { return p.species || ''; } }
  function rareWord(p) { var F = window.XcFind; return F ? F.rankLabel(F.rank(p)) : ['Common', 'Uncommon', 'Rare', 'Legendary'][p.tier] || ''; }
  function hasBred(p, t) { return p.lastBreed != null || !!(t.left && t.left.used > 0); }
  /* the pool sheet's own list (js/v2-motel-match.js dipRows: memoized per wallet stamp and block); 'go' = a DIP button there */
  function dipGoIds(w, b) { var M = window.V2Matchmaker, o = {}; if (M && M.dipRows) { var rows = M.dipRows(w); if (Array.isArray(rows)) rows.forEach(function (r) { if (r.st === 'go') o[r.p.id] = 1; }); return o; }
    return null; }
  function cmp(x, y) { var s = st.sort, F = window.XcFind;
    if (s === 'id') return x.p.id - y.p.id;
    if (s === 'cdLow' || s === 'cdHigh') return cdCmp(x, y, s === 'cdLow' ? 1 : -1) || x.p.id - y.p.id;
    if (s === 'rare') return F ? F.rarer(x.p, y.p) : (y.p.tier || 0) - (x.p.tier || 0) || x.p.id - y.p.id;
    if (s === 'species') return (x.sp < y.sp ? -1 : x.sp > y.sp ? 1 : 0) || cdCmp(x, y, 1) || x.p.id - y.p.id;
    return key(x.t, s) - key(y.t, s) || x.p.id - y.p.id; }
  var ALL_MAX = 500, PAGE = 25;
  function paint(force) { var R = V(), w = world(), host = $('breedPanel'); if (!R || !w || !w.pets || !host) return; var b = tip() + 1, a = me();
    var k = [w.tip, b, a, window.V2Own && V2Own.stamp ? V2Own.stamp(w, a) : (w.pets || []).length, st.sort, st.show, st.more, Object.keys(dipPending()).join(',')].join('|'); /* tap-robot-1204: the list also follows a world that fills in at the same block (it stayed on the half-loaded wallet: 195 pets, Sort re-chosen showed 29,350) */ if (!force && k === lastKey && $('myCooldowns')) return;
    var open = document.activeElement; if (!force && open && open.id && /^qc(Sort|Show)$/.test(open.id) && $('myCooldowns')) return; /* never swap a box out from under a player who is choosing (the 3 s repaint closed the list on phones) */ lastKey = k;
    var el = $('myCooldowns'); if (!el) { el = document.createElement('div'); el.id = 'myCooldowns'; el.className = 'qc-cool'; var at = $('motelBook') || $('motelDesk'); if (at && at.parentNode) at.parentNode.insertBefore(el, at.nextSibling); else host.appendChild(el); }
    var h = '<h3 class="qc-h">⏱️ My cooldowns</h3>';
    if (!a) { el.innerHTML = h + '<p class="small muted">Connect a wallet to see when each of your pets can breed or quest again.</p>'; return; }
    var kept = V2Own.kept ? V2Own.kept(w, a) : V2Own.ownerPets(w, a).filter(function (p) { return V2Own.isLiving(p, a) && !V2Own.discarded(p, a, V2Own.eatOpts(a)); });
    var pets = kept.map(function (p) { return { p: p, t: timers(w, p, b) }; });
    if (!pets.length) { el.innerHTML = h + '<p class="small muted">No living pets in this wallet (discarded pets are left out). <a href="play.html">🥚 Hatch a pet</a></p>'; return; }
    var nB = pets.filter(function (r) { return r.t.breed === 0; }).length, nQ = pets.filter(function (r) { return r.t.quest === 0; }).length;
    var dg = st.show === 'dip' ? (dipGoIds(w, b) || {}) : null, pd = dipPending();
    var list = pets.filter(function (r) { var p = r.p, t = r.t;
      if (st.show === 'bred') return hasBred(p, t);
      if (st.show === 'rest') return t.breed > 0 && !t.bWhy;
      if (st.show === 'dip') return !!dg[p.id] && !pd[p.id];
      if (st.show === 'quest') return R.isMythic(p);
      return true; });
    list.forEach(function (r) { r.sp = spName(r.p).toLowerCase(); });
    list.sort(cmp);
    var show = list.slice(0, st.more ? ALL_MAX : PAGE), dipCost = R.DIP_COST;
    var opt = function (O, cur) { return Object.keys(O).map(function (s) { return '<option value="' + s + '"' + (s === cur ? ' selected' : '') + '>' + O[s] + '</option>'; }).join(''); };
    var arrow = st.sort === 'cdHigh' ? ' ▼' : st.sort === 'cdLow' ? ' ▲' : '';
    h += '<p class="small">' + fmt(pets.length) + ' pets · <b>' + fmt(nB) + '</b> can breed now · <b>' + fmt(nQ) + '</b> can quest now. Block ' + fmt(b - 1) + '; 6 blocks is about an hour.</p>' +
      '<div class="qc-bar"><label class="small">Show: <select id="qcShow">' + opt(SHOWS, st.show) + '</select></label> <label class="small">Sort: <select id="qcSort">' + opt(SORTS, st.sort) + '</select></label></div>';
    if (!list.length) { var none = { bred: 'None of your pets has bred yet. Pets show here after their first breed.', rest: 'No pet is resting after a breed right now.', dip: 'No pet can take a dip right now: a dip needs a pet resting after a breed, one dip per cooldown.', quest: 'No Mythic pets in this wallet.', all: '' }[st.show];
      el.innerHTML = h + '<p class="small muted">' + esc(none) + '</p>'; bind(el); return; }
    if (st.show === 'dip' && dipCost) h += '<p class="small">🛁 ' + fmt(list.length) + ' pet' + (list.length === 1 ? '' : 's') + ' can dip, ' + dipCost + ' XCPETS each. A dip cuts the cooldown left in half.</p>';
    h += '<div class="qc-wrap"><table class="qc-tab"><thead><tr><th>Pet</th><th><button type="button" class="qc-th" id="qcCd" title="Sort by breed cooldown left (tap again to flip)">Breed' + arrow + '</button></th><th>Breeds left</th><th>Quest</th></tr></thead><tbody>' + show.map(function (r, i) { var p = r.p, t = r.t;
        return '<tr><td class="qc-pet"><canvas width="32" height="32" data-qc="' + i + '" aria-hidden="true"></canvas><span><a href="pet.html?id=' + p.id + '">#' + p.id + ' ' + esc(p.name || '') + '</a>' + (R.isMythic(p) ? ' <span class="qc-m">MYTHIC</span>' : '') + '<small>' + esc(spName(p)) + (R.isMythic(p) ? '' : ' · ' + esc(rareWord(p))) + '</small></span></td><td>' + cell(t.breed, t.bWhy) + dipBtn(w, p, b, t) + '</td><td>' + (t.left ? t.left.left + ' of ' + t.left.cap : '—') + '</td><td>' + cell(t.quest, t.qWhy) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var hidN = st.show === 'all' ? 0 : pets.length - list.length;
    h += '<p class="small muted">Showing ' + fmt(show.length) + ' of ' + fmt(list.length) + (st.show === 'all' ? ' pets' : ' (' + SHOWS[st.show].replace(/^🛁 /, '').toLowerCase() + ')') + (hidN ? '; ' + fmt(hidN) + ' other pets hidden by Show' : '') + '. Discarded pets are never listed.' + (st.more && list.length > ALL_MAX ? ' Change Sort to see others.' : '') + '</p>' +
      (list.length > PAGE ? '<button type="button" class="q" id="qcAll">' + (st.more ? 'Show only the first ' + PAGE : 'Show ' + (list.length > ALL_MAX ? 'the first ' + fmt(ALL_MAX) : 'all ' + fmt(list.length))) + '</button>' : '');
    el.innerHTML = h;
    var M = window.V2Matchmaker; Array.prototype.forEach.call(el.querySelectorAll('canvas[data-qc]'), function (c) { var r = show[+c.getAttribute('data-qc')]; if (r && M && M.sprite) M.sprite(c, r.p, w); });
    if (!jumped && location.hash === '#myCooldowns') { jumped = true; el.scrollIntoView({ block: 'start' }); } /* from the Today card's "ready now" line on play.html */
    bind(el); }
  function bind(el) {
    var s = /** @type {HTMLSelectElement} */ ($('qcSort')); if (s) s.onchange = function () { st.sort = s.value; st.more = false; try { localStorage.setItem('xcpets-cooldowns-sort', st.sort); } catch (e) {} s.blur(); paint(true); };
    var f = /** @type {HTMLSelectElement} */ ($('qcShow')); if (f) f.onchange = function () { st.show = f.value; st.more = false; try { localStorage.setItem('xcpets-cooldowns-show', st.show); } catch (e) {} f.blur(); paint(true); };
    var c = $('qcCd'); if (c) c.onclick = function () { st.sort = st.sort === 'cdHigh' ? 'cdLow' : 'cdHigh'; try { localStorage.setItem('xcpets-cooldowns-sort', st.sort); } catch (e) {} paint(true); };
    var m = $('qcAll'); if (m) m.onclick = function () { st.more = !st.more; paint(true); };
    Array.prototype.forEach.call(el.querySelectorAll('.qc-dip'), function (d) { d.onclick = function () { dipGo(+d.getAttribute('data-dip')); }; }); }
  function css() { if ($('qcCss') || !document.head) return; var s = document.createElement('style'); s.id = 'qcCss'; s.textContent =
    '.qc-dip{display:block;margin-top:4px;min-height:36px;padding:6px 8px;font:9px/1.3 "Press Start 2P",monospace;background:#4fe0ff;color:#06202a;border:2px solid #1a0d1f;border-radius:6px;box-shadow:2px 2px 0 #1a0d1f;cursor:pointer}.qc-dip:active{transform:translate(1px,1px);box-shadow:1px 1px 0 #1a0d1f}.qc-dipped{display:block;color:#1e90c8;font-weight:700}' +
    '.qc-out{margin-top:6px;font-size:12px;line-height:1.4}.qc-out summary{cursor:pointer;font-weight:700}.qc-out ul{list-style:none;margin:6px 0;padding:0}' +
    '.qc-out li{display:grid;grid-template-columns:1fr auto;gap:0 6px;padding:4px 0;border-top:1px dashed rgba(0,0,0,.25)}.qc-out .qc-p{text-align:right}.qc-out .qc-base{grid-column:2;text-align:right;font-size:10px;opacity:.7}.qc-out .qc-w{grid-column:1/3;font-size:11px}' +
    '.pc-q .qc-out{grid-column:1/-1;grid-row:3}.pc-q:has(.ip-why) .qc-out{grid-column:2/-1}.pc-q:has(.qc-out) .ip-why{grid-column:1;grid-row:3;align-self:start;margin-top:6px}.qc-n{margin:4px 0;font-size:11px}.qc-last{margin:6px 0;font-size:12px}' +
    '.qc-sh{background:rgba(79,157,255,.12);padding:3px 5px;border-left:3px solid #4f9dff}.qc-cool{margin:14px 0;padding:10px;border:3px solid #1a0d1f;background:#fff4d6;color:#2b1928;box-shadow:4px 4px 0 #1a0d1f}.qc-h{margin:0 0 6px;font-family:"Press Start 2P",monospace;font-size:12px}' +
    '.qc-wrap{overflow-x:auto;margin:8px 0}.qc-tab{border-collapse:collapse;width:100%;font-size:12px}.qc-tab th,.qc-tab td{border-bottom:1px solid rgba(0,0,0,.2);padding:5px 6px;text-align:left;vertical-align:top}' +
    '.qc-tab td small{display:block;font-size:10px;opacity:.75}.qc-tab a{color:inherit;font-weight:700}.qc-ok{color:#11772a;font-weight:700}.qc-no{opacity:.6}.qc-m{font-size:9px;background:#1a0d1f;color:#ffd84a;padding:1px 3px}' +
    '.qc-bar{display:flex;flex-wrap:wrap;gap:6px 12px;margin:4px 0}.qc-bar select{min-height:32px;font-size:12px}.qc-pet{display:flex;gap:6px;align-items:flex-start}.qc-pet canvas{width:32px;height:32px;flex:none;image-rendering:pixelated}' +
    '.qc-th{all:unset;cursor:pointer;font-weight:700;text-decoration:underline dotted}.qc-th:focus-visible{outline:2px solid #4fe0ff}' +
    '@media (max-width:480px){.qc-tab th:nth-child(3),.qc-tab td:nth-child(3){display:none}.qc-tab{font-size:11px}}';
    document.head.appendChild(s); }
  css();
  /* short prize words for the pet card's quest row (place audit Dec 3 2026): the long text stays in outcomes() */
  function headline(code, b) { var short = { spam: ['2 gear', '1 gear'], kek: ['2 rare gear', '1 rare gear'], mine: ['2 gold gear', '1 gold gear'], wiz: ['6 spins', '3 spins'], cold: ['Jackpot Egg', '1 spin'] }[code];
    if (!short) return null; var R = V(); if (shardsOn(b)) { var n = R.QUEST_SHARDS[code]; return { haul: short[0] + ' + ' + n[0] + '\ud83d\udca0', loot: (code === 'cold' ? '' : short[1] + ' + ') + n[1] + '\ud83d\udca0' }; }
    return { haul: short[0], loot: short[1] }; }
  window.V2QuestClarity = { headline: headline, dipCapWhy: dipCapWhy, outcomes: outcomes, lastLine: lastLine, timers: timers, paint: paint, dipGo: dipGo, dipPending: dipPending, MIRROR: MIRROR };
  if (document.body && $('breedPanel')) { setTimeout(paint, 600); setInterval(paint, 3000); }
})();
