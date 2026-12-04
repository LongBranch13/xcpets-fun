#!/usr/bin/env node
/* HatchBot watchdog (Dec 2 2026): break HatchBot on purpose and check it is restarted and that Jake is told. No network, sends nothing.
 *   node tools/hatchbot-watchdog-test.js
 * The break: GitHub stops starting the hatchbot workflow (cron throttled, feed pushes made with GITHUB_TOKEN start nothing), so its memory
 * (hatchbot-state/state.json { tip, at }) stops while the game feed moves on. That is exactly Dec 1 2026: HatchBot sat at 978,334 for
 * 9 hours and the first Pantheon seat (978,357) posted 5 hours late.
 *  1) tools/hatchbot-watchdog.js due(): starts HatchBot when it is 2+ blocks behind and nothing is running or queued, never twice in 20 min;
 *  2) hatchbot/serverwatch.js: the Cloudflare bot alerts after two checks when HatchBot is 4+ blocks behind and 45+ min stale, reminds,
 *     and sends an all clear when it catches up; a fresh HatchBot never alerts;
 *  3) api-feed.yml runs the watchdog on every run, watch-only runs included (they have no full checkout). */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
const WD = require('./hatchbot-watchdog.js');
(async () => {
  const now = Date.parse('2026-12-01T22:00:00Z'), min = 60e3;
  /* 1) the restart decision */
  ok('Dec 1: 23 blocks behind, nothing running, last run 8 h ago -> start HatchBot', WD.due({ hbTip: 978334, feedTip: 978357, busy: false, lastRunMs: now - 8 * 60 * min, now }).wake === true);
  ok('caught up -> nothing', WD.due({ hbTip: 978357, feedTip: 978357, busy: false, lastRunMs: 0, now }).wake === false);
  ok('1 block behind (a run is about to start anyway) -> nothing', WD.due({ hbTip: 978356, feedTip: 978357, busy: false, lastRunMs: 0, now }).wake === false);
  ok('behind but a run is queued or running -> nothing (never stacks runs)', WD.due({ hbTip: 978334, feedTip: 978357, busy: true, lastRunMs: 0, now }).wake === false);
  ok('behind but started 5 min ago (a crashing run is retried every 20 min, not every loop)', WD.due({ hbTip: 978334, feedTip: 978357, busy: false, lastRunMs: now - 5 * min, now }).wake === false);
  ok('behind and the last start was 25 min ago -> start again', WD.due({ hbTip: 978334, feedTip: 978357, busy: false, lastRunMs: now - 25 * min, now }).wake === true);
  ok('no feed block read -> nothing', WD.due({ hbTip: 978334, feedTip: 0, busy: false, lastRunMs: 0, now }).wake === false);

  /* 2) the alert in the Cloudflare bot */
  const SW = await import(path.join(ROOT, 'hatchbot', 'serverwatch.js'));
  const healthy = { tip: 978357, lastSnapshotTip: 978355, loop: { stepSec: 2 } };
  ok('judge: stale HatchBot = hatchbot alert', (SW.judge(healthy, 978357, 978357, { tip: 978334, at: now - 3 * 60 * min }, now) || {}).code === 'hatchbot');
  ok('judge: HatchBot behind but its run just finished (fresh memory) = fine', SW.judge(healthy, 978357, 978357, { tip: 978350, at: now - 10 * min }, now) === null);
  ok('judge: HatchBot caught up = fine', SW.judge(healthy, 978357, 978357, { tip: 978357, at: now - 3 * 60 * min }, now) === null);
  ok('judge: no HatchBot memory read = no alert (never a false alarm)', SW.judge(healthy, 978357, 978357, null, now) === null);
  ok('judge: server problems still come first', SW.judge(null, 978357, 978357, { tip: 1, at: 1 }, now).code === 'down');
  ok('the alert text never names a server or a wallet', !/node\.|onion|bc1|wallet/i.test(SW.judge(healthy, 978357, 978357, { tip: 978334, at: now - 3 * 60 * min }, now).text));
  ok('readHatchbot reads tip and time from state.json', JSON.stringify(await SW.readHatchbot(async u => u.indexOf('hatchbot-state/state.json') >= 0 ? { tip: 978334, at: '2026-12-01T13:47:00Z', posted: [] } : null)) === JSON.stringify({ tip: 978334, at: Date.parse('2026-12-01T13:47:00Z') }));
  /* the whole cron path with HatchBot broken, then fixed */
  const mem = new Map(), store = { get: async k => mem.has(k) ? mem.get(k) : null, put: async (k, v) => { mem.set(k, v); } };
  const sent = [], tg = async (e, m, b) => { sent.push(b.text); return { ok: true }; };
  let hb = { tip: 978334, at: new Date(now - 4 * 60 * min).toISOString() };
  const get = async (u, ms, as) => { if (u.indexOf('/xp/v1/health') >= 0) return healthy; if (u.indexOf('hatchbot-state') >= 0) return hb; if (u.indexOf('api/meta.json') >= 0) return { blockHeight: 978357 }; return as === 'text' ? '978357' : 978357; };
  const env = { TELEGRAM_ALERT_CHAT_ID: '111' };
  let t = now, r = await SW.serverWatch(env, tg, t, { store, get });
  ok('first stale check: noted, no alert yet', r.bad === 'hatchbot' && !r.alert && sent.length === 0);
  t += SW.EVERY_MS; r = await SW.serverWatch(env, tg, t, { store, get });
  ok('second stale check: one alert about HatchBot', r.alert === true && sent.length === 1 && /HatchBot has not checked the game/.test(sent[0]));
  t += SW.REMIND_MS; r = await SW.serverWatch(env, tg, t, { store, get });
  ok('still broken an hour later: one reminder', r.remind === true && sent.length === 2);
  hb = { tip: 978357, at: new Date(t).toISOString() };
  t += SW.EVERY_MS; r = await SW.serverWatch(env, tg, t, { store, get });
  ok('HatchBot caught up: all clear, worded for HatchBot', r.clear === true && sent.length === 3 && /HatchBot is caught up/.test(sent[2]));

  /* 3) wired into every api-feed run */
  const feed = fs.readFileSync(path.join(ROOT, '.github/workflows/api-feed.yml'), 'utf8');
  ok('api-feed.yml runs the watchdog on every run', /name: HatchBot watchdog\s*\n\s*if: always\(\)/.test(feed) && /node tools\/hatchbot-watchdog\.js/.test(feed));
  ok('watch-only runs get the watchdog file (sparse checkout)', /if: always\(\) && steps\.need\.outputs\.build != '1'\s*\n\s*with: \{[^}]*sparse-checkout: "?[^,}]*tools\/hatchbot-watchdog\.js/.test(feed));
  ok('the watchdog step can start workflows (actions: write)', /permissions:[^\n]*actions:\s*write/.test(feed));
  ok('the watchdog reads through the GitHub API, not a checkout', /contents\//.test(fs.readFileSync(path.join(__dirname, 'hatchbot-watchdog.js'), 'utf8')));

  if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
  console.log('\nall passed');
})().catch(e => { console.error(e); process.exit(1); });
