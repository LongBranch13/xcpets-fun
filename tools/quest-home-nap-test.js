#!/usr/bin/env node
/* quest-home-nap-test (Dec 7 2026): a Mythic whose quest ends at the block a burn lands in has not come home yet in the page's world (the
 * replay brings it home in that block's sweep, then naps it Q.len / 2 blocks). The check before signing must see that nap: it said OK and the
 * replay refused a party quest with "Nap Time" (#4100, feed cut at 979,132; tools/party-quest-test.js --boot reproduces it).
 * Stub world, no chain: questNap / questWhy / questNapUntil on a pet still holding its finished quest. */
'use strict';
const path = require('path'), ROOT = path.resolve(__dirname, '..');
const V = require('./lib/load-rules').load().V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const code = V.QUEST_CODES[0], Q = V.QUESTS ? V.QUESTS[code] : null, len = Q ? Q.len : 144, b = 979133;
const p = { id: 4100, owner: 'me', stage: 5, quest: { code: code, start: b - len, end: b, tx: 'x' } };
ok(!V.questAway(p, b) && V.questAway(p, b - 1), 'the quest ends at ' + b + ' (away at ' + (b - 1) + ', not at ' + b + ')');
ok(V.questNap(p, b) === true, 'its homecoming has not run in this world: it naps from ' + b);
ok(V.questNapUntil(p, b) === b + len / 2, 'nap until ' + (b + len / 2) + ' (' + V.questNapUntil(p, b) + ')');
ok(V.questNap(p, b + len / 2) === false, 'awake once the nap is over (' + (b + len / 2) + ')');
const home = { id: 4101, owner: 'me', stage: 5, quest: null, napBlocks: len / 2, napUntil: b + len / 2 };
ok(V.questNap(home, b) === true && V.questNapUntil(home, b) === b + len / 2, 'a pet the sweep already brought home: same nap as before');
ok(V.questNap({ id: 1, quest: null }, b) === false && V.questNapUntil({ id: 1 }, b) == null, 'a pet never on a quest: no nap');
console.log(fails ? '\n' + fails + ' failed' : '\nall ok'); process.exit(fails ? 1 : 0);
