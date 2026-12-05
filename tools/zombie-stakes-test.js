#!/usr/bin/env node
/* Zombie audit (Dec 3 2026): the stakes are said before a Resurrection or an Unleash is signed.
 * 1) Pet Cemetery: the Resurrect button signs at once, so its sheet title (resTitle in js/v2-cemetery-scene.js) carries the chance, the
 *    halo pieces used up win or lose, and "dust forever" on a miss (Evan lost #214378 and 1,070 pets on one 64% roll).
 * 2) Unleash (js/v2.js mgUnlDialog): a zombie holding halo pieces is warned that a cured zombie can never try its Resurrection
 *    (#198591 was unleashed holding 52). Runs the real resTitle with a stub world; the unleash line is checked in the dialog source. */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const src = fs.readFileSync(path.join(ROOT, 'js/v2-cemetery-scene.js'), 'utf8');
const m = src.match(/function resTitle\(w, V, z, b\) \{[\s\S]*?\n/); ok(!!m, 'resTitle is in the cemetery scene');
const body = src.slice(src.indexOf('function resTitle('), src.indexOf('function zstate('));
const resTitle = new Function(body + '; return resTitle;')();
const V = { cemResInfo: (w, Z) => Z.zombie ? { pets: new Array(Z.n).fill({}), gear: [], points: Z.n, chance: 0.6376 } : null };
const w = { byId: { 214378: { id: 214378, name: 'Grim', zombie: {}, n: 1070 }, 5: { id: 5, zombie: {}, n: 1 } } };
const t = resTitle(w, V, 214378, 978566);
ok(/Grim #214378/.test(t) && /64% chance/.test(t) && /dust forever/.test(t) && /1,070 halo pieces are used up either way/.test(t), 'title names the chance, dust and the pieces: ' + t);
ok(/1 halo piece is used up/.test(resTitle(w, V, 5, 1)), 'one piece reads as one');
ok(resTitle({ byId: {} }, V, 9, 1) === '😇 Resurrection of #9', 'unknown zombie still gets a plain title');
ok((src.match(/resTitle\(/g) || []).length >= 3, 'both Resurrect buttons (My zombies door and the pet page zombie box) use it');
const v2 = fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8'), dlg = v2.slice(v2.indexOf('function mgUnlDialog('), v2.indexOf('function mgUnlDialog(') + 6000);
ok(/cemResInfo\(w, Z, b\)/.test(dlg) && /can never try that Resurrection/.test(dlg), 'the Unleash dialog warns about halo pieces it would strand');
console.log('zombie-stakes: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
