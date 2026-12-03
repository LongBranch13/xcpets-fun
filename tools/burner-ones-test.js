#!/usr/bin/env node
/* TOP BURNER 1 OF 1s (Jake Dec 2 2026: a thank-you to the #1 burner: "3 one of one pets. An abominable snowman, a sasquatch and a pepe Grey alien";
 * babies "breed hybrids like Santa"). Dev tooling only. Never signs or broadcasts.
 *   node tools/burner-ones-test.js
 * Checks: at ACTIVATE_JX_BLOCK the #1 burner wallet (JX_TO) gets exactly five Legendary eggs, one each: Abominable Snowman, Sasquatch, Grey Pepe,
 * Chupacabra, Starman (Jake's own concept art),
 * each a 1 of 1 (p.supreme of 1), power 160-170, never in the Grinder; nothing with the gate off; they never join Season 1's find pool; breeding a
 * parent of their line gives a hybrid that keeps the root, never a second pure one; hybrid names; every hybrid renders; the sprites load; the HatchBot
 * post. */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(['js/kekmas-sprites.js']), V = ctx.V2Rules, PC = ctx.PetCore;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const JX = V.JX_ORDER, LABEL = { yeti: 'Abominable Snowman', sasquatch: 'Sasquatch', greypepe: 'Grey Pepe', chupacabra: 'Chupacabra', starman: 'Starman' };
