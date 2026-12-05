#!/usr/bin/env node
/* START FOR REAL (Dec 3 2026, new-player audit): js/v2-first-visit.js XcpStartReal is the one list of steps from the free practice egg to a
 * real pet (wallet, XCPETS + a little BTC, connect and hatch). Runs the real file with a tiny DOM stub:
 *  1. no wallet in the browser: step 1 says where to get one, step 2 links to where XCPETS is sold, no step is ticked
 *  2. a wallet in the browser: step 1 is ticked and names it
 *  3. the egg price is the one the Play page's egg button shows (never the rules' base 69 before the costs are synced)
 *   node tools/start-real-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-first-visit.js'), 'utf8');
function load(o) {
  const store = Object.assign({}, o.store || {}), els = {};
  if (o.btn != null) els.hatchBtn = { textContent: o.btn };
  const doc = { readyState: 'complete', documentElement: { classList: { add() {}, remove() {} } }, head: { appendChild() {} }, getElementById: id => els[id] || null,
    createElement: () => ({ style: {}, setAttribute() {} }), querySelector: () => null, addEventListener() {} };
  const win = { document: doc, location: { pathname: '/pet.html', search: '' }, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    URLSearchParams, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0 };
  Object.assign(win, o.win || {}); win.window = win;
  vm.runInNewContext(SRC, Object.assign(win, { window: win }), { filename: 'v2-first-visit.js' });
  return win.XcpStartReal;
}
const strip = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let S = load({ btn: 'Crack One Open (…)' }), h = S.html();
ok(!!S && typeof S.html === 'function', 'XcpStartReal is defined on every game page (before the Home / Play check)');
ok(/XCP Wallet/.test(h) && /Casa Tookan/.test(h) && /chromewebstore/.test(h), 'no wallet: step 1 says where to get one (computer + phone)');
ok(h.indexOf(S.BUY) > 0 && /^https:\/\//.test(S.BUY), 'step 2 links to where XCPETS is sold');
ok(/BTC/.test(strip(h)) && /network fee/.test(strip(h)), 'step 2 says a little BTC is needed for network fees');
ok(!/sr-ok/.test(h), 'no wallet: nothing is ticked');
ok(!/\b69 XCPETS\b/.test(strip(h)) && /small XCPETS burn/.test(strip(h)), 'price unknown: no number (not the base 69)');
S = load({ btn: 'Crack One Open (8.63)', win: { xcpwallet: {} } }); h = S.html();
ok(/sr-ok/.test(h) && /found/.test(strip(h)), 'a wallet in the browser: step 1 is ticked');
ok(/8\.63 XCPETS/.test(strip(h)), 'the egg price is the one the egg button shows');
S = load({ btn: 'Crack One Open (1,234.5)' });
ok(/1,234\.5 XCPETS/.test(strip(S.html())), 'prices with thousands separators read right');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
