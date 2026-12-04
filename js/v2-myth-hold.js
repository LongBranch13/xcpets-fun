/* First Mythic hold (Dec 3 2026, pet-type audit; page only, rules untouched).
 * The Mythic shortcut: once a wallet RAISES its first Mythic, every pet it owns needs only 21,000 care for Mythic (V2Rules.MYTHIC_DISCOUNT_CARE)
 * instead of 69,069, and every pet already at 21,000+ turns Mythic in that same block for free. Before that first Mythic, a pet past 21,000
 * that keeps eating is paying for care it will never need. A full replay to 978,633 found 17 of the 18 Mythic owners fed their other pets up the
 * long ladder while the first one climbed: about 3.0M XCPETS of care above 21,000 on ~368 pets that then turned Mythic in the same block as the
 * first (the latest at 978,009: 81 pets, ~100k XCPETS).
 * So while the wallet has no Mythic yet, Feed all hungry and Daily chores keep feeding ONE lead pet (the owner's own pet nearest to Mythic) and every
 * pet under 21,000, and leave out pets already at 21,000+ unless they would starve within SAFE_DAYS chain days (they still get a keep-alive meal
 * then). Feed selected / a single pet's Feed are left alone (the player picked them). XCPETS_MYTH_HOLD_OFF = '1' in localStorage turns it off. */
(function () {
  'use strict';
  var SAFE_DAYS = 3, OFF_KEY = 'xcpets-myth-hold-off';
  function V() { return window.V2Rules; }
  function off() { try { return localStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } }
  function setOff(v) { try { if (v) localStorage.setItem(OFF_KEY, '1'); else localStorage.removeItem(OFF_KEY); } catch (e) { } }
  /** noMythicYet(w, me, nb): the wallet has no Mythic shortcut yet (the shortcut gate is on and the rules have not noted a first Mythic for it). */
  function noMythicYet(w, me, nb) { var v = V(); if (!v || !w || !me || !v.mythicDiscountOn || !v.mythicDiscountOn(nb)) return false;
    var q = w.mythicOwners && w.mythicOwners[me]; return !(q != null && q <= nb); }
  function bigCare(v) { return v.MYTHIC_DISCOUNT_CARE || 21000; }
  /** split(w, me, ids, nb) -> null (nothing to hold) or { keep: [ids], held: [ids], lead: id, save: XCPETS, text }.
   * ids = the pets a feed is about to feed (already the owner's hungry eaters). nb = the block the burn lands in. */
  function split(w, me, ids, nb) {
    var v = V(); if (off() || !v || !w || !w.byId || !ids || ids.length < 2) return null;
    nb = nb != null ? nb : ((w.tip || 0) + 1); if (!noMythicYet(w, me, nb)) return null;
    var big = bigCare(v), pets = [], lead = null, i, p;
    for (i = 0; i < ids.length; i++) { p = w.byId[ids[i]]; if (p && p.owner === me && !p.community) pets.push(p); }
    /* lead = the owner's own pet (raised by them, so its Mythic counts) nearest to Mythic; ties -> lowest number */
    for (i = 0; i < pets.length; i++) { p = pets[i]; if (v.raisedBy && !v.raisedBy(w, p)) continue; if (!lead || p.care > lead.care || (p.care === lead.care && p.id < lead.id)) lead = p; }
    if (!lead || lead.care < big) return null; /* nobody past 21,000 yet: every meal still counts toward the shortcut line */
    var safeAt = nb + SAFE_DAYS * (v.BLOCKS_PER_DAY || 144), keep = [], held = [], save = 0;
    for (i = 0; i < pets.length; i++) { p = pets[i];
      if (p === lead || p.care < big || (v.starvesBy && v.starvesBy(p, safeAt))) { keep.push(p.id); continue; }
      held.push(p.id); save += Number(p.nextMeal) > 0 && v.mealCost ? v.mealCost(w, p, p.nextMeal, nb) : 0; }
    if (!held.length) return null;
    var keepSet = new Set(keep); ids.forEach(function (id) { if (!keepSet.has(id) && held.indexOf(id) < 0) keep.push(id); }); /* pets not judged here (not found) stay as they were */
    save = Math.round(save * 100) / 100;
    return { keep: keep, held: held, lead: lead.id, save: save, text: text(held.length, lead.id, save) }; }
  function fmt(n) { try { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); } catch (e) { return String(n); } }
  function text(n, lead, save) {
    return '⭐ ' + fmt(n) + ' big pet' + (n === 1 ? '' : 's') + ' wait for your first Mythic: the moment #' + lead + ' turns Mythic, every pet of yours at 21,000+ care turns Mythic for free. ' +
      'Feeding ' + (n === 1 ? 'it' : 'them') + ' now would add care ' + (n === 1 ? 'it' : 'they') + ' will never need (' + fmt(save) + ' XCPETS today). ' +
      (n === 1 ? 'It still gets' : 'They still get') + ' a meal before ' + (n === 1 ? 'it' : 'they') + ' could starve.'; }
  window.V2MythHold = { split: split, noMythicYet: noMythicYet, off: off, setOff: setOff, SAFE_DAYS: SAFE_DAYS, OFF_KEY: OFF_KEY };
})();
