#!/usr/bin/env node
/* burnwatch: the checks live in tools/burnwatch-check.mjs (ES module, like hatchbot/*.js); this file runs them for tools/run-tests. */
'use strict';
const r = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'burnwatch-check.mjs')], { stdio: 'inherit' });
process.exit(r.status == null ? 1 : r.status);
