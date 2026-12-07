#!/usr/bin/env node
/* one-of-ones-test (Dec 6 2026, art tools). The 1-of-1 pets Bo Jackson, Rarepigeon and Old Hickory Pepe are drawn from baked files
 * whose Python makers were lost. Their editable source is art/one-of-ones/<key>.sprite; this fails when a baked js file no longer
 * matches its source (someone hand-edited the js, or edited the source and forgot to bake), or a source has a bad frame or letter.
 *   node tools/one-of-ones-test.js      (fix: node tools/art/one-of-ones.js bake <key>) */
'use strict';
const { execFileSync } = require('child_process'), path = require('path');
const tool = path.join(__dirname, 'art', 'one-of-ones.js');
let out = '', code = 0;
try { out = execFileSync(process.execPath, [tool, 'check'], { encoding: 'utf8' }); } catch (e) { out = (e.stdout || '') + (e.stderr || ''); code = 1; }
process.stdout.write(out);
const { read, KEYS } = require(tool.replace(/\.js$/, ''));
let bad = 0;
for (const k of Object.keys(KEYS)) { const s = read(k); const ok = s.data.STAGES.length === 6; console.log((ok ? 'ok   ' : 'FAIL ') + k + ': 6 stages (Egg .. Mythic)'); if (!ok) bad++; }
console.log('one-of-ones: ' + (code || bad ? 'FAILED' : 'all passed')); process.exit(code || bad ? 1 : 0);
