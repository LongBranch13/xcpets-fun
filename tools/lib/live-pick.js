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
 * tools/live-fixture-guard-test.js fails when a live-chain test picks a living pet or a grave without one of these (or another
 * horizon check: starvesBy, retireDeadDue, deathBlock). A line that really means "alive now" (a count, a display, a check of what
 * the rule wrote) carries `fixture-ok: <reason>`. */
'use strict';
const MARGIN = 20;
function until(nb, n) { return (+nb || 0) + (n == null ? MARGIN : +n); }
function lasts(V, p, at) {
  if (!p || p.dead || p.released || p.community) return false;
  if (V && typeof V.starvesBy === 'function' && V.starvesBy(p, at)) return false;
  return true;
}
function graveLasts(V, w, p, at) {
  if (!p || !p.dead || p.released) return false;
  if (V && typeof V.retireDeadDue === 'function' && V.retireDeadDue(w, p, at)) return false;
  return true;
}
function dayTip(V, tip, k) { let t = +tip; const n = k == null ? 3 : +k; while (t > 0 && V.day(t) !== V.day(t + n)) t--; return t; }
module.exports = { lasts, graveLasts, until, dayTip, MARGIN };
