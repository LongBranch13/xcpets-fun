#!/usr/bin/env node
/* Between raids (Dec 4 2026, display only): js/v2-raid-between.js. node tools/raid-between-test.js
 * Checks: the card shows only when no raid takes hits; the countdown text; a wallet's raid record and its part in the last raid;
 * the hardest hitters use the rules' raidMult; a spar hit uses the raid's own damage (burn x multiplier / 100) and crit odds; the .ics file. */
'use strict';
const { load } = require('./lib/load-rules');
const V = load().V2Rules;
const RB = require('../js/v2-raid-between.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(RB.between({ on: true, raid: null }, 5) === true, 'no raid yet: between');
ok(RB.between({ on: false, raid: null }, 5) === false, 'raids off: no card');
ok(RB.between({ on: true, raid: { live: true, end: 100 } }, 50) === false, 'live raid: no card');
ok(RB.between({ on: true, raid: { live: false, end: 100, killBlock: null } }, 101) === true, 'escaped raid over: between');
ok(RB.between({ on: true, raid: { live: false, end: 100, killBlock: 80 } }, 90) === true, 'boss killed: between');
ok(RB.eta(6) === '1 hour 0 min' && RB.eta(1) === '10 min' && RB.eta(150) === '1 day 1 hour' && RB.eta(0) === '0 min', 'countdown text (10 min a block)');
const pets = [{ raidBadges: [1, 2], raidTrophies: [{ kind: 'top1' }, { kind: 'kill' }], raidRelics: [1] }, { raidBadges: [1] }, { dead: true, raidBadges: [1, 1, 1] }, {}];
const r = RB.record(pets); ok(r.badges === 3 && r.top === 1 && r.kills === 1 && r.relics === 1 && r.pets === 2, 'record: living pets only, trophies split into top-3 and killing blows');
const R = { hits: [{ owner: 'a', hit: 50 }, { owner: 'b', hit: 70 }, { owner: 'a', hit: 30 }, { owner: 'c', hit: 5 }] };
const m = RB.mine(R, 'a'); ok(m.dmg === 80 && m.hits === 2 && m.rank === 1 && m.wallets === 3, 'mine: damage, hits and rank among wallets');
ok(RB.mine(R, 'z').rank === null && RB.mine(R, 'z').dmg === 0, 'mine: sat it out');
const mk = (id, stage, tier, n) => ({ id, stage, tier, stats: { vigor: n, spark: n, grit: n, zoom: n, luck: n } });
const team = [mk(1, 3, 1, 10), mk(2, 5, 3, 1), mk(3, 0, 3, 99), Object.assign(mk(4, 5, 3, 50), { dead: true }), mk(5, 3, 1, 20), mk(6, 1, 0, 5)];
const top = RB.hitters(team, V.raidMult, 3);
ok(top.length === 3 && top[0].p.id === 2 && top[1].p.id === 5 && top[2].p.id === 1, 'hitters: biggest raid multiplier first, eggs and dead pets left out');
ok(top[0].m === V.raidMult(team[1]), 'hitters: the rules\' raidMult');
ok(RB.sparHit(69, 250, 0.5, 0).hit === Math.floor(69 * 250 / 100) && RB.sparHit(69, 250, 0.5, 0).crit === 1, 'spar: burn x multiplier / 100');
ok(RB.sparHit(69, 250, 0.1, 0).crit === 2 && RB.sparHit(69, 250, 0.01, 0).crit === 3, 'spar: 20% double, 5% triple');
const seen = {}; for (let i = 0; i < 400 && Object.keys(seen).length < 3; i++) { const tx = 'tx' + i, c = V.raidCrit(tx); if (seen[c]) continue; seen[c] = 1;
  const p = team[1], dice = c === 3 ? 0.01 : c === 2 ? 0.1 : 0.5; ok(RB.sparHit(71, V.raidMult(p), dice, 0).hit === V.raidDamage(71, p, tx), 'spar = rules raidDamage at crit ' + c); }
let n = { 1: 0, 2: 0, 3: 0 }; for (let i = 0; i < 4000; i++) n[V.raidCrit('t' + i)]++; ok(Math.abs(n[3] / 4000 - 0.05) < 0.02 && Math.abs(n[2] / 4000 - 0.2) < 0.03, 'rules crit odds are 5% / 20% like the spar');
const ics = RB.ics(Date.UTC(2026, 11, 5, 12, 0, 0), 'XCPETS raid', 'https://xcpets.fun/raid.html');
ok(/BEGIN:VEVENT/.test(ics) && /DTSTART:20261205T120000Z/.test(ics) && /TRIGGER:-PT15M/.test(ics), '.ics: one event at the opening time with a reminder');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
