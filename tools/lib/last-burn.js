'use strict';
/* last(w): the log row of the newest burn a test added, never a Pantry note that rides on the same burn (Dec 6 2026).
 * A burn can leave a second 'pantry' row with its own tx after (or before) its real row: a refused burn's safety-net credit (rejectBack,
 * from 978,570), an overpay kept in a Fire Sale's grace blocks (graceKeep; gear-stash went red mid-sale at 979,05x), an old-price burn at a
 * halving (halvingKeep), and any later keep note. Rule: a 'pantry' row whose tx also has a row of another kind is a note; skip it.
 * A real pet:pantry burn has no such sibling, so it is returned. Only the last ~200 rows are read (a log holds hundreds of thousands). */
function last(w) {
  const L = w.log, lo = Math.max(0, L.length - 200);
  const note = (i) => { const l = L[i]; if (l.rejectBack || l.graceKeep != null || l.halvingKeep != null) return true; if (l.kind !== 'pantry' || !l.tx) return false;
    for (let j = L.length - 1; j >= lo; j--) if (j !== i && L[j].tx === l.tx && L[j].kind !== 'pantry') return true; return false; };
  for (let i = L.length - 1; i >= lo; i--) if (!note(i)) return L[i];
  return L[L.length - 1];
}
module.exports = { last };
