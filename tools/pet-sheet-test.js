/* Quick pet sheet (js/v2-pet-sheet.js, Dec 3 2026): the need line, the big button and the five tiles for each kind of pet.
 * Runs the real plan() with stubbed rules answers (display only: the sheet never signs; Feed hands off to V2UI.feed). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/v2-pet-sheet.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
function load(o) {
  const ME = 'bc1qme';
  const win = { document: { getElementById: () => null, createElement: () => ({ style: {} }), head: { appendChild() {} }, body: { appendChild() {}, style: {} } },
    location: { search: '' }, localStorage: { getItem: () => null }, Intl, setTimeout, clearTimeout, setInterval, clearInterval,
    V2Mock: { ME }, V2Own: { isLiving: (p, me) => p.owner === me && !p.dead && !p.released },
    PetSort: { isEgg: p => !p.dead && (p.stage || 0) === 0 && !(p.zombie && !p.zombie.end) },
    V2Rules: { questBusyWhy: p => (p.away ? 'away on a quest until block 978,700' : null), questOn: () => true, fightable: p => (p.stage < 2 ? 'Egg/Hatchling pets cannot fight' : p.neglected ? 'neglected pets cannot fight' : null) },
    V2UI: { ME, world: () => ({ tip: 978600 }), S: () => ({ tip: 978600 }), viewOnly: () => !!o.view, pendingFeedIds: () => (o.pend || {}) } };
  win.window = win; vm.createContext(win); vm.runInContext(src, win); return win;
}
const W = { tip: 978600, byId: {} }, me = 'bc1qme';
const pet = x => Object.assign({ id: 7, owner: me, stage: 3, tier: 1, hungry: false, nextMeal: 100, capacity: 3 }, x);
let S = load({}).V2PetSheet;
let P = S.plan(W, pet({ stage: 0, hungry: true, nextMeal: 8.625 }));
ok(/EGG/.test(P.need) && P.main.feed && /HATCH IT · 8\.625/.test(P.main.label), 'egg: hatch button with the meal price');
ok(/Egg\/Hatchling pets cannot fight/.test(P.tiles) && /from Adult/.test(P.tiles) && /Mythic only/.test(P.tiles), 'egg: Battle / Breed / Quest greyed with reasons');
P = S.plan(W, pet({ hungry: true, nextMeal: 862.5 }));
ok(/HUNGRY/.test(P.need) && P.main.feed && /FEED · 862\.5 XCPETS/.test(P.main.label), 'hungry adult: Feed with price');
ok(/breed\.html#breed-7/.test(P.tiles) && /fight\.html#battle-7/.test(P.tiles), 'hungry adult: Breed / Battle are links to the places with the pet picked');
P = S.plan(W, pet({ hungry: true, neglected: true }));
ok(/Neglected/.test(P.need) && /feed it first/.test(P.tiles), 'neglected: says so, Breed greyed');
P = S.plan(W, pet({ stage: 5, mythicCare: true }));
ok(/MYTHIC/.test(P.need) && !P.main.feed && /SEND ON A QUEST/.test(P.main.label) && /#pcQuests/.test(P.main.href), 'Mythic: never Feed, quest button');
P = S.plan(W, pet({ stage: 3, zombie: { start: 1 } }));
ok(/ZOMBIE/.test(P.need) && /FEED IT PETS/.test(P.main.label) && /#pcZombie/.test(P.main.href) && /zombies never breed/.test(P.tiles), 'zombie: Feed it pets, no breeding before the special crosses (with them: tools/zombie-dates-test.js)');
P = S.plan(W, pet({ dead: true }));
ok(/R\.I\.P/.test(P.need) && /^cemetery-lean\.html#g=7$/.test(P.main.href), 'dead: grave link');
P = S.plan(W, pet({ stage: 5, mythicCare: true, away: true }));
ok(/QUESTING/.test(P.need) && /away on a quest/.test(P.need), 'away: questing reason');
P = S.plan(W, pet({ owner: 'someone', hungry: true }));
ok(!P.main.feed && /Not your pet/.test(P.need) && /owner only/.test(P.tiles), 'not mine: no Feed, tiles owner only');
S = load({ view: true }).V2PetSheet;
P = S.plan(W, pet({ hungry: true }));
ok(!P.main.feed && /View only/.test(P.need), 'view only: no Feed button');
S = load({ pend: { 7: 1 } }).V2PetSheet;
P = S.plan(W, pet({ hungry: true }));
ok(/ON ITS WAY/.test(P.need) && !P.main.feed, 'meal already on its way: no second Feed');
/* Token tile (Dec 5 2026, Jacob: "I don't see the tokenize buttons anymore") */
S = load({}).V2PetSheet;
P = S.plan(W, pet({ hungry: true }));
ok(/pet\.html\?id=7#pcTok/.test(P.tiles) && /Tokenize/.test(P.tiles), 'my pet: a Token tile opens the pet card\'s token steps');
{ const w2 = load({}); w2.V2Rules.deedOf = () => ({ asset: 'A1', ok: true }); P = w2.V2PetSheet.plan(W, pet({})); ok(/#pcTok/.test(P.tiles) && /Tied/.test(P.tiles), 'tied pet: the tile says Tied'); }
{ const w3 = load({}); w3.V2Sales = { tok: { pend: () => ({ asset: 'A2', at: 978590 }) } }; P = w3.V2PetSheet.plan(W, pet({})); ok(/Step 2 ready/.test(P.tiles), 'token made a block ago: the tile says Step 2 ready'); }
{ const w4 = load({}); w4.V2Rules.deedWhy = () => 'pet #7 is listed in the shop'; P = w4.V2PetSheet.plan(W, pet({})); ok(/ps-off[^>]*>🎟 Token<small>pet #7 is listed in the shop/.test(P.tiles), 'a pet that can\'t be tokenized: tile greyed with the rules\' reason'); }
P = S.plan(W, pet({ owner: 'someone' }));
ok(/🎟 Token<small>owner only/.test(P.tiles), 'not mine: Token tile owner only');
console.log('pet-sheet: ' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
