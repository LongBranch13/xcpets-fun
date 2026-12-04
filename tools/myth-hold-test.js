#!/usr/bin/env node
/* First Mythic hold (Dec 3 2026, pet-type audit): js/v2-myth-hold.js. Page only.
 *  1. Small world with the real rules: no Mythic yet -> the lead (own pet nearest Mythic) and pets under 21,000 eat; pets at 21,000+ wait unless
 *     they starve within 3 chain days; a pet bought from someone else is never the lead; an owner with a Mythic, one pet, or nobody past 21,000 -> null.
 *  2. History: the real chain up to block 977,990, the wallet whose first Mythic landed at 978,009 (81 pets turned Mythic in that block, ~100k XCPETS
 *     of care above 21,000): the hold leaves out its big pets and keeps the lead.
 *  node tools/feed-pull.js && node --max-old-space-size=9000 tools/myth-hold-test.js [--no-history] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load } = require('./lib/fork-replay');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = load(), V = ctx.V2Rules;
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-myth-hold.js'), 'utf8'), ctx, { filename: 'js/v2-myth-hold.js' });
const H = ctx.V2MythHold;
ok(!!H && typeof H.split === 'function', 'V2MythHold.split is there');
ok(V.MYTHIC_DISCOUNT_CARE === 21000 && typeof V.raisedBy === 'function' && typeof V.starvesBy === 'function' && typeof V.mealCost === 'function', 'the rules export what the hold reads (MYTHIC_DISCOUNT_CARE, raisedBy, starvesBy, mealCost)');

/* 1. small world */
const ME = 'bc1qmythholdtestwallet000000000000000000', NB = 978700, D = V.BLOCKS_PER_DAY || 144;
const pet = (id, care, lastFed, extra) => Object.assign({ id, owner: ME, species: 'pepe', tier: 3, care, hatchBlock: 970000, lastFed, feedDays: {}, stage: 3, nextMeal: 9660 }, extra || {});
function world(ps, extra) { const w = Object.assign({ tip: NB - 1, pets: ps, byId: {}, mythicOwners: {}, mythicGot: {}, community: {} }, extra || {}); ps.forEach(p => { w.byId[p.id] = p; }); return w; }
const fresh = NB - 10; /* fed this block: safe for a week */
const lead = pet(1, 60000, fresh), big = pet(2, 30000, fresh), big2 = pet(3, 21000, fresh), small = pet(4, 8000, fresh), late = pet(5, 40000, NB - 5 * D), bought = pet(6, 65000, fresh);
const w1 = world([lead, big, big2, small, late, bought]); w1.mythicGot[6] = { owner: ME, own: 0 }; /* #6 came from another wallet: its Mythic would not count */
const s1 = H.split(w1, ME, [1, 2, 3, 4, 5, 6], NB);
ok(s1 && s1.lead === 1, 'lead = own pet nearest Mythic (#1); the bought pet (#6, more care) is not the lead');
ok(s1 && JSON.stringify(s1.held.slice().sort()) === '[2,3,6]', 'held = pets at 21,000+ that are safe for 3 days (#2, #3, #6): ' + (s1 && s1.held));
ok(s1 && s1.keep.indexOf(1) >= 0 && s1.keep.indexOf(4) >= 0 && s1.keep.indexOf(5) >= 0, 'kept: the lead, the pet under 21,000 (#4) and the pet that starves within 3 days (#5)');
ok(s1 && s1.save > 0 && /first Mythic/.test(s1.text) && /#1\b/.test(s1.text), 'note names the lead and the XCPETS saved (' + (s1 && s1.save) + ')');
ok(H.split(world([lead, big, small]), ME, [1, 2, 4], NB).held.join() === '2', 'three pets: only #2 waits');
const w2 = world([lead, big]); w2.mythicOwners[ME] = 970000;
ok(H.split(w2, ME, [1, 2], NB) === null, 'a wallet that already has its Mythic shortcut: nothing held');
ok(H.split(world([pet(1, 15000, fresh), pet(2, 9000, fresh)]), ME, [1, 2], NB) === null, 'nobody past 21,000 yet: every meal still counts, nothing held');
ok(H.split(world([lead]), ME, [1], NB) === null, 'one pet: nothing held');
ok(H.split(world([lead, big]), ME, [1, 2], (V.ACTIVATE_MYTHIC_DISCOUNT_BLOCK || 971806) - 1) === null, 'before the shortcut gate: nothing held');
ctx.localStorage.setItem(H.OFF_KEY, '1'); ok(H.split(world([lead, big]), ME, [1, 2], NB) === null, 'switched off (' + H.OFF_KEY + '): nothing held'); ctx.localStorage.removeItem(H.OFF_KEY);

/* 2. history */
if (process.argv.indexOf('--no-history') < 0) {
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const CUT = 977990, WAL = 'bc1q7cpyvpfuj9lcqay5dwhn92ua2zegsd7afupvza'; /* fixture-ok: a fixed past block, the world there never changes */
  const rows = boot.rows.filter(r => r.block_index <= CUT), hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
  const t0 = Date.now(), w = V.replay(rows, hashes, [], { tip: CUT, live: ctx.LiveEngine && ctx.LiveEngine.RealCore, dex: boot.dex });
  console.log('  replayed to ' + CUT + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s');
  const nb = CUT + 1, mine = w.pets.filter(p => p.owner === WAL && V.ownEats(p, WAL, nb)).map(p => p.id);
  const bigN = mine.filter(id => w.byId[id].care >= 21000).length;
  ok(!(w.mythicOwners && w.mythicOwners[WAL] != null), 'at ' + CUT + ' the wallet has no Mythic yet');
  const s = H.split(w, WAL, mine, nb);
  ok(!!s && s.held.length > 0 && s.held.length >= bigN - 1 - 20, 'the hold leaves out its big pets (' + (s ? s.held.length : 0) + ' held of ' + bigN + ' at 21,000+, ' + mine.length + ' eaters)');
  ok(!!s && s.keep.indexOf(s.lead) >= 0 && s.held.indexOf(s.lead) < 0, 'the lead still eats (#' + (s && s.lead) + ')');
  ok(!!s && s.save > 0, 'one day of held meals = ' + (s && s.save) + ' XCPETS');
}
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
