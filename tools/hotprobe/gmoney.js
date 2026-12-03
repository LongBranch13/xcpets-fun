/* Temporary (Dec 3 2026, GMONEY "Page Unresponsive"): open xcpets.fun/<page> as one wallet with a stub wallet that can't sign
 * (nothing is signed or sent), for MINUTES, and log every long task with what ran (CPU profile, inclusive time per function). */
'use strict';
const { chromium } = require('playwright');
const ME = process.env.ME, PAGE = process.env.PAGE || 'play.html', CPU = +(process.env.CPU || 1), MIN = +(process.env.MIN || 12), CONNECT = process.env.CONNECT !== '0';
(async () => {
  const br = await chromium.launch(); const cx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  await cx.addInitScript((o) => { try { if (!sessionStorage.getItem('pr')) { sessionStorage.setItem('pr', '1'); localStorage.setItem('xcpets-v2-me', o.me); ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1')); if (o.c) localStorage.setItem('xcpets-xcpwallet-address', o.me); } } catch (e) {}
    if (o.c) window.xcpwallet = { on() {}, removeListener() {}, request(a) { if (/requestAccounts|accounts/.test(a.method)) return Promise.resolve({ accounts: [o.me] }); if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet'); return Promise.reject(Object.assign(new Error('probe wallet never signs'), { code: 4001 })); } };
    window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); } catch (e) {} }, { me: ME, c: CONNECT });
  const pg = await cx.newPage(), s = await cx.newCDPSession(pg); if (CPU > 1) await s.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  pg.on('pageerror', e => console.log('pageerror', String(e.message).slice(0, 200)));
  pg.on('framenavigated', f => { if (f === pg.mainFrame()) console.log('NAV', new Date().toISOString(), f.url().slice(0, 100)); });
  await s.send('Profiler.enable'); await s.send('Profiler.setSamplingInterval', { interval: 1000 });
  const t0 = Date.now(); await pg.goto('https://xcpets.fun/' + PAGE, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const slices = Math.ceil(MIN * 60 / 60); let seen = 0;
  for (let k = 0; k < slices; k++) {
    await s.send('Profiler.start');
    let stuck = false; const tk = Date.now();
    try { await Promise.race([pg.waitForTimeout(60000), new Promise((_, j) => setTimeout(() => j(new Error('x')), 70000))]); } catch (e) { stuck = true; }
    const { profile } = await s.send('Profiler.stop');
    let lt = [], info = {}; try { lt = await pg.evaluate(() => window.__lt); info = await pg.evaluate(() => { let n = -1, tip = 0, ls = null; try { const w = V2Mock.world(); n = w.pets.length; tip = w.tip; } catch (e) {} try { ls = V2Split.liveStat(); } catch (e) {} return { n, tip, ls, els: document.getElementsByTagName('*').length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }; }); } catch (e) { info.err = String(e.message).slice(0, 100); }
    const fresh = lt.slice(seen); seen = lt.length;
    console.log('min', k + 1, 'blocked', fresh.reduce((a, x) => a + x[1], 0), 'longest', Math.max(0, ...fresh.map(x => x[1])), 'tasks>500', JSON.stringify(fresh.filter(x => x[1] > 500)), JSON.stringify(info));
    const nodes = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map(), dt = profile.timeDeltas, incl = new Map(), self = new Map();
    profile.nodes.forEach(n => (n.children || []).forEach(c => parent.set(c, n.id)));
    const key = n => n.callFrame.functionName + ' ' + n.callFrame.url.split('/').pop().split('?')[0] + ':' + (n.callFrame.lineNumber + 1);
    profile.samples.forEach((id, i) => { const d = dt[i] || 0, sn = new Set(); self.set(key(nodes.get(id)), (self.get(key(nodes.get(id))) || 0) + d); let x = id; while (x != null) { const kk = key(nodes.get(x)); if (!sn.has(kk)) { sn.add(kk); incl.set(kk, (incl.get(kk) || 0) + d); } x = parent.get(x); } });
    const top = (m, f) => [...m.entries()].filter(([k]) => f(k)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => Math.round(v / 1000) + 'ms ' + k).join(' | ');
    if (fresh.some(x => x[1] > 300)) { console.log('   self:', top(self, k => !/^\(idle\)/.test(k))); console.log('   incl:', top(incl, k => /\.js:/.test(k))); }
  }
  await br.close();
})();
