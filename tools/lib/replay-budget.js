/* Replay budget (Dec 20 2026). tools/run-tests loads this into every test file it starts (--require, like price-weather.js).
 *
 * Why: one replay of the live chain (api/boot.json) took ~3 min alone at block 980,939, ~4 on a busy CI machine, and it keeps growing
 * with the chain (the world gets bigger every day). Tests that replayed it two or three times crept from ~300 s to the 600 s limit one by
 * one (mythic-headstart-full, move-order-fix-full, new-life, dip-full, special-baby on Dec 18-19; ~30 more at 400-590 s) and failed every
 * pull request that ran them. A time cap can't tell a slow test from a busy machine; counting the work can.
 *
 * Rule: a test file may run at most ONE heavy replay of its own. Heavy = it replays 1,000+ blocks above HEAVY_FROM with 300+ live burns
 * in them, from the first burn or from a checkpoint that far back. Free: forks of a checkpoint near the tip (tools/lib/fork-replay.js
 * _forkUse), a start from a recent era checkpoint, and building the run's shared default checkpoint (_forkSave with the rules file's own
 * gates: whichever test comes first builds it for everyone). A file that needs more says so with a comment `replay-budget: N (why)`
 * (at most 2; more than that belongs in its own file, as the *-full-test.js files are).
 * Over budget: a FAIL line at exit naming each heavy replay (its blocks, where it started, seconds), so run-tests fails the file.
 * Only the test process run-tests starts is counted (not its children or worker threads).
 * Test: node tools/replay-budget-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const HEAVY_FROM = 976000, HEAVY_BLOCKS = 1000, HEAVY_ROWS = 300, MAX_DECLARED = 2;

/* heavy(rows, tip, from): from = the block the replay continued from (null = the first burn) */
function heavy(rows, tip, from) {
  const lo = Math.max(HEAVY_FROM, from == null ? 0 : from);
  if (!(tip - lo >= HEAVY_BLOCKS)) return false;
  let n = 0; for (const r of rows || []) if (r && r.block_index > lo && r.block_index <= tip && ++n >= HEAVY_ROWS) return true;
  return false;
}
function budgetOf(src) { const m = /replay-budget:\s*(\d+)/.exec(src || ''); return m ? Math.min(MAX_DECLARED, +m[1]) : 1; }

function install() {
  const vm = require('vm'), list = [];
  let depth = 0;
  function wrap(ctx) {
    try {
      const V = ctx && (ctx.V2Rules || (ctx.window && ctx.window.V2Rules));
      if (!V || V.__budget || typeof V.replay !== 'function') return;
      const orig = V.replay; Object.defineProperty(V, '__budget', { value: 1 });
      V.replay = function (rows, hashes, ops, opts) {
        if (depth > 0) return orig.apply(this, arguments);
        depth++; ctx.__forkLastFrom = undefined; const t = Date.now();
        try { return orig.apply(this, arguments); }
        finally {
          depth--; const o = opts || {}, tip = o.tip;
          const from = ctx.__forkLastFrom !== undefined ? ctx.__forkLastFrom : (o._resume && o._resume.tip != null ? o._resume.tip : null);
          if (tip != null && heavy(rows, tip, from)) {
            const D = ctx.__forkDisk, shared = !!(o._forkSave && D && ctx.__forkDefault && typeof ctx.__forkGates === 'function' && D.firstDiff(ctx.__forkGates(), ctx.__forkDefault, tip) === Infinity);
            list.push({ tip, from, s: Math.round((Date.now() - t) / 1000), shared });
          }
        }
      };
    } catch (e) { }
  }
  const rc = vm.runInContext; vm.runInContext = function (c, ctx) { const x = rc.apply(this, arguments); wrap(ctx); return x; };
  const sc = vm.Script.prototype.runInContext; vm.Script.prototype.runInContext = function (ctx) { const x = sc.apply(this, arguments); wrap(ctx); return x; };
  process.on('exit', () => {
    const own = list.filter(x => !x.shared); if (!own.length) return;
    let src = ''; try { src = fs.readFileSync(process.argv[1], 'utf8'); } catch (e) { }
    const B = budgetOf(src), d = own.map(x => 'to ' + x.tip + ' from ' + (x.from == null ? 'the first burn' : x.from) + ' (' + x.s + ' s)').join(', ');
    try { fs.writeSync(1, '\n' + (own.length > B ? 'FAIL replay budget: ' + own.length + ' heavy replays of the live chain in this file, budget ' + B + ' (' + d + '). Start from the shared checkpoints in tools/lib/fork-replay.js (_forkSave / _forkUse, eras) or move the check to its own *-full-test.js file; see tools/lib/replay-budget.js'
      : 'replay budget: ' + own.length + ' of ' + B + ' heavy replays (' + d + ')') + '\n'); } catch (e) { }
  });
}

if (process.env.XP_REPLAY_BUDGET === '1' && String(process.ppid) === process.env.XP_RUN_TESTS_PID && require('worker_threads').isMainThread) install();
module.exports = { heavy, budgetOf, HEAVY_FROM, HEAVY_BLOCKS, HEAVY_ROWS, MAX_DECLARED };
