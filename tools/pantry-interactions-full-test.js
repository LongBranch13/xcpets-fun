#!/usr/bin/env node
/* Pantry vs everything else, forked replay = full replay: tools/pantry-interactions-test.js --full. Its own file because the full
 * replay of the live chain is about a third of that test's time, and both together reached 519 s of the 600 s limit on CI
 * (Nov 29 2026). Dev tooling only.
 *   node tools/pantry-interactions-full-test.js */
'use strict';
process.argv.push('--full');
require('./pantry-interactions-test.js');
