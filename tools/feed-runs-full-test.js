#!/usr/bin/env node
/* Feed runs (pet:fr), forked replay = full replay: tools/feed-runs-test.js --full. Its own file because the full replay of the live chain
 * pushed feed-runs-test to the 600 s limit on a busy CI machine (Dec 7 2026, PR 592). Dev tooling only.
 *   node tools/feed-runs-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./feed-runs-test.js');
