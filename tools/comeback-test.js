#!/usr/bin/env node
/* comeback-test (Dec 4 2026, win-back plan ideas 2, 3 and 10; ranked #1 on the ideas inventory). Runs the real decide() / html() of
 * js/v2-comeback.js and the news list of js/xcp-news.js:
 *   - welcome back only for a wallet that burned before and has been away 7+ days (1,008 blocks), once per absence
 *   - "your wallet can play" only for a never-played wallet that holds XCPETS or can claim the holder gift; never twice
 *   - the gift is the first button when it can be claimed; the screen says every burn pays a Bitcoin fee
 *   - "first pet arrives already hatched" wording only once the rules' hatch-and-feed burn is switched on
 *   - news rows are well formed, newest first, and "since you left" shows only rows after the last burn
 *   - the page is wired: Play loads both scripts, fixed.html reads the same news list, nothing here signs
 *   node tools/comeback-test.js */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const CB = require(path.join(ROOT, 'js/v2-comeback.js')), N = require(path.join(ROOT, 'js/xcp-news.js'));
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ', name); };
const base = { me: 'bc1qplayer', tip: 978760, played: true, last: 978760 - 2000, seen: 0, balance: 500, alive: 12, hungry: 3, passed: 2, best: { id: 42, name: 'Kek' }, egg: 8.625, news: N.since(978760 - 2000, 4) };

t('welcome back after 7+ days away, with alive / hungry / passed and the news since the last burn', () => {
  const v = CB.decide(base); assert.strictEqual(v.k, 'back'); assert.strictEqual(v.days, 14); assert.strictEqual(v.hungry, 3); assert(v.news.length > 0 && v.news.length <= 4);
  v.news.forEach(r => assert(r.block > base.last, r.title)); });
t('no welcome back for a player who burned in the last 7 days', () => { assert.strictEqual(CB.decide(Object.assign({}, base, { last: base.tip - CB.AWAY + 1 })), null); });
t('welcome back shows once per absence, and again after the next long absence', () => {
  assert.strictEqual(CB.decide(Object.assign({}, base, { seen: base.tip - 10 })), null, 'already shown after that last burn');
  assert.strictEqual(CB.decide(Object.assign({}, base, { seen: base.last - 5000 })).k, 'back', 'shown last time, then played, then left again'); });
t('a never-played wallet with XCPETS: "your wallet can play" with what its balance buys', () => {
  const v = CB.decide(Object.assign({}, base, { played: false, last: null, balance: 1000000 }));
  assert.strictEqual(v.k, 'holder'); assert.strictEqual(v.pets, Math.floor(1000000 / (8.625 * 2))); assert.strictEqual(v.claim, false); });
t('a never-played wallet on the holder gift list gets the gift as its first button', () => {
  const gift = { listed: true, claimed: false, on: true, open: true, eggs: 3, meals: 3, daysLeft: 41 }, v = CB.decide(Object.assign({}, base, { played: false, last: null, balance: 0, gift }));
  assert.strictEqual(v.k, 'holder'); assert.strictEqual(v.claim, true); const h = CB.html(v);
  assert(/data-cb="gift"[^>]*>🎁 CLAIM MY STARTER PACK/.test(h)); assert(/1 dander of XCPETS plus the Bitcoin fee/.test(h)); assert(/41 days left/.test(h)); });
t('no screen for a never-played wallet with no XCPETS and no gift (the start-for-real card covers it), and never twice', () => {
  assert.strictEqual(CB.decide(Object.assign({}, base, { played: false, last: null, balance: 0, gift: null })), null);
  assert.strictEqual(CB.decide(Object.assign({}, base, { played: false, last: null, balance: 5000, seen: 978000 })), null); });
t('the holder screen says every burn pays a Bitcoin fee and offers free practice', () => {
  const h = CB.html(CB.decide(Object.assign({}, base, { played: false, last: null, balance: 5000 })));
  assert(/small Bitcoin network fee/.test(h)); assert(/practice\.html/.test(h)); assert(/CRACK MY FIRST EGG/.test(h)); assert(!/already hatched/.test(h)); });
t('"arrives already hatched" only once the hatch-and-feed burn is switched on', () => {
  const h = CB.html(CB.decide(Object.assign({}, base, { played: false, last: null, balance: 5000, fed: true })));
  assert(/arrives already hatched/.test(h)); assert(/17\.25 XCPETS/.test(h)); assert(/GET MY FIRST PET/.test(h)); });
t('welcome back leads with feeding when pets are hungry and no loot card is on the page, else with Daily Loot', () => {
  const v = CB.decide(base); assert(/class="cb-go" data-cb="feed">🍖 FEED MY 3 HUNGRY PETS/.test(CB.html(v, { loot: false })));
  assert(/class="cb-go" data-cb="loot">🎁 CLAIM TODAY'S LOOT/.test(CB.html(v, { loot: true }))); assert(/data-cb="feed">🍖 Feed 3 hungry/.test(CB.html(v, { loot: true })));
  assert(/cemetery\.html/.test(CB.html(v)), 'passed pets point at the Cemetery'); assert(/fixed\.html/.test(CB.html(v)), 'links what we fixed'); });
t('a player whose every pet died and was laid to rest (nothing says when) is welcomed back once, with a fresh start', () => {
  const f = Object.assign({}, base, { last: null, alive: 0, hungry: 0, passed: 0, best: null }), v = CB.decide(f); assert.strictEqual(v.k, 'back'); assert.strictEqual(v.days, 0);
  const h = CB.html(v, { loot: true }); assert(/away a while/.test(h)); assert(/data-cb="hatch">🥚 START A NEW SWAMP/.test(h)); assert(!/cb-tiles/.test(h));
  assert.strictEqual(CB.decide(Object.assign({}, f, { seen: 978000 })), null, 'once'); });
t('news rows are well formed and newest first', () => {
  let prev = Infinity; N.ROWS.forEach(r => { assert(r.block > 970000 && r.block <= prev, r.title); prev = r.block; assert(/^20\d\d-\d\d-\d\d$/.test(r.day)); assert(r.kind === 'new' || r.kind === 'fix'); assert(r.title && r.line && r.icon); });
  assert(N.fixes().length >= 4); assert.strictEqual(N.since(Infinity).length, 0); assert(N.since(0, 3).length === 3); });
t('wired: game pages load both scripts, fixed.html reads the same list, nothing in them signs or burns', () => {
  ['play.html', 'templates/game.html'].forEach(f => { const h = rd(f); assert(/js\/xcp-news\.js\?v=/.test(h) && /js\/v2-comeback\.js\?v=/.test(h), f); });
  const fx = rd('fixed.html'); assert(/js\/xcp-news\.js\?v=/.test(fx) && /XcpNews/.test(fx)); assert(/<title>XCPETS: What's fixed<\/title>/.test(fx));
  const src = rd('js/v2-comeback.js'); assert(!/V2Wallet|confirmPlans|signGate|\.send\(/.test(src), 'the screens only open the page\'s own buttons');
  assert(/discardSet/.test(src), 'discarded pets are never counted'); });
console.log(`comeback: ${n} passed, 0 failed`);
