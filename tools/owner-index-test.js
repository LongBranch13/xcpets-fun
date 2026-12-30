#!/usr/bin/env node
/* Owner index (Dec 6 2026, back-end scale audit: refList / hdPlaceList walked every pet for each tag that names places, ~20% of a
 * full replay). While a replay runs, js/v2-rules.js keeps a per-address index of pets (ownIxList / ownIxNote / ownIxDrop) and the
 * two lists run their filter on that address's pets only. The answers must be the very same lists as the full scan.
 * This replays the real chain (api/boot.json) with self.XP_OWN_IX_CHECK set: every indexed refList / hdPlaceList answer is also
 * computed with the full scan and the replay throws on the first difference. It also checks the index was really used (counts > 0),
 * and that outside a replay (pages, planners) the lists still come from the full scan (an owner change made outside the rules shows up).
 * The digest itself is checked by tools/rebuild-bench.js --compare origin/main (SAME).
 *   node --max-old-space-size=6000 tools/owner-index-test.js [--boot FILE] [--tip N] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const bootFile = path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json'));
if (!fs.existsSync(bootFile)) { console.log('skip: no ' + bootFile + ' (run node tools/feed-pull.js)'); process.exit(0); }
const boot = JSON.parse(fs.readFileSync(bootFile, 'utf8'));
const tip = +(opt('--tip') || boot.tip);
const hc = { window: {} }; hc.window.window = hc.window; hc.self = hc.window; vm.createContext(hc);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), hc);
const hashes = Object.assign({}, hc.window.XCPETS_BLOCK_HASHES || hc.XCPETS_BLOCK_HASHES || {}, boot.hashes);
const rows = boot.rows.filter(r => r.block_index <= tip);

/* Dec 20 2026: with every answer also scanned in full, a replay from the first burn took 540-600 s of the 600 s on CI. The index is rebuilt
 * whenever a replay starts from a saved world (reindex) and kept up burn by burn after that, so the check starts from the run's era
 * checkpoint below SPAN blocks before the tip (tools/lib/fork-replay.js; the whole chain when there is none) and checks every answer after it. */
const SPAN = 3000, seen = {};
const ctx = require('./lib/fork-replay').load({ globals: { XP_OWN_IX_CHECK: seen } }); /* read once when the rules load */
let w = null, err = null;
const t0 = Date.now();
try { w = ctx.V2Rules.replay(rows.slice(), hashes, [], { tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore, dex: boot.dex || null, _forkEraBelow: tip - SPAN }); } catch (e) { err = e; }
const from = ctx.__forkLastFrom;
ok(!err, 'replay to ' + tip + ' from ' + (from == null ? 'the first burn' : 'the era at ' + from) + ' with every indexed list checked against the full scan' + (err ? ': ' + String(err.message || err).split('\n')[0] : '') + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
ok((seen.refList || 0) > 0, 'refList answered from the index ' + (seen.refList || 0) + ' times');
ok((seen.hdPlaceList || 0) > 0, 'hdPlaceList answered from the index ' + (seen.hdPlaceList || 0) + ' times');

if (w) {
  /* Outside a replay nothing is indexed: move a pet by hand (as a page's addInPlace or a test does) and the list follows at once. */
  const V = ctx.V2Rules, A0 = w.tip || tip, nb = A0 + 1;
  const own = V && V.refList ? Array.from(new Set(w.pets.slice(-2000).map(p => p.owner).filter(Boolean))) : [];
  let P = null; for (const o of own) { const L = V.refList(w, o, A0, nb); if (L.length && L[0].lastGot == null) { P = L[0]; break; } } /* fixture-ok: a pet on its owner's list at the tip only */
  if (P) {
    const was = P.owner, to = 'bc1qowneridxtest000000000000000000000000000';
    const before = V.refList(w, to, A0, nb).length;
    P.owner = to;
    const after = V.refList(w, to, A0, nb).map(p => p.id);
    P.owner = was;
    ok(before === 0 && after.length === 1 && after[0] === P.id, 'outside a replay refList scans (a hand-moved pet #' + P.id + ' shows up at once)');
  } else console.log('skip: no pet on any recent owner\'s list to move');
}
w = null;
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
