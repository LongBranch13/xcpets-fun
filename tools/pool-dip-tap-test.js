#!/usr/bin/env node
/* Tap the Motel pool to dip (Nov 28 2026, Jake: "Can you click the swimming pool"). Dev tooling only, no replay.
 *  1. V2Matchmaker.dipRows lists only MY pets on a breed cooldown, can-dip first (biggest cut first), then waiting / dipped / refused.
 *  2. V2QuestClarity.dipGo (the one dip path: pool sheet, Dip all, My cooldowns) sends one pet:dip:ID per pet that can dip, at DIP_COST, through
 *     V2UI.confirmPlans; a pet with a dip waiting to confirm, an already dipped pet and someone else's pet are left out; nothing to dip = no sheet.
 *  3. After signing, the pet splashes into the pool (V2Motel.splash gets the first dipped pet).
 *   node tools/pool-dip-tap-test.js */
'use strict';
const L = require('./lib/load-rules');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const c = L.load(['js/v2-quest-clarity.js', 'js/v2-motel-match.js']), V = c.V2Rules;
const ME = 'bc1qme', OTHER = 'bc1qother', b = V.dipGate() + 5000, tip = b - 1;
const pet = (id, o) => Object.assign({ id, owner: ME, species: 'pepe', tier: 1, stage: 3, care: 500, lastFed: tip, born: tip - 5000, stats: { vigor: 5, spark: 5, grit: 5, zoom: 5, luck: 5 }, name: 'P' + id, feedDays: {}, hatchBlock: tip - 5000 }, o);
const cool = V.BREED_COOLDOWN;
const pets = [
  pet(1, { lastBreed: b - 10 }),                                   /* big cut */
  pet(2, { lastBreed: b - Math.floor(cool * 0.8) }),               /* small cut */
  pet(3, { lastBreed: b - 50, dipFor: b - 50, dipCut: 40 }),       /* already dipped this cooldown */
  pet(4, { lastBreed: b - 20 }),                                   /* dip waiting to confirm */
  pet(5),                                                          /* never bred: not resting */
  pet(6, { lastBreed: b - 10, owner: OTHER }),                     /* someone else's */
  pet(7, { lastBreed: b - 30, dead: true })];                      /* dead */
const w = { tip, pets, byId: {} }; pets.forEach(p => { w.byId[p.id] = p; });
let sent = null, after = null, splashed = null, toasts = [], pending = ['pet:dip:4', 'pet:feed:1'];
c.V2UI = { ME, S: () => ({ tip }), mine: ww => ww.pets.filter(p => p.owner === ME && !p.released), myPendingTags: () => pending.slice(),
  confirmPlans: (title, plans, cb) => { sent = { title, plans }; after = cb; }, toast: m => toasts.push(m) };
c.V2Mock = { world: () => w, state: () => ({ tip }), ME };
c.V2Motel = { splash: p => { splashed = p; } };

const rows = c.V2Matchmaker.dipRows(w), byId = {}; rows.forEach(r => { byId[r.p.id] = r.st; });
ok(rows.map(r => r.p.id).join(',') === '1,2,4,3', 'resting pets of mine only, can-dip first by biggest cut, then waiting, then dipped (got ' + rows.map(r => r.p.id + ':' + r.st).join(' ') + ')');
ok(byId[1] === 'go' && byId[2] === 'go' && byId[4] === 'wait' && byId[3] === 'dipped', 'each row has the right state');
ok(rows.every(r => r.I.after === r.I.left - Math.floor(r.I.left / 2)), 'after = cooldown left minus half (dipInfo)');

c.V2QuestClarity.dipGo([1, 2, 3, 4, 6]);
ok(sent && sent.plans.map(p => p.tag).join(',') === 'pet:dip:1,pet:dip:2', 'Dip all sends only the pets that can dip (got ' + (sent && sent.plans.map(p => p.tag)) + ')');
ok(sent && sent.plans.every(p => p.amount === V.DIP_COST && p.petIds.length === 1), 'each burn is DIP_COST for one pet (confirmPlans prices it at the next block)');
ok(sent && /× 2/.test(sent.title), 'title counts the pets');
after && after(); ok(splashed === w.byId[1], 'after signing the first pet splashes into the pool');

sent = null; c.V2QuestClarity.dipGo(4); ok(!sent && /waiting to confirm/.test(toasts[toasts.length - 1] || ''), 'a pet with a dip waiting to confirm is refused before the sheet');
sent = null; c.V2QuestClarity.dipGo(3); ok(!sent && /already dipped/.test(toasts[toasts.length - 1] || ''), 'an already dipped pet is refused before the sheet');
sent = null; c.V2QuestClarity.dipGo(6); ok(!sent, 'someone else’s pet is refused');
ok(V.sendBlock(w, { tag: 'pet:dip:4', amount: V.DIP_COST }, tip, { me: ME, pending }) != null, 'sendBlock also refuses a second dip while one waits (last guard)');

const none = { tip, pets: [pet(9)], byId: {} }; none.byId[9] = none.pets[0];
ok(c.V2Matchmaker.dipRows(none).length === 0, 'no resting pets: no dip rows (the pool opens the Matchmaker as before)');
console.log(`pool-dip-tap: ${fails ? fails + ' failed' : 'ok'}`); process.exit(fails ? 1 : 0);
