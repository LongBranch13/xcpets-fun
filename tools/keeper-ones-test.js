#!/usr/bin/env node
/* THE KEEPER'S OWN 1 OF 1s (Jake Dec 27-29 2026: "I need my own 1 of 1", "more of a branch than a tree", "Also an all seeing eye pyramid", "2 pets",
 * powers "Same as Jacob's five"). Dev tooling only. Never signs or broadcasts.
 *   node tools/keeper-ones-test.js
 * Checks: at the gate the owner's wallet (OW_TO) gets exactly two Legendary eggs, Long Branch and The All-Seeing Eye, each a 1 of 1 with power 160-170,
 * never in the Grinder; nothing with the gate off; the same pets on a second replay; babies always hybrids; names; sprites, blink and hybrid renders. */
'use strict';
const { load, row, fakeHash } = require('./lib/load-rules');
const ctx = load(['js/kekmas-sprites.js']), V = ctx.V2Rules, PC = ctx.PetCore;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const OW = V.OW_ORDER, LABEL = { longbranch: 'Long Branch', alleye: 'The All-Seeing Eye' };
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
ok(J.every(p => pw(p) >= 160 && pw(p) <= 170 && PC.STAT_KEYS.every(k => p.stats[k] <= 36)), "power 160-170, no stat over 36, like the top burner's (" + J.map(pw).join(', ') + ')');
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
if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('keeper 1 of 1s ok');
