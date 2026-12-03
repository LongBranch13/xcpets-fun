#!/usr/bin/env node
/* The daily recap counts what happened, not burns (Nov 29 2026). No network, sends nothing.
 *   node tools/hatchbot-recap-truth-test.js
 * Jake ground 2,000 pets on Nov 28 in ONE burn (pet:grind:2000:U) and the recap said "1 pet thrown in the Meat Grinder".
 * Root cause: recapFor counted burn tags and printed each one as a pet / spin / offering. The same mistake was on other lines:
 * a pet:ut burn that used 3,056 saved spins was "1 gear spin" (ut was not even counted), 54 seance-part burns (162 pieces) were
 * "54 altar offerings", 2 unanswered challenges were "2 fights", and burns the rules refused were counted as done.
 * The recap now reads the game's own log (the server's recent burn lines, view/p/99903.json) through auto.js logTally.
 * Fixture: tools/fixtures/recap-log-nov28.json = the real log of Nov 28 (CT) from a full replay. */
const fs = require('fs'), path = require('path');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'recap-log-nov28.json'), 'utf8'));

(async () => {
  const A = await import('../hatchbot/auto.js');
  const H0 = 977905, H1 = 978030; /* the day is blocks H0+1 .. H1 */

  /* 1) the real Nov 28 log */
  const t = A.logTally(FIX.log, H0, H1);
  ok('Grinder: 2,000 pets from one burn (the recap said 1)', t.grind === 2000);
  ok('altar: 162 pieces from 54 seance-part burns', t.offered === 162);
  ok('3 zombies raised, 1 pet eaten by a zombie', t.raised === 3 && t.eaten === 1);
  ok('2 challenges nobody accepted are not fights', t.fights === 0);
  ok('16 quests started, 14 pool dips, 1 gear spin, 12 pet tokens', t.quests === 16 && t.dips === 14 && t.spins === 1 && t.tokens === 12);
  ok('fed pets come from the feed lines (every pet of a multi-pet feed)', t.fedIds.size >= 50);
  ok('blocks outside the day are left out', A.logTally(FIX.log, H1, H1 + 100).grind === 0);

  /* 2) the other shapes one burn can have */
  const s = A.logTally([
    { block: 10, kind: 'roll', msg: 'used 3056 saved spins on 100 picked pets · 61 left', spins: Array.from({ length: 3056 }, (_, i) => ({ petId: i })) },
    { block: 10, kind: 'feed', msg: 'fed 3 pets #1, #2, #3', petIds: [1, 2, 3], petId: 1 },
    { block: 10, kind: 'feed', msg: 'fed #3 (care 69)', petId: 3 },
    { block: 10, kind: 'chores', msg: 'daily chores: ✓ feed', petIds: [4, 5], petId: 4, chores: 1 },
    { block: 10, kind: 'chores', msg: 'daily chores: ✓ wagmi', petIds: [], petId: null, chores: 1 },
    { block: 10, kind: 'resurrect', msg: '#9 Resurrection failed (roll 4985, needed under 2886): turned to dust forever', petId: 9 },
    { block: 10, kind: 'resurrect', msg: '#8 is ALIVE again with a halo (roll 4855, needed under 6009)', petId: 8 },
    { block: 10, kind: 'quest', msg: '#7 came home from The Wizard\'s Tower: Solid Loot', petId: 7, quest: { code: 'wiz' } },
    { block: 10, kind: 'rejected', msg: 'seance part: #197061: dead' },
    { block: 10, kind: 'rpl', msg: 'pledged 4 to the Resurrection of #6 (12 points)', petId: 6 },
    { block: 10, kind: 'zfeed', msg: '#5 ate 3 pets (#1, #2, #3): hunger full', petId: 5 },
    { block: 10, kind: 'grind', msg: 'Meat Grinder: ground 7 pets into 9 meat (meter 9)' },
  ], 9, 10);
  ok('pet:ut: every saved spin it used counts', s.spins === 3056);
  ok('a feed of 3 pets is 3 pets, a pet fed twice is one pet, chores feeds count', s.fedIds.size === 5);
  ok('a failed Resurrection is not a pet back from the dead', s.back === 1);
  ok('a quest coming home is not a new quest', s.quests === 0);
  ok('a refused burn counts for nothing; Resurrection sacrifices are their own count, not seance offerings', s.offered === 0 && s.resPets === 4);
  ok('a failed Resurrection is counted as dust', s.dust === 1);
  ok('zombie snacks count the pets eaten', s.eaten === 3);
  ok('a grind line without ids reads the count from the line', s.grind === 7);

  /* 3) the whole recap, with a stand-in for mempool.space (block at a time) and no pet pictures */
  const DAY = [Date.UTC(2026, 10, 28, 6), Date.UTC(2026, 10, 29, 6)], AT = { [DAY[0] / 1000]: H0, [DAY[1] / 1000]: H1, [(DAY[0] - 864e5) / 1000]: H0 - 144 };
  globalThis.fetch = async (u, o) => {
    const m = /timestamp\/(\d+)$/.exec(String(u));
    if (m && AT[m[1]] != null) return { ok: true, json: async () => ({ height: AT[m[1]] }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const P = { tip: H1 + 40, d: { species: ['pepe'], speciesLabel: ['Pepe'], status: ['alive', 'dead', 'released'] }, rows: [] };
  const W = { tip: H1 + 40, cm: { current: null }, everMythic: {}, fights: [] };
  const boot = { tip: H1 + 40, rows: [{ status: 'valid', block_index: H0 + 85, source: 'a', quantity: String(69e8), tag: Buffer.from('pet:grind:2000:U').toString('hex') }] };
  const rlog = { from: FIX.from, tip: FIX.tip, log: FIX.log };
  const r = await A.recapFor(DAY, P, W, {}, boot, rlog);
  ok('recap says 2,000 pets thrown in the Meat Grinder', /2,000 pets thrown in the Meat Grinder/.test(r.text || ''));
  ok('recap says 3 dead pets rose as zombies and 162 pets and gear offered at seances', /162 pets and gear offered at seances/.test(r.text || '') && /3 dead pets rose as zombies/.test(r.text || ''));
  ok('recap never calls a challenge a fight', !/\bfights?\b/.test(r.text || ''));
  ok('recap passes the post guard', r.text && A.violations(r.text).length === 0);
  const w1 = await A.recapFor(DAY, P, W, {}, boot, null);
  ok('no log: the recap waits instead of guessing', !w1.text && /log/.test(w1.wait || ''));
  const w2 = await A.recapFor(DAY, P, W, {}, boot, { from: H0 + 50, tip: H1, log: FIX.log });
  ok('a log that starts mid-day: the recap waits', !w2.text);
  const n = await A.recapFor(DAY, P, W, {}, boot, null, { noLog: true });
  ok('last try without the log: posts, but leaves out every line only the log can count', !!n.text && !/Grinder|altar|quest|spin|dip/.test(n.text));

  /* 4) nothing in the recap counts burn tags any more */
  const src = fs.readFileSync(path.join(__dirname, '..', 'hatchbot', 'auto.js'), 'utf8'), body = src.slice(src.indexOf('export async function recapFor'), src.indexOf('/* ---------------------------------------------------------------- FOMO'));
  ok('recapFor does not read burn tags', !/\.tag\b/.test(body));

  console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
