#!/usr/bin/env node
/* HatchBot answers player questions (hatchbot/ask.js). Runs tools/hatchbot-ask.mjs (ES module: the Worker's own code). No network. */
'use strict';
const r = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'hatchbot-ask.mjs')], { stdio: 'inherit' });
process.exit(r.status == null ? 1 : r.status);
