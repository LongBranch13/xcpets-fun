/* Builds the run's shared replay checkpoint (tools/lib/fork-replay.js: the live chain at the feed tip, and the eras on the way) in a process of
 * its own. Dec 29 2026: whichever test happened to start first had to build it, 300-500 s on a busy CI machine out of that test's own 600 s, so
 * a test nobody had touched timed out (backdrop-test, PR 754). tools/run-tests starts this before the first test; tests that need the
 * checkpoint wait for its lock as before, and that wait is left out of their time. If it fails, the first test builds it as before. */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const c = require('./fork-replay').load(), boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
c.V2Rules.replay(rows, Object.assign({}, c.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), [], { tip, live: c.LiveEngine && c.LiveEngine.RealCore, dex: boot.dex, _forkSave: true });
