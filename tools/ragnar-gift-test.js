// Ragnar Vigor gift (js/v2-rules.js ragnarGift, ACTIVATE_RAGNAR_GIFT_BLOCK). Offline, nothing is signed.
// Replays api/boot.json up to one block before the gate and checks the gift there: only Ragnar Kekbeard #73324 (gains a Vigor 33 carry)
// and Naking #205411 (Vigor -> 33) may change. Once the gate is mined, the live world (the run's shared checkpoint) must carry the gift.
// Dec 20 2026: both worlds come from tools/lib/fork-replay.js (the stop at 977,519 starts from the newest era before it, the live world is
// the shared default checkpoint) instead of two replays of their own from the first burn (224 s; the replay budget allows one).
// node tools/ragnar-gift-test.js [--boot api/boot.json]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const FR = require('./lib/fork-replay');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), bootF = A.indexOf('--boot') >= 0 ? A[A.indexOf('--boot') + 1] : path.join(ROOT, 'api/boot.json');
const boot = JSON.parse(fs.readFileSync(bootF, 'utf8'));
function knownHashes() { const x = { window: {} }; x.window.window = x.window; x.self = x.window; vm.createContext(x); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), x); return x.window.XCPETS_BLOCK_HASHES || x.XCPETS_BLOCK_HASHES || {}; }
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const H = Object.assign({}, knownHashes(), boot.hashes);
/* Fixtures age: the gate (977,520) was mined on Nov 25 2026. The mechanics are checked on the world one block
 * before the gate (a replay stopped there), and once the boot tip is past the gate, the live replay must carry the gift. */
const replayTo = (rows, tip, o) => { const c = FR.load(); return { c, w: c.V2Rules.replay(rows, H, [], Object.assign({ tip, live: c.LiveEngine && c.LiveEngine.RealCore, dex: boot.dex || undefined }, o || {})) }; };
const w0tip = Math.min(boot.tip, 977519), R0 = replayTo(boot.rows.filter(r => r.block_index <= w0tip), w0tip), ctx = R0.c, w = R0.w, V = ctx.V2Rules, G0 = V.ACTIVATE_RAGNAR_GIFT_BLOCK, mined = boot.tip >= G0;
ok(G0 === 977520 && V.RAGNAR_GIFT.pet === 73324 && V.RAGNAR_GIFT.value === 33, 'gate 977,520, Ragnar #73324, Vigor 33');
ok(w0tip < G0 && !w.ragnarGift, 'replayed to ' + w0tip + ', before the gate: the gift has not fired');
const sig = p => JSON.stringify({ stats: p.stats, carried: p.carried || [], owner: p.owner, species: p.species, dead: !!p.dead, stage: p.stage, tier: p.tier });
const before = {}; w.pets.forEach(p => { before[p.id] = sig(p); }); const nV = /* fixture-ok: replay stops at 977,519 (history) */ w.byId[205411].stats.vigor, nOther = Object.assign({}, w.byId[205411].stats), logN = w.log.length;
V.ragnarGift(w, G0 - 1); ok(!w.ragnarGift, 'one block before the gate: nothing happens');
V.ragnarGift(w, G0); ok(w.ragnarGift === G0, 'at the gate: the gift fires once');
const changed = w.pets.filter(p => before[p.id] !== sig(p)).map(p => p.id).sort((a, b) => a - b);
console.log('     pets that change: ' + JSON.stringify(changed));
ok(JSON.stringify(changed) === '[73324,205411]', 'only Ragnar #73324 and Naking #205411 change');
const after = /* fixture-ok: history replay */ sig(w.byId[73324]); V.ragnarGift(w, G0 + 10); ok(sig(w.byId[73324]) === after, 'never fires twice');
const byOn = w.byId, byOff = { 205411: { stats: nOther } };
const R = byOn[73324], N = byOn[205411];
ok(R && (R.carried || []).some(c => c.stat === 'vigor' && c.value === 33 && c.from === 93702 && c.gift), 'Ragnar carries Vigor 33 from Ladoyupip #93702 ' + JSON.stringify(R && R.carried));
ok(N && N.stats.vigor === 33 && nV === 25, 'Naking Vigor 25 -> 33');
['spark', 'grit', 'zoom', 'luck'].forEach(k => ok(N.stats[k] === byOff[205411].stats[k], 'Naking ' + k + ' unchanged (' + N.stats[k] + ')'));
ok(w.log.length === logN, 'adds no log entries');
if (mined) {
  const live = replayTo(boot.rows, boot.tip, { _forkSave: true }).w, LR = live.byId[73324], LN = live.byId[205411]; /* fixture-ok: a retired pet is reported and skipped below */
  ok(live.ragnarGift === G0, 'boot tip ' + boot.tip + ' is past the gate: the live replay fired the gift');
  /* Only what the gift itself writes is checked on the live world. Naking's own stats keep moving with normal play after the gate (a Cold Storage
   * quest shard gave +1 Vigor at 977,920; quest boosts, power grants or a zombie turn can follow), so an exact live Vigor goes red as the chain
   * moves. The gift's exact effect (Vigor 25 -> 33, nothing else) is checked above on the world at the gate. */
  if (!LR) console.log('     Ragnar #73324 is no longer in the live world (retired dead pet): carry check skipped');
  else ok((LR.carried || []).some(c => c.stat === 'vigor' && c.value === 33 && c.from === 93702 && c.gift), 'live world: Ragnar carries the gifted Vigor 33 (Naking now Vigor ' + (LN && LN.stats.vigor) + ', after later play)');
} else console.log('     boot tip ' + boot.tip + ' is before the gate: live check skipped');
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
