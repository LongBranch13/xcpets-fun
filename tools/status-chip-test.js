#!/usr/bin/env node
/* One status chip (Dec 4 2026): on a phone the top strip's news and status bars (no-wallet hint, world bar, Fire Sale, season countdown,
 * halving ribbon, status line) fold into one tappable line (js/v2-header.js statusChip, css/header.css .ts-chip). Warnings are never folded.
 * Runs the real header script and stylesheet in Chromium at phone and desktop width with made-up bars:
 *  1. phone: one chip naming the block, the season, the halving and the Fire Sale; the folded bars take no room;
 *  2. a tap opens them all and a second tap folds them again;
 *  3. warnings (#v2stale, a status line that is not plain "Up to date") stay in full view;
 *  4. desktop: no chip, every bar shows as before.
 *   node tools/status-chip-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const PAGE = (status) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/header.css"></head><body data-split="play">
<header class="nav"><a href="index.html">XCPETS</a></header>
<script src="/js/v2-header.js"></script>
<main><p id="game">game</p></main>
<script>
  function bar(id, html, cls) { var e = document.createElement('div'); e.id = id; if (cls) e.className = cls; e.innerHTML = html; XcpTopStrip.mount(e); return e; }
  bar('ccBar', 'No wallet here? Open in Casa Tookan to play on your phone.');
  bar('splitViewBar', 'world 978760 · Verify');
  var fs = bar('fireSale', '🔥 FIRE SALE: every burn half price'); fs.dataset.live = '1';
  bar('seasonBar', 'SEASON 1 INCOMING ❄️ Kekmas in Cold Storage Starts in 298 blocks (~2d 2h)');
  bar('halvingRibbon', '👑 Halving 3: every burn costs 1/8 Cold Storage');
  bar('statusLine', ${JSON.stringify(status)});
  if (location.hash === '#stale') bar('v2stale', 'This page is an old copy: reload');
</script></body></html>`;
(async () => {
  let chromium; try { chromium = require('playwright-core').chromium; } catch (e) { try { chromium = require('playwright').chromium; } catch (e2) { ok(false, 'playwright is installed (browser check)'); process.exit(1); } }
  let status = '🟢 Up to date · block 978,760';
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
    if (u === '/' || u === '/play.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE(status)); }
    const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': /\.css$/.test(f) ? 'text/css' : 'text/javascript' }); r.end(fs.readFileSync(f)); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port + '/play.html';
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  try {
    const shown = pg => pg.evaluate(() => ['ccBar', 'splitViewBar', 'fireSale', 'seasonBar', 'halvingRibbon', 'statusLine', 'v2stale'].filter(id => { const e = document.getElementById(id); return e && e.getBoundingClientRect().height > 0; }));
    const chip = pg => pg.evaluate(() => { const c = document.getElementById('tsChip'); return c && c.getBoundingClientRect().height > 0 ? c.innerText.replace(/\s+/g, ' ').trim() : ''; });
    /* 1-2: phone */
    let cx = await b.newContext({ viewport: { width: 390, height: 844 } }), pg = await cx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(base); await pg.waitForTimeout(600);
    const c1 = await chip(pg);
    ok(/978,760/.test(c1) && /Season in ~2d 2h/.test(c1) && /Halving 3/.test(c1) && /Fire Sale on/.test(c1) && /No wallet\?/.test(c1), 'phone: one chip names block, season, halving, Fire Sale and the no-wallet hint [' + c1 + ']');
    ok((await shown(pg)).length === 0, 'phone: the folded bars take no room (' + (await shown(pg)).join(', ') + ')');
    const h1 = await pg.evaluate(() => Math.round(document.getElementById('topStrip').getBoundingClientRect().height));
    ok(h1 > 0 && h1 <= 60, 'phone: the whole strip is one line (' + h1 + ' px)');
    await pg.click('#tsChip'); await pg.waitForTimeout(400);
    ok((await shown(pg)).length === 6, 'phone: a tap opens every bar (' + (await shown(pg)).join(', ') + ')');
    await pg.click('#tsChip'); await pg.waitForTimeout(400);
    ok((await shown(pg)).length === 0, 'phone: a second tap folds them again');
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
    await cx.close();
    /* 3: warnings stay in view */
    status = '🟠 Catching up · block 978,700 (60 behind)';
    cx = await b.newContext({ viewport: { width: 390, height: 844 } }); pg = await cx.newPage(); await pg.goto(base + '#stale'); await pg.waitForTimeout(600);
    const s3 = await shown(pg), c3 = await chip(pg);
    ok(s3.indexOf('statusLine') >= 0 && s3.indexOf('v2stale') >= 0, 'phone: a status line that is not plain Up to date and an old-page warning stay in full view (' + s3.join(', ') + ')');
    ok(c3 && !/Catching up/.test(c3), 'phone: the chip does not repeat the warning [' + c3 + ']');
    await cx.close();
    /* 4: desktop */
    status = '🟢 Up to date · block 978,760';
    cx = await b.newContext({ viewport: { width: 1280, height: 800 } }); pg = await cx.newPage(); await pg.goto(base); await pg.waitForTimeout(600);
    ok(!(await chip(pg)) && (await shown(pg)).length === 6, 'desktop: no chip, every bar shows (' + (await shown(pg)).join(', ') + ')');
    await cx.close();
  } finally { await b.close(); srv.close(); }
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
