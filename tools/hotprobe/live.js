/* Temporary live-site probe (Dec 3 2026 "can't even play"): loads xcpets.fun pages view-only as real wallets, phone + desktop,
 * and prints errors, failed requests, reloads, load time and the visible state. Nothing can be signed (no wallet). */
'use strict';
const { chromium, devices } = require('playwright'), fs = require('fs');
const W = { new: '12JSmc5R82YVdRQYRJXUfBT4XQLn4fG23g', small: '15e15ua6A3FJqjMevtrWcFSzKn9k6bMQeA', keen: 'bc1pd8pantl2vmvdf5uvtvvn0r3xnnuxvp0wln8xmlxqmykxfnte3mwqmes2ut',
  huge: 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd', owner: 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4' };
const PAGES = (process.env.PAGES || 'index.html,play.html,cemetery.html,breed.html,fight.html,shop.html').split(',');
const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const br = await chromium.launch();
  const jobs = [];
  for (const [who, addr] of Object.entries(W).filter(([k]) => !process.env.WHO || k === process.env.WHO)) for (const size of ['phone', 'desktop']) jobs.push({ who, addr, size });
  for (const j of jobs) {
    const ctx = await br.newContext(j.size === 'phone' ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(a => { try { if (!sessionStorage.getItem('probe-set')) { localStorage.setItem('xcpets-v2-me', a); sessionStorage.setItem('probe-set', '1'); } } catch (e) {} }, j.addr);
    for (const pg of PAGES) {
      const page = await ctx.newPage(), errs = [], fails = [], navs = []; const t0 = Date.now();
      page.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 300)));
      page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
      page.on('requestfailed', r => fails.push(r.failure() && r.failure().errorText + ' ' + r.url().slice(0, 140)));
      page.on('response', r => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url().slice(0, 140)); });
      page.on('framenavigated', f => { if (f === page.mainFrame()) navs.push(((Date.now() - t0) / 1000).toFixed(1) + 's ' + f.url().slice(0, 100)); });
      try { await page.goto('https://xcpets.fun/' + pg + (pg.includes('?') ? '&' : '?') + 'probe=' + Date.now(), { waitUntil: 'load', timeout: 60000 }); } catch (e) { errs.push('goto: ' + e.message.slice(0, 200)); }
      const tl = ((Date.now() - t0) / 1000).toFixed(1);
      await page.waitForTimeout(40000);
      let info = {}; try { info = await page.evaluate(() => ({ title: document.title, text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 600),
        rules: !!window.V2Rules, dryErr: window.V2Rules && window.V2Rules._dryErr ? String(window.V2Rules._dryErr()) : null,
        loading: Array.from(document.querySelectorAll('*')).filter(e => /loading|replaying|catching up/i.test(e.textContent || '') && e.children.length === 0 && e.offsetParent).slice(0, 5).map(e => e.textContent.trim().slice(0, 120)) })); } catch (e) { info.err = e.message; }
      try { await page.screenshot({ path: `${OUT}/${j.who}-${j.size}-${pg.replace(/[^a-z0-9]/gi, '_')}.png` }); } catch (e) {}
      console.log(JSON.stringify({ who: j.who, size: j.size, page: pg, loadS: tl, navs, errs: errs.slice(0, 12), fails: fails.slice(0, 12), info }));
      await page.close();
    }
    await ctx.close();
  }
  await br.close();
})();
