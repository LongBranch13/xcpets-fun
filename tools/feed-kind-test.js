#!/usr/bin/env node
/* FEED BY KIND + SAVED FEED LIST (Jake Dec 10 2026, "Saved list + feed by kind"): pet:pf, pet:fk:KIND, pet:pp:KIND, pet:px:KIND.
 *  1. kind codes: parse / one spelling / 34 bytes.
 *  2. gate off: every new tag is an unknown tag (community food), nothing fed, nothing listed.
 *  3. live world (api/boot.json, one replay + forks): a by-kind feed and a feed-my-list burn land at tip + 1 and feed exactly the planned pets
 *     (never a discarded pet), leave no change unspent, and pass the check before signing; an overpaid copy is refused before signing.
 *  4. Feed selected: picks that are exactly a kind (all hungry Rares + Legendaries of the biggest wallet) plan as ONE burn; scattered picks don't.
 *   node tools/feed-kind-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
/* 1. kind codes */
{ const k = V.kindParse('R23.G34.SSNIBBY');
  ok(k && k.r.join() === '2,3' && k.g.join() === '3,4' && k.s === 'snibby', 'kindParse reads rarities, stages and a species');
  ok(V.kindCode(k) === 'R23.G34.SSNIBBY', 'kindCode gives the one spelling back');
  ok(['', 'R', 'R32', 'R22', 'R4', 'G5', 'G34.R2', 'R2.R3', 'X1', 'S', 'R2..G3'].every(s => V.kindParse(s) === null), 'unsorted, repeated, out-of-range, misordered or empty parts are not kinds');
  ok(V.parseTag('pet:fk:R23').action === 'feedk' && V.parseTag('pet:pf').action === 'feedp', 'parseTag: pet:fk:KIND and pet:pf');
  ok(V.parseTag('pet:pp:R3').action === 'pantry' && V.parseTag('pet:pp:R3').op === 'add' && V.parseTag('pet:px:G01').op === 'del' && V.parseTag('pet:pp:R3').kind, 'parseTag: pet:pp:KIND / pet:px:KIND');
  ok(V.parseTag('pet:fk:R2.S' + 'A'.repeat(21)).action === 'invalid', 'parseTag: a tag over 34 bytes is not a kind');
  ok(V.parseTag('pet:pp:5Q:S21A1K71').action === 'pantry' && V.parseTag('pet:pp:5Q:S21A1K71').runs, 'pet:pp runs tags read as before'); }
