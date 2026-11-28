#!/usr/bin/env node
/* Runs tools/hatchbot-kv-budget.mjs (the Worker is an ES module) so node tools/run-tests picks it up. */
'use strict';
const r = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'hatchbot-kv-budget.mjs')], { stdio: 'inherit' });
process.exit(r.status == null ? 1 : r.status);
