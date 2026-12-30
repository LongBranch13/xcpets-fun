#!/usr/bin/env node
/* DAILY SEASON EGGS IN ONE BURN (Dec 15 2026, players: "the daily Frozen Eggs should be 1 burn"). Dev tooling only. Never signs or broadcasts.
 *   node tools/season-one-burn-test.js
 * The season bar's button (js/season-bar.js buyPlan) buys every season egg the wallet can still get today in ONE pet:hatchs:N burn, counts eggs
 * already on the way (V2Mock.myPending), and the plan it makes passes the rules' check before signing and hatches all N in the replay. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load, row, fakeHash, ROOT } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const S = 990000, BIG = 9e6, WD = V.SEASON.WALLET_DAY;
const A = 'bc1qseasononeburn' + 'x'.repeat(26), B = 'bc1qseasononeburnb' + 'y'.repeat(25);
V._setSeasonTable([{ n: 1, id: 'test', start: S }]); V._setSeasonsActivation(S); V._setSeasonDripActivation(S);
function play(list, tip) { const hashes = {}; for (let b = S - 50; b <= tip + 10; b++) hashes[b] = fakeHash(b); return V.replay(list, hashes, [], { tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
const mine = (w, a) => w.pets.filter(p => p.owner === a && p.season === 1).length;

/* the season bar in a vm with the page's parts stubbed (the real rules, a world, a tip, the pending list) */
function bar(w, tip, me, pending) {
  const noop = () => { }, doc = { readyState: 'complete', addEventListener: noop, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {}, setAttribute: noop }), head: { appendChild: noop }, body: { insertBefore: noop } };
  const win = { V2Rules: V, V2Mock: { ME: me, world: () => w, state: () => ({ tip }), myPending: () => pending || [] } };
  const sb = { window: win, document: doc, location: { search: '' }, fetch: () => new Promise(noop), sessionStorage: { getItem: () => null }, setInterval: noop, console };
  win.window = win; vm.createContext(sb); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/season-bar.js'), 'utf8'), sb);
  return win.XcpSeasonBar;
}
const planFor = (w, tip, me, pending) => bar(w, tip, me, pending).buyPlan(V.seasonInfo(w, tip + 1, me));
const gate = (w, pl, tip, me, pending) => V.sendBlock(w, { tag: pl.tag, amount: pl.amount }, tip + 1, { me, pending: pending || [] });

/* 1) a fresh day: one burn for all of today's eggs */
let tip = S + 1, w = play([row(S - 1, A, 1, 'pet:hatch')], tip);
let pl = planFor(w, tip, A);
ok(pl && pl.n === WD && pl.tag === 'pet:hatchs:' + WD, 'fresh day: one burn for all ' + WD + ' eggs (' + (pl && pl.tag) + ')');
ok(pl && Math.abs(pl.amount - V.seasonPlan(w, tip + 1, WD).amount) < 1e-8, 'priced by the rules\' own plan (' + (pl && pl.amount) + ' XCPETS)');
ok(pl && gate(w, pl, tip, A) == null, 'passes the check before signing');
const r1 = row(tip + 1, A, pl.amount, pl.tag); w = play([row(S - 1, A, 1, 'pet:hatch'), r1], tip + 2);
ok(mine(w, A) === WD, 'the one burn hatches all ' + WD + ' (' + mine(w, A) + ')');
ok(planFor(w, tip + 2, A) === null, 'no button once today\'s eggs are bought');

/* 2) one already bought today: the button takes the rest */
tip = S + 1; const one = row(S + 1, B, BIG, 'pet:hatchs'); w = play([one], S + 2);
pl = planFor(w, S + 2, B);
ok(pl && pl.n === WD - 1 && gate(w, pl, S + 2, B) == null, 'after 1 egg: one burn for the other ' + (WD - 1) + ' (' + (pl && pl.tag) + ')');

/* 3) eggs on the way count: never pay for an egg that can't be filled */
w = play([row(S - 1, A, 1, 'pet:hatch')], S + 1);
const pend = [{ tx: 'p1', tag: 'pet:hatchs:2', from: 'tracker' }];
pl = planFor(w, S + 1, A, pend);
ok(pl && pl.n === WD - 2 && pl.tag === (WD - 2 === 1 ? 'pet:hatchs' : 'pet:hatchs:' + (WD - 2)), 'with 2 eggs on the way: ' + (pl && pl.tag));
ok(planFor(w, S + 1, A, [{ tx: 'p2', tag: 'pet:hatchs:' + WD }]) === null, 'all of today\'s eggs on the way: no button');

/* 4) no wallet: no button */
ok(bar(w, S + 1, null).buyPlan(V.seasonInfo(w, S + 2, null)) === null, 'view without a wallet: no button');

console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
