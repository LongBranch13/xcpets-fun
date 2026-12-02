#!/usr/bin/env node
/* Cemetery tap check on the owner's wallet (Dec 2 2026, Jake: "pet cemetery is still freezing for me. its unplayable").
 * Opens cemetery.html VIEW-ONLY (nothing can be signed) as the ladder's wallets (default: the owner's own wallet, ~4,800 pets and 4,556
 * on-chain discards) on the local rig (tools/layout-check/rig.js), in two ways a real page can end up:
 *   fast   the published world (the normal load),
 *   whole  every pet of the game rebuilt on this device (?split=0: what a page falls back to when the game server is down or behind,
 *          and what the cemetery does when its grave list does not answer). That is ~242,000 pets, where any code that walks every
 *          pet in a tap turns into a freeze of seconds.
 * When the page has settled it slows the CPU 4x (a laptop / phone) and presses what a player presses: three graves, every quick sort,
 * the next page, a search, every door, the altar and a level chip. Fails when one press freezes the page longer than BUDGET.
 * Measured on the rig at 4x, whole game: tapping a grave froze 5,377 ms before (PetScore graded every pet in one go), 474 ms after.
 * Also presses every "Legendary" chip (Jake Dec 2 2026: "I tapped legendary"): grave list rarity, altar filter, halo / feed sheets. The
 * whole-game run then caught a 9,679 ms freeze on any press: the snapshot recheck worker posted the whole world back (fixed: idbOnly).
 *   node tools/wallet-ladder/cemetery-check.js [--rungs owner] [--modes fast,whole] [--cpu 4] [--why (CPU profile of each slow press)] [--json out.json]
 * Workflow wallet-ladder, job 'cemetery'. */
'use strict';
const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const BASE = opt('--base', 'http://127.0.0.1:8080').replace(/\/+$/, ''), SYNC = opt('--sync', 'http://127.0.0.1:8125');
const CPU = +opt('--cpu', 4), MODES = opt('--modes', 'fast,whole').split(','), WHY = A.includes('--why');
/* at 4x: no single press may freeze the page longer than actionMs (before the Dec 2 fix: 5,377 ms; after: under 500 ms on the rig) */
const BUDGET = { actionMs: 1500 };
const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'ladder.json'), 'utf8'));
function chromium() { for (const p of [process.env.PW, 'playwright', 'playwright-core']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }
const INIT = (o) => {
  try {
    localStorage.setItem('xcpets-v2-me', o.me); localStorage.setItem('xcpets-sync', o.sync);
    ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1'));
  } catch (e) {}
  const lt = window.__lt = [];
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) lt.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
};
/* the presses: [name, function run in the page, wait after (ms)] */
const click = sel => { const e = document.querySelector(sel); if (!e) return 'none'; e.click(); return 'ok'; };
function presses(tombs, doors) {
  const P = tombs.map(id => ['tap grave ' + id, click, '#' + id, 2500]);
  ['cemPower', 'cemRarest', 'cemEasiest', 'cemFresh', 'cemOpen', 'cemMine'].forEach(q => P.push(['quick ' + q, click, '#' + q, 3000]));
  P.push(['next page', click, '[data-pg="next"]', 3000]);
  P.push(['search pepe', () => { const i = document.getElementById('cemFind'); if (!i) return 'none'; i.value = 'pepe'; document.getElementById('cemGo').click(); return 'ok'; }, null, 3000]);
  doors.forEach(d => P.push(['door ' + d, click, '[data-door="' + d + '"]', 3000]));
  P.push(['open the altar', () => { V2CemeteryScene._state().openAltar(); return 'ok'; }, null, 8000]);
  /* Dec 2 2026, Jake: "I tapped legendary": the 'what goes in' chips of the altar and of the halo / feed sheets */
  const pick = (v) => { const e = document.getElementById('cemTier'); if (!e) return 'none'; e.value = v; if (e.onchange) e.onchange.call(e); else e.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; };
  ['3', '2', ''].forEach(v => P.push(['rarity ' + (v || 'all'), pick, v, 3000]));
  ['all', '3', '2', '0'].forEach(f => P.push(['altar filter ' + f, click, '.alt-filt [data-f="' + f + '"]', 3000]));
  P.push(['altar level chip', () => { const L = [...document.querySelectorAll('#altQChips [data-qn]')], b = L[L.length - 1]; if (!b) return 'none'; b.click(); return 'ok'; }, null, 3000]);
  [['rpl', 'halo sheet'], ['zfeed', 'feed sheet']].forEach(([k, nm]) => {
    P.push(['open ' + nm, (k) => { const b = document.querySelector('[data-zsac="' + k + '"]'); if (!b) return 'none'; b.click(); return 'ok'; }, k, 4000]);
    ['3', '2', 'all'].forEach(f => P.push([nm + ' chip ' + f, click, '#cemSac [data-k="' + f + '"]', 3000]));
    P.push(['close ' + nm, () => { const x = document.querySelector('#cemSac .csac-x'); if (!x) return 'none'; x.click(); return 'ok'; }, null, 1000]);
  });
  return P;
}
/* --why: the JS that ran longest (inclusive) while a press was measured */
function topOf(p) { const byId = {}, parent = {}; p.nodes.forEach(n => { byId[n.id] = n; (n.children || []).forEach(c => { parent[c] = n.id; }); }); const incl = {};
  for (let i = 0; i < p.samples.length; i++) { const d = (p.timeDeltas[i + 1] || 0) / 1000; const seen = new Set(); let c = p.samples[i];
    while (c != null) { const f = byId[c].callFrame, k = (f.functionName || '(anon)') + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.lineNumber + 1); if (!seen.has(k)) { seen.add(k); incl[k] = (incl[k] || 0) + d; } c = parent[c]; } }
  return Object.entries(incl).filter(([k]) => !/^\((root|program|idle|garbage)|evaluate|^\(anon\) :/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => '        ' + v.toFixed(0).padStart(6) + ' ms  ' + k).join('\n'); }
