/* mypets-simple (Oct 27 2026) -> mypets-checkbox (owner Oct 28 2026 10:21 AM CT: "No stars bring back check box"). FRONT END ONLY, no rule change.
 * My Pets has ONE mark again: the ☑ checkbox on each card (S.sel, saved with the page state). Stars are gone (js/v2.js keeps no-op stubs).
 * Tick a box, shift-click a second box to tick the whole range, or use Select all / Select none / Select mode. Bulk actions on the checked pets:
 *   🍖 Feed selected: the hungry, alive, checked, not discarded pets you own, as explicit pet-number burns (pet:feed / pet:fm / pet:fl).
 *      Never feed all, never a skip list (feed all fed dead pets: blocks 973486 + 973489). The cost and burn count show on the button first.
 *      From V2Rules.ACTIVATE_FEED_RUNS_BLOCK (feed-all-one-burn, Oct 28 2026): only pets that really eat (no Mythic, none away on a quest), as ONE pet:fr
 *      burn (a list of the checked pets' places, never a skip list) whenever that is no more burns than the pet-number plan.
 *   🗑️ Discard selected: the same free local Discard as before (confirm first, hidden in this browser, Undo toast, restorable from the Discard pile).
 * Feed all hungry is unchanged. This file keeps the mypets-top layout: #bFeedKept is the big main button (same id, so the same CSS), and the
 * Discard selected button (js/v2-petdiscard.js) moves next to Feed all hungry where Discard… was. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function D() { return window.__demo; }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  /** selHungry(): the checked pets for Feed selected (mine() already leaves out discarded pets; hidden list checked again below).
   *  mypets-species-filter (Oct 28 2026): while species are ticked, only the checked pets that are shown (UXB.shownSel) */
  function selHungry() { var d = D(), w = d && d.world && d.world(); if (!w || !d.mine) return { w: w, sel: [], hungry: [] };
    var s0 = (d.S().sel || []).map(Number), s = new Set(d.pickIds ? d.pickIds(w) : window.UXB && UXB.shownSel ? UXB.shownSel(s0) : s0); /* one-selected-set (Dec 7 2026): the same set as every bulk action */
    var me = window.V2UI && V2UI.ME, eo = V2Own.eatOpts && me ? V2Own.eatOpts(me) : undefined, sel = d.mine(w).filter(function (p) { return s.has(p.id) && !p.dead && !p.released; }); /* d.mine already leaves out the whole Discard pile (V2Own.inPile) */
    return { w: w, sel: sel, hungry: sel.filter(function (p) { return V2Own.canEat(p, me, eo); }) }; } /* discards-never-nag (Dec 4 2026): a pet being discarded is never fed */
  /* smooth-select (Nov 26 2026): this label re-planned the checked pets' meals after every page update (the count text is rewritten each time),
   * 40,000 pets on a Select all. The plan is kept while the world, tip, checked hungry pets, discards and unconfirmed burns are the same. Label only:
   * the button plans fresh when pressed. */
  var LQ = { w: null, k: null, q: null };
  function plan(r) { var u = window.V2UI || {}, ids = r.hungry.map(function (p) { return p.id; }), h = 0, k;
    for (var i = 0; i < r.hungry.length; i++) h = (h * 31 + r.hungry[i].id + (Number(r.hungry[i].nextMeal) || 0) * 7) % 2147483647;
    try { k = [r.w.tip, ids.length, h, (r.w.pets || []).length, u.myPendingTags ? u.myPendingTags().join(',') : '', u.hiddenIds ? u.hiddenIds().join(',') : ''].join('|'); } catch (e) { k = Math.random(); }
    if (LQ.w === r.w && LQ.k === k) return LQ.q; LQ = { w: r.w, k: k, q: D().feedQueueList(r.w, ids) }; return LQ.q; }
  function label() { var b = $('bFeedKept'); if (!b || !D() || !D().world) return;
    var r = selHungry(), q = r.hungry.length && D().feedQueueList ? plan(r) : [], sum = q.reduce(function (t, x) { return t + (x.amount || 0); }, 0);
    if (window.V2Rules && V2Rules.feedRunsOn && r.w && V2Rules.feedRunsOn(r.w.tip || 0)) { var fed = q.reduce(function (a, x) { return a + (x.petIds ? x.petIds.length : 1); }, 0); r.hungry = r.hungry.slice(0, fed); } /* feed-all-one-burn: count the pets that really eat (Mythics never eat) */
    b.innerHTML = '🍖 Feed selected <span class="cost">(' + (r.hungry.length ? fmt(r.hungry.length) + ' hungry of ' + fmt(r.sel.length) + ' selected · ' + fmt(sum) + ' XCPETS · ' + fmt(q.length) + ' burn' + (q.length === 1 ? '' : 's') : r.sel.length ? 'all ' + fmt(r.sel.length) + ' selected pets fed' : 'tick pets to feed them') + ')</span>';
    b.disabled = !r.hungry.length; }
  /* the Discard selected button is made by js/v2-petdiscard.js; it takes the place of the old Discard… button */
  function placeDisc() { var ds = $('bDiscSel'), a = $('bDiscAsk'), fh = $('bFeedHungry'); if (!ds || !fh || ds.__mpc) return !!(ds && ds.__mpc);
    ds.__mpc = true; fh.parentNode.insertBefore(ds, fh); if (a) { a.hidden = true; a.setAttribute('aria-hidden', 'true'); } return true; }
  function init() { var d = D(), b = $('bFeedKept'); if (!d || !b || b.__mps) return; b.__mps = true;
    b.title = 'Feeds your hungry checked pets, one pet number per burn list. Never feed all.';
    b.onclick = function () { var r = selHungry(); if (!r.hungry.length) return; d.feedIds('Feed selected pets (' + r.hungry.length + ')', r.hungry.map(function (p) { return p.id; })); };
    var a = $('bDiscAsk'); if (a) { a.hidden = true; a.setAttribute('aria-hidden', 'true'); }
    var n = 0; (function pd() { if (!placeDisc() && n++ < 100) setTimeout(pd, 100); })();
    var t = null, soon = function () { clearTimeout(t); t = setTimeout(label, 300); }; /* wallet-ladder: priced after the taps stop (a meal plan of the checked pets is ~100 ms on a big wallet at phone speed); the button plans fresh when pressed */
    var sc = $('selCount'); if (sc && window.MutationObserver) new MutationObserver(soon).observe(sc, { childList: true, characterData: true, subtree: true });
    document.addEventListener('xcpets-sel', soon);
    label(); }
  window.V2MyPetsSimple = { init: init, label: label, selHungry: selHungry };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('load', init);
})();
