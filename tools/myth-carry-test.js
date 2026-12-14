#!/usr/bin/env node
/* MYTHIC OUTLINE SURVIVES RE-SKINS (Dec 7 2026, Jake: an Ice Mythic showed no Mythic outline at all).
 * v2-render keeps a Mythic's electric outline info on the frame OBJECT (MYTH_INFO). js/season-ice.js handed back new frame objects, so every
 * Season 1 Ice Mythic lost its outline (pages, papers, GIFs). Checks, on the real display code:
 *  1. an Ice Mythic's frames still carry the outline (V2Looks.myth), on every frame, and the ice is still drawn;
 *  2. a plain Mythic and a non-Mythic Ice pet are unchanged (outline / no outline);
 *  3. every script that wraps V2Render.petFrames either keeps the outline (mythCarry / mythFx) or says why it replaces it
 *     ("myth-aura: replaces (why)", for an effect that IS the pet's aura: one aura per pet), so a new wrapper can't drop it silently. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const { load } = require('./lib/load-rules');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok   ' + m); };

const c = load(); c.document.readyState = 'loading'; c.document.head = { appendChild() {} }; c.setInterval = () => 0; c.clearInterval = () => {};
for (const f of ['js/v2-bg.js', 'js/v2-looks.js', 'js/v2-render.js', 'js/mythic-sig.js', 'js/season-ice.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f });
const R = c.V2Render, L = c.V2Looks, P = c.PetCore;
if (c.MythSig && !R._sig) c.MythSig.hook(); c.SeasonIce.hook();
ok(R._ice && typeof R.mythCarry === 'function' && typeof L.myth === 'function', 'display code loaded (ice hook, mythCarry, outline reader)');
const W = { tip: 979500, pets: [], byId: {} };
const pet = (sp, i, o) => Object.assign({ id: 990000 + i, species: sp, stage: 5, hatchBlock: 979200, season: 0,
  art: P.generate({ blockHash: '1ce' + '0'.repeat(59) + i, petId: 'mc' + i, overrides: { species: sp, tier: 'legendary', background: 'solid', bgColor: '#243049', pattern: 'none' } }) }, o);
const same = (a, b) => a.data.length === b.data.length && Array.prototype.every.call(a.data, (v, i) => v === b.data[i]);
['pepe', 'chad', 'doge'].forEach((sp, i) => {
  const plain = R.petFrames(pet(sp, i), W), ice = R.petFrames(pet(sp, i, { season: 1 }), W), iceYoung = R.petFrames(pet(sp, i, { season: 1, stage: 4 }), W);
  ok(plain.every(f => L.myth(f)), sp + ': a plain Mythic has its outline');
  ok(ice.length === plain.length && ice.every(f => L.myth(f)), sp + ': an Ice Mythic keeps its outline on all ' + ice.length + ' frames');
  ok(ice.every((f, k) => L.myth(f).rim === L.myth(plain[k]).rim || JSON.stringify(L.myth(f).rim) === JSON.stringify(L.myth(plain[k]).rim)), sp + ': same outline as the plain Mythic (traced on the pet, not the ice)');
  ok(!same(ice[0], plain[0]), sp + ': the ice is still drawn');
  ok(iceYoung.every(f => !L.myth(f)), sp + ': an Ice pet that is not Mythic gets no outline');
});

/* 3. every petFrames wrapper decides */
const files = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f);
let wrappers = 0;
files.forEach(f => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (!/\.petFrames\s*=\s*function/.test(s)) return; wrappers++;
  ok(/mythCarry|mythFx|myth-aura: replaces \(.+\)/.test(s), f + ' wraps petFrames and keeps the Mythic outline or says why it replaces it'); });
ok(wrappers >= 4, 'found the petFrames wrappers (' + wrappers + ')');
console.log('myth-carry: ' + n + ' passed');
