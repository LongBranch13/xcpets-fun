#!/usr/bin/env node
/* The plain reference replay of the live burn list for resume-equiv-live / -half / -back (Dec 7 2026, main red #615: -live did this replay
 * and its patched one in one file and hit the suite's 600 s limit on a busy CI part). tools/run-tests runs this first and starts those three
 * after it, so they read its answer from the run's shared folder (XP_FORK_DISK). Each of them still works alone (it replays what it misses).
 *   node tools/resume-equiv-ref-test.js */
'use strict';
const cp = require('child_process'), path = require('path');
const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'resume-equiv-test.js')],
  { stdio: 'inherit', env: Object.assign({}, process.env, { XP_LIVE_ONLY: 'ref' }) });
process.exit(r.status == null ? 1 : r.status);
