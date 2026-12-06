/* work-clock (Dec 6 2026, issue 572: places-perf's "mate search" went red on main at 800 ms on a busy shared runner while it took 605 ms on
 * a quiet machine). A test that judges code by wall-clock milliseconds judges the MACHINE: CI runs 4 test files at once next to other jobs, so
 * the same code can take 2-5x longer there. Two better ways, in order of preference:
 *   1. count the work (calls, items sorted, cards built): see places-perf's mate search and tools/time-cap-guard-test.js;
 *   2. when only time can show it (an O(n^2) slip, a slice that got too long), judge it against THIS machine's speed right now:
 *        const WC = require('./lib/work-clock');
 *        ok(ms < WC.cap(50), '... in ' + ms + ' ms (' + WC.note() + ')');
 *      cap(ms) = ms when the machine runs the reference loop at the quiet-laptop speed, and grows with the slowdown (never shrinks).
 *   In a browser page: `await page.evaluate(WC.PAGE)` returns the page's slowdown factor (same loop), then WC.capAt(ms, factor).
 * The reference loop is ~5-8 ms of mixed work (sort, objects, strings, Map) on a quiet laptop; it is timed several times right when asked and the
 * median is used, so a load spike during the measured code is very likely seen by the reference too. */
'use strict';
const REF_MS = 5; /* the loop's median on a quiet fast machine (Dec 6 2026: 7.7-8.8 ms on a cloud box running another test, so a cap there is ~1.7x) */
function loop() {
  const a = []; let s = 0;
  for (let i = 0; i < 20000; i++) a.push({ id: i, k: (i * 7919) % 10007, n: 'p' + i });
  a.sort((x, y) => x.k - y.k || x.id - y.id);
  const m = new Map(); for (let i = 0; i < a.length; i++) { m.set(a[i].n, a[i].k); s += a[i].n.length; }
  for (let i = 0; i < 20000; i += 3) s += m.get('p' + i) || 0;
  return s;
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Number(process.hrtime.bigint()) / 1e6);
let last = null;
/** factor(): how many times slower than a quiet machine this machine is right now (>= 1). Times the loop 7 times and takes the median. */
function factor() {
  loop(); const t = [];
  for (let i = 0; i < 7; i++) { const a = now(); loop(); t.push(now() - a); }
  t.sort((x, y) => x - y); const med = t[3];
  last = Math.max(1, med / REF_MS); return last;
}
/** capAt(ms, f): the cap scaled by a slowdown factor measured elsewhere (a browser page). */
function capAt(ms, f) { return Math.round(ms * Math.max(1, Number(f) || 1)); }
/** cap(ms): a millisecond cap that grows with how loaded this machine is right now. */
function cap(ms) { return capAt(ms, factor()); }
function note() { return 'machine ' + (last ? last.toFixed(1) : '?') + 'x slower than quiet'; }
/* the same loop for page.evaluate: returns the page's own slowdown factor */
const PAGE = '(() => { const REF_MS = ' + REF_MS + '; ' + loop.toString() + '; const now = () => performance.now(); loop(); const t = [];' +
  ' for (let i = 0; i < 7; i++) { const a = now(); loop(); t.push(now() - a); } t.sort((x, y) => x - y); return Math.max(1, t[3] / REF_MS); })()';
module.exports = { factor, cap, capAt, note, PAGE, REF_MS };
