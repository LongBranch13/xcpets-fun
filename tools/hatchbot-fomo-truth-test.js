/* HatchBot FOMO lines must be TRUE (hatchbot/fomo.mjs). Nov 29 2026: the pets-so-far line said "hatched" for the newest pet number
 * (every pet ever born, 4,114 of them still unfed eggs) and "Every block, someone else cracks an egg" (only 85 of the last 1,008
 * blocks had a new pet). Run: node tools/hatchbot-fomo-truth-test.js */
'use strict';
import('../hatchbot/fomo.mjs').then(({ lines }) => {
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const L = lines({ tip: 978065, hatched: 286689 }), pet = L.find(x => /286,689/.test(x));
ok(!!pet, 'pets-so-far line shows the newest pet number');
ok(pet && /pets born so far/.test(pet), 'it says "born" (bought, bred and gifted pets, eggs too), not "hatched"');
ok(L.every(x => !/every block/i.test(x)), 'no line claims something happens every block');
ok(lines({ tip: 978065, hatched: 0 }).every(x => !/born so far/.test(x)), 'no pets-so-far line without a number');
if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
});
