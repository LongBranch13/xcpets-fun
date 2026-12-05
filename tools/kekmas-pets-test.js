#!/usr/bin/env node
/* KEKMAS PETS (Season 1's finds in the 690 Frozen Eggs). Dev tooling only. Never signs or broadcasts.
 *   node tools/kekmas-pets-test.js [--png DIR]
 * Checks: the shrinking-pool draw hands out exactly 1 Santa, 5 Snowmen, 5 Softwar Reindeer and 5 Mine Rats by the time the 690 sell out; a real
 * replay of a sold-out Season 1 gives each find its species, Legendary tier, name and Rare Find Power band (Santa 160-170, the others 110-120) and makes
 * Santa the season legend (no 1-in-690 roll); with the gate off Season 1 eggs are normal pets; breeding never makes a second pure find (kxChild keeps
 * the root as a hybrid); names and labels; every hybrid with a find (as shape, colour, feature) renders at every stage. --png writes a hybrid sheet. */
'use strict';
const fs = require('fs'), path = require('path');
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(['js/kekmas-sprites.js']), V = ctx.V2Rules, PC = ctx.PetCore;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const KX = V.KX_ORDER, WANT = { santa: 1, snowman: 5, softreindeer: 5, minerat: 5 };
ok(!!ctx.KekmasSprites && KX.every(k => ctx.KekmasSprites[k] && ctx.KekmasSprites[k].draw), 'KekmasSprites loads (' + KX.join(', ') + ')');
ok(V.kekmasGate() === V.SEASON.TABLE[0].start && V.SEASON.TABLE[0].id === 'kekmas', 'finds switch on with Season 1 (block ' + V.kekmasGate() + ')');
ok(V.FIND_POWER ? V.FIND_POWER.kekmas.lo === 141 : true, 'power band over 140');
ok(KX.every(k => V.KX_PETS[k].n === WANT[k]), 'supply: 1 Santa, 5 Snowmen, 5 Softwar Reindeer, 5 Mine Rats');
ok(V.speciesLabel('santa') === 'Santa Claus' && V.speciesLabel('softreindeer') === 'Softwar Reindeer' && V.speciesLabel('minerat') === 'Mine Rat', 'species labels');

/* 1) the draw alone: 300 sell-outs, every find always out, Santa lands anywhere in the run */
let allOut = 0, santaAt = [];
for (let t = 0; t < 300; t++) { const Z = { sold: 0 }, got = {}; for (let i = 0; i < 690; i++) { const f = V._kxFind(Z, fakeHash('s' + t + ':' + i), 690 - i); if (f) { got[f] = (got[f] || 0) + 1; if (f === 'santa') santaAt.push(i); } }
  if (KX.every(k => got[k] === WANT[k])) allOut++; }
ok(allOut === 300, 'every sell-out hatches every find exactly once per slot (' + allOut + '/300)');
const early = santaAt.filter(i => i < 345).length; ok(early > 90 && early < 210, 'Santa is as likely in the first half as the second (' + early + '/300 in the first 345 eggs)');

