#!/usr/bin/env node
/* Lean Cemetery live probe (Dec 6 2026, after the game server update for the lean page). Opens the LIVE cemetery-lean.html view-only as a
 * wallet (localStorage xcpets-v2-me; nothing can be signed), waits for the crypt and the grave list from the game server, opens the first
 * raisable grave, presses the best-value pick, opens the burn sheet (the server's plan + cost) and closes it again, then watches the page.
 * Prints the server answers it saw, every long task, page errors, and saves screenshots. Runs on GitHub (the cloud sandbox can't reach
 * xcpets.fun). Workflow: cemprobe (mode lean).
 *   node tools/cemprobe/lean.js [--base https://xcpets.fun] [--wallet ADDR] [--cpu 1] [--watch 30] [--shots DIR] */
'use strict';
const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const BASE = opt('--base', 'https://xcpets.fun').replace(/\/+$/, ''), ME = opt('--wallet', 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4');
const CPU = +opt('--cpu', 1), WATCH = +opt('--watch', 30), SHOTS = opt('--shots', 'cemprobe-lean');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }
let bad = 0; const log = (...a) => console.log(a.join(' ')), fail = (...a) => { bad++; log('FAIL', ...a); };
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const br = await chromium.launch({ executablePath: process.env.CHROME || (fs.existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined), args: ['--no-sandbox'] });
  const cx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await cx.addInitScript(a => { try { localStorage.setItem('xcpets-v2-me', a); localStorage.setItem('xcpets-tut-coach-skip', '1'); } catch (e) {}
    const L = window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) L.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} }, ME);
  const pg = await cx.newPage(), t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  pg.on('pageerror', e => fail('pageerror', String(e).slice(0, 200)));
  pg.on('framenavigated', f => { if (f === pg.mainFrame()) log(at(), 'page load', f.url().replace(/^https:\/\/[^/]+/, '')); });
  pg.on('console', m => { if (/start|reload|heal/i.test(m.text())) log(at(), 'console', m.text().slice(0, 160)); });
  pg.on('response', r => { const u = r.url(); if (/\/xp\/v1\/(place|check|graves)/.test(u)) log(at(), r.status(), u.replace(/me=[^&]+/, 'me=<w>').replace(/^https:\/\/[^/]+/, '').slice(0, 140)); if (/\/xp\/v1\//.test(u) && r.status() >= 400 && !/\/live/.test(u)) fail('server', r.status(), u.replace(/me=[^&]+/, 'me=<w>').slice(0, 140)); });
  const cdp = await cx.newCDPSession(pg); if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await pg.goto(BASE + '/cemetery-lean.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  /* the list can be read twice at start (a block landing): wait until it has stayed on screen for 3 s */
  try { await pg.waitForSelector('#clGraves [data-g]', { timeout: 120000 }); log(at(), 'grave list shown'); await pg.waitForTimeout(3000); await pg.waitForSelector('#clGraves [data-g]', { timeout: 60000 }); } catch (e) { fail('no grave list in 120 s:', (await pg.textContent('#clMain').catch(() => '')).slice(0, 300)); }
  log(at(), 'crypt:', ((await pg.textContent('#clCrypt').catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 200));
  await pg.screenshot({ path: path.join(SHOTS, '1-home.png') });
  /* the first grave that is not locked */
  const ids = await pg.$$eval('#clGraves [data-g]', els => els.slice(0, 12).map(e => e.getAttribute('data-g')));
  let opened = null;
  for (const id of ids) { await pg.evaluate(g => { location.hash = 'g=' + g; }, id);
    try { await pg.waitForSelector('#clRaise, .cl-closed', { timeout: 60000 }); } catch (e) { fail('grave #' + id + ' did not open'); continue; }
    if (await pg.$('#clRaise')) { opened = id; break; } }
  if (!opened) fail('no raisable grave among', ids.join(','));
  else { log(at(), 'grave #' + opened + ' open:', ((await pg.textContent('.cl-raise').catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 260));
    await pg.screenshot({ path: path.join(SHOTS, '2-grave.png') });
    /* a confirmed moment plays over the page (js/v2-cem-anim.js, "Tap to skip"); a fresh browser sees the last ~3 days of them in a row.
     * Tap through them like a player before pressing anything (Dec 7 2026: the probe waited 20 s behind a Mythic meal and failed). */
    const skipMoments = async () => { for (let k = 0; k < 40; k++) { const ov = await pg.$('.ca-ov'); if (!ov) return; log(at(), 'skipped a moment:', String((await ov.textContent().catch(() => '')) || '').split(/\s+/).join(' ').slice(0, 70)); await ov.click({ timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(600); } };
    const tap = async (sel, nth) => { await skipMoments(); const els = await pg.$$(sel), el = els[Math.min(nth || 0, els.length - 1)]; if (!el) { fail('nothing to press:', sel); return false; }
      const t = Date.now(); try { await el.click({ timeout: 20000 }); log(at(), 'pressed', sel, (Date.now() - t) + ' ms'); return true; }
      catch (e) { const who = await el.evaluate(x => { const r = x.getBoundingClientRect(), o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return x.outerHTML.slice(0, 80) + ' | at its centre: ' + (o ? o.tagName + '#' + o.id + '.' + o.className + ' ' + (o.textContent || '').slice(0, 60) : 'nothing') + ' | box ' + [r.left, r.top, r.width, r.height].map(Math.round); });
        const lt = await pg.evaluate(() => (window.__lt || []).slice(-8)); fail('could not press', sel, 'in 20 s:', who, '| last long tasks', JSON.stringify(lt)); await pg.screenshot({ path: path.join(SHOTS, 'press-fail.png') }); return false; } };
    await tap('[data-pre]', 2); await pg.waitForTimeout(1500);
    log(at(), 'button:', ((await pg.textContent('#clRaise')) || '').trim());
    if (await tap('#clRaise')) try { await pg.waitForSelector('#clSheetT', { timeout: 60000 }); await pg.waitForTimeout(4000); log(at(), 'sheet:', ((await pg.textContent('.cl-sheet-card')) || '').replace(/\s+/g, ' ').slice(0, 300)); await pg.screenshot({ path: path.join(SHOTS, '3-sheet.png') }); await pg.click('#clNo'); }
    catch (e) { fail('burn sheet did not open:', ((await pg.textContent('#clMain').catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 200)); } }
  await pg.waitForTimeout(WATCH * 1000);
  const lt = await pg.evaluate(() => window.__lt || []), big = lt.filter(x => x[1] >= 1000);
  log(at(), 'long tasks:', lt.length, 'max', Math.max(0, ...lt.map(x => x[1])), 'ms', big.length ? '(1 s+: ' + big.map(x => x[1]).join(', ') + ')' : '');
  if (big.length) fail('a long task of 1 s or more');
  await br.close();
  log(bad ? bad + ' problem(s)' : 'lean cemetery ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
