#!/usr/bin/env node
/* rules-dup-name-test (Dec 5 2026): js/v2-rules.js is one big scope, so a second `function NAME(` silently REPLACES the first everywhere,
 * gate or no gate. A new crosses helper named crossOf once replaced the 1-of-1 cross-look crossOf and changed an old hybrid's body
 * (rebuild-bench DIFF at pet #89553). This test fails when two top-level functions share a name, unless their text is identical.
 *   node tools/rules-dup-name-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-rules.js'), 'utf8').split('\n');
const seen = new Map(); let fails = 0;
src.forEach((line, i) => { const m = line.match(/^  function ([A-Za-z0-9_$]+)\s*\(/); if (!m) return;
  const prev = seen.get(m[1]);
  if (prev && prev.text !== line) { fails++; console.log('FAIL two different functions named ' + m[1] + ' (lines ' + prev.n + ' and ' + (i + 1) + '): the later one replaces the first'); }
  if (!prev) seen.set(m[1], { n: i + 1, text: line }); });
console.log(fails ? fails + ' FAILED' : 'rules-dup-name-test: ' + seen.size + ' top-level functions, no clashing names');
process.exit(fails ? 1 : 0);
