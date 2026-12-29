/* XCPETS Pantry (prepaid meals; owner Jake Nov 22 2026: "prepay is cool", picked "Only pets the player picks").
 * UI only. The rule lives in js/v2-rules.js (ACTIVATE_PANTRY_BLOCK, pet:pantry / pet:pp / pet:px). While the gate is null this panel stays hidden
 * (?pantry=preview shows it read-only for screenshots). The site never signs: Save opens the usual sign sheet (V2UI.confirmPlans).
 * On Play, under the Today card:
 *   - one line: balance, pets on the list, how long it lasts, when the next serving is;
 *   - Open: put XCPETS in (quick chips or any amount) and pick pets with the shared big picker (js/v2-pick.js):
 *   - Autopay (Dec 7 2026): every feed sheet offers the Pantry for the pets it feeds (cfNote below), so the Feed button is the one way in;
 *     shelves "On the list", "Hungry now", "All my pets". Tapping a card marks it to go on (➕) or come off (➖); one Save burn does it all.
 * At the first block of every game day the pantry feeds the listed pets that are hungry, hungriest first, while the balance pays. */
(function () {
  'use strict';
  var d = document, $ = function (id) { return d.getElementById(id); }, U = function () { return window.V2UI; }, V = function () { return window.V2Rules; };
  var PREVIEW = /[?&]pantry=preview/.test(location.search), CHIPS = [500, 2000, 10000];
  var st = { open: false, shelf: 'list', add: new Set(), del: new Set(), amount: '', pk: {}, seen: '' };
  function fmt(n) { n = Number(n) || 0; return n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 1 || n === 0 ? 2 : 8 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function css() { if ($('ppCss')) return; var s = d.createElement('style'); s.id = 'ppCss'; s.textContent =
    '#pantryCard{margin:10px auto;max-width:980px;border:3px solid #2b2b2b;box-shadow:4px 4px 0 #2b2b2b;border-radius:10px;padding:12px;background:#fff7e0;color:#2b2b2b}' +
    '#pantryCard h3{margin:0 0 6px;font:13px/1.5 "Press Start 2P",monospace}#pantryCard .pp-line{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;font-size:14px}' +
    '#pantryCard .pp-line b{font-weight:800}#pantryCard .pp-open{margin-left:auto;font:11px "Press Start 2P",monospace;padding:10px 12px;border:3px solid #2b2b2b;border-radius:10px;background:#ffe27a;color:#2b2b2b;box-shadow:0 3px 0 #2b2b2b;cursor:pointer;min-height:44px}' +
    '#pantryCard .pp-warn{color:#a3261b;font-weight:700}#pantryCard .pp-help{font-size:13px;margin:8px 0;opacity:.85}' +
    '#pantryCard .pp-fill{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}#pantryCard .pp-fill input{width:130px;min-height:44px;font:inherit;font-weight:700;padding:0 8px;border:2px solid #2b2b2b;border-radius:8px}' +
    '#pantryCard .pp-chip{min-height:44px;padding:0 12px;font:inherit;font-weight:700;border:2px solid #2b2b2b;border-radius:22px;background:#fff;cursor:pointer}#pantryCard .pp-chip.on{background:#3ddc84}' +
    '#pantryCard .pp-save{display:block;width:100%;margin-top:10px;min-height:48px;font:12px/1.5 "Press Start 2P",monospace;border:3px solid #2b2b2b;border-radius:10px;background:#3ddc84;color:#04130a;box-shadow:0 4px 0 #2b2b2b;cursor:pointer}' +
    '#pantryCard .pp-save[disabled]{opacity:.5;cursor:default}#pantryCard .pp-sum{font-size:13px;margin-top:6px;text-align:center}#pantryCard .pp-all{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:8px 0}' +
    '@media (max-width:520px){#pantryCard .pp-open{margin-left:0;width:100%}}';
    d.head.appendChild(s); }
  function ctx() { var u = U(), v = V(); if (!u || !v || !v.pantryGate || !u.world) return null; var w = u.world(); if (!w || !u.ME) return null;
    var tip = (u.S && u.S().tip) || w.tip || 0, nb = tip + 1, gate = v.pantryGate(); return { u: u, v: v, w: w, me: u.ME, nb: nb, gate: gate, live: gate != null && nb >= gate }; }
  function blocksTo(b, nb) { var n = Math.max(0, b - nb + 1), h = Math.round(n * 10 / 60); return n + ' block' + (n === 1 ? '' : 's') + (h >= 1 ? ' (~' + h + 'h)' : ''); }
  function info(c) { var I = c.v.pantryInfo(c.w, c.me, c.nb); return I || { on: false, bal: 0, ids: [], eat: [], daily: 0, days: null, nextFeed: c.v.dayStart ? c.v.dayStart((c.v.day ? c.v.day(c.nb) : Math.floor(c.nb / 144)) + 1) : null, meals: 0, spent: 0, last: null }; }
  /* empty state (Dec 4 2026, better-center plan step 4): a wallet with no living pet saw "Open the pantry" and an empty picker. It now says
   * what to do first. First living pet ends the walk, so a big wallet pays one step. */
  function noPets(c) { var O = window.V2Own; if (!O || !O.ownerPets) return false; var P = O.ownerPets(c.w, c.me); for (var i = 0; i < P.length; i++) if (O.isLiving(P[i], c.me)) return false; return true; }
  function line(c, I) { var n = I.ids.length;
    if (!c.live) return c.gate == null ? 'Preview: the Pantry opens when the rule goes live.' : 'The Pantry opens at block ' + fmt(c.gate) + ' (' + blocksTo(c.gate, c.nb) + ').';
    if (!n && !(I.bal > 0)) return 'Prepay meals and the pantry feeds the pets you pick at the start of every game day. No more daily feeding burns.';
    return '<span>💰 <b>' + fmt(I.bal) + '</b> XCPETS</span><span>🐾 <b>' + fmt(n) + '</b> pet' + (n === 1 ? '' : 's') + ' on the list</span>' +
      (!n ? '' : I.daily > 0 ? '<span>🍽️ ~' + fmt(I.daily) + ' a day · ' + (I.days >= 1 ? 'lasts ~<b>' + I.days + '</b> day' + (I.days === 1 ? '' : 's') : '<span class="pp-warn">not enough for the next serving</span>') + '</span>' : '<span>🍽️ nobody on the list is hungry</span>') +
      (I.nextFeed ? '<span>⏰ next serving in ' + blocksTo(I.nextFeed, c.nb) + '</span>' : '') + nowBtn(c) +
      (I.last && I.last.short ? '<span class="pp-warn">' + I.last.short + ' pet' + (I.last.short === 1 ? '' : 's') + ' went without last time: top up</span>' : '') +
      /* stranded (Dec 6 2026, playthrough audit: 3,592 XCPETS in a pantry with nobody on its list): one line and the button that opens the picker on Hungry now */
      (!n && I.bal > 0 && !st.open ? '<span class="pp-warn">💤 Nobody is on the list, so these XCPETS feed no one.</span><button type="button" class="pp-open" data-pp="pick">🐾 Pick pets to feed</button>' : '') +
      starveLine(c, I) + unsavedLine(); }
  /* STARVING, NOT LISTED (Dec 20 2026, a player: "came back to find all of my pets dead ... all the XCPETS are unused in the pantry. none of the
   * pets i put in there actually ate"). The Pantry feeds only listed pets; 18 wallets held ~2.06M XCPETS with nobody listed while their pets
   * starved, and nothing said so. offList(c, I): this wallet's pets that starve unless fed (V2Own.riskList: never a discarded pet), the Pantry
   * could feed (canEat), and that are not on the list or marked to go on. One line + the button that opens the picker on them. */
  function offList(c, I) { var O = window.V2Own; if (!O || !O.riskList || !(I.bal > 0)) return []; var on = new Set(I.ids), out = [];
    var sv = saves(c); O.riskList(c.w, c.me).forEach(function (p) { if (!on.has(p.id) && !st.add.has(p.id) && canEat(c.v, c.w, p, c.me, c.nb) && !(sv && paid(p))) out.push(p.id); }); return out; }
  /* PANTRY SAVES (rules, Jake Dec 20 2026, ACTIVATE_PANTRY_SAVE_BLOCK): from the gate the Pantry also feeds a starving unlisted pet that has had a
   * paid meal, so only the others (e.g. egg-box hatchlings with just the free hatch meal) are "won't feed" here. */
  function saves(c) { return !!(c.v.pantrySaveOn && c.v.pantrySaveOn(c.nb)); }
  function paid(p) { for (var k in (p.feedDays || {})) return true; return false; }
  function starveLine(c, I) { var ids = offList(c, I), k = ids.length; if (!k) return '';
    return '<span class="pp-warn" data-pp-starve="' + k + '">⚠️ ' + fmt(k) + ' of your pets ' + (k === 1 ? 'is' : 'are') + ' starving and the Pantry won\'t feed ' + (k === 1 ? 'it' : 'them') + ': ' + (k === 1 ? 'it isn\'t' : 'they aren\'t') + ' on the list.</span>' +
      '<button type="button" class="pp-open" data-pp="starve">🐾 Put ' + (k === 1 ? 'it' : 'them') + ' on the list</button>'; }
  /* picks live only in this page until a Save burn confirms: say so on the card's line, open or closed (Autopay marks pets here too) */
  function unsavedLine() { var a = st.add.size, r = st.del.size; if (!a && !r) return '';
    return '<span class="pp-warn" data-pp-unsaved="1">✋ ' + (a ? fmt(a) + ' pet' + (a === 1 ? '' : 's') + ' marked to go on' : '') + (a && r ? ', ' : '') + (r ? fmt(r) + ' to come off' : '') + ': not saved yet. Nothing changes until you press Save and sign.</span>'; }
  /** needs(c): the Pantry needs the player (Play's Today tab shows a badge): Pantry XCPETS while starving pets are off the list, or unsaved picks. */
  function needs(c) { c = c || ctx(); if (!c || !c.live) return 0; var I = info(c); return offList(c, I).length + st.add.size + st.del.size; }
  /* FEED MY LIST NOW (Jake Dec 10 2026, "Saved list + feed by kind"): one burn (pet:pf) feeds every hungry pet on the list right away, paid from
   * that burn, however scattered the pets are. The plan comes from the rules (V2Rules.feedKindNow: the same pets and meals the burn will feed). */
  function nowPlan(c) { var v = c.v; if (!v.feedKindOn || !v.feedKindOn(c.nb) || !v.feedKindNow || (v.placesPartial && v.placesPartial(c.w))) return null;
    var pend = (window.V2Mock && V2Mock.myPending ? V2Mock.myPending(c.me) : []).map(function (e) { return v.parseTag(e.tag); }).filter(Boolean);
    try { return v.feedKindNow(V2Own.dayView ? V2Own.dayView(c.w, c.me, c.nb) : c.w, c.me, 'list', c.nb, pend); } /* DAY-START PANTRY (Dec 29 2026): plan on the world the burn lands in (js/v2-own.js) */ catch (e) { return null; } }
  function nowBtn(c) { var P = nowPlan(c); if (!P) return ''; var n = P.petIds.length;
    return '<button type="button" class="pp-open" data-pp="feednow" title="Feed the hungry pets on your list now, in one burn">🍽️ Feed my list now (' + fmt(n) + ' pet' + (n === 1 ? '' : 's') + ' · ' + fmt(P.amount) + ')</button>'; }
  /* the picker's lists: my pets the pantry can feed (the eater list the tags count over), newest-hungry first */
  /* canEat(v, w, p, me, b): will the Pantry ever feed this pet? The SAME test as the rules' pantryEats/pantryInfo (js/v2-rules.js): not a zombie,
   * not dead or discarded on chain, not a Mythic (Mythics don't take normal meals), not away on a quest, and still mine. Nov 24 2026: the picker
   * used to offer every pet of the tag list, zombies and Mythics too, which then never ate. tools/pantry-interactions-test.js checks the two agree. */
  function canEat(v, w, p, me, b) { if (!p || p.community || p.released || p.owner !== me || p.dead || p.ascended || p.mythicCare || p.stage === 5) return false;
    if (v.isZ && v.isZ(p)) return false; if (V2Own.onChain(p, me) && (!v.hdOn || v.hdOn(b))) return false;
    if (v.questOn && v.questAway && v.questOn(b) && v.questAway(p, b)) return false; return true; }
  function lists(c, I) { var on = new Set(I.ids), eat = new Set(I.eat), ok = new Set(); /* canEat once per pet (Dec 5 2026: three calls a pet made Open slow on giant wallets) */
    var ref = (c.v.refList ? c.v.refList(c.w, c.me, c.w.tip, c.nb) : []).filter(function (p) { if (canEat(c.v, c.w, p, c.me, c.nb)) { ok.add(p.id); return true; } return on.has(p.id); });
    var item = function (p) { var listed = on.has(p.id), add = st.add.has(p.id), del = st.del.has(p.id), will = (listed && !del) || add;
      return { p: p, key: p.id, tag: add ? '➕ goes on' : del ? '➖ comes off' : listed ? '🥫 on the list' : '', tagMe: will, line: !ok.has(p.id) ? 'can\'t eat from the pantry: take it off' : eat.has(p.id) ? 'eats next serving' : p.hungry ? 'hungry' : '' }; };
    /* Add all (Jake Dec 5 2026, "Can it feed all hungry?"): canAll / canHungry = pets one tap puts on the list. Only pets the Pantry will really
     * feed (canEat) and never a discarded pet of any kind (V2Own.discarded: on chain, still confirming or this browser's pile; Jake Dec 4 2026:
     * discarded pets never show in hungry counts or to-dos), so the Hungry now shelf leaves them out too. */
    var dz = { set: V2Own.pileIds(c.me), pend: V2Own.pendingHd() };
    var L = { list: [], hungry: [], all: [], canAll: [], canHungry: [] }; ref.forEach(function (p) { var x = item(p); L.all.push(x); if (on.has(p.id) || st.add.has(p.id)) { L.list.push(x); return; }
      if (!ok.has(p.id) || V2Own.discarded(p, c.me, dz)) return; L.canAll.push(p.id); if (p.hungry) { L.hungry.push(x); L.canHungry.push(p.id); } });
    return L; }
  /* room(c, I): how many XCPETS the list (after this Save's adds and removals) can still eat before every pet on it reaches Mythic care and
   * stops eating, at today's meal price (Dec 4 2026 flow audit: a deposit could be far more than the listed pets will ever eat, and Pantry
   * XCPETS can't be taken back out). Same meals as the rules: V.mealFor / V.mealCost per pet, up to 400 meals each. Display only. */
  var roomMemo = { key: '', v: null };
  function room(c, I) { var v = c.v; if (!v.mealFor || !v.mealCost) return null; var ids = I.ids.filter(function (id) { return !st.del.has(id); }).concat(Array.from(st.add));
    var key = c.nb + '|' + c.me + '|' + ids.join(','); if (roomMemo.key === key) return roomMemo.v; var tot = 0;
    ids.forEach(function (id) { var p = c.w.byId && c.w.byId[id]; if (!canEat(v, c.w, p, c.me, c.nb)) return; var th = v.petThresholds ? v.petThresholds(c.w, p, c.nb) : undefined, care = Number(p.care) || 0;
      for (var k = 0; k < 400; k++) { var m = v.mealFor(care, p.species, c.nb, th); if (!(m > 0)) break; tot += Number(v.mealCost(c.w, p, m, c.nb)) || 0; care += m; } });
    roomMemo = { key: key, v: Math.round(tot * 100) / 100 }; return roomMemo.v; }
  function roomNote(c, I) { var amt = Number(st.amount) || 0; if (!(amt > 0)) return ''; var R = room(c, I); if (R == null) return ''; var left = Math.max(0, R - I.bal);
    if (amt > 0 && I.bal + amt > R + 0.5) return '<p class="pp-help pp-warn">⚠️ The pets on your list can eat about ' + fmt(Math.ceil(left)) + ' XCPETS more before they all reach Mythic care and stop eating. ' +
      'About ' + fmt(Math.floor(I.bal + amt - R)) + ' of this would sit in the pantry until you list more pets (pantry XCPETS can\'t be taken back out).' + (left >= 1 ? ' <button type="button" class="pp-chip" data-ppamt="' + Math.ceil(left) + '">Add just ' + fmt(Math.ceil(left)) + '</button>' : '') + '</p>';
    return ''; }
  /* after(c, I): the list as Save would leave it, priced by the rules' own pantryInfo (same meal prices, same skips) on a stand-in world whose
   * only change is this wallet's list. Remembered per change so a tap on a giant wallet prices once. */
  var aft = { k: null, v: null };
  function after(c, I) { var k = [c.nb, c.me, I.bal, I.ids.length, I.daily, st.add.size, st.del.size, st.ver].join('|'); if (aft.k === k) return aft.v;
    var ids = I.ids.filter(function (id) { return !st.del.has(id); }); var had = new Set(I.ids); st.add.forEach(function (id) { if (!had.has(id)) ids.push(id); });
    var P0 = (c.w.pantry && c.w.pantry[c.me]) || { bal: 0, paid: 0, spent: 0, meals: 0, last: null }, W = Object.create(c.w), pan = Object.assign({}, c.w.pantry || {});
    pan[c.me] = Object.assign({}, P0, { ids: ids }); W.pantry = pan; var R = null; try { R = c.v.pantryInfo(W, c.me, c.nb); } catch (e) { R = null; }
    aft = { k: k, v: R && { n: ids.length, daily: R.daily, bal: r8(I.bal + (Number(st.amount) || 0)) } }; return aft.v; }
  function r8(x) { return Math.round(x * 1e8) / 1e8; }
  function allHtml(c, I, L) { var h = '<div class="pp-all">';
    if (L.canHungry.length) h += '<button type="button" class="pp-chip" data-ppall="hungry">➕ Add all hungry (' + fmt(L.canHungry.length) + ')</button>';
    if (L.canAll.length) h += '<button type="button" class="pp-chip" data-ppall="all">➕ Add all (' + fmt(L.canAll.length) + ')</button>';
    if (st.add.size || st.del.size) h += '<button type="button" class="pp-chip" data-ppall="clear">↩ Clear picks</button>';
    h += '</div>'; var A = (st.add.size || st.del.size || Number(st.amount) > 0) ? after(c, I) : null;
    if (A) { var days = A.daily > 0 ? Math.floor((A.bal + 1e-9) / A.daily) : null;
      h += '<p class="pp-sum">After saving: <b>' + fmt(A.n) + '</b> pet' + (A.n === 1 ? '' : 's') + ' on the list' + (A.daily > 0 ? ', about <b>' + fmt(A.daily) + '</b> XCPETS a day at today\'s meal price. ' +
        (days >= 1 ? 'Your ' + fmt(A.bal) + ' XCPETS lasts ~<b>' + days + '</b> day' + (days === 1 ? '' : 's') + '.' : '<span class="pp-warn">Your ' + fmt(A.bal) + ' XCPETS doesn\'t cover one day: pets it can\'t pay for wait, hungriest eat first.</span>') : '. Nobody on it needs a meal right now.') + '</p>'; }
    return h; }
  function full(c) { return !c.w._view || c.w._full; } /* pet:pp counts places in the full list of your pets: wait until every page is in */
  function paint() { var c = ctx(), box = $('pantryCard'); var sp = d.querySelector('[data-split]'); if (!c || (c.gate == null && !PREVIEW) || window.XcpPractice || (sp && sp.getAttribute('data-split') !== 'play')) { /* Play page only: the place pages share the template */ if (box) box.style.display = 'none'; return; }
    var host = $('todayCard') || d.querySelector('main'); if (!host) return; css();
    if (!box) { box = d.createElement('section'); box.id = 'pantryCard'; box.setAttribute('aria-label', 'Pantry'); if (window.XcpTopStrip && XcpTopStrip.mountMain(box, 20)) { /* smooth: reserved top box, right under Today */ } else if (host.id === 'todayCard') host.parentNode.insertBefore(box, host.nextSibling); else host.insertBefore(box, host.firstChild); }
    box.style.display = ''; var I = info(c); st.listN = I.ids.length; var none = c.live && full(c) && !I.ids.length && !(I.bal > 0) && noPets(c), key = [c.nb, c.me, I.bal, I.ids.length, I.daily, st.open, st.shelf, st.add.size, st.del.size, st.amount, full(c), none].join('|');
    if (key === st.seen && box.firstChild) return; st.seen = key;
    if (none) { box.innerHTML = '<h3>🥫 Pantry: prepaid meals</h3><div class="pp-line">🥚 No pets to feed yet. Hatch an egg first: once you have pets, the Pantry feeds the ones you pick every game day.<button type="button" class="pp-open" data-pp="hatch">🥚 Hatch an egg</button></div>';
      var hb = box.querySelector('[data-pp="hatch"]'); if (hb) hb.onclick = function () { var b = $('hatchFedBtn') || $('hatchBtn'); if (b) { b.scrollIntoView({ behavior: 'smooth', block: 'center' }); try { b.focus({ preventScroll: true }); } catch (e) { } } }; return; }
    var h = '<h3>🥫 Pantry: prepaid meals</h3><div class="pp-line">' + line(c, I) + (c.live || PREVIEW ? '<button type="button" class="pp-open" data-pp="open">' + (st.open ? 'Close' : 'Open the pantry') + '</button>' : '') + '</div>';
    if (st.open) {
      h += '<p class="pp-help">Put XCPETS in, then pick which pets eat from it. At the start of every game day the pantry feeds your listed pets that are hungry, hungriest first, at that day\'s meal price. ' +
        'XCPETS in the pantry stay there until pets eat them (they can\'t be taken back out). Mythics, zombies, pets on a quest and discarded pets never eat from it.' +
        (saves(c) ? ' While it has XCPETS it also saves your other pets about to starve, if you\'ve paid to feed them before.' : '') + '</p>' +
        '<div class="pp-fill"><b>Add XCPETS:</b>' + CHIPS.map(function (a) { return '<button type="button" class="pp-chip' + (String(st.amount) === String(a) ? ' on' : '') + '" data-ppamt="' + a + '">' + fmt(a) + '</button>'; }).join('') +
        '<input type="number" min="0" step="any" inputmode="decimal" placeholder="other amount" aria-label="XCPETS to add" data-ppin value="' + esc(st.amount) + '">' +
        (I.daily > 0 && Number(st.amount) > 0 ? '<span>≈ ' + Math.floor((I.bal + Number(st.amount)) / I.daily) + ' days for the list</span>' : '') + '</div>' + roomNote(c, I) + '<div id="ppPick"></div>';
    }
    box.innerHTML = h; bind(box, c);
    if (st.open) pick(c, I); }
  function pick(c, I) { var el = $('ppPick'), P = window.V2Pick; if (!el) return;
    if (!full(c)) { el.innerHTML = '<p class="pp-help">Loading all your pets… (picking needs the whole list so the tag points at the right pets)</p>' + saveHtml(c); bindSave(c); return; }
    if (!P) { el.innerHTML = '<p class="pp-help">The pet picker is still loading.</p>'; return; }
    var L = lists(c, I), sum = changes();
    var inL = function (a) { var o = {}; a.forEach(function (x) { o[x.p.id] = 1; }); return function (p) { return !!o[p.id]; }; };
    P.render(el, { id: 'pantry', w: c.w, slots: [], prompt: 'Tap pets to put them on or take them off the list', shelf: st.shelf,
      shelves: [{ id: 'list', label: '🥫 On the list (' + fmt(L.list.length) + ')', list: L.list, scope: inL(L.list), /* tab-search: typing keeps to the chosen tab */ why: 'Tap a pet to take it off.', empty: 'Nobody yet. Pick from Hungry now or All my pets.' },
        { id: 'hungry', label: '😋 Hungry now (' + fmt(L.hungry.length) + ')', hot: L.hungry.length > 0, list: L.hungry, scope: inL(L.hungry), why: 'Hungry pets not on the list yet. Tap to add.', empty: 'No hungry pet outside the list.' },
        { id: 'all', label: '🐾 All my pets (' + fmt(L.all.length) + ')', list: L.all, why: 'Every pet the pantry can feed.' }],
      searchList: L.all, onShelf: function (id) { st.shelf = id; st.seen = ''; paint(); }, onRedraw: function () { st.seen = ''; paint(); },
      onPick: function (x) { var id = x.p.id, listed = I.ids.indexOf(id) >= 0;
        if (listed) { if (st.del.has(id)) st.del.delete(id); else st.del.add(id); } else { if (st.add.has(id)) st.add.delete(id); else st.add.add(id); }
        st.ver = (st.ver || 0) + 1; st.seen = ''; paint(); },
      extra: allHtml(c, I, L) + '<p class="pp-sum">' + sum + '</p>' + saveHtml(c) }, st.pk);
    bindSave(c); bindAll(L); }
  function bindAll(L) { d.querySelectorAll('#pantryCard [data-ppall]').forEach(function (/** @type {HTMLElement} */ b) { b.onclick = function () { var k = b.dataset.ppall;
      if (k === 'clear') { st.add.clear(); st.del.clear(); } else (k === 'all' ? L.canAll : L.canHungry).forEach(function (id) { st.add.add(id); });
      st.ver = (st.ver || 0) + 1; st.shelf = 'list'; st.seen = ''; paint(); }; }); }
  function changes() { var a = st.add.size, r = st.del.size, amt = Number(st.amount) || 0, bits = [];
    if (amt > 0) bits.push('add ' + fmt(amt) + ' XCPETS'); if (a) bits.push('put ' + a + ' pet' + (a === 1 ? '' : 's') + ' on'); if (r) bits.push('take ' + r + ' off');
    if (amt > 0 && !a && !((st.listN || 0) > r)) bits.push('<span class="pp-warn">but nobody would be on the list to eat: pick pets too</span>');
    return bits.length ? 'Save will ' + bits.join(', ') + '.' : 'Pick an amount or some pets, then Save.'; }
  function saveHtml(c) { var any = (Number(st.amount) || 0) > 0 || st.add.size || st.del.size; return '<button type="button" class="pp-save" data-pp="save"' + (any && c.live ? '' : ' disabled') + '>🥫 Save to the pantry</button>'; }
  function bind(box, c) { box.querySelectorAll('[data-pp="feednow"]').forEach(function (b) { b.onclick = function () { var c2 = ctx(); if (!c2 || !c2.live) return; var u = c2.u; if (u.viewBlock && u.viewBlock()) return;
      var P = nowPlan(c2); if (!P) return u.toast('Nobody on your list can eat right now.'); u.confirmPlans('🍽️ Feed my list', [P], function () { u.toast('🍽️ Sent. Your listed pets eat when the burn confirms.'); st.seen = ''; paint(); }); }; });
    box.querySelectorAll('[data-pp="open"]').forEach(function (b) { b.onclick = function () { st.open = !st.open; st.seen = ''; paint(); }; });
    box.querySelectorAll('[data-pp="starve"]').forEach(function (b) { b.onclick = function () { var c2 = ctx(); if (!c2) return; offList(c2, info(c2)).forEach(function (id) { st.add.add(id); st.del.delete(id); });
      st.ver = (st.ver || 0) + 1; st.open = true; st.shelf = 'list'; st.seen = ''; paint(); var el = $('ppPick'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
    box.querySelectorAll('[data-pp="pick"]').forEach(function (b) { b.onclick = function () { st.open = true; st.shelf = 'hungry'; st.seen = ''; paint(); var el = $('ppPick'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
    box.querySelectorAll('[data-ppamt]').forEach(function (b) { b.onclick = function () { st.amount = String(st.amount) === b.dataset.ppamt ? '' : b.dataset.ppamt; st.seen = ''; paint(); }; });
    var inp = box.querySelector('[data-ppin]'); if (inp) inp.onchange = function () { st.amount = inp.value; st.seen = ''; paint(); }; }
  function bindSave(c) { var b = d.querySelector('#pantryCard [data-pp="save"]'); if (b) b.onclick = function () { save(); }; }
  function save() { var c = ctx(); if (!c || !c.live) return; var u = c.u;
    if (u.viewBlock && u.viewBlock()) return; if (!full(c)) return u.toast('Still loading all your pets. Try again in a moment.');
    var I0 = info(c), left = I0.ids.filter(function (id) { return !st.del.has(id); }).length + st.add.size;
    if ((Number(st.amount) || 0) > 0 && !left) { st.open = true; st.shelf = 'hungry'; st.seen = ''; paint(); return u.toast('🐾 Pick pets for the list first: the Pantry feeds only pets on its list, so these XCPETS would feed no one.'); } /* Dec 20 2026: 77,777 went in with nobody listed */
    var P = c.v.pantryPlan(c.w, c.me, { amount: Number(st.amount) || 0, add: Array.from(st.add), del: Array.from(st.del) });
    if (!P || !P.plans.length) return u.toast(P && P.skipped.length ? 'Those pets can\'t eat from the pantry (Mythic, zombie, dead or not yours).' : 'Nothing to save.');
    var why = u.sendWhy(P.plans[0]); if (why) return u.toast('⚠️ ' + why);
    u.confirmPlans('🥫 Pantry', P.plans, function () { u.toast('🥫 Sent. The pantry changes when the burn confirms.'); st.add.clear(); st.del.clear(); st.amount = ''; st.seen = ''; paint(); });
    if (P.skipped.length) u.toast(P.skipped.length + ' pet' + (P.skipped.length === 1 ? '' : 's') + ' left out: they can\'t eat from the pantry.'); }
  /* AUTOPAY on the one Feed sheet (Dec 7 2026, My Pets polish item 3, Jake: "Build all four"): the Pantry is the game's autopay, but it was
   * only on its own card. Every feed sheet (Feed all hungry, Feed selected, a pet's Feed, Save your best) now carries one line under the price:
   * "🥫 Autopay: the Pantry can feed these N pets every game day, no daily burn". Its button keeps the feed (Dec 20 2026: it used to
   * cancel it), marks those pets to go on the list, and once the sheet closes opens the Pantry card, where the player signs the usual Pantry burn. Pets the Pantry can't
   * feed (Mythics, zombies, pets on a quest, discarded) are left out with the Pantry's own test (canEat above). Play page only, rule live only.
   * A plan's pets come from the plan itself (petIds / the feed tag), so the count is the sheet's own pets. Over AUTO_MAX pets the button opens
   * the Pantry's Hungry now shelf instead of marking them all (the picker and the deposit check work per listed pet). */
  var AUTO = { ids: null, wait: false }, AUTO_MAX = 1000, FEED_TAG = /^pet:(feed|fm|fl|fr|fa|fx|fy|dc):/i;
  function planIds(c, plans) { var out = [], seen = {}; (plans || []).forEach(function (q) { if (!q || !FEED_TAG.test(String(q.tag || '') + ':')) return; var ids = q.petIds;
      if (!ids) { var t = null; try { t = c.v.parseTag ? c.v.parseTag(q.tag) : null; } catch (e) { t = null; } ids = !t ? [] : t.action === 'feed' ? [t.petId] : (t.action === 'feedm' || t.action === 'feedl') ? (t.ids || []) : []; }
      for (var i = 0; i < ids.length; i++) { var id = Number(ids[i]); if (!seen[id]) { seen[id] = 1; out.push(id); } } }); return out; }
  function onPlay() { var sp = d.querySelector('[data-split]'); return !!(sp && sp.getAttribute('data-split') === 'play') && !window.XcpPractice; }
  function cfNote(plans, w) { try { var c = ctx(); AUTO.ids = null; if (!c || !c.live || !onPlay() || !$('pantryCard')) return ''; if (w) c.w = w;
      var all = planIds(c, plans); if (!all.length) return ''; var I = info(c), on = new Set(I.ids), add = [], listed = 0;
      all.forEach(function (id) { var p = c.w.byId && c.w.byId[id]; if (!canEat(c.v, c.w, p, c.me, c.nb)) return; if (on.has(id)) listed++; else add.push(id); });
      if (!add.length && !listed) return '';
      if (!add.length) return '<p class="small cf-autopay">🥫 Autopay is on for ' + (listed === 1 ? 'this pet' : 'these ' + fmt(listed) + ' pets') + ': the Pantry feeds ' + (listed === 1 ? 'it' : 'them') + ' at the start of every game day while it has XCPETS (' + fmt(I.bal) + ' in it now).</p>';
      AUTO.ids = add; var big = add.length > AUTO_MAX;
      return '<p class="small cf-autopay">🥫 <b>Autopay:</b> the Pantry can feed ' + (add.length === 1 ? 'this pet' : 'these ' + fmt(add.length) + ' pets') + ' every game day, no daily burn. ' +
        '<button type="button" class="q" data-ppauto="1" title="Keeps this feed. Marks ' + (big ? 'nothing (over ' + AUTO_MAX + ' pets: pick on the Hungry now shelf)' : (add.length === 1 ? 'this pet' : 'these pets') + ' to go on the Pantry list') + '; when this sheet closes the Pantry opens and you sign its burn there.">Also set up autopay ›</button></p>'; } catch (e) { return ''; } }
  function autopay(ids) { if (!ids || !ids.length) return; var c = ctx(); if (!c) return; var I = info(c), on = new Set(I.ids);
    st.open = true; if (ids.length > AUTO_MAX) st.shelf = 'hungry'; else { ids.forEach(function (id) { if (!on.has(id)) { st.add.add(id); st.del.delete(id); } }); st.shelf = 'list'; } st.seen = ''; paint();
    var box = $('pantryCard'); if (box) { try { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { } } }
  if (d.addEventListener) d.addEventListener('click', function (e) { var et = /** @type {any} */ (e.target), b = et && et.closest && et.closest('[data-ppauto]'); if (!b) return; var ids = AUTO.ids; if (!ids) return;
    /* Dec 20 2026: this used to press Cancel on the feed sheet, so the pets went unfed today AND, unless the player then also signed the Pantry
     * burn, never got on the list ("none of the pets i put in there actually ate"). Now the feed stays: the pets are only marked here, and the
     * Pantry card opens (with the unsaved line) once the sheet closes, whether the feed was signed or not. */
    mark(ids); AUTO.wait = true; b.disabled = true; b.textContent = '✓ Marked: finish in the Pantry after this';
    var U0 = U(); if (U0 && U0.toast) U0.toast('🥫 Marked for autopay. Feed them here as usual, then sign the Pantry burn that opens next to put them on the list.'); });
  function mark(ids) { var c = ctx(); if (!c) return; var on = new Set(info(c).ids); if (ids.length > AUTO_MAX) { st.shelf = 'hungry'; return; }
    ids.forEach(function (id) { if (!on.has(id)) { st.add.add(id); st.del.delete(id); } }); st.shelf = 'list'; st.ver = (st.ver || 0) + 1; st.seen = ''; }
  function sheetOpen() { var cb = $('confirmBox'); return !!(cb && cb.classList && cb.classList.contains('on')); }
  function autoWatch() { if (!AUTO.wait || sheetOpen()) return; AUTO.wait = false; st.open = true; st.seen = ''; paint(); var box = $('pantryCard'); if (box) { try { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { } } }
  setInterval(autoWatch, 500);
  setInterval(paint, 2000); setTimeout(paint, 300);
  window.V2Pantry = { paint: paint, state: function () { return st; }, canEat: canEat, cfNote: cfNote, autopay: autopay, needs: needs, offList: function (c, I) { c = c || ctx(); return c ? offList(c, I || info(c)) : []; }, room: function (c, I) { return room(c || ctx(), I || info(c || ctx())); }, _lists: lists, _after: after, _line: line, _save: save };
})();
