'use strict';
/* last(w): the log row of the newest burn a test added, never a Pantry note that rides on the same burn (Dec 6 2026).
 * A burn can leave a second 'pantry' row with its own tx after (or before) its real row: a refused burn's safety-net credit (rejectBack,
 * from 978,570), an overpay kept in a Fire Sale's grace blocks (graceKeep; gear-stash went red mid-sale at 979,05x), an old-price burn at a
 * halving (halvingKeep), and any later keep note. Rule: a 'pantry' row whose tx also has a row of another kind is a note; skip it.
 * A real pet:pantry burn has no such sibling, so it is returned. Only the last ~200 rows are read (a log holds hundreds of thousands). */
/* sweep(l): a row the block wrote, not the test's burn (Dec 7 2026: the White Rabbit went into Cold Storage at 979,100; at that block a test's
 * burn got the community pet's '<pet>cold' row on its own tx and a 'grant' row with tx 'XCPETS:raisers' after it, and retire-tags and
 * stentor-box went red on main). Community Cold Storage rows (kind ending in 'cold') and rows whose tx is not a burn's (it has a ':') are notes. */
function sweep(l) { return /cold$/.test(l.kind || '') || (typeof l.tx === 'string' && l.tx.indexOf(':') >= 0); }
/** own(w, tx): the rows of the burn with this tx, without notes riding on it (Pantry keeps, Cold Storage). */
function own(w, tx) { return w.log.filter(l => l.tx === tx && !sweep(l) && !l.rejectBack && l.graceKeep == null && l.halvingKeep == null && !(l.kind === 'pantry' && w.log.some(m => m !== l && m.tx === tx && m.kind !== 'pantry'))); }
function last(w) {
  const L = w.log, lo = Math.max(0, L.length - 200);
  const note = (i) => { const l = L[i]; if (l.rejectBack || l.graceKeep != null || l.halvingKeep != null || sweep(l)) return true; if (l.kind !== 'pantry' || !l.tx) return false;
    for (let j = L.length - 1; j >= lo; j--) if (j !== i && L[j].tx === l.tx && L[j].kind !== 'pantry') return true; return false; };
  for (let i = L.length - 1; i >= lo; i--) if (!note(i)) return L[i];
  return L[L.length - 1];
}
module.exports = { last, own, sweep };
