#!/usr/bin/env node
/* Load guard (Dec 3 2026, tools/load-guard.js). When rjs/config.js failed to download, every chain and wallet script after it threw
 * ("reading 'read'" in rjs/chain.js, "reading 'network'" in js/v2-wallet.js; layout-check robot, pet.html / tokens.html) and the page stayed
 * half-broken with no message; any engine script can fail the same way on a phone. This test checks every page and runs the guard's own code:
 *   - every page is what tools/load-guard.js writes (helper before the first engine script, XG(...) after each one, onerror on loader scripts);
 *   - a missing file is asked for again once, before the scripts after it; a file that arrived is never run twice; a present one asks nothing;
 *   - js/pet-core.js and js/bonus-gear.js (which replace the rjs/ objects) are caught when they did not replace them;
 *   - anything still missing, or a loader script that failed, shows the Reload bar;
 *   - sw.js asks a failed download once more.
 *   node tools/load-guard-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), LG = require('./load-guard');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; return c; };
const stale = LG.pages().filter(f => { const h = fs.readFileSync(path.join(ROOT, f), 'utf8'); return LG.build(h) !== h; });
ok(!stale.length, 'every page has its load guards (' + (stale.join(', ') || 'all up to date') + '; fix: node tools/load-guard.js)');
let guarded = 0, scripts = 0;
for (const f of LG.pages()) {
  const h = fs.readFileSync(path.join(ROOT, f), 'utf8'), re = /<script src="((?:rjs|js)\/[a-z0-9-]+\.js)(\?v=[^"]*)?"><\/script>/g; let m, firstAt = -1, bad = [];
  while ((m = re.exec(h))) { const g = LG.GUARD[m[1]]; if (!g) continue; scripts++; if (firstAt < 0) firstAt = m.index;
    if (!h.startsWith('<script>XG("' + m[1] + (m[2] || '') + '","' + g + '")</script>', m.index + m[0].length)) bad.push(m[1]); }
  if (firstAt < 0) continue; guarded++;
  const helperAt = h.indexOf('<script>/* load-guard (Dec 3 2026');
  ok(helperAt >= 0 && helperAt < firstAt && !bad.length, f + ': helper first, every engine script followed by its guard' + (bad.length ? ' (missing: ' + bad.join(', ') + ')' : ''));
  const loaders = (h.match(/t\.async=false;/g) || []).length, safe = (h.match(/t\.async=false;t\.onerror=function\(\)\{window\.XGfail&&XGfail\(\)\};/g) || []).length;
  if (loaders) ok(loaders === safe, f + ': every boot-loader script shows the Reload bar if it fails (' + safe + '/' + loaders + ')');
}
ok(guarded >= 24 && scripts >= 400, guarded + ' pages guarded, ' + scripts + ' engine scripts');
ok(Object.keys(LG.GUARD).every(k => fs.existsSync(path.join(ROOT, k))), 'every guarded file exists');
/* run the helper in a pretend page */
function page(opt) {
  const writes = [], ev = {}, body = { firstChild: null, inserted: [], insertBefore(n) { this.inserted.push(n); } }, el = () => ({ style: {}, setAttribute() {}, appendChild() {} });
  const w = Object.assign({}, opt.globals || {});
  const d = { readyState: 'loading', write: s => writes.push(s), addEventListener: (k, fn) => { (ev[k] = ev[k] || []).push(fn); }, getElementById: () => null, createElement: el, body };
  const perf = { getEntriesByName: u => (opt.got || []).some(s => u.endsWith('/' + s)) ? [{ decodedBodySize: 500 }] : [] };
  const ctx = { window: w, document: d, performance: perf, location: { href: 'https://xcpets.fun/pet.html' }, URL };
  w.window = w; vm.createContext(ctx);
  vm.runInContext(LG.HELPER.replace(/^<script>|<\/script>$/g, ''), ctx);
  return { w, writes, done: () => { d.readyState = 'interactive'; (ev.DOMContentLoaded || []).forEach(fn => fn()); return body.inserted.length > 0; }, run: (src, g) => vm.runInContext('window.XG(' + JSON.stringify(src) + ',' + JSON.stringify(g) + ')', ctx), ctx };
}
{ const p = page({}); p.run('rjs/config.js?v=1', 'XCPETS_CONFIG');
  ok(p.writes.length === 1 && p.writes[0].startsWith('<script src="rjs/config.js?v=1"></script><script>XGc()'), 'config.js missing: the same file is asked for again at once');
  p.w.XCPETS_CONFIG = {}; ok(!p.done(), 'it arrived on the second try: no Reload bar'); }
{ const p = page({}); p.run('rjs/config.js?v=1', 'XCPETS_CONFIG'); ok(p.done(), 'still missing after the second try: the Reload bar shows'); }
{ const p = page({ globals: { XCPETS_CONFIG: {} } }); p.run('rjs/config.js?v=1', 'XCPETS_CONFIG'); ok(!p.writes.length && !p.done(), 'config.js loaded: nothing asked, no bar'); }
{ const p = page({ got: ['js/v2-rules.js?v=1'] }); p.run('js/v2-rules.js?v=1', 'V2Rules');
  ok(!p.writes.length, 'a file that arrived but set nothing is never run twice'); ok(p.done(), '... and the page says it did not load'); }
{ const p = page({}); p.w.PetCore = { from: 'rjs' }; p.run('rjs/pet-core.js?v=1', 'PetCore'); p.run('js/pet-core.js?v=1', '!PetCore');
  ok(p.writes.length === 1 && /js\/pet-core\.js/.test(p.writes[0]) && !/rjs/.test(p.writes[0]), 'js/pet-core.js missing (PetCore still the rjs/ one): asked again');
  p.w.PetCore = { from: 'js' }; ok(!p.done(), 'js/pet-core.js arrived on the second try: no bar'); }
{ const p = page({}); p.w.PetCore = { from: 'rjs' }; p.run('rjs/pet-core.js?v=1', 'PetCore'); p.w.PetCore = { from: 'js' }; p.run('js/pet-core.js?v=1', '!PetCore');
  ok(!p.writes.length && !p.done(), 'both pet-cores loaded: nothing asked, no bar'); }
{ const p = page({}); p.run('rjs/chain.js?v=1', 'Chain'); vm.runInContext('window.XGc()', p.ctx);
  ok(p.w.XCPETS_LOAD_FAILED === 'Chain' && p.done(), 'the second try failed too: the page is marked failed at once (no game boot) and the bar shows'); }
const v2c = fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8');
ok(/function boot\(then\) \{[\s\S]{0,400}if \(window\.XCPETS_LOAD_FAILED\)[^\n]*return; \}/.test(v2c), 'js/v2-chain.js does not boot a game whose engine scripts are missing');
{ const p = page({}); vm.runInContext('window.XGfail()', p.ctx); ok(p.done(), 'a boot-loader script that failed shows the Reload bar'); }
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), cf = /function cacheFirst[\s\S]*?\n}\n/.exec(sw);
ok(!!cf && /fetch\(req\)\.catch\(function \(\) \{[\s\S]*fetch\(req\)/.test(cf[0]), 'sw.js cacheFirst asks a failed download once more');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
