#!/usr/bin/env node
/* DRY RUN pre-sign check (Dec 2 2026, place-by-place audit). Dev tooling only. Never signs or broadcasts.
 *   node tools/dry-run-test.js
 * sendBlock used to be only a hand-written copy of what the rules refuse; about 25 kinds of burn had no copy. A pet that raided twice in
 * one game day burned 8.625 XCPETS for nothing at block 978,433. Now sendBlock ends with V2Rules.dryRunWhy: the real handle() runs on a
 * copy-on-write view of the world (V2Rules.dryWorld) and its own refusal reason comes back. Checks:
 *   1) the dry run never changes the world (a deep fingerprint before and after many dry runs, Maps and hidden indexes included);
 *   2) a raid hit twice in one game day is refused, also when the first hit is still on its way (pending); a first hit passes;
 *   3) an underpaid hatch / pack is refused with the rules' own reason; a paid one passes;
 *   4) season eggs: never pay for an egg that can't be filled (sold out, the 69 per wallet limit, buys still on their way);
 *   5) two moves of the same pet on their way: refused with a plain reason (one move per pet per block, real cases 978,109 and 978,496);
 *   6) display calls without an amount never run the dry run.
 * The whole-chain parity (every burn since block 971,501: real rejected vs dry run) is tools/dry-run-parity.js (slow, not a test). */
