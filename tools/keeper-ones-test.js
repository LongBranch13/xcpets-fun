#!/usr/bin/env node
/* THE KEEPER'S OWN 1 OF 1s (Jake Dec 27-29 2026: "I need my own 1 of 1", "more of a branch than a tree", "Also an all seeing eye pyramid", "2 pets",
 * powers "Same as Jacob's five", then "the all seeing eye should be max power"). Dev tooling only. Never signs or broadcasts.
 *   node tools/keeper-ones-test.js
 * Checks: at the gate the owner's wallet (OW_TO) gets exactly two Legendary eggs, LongBranch and All Seeing Eye, each a 1 of 1, LongBranch 160-170 and All Seeing Eye 180,
 * never in the Grinder; nothing with the gate off; the same pets on a second replay; babies always hybrids; names; sprites, blink and hybrid renders. */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(require('fs').readdirSync(require('path').join(__dirname, '../js')).filter(f => /sprites?\.js$/.test(f)).map(f => 'js/' + f)), V = ctx.V2Rules, PC = ctx.PetCore;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const OW = V.OW_ORDER, LABEL = { longbranch: 'LongBranch', alleye: 'All Seeing Eye' };
ok(OW.join() === 'longbranch,alleye' && OW.every(k => V.speciesLabel(k) === LABEL[k]), 'two species: ' + OW.map(k => V.speciesLabel(k)).join(', '));
ok(OW.every(k => V.KX_ORDER.indexOf(k) < 0 && V.JX_ORDER.indexOf(k) < 0), 'in no find pool and no other grant');
ok(/^bc1ps9av86.*s26m3s4$/.test(V.OW_TO) && V.OW_TO.length === 62, "goes to the owner's wallet");
const str = im => Buffer.from(im.data).toString('base64');
OW.forEach(k => { const S = ctx.KekmasSprites[k]; ok(S.frames(3, '#2a3a2e').length === 4 && [1, 2, 3, 4].every(s => str(S.render(s, 0)) !== str(S.render(s, 2))), LABEL[k] + ' draws and blinks at every stage');
  ok(![].concat(...S.draw(3, 2)).some(c => c === 'E' || c === 'P'), LABEL[k] + ': the eyes are fully shut on the blink'); });

const G = 990000, A0 = V.owGate(), OTHER = 'bc1qkeeperones' + 'x'.repeat(29);
function play(on) { V._setOwActivation(on ? G : null); const hashes = {}; for (let b = G - 20; b <= G + 20; b++) hashes[b] = fakeHash(b);
  const rows = [row(G - 5, OTHER, 690000000, 'pet:hatch'), row(G + 5, OTHER, 690000000, 'pet:hatch')];
  return V.replay(rows, hashes, [], { tip: G + 10, live: ctx.LiveEngine && ctx.LiveEngine.RealCore }); }
const w = play(true), J = w.pets.filter(p => OW.indexOf(p.species) >= 0), pw = p => PC.STAT_KEYS.reduce((a, k) => a + p.stats[k], 0);
ok(J.length === 2 && OW.every(k => J.filter(p => p.species === k).length === 1), 'exactly one of each');
ok(J.every(p => p.owner === V.OW_TO && p.hatchBlock === G && p.tier === 3 && p.care === 0 && p.name === LABEL[p.species]), 'Legendary eggs for the owner at the gate');
ok(J.every(p => p.supreme && p.supreme.of === 1 && p.supreme.id === p.species && p.supreme.title === 'Keeper 1 of 1' && V.isOneOfOne(p)), 'each kept like a 1 of 1');
const [LB, AE] = OW.map(k => J.filter(p => p.species === k)[0]);
ok(pw(LB) >= 160 && pw(LB) <= 170 && PC.STAT_KEYS.every(k => LB.stats[k] <= 36), "LongBranch: power 160-170, no stat over 36, like the top burner's (" + pw(LB) + ')');
ok(pw(AE) === 180 && PC.STAT_KEYS.every(k => AE.stats[k] === 36), 'All Seeing Eye: max power, all five stats at the 36 cap (' + pw(AE) + ')');
ok(J.every(p => !p.grantPower && !p.findPower), 'left out of the grant and find power sweeps');
ok(J.every(p => /one of a kind/.test(V.grindWhy(w, Object.assign({}, p, { hd: p.owner }), p.owner, G + 1) || '')), 'never go in the Grinder');
ok(w.log.filter(l => l.block === G && /Keeper 1 of 1/.test(l.msg)).length === 2, 'two log lines');
const sig = x => JSON.stringify(x.pets.filter(p => OW.indexOf(p.species) >= 0).map(p => [p.id, p.stats]));
ok(sig(play(true)) === sig(w), 'same pets on a second replay');
const w0 = play(false); ok(!w0.pets.some(p => OW.indexOf(p.species) >= 0) && !w0.owGranted, 'gate off: nothing granted');
V._setOwActivation(A0);

