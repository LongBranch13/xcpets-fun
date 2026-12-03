#!/usr/bin/env node
/* price-block (Dec 3 2026, G Money's screenshot: the Stentorian Shriek Ark button said 500,000, its launch price; the real price was 62,500
 * after three halvings). js/v2-chain.js priced the shop at S.tip + 1, and S.tip is 0 until the page has read the chain, so a world shown
 * while a big wallet loads was priced at block 1: before every halving. Prices now come from priceTip(w) = the newest block this page knows
 * (world block, chain read, saved copy, server health / live tips), never block 1, and a placeholder world is never priced.
 * Loads the real js/v2-chain.js in a vm (harness from tools/no-main-replay-test.js) with a V2Rules stub that records the price block.
 *   node tools/price-block-test.js */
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
  const st = { main: 0, posts: 0, ev: {}, priced: [] };
  const RS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
  class FakeWorker { postMessage(m) { st.posts++; setTimeout(() => { if (this.onmessage) this.onmessage({ data: { id: m.id, ok: true, world: { fromWorker: true, run: st.posts, ops: JSON.stringify(m.ops), pets: {}, tip: o.wTip || 0 }, ms: o.wkMs } }); }, o.wkMs); } terminate() {} }
  const idb = { open() { const r = {}; setTimeout(() => { r.result = { close() {}, transaction() { return { objectStore() { return { get() { const q = {}; setTimeout(() => { q.result = undefined; q.onsuccess && q.onsuccess(); }, 5); return q; }, put() { return {}; } }; } }; } }; r.onsuccess && r.onsuccess(); }, 1); return r; } };
  const win = { V2Rules: { replay: (r) => { if (r.length) st.main++; return { main: true, pets: {}, tip: 0 }; }, syncCosts: (w, b) => { st.priced.push(b); } }, LiveEngine: { CFG: { isMainnet: true }, RealCore: {} }, XCPETS_BLOCK_HASHES: {},
    addEventListener: (t, f) => { (st.ev[t] = st.ev[t] || []).push(f); }, removeEventListener() {}, dispatchEvent: (e) => { (st.ev[e.type] || []).forEach(f => f(e)); return true; } };
  const doc = { currentScript: { src: 'https://x/js/v2-chain.js?v=abcdef1234' }, scripts: RS.map(f => ({ src: 'https://x/' + f + '?v=abcdef1234' })), getElementById: () => null, querySelector: () => null, body: { insertBefore() {}, firstChild: null } };
  const ctx = { window: win, document: doc, localStorage: ls, sessionStorage: ss, indexedDB: idb, Worker: FakeWorker, location: { search: '', href: 'https://x/play.html' }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval: () => 0, console, Promise, JSON, Math, Date, Object, Array, String, Number, Event: class { constructor(t) { this.type = t; } } };
  win.window = win; Object.assign(ctx, win); vm.createContext(ctx); vm.runInContext(src, ctx);
  const tab2 = (ops) => (st.ev.storage || []).forEach(f => f({ key: 'xcpets-v2-prod', newValue: JSON.stringify({ ops }) }));
  return { M: ctx.window.V2Mock || ctx.V2Mock, st, tab2, win };
}
(async () => {
  /* 1. a world at block 978,600 while the page's own chain tip is still 0: priced at 978,601, never at block 1 */
  { const { M, st } = harness({ wkMs: 50, wTip: 978600 }); M.boot(() => {}); await sleep(300);
    const S = M.state(); S.tip = 0; st.priced.length = 0; M.world();
    ok(st.priced.length > 0, 'a loaded world is priced');
    ok(st.priced.every(b => b === 978601), 'priced at the world\'s next block, not block 1 (got ' + st.priced.join(',') + ')');
    ok(M.priceTip() === 978600, 'priceTip() = the world block when the chain tip is not read yet (got ' + M.priceTip() + ')');
    /* 2. a newer block from the game server wins */
    S.healthTip = 978610; st.priced.length = 0; M.world();
    ok(st.priced.length && st.priced.every(b => b === 978611), 'server health tip ahead: priced at 978,611 (got ' + st.priced.join(',') + ')'); }
  /* 3. nothing known at all (placeholder world, no tips): nothing is priced, so labels stay (…) and burns wait */
  { const { M, st } = harness({ wkMs: 50, wTip: 0 }); M.boot(() => {}); await sleep(300);
    const S = M.state(); S.tip = 0; S.healthTip = 0; S.liveTip = 0; S.provisionalTip = 0; st.priced.length = 0; M.world();
    ok(st.priced.length === 0, 'no known block: no prices set (got ' + st.priced.join(',') + ')');
    ok(M.priceTip() === 0, 'priceTip() is 0 when no block is known'); }
  /* 3b. a world built before the chain was read (no burns, tip 0) while the server's tip is known: still never priced (price-truth robot,
   * Dec 3 2026: it set launch prices for ~1 s on pages loading without the game server) */
  { const { M, st } = harness({ wkMs: 50, wTip: 0 }); M.boot(() => {}); await sleep(300);
    const S = M.state(); S.healthTip = 978610; st.priced.length = 0; M.world();
    ok(st.priced.length === 0, 'an empty world (tip 0) is never priced, even with a known server tip (got ' + st.priced.join(',') + ')');
    ok(M.priceable && !M.priceable({ pets: [], tip: 0 }) && M.priceable({ pets: [], tip: 978600 }), 'priceable(): only a world built from real burns'); }
  /* 5. no price number baked into a game page: a [data-ck] amount says (…) until the page knows the price (the price-truth robot saw the
   * Motel's "135" and the Play tip's "17.25", both prices of an older era, before the page repainted them) */
  { const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && !/^practice/.test(f)).concat(['templates/game.html']).concat(fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f));
    const bad = []; files.forEach(f => { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'), re = /data-ck=\\?"([a-z0-9]+)\\?"[^>]*>\s*([\d][\d,.]*)\s*</g; let m; while ((m = re.exec(t))) bad.push(f + ' ' + m[1] + '=' + m[2]); });
    ok(!bad.length, 'no baked-in [data-ck] price: ' + bad.slice(0, 5).join(', ')); }
  /* 4. the real rules: block 1 is the launch price, the real block is not (the bug, end to end on the price table) */
  { const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules; const w = V.replay([], {}, [], { tip: 0 });
    const c1 = V.costsAt(w, 1); ok(c1.era === 0, 'block 1 is before every halving (era ' + c1.era + ')'); }
  console.log('price-block-test: ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL error', e && e.stack); process.exit(1); });
