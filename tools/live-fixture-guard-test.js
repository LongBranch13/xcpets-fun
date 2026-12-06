#!/usr/bin/env node
/* Live-chain fixtures must not rot (Dec 3 2026).
 * gear-drops-test went red on every branch with no code change: its Common pet (picked "alive now") was about to starve as the chain
 * aged. Main had gone red the same way before (Nov 29: a wallet that now holds Dust, a meal that finished the White Rabbit, eggs that
 * may eat twice). A test that replays the real chain must pick pets that hold for every block it touches: tools/lib/live-pick.js.
 *   node tools/live-fixture-guard-test.js
 * Fails when a test that reads the live chain (api/boot.json, fork-replay, feed-pull, api/pets) picks
 *   - a living pet (`.find(p => ... !p.dead ...)` / `.filter(...)`) or a grave (`p.dead && ...`) with no horizon check
 *     (LP.lasts / LP.graveLasts, or starvesBy, retireDeadDue, deathBlock), or
 *   - a pet by a hard-coded number (`byId[12345]`, `pets[12345]`) that today's chain may have retired,
 * unless the line says `fixture-ok: <reason>` (a count, a display, history at a fixed block, a check of what the rule wrote).
 * .every / .some lines are checks of results, not picks, and are not read. */
'use strict';
const fs = require('fs'), path = require('path'), DIR = __dirname;
const LIVE = /boot\.json|fork-replay|forkReplay|feed-pull|api\/pets/;
const PICK = /\.(find|filter)\(\s*\(?\s*([a-z])\s*\)?\s*=>/g;
const GUARD = /\b(lasts|graveLasts)\(|starvesBy|retireDeadDue|deathBlock|fixture-ok:/;
const fails = [], ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails.push(n); };
function bad(line) {
  if (GUARD.test(line)) return null;
  let m; PICK.lastIndex = 0;
  while ((m = PICK.exec(line))) {
    const v = m[2], body = line.slice(m.index);
    if (new RegExp('!\\s*' + v + '\\.dead\\b').test(body)) return 'picks a living pet with no horizon (LP.lasts)';
    if (new RegExp('(=>\\s*|&&\\s*)' + v + '\\.dead\\s*&&').test(body)) return 'picks a grave with no horizon (LP.graveLasts)';
  }
  if (/\b(byId|pets)\[\s*\d{3,}\s*\]/.test(line)) return 'names a live pet by a fixed number';
  /* Dec 5 2026: an assert that a gate is still ahead of the feed tip turns red on its own at every switch-on (move-order-fix at 978,830) */
  const ac = /\bok\((.*?),\s*['"`]/.exec(line); /* the asserted condition: ok(cond, 'label' ...) */
  if (ac && /(Gate\(\)|\bG0|\bgate0?)\s*>=?\s*tip\b(?!\s*[-+])/.test(ac[1])) return 'asserts a gate is still ahead of the tip (red at its switch-on)';
  return null;
}
const files = fs.readdirSync(DIR).filter(f => /-test\.(js|mjs)$/.test(f) && f !== path.basename(__filename));
let live = 0, found = [];
files.forEach(f => { const s = fs.readFileSync(path.join(DIR, f), 'utf8'); if (!LIVE.test(s)) return; live++;
  s.split('\n').forEach((line, i) => { const why = bad(line); if (why) found.push(f + ':' + (i + 1) + ' ' + why + '\n      ' + line.trim().slice(0, 160)); }); });
ok('reads ' + live + ' live-chain tests', live > 20);
ok('every live-chain pick holds through the test (' + found.length + ' do not)', found.length === 0);
found.forEach(x => console.log('   ' + x));
/* Dec 5 2026: an assert that a gate ships off (=== null) turns red the day the daily rules bundle sets it (seance-net, gear-crates, eternal-war).
 * Every test, live or not: say what the gate is, never that it must be null. */
function nullGate(line) { if (GUARD.test(line)) return null; const ac = /\bok\((.*?),\s*['"`]/.exec(line);
  return ac && /(Gate\(\)|\bG0\b|\bgate0?\b)\s*===?\s*null(?!\s*(\|\||\?))/.test(ac[1]) && !/(Gate\(\)|\bG0\b|\bgate0?\b)\s*===?\s*null\s*\|\|/.test(ac[1]) ? 'asserts a gate is still null (red when the bundle sets it)' : null; }
const nulls = [];
files.forEach(f => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').forEach((line, i) => { if (nullGate(line)) nulls.push(f + ':' + (i + 1) + '\n      ' + line.trim().slice(0, 160)); }));
ok('no test asserts a gate is still null (' + nulls.length + ' do)', nulls.length === 0);
nulls.forEach(x => console.log('   ' + x));
ok('a gate-null assert is caught', !!nullGate("ok(V.seanceNetGate() === null, 'ships off');") && !!nullGate("ok(gate0 === null, 'off');") && !nullGate("ok(G0 == null || Number.isInteger(G0), 'gate');") && !nullGate("ok(V.crateGate() === null ? !V.crateOn(9) : true, 'x');"));
/* the reader itself */
ok('a bare living pick is caught', !!bad("const P = w0.pets.find(p => p.owner === me && !p.dead && !p.released);"));
ok('a bare grave pick is caught', !!bad("const g = w.pets.find(p => p.dead && !p.released);"));
ok('a hard-coded pet is caught', !!bad("const ned = w.byId[205414];"));
ok('a gate-ahead assert is caught', !!bad("ok(G0 == null || G0 > tip, 'gate ahead');") && !bad("ok(Number.isFinite(V.dipGate()), 'set' + (V.dipGate() > tip ? ' above' : ''));"));
ok('LP.lasts passes', !bad("const P = w0.pets.find(p => p.owner === me && LP.lasts(V, p, LP.until(nb)));") && !bad("const P = w0.pets.find(p => !p.dead && LP.lasts(V, p, end));"));
ok('fixture-ok passes, .every is not a pick', !bad("const n = w.pets.filter(p => !p.dead).length; // fixture-ok: a count") && !bad("ok(P.every(p => !p.dead), 'alive');"));
/* the helper */
const LP = require('./lib/live-pick');
const Vs = { starvesBy: (p, b) => p.starve != null && p.starve <= b, retireDeadDue: (w, p, b) => p.retire != null && p.retire <= b };
ok('lasts: alive through the horizon', LP.lasts(Vs, { id: 1 }, 100) && !LP.lasts(Vs, { id: 1, starve: 90 }, 100) && !LP.lasts(Vs, { id: 1, dead: true }, 100) && !LP.lasts(Vs, { id: 1, community: true }, 100));
ok('graveLasts: still a grave at the horizon', LP.graveLasts(Vs, {}, { dead: true }, 100) && !LP.graveLasts(Vs, {}, { dead: true, retire: 50 }, 100) && !LP.graveLasts(Vs, {}, { dead: true, released: true }, 100) && !LP.graveLasts(Vs, {}, {}, 100));
ok('until: last burn + margin', LP.until(1000) === 1000 + LP.MARGIN && LP.until(1000, 20) === 1020);
if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall passed');
