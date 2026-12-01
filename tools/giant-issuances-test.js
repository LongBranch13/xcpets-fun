#!/usr/bin/env node
/* Nov 29 2026 outage (block 978,106): someone issued tokens with ~380 KB descriptions. One 100-row page of the global /issuances
 * list became 38 MB; the game's node cache answered 502 and the public nodes dropped the socket, so the server's follower stopped
 * ('sales: new pet tokens could not be read') and no burn could be checked. A page that fails is now asked again for the same
 * cursor at a tenth of the size. This test runs the real js/v2-sales.js scans against a fake node that refuses big pages and checks
 * they return exactly what a node that answers every size returns.
 *   node tools/giant-issuances-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load } = require('./lib/load-rules');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
function resp(status, body) { return { status, ok: status >= 200 && status < 300, headers: { get: () => null }, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) }; }
function box(fetchImpl) {
  const win = load();
  win.setTimeout = setTimeout; win.clearTimeout = clearTimeout; win.window.setTimeout = setTimeout; win.window.clearTimeout = clearTimeout;
  win.fetch = fetchImpl; win.window.fetch = fetchImpl; win.XCPETS_MINT_SCAN = 1; win.window.XCPETS_MINT_SCAN = 1;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-sales.js'), 'utf8'), win, { filename: 'v2-sales.js' });
  return win;
}
(async () => {
  const probe = box(() => Promise.reject(new Error('unused')));
  const G = probe.V2Rules.rulesGate(), mintId = probe.V2Rules.mintId;
  ok(G > 0, 'spam rules gate ' + G);
  /* a mint-style description: find one the rules accept */
  const desc = ['xcpets.fun/t/12345.json', 'xcpets pet #12345'].find(d => mintId(d) != null);
  ok(!!desc, 'a mint-style description the rules read: ' + desc);
  /* the global list, newest first: 40 giant issuances at the top, a mint token in the middle of them, more rows, then rows before the gate */
  const rows = [], big = 'x'.repeat(1000);
  let ti = 900000;
  for (let i = 0; i < 40; i++) rows.push({ tx_index: ti--, block_index: G + 5000, asset: 'A' + (1000000000000000000n + BigInt(i)), description: i === 17 ? desc : big, giant: true });
  for (let i = 0; i < 230; i++) rows.push({ tx_index: ti--, block_index: G + 4000 - i, asset: 'A' + (2000000000000000000n + BigInt(i)), description: i % 50 === 3 ? desc : 'plain' });
  for (let i = 0; i < 30; i++) rows.push({ tx_index: ti--, block_index: G - 1 - i, asset: 'A' + (3000000000000000000n + BigInt(i)), description: desc });
  function node(refuse) {
    const calls = [];
    return { calls, f: url => { url = String(url); calls.push(url);
      const m = /\/issuances\?verbose=true&limit=(\d+)(?:&cursor=(\d+))?$/.exec(url);
      if (!m) return Promise.resolve(resp(404, {}));
      const lim = +m[1], from = m[2] ? +m[2] : 0, page = rows.slice(from, from + lim);
      if (refuse && lim > 10 && page.some(r => r.giant)) return Promise.resolve(resp(502, { error: 'upstream failed' }));
      return Promise.resolve(resp(200, { result: page.map(r => Object.assign({}, r, { giant: undefined })), next_cursor: from + lim < rows.length ? String(from + lim) : null })); } };
  }
  const good = node(false), want = await box(good.f).V2Sales._mintScan([{ block_index: G + 5000 }]);
  ok(want.length === 6, 'a node that answers every size: ' + want.length + ' mint tokens after the gate (1 giant + 5), none before it');
  const bad = node(true); let got = null, err = null;
  try { got = await box(bad.f).V2Sales._mintScan([{ block_index: G + 5000 }]); } catch (e) { err = e; }
  ok(!err, 'a node that refuses big pages of giant rows: the scan finishes (' + (err && err.message) + ')');
  ok(got && JSON.stringify(got.slice().sort()) === JSON.stringify(want.slice().sort()), 'same token list as the node that answers everything');
  ok(bad.calls.some(u => /limit=10&/.test(u) || /limit=10$/.test(u)), 'it asked again at 10 rows');
  ok(bad.calls.some(u => /limit=100&cursor=/.test(u)), 'it went back to 100-row pages past the giant rows');
  ok(bad.calls.length < 60, 'a bounded number of requests: ' + bad.calls.length);

  /* a second scan in the same process reads only the newest rows and gives the same list; a new mint row on top is found */
  { const n = node(true), w = box(n.f), a = await w.V2Sales._mintScan([{ block_index: G + 5000 }]); const c1 = n.calls.length;
    rows.unshift({ tx_index: 900001, block_index: G + 5001, asset: 'A4000000000000000000', description: desc });
    w.V2Sales._memClear(); /* a minute later: the read cache (60 s) has let the first page go */
    const b = await w.V2Sales._mintScan([{ block_index: G + 5001 }]); const c2 = n.calls.length - c1;
    ok(JSON.stringify(b.slice().sort()) === JSON.stringify(a.concat(['A4000000000000000000']).sort()), 'second scan: the earlier finds plus the new mint token (' + b.length + ')');
    ok(c2 < c1, 'second scan reads only the top of the list: ' + c2 + ' requests vs ' + c1);
    const full = await box(node(false).f).V2Sales._mintScan([{ block_index: G + 5001 }]);
    ok(JSON.stringify(full.slice().sort()) === JSON.stringify(b.slice().sort()), 'same list as a fresh full scan');
    rows.shift(); }

  /* block events: a block whose 1,000-row page is too big */
  const ev = []; for (let i = 0; i < 1500; i++) ev.push({ event_index: i, event: i < 300 ? 'ASSET_ISSUANCE' : 'CREDIT', params: { description: i < 300 ? big : '' } });
  function evNode(refuse) { const calls = []; return { calls, f: url => { url = String(url); calls.push(url);
    const m = /\/blocks\/(\d+)\/events\?limit=(\d+)(?:&cursor=(\d+))?$/.exec(url); if (!m) return Promise.resolve(resp(404, {}));
    const lim = +m[2], from = m[3] ? +m[3] : 0, page = ev.slice(from, from + lim);
    if (refuse && lim > 100 && page.some(e => e.event === 'ASSET_ISSUANCE')) return Promise.resolve(resp(502, { error: 'upstream failed' }));
    return Promise.resolve(resp(200, { result: page, next_cursor: from + lim < ev.length ? String(from + lim) : null })); } }; }
  const e1 = await box(evNode(false).f).V2Sales._blockEvents0(978108);
  let e2 = null, e2err = null; try { e2 = await box(evNode(true).f).V2Sales._blockEvents0(978108); } catch (e) { e2err = e; }
  ok(e1.length === 1500, 'block events from a node that answers every size: ' + e1.length);
  ok(!e2err && e2 && JSON.stringify(e2) === JSON.stringify(e1), 'block events from a node that refuses big pages: the same ' + (e2 ? e2.length : 0) + ' events (' + (e2err && e2err.message) + ')');
  /* every other paged read (token issuances, balances, orders): the same */
  { const R = []; for (let i = 0; i < 2500; i++) R.push({ tx_index: i, description: i > 1200 && i < 1260 ? big : 'ok' });
    const mk = refuse => url => { url = String(url); const m = /limit=(\d+)(?:&cursor=(\d+))?$/.exec(url); if (!m) return Promise.resolve(resp(404, {}));
      const lim = +m[1], from = m[2] ? +m[2] : 0, page = R.slice(from, from + lim);
      if (refuse && lim > 10 && page.some(r => r.description === big)) return Promise.resolve(resp(502, { error: 'upstream failed' }));
      return Promise.resolve(resp(200, { result: page, next_cursor: from + lim < R.length ? String(from + lim) : null })); };
    const a = await box(mk(false)).V2Sales._pages('/assets/A1000000000000000001/issuances?verbose=true');
    let b = null, be = null; try { b = await box(mk(true)).V2Sales._pages('/assets/A1000000000000000001/issuances?verbose=true'); } catch (e) { be = e; }
    ok(a.length === 2500 && !be && b && JSON.stringify(b) === JSON.stringify(a), 'paged reads: a node that refuses big pages gives the same ' + (b ? b.length : 0) + ' rows (' + (be && be.message) + ')'); }
  /* Dec 1 2026 (burn check down): the public nodes now refuse answers over 8 MB with HTTP 422 response_too_large. That is 'too big':
   * the read asks smaller pages, gives the same rows, and never marks the node dead (it used to be dead for the server process's life) */
  { const R = []; for (let i = 0; i < 2500; i++) R.push({ tx_index: i, description: i > 1200 && i < 1260 ? big : 'ok' });
    const TOO = { error: 'response_too_large', message: 'Request a smaller page. Do not retry writes automatically.', limit_bytes: 8388608 };
    const hosts = []; const mk = url => { url = String(url); hosts.push(url.split('/v2/')[0]); const m = /limit=(\d+)(?:&cursor=(\d+))?$/.exec(url); if (!m) return Promise.resolve(resp(404, {}));
      const lim = +m[1], from = m[2] ? +m[2] : 0, page = R.slice(from, from + lim);
      if (lim > 10 && page.some(r => r.description === big)) return Promise.resolve(resp(422, TOO));
      return Promise.resolve(resp(200, { result: page, next_cursor: from + lim < R.length ? String(from + lim) : null })); };
    const w = box(mk); let b = null, be = null; try { b = await w.V2Sales._pages('/assets/A1000000000000000001/issuances?verbose=true'); } catch (e) { be = e; }
    ok(!be && b && b.length === 2500 && b.every((r, i) => r.tx_index === i), '422 response_too_large: paged read shrinks and gives the same ' + (b ? b.length : 0) + ' rows (' + (be && be.message) + ')');
    ok(new Set(hosts).size === 1, '422: stayed on the first node (' + Array.from(new Set(hosts)).join(', ') + ')');
    let dead = {}; try { dead = (JSON.parse(w.sessionStorage.getItem('xcpets-dead-nodes') || '{}').n) || {}; } catch (e) { }
    ok(!Object.keys(dead).length, '422: no node marked dead');
    /* the mint scan and block events also go through a 422 */
    const n2 = node(false), f422 = url => { const m = /limit=(\d+)/.exec(String(url)); if (m && +m[1] > 10 && /\/issuances\?/.test(url)) { const from = (/cursor=(\d+)/.exec(url) || [0, 0])[1]; if (rows.slice(+from, +from + +m[1]).some(r => r.giant)) return Promise.resolve(resp(422, TOO)); } return n2.f(url); };
    let g = null, ge = null; try { g = await box(f422).V2Sales._mintScan([{ block_index: G + 5000 }]); } catch (e) { ge = e; }
    ok(!ge && g && JSON.stringify(g.slice().sort()) === JSON.stringify(want.slice().sort()), '422: mint scan gives the same token list (' + (ge && ge.message) + ')'); }
  /* the game server keeps the mint scan across restarts: a fresh process given the saved scan reads only the newest rows */
  { const n = node(false), w = box(n.f); const a = await w.V2Sales._mintScan([{ block_index: G + 5000 }]); const c1 = n.calls.length, saved = JSON.parse(JSON.stringify(w.V2Sales.mintScanState()));
    ok(saved && saved.G === G && saved.top === G + 5000, 'mint scan state can be saved (top ' + (saved && saved.top) + ')');
    const n2 = node(false), w2 = box(n2.f); w2.V2Sales.mintScanState(saved); const b = await w2.V2Sales._mintScan([{ block_index: G + 5000 }]);
    ok(JSON.stringify(b.slice().sort()) === JSON.stringify(a.slice().sort()), 'restored scan: same token list');
    ok(n2.calls.length < c1, 'restored scan reads only the newest rows: ' + n2.calls.length + ' requests vs ' + c1);
    const w3 = box(node(false).f); w3.V2Sales.mintScanState({ G: G - 1, top: G + 5000, at: {} }); const c = await w3.V2Sales._mintScan([{ block_index: G + 5000 }]);
    ok(JSON.stringify(c.slice().sort()) === JSON.stringify(a.slice().sort()), 'a saved scan for another gate is not used');
    w3.V2Sales.mintScanState('junk'); ok(w3.V2Sales.mintScanState() === null, 'a bad saved scan is dropped'); }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
