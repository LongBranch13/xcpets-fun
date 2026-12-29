#!/usr/bin/env node
/* SORT + FILTER AUDIT test (Dec 6 2026, Jake: "all our sorts need audited for all the places we sort things"). Display only, no rules.
 * 1) js/xc-find.js: the ONE rarity order (Mythic God > God > Mythic > Legendary > Rare > Uncommon > Common) and the ONE search-word rule
 *    (a number is that pet only; rarity / stage words are whole words; other words anywhere).
 * 2) every shared "Rarest" sort puts pets in that same order: V2PetSort 'tier' (My Pets, pickers), PetSort 'rar' (hatch review, Motel).
 * 3) the burn / discard / gift pickers use the shared search (no substring trap left behind): Clear the pile, the zombie meal picker.
 * 4) zombie filters: a Mythic-fed zombie (no clocks) is never "Crumbling soon" / "Hungry" and sorts last.
 * 5) My Pets search: a word with a digit next to a name still searches; a pet's gear never answers a rarity word.
 * 6) the halo slider takes rarity first (ripe first inside one rarity, as the rules' count burn takes them).
 * 7) every page that loads the rules loads js/xc-find.js.
 *   node tools/sort-filter-audit-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

global.window = global;
global.V2Rules = { isRes: p => !!(p && p.resurrected), isMythic: p => !!(p && (p.stage === 5 || p.mythicCare)), speciesLabel: s => ({ pepe: 'Pepe', wr: 'The White Rabbit' })[s] || s, TIER_LABELS: ['Common', 'Uncommon', 'Rare', 'Legendary'] };
const X = require(path.join(ROOT, 'js', 'xc-find.js'));

/* 1) rank + search */
const P = (id, tier, o) => Object.assign({ id, tier, stage: 3, name: 'P' + id, species: 'pepe', stats: { vigor: 1 } }, o || {});
const pets = [P(1, 3), P(2, 0), P(3, 1, { stage: 5 }), P(4, 2), P(5, 0, { mythicCare: 1, stage: 4 }), P(6, 3, { resurrected: { block: 1 } }), P(7, 1), P(8, 2, { mythicGod: 1, resurrected: {} })];
ok(X.rank(pets[0]) === 3 && X.rank(pets[2]) === 4 && X.rank(pets[4]) === 4 && X.rank(pets[5]) === 5 && X.rank(pets[7]) === 6, 'rank: Legendary 3, Mythic 4 (stage 5 or Mythic care), God 5, Mythic God 6');
const want = pets.slice().sort(X.rarer).map(p => p.id).join();
ok(want === '8,6,3,5,1,4,7,2', 'rarest first: Mythic God, God, Mythics, Legendary, Rare, Uncommon, Common, ties by number (' + want + ')');
const hay = p => '#' + p.id + ' ' + p.name + ' ' + V2Rules.speciesLabel(p.species) + ' ' + V2Rules.TIER_LABELS[p.tier];
const find = (q, L) => { const m = X.matcher(q); return (L || pets).filter(p => !m || m(p.id, hay(p))).map(p => p.id); };
const many = [P(12, 0), P(120, 1), P(1299, 0), P(312, 0), P(44, 2, { name: 'Rarepigeon' }), P(45, 1, { species: 'wr' })];
ok(find('12', many).join() === '12' && find('#12', many).join() === '12', 'a number is that pet only (not 120, 1299 or 312)');
ok(find('common', many).every(id => [12, 1299, 312].includes(id)) && find('common', many).length === 3, '"common" never finds an Uncommon');
ok(find('rare', many).join() === '44', '"rare" finds the Rare pet, and the pet NAMED Rarepigeon is Rare here; a Common Rarepigeon would not match');
ok(find('rare', [P(46, 0, { name: 'Rarepigeon' })]).length === 0, '"rare" never finds a Common pet named Rarepigeon');
ok(find('rabbit', many).join() === '45', 'any other word is found anywhere (rabbit -> The White Rabbit)');
ok(find('uncommon rabbit', many).join() === '45' && find('common rabbit', many).length === 0, 'every word must match (AND)');
ok(X.matcher('') === null && X.matcher('   ') === null, 'an empty search is no filter');
ok(X.exactFirst(many, '12').map(p => p.id)[0] === 12 && X.exactFirst([P(120, 0), P(12, 0)], '#12')[0].id === 12, 'exactFirst puts the exact number on top');

