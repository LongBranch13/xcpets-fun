#!/usr/bin/env node
/* place posters (Dec 4 2026, cheap phones): remakes img/places/poster-<scene>.png, the still pictures the home page's place cards show from
 * the first paint until their live drawing arrives (css/front.css). Opens index.html on the layout rig with reduced motion, waits for every
 * card to draw, and saves each canvas. Run after changing a place card's drawing:
 *   node tools/layout-check/rig.js &   (serves the pages on 127.0.0.1:8080)
 *   node tools/place-posters.js [http://127.0.0.1:8080/]
 * Arena: the empty "OPEN" plinth is kept (no champion name that could be stale). PNGs are cut to 128 colours when ImageMagick is there. */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'img/places'), BASE = process.argv[2] || 'http://127.0.0.1:8080/';
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await cx.addInitScript(() => { try { localStorage.setItem('xcpets-sync', 'http://127.0.0.1:8125'); } catch (e) {} });
  const p = await cx.newPage(); await p.goto(BASE + 'index.html', { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.V2FrontCards && document.querySelectorAll('#sceneCards canvas[data-scene]').length, null, { timeout: 120000 });
  await p.waitForTimeout(4000);
  const cards = await p.evaluate(() => [...document.querySelectorAll('#sceneCards canvas[data-scene]')].map(c => { const k = document.createElement('canvas'); k.width = 320; k.height = 180;
    const x = k.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, 320, 180); return { s: c.getAttribute('data-scene'), u: k.toDataURL('image/png') }; }));
  fs.mkdirSync(OUT, { recursive: true });
  for (const c of cards) { const f = path.join(OUT, 'poster-' + c.s + '.png'); fs.writeFileSync(f, Buffer.from(c.u.split(',')[1], 'base64'));
    try { execFileSync('convert', [f, '-strip', '-colors', '128', 'PNG8:' + f]); } catch (e) { }
    console.log(path.relative(ROOT, f), fs.statSync(f).size + ' bytes'); }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
