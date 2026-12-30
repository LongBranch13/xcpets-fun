#!/usr/bin/env node
/* Cemetery runs, gate null = gate at the next block on two full replays of the real chain up to a fixed past block: tools/cemetery-runs-test.js --full. Its own file
 * because both replays together kept cemetery-runs-test at 420-600 s of the 600 s limit on CI (Dec 2 2026). Dev tooling only.
 * replay-budget: 2 (the proof IS two whole replays from the first burn: gate null and gate at the next block)
 *   node tools/cemetery-runs-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./cemetery-runs-test.js');
