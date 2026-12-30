#!/usr/bin/env node
/* Part of sync-phase1-test.js: the current tip's snapshot digest, node's replay vs Chrome's replay worker on the live chain.
 * Its own file because both replays of the live chain next to the rest of sync-phase1 passed 600 s on CI (Dec 20 2026).
 *   node tools/sync-phase1-tip-test.js */
'use strict';
const cp = require('child_process'), path = require('path');
const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'sync-phase1-test.js')],
  { stdio: 'inherit', env: Object.assign({}, process.env, { XP_PHASE1_PART: 'tip' }) });
process.exit(r.status == null ? 1 : r.status);
