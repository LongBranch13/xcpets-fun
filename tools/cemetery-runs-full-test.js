#!/usr/bin/env node
/* Cemetery runs, gate null = gate at tip + 1 on the live chain: tools/cemetery-runs-test.js --full. Its own file because those two full
 * replays were ~200 s of the test's ~280 s locally and the whole test reached the 600 s limit on CI (Dec 2 2026). Dev tooling only.
 *   node tools/cemetery-runs-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./cemetery-runs-test.js');
