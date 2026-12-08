#!/usr/bin/env node
/* Dec 7 2026: Jake's status line said '🟡 Bitcoin not reachable' (js/v2-status.js noBtc) while the chain and the game server were fine.
 * The page's own Bitcoin height (S.chainTip) came from mempool.space alone, so one busy / rate-limited answer turned the line yellow.
 * js/v2-chain.js tipSources + tipFrom: mempool.space first, then blockstream.info on mainnet, never the game server the line checks.
 *   node tools/btc-tip-test.js   (pure, no network) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), src = fs.readFileSync(path.join(ROOT, 'js/v2-chain.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
/* the two functions, lifted out of js/v2-chain.js as written */
const grab = (name) => { const i = src.indexOf('function ' + name + '('); if (i < 0) throw new Error('missing ' + name); let d = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const { tipSources, tipFrom } = new Function(grab('tipSources') + grab('tipFrom') + '; return { tipSources, tipFrom };')();
const MAIN = { network: 'mainnet', mempoolApi: 'https://mempool.space/api' };
(async () => {
  const s = tipSources(MAIN);
  ok(s.length === 2 && /mempool\.space/.test(s[0]) && /blockstream\.info/.test(s[1]), 'mainnet: mempool.space then blockstream.info');
  ok(!s.some(u => /xcpets\.fun|api\.xcp\.fun/.test(u)), 'never the game server or api.xcp.fun (the line checks the server against Bitcoin)');
  ok(tipSources({ network: 'testnet4', mempoolApi: 'https://mempool.space/testnet4/api' }).length === 1, 'testnet: no mainnet backup');
  const asked = [];
  const getter = (answers) => (u) => { asked.push(u); const a = answers[u.indexOf('blockstream') >= 0 ? 1 : 0]; return a instanceof Error ? Promise.reject(a) : Promise.resolve(a); };
  ok(await tipFrom(s, getter(['979125', '979125'])) === 979125 && asked.length === 1, 'mempool.space answers: one read only');
  asked.length = 0; ok(await tipFrom(s, getter([new Error('429'), '979125'])) === 979125 && asked.length === 2, 'mempool.space fails (429 / CORS / offline): blockstream.info answers');
  ok(await tipFrom(s, getter([null, '979126'])) === 979126, 'mempool.space not ok (null text): backup answers');
  ok(await tipFrom(s, getter(['<html>busy</html>', '979127'])) === 979127, 'mempool.space answers junk: backup answers');
  ok(await tipFrom(s, getter([new Error('x'), new Error('y')])) === 0, 'both fail: 0 (the line then rightly says Bitcoin not reachable)');
  ok(await tipFrom(s, () => { throw new Error('sync throw'); }) === 0, 'a getter that throws never breaks the page');
  ok(/tipFrom\(tipSources\(E\.CFG\), tipGet\)/.test(src), 'refTip reads through tipFrom');
  const v2 = fs.readFileSync(path.join(ROOT, 'js/v2.js'), 'utf8');
  ok(!/fetch\([^)]*\/blocks\/tip\/height'[^)]*\)\.then[^;]*keep\(n, 'chainTip'\)/.test(v2.replace(/tipGet\(api \+ '\/blocks\/tip\/height'\)/, '')), 'js/v2.js unleash tip uses the same two sources');
  console.log((fail ? 'FAIL' : 'PASS') + ' btc-tip: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
