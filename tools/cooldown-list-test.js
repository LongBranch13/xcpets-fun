/* My cooldowns at Gooby's (js/v2-quest-clarity.js paint), Dec 10 2026, Evan via Jake: no discards, no never-bred pets by default,
 * a "Dip eligible now" filter, breed cooldown sorts both ways (most / least time left, resting pets before Ready ones), and a species
 * word + picture per row. Also: the pool sheet's dip list (js/v2-motel-match.js dipRows) and Gooby's picks leave out every kind of discard.
 * Runs the real page code with a tiny DOM and stubbed rules (display only, no world replay). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const ME = 'bc1qme', COOL = 1008, TIP = 5000;
let fails = 0; const t = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + (e && e.message)); } };

function pet(id, o) { return Object.assign({ id, owner: ME, stage: 3, tier: 0, species: 'kek', name: 'P' + id, lastBreed: null, bred: 0 }, o || {}); }
/* 1 never bred (ready), 2 resting 100 left, 3 resting 900 left, 4 resting 500 left + discarded on chain, 5 ready but bred before,
 * 6 resting 300 left, discard burn still confirming, 7 resting 700 left, in this browser's Discard pile, 8 resting 50 left, already dipped,
 * 9 Mythic never bred, 10 someone else's */
const pets = [pet(1), pet(2, { lastBreed: TIP + 1 - (COOL - 100), bred: 1, species: 'homer' }), pet(3, { lastBreed: TIP + 1 - (COOL - 900), bred: 2, tier: 2 }),
  pet(4, { lastBreed: TIP + 1 - (COOL - 500), bred: 1, hd: ME }), pet(5, { lastBreed: TIP + 1 - 2000, bred: 1, species: 'wizard' }),
  pet(6, { lastBreed: TIP + 1 - (COOL - 300), bred: 1 }), pet(7, { lastBreed: TIP + 1 - (COOL - 700), bred: 1 }),
  pet(8, { lastBreed: TIP + 1 - (COOL - 50), bred: 1, dipped: true }), pet(9, { stage: 5, mythic: true }), pet(10, { owner: 'bc1qother', lastBreed: TIP - 10, bred: 1 })];
const w = { tip: TIP, pets, byId: {} }; pets.forEach(p => { w.byId[p.id] = p; });

