#!/usr/bin/env node
/* Merge the reports of run-tests --shard parts into one (workflow tests, job report). A part with no report crashed or timed out: that
 * counts as a failure, as main-red-alert.js treats a missing report. Exits 1 when anything failed, so the job is the suite's one result.
 *   node tools/run-tests-merge.js N DIR OUT.json      (DIR holds tests-report-1.json ... tests-report-N.json) */
'use strict';
const fs = require('fs'), path = require('path');
function merge(n, dir) { const out = { bad: 0, failing: [], slow: [], held: [], tests: 0, known: 0, skips: 0, parts: [], at: new Date().toISOString() };
  for (let k = 1; k <= n; k++) { let r = null; try { r = JSON.parse(fs.readFileSync(path.join(dir, 'tests-report-' + k + '.json'), 'utf8')); } catch (e) {}
    if (!r) { out.bad++; out.failing.push({ test: 'run-tests part ' + k + '/' + n, lines: ['the part did not finish (no report): see the run'] }); out.parts.push(null); continue; }
    out.bad += r.bad | 0; out.failing = out.failing.concat(r.failing || []); out.slow = out.slow.concat(r.slow || []); out.held = out.held.concat(r.held || []); out.tests += r.tests | 0; out.known += r.known | 0; out.skips += r.skips | 0; out.parts.push({ bad: r.bad | 0, tests: r.tests | 0 }); }
  out.slow.sort((a, b) => b.s - a.s); return out; }
/* Dec 4 2026: test-times.json went stale whenever threads added tests (21 new ones failed every PR's shard check). Main's runs now keep
 * the times themselves: the parts' reports carry each test's seconds, laid over the last known times and saved in the Actions cache.
 * Tests that no longer exist are dropped; a test that timed out keeps its old time. */
function mergeTimes(n, dir, base, testsDir) { const out = Object.assign({}, base || {});
  for (let k = 1; k <= n; k++) { try { Object.assign(out, JSON.parse(fs.readFileSync(path.join(dir, 'tests-report-' + k + '.json'), 'utf8')).times || {}); } catch (e) {} }
  if (testsDir) { const have = new Set(fs.readdirSync(testsDir).filter(f => /-test\.js$/.test(f))); Object.keys(out).forEach(f => { if (!have.has(f)) delete out[f]; }); }
  return Object.fromEntries(Object.keys(out).sort().map(f => [f, out[f]])); }
module.exports = { merge, mergeTimes };
if (require.main === module && process.argv[2] === '--times') { /* run-tests-merge.js --times N DIR BASE.json OUT.json */
  const [, n, dir, baseF, outF] = process.argv.slice(2); let base = {}; try { base = JSON.parse(fs.readFileSync(baseF, 'utf8')); } catch (e) {}
  if (!Object.keys(base).length) try { base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'test-times.json'), 'utf8')); } catch (e) {}
  const t = mergeTimes(+n || 3, dir, base, __dirname); fs.mkdirSync(path.dirname(path.resolve(outF)), { recursive: true }); fs.writeFileSync(outF, JSON.stringify(t, null, 0).replace(/,"/g, ',\n"'));
  console.log('test times: ' + Object.keys(t).length + ' tests'); process.exit(0); }
else if (require.main === module) { const [n, dir, file] = process.argv.slice(2), r = merge(+n || 3, dir);
  fs.writeFileSync(file, JSON.stringify(r, null, 1));
  console.log(r.bad ? r.bad + ' problem(s):\n' + r.failing.map(f => '  ' + f.test + ': ' + (f.lines || []).slice(0, 3).join(' / ')).join('\n') : 'all ' + r.tests + ' test files pass in ' + n + ' parts');
  process.exit(r.bad ? 1 : 0); }