/* 2) the shared sorts agree with rank */
global.PetScore = null;
const VS = require(path.join(ROOT, 'js', 'v2-pet-sort.js'));
ok(pets.slice().sort(VS.comparator('tier', {})).map(p => p.id).join() === want, 'V2PetSort 💎 Rarest first = the one rarity order');
const PS = require(path.join(ROOT, 'js', 'pet-sort.js'));
const rarIds = PS.sort({}, pets, 'rar').map(p => p.id);
ok(rarIds.map(id => X.rank(pets.find(p => p.id === id))).every((r, i, a) => !i || a[i - 1] >= r), 'PetSort 💎 Rarity high to low follows the one rarity order (' + rarIds + ')');

/* 3) burn / discard pickers: the shared search, no substring test */
const cp = src('js/v2-clear-pile.js'), v2 = src('js/v2.js');
ok(/window\.XcFind/.test(cp) && /X\.matcher\(q\)/.test(cp) && !/TIERS\[Math\.min\(3, p\.tier \| 0\)\]\[0\]\)\.toLowerCase\(\)\.indexOf\(t\)/.test(cp), 'Clear the pile search uses XcFind (it feeds a permanent discard)');
ok(/XcFind\.matcher\(R\.gear/.test(v2), 'zombie meal / pledge picker search uses XcFind (it burns with Select all)');
ok(/Select all ' \+ S\.length \+ ' that match/.test(src('js/v2-gift.js')) && /hidden by the filters/.test(src('js/v2-gift.js')), 'Gift several: Select all says "that match" and ticked pets hidden by filters are counted');

/* 4) zombie filters with no clocks (Mythic-fed) */
global.V2Own = { isLiving: () => true };
const ZF = require(path.join(ROOT, 'js', 'v2-zombie-filter.js'));
const B = 1000, Z = (id, v) => ({ id, owner: 'me', zombie: { v }, tier: 1 });
const zs = [Z(1, { feral: false, hungerLeft: 50, crumbleIn: 500 }), Z(2, { feral: false, hungerLeft: null, crumbleIn: null }), Z(3, { feral: true, hungerLeft: 0, crumbleIn: 30 })];
global.V2Rules = Object.assign({}, global.V2Rules, { cemOn: () => true, cemOfferWhy: () => null, cemView: (w, p) => Object.assign({ zombie: true }, p.zombie.v) });
const zw = { tip: B - 1, pets: zs };
const cured = ZF.info(zw, zs[1], B, 'me');
ok(cured && !cured.soon && !cured.hungry, 'a Mythic-fed zombie is never "Crumbling soon" or "Hungry"');
ok(zs.slice().sort(ZF.comparator(zw, B)).map(p => p.id).join() === '3,1,2', 'Zombie time left: feral first, then the next to go feral, Mythic-fed last');
ok(/crumbleIn == null \? Infinity/.test(src('js/v2-cemetery-scene.js')), 'Cemetery My zombies list sorts a Mythic-fed zombie last too');

/* 5) My Pets search */
global.V2Rules = Object.assign({}, global.V2Rules, { wornOf: (w, id) => id === 61 ? [{ label: 'Common Hat', item: 'hat', slot: 'head', tier: 0, legendary: true }] : [], STAGE_NAMES: ['Egg', 'Hatchling', 'Juvenile', 'Adult', 'Elder', 'Mythic'], slotLabel: s => s });
const S2 = require(path.join(ROOT, 'js', 'v2-pet-search.js'));
const mp = [P(61, 3, { name: 'Kevin' }), P(62, 0, { name: 'Kevin' }), P(63, 0, { name: 'Bob', stats: { vigor: 20 } })];
const ms = q => { const m = S2.matcher(q, { pets: mp }); return m ? mp.filter(m).map(p => p.id) : mp.map(p => p.id); };
ok(ms('common').join() === '62,63', '"common" never finds a Legendary pet wearing Common gear');
ok(ms('legendary').join() === '61', '"legendary" never finds a Common pet with a legendary gear piece');
ok(ms('kevin v2').length === 0 && ms('bob vigor>15').join() === '63', 'a word with a digit next to a name is still a search (not "not pet numbers")');
ok(ms('12, 34abc').length === 0, 'a broken id list still matches nothing');

/* 6) halo slider: rarity first */
ok(/if \(halo\) return tierOf\(c\) - tierOf\(a\) \|\| rc - ra/.test(src('js/v2-cem-sacrifice.js')), 'halo slider: highest rarity first, ripe first inside one rarity');

/* 7) pages */
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
const miss = pages.filter(f => { const h = src(f); return /<script src="\/?js\/v2-rules\.js/.test(h) && !/js\/xc-find\.js/.test(h); });
ok(!miss.length, 'every page that loads the rules with a script tag loads js/xc-find.js (' + miss + ')');

console.log('sort-filter-audit-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