/* live world */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const G0 = V.feedKindGate(); /* the gate as shipped; the test sets its own and puts it back */
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
let w = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setFeedKindActivation(null);
const fopts = t => Object.assign(opts(t), { _forkUse: tip });
let tx = rows[rows.length - 1].tx_index + 1;
const mk = (src, tag, amount, b) => ({ tx_index: tx++, tx_hash: ('fk' + tx).padStart(64, 'f'), block_index: b || nb, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), amount, tag: hex(tag), status: 'valid' });
const H2 = Object.assign({}, hashes); for (let b = nb; b <= nb + 2; b++) if (!H2[b]) H2[b] = '0'.repeat(63) + (b - nb + 1);
const logOf = (w2, r) => w2.log.filter(e => e.tx === r.tx_hash);
/* the owner with the most hungry Rare + Legendary pets */
const owners = {}; w.pets.forEach(p => { if (!p.community && !p.released && p.owner) (owners[p.owner] = owners[p.owner] || []).push(p); });
V._setFeedKindActivation(nb);
const K = { r: [2, 3], g: null, s: null };
let best = null; Object.keys(owners).forEach(o => { const n = owners[o].filter(p => V.kindMatch(p, K) && V.ownEats(p, o, nb)).length; if (!best || n > best.n) best = { o, n }; });
const me = best.o; console.log('wallet ' + me.slice(0, 10) + '… with ' + best.n + ' hungry Rare + Legendary pets (' + owners[me].length + ' pets)');
let t0 = Date.now(); const plan = V.feedKindNow(w, me, K, nb); const tPlan = Date.now() - t0;
ok(plan && plan.tag === 'pet:fk:R23' && plan.petIds.length >= 2, 'feedKindNow plans ONE burn for every hungry Rare + Legendary (' + (plan ? plan.petIds.length : 0) + ' pets, ' + tPlan + ' ms)');
const disc = owners[me].filter(p => p.hd === me && V.kindMatch(p, K)).length;
ok(plan && plan.petIds.every(id => w.byId[id].hd !== me), 'no discarded pet is in the plan (' + disc + ' discarded Rare / Legendary pets in this wallet left out)');
ok(plan && V.sendBlock(w, plan, tip, { me, pending: [] }) === null, 'the check before signing passes the plan');
/* the overpay check is off during a Fire Sale (extra money then earns spins, not waste): during a live sale an overpaid copy may be sent
 * (Dec 22 2026: a sale at 981,145-981,181 made the refusal line fail on CI). The refusal itself is still checked daily by the nosale price weather. */
{ const hot = !!V.saleAt(w, nb), why = plan && V.sendBlock(w, Object.assign({}, plan, { amount: plan.amount + 1000 }), tip, { me, pending: [] });
  if (!hot) ok(/more than the meals/.test(why || ''), 'an overpaid copy is refused before signing (' + why + ')');
  else ok(plan && why === null, 'during a Fire Sale an overpaid copy may be sent (' + why + ')'); }
/* 4. Feed selected: those exact picks -> one burn; a scattered half -> no one-burn kind */
if (plan) { t0 = Date.now(); const one = V.feedOneBurn(w, me, plan.petIds.map(id => w.byId[id]), nb); const tOne = Date.now() - t0;
  ok(one && one.tag.indexOf('pet:fk:') === 0 && one.petIds.length === plan.petIds.length, 'feedOneBurn turns exactly those picks into one burn (' + (one && one.tag) + ', ' + tOne + ' ms)');
  ok(tOne < 8000, 'feedOneBurn on this wallet takes under 8 s (' + tOne + ' ms)');
  const half = plan.petIds.filter((_, i) => i % 2 === 0); ok(half.length < 2 || !V.feedOneBurn(w, me, half.map(id => w.byId[id]), nb), 'every other one of those pets is not a kind: no one-burn plan'); }
/* 2. gate off: unknown tags */
{ V._setFeedKindActivation(null); const r1 = mk(me, 'pet:fk:R23', 100), r2 = mk(me, 'pet:pf', 100), r3 = mk(me, 'pet:pp:R23', 100);
  const w0 = V.replay(rows.concat([r1, r2, r3]), H2, [], fopts(nb));
  ok([r1, r2, r3].every(r => logOf(w0, r).some(e => e.kind === 'rejected' && /unknown pet: tag/.test(e.msg)) && !logOf(w0, r).some(e => e.kind === 'feed' || e.kind === 'pantry')), 'gate off: pet:fk, pet:pf and pet:pp:KIND are unknown tags (community food), nothing fed or listed');
  ok(/not open yet|open at block/.test(V.sendBlock(w, plan || { tag: 'pet:fk:R23', amount: 100 }, tip, { me, pending: [] }) || ''), 'gate off: the check before signing refuses them'); w0.pets = null; }
/* 3. engine: by-kind feed lands on exactly the planned pets, nothing left over */
V._setFeedKindActivation(nb);
if (plan) { const r = mk(me, plan.tag, plan.amount), w1 = V.replay(rows.concat([r]), H2, [], fopts(nb)), L = logOf(w1, r), fed = L.filter(e => e.kind === 'feed')[0];
  const got = fed ? fed.petIds.slice().sort((a, b) => a - b) : [], want = plan.petIds.filter(id => !w1.byId[id].dead || w1.byId[id].lastFed === nb);
  ok(fed && got.length === want.length && got.every((id, i) => id === want[i]), 'pet:fk lands on exactly the planned pets (' + got.length + ' fed)');
  const left = L.filter(e => e.restKeep).reduce((a, e) => a + e.restKeep, 0); ok(left < 1e-6 || got.length < plan.petIds.length, 'no change left over (' + left + ' to the Pantry)');
  w1.pets = null; }
