#!/usr/bin/env node
/* Merge the reports of run-tests --shard parts into one (workflow tests, job report). A part with no report crashed or timed out: that
 * counts as a failure, as main-red-alert.js treats a missing report. Exits 1 when anything failed, so the job is the suite's one result.
 *   node tools/run-tests-merge.js N DIR OUT.json      (DIR holds tests-report-1.json ... tests-report-N.json) */
'use strict';
const fs = require('fs'), path = require('path');
function merge(n, dir) { const out = { bad: 0, failing: [], tests: 0, known: 0, skips: 0, parts: [], at: new Date().toISOString() };
  for (let k = 1; k <= n; k++) { let r = null; try { r = JSON.parse(fs.readFileSync(path.join(dir, 'tests-report-' + k + '.json'), 'utf8')); } catch (e) {}
    if (!r) { out.bad++; out.failing.push({ test: 'run-tests part ' + k + '/' + n, lines: ['the part did not finish (no report): see the run'] }); out.parts.push(null); continue; }
    out.bad += r.bad | 0; out.failing = out.failing.concat(r.failing || []); out.tests += r.tests | 0; out.known += r.known | 0; out.skips += r.skips | 0; out.parts.push({ bad: r.bad | 0, tests: r.tests | 0 }); }
  return out; }
module.exports = { merge };
if (require.main === module) { const [n, dir, file] = process.argv.slice(2), r = merge(+n || 3, dir);
  fs.writeFileSync(file, JSON.stringify(r, null, 1));
  console.log(r.bad ? r.bad + ' problem(s):\n' + r.failing.map(f => '  ' + f.test + ': ' + (f.lines || []).slice(0, 3).join(' / ')).join('\n') : 'all ' + r.tests + ' test files pass in ' + n + ' parts');
  process.exit(r.bad ? 1 : 0); }
