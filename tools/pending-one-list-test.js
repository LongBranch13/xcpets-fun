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
function load(me, tracker, replaced) {
  const store = { 'xcpets-v2-me': me };
  const ls = { getItem: k => (k in store ? store[k] : null), setItem() {}, removeItem() {} };
  const win = { V2Rules: { replay() { return { pets: [] }; } }, LiveEngine: { RealCore: {}, CFG: { isMainnet: true, asset: 'XCPETS', mempoolApi: 'https://mempool.space/api' } },
    V2Wallet: Object.assign({ tracker: { list: () => tracker } }, replaced ? { replacedSet: () => Object.assign({}, replaced) } : {}), addEventListener() {}, location: { search: '' } };
  const ctx = { window: win, document: { getElementById() { return null; }, currentScript: null, hidden: true, addEventListener() {}, querySelector() { return null; }, createElement() { return {}; }, scripts: [] },
    location: { search: '' }, localStorage: ls, sessionStorage: ls, setInterval() { return 0; }, setTimeout() { return 0; }, clearTimeout() {}, URLSearchParams, console };
  win.window = win; win.localStorage = ls; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8'), ctx, { filename: 'js/v2-chain.js' });
  return Object.assign(win.V2Mock, { __win: win });
}
const ME = 'bc1qme', OTHER = 'bc1qother';
const M = load(ME, [{ txid: 'a', tag: 'pet:feed:1', status: 'sent', at: 1 }, { txid: 'b', tag: 'pet:feed:2', status: 'confirmed' }, { txid: 'c', tag: 'pet:feed:3', status: 'sent' }]);
ok(typeof M.myPending === 'function', 'V2Mock.myPending exists');
const S = M.state(); S.rows = [{ tx_hash: 'c', block_index: 10 }];
S.mempool = [{ tx_hash: 'a', source: ME, tag: 'pet:feed:1' }, { tx_hash: 'd', source: ME, tag: 'pet:breed:4:5' }, { tx_hash: 'e', source: OTHER, tag: 'pet:feed:9' }];
const L = M.myPending();
ok(JSON.stringify(L.map(e => e.tx)) === '["a","d"]', 'myPending: tracker + own mempool, no confirmed, no other wallets, no doubles -> ' + L.map(e => e.tx).join(','));
ok(L.find(e => e.tx === 'd').from === 'mempool', 'myPending: a burn sent from another device (mempool only) is on the list');
/* Dec 6 2026 (wallet audit extra 5, speed up): a sped-up burn's stuck copy is not a second burn: the tracker marks it replaced and the node's
 * mempool may still list it for a while (V2Wallet.replacedSet) */
{ const M3 = load(ME, [{ txid: 'old', tag: 'pet:feed:7', status: 'replaced', at: 1, from: ME }, { txid: 'new', tag: 'pet:feed:7', status: 'sent', at: 2, from: ME }]);
  const S3 = M3.state(); S3.mempool = [{ tx_hash: 'old', source: ME, tag: 'pet:feed:7' }, { tx_hash: 'bmp', source: ME, tag: 'pet:feed:8' }];
  ok(JSON.stringify(M3.myPending().map(e => e.tx)) === '["new","bmp"]', 'myPending: a replaced copy in the tracker is left out -> ' + M3.myPending().map(e => e.tx).join(','));
}
{ const tr = [{ txid: 'new', tag: 'pet:feed:7', status: 'sent', at: 2, from: ME }]; const M4 = load(ME, tr, { old: 1, bmp: 1 });
  const S4 = M4.state(); S4.mempool = [{ tx_hash: 'old', source: ME, tag: 'pet:feed:7' }, { tx_hash: 'bmp', source: ME, tag: 'pet:feed:8' }, { tx_hash: 'z', source: ME, tag: 'pet:feed:9' }];
  ok(JSON.stringify(M4.myPending().map(e => e.tx)) === '["new","z"]', 'myPending: burns the wallet says were replaced (or are being sped up) are left out of the mempool rows too -> ' + M4.myPending().map(e => e.tx).join(','));
}

