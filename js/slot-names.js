/* slot-names (owner Nov 22 2026). Display only, main page only (workers never load this file).
 * Players mixed up the body slot "Outfits" with the back slot "Drip". The owner wanted to keep "Drip", so the body slot is shown as
 * "Armor" (it holds breastplates, vests, robes and suits). The rules keep their own names: V2Rules' internal SLOT_LABELS and slotLabel
 * are untouched, so replay, logs, rsig and the pet:c:roll:SLOT tag codes (OUTFITS still works on chain) do not change. This file only
 * swaps what the page shows:
 *  - V2Rules.slotLabel / V2Rules.SLOT_LABELS on the exported object (UI callers) say Armor for 'body';
 *  - V2Rules.newWins results carry slotName 'Armor';
 *  - XcpSlots.text(s) rewrites a rules-built line ("... (Outfits)") for display. Only the capitalised word is rewritten, never the
 *    upper-case OUTFITS tag code, so a tag shown to a player stays valid. Loaded right after js/v2-rules.js. */
/* rides (Jake Nov 28 2026, gear plan): the feet slot "Footwear" is shown as "Ride" (skateboards, lily pads and shoes alike: most pets are busts with
 * no feet, so a ride under the body fits every pet). Same method as Armor: only the page's words change; the rules' SLOT_LABELS, the logs and the
 * upper-case FOOTWEAR tag code (pet:c:roll:FOOTWEAR still works on chain) stay as they are. */
(function () {
  'use strict';
  var NAMES = { body: 'Armor', feet: 'Ride' }, OLD = [[/\bOutfits\b/g, 'Armor'], [/\bFootwear\b/g, 'Ride']];
  var SLOT = 'body', NEW = NAMES.body; /* kept for older callers */
  function text(s) { if (s == null) return s; s = String(s); OLD.forEach(function (o) { s = s.replace(o[0], o[1]); }); return s; }
  var FIELDS = ['why', 'label', 'msg', 'reason', 'note'], HIT = /\b(?:Outfits|Footwear)\b/;
  function fix(o) { if (!o || typeof o !== 'object') return; for (var i = 0; i < FIELDS.length; i++) { var v = o[FIELDS[i]]; if (typeof v === 'string' && HIT.test(v)) o[FIELDS[i]] = text(v); } }
  /** words(r): a rules answer with its player-facing words in the page's slot names (string, object, or a list of objects, one level down) */
  function words(r) { if (typeof r === 'string') return HIT.test(r) ? text(r) : r; if (!r || typeof r !== 'object') return r;
    if (Array.isArray(r)) { r.forEach(function (x) { if (x && typeof x === 'object') fix(x); }); return r; }
    fix(r); ['plan', 'plans', 'steps', 'list'].forEach(function (k) { var v = r[k]; if (Array.isArray(v)) v.forEach(function (x) { if (x && typeof x === 'object') fix(x); }); else if (v && typeof v === 'object') fix(v); }); return r; }
  function label(sl, orig) { return NAMES[sl] || (orig ? orig(sl) : String(sl)); }
  window.XcpSlots = { NEW: NEW, SLOT: SLOT, NAMES: NAMES, text: text, words: words, label: function (sl) { var V = window.V2Rules; return label(sl, V && V.__slotLabel0); } };
  function patch() { var V = window.V2Rules; if (!V || V.__slotNames) return !!V; V.__slotNames = 1;
    try {
      if (typeof V.slotLabel === 'function') { var o = V.slotLabel; V.__slotLabel0 = o; V.slotLabel = function (sl) { return label(sl, o); }; }
      if (V.SLOT_LABELS) { var c = {}; Object.keys(V.SLOT_LABELS).forEach(function (k) { c[k] = NAMES[k] || V.SLOT_LABELS[k]; }); V.SLOT_LABELS = c; }
      /* words-match (Dec 4 2026, gear audit "the rules say Outfits/Footwear while the chips say Armor/Ride"): every rules answer a page shows
       * (a refusal's why, a plan's label in the confirm sheet, a preview line) is rewritten the same way, so a refusal never names a slot the
       * page calls something else. Only text fields (why, label, msg, reason, note) change; tags, ids and numbers never do. */
      Object.keys(V).forEach(function (k) { var f = V[k]; if (typeof f !== 'function' || k === 'hybridPlan' || !/(Why|Preview|Plan|Plans|Check)$|^sendBlock$/.test(k)) return;
        V[k] = function () { return words(f.apply(this, arguments)); }; V[k].__slot0 = f; });
      if (typeof V.newWins === 'function') { var nw = V.newWins; V.newWins = function () { var r = nw.apply(this, arguments); try { (r && r.wins || []).forEach(function (x) { if (x && NAMES[x.slot]) x.slotName = NAMES[x.slot]; }); } catch (e) { } return r; }; }
    } catch (e) { }
    return true; }
  if (!patch()) { var n = 0, t = setInterval(function () { if (patch() || ++n > 200) clearInterval(t); }, 50); }
})();
