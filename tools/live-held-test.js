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
console.log(fails ? 'live-held-test: FAILED ' + fails : 'live-held-test: all passed'); process.exit(fails ? 1 : 0);
