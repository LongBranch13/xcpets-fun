#!/usr/bin/env node
/* guide-nav-test (Jake Dec 5 2026: "the entire rules section and how we navigate it on the site is not very good"; "69069 was the original
 * amount before the first halving so this is wrong").
 * 1. Every link into the Guide lands: every href="guide.html#x" / "rules.html#x" on any page, every in-page "#x" link inside guide.html and
 *    rules.html, every js/v2-places.js GUIDE_OF chapter and every old-page forward in tools/build-guide-redirects.js names an id that exists.
 * 2. No bare rules numbers in the Guide: every number in guide.html's text must sit in a checked span (data-cost / data-rv / data-cp, checked
 *    by tools/guide-rules-test.js) or in a phrase on the ALLOW list below with the reason it is not a rules number (or why the rules don't
 *    export it yet). A new bare number fails: put it in {=EXPR} / {$EXPR} instead. An ALLOW phrase no longer on the page fails too (stale).
 *   node tools/guide-nav-test.js */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
let fail = 0, n = 0;
const bad = (m) => { fail++; console.log('FAIL ' + m); };
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const idsOf = (h) => new Set([...h.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const IDS = { 'guide.html': idsOf(read('guide.html')), 'rules.html': idsOf(read('rules.html')) };
const has = (page, id) => { n++; return !id || IDS[page].has(id); };

/* ---- 1. links ---- */
const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).concat(fs.existsSync(path.join(ROOT, 'templates')) ? fs.readdirSync(path.join(ROOT, 'templates')).filter((f) => f.endsWith('.html')).map((f) => 'templates/' + f) : []);
const js = ['js/v2-places.js', 'hatchbot/ask.js', 'hatchbot/faq.js', 'hatchbot/worker.js', 'tg/app.js'].filter((f) => fs.existsSync(path.join(ROOT, f)));
for (const f of pages.concat(js)) {
  const h = read(f);
  for (const m of h.matchAll(/(?:^|["'(\/=\s])(guide|rules)\.html#([A-Za-z0-9_-]+)/g)) if (!has(m[1] + '.html', m[2])) bad(f + ' links ' + m[1] + '.html#' + m[2] + ', no such id');
}
for (const f of ['guide.html', 'rules.html']) for (const m of read(f).matchAll(/href="#([^"]+)"/g)) if (!has(f, m[1])) bad(f + ' has a link to #' + m[1] + ', no such id on the page');
for (const f of ['guide.html', 'rules.html']) for (const m of read(f).matchAll(/href="([a-z0-9-]+\.html)(?:[?#][^"]*)?"/g)) { n++; if (!fs.existsSync(path.join(ROOT, m[1]))) bad(f + ' links ' + m[1] + ', no such page'); }
const P = require(path.join(ROOT, 'js', 'v2-places.js'));
for (const k of Object.keys(P.GUIDE_OF)) if (!has('guide.html', P.GUIDE_OF[k])) bad('v2-places GUIDE_OF.' + k + ' = #' + P.GUIDE_OF[k] + ', not a Guide chapter');
if (!P.PLACES.some((p) => P.GUIDE_OF[p.id])) bad('GUIDE_OF names no place in PLACES (renamed place ids?)');
for (const k of Object.keys(P.GUIDE_OF)) { n++; if (!P.PLACES.some((p) => p.id === k)) bad('GUIDE_OF.' + k + ' is not a place id in PLACES'); }
const { MAPS } = require('./build-guide-redirects');
for (const f of Object.keys(MAPS)) {
  const [def, map] = MAPS[f], all = [def].concat(Object.values(map));
  for (const t of all) { const [pg, id] = t.indexOf('.html') > 0 ? t.split('#') : ['guide.html', t]; if (!has(pg, id)) bad(f + ' forwards to ' + pg + '#' + id + ', no such id'); }
  const stub = read(f); n++; if (!/guide-redirect-1205/.test(stub) || stub.length > 3000) bad(f + ' should be the small forwarding page (run node tools/build-guide-redirects.js)');
}

/* ---- 2. bare numbers ---- */
const ALLOW = [
  /* not rules numbers: words, names, dates, units */
  ['1 in ', 'odds wording: the "in N" part is a checked span'],
  ['1 of 1', 'the name of the one-of-a-kind pets'], ['3-way', 'the name of a three-species hybrid'],
  ['1 dander', 'the smallest burn, the unit itself'], ['1-dander', 'the smallest burn, the unit itself'],
  ['0.00000001 XCPETS', 'what 1 dander is (8 decimals, a token fact)'],
  ['(#7)', 'a pet number (Groyper)'], ['Season 1, Kekmas', 'a season name'],
  ['1 in 777', 'the name of the community egg ("the 1 in 777 egg")'], ['about 1 egg in ', 'odds wording: the "in N" part is a checked span'], ['1 time in ', 'odds wording: the "in N" part is a checked span'], ['#1 on the Power board', 'first place'],
  ['October 24, 2026', 'a date (the name rule gate, block in rules.html)'],
  ['about 24 hours', 'a game day = 144 blocks shown as a span; 24 h is clock time'],
  ['+1 to a stat', 'a Power Shard is one stat point by definition'],
  ['under 100,', 'band edge: BAND() checks the days for this power range'], ['100 to 119,', 'band edge (BAND)'], ['120 to 134,', 'band edge (BAND)'],
  ['per 100 pets', 'unit of the Golden Sausage rate (the rate itself is a span)'],
  ['Crack One Open</td><td class="num">1<', 'egg count is the burn itself (pet:hatch, C.hatch)'], ['Crack Pack</td><td class="num">12<', 'egg count is the burn name (C.hatch12)'], ['Yolk Booster Box</td><td class="num">144<', 'egg count is the burn name (C.hatch144)'],
  ['% 1 Pantry meal', 'prize name from V.LOOT_LABEL'], ['% 3 meals', 'prize name from V.LOOT_LABEL ("3 free meals")'],
  ['up to 1.5×', 'raid pet bonus cap, also in rules.html#raids; not exported by the rules'],
  ['(2× or ', 'raid crit 2× (raidCrit returns 2; the 3× beside it is checked)'],
  ['Each starts at 1 to 20', 'PetCore stat roll 1 + rng.int(20), not exported'],
  /* rules numbers the rules keep internal (not exported): exporting them is a rules-file change for the next rules bundle */
  ['from day 3 you always get at least 3 meals', 'LOOT_FLOOR_DAY 3 + its 3-meal floor, internal in v2-rules.js'],
  ['The first 5 wallets', 'WAGMI_PRIZE_N 5, internal in v2-rules.js'],
  ['25% chance, and each meal 2%', 'lucky drop odds, internal in v2-rules.js'],
  ['Miss 3 days', 'hungry/sulk days (PetCore hunger), internal'], ['Miss 7 and it dies', 'starve days, internal'],
  ['From the 3rd day', 'sulk day, internal'], ['After 7 full days', 'starve days, internal'],
  ['Legendary 8 times as often', 'Pepe Wheel tier weights, internal'],
  ['the top 3 and the killing blow', 'raid trophy places, internal'],
  ['1 in 69 chance', 'AMBUSH_1_IN 69, internal in v2-rules.js'], /* before '1 in ': longer phrases are taken first */
  ['starved in the last 7 days', 'grind-the-graves window, internal'],
];
let g = read('guide.html');
const s = g.indexOf('<main'), e = g.lastIndexOf('</main>');
if (s < 0 || e < 0) bad('guide.html has no <main> to scan');
g = g.slice(s, e).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
g = g.replace(/<span[^>]*\bdata-(?:rv|cost|cp)="[^"]*"[^>]*>[^<]*<\/span>/g, ' ⟨n⟩ ');
for (const [ph, why] of ALLOW.slice().sort((a, b) => b[0].length - a[0].length)) { n++; if (!why) bad('ALLOW "' + ph + '" has no reason'); if (g.indexOf(ph) < 0) bad('ALLOW "' + ph + '" is no longer on guide.html: drop it'); g = g.split(ph).join(' ⟨ok⟩ '); }
g = g.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
for (const m of g.matchAll(/\d[\d,.]*/g)) { const c = g.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).replace(/\s+/g, ' ').trim(); bad('bare number "' + m[0] + '" on guide.html: "' + c + '" (use {=EXPR} / {$EXPR} or ALLOW it with a reason)'); }
n++;
/* 5. Live text never goes stale in the HTML (Dec 7 2026, coordinator via HatchBot PR 599: rules.html said "Halvings so far: 2" after the third
 * halving, and data/guide-index.json and HatchBot's fallback read it). A [data-cp] span is rewritten by js/v2-community.js on the page, so its
 * HTML text is only a fallback: it must be true whatever the community pet and halving count are. No digits (but "1 in 777" and "6 blocks")
 * and no community pet's name. pet:<id> lines are fixed history and are left alone. */
{ const PETS = (fs.readFileSync(path.join(ROOT, 'js/v2-community.js'), 'utf8').match(/name: '([^']+)'/g) || []).map(x => x.slice(7, -1));
  ['guide.html', 'rules.html'].forEach(file => { const h = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of h.matchAll(/<span[^>]*\sdata-cp="([^"]+)"[^>]*>([\s\S]*?)<\/span>/g)) { if (/^pet:/.test(m[1])) continue; n++;
      const t = m[2].replace(/<[^>]+>/g, ' ').replace(/1 in 777|6 blocks/g, ''), who = PETS.filter(p => t.indexOf(p) >= 0);
      if (/\d/.test(t) || who.length) bad(file + ' [data-cp="' + m[1] + '"] fallback text can go stale (' + (who.length ? who.join(', ') : 'a number') + '): "' + m[2].slice(0, 90) + '". Write it so it is true for any community pet and halving count.'); } }); }
console.log(fail ? 'guide-nav-test: ' + n + ' checks, ' + fail + ' failed' : 'guide-nav-test: ' + n + ' checks, all ok');
process.exit(fail ? 1 : 0);
