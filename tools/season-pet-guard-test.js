#!/usr/bin/env node
/* SEASON PETS ARE NEVER DISCARDED BY SURPRISE (Dec 7 2026, Jake: "I discarded mine i didnt know they were made of ice"). UI only.
 * A season pet (p.season: a Frozen Egg pet, a season reward egg, or a baby that inherited the trait) is limited: 690 eggs a season, never sold again.
 * It used to be drawn in ice but said so nowhere, and no discard warning knew about it. Checks:
 *   - V2Render.seasonInfo is the one answer, and its badge (seasonChip) rides in eraChip, so every card, pet page and hatch review shows it;
 *   - the discard / sacrifice / Grinder guard (V2SacGuard.flags) names it, and plain discard confirms get V2SacGuard.seasonLine;
 *   - bulk picks leave it alone: hatch review dudGuard, Clear the pile keepWhy, Save the best scores it as worth saving;
 *   - every discard confirm on My Pets (card, Discard selected, pet sheet) adds the season line.
 * node tools/season-pet-guard-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load, ROOT } = require('./lib/load-rules.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const c = load();
c.setInterval = () => 0; c.clearInterval = () => {}; c.requestAnimationFrame = () => 0; c.document.readyState = 'loading';
c.ImageData = c.ImageData || function (d, w, h) { this.data = d; this.width = w; this.height = h; };
vm.runInContext(rd('js/v2-render.js'), c);
vm.runInContext(rd('js/v2-sac-guard.js'), c);
const R = c.V2Render, G = c.V2SacGuard;
ok(R && typeof R.seasonInfo === 'function' && typeof R.seasonChip === 'function', 'V2Render.seasonInfo / seasonChip exist');

const plain = { id: 10, owner: 'me', tier: 0, stage: 1, species: 'pepe', art: { tierIndex: 0 } };
const ice = Object.assign({}, plain, { id: 11, season: 1 });
const bred = Object.assign({}, plain, { id: 12, season: 1, seasonFrom: 11 });
const find = Object.assign({}, plain, { id: 13, season: 1, kekmasFind: 'santa', species: 'santa', tier: 3 });
const s2 = Object.assign({}, plain, { id: 14, season: 2 });
const w = { tip: 979200, pets: [plain, ice, bred, find, s2], byId: {} }; w.pets.forEach(p => { w.byId[p.id] = p; });

ok(R.seasonInfo(plain) === null, 'a normal pet is not a season pet');
const si = R.seasonInfo(ice);
ok(si && si.n === 1 && si.name === 'Ice' && /Ice/.test(si.label) && /690/.test(si.tip), 'a Frozen Egg pet is "Ice · Season 1", and the tip says only 690 were sold');
ok(/passed down from #11/.test(R.seasonInfo(bred).tip), 'an inherited trait says which parent it came from');
ok(/find/.test(R.seasonInfo(find).label), 'a Kekmas find says it is a find');
ok(R.seasonInfo(s2) && /Season 2/.test(R.seasonInfo(s2).label), 'a later season without a trait name still gets a badge');
ok(/rare-season/.test(R.seasonChip(w, ice)) && R.seasonChip(w, plain) === '', 'seasonChip draws a badge only for season pets');
ok(/rare-season/.test(R.eraChip(w, ice)), 'eraChip (cards, pet page, hatch review, rankings) carries the season badge');
ok(/\.rare-badge\.rare-season\{/.test(rd('css/v2.css')), 'the badge has its own icy style');

ok(G.flags(w, ice, 'me').some(f => f.k === 'season' && /ICE/.test(f.t)), 'the discard / sacrifice / Grinder guard names an Ice pet');
ok(!G.flags(w, plain, 'me').some(f => f.k === 'season'), '...and not a normal pet');
let got = null; G.check({ w, ids: [plain.id], me: 'me', onGo: ids => { got = ids; } });
ok(got && got.length === 1, 'a normal pet still goes straight on (no sheet)');
ok(/Ice/.test(G.seasonLine(w, [ice.id])) && /2 are season pets \(Ice/.test(G.seasonLine(w, [plain.id, ice.id, bred.id])) && G.seasonLine(w, [plain.id]) === '', 'seasonLine names season pets for plain discard confirms, nothing otherwise');

/* every My Pets discard confirm adds the season line, and the hatch review protects season pets from bulk picks */
const pd = rd('js/v2-petdiscard.js'), ps = rd('js/v2-pet-sheet.js'), v2 = rd('js/v2.js');
/* the ONE discard confirm text (V2PetDiscard.ask, Dec 15 2026): every discard confirm builds its words there; run it for real */
vm.runInContext(pd, c); const PD = c.V2PetDiscard;
ok(PD && typeof PD.ask === 'function' && (pd.match(/window\.confirm\(ask\(/g) || []).length === 2 && /V2PetDiscard\.ask\(/.test(ps), 'card 🗑️, Discard selected and the pet sheet all use V2PetDiscard.ask'); // stale-pin-ok: checks every discard confirm calls the one builder, not its words
const many = Array.from({ length: 2994 }, (_, i) => 345884 + i), stars = Array.from({ length: 134 }, (_, i) => 63100 + i), L = a => '#' + a.slice(0, 5).join(', #') + (a.length > 5 ? ' +' + (a.length - 5) + ' more' : '');
const big = PD.ask({ what: '2,994 selected pets', ids: many.concat([ice.id, bred.id]), starred: stars, idList: L, world: w });
ok(big.length <= 400 && /2 are season pets \(Ice/.test(big) && /134 starred/.test(big) && (big.match(/starred/gi) || []).length === 1, 'Discard selected for 2,994 pets + 134 starred + 2 Ice pets: one short box (' + big.length + ' characters), one starred line, one season line');
ok(/Ice/.test(PD.ask({ what: 'pet #11', ids: [ice.id], world: w })) && !/season/.test(PD.ask({ what: 'pet #10', ids: [plain.id], world: w })), 'one pet: the season line only for a season pet');
ok(!/Ice/.test(PD.ask({ what: '1 selected pet', ids: [plain.id], starred: [ice.id], world: w })), 'a starred season pet that is skipped is not warned about');
ok(/function dudGuard[^\n]*\n[^\n]*revSeason\(p\)/.test(v2), 'hatch review dudGuard protects season pets (Keep Rare & Legendary, Select all never pick them)');
ok(/if \(revSeason\(x\)\) r\.push\('season'\)/.test(v2), 'Discard all / Discard the rest warnings name season pets');

/* Clear the pile and Save the best */
c.__demo = { keptIds: () => [] }; vm.runInContext(rd('js/v2-clear-pile.js'), c);
ok(c.V2ClearPile.keepWhy(w, ice) === 'season' && c.V2ClearPile.keepWhy(w, plain) === null, 'Clear the pile always keeps season pets');
vm.runInContext(rd('js/v2-save-best.js'), c);
ok(c.V2SaveBest.W.season >= c.V2SaveBest.WORTH, 'Save the best counts a season pet as worth saving');

console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
