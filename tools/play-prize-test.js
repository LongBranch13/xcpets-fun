#!/usr/bin/env node
/* PLAY PRIZES (fairness check Dec 3 2026, Jake: "1 meal per raid, 1 per fight"). From ACTIVATE_PLAY_PRIZE_BLOCK both sides of a finished fight
 * get 1 Pantry meal (one per wallet), and every wallet that hit a raid gets 1 when the raid settles, won or escaped. Gate off = no credit.
 * Synthetic burns on a snapshot; nothing is broadcast. node tools/play-prize-test.js */
'use strict';
const assert = require('assert');
const { load, row, snap, fakeHash } = require('./lib/load-rules');
const c = load(), V = c.V2Rules, s0 = snap('snap-972550.json'), TIP = s0.tip;
const H = Object.assign({}, c.XCPETS_BLOCK_HASHES, s0.hashes); for (let b = TIP + 1; b <= TIP + 1200; b++) if (!H[b]) H[b] = fakeHash(b);
let pass = 0; const t = (n, fn) => { fn(); pass++; console.log('ok   ' + n); };
const G = TIP + 1; V._setFeedRunsActivation(G); V._setPantryActivation(G);
const run = (extra, tip, gate) => { V._setPlayPrizeActivation(gate); return V.replay(s0.rows.concat(extra), H, [], { tip, live: c.LiveEngine.RealCore }); };
const base = run([], TIP + 40, null), D = V.day(TIP + 5);
const okp = p => !p.dead && !p.released && !p.neglected && p.stage >= 2 && !p.community && !(p.fightDays || {})[D] && p.owner;
const by = {}; base.pets.filter(okp).forEach(p => (by[p.owner] = by[p.owner] || []).push(p.id));
const [X, Y] = Object.keys(by).filter(o => by[o].length >= 2).sort((a, b) => by[b].length - by[a].length);
const bal = (w, a) => (w.pantry && w.pantry[a] ? w.pantry[a].bal : 0), B = TIP + 5, F0 = base.fights.length;
const fight = [row(B, X, 690, 'pet:fight:' + by[X][0] + ':' + by[Y][0]), row(B + 1, Y, 690, 'pet:accept:' + (F0 + 1))];
t('gate on: both fighters get 1 Pantry meal', () => { const w = run(fight, TIP + 40, G), f = w.fights[F0], meal = V.costsAt(w, B + 1).feedMin;
  assert.strictEqual(f.status, 'done', 'fight finished'); assert.strictEqual(JSON.stringify(f.prized.slice().sort()), JSON.stringify([X, Y].sort()));
  assert(Math.abs(bal(w, X) - bal(base, X) - meal) < 1e-8 && Math.abs(bal(w, Y) - bal(base, Y) - meal) < 1e-8, 'one meal each (' + meal + ')');
  assert(/1 Pantry meal each/.test(w.log.find(l => l.kind === 'fightDone' && l.fightId === f.id).msg)); });
t('gate off: no credit', () => { const w = run(fight, TIP + 40, null), f = w.fights[F0]; assert.strictEqual(f.status, 'done'); assert(!f.prized && bal(w, X) === bal(base, X) && bal(w, Y) === bal(base, Y)); });
/* raids: one small chip hit by two wallets, the boss escapes, both are paid once at end + 6 */
V._setRaidActivation(G); V._setRaidV2Activation(G);
const hits = [row(G + 2, X, 1000, 'pet:hatch'), row(G + 3, Y, 1000, 'pet:hatch'), row(G + 4, X, 1000, 'pet:hatch')], END = G + 432 + 10;
t('gate on: every raid hitter gets 1 meal when the raid escapes, once per wallet', () => { const w = run(hits, END, G), w0 = run(hits, END, null), R = w.raids[0];
  assert.strictEqual(R.result, 'escaped'); assert.strictEqual(JSON.stringify(R.prized.slice().sort()), JSON.stringify([X, Y].sort()));
  const meal = V.costsAt(w, R.decided + 6).feedMin; assert(Math.abs(bal(w, X) - bal(w0, X) - meal) < 1e-8 && Math.abs(bal(w, Y) - bal(w0, Y) - meal) < 1e-8);
  assert(w.log.some(l => l.kind === 'raidPrize' && /2 wallets/.test(l.msg)) && !w0.log.some(l => l.kind === 'raidPrize') && !w0.raids[0].prized); });
console.log('play-prize: ' + pass + ' passed'); 
