#!/usr/bin/env node
/* Live changes for pets still loading (Dec 7 2026, fastcheck: a big wallet showed 135 pets unfed that the game server had fed a block
 * before). js/v2-split.js liveFollow takes the server's changed pets for this wallet; on a big wallet whose owner pages are still
 * arriving, a changed pet that is not on the page yet (and has no look to draw it with) used to be DROPPED, and its owner page then
 * brought it at the published block: unfed, alive, wrong, until the next block. Now it is held and swapped in for the published copy
 * when its page arrives. Runs the real code with stubs. node tools/live-held-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const stub = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : (typeof k === 'string' ? () => null : undefined) });
const me = 'bc1qme';
const shown = { _view: 1, byId: {}, pets: [{ id: 1, owner: me, care: 1 }], items: {}, fights: [], tip: 100 };
const win = { console, Date, JSON, Math, Set, Map, WeakMap, WeakSet, Object, Array, Promise, setTimeout, clearTimeout, setInterval: () => 0,
  location: { search: '', pathname: '/play.html', hash: '', origin: 'https://xcpets.fun' }, localStorage: { getItem: k => k === 'xcpets-v2-me' ? me : null, setItem() {} }, addEventListener() {}, navigator: {},
  document: stub({ readyState: 'complete', body: stub({ dataset: {} }), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }),
  V2Mock: { world: () => shown, setViewWorld() {} } };
win.window = win.self = win; vm.createContext(win);
vm.runInContext(rd('js/v2-own.js'), win); vm.runInContext(rd('js/v2-split.js'), win, { filename: 'js/v2-split.js' });
const L = win.V2Split._live;
ok(!!(L && L.hold && L.swap), 'js/v2-split.js exposes its live hold for this test');
const fed = { id: 2, owner: me, care: 69, lastFed: 979063, stage: 1 }, onPage = { id: 1, owner: me, care: 9 }, born = { id: 3, owner: me, art: { a: 1 } };
const got = L.hold([onPage, fed, born], 979061, false);
ok(got.length === 2 && got[0] === onPage && got[1] === born, 'while owner pages load: a pet on the page and a new pet with its look are taken now');
ok(L.held() === 1, 'a changed pet whose page has not arrived is held, not dropped');
/* its owner page arrives with the published copy */
const page = [{ id: 2, owner: me, care: 0, lastFed: 0, stage: 0, art: { look: 'x' }, worn: [{ gid: 7 }] }, { id: 4, owner: me, care: 3 }];
L.swap(page);
ok(page[0] === fed && fed.care === 69 && fed.lastFed === 979063, 'when its page arrives, the newer live copy replaces the published one');
ok(fed.art && fed.art.look === 'x' && fed.worn && fed.worn[0].gid === 7, 'and keeps the page copy\'s look and worn gear');
ok(page[1].id === 4 && page[1].care === 3 && L.held() === 0, 'other pets of the page are untouched; nothing stays held');
/* a later answer for the same block base replaces a held copy; a new published block clears the hold */
L.hold([{ id: 5, owner: me, care: 1 }], 979061, false); L.hold([{ id: 5, owner: me, care: 2 }], 979061, false);
const p5 = [{ id: 5, owner: me, care: 0 }]; L.swap(p5);
ok(p5[0].care === 2 && L.held() === 0, 'the newest answer wins for a held pet');
L.hold([{ id: 6, owner: me, care: 1 }], 979061, false); L.hold([], 979067, true);
const p6 = [{ id: 6, owner: me, care: 0 }]; L.swap(p6);
ok(p6[0].care === 0 && L.held() === 0, 'a newer published world (new base block) drops what was held for the old one');
/* every place an owner page enters the page swaps first */
const sp = rd('js/v2-split.js');
const pub = sp.slice(sp.indexOf('function publishOwner('), sp.indexOf('var restView = null;'));
ok(/liveSwap\(pets\);[\s\S]*one\[who\] = aliveFirst\(pets\)/.test(pub), 'publishOwner swaps held pets in before it builds the world');
ok(/function mergePets\(extra\) \{[\s\S]{0,200}liveSwap\(extra\);/.test(sp), 'mergePets swaps held pets in');
ok(/if \(extra\.length\) \{\s*liveSwap\(extra\);/.test(sp), 'the newest-pages read swaps held pets in before it adds them to the page list');
ok(/pets = liveHold\(pets, since, liveFull\(\)\);/.test(sp), 'liveFollow holds pets instead of dropping them');
/* Dec 9 2026 (soak + play robot): the pets followed every block, but the status line kept the block the tab opened at, and a block
 * merged by this device's own check never counted as live. The status line shows the newest block the pets are at. */
ok(/if \(m\.cmd === 'mine'\) \{ takeMine\(m\); if \(m\.mode === 'diff' && m\.last\) liveMerged\(m\.tip \| 0\);/.test(sp), "the device check's merged block counts as the live block (liveMerged)");
ok(/cmd: 'mine', mode: 'diff'[^\n]*tip: self\._tip/.test(rd('js/v2-verify-worker.js')), "the check worker says which block its changed pets are at");
ok((sp.match(/function liveMerged\(/g) || []).length === 1 && (sp.match(/function liveAt\(/g) || []).length === 1, 'no second function with the same name hides it');
for (const [S, want, why] of [[{ view: 1, verified: false, tip: 100, liveTip: 105, chainTip: 105 }, '105', 'live, not verified'], [{ view: 1, verified: true, tip: 100, liveTip: 105, chainTip: 105 }, '105', 'after the device check'], [{ view: 1, verified: false, tip: 100, liveTip: 105, chainTip: 0 }, '105', 'Bitcoin not read'], [{ view: 1, verified: false, tip: 100, liveTip: 105, chainTip: 140 }, '105', 'far behind (Catching up)']]) {
  const el = { innerHTML: '', hidden: false, setAttribute() {} }, w2 = { location: { pathname: '/play.html' }, console, Date, JSON, Math, Object, Array, String, Number, setInterval: () => 0, fetch: () => new Promise(() => {}),
    document: { readyState: 'complete', getElementById: k => k === 'statusLine' ? el : null, addEventListener() {}, querySelector: () => null, createElement: () => ({ setAttribute() {} }), head: { appendChild() {} } },
    V2Mock: { state: () => S } };
  w2.window = w2; vm.createContext(w2); vm.runInContext(rd('js/v2-status.js'), w2, { filename: 'js/v2-status.js' });
  ok(el.innerHTML.indexOf('block ' + want) >= 0 && el.innerHTML.indexOf('block 100') < 0, 'status line shows the pets\' block (' + why + '): ' + el.innerHTML.replace(/<[^>]+>/g, '').slice(0, 60)); }
(async () => { /* a deploy while the tab is open: a Reload button, never an automatic reload */
  for (const [served, want, why] of [['abc123', true, 'a newer script token'], ['old111', false, 'the same tokens'], ['0000000000', false, 'an unstamped page']]) {
    const el = { innerHTML: '', hidden: false, setAttribute() {} }, ticks = [];
    const w3 = { location: { pathname: '/play.html', protocol: 'https:', reload() { throw new Error('reloaded by itself'); } }, console, Date, JSON, Math, Object, Array, String, Number, setInterval: f => { ticks.push(f); return 0; },
      fetch: u => Promise.resolve(/status\.json/.test(u) ? { ok: false } : { ok: true, text: () => Promise.resolve('<script src="js/v2-split.js?v=' + served + '"></script>') }),
      document: { hidden: false, readyState: 'complete', getElementById: k => k === 'statusLine' ? el : null, addEventListener() {}, querySelector: () => null, createElement: () => ({ setAttribute() {} }), head: { appendChild() {} },
        querySelectorAll: () => [{ getAttribute: () => 'js/v2-split.js?v=old111' }] },
      V2Mock: { state: () => ({ view: 1, tip: 100, liveTip: 100, chainTip: 100 }) } };
    w3.window = w3; vm.createContext(w3); vm.runInContext(rd('js/v2-status.js'), w3, { filename: 'js/v2-status.js' });
    ticks.forEach(f => f()); await new Promise(r => setTimeout(r, 20));
    ok(/Update ready/.test(el.innerHTML) === want, (want ? 'shows' : 'no') + ' Reload button for ' + why);
  }
  { /* Dec 9 2026 (soak): after a rules update the server's live answers are for other rules; the tab looks for the update at once */
    const el = { innerHTML: '', hidden: false, setAttribute() {} }; let asked = 0;
    const w4 = { location: { pathname: '/play.html', protocol: 'https:', reload() { throw new Error('reloaded by itself'); } }, console, Date, JSON, Math, Object, Array, String, Number, setInterval: () => 0,
      fetch: u => { if (!/status\.json/.test(u)) asked++; return Promise.resolve(/status\.json/.test(u) ? { ok: false } : { ok: true, text: () => Promise.resolve('<script src="js/v2-split.js?v=new222"></script>') }); },
      document: { hidden: false, readyState: 'complete', getElementById: k => k === 'statusLine' ? el : null, addEventListener() {}, querySelector: () => null, createElement: () => ({ setAttribute() {} }), head: { appendChild() {} },
        querySelectorAll: () => [{ getAttribute: () => 'js/v2-split.js?v=old111' }] },
      V2Mock: { state: () => ({ view: 1, tip: 100, liveTip: 100, chainTip: 100 }) } };
    w4.window = w4; vm.createContext(w4); vm.runInContext(rd('js/v2-status.js'), w4, { filename: 'js/v2-status.js' });
    w4.V2Status.checkSoon(); await new Promise(r => setTimeout(r, 20));
    ok(asked === 1 && /Update ready/.test(el.innerHTML), 'checkSoon looks for the update at once and shows Reload');
    w4.V2Status.checkSoon(); w4.V2Status.checkSoon(); await new Promise(r => setTimeout(r, 20));
    ok(asked === 1, 'checkSoon asks at most once a minute (and never again once Reload shows)');
  }
  { /* a live answer for other rules (or 'too old' after the check restarted on new rules) asks the status line to look now */
    const lf = sp.slice(sp.indexOf('  function liveFollow() {'), sp.indexOf('  function liveStream() {'));
    for (const [ans, want, why] of [[{ ok: false, error: 'too old', floor: 200, tip: 205 }, 1, "'too old'"], [{ ok: true, rsig: 'NEW', since: 100, tip: 105, pets: [] }, 1, 'other rules'], [{ ok: false, error: 'not ready' }, 0, "'not ready' (a restart, same rules)"]]) {
      let soon = 0; const stat = { asked: 0, used: 0, last: '', pushes: 0 };
      const c = { window: null, V2Status: { checkSoon() { soon++; } }, V2Mock: { state: () => ({}) }, Promise, Math, JSON, encodeURIComponent,
        liveOff: () => false, liveBusy: false, last: { man: { tip: 100 } }, viewHold: true, pageWallet: () => 'me', healthTipN: 105, liveTip: 0, liveStat: stat, base: () => '', myRsig: () => Promise.resolve('OLD'),
        getJson: () => Promise.resolve(ans) };
      c.window = c; vm.createContext(c); vm.runInContext(lf + '; this.lf = liveFollow;', c);
      const got = await c.lf();
      ok(got === false && soon === want, (want ? 'asks' : 'does not ask') + ' for the update on ' + why + ' (' + stat.last + ')');
    }
  }
  { /* the live stream that failed 6 times in a row (server restart) opens again later, never stays closed for good */
    const ls = sp.slice(sp.indexOf('  function liveStream() {'), sp.indexOf('  function startVerify('));
    const made = [], timers = [];
    const c = { window: null, Math, JSON, liveSrc: null, liveRetry: 0, liveBack: 0, liveAgain: 0, liveStat: { pushes: 0 }, liveOff: () => false, base: () => '',
      noteHealth() {}, topFresh() {}, checkedTip: 10, followWorker() {}, liveTip: 0, last: null, liveFollow: () => Promise.resolve(true), serverReady: false, checkBack() {},
      EventSource: function () { this.closed = false; this.close = () => { this.closed = true; }; made.push(this); }, setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearTimeout() {} };
    c.window = c; vm.createContext(c); vm.runInContext(ls + '; this.ls = liveStream; this.st = () => ({ src: liveSrc, back: liveBack });', c);
    c.ls(); for (let i = 0; i < 6; i++) made[0].onerror();
    ok(made[0].closed && !c.st().src && timers.length === 1 && timers[0][1] === 60000, 'a stream that failed 6 times closes and is tried again in 1 minute');
    timers[0][0](); ok(made.length === 2 && c.st().src === made[1], 'it opens a new stream when the minute is up');
    for (let i = 0; i < 6; i++) made[1].onerror();
    ok(timers.length === 2 && timers[1][1] === 120000, 'the next try waits longer (2 minutes), up to 5 minutes');
    timers[1][0](); made[2].onmessage({ data: '{"tip":5,"ck":0}' });
    ok(c.st().back === 0, 'a block pushed on the new stream resets the wait to 1 minute');
  }
  console.log(fails ? 'live-held-test: FAILED ' + fails : 'live-held-test: all passed'); process.exit(fails ? 1 : 0);
})();
