#!/usr/bin/env node
/* Big-wallet load check at phone speed (Dec 1 2026, Jake: big wallets are "a constant issue"; G Money ~35,000 living pets after 18 Shock
 * Boxes, Evan ~40,000). Opens play.html VIEW-ONLY as the ladder's biggest wallets on the local rig (tools/layout-check/rig.js), first at
 * full speed (a returning player: the device copy of their pets is saved), then again with the CPU slowed 4x (a phone), and measures until
 * the whole wallet is in: how long that took, the page's time frozen (long tasks) and the longest freeze. Fails over BUDGET, so a change
 * that makes big wallets slow again is caught before it merges. Nothing is signed or sent.
 * Then it waits --idle ms (default 70 s, 0 = off) with nothing new and fails if My Pets was redrawn anyway.
 *   node tools/wallet-ladder/load-check.js [--rungs huge,biggest] [--cpu 4] [--idle 70000] [--page play.html] [--json out.json]
 * Measured Dec 1 2026 on the rig (4x): G Money 40 s -> 20 s with the own-pets worker (js/v2-own-worker.js), Evan 43 s -> 19 s. */
'use strict';
const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const BASE = opt('--base', 'http://127.0.0.1:8080').replace(/\/+$/, ''), SYNC = opt('--sync', 'http://127.0.0.1:8125');
const CPU = +opt('--cpu', 4), PAGE = opt('--page', 'play.html');
/* at 4x: the whole wallet in within fullMs, the page frozen for at most frozenMs in total while it loads, no single freeze over longestMs.
 * Rig, Dec 1 2026: old page batches 38-39 s / 26-27 s frozen, the worker 16-17 s / 14-15 s; the budget sits between the two. */
