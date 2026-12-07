#!/usr/bin/env node
/* Lean page file lists (Dec 6 2026). A lean page keeps the scripts it loads later in <script type="text/plain"> lists (cemetery-lean.html
 * clArt / clFun, read by js/cem-lean.js). A merge once dropped the list's </script>, so the page's sprite <script> tags became list
 * entries: every visit asked for 'src="js/wizard-sprite.js' and '<script', the script heal took that as a broken load and reloaded the
 * page, and the probe saw every screen loaded twice. Every entry must be a real file in the repo, and no list may hold a tag. */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const OK = /^(js|css)\/[\w.-]+\.(js|css)(\?v=[\w-]+)?(#\w+)?$/;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
let lists = 0;
for (const f of pages) {
  const h = fs.readFileSync(path.join(ROOT, f), 'utf8'), re = /<script type="text\/plain" id="([\w-]+)">([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(h))) { lists++;
    const items = m[2].trim().split(/\s+/).filter(Boolean);
    ok(!/</.test(m[2]), f + ' #' + m[1] + ' holds a tag (a lost </script>?)');
    for (const u of items) { ok(OK.test(u), f + ' #' + m[1] + ': not a file path: ' + u.slice(0, 80));
      if (OK.test(u)) ok(fs.existsSync(path.join(ROOT, u.split(/[?#]/)[0])), f + ' #' + m[1] + ': missing file ' + u); }
    ok(items.length > 0, f + ' #' + m[1] + ' is empty'); }
}
ok(lists >= 2, 'found the lean Cemetery lists (' + lists + ')');
/* the page's loader skips anything that is not a file path, so one bad entry can never ask the server for junk again */
const src = fs.readFileSync(path.join(ROOT, 'js/cem-lean.js'), 'utf8');
ok((src.match(/filter\(function \(u\) \{ return LIST_OK\.test\(u\); \}\)/g) || []).length === 2, 'js/cem-lean.js filters both lists with LIST_OK');
console.log('lean-lists-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
