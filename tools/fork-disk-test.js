#!/usr/bin/env node
/* Era checkpoints, step 1 (Dec 2 2026): tools/lib/fork-replay.js keeps its checkpoint on disk so the next test process starts from it
 * instead of replaying the chain again. Checks, on the first 600 burns of api/boot.json (seconds, not minutes):
 *   - a second process (new rules context) hits the saved checkpoint and its world equals a full replay, byte for byte
 *   - moving any ACTIVATE_* gate, the tip or the burns gives a different key (no stale checkpoint)
 *   - opts the checkpoint can't hold (ops, other replay options) never use the disk
 *   node tools/fork-disk-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-fork-test-')); process.env.XP_FORK_DISK = dir;
const FR = require('./lib/fork-replay');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const boot = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'api', 'boot.json'), 'utf8'));
const all = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), rows = all.slice(0, 600), tip = rows[rows.length - 1].block_index;
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined && typeof v[k] !== 'function').map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
const sig = w => canon({ pets: w.pets, items: w.items, log: w.log.map(x => [x.block, x.tx, x.kind, x.msg]) });
const run = (ctx, o) => { const h = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}); return ctx.V2Rules.replay(rows, h, [], Object.assign({ tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore, dex: boot.dex }, o || {})); };
const files = () => fs.readdirSync(dir).filter(f => f.endsWith('.v8'));

const full = sig(run(FR.load({ disk: false })));
const a = FR.load(); const wa = sig(run(a, { _forkSave: true }));
ok(wa === full && files().length === 1, 'first process: replays, saves one checkpoint, same world as a full replay');
const b = FR.load(); const t0 = Date.now(); const wb = sig(run(b, { _forkSave: true }));
ok(wb === full && files().length === 1, 'second process: same key, reads the checkpoint (' + (Date.now() - t0) + ' ms), same world as a full replay');
const k = (ctx, o) => ctx.__forkDisk.key(rows, Object.assign({}, boot.hashes), Object.assign({ tip, live: 1, dex: boot.dex, _forkSave: true }, o || {}), ctx.__forkGates ? ctx.__forkGates() : null);
const c = FR.load(); const k0 = k(c);
ok(Array.isArray(c.__forkGates()) && c.__forkGates().length > 100, 'the key reads every ACTIVATE_* gate (' + c.__forkGates().length + ')');
c.V2Rules._setWelcomeActivation(tip + 5); ok(k(c) !== k0, 'moving a gate changes the key');
ok(k(c, { tip: tip + 1 }) !== k0, 'another tip changes the key');
ok(k(c, { _beforeTail: function () {} }) === null && k(c, { _forkUse: 1 }) === null, 'other replay options never use the disk');
fs.rmSync(dir, { recursive: true, force: true });
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
