#!/usr/bin/env node
/* Gooby's guest book (Dec 4 2026, Jake's screenshot: "?" boxes where the parents should be; "yes build it all").
 * 1. tools/sync-server/split.js bookOf publishes every stay (kid, parents, flags, owners), the Wall of Firsts and the pets of the
 *    newest pages, so a fast page no longer lists only the stays it happened to load.
 * 2. js/v2-motel.js book() on a fast world: takes the published stays, asks for every pet it shows but has not loaded (each once)
 *    and draws it instead of "?"; Breed again (my pet first, the rules' breed price, the rules' reason when it can't), Feed to hatch
 *    for my eggs (the normal egg feed), the Wall of Firsts, and 8 stays a page on a phone.
 * Runs the real code with a small stub page (no browser). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };

/* ---------- 1. the server's book ---------- */
const split = require(path.join(ROOT, 'tools/sync-server/split.js'));
const V = { isHybrid: sp => /^hyb_/.test(sp) };
function pet(id, o) { return Object.assign({ id: id, owner: 'w1', species: 'pepe', tier: 1, stage: 3, hatchBlock: 1000 + id, parents: null }, o || {}); }
{
  const pets = [pet(1), pet(2, { owner: 'w2', species: 'doge' }), pet(3, { tier: 0 }), pet(4, { tier: 0, owner: 'w2' }),
    pet(10, { species: 'hyb_pepe_doge', parents: [1, 2], tier: 2 }), pet(11, { species: 'hyb_pepe_doge', parents: [1, 2], tier: 1 }),
    pet(12, { parents: [3, 4], tier: 2, owner: 'w3' }), pet(13, { parents: [3, 4], tier: 0, resurrected: 1, dead: true })];
  const world = { pets: pets, byId: {} }; pets.forEach(p => { world.byId[p.id] = p; });
  const tables = { owner: () => 0, hash: () => 0 };
  const b = split.bookOf(world, V, new Map(), tables, {});
  ok(b.rows.length === 4, 'server: every stay is listed (' + b.rows.length + ')');
  ok(b.rows[0][0] === 13 && b.rows[3][0] === 10, 'server: newest stay first');
  const r = {}; b.rows.forEach(x => { r[x[0]] = x; });
  ok(r[10][1] === 1 && r[10][2] === 2, 'server: a stay names both parents');
  ok(r[10][3] === (1 | 2 | 4), 'server: #10 is a hybrid, the first of its species and rarer than both parents (flags ' + r[10][3] + ')');
  ok(r[11][3] === 1, 'server: #11 is a hybrid only (flags ' + r[11][3] + ')');
  ok(r[12][3] === 4 && r[13][3] === 8, 'server: lucky and God stays are flagged');
  ok(b.owners[r[12][5]] === 'w3' && b.owners[r[12][6]] === 'w1' && b.owners[r[12][7]] === 'w2', 'server: kid and parent owners ride as indexes');
  ok(b.firsts.length === 1 && b.firsts[0] === 10, 'server: Wall of Firsts = first pet of every hybrid species (' + b.firsts + ')');
  const ids = b.pets.map(p => p.id).sort((x, y) => x - y).join(',');
  ok(ids === '1,2,3,4,10,11,12,13', 'server: the newest stays carry their kids and parents (' + ids + ')');
  ok(b.pets.every(p => typeof p.owner === 'string' && p.owner), 'server: each pet carries its owner');
}