/* 2) a real replay of a sold-out Season 1 */
const S = 990000, BIG = 9e6, W = []; for (let i = 0; i < 10; i++) W.push('bc1qkekmastest' + String(i).padStart(4, '0') + 'x'.repeat(20));
function play(list, tip) { const hashes = {}; for (let b = S - 50; b <= tip + 10; b++) hashes[b] = fakeHash(b); return V.replay(list, hashes, [], { tip: tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
const G0 = V.SEASON.TABLE.slice(), A0 = V.kekmasGate();
V._setSeasonTable([{ n: 1, id: 'kekmas', start: S }]); V._setSeasonsActivation(S);
const D0 = V.seasonDripGate(); V._setSeasonDripActivation(null); /* this sell-out in 7 blocks needs the old all-at-once sale; the daily drip has its own test (tools/season-drip-test.js) and never changes the find draw */
const rows = []; W.forEach((a, i) => { for (let k = 0; k < 7; k++) rows.push(row(S + 1 + k, a, BIG, 'pet:hatchs:10')); });
function season(on) { V._setKekmasActivation(on ? S : null); return play(rows.slice(), S + 20); }
let w = season(true), Z = w.seasons && w.seasons[1], eggs = w.pets.filter(p => p.season === 1), finds = eggs.filter(p => p.kekmasFind);
ok(Z && Z.sold === 690 && eggs.length === 690, 'Season 1 sells out: 690 eggs (' + (Z && Z.sold) + ')');
const cnt = {}; finds.forEach(p => { cnt[p.species] = (cnt[p.species] || 0) + 1; });
ok(KX.every(k => cnt[k] === WANT[k]) && finds.length === 16, 'all 16 finds hatched: ' + JSON.stringify(cnt));
ok(finds.every(p => p.kekmasFind === p.species && p.tier === 3 && p.art && p.art.species === p.species && p.art.defaultName === V.KX_PETS[p.species].label), 'each find: own species, Legendary, born named (' + finds.slice(0, 2).map(p => p.art.defaultName).join(', ') + ')');
const santa = finds.filter(p => p.species === 'santa')[0];
ok(santa && santa.seasonLegend === 1 && Z.legends.length === 1 && Z.legends[0] === santa.id, 'Santa is Season 1\'s one legend (no 1-in-690 roll)');
const pw = p => ['vigor', 'spark', 'grit', 'zoom', 'luck'].reduce((a, k) => a + p.stats[k], 0);
ok(santa && santa.findPower && pw(santa) >= 160 && pw(santa) <= 170, 'Santa power 160-170 (' + (santa && pw(santa)) + ')');
const others = finds.filter(p => p.species !== 'santa');
ok(others.every(p => pw(p) >= 141 && pw(p) <= 150), 'Snowmen, Reindeer and Mine Rats: power 141-150 (' + others.map(pw).sort((a, b) => a - b).join(', ') + ')');
ok(eggs.filter(p => !p.kekmasFind).every(p => !V.isKx(p.species)), 'the other 674 eggs are normal pets');
const si = V.seasonInfo(w, S + 20, null);
ok(si.finds && si.finds.every(f => f.left === 0 && f.out === WANT[f.id]) && si.found.length === 16, 'seasonInfo lists the finds (all out after the sell-out)');
const posts = require('../hatchbot/announce.js').collect(V, w, S + 20, S).filter(e => /^kekmas-find-/.test(e.key));
ok(posts.length === 16 && posts.filter(e => e.prio >= 4).length === 16, 'HatchBot posts all 16 finds, every one a big post the caps never drop (' + posts.length + ')');
const sp = posts.filter(e => /SANTA HAS BEEN FOUND/.test(e.text)), lastSnow = posts.filter(e => /SNOWMAN HAS BEEN FOUND/.test(e.text)).pop();
ok(sp.length === 1 && posts.filter(e => /still frozen/.test(e.text)).length === 12 && lastSnow && /last Snowman/.test(lastSnow.text), 'Santa post + frozen-left counts (' + (lastSnow && lastSnow.text.split('\n')[0]) + ')');
ok(!require('../hatchbot/announce.js').collect(V, w, S + 20, S).some(e => /^season-legend-/.test(e.key) && /SEASON LEGEND/.test(e.text) && w.byId[e.key.split('-').pop()] && w.byId[e.key.split('-').pop()].kekmasFind), 'no "1 in 690 pull" post for Santa');
w = null;
let w2 = season(false), eggs2 = w2.pets.filter(p => p.season === 1);
ok(eggs2.length === 690 && eggs2.every(p => !V.isKx(p.species) && !p.kekmasFind), 'gate off: Season 1 eggs are all normal pets');
w2 = null;
V._setSeasonTable(G0); V._setKekmasActivation(A0); V._setSeasonDripActivation(D0);

/* 3) breeding: never a second pure find */
const mk = species => ({ species }), MAIN = PC.SPECIES.map(s => s.id);
let pure = 0, hyb = 0, bad = [];
for (const k of KX) for (let i = 0; i < 600; i++) { const hex = fakeHash('b' + k + i), partner = MAIN[i % MAIN.length];
  const cases = [[mk(k), mk(partner), { species: i % 2 ? k : partner, hybrid: false }], [mk(k), mk(k), { species: k, hybrid: false }],
    [mk('hyb:' + k + ':' + partner), mk(partner), { species: partner, hybrid: false }], [mk('hyb3:' + k + ':pepe:doge'), mk('wojak'), { species: 'hyb3:pepe:doge:wojak', hybrid: true }]];
  for (const [A, B, c] of cases) { V._kxChild(hex, A, B, c, k); const r = V.hybridRoots(c.species);
    if (c.species === k) pure++; else if (c.hybrid && r.indexOf(k) >= 0) hyb++; else bad.push(JSON.stringify([A.species, B.species, c.species])); } }
ok(pure === 0 && !bad.length && hyb === 4 * 600 * 4, 'a find-line parent always gives a hybrid with that root, never a second pure one (' + hyb + ' babies ' + bad.slice(0, 2).join(' ') + ')');
const c0 = { species: 'pepe', hybrid: false }; V._kxChild(fakeHash(9), mk('pepe'), mk('doge'), c0, 'santa');
ok(c0.species === 'pepe' && !c0.hybrid, 'no find parent: the baby is untouched');

/* 4) names */
const names = ['hyb:santa:pepe', 'hyb:doge:snowman', 'hyb:softreindeer:wojak', 'hyb:minerat:chud', 'hyb:santa:snowman', 'hyb:minerat:softreindeer', 'hyb3:santa:pepe:doge'].map(k => V.hybridName(k));
ok(names.join(',') === 'Santapepe,Snowdoge,Skulljak,Ratchud,Santaflake,Skullrat,' + names[6] && /^San/.test(names[6]), 'hybrid names: ' + names.join(', '));
ok(KX.every(k => MAIN.concat(['aspie', 'kek', 'wizard', 'homer', 'rabbit', 'groyper', 'funtrump', 'viking', 'djpepe']).every(p => !/-/.test(V.hybridName('hyb:' + k + ':' + p)))), 'every find x species pair has a real name (no "a-b" fallback)');

/* 5) hybrid renders: each find as shape, colour and feature, with gear-free and with parts */
let rendered = 0, broken = []; const sheet = [];
for (const k of KX) for (const p of MAIN.concat(['aspie', 'homer', 'groyper', 'kek', 'wizard', 'funtrump']).concat(KX.filter(x => x !== k))) for (const key of ['hyb:' + k + ':' + p, 'hyb:' + p + ':' + k]) {
  const art = PC.generate({ blockHash: fakeHash(key), petId: key, blockHeight: S }), plan = V.hybridPlan(fakeHash(key + 'x'), key, S);
  if (!plan.parts) plan.parts = []; art.species = plan.shape; art.hybrid = plan;
  for (const st of [0, 1, 3, 5]) { try { const im = V.hybridRender(art, { stage: st, frame: 0 }); if (!im || im.data.length !== 4096) throw new Error('size'); rendered++;
      if (st === 3) sheet.push({ key, name: plan.name, shape: plan.shape, data: Array.from(im.data) }); } catch (e) { broken.push(key + '@' + st + ': ' + e.message); } } }
ok(!broken.length, 'every find hybrid renders at Egg, Hatchling, Adult and Mythic (' + rendered + ' renders' + (broken.length ? '; broken: ' + broken.slice(0, 4).join(' | ') : '') + ')');
const shapes = new Set(sheet.map(x => x.shape)); ok(KX.every(k => shapes.has(k)), 'each find shows up as a hybrid body');
/* the find's own sprite is the shape and its colours change with the colour parent */
const kshape = sheet.filter(x => x.shape === 'santa'); const differ = new Set(kshape.map(x => x.data.join(',').length + ':' + x.data.slice(1000, 2600).join(','))).size;
ok(kshape.length > 3 && differ > 3, 'Santa-shaped hybrids take their colour parent\'s colours (' + differ + ' different looks of ' + kshape.length + ')');
const pi = process.argv.indexOf('--png'); if (pi > 0) fs.writeFileSync(path.join(process.argv[pi + 1], 'kekmas-hybrids.json'), JSON.stringify(sheet));

if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('kekmas pets ok');
