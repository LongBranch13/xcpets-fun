#!/usr/bin/env node
/* Move/order fix on the real chain: tools/move-order-fix-test.js --full. Its own file because the check needs two full replays
 * (the gate moved back to the shop's first block, so no fork can be used), and with the forked part the test passed 600 s on CI
 * (Dec 3 2026). Dev tooling only.
 *   node tools/move-order-fix-full-test.js */
'use strict';
process.argv.push('--full');
require('./move-order-fix-test.js');
