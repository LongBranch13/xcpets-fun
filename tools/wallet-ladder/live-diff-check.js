#!/usr/bin/env node
/* Live block on a big wallet (Dec 3 2026, G Money 30k pets: 'the page keeps hanging'): on the local rig (tools/layout-check/rig.js), opens a
 * page view-only as a wallet, slows the CPU 4x and feeds it three live diffs (V2Split._takeMine, the /xp/v1/mine path) that change 8 of its pets,
 * then one that moves gear (must take the full rebuild). Fails when an in-place diff takes over 300 ms or the pets are not updated in place.
 *   node tools/wallet-ladder/live-diff-check.js <addr> [port 8080] [sync-port 8125] [page cemetery.html] */
const { chromium } = require('playwright'); let bad = 0;
const [,, me, port = '8080', sport = '8125', page = 'cemetery.html'] = process.argv;
(async () => {
  const b = await chromium.launch(); const cx = await b.newContext({ viewport: { width: 1350, height: 900 } });
  await cx.addInitScript(o => { localStorage.setItem('xcpets-v2-me', o.me); localStorage.setItem('xcpets-sync', 'http://127.0.0.1:' + o.sport);
    ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip', 'xcpets-cemhow-seen'].forEach(k => localStorage.setItem(k, '1'));
    window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} }, { me, sport });
  const pg = await cx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await pg.goto('http://127.0.0.1:' + port + '/' + page, { timeout: 0 });
  await pg.waitForFunction(() => { try { const w = V2Mock.world(); return w && w._view && w._full; } catch (e) { return false; } }, null, { timeout: 600000, polling: 1000 });
  await pg.waitForTimeout(20000);
  const cdp = await cx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (let k = 0; k < 4; k++) { if (k === 3) await pg.evaluate(() => { window.__FORCE = 1; });
    const r = await pg.evaluate(() => { const w = V2Mock.world(), me = localStorage.getItem('xcpets-v2-me'); const mine = w.pets.filter(p => p.owner === me).slice(0, 8);
      const before = w, obj = mine[0], gear = Object.keys(w.items).length;
      const diff = mine.map(p => { const c = {}; Object.keys(p).forEach(k => { if (k !== 'worn') c[k] = p[k]; }); c.worn = window.__FORCE ? [{ gid: 'zz' + Math.random() }] : (p.worn || []).map(g => ({ gid: g.gid })); c.name = (p.name || '') + '·'; return c; });
      window.__lt.length = 0; const t0 = performance.now(); V2Split._takeMine({ mode: 'diff', pets: diff, total: diff.length, last: true, fights: [] }); const t1 = performance.now();
      const w2 = V2Mock.world(); return { ms: Math.round(t1 - t0), inPlace: V2Split._inPlaceN ? V2Split._inPlaceN() : -1, same: w2 === before, sameObj: w2.byId[obj.id] === obj, renamed: /·$/.test(w2.byId[obj.id].name), worn: (w2.byId[obj.id].worn || []).length === (obj.worn || []).length, gear: Object.keys(w2.items).length === gear, n: w2.pets.length }; });
    await pg.waitForTimeout(4000);
    const lt = await pg.evaluate(() => window.__lt.slice().sort((a, b) => b - a).slice(0, 5));
    console.log('diff', k, JSON.stringify(r), 'longtasks after', JSON.stringify(lt)); if (k < 3 && !(r.same && r.sameObj && r.renamed && r.worn && r.gear && r.ms < 300)) bad++; if (k === 3 && !(r.renamed && !r.same)) bad++;
  }
  console.log('errors', errs.join(' | ') || 'none'); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
