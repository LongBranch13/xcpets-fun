#!/usr/bin/env node
/* Stalled bodies (Dec 7 2026, soak robot: open tabs stayed on the block they loaded for hours). Page fetch helpers set a time limit
 * and cleared it as soon as the headers arrived, so a reply whose body stopped mid-way (a server restart, a dropped mobile link) never
 * ended: the caller's busy flag stayed on and that feature stopped for the rest of the visit (liveFollow's liveBusy, the Cemetery's
 * place packs, the sync read...). The limit must run until the body is read. node tools/fetch-body-limit-test.js
 *  1. No page script clears its time limit in the headers callback and then reads the body with no limit
 *     (`(r) { ... clearTimeout(t) ... return r.json() }`). A helper that arms a new body limit, or reads the body first, passes.
 *  2. The real helpers (js/v2-split.js getJson, js/xcp-lean.js getJson) end a stalled body: run with a fetch whose body never finishes. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const dirs = ['js', 'tg', 'rjs'], bad = [];
const RE = /\(r\)\s*\{([^{}]*?)clearTimeout\((\w+)\)([^{}]*?)return\s+r\.(json|text|arrayBuffer)\(\)\s*;?\s*\}/g;
for (const d of dirs) {
  const dir = path.join(ROOT, d); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.js$/.test(f) || /\.min\.js$/.test(f)) continue;
    const src = fs.readFileSync(path.join(dir, f), 'utf8'); let m; RE.lastIndex = 0;
    while ((m = RE.exec(src))) { const line = src.slice(0, m.index).split('\n').length; const ln = src.split('\n')[line - 1] || '';
      if (/body-limit-ok/.test(ln)) continue; bad.push(d + '/' + f + ':' + line); }
  }
}
ok(bad.length === 0, 'no page script ends its time limit at the headers and then reads the body without one' + (bad.length ? ': ' + bad.join(', ') : ''));
/* the real helpers, with a body that never finishes */
function stallFetch() {
  return function (url, opt) {
    const sig = opt && opt.signal;
    return Promise.resolve({ ok: true, status: 200, json: () => new Promise((res, rej) => { if (sig) sig.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); }); }) });
  };
}
function fastTimers(ctx) { ctx.setTimeout = (fn, ms) => setTimeout(fn, Math.min(ms, 30)); ctx.clearTimeout = clearTimeout; }
(async () => {
  /* js/v2-split.js getJson */
  const sp = fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8');
  const a = sp.indexOf('  function getJson(url, ms, fresh) {'), b = sp.indexOf('  function dirOf(', a);
  ok(a > 0 && b > a, 'js/v2-split.js getJson found');
  const c1 = { fetch: stallFetch(), AbortController, Promise }; fastTimers(c1); vm.createContext(c1);
  vm.runInContext(sp.slice(a, b) + '; this.getJson = getJson;', c1);
  const r1 = await Promise.race([c1.getJson('https://x/y', 10).then(() => 'answered', () => 'ended'), new Promise(r => setTimeout(() => r('stuck'), 2000))]);
  ok(r1 === 'ended', 'v2-split getJson ends a reply whose body never finishes (' + r1 + ')');
  /* js/xcp-lean.js getJson */
  const xl = fs.readFileSync(path.join(ROOT, 'js/xcp-lean.js'), 'utf8');
  const a2 = xl.indexOf('  function getJson(url, ms, init) {'); let b2 = xl.indexOf('\n  function ', a2 + 10);
  ok(a2 > 0 && b2 > a2, 'js/xcp-lean.js getJson found');
  const c2 = { fetch: stallFetch(), AbortController, Promise, Object }; fastTimers(c2); vm.createContext(c2);
  vm.runInContext(xl.slice(a2, b2) + '; this.getJson = getJson;', c2);
  const r2 = await Promise.race([c2.getJson('https://x/y', 10), new Promise(r => setTimeout(() => r('stuck'), 2000))]);
  ok(r2 && r2.ok === false && r2.error === 'slow', 'xcp-lean getJson answers { ok: false, error: "slow" } for a body that never finishes (' + JSON.stringify(r2) + ')');
  console.log(`fetch-body-limit-test: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
