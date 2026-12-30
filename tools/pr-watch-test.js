#!/usr/bin/env node
/* PR watch (tools/pr-watch.js): which open PRs count as sitting, holds and their end dates, one alert per PR, and the hold file's shape.
 * No network. */
'use strict';
const W = require('./pr-watch');
let pass = 0, fail = 0; const ok = (n, c) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };
const now = Date.parse('2026-12-30T12:00:00Z'), ago = h => new Date(now - h * 36e5).toISOString();
const prs = [
  { number: 711, title: 'Tokenize step 2', updated_at: ago(240), mergeable_state: 'unstable', checks: 'red' },
  { number: 714, title: 'run-tests cleanup', updated_at: ago(60), mergeable_state: 'dirty', checks: 'red' },
  { number: 720, title: 'fresh', updated_at: ago(5), mergeable_state: 'clean', checks: 'running' },
  { number: 555, title: 'Eternal War', draft: true, updated_at: ago(500), mergeable_state: 'dirty' },
  { number: 575, title: 'Season looks', draft: true, updated_at: ago(100), mergeable_state: 'clean' },
  { number: 600, title: 'green one', updated_at: ago(49), mergeable_state: 'clean', checks: 'green' },
];
const hold = { 555: { since: '2026-12-30', until: '2027-01-13', why: 'war' }, 575: { since: '2026-12-20', until: '2026-12-29', why: 'looks' } };
const s = W.stale(prs, hold, now);
ok('sitting PRs: old ones, not the fresh one, not the held one', s.stale.map(r => r.number).join() === '575,600,711,714');
ok('a hold keeps a PR off the list until its end date', s.held.length === 1 && s.held[0].number === 555);
ok('a hold that ran out puts the PR back on the list and says so', s.stale.find(r => r.number === 575).expired === '2026-12-29');
ok('a draft with nothing new counts too', s.stale.some(r => r.number === 575));
ok('says why it is stuck: conflicts', /conflicts with main/.test(s.stale.find(r => r.number === 714).why));
ok('says why it is stuck: green but never merged', /green, never merged/.test(s.stale.find(r => r.number === 600).why));
const p1 = W.plan(s, null, '');
ok('first run opens the issue and alerts every sitting PR', p1.act === 'open' && p1.alert.join() === '575,600,711,714' && /stale:575,600,711,714/.test(p1.body));
const p2 = W.plan(s, { number: 9 }, p1.body);
ok('same list again: no comment, no alert', p2.act === 'none' && !p2.alert.length);
const s3 = W.stale(prs.concat([{ number: 730, title: 'new', updated_at: ago(70), mergeable_state: 'clean', checks: 'green' }]).filter(p => p.number !== 711), hold, now);
const p3 = W.plan(s3, { number: 9 }, p1.body);
ok('a new sitting PR: comment, alert only that one', p3.act === 'comment' && p3.alert.join() === '730');
const p4 = W.plan(W.stale([], hold, now), { number: 9 }, p1.body);
ok('nothing sitting closes the issue', p4.act === 'close' && !p4.alert.length);
ok('nothing sitting, no issue: nothing to do', W.plan(W.stale([], hold, now), null, '').act === 'none');
ok('the alert names the PR and what to say', /PR 730/.test(W.alertText(s3, [730], 'u')) && /land or close PR 730/.test(W.alertText(s3, [730], 'u')));
// the real hold file
const H = W.holds();
const bad = Object.keys(H).filter(k => { const h = H[k]; return !/^\d+$/.test(k) || !h.why || !/^\d{4}-\d\d-\d\d$/.test(h.since || '') || !/^\d{4}-\d\d-\d\d$/.test(h.until || '') ||
  (Date.parse(h.until) - Date.parse(h.since)) / 864e5 > 14 || h.until < h.since; });
ok('pr-hold.json: every hold names a PR, a reason, and ends at most 14 days after it starts' + (bad.length ? ' (bad: ' + bad.join(', ') + ')' : ''), !bad.length);
// on the clock
const C = require('./watch-clock');
ok('pr watch is on the watch clock (GitHub cron barely fires here)', C.CLOCK.some(c => c.wf === 'pr-watch.yml'));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
