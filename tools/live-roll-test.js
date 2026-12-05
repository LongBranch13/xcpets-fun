#!/usr/bin/env node
/* live-roll (Dec 3 2026, place audit: Live). Display only, js/v2-live.js:
 *  - raid hits / kills, pet tokens (pet:deed) and party quests get rows (they had none);
 *  - under All, the feeds of one block are one row and so are its stage-ups (rollUp), single rows kept for permalinks. */
'use strict';
const LV = require('../js/v2-live.js');
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
const pets = []; for (let i = 1; i <= 40; i++) pets.push({ id: i, name: 'P' + i, tier: 1, stage: 3, owner: 'a' });
const w = { tip: 1000, pets, byId: {}, log: [
  { block: 990, tx: 't1', kind: 'raid', petId: 5, msg: '#5 hit Moloch for 1,250 (burn 8.625 times 1.50 times 2 CRIT)' },
  { block: 991, tx: 't2', kind: 'raid', msg: 'Raid 7: Krampus defeated by 12 wallets · top #5, #6 · killing blow #7' },
  { block: 992, tx: 't3', kind: 'deed', petId: 9, msg: '#9 has a pet token: A123' },
  { block: 993, tx: 't4', kind: 'quest', petId: 10, ids: [10, 11, 12], party: true, msg: '3 Mythics set off on Spam City Run (#10, #11, #12): back at block 1137' },
  { block: 993, tx: 't5', kind: 'quest', petId: 13, msg: '#13 set off on Spam City Run: back at block 1137' },
  { block: 995, tx: 'f1', kind: 'feed', petIds: [1, 2, 3] }, { block: 995, tx: 'f2', kind: 'feed', petIds: [4] }, { block: 995, tx: 'f3', kind: 'feed', petIds: [3, 20] },
  { block: 996, tx: 'f4', kind: 'feed', petIds: [21] }] };
pets.forEach(p => { w.byId[p.id] = p; });
const V = { TIER_LABELS: ['Common', 'Uncommon', 'Rare', 'Legendary'], STAGE_NAMES: ['Egg', 'Baby', 'Juvenile', 'Adult', 'Elder', 'Mythic'], mealFor: () => 1, petThresholds: () => [0, 1e9, 1e9, 1e9, 1e9] };
const ev = LV.events(w, V, {}), txt = e => e.t.map(x => typeof x === 'string' ? x : '#' + x.pet).join('');
const raid = ev.filter(e => e.cat === 'raid');
chk('a raid hit is a Raid row with the pet and the crit', raid.some(e => e.pet === 5 && /hit Moloch for 1,250 \(CRIT!\)/.test(txt(e)) && e.hot), JSON.stringify(raid.map(txt)));
chk('a beaten boss is a hot Raid row', raid.some(e => e.icon === '🏆' && /Krampus defeated by 12 wallets/.test(txt(e)) && e.hot));
chk('a pet token is a row (Proof Parade)', ev.some(e => e.pet === 9 && /pet token/.test(txt(e))));
chk('a party quest is one row naming the party', ev.some(e => e.pet === 10 && /3 Mythics set off together on Spam City Run/.test(txt(e))) && ev.some(e => e.pet === 13 && /set off on Spam City Run/.test(txt(e))));
chk('the Raid filter exists', LV.FILTERS.raid && LV.FILTERS.raid.raid === 1);
const roll = LV.rollUp(ev), f995 = roll.filter(e => e.block === 995 && e.cat === 'feed'), f996 = roll.filter(e => e.block === 996 && e.cat === 'feed');
chk('three feeds in one block = one row: 5 different pets in 3 burns', f995.length === 1 && f995[0]._roll === 3 && /^5 pets were fed in 3 burns this block/.test(txt(f995[0])), JSON.stringify(f995.map(txt)));
chk('a lone feed stays as it is', f996.length === 1 && !f996[0]._roll);
chk('other rows untouched and in order', roll.filter(e => e.cat !== 'feed').length === ev.filter(e => e.cat !== 'feed').length && roll.every((e, i) => !i || roll[i - 1].block >= e.block));
chk('the rolled feed replays the first pets', f995[0].anim && f995[0].anim.ev.kind === 'feed' && f995[0].anim.ev.n === 5);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