/* Dec 28 2026 (breed.html froze 4-5 s for players who had sent many burns): the sent list is read again only when it changed, and every change shows
 * at once: the real Tracker (rjs/wallet.js), a new burn, a confirmed one, new mempool rows, a new block. Callers can't change the kept copy. */
{ let parses = 0; const st = {}, J = JSON.parse, T = require('../rjs/wallet.js').Tracker, tk = new T({ getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); } }, 'p');
  const real = tk.list.bind(tk); tk.list = () => { parses++; return real(); };
  tk.save(Array.from({ length: 1600 }, (_, i) => ({ txid: 'old' + i, tag: 'pet:feed:' + i, status: 'confirmed', block: 5, from: ME })).concat([{ txid: 'n1', tag: 'pet:feed:1', status: 'sent', at: 1, from: ME }]));
  const W = load(ME, []); const w5 = W.__win; w5.V2Wallet.tracker = tk; const S5 = W.state(); S5.rows = []; S5.mempool = [];
  const ids = () => W.myPending().map(e => e.tx).join(',');
  ids(); const n0 = parses; for (let i = 0; i < 500; i++) W.myPending(); ok(parses === n0 && ids() === 'n1', '500 asks with nothing changed do not read the sent list again');
  W.myPending().push('x'); W.myPending()[0].tag = 'changed'; ok(ids() === 'n1' && W.myPending()[0].tag === 'pet:feed:1', 'a caller changing its copy changes nothing for the next one');
  tk.add({ txid: 'n2', tag: 'pet:feed:2', status: 'sent', at: 2, from: ME }); ok(ids() === 'n1,n2', 'a burn just sent is on the list at once');
  { const l = tk.list(); l.find(t => t.txid === 'n1').status = 'confirmed'; tk.save(l); } ok(ids() === 'n2', 'a burn that confirms leaves it at once');
  S5.mempool = [{ tx_hash: 'm9', source: ME, tag: 'pet:feed:9' }]; ok(ids() === 'n2,m9', 'new mempool rows count at once');
  S5.rows = [{ tx_hash: 'n2', block_index: 9 }]; ok(ids() === 'm9', 'new confirmed rows count at once');
  ok(W.myPending('bc1qsomeoneelse').length === 0, 'another wallet gets its own answer');
  tk.s = { getItem: () => null, setItem: () => { throw new Error('full'); } }; tk.add({ txid: 'n3', tag: 'pet:feed:3', status: 'sent', at: 3, from: ME }); ok(/n3/.test(ids()), 'storage full (list kept in memory): still right'); }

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
  const pg = a => a.filter(x => /^\/mempool\/events\//.test(x)); /* Dec 6 2026: plus one read of this wallet's own rows by address */
  ok(pg(reads).length === 2, 'readMempool: stops at the last page (' + pg(reads).length + ' reads)');
  const loop = { getJson: () => Promise.resolve({ result: spam, next_cursor: 7 }) };
  const n = []; await M.readMempool({ getJson: p => { n.push(p); return loop.getJson(p); } });
  ok(pg(n).length === 2, 'readMempool: a repeated cursor stops the read');
  const cap = { getJson: p => { const c = /cursor=(\d+)/.exec(p); return Promise.resolve({ result: spam, next_cursor: (c ? +c[1] : 0) + 1 }); } }; const n2 = [];
  await M.readMempool({ getJson: p => { n2.push(p); return cap.getJson(p); } });
  ok(pg(n2).length === 5, 'readMempool: at most 5 pages');
  /* Dec 6 2026 (wallet audit extra 5): this wallet's own waiting burns are also asked by address, so more than 5 pages of spam can't hide one */
  const meNow = M.ME, own = { event: 'ASSET_DESTRUCTION', tx_hash: 'own1', params: { asset: 'XCPETS', source: meNow, tag: 'pet:feed:9', quantity: 1e8, status: 'valid', tx_hash: 'own1' } };
  const n3 = []; const deep = await M.readMempool({ getJson: p => { n3.push(p); if (/^\/addresses\/mempool\?/.test(p)) return Promise.resolve({ result: [own, own, { tx_hash: 'x', params: { asset: 'XCPETS', source: 'someoneElse', tag: 'pet:feed:1', quantity: 1e8, tx_hash: 'x' } }] }); return cap.getJson(p); } });
  ok(!!meNow && (n3.some(p => /^\/addresses\/mempool\?addresses=/.test(p) && /event_name=ASSET_DESTRUCTION/.test(p)) && deep.filter(x => x.tx_hash === 'own1').length === 1 && !deep.some(x => x.tx_hash === 'x')), 'readMempool: own burns past page 5 are read by address (once each, only this wallet\'s)');
  const n4 = []; const okDown = await M.readMempool({ getJson: p => { n4.push(p); return /^\/addresses/.test(p) ? Promise.reject(new Error('old node')) : Promise.resolve({ result: [mine], next_cursor: null }); } });
  ok(!okDown.unread && okDown.length === 1, 'readMempool: a node that can\'t answer the by-address read changes nothing');
  /* Dec 3 2026 replay audit (truth check A3): a failed mempool read is not "nothing waiting" */
  const down = await M.readMempool({ getJson: () => Promise.reject(new Error('node down')) });
  ok(down.unread === true && down.length === 0, 'readMempool: a failed read is marked unread, not an empty mempool');
  S.mempool = [{ tx_hash: 'd', source: ME, tag: 'pet:breed:4:5' }]; M.takeMempool(down);
  ok(M.myPending().some(e => e.tx === 'd') && S.mempoolUnread === true, 'a failed read keeps the waiting burns already known (the check before signing still sees them)');
  const half = await M.readMempool({ getJson: p => /cursor/.test(p) ? Promise.reject(new Error('page 2 failed')) : Promise.resolve({ result: [mine], next_cursor: 2 }) });
  M.takeMempool(half); ok(S.mempool.some(x => x.tx_hash === 'd') && S.mempool.some(x => x.tx_hash === 'm1'), 'a half-read keeps the known rows and adds the new ones');
  M.takeMempool(await M.readMempool({ getJson: () => Promise.resolve({ result: [], next_cursor: null }) }));
  ok(S.mempool.length === 0 && S.mempoolUnread === false, 'a full read that finds nothing really clears the list');
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
