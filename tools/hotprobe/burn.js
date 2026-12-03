/* Temporary (Dec 3 2026, burn-watch alert: no burn confirmed for 37 blocks). Opens xcpets.fun/play.html as a real wallet with a stub
 * wallet that NEVER signs (every sign request is refused with code 4001), presses Hatch and Sign & burn, and logs how far the burn gets. */
'use strict';
const { chromium } = require('playwright');
const ME = process.env.ME;
const j = async (u) => { try { const r = await fetch(u); return r.ok ? await r.json() : 'HTTP ' + r.status; } catch (e) { return 'ERR ' + e.message; } };
(async () => {
  console.log('mempool tip', await (await fetch('https://mempool.space/api/blocks/tip/height')).text());
  console.log('fees', JSON.stringify(await j('https://mempool.space/api/v1/fees/precise')));
  const h = await j('https://node.xcpets.fun/xp/v1/health'); console.log('health', JSON.stringify(h).slice(0, 600));
  for (const b of ['https://api.counterparty.io:4000/v2', 'https://api.unspendablelabs.com:4000/v2']) {
    const m = await j(b + '/mempool/events?event_name=ASSET_DESTRUCTION&limit=20'); console.log('cp mempool destroys', b, JSON.stringify(m).slice(0, 600));
    const d = await j(b + '/assets/XCPETS/destructions?limit=3'); console.log('cp last destroys', b, JSON.stringify(d).slice(0, 700));
    const c = await j(b + '/addresses/' + ME + '/compose/destroy?asset=XCPETS&quantity=100000000&tag=pet:hatch&encoding=opreturn&sat_per_vbyte=2&validate=true&exclude_utxos_with_balances=true');
    console.log('compose test', b, JSON.stringify(c).slice(0, 300));
  }
  const br = await chromium.launch(); const cx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await cx.addInitScript((me) => { try { if (!sessionStorage.getItem('pr')) { sessionStorage.setItem('pr', '1'); localStorage.setItem('xcpets-v2-me', me); ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1')); localStorage.setItem('xcpets-xcpwallet-address', me); } } catch (e) {}
    window.__req = []; window.xcpwallet = { on() {}, removeListener() {}, request(a) { window.__req.push(a.method + ' ' + JSON.stringify(a.params || '').slice(0, 200)); if (/requestAccounts|accounts/.test(a.method)) return Promise.resolve({ accounts: [me] }); if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet'); return Promise.reject(Object.assign(new Error('probe wallet never signs'), { code: 4001 })); } };
    window.__err = []; const oe = console.error; }, ME);
  const pg = await cx.newPage();
  pg.on('console', m => { const t = m.text(); if (/signgate|gate|error|Error/i.test(t)) console.log('console', t.slice(0, 300)); });
  pg.on('request', r => { const u = r.url(); if (/compose|xp\/v1\/check|fees|beacon|alert/i.test(u)) console.log('REQ', r.method(), u.replace(/addresses\/[^/]+/, 'addresses/ME').slice(0, 220)); });
  pg.on('response', r => { const u = r.url(); if (/compose|xp\/v1\/check/i.test(u)) r.text().then(t => console.log('RES', r.status(), u.slice(0, 80), t.slice(0, 400))).catch(() => {}); });
  await pg.goto('https://xcpets.fun/play.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await pg.waitForTimeout(60000);
  const st = () => pg.evaluate(() => { const S = V2Mock.state(); let jt = null; return { tip: S.tip, chainTip: S.chainTip, view: S.view, verified: S.verified, prov: S.provisional, bal: S.balance, wtip: (V2Mock.world() || {}).tip, check: (window.V2Split && V2Split.checkedTip) ? V2Split.checkedTip() : null, live: V2Split.liveStat ? V2Split.liveStat() : null }; });
  console.log('state', JSON.stringify(await st()));
  for (let k = 0; k < 2; k++) {
    await pg.click('#hatchBtn', { timeout: 10000 }).catch(e => console.log('no hatchBtn', e.message.slice(0, 100)));
    await pg.waitForTimeout(3000);
    await pg.click('#cfYes', { timeout: 10000 }).catch(e => console.log('no cfYes', e.message.slice(0, 100)));
    for (let s = 0; s < 12; s++) { await pg.waitForTimeout(5000); const t = await pg.evaluate(() => { const ids = ['pgt', 'cfMsg', 'cfErr', 'toast', 'v2toast']; const o = {}; ids.forEach(i => { const e = document.getElementById(i); if (e && e.textContent.trim()) o[i] = e.textContent.trim().slice(0, 300); }); const ts = [...document.querySelectorAll('.toast,[role=alert],.err,.cf-err')].map(e => e.textContent.trim().slice(0, 300)).filter(Boolean); return { o, ts, req: window.__req.slice(-4) }; }); console.log('try', k, 's', s, JSON.stringify(t)); if (t.req.some(r => !/accounts|Network/.test(r))) break; }
    console.log('state', JSON.stringify(await st()));
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(2000);
  }
  await br.close();
})();
