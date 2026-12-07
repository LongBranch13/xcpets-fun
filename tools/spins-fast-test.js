#!/usr/bin/env node
/* Saved spins on fast pages (Dec 4 2026, gear audit: biggest wallet 9,766 fast vs 9,814 full). node tools/spins-fast-test.js
 * Checks: the view writer lists each wallet's pets with care overflow left (split.js ovfOf, Mythic care line, minus used);
 * a fast world missing some of those pets gets the full game's answer from V2Rules.spinsLeft (v2-split.js ovfAdd), also when
 * the fast count alone would clamp to 0; pending pet:usespin burns still count; a full world adds nothing; another wallet adds nothing. */
'use strict';
const { load } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules, S = require('./sync-server/split.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const b = 980001, A = 'bcA', line = V.MYTHIC_DISCOUNT_CARE || 21000;
const mk = (id, care, dead) => ({ id, owner: A, species: 'kek', tier: 1, stage: 5, care, dead: !!dead, stats: { vigor: 1, spark: 1, grit: 1, zoom: 1, luck: 1 } });
const pets = [mk(1, line + 5500), mk(2, line + 3000, true), mk(3, 100), mk(4, line + 2200, true)];
const full = { tip: b - 1, pets, byId: {}, spins: { [A]: { earned: 2, used: 8 } }, fireSpins: {}, overflowUsed: { 4: 1 }, mythicOwners: { [A]: 970000 } }; pets.forEach(p => { full.byId[p.id] = p; });
const per = pets.map(p => V.overflowEarned(full, p, b)); console.log('overflow earned per pet', per.join(','));
const map = S.ovfOf(pets.map(p => ({ rec: { id: p.id } })), full, V, b - 1);
ok(map && map[1] === per[0] && map[2] === per[1] && !map[3] && map[4] === per[3] - 1, 'ovfOf: pets with overflow left, used ones taken off, others left out');
global.window = { V2Rules: V, document: undefined, addEventListener() {}, location: { search: '', hash: '' }, setTimeout };
global.document = undefined;
let SP = null; try { require('../js/v2-split.js'); SP = window.V2Split; } catch (e) { console.log('v2-split load: ' + e.message); }
const want = V.spinsLeft(full, A, b, []);
if (SP && SP.ovfNote) {
  SP.ovfNote(A, map);
  const fast = { tip: b - 1, pets: [pets[0], pets[2]], byId: { 1: pets[0], 3: pets[2] }, spins: full.spins, fireSpins: {}, overflowUsed: full.overflowUsed, mythicOwners: full.mythicOwners };
  ok(V.spinsLeft.__ovf && V.spinsLeft(fast, A, b, []) === want, 'fast world (graves not loaded) = full game: ' + V.spinsLeft(fast, A, b, []) + ' vs ' + want);
  ok(V.spinsLeft.__ovf.call(V, fast, A, b, []) < want, 'without the published list the fast world says fewer');
  ok(V.spinsLeft(fast, A, b, ['pet:usespin:2']) === Math.max(0, want - 2), 'a pending usespin still counts');
  ok(V.spinsLeft(fast, A, b, ['pet:usespin:all']) === 0, 'a pending usespin:all spends them all');
  ok(V.spinsLeft(full, A, b, []) === want, 'a full world adds nothing');
  ok(V.spinsLeft(fast, 'someoneElse', b, []) === V.spinsLeft.__ovf.call(V, fast, 'someoneElse', b, []), 'another wallet adds nothing');
} else ok(false, 'v2-split exposes ovfNote');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
