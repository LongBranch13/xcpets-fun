#!/usr/bin/env node
/* God cooldown (ACTIVATE_GOD_COOL_BLOCK, Evan Dec 25 2026): only a breed as a Mythic God costs the double cooldown; a breed from before it rose
 * keeps the normal one, and its Pool Dip. Runs the real rules functions on hand-made pets, no replay.   node tools/god-cooldown-test.js */
'use strict';
const V = require('./lib/load-rules').load().V2Rules;
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const ROSE = 990000, G = 990100;
const pet = o => Object.assign({ id: 1, owner: 'me', species: 'pepe', tier: 'common', stage: 5, breeds: 1, lastBreed: null, stats: {}, mythicGod: { seat: 1, block: ROSE } }, o);
const left = (p, b) => V.dipLeft(p, b);
/* real shapes from the chain: blocks between the last breed and the rise, Pool Dip cut */
const mid = pet({ lastBreed: ROSE - 386, dipFor: ROSE - 386, dipCut: 503 }), done = pet({ lastBreed: ROSE - 1253 }), asGod = pet({ lastBreed: ROSE + 7 }), same = pet({ lastBreed: ROSE });
const mortal = pet({ mythicGod: undefined, lastBreed: ROSE - 386 }), never = pet({});
for (const g of [null, G]) { V._setGodCoolActivation(g); const b = G - 1, t = g ? 'before the gate' : 'gate off';
  ok(left(mid, b) === 2016 - 503 - (b - ROSE + 386) && left(done, b) === 2016 - (b - ROSE + 1253), t + ': the old sum (double for every God)');
  ok(left(asGod, b) === 2016 - (b - ROSE - 7) && left(mortal, b) === 1008 - (b - ROSE + 386), t + ': God breeds and ordinary pets as always'); }
V._setGodCoolActivation(G);
ok(left(mid, G) === 1008 - 503 - 386 - 100, 'from the gate: a cooldown running at the rise just finishes, its dip still counts (' + left(mid, G) + ' left)');
ok(left(done, G) === 0, 'from the gate: a cooldown finished before the rise stays finished');
ok(left(asGod, G) === 2016 - 93 && left(same, G) === 2016 - 100, 'from the gate: a breed as a God still costs 2,016 blocks');
ok(left(mortal, G) === 1008 - 486 && left(never, G) === 0, 'from the gate: ordinary pets keep 1,008, a pet that never bred has none');
/* the breed check and the Pool Dip say the same as the timer */
const cd = (p, b) => { const w = V.breedable(p, b), m = /^breeding cooldown \((\d+) blocks left\)/.exec(w || ''); return m ? +m[1] : w; };
for (const p of [mid, asGod, same]) ok(cd(p, G) === left(p, G), 'breedable agrees with the timer: ' + cd(p, G));
ok(cd(done, G) === null && cd(done, G - 1) > 0, 'breedable: the finished pet can breed from the gate (blocked before it)');
V._setGodCoolActivation(null);
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