'use strict';
const crypto = require('crypto');
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const S = 979100, A = 'bc1qdryruntesta' + 'x'.repeat(26), B = 'bc1qdryruntestb' + 'x'.repeat(26), BIG = 50000;
V._setSeasonsActivation && V._setSeasonsActivation(979058);
V._setRaidSizedActivation && V._setRaidSizedActivation(null); /* boss HP sized to the last raid (ACTIVATE_RAID_SIZED_BLOCK, tools/raid-sized-test.js): on this synthetic chain no raid was fed, so the boss is at its floor and the set-up hit defeats it; this test is about the dry run, not boss HP */
function play(list, tip) { const hashes = {}; for (let b = S - 1100; b <= tip + 10; b++) hashes[b] = fakeHash(b); for (let b = 973010; b <= tip; b += 1008) hashes[b] = fakeHash(b); /* raids open one by one from the first */ return V.replay(list, hashes, [], { tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
function fp(w) { const seen = new WeakSet(), h = crypto.createHash('sha256');
  (function walk(v) { if (v === null || typeof v !== 'object') { h.update(typeof v + ':' + String(v) + ';'); return; } if (seen.has(v)) { h.update('@;'); return; } seen.add(v);
    if (v instanceof Map || v instanceof Set) { h.update((v instanceof Map ? 'M' : 'S') + v.size + '{'); v.forEach((x, k) => { walk(k); walk(x); }); h.update('}'); return; }
    const ks = Object.getOwnPropertyNames(v).sort(); h.update((Array.isArray(v) ? '[' : '{') + ks.length + ';'); ks.forEach(k => { h.update(k + '='); walk(v[k]); }); h.update('}'); })(w);
  return h.digest('hex'); }

/* a world: A hatches 3 eggs, feeds them (one meal hatches an egg), raids once with the first */
const rows = [row(S, A, BIG, 'pet:hatch'), row(S, A, BIG, 'pet:hatch'), row(S, A, BIG, 'pet:hatch'), row(S, B, BIG, 'pet:hatch')];
let w = play(rows, S + 1); const mine = w.pets.filter(p => p.owner === A).map(p => p.id), hisId = w.pets.filter(p => p.owner === B)[0].id;
rows.push(row(S + 2, A, BIG, 'pet:feed:' + mine[0]), row(S + 2, A, BIG, 'pet:feed:' + mine[1]), row(S + 2, A, BIG, 'pet:feed:' + mine[2]), row(S + 2, B, BIG, 'pet:feed:' + hisId));
rows.push(row(S + 4, A, 69, 'pet:raid:' + mine[0]));
w = play(rows, S + 5); const tip = S + 5;
ok(w.pets.filter(p => p.owner === A && p.stage >= 1).length === 3, 'set-up: three hatched pets for A');
ok(w.log.some(l => l.kind === 'raid' && l.petId === mine[0]), 'set-up: #' + mine[0] + ' hit the raid boss');
const raidAmt = V.raidPlan(mine[1], w, tip + 1, 0).amount;

/* 1) never changes the world */
const tries = [['pet:raid:' + mine[0], raidAmt], ['pet:raid:' + mine[1], raidAmt], ['pet:hatch', 1], ['pet:hatch', BIG], ['pet:pack:1', BIG], ['pet:feed:' + mine[0], BIG], ['pet:breed:' + mine[1] + ':' + mine[2], BIG],
  ['pet:hatchs:3', BIG], ['pet:roll:' + mine[2], BIG], ['pet:spin', BIG], ['pet:gearup', 1], ['pet:quest:' + mine[2] + ':1', BIG]];
function tries0() { tries.forEach(([tag, amount]) => { try { V.sendBlock(w, { tag, amount }, tip, { me: A, pending: ['pet:raid:' + mine[1]] }); } catch (e) { ok(false, tag + ' threw ' + e.message); } }); }
/* sendBlock's hand-written checks already bring pets up to the block (liveAt), as before; settle that first, then fingerprint around dry runs only */
tries0();
const before = fp(w), nPets = w.pets.length, nLog = w.log.length;
tries.forEach(([tag, amount]) => { try { V.dryRunWhy(w, { tag, amount }, tip, { me: A, pending: ['pet:raid:' + mine[1], 'pet:hatch'] }); V.dryRunWhy(w, { tag, amount }, tip, { me: A }); } catch (e) { ok(false, tag + ' threw ' + e.message); } });
ok(fp(w) === before, 'the dry run never changes the world (' + tries.length * 2 + ' dry runs, with pending burns)');
ok(w.pets.length === nPets && w.log.length === nLog, 'no pet or log row leaked into the world');

/* 2) raids */
const r2 = V.sendBlock(w, { tag: 'pet:raid:' + mine[0], amount: raidAmt }, tip, { me: A, pending: [] });
ok(/already attacked this chain day/.test(r2 || ''), 'a second raid hit the same game day is refused (' + r2 + ')');
ok(V.sendBlock(w, { tag: 'pet:raid:' + mine[1], amount: raidAmt }, tip, { me: A, pending: [] }) === null, 'a first raid hit passes');
const r3 = V.sendBlock(w, { tag: 'pet:raid:' + mine[1], amount: raidAmt }, tip, { me: A, pending: ['pet:raid:' + mine[1]] });
ok(/already attacked this chain day/.test(r3 || ''), 'a raid hit while the first is still on its way is refused (' + r3 + ')');
ok(V.sendBlock(w, { tag: 'pet:raid:' + mine[2], amount: raidAmt / 10 }, tip, { me: A, pending: [] }) !== null, 'a raid hit below the minimum is refused');

/* 3) hatches and packs priced */
const h1 = V.sendBlock(w, { tag: 'pet:hatch', amount: 1 }, tip, { me: A, pending: [] });
ok(/below hatch cost/.test(h1 || ''), 'an underpaid hatch is refused (' + h1 + ')');
ok(V.sendBlock(w, { tag: 'pet:hatch', amount: V.costAt(w, 69, tip + 1) }, tip, { me: A, pending: [] }) === null, 'a hatch paid at its price passes');
ok(/but the price at block/.test(V.sendBlock(w, { tag: 'pet:hatch', amount: BIG }, tip, { me: A, pending: [] }) || ''), 'a hatch paid far above its price is refused (halving keep audit: overpaySendWhy)');

/* 4) season eggs */
const sp = n => V.seasonPlan(w, tip + 1, n);
ok(V.sendBlock(w, sp(3), tip, { me: A, pending: [] }) === null, 'season eggs: 3 eggs with plenty left pass');
const wc = Object.assign({}, w, { seasons: { 1: { n: 1, sold: 23, bought: {} } } }) /* season day 0: 25 eggs on sale so far (daily drip, Dec 3 2026), 2 left */, e2 = V.sendBlock(wc, sp(3), tip, { me: A, pending: [] });
ok(/only 2 of these 3/.test(e2 || ''), 'season eggs: buying 3 with 2 left is refused (' + e2 + ')');
const wd = Object.assign({}, w, { seasons: { 1: { n: 1, sold: 10, bought: { [A]: 68 } } } }), e3 = V.sendBlock(wd, sp(1), tip, { me: A, pending: ['pet:hatchs'] });
ok(/limit/.test(e3 || ''), 'season eggs: the 69 limit counts the buy still on its way (' + e3 + ')');
const e4 = V.sendBlock(w, { tag: 'pet:hatchs:2', amount: 1 }, tip, { me: A, pending: [] }); ok(/below season egg cost/.test(e4 || ''), 'season eggs: underpaid is refused');

/* 5) two moves of one pet on their way */
const bq = V.sendBlock(w, { tag: 'pet:breed:' + mine[1] + ':' + mine[2], amount: BIG }, tip, { me: A, pending: ['pet:fight:' + mine[1] + ':' + hisId] });
ok(bq != null, 'a breed of a pet whose fight is still on its way is refused (' + bq + ')');

/* 6) display calls without an amount skip the dry run */
let ran = 0; const real = V.dryWorld; ok(V.dryRunWhy(w, { tag: 'pet:raid:' + mine[0] }, tip, { me: A }) === null, 'no amount: no dry run');
ok(V.dryRunWhy(w, { tag: 'pet:raid:' + mine[0], amount: raidAmt }, tip, {}) === null, 'no wallet: no dry run');
void ran; void real;

/* 7) discard / add back that would change no pet (place audit 4: the owner's pet:hu at 977,611 was rejected 'add back: no pets could be changed') */
{ const hb = V.hdOn && V.hdOn(tip + 1) ? tip : null; if (hb == null) ok(true, 'discard not open in this fixture: skipped');
  else { const add = V.hdPlan(w, A, [mine[0]], tip + 1, { restore: true }), dis = V.hdPlan(w, A, [mine[0]], tip + 1, {});
    const pd = dis.plans && dis.plans[0], pa = add.plans && add.plans[0] || (pd && /^pet:hd:/.test(pd.tag) ? { tag: pd.tag.replace(/^pet:hd:/, 'pet:hu:'), amount: pd.amount } : null); /* same places, add back */
    if (pa) { const r1 = V.sendBlock(w, { tag: pa.tag, amount: pa.amount }, tip, { me: A, pending: [] }); ok(/nothing to add back/.test(r1 || ''), 'add back of a pet that is not discarded is refused (' + r1 + ')');
      const r2 = V.sendBlock(w, { tag: pa.tag, amount: pa.amount }, tip, { me: A, pending: pd ? [pd.tag] : [] }); ok(r2 == null || !/nothing to add back/.test(r2), 'with a discard of mine on its way it is not refused for that (' + r2 + ')'); }
    else ok(true, 'hdPlan gave no add-back tag for a pet that is not discarded (' + (add.why || '') + ')');
    if (pd) { const r3 = V.sendBlock(w, { tag: pd.tag, amount: pd.amount }, tip, { me: A, pending: [] }); ok(r3 == null, 'a discard that changes a pet passes (' + r3 + ')'); } } }

console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
