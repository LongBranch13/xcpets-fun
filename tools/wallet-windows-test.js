/* wallet-windows (Dec 26 2026, Jake: "why does the game open so many wallet windows? ... it just opens more as you play").
 * The fake wallet below opens and leaves windows the way XCP Wallet 0.17 does: a locked xcp_requestAccounts always opens a new window that stays
 * open after the unlock, a sign request opens one that closes when answered, and the same transaction asked twice waits with no new window.
 * Checks: several auto-locks in a row leave ONE unlock window, a burn goes on by itself after an unlock, and a burn window left from before a
 * reload / Cancel is asked about before another opens. Run: node tools/wallet-windows-test.js */
'use strict';
const { chromium } = require('playwright-core'), { launchOpts } = require('./lib/chrome'), TXF = require('./lib/txfake.js');
const PORT = process.env.XCPETS_TEST_PORT || 8099, BASE = 'http://localhost:' + PORT, SHOT = process.argv[2];
const ADDR = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4';
const HTML = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body><script src="rjs/config.js"></script><script src="rjs/wallet.js"></script><script src="rjs/burn-core.js"></script><script src="js/v2-wallet.js"></script></body></html>';
(async () => {
  const b = await chromium.launch(launchOpts()), ctx = await b.newContext({ viewport: { width: 390, height: 700 } }), pg = await ctx.newPage();
  let fail = 0, n = 0; const ok = (name, c, x) => { n++; if (!c) fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (c || x == null ? '' : ' — ' + JSON.stringify(x))); };
  pg.on('pageerror', e => ok('no page error', false, e.message));
  await pg.route(/^https?:\/\/(?!localhost)/, r => { const u = r.request().url();
    if (/fees\//.test(u)) return r.fulfill({ json: { hourFee: 2, economyFee: 1, halfHourFee: 2, fastestFee: 3, minimumFee: 0.1 } });
    if (/compose\/destroy/.test(u)) { const q = new URL(u).searchParams, x = TXF.result('destroy', ADDR, { asset: 'XCPETS', quantity: q.get('quantity'), tag: q.get('tag') }, { type: 110, bodyHex: TXF.destroyBody('XCPETS', q.get('quantity'), q.get('tag')) });
      return r.fulfill({ json: { result: x } }); }
    return r.fulfill({ status: 404, body: '' }); });
  await require('./lib/serve-repo.js')(pg, { '/zz-win.html': HTML }, BASE);
  await pg.addInitScript(ADDR => {
    const K = 'fake-wallet', st = () => JSON.parse(localStorage.getItem(K) || '{"locked":true,"win":[],"opened":0}'), sv = o => localStorage.setItem(K, JSON.stringify(o));
    const h = [], waits = [], signs = {};
    const W = window.__W = { st, calls: [],
      lock() { const o = st(); o.locked = true; sv(o); h.forEach(f => f([])); },
      unlock() { const o = st(); o.locked = false; sv(o); h.forEach(f => f([ADDR])); waits.splice(0).forEach(f => f()); },
      closeUnlock() { const o = st(); o.win = o.win.filter(x => x !== 'unlock'); sv(o); },
      approve() { const o = st(); o.win = o.win.filter(x => x !== 'sign'); sv(o); Object.values(signs).forEach(f => f()); } };
    const open = k => { const o = st(); o.win.push(k); o.opened++; sv(o); };
    window.xcpwallet = { on(e, f) { if (e === 'accountsChanged') h.push(f); }, request(a) { W.calls.push(a.method); const o = st();
      if (a.method === 'xcp_accounts') return Promise.resolve(o.locked ? [] : [ADDR]);
      if (a.method === 'xcp_getNetwork') return Promise.resolve('mainnet');
      if (a.method === 'xcp_requestAccounts') { if (!o.locked) return Promise.resolve({ accounts: [ADDR] }); open('unlock'); return new Promise(r => waits.push(() => r({ accounts: [ADDR] }))); }
      if (a.method === 'xcp_signTransaction') { if (o.locked) { const e = new Error('locked'); e.code = 4100; return Promise.reject(e); }
        open('sign'); return new Promise(r => { signs[W.calls.length] = () => r({ hex: '02aa' }); }); }
      if (a.method === 'xcp_broadcastTransaction') { o.n = (o.n || 0) + 1; sv(o); return Promise.resolve({ txid: String(o.n).padStart(64, 'a') }); }
      return Promise.resolve(null); } }; }, ADDR);
  await pg.addInitScript(() => { window.__moods = []; window.WalletLook = { on() { throw new Error('look'); }, mood(s, p) { __moods.push(s + ' ' + (p ? p.tag : '')); throw new Error('mood'); } }; }); // the window's scene (display only) hears every moment, and can break without stopping a burn
  await pg.goto(BASE + '/zz-win.html');
  const ev = (f, a) => pg.evaluate(f, a), wait = ms => pg.waitForTimeout(ms), S = () => ev(() => __W.st());
  const run = (k, tag) => ev(([k, tag]) => { window[k] = { s: 'wait' }; V2Wallet.send({ tag, amount: 69, label: tag }).then(() => { window[k] = { s: 'ok' }; }, e => { window[k] = { s: 'err', m: e.message, c: !!e.cancelled }; }); }, [k, tag]);
  const r = k => ev(k => window[k], k), sheet = id => ev(id => !!document.getElementById(id), id), tap = (id, v) => pg.click('#' + id + ' [data-v="' + v + '"]');
  const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { if (await f()) return true; await wait(100); } return false; };
  const signOpen = async () => (await S()).win.includes('sign');

  // the first connect, wallet locked: one unlock window, as before
  await ev(() => { V2Wallet.connect().then(a => { window.c0 = a; }); }); await until(async () => (await S()).win.length === 1); await ev(() => __W.unlock());
  ok('first connect opens one unlock window', await until(() => ev(() => !!window.c0)) && (await S()).opened === 1, await S());
  await ev(() => { localStorage.removeItem('fake-wallet'); __W.unlock(); }); // that window was the connect approval: it closes itself

  // auto-lock #1: nothing known to be open, so the wallet's window opens
  await ev(() => __W.lock()); await run('b1', 'pet:feed:1'); await until(async () => (await S()).win.length === 1);
  ok('1st auto-lock: the wallet opens its unlock window', JSON.stringify((await S()).win) === '["unlock"]' && !(await sheet('xwUnlock')), await S());
  await ev(() => __W.unlock()); ok('1st burn: sign window follows', await until(signOpen), [await S(), await r('b1')]); await ev(() => __W.approve());
  ok('1st burn sent', await until(async () => (await r('b1')).s === 'ok'), await r('b1'));

  ok('the scene heard: signing, then sent', (await ev(() => __moods.join())) === 'sign pet:feed:1,sent pet:feed:1', await ev(() => __moods));

  // auto-locks #2-#5: always the same window
  for (let i = 2; i <= 5; i++) {
    await ev(() => __W.lock()); await run('b', 'pet:feed:' + i);
    const shown = await until(() => sheet('xwUnlock')); if (i === 2 && SHOT) await pg.screenshot({ path: SHOT + '/unlock.png' });
    const w = await S(); await ev(() => __W.unlock());
    const went = await until(signOpen); await ev(() => __W.approve()); const sent = await until(async () => (await r('b')).s === 'ok');
    ok('auto-lock #' + i + ': no new window, burn goes on after the unlock', shown && w.win.length === 1 && went && sent && !(await sheet('xwUnlock')), [shown, w, went, sent, await r('b')]);
  }
  ok('5 auto-locks left one unlock window', (await S()).win.length === 1, await S());

  // a page opened while locked (every game page is a new page) knows about it too
  await ev(() => __W.lock()); await pg.reload(); await wait(300); await run('b6', 'pet:feed:6');
  ok('new page: asks for the open window', await until(() => sheet('xwUnlock')) && (await S()).win.length === 1, await S());
  await tap('xwUnlock', 'cancel'); ok('Cancel: nothing opened, nothing sent', await until(async () => (await r('b6')).c === true) && (await S()).win.length === 1, await r('b6'));
  await ev(() => __W.closeUnlock()); await run('b7', 'pet:feed:7'); await until(() => sheet('xwUnlock')); await tap('xwUnlock', 'open');
  ok('window was closed: one tap opens one', await until(async () => (await S()).win.length === 1), await S());
  await ev(() => __W.unlock()); await until(signOpen); const calls0 = await ev(() => performance.getEntriesByType('resource').map(x => x.name).filter(x => /compose\/destroy/.test(x)).pop());

  // a burn window left behind by a reload
  await pg.reload(); await wait(300); await run('b8', 'pet:feed:7');
  ok('burn window left by a reload: asked first, none opened', await until(() => sheet('xwOldBurn')) && (await S()).win.filter(x => x === 'sign').length === 1, await S()); if (SHOT) await pg.screenshot({ path: SHOT + '/old-burn.png' });
  await ev(() => __W.approve()); await tap('xwOldBurn', 'go'); ok('then the burn goes on', await until(signOpen), await r('b8'));
  const calls1 = await ev(() => performance.getEntriesByType('resource').map(x => x.name).filter(x => /compose\/destroy/.test(x)).pop());
  const rate = u => Number(new URL(u).searchParams.get('sat_per_vbyte'));
  ok('its transaction differs from the old one (the wallet shows no window for the same one)', rate(calls1) > rate(calls0) && rate(calls1) < rate(calls0) + 0.05, [calls0, calls1]);
  await ev(() => __W.approve()); await until(async () => (await r('b8')).s === 'ok'); await run('b9', 'pet:feed:9');
  ok('answered burn windows are never asked about', await until(signOpen) && !(await sheet('xwOldBurn')), await r('b9'));

  // Cancel in the game while the wallet window waits
  await ev(() => V2Wallet.cancel()); await run('b10', 'pet:feed:10'); ok('Cancel in the game: the old window is asked about', await until(() => sheet('xwOldBurn')));
  await tap('xwOldBurn', 'cancel'); ok('and Cancel stops there', await until(async () => (await r('b10')).c === true));
  await ev(() => { const o = JSON.parse(localStorage.getItem('xcpets-wallet-windows')); o.sign -= 11 * 60e3; localStorage.setItem('xcpets-wallet-windows', JSON.stringify(o)); });
  await run('b11', 'pet:feed:11'); await wait(1500); ok('over 10 min old (the wallet dropped it): not asked', !(await sheet('xwOldBurn')), await r('b11'));
  await b.close(); console.log('wallet-windows-test: ' + (n - fail) + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
