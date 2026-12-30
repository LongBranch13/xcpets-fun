#!/usr/bin/env node
/* main-red alert (Nov 29 2026): one issue while main's tests are red, a comment only when the failing list changes, closed when green.
 * Also checks the tests workflow runs it on main (push, daily, by hand) and never on a pull request.   node tools/main-red-alert-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const { plan, slowPlan, read } = require('./main-red-alert');
const red = { bad: 2, tests: 300, failing: [{ test: 'gear-drops-test.js', lines: ['gate off: ...'] }, { test: 'new-life-test.js', lines: ['switched on early'] }] };
const green = { bad: 0, tests: 300, failing: [] };
let p = plan(red, null, ''); ok(p.act === 'open' && /gear-drops, new-life/.test(p.title) && /`gear-drops-test.js`/.test(p.body), 'red, no issue: opens one naming the tests');
const again = plan(red, { number: 7 }, p.body); ok(again.act === 'none', 'red again with the same tests: no new comment');
p = plan({ bad: 1, tests: 300, failing: [red.failing[0]] }, { number: 7 }, p.body); ok(p.act === 'comment' && /Changed/.test(p.body), 'the failing list changed: one comment');
ok(plan({ bad: 1, tests: 300, failing: [red.failing[0]] }, { number: 7 }, p.body).act === 'none', 'and no second comment for that list');
ok(plan(green, { number: 7 }, p.body).act === 'close', 'green with an open issue: closes it');
ok(plan(green, null, '').act === 'none', 'green, nothing open: nothing to do');
const r = read(path.join(os.tmpdir(), 'no-such-report-' + process.pid + '.json')); ok(r.bad === 1 && /did not finish/.test(r.failing[0].lines[0]), 'no report (suite crashed or timed out) counts as red');
/* slow-tests issue (Dec 20 2026): tests over 420 s of their own time on main, before they start failing every PR at 600 s */
const slow = { bad: 0, tests: 300, failing: [], slow: [{ test: 'new-life-test.js', s: 512 }, { test: 'dip-full-test.js', s: 431 }] };
let q = slowPlan(slow, null, ''); ok(q.act === 'open' && /new-life, dip-full/.test(q.title) && /512 s/.test(q.body), 'slow tests, no issue: opens one listing them with their seconds');
ok(slowPlan(slow, { number: 9 }, q.body).act === 'none', 'same slow tests: no new comment');
ok(slowPlan({ bad: 0, tests: 300, failing: [], slow: [] }, { number: 9 }, q.body).act === 'close', 'none slow any more: closes it');
ok(slowPlan({ bad: 1, tests: 0, failing: [{ test: 'run-tests part 2/3', lines: [] }], slow: [] }, { number: 9 }, q.body).act === 'none', 'a run whose parts did not all finish leaves the slow-tests issue alone');
ok(slowPlan(red, null, '').act === 'none' && slowPlan(read(path.join(os.tmpdir(), 'no-such-report-' + process.pid + '.json')), { number: 9 }, '').act === 'none', 'red with no slow list, or no report: nothing to do');
const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'tests.yml'), 'utf8');
ok(/schedule:/.test(wf) && /workflow_dispatch/.test(wf), 'tests workflow also runs on a schedule and by hand (the chain moves between code pushes)');
ok(/main-red-alert\.js/.test(wf) && /--report/.test(wf), 'tests workflow writes the report and runs the alert');
ok(/github\.event_name != 'pull_request'/.test(wf) && /github\.ref == 'refs\/heads\/main'/.test(wf), 'the alert step runs only on main, never for a pull request');
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
