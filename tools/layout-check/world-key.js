#!/usr/bin/env node
/* Cache key for the browser checks' test world (Dec 3 2026). The rig's world depends only on the rule files (rsig) and the feed it is
 * built from (api/boot.json + js/block-hashes.js), so one key names one world: the 'world' job builds it once and every layout check,
 * wallet ladder and playtest job of the run (and any other run on the same PR with the same code and feed) reuses it.
 *   node tools/layout-check/world-key.js   ->  <rsig>-<sha256 of the feed inputs, 16 hex> */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), ROOT = path.resolve(__dirname, '../..');
const S = require(path.join(ROOT, 'tools/sync-server/snapshot'));
const h = crypto.createHash('sha256');
for (const f of ['api/boot.json', 'js/block-hashes.js']) h.update(fs.readFileSync(path.join(ROOT, f)));
process.stdout.write(S.rulesSig(S.loadBytes(ROOT)) + '-' + h.digest('hex').slice(0, 16) + '\n');
