#!/usr/bin/env node
/* 1-of-1 starving warning (Dec 3 2026): js/v2-one-guard.js (display only). danger() lists the wallet's living, non-Mythic one-of-a-kind pets
 * (rules p.supreme of 1, or a three-way hybrid) that starve within 2 days, soonest first; never Mythics, other wallets' pets, ordinary pets,
 * dead or zombie pets. The 9 game pages load it.   node tools/one-guard-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = vm.createContext({ document: { body: null }, location: { pathname: '/play.html' }, localStorage: { getItem: () => null, setItem() {} }, setInterval() {} });
ctx.window = ctx; vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-own.js'), 'utf8'), ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-one-guard.js'), 'utf8'), ctx);
const G = ctx.V2OneGuard; ok(!!G && typeof G.danger === 'function', 'V2OneGuard.danger is there');
const ME = 'bc1qoneguardtest', TIP = 979000, one = { id: 1, of: 1 };
const pet = (id, extra) => Object.assign({ id, owner: ME, species: 'pepe', stage: 1, deathBlock: TIP + 100 }, extra);
const w = { pets: [
  pet(1, { species: 'yeti', supreme: one }),                                   /* 1 of 1, starves in 100 blocks: red */
  pet(2, { species: 'hyb3:dodo:peepo:mumu', deathBlock: TIP + 250 }),          /* three-way hybrid, ~1.7 days: amber */
  pet(3, { species: 'sasquatch', supreme: one, deathBlock: TIP + 400 }),       /* safe for now */
  pet(4, { species: 'starman', supreme: one, stage: 5, mythicCare: true, deathBlock: null }), /* Mythic never starves */
  pet(5, {}),                                                                  /* ordinary pet */
  pet(6, { species: 'chupacabra', supreme: one, owner: 'someone-else' }),
  pet(7, { species: 'greypepe', supreme: one, dead: true }),
  pet(8, { species: 'bo', supreme: { id: 'bo', of: 5 } }) ] };                 /* not of 1 */
const got = G.danger(w, ME, TIP).map(x => x.p.id);
ok(JSON.stringify(got) === '[1,2]', 'danger = the 1 of 1 and the three-way hybrid, soonest first: ' + JSON.stringify(got));
ok(G.danger(w, ME, TIP)[0].left === 100 && G.danger(w, ME, TIP)[0].left <= G.RED, 'the first one is in the red day');
ok(G.danger(w, ME, null).length === 0 && G.danger(null, ME, TIP).length === 0, 'no world or tip: nothing');
const pages = ['breed', 'fight', 'play', 'raid', 'rare-room'].filter(f => !fs.readFileSync(path.join(ROOT, f + '.html'), 'utf8').includes('js/v2-one-guard.js?v='));
ok(!pages.length, 'every game page loads it' + (pages.length ? ' (missing: ' + pages.join(', ') + ')' : ''));
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
