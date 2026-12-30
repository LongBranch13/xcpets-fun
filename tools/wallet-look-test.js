#!/usr/bin/env node
/* wallet-look-test (Dec 29 2026, Jake: "can we make all our wallet windows cool like this one? maybe the windows are themed according to the
 * place"): every burn window wears its place's look (js/wallet-look.js), the words stay readable in every place, and a hidden button stays hidden
 * (Cancel used to show after a raise was sent). Then "Pets that react": the scene plays along with the signing, and never gets in a burn's way.   node tools/wallet-look-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const load = page => { const w = { location: { pathname: '/' + page } }; w.window = w; vm.createContext(w); vm.runInContext(rd('js/wallet-scenes.js') + rd('js/wallet-look.js'), w); w.WalletLook.SCENES = w.WalletScenes; return w.WalletLook; };
const L = load('play.html');

/* 1 · what the burn does picks the place, else the page */
for (const [page, o, want] of [['play.html', { tag: 'pet:hatch12' }, 'home'], ['play.html', { tag: 'pet:breed:1:2' }, 'motel'], ['pet.html', { tag: 'pet:quest:1:2' }, 'quests'], ['play.html', { plans: [{ tag: 'pet:grind:1:2' }] }, 'grinder'],
  ['play.html', { tag: 'pet:fission:4' }, 'fab'], ['raid.html', { tag: 'pet:feed:4' }, 'raid'], ['breed.html', {}, 'motel'], ['shop.html', null, 'spam'], ['pet.html', { tag: 'pet:fr:12' }, 'rare'], ['fight.html', { tag: 'pet:fr:01:1V' }, 'circus'],
  ['quests.html', { plans: [{ tag: 'pet:quest:1:2' }, { tag: 'pet:feed:4' }] }, 'quests'], ['cemetery-lean.html', { tag: 'pet:unknown:1' }, 'cemetery'], ['breed', {}, 'motel'], ['play.html', { place: 'pantheon' }, 'pantheon'], ['play.html', { tag: 'pet:constructor' }, 'home']])
  ok(load(page).place(o) === want, page + ' ' + JSON.stringify(o) + ' -> ' + want);

/* 2 · every place in the game's Places list has a look, every look a scene */
const P = { window: null }; P.window = P; P.document = undefined; const places = [...rd('js/v2-places.js').matchAll(/^    \{ id: '([a-z]+)', ico:/gm)].map(m => m[1]);
ok(places.length >= 11, 'read the Places list (' + places.join(', ') + ')');
for (const id of places) if (id !== 'live') ok(L.THEMES[id], 'place ' + id + ' has a wallet window look'); /* live: nothing is burned there */
for (const id of [...Object.values(L.PAGES), ...Object.values(L.TAGS)]) if (!L.THEMES[id]) ok(false, 'unknown place ' + id);

/* 3 · readable everywhere: WCAG 4.5 for words and buttons, on both ends of the window's shading */
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
for (const [id, T] of Object.entries(L.THEMES)) { const low = [['ink', 'bg'], ['ink', 'bg2'], ['ink', 'well'], ['title', 'bg'], ['title', 'well'], ['num', 'well'], ['goInk', 'go']].map(([a, b]) => [a + ' on ' + b, con(T[a], T[b])]).filter(x => x[1] < 4.5);
  ok(!low.length, id + ' is readable' + low.map(x => ' (' + x[0] + ' ' + x[1].toFixed(2) + ')').join(''));
  let n = 0, bad = 0, runs = 0, pets = 0; const good = (...v) => v.every(Number.isFinite), off = [];
  for (const st of ['idle', 'sign', 'sent']) for (const k of [0, 1, 2, 3]) for (const kind of ['', 'hatch', 'feed', 'bye', 'zombie']) for (let t = 0; t < 40; t++) { runs++; let seen = 0;
    L.SCENES[id]((x, y, w, h, c) => { n++; if (!good(x, y, w, h) || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(c)) bad++; }, 100 + t, { s: st, t, n: k, kind, name: ['', 'Zafon', 'Sir Hops-a-lot the 3rd', '\ud83d\udc38'][k], move: d => { if (!good(d)) bad++; }, pet: (i, x, y, q) => { pets++; seen++; if (!good(i, x, y) || (q && q.scale != null && !(q.scale > 0))) bad++; if (st !== 'sent' && (x < 0 || x > 148 || y < -4 || y > 14)) off.push([st, i, x, y].join()); } });
    if (st !== 'sent' && !seen && !(id === 'spam' && !k)) off.push(st + ' without a pet'); }
  ok(n / runs > 10 && !bad && pets > 100, id + ' draws every moment (' + Math.round(n / runs) + ' boxes a frame)'); ok(!off.length, id + ' shows the pet whole while the player reads and signs' + (off.length ? ' ' + off[0] : '')); }

/* 4 · every page that can sign loads the looks, before the wallet code */
for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))) { const t = rd(f), w = t.indexOf('<script src="js/v2-wallet.js'), l = Math.min(...['wallet-scenes', 'wallet-look'].map(n => t.indexOf('<script src="js/' + n + '.js'))); if (w >= 0) ok(l >= 0 && l < w, f + ' loads js/wallet-look.js'); }

