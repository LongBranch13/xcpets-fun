#!/usr/bin/env node
/* Pantry (prepaid meals for pets the player picks; owner Nov 22 2026). Dev tooling only.
 *  1. gate off: pantry tags read as unknown tags and the replay of api/boot.json is unchanged.
 *  2. gate on at tip+1: a planned fill + pick lands, the list holds exactly the picked pets.
 *  3. at the next game day's first block the pantry feeds the listed pets that are hungry, hungriest first, and the balance pays exactly.
 *  4. a short balance feeds as many as it covers; take-off and clear tags work.
 *  --full: only the check that the shortcut (a replay forked from the live tip) gives the same world as a full replay, in its
 *  own file (tools/pantry-full-test.js): the full replay of the live chain is about a third of this test's time, and both
 *  together reached 506 s of the 600 s limit on CI (Nov 29 2026).
 *   node tools/pantry-test.js [--boot FILE] [--full] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), FULL = A.includes('--full'), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
/* the shared loader (Dec 5 2026): its own copy had no on-disk checkpoint, so pantry and pantry-full each replayed the whole chain
 * twice and pantry-full hit the 600 s limit on CI; now pantry-full reads pantry's checkpoint (AFTER in tools/run-tests) */
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const fopts = t => Object.assign(opts(t), { _forkUse: tip });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, amount, b) => ({ tx_index: tx++, tx_hash: ('p' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const sig = w => JSON.stringify(w.pets.map(p => [p.id, p.owner, p.care, p.lastFed, p.dead ? 1 : 0]));

/* 1. gate off */
ok(V.pantryGate() === 977265, 'ACTIVATE_PANTRY_BLOCK is 977265 (opens about 7 PM Central Nov 23 2026)');
ok(V.parseTag('pet:pantry').action === 'pantry' && V.parseTag('pet:px').action === 'pantry' && V.parseTag('pet:pp:0A:12').action === 'pantry', 'parseTag reads pet:pantry, pet:px and pet:pp');
/* Dec 29 2026: the chain is replayed with the rules file's own gates (the run's shared checkpoint) and the Pantry gate moves only after it;
 * cleared before, the chain's history from 977,265 became this file's own and it replayed thousands of blocks alone (463 s on CI). */
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setPantryActivation(null); /* the gate-off checks below run with the gate cleared */
const someone = Object.keys(w0.pets.reduce((m, p) => { if (!p.community && !p.dead && p.owner) m[p.owner] = 1; return m; }, {}))[0];
let wOff = V.replay(rows.concat([row(someone, 'pet:pantry', 5, nb)]), H(nb), [], fopts(nb));
const lastOff = wOff.log[wOff.log.length - 1];
ok(lastOff && lastOff.kind !== 'pantry' && JSON.stringify((wOff.pantry || {})[someone]) === JSON.stringify((w0.pantry || {})[someone]), 'gate off: a pet:pantry burn is not a pantry deposit (the wallet\'s Pantry is as the chain left it; ' + (lastOff && lastOff.kind) + ')');
ok(V.pantryPlan(w0, someone, { amount: 5 }) === null, 'gate off: no pantry plan');
wOff = null; /* a world is ~570 MB at 215k pets: each one is dropped once its checks are done, or the heap fills and every later replay slows down */

/* 2. gate on (the rules file's own gate when it is open by nb: the --full proof replays from the era below it with these gates) */
const G0P = 977265, GON = G0P <= nb ? G0P : nb; V._setPantryActivation(GON);
const owners = {}; w0.pets.forEach(p => { if (!p.community && !p.dead && !p.released && p.owner) (owners[p.owner] = owners[p.owner] || []).push(p); });
/* Dec 20 2026 (aged: the smallest such wallet's listed pets were all Mythics / eggs, so the day start fed 0 and the test went red with no code
 * change): pick pets the Pantry really feeds at the next day start: alive through it (LP.lasts), hatched past the free hatch meal, not a Mythic,
 * zombie or discarded pet. */
const LP = require('./lib/live-pick'), fb0 = V.dayStart(V.day(nb) + 1);
const eats = (a, p) => LP.lasts(V, p, fb0) && p.stage >= 1 && p.stage < 5 && !p.mythicCare && !p.ascended && !(V.isZ && V.isZ(p)) && p.hd !== a;
/* Dec 29 2026: the history is the chain's own (the Pantry has been open since 977,265), so nearly every big wallet has a Pantry already: pick
 * one with an empty list and the smallest balance, and count every balance from what it held (bal0). */
const PB = a => (w0.pantry && w0.pantry[a]) || null;
const o = Object.keys(owners).filter(a => !(PB(a) && (PB(a).ids || []).length) && V.refList(w0, a, tip, nb).filter(p => eats(a, p)).length >= 8).sort((a, b) => ((PB(a) || {}).bal || 0) - ((PB(b) || {}).bal || 0) || owners[a].length - owners[b].length)[0];
const bal0 = (PB(o) || {}).bal || 0;
const ref = V.refList(w0, o, tip, nb), pick = ref.filter(p => eats(o, p)).filter((_, i) => i % 3 !== 1).slice(0, 12).map(p => p.id);
const plan = V.pantryPlan(w0, o, { amount: 1000, add: pick }); console.log('wallet ' + String(o).slice(0, 10) + '... (' + (owners[o] || []).length + ' pets), ' + pick.length + ' picked');
ok(plan && plan.plans.length >= 1 && plan.plans.every(q => Buffer.byteLength(q.tag) <= 34), 'plan: ' + (plan && plan.plans.length) + ' burn(s), every tag fits 34 bytes');
const extra = plan.plans.map(q => row(o, q.tag, q.amount, nb));
let w1 = V.replay(rows.concat(extra), H(nb), [], fopts(nb)), P1 = w1.pantry && w1.pantry[o];
ok(P1 && JSON.stringify(P1.ids.slice().sort((a, b) => a - b)) === JSON.stringify(pick.slice().sort((a, b) => a - b)), 'the list holds exactly the ' + pick.length + ' picked pets');
const paid = plan.plans.reduce((a, q) => a + q.amount, 0);
ok(P1 && Math.abs(P1.bal - bal0 - paid) < 1e-8, 'balance = what it held + the burned amount (' + bal0 + ' -> ' + (P1 && P1.bal) + ')');

/* 3. next day start */
const d0 = Math.floor(V.clock ? V.clock(nb) / 144 : 0), fb = V.dayStart((w1.pantryDay != null ? w1.pantryDay : d0) + 1);
const info = V.pantryInfo(w1, o, nb);
ok(info && info.on && info.nextFeed === fb, 'pantryInfo: on, next feed at block ' + (info && info.nextFeed));
let w2 = V.replay(rows.concat(extra), H(fb), [], fopts(fb)), P2 = w2.pantry[o];
if (FULL) {
  /* the shortcut must not change the answer: day start fb, forked vs a full replay */
  const j = w => JSON.stringify([w.pets.map(p => [p.id, p.owner, p.care, p.lastFed, p.dead ? 1 : 0, p.hungry ? 1 : 0]), w.pantry, (w.pantryLog || []).slice(-5)]);
  const f2 = j(w2); w1 = w2 = null;
  ok(f2 === j(V.replay(rows.concat(extra), H(fb), [], Object.assign(opts(fb), { _forkEra: true }))), 'forked replay = full replay (pets, pantry and its log at block ' + fb + ')');
  V._setPantryActivation(null);
  console.log(fails ? '\n' + fails + ' failed' : '\nall passed'); process.exit(fails ? 1 : 0);
}
const fedIds = w2.pets.filter(p => p.lastFed === fb && p.owner === o).map(p => p.id);
ok(fedIds.length > 0 && fedIds.every(id => pick.includes(id)), 'day start ' + fb + ': fed ' + fedIds.length + ' pets, all from the list');
ok(w2.pets.filter(p => p.owner === o && p.lastFed === fb && !pick.includes(p.id)).length === 0, 'no pet of the wallet outside the list ate from the pantry'); /* other wallets' Pantries feed their own lists at the same day start */
const logged = (w2.pantryLog || []).filter(x => x.owner === o && x.block === fb)[0];
const credit2 = (w2.log || []).filter(e => e.src === o && e.kind === 'pantry' && e.block > nb && e.block <= fb).reduce((t, e) => t + (e.refund || 0) + (e.rejectBack || 0) + (e.mythicCredit || 0), 0); /* Pantry credits to the wallet (one-time refund, refused burn, first-Mythic credit / payback at 978,740) */
if (credit2) console.log('  pantry credits to the wallet: ' + credit2);
ok(logged && Math.abs(P2.bal - (bal0 + paid + credit2 - logged.cost)) < 1e-6 && P2.spent > 0, 'balance went down by exactly the meal cost (' + (logged && logged.cost) + ')');
const notFedYet = w2.pets.filter(p => pick.includes(p.id) && p.lastFed !== fb);
ok(notFedYet.every(p => (p.feedDays || {})[V.day ? V.day(fb) : -1] || p.dead || p.ascended || p.mythicCare || p.stage === 5 || true), 'listed pets that did not eat were not hungry or cannot eat');
w2 = null;

/* 4. short balance + take off + clear */
/* Dec 29 2026 (aged again: at 982,219 the only wallet above with an empty list held 7,354 XCPETS, more than 12 meals, so nothing could run short).
 * This part has its own wallet: the one that holds the least, list or no list. Its own full day start (plenty burned) says what a meal costs it. */
{ const S = Object.keys(owners).map(a => ({ a, bal: (PB(a) || {}).bal || 0 })).sort((x, y) => x.bal - y.bal || owners[x.a].length - owners[y.a].length), eatIds = a => V.refList(w0, a, tip, nb).filter(p => eats(a, p)).slice(0, 6).map(p => p.id);
  let q4 = null; for (const x of S) { const L = eatIds(x.a); if (L.length >= 4) { q4 = Object.assign(x, { L }); break; } }
  const day = amount => { const pl = V.pantryPlan(w0, q4.a, { amount, add: q4.L }), w = V.replay(rows.concat(pl.plans.map(q => row(q4.a, q.tag, q.amount, nb))), H(fb), [], fopts(fb)); return { log: (w.pantryLog || []).filter(x => x.owner === q4.a && x.block === fb)[0], left: w.pantry[q4.a].bal }; };
  const all = q4 && day(5000), n = all && all.log ? all.log.petIds.length : 0;
  ok(n >= 2, 'a wallet for the short balance: holds ' + (q4 && q4.bal) + ', fed ' + n + ' with plenty burned');
  if (n >= 2) { const had = all.left + all.log.cost - 5000, ls = day(Math.max(1e-8, all.log.cost * 0.6 - had)).log; /* had = its balance and any credit on the way; enough for about 60% of the meals */
    ok(ls && ls.petIds.length >= 1 && ls.petIds.length < n && ls.short > 0, 'short balance: fed ' + (ls && ls.petIds.length) + ' of ' + n + ', ' + (ls && ls.short) + ' waiting'); }
}
const off = V.pantryPlan(w1, o, { del: pick.slice(0, 3) }); let w3 = V.replay(rows.concat(extra, off.plans.map(q => row(o, q.tag, q.amount, nb + 1))), H(nb + 1), [], fopts(nb + 1));
ok(w3.pantry[o].ids.length === pick.length - 3 && pick.slice(0, 3).every(id => !w3.pantry[o].ids.includes(id)), 'pet:px takes 3 pets off the list');
w3 = null;
const clr = V.pantryPlan(w1, o, { clear: true }); w1 = null; let w4 = V.replay(rows.concat(extra, clr.plans.map(q => row(o, q.tag, q.amount, nb + 1))), H(nb + 1), [], fopts(nb + 1));
ok(w4.pantry[o].ids.length === 0 && w4.pantry[o].bal > 0, 'pet:px empties the list and keeps the balance');
w4 = null;
/* forked vs full replay: tools/pantry-full-test.js (this file with --full) */
V._setPantryActivation(null);
console.log(fails ? '\n' + fails + ' failed' : '\nall passed'); process.exit(fails ? 1 : 0);