const R = {
  BREED_COOLDOWN: COOL, DIP_COST: 3.5,
  span: (b, a) => b - a,
  breedsLeft: (p) => ({ on: true, used: p.bred || 0, left: 6 - (p.bred || 0), cap: 6 }),
  breedable: (p, b) => p.stage < 3 ? 'needs Adult' : p.lastBreed != null && b - p.lastBreed < COOL ? 'breeding cooldown (' + (COOL - (b - p.lastBreed)) + ' blocks left)' : null,
  isMythic: p => !!p.mythic, questOn: () => true, QUESTS: {}, questInfo: () => ({}),
  petSpeciesLabel: p => ({ kek: 'Kek', homer: 'Homer Pepe', wizard: 'Wizard' })[p.species] || p.species,
  dipOn: () => true,
  dipInfo: (w, p, b) => { if (p.lastBreed == null) return { on: true, why: 'no cooldown', left: 0 }; const left = COOL - (b - p.lastBreed); if (left <= 0) return { on: true, why: 'no cooldown', left: 0 };
    return { on: true, tag: 'pet:dip:' + p.id, cost: 3.5, left, after: Math.ceil(left / 2), cut: Math.floor(left / 2), dipped: !!p.dipped, why: null }; }
};
function el(id) { return { id, innerHTML: '', children: [], onchange: null, onclick: null, value: '', parentNode: null, insertBefore() {}, appendChild(c) { reg[c.id] = c; }, scrollIntoView() {}, blur() {}, querySelectorAll() { return []; }, getAttribute() { return null; } }; }
const reg = {}; reg.breedPanel = el('breedPanel');
const store = { ['xcpets-hidden-mainnet-' + ME]: JSON.stringify([7]) };
const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Promise, setTimeout: () => 0, setInterval: () => 0, performance: { now: () => 0 }, location: { hash: '', search: '' },
  localStorage: { getItem: k => store[k] == null ? null : store[k], setItem: (k, v) => { store[k] = String(v); } },
  document: { body: {}, head: { appendChild() {} }, activeElement: null, getElementById: id => reg[id] || null, createElement: () => el('') } };
ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
ctx.V2Rules = R;
let tipNow = TIP;
ctx.V2Mock = { ME, world: () => w, state: () => ({ tip: tipNow }) };
ctx.V2UI = { ME, pendingFeedIds: () => ({ hd: { 6: 1 } }), mine: (w) => w.pets.filter(p => p.owner === ME && !p.released && p.hd !== ME && !(JSON.parse(store['xcpets-hidden-mainnet-' + ME]) || []).includes(p.id)), S: () => ({ tip: tipNow }) };
for (const f of ['js/v2-own.js', 'js/xc-find.js', 'js/v2-quest-clarity.js', 'js/v2-motel-match.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
reg.myCooldowns = el('myCooldowns'); /* the box itself (paint makes it on a real page) */
const Q = ctx.V2QuestClarity, M = ctx.V2Matchmaker;
function rows(show, sort) { store['xcpets-cooldowns-show'] = show; store['xcpets-cooldowns-sort'] = sort;
  /* pick the filter / order through the page's own boxes, like a player */
  Q.paint(true); const sel = (id, v) => { const s = reg[id] = reg[id] || el(id); s.value = v; return s; };
  for (const [id, v] of [['qcShow', show], ['qcSort', sort]]) { const s = sel(id, v); if (s.onchange) s.onchange(); }
  const html = reg.myCooldowns.innerHTML; return { html, ids: [...html.matchAll(/href="pet\.html\?id=(\d+)"/g)].map(m => +m[1]) }; }
/* the page binds onchange on the real <select>; our stub boxes get bound when paint runs bind(), which looks them up by id */
for (const id of ['qcShow', 'qcSort', 'qcCd', 'qcAll']) reg[id] = el(id);

t('default view: pets that have bred, never a discard (chain, confirming, browser pile), never another wallet', () => {
  const r = rows('bred', 'id'); assert.deepStrictEqual(r.ids, [2, 3, 5, 8]); });
t('every pet: never-bred pets come back, discards still never listed', () => {
  const r = rows('all', 'id'); assert.deepStrictEqual(r.ids, [1, 2, 3, 5, 8, 9]); assert(/Discarded pets are never listed/.test(r.html)); });
t('breed cooldown, most time left first: resting pets by time left, Ready after', () => {
  assert.deepStrictEqual(rows('bred', 'cdHigh').ids, [3, 2, 8, 5]); });
t('breed cooldown, least time left first: resting pets by time left, Ready after (never Ready on top)', () => {
  assert.deepStrictEqual(rows('bred', 'cdLow').ids, [8, 2, 3, 5]); });
t('resting only', () => { assert.deepStrictEqual(rows('rest', 'cdLow').ids, [8, 2, 3]); });
t('dip eligible only: resting, not dipped, not discarded; same pets as the pool sheet DIP ALL', () => {
  const r = rows('dip', 'cdHigh'); assert.deepStrictEqual(r.ids, [3, 2]);
  const go = Array.from(M.dipRows(w).filter(x => x.st === 'go').map(x => x.p.id)).sort((a, b) => a - b); assert.deepStrictEqual(go, [2, 3]);
  assert(/2 pets can dip, 3.5 XCPETS each/.test(r.html), 'cost line'); assert((r.html.match(/class="qc-dip"/g) || []).length === 2, 'a DIP button per row'); });
t('pool sheet never lists a discard (discard burn confirming = #6 left out too)', () => {
  const ids = M.dipRows(w).map(x => x.p.id); assert(!ids.includes(4) && !ids.includes(6) && !ids.includes(7), String(ids)); });
t('Mythics view', () => { assert.deepStrictEqual(rows('quest', 'id').ids, [9]); });
t('each row names the species and rarity and has a picture', () => {
  const r = rows('bred', 'id'); assert(/Homer Pepe · Common/.test(r.html)); assert(/Kek · Rare/.test(r.html)); assert.strictEqual((r.html.match(/<canvas /g) || []).length, 4); });
t('species sort', () => { assert.deepStrictEqual(rows('bred', 'species').ids, [2, 8, 3, 5]); });
t('header tap flips most / least', () => { rows('bred', 'cdHigh'); reg.qcCd.onclick(); assert.strictEqual(store['xcpets-cooldowns-sort'], 'cdLow'); reg.qcCd.onclick(); assert.strictEqual(store['xcpets-cooldowns-sort'], 'cdHigh'); });
t('empty filter says why (a new block: every cooldown over)', () => { tipNow = TIP + 2000; w.tip = tipNow; const r = rows('dip', 'id'); tipNow = TIP; w.tip = TIP;
  assert(/No pet can take a dip right now/.test(r.html), r.html.slice(0, 300)); });
console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0);