const MAIN = PC.SPECIES.map(s => s.id); let hyb = 0; const bad = [];
for (const k of OW) for (let i = 0; i < 400; i++) { const hex = fakeHash('o' + k + i), partner = MAIN[i % MAIN.length];
  for (const [A, B, c] of [[k, partner, i % 2 ? k : partner], ['hyb:' + k + ':' + partner, partner, partner]]) { const kid = { species: c, hybrid: false }; V._kxChild(hex, { species: A }, { species: B }, kid, k);
    if (kid.hybrid && kid.species !== k && V.hybridRoots(kid.species).indexOf(k) >= 0) hyb++; else bad.push([A, B, kid.species].join('/')); } }
ok(!bad.length && hyb === 1600, 'a parent of their line always gives a hybrid, never a second pure one' + bad.slice(0, 2).join(' '));
const names = ['hyb:longbranch:pepe', 'hyb:doge:longbranch', 'hyb:alleye:wojak', 'hyb:homer:alleye', 'hyb:longbranch:alleye', 'hyb:yeti:longbranch'].map(k => V.hybridName(k));
ok(names.join() === 'Pepebranch,Dogebranch,Illumijak,Illumimer,Illumibranch,Yetibranch', 'hybrid names: ' + names.join(', '));
let n = 0; const broken = [];
for (const k of OW) for (const p of MAIN.concat(['aspie', 'homer', 'kek', 'santa', 'yeti']).concat(OW.filter(x => x !== k))) for (const key of ['hyb:' + k + ':' + p, 'hyb:' + p + ':' + k]) {
  const art = PC.generate({ blockHash: fakeHash(key), petId: key, blockHeight: G }), plan = V.hybridPlan(fakeHash(key + 'x'), key, G); art.species = plan.shape; art.hybrid = plan;
  for (const st of [0, 1, 3, 5]) { try { if (V.hybridRender(art, { stage: st, frame: 0 }).data.length !== 4096) throw new Error('size'); n++; } catch (e) { broken.push(key + '@' + st + ' ' + e.message); } } }
ok(!broken.length, 'every hybrid renders (' + n + ')' + broken.slice(0, 3).join(' | '));
/* Jake Dec 29 2026: "Hybrids from the pyramid should be 1 eyed pets". Every pet with an All Seeing Eye root: no traded pair of eyes, one eye on every body, shut on the blink */
const inkSum = (d, j) => d[j * 4] + d[j * 4 + 1] + d[j * 4 + 2], white = (d, j) => d[j * 4] === 255 && d[j * 4 + 1] === 255 && d[j * 4 + 2] === 255, twoEyed = [], noEye = [], noBlink = [], plain = [], IRIS = [[47, 180, 232], [224, 59, 59], [255, 140, 26], [139, 92, 246]]; let one = 0;
const BODIES = [...new Set(MAIN.concat(['aspie', 'homer', 'kek', 'wizard', 'funtrump', 'rabbit', 'groyper', 'viking', 'nakamoto', 'djpepe', 'santa', 'snowman', 'softreindeer', 'minerat', 'yeti', 'sasquatch', 'greypepe', 'chupacabra', 'starman', 'longbranch']))].filter(b => b !== 'alleye');
for (const b of BODIES) { const key = V.hybridKey('alleye', b); let got = 0;
  for (let i = 0; i < 40; i++) { const plan = V.hybridPlan(fakeHash('one' + b + i), key, G); if (plan.parts.some(q => q.sp !== 'alleye' && (V.partDef(q.sp, q.part) || {}).kind === 'eyes')) twoEyed.push(key);
    if (plan.shape !== b || got++) continue; const art = PC.generate({ blockHash: fakeHash(key), petId: key, blockHeight: G }); Object.assign(art, { species: b, hybrid: plan, background: 'solid', bgColor: '#ff00ff', pattern: 'none' });
    for (const st of [1, 3, 5]) { const A = V._dynastAnchor(art, { stage: st, frame: 0 }), d = V.hybridRender(art, { stage: st, frame: 0 }).data, z = V.hybridRender(art, { stage: st, frame: 2 }).data;
      if (A.eyes.length !== 1) twoEyed.push(b + '@' + st + ' ' + A.eyes.length); const px = A.eyes[0] ? A.eyes[0].px : [], w = px.filter(j => white(d, j) || white(d, j + 32)).length; /* + 32: a tall pet may sit one row lower in the frame */ if (w < 2) noEye.push(b + '@' + st);
      { let gold = 0; for (let j = 0; j < 1024; j++) if (d[j * 4] === 255 && d[j * 4 + 1] === 210 && d[j * 4 + 2] === 63) gold++; if (gold < 4) plain.push(b + '@' + st + ' ' + gold); }
      const mid = x => { let n = 0; for (let j = 0; j < 928; j++) if ((j & 31) < 26 && inkSum(x, j) === 56 && x[j * 4] === 18) n++; return n; }; if (!mid(d) || mid(z) >= mid(d)) noBlink.push(b + '@' + st); one++; } } }
ok(!twoEyed.length && !noEye.length, 'every All Seeing Eye hybrid has exactly one eye (' + one + ' looks) ' + twoEyed.concat(noEye).slice(0, 6).join(' | '));
ok(!noBlink.length, 'and it shuts on the blink ' + noBlink.slice(0, 6).join(' | '));
ok(!plain.length, 'each one wears the pyramid\'s gold edge, never plain tan ' + plain.slice(0, 6).join(' | '));
if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('keeper 1 of 1s ok');
