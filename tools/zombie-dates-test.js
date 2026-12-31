/* A risen zombie shows wherever it may breed (Dec 31 2026, G Money: Puzerooboo #175803 could not be picked next to a God).
 * The rules let a zombie breed with a God at any age (special crosses), but the breed screens also asked for "Adult" themselves, and a risen
 * zombie stays Juvenile for good. This runs the real screens (js/v2-easy-flows.js, js/v2-motel-match.js, js/v2-pet-sheet.js) on the real rules
 * with a small hand-made world, and checks that each one shows exactly what V2Rules says.   node tools/zombie-dates-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { load, ROOT } = require('./lib/load-rules');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const ctx = load(), V = ctx.V2Rules, tip = V.crossesGate() + 5000, ME = 'bc1qme', YOU = 'bc1qyou';
const pet = (id, x) => Object.assign({ id, name: 'P' + id, owner: ME, species: 'pepe', tier: 3, stage: 3, care: 30000, stats: { vigor: 20, spark: 20, grit: 20, zoom: 20, luck: 20 }, hatchBlock: 970000 + id, children: [], carried: [], wins: 0, losses: 0 }, x);
const zom = { stage: 2, zombie: { gen: 1, raisedAt: tip - 500 }, stats: { vigor: 90, spark: 90, grit: 90, zoom: 90, luck: 90 } }, god = { resurrected: { block: tip - 3000 }, stage: 4 };
const pets = [pet(1, god), pet(2, zom), pet(3, {}), pet(4, { stage: 2 }), pet(5, zom), pet(6, Object.assign({}, god, { owner: YOU })), pet(7, {}), pet(8, Object.assign({}, zom, { owner: YOU })), pet(9, { species: 'doge' })];
const w = { tip, pets, byId: Object.fromEntries(pets.map(p => [p.id, p])), breedReqs: [], fights: [], items: {}, log: [] };
ok(!V.breedable(w.byId[2], tip + 1) && V.breedable(w.byId[4], tip + 1) === 'needs Adult+', 'rules: a zombie may breed, a plain Juvenile may not');

/* the page, with a picker that only notes what it was asked to show */
let cfg = null; const els = {};
const mk = id => { const e = { id, value: '', innerHTML: '', textContent: '', style: {}, dataset: {}, disabled: false, hidden: false, classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, parentNode: { insertBefore() {} },
  appendChild() {}, insertBefore() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementsByTagName: () => [], getBoundingClientRect: () => ({ top: 0, height: 0 }) }; return e; };
const doc = { getElementById: id => els[id] || (els[id] = mk(id)), createElement: () => mk(''), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: mk('head'), body: mk('body'), documentElement: mk('html') };
Object.assign(ctx, { document: doc, addEventListener() {}, scrollBy() {}, innerHeight: 800, matchMedia: () => ({ matches: true, addEventListener() {} }), location: { search: '', hash: '' }, setTimeout: () => 0, clearTimeout() {}, localStorage: { getItem: () => null, setItem() {} } });
ctx.window = ctx.window || ctx; const W = ctx.window; if (W !== ctx) Object.assign(W, { document: doc, matchMedia: ctx.matchMedia, V2Rules: V });
W.V2UI = { ME, world: () => w, S: () => ({ tip }), viewOnly: () => false, pendingBreedIds: () => null, mine: () => pets.filter(p => p.owner === ME), toast() {}, render() {} };
W.V2Own = { ownerPets: (x, me) => x.pets.filter(p => p.owner === me), isLiving: (p, me) => p.owner === me && !p.dead && !p.released };
W.UXB = { power: p => Object.values(p.stats).reduce((a, b) => a + b, 0) };
W.V2Pick = { render: (el, c) => { cfg = c; }, favOf: () => [], recentOf: () => [], buddy: () => 0, viewMode: () => '', perOf: () => 24, used() {}, match: (p, q) => String(p.id) === q };
W.V2Motel = { odds: () => ({ tier: { up: 5, hi: 30, lo: 65 }, hiT: 3, loT: 3, sp: [['Pepe', 100]] }) };
ctx.console = W.console = console;
const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
['js/egg-power.js', 'js/v2-easy-flows.js', 'js/v2-motel-match.js', 'js/v2-pet-sheet.js'].forEach(run);
const show = (a, b) => { doc.getElementById('bA').value = a || ''; doc.getElementById('bB').value = b || ''; cfg = null; W.V2Easy.breed(w); if (!cfg || !cfg.dual) throw new Error('the breed screen did not draw'); return cfg.dual; };
const shelf = (side, id) => side.shelves.find(s => s.id === id), ids = l => l.map(c => c.p.id).sort((x, y) => x - y).join(',');

let d = show('');
ok(ids(shelf(d.A, 'best').list) === '1,2,3,5,7,9', 'your pet: every pet the rules let breed, zombies included, the Juvenile left out (' + ids(shelf(d.A, 'best').list) + ')');
const all = shelf(d.A, 'all').list, z = all.find(c => c.p.id === 2), y = all.find(c => c.p.id === 4);
ok(z && !z.why && /God/.test(z.tag || ''), 'all my pets: the zombie is ready and says it dates Gods only');
ok(y && /Adult/.test(y.why || ''), 'all my pets: a plain Juvenile still needs Adult');
d = show('1');
ok(ids(shelf(d.B, 'mine').list) === '2,5', 'dates for a God: my zombies, not my plain pets (' + ids(shelf(d.B, 'mine').list) + ')');
ok(ids(shelf(d.B, 'best').list) === '2,5,6,8', 'dates for a God: other players’ God and zombie too (' + ids(shelf(d.B, 'best').list) + ')');
d = show('2');
ok(ids(shelf(d.B, 'best').list) === '1,6', 'dates for a zombie: Gods only (' + ids(shelf(d.B, 'best').list) + ')');
ok(/God/.test(shelf(d.B, 'best').empty), 'a zombie with no God around is told it needs one');
d = show('3');
ok(ids(shelf(d.B, 'best').list) === '7,9', 'dates for a plain pet: no zombie, no God (' + ids(shelf(d.B, 'best').list) + ')');
ok(/zombie/.test(d.B.missWhy(w.byId[8])) && /Adult/.test(d.B.missWhy(w.byId[4])), 'typing a number says the real reason');

/* Gooby's suggestions: a zombie or a God never stands in for the plain pets of its species and tier */
const sg = W.V2Matchmaker.suggest(w, ME, tip).picks.map(x => [x.A.id, x.B.id]);
ok(sg.length > 0 && sg.every(([a, b]) => !V.resPairWhy(w.byId[a], w.byId[b], tip + 1)), 'suggested pairs are all allowed (' + JSON.stringify(sg) + ')');
const plain = { tip, pets: pets.filter(p => [2, 3, 7].includes(p.id)), byId: w.byId, breedReqs: [] };
const s2 = W.V2Matchmaker.suggest(plain, ME, tip + 1).picks.map(x => [x.A.id, x.B.id].sort().join());
ok(s2.includes('3,7'), 'two plain pets are still suggested when a zombie of the same kind is in the wallet (' + s2 + ')');

/* the pet sheet's Breed tile */
const tiles = W.V2PetSheet.plan(w, w.byId[2]).tiles;
ok(/breed\.html#breed-2/.test(tiles) && /with a God/.test(tiles) && !/never breed/.test(tiles), 'pet sheet: a zombie’s Breed tile opens Gooby’s');
ok(/from Adult/.test(W.V2PetSheet.plan(w, w.byId[4]).tiles), 'pet sheet: a plain Juvenile still waits for Adult');
console.log('zombie-dates-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