/* ---------- 2. the page ---------- */
const ME = 'bc1qme';
function page(world, o) {
  o = o || {};
  const store = Object.assign({}, o.store || {}), asked = [], fed = [], sent = [];
  const stub = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains() { return false; } }, addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {},
    getContext: () => new Proxy({}, { get: () => () => {} }), setAttribute() {}, removeAttribute() {}, focus() {}, getBoundingClientRect: () => ({ top: 0, left: 0, width: 400, height: 400, bottom: 400 }), querySelector: () => stub(), querySelectorAll: () => [] });
  let html = '';
  const book = Object.assign(stub(), { clientWidth: o.width || 400, parentNode: { clientWidth: o.width || 400 }, _gk: null, firstChild: null,
    querySelectorAll(sel) { const m = /^\[data-(\w+)\]$/.exec(sel); if (!m) return []; const re = new RegExp('<(\\w+)[^>]*data-' + m[1] + '="([^"]*)"([^>]*)>', 'g'); const out = []; let x;
      while ((x = re.exec(html))) { const el = stub(); el.dataset[m[1]] = x[2]; el.disabled = / disabled/.test(x[0]); out.push(el); } book._last = book._last || {}; book._last[m[1]] = out; return out; } });
  Object.defineProperty(book, 'innerHTML', { get: () => html, set: v => { html = v; book.firstChild = v ? {} : null; } });
  const doc = { readyState: 'complete', getElementById: id => id === 'motelBook' ? book : null, createElement: () => stub(), head: stub(), documentElement: stub(), addEventListener() {}, querySelector: () => null };
  const win = { document: doc, matchMedia: () => ({ matches: false }), addEventListener() {}, setTimeout, clearTimeout, performance: { now: () => 0 }, scrollY: 0, innerHeight: 800, getComputedStyle: () => ({ position: 'relative' }),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    V2Rules: Object.assign({ isHybrid: V.isHybrid, TIER_LABELS: ['Common', 'Uncommon', 'Rare', 'Legendary'], BREED_WINDOW: 144, petSpeciesLabel: p => p.species,
      buildTag: (k, a) => 'pet:breed:' + a.a + ':' + a.b, costsAt: () => ({ breed: 135, feedMin: 69 }), sendBlock: () => null }, o.rules || {}),
    V2UI: { ME: ME, confirmPlans: (t, plans, after) => { sent.push({ t: t, plans: plans }); }, toast() {}, S: () => ({}) },
    V2Mock: { world: () => world },
    V2FeedEgg: id => fed.push(id),
    V2Split: o.split === false ? undefined : { ensurePet: id => { asked.push(id); const p = (o.extra || {})[id]; if (p) { world.pets.push(p); world.byId[id] = p; } return Promise.resolve(p || null); },
      guestBook: () => Promise.resolve(o.pack || null) } };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-motel.js'), 'utf8'), ctx, { filename: 'v2-motel.js' });
  return { win: win, book: book, html: () => html, asked: asked, fed: fed, sent: sent, draw: () => win.V2Motel.book(win.V2Mock.world()) };
}
const tick = () => new Promise(r => setTimeout(r, 0));
function fastWorld() {
  /* the page loaded my pets only: #1 (mine) and my kid #10; #2 (another wallet's) and the older stay #20 are not loaded */
  const pets = [pet(1, { owner: ME }), pet(10, { owner: ME, species: 'hyb_pepe_doge', parents: [1, 2], tier: 2, stage: 0 })];
  const w = { pets: pets, byId: {}, tip: 1200, _view: true, breedReqs: [] }; pets.forEach(p => { w.byId[p.id] = p; }); return w;
}
(async () => {
  /* a. fast world, no published book yet: the missing parent is asked for, then drawn */
  {
    const w = fastWorld(), P = page(w, { extra: { 2: pet(2, { owner: 'w2', species: 'doge' }) } });
    P.draw();
    ok(/gb-q/.test(P.html()), 'page: before the parent arrives it is a placeholder');
    await tick(); await tick();
    ok(P.asked.join(',') === '2', 'page: asks for exactly the missing parent (' + P.asked + ')');
    ok(!/gb-q/.test(P.html()), 'page: after it arrives no "?" is left');
    P.draw(); await tick();
    ok(P.asked.length === 1, 'page: a pet is asked for once');
    ok(/🔁 Breed again · 135 XCPETS/.test(P.html()) === false && /💌 Ask again · 135 XCPETS/.test(P.html()), 'page: my pet × another wallet\'s pet = Ask again, with the rules\' price');
    ok(/🍼 Feed to hatch · 69 XCPETS/.test(P.html()), 'page: my egg has Feed to hatch with the feed price');
    ok(/Eggs to hatch/.test(P.html()), 'page: an Eggs to hatch tab when I have eggs');
    const btns = (P.book._last && P.book._last.gba) || [];
    btns.forEach(b => b.onclick && b.onclick());
    ok(P.fed.join(',') === '10', 'page: Feed to hatch opens the normal egg feed for #10');
    ok(P.sent.length === 1 && P.sent[0].plans[0].tag === 'pet:breed:1:2' && P.sent[0].plans[0].amount === 135, 'page: Ask again sends my pet first, at the price shown, through the confirm sheet');
  }
  /* b. the published book: every stay is listed, old pages fill in, Wall of Firsts, both parents mine = Breed again */
  {
    const w = fastWorld(); w.byId[10].owner = ME;
    const pack = { v: 1, tip: 1150, owners: [ME, 'w2', 'w9'], firsts: [10], rows: [[10, 1, 2, 7, 1010, 0, 0, 1], [20, 3, 4, 0, 1005, 2, 2, 2]].concat(Array.from({ length: 12 }, (_, i) => [100 + i, 1, 3, 0, 900 - i, 0, 0, 0])), pets: [] };
    const extra = { 2: pet(2, { owner: ME, species: 'doge' }), 3: pet(3, { owner: ME }), 4: pet(4, { owner: 'w9' }), 20: pet(20, { owner: 'w9', parents: [3, 4] }) };
    for (let i = 0; i < 12; i++) extra[100 + i] = pet(100 + i, { owner: ME, parents: [1, 3], hatchBlock: 900 - i });
    const P = page(w, { pack: pack, extra: extra });
    let sbN = 0; P.win.V2Rules.sendBlock = () => { sbN++; return null; }; /* the full pre-sign check is seconds on a huge world: never while drawing */
    P.draw(); await tick(); await tick(); await tick(); await tick();
    ok(/🥚 <b>14<\/b> eggs/.test(P.html()), 'page: the book counts every published stay (14), not only the loaded ones');
    ok(!/new since last visit/.test(P.html()), 'page: a first visit marks nothing as new, even after the whole book arrives');
    ok((P.html().match(/gb-row gb-stay/g) || []).length === 8, 'page: 8 stays a page on a phone (was 6)');
    ok(/🔁 Breed again · 135 XCPETS/.test(P.html()), 'page: both parents mine = Breed again');
    ok(/Wall of Firsts <small>1<\/small>/.test(P.html()), 'page: Wall of Firsts tab counts the published firsts');
    ok(!/gb-q/.test(P.html()), 'page: no "?" once the page\'s pets arrive');
    ok(sbN === 0, 'page: drawing the book never runs the full pre-sign check (' + sbN + ' calls)');
    const stays = P.asked.slice().sort((a, b) => a - b).join(',');
    ok(stays.split(',').length <= 1 + 2 + 2 + 6, 'page: asks only for pets on the page it shows (' + stays + ')');
  }
  /* c. the rules say no: the button is off and says why; Wall of Firsts page */
  {
    const w = fastWorld(), P = page(w, { store: { 'xcpets-gb-ch': 'first' }, extra: { 2: pet(2, { owner: ME, species: 'doge' }) }, rules: { breedable: (p) => p && p.id === 1 ? 'breeding cooldown (12 blocks left)' : null } });
    P.draw(); await tick(); await tick();
    ok(/class="gb-tab gb-t-first on"/.test(P.html()), 'page: the Wall of Firsts chapter opens');
    ok(/gb-trophy/.test(P.html()) && /bred by <b>You<\/b>/.test(P.html()), 'page: the Wall shows the first #10 and who bred it');
    const P2 = page(fastWorld(), { extra: { 2: pet(2, { owner: ME, species: 'doge' }) }, rules: { breedable: (p) => p && p.id === 1 ? 'breeding cooldown (12 blocks left)' : null } });
    P2.draw(); await tick(); await tick();
    ok(!/data-gba="\d+"[^>]*>🔁/.test(P2.html()) && /🔁 Breed again later: #1 is on breeding cooldown \(12 blocks left\)/.test(P2.html()), 'page: no Breed again button when the rules say no, their reason instead');
  }
  /* d. a full replay (no _view) never asks the server */
  {
    const w = fastWorld(); delete w._view; w.pets.push(pet(2, { owner: 'w2' })); w.byId[2] = w.pets[2];
    let calls = 0; const P = page(w, {}); P.win.V2Split.guestBook = () => { calls++; return Promise.resolve(null); };
    P.draw(); await tick();
    ok(calls === 0 && P.asked.length === 0, 'page: a full world reads nothing more');
  }
  console.log('guest-book-test: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
