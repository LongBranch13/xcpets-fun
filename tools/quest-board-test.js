#!/usr/bin/env node
/* quest-board (Dec 3 2026): the Quest Board (js/v2-quest-board.js, quests.html) groups the wallet's own Mythics into ready / away / napping,
 * ranks the ready ones by their odds for the picked quest, and sends the picked ones (at most BATCH per round) through V2UI.confirmPlans
 * with the rules' own questPlan. Stub rules and DOM: this checks the board's flow, the rules are checked by their own tests. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (x ? ' — ' + x : '')); } };
const ME = 'bc1qme', els = {}, sent = [];
function el(id) { return els[id] || (els[id] = { id, innerHTML: '', dataset: {}, hidden: false, offsetParent: {}, querySelectorAll: () => [], onclick: null }); }
el('questBoard'); el('questPanel');
const pets = [];
for (let i = 1; i <= 40; i++) pets.push({ id: i, owner: ME, mythic: true, name: 'P' + i, stat: i });
pets.push({ id: 41, owner: ME, mythic: true, away: { code: 'kek', name: "Lord Kek's Swamp", start: 90, end: 200 } }, { id: 42, owner: ME, mythic: true, nap: 150 }, { id: 43, owner: ME, mythic: false }, { id: 44, owner: 'other', mythic: true }, { id: 45, owner: ME, mythic: true, dead: true });
const w = { tip: 100, pets, byId: {} }; pets.forEach(p => { w.byId[p.id] = p; });
const QUESTS = { spam: { name: 'Spam City Run', len: 144, base: 690, reward: 'everyday gear', slot: 'feet' }, kek: { name: "Lord Kek's Swamp", len: 432, base: 2070, reward: 'rare gear', slot: 'face' } };
const V = { QUESTS, QUEST_CODES: ['spam', 'kek'], questOn: () => true, isMythic: p => !!p.mythic, isZ: () => false,
  questInfo: (w, p) => ({ away: p.away || null, napUntil: p.nap || null, freeQuest: p.id === 3 }),
  questWhy: () => null, questOdds: (w, p) => ({ haul: 1000 + p.stat * 10, loot: 5000, empty: 4000 - p.stat * 10, shift: p.stat * 10 }),
  questPlan: (id, c, w, b) => ({ tag: 'pet:quest:' + id + ':' + c, amount: id === 3 ? 1e-8 : QUESTS[c].base / 8 }) };
const sx = { console, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, localStorage: { getItem: () => null, setItem() {} },
  document: { readyState: 'complete', getElementById: id => els[id] || null, createElement: () => ({}), head: { appendChild() {} }, addEventListener() {} },
  V2Rules: V, V2Mock: { ME, world: () => w, state: () => ({ tip: 100 }) }, V2Own: { ownerPets: (w, a) => w.pets.filter(p => p.owner === a) },
  V2UI: { myPendingTags: () => ['pet:quest:5:spam'], confirmPlans: (t, plans, after) => { sent.push({ t, plans }); if (after) after(); } } };
sx.window = sx; vm.createContext(sx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js/v2-quest-board.js'), 'utf8'), sx);
const QB = sx.V2QuestBoard, host = els.questBoard;
QB.draw(true);
chk('summary: 39 ready (40 Mythics minus one with a quest burn on its way), 2 away (one on a quest + the waiting burn), 1 napping', /<b>39<\/b> ready/.test(host.innerHTML) && /<b>2<\/b> away/.test(host.innerHTML) && /<b>1<\/b> napping/.test(host.innerHTML), host.innerHTML.slice(0, 300));
chk('only this wallet\'s living Mythics (no #43 non-Mythic, #44 other wallet, #45 dead)', !/#43|#44|#45/.test(host.innerHTML));
chk('destinations listed with time and price', /Spam City Run/.test(host.innerHTML) && /~24 h/.test(host.innerHTML) && /86\.25 XCPETS/.test(host.innerHTML));
// pick a destination: buttons are bound by querySelectorAll on the host; drive the module's state the same way the click does
const clicks = {}; host.querySelectorAll = sel => { const m = { '[data-qbd]': ['spam', 'kek'].map(c => ({ getAttribute: () => c, set onclick(f) { clicks['d:' + c] = f; } })), '[data-qbp]': ['best', 'max', 'none'].map(c => ({ getAttribute: () => c, set onclick(f) { clicks['p:' + c] = f; } })) }; return m[sel] || []; };
els.qbSend = { set onclick(f) { clicks.send = f; } };
QB.draw(true); clicks['d:kek']();
chk('a destination ranks the ready Mythics by their odds (best first)', (i => i('<b>#40</b>') > 0 && i('<b>#40</b>') < i('<b>#39</b>') && i('<b>#39</b>') < i('<b>#1</b>'))(x => host.innerHTML.indexOf(x)), '');
clicks['p:max']();
chk('Pick 20 ticks the 20 best', /<b>20<\/b> Mythics/.test(host.innerHTML));
clicks.send();
chk('Send: one confirm sheet with 20 quest burns, best odds first, the rules\' own plans', sent.length === 1 && sent[0].plans.length === 20 && sent[0].plans[0].tag === 'pet:quest:40:kek' && sent[0].plans.every(p => /^pet:quest:\d+:kek$/.test(p.tag)) && /20 Mythics to Lord Kek/.test(sent[0].t), JSON.stringify(sent[0] && sent[0].plans.slice(0, 2)));
chk('after sending, the picks clear', !/<b>\d+<\/b> Mythics? ·/.test(host.innerHTML));
chk('the pet with a quest burn on its way is never offered', !/data-qbx="5"/.test(host.innerHTML));
// party quests (rules gate on): one pet:qp burn per 50 Mythics, a burn on its way counts its pets as away
let asked = null; V.qpOn = () => true; V.QP_MAX = 50; V.parseTag = t => /^pet:qp:/.test(t) ? { action: 'qparty' } : null; V.qpIds = () => [7, 8];
V.questPartyPlans = (w, a, c, ids) => { asked = { a, c, ids }; const out = []; for (let i = 0; i < ids.length; i += 50) out.push({ tag: 'pet:qp:K' + i, amount: 1, petIds: ids.slice(i, i + 50) }); return out; };
sx.V2UI.myPendingTags = () => ['pet:quest:5:spam', 'pet:qp:SV:K0:2C'];
QB.draw(true); clicks['d:kek'](); clicks['p:max']();
chk('party: a party burn on its way counts its Mythics as away', !/data-qbx="7"/.test(host.innerHTML) && !/data-qbx="8"/.test(host.innerHTML) && /<b>4<\/b> away/.test(host.innerHTML), host.innerHTML.slice(0, 200));
chk('party: Pick takes every ready Mythic (37), more than 20 per round', /<b>37<\/b> Mythics/.test(host.innerHTML) && /One burn takes up to 50 Mythics/.test(host.innerHTML));
sent.length = 0; clicks.send();
chk('party: Send asks the rules for party burns with the picked Mythics (by number) and sends those plans', asked && asked.a === ME && asked.c === 'kek' && asked.ids.length === 37 && asked.ids.every((x, i, A) => !i || A[i - 1] < x) && sent.length === 1 && sent[0].plans.length === 1 && sent[0].plans[0].petIds.length === 37, JSON.stringify(asked && asked.ids.slice(0, 5)));
V.questPartyPlans = () => null; QB.draw(true); clicks['d:kek'](); clicks['p:max'](); sent.length = 0; clicks.send();
chk('party: no party plan (list moved) = one burn per Mythic, at most 20', sent.length === 1 && sent[0].plans.length === 20 && sent[0].plans.every(p => /^pet:quest:\d+:kek$/.test(p.tag)));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
