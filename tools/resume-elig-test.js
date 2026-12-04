#!/usr/bin/env node
/* Issue 493 (Dec 3 2026): main went red because a resumed server build published a different world from a full replay. The rules keep
 * the block that gear eligibility is read at (ELIG_B) outside the world, and a resumed replay in a fresh engine started it at null, so a
 * quest that came home before the first new burn rolled its loot from the wrong pool. A resumed replay must start with the same ELIG_B
 * the full replay had at that point, whatever engine it runs in, and a full replay must start from null whatever an earlier replay left.
 * Small and fast: the first few hundred v2 burns.   node tools/resume-elig-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const S = require('./sync-server/snapshot');
const ROOT = path.resolve(__dirname, '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) fail++; };
function knownHashes() { const c = { window: {} }; c.window.window = c.window; c.self = c.window; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), c); return c.window.XCPETS_BLOCK_HASHES || {}; }
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
const all = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
const hashes = Object.assign({}, knownHashes(), boot.hashes);
const v2 = all.filter(r => r.block_index >= 971501);
const X = v2[Math.min(v2.length - 1, 400)].block_index, upTo = b => all.filter(r => r.block_index <= b);
const T = X + 3, lastBurn = upTo(T).reduce((a, r) => Math.max(a, r.block_index), 0); /* the tip runs past the last burn, as most tips do */

/* full replay to T in engine 1: ELIG_B and the world just before the tip sweeps */
const c1 = S.workerFns(); let full = null;
c1.saveCheckpoint = (enc, keys, dexPos, grand) => { full = { elig: c1.V2Rules._eligB(), json: JSON.stringify({ root: enc.root, parts: enc.parts }), keys, dexPos, grand }; };
S.replayWorld(c1, upTo(T), hashes, T, null);
ok(full && full.elig === lastBurn, 'a full replay leaves ELIG_B at the last burn\'s block (' + (full && full.elig) + ' vs ' + lastBurn + ')');

/* resume in a fresh engine 2 (as the server's next build, the page's catch-up worker and the checker do), no new burns */
const c2 = S.workerFns(); S.loadRules(c2);
c2.__txt = full.json; vm.runInContext('__v = JSON.parse(__txt); __txt = null;', c2);
const w = require('../js/v2-resume').wsDecode(c2.__v.root, c2.__v.parts); c2.__v = null;
const seen = vm.runInContext('({})', c2); full.keys.forEach(k => { seen[k] = 1; });
let res = null; c2.saveCheckpoint = () => { res = c2.V2Rules._eligB(); };
c2.__rulesIn = true; S.replayWorld(c2, upTo(T), hashes, T, null, { w, seen, dexPos: full.dexPos || 0, grand: full.grand ? 1 : 0, tip: T });
ok(res === full.elig, 'a resumed replay in a fresh engine starts with the same ELIG_B (' + res + ' vs ' + full.elig + ')');

console.log(fail ? fail + ' failed' : 'all ok'); process.exitCode = fail ? 1 : 0;
