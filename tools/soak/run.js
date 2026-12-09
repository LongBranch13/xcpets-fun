#!/usr/bin/env node
/* Soak (Dec 3 2026, replay-every-audit thread; Jake: "what else have we missed"). Players leave a tab open for hours: across deploys, new
 * blocks, server rebuilds and live diffs. No robot did that: they all open a fresh page, look for a minute and close it. This one opens the
 * LIVE site view-only (localStorage xcpets-v2-me, no wallet, nothing signed) as real big wallets on a phone viewport and leaves the tabs
 * open for --hours, and once a minute writes down what a player would see next to the truth:
 *   page block vs the game server's tip (latest.json / health) vs Bitcoin's tip (mempool.space), the status line text, the longest main-thread
 *   freeze, page errors, heap, DOM size, and whether the site deployed new scripts the tab is still not running.
 * It FAILS on: a freeze over --budget ms; a tab whose block falls 8+ behind the server for 15+ min (stuck); a status line that says
 * "Up to date" / "Live" while the page is 4+ blocks behind Bitcoin for 15+ min (a label that lies); a deploy the tab never notices in
 * 30 min (stale code); heap growing 3x; repeated page errors.
 *   node tools/soak/run.js [--hours 5] [--wallets a,b] [--pages play.html,cemetery.html] [--cpu 1] [--budget 1000] [--out out]
 * Workflow: soak (run by hand). Read-only. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 && A[i + 1] != null ? A[i + 1] : d; };
const SITE = opt('--site', 'https://xcpets.fun'), NODE = opt('--node', 'https://node.xcpets.fun'), MEMPOOL = 'https://mempool.space/api';
const HOURS = +opt('--hours', 5), CPU = +opt('--cpu', 1), BUDGET = +opt('--budget', CPU > 1 ? 1000 : 400), OUT = opt('--out', 'out');
const WALLETS = opt('--wallets', 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q,bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd').split(',').filter(Boolean);
const PAGES = opt('--pages', 'play.html,cemetery.html').split(',').filter(Boolean);
const STEP_MS = 60000, STUCK_MIN = 15, LIE_MIN = 15, STALE_MIN = 30;

async function j(url, as) { try { const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'cb=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; return as === 'text' ? await r.text() : await r.json(); } catch (e) { return null; } }
/* the newest script tokens the site serves for a page: a changed token = a deploy the open tab should pick up */
async function tokens(page) { const h = await j(SITE + '/' + page, 'text'); if (!h) return null; const m = {}; h.replace(/src="(js\/[^"?]+)\?v=([^"&]+)"/g, (_, f, v) => { m[f] = v; }); return m; }

const INIT = (me) => { try { localStorage.setItem('xcpets-v2-me', me); ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}
  window.__soak = { long: [], errs: [] };
  try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__soak.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); } catch (e) {} };
