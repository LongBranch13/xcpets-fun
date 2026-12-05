#!/usr/bin/env node
/* SEASON EGG DRIP (fairness check Dec 3 2026). Dev tooling only. Never signs or broadcasts.
 *   node tools/season-drip-test.js
 * From ACTIVATE_SEASON_DRIP_BLOCK: SEASON_DRIP_DAY eggs go on sale per season day (unsold roll over), a wallet buys at most SEASON_WALLET_DAY a
 * season day (69 a season stays), one egg costs SEASON_EGG_HATCHES hatches. The rules and the check before signing agree; gate off = the old sale. */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const S = 990000, BIG = 9e6, D = V.SEASON.DRIP_DAY, WD = V.SEASON.WALLET_DAY, EH = V.SEASON.EGG_HATCHES;
const W = []; for (let i = 0; i < 12; i++) W.push('bc1qseasondrip' + String(i).padStart(4, '0') + 'x'.repeat(20));
const T0 = V.SEASON.TABLE.slice(), G0 = V.seasonsGate(), D0 = V.seasonDripGate();
V._setSeasonTable([{ n: 1, id: 'test', start: S }]); V._setSeasonsActivation(S); V._setSeasonDripActivation(S);
function play(list, tip) { const hashes = {}; for (let b = S - 50; b <= tip + 10; b++) hashes[b] = fakeHash(b); return V.replay(list, hashes, [], { tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
const sold = w => (w.seasons && w.seasons[1] ? w.seasons[1].sold : 0), mineOf = (w, a) => w.pets.filter(p => p.owner === a && p.season === 1).length;
const lastOf = (w, r) => w.log.filter(l => l.tx === r.tx_hash && !l.rejectBack).pop();

ok(D === 25 && WD === 3 && EH === 10 && D * 28 >= V.SEASON.SUPPLY, 'drip ' + D + ' a day (28 days cover the ' + V.SEASON.SUPPLY + '), ' + WD + ' per wallet a day, ' + EH + ' hatches an egg');

/* 1) price: ten hatches an egg */
let w = play([row(S - 1, W[0], 1, 'pet:hatch')], S + 1);
const p1 = V.seasonPlan(w, S + 2, 1), p3 = V.seasonPlan(w, S + 2, 3);
ok(Math.abs(p1.amount - V.costAt(w, 69 * EH, S + 2)) < 1e-8 && Math.abs(p3.amount - 3 * p1.amount) < 1e-8, 'one season egg costs ' + EH + ' hatches (' + p1.amount + ' each)');
ok(/below season egg cost/.test(V.sendBlock(w, { tag: 'pet:hatchs', amount: V.costAt(w, 69, S + 2) }, S + 1, { me: W[0], pending: [] }) || ''), 'the old one-hatch price is refused before signing');
const under = row(S + 2, W[0], V.costAt(w, 69, S + 2), 'pet:hatchs'); w = play([under], S + 3);
ok(lastOf(w, under).kind === 'rejected' && /below season egg cost/.test(lastOf(w, under).msg), 'and by the rules (' + lastOf(w, under).msg + ')');

/* 2) one wallet: 3 a season day */
const a1 = row(S + 2, W[0], BIG, 'pet:hatchs:3'), a2 = row(S + 3, W[0], BIG, 'pet:hatchs'), a3 = row(S + 144 + 2, W[0], BIG, 'pet:hatchs:3');
w = play([a1, a2], S + 4);
ok(mineOf(w, W[0]) === 3 && lastOf(w, a2).kind === 'rejected' && /3 a day/.test(lastOf(w, a2).msg), 'a 4th egg the same season day is refused by the rules (' + lastOf(w, a2).msg + ')');
const why = V.sendBlock(play([a1], S + 3), { tag: 'pet:hatchs', amount: p1.amount }, S + 3, { me: W[0], pending: [] });
ok(/3 season eggs a day/.test(why || ''), 'and before signing (' + why + ')');
ok(/3 season eggs a day/.test(V.sendBlock(play([], S + 3), { tag: 'pet:hatchs:3', amount: p3.amount }, S + 3, { me: W[0], pending: ['pet:hatchs:3'] }) || ''), 'a buy still on its way counts');
w = play([a1, a3], S + 144 + 3); ok(mineOf(w, W[0]) === 6, 'the next season day the wallet can buy 3 more');

/* 3) many wallets: only the day's eggs */
const day0 = W.slice(0, 10).map((a, i) => row(S + 2 + i, a, BIG, 'pet:hatchs:3'));
w = play(day0, S + 20);
ok(sold(w) === D, 'day 0: ' + D + ' eggs on sale, ' + sold(w) + ' sold to 10 wallets asking for 30');
const l9 = lastOf(w, day0[9]); ok(l9.kind === 'rejected' && /today/.test(l9.msg), 'the 10th wallet is told today\'s eggs are gone (' + l9.msg + ')');
ok(/today’s season eggs are sold out/.test(V.sendBlock(w, { tag: 'pet:hatchs', amount: p1.amount }, S + 20, { me: W[11], pending: [] }) || ''), 'and a new wallet is refused before signing');
const I = V.seasonInfo(w, S + 21, W[0]);
ok(I.eggsLeft === 0 && I.supplyLeft === V.SEASON.SUPPLY - D && I.drip && I.drip.released === D && I.drip.mineToday === 3 && I.drip.nextIn === 144 - 21 && I.eggPrice === V.seasonPlan(w, S + 21, 1).amount, 'seasonInfo: on sale now, left in the season, next drop, my eggs today, price');
const day1 = W.slice(0, 10).map((a, i) => row(S + 146 + i, a, BIG, 'pet:hatchs:3'));
w = play(day0.concat(day1), S + 170); ok(sold(w) === 2 * D, 'day 1: ' + D + ' more (' + sold(w) + ')');

/* 4) unsold eggs roll over */
const slow = [row(S + 2, W[0], BIG, 'pet:hatchs:3')]; for (let i = 0; i < 12; i++) slow.push(row(S + 3 * 144 + 2 + i, W[i], BIG, 'pet:hatchs:3'));
w = play(slow, S + 3 * 144 + 30); ok(sold(w) === 3 + 12 * 3, 'day 3 after a quiet start: every wallet fills (' + sold(w) + ' of ' + 4 * D + ' released)');
ok(V.seasonReleased({ start: S }, S + 27 * 144) === V.SEASON.SUPPLY && V.seasonReleased({ start: S }, S + 26 * 144) === 27 * D, 'the whole supply is on sale by the last season day');

/* 5) gate off: the old all-at-once sale */
V._setSeasonDripActivation(null);
const old = row(S + 2, W[0], BIG, 'pet:hatchs:10'); w = play([old], S + 3);
ok(mineOf(w, W[0]) === 10 && Math.abs(V.seasonPlan(w, S + 3, 1).amount - V.costAt(w, 69, S + 3)) < 1e-8 && !V.seasonInfo(w, S + 3, W[0]).drip, 'gate off: 10 eggs in one burn at one hatch each, no drip');
w = null;
V._setSeasonTable(T0); V._setSeasonsActivation(G0); V._setSeasonDripActivation(D0);
ok(V.seasonDripGate() === V.SEASON.TABLE[0].start, 'the drip switches on with Season 1 (block ' + V.seasonDripGate() + ')');
console.log(fails ? fails + ' FAILED' : 'season drip ok'); process.exit(fails ? 1 : 0);
