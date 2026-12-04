#!/usr/bin/env node
/* Box reveal + community pet juice (Dec 3 2026, pet-type audit fun lens). Display only.
 *  1. 'Since your last rare find' (V2PullCard.dryStep): counts box pets between weird/special finds, each pet once, says nothing on the first
 *     look, a dry spell line from 50 pets, a 'first find in N' line when the find ends a counted spell.
 *  2. Pull card (V2PullCard.blob): a real 1200x630 PNG in Chromium with the best pulls drawn as pixel art.
 *  3. 'Today your burns fed him X' (V2Render.raiseToday + the community raise card): the day's first look is the baseline, later burns show,
 *     the next day starts from the last look before midnight.
 *  node tools/pull-juice-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

/* 1. dry spell counter */
const pc = { window: {} }; pc.window = pc; vm.createContext(pc); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-pull-card.js'), 'utf8'), pc);
const P = pc.V2PullCard, pets = (from, n, finds) => Array.from({ length: n }, (_, i) => ({ id: from + i, find: (finds || []).indexOf(from + i) >= 0 }));
let r = P.dryStep(null, pets(100, 1000), 230);
ok(r.line === '' && r.rec.n === 1000 && r.rec.upto === 1099, 'first look: counts 1,000 dry pets, says nothing yet');
r = P.dryStep(r.rec, pets(1100, 1000), 230);
ok(/2,000<\/b> box pets since your last/.test(r.line) && /every egg rolls fresh/.test(r.line), 'second dry box: "2,000 box pets since your last find", no pity promised');
const again = P.dryStep(r.rec, pets(1100, 1000), 230);
ok(again.rec.n === 2000 && again.line === r.line, 'the same box opened again (Later, pill) counts nothing twice');
r = P.dryStep(r.rec, pets(2100, 1000, [2400]), 230);
ok(/first weird or special find in <b>2,301<\/b> box pets/.test(r.line) && /wait paid off/.test(r.line) && r.rec.n === 3099 - 2400, 'a find ends the spell: "first find in 2,301 box pets", the count restarts after it (' + r.rec.n + ')');
ok(P.dryStep(null, pets(1, 40), 230).line === '' && P.dryStep({ n: 10, upto: 0 }, pets(1, 20), 230).line === '', 'short spells say nothing');

/* 3. community "today" line */
const { load } = require('./lib/fork-replay');
const c = load(); c.setInterval = () => 0; c.clearInterval = () => { }; c.requestAnimationFrame = () => 0; c.document.readyState = 'loading'; c.ImageData = c.ImageData || function (d, w, h) { this.data = d; this.width = w; this.height = h; };
for (const js of ['js/species-registry.js', 'js/v2-render.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, js), 'utf8'), c); /* the registry first, like every page */
const R = c.V2Render;
ok(typeof R.raiseToday === 'function', 'V2Render.raiseToday is there');
const RealDate = vm.runInContext('Date', c); let now = new RealDate(2026, 11, 3, 9, 0).getTime();
c.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
const ME = 'bc1qtodaytest', a1 = R.raiseToday('wr', ME, 1000, 50000);
ok(a1 && a1.mine === 0 && a1.all === 0, 'first look of the day = baseline (nothing yet)');
now += 3600e3; const a2 = R.raiseToday('wr', ME, 1600, 52000);
ok(a2.mine === 600 && a2.all === 2000, 'an hour later: your 600 of the herd\'s 2,000 today');
now += 16 * 3600e3; const a3 = R.raiseToday('wr', ME, 1700, 52500);
ok(a3.mine === 100 && a3.all === 500, 'next morning: counts from the last look before midnight (100 of 500)');
ok(R.raiseToday('wr', 'bc1qother', 5, 52500).mine === 0 && R.raiseToday('wr', ME, 1800, 52600).mine === 200, 'two wallets in one browser keep their own baselines');

/* 2. the card in a real browser */
(async () => {
  let chromium; for (const p of [process.env.PW, 'playwright-core', 'playwright']) { if (!p || chromium) continue; try { chromium = require(p).chromium; } catch (e) { } } if (!chromium) { ok(false, 'playwright not found'); return done(); }
  const serveRepo = require('./lib/serve-repo'), origin = 'http://localhost:' + (process.env.XCPETS_TEST_PORT || 8099);
  const br = await chromium.launch(require('./lib/chrome').launchOpts()), pg = await br.newPage(); await serveRepo(pg, { '/pc.html': '<!doctype html><body><script src="/js/v2-pull-card.js"></script></body>' }, origin);
  await pg.goto(origin + '/pc.html');
  const out = await pg.evaluate(async () => {
    const pet = document.createElement('canvas'); pet.width = pet.height = 32; const x = pet.getContext('2d'); x.fillStyle = '#ff0000'; x.fillRect(0, 0, 32, 32);
    const o = { title: '⚡ 3 Shock Boxes opened!', sub: '3,000 new pets', tiers: [890, 1210, 660, 240], best: [{ img: pet, t: 3, tag: '🌀 GHOST', name: '#1 Pepe', odd: '💎 1 in 4,200' }, { img: pet, t: 3, tag: 'LEGENDARY', name: '#2 Kek' }], cap: 'WAGMI. legendary pull.', luck: '<div title="x">⚡ Shock Box luck: <b>240 Legendary</b></div>', dry: '' };
    const b = await V2PullCard.blob(o); const bm = await createImageBitmap(b), cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; const g = cv.getContext('2d'); g.drawImage(bm, 0, 0);
    const bw = 230, gap = 26, bx = (1200 - (2 * bw + gap)) / 2, px = g.getImageData(bx + bw / 2, 224 + 92, 1, 1).data;
    return { type: b.type, size: b.size, w: bm.width, h: bm.height, px: Array.from(px) };
  });
  ok(out.type === 'image/png' && out.size > 20000 && out.w === 1200 && out.h === 630, 'pull card: a 1200x630 PNG (' + out.size + ' bytes)');
  ok(out.px[0] > 240 && out.px[1] < 20 && out.px[2] < 20, 'the best pet is drawn big in its card (pixel ' + out.px.slice(0, 3) + ')');
  await br.close(); done();
})().catch(e => { ok(false, 'browser part: ' + e.message); done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0); }
