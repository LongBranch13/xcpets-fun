#!/usr/bin/env node
/* Move/order fix on the real chain: tools/move-order-fix-test.js --full. Its own file because the gate moved back to the shop's first block
 * needs a whole replay of its own (no checkpoint holds that past), and with the forked part the test passed 600 s on CI (Dec 3 2026).
 * Dec 20 2026: the real gate's side reads the run's shared checkpoint instead of a second whole replay (600 s again on Dec 18-19). Dev tooling only.
 * Dec 25 2026: both sides stop at block 978,830, so it no longer grows with the chain.
 * replay-budget: 2 (the real gate's side builds the shared eras when no other test has yet)
 *   node tools/move-order-fix-full-test.js */
'use strict';
process.argv.push('--full');
require('./move-order-fix-test.js');
