/* Motel audit (Dec 3 2026): the Matchmaker's suggestions are worked out once per world / wallet / block / burns on their way, not on every page
 * render (each pet tap in Gooby's Motel re-ran the whole pair search), and its "twin" search walks the wallet's own pets, not every pet in the game.
 * Runs the real js/v2-motel-match.js with stubbed rules. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const src = fs.readFileSync(path.join(__dirname, '../js/v2-motel-match.js'), 'utf8');
const ME = 'bc1qme', pets = [];
for (let i = 1; i <= 40; i++) pets.push({ id: i, owner: i <= 6 ? ME : 'bc1qother', species: i % 2 ? 'pepe' : 'doge', tier: 3, stage: 4 });
const w = { tip: 1000, pets, byId: Object.fromEntries(pets.map(p => [p.id, p])) };
let picks = 0, walkedOthers = 0, pend = {};
const V2Rules = { breedPicker: (W, me) => { picks++; return { mine: W.pets.filter(p => p.owner === me).map(p => ({ p })) }; }, breedable: (q) => { if (q.owner !== ME) walkedOthers++; return null; },
  isHybrid: s => /^hyb/.test(s), breedV2On: () => false, resPairWhy: () => null };
const V2Motel = { odds: () => ({ tier: { up: 10, hi: 60, lo: 30 }, hiT: 3, loT: 2, sp: [['Pepe', 100]] }) };
const V2Own = { ownerPets: (W, me) => W.pets.filter(p => p.owner === me) };
const win = { V2Rules, V2Motel, V2Own, V2UI: { pendingBreedIds: () => pend, mine: W => W.pets.filter(p => p.owner === ME) } };
win.window = win; const ctx = vm.createContext(Object.assign(win, { document: { getElementById: () => null, addEventListener() {} }, console }));
vm.runInContext(src, ctx);
const M = win.V2Matchmaker;
const a = M.suggest(w, ME, 1000); ok(a.picks.length > 0, 'suggests pairs (' + a.picks.length + ')');
ok(picks === 1, 'one pair search for the first ask');
M.suggest(w, ME, 1000); M.suggest(w, ME, 1000); ok(picks === 1, 'same world, wallet and block: no new search (was one per render)');
M.suggest(w, ME, 1001); ok(picks === 2, 'a new block searches again');
pend = { 3: 1 }; M.suggest(w, ME, 1001); ok(picks === 3, 'a breed on its way searches again');
M.suggest(Object.assign({}, w), ME, 1001); ok(picks === 4, 'a new world searches again');
ok(walkedOthers === 0, 'the twin search never looks at other wallets’ pets');
console.log('motel-match-cache-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
