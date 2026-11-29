#!/usr/bin/env node
/* Pool Dip, forked replay = full replay: tools/dip-test.js --full. Its own file because the full replay of the live chain is
 * about a third of dip-test's time, and both together reached 594 s of the 600 s limit on CI (Nov 29 2026). Dev tooling only.
 *   node tools/dip-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./dip-test.js');
