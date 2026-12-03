#!/usr/bin/env node
/* mypets-counts (Dec 3 2026, real-player replay on G Money's wallet: My Pets said "30,271 pets" while the All chip and the pager said
 * 19,348; the difference was 10,923 on-chain discards, and the My Pets link said either number depending on the load).
 *   - V2Own.kept(w, me): the pets the list shows (living minus the Discard pile, on chain or this browser); a risen zombie is never discarded
 *   - the server roster counts this wallet's on-chain discards (rost.hd), so a half-loaded page can say the same number
 *   - the shared filter bar prints its counts with commas
 *   node tools/mypets-counts-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const store = { 'xcpets-hidden-mainnet-a': JSON.stringify([4]) };
const ctx = vm.createContext({ localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); } } }); ctx.self = ctx;
vm.runInContext(rd('js/v2-own.js'), ctx); const O = ctx.V2Own;
const pets = [{ id: 1, owner: 'a' }, { id: 2, owner: 'a', hd: 'a' }, { id: 3, owner: 'a', hd: 'b' }, { id: 4, owner: 'a' }, { id: 5, owner: 'a', hd: 'a', zombie: { gen: 1 } }, { id: 6, owner: 'a', dead: true }, { id: 7, owner: 'b' }];
const w = { pets, tip: 100 }, ids = l => l.map(p => p.id).join(',');
ok(typeof O.kept === 'function', 'V2Own.kept exists');
ok(ids(O.kept(w, 'a')) === '1,3,5', 'kept: on-chain discard (#2) and browser pile (#4) out, a former owner\'s discard (#3) and a risen zombie (#5) in (' + ids(O.kept(w, 'a')) + ')');
ok(ids(O.living(w, 'a')) === '1,2,3,4,5', 'living still counts every living pet (' + ids(O.living(w, 'a')) + ')');
store['xcpets-hidden-mainnet-a'] = '[]'; ok(ids(O.kept(w, 'a')) === '1,3,4,5', 'kept follows the Discard pile when it changes (' + ids(O.kept(w, 'a')) + ')');
/* the server roster */
const S = require('../tools/sync-server/split.js');
const rec = (id, x) => ({ o: 'a', rec: Object.assign({ id, owner: 'a', species: 'pepe' }, x) });
const side = S.ownerSide([rec(1), rec(2, { hd: 'a' }), rec(3, { hd: 'b' }), rec(5, { hd: 'a', zombie: { gen: 1 } }), rec(6, { dead: true })], { deeds: {} }, new Map());
ok(side.roster.alive === 4 && side.roster.hd === 1, 'server roster: alive 4, on-chain discards 1 (a former owner\'s discard and a zombie never count) (' + side.roster.alive + ', ' + side.roster.hd + ')');
/* the filter bar: commas */
const fctx = vm.createContext({ V2Rules: { petFilter: () => true }, sessionStorage: { getItem: () => null, setItem() {} }, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => ({}), createElement: () => ({}), head: { appendChild() {} } } }); fctx.window = fctx; fctx.self = fctx;
try { vm.runInContext(rd('js/v2-pet-filter.js'), fctx); } catch (e) { }
const PF = fctx.V2PetFilter || fctx.PetFilter;
ok(PF && PF.html && /showing 30,271 of 30,271/.test(PF.html({}, [], { count: 30271, total: 30271 })), 'filter bar: "showing 30,271 of 30,271"');
console.log('mypets-counts: ' + (fails ? fails + ' failed' : 'all good')); process.exit(fails ? 1 : 0);
