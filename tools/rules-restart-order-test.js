#!/usr/bin/env node
/* Dec 1 2026 (HatchBot: "the burn check is down"): every rules merge restarted the game server at once, and the new process had no burn
 * check until its first follow step AND a full world build for the new rules were done (~15 min), while the pages still on the old rules
 * lost their server check too. And after any restart, a catch-up build ran before the check service could load, so the check waited for
 * the whole build. This test runs the real decisions from tools/sync-server/index.js:
 *   1. rulesRestartDue: restart for new rules only once their world is built (or it can't be), never during a build.
 *   2. ckFirst: after a restart, a catch-up build waits until the check service has loaded a world for these rules (at most a few min).
 *   node tools/rules-restart-order-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const I = require('./sync-server/index');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-rr-'));
const OLD = 'r' + 'a'.repeat(32), NEW = 'r' + 'b'.repeat(32), now = Date.now();
const st = (o) => Object.assign({ ready: true, world: { ready: true, rsig: OLD, tip: 978380 } }, o || {});
const due = (o) => I.rulesRestartDue(Object.assign({ wanted: NEW, rsig: NEW, at: now - 60000, state: st(), dataDir: data, now }, o || {}));

/* 1. rules restart */
ok(!I.rulesRestartDue({ wanted: null, state: st(), dataDir: data }), 'no new rules: no restart');
ok(!due(), 'new rules, their world not built yet: keep running (the old check keeps answering) and build it first');
I._snap.running = true; I.writeLatest(data, { v: 1, rsig: NEW, tip: 978384, manifest: 'm' });
ok(!due(), 'never during a build, even when the world exists');
I._snap.running = false;
ok(!due(), 'new rules world just published: wait a little first (the site deploys it 1-3 min later)');
ok(!due({ now: now + 30000 }), '30 s after the world appeared: still waiting');
ok(due({ now: now + 46000 }), '45 s after the world appeared: restart now');
ok(I.hasRsigWorld(data, NEW) && !I.hasRsigWorld(data, OLD), 'hasRsigWorld reads world/<rsig>/latest.json');
/* the waiting check keeps following its own rules' world, not the newest one */
I.writeLatest(data, { v: 1, rsig: OLD, tip: 978380, manifest: 'old' }); I.writeLatest(data, { v: 1, rsig: NEW, tip: 978384, manifest: 'm' });
ok(I.ckLatest(data, OLD).rsig === OLD && I.ckLatest(data, OLD).manifest === 'old', 'restart waiting: the check follows world/<its rsig>/latest.json');
ok(I.ckLatest(data, null).rsig === NEW, 'no restart waiting: the check follows world/latest.json');
ok(I.ckLatest(data, 'r' + 'c'.repeat(32)).rsig === NEW, 'no world for the pinned rules: the newest world');
const data2 = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-rr2-'));
ok(due({ dataDir: data2, from: OLD, state: st({ world: { ready: true, rsig: NEW, tip: 1 } }), now: now + 46000 }), 'the world already has the new rsig: restart after the same short wait');
ok(due({ dataDir: data2, rsig: null, wanted: 'new files' }), 'files changed with no rsig given: restart now (old behaviour)');
ok(due({ dataDir: data2, rsig: OLD, wanted: OLD }), 'files changed, same rules signature as the world: restart now');
ok(due({ dataDir: data2, rsig: OLD, wanted: OLD, from: OLD }), 'files changed, same rules signature as when they changed: restart now');
ok(due({ dataDir: data2, state: st({ ready: false }) }), 'follower not ready (cannot build): restart now');
I._LOOP.errorRun = 3; ok(due({ dataDir: data2 }), 'follower failing 3 steps in a row: restart now'); I._LOOP.errorRun = 0;
I._snap.failAt = now - 1000; ok(due({ dataDir: data2 }), 'a build failed after the rules changed: restart now (the new process builds)');
I._snap.failAt = now - 3600e3; ok(!due({ dataDir: data2 }), 'a build failure from before the rules changed does not count');
I._snap.failAt = 0;
ok(due({ dataDir: data2, at: now - 41 * 60000 }), 'waited over 40 min: restart anyway');
ok(!due({ dataDir: data2, at: now - 30 * 60000 }), 'waited 30 min: still waiting for the build');

/* 2. check service before a catch-up build */
const CK = I._CK, w = { world: { ready: true, rsig: OLD, tip: 978370 } };
CK.loads = 0; CK.state = 'idle';
ok(I.ckFirst(w, false), 'fresh process, a world for these rules exists: the catch-up build waits for the check service');
CK.state = 'loading'; ok(I.ckFirst(w, false), 'still waits while the check service loads');
ok(!I.ckFirst(w, true), 'new rules (no world for them): build at once');
ok(!I.ckFirst({ world: null }, false), 'no world at all: build at once');
CK.state = 'failed'; ok(!I.ckFirst(w, false), 'check failed to load: build anyway');
CK.state = 'low-memory'; ok(!I.ckFirst(w, false), 'no memory for the check: build anyway');
CK.state = 'ready'; CK.loads = 1; ok(!I.ckFirst(w, false), 'check service loaded once: builds go ahead (it advances through them)');
CK.loads = 0; CK.state = 'idle'; process.env.XP_CHECK_FIRST = '0'; ok(!I.ckFirst(w, false), 'XP_CHECK_FIRST=0 turns it off'); delete process.env.XP_CHECK_FIRST;
CK.state = 'off'; ok(!I.ckFirst(w, false), 'check service off: build at once');
CK.state = 'idle';
/* 3. Dec 2 2026 restart loop: the sale base comes from the follower's saved state, not only the (stale) boot file */
{ const boot = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'api', 'boot.json'), 'utf8'));
  const io = I.salesIo(I.PUBLIC, null);
  ok(typeof io.setBase === 'function', 'salesIo gives setBase');
  ok(io.setBase({ dex: boot.dex, dexTip: boot.dexTip, dexHash: boot.dexHash, dexAssets: boot.dexAssets, tip: boot.tip, rows: [] }) === true, 'a saved follower state with sale data is taken as a sale base (dexTip ' + boot.dexTip + ')');
  ok(io.setBase({ tip: 5, rows: [] }) === false, 'a saved state without sale data is not'); }
fs.rmSync(data, { recursive: true, force: true }); fs.rmSync(data2, { recursive: true, force: true });
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
