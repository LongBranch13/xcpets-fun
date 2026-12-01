#!/usr/bin/env node
/* Cemetery raise probe (Nov 30 2026, Jake: "Page Unresponsive" after the Legendary filter and 3 taps on the raise screen).
 * Opens the LIVE cemetery view-only as a wallet (localStorage xcpets-v2-me; nothing signed), opens the altar, presses a filter, taps pets,
 * then watches the page for a while and prints every long task with the JS that ran in it (CPU profile). Runs on GitHub (the cloud sandbox
 * can't reach xcpets.fun). Workflow: cemprobe.
 *   node tools/cemprobe/run.js [--base https://xcpets.fun] [--wallet ADDR] [--filter 3] [--taps 3] [--watch 90] [--cpu 1] [--browser-discards N] [--dpr 1] [--slide 'To Dread'|last-1 (Grinder path; use --taps 0)] */
'use strict';
const fs = require('fs');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const BASE = opt('--base', 'https://xcpets.fun').replace(/\/+$/, ''), ME = opt('--wallet', 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4');
const FULL = A.includes('--wait-full'), FILT = opt('--filter', '3'), TAPS = +opt('--taps', 3), WATCH = +opt('--watch', 90), CPU = +opt('--cpu', 1), SEED = +opt('--browser-discards', 0), DPR = +opt('--dpr', 1), SLIDE = opt('--slide', '');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }
const out = []; const log = (...a) => { const s = a.join(' '); out.push(s); console.log(s); };
function topOf(profile, from, to) { /* JS self + inclusive time for samples between from..to (profile microseconds) */
  const byId = {}, parent = {}; profile.nodes.forEach(n => { byId[n.id] = n; (n.children || []).forEach(c => { parent[c] = n.id; }); });
  const self = {}, incl = {}; let t = profile.startTime;
  for (let i = 0; i < profile.samples.length; i++) { t += profile.timeDeltas[i] || 0; if (t < from || t > to) continue; const d = (profile.timeDeltas[i + 1] || 0) / 1000; const n = byId[profile.samples[i]]; if (!n) continue;
    const key = x => (x.callFrame.functionName || '(anon)') + ' ' + x.callFrame.url.split('/').pop().split('?')[0] + ':' + (x.callFrame.lineNumber + 1);
    self[key(n)] = (self[key(n)] || 0) + d; const seen = new Set(); let c = n.id; while (c != null) { const k = key(byId[c]); if (!seen.has(k)) { seen.add(k); incl[k] = (incl[k] || 0) + d; } c = parent[c]; } }
  const top = (o, n) => Object.entries(o).filter(([k]) => !/^\((root|program|idle)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => '    ' + v.toFixed(0).padStart(6) + ' ms  ' + k).join('\n');
  return 'self:\n' + top(self, 15) + '\ninclusive:\n' + top(incl, 30); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || (fs.existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : undefined), args: ['--no-sandbox', '--enable-precise-memory-info'] });
  const cx = await br.newContext({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: DPR });
  await cx.addInitScript(a => { try { localStorage.setItem('xcpets-v2-me', a); localStorage.setItem('xcpets-tut-coach-skip', '1'); } catch (e) {}
    const L = window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) L.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} }, ME);
  const pg = await cx.newPage(); pg.on('pageerror', e => log('pageerror', String(e).slice(0, 200)));
  pg.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') { const t = m.text(); if (!/Failed to load resource/.test(t)) log('console.' + m.type(), t.slice(0, 200)); } });
  const cdp = await cx.newCDPSession(pg); if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  async function open() {
    await pg.goto(BASE + '/cemetery.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await pg.waitForFunction(() => window.__cemV2 && window.__cemV2.n > 0 && window.V2CemeteryScene, null, { timeout: 600000, polling: 500 });
    log(at(), 'cemetery ready', JSON.stringify(await pg.evaluate(() => window.__cemV2)));
    const s = Date.now(); let n = 0;
    while (Date.now() - s < 600000) { const q = Date.now();
      const r = await Promise.race([pg.evaluate(() => { const A = window.V2CemeteryAltar && V2CemeteryAltar._state(); if (A && A.mine && !A.loading && document.querySelector('#altTiles')) return 'open'; V2CemeteryScene._state().openAltar(); return 'asked'; }).catch(e => 'err ' + e.message), new Promise(r => setTimeout(() => r('frozen'), 20000))]);
      if (r === 'open') break; if (r !== 'asked' || Date.now() - q > 2000 || ++n % 10 === 0) log(at(), 'opening altar:', r, (Date.now() - q) + ' ms'); await pg.waitForTimeout(3000); }
  }
  await open();
  if (SEED) { const n = await pg.evaluate(([a, n]) => { const w = V2CemeteryAltar._state().ctx.w, ids = V2Own.ownerPets(w, a).filter(p => V2Own.isLiving(p, a, { zombies: false }) && !V2Own.onChain(p, a)).slice(0, n).map(p => p.id); localStorage.setItem('xcpets-hidden-mainnet-' + a, JSON.stringify(ids)); return ids.length; }, [ME, SEED]); log('seeded browser discards', n); await open(); }
  if (FULL) { const s = Date.now(); let last = '';
    while (Date.now() - s < 900000) { const r = await Promise.race([pg.evaluate(() => { const A = V2CemeteryAltar._state(), w = A.ctx.w, M = window.V2Mock && V2Mock.world ? V2Mock.world() : null; return { full: !!(M && M._full), pets: M ? M.pets.length : 0, altPets: w.pets.length, mine: A.mine.length, ok: A.mine.filter(p => !p.why).length }; }), new Promise(r => setTimeout(() => r({ frozen: true }), 30000))]);
      const k = JSON.stringify(r); if (k !== last) { log(at(), 'loading', k); last = k; } if (r.full) break; await pg.waitForTimeout(3000); }
    await pg.waitForTimeout(5000); }
  const info = await pg.evaluate(() => { const A = V2CemeteryAltar._state(), w = A.ctx.w, S = window.V2Mock && V2Mock.state ? V2Mock.state() : {}; let h = null; try { h = performance.memory.usedJSHeapSize / 1e6 | 0; } catch (e) {}
    return { grave: A.grave && A.grave.id, mine: A.mine.length, ok: A.mine.filter(p => !p.why).length, pets: w.pets.length, tip: w.tip, full: !!w._full, rows: (S.rows || []).length, mempool: (S.mempool || []).length, verified: !!S.verified, heapMB: h }; });
  log(at(), 'altar open', JSON.stringify(info));
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
  const p0 = await pg.evaluate(() => { window.__lt.length = 0; return performance.now(); });
  await pg.evaluate(f => { const b = document.querySelector('.alt-filt [data-f="' + f + '"]'); if (b) b.click(); }, FILT); await pg.waitForTimeout(600);
  if (SLIDE) { /* Grinder-style path (Dec 1 2026, Jake froze after PR 389): press a level chip, then SACRIFICE, accept the special-pets check, reach step 2 */
    const step = async (name, fn) => { const s = Date.now(); let r; try { r = await Promise.race([pg.evaluate(fn), new Promise((_, j) => setTimeout(() => j(new Error('frozen')), 60000))]); } catch (e) { r = 'ERR ' + e.message; } log(at(), name, JSON.stringify(r), (Date.now() - s) + ' ms'); await pg.waitForTimeout(2500); };
    await step('chips', () => [...document.querySelectorAll('#altQChips [data-qn]')].map(b => b.textContent.trim()));
    await step('press chip ' + SLIDE, k => { const L = [...document.querySelectorAll('#altQChips [data-qn]')], b = k === 'last-1' ? L[Math.max(0, L.length - 2)] : L.find(x => x.textContent.indexOf(k) === 0) || L[L.length - 1]; if (!b) return 'no chip'; b.click(); return b.textContent.trim(); });
    await step('cost', () => (document.getElementById('altQCost') || {}).textContent);
    await step('drag slider', () => { const r = document.getElementById('altQN'); if (!r) return 'none'; r.value = Math.max(1, (+r.value) - 3); r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); return r.value; });
    await step('cost2', () => (document.getElementById('altQCost') || {}).textContent);
    await step('SACRIFICE', () => { const b = document.getElementById('altQGo'); if (!b || b.disabled) return 'disabled'; b.click(); return b.textContent; });
    await step('guard', () => { const t = document.querySelector('.sg-bg'); if (!t) return 'no guard'; const c = t.querySelector('#sgSure'); c.checked = true; c.onchange(); t.querySelector('[data-sg=all]').click(); return 'accepted'; });
    await pg.waitForTimeout(5000);
    await step('step', () => ({ step: V2CemeteryAltar._state().step, sum: (document.getElementById('altSum') || {}).textContent, info: (document.getElementById('altHoldInfo') || {}).textContent }));
  }
  for (let i = 0; i < TAPS; i++) { const s = Date.now();
    const el = await pg.$('#altTiles .alt-tile:not(.on):not(.myth) .alt-tn'); if (!el) { log('no tile to tap'); break; }
    await el.scrollIntoViewIfNeeded().catch(() => {}); const bb = await el.boundingBox(); if (bb) await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    log(at(), 'tap', i + 1, (Date.now() - s) + ' ms'); await pg.waitForTimeout(400); }
  const marks = [];
  for (let k = 0; k < WATCH; k += 5) { const s = Date.now(); let r = null; try { r = await Promise.race([pg.evaluate(() => { const A = V2CemeteryAltar._state(), M = window.V2Mock && V2Mock.world ? V2Mock.world() : null; return { sum: (document.getElementById('altSum') || {}).textContent, n: A.offered.length, tip: A.ctx.w.tip, lt: window.__lt.length, mine: A.mine.length, altPets: A.ctx.w.pets.length, pets: M ? M.pets.length : 0, full: !!(M && M._full) }; }), new Promise((_, j) => setTimeout(() => j(new Error('frozen')), 20000))]); } catch (e) { r = { frozen: Date.now() - s }; }
    marks.push(r); log(at(), 'watch', JSON.stringify(r), 'answered in', (Date.now() - s) + ' ms'); await pg.waitForTimeout(5000); }
  const lt = await pg.evaluate(() => window.__lt.slice()); const { profile } = await cdp.send('Profiler.stop');
  const big = lt.filter(x => x[1] >= 200); log('long tasks >= 200 ms:', JSON.stringify(big), '| all long tasks total', lt.reduce((a, x) => a + x[1], 0), 'ms in', lt.length);
  const us = ms => profile.startTime + (ms - p0) * 1000; /* the profile starts about when p0 was read: page ms -> profile microseconds */
  big.sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(x => { log('\n--- long task at ' + x[0] + ' ms, ' + x[1] + ' ms ---'); log(topOf(profile, us(x[0]) - 50e3, us(x[0] + x[1]) + 50e3)); });
  log('\n--- whole watch window ---'); log(topOf(profile, -Infinity, Infinity));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '```\n' + out.join('\n') + '\n```\n');
  await br.close();
})().catch(e => { console.error(e); process.exit(1); });
