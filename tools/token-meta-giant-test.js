/* token-meta-giant (Nov 30 2026). Evan: "tokenizing says it's been stuck for almost 150 blocks".
 * Cause: tools/deed-scan.js recentMints read the GLOBAL /issuances list 1,000 rows a page. Outside tokens with ~380 KB descriptions (block
 * 978,108) made one page bigger than a JavaScript string ("Cannot create a string longer than 0x1fffffe8 characters"), so every feed run
 * reported "nodes ok false", api/token-meta-state.json stayed at 977,999, and js/token-proof.js serviceWhy (36 blocks) refused every new token.
 * Checks:
 *  1. with the feed's own pet-token issuances (known), the global list is never read and the run is ok;
 *  2. without them, a page that fails is asked again smaller (100 -> 10 -> 1 rows) and the scan still finishes ok with the same mints;
 *  3. nothing ever asks for 1,000 rows of the global list again;
 *  4. world watch raises a problem when the Proof of Pet state falls behind, before pages start refusing tokens.
 * Offline: every chain read is a stub. */
'use strict';
const assert = require('assert');
const DS = require('./deed-scan.js'), WW = require('./worldwatch.js'), TP = require('../js/token-proof.js');

const OWNER = 'bc1qowner0000000000000000000000000000000';
const pets = [{ id: 501, owner: OWNER, status: 'alive' }, { id: 502, owner: OWNER, status: 'alive' }];
const mint = (id, asset, b, tx) => ({ asset, source: OWNER, issuer: OWNER, block_index: b, tx_index: tx, tx_hash: 'h' + tx, quantity: 1, divisible: false, locked: true, description: 'https://xcpets.fun/t/' + id + '.json', status: 'valid' });
const giant = (b, tx) => ({ asset: 'SPAM' + tx, source: 'bc1qspam', issuer: 'bc1qspam', block_index: b, tx_index: tx, quantity: 1e9, divisible: true, locked: false, description: 'x'.repeat(50), status: 'valid' });
/* newest first, like Counterparty: spam rows between two real pet mints */
const ALL = [giant(978120, 900), giant(978110, 899), mint(502, 'A100000000000000502', 978105, 898), giant(978108, 897), mint(501, 'A100000000000000501', 978001, 896), giant(977950, 800)];

function stubGet(log, failOver) {
  return async (u) => { log.push(u);
    if (/mempool/.test(u)) return { result: [] };
    const m = /\/issuances\?limit=(\d+)&verbose=true(?:&cursor=(\d+))?/.exec(u); if (!m) throw new Error('unexpected ' + u);
    const lim = +m[1], at = m[2] ? +m[2] : 0;
    /* a page holding a giant row fails when it asks for more than failOver rows (the real failure: the body is too big to read) */
    const page = ALL.slice(at, at + lim);
    if (lim > failOver && page.some(x => /^SPAM/.test(x.asset))) throw new Error('Cannot create a string longer than 0x1fffffe8 characters');
    return { result: page, next_cursor: at + lim < ALL.length ? String(at + lim) : null }; };
}

(async () => {
  /* 1. feed issuances: no global read */
  { const log = []; const r = await DS.recentMints(pets, 'https://core', ['https://n1'], 977987, ALL.filter(x => !/^SPAM/.test(x.asset)), stubGet(log, 0));
    assert.strictEqual(r.ok, true, 'feed issuances make the run ok');
    assert.deepStrictEqual(Object.keys(r.mints).sort(), ['501', '502']);
    assert.ok(!log.some(u => /\/issuances\?/.test(u)), 'no global /issuances read when the feed has the pet tokens: ' + log.join(' '));
    const old = await DS.recentMints(pets, 'https://core', [], 978050, ALL.filter(x => !/^SPAM/.test(x.asset)), stubGet([], 0));
    assert.deepStrictEqual(Object.keys(old.mints), ['502'], 'mints below the lookback are left out'); }
  /* 2. + 3. global scan shrinks pages */
  { const log = []; const r = await DS.recentMints(pets, 'https://core', ['https://n1', 'https://n2'], 977987, null, stubGet(log, 1));
    assert.strictEqual(r.ok, true, 'the scan finishes despite giant rows');
    assert.deepStrictEqual(Object.keys(r.mints).sort(), ['501', '502']);
    assert.strictEqual(r.mints[502].asset, 'A100000000000000502');
    const iss = log.filter(u => /\/issuances\?/.test(u));
    assert.ok(iss.every(u => /https:\/\/n1\//.test(u)), 'stays on the first node');
    assert.ok(!iss.some(u => /limit=1000\b/.test(u)), 'never asks for 1,000 rows of the global list');
    assert.ok(iss.some(u => /limit=1&/.test(u)), 'asked again at 1 row'); }
  /* a node that always fails: next node */
  { const log = []; const dead = async u => { log.push(u); if (/n1/.test(u)) throw new Error('socket hang up'); return stubGet([], 1e9)(u); };
    const r = await DS.recentMints(pets, 'https://core', ['https://n1', 'https://n2'], 977987, null, dead);
    assert.strictEqual(r.ok, true); assert.ok(log.some(u => /n2\//.test(u)), 'falls through to the second node'); }
  /* 4. world watch */
  assert.strictEqual(WW.tokenProofProblem({ lastBlock: 978180 }, 978190), null, 'fresh state: no problem');
  const warn = WW.tokenProofProblem({ lastBlock: 978190 - WW.TOKEN_LAG_WARN - 1 }, 978190);
  assert.ok(warn && /Proof of Pet/.test(warn) && WW.TOKEN_LAG_WARN < TP.MAX_LAG, 'warns before pages refuse');
  assert.ok(/refuse EVERY/.test(WW.tokenProofProblem({ lastBlock: 977999 }, 978190)), 'the Nov 30 state is a problem');
  assert.ok(WW.tokenProofProblem({ __err: 'HTTP 404' }, 978190), 'unreadable state is a problem');
  /* the page check itself: Nov 30 state refused, fresh state allowed */
  assert.ok(TP.serviceWhy({ lastBlock: 977999 }, 978190));
  assert.strictEqual(TP.serviceWhy({ lastBlock: 978190 }, 978190), null);
  console.log('token-meta-giant-test: ok');
})().catch(e => { console.error(e); process.exit(1); });
