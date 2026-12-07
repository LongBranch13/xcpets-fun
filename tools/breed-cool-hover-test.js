#!/usr/bin/env node
/* Breed cooldown on the 💞 used/cap chip (Evan, Dec 4 2026, via Jake: "when scrolling over the #breeds left (ie 1/6) it displays how many
 * cooldown blocks are left, if any"). Runs the real V2Render.breedCool (cut out of js/v2-render.js: the file needs a browser) against the
 * real rules: it must say the same blocks as V2Rules.breedable, in plain words, and nothing once the pet can breed. The quick sheet's Breed
 * tile says "ready in about N hours" from the same answer. Display only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load } = require('./lib/load-rules');
const ROOT = path.resolve(__dirname, '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const V = load().V2Rules, src = fs.readFileSync(path.join(ROOT, 'js/v2-render.js'), 'utf8');
const a = src.indexOf('function aboutBlocks('), z = src.indexOf('function genChip(');
ok(a > 0 && z > a, 'v2-render.js has aboutBlocks + breedCool before genChip');
const ctx = { window: { V2Rules: V } }; vm.createContext(ctx); vm.runInContext(src.slice(a, z) + ';this.breedCool = breedCool; this.aboutBlocks = aboutBlocks;', ctx);
const tip = 978700, base = { id: 1, owner: 'a', species: 'pepe', stage: 3, dead: false, released: false, neglected: false, breeds: 1, breedsV2: 1, community: false };
for (const ago of [1, 100, 500, 1000]) {
  const p = Object.assign({}, base, { lastBreed: tip - ago }), c = ctx.breedCool(p, tip), why = V.breedable(p, tip + 1) || '', m = /\((\d+) blocks left\)/.exec(why);
  ok(c && m && c.left === +m[1] && /^(about \d+ hours?|about \d+ days|under an hour)$/.test(c.text), 'bred ' + ago + ' blocks ago: ' + (c ? c.left + ' blocks, ' + c.text : 'null') + ' = rules "' + why + '"');
}
ok(ctx.breedCool(Object.assign({}, base, { lastBreed: tip - 5000 }), tip) === null, 'past the cooldown: nothing to show');
ok(ctx.breedCool(Object.assign({}, base, { lastBreed: null }), tip) === null, 'never bred: nothing to show');
ok(ctx.aboutBlocks(18) === 'about 3 hours' && ctx.aboutBlocks(6) === 'about 1 hour' && ctx.aboutBlocks(3) === 'under an hour' && ctx.aboutBlocks(1008) === 'about 7 days', 'plain words: 18 blocks = about 3 hours, 1,008 = about 7 days');
/* the quick sheet's Breed tile uses it */
const sheet = fs.readFileSync(path.join(ROOT, 'js/v2-pet-sheet.js'), 'utf8');
const win = { document: { getElementById: () => null, createElement: () => ({ style: {} }), head: { appendChild() {} }, body: { appendChild() {}, style: {} } }, location: { search: '' }, localStorage: { getItem: () => null }, Intl, setTimeout, clearTimeout, setInterval, clearInterval,
  V2Mock: { ME: 'a' }, V2Own: { isLiving: (p, me) => p.owner === me && !p.dead }, PetSort: { isEgg: () => false }, V2Rules: { questBusyWhy: () => null, fightable: () => null },
  V2Render: { breedCool: ctx.breedCool }, V2UI: { ME: 'a', world: () => ({ tip }), S: () => ({ tip }), viewOnly: () => false, pendingFeedIds: () => ({}) } };
win.window = win; vm.createContext(win); vm.runInContext(sheet, win);
const P = win.V2PetSheet.plan({ tip, byId: {} }, Object.assign({}, base, { lastBreed: tip - 990, hungry: false, nextMeal: 1, capacity: 3 }));
ok(/breed\.html#breed-1"[^<]*>Breed<small>ready in about 3 hours</.test(P.tiles), 'quick sheet: Breed tile says "ready in about 3 hours" while cooling (still a link: a Pool Dip can shorten it)');
const P2 = win.V2PetSheet.plan({ tip, byId: {} }, Object.assign({}, base, { lastBreed: tip - 5000, hungry: false, nextMeal: 1, capacity: 3 }));
ok(/Breed<small>Gooby/.test(P2.tiles), 'quick sheet: back to "Gooby\'s" once the cooldown is over');
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
