#!/usr/bin/env node
/* Config guard (Dec 3 2026). rjs/config.js sets XCPETS_CONFIG (network, Counterparty nodes). When its download failed, every chain and
 * wallet script after it threw ("Cannot read properties of undefined (reading 'read')" in rjs/chain.js, "... (reading 'network')" in
 * js/v2-wallet.js) and the page stayed half-broken with no message. Seen in the layout-check robot (screens tablet, pet.html and
 * tokens.html) and possible for any player whose phone drops one download. Every page that loads rjs/config.js must:
 *   1. ask for the same file once more right after it when XCPETS_CONFIG is missing (before any script that reads it), and
 *   2. show a plain "did not load" bar with a Reload button when it is still missing.
 * Also checks sw.js asks a failed download once more. Runs the guard's own code with a stubbed document.
 *   node tools/config-guard-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; return c; };
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat(['templates/game.html']).filter(f => fs.existsSync(path.join(ROOT, f)));
let n = 0;
for (const f of pages) {
  const h = fs.readFileSync(path.join(ROOT, f), 'utf8'), m = /<script src="(rjs\/config\.js\?v=[^"]+)"><\/script>/.exec(h);
  if (!m) continue; n++;
  const after = h.slice(m.index + m[0].length), e1 = after.indexOf("');}</script>"), g2 = e1 > 0 ? /^<script>([\s\S]*?)<\/script>/.exec(after.slice(e1 + 13)) : null;
  const g = after.startsWith('<script>') && e1 > 0 && g2 ? [after.slice(0, e1 + 13 + g2[0].length), after.slice(8, e1 + 4), g2[1]] : null;
  if (!ok(!!g && /config-guard/.test(g[1]) && /cfgMissing/.test(g[2]), f + ': guard + Reload bar right after rjs/config.js')) continue;
  /* run the guard: missing config -> writes the same script tag; present -> writes nothing */
  const wrote = []; const ctx = { window: {}, document: { write: s => wrote.push(s) } }; vm.createContext(ctx); vm.runInContext(g[1], ctx);
  ok(wrote.length === 1 && wrote[0].includes('src="' + m[1] + '"'), f + ': a missing config asks for the same file again');
  const w2 = []; const c2 = { window: { XCPETS_CONFIG: {} }, document: { write: s => w2.push(s) } }; vm.createContext(c2); vm.runInContext(g[1], c2);
  ok(w2.length === 0, f + ': a loaded config asks for nothing');
  const chain = after.indexOf('rjs/chain.js'), wallet = after.indexOf('js/v2-wallet.js');
  ok(chain < 0 || chain > g[0].length, f + ': the guard runs before rjs/chain.js');
  ok(wallet < 0 || wallet > g[0].length, f + ': the guard runs before js/v2-wallet.js');
}
ok(n >= 20, n + ' pages load rjs/config.js');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), cf = /function cacheFirst[\s\S]*?\n}\n/.exec(sw);
ok(!!cf && /fetch\(req\)\.catch\(function \(\) \{[\s\S]*fetch\(req\)/.test(cf[0]), 'sw.js cacheFirst asks a failed download once more');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