const BUDGET = { fullMs: 30000, frozenMs: 21000, longestMs: 4000 };
/* then IDLE ms with nothing new (the rig's chain stands still, past the page's 60 s poll): My Pets must not be redrawn (Dec 1 2026) */
const IDLE = +opt('--idle', 70000);
const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'ladder.json'), 'utf8'));
function chromium() { for (const p of [process.env.PW, 'playwright', 'playwright-core']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }
const INIT = (o) => {
  try {
    if (!localStorage.getItem('xcpets-v2-me')) {
      localStorage.setItem('xcpets-v2-me', o.me);
      ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1'));
      localStorage.setItem('xcpets-sync', o.sync);
    }
  } catch (e) {}
  window.__long = [];
  try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push([e.startTime, Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); } catch (e) {}
};
/* the wallet is all in: the fast world says every owner page is in (or it is a full world) and the pet count held for 3 polls */
const FULL = () => { try { const w = V2Mock.world(), n = w && w.tip > 0 && w.pets ? w.pets.length : -1; const s = window.__s || (window.__s = { n: -2, k: 0 });
  const full = w && (w._full || !w._pages || (w._pages.got || 1) >= (w._pages.pages || 1)); s.k = full && n === s.n ? s.k + 1 : 0; s.n = n; if (s.k >= 3 && !window.__fullAt) window.__fullAt = performance.now() - 2000; return s.k >= 3; } catch (e) { return false; } };
(async () => {
  const rungs = opt('--rungs', 'huge,biggest').split(',').filter(r => L.rungs[r]);
  const browser = await chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const out = [], over = [];
  for (const r of rungs) {
    const me = L.rungs[r].addr, cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    await cx.addInitScript(INIT, { me, sync: SYNC });
    await cx.route('**/*', q => { const u = q.request().url(); if (/^(data|blob):/.test(u) || u.startsWith(BASE) || u.startsWith(SYNC)) return q.continue(); return q.abort(); });
    const pg = await cx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
    await pg.goto(BASE + '/' + PAGE, { waitUntil: 'domcontentloaded' });
    await pg.waitForFunction(FULL, null, { timeout: 300000, polling: 1000 }); await pg.waitForTimeout(3000);
    const cdp = await cx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    await pg.reload({ waitUntil: 'domcontentloaded' });
    let res;
    try {
      await pg.waitForFunction(FULL, null, { timeout: 300000, polling: 1000 }); await pg.waitForTimeout(3000);
      res = await pg.evaluate(() => { const end = window.__fullAt + 3000, L = window.__long.filter(x => x[0] <= end).map(x => x[1]); let mine = 0; try { const w = V2Mock.world(); mine = w.pets.filter(p => p.owner === V2Mock.ME && !p.dead).length; } catch (e) {}
        return { fullMs: Math.round(window.__fullAt), frozenMs: L.reduce((a, b) => a + b, 0), longestMs: Math.max(0, ...L), freezes: L.length, mine }; });
      /* nothing new on the chain: the page must not redraw My Pets on its own (it did every 60 s: ~2 s frozen each time on a phone) */
      /* the idle window starts once the background pet scores are in (that repaint is a real change: the score chips appear), at most 30 s */
      if (IDLE) await pg.evaluate(() => new Promise(res => { let d = false; const go = () => { if (!d) { d = true; setTimeout(res, 3000); } };
        try { const w = V2Mock.world(); if (window.PetScore && PetScore.peek && w.pets && w.pets.length && PetScore.peek(w, w.pets[0])) return go(); } catch (e) {}
        document.addEventListener('xcpets-score-ready', go, { once: true }); setTimeout(go, 30000); }));
      if (IDLE) { await pg.evaluate(() => { window.__idleRe = 0; window.__idleAt = []; const t0 = performance.now(), e = document.getElementById('pets'); if (e) new MutationObserver(() => { window.__idleRe++; window.__idleAt.push(Math.round((performance.now() - t0) / 1000)); }).observe(e, { childList: true }); });
        await pg.waitForTimeout(IDLE); res.idleRedraws = await pg.evaluate(() => window.__idleRe); res.idleAt = await pg.evaluate(() => window.__idleAt.join(',')); }
    } catch (e) { res = { fullMs: Infinity, frozenMs: Infinity, longestMs: Infinity, error: String(e.message).slice(0, 120) }; }
    res.rung = r; res.errs = errs.slice(0, 3); out.push(res);
    const bad = Object.keys(BUDGET).filter(k => !(res[k] <= BUDGET[k])); if (IDLE && res.idleRedraws) bad.push('idleRedraws');
    if (bad.length) over.push(r + ': ' + bad.map(k => k === 'idleRedraws' ? 'My Pets redrawn ' + res[k] + ' times in ' + IDLE / 1000 + ' s with nothing new' : k + ' ' + res[k] + ' > ' + BUDGET[k]).join(', '));
    console.log((bad.length ? 'OVER ' : 'ok   ') + r.padEnd(8) + ' ' + (res.mine || 0).toLocaleString('en-US') + ' pets · all in ' + (res.fullMs / 1000).toFixed(1) + ' s · frozen ' + (res.frozenMs / 1000).toFixed(1) + ' s in ' + res.freezes + ' freezes · longest ' + res.longestMs + ' ms (CPU ' + CPU + 'x)' + (IDLE ? ' · idle redraws ' + res.idleRedraws + (res.idleRedraws ? ' (at ' + res.idleAt + ' s)' : '') : '') + (res.error ? ' · ' + res.error : '') + (errs.length ? ' · page errors: ' + errs.join(' | ') : ''));
    await cx.close();
  }
  await browser.close();
  if (opt('--json')) { fs.mkdirSync(path.dirname(path.resolve(opt('--json'))), { recursive: true }); } if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ budget: BUDGET, cpu: CPU, out }, null, 1));
  if (over.length) { console.log('\nBig wallets load too slowly at phone speed:\n  ' + over.join('\n  ') + '\nBudget at ' + CPU + 'x: ' + JSON.stringify(BUDGET)); process.exit(1); }
  console.log('big-wallet load: all within budget ' + JSON.stringify(BUDGET));
})().catch(e => { console.error(e); process.exit(1); });
