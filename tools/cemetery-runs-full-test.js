#!/usr/bin/env node
/* Cemetery runs, gate null = gate at tip + 1 on two full replays of the live chain: tools/cemetery-runs-test.js --full. Its own file
 * because both replays together kept cemetery-runs-test at 420-600 s of the 600 s limit on CI (Dec 2 2026). Dev tooling only.
 * replay-budget: 2 (the proof IS two whole replays from the first burn: gate null and gate at tip + 1)
 *   node tools/cemetery-runs-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./cemetery-runs-test.js');
