#!/usr/bin/env node
/* The pages' late script loader may only leave out a place's scripts on the split game pages (Nov 28 2026).
 * Every page loads its game scripts through one inline loader (V2Mock.boot -> __go: L = [...]). On the split game pages
 * (body data-split="play|fight|breed|rare|raid") it leaves out the scripts of the OTHER places (play.html needs no arena scene).
 * A page with no data-split used to count as "play", so the front page lost js/v2-arena-scene.js, v2-shop.js and v2-motel.js:
 * the X Circus Kekimus card was blank, the Rare Room card had no Pepe Wheel and the Motel card no neon sign or Gooby (found by the
 * site tour robot). pet.html lost v2-arena-extras.js. This runs each page's real loader with a stub document and checks:
 *   - a page with no data-split loads every script on its list;
 *   - a split page leaves out only scripts of other places, never the ones its own page scripts need to draw the place it is.
 *   node tools/page-loader-skip-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat(['templates/game.html']);
let seen = 0;
for (const p of pages) {
  const html = fs.readFileSync(path.join(ROOT, p), 'utf8');
  const m = html.match(/<script>(if\(window\.V2Mock\)V2Mock\.boot\(function\(\)\{function __go\(\)\{var L=\[[\s\S]*?)<\/script>/);
  if (!m) continue;
  seen++;
  const split = (html.match(/<body[^>]*\bdata-split="([^"]*)"/) || [])[1] || null;
  const added = [];
  const body = { getAttribute: k => (k === 'data-split' ? split : null), appendChild: t => added.push(t.src) };
  const doc = { readyState: 'complete', body, createElement: () => ({}), addEventListener: () => {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: body, documentElement: body };
  const ctx = { window: {}, document: doc }; ctx.window.V2Mock = { boot: f => f() }; ctx.V2Mock = ctx.window.V2Mock;
  try { vm.runInNewContext(m[1], ctx, { timeout: 2000 }); } catch (e) { ok(false, p + ': the loader did not run (' + e.message + ')'); continue; }
  const list = JSON.parse(m[1].match(/var L=(\[[\s\S]*?\]);/)[1]);
  /* the inscription tools load only in inscription test mode (?inscribe=test): left out on purpose */
  const left = list.filter(x => !added.includes(x) && !/js\/(btc-signer|v2-inscribe(-(tx|reg|env|ui))?)\.js/.test(x));
  if (!split || split === '@MODE@') ok(split === '@MODE@' || !left.length, p + ' (no data-split): loads all ' + list.length + ' scripts' + (left.length ? ', but left out ' + left.join(', ') : ''));
  else ok(left.every(x => /\/v2-(arena|motel|shop\.js|wheel|lair)/.test(x)), p + ' (' + split + '): leaves out only other places\' scripts (' + left.length + ')');
}
ok(seen >= 10, 'found the loader on ' + seen + ' pages');
/* the front page draws the place cards with these */
const front = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
['js/v2-arena-scene.js', 'js/v2-shop.js', 'js/v2-motel.js', 'js/v2-front-cards.js'].forEach(f => ok(front.includes(f + '?v='), 'index.html loads ' + f));
console.log('page-loader-skip: ' + (n - fails) + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
