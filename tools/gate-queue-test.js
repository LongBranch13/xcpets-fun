#!/usr/bin/env node
/* Dec 14 2026: approved rules sat with their gate off for days because no daily rules bundle was cut (Jake's one-seat removal, PR 669,
 * had to ship alone; feed by kind, PR 672, waited 3 days). Every gate still off in js/v2-rules.js must be in
 * tools/fixtures/gate-queue.json with a status:
 *   approved  Jake said yes: the bundle sets its block within a day of 'since', or this test fails.
 *   waiting   waits on the decision in 'on': fails after 'until' (at most 14 days after 'since').
 *   held      off on purpose, with 'why'.
 * Tests run daily on main, so an overdue gate opens the main-red issue.
 *   node tools/gate-queue-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let fail = 0;
function ok(c, m) { if (c) console.log('ok  ', m); else { console.log('FAIL', m); fail++; } return !!c; }
const src = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8');
const Q = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/fixtures/gate-queue.json'), 'utf8'));
const off = new Set(); const re = /\b(ACTIVATE_[A-Z0-9_]+_BLOCK)\s*=\s*null\b/g; let m;
while ((m = re.exec(src))) if (!/_set\w*\(|== null|!= null/.test(src.slice(Math.max(0, m.index - 40), m.index))) off.add(m[1]);
const day = s => Date.parse(s + 'T00:00:00Z'), DAY = 864e5;
const today = process.env.XP_TODAY || new Date().toISOString().slice(0, 10), now = day(today);
ok(off.size > 0, off.size + ' gates are off in js/v2-rules.js (' + [...off].join(', ') + ')');
for (const g of off) {
  const e = Q[g];
  if (!ok(!!e, g + ' is off and listed in tools/fixtures/gate-queue.json')) continue;
  ok(/^\d{4}-\d\d-\d\d$/.test(e.since || '') && day(e.since) <= now, g + ': since ' + e.since + ' is a past date');
  if (e.status === 'approved') ok(now <= day(e.since) + DAY, g + ': approved ' + e.since + ', the daily rules bundle sets its block within a day (today ' + today + ')' + (e.pr ? ' (PR ' + e.pr + ')' : ''));
  else if (e.status === 'waiting') {
    ok(!!e.on && /^\d{4}-\d\d-\d\d$/.test(e.until || '') && day(e.until) <= day(e.since) + 14 * DAY, g + ': waiting on ' + (e.on || '?') + ', until ' + e.until + ' (at most 14 days after ' + e.since + ')');
    ok(now <= day(e.until), g + ': the wait ended ' + e.until + ' (today ' + today + '): ask again, bundle it or remove the gate');
  } else ok(e.status === 'held' && !!e.why, g + ': held, why: ' + (e.why || '(missing)'));
}
for (const g of Object.keys(Q)) if (g[0] !== '_') ok(off.has(g), g + ' in gate-queue.json is still off in js/v2-rules.js (remove the entry once the bundle sets its block)');
/* the check itself: an approved gate two days old fails, a fresh one passes */
const late = (since, t) => day(t) <= day(since) + DAY;
ok(late('2026-12-13', '2026-12-14') && !late('2026-12-12', '2026-12-14'), 'self-check: a day passes, two days fail');
console.log(fail ? fail + ' failed' : 'all ok');
process.exit(fail ? 1 : 0);
