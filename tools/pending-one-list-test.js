#!/usr/bin/env node
/* One list of "my burns still on their way" (Dec 2 2026 five-area audit, C2 + B2).
 * The check before signing, roll/spin counts, breed requests and cemetery raises all ask V2Mock.myPending (js/v2-chain.js).
 *  1. no page file builds its own copy from the sent-burn tracker again (a line may opt out with 'pending-list-ok' and a reason)
 *  2. myPending: tracker (not confirmed) + this wallet's mempool rows, minus confirmed burns, one entry per tx
 *  3. readMempool reads past page 1, so spam can't push this wallet's own waiting burn off the list */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };

/* 1. no copies */
const COPY = /tracker\.list\(\)\.forEach\(function \(t\) \{ if \((?:t && )?t\.status !== 'confirmed'|tracker\.list\(\) : \[\]; (?:var o|return T\.filter)/;
const bad = [];
for (const f of fs.readdirSync(path.join(ROOT, 'js'))) { if (!/\.js$/.test(f) || f === 'v2-chain.js' || f === 'v2-wallet.js') continue;
  fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').split('\n').forEach((l, i) => { if (COPY.test(l) && !/pending-list-ok/.test(l)) bad.push('js/' + f + ':' + (i + 1)); }); }
ok(!bad.length, 'no page builds its own pending-burn list' + (bad.length ? ': ' + bad.join(', ') : ''));

/* 2 + 3. the real v2-chain.js in a sandbox */
function load(me, tracker) {
  const store = { 'xcpets-v2-me': me };
  const ls = { getItem: k => (k in store ? store[k] : null), setItem() {}, removeItem() {} };
  const win = { V2Rules: { replay() { return { pets: [] }; } }, LiveEngine: { RealCore: {}, CFG: { isMainnet: true, asset: 'XCPETS', mempoolApi: 'https://mempool.space/api' } },
    V2Wallet: { tracker: { list: () => tracker } }, addEventListener() {}, location: { search: '' } };
  const ctx = { window: win, document: { getElementById() { return null; }, currentScript: null, hidden: true, addEventListener() {}, querySelector() { return null; }, createElement() { return {}; }, scripts: [] },
    location: { search: '' }, localStorage: ls, sessionStorage: ls, setInterval() { return 0; }, setTimeout() { return 0; }, clearTimeout() {}, URLSearchParams, console };
  win.window = win; win.localStorage = ls; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8'), ctx, { filename: 'js/v2-chain.js' });
  return win.V2Mock;
}
const ME = 'bc1qme', OTHER = 'bc1qother';
const M = load(ME, [{ txid: 'a', tag: 'pet:feed:1', status: 'sent', at: 1 }, { txid: 'b', tag: 'pet:feed:2', status: 'confirmed' }, { txid: 'c', tag: 'pet:feed:3', status: 'sent' }]);
ok(typeof M.myPending === 'function', 'V2Mock.myPending exists');
const S = M.state(); S.rows = [{ tx_hash: 'c', block_index: 10 }];
S.mempool = [{ tx_hash: 'a', source: ME, tag: 'pet:feed:1' }, { tx_hash: 'd', source: ME, tag: 'pet:breed:4:5' }, { tx_hash: 'e', source: OTHER, tag: 'pet:feed:9' }];
const L = M.myPending();
ok(JSON.stringify(L.map(e => e.tx)) === '["a","d"]', 'myPending: tracker + own mempool, no confirmed, no other wallets, no doubles -> ' + L.map(e => e.tx).join(','));
ok(L.find(e => e.tx === 'd').from === 'mempool', 'myPending: a burn sent from another device (mempool only) is on the list');

/* Dec 3 2026: a burn that confirmed in a block the shown (published) world has not reached yet is still on its way: the robot's challenge
 * confirmed and the same FIGHT button stayed live, because the burn was neither pending nor in the world. */
{ const hex = s => Buffer.from(s, 'utf8').toString('hex');
  const M2 = load(ME, [{ txid: 'g', tag: 'pet:feed:7', status: 'confirmed', block: 11 }, { txid: 'h', tag: 'pet:feed:8', status: 'confirmed', block: 9 }]);
  const S2 = M2.state(); S2.view = true; S2.mempool = [];
  S2.rows = [{ tx_hash: 'f', block_index: 11, source: ME, tag: hex('pet:fight:1:2') }, { tx_hash: 'x', block_index: 11, source: OTHER, tag: hex('pet:feed:5') }, { tx_hash: 'h', block_index: 9, source: ME, tag: hex('pet:feed:8') }];
  let L2 = M2.myPending(); ok(JSON.stringify(L2.map(e => e.tx)) === '[]', 'no shown world yet: confirmed burns are landed -> ' + L2.map(e => e.tx).join(','));
  M2.setViewWorld({ tip: 10, pets: [], byId: {} });
  L2 = M2.myPending(); const tx2 = L2.map(e => e.tx).sort().join(',');
  ok(tx2 === 'f,g', 'shown world at 10: my burns confirmed at 11 stay on the list, older and other wallets do not -> ' + tx2);
  const f = L2.find(e => e.tx === 'f'); ok(f && f.tag === 'pet:fight:1:2' && f.from === 'landing', 'a landing row carries its tag as text');
  M2.setViewWorld({ tip: 11, pets: [], byId: {} });
  L2 = M2.myPending(); ok(!L2.length, 'shown world reaches 11: nothing left -> ' + L2.map(e => e.tx).join(',')); }

(async () => {
  /* spam: page 1 is 1,000 other-token burns, this wallet's burn is on page 2 */
  const spam = []; for (let i = 0; i < 1000; i++) spam.push({ tx_hash: 's' + i, params: { asset: 'SPAMTOKEN', source: OTHER, tag: '', quantity: 1, status: 'valid' } });
  const mine = { tx_hash: 'm1', params: { asset: 'XCPETS', source: ME, tag: '7065743a666565643a37', quantity: 1e8, status: 'valid', tx_hash: 'm1' } };
  const reads = [];
  const chain = { getJson: p => { reads.push(p); return Promise.resolve(/cursor=2/.test(p) ? { result: [mine], next_cursor: null } : { result: spam, next_cursor: 2 }); } };
  const mp = await M.readMempool(chain);
  ok(mp.length === 1 && mp[0].tx_hash === 'm1' && mp[0].tag === 'pet:feed:7', 'readMempool: an own burn behind 1,000 spam rows is found (hex tag decoded)');
  ok(reads.length === 2, 'readMempool: stops at the last page (' + reads.length + ' reads)');
  const loop = { getJson: () => Promise.resolve({ result: spam, next_cursor: 7 }) };
  const n = []; await M.readMempool({ getJson: p => { n.push(p); return loop.getJson(p); } });
  ok(n.length === 2, 'readMempool: a repeated cursor stops the read');
  const cap = { getJson: p => { const c = /cursor=(\d+)/.exec(p); return Promise.resolve({ result: spam, next_cursor: (c ? +c[1] : 0) + 1 }); } }; const n2 = [];
  await M.readMempool({ getJson: p => { n2.push(p); return cap.getJson(p); } });
  ok(n2.length === 5, 'readMempool: at most 5 pages');
  /* Dec 3 2026 replay audit (truth check A3): a failed mempool read is not "nothing waiting" */
  const down = await M.readMempool({ getJson: () => Promise.reject(new Error('node down')) });
  ok(down.unread === true && down.length === 0, 'readMempool: a failed read is marked unread, not an empty mempool');
  S.mempool = [{ tx_hash: 'd', source: ME, tag: 'pet:breed:4:5' }]; M.takeMempool(down);
  ok(M.myPending().some(e => e.tx === 'd') && S.mempoolUnread === true, 'a failed read keeps the waiting burns already known (the check before signing still sees them)');
  const half = await M.readMempool({ getJson: p => /cursor/.test(p) ? Promise.reject(new Error('page 2 failed')) : Promise.resolve({ result: [mine], next_cursor: 2 }) });
  M.takeMempool(half); ok(S.mempool.some(x => x.tx_hash === 'd') && S.mempool.some(x => x.tx_hash === 'm1'), 'a half-read keeps the known rows and adds the new ones');
  M.takeMempool(await M.readMempool({ getJson: () => Promise.resolve({ result: [], next_cursor: null }) }));
  ok(S.mempool.length === 0 && S.mempoolUnread === false, 'a full read that finds nothing really clears the list');
  /* Dec 5 2026: with the wallet known, spam past page 1 is answered by the node's per-wallet waiting list (one read), not 5 network pages */
  { const r3 = [];
    const node = { getJson: p => { r3.push(p); if (/^\/addresses\/mempool\?addresses=/.test(p)) return Promise.resolve({ result: [Object.assign({ event: 'ASSET_DESTRUCTION' }, mine), { tx_hash: 'o1', event: 'ASSET_DESTRUCTION', params: { asset: 'XCPETS', source: OTHER, tag: '', quantity: 1, status: 'valid' } }], next_cursor: null });
      return Promise.resolve({ result: spam, next_cursor: (/cursor=(\d+)/.exec(p) ? +/cursor=(\d+)/.exec(p)[1] : 0) + 1 }); } };
    const got = await M.readMempool(node, ME);
    ok(got.some(x => x.tx_hash === 'm1') && got.mine === true, 'readMempool(me): own burn found through the per-wallet list');
    ok(!got.some(x => x.tx_hash === 'o1'), 'readMempool(me): rows of another wallet from the per-wallet list are not taken');
    ok(r3.length === 2 && r3[1].indexOf(encodeURIComponent(ME)) > 0 && /event_name=ASSET_DESTRUCTION/.test(r3[1]), 'readMempool(me): 2 reads instead of 5 (' + r3.length + ')');
    const r4 = []; const old = { getJson: p => { r4.push(p); if (/^\/addresses\/mempool/.test(p)) return Promise.reject(new Error('HTTP 404'));
      return Promise.resolve(/cursor=2/.test(p) ? { result: [mine], next_cursor: null } : { result: spam, next_cursor: 2 }); } };
    const got2 = await M.readMempool(old, ME);
    ok(got2.some(x => x.tx_hash === 'm1') && !got2.mine && r4.length === 3, 'readMempool(me): a node without the per-wallet list falls back to paging (' + r4.length + ' reads)');
    const r5 = []; const bad = { getJson: p => { r5.push(p); if (/^\/addresses\/mempool/.test(p)) return Promise.resolve('<html>');
      return Promise.resolve(/cursor=2/.test(p) ? { result: [mine], next_cursor: null } : { result: spam, next_cursor: 2 }); } };
    const got3 = await M.readMempool(bad, ME); ok(got3.some(x => x.tx_hash === 'm1') && !got3.mine, 'readMempool(me): a non-list answer falls back to paging');
    const r6 = []; await M.readMempool({ getJson: p => { r6.push(p); return Promise.resolve({ result: [mine], next_cursor: null }); } }, ME);
    ok(r6.length === 1, 'readMempool(me): a quiet mempool (one page) needs no second read'); }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
