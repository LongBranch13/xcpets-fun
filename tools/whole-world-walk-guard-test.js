#!/usr/bin/env node
/* Whole-world walks in page code (Dec 3 2026, Jake: freezes on taps all day; tools/wallet-ladder/tap-check.js presses every button as a
 * 100,000-pet wallet). The game can hold ~250,000 pets. Two shapes walk all of them where the answer only needs a few:
 *   1. "my pets"  = w.pets.filter / forEach / for-loop with p.owner === ME (or V2Own.isLiving(p, ME))  -> V2Own.ownerPets(w, ME) (one index per world)
 *   2. "pet #id"  = w.pets.filter(p => p.id === id)[0]                                                 -> w.byId[id]
 * Shape 2 inside a loop over pets was a walk per pet (the inscribe picker: 250,000 x 250,000). A line that really needs every pet says
 * whole-world-ok: <reason>. Rules, workers, the owner index itself and practice pages are not checked (they own the whole world). */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
/* v2-sales.js is a rule file (its bytes are in the rules signature, tools/fixtures/rules-pin.json): its two sell pickers change with the next rules PR */
const SKIP = /^(v2-rules|v2-sales|v2-own|v2-merge|practice-engine|v2-split)\.js$|worker|\.min\.js$/;
const W = '\\b(?:w|W|world|wd|w0)\\.pets';
const MINE = new RegExp(W + '\\.(?:filter|forEach|some|every|map|find)\\(function \\((\\w)\\) \\{ (?:return |if \\()?\\(?!?(?:\\1\\.owner (?:===|!==) |V2Own\\.isLiving\\(\\1, )');
const LOOP = new RegExp('for \\(var (\\w) = 0; \\1 < ' + W + '\\.length; \\1\\+\\+\\) \\{ (?:var )?(\\w) = (?:w|W|world)\\.pets\\[\\1\\]; if \\(!?\\(?\\2\\.owner (?:===|!==) ');
const BYID = new RegExp(W + '\\.filter\\(function \\((\\w)\\) \\{ return \\1\\.id === ');
const hits = [];
fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && !SKIP.test(f)).forEach(f => {
  fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').split('\n').forEach((l, i) => { if (/whole-world-ok:/.test(l)) return;
    if (MINE.test(l) || LOOP.test(l)) hits.push('js/' + f + ':' + (i + 1) + ' walks every pet for one wallet (use V2Own.ownerPets)');
    if (BYID.test(l)) hits.push('js/' + f + ':' + (i + 1) + ' walks every pet to find one id (use w.byId)'); });
});
hits.forEach(h => console.log('  ' + h));
ok(!hits.length, 'no page code walks the whole game for one wallet or one pet (' + hits.length + ' found)');
/* the guard itself: each shape is caught */
ok(MINE.test("var L = w.pets.filter(function (p) { return p.owner === ME && p.hungry; });") && MINE.test("w.pets.forEach(function (p) { if (p.owner !== ME) return; });") && MINE.test("w.pets.filter(function (p) { return V2Own.isLiving(p, me); })"), 'the guard catches a "my pets" filter');
ok(BYID.test("var pet = world.pets.filter(function (p) { return p.id === id; })[0];"), 'the guard catches a find-by-id walk');
ok(!MINE.test("V2Own.ownerPets(w, ME).filter(function (p) { return p.owner === ME; })"), 'the owner index passes');
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
