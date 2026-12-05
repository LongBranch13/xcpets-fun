/* V2Spend (Dec 3 2026 flow audit, after Evan's 8,625 XCPETS Resurrection pledge): the one place a page asks "is this burn big?" and "how many units are
 * worth buying?". Display only: the rules never read it and a replay never changes.
 *
 *  V2Spend.big(total, balance)   -> null, or { total, pct }: a burn of BIG_MIN+ XCPETS that is BIG_SHARE+ of the wallet (or any BIG_MIN+ burn while the
 *                                   balance is unread). The confirm sheet (js/v2.js confirmPlans) then asks for a second tap and says the share.
 *  V2Spend.pick(units, o)        -> the value-first auto pick every Max / Fill / Best / Select all button should use:
 *     o.cost(u)    XCPETS for one unit (default 1)
 *     o.points(u)  what one unit adds to the running sum (points, share, damage...)
 *     o.value(P)   total value for a running sum P (a chance curve, capped power...); default P
 *     o.cap        most units; o.budget most XCPETS; o.stopAt (default 0.25): stop at a unit whose own points per XCPETS are under stopAt x the best
 *                  unit's (a Common after the Legendaries), or whose added value per XCPETS is under o.flatAt (default 0.1) x the average so far (the curve has flattened);
 *                  o.minGain: stop when the next unit adds this little or less
 *   Units are taken best value per XCPETS first. Returns { take, cost, value, points, firstPer, lastPer, stop: 'end'|'cap'|'budget'|'ratio'|'zero', left }.
 *  V2Spend.label(r, unit)        -> "42 pets · 362 XCPETS" for a button or slider. */
(function () {
  'use strict';
  var BIG_MIN = 1000, BIG_SHARE = 0.10;
  function big(total, balance) { total = Number(total) || 0; if (!(total >= BIG_MIN)) return null; var bal = Number(balance) > 0 ? Number(balance) : 0;
    if (bal && total > bal) return null; /* not enough XCPETS: the sheet's own warning speaks and Sign is off */ if (bal && total < bal * BIG_SHARE) return null;
    return { total: total, pct: bal ? Math.round(total * 100 / bal) : 0 }; }
  function pick(units, o) { o = o || {}; var cost = o.cost || function () { return 1; }, pts = o.points || function () { return 1; }, val = o.value || function (P) { return P; };
    var stopAt = o.stopAt == null ? 0.25 : o.stopAt, flatAt = o.flatAt == null ? 0.1 : o.flatAt, cap = o.cap == null ? Infinity : o.cap, budget = o.budget == null ? Infinity : o.budget, minGain = o.minGain || 0;
    var base = val(0), list = (units || []).map(function (u, i) { var c = Number(cost(u)) || 0, p = Number(pts(u)) || 0; return { u: u, c: c, p: p, i: i, r: c > 0 ? p / c : (p > 0 ? Infinity : 0) }; });
    list.sort(function (a, b) { return b.r - a.r || a.i - b.i; });
    var take = [], P = 0, C = 0, V0 = base, firstPer = null, bestR = 0, lastPer = null, stop = 'end';
    for (var k = 0; k < list.length; k++) { var x = list[k]; if (take.length >= cap) { stop = 'cap'; break; } if (C + x.c > budget + 1e-9) { stop = 'budget'; break; }
      var V1 = val(P + x.p), gain = V1 - V0; if (!(gain > minGain) || gain <= 0) { stop = 'zero'; break; }
      var per = x.c > 0 ? gain / x.c : Infinity; if (firstPer == null) { firstPer = per; bestR = x.r; } else if (x.r < bestR * stopAt || (C > 0 && per < (V0 - base) / C * flatAt)) { stop = 'ratio'; break; }
      take.push(x.u); P += x.p; C += x.c; V0 = V1; lastPer = per; }
    return { take: take, cost: Math.round(C * 1e8) / 1e8, value: V0 - base, points: P, firstPer: firstPer, lastPer: lastPer, stop: stop, left: list.length - take.length }; }
  function fmt(n) { n = Number(n) || 0; return n.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 0 : 3 }); }
  function label(r, unit) { var n = r && r.take ? r.take.length : 0; return fmt(n) + ' ' + (unit || 'pet') + (n === 1 ? '' : 's') + ' · ' + fmt(r ? r.cost : 0) + ' XCPETS'; }
  var api = { big: big, pick: pick, label: label, BIG_MIN: BIG_MIN, BIG_SHARE: BIG_SHARE };
  if (typeof window !== 'undefined') window.V2Spend = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
