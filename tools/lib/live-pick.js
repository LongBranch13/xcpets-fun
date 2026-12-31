/* Live-chain test fixtures that do not rot (Dec 3 2026).
 * Tests that replay the real chain (api/boot.json, tools/lib/fork-replay.js) pick real pets to act on. Picked by "alive now" alone,
 * the pet ages with the chain and the test goes red on every branch one day with no code change: gear-drops' Common pet #269967
 * was about to starve, so the check before signing (rightly) refused its dust roll; #191391 starved before a discard landed
 * (pantry-interactions, Nov 27 2026). A pick has to hold for every block the test touches, not just the tip.
 *
 *   const LP = require('./lib/live-pick');
 *   LP.lasts(V, p, until)         living pet that stays alive and usable up to block `until` (not dead, released, community,
 *                                 does not starve by then: V.starvesBy; p.deathBlock is NOT a scheduled death, living pets carry old ones)
 *   LP.graveLasts(V, w, p, until) grave that stays a grave up to `until` (not released, not retired by the dead-pet rule:
 *                                 V.retireDeadDue)
 *   LP.dayTip(V, tip, k)          the newest tip <= `tip` whose next k blocks share its game day (V.day). A test that plans at tip+1 and
 *                                 checks "the same game day" a block or two later goes red whenever the day rolls inside that window
 *                                 (daily-loot + pantry-interactions at tip 978,891, Dec 5 2026; daily-chores at 977,740, Nov 27 2026).
 *                                 Replay only rows up to the returned tip.
 *   LP.until(nb, n)               the last block the test needs the pet at: nb + n (default 20). For a pet the test FEEDS, that is the
 *                                 block its meal lands (a hungry pet starves soon unfed, so a long horizon would leave none)
 *
 *   LP.calm(V, w, from, span)     first block b >= from where every block in [b, b + span] is outside any Fire Sale and its grace
 *                                 (V.saleAt / V.graceSale) and in one halving era (V.eraAt). A test that prices burns and checks
 *                                 the replay's verdict on them (underpaid = refused, the roll is the last log line) starts its
 *                                 scenario there (replay to b, burn from b + 1). Dec 6 2026: a real Fire Sale grace and the price
 *                                 weather (tools/lib/price-weather.js) showed five tests burning "below the price" at tip + 1 that
 *                                 the replay accepted at the grace's sale price (or across a halving), or that logged the grace's
 *                                 Pantry keep after the burn's own line. Throws when no calm stretch is found within `max` blocks.
 *   LP.pairOk(V, w, a, c, b)      two pets the game lets breed at block b (not listed in the shop, no kin, no God / God-born bar).
 *
 *   LP.pantryIn(P)                every XCPETS that went into Pantry P so far (compare two worlds' values for the credits between them).
 *
 * tools/live-fixture-guard-test.js fails when a live-chain test picks a living pet or a grave without one of these (or another
 * horizon check: starvesBy, retireDeadDue, deathBlock). A line that really means "alive now" (a count, a display, a check of what
 * the rule wrote) carries `fixture-ok: <reason>`. */
'use strict';
const MARGIN = 20;
function until(nb, n) { return (+nb || 0) + (n == null ? MARGIN : +n); }
function lasts(V, p, at) {
  if (!p || p.dead || p.released || p.community) return false;
  if (V && typeof V.starvesBy === 'function' && V.starvesBy(p, at)) return false;
  /* a zombie never starves, it crumbles to dust (Dec 31 2026: hd-tier-runs and cem-count picked #331294 at 982,491, gone at 982,492) */
  if (p.zombie && !p.zombie.end && p.zombie.crumbleAt != null && p.zombie.crumbleAt <= +at) return false;
  return true;
}
function graveLasts(V, w, p, at) {
  if (!p || !p.dead || p.released) return false;
  if (V && typeof V.retireDeadDue === 'function' && V.retireDeadDue(w, p, at)) return false;
  return true;
}
function dayTip(V, tip, k) { let t = +tip; const n = k == null ? 3 : +k; while (t > 0 && V.day(t) !== V.day(t + n)) t--; return t; }
function calm(V, w, from, span, max) {
  span = span == null ? MARGIN : +span; max = max == null ? 600 : +max;
  const hot = b => !!(V.saleAt(w, b) || (typeof V.graceSale === 'function' && V.graceSale(w, b))
    || (typeof V.halvingKeepAt === 'function' && V.halvingKeepAt(w, b) != null)); /* Dec 28 2026: the blocks just after a halving settle overpays their own way (HALVING KEEP), so they are not calm either (grok-fixes in the halving weather) */
  for (let b = +from; b <= +from + max; b++) {
    let k = 0; while (k <= span && !hot(b + k)) k++;
    if (k <= span) { b += k; continue; } /* b + k is hot: no start at or before it works */
    if (V.eraAt(w, b) === V.eraAt(w, b + span)) return b;
  }
  throw new Error('live-pick calm: no ' + span + '-block stretch without a Fire Sale, its grace or a halving within ' + max + ' blocks of ' + from);
}
/* a pair the game lets breed at block b (Dec 21 2026: pet #1 was listed in the shop, so the 'first pair that can breed' of dip-test and
 * move-order-fix-test was refused by the replay and main went red). One place for every reason: cooldown, shop listing, kin, Gods / God-born. */
function pairOk(V, w, a, c, b) {
  if (!a || !c || a.id === c.id || V.breedable(a, b) || V.breedable(c, b)) return false;
  if (typeof V.saleListing === 'function' && (V.saleListing(w, a.id, b) || V.saleListing(w, c.id, b))) return false;
  if (V.breedV2On(b) && V.kinWhy(a, c)) return false;
  return !(V.resPairWhy && V.resPairWhy(a, c, b));
}
/* every XCPETS that ever went INTO a Pantry, from its own counters (fills, prizes, refused / called-off burns, refunds, unanswered breed asks,
 * change and grace keeps). A test that checks a balance takes pantryIn after - before instead of listing log fields: each new kind of credit
 * used to turn the Pantry tests red (breed asks paid back at a day line, Dec 28 + 31 2026). */
function pantryIn(P) { return P ? ['paid', 'won', 'back', 'refund', 'mythicBack', 'askBack', 'halv', 'rest', 'grace'].reduce((t, k) => t + (+P[k] || 0), 0) : 0; }
module.exports = { pantryIn, pairOk, lasts, graveLasts, until, dayTip, calm, MARGIN };
