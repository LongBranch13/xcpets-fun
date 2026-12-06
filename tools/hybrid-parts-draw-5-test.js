#!/usr/bin/env node
/* HYBRID PARTS DRAW, stage 5 (Elder). The same checks as tools/hybrid-parts-draw-test.js at stage 5, in its own file so each stays well under
 * the 600 s test limit on CI (both stages in one file were cut off at 10 min). */
'use strict';
process.argv.push('--stage5');
require('./hybrid-parts-draw-test.js');
