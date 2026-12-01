#!/usr/bin/env node
/* Doom Week display pass. Rules file stays the published MD5. The new art is not in the roll pools. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } }
const md5 = crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'))).digest('hex');
ok(md5 === require('./lib/rules-pin').pin('js/v2-rules.js'), 'js/v2-rules.js MD5 is pinned (' + md5 + ')');
const listeners = {};
const doc = {
  readyState: 'loading', currentScript: { src: 'js/doom-week.js?v=test' },
  documentElement: { classList: { add() {}, remove() {} }, style: {} },
  head: { appendChild() {} }, body: { getAttribute: () => '', appendChild() {}, insertBefore() {} },
  addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ className: '', style: {}, setAttribute() {}, appendChild() {} })
};
const win = { console, document: doc, location: { search: '', href: 'https://xcpets.fun/index.html', hostname: 'xcpets.fun', pathname: '/index.html' },
  navigator: { userAgent: 'node' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, addEventListener() {},
  URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')), Uint8ClampedArray };
win.window = win; win.self = win;
const ctx = vm.createContext(win);
function run(f) { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); }
['js/bonus-gear.js', 'js/v2-fit.js', 'js/pet-core.js', 'js/v2-gear.js', 'js/v2-rules.js', 'js/doom-gear.js', 'js/doom-week.js'].forEach(run);
const V = ctx.V2Rules, G = ctx.V2Gear, F = ctx.V2Fit, D = ctx.DoomGear, W = ctx.XCDoomWeek;
ok(G.ITEMS.every(it => !/^doom-/.test(it.id)), 'doom pieces are not in V2Gear.ITEMS');
ok(!V.GEAR_BY_ID['doom-flag'], 'rules catalog does not know the doom flag');
const pool = V.pool('hand', 'pepe', 3, null).map(x => x.it.id);
ok(pool.indexOf('doom-flag') < 0 && pool.indexOf('doom-hodl-sign') < 0, 'hand pool has no doom gear');
ok(!D.DEFS['doom-hodl-sign'] && D.DEFS['doom-flag'].label === 'Doom flag' && D.DEFS['doom-flag'].map.join('').indexOf('w') >= 0, 'one doom flag, the cloth carries the word');
ok(!/HODL/.test(fs.readFileSync(path.join(ROOT, 'js/doom-gear.js'), 'utf8')), 'doom gear file has no HODL wording');
ok(F.doomAnchor('peepo', 'head').aboveEyes === 2 && F.doomAnchor('wojak', 'head').lift === 2 && F.doomAnchor('wojak', 'head').scale === 0.85, 'peepo and wojak head anchors');
ok(F.doomAnchor('pepe', 'hand').inset === 1 && F.isCape('doom-candle-cape'), 'held inset and red candle cape');
ok(D && D.IDS.length === 4 && D.frames(ctx.PetCore.characterPet('pepe', { tier: 'legendary' }), 3).length === 4, 'pepe doom frames render');
ok(D.frames(ctx.PetCore.characterPet('pepe', { tier: 'legendary' }), 0) === null, 'eggs are not dressed');
const rows = [
  { tx_hash: 'a', block_index: 975640, source: 'bc1qdoom', status: 'valid', amount: 69 },
  { tx_hash: 'b', block_index: 975629, source: 'bc1qearly', status: 'valid', amount: 69 },
  { tx_hash: 'c', block_index: 976000, source: 'bc1qdoom', status: 'invalid', amount: 69 }
];
const rows2 = rows.map(r => Object.assign({}, r, { block_index: r.block_index - 975630 + 977136 }));
ok(W.survivedAddr('bc1qdoom', rows2, 977136 + 470) && !W.survivedAddr('bc1qearly', rows2, 977136 + 470) && !W.survivedAddr('bc1qnobody', rows2, 977136 + 470), 'badge is any real burn inside the window');
ok(!W.survivedAddr('bc1qdoom', rows, 976100), 'a burn in the first doom week does not count for week 2');
ok(W.COUNT_PETS == null && !/petCount|BTC down, pets up/.test(fs.readFileSync(path.join(ROOT, 'js/doom-week.js'), 'utf8')), 'the counter has no pet-count reading');
ok(W.parseCoinbase({ data: { amount: '68593.695' } }) === 68593.695 && W.parseKraken({ result: { XXBTZUSD: { c: ['68624.4', '1'] } } }) === 68624.4, 'Coinbase spot, then Kraken last');
ok(W.parseSupply({ result: { supply: '6851580174498903' } }) === 6851580174498903 / 1e8, 'supply is raw units divided by 1e8');
ok(W.parseCoinbase({}) === null && W.parseKraken({}) === null && W.parseSupply({ error: 'no' }) === null, 'a bad quote or supply parses to null');
var line = W.counterText(68593.695, 68515801.74498902);
ok(line === '1 BTC: $68,594 · XCPETS left: 68.516 million' && !/price/i.test(line), 'counter line is the dollars-and-supply reading');
ok(W.downFlags(null, 68000, 68e6).btc === false && W.downFlags(null, 68000, 68e6).supply === false, 'first reading has no arrow');
ok(W.downFlags({ usd: 68764.4, tokens: 68515801.74 }, 68600.2, 68515801.74).btc === true, 'a lower dollar reading gets an arrow');
ok(W.downFlags({ usd: 68764.4, tokens: 68515801.74 }, 68764.6, 68510000).supply === true && W.downFlags({ usd: 68764.4, tokens: 68515801.74 }, 68764.6, 68510000).btc === false, 'only the number that fell gets an arrow');
ok(W.downFlags({ usd: 68000, tokens: 68e6 }, 68000.4, 68e6 + 100).btc === false && W.downFlags({ usd: 68000, tokens: 68e6 }, 68100, 69e6).supply === false, 'a tie or a rise is not a drop');
ok(W.downFlags({ usd: 68764.4, tokens: 68515801.74 }, 68764.4, 68515701.74).supply === false, 'a supply dip too small to change the shown millions is not a drop');
var html = W.counterHtml(68000, 68e6, { btc: true, supply: false });
ok(html.indexOf('dw-down') === html.lastIndexOf('dw-down') && html.indexOf('$68,000') < html.indexOf('dw-down') && html.indexOf('dw-down') < html.indexOf('XCPETS left') && !/price/i.test(html), 'the arrow sits beside the number that went down');
ok(!/price/i.test(fs.readFileSync(path.join(ROOT, 'js/doom-week.js'), 'utf8').split('function paintCount')[1].split('function burners')[0]), 'the counter markup does not say price');
ok(W.inWindow(977136) && W.inWindow(979057) && !W.inWindow(979058) && !W.inWindow(990000) && !W.inWindow(977135) && !W.inWindow(null), 'turns on at 977,136 and ends when Kekmas starts (979,058, owner Nov 30 2026)');
ok(W.ENABLED === true && W.START === 977136 && W.END === 979058 && W.SABO_ID === 1765, 'doom 2 start, Kekmas end, and Sabo id');
{ const src = fs.readFileSync(path.join(ROOT, 'js/doom-week.js'), 'utf8');
  ['play.html', 'fight.html', 'rare-room.html', 'breed.html', 'shop.html', 'raid.html', 'cemetery.html', 'pantheon.html', 'tokens.html', 'live.html', 'ranking.html', 'pet.html'].forEach(f => ok(src.indexOf("'" + f + "': [") >= 0, 'doom sign for ' + f));
  const pg = fs.readFileSync(path.join(ROOT, 'js/v2-pages.js'), 'utf8');
  ok(/DoomGear\.frames\(pet, HERO_STAGE/.test(pg) && /shuffled\(\)/.test(pg), 'front-page grid rolls a fresh mix of pets in Doom gear');
  ok(/buildDoom\(\)/.test(pg), 'cast parade marches in Doom gear'); }
ok(!/xcpets_token/.test(fs.readFileSync(path.join(ROOT, 'js/doom-week.js'), 'utf8')), 'the XCPETS token art is never swapped');
ok(!/V2Mock\.world\(/.test(fs.readFileSync(path.join(ROOT, 'js/doom-week.js'), 'utf8')), 'doom week never builds the full world');
{ const pp = ctx.PetCore.characterPet('pepe', { tier: 'legendary' }); ok(D.frames(pp, 4) === D.frames(Object.assign({}, pp), 4), 'dressed showcase frames are cached'); }
ok(W.PLACES && W.PLACES.join(',') === 'circus,rare,motel,spam,raid,cemetery,pantheon,tokens,live', 'every place is on the doom list');
['img/doom/sp-pepe.png', 'img/doom/sp-kek.png', 'img/doom/sp-wizard.png', 'img/doom/xcpets-cast.gif', 'img/doom/logo.png', 'img/doom/token.png', 'img/doom/badge.png', 'img/doom/doom-flag.png'].forEach(f => ok(fs.existsSync(path.join(ROOT, f)), 'asset ' + f));
ok(!fs.readFileSync(path.join(ROOT, 'practice.html'), 'utf8').includes('doom-week.js'), 'practice pages are not wired');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
