#!/usr/bin/env node
/* Watch clock (Dec 3 2026): GitHub's cron barely fired (world watch 4 timer runs in 3 days), so the api-feed loop starts overdue watch
 * workflows (tools/watch-clock.js). No network, starts nothing.
 *   node tools/watch-clock-test.js */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const fails = []; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails.push(n); };
const C = require('./watch-clock.js'), now = Date.parse('2026-12-03T06:00:00Z'), min = 60e3, at = m => new Date(now - m * min).toISOString();
ok('Dec 3: world watch last ran 39 min ago (15 min period) -> start it', C.due([{ created_at: at(39), status: 'completed' }], 15, now).start === true);
ok('ran 10 min ago -> wait', C.due([{ created_at: at(10), status: 'completed' }], 15, now).start === false);
ok('a timer run a little late (18 min) is not doubled', C.due([{ created_at: at(18), status: 'completed' }], 15, now).start === false);
ok('queued or running -> never a second one (tests add 3 jobs to the lanes)', C.due([{ created_at: at(2000), status: 'queued' }], 24 * 60, now).start === false &&
  C.due([{ created_at: at(5), status: 'in_progress' }, { created_at: at(3000), status: 'completed' }], 24 * 60, now).start === false);
ok('never ran -> start', C.due([], 15, now).start === true);
ok('newest run decides, whatever the order', C.due([{ created_at: at(500), status: 'completed' }, { created_at: at(3), status: 'completed' }], 15, now).start === false);
const files = C.CLOCK.map(c => c.wf);
ok('every clocked workflow exists and can be started by hand', files.every(f => { const p = path.join(ROOT, '.github/workflows', f); return fs.existsSync(p) && /workflow_dispatch/.test(fs.readFileSync(p, 'utf8')); }));
ok('world watch is on the clock at 15 min', C.CLOCK.some(c => c.wf === 'worldwatch.yml' && c.every === 15));
const feed = fs.readFileSync(path.join(ROOT, '.github/workflows/api-feed.yml'), 'utf8');
ok('api-feed runs the clock on every run (watch-only runs fetch it too)', /node tools\/watch-clock\.js/.test(feed) && /sparse-checkout:[^\n]*tools\/watch-clock\.js/.test(feed));
if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); } console.log('\nall passed');
