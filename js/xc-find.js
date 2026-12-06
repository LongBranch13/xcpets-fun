/* xc-find (Dec 6 2026, sort + filter audit; display only): the ONE rarity order and the ONE search-word rule for every pet list.
 * Jake: "all our sorts need audited for all the places we sort things". The audit found six different "Rarest first" orders (none put
 * Mythics or Gods on top) and pickers whose search typed "common" and got every Uncommon, or typed "#12" and got #120-#129 and #1200+
 * (Clear the pile and the zombie meal picker then burned / discarded all of them with "Select all").
 *
 *  rank(p)        0 Common, 1 Uncommon, 2 Rare, 3 Legendary, 4 Mythic, 5 God, 6 Mythic God. "Rarest first" sorts by this, high first.
 *  rankLabel(r)   the word for a rank ('Common' ... 'Mythic God').
 *  rarer(a, b)    comparator: higher rank first, then the pet number (lowest first). Stable and the same on every screen.
 *  matcher(q)     null for an empty search, else fn(id, hay) -> true when the item is shown. Every word must match (AND):
 *                   a number (12 or #12) is that pet only, never 120 or 1200;
 *                   a rarity / stage word (common, rare, egg, mythic, ...) is a whole word, so 'common' never finds Uncommon and
 *                   'rare' never finds a pet named Rarepigeon (hay gets the pet's own rarity word, never its gear's);
 *                   any other word is found anywhere in hay (name, species, ...).
 *  exactFirst(list, q, idOf)  moves the pet whose number is exactly q to the front (pickers that still match id prefixes).
 * Pure, no world walks. Tested in tools/sort-filter-audit-test.js. */
(function (root) {
  'use strict';
  var LABELS = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic', 'God', 'Mythic God'];
  function R() { return root.V2Rules || {}; }
  function baseTier(p) { var t = p && p.art && p.art.tierIndex != null ? p.art.tierIndex : p && p.tier; t = Number(t) || 0; return t < 0 ? 0 : t > 3 ? 3 : t; }
  function isGod(p) { var V = R(); if (V.isRes) { try { return !!V.isRes(p); } catch (e) { } } return !!(p && p.resurrected); }
  function isMythic(p) { var V = R(); if (V.isMythic) { try { return !!V.isMythic(p); } catch (e) { } } return !!(p && (p.stage === 5 || p.mythicCare)); }
  function rank(p) { if (!p) return 0; if (p.mythicGod) return 6; if (isGod(p)) return 5; if (isMythic(p)) return 4; return baseTier(p); }
  function rankLabel(r) { return LABELS[r] || ''; }
  function rarer(a, b) { return (rank(b) - rank(a)) || ((a && a.id) - (b && b.id)); }
  var WHOLE = { common: 1, uncommon: 1, rare: 1, legendary: 1, mythic: 1, god: 1, gods: 1, egg: 1, eggs: 1, hatchling: 1, juvenile: 1, adult: 1, elder: 1,
    hungry: 1, dead: 1, alive: 1, fed: 1, bred: 1, hatched: 1, ripe: 1, feral: 1, zombie: 1, hybrid: 1 };
  var RX = {};
  function whole(t) { return RX[t] || (RX[t] = new RegExp('(^|[^a-z])' + t + '([^a-z]|$)')); }
  function words(q) { return String(q == null ? '' : q).toLowerCase().split(/[\s,]+/).filter(Boolean); }
  function numOf(t) { var m = /^#?(\d{1,15})$/.exec(t); return m ? parseInt(m[1], 10) : null; }
  function one(t, id, h) { var n = numOf(t); if (n != null) return Number(id) === n; if (t.charAt(0) === '#') return false;
    if (WHOLE[t]) return whole(t).test(h); return h.indexOf(t) >= 0; }
  function matcher(q) { var ws = words(q); if (!ws.length) return null;
    return function (id, hay) { var h = String(hay == null ? '' : hay).toLowerCase(); for (var i = 0; i < ws.length; i++) if (!one(ws[i], id, h)) return false; return true; }; }
  function exactFirst(list, q, idOf) { var n = numOf(String(q == null ? '' : q).trim().toLowerCase()); if (n == null || !list || !list.length) return list; idOf = idOf || function (x) { return x && x.id; };
    for (var i = 0; i < list.length; i++) if (Number(idOf(list[i])) === n) { if (!i) return list; var out = list.slice(); out.splice(i, 1); out.unshift(list[i]); return out; }
    return list; }
  var api = { rank: rank, rankLabel: rankLabel, rarer: rarer, baseTier: baseTier, matcher: matcher, words: words, exactFirst: exactFirst, WHOLE: WHOLE, LABELS: LABELS };
  root.XcFind = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