const SAMPLE = () => { const S = (() => { try { return window.V2Mock && V2Mock.state ? V2Mock.state() : {}; } catch (e) { return {}; } })(), L = window.__soak.long.splice(0);
  const st = document.getElementById('statusLine'), line = (st && st.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const loaded = {}; document.querySelectorAll('script[src]').forEach(s => { const m = /(js\/[^?]+)\?v=([^&]+)/.exec(s.getAttribute('src') || ''); if (m) loaded[m[1]] = m[2]; });
  /* Dec 9 2026: why a tab stays on its block (the live answer, the server's tip as the page knows it, a hidden tab) */
  let lv = null; try { const X = window.V2Split; if (X && X.liveStat) { const q = X.liveStat(); lv = { asked: q.asked, used: q.used, last: q.last, pushes: q.pushes, stream: q.stream, health: X.healthTip ? +X.healthTip() || 0 : 0, held: X._live && X._live.held ? X._live.held() : 0 }; } } catch (e) { lv = { err: String(e.message || e).slice(0, 80) }; }
  return { lv, hidden: document.hidden, tip: S.tip || 0, chainTip: S.chainTip || 0, liveTip: S.liveTip || 0, view: !!S.view, verified: !!S.verified, line, longest: Math.max(0, ...L.map(x => x[1])), longN: L.filter(x => x[1] > 200).length,
    heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0, dom: document.getElementsByTagName('*').length, loaded }; };

(async () => {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/google/chrome/chrome', headless: true, args: ['--no-sandbox', '--enable-precise-memory-info'] });
  fs.mkdirSync(OUT, { recursive: true });
  const tabs = [];
  for (const me of WALLETS) for (const page of PAGES) {
    const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await cx.addInitScript(INIT, me);
    const pg = await cx.newPage(), t = { me: me.slice(0, 8) + '…' + me.slice(-4), page, pg, errs: [], rows: [], fail: [], first: null };
    pg.on('pageerror', e => t.errs.push(String(e.message || e).split('\n')[0].slice(0, 160)));
    if (CPU > 1) { try { const s = await cx.newCDPSession(pg); await s.send('Emulation.setCPUThrottlingRate', { rate: CPU }); } catch (e) {} }
    try { await pg.goto(SITE + '/' + page, { waitUntil: 'domcontentloaded', timeout: 120000 }); } catch (e) { t.fail.push('load: ' + String(e.message || e).slice(0, 120)); }
    tabs.push(t);
  }
  const end = Date.now() + HOURS * 3600e3, served = {}, deployAt = {};
  let n = 0;
  while (Date.now() < end) {
    await new Promise(r => setTimeout(r, STEP_MS)); n++;
    const [latest, health, btc] = await Promise.all([j(NODE + '/xp/v1/world/latest.json'), j(NODE + '/xp/v1/health'), j(MEMPOOL + '/blocks/tip/height', 'text')]);
    const srv = Math.max(latest && latest.tip || 0, health && (health.tip || health.coreHeight) || 0), real = parseInt(btc, 10) || 0, now = Date.now();
    if (n % 5 === 1) for (const page of PAGES) { const tk = await tokens(page); if (tk) { if (served[page] && JSON.stringify(tk) !== JSON.stringify(served[page])) deployAt[page] = deployAt[page] || now; served[page] = tk; } }
    for (const t of tabs) {
      let s; try { s = await t.pg.evaluate(SAMPLE); } catch (e) { s = { dead: String(e.message || e).slice(0, 100) }; }
      const row = Object.assign({ at: new Date(now).toISOString(), srv, real, rsig: latest && latest.rsig ? latest.rsig.slice(0, 8) : '' }, s); delete row.loaded; t.rows.push(row);
      if (s.dead) { t.fail.push(row.at + ' tab died: ' + s.dead); continue; }
      if (!t.first && s.heap) t.first = s.heap;
      if (s.longest > BUDGET) t.fail.push(row.at + ' froze ' + s.longest + ' ms with nobody tapping (budget ' + BUDGET + ' ms at ' + CPU + 'x CPU)');
      const behindSrv = srv && s.tip ? srv - Math.max(s.tip, s.liveTip) : 0, behindBtc = real && s.tip ? real - Math.max(s.tip, s.liveTip) : 0;
      t.stuckSince = behindSrv >= 8 ? t.stuckSince || now : 0; if (t.stuckSince && now - t.stuckSince >= STUCK_MIN * 60e3 && !t.saidStuck) { t.saidStuck = 1; t.fail.push(row.at + ' stuck: page at block ' + s.tip + ', game server at ' + srv + ' for ' + STUCK_MIN + '+ min'); }
      const green = /Up to date|🟢 Live/.test(s.line || '');
      t.lieSince = green && behindBtc >= 4 ? t.lieSince || now : 0; if (t.lieSince && now - t.lieSince >= LIE_MIN * 60e3 && !t.saidLie) { t.saidLie = 1; t.fail.push(row.at + ' label lies: status says "' + s.line + '" while the page is ' + behindBtc + ' blocks behind Bitcoin (' + real + ')'); }
      const dep = deployAt[t.page], tk = served[t.page];
      if (dep && tk && now - dep >= STALE_MIN * 60e3 && !t.saidStale) { const old = Object.keys(tk).filter(f => s.loaded[f] && s.loaded[f] !== tk[f]);
        if (old.length && !/Update ready/.test(s.line || '')) { t.saidStale = 1; t.fail.push(row.at + ' stale code: the site deployed ' + Math.round((now - dep) / 60e3) + ' min ago and this tab still runs old ' + old.slice(0, 5).join(', ') + (old.length > 5 ? ' +' + (old.length - 5) : '') + ' (no reload, no prompt)'); } }
      if (t.first && s.heap > 3 * t.first && !t.saidHeap) { t.saidHeap = 1; t.fail.push(row.at + ' memory grew ' + t.first + ' -> ' + s.heap + ' MB'); }
    }
    fs.writeFileSync(path.join(OUT, 'soak.json'), JSON.stringify(tabs.map(t => ({ me: t.me, page: t.page, fail: t.fail, errs: t.errs.slice(0, 50), rows: t.rows })), null, 1));
  }
  const md = ['# Soak: ' + HOURS + ' h, ' + tabs.length + ' tabs, ' + CPU + 'x CPU, budget ' + BUDGET + ' ms', ''];
  let bad = 0;
  for (const t of tabs) { const errs = [...new Set(t.errs)]; if (errs.length >= 3) t.fail.push(errs.length + ' different page errors, e.g. ' + errs[0]);
    const worst = Math.max(0, ...t.rows.map(r => r.longest || 0)), last = t.rows[t.rows.length - 1] || {};
    md.push('## ' + t.me + ' ' + t.page + (t.fail.length ? ' ❌' : ' ✅'), 'worst idle freeze ' + worst + ' ms · heap ' + (t.first || 0) + ' -> ' + (last.heap || 0) + ' MB · DOM ' + (last.dom || 0) + ' · last status: ' + (last.line || '-'), '');
    t.fail.forEach(f => md.push('- ' + f)); md.push(''); bad += t.fail.length;
    /* timeline (Dec 9 2026; the report artifact can't always be read): each minute where what the tab knows changed, at most 40 lines */
    const key = r => [r.tip, r.liveTip, r.chainTip, r.srv, r.line, r.hidden, r.lv && r.lv.last, r.lv && r.lv.stream, r.lv && r.lv.health].join('|');
    let prev = '', tl = [];
    t.rows.forEach(r => { const k = key(r); if (k === prev) return; prev = k; const v = r.lv || {};
      tl.push('    ' + r.at.slice(11, 16) + ' page ' + r.tip + ' live ' + r.liveTip + ' btc ' + r.chainTip + ' srv ' + r.srv + ' health ' + (v.health || 0) + ' · asked ' + (v.asked || 0) + ' used ' + (v.used || 0) + ' last ' + (v.last || '-') + ' pushes ' + (v.pushes || 0) + (v.stream ? ' stream' : ' NO stream') + (v.held ? ' held ' + v.held : '') + (r.hidden ? ' HIDDEN' : '') + (v.err ? ' err ' + v.err : '') + ' · ' + (r.line || '').slice(0, 50)); });
    if (tl.length > 40) tl = tl.slice(0, 20).concat(['    …'], tl.slice(-19));
    if (tl.length) md.push('Timeline:', '', ...tl, ''); }
  fs.writeFileSync(path.join(OUT, 'summary.md'), md.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n');
  console.log(md.join('\n'));
  await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