(async () => {
  const rungs = opt('--rungs', 'owner').split(',').filter(r => L.rungs[r]);
  const browser = await chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const out = [], over = [];
  for (const r of rungs) for (const mode of MODES) {
    const me = L.rungs[r].addr, cx = await browser.newContext({ viewport: { width: 1350, height: 900 } });
    await cx.addInitScript(INIT, { me, sync: SYNC });
    const pg = await cx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 160)));
    const cdp = await cx.newCDPSession(pg), t0 = Date.now();
    await pg.goto(BASE + '/cemetery.html' + (mode === 'whole' ? '?split=0' : ''), { waitUntil: 'domcontentloaded', timeout: 120000 });
    try { await pg.waitForFunction(() => window.__cemV2 && window.__cemV2.n > 0, null, { timeout: 900000, polling: 1000 }); }
    catch (e) { over.push(r + ' ' + mode + ': the cemetery never listed its graves'); out.push({ rung: r, mode, ready: false }); await cx.close(); continue; }
    const readyS = Math.round((Date.now() - t0) / 1000);
    await pg.waitForTimeout(15000); /* let the wallet's pages and the zombies arrive */
    const pets = await pg.evaluate(() => { try { return V2Mock.world().pets.length; } catch (e) { return -1; } });
    if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    const tombs = await pg.evaluate(() => [...document.querySelectorAll('.tomb')].slice(0, 3).map(t => t.id));
    const doors = await pg.evaluate(() => [...new Set([...document.querySelectorAll('[data-door]')].map(d => d.getAttribute('data-door')))]);
    const rows = [];
    if (WHY) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); }
    for (const [name, fn, arg, wait] of presses(tombs, doors)) {
      await pg.evaluate(() => { window.__lt.length = 0; });
      if (WHY) await cdp.send('Profiler.start');
      const s = Date.now(); let res;
      try { res = await Promise.race([pg.evaluate(fn, arg), new Promise((_, j) => setTimeout(() => j(new Error('no answer in 60 s')), 60000))]); } catch (e) { res = 'ERR ' + e.message; }
      const answer = Date.now() - s; await pg.waitForTimeout(wait);
      const lt = await pg.evaluate(() => window.__lt.slice()), longest = Math.max(answer > 1000 ? answer : 0, 0, ...lt), total = lt.reduce((a, x) => a + x, 0);
      rows.push({ name, res, longest, total });
      if (WHY) { const { profile } = await cdp.send('Profiler.stop'); if (longest > 300) rows[rows.length - 1].why = topOf(profile); }
      if (longest > BUDGET.actionMs) over.push(r + ' ' + mode + ': "' + name + '" froze the page ' + longest + ' ms (budget ' + BUDGET.actionMs + ' ms at ' + CPU + 'x)');
    }
    if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    errs.forEach(e => over.push(r + ' ' + mode + ': script error ' + e));
    console.log('\n' + r + ' (' + me.slice(0, 10) + '…) ' + mode + ': graves listed after ' + readyS + ' s, ' + pets + ' pets in the page; presses at ' + CPU + 'x CPU:');
    rows.forEach(x => console.log('  ' + x.name.padEnd(26) + ' longest freeze ' + String(x.longest).padStart(6) + ' ms   blocked ' + String(x.total).padStart(6) + ' ms' + (x.res !== 'ok' ? '   (' + x.res + ')' : '') + (x.why ? '\n' + x.why : '')));
    out.push({ rung: r, mode, readyS, pets, rows });
    await cx.close();
  }
  await browser.close();
  const J = opt('--json', ''); if (J) { fs.mkdirSync(path.dirname(path.resolve(J)), { recursive: true }); fs.writeFileSync(J, JSON.stringify({ budget: BUDGET, cpu: CPU, out, over }, null, 1)); }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Cemetery presses at ' + CPU + 'x CPU\n\n' + out.map(o => '**' + o.rung + ' / ' + o.mode + '** (' + (o.pets || '?') + ' pets in the page)\n\n| press | longest freeze | blocked |\n|---|---|---|\n' + (o.rows || []).map(x => '| ' + x.name + ' | ' + x.longest + ' ms | ' + x.total + ' ms |').join('\n')).join('\n\n') + '\n\n' + (over.length ? over.map(x => '- ❌ ' + x).join('\n') : '✅ every press under ' + BUDGET.actionMs + ' ms') + '\n');
  if (over.length) { console.log('\nOVER BUDGET:\n  ' + over.join('\n  ')); process.exit(1); }
  console.log('\nok: every press under ' + BUDGET.actionMs + ' ms');
})().catch(e => { console.error(e); process.exit(1); });
