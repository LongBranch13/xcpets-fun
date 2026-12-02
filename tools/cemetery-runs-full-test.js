#!/usr/bin/env node
/* Cemetery runs, the gate-null vs gate-at-tip+1 proof (two full replays of the live chain): tools/cemetery-runs-test.js --full. Its own
 * file because with it cemetery-runs-test reached the 600 s limit on CI (Dec 2 2026). Dev tooling only.
 *   node tools/cemetery-runs-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./cemetery-runs-test.js');