ok(JSON.stringify(JX) === '["yeti","sasquatch","greypepe","chupacabra","starman"]', 'five species: ' + JX.join(', '));
ok(!!ctx.KekmasSprites && JX.every(k => ctx.KekmasSprites[k] && ctx.KekmasSprites[k].draw && ctx.KekmasSprites[k].frames(3, '#2a3a2e').length === 4), 'KekmasSprites draws all five');
ok(JX.every(k => V.speciesLabel(k) === LABEL[k]), 'species labels');
ok(JX.every(k => V.KX_ORDER.indexOf(k) < 0), 'never in the Season 1 find pool (KX_ORDER is ' + V.KX_ORDER.join(', ') + ')');
ok(V.JX_TO === 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n', 'goes to the #1 burner wallet');

/* 1) a replay through the gate */
const G = 990000, A0 = V.jxGate(), OTHER = 'bc1qburnerones' + 'x'.repeat(29);
function play(on) { V._setJxActivation(on ? G : null); const hashes = {}; for (let b = G - 20; b <= G + 20; b++) hashes[b] = fakeHash(b);
  const rows = [row(G - 5, OTHER, 690000000, 'pet:hatch'), row(G + 5, OTHER, 690000000, 'pet:hatch')];
  return V.replay(rows, hashes, [], { tip: G + 10, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
let w = play(true);
const J = w.pets.filter(p => JX.indexOf(p.species) >= 0);
ok(J.length === 5 && JX.every(k => J.filter(p => p.species === k).length === 1), 'exactly one of each (' + J.map(p => '#' + p.id + ' ' + p.species).join(', ') + ')');
ok(J.every(p => p.owner === V.JX_TO && p.hatchBlock === G && p.tier === 3 && p.care === 0), 'Legendary eggs for the #1 burner at the gate');
ok(J.every(p => p.supreme && p.supreme.of === 1 && p.supreme.id === p.species && V.isOneOfOne(p)), 'each kept like a 1 of 1');
ok(J.every(p => p.supreme.title === (/greypepe|starman/.test(p.species) ? 'Top Burner Original' : 'Top Burner 1 of 1')), 'Grey Pepe and Starman are the first ever, not promised 1 of 1s (Jake)');
ok(J.every(p => p.name === LABEL[p.species] && p.art.defaultName === LABEL[p.species] && p.art.species === p.species), 'named after the species');
const pw = p => PC.STAT_KEYS.reduce((a, k) => a + p.stats[k], 0);
ok(J.every(p => pw(p) >= 160 && pw(p) <= 170 && PC.STAT_KEYS.every(k => p.stats[k] <= 36)), 'power 160-170, no stat over 36 (' + J.map(pw).join(', ') + ')');
ok(J.every(p => !p.grantPower && !p.findPower), 'left out of the grant and find power sweeps');
ok(J.every(p => /one of a kind/.test(V.grindWhy(w, Object.assign({}, p, { hd: p.owner }), p.owner, G + 1) || '')), 'never go in the Grinder');
ok(w.log.filter(l => l.block === G && /Top Burner (1 of 1|Original)/.test(l.msg)).length === 5, 'five log lines');
const posts = require('../hatchbot/announce.js').collect(V, w, G + 10, G - 1).filter(e => /^jx-grant-/.test(e.key));
ok(posts.length === 1 && /FIVE LEGENDS/.test(posts[0].text) && (posts[0].text.match(/pet\.html\?id=/g) || []).length === 5 && posts[0].prio >= 6 && !/bc1q/.test(posts[0].text), 'one TOP HatchBot post, no wallet in it');
const w1 = play(true); ok(JSON.stringify(w1.pets.filter(p => JX.indexOf(p.species) >= 0).map(p => [p.id, p.stats])) === JSON.stringify(J.map(p => [p.id, p.stats])), 'same pets on a second replay');
w = null;
const w0 = play(false); ok(!w0.pets.some(p => JX.indexOf(p.species) >= 0) && !w0.jxGranted, 'gate off: nothing granted');
V._setJxActivation(A0);

/* 2) breeding: always a hybrid with the root, never a second pure one */
const mk = species => ({ species }), MAIN = PC.SPECIES.map(s => s.id);
let pure = 0, hyb = 0, bad = [];
for (const k of JX) for (let i = 0; i < 400; i++) { const hex = fakeHash('j' + k + i), partner = MAIN[i % MAIN.length];
  const cases = [[mk(k), mk(partner), { species: i % 2 ? k : partner, hybrid: false }], [mk('hyb:' + k + ':' + partner), mk(partner), { species: partner, hybrid: false }]];
  for (const [A, B, c] of cases) { V._kxChild(hex, A, B, c, k); const r = V.hybridRoots(c.species);
    if (c.species === k) pure++; else if (c.hybrid && r.indexOf(k) >= 0) hyb++; else bad.push(JSON.stringify([A.species, B.species, c.species])); } }
ok(pure === 0 && !bad.length && hyb === JX.length * 400 * 2, 'a parent of their line always gives a hybrid with that root (' + hyb + ' babies ' + bad.slice(0, 2).join(' ') + ')');

/* 3) names */
const names = ['hyb:yeti:pepe', 'hyb:doge:sasquatch', 'hyb:greypepe:wojak', 'hyb:santa:yeti', 'hyb:yeti:greypepe', 'hyb:chupacabra:doge', 'hyb:pepe:starman', 'hyb:chupacabra:starman'].map(k => V.hybridName(k));
ok(names.join(',') === 'Yetipepe,Dogesquatch,Ayyjak,Santayeti,Yetilmao,Chupadoge,Pepestar,Chupastar', 'hybrid names: ' + names.join(', '));
ok(JX.every(k => MAIN.concat(['aspie', 'kek', 'wizard', 'homer', 'rabbit', 'groyper', 'funtrump', 'viking', 'djpepe', 'santa']).every(p => !/-/.test(V.hybridName('hyb:' + k + ':' + p)))), 'every pair has a real name');

/* 4) hybrid renders: each as shape, colour and feature */
let rendered = 0; const broken = [], shapes = new Set();
for (const k of JX) for (const p of MAIN.concat(['aspie', 'homer', 'kek', 'santa']).concat(JX.filter(x => x !== k))) for (const key of ['hyb:' + k + ':' + p, 'hyb:' + p + ':' + k]) {
  const art = PC.generate({ blockHash: fakeHash(key), petId: key, blockHeight: G }), plan = V.hybridPlan(fakeHash(key + 'x'), key, G);
  if (!plan.parts) plan.parts = []; art.species = plan.shape; art.hybrid = plan; shapes.add(plan.shape);
  for (const st of [0, 1, 3, 5]) { try { const im = V.hybridRender(art, { stage: st, frame: 0 }); if (!im || im.data.length !== 4096) throw new Error('size'); rendered++; } catch (e) { broken.push(key + '@' + st + ': ' + e.message); } } }
ok(!broken.length, 'every hybrid renders at Egg, Hatchling, Adult and Mythic (' + rendered + ' renders' + (broken.length ? '; broken: ' + broken.slice(0, 4).join(' | ') : '') + ')');
ok(JX.every(k => shapes.has(k)), 'each shows up as a hybrid body');

if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('burner 1 of 1s ok');
