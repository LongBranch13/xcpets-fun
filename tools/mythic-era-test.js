#!/usr/bin/env node
/* MYTHIC ERA (fairness check Dec 3 2026): a Mythic's card shows the era it REACHED Mythic in (w.everMythic), beside its birth-era face.
 * Display only, no rule mutation. node tools/mythic-era-test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path'), root = path.resolve(__dirname, '..');
const c = require('./api-feed').context(), C = c.V2Community;
let n = 0; const check = (x, m) => { assert(x, m); n++; };
const w = { tip: 978600, community: { returnBlock: 971632 }, wizardMythic: { block: 972325 }, kekMythic: { block: 972869 }, funtrumpMythic: { block: 973365 }, homerMythic: { block: 974841 },
  everMythic: { 7: 972300, 8: 977000 } };
const early = { id: 7, hatchBlock: 971700 }, late = { id: 8, hatchBlock: 971700 }, plain = { id: 9, hatchBlock: 971700 };
check(C.eraOf(w, early).id === 'wizard' && C.eraOf(w, late).id === 'wizard', 'both born in the Wizard era');
check(C.mythicEraOf(w, early).id === 'wizard' && C.mythicEraOf(w, late).id === 'rabbit', 'Mythic era: Wizard for the early one, White Rabbit for the late one');
check(C.mythicEraOf(w, plain) === null && C.mythicEraOf({ ...w, everMythic: null }, early) === null && C.mythicEraOf(w, { ...early, community: true }) === null, 'no record, no world table or a community pet: no Mythic era');
const old = JSON.stringify(w); C.mythicEraOf(w, late); check(JSON.stringify(w) === old, 'no world writes');
c.document.readyState = 'loading'; c.setInterval = () => 0; c.setTimeout = () => 0;
vm.runInContext(fs.readFileSync(path.join(root, 'js/species-registry.js'), 'utf8'), c, { filename: 'species-registry.js' }); vm.runInContext(fs.readFileSync(path.join(root, 'js/v2-render.js'), 'utf8'), c, { filename: 'v2-render.js' });
const h1 = c.V2Render.eraChip(w, early), h2 = c.V2Render.eraChip(w, late), h0 = c.V2Render.eraChip(w, plain);
check(/data-mythic-era="wizard"/.test(h1) && /Mythic · Wizard era/.test(h1) && /Reached Mythic at block 972,300/.test(h1), 'card words: Mythic · Wizard era (' + (h1.match(/mythic-era-t">[^<]*/) || [''])[0] + ')');
check(/data-mythic-era="rabbit"/.test(h2) && /Mythic · White Rabbit era/.test(h2), 'the late one reads White Rabbit era');
check(/data-era="wizard"/.test(h0) && !/mythic-era/.test(h0), 'a non-Mythic keeps only its birth-era face');
console.log('mythic-era-test: ' + n + ' checks pass');
