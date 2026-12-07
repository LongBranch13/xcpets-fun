/* play-tabs (Dec 6 2026, Jake: "a problem is too many banners"): Play's panels sit under three tabs, 🐾 Pets / 📅 Today / 🔥 Burns.
 * Runs practice.html (pretend chain, no network) in a headless browser, phone and desktop:
 *   - Play opens on Pets: the egg boxes sit right above My Pets and the Today / Burns panels are hidden;
 *   - each tab shows its own panels and hides the others' (nothing is deleted: every panel is on exactly one tab);
 *   - a #hash link or a script's scrollIntoView into a panel on another tab opens that tab;
 *   - with no wallet the wallet bar (Connect wallet) shows on every tab; ?tabs=0 turns the tabs off.
 *   node tools/play-tabs-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
const src = fs.readFileSync(path.join(ROOT, 'js/v2-play-tabs.js'), 'utf8');
ok(!/V2Wallet|\.send\(|pet:/.test(src), 'display only: no burns or wallet calls in v2-play-tabs.js');
['templates/game.html', 'play.html', 'practice.html'].forEach(f => ok(/js\/v2-play-tabs\.js\?v=[^"'&\s]+/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), f + ' loads v2-play-tabs.js'));
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('play-tabs: ' + pass + ' passed, ' + fail + ' failed (no playwright: browser part skipped)'); process.exit(fail ? 1 : 0); }
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const SEE = () => { const vis = s => { const e = document.querySelector(s); return !!(e && e.getClientRects().length && getComputedStyle(e).display !== 'none'); };
  const y = s => { const e = document.querySelector(s); return e && e.getClientRects().length ? Math.round(e.getBoundingClientRect().top + scrollY) : -1; };
  return { tab: document.documentElement.getAttribute('data-plt'), on: document.documentElement.classList.contains('pl-tabs'), bar: vis('#plTabs'),
    hatch: vis('#hatchPanel'), pets: vis('#petsPanel'), today: vis('#todayCard'), comm: vis('#communityPanel'), counter: vis('#counter'), places: vis('#splitGo'),
    burns: vis('#app>.split-keep'), log: vis('#log'), top: vis('#topBar'), yTabs: y('#plTabs'), yHatch: y('#hatchPanel'), yPets: y('#petsPanel'),
    sel: [].map.call(document.querySelectorAll('#plTabs button'), b => b.getAttribute('aria-selected')).join(',') }; };
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  for (const phone of [false, true]) {
    const tag = phone ? 'phone: ' : 'desktop: ';
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.goto(base + '/practice.html', { waitUntil: 'load' });
    await p.waitForFunction(() => window.XcpPractice && window.V2Rules && window.V2PlayTabs, null, { timeout: 90000 });
    await p.evaluate(() => { var XP = XcpPractice; for (var i = 0; i < 6; i++) { var L = XP.load(); if (L.stats) L.stats.hatched = 0; XP.burn({ tag: 'pet:hatch', amount: 69 }); } });
    await p.reload({ waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelectorAll('#pets .pet.card').length > 0 && document.getElementById('plTabs'), null, { timeout: 90000 });
    await p.waitForTimeout(1500);
    let s = await p.evaluate(SEE);
    ok(s.on && s.bar && s.tab === 'pets' && s.sel === 'true,false,false', tag + 'Play opens on the Pets tab (' + s.tab + ' ' + s.sel + ')');
    ok(s.hatch && s.pets, tag + 'Pets tab: egg boxes and My Pets show');
    ok(s.yTabs < s.yHatch && s.yHatch < s.yPets, tag + 'tabs, then egg boxes, then My Pets (' + s.yTabs + ' < ' + s.yHatch + ' < ' + s.yPets + ')');
    ok(!s.comm && !s.counter && !s.places && !s.burns && !s.log, tag + 'Pets tab hides Today and Burns panels');
    await p.click('#plTabs button[data-plt="today"]'); s = await p.evaluate(SEE);
    ok(s.tab === 'today' && !s.pets && !s.hatch && !s.log && !s.burns, tag + 'Today tab hides pets, eggs and burns');
    ok(s.places, tag + 'Today tab shows Places');
    await p.click('#plTabs button[data-plt="burns"]'); s = await p.evaluate(SEE);
    ok(s.tab === 'burns' && s.burns && s.log && !s.pets && !s.hatch, tag + 'Burns tab shows your burns and the burn log, not pets');
    /* every listed panel lives on exactly one tab */
    const one = await p.evaluate(() => { const P = V2PlayTabs.PLACE, seen = {}, dup = []; Object.keys(P).forEach(k => P[k].forEach(sel => { if (seen[sel]) dup.push(sel); seen[sel] = k; })); return dup; });
    ok(one.length === 0, tag + 'no panel listed on two tabs (' + one.join(',') + ')');
    /* jumps: a link to #petsPanel (the wallet bar's My Pets link) opens Pets; a script scrolling to the burn list opens Burns */
    await p.evaluate(() => { const a = document.createElement('a'); a.href = '#petsPanel'; a.id = 'pltJump'; a.textContent = 'x'; document.querySelector('#plTabs').after(a); });
    await p.evaluate(() => document.getElementById('pltJump').click()); await p.waitForTimeout(200);
    ok((await p.evaluate(SEE)).tab === 'pets', tag + 'a #petsPanel link opens the Pets tab');
    await p.evaluate(() => document.getElementById('pending').scrollIntoView()); await p.waitForTimeout(200);
    ok((await p.evaluate(SEE)).tab === 'burns', tag + 'scrolling to your burns opens the Burns tab');
    /* the chosen tab stays for the visit (the #petsPanel hash from the jump above would open Pets again: drop it first) */
    await p.evaluate(() => history.replaceState(null, '', location.pathname)); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => document.getElementById('plTabs'), null, { timeout: 90000 });
    ok((await p.evaluate(SEE)).tab === 'burns', tag + 'the chosen tab is kept after a reload');
    /* no wallet: practice has its own pretend wallet, so drop the class the way a visitor with no address has it */
    await p.evaluate(() => { document.documentElement.classList.remove('pl-me'); V2PlayTabs.set('pets'); });
    ok((await p.evaluate(SEE)).top, tag + 'no wallet: the wallet bar (Connect wallet) shows on the Pets tab');
    await p.goto(base + '/practice.html?tabs=0', { waitUntil: 'load' }); await p.waitForFunction(() => window.V2PlayTabs, null, { timeout: 90000 });
    s = await p.evaluate(SEE); ok(!s.on && !s.bar, tag + '?tabs=0 turns the tabs off');
    ok(!errs.length, tag + 'no page errors (' + errs.slice(0, 2).join(' | ') + ')');
    await ctx.close();
  }
  await b.close(); server.close();
  console.log('play-tabs: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e && e.stack || e); process.exit(1); });
