#!/usr/bin/env node
/* HatchBot audit (Dec 3 2026): no lost posts, no stacked raid posts, late posts say when, varied lines. No network, sends nothing.
 *   node tools/hatchbot-post-safety-test.js
 * 1) A post Telegram REFUSED is sent again next run (up to RETRY_TRIES), never resent when it may have landed ('unsure').
 * 2) A raid boss that drops past several HP marks between two runs posts ONE line (the deepest mark), and the others never post later.
 * 3) A post that goes out 3+ blocks after its moment says the block and how long ago.
 * 4) The common zombie lines are not one sentence every time, and the same event always gets the same line. */
'use strict';
const A = require('../hatchbot/announce.js');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
const quiet = fn => async (...a) => { const l = console.log; console.log = () => {}; try { return await fn(...a); } finally { console.log = l; } };

(async () => {
  /* 1) refused -> retried next run; unsure -> never resent */
  const S = { posted: [] }, seen = new Set(), save = () => {};
  const posts = [{ key: 'raise-a', at: 100, text: 'A rose', prio: 3 }, { key: 'raise-b', at: 100, text: 'B rose', prio: 3 }, { key: 'raise-c', at: 100, text: 'C rose', prio: 3 }];
  const plan = { 'raise-a': false, 'raise-b': 'unsure', 'raise-c': true }, got = [];
  const send = (p, t) => { got.push(p.key + '|' + t); return plan[p.key]; };
  let r = await quiet(A.sendQueue)(S, posts, seen, new Set(), save, 100, send, 0);
  ok('run 1: all three sent once', got.length === 3);
  ok('run 1: the refused post waits for the next run', S.retry.length === 1 && S.retry[0].key === 'raise-a' && S.retry[0].tries === 1);
  ok('run 1: the maybe-posted one is NOT queued again (no double post)', !S.retry.some(x => x.key === 'raise-b'));
  ok('run 1: nothing given up yet', r.gaveUp === 0);
  got.length = 0;
  r = await quiet(A.sendQueue)(S, [], seen, new Set(), save, 104, send, 0);
  ok('run 2: the refused post goes out again even though its key is already in memory', got.length === 1 && /^raise-a\|A rose/.test(got[0]));
  ok('run 2: and says it is late (4 blocks)', /block 100, 4 blocks ago/.test(got[0]));
  for (let i = 2; i < A.RETRY_TRIES; i++) r = await quiet(A.sendQueue)(S, [], seen, new Set(), save, 105 + i, send, 0);
  ok('after ' + A.RETRY_TRIES + ' refusals it stops and counts a give-up (red run)', S.retry.length === 0 && r.gaveUp === 1);
  plan['raise-a'] = true; S.retry = [{ key: 'raise-a', at: 100, text: 'A rose', tries: 1 }]; got.length = 0;
  await quiet(A.sendQueue)(S, [], seen, new Set(), save, 101, send, 0);
  ok('a retry that works leaves nothing queued', S.retry.length === 0 && got.length === 1);

  /* 3) late line */
  ok('on time: no late line', A.lateLine(100, 101) === '' && A.lateLine(100, 102) === '');
  ok('3+ blocks late: block and how long ago', A.lateLine(978572, 978582) === '\n⏱️ Went down at block 978,572, 10 blocks ago.');
  ok('a post at the tip (roundups, raid marks) is never "late"', A.lateLine(978582, 978582) === '');

  /* 2) raid marks: replay-free world with one live raid */
  const mkW = left => ({ log: [], pets: [], byId: {}, seasons: {}, raids: [{ n: 7, boss: 'x', hp: 1000, left, open: 1, end: 999, killBlock: null, order: [], chipTotal: 0 }] });
  const V = { raidBossById: () => ({ name: 'Big Boss', art: null }), RAID: { CHIP_PCT: 2 } };
  const marks = ev => ev.filter(e => /^raid-hp-/.test(e.key));
  const run = left => marks(A.collect(V, mkW(left), 50, 40));
  ok('raid at 80%: no mark yet', run(800).length === 0);
  let ev = run(80);
  ok('raid 80% -> 8% in one run: ONE post, the deepest mark (FINISH HIM)', ev.length === 1 && ev[0].key === 'raid-hp-7-10' && /FINISH HIM/.test(ev[0].text));
  ok('...and the 50% and 25% marks ride along so they never post later', JSON.stringify(ev[0].keys) === JSON.stringify(['raid-hp-7-50', 'raid-hp-7-25']));
  ev = run(400);
  ok('raid at 40%: just HALFWAY', ev.length === 1 && ev[0].key === 'raid-hp-7-50' && ev[0].keys.length === 0);
  /* capSmall: a skipped small post marks its ride-along keys too */
  const seen2 = new Set(), S2 = { cap: Array(8).fill(Date.now()) };
  A.capSmall([{ key: 'raid-hp-7-25', keys: ['raid-hp-7-50'], prio: 3, at: 50, text: 'x' }], S2, seen2, Date.now());
  ok('a mark the quiet limits skip also retires the marks it covered', seen2.has('raid-hp-7-25') && seen2.has('raid-hp-7-50'));

  /* 4) varied lines, stable per event */
  const mkLog = (kind, msg, tx) => ({ log: [{ kind, msg, tx, block: 45 }], pets: [], byId: { 5: { id: 5, name: 'Rot', species: 'pepe' } }, seasons: {}, raids: [] });
  const V2 = { speciesLabel: s => s };
  const lines = new Set(), again = new Set();
  for (let i = 0; i < 40; i++) { const e = A.collect(V2, mkLog('raise', 'raised #5 (2.5 times', 'tx' + i), 50, 40)[0]; lines.add(e.text.split(' ')[1]); }
  for (let i = 0; i < 5; i++) again.add(A.collect(V2, mkLog('raise', 'raised #5 (2.5 times', 'txsame'), 50, 40)[0].text);
  ok('zombie raises: more than one line across 40 raises (' + lines.size + ')', lines.size >= 3);
  ok('the same raise always gets the same line (no double post on a rerun)', again.size === 1);
  ok('every raise line still says the death power and links the pet', A.collect(V2, mkLog('raise', 'raised #5 (2.5 times', 'q'), 50, 40)[0].text.includes('2.5 times its death power') && /pet\.html\?id=5/.test(A.collect(V2, mkLog('raise', 'raised #5 (2.5 times', 'q'), 50, 40)[0].text));
  console.log(fails.length ? '' : 'all passed');
  if (fails.length) { console.log(fails.length + ' FAILED'); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
