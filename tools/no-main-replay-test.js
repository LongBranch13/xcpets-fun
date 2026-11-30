#!/usr/bin/env node
/* no-main-replay (Nov 30 2026, Jake: the Cemetery raise screen froze "Page Unresponsive" after tapping 3 pets). Another game tab saved an op, the
 * storage listener dropped this tab's replay copy, and the next world() call rebuilt all ~246k pets on the main thread (52 s). js/v2-chain.js must
 * keep showing the world it has and rebuild in the replay worker. This loads js/v2-chain.js in a vm with a fake worker / IndexedDB / V2Rules,
 * sends cross-tab storage events, polls world() like the pages do and counts main-thread replays.
 *   node tools/no-main-replay-test.js [path/to/v2-chain.js] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), FILE = process.argv[2] || path.join(ROOT, 'js/v2-chain.js'), src = fs.readFileSync(FILE, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function store() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; }
function harness(o) {
  const rows = [{ block_index: 100, tx_hash: 'a' }, { block_index: 101, tx_hash: 'b' }], hashes = { 100: 'h100', 101: 'h101' };
  const ls = store(), ss = store(); ls.setItem('xcpets-v2-prod-hashes', JSON.stringify(hashes));
  ss.setItem('xcpets-v2-prod-rows', JSON.stringify({ at: Date.now(), rows, tip: 105, mempool: [], me: '', balance: 0 }));
  const st = { main: 0, posts: 0, ev: {} };
  const RS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
  class FakeWorker { postMessage(m) { st.posts++; setTimeout(() => { if (this.onmessage) this.onmessage({ data: { id: m.id, ok: true, world: { fromWorker: true, run: st.posts, ops: JSON.stringify(m.ops), pets: {} }, ms: o.wkMs } }); }, o.wkMs); } terminate() {} }
  const idb = { open() { const r = {}; setTimeout(() => { r.result = { close() {}, transaction() { return { objectStore() { return { get() { const q = {}; setTimeout(() => { q.result = undefined; q.onsuccess && q.onsuccess(); }, 5); return q; }, put() { return {}; } }; } }; } }; r.onsuccess && r.onsuccess(); }, 1); return r; } };
  const win = { V2Rules: { replay: (r) => { if (r.length) st.main++; return { main: true, pets: {} }; } }, LiveEngine: { CFG: { isMainnet: true }, RealCore: {} }, XCPETS_BLOCK_HASHES: {},
    addEventListener: (t, f) => { (st.ev[t] = st.ev[t] || []).push(f); }, removeEventListener() {}, dispatchEvent: (e) => { (st.ev[e.type] || []).forEach(f => f(e)); return true; } };
  const doc = { currentScript: { src: 'https://x/js/v2-chain.js?v=abcdef1234' }, scripts: RS.map(f => ({ src: 'https://x/' + f + '?v=abcdef1234' })), getElementById: () => null, querySelector: () => null, body: { insertBefore() {}, firstChild: null } };
  const ctx = { window: win, document: doc, localStorage: ls, sessionStorage: ss, indexedDB: idb, Worker: FakeWorker, location: { search: '', href: 'https://x/play.html' }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval: () => 0, console, Promise, JSON, Math, Date, Object, Array, String, Number, Event: class { constructor(t) { this.type = t; } } };
  win.window = win; Object.assign(ctx, win); vm.createContext(ctx); vm.runInContext(src, ctx);
  const tab2 = (ops) => (st.ev.storage || []).forEach(f => f({ key: 'xcpets-v2-prod', newValue: JSON.stringify({ ops }) }));
  return { M: ctx.window.V2Mock || ctx.V2Mock, st, tab2, win };
}
(async () => {
  /* 1. world built by the worker, then another tab saves a non-gear op: no main-thread replay, the old world stays on screen, a worker run follows */
  { const { M, st, tab2 } = harness({ wkMs: 300 }); M.boot(() => {}); await sleep(500);
    const w0 = M.world(); ok(w0 && w0.fromWorker, 'boot: world from the worker'); const posts0 = st.posts;
    tab2([{ k: 'hide', id: 7 }]); let seen = [];
    const iv = setInterval(() => { seen.push(M.world()); M.peek(); }, 10); await sleep(120);
    ok(st.main === 0, 'other tab op: no main-thread replay (got ' + st.main + ')');
    ok(seen.length && seen.every(w => w && w.fromWorker), 'other tab op: pages keep getting a world (never null / never a main replay)');
    ok(st.posts > posts0, 'other tab op: a worker rebuild started');
    await sleep(600); clearInterval(iv); const w1 = M.world();
    ok(st.main === 0, 'after the rebuild: still no main-thread replay (got ' + st.main + ')');
    ok(w1 && w1.fromWorker && w1.ops === JSON.stringify([{ k: 'hide', id: 7 }]), 'the rebuilt world has the other tab\'s op'); }
  /* 2. this tab changes ops (not an append of gear) while a world is shown: same, worker only */
  { const { M, st } = harness({ wkMs: 200 }); M.boot(() => {}); await sleep(400);
    const S = M.state(); S.ops = [{ k: 'sel', id: 3 }]; M.save();
    const iv = setInterval(() => { M.world(); }, 10); await sleep(700); clearInterval(iv);
    ok(st.main === 0, 'own op change: no main-thread replay (got ' + st.main + ')'); ok(M.world().fromWorker, 'own op change: world from the worker'); }
  /* 3. source guards: the no-main-replay path exists and the storage listener tries the in-place gear path before dropping the copy */
  ok(/if \(!cache && lastW && !lastW\.pending && canWorker\(\)\)/.test(src), 'world() keeps lastW and rebuilds in the worker when it can');
  ok(/else if \(!cache && lastW && applyAppended\(lastW, lastOps, m\)\) lastOps = mj; else drop\(\);/.test(src), 'storage listener wears appended gear in place');
  console.log('no-main-replay-test: ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL error', e && e.stack); process.exit(1); });
