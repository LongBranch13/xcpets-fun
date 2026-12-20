#!/usr/bin/env node
/* Era checkpoints, step 1 (Dec 2 2026): tools/lib/fork-replay.js keeps its checkpoint on disk so the next test process starts from it
 * instead of replaying the chain again. Checks, on the first 600 burns of api/boot.json (seconds, not minutes):
 *   - a second process (new rules context) hits the saved checkpoint and its world equals a full replay, byte for byte
 *   - moving any ACTIVATE_* gate, the tip or the burns gives a different key (no stale checkpoint)
 *   - opts the checkpoint can't hold (ops, other replay options) never use the disk
 *   - two test files starting together (Dec 3 2026): one builds the checkpoint, the other waits for it and reads it (both equal a full
 *     replay); a lock left by a dead process is taken over
 *   node tools/fork-disk-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const CHILD = process.argv[2] === '--child';
const dir = CHILD ? process.argv[3] : fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-fork-test-')); process.env.XP_FORK_DISK = dir;
const FR = require('./lib/fork-replay');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
/* Dec 5 2026: pantry-test loaded the rules with its own copy of the loader (fork-replay's patchRules, but no on-disk store), so it and
 * pantry-full never shared a checkpoint and pantry-full hit the 600 s limit on CI. A test that forks replays loads through fork-replay's load(). */
if (!CHILD) { const T = require('path').join(__dirname), own = require('fs').readdirSync(T).filter(f => /-test\.js$/.test(f) && f !== 'fork-disk-test.js')
    .filter(f => { const s = require('fs').readFileSync(require('path').join(T, f), 'utf8'); return /fork-replay['"]\)\.patchRules|\{[^}]*\bpatchRules\b[^}]*\}\s*=\s*require\(['"]\.\/lib\/fork-replay/.test(s); });
  ok(!own.length, 'every forked test loads through fork-replay load() (on-disk checkpoint): ' + (own.join(', ') || 'none with its own loader')); }
const boot = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'api', 'boot.json'), 'utf8'));
const all = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), rows = all.slice(0, 600), tip = rows[rows.length - 1].block_index;
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined && typeof v[k] !== 'function').map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
const sig = w => canon({ pets: w.pets, items: w.items, log: w.log.map(x => [x.block, x.tx, x.kind, x.msg]) });
const run = (ctx, o) => { const h = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}); return ctx.V2Rules.replay(rows, h, [], Object.assign({ tip, live: ctx.LiveEngine && ctx.LiveEngine.RealCore, dex: boot.dex }, o || {})); };
const files = () => fs.readdirSync(dir).filter(f => f.endsWith('.v8'));
if (CHILD) { const c = FR.load(); const w = sig(run(c, { _forkSave: true })); process.stdout.write(JSON.stringify({ sig: require('crypto').createHash('sha256').update(w).digest('hex'), stats: c.__forkDisk.stats }) + '\n'); process.exit(0); }

const full = sig(run(FR.load({ disk: false })));
const a = FR.load(); const wa = sig(run(a, { _forkSave: true }));
ok(wa === full && files().length === 1, 'first process: replays, saves one checkpoint, same world as a full replay');
const b = FR.load(); const t0 = Date.now(); const wb = sig(run(b, { _forkSave: true }));
ok(wb === full && files().length === 1, 'second process: same key, reads the checkpoint (' + (Date.now() - t0) + ' ms), same world as a full replay');
const k = (ctx, o) => ctx.__forkDisk.key(rows, Object.assign({}, boot.hashes), Object.assign({ tip, live: 1, dex: boot.dex, _forkSave: true }, o || {}), ctx.__forkGates ? ctx.__forkGates() : null);
const c = FR.load(); const k0 = k(c);
ok(Array.isArray(c.__forkGates()) && c.__forkGates().length > 100, 'the key reads every ACTIVATE_* gate (' + c.__forkGates().length + ')');
/* a gate that is off in the rules file and only compared with blocks (pure, checks for null): Dec 20 2026, era checkpoints */
const GI = c.__forkGates().findIndex((v, i) => v === null && c.__forkDisk.pure[i] && c.__forkDisk.nullSafe[i]);
c.__forkSetGate(GI, tip - 5); ok(GI >= 0 && k(c) !== k0, 'moving a gate to a block at or below the tip changes the key');
c.__forkSetGate(GI, tip + 5); const kUp = k(c); c.__forkSetGate(GI, null);
ok(kUp === k(c) && kUp === k0, 'a gate above the tip, or off, reads as off: the key stays (' + c.__forkDisk.gateNames[GI] + ')');
const WI = c.__forkDisk.gateNames.indexOf('ACTIVATE_WAR_BLOCK'); c.__forkSetGate(WI, tip + 5); const kW = k(c); c.__forkSetGate(WI, c.__forkDefault[WI]);
ok(WI >= 0 && kW !== k0 && k(c) === k0, 'a gate whose rules act while it is set (the war: warSweep, War-borns) keeps its exact value in the key');
const sorted = c.__forkDisk.key(rows, boot.hashes, { tip, live: 1, dex: boot.dex, _forkSave: true }, c.__forkGates()), shuffled = c.__forkDisk.key(rows.slice().reverse(), boot.hashes, { tip, live: 1, dex: boot.dex, _forkSave: true }, c.__forkGates());
ok(sorted === shuffled, 'the same burns in another order give the same key (the rules sort them by block and tx_index)');
ok(k(c, { tip: tip + 1 }) !== k0, 'another tip changes the key');
ok(k(c, { _beforeTail: function () {} }) === null && k(c, { _forkUse: 1 }) === null, 'other replay options never use the disk');
fs.rmSync(dir, { recursive: true, force: true });
(async () => {
  const cp = require('child_process'), crypto = require('crypto'), fullH = crypto.createHash('sha256').update(full).digest('hex');
  const kid = d => new Promise(res => { let o = ''; const p = cp.spawn(process.execPath, [__filename, '--child', d]); p.stdout.on('data', x => { o += x; }); p.on('close', () => { try { res(JSON.parse(o)); } catch (e) { res({ out: o }); } }); });
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-fork-test-'));
  const first = kid(d2); await new Promise(r => setTimeout(r, 300)); const [r1, r2] = await Promise.all([first, kid(d2)]);
  const st = [r1, r2].map(r => r.stats || {});
  ok(r1.sig === fullH && r2.sig === fullH, 'two test files at once: both worlds equal a full replay');
  ok(st.filter(s => s.builds === 1).length === 1 && st.filter(s => s.hits === 1).length === 1 && st.some(s => s.waits > 0), 'two test files at once: one builds the checkpoint, the other waits for it and reads it (' + JSON.stringify(st) + ')');
  ok(!fs.readdirSync(d2).some(f => f.endsWith('.lock')), 'the lock is gone once the checkpoint is saved');
  fs.rmSync(d2, { recursive: true, force: true });
  const d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-fork-test-')), dead = cp.spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout;
  const c3 = FR.load(), k3 = c3.__forkDisk.key(rows, Object.assign({}, c3.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), { tip, live: 1, dex: boot.dex, _forkSave: true }, c3.__forkGates());
  fs.writeFileSync(path.join(d3, k3 + '.lock'), dead); /* the lock of a test that was killed mid-replay (timeout): its pid is gone */
  const t1 = Date.now(), r3 = await kid(d3);
  ok(r3.sig === fullH && (r3.stats || {}).builds === 1 && Date.now() - t1 < 120000, /* time-cap-ok: far under the 300 s wait cap a dead lock would cost */ 'a lock left by a dead process does not block the next test');
  fs.rmSync(d3, { recursive: true, force: true });
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
