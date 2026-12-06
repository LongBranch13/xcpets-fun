#!/usr/bin/env node
/* Browser launch guard (Nov 30 2026). CI has playwright-core only (no bundled browsers) and the runner's Google Chrome. A test that calls
 * chromium.launch() without a real browser path goes red there ("Executable doesn't exist ... npx playwright install"), as
 * pick-tab-search-test did on every PR the day it landed. Every launch in a tools/*-test.js (run-tests runs them on CI) must pass launchOpts() (tools/lib/chrome.js) or its own
 * executablePath / options object. 'launch-guard-ok' on the line, with a reason, for a launch that is meant.   node tools/browser-launch-guard-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const T = __dirname; let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const files = []; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'fixtures') walk(f); } else if (/\.(js|mjs)$/.test(e.name)) files.push(f); }); })(T);
const bad = [];
files.filter(f => /-test\.(js|mjs)$/.test(f)).forEach(f => fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
  if (/^\s*(\*|\/\/|\/\*)/.test(l) || !/\.launch\(/.test(l) || /launch-guard-ok/.test(l)) return;
  const m = /\.launch\((.*?)\)\s*[,;)]/.exec(l), arg = m ? m[1].trim() : null; if (arg == null) return;
  /* no options, {}, or "CHROME ? {...} : {}" alone: Playwright's own browser whenever CHROME is unset (run-tests never sets it) */
  /* Dec 4 2026: an inline options object with no browser path ({ args: ['--no-sandbox'] }) is Playwright's own browser too (status-chip-test) */
  if (!arg || /^\{\s*\}$/.test(arg) || (/\?/.test(arg) && /:\s*\{\s*\}$/.test(arg) && !/Object\.assign/.test(arg)) || (/^\{[^}]*\}$/.test(arg) && !/executablePath|channel/.test(arg))) bad.push(path.relative(T, f) + ':' + (i + 1));
}));
ok(!bad.length, 'every browser launch in tools/ names a real browser (launchOpts)' + (bad.length ? ': ' + bad.join(', ') : ''));
const { launchOpts } = require('./lib/chrome'); const o = launchOpts();
ok(o.headless === true && (!o.executablePath || fs.existsSync(o.executablePath)), 'launchOpts: ' + (o.executablePath || "Playwright's own browser"));
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