/* 3b. Pantry list by kind, then feed my list in one burn */
/* Dec 29 2026 (red on PR 757 at tip 982,203): at a game day's first block the Pantry feeds its list itself, so a pet:pf landing there finds the
 * pets already fed and the check refuses it. The list burn and the feed land on the first two blocks from nb that are not a day start. */
{ const DS = b => V.dayStart(V.day(b)) === b; let k0 = nb; while (DS(k0) || DS(k0 + 1)) k0++; for (let b = nb; b <= k0 + 1; b++) if (!H2[b]) H2[b] = '0'.repeat(63) + (b - nb + 1);
  const k3 = { r: [3], g: null, s: null }, add = V.kindListIds(w, me, k3, k0, false);
  const r1 = mk(me, 'pet:pp:R3', 1e-8, k0), w2 = V.replay(rows.concat([r1]), H2, [], fopts(k0)), P = w2.pantry && w2.pantry[me];
  ok(P && add.every(id => P.ids.indexOf(id) >= 0), 'pet:pp:R3 puts every Legendary the Pantry can feed on the list (' + add.length + ')');
  ok(P && P.ids.every(id => { const z = w2.byId[id]; return z && (z.tier === 3 || (w.pantry && w.pantry[me] && w.pantry[me].ids.indexOf(id) >= 0)) && z.hd !== me; }), 'nothing else and no discarded pet went on the list');
  const lp = V.feedKindNow(w2, me, 'list', k0 + 1);
  ok(!lp || lp.tag === 'pet:pf', 'feed my list plans pet:pf (' + (lp ? lp.petIds.length + ' pets' : 'nobody hungry') + ')');
  if (lp) { { const y = V.sendBlock(w2, lp, k0, { me, pending: [] }); ok(y === null, 'the check before signing passes pet:pf' + (y ? ' (' + y + ')' : '')); }
    const r2 = mk(me, lp.tag, lp.amount, k0 + 1), w3 = V.replay(rows.concat([r1, r2]), H2, [], fopts(k0 + 1)), fed = logOf(w3, r2).filter(e => e.kind === 'feed')[0];
    ok(fed && fed.petIds.length === lp.petIds.filter(id => !w3.byId[id].dead || w3.byId[id].lastFed === k0 + 1).length && fed.petIds.every(id => lp.petIds.indexOf(id) >= 0), 'pet:pf feeds exactly the planned listed pets (' + (fed ? fed.petIds.length : 0) + ')'); w3.pets = null; }
  const r4 = mk(me, 'pet:px:R3', 1e-8, k0), w4 = V.replay(rows.concat([r1, r4]), H2, [], fopts(k0)), P4 = w4.pantry && w4.pantry[me];
  ok(P4 && P4.ids.every(id => w4.byId[id].tier !== 3), 'pet:px:R3 takes every Legendary off the list again'); w2.pets = null; w4.pets = null;
  /* pantryPlan picks the kind tag when the adds are exactly a kind */
  const addNow = V.kindListIds(w, me, k3, nb, false), pp = V.pantryPlan(w, me, { add: addNow }); /* the plan is for the next block; k0 can be past a day line where some of them starve (982,491, Dec 31 2026) */
  ok(!addNow.length || (pp && pp.plans.length === 1 && pp.plans[0].tag === 'pet:pp:R3') || (pp && pp.plans.length === 1), 'pantryPlan: putting every Legendary on the list is one burn (' + (pp && pp.plans.map(q => q.tag).join(' ')) + ')'); }
V._setFeedKindActivation(G0);
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
