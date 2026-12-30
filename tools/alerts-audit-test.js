#!/usr/bin/env node
/* Alerts audit (Dec 3 2026, Jake: catch problems before players do). No network, sends nothing.
 *   node tools/alerts-audit-test.js
 * 1) deploy lag: main's newest change not live 45+ min (not when a rules deploy is held on purpose);
 * 2) server watch tells a CHANGED problem at once and its all clear names what got fixed;
 * 3) page problems: one Telegram alert per error per day when many players hit it; freezes counted the same way;
 * 4) the page reporter sends a 3 s+ freeze once per page load, to HatchBot's worker (the old collector was gone);
 * 5) the one alert list: TELEGRAM_ALERT_CHAT_ID + /alerts chats, each once;
 * 6) a refused burn the Pantry safety net missed is found; one it caught, or one before the gate, is not. */
'use strict';
const path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
const fails = []; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fails.push(n); };
(async () => {
  const now = Date.parse('2026-12-03T06:00:00Z'), min = 60e3;
  /* 1 */
  const WW = require('./worldwatch.js');
  ok('deploy lag: main 50 min old, site on an older commit -> alert', !!WW.deployLag({ mainSha: 'a'.repeat(40), mainAt: now - 50 * min, liveSha: 'b'.repeat(40), now }));
  ok('deploy lag: 20 min -> quiet (deploys take a few minutes)', WW.deployLag({ mainSha: 'a', mainAt: now - 20 * min, liveSha: 'b', now }) === null);
  ok('deploy lag: live = main -> quiet', WW.deployLag({ mainSha: 'a', mainAt: now - 300 * min, liveSha: 'a', now }) === null);
  ok('deploy lag: rules deploy held for its world -> quiet (that is on purpose)', WW.deployLag({ mainSha: 'a', mainAt: now - 90 * min, liveSha: 'b', held: true, now }) === null);
  ok('deploy lag: no deployed.json yet -> quiet', WW.deployLag({ mainSha: 'a', mainAt: now - 90 * min, liveSha: null, now }) === null);
  /* 2 */
  const SW = await import(path.join(ROOT, 'hatchbot', 'serverwatch.js'));
  const mem = {}, store = { get: async k => mem[k] || null, put: async (k, v) => { mem[k] = v; } }, sent = [];
  const tg = async (env, m, b) => { sent.push(b.text); return { ok: true }; };
  const health = tip => ({ tip, lastSnapshotTip: tip, loop: { upSec: 9999, errorRun: 0 } });
  let H = health(978500), real = 978510; /* 10 behind = 'behind' */
  const get = async (u) => { if (/health/.test(u)) { if (!H) throw new Error('down'); return H; } if (/tip\/height/.test(u)) return String(real); if (/meta\.json/.test(u)) return { blockHeight: real }; if (/state\.json/.test(u)) return { tip: real, at: new Date(now).toISOString() }; throw new Error('?'); };
  SW._resetMemory();
  for (let i = 0; i < 2; i++) await SW.serverWatch({ TELEGRAM_ALERT_CHAT_ID: '1' }, tg, now + i * 5 * min, { store, get, force: true });
  ok('server behind for 2 checks -> one alert', sent.length === 1 && /stopped following/.test(sent[0]));
  H = null; await SW.serverWatch({ TELEGRAM_ALERT_CHAT_ID: '1' }, tg, now + 10 * min, { store, get, force: true });
  ok('it then stops answering -> told at once ("it changed")', sent.length === 2 && /changed/.test(sent[1]) && /not answering/.test(sent[1]));
  H = health(real); await SW.serverWatch({ TELEGRAM_ALERT_CHAT_ID: '1' }, tg, now + 15 * min, { store, get, force: true });
  ok('fixed -> all clear', sent.length === 3 && /fine again/.test(sent[2]));
  ok('all clear names the feed / world / HatchBot when that was the problem', /burn feed/.test(SW.clearText('feed', null, 600e3)) && /fast load/.test(SW.clearText('world', null, 600e3)) && /HatchBot/.test(SW.clearText('hatchbot', null, 600e3)));
  /* 2b (Dec 3 2026 truth audit): a failed read is never "fine" */
  { const mem2 = {}, st2 = { get: async k => mem2[k] || null, put: async (k, v) => { mem2[k] = v; } }, out2 = [], tg2 = async (e, m, b) => { out2.push(b.text); return { ok: true }; };
    let H2 = health(978500), real2 = 978510; const get2 = async (u) => { if (/health/.test(u)) { if (!H2) throw new Error('down'); return H2; } if (/tip\/height/.test(u)) { if (!real2) throw new Error('x'); return String(real2); } if (/meta\.json/.test(u)) return { blockHeight: 978510 }; if (/state\.json/.test(u)) return { tip: 978510, at: new Date(now).toISOString() }; throw new Error('?'); };
    SW._resetMemory(); for (let i = 0; i < 2; i++) await SW.serverWatch({ TELEGRAM_ALERT_CHAT_ID: '1' }, tg2, now + i * 5 * min, { store: st2, get: get2, force: true });
    real2 = null; H2 = health(978500); const r2 = await SW.serverWatch({ TELEGRAM_ALERT_CHAT_ID: '1' }, tg2, now + 10 * min, { store: st2, get: get2, force: true });
    ok('server behind, then the chain height can\'t be read -> no all clear, problem kept open', out2.length === 1 && r2.unsure === true && JSON.parse(mem2['sw:state']).alerted === true);
    ok('/status without a chain height does not say "following the chain"', !/following the chain/.test(await SW.statusText(get2)));
    const mem3 = {}, st3 = { get: async k => mem3[k] || null, put: async (k, v) => { mem3[k] = v; } }; real2 = 978510;
    SW._resetMemory(); let r3; for (let i = 0; i < 2; i++) r3 = await SW.serverWatch({}, tg2, now + i * 5 * min, { store: st3, get: get2, force: true });
    ok('nobody to tell -> not marked as alerted (it tells the first /alerts chat later)', r3.noRecipients === true && !JSON.parse(mem3['sw:state']).alerted);
    ok('only server problems promise an automatic reboot', /rebooted/.test(SW.nextText('down')) && !/reboot/.test(SW.nextText('nocheck')) && /won't fix/.test(SW.nextText('crashloop'))); }
  /* main-red: "all N pass" only when nothing was known-failing or skipped */
  { const MR = require('./main-red-alert.js'), open = { number: 1 };
    ok('main-red all clear names known failures and skips', /known failure/.test(MR.plan({ bad: 0, failing: [], tests: 300, known: 2, skips: 1 }, open).body) && /all 300 test files pass/.test(MR.plan({ bad: 0, failing: [], tests: 300 }, open).body)); }
  /* 3 */
  const PA = await import(path.join(ROOT, 'hatchbot', 'page-alert.js'));
  ok('page error: 24 -> 25 reports today -> one alert', PA.due({ k: 'error', n: 24 }, { k: 'error', n: 25 }) === true);
  ok('page error: already alerted today -> quiet', PA.due({ k: 'error', n: 25, alerted: true }, { k: 'error', n: 26, alerted: true }) === false);
  ok('page error: a few reports -> quiet (daily issue only)', PA.due({ k: 'error', n: 3 }, { k: 'error', n: 4 }) === false);
  const WAITM = 'world-wait: summary timeout, copy: latest network';
  ok('pets did not load: the 5th report of a day -> one alert, in plain words', PA.due({ k: 'caught', m: WAITM, n: 4 }, { k: 'caught', m: WAITM, n: 5 }) === true && PA.due({ k: 'caught', m: WAITM, n: 3 }, { k: 'caught', m: WAITM, n: 4 }) === false && /pets did not load 5 times today on play\.html/.test(PA.text({ k: 'caught', m: WAITM, n: 5, p: '/play.html' })));
  ok('freezes: 10 a day on one page -> alert', PA.due(null, { k: 'freeze', n: 10 }) === true);
  /* blocked-action watch (Dec 5 2026: every tokenize tie refused for 2 days, nobody knew) */
  const TIE = 'presign.deed: shop token: token issuance not found (not confirmed yet, or data not loaded: retry)';
  ok('blocked action: a system-looking refusal yesterday and twice today -> one alert', PA.due({ k: 'caught', m: TIE, n: 1 }, { k: 'caught', m: TIE, n: 2 }, { k: 'caught', m: TIE, n: 5 }) === true);
  ok('blocked action: first day only -> quiet', PA.due({ k: 'caught', m: TIE, n: 1 }, { k: 'caught', m: TIE, n: 9 }, null) === false);
  ok('blocked action: already alerted today -> quiet', PA.due({ k: 'caught', m: TIE, n: 3, alerted: true }, { k: 'caught', m: TIE, n: 4, alerted: true }, { n: 5 }) === false);
  const OWN = 'presign.feed: owner only';
  ok('a plain player refusal (owner only) never counts as blocked', PA.due({ k: 'caught', m: OWN, n: 5 }, { k: 'caught', m: OWN, n: 6 }, { n: 30 }) === false);
  ok('blocked action alert says which action and that nothing was burned', /"deed"/.test(PA.text({ k: 'caught', m: TIE, n: 4, p: '/pet.html' })) && /Nothing was burned/.test(PA.text({ k: 'caught', m: TIE, n: 4, p: '/pet.html' })));
  const ft = PA.text({ k: 'freeze', n: 12, m: 'froze 5-10 s', p: '/cemetery.html', pages: ['/cemetery.html'] });
  ok('freeze alert is plain English and names the page (' + ft.slice(0, 70) + '...)', /froze on cemetery\.html 12 times/.test(ft) && /Claude/.test(ft));
  /* 4 */
  const ER = require('./build-err-report.js');
  ok('the reporter posts to HatchBot\'s worker, not the old box', /^https:\/\/hatchbot\.[a-z0-9-]+\.workers\.dev\/e$/.test(ER.URL));
  ok('the Telegram mini app page carries the reporter too', ER.pages().indexOf('tg/index.html') >= 0);
  const out = [], obs = [];
  const W = { addEventListener() {}, PerformanceObserver: function (cb) { obs.push(cb); this.observe = () => {}; }, location: { pathname: '/cemetery.html', href: 'https://xcpets.fun/cemetery.html' } };
  W.PerformanceObserver.supportedEntryTypes = ['longtask'];
  const ctx = vm.createContext({ window: W, document: { querySelector: () => null }, navigator: { sendBeacon: (u, b) => { out.push({ u, b: JSON.parse(b) }); return true; } }, location: W.location, URL, JSON, String, PerformanceObserver: W.PerformanceObserver });
  vm.runInContext(ER.JS, ctx);
  ok('the reporter watches long tasks', obs.length === 1);
  if (obs.length) { obs[0]({ getEntries: () => [{ duration: 800 }, { duration: 6200 }] }); obs[0]({ getEntries: () => [{ duration: 12000 }] }); }
  ok('a 6 s freeze is sent once ("froze 5-10 s", page path), short tasks and later freezes are not', out.length === 1 && out[0].b.k === 'freeze' && out[0].b.m === 'froze 5-10 s' && out[0].b.p === '/cemetery.html' && out[0].u === ER.URL);
  /* Dec 26 2026: a freeze says what ran in it (breed.html froze for two weeks and no report named the code) */
  { let clock = 0; const o = [], ob = {}, timers = [], L = {}, W3 = { confirm: () => { clock += 9000; return true; }, V2Mock: { state: () => ({ view: false }) }, addEventListener(t, f) { (L[t] = L[t] || []).push(f); }, PerformanceObserver: function (cb) { this.observe = q => { ob[q.type] = cb; }; }, location: { pathname: '/breed.html', origin: 'https://xcpets.fun', href: 'https://xcpets.fun/breed.html' } };
    W3.PerformanceObserver.supportedEntryTypes = ['longtask', 'long-animation-frame'];
    vm.runInContext(ER.JS, vm.createContext({ window: W3, document: { querySelector: () => null }, navigator: { sendBeacon: (u, b) => { o.push(JSON.parse(b)); return true; } }, location: W3.location, URL, JSON, String, performance: { now: () => clock }, setTimeout: f => { timers.push(f); }, PerformanceObserver: W3.PerformanceObserver }));
    const btn = { id: 'bPick123', tagName: 'BUTTON', closest() { return this; } }; L.pointerdown[0]({ target: btn, timeStamp: 900 });
    /* Dec 28 2026: "Discard all" sat in the freeze list because the player took 9 s to answer the question */
    clock = 50000; W3.confirm('Discard all?'); ob.longtask({ getEntries: () => [{ startTime: 49990, duration: 9100 }] });
    ok('time spent reading a yes/no question is not a freeze', o.length === 0 && timers.length === 0 && clock === 59000);
    ob.longtask({ getEntries: () => [{ startTime: 1000, duration: 4600 }] });
    ok('a freeze report waits for the frame that names the code', o.length === 0 && timers.length === 1);
    ob['long-animation-frame']({ getEntries: () => [{ startTime: 990, duration: 4700, scripts: [{ duration: 20, sourceURL: 'https://xcpets.fun/js/a.js?v=1', sourceFunctionName: 'small', sourceCharPosition: 5 }, { duration: 4500, sourceURL: 'https://xcpets.fun/js/v2-art.js?v=abc', sourceFunctionName: 'step', sourceCharPosition: 77 }] }] });
    timers[0](); L.pagehide.forEach(f => f());
    ok('it says the page mode, the tapped button (no numbers) and the longest script first, once (' + (o[0] && o[0].y) + ')', o.length === 1 && o[0].m === 'froze 3-5 s' && o[0].y === 'full tap bPick# | 4.5s /js/v2-art.js:step@77 | 0.0s /js/a.js:small@5');
    const al = PA.text({ k: 'freeze', n: 10, m: 'froze 3-5 s', p: '/breed.html', pages: ['/breed.html'], why: [o[0].y] }); ok('the phone alert passes it on', /What ran: full tap bPick# \| 4\.5s \/js\/v2-art\.js:step@77/.test(al) && /Send this to Claude to fix\.$/.test(al)); }
  /* Dec 7 2026: robots and local rigs never report (the wallet ladder's 4x-CPU cemetery check posted 'froze 5-10 s' on /cemetery.html all
   * day and counted as player freezes); a classic Cemetery visit is marked '?classic=1' */
  const runAt = (loc, nav, ss) => { const o = [], ob = []; const W2 = { addEventListener() {}, PerformanceObserver: function (cb) { ob.push(cb); this.observe = () => {}; }, location: loc, sessionStorage: ss };
    W2.PerformanceObserver.supportedEntryTypes = ['longtask'];
    vm.runInContext(ER.JS, vm.createContext({ window: W2, document: { querySelector: () => null }, navigator: Object.assign({ sendBeacon: (u, b) => { o.push(JSON.parse(b)); return true; } }, nav), location: loc, URL, JSON, String, PerformanceObserver: W2.PerformanceObserver }));
    if (ob.length) ob[0]({ getEntries: () => [{ duration: 6200 }] }); return o; };
  const live = { pathname: '/cemetery.html', href: 'https://xcpets.fun/cemetery.html', search: '' };
  ok('a robot (navigator.webdriver) sends nothing', runAt(live, { webdriver: true }).length === 0);
  ok('a local rig (127.0.0.1) sends nothing', runAt({ pathname: '/cemetery.html', href: 'http://127.0.0.1:8080/cemetery.html', search: '' }, {}).length === 0);
  ok('www.xcpets.fun still reports', runAt({ pathname: '/play.html', href: 'https://www.xcpets.fun/play.html', search: '' }, {}).length === 1);
  const cq = runAt({ pathname: '/cemetery.html', href: 'https://xcpets.fun/cemetery.html?classic=1&addr=x', search: '?classic=1&addr=x' }, {});
  ok('a classic Cemetery visit is marked, nothing else of the query is sent', cq.length === 1 && cq[0].p === '/cemetery.html?classic=1');
  const cs = runAt(live, {}, { getItem: k => k === 'xcpets-cem-classic' ? '1' : null });
  ok('the tab that remembers the classic Cemetery is marked too', cs.length === 1 && cs[0].p === '/cemetery.html?classic=1');
  ok('a plain cemetery.html (the redirect did not run) stays plain', runAt(live, {}, { getItem: () => null })[0].p === '/cemetery.html');
  /* 5 */
  const AS = require('./lib/alert-send.js'); process.env.TELEGRAM_ALERT_CHAT_ID = '7, 9';
  const posted = []; const n = await AS.send('hi', { subs: ['9', '42'], post: async c => { posted.push(c); return true; } });
  ok('one alert list: the secret chats + /alerts chats, each once', n === 3 && posted.sort().join() === '42,7,9');
  delete process.env.TELEGRAM_ALERT_CHAT_ID;
  /* 6 */
  const AN = require('../hatchbot/announce.js'), V = { safetyNetGate: () => 978570 };
  const w = { log: [
    { block: 978571, tx: 't1', kind: 'rejected', msg: 'below meal 517.5' }, { block: 978571, tx: 't1', kind: 'pantry', rejectBack: 517, msg: 'Refused burn...' },
    { block: 978572, tx: 't2', kind: 'rejected', msg: 'raid: already attacked this chain day' },
    { block: 978572, tx: 't3', kind: 'rejected', msg: 'unknown pet: tag pet:feed:x' },
    { block: 978560, tx: 't4', kind: 'rejected', msg: 'before the gate' } ] };
  const lost = AN.lostBurns(V, w, 978550, 978580);
  ok('refused burn with no Pantry credit -> found; credited, no-pet tags and pre-gate ones -> not', lost.length === 1 && lost[0].tx === 't2');
  ok('lost-burn alert names amount and wallet', /1,000 XCPETS from bc1qab…wxyz at block 978572/.test(AN.lostText(lost, [{ tx_hash: 't2', quantity: 1e11, source: 'bc1qabcdefghijklmnopqrstuvwxyz' }])));
  ok('no safety-net gate in these rules -> nothing', AN.lostBurns({ safetyNetGate: () => null }, w, 0, 978580).length === 0);
  if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); } console.log('\nall passed');
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
