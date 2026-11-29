#!/usr/bin/env node
/* Pantry, forked replay = full replay: tools/pantry-test.js --full. Its own file because the full replay of the live chain is
 * about a third of pantry-test's time, and both together reached 506 s of the 600 s limit on CI (Nov 29 2026). Dev tooling only.
 *   node tools/pantry-full-test.js [--boot FILE] */
'use strict';
process.argv.push('--full');
require('./pantry-test.js');