/* 5 · in a real browser: dressing, re-dressing, the fee picker's automatic look, and hidden buttons */
/* a hatchling fills only its lower rows: behind the grave stone (its top is row 24) its face must still show, and a tall pet stays inside the scene */
{ const C = load('cemetery.html').SCENES.cemetery; let low = 99, high = 99; const seen = [];
  for (const top of [0, 4, 9, 12, 16]) for (const s of ['idle', 'sign', 'sent']) for (let f = 0; f < 24; f++) { const t = s === 'sent' ? 20 + f : f;
    C(() => { }, f, { s, t, n: 1, kind: 'raise', name: 'BOB', top, move() { }, pet: (i, x, y) => { seen.push(s); low = Math.min(low, 24 - (y + top)); high = Math.min(high, y + top); } }); }
  ok(seen.includes('idle') && seen.includes('sign') && seen.includes('sent') && low >= 12 && high >= -1, 'Cemetery: a short pet shows its face above the stone (' + low + ' rows at least), a tall one keeps its head'); }
(async () => {
  const { chromium } = (() => { for (const p of [process.env.PW, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) { if (p) try { return require(p); } catch (e) { } } throw new Error('playwright not found'); })();
  const br = await chromium.launch(require('./lib/chrome').launchOpts());
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    const pg = await br.newPage({ viewport: vp }); const T = vp.width + ' px: ';
    await pg.setContent('<style>' + rd('css/style.css') + rd('css/game.css') + '</style><div class="reveal on"><div class="box" id="a" role="dialog"><h2>Title</h2><div class="bigamt">1 XCPETS</div><div id="fee"></div><div class="row"><button class="btn" id="go">Go</button><button class="btn ghost" id="no" hidden>Cancel</button></div></div></div><div class="sh-modal"><div class="box" id="sh"><div id="shf"></div></div></div><div role="dialog" id="nfeePop"><div id="pf"></div></div>');
    await pg.addScriptTag({ content: rd('js/wallet-scenes.js') + rd('js/wallet-look.js') });
    const r = await pg.evaluate(() => { const a = document.getElementById('a'), q = {}; WalletLook.auto(document.getElementById('fee')); q.auto = a.dataset.ww; WalletLook.on(a, { tag: 'pet:breed:1:2' }); q.again = a.dataset.ww; WalletLook.auto(document.getElementById('fee')); q.kept = a.dataset.ww;
      q.bans = a.querySelectorAll('.ww-ban').length; q.go = getComputedStyle(document.getElementById('go')).backgroundColor; q.no = getComputedStyle(document.getElementById('no')).display;
      const b = a.querySelector('.ww-ban').getBoundingClientRect(), x = a.getBoundingClientRect(); q.edge = Math.abs(b.left - x.left) < 5 && Math.abs(b.right - x.right) < 5 && Math.abs(b.top - x.top) < 5; q.wide = a.scrollWidth > a.clientWidth;
      WalletLook.auto(document.getElementById('shf')); q.sh = document.getElementById('sh').dataset.ww; WalletLook.auto(document.getElementById('pf')); q.pop = document.getElementById('nfeePop').classList.contains('ww'); q.safe = WalletLook.on(null) === null && WalletLook.on({}) === null; return q; });
    ok(r.auto === 'home', T + 'a window with a fee picker is dressed by itself'); ok(r.again === 'motel' && r.kept === 'motel' && r.bans === 1, T + 'the look changes with the burn, one scene, and the automatic look never undoes it');
    ok(r.go === 'rgb(' + load('breed.html').THEMES.motel.go.match(/\w\w/g).map(h => parseInt(h, 16)).join(', ') + ')', T + 'the main button wears the place\'s colour (' + r.go + ')'); ok(r.no === 'none', T + 'a hidden .btn stays hidden'); ok(r.edge && !r.wide, T + 'the scene reaches the edges and nothing sticks out');
    const m = await pg.evaluate(async () => { const a = document.getElementById('a'), cv = a.querySelector('canvas'), pic = () => cv.toDataURL(), zz = ms => new Promise(r => setTimeout(r, ms)), q = {}; const P = [{ tag: 'pet:breed:1:2' }];
      WalletLook.on(a, { plans: P }); const A = pic(); WalletLook.mood('sign', P[0]); await zz(700); const B = pic(); WalletLook.mood('sent', P[0]); await zz(2300); const C = pic(); q.moves = A !== B && B !== C && A !== C;
      const top = cv.getBoundingClientRect(); WalletLook.mood('sent', P[0]); a.parentNode.classList.remove('on'); a.parentNode.style.display = 'none'; await zz(400); const g = document.querySelector('.ww-glow'), b = g && g.getBoundingClientRect(); q.glow = !!g && Math.abs(b.top - top.top) < 6 && Math.abs(b.width - top.width) < 8 && getComputedStyle(g).pointerEvents === 'none'; await zz(4200); q.gone = !document.querySelector('.ww-glow');
      WalletLook.mood('sent', { tag: 'pet:feed:9' }); await zz(300); q.other = !document.querySelector('.ww-glow'); a.parentNode.style.display = ''; a.parentNode.classList.add('on'); WalletLook.on(a, { plans: P }); WalletLook.mood('sign', P[0]); WalletLook.mood('idle'); a.parentNode.style.display = 'none'; await zz(400); q.stop = !document.querySelector('.ww-glow'); a.parentNode.style.display = '';
      const S = WalletScenes.motel; WalletScenes.motel = () => { throw new Error('x'); }; try { WalletLook.on(a, { plans: P }); WalletLook.mood('sign', P[0]); WalletLook.mood('sent', P[0]); WalletLook.mood('sent'); q.safe = true; } catch (e) { q.safe = false; } WalletScenes.motel = S; return q; });
    ok(m.moves, T + 'the scene changes when the wallet asks and when the burn is sent'); ok(m.glow && m.gone, T + 'a window that closes at once: its ending finishes in the same spot, takes no taps, and goes'); ok(m.other && m.stop, T + 'no ending for another burn or a stopped one'); ok(m.safe, T + 'a broken scene never reaches the burn');
    ok(r.sh === 'spam', T + 'Spam City\'s pop-up is dressed by its fee picker (js/v2-sales.js is a rule file and stays as it is)'); ok(!r.pop, T + 'the small fee settings pop-up is not a burn window'); ok(r.safe, T + 'a missing window never throws'); await pg.close(); }
  await br.close(); console.log(fail ? fail + ' FAILED' : 'wallet-look-test: all ok'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
