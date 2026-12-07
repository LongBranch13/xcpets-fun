#!/usr/bin/env node
/* Wallet ladder pieces that run without a browser (Nov 28 2026, Jake: "it should work for small and very very large wallets ... new players
 * and old, rich in XCPETS and poor"):
 *   - V2Own.ownerPets (js/v2-own.js): the one owner index. Same pets, same order as a scan of the world; a pet given away in place drops
 *     out at once; a new pet, a new block or a new pets array rebuilds it; callers get their own copy.
 *   - V2Own.riskList is kept between calls but follows the Discard pile and the block.
 *   - the ladder file lists a wallet for every rung, smallest to biggest.
 *   node tools/wallet-ladder-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const store = {}; const ctx = vm.createContext({ localStorage: { getItem: k => store[k] == null ? null : store[k], setItem: (k, v) => { store[k] = String(v); } } }); ctx.self = ctx;
vm.runInContext(rd('js/v2-own.js'), ctx); const O = ctx.V2Own;
ok(typeof O.ownerPets === 'function', 'V2Own.ownerPets exported');
const pets = []; for (let i = 1; i <= 3000; i++) pets.push({ id: i, owner: i % 3 ? 'big' : (i % 2 ? 'small' : 'x'), hungry: i % 5 === 0 });
const w = { tip: 100, pets }, ids = l => l.map(p => p.id).join(','), scan = (me) => pets.filter(p => p.owner === me);
ok(ids(O.ownerPets(w, 'big')) === ids(scan('big')) && ids(O.ownerPets(w, 'small')) === ids(scan('small')), 'same pets in world order as a scan, for two wallets');
ok(O.ownerPets(w, 'nobody').length === 0 && O.ownerPets(null, 'big').length === 0 && O.ownerPets(w, '').length === 0, 'a wallet with no pets, no world or no wallet: empty');
const a = O.ownerPets(w, 'big'); a.length = 0; ok(O.ownerPets(w, 'big').length === scan('big').length, 'callers get their own copy (emptying it changes nothing)');
pets[0].owner = 'small'; ok(!O.ownerPets(w, 'big').some(p => p.id === 1), 'a pet given away in place drops out at once');
pets.push({ id: 3001, owner: 'big' }); ok(O.ownerPets(w, 'big').some(p => p.id === 3001), 'a new pet in the world is found (pet count changed)');
pets[2].owner = 'big'; w.tip = 101; ok(O.ownerPets(w, 'big').some(p => p.id === 3), 'a pet that became yours with a new block is found');
const w2 = { tip: 101, pets: pets.slice() }; w2.pets.push({ id: 4000, owner: 'big' }); ok(O.ownerPets(w2, 'big').some(p => p.id === 4000) && !O.ownerPets(w, 'big').some(p => p.id === 4000), 'each world object has its own index');
/* riskList: kept, but follows the pile and the block */
const rp = [{ id: 1, owner: 'r', neglected: true, deathBlock: 500 }, { id: 2, owner: 'r', neglected: true, deathBlock: 600 }, { id: 3, owner: 'r' }];
const rw = { tip: 200, pets: rp };
ok(ids(O.riskList(rw, 'r')) === '1,2', 'riskList: the starving pets');
store['xcpets-hidden-mainnet-r'] = '[2]'; O.pileTouched(); /* as v2.js setHidden does */ ok(ids(O.riskList(rw, 'r')) === '1', 'riskList follows this browser\'s Discard pile');
rp[0].hd = 'r'; rw.tip = 201; ok(O.riskList(rw, 'r').length === 0, 'riskList follows the block (an on-chain discard landed)');
/* the ladder */
const L = JSON.parse(rd('tools/wallet-ladder/ladder.json')), R = L.rungs;
ok(['new', 'gone', 'one', 'small', 'hundred', 'keen', 'huge', 'biggest', 'owner'].every(k => R[k] && R[k].addr), 'ladder.json has every rung');
ok(R.new.alive === 0 && R.gone.alive === 0 && R.gone.gone > 0 && R.one.alive >= 1 && R.huge.alive > R.keen.alive && R.keen.alive > R.hundred.alive, 'rungs go from no pets to tens of thousands');
/* the page side (My Pets' no-pets card, the short-of-XCPETS note, tap speed) is checked in a browser by tools/wallet-ladder/run.js */
console.log(`wallet-ladder: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
