#!/usr/bin/env node
/* Mythic owner head start, full history replays the same with the rule on and off: tools/mythic-headstart-test.js --full.
 * Its own file because its two full replays of the live chain plus the scenarios passed the 600 s limit on CI (Dec 4 2026).
 * Dev tooling only. Nothing is signed or sent.
 *   node tools/mythic-headstart-full-test.js */
'use strict';
process.argv.push('--full');
require('./mythic-headstart-test.js');
