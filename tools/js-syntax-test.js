#!/usr/bin/env node
/* js-syntax-test (Dec 3 2026, zombie audit): every browser script must parse. A stray apostrophe in a quoted page string
 * (js/v2-mg-road.js "a Mythic zombie's bar") broke every game page with "Unexpected identifier 's'" and no node test noticed,
 * because tests load only the scripts they exercise. This parses every classic script the site serves. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), dirs = ['js', 'tg', 'rjs', '.'];
let n = 0, bad = [];
for (const d of dirs) { const dir = path.join(root, d); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) { if (!/\.js$/.test(f)) continue; const p = path.join(dir, f), src = fs.readFileSync(p, 'utf8');
    if (/^\s*(import|export)\s/m.test(src)) continue; /* ES modules are checked by their own tests */
    try { new vm.Script(src.replace(/^#!.*/, ''), { filename: p }); n++; } catch (e) { bad.push(path.relative(root, p) + ': ' + e.message); } } }
bad.forEach(b => console.log('FAIL ' + b));
console.log(bad.length ? bad.length + ' file(s) do not parse' : 'js-syntax: ' + n + ' scripts parse');
process.exit(bad.length ? 1 : 0);
