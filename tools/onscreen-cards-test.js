/* onscreen-cards (Dec 6 2026, cheap-phone audit, Jake chose "Build all"): My Pets builds only the cards near the screen.
 * A big wallet's first page used to build 150 full cards (~80 elements each, ~14.6k elements, 213 canvases) even on a phone
 * whose default view hides the grid. Now the first 24 are full cards and the rest are light "shell" placeholders that turn
 * into the real card when scrolled near (IntersectionObserver, 1200 px ahead). Runs practice.html (pretend chain) with 60 pets.
 *   node tools/onscreen-cards-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
/* code that looks for real cards must skip shells, or it decorates an empty placeholder */
[['js/v2-intuitive.js', /:not\(\.shell\)/], ['js/v2-lowfriction.js', /:not\(\.shell\)/], ['js/v2-petdiscard.js', /:not\(\.shell\)/],
 ['js/ux-batch.js', /V2UI\.realCard/], ['js/v2-pet-sheet.js', /V2UI\.realCard/]].forEach(([f, re]) => ok(re.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), f + ' handles shell cards'));
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('onscreen-cards: ' + pass + ' passed, ' + fail + ' failed (no playwright: browser part skipped)'); process.exit(fail ? 1 : 0); }
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('xcpets-mypets-view', 'grid'); } catch (e) {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(base + '/practice.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.XcpPractice && window.V2Rules, null, { timeout: 90000 });
  await p.evaluate(() => { var XP = XcpPractice; for (var i = 0; i < 60; i++) { var L = XP.load(); if (L.stats) L.stats.hatched = 0; XP.burn({ tag: 'pet:hatch', amount: 69 }); } });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelectorAll('#pets > .pet.card').length >= 40, null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  const a = await p.evaluate(() => { const cs = [...document.querySelectorAll('#pets > .pet.card')]; const sh = cs.filter(c => c.classList.contains('shell'));
    return { n: cs.length, shells: sh.length, firstShell: cs.indexOf(sh[0]), shellEls: sh.length ? sh[0].getElementsByTagName('*').length : -1, fullEls: cs[0].getElementsByTagName('*').length, ids: sh.every(c => c.dataset.pid) }; });
  ok(a.shells > 0, 'cards far below the screen start as shells (' + a.shells + ' of ' + a.n + ')');
  ok(a.firstShell >= 24, 'the first 24 cards are full cards (first shell at ' + a.firstShell + ')');
  ok(a.shellEls === 0 && a.fullEls > 10, 'a shell is one element, a full card many (' + a.fullEls + ')');
  ok(a.ids, 'every shell carries its pet id');
  /* select mode: Select all ticks shells too, and a filled shell comes out ticked */
  await p.evaluate(() => { const s = document.getElementById('mpcSelBtn'); if (s) s.click(); }); await p.waitForTimeout(300);
  const lastId = await p.evaluate(() => { const sh = document.querySelectorAll('#pets > .pet.card.shell'); const c = sh[sh.length - 1]; c.classList.add('selected'); return c.dataset.pid; });
  /* scroll like a player to the bottom of the list */
  /* a player's first wheel turn ends the deep-link pin (js/v2-intuitive.js puts an UNTOUCHED page back at the top for 20 s); before Play's tabs
   * the cards sat at the top, so the pin hid this test's script-only scrolling (Dec 6 2026) */
  await p.mouse.move(200, 200); await p.mouse.wheel(0, 40); await p.waitForTimeout(150);
  for (let i = 0; i < 80; i++) { const done = await p.evaluate(id => { const c = document.querySelector('#pets > .pet.card[data-pid="' + id + '"]'), r = c.getBoundingClientRect(); if (r.top < innerHeight * 0.6) return true; scrollBy({ top: Math.min(700, r.top - innerHeight / 3), behavior: 'instant' }); return false; }, lastId); if (done) break; await p.waitForTimeout(60); } await p.waitForTimeout(1500);
  const c = await p.evaluate(id => { const cs = [...document.querySelectorAll('#pets > .pet.card')]; const card = document.querySelector('#pets > .pet.card[data-pid="' + id + '"]');
    const vis = cs.filter(x => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    return { visShells: vis.filter(x => x.classList.contains('shell')).length, vis: vis.length, filled: card && !card.classList.contains('shell') && card.getElementsByTagName('canvas').length > 0,
      sel: card && card.classList.contains('selected'), cb: card && (card.querySelector('.pick-cb') || {}).checked, dup: new Set(cs.map(x => x.dataset.pid)).size === cs.length }; }, lastId);
  ok(c.vis > 0 && c.visShells === 0, 'every card on screen after scrolling is a real card (' + c.vis + ' on screen)');
  ok(c.filled, 'the last card filled in with its picture');
  ok(c.sel && c.cb, 'a ticked shell fills in ticked, checkbox on');
  ok(c.dup, 'no pet shows twice after filling');
  /* jumping to a shell (pet sheet return / batch jump) fills it first */
  const j = await p.evaluate(() => { window.scrollTo({ top: 0, behavior: 'instant' }); const sh = document.querySelector('#pets > .pet.card.shell'); if (!sh) return 'none'; const id = sh.dataset.pid; const c = V2UI.realCard(sh); return c && !c.classList.contains('shell') && c.dataset.pid === id && c.isConnected; });
  ok(j === true || j === 'none', 'V2UI.realCard turns a shell into its real card');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await ctx.close(); await b.close(); server.close();
  console.log('onscreen-cards: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
