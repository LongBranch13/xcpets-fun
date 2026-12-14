#!/usr/bin/env node
/* manual-coverage (Jake Dec 5 2026: "I'd like the guide or probably the manual to know every minute detail of the game and keep up to date",
 * "the game as is"). The Guide (guide.html) guides players; the manual (rules.html "Exact rules") is the complete reference. This test fails when
 * the game gains something the two pages don't name, so a rules PR has to write it down in the same PR:
 *   - every burn code parseTag() reads appears as pet:CODE on rules.html
 *   - every price in V.COSTS is shown through a checked span (data-ck) on guide.html or rules.html
 *   - every name the game shows for a kind of pet or result (rare marks, weird hatches, God, God-born, stages, tiers, quests and their results,
 *     raid bosses, flame and ash tiers) appears on one of the two pages
 *   - every place in js/v2-places.js has a Guide chapter (GUIDE_OF)
 *   - every switch-on gate is covered: tools/guide-rules-test.js (guide-gates.json)
 * A deliberate gap goes in tools/manual-coverage.json: "skip: <why>" or "later YYYY-MM-DD: <what>" (fails after the date; use it for a rule whose
 * gate is still ahead: the manual describes the game as it is). It prints the coverage so the number can be reported.
 *   node tools/manual-coverage-test.js */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const V = require('./lib/load-rules').load().V2Rules, P = require(path.join(ROOT, 'js', 'v2-places.js'));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'manual-coverage.json'), 'utf8'));
const G = fs.readFileSync(path.join(ROOT, 'guide.html'), 'utf8'), R = fs.readFileSync(path.join(ROOT, 'rules.html'), 'utf8'), both = (G + R).toLowerCase();
const today = new Date().toISOString().slice(0, 10);
let fail = 0; const bad = (m) => { fail++; console.log('FAIL ' + m); };
const excused = (kind, k) => { const e = (FIX[kind] || {})[k]; if (!e) return false; const m = /^later (\d{4}-\d{2}-\d{2}): ./.exec(e); if (m) { if (today > m[1]) { bad(kind + ' ' + k + ': "' + e + '" is past its date'); } return true; } if (/^skip: ./.test(e)) return true; bad(kind + ' ' + k + ': manual-coverage.json entry must be "skip: <why>" or "later YYYY-MM-DD: <what>"'); return true; };
const tally = {};
function area(kind, list, has, hint) { let ok = 0; list.forEach((k) => { if (has(k)) ok++; else if (!excused(kind, k)) bad(kind + ' "' + k + '" is not in the manual: ' + hint); }); tally[kind] = [ok, list.length];
  Object.keys(FIX[kind] || {}).forEach((k) => { if (!list.includes(k)) bad('manual-coverage.json ' + kind + ' "' + k + '" no longer exists in the game: drop it'); else if (has(k)) bad('manual-coverage.json ' + kind + ' "' + k + '" is covered now: drop the entry'); }); }
/* 1. burn codes */
const src = fs.readFileSync(path.join(ROOT, 'js', 'v2-rules.js'), 'utf8'), i0 = src.indexOf('function parseTag(tag)'), body = src.slice(i0, src.indexOf('\n  }\n', i0));
const codes = new Set(); for (const m of body.matchAll(/a === '([A-Z0-9]+)'/g)) codes.add(m[1].toLowerCase()); for (const m of body.matchAll(/\/\^\(([A-Z0-9|]+)\)\$\/\.test\(a\)/g)) m[1].split('|').forEach((x) => codes.add(x.toLowerCase()));
if (codes.size < 40) bad('read only ' + codes.size + ' burn codes from parseTag: the reader needs updating');
area('codes', [...codes].sort(), (c) => new RegExp('pet:' + c + '(?![a-z0-9])', 'i').test(R), 'add it to rules.html #codes (or "Codes that do nothing now")');
/* 2. prices */
const ck = (G + R).match(/data-ck="[^"]*"/g) || [];
area('prices', Object.keys(V.COSTS), (k) => ck.some((x) => new RegExp('\\b(C|COSTS)\\.' + k + '\\b').test(x)), 'show it with {$C.' + 'KEY} in the Guide or the manual');
/* 3. names */
const names = [].concat(Object.values(V.RARE_TIER_LABEL), V.WEIRD_KINDS, [V.GOD_LABEL, V.GOD_BORN_LABEL], V.STAGE_NAMES, V.TIER_LABELS, Object.values(V.QUEST_TIERS),
  V.QUEST_CODES.map((c) => V.QUESTS[c].name), V.RAID_BOSSES.map((b) => b.name), [V.RAID_EVENT_BOSS.name, V.RAID_KRAMPUS.name], V.FLAME_TIERS.map((t) => t.name), V.POB_TIERS.map((t) => t.name));
area('names', [...new Set(names)], (x) => both.includes(String(x).toLowerCase().replace(/&/g, '&amp;')) || both.includes(String(x).toLowerCase().replace(/'/g, '&#39;')), 'name it on guide.html or rules.html');
/* 4. places */
area('places', P.PLACES.map((p) => p.id), (id) => !!P.GUIDE_OF[id], 'add a GUIDE_OF chapter in js/v2-places.js');
let a = 0, t = 0; const line = Object.keys(tally).map((k) => { a += tally[k][0]; t += tally[k][1]; return k + ' ' + tally[k][0] + '/' + tally[k][1]; }).join(', ');
console.log('manual coverage: ' + line + ' = ' + Math.round(100 * a / t) + '% (gates: tools/guide-rules-test.js)');
console.log(fail ? 'manual-coverage-test: ' + fail + ' failed' : 'manual-coverage-test: all ok'); process.exit(fail ? 1 : 0);
