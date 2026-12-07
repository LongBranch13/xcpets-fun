/* picker-tap (Dec 7 2026, Jake on fight.html: "pick a fighter not working and also its allowing me to star and unstar pets on this screen").
 * 1. A tap on a fighter set the face-off (UXB.setFace) but the picker never redrew: ux-batch.js paintFace skipped itself while the old
 *    #faceoff card was hidden, and fight.html always hides it under the pet picker (V2Easy.fight), which repaints from paintFace's end.
 * 2. Every picker card carried the My Pets ☆ button (favorite: never discarded), so taps near its corner starred / unstarred pets.
 * Runs practice-fight.html (pretend chain, no network) in a headless browser:
 *   - a pick on the fight picker shows the pet in the YOU slot, and the old card's FIGHT button (#foGo, pressed by the picker) exists;
 *   - no picker card holds a star button; a starred pet shows a plain ★ mark that taps go through;
 *   - source: v2-pick.js binds no star toggle.
 *   node tools/picker-tap-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const pick = fs.readFileSync(path.join(ROOT, 'js/v2-pick.js'), 'utf8');
ok(!/(toggleKeep|toggleFav)\s*\(/.test(pick), 'v2-pick.js never stars or unstars a pet');
ok(!/data-pk2star/.test(pick), 'v2-pick.js renders no star button');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('picker-tap: ' + pass + ' passed, ' + fail + ' failed (no playwright: browser part skipped)'); process.exit(fail ? 1 : 0); }
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(base + '/practice-fight.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.XcpPractice && window.V2Rules, null, { timeout: 90000 });
  await p.evaluate(() => { var XP = XcpPractice; for (var i = 0; i < 3; i++) { var L = XP.load(); if (L.stats) L.stats.hatched = 0; XP.burn({ tag: 'pet:hatch', amount: 69 }); } });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.UXB && UXB.setFace && window.V2UI && V2UI.world && V2UI.world() && document.querySelector('#ezFPick [data-pk2slot="A"]'), null, { timeout: 90000 });
  await p.waitForTimeout(1000);
  const s = await p.evaluate(() => { const w = V2UI.world(), me = V2UI.ME || (window.V2Mock && V2Mock.ME); const mine = w.pets.filter(x => x.owner === me && !x.dead);
    const id = mine[0] && mine[0].id; const fo = document.getElementById('faceoff');
    const hidden = !!fo && !fo.getClientRects().length;
    V2UI.toggleKeep && !V2UI.isKept(id) && V2UI.toggleKeep(id); /* starred in My Pets: the picker shows a mark, never a button */
    UXB.setFace(id, undefined);
    const slot = document.querySelector('#ezFPick [data-pk2slot="A"]');
    return { id, n: mine.length, hidden, slot: slot ? slot.textContent : '', foGo: !!document.getElementById('foGo'), starBtn: document.querySelectorAll('.pk2 button.pk2-star, .pk2 [data-pk2star]').length,
      mark: [].map.call(document.querySelectorAll('.pk2 .pk2-star'), e => getComputedStyle(e).pointerEvents).join(',') }; });
  ok(s.n > 0, 'practice wallet has pets (' + s.n + ')');
  ok(s.hidden, 'fight page hides the old face-off card under the picker (the case that broke)');
  ok(s.slot.indexOf('#' + s.id) >= 0, 'a pick shows the fighter in the YOU slot (' + s.slot.slice(0, 60) + ')');
  ok(s.foGo, 'the FIGHT button the picker presses (#foGo) is drawn');
  ok(s.starBtn === 0, 'no star button on picker cards');
  ok(!s.mark || s.mark.split(',').every(x => x === 'none'), 'the ★ mark lets taps through (' + s.mark + ')');
  ok(!errs.length, 'no page errors (' + errs.slice(0, 2).join(' | ') + ')');
  await b.close(); server.close();
  console.log('picker-tap: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e && e.stack || e); process.exit(1); });
