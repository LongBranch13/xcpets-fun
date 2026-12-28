#!/usr/bin/env node
/* God arrival cutscene (Dec 2 2026, Jake: "Every pantheon seat is a huge deal in the game and on telegram"). The first God (block 978,357)
 * showed only on pantheon.html and the Live page; a player on Play or the pet page saw nothing. js/v2-god-arrival.js plays a site-wide
 * cutscene (grave opens, God rises to the throne, Homer Pepe sings) once per player for each new seat or seat battle.
 *   node tools/god-arrival-test.js
 * Checks the moments read from w.cem.mg, the once-per-player pick, a draw of every frame, and that every game page loads it. */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const fails = []; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails.push(n); };
const G = require('../js/v2-god-arrival.js');
const w = { tip: 978400, byId: { 69000: { id: 69000, name: 'Zotoheboo' }, 70: { id: 70, name: 'Rival' } }, cem: { mg: {
  seats: [{ n: 1, petId: 69000, name: 'Zotoheboo', block: 978357, tx: 'aa' }, { n: 2, petId: 70, block: 978380, tx: 'bb', won: true }],
  battles: [{ n: 1, seat: 2, challenger: 70, holder: 69000, winner: 70, loser: 69000, block: 978380, tx: 'bb' }] } } };
const m = G.moments(w);
ok('a seat rise and a battle are moments; a seat won in a battle is not a second rise', m.length === 2 && m[0].kind === 'seat' && m[1].kind === 'battle');
ok('seat moment names the God, the seat and the block', m[0].n === 1 && m[0].petId === 69000 && m[0].name === 'Zotoheboo' && m[0].block === 978357);
ok('battle moment: winner, loser, won flag', m[1].petId === 70 && m[1].other === 69000 && m[1].won === true);
ok('no Pantheon in the world -> no moments', G.moments({}).length === 0 && G.moments({ cem: {} }).length === 0);
ok('pick: the newest unseen moment', G.pick(m, 978400, []).key === m[1].key);
ok('pick: a seen moment never plays again', G.pick(m, 978400, [m[1].key]).key === m[0].key && G.pick(m, 978400, m.map(x => x.key)) === null);
ok('pick: older than MAX_AGE blocks (3 days) is history, not news', G.pick(m, 978380 + G.MAX_AGE + 1, []) === null);
/* every frame draws on a stub canvas, for a seat and a battle, with and without sprites */
const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const spr = { w: 2, h: 2, px: [[0, 0, '#fff'], [1, 1, '#000']] };
let threw = null;
[[m[0], spr], [m[1], spr], [m[0], null]].forEach(([ev, s]) => { for (let f = 0; f < G.FRAMES; f++) try { G.draw(ctx, f, { ev, god: s, homer: s, other: s }); } catch (e) { threw = threw || (ev.kind + ' frame ' + f + ': ' + e.message); } });
ok('every frame of the seat and battle cutscenes draws' + (threw ? ' (' + threw + ')' : ''), !threw);
/* key colour: magenta-ish background pixels are dropped (Pori's background bled pink when the key came from the top-left pixel) */
const px = (r, g, b) => [r, g, b, 255];
const data = [].concat(px(255, 0, 254), px(250, 20, 240), px(40, 200, 40), px(255, 0, 254));
const img = { width: 2, height: 2, data };
const fi = G.fromImage(img);
ok('fromImage drops the magenta key and near-key pixels, keeps the pet', !!fi && (fi.px.length === 1 && fi.px[0][0] === 0 && fi.px[0][1] === 1 && fi.px[0][2] === 'rgb(40,200,40)'));
/* wired on every game page (practice pages run a fake world; verify-pet is a tool page) */
const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f) && /js\/v2-chain\.js/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')) && !/^practice/.test(f) && f !== 'verify-pet.html');
const missing = pages.filter(f => !/<script src="\/?js\/v2-god-arrival\.js\?v=[0-9a-f]+" defer><\/script>/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
ok('every game page loads js/v2-god-arrival.js (' + pages.length + ' pages)' + (missing.length ? ': missing ' + missing.join(', ') : ''), pages.length >= 15 && !missing.length);
ok('the God look is fetched for pages without js/v2-mythic-god.js', /^js\/v2-mythic-god\.js\?v=/.test(G.GOD_JS) && typeof G.needGod === 'function');
/* the God look loader (cemetery went red Dec 2 2026: the cutscene fetched js/v2-mythic-god.js before js/v2-render.js, so it wrapped
 * nothing, and the boot list then skipped the page's own copy as already there) */
(async () => {
  const added = [];
  const mkDoc = (inline) => ({ querySelector: () => null, getElementsByTagName: () => inline ? [{ src: '', textContent: 'var L=["js/v2-render.js","js/v2-mythic-god.js?v=a1126d80"]' }] : [],
    createElement: () => ({}), head: { appendChild: (t) => { added.push(t.src); setTimeout(() => t.onload && t.onload(), 5); } } });
  const run = (doc, setup) => new Promise(res => { global.document = doc; delete global.V2MythicGod; delete global.V2Render; let done = false;
    G.needGod(() => { done = true; res({ done, added: added.slice() }); }, { stepMs: 5, maxMs: 400 }); setup && setup(); });
  let r = await run(mkDoc(true), () => setTimeout(() => { global.V2Render = {}; }, 20));
  ok('a page that loads js/v2-mythic-god.js itself: never fetched again (waits for its own copy)', r.done && r.added.length === 0);
  added.length = 0;
  r = await run(mkDoc(true), () => setTimeout(() => { global.V2Render = {}; global.V2MythicGod = {}; }, 20));
  ok('...and plays as soon as the page\'s copy is up', r.done && r.added.length === 0);
  added.length = 0; let early = null;
  r = await run(mkDoc(false), () => { setTimeout(() => { early = added.length; }, 15); setTimeout(() => { global.V2Render = {}; }, 30); });
  ok('a page without it: fetched once, and only after js/v2-render.js is up', r.done && r.added.length === 1 && early === 0 && r.added[0] === G.GOD_JS);
  delete global.document; delete global.V2Render; delete global.V2MythicGod;
  if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
  console.log('\nall passed');
})();
/* it steps aside when the player opens a sheet over it (playtest Dec 2 2026: it covered the Grinder's GRIND button), and a moment it
 * stepped aside for is not marked seen, so it plays on the next page */
(() => {
  const store = {}, els = [];
  const el = () => { const e = { className: '', children: [], style: {}, setAttribute() {}, addEventListener() {}, remove() { e.gone = true; }, focus() {},
    querySelector: (q) => q === 'canvas' ? { getContext: () => ctx } : { onclick: null, focus() {}, textContent: '' } }; els.push(e); return e; };
  let aside = null;
  global.localStorage = { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  global.document = { createElement: el, body: { appendChild() {} }, addEventListener() {}, removeEventListener() {} };
  global.matchMedia = () => ({ matches: true }); /* reduced motion: one still frame, no animation loop */
  global.XcpDock = { stepAside: (e, close) => { aside = close; } };
  store[G.SEEN_KEY] = JSON.stringify([m[0].key]);
  const o = G.play(w, m[0]);
  ok('the cutscene registers to step aside for a sheet the player opens', !!o && typeof aside === 'function');
  aside();
  ok('stepping aside closes it and un-marks the moment (plays again next page)', o.el.gone === true && JSON.parse(store[G.SEEN_KEY]).indexOf(m[0].key) < 0);
  ['localStorage', 'document', 'matchMedia', 'XcpDock'].forEach(k => delete global[k]);
})();
