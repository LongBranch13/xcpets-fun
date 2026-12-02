#!/usr/bin/env node
/* Burn-list guards on the server follower and the feed (Dec 2 2026 five-area audit, B1/B3/B4/B5). No network: fetch is stubbed.
 *  B1  a 404 on the burn list is a failed node, never "no burns"; a burn list that lost deep rows is refused (state kept)
 *  B3  one node per follow step (tip + burn pages from the same base), rows above the step's tip are dropped
 *  B4  block hashes need proof of work and two agreeing sources
 *  B5  the burn pages must add up to the node's result_count */
'use strict';
process.env.XP_RPS = '1000';
const crypto = require('crypto');
const F = require('./sync-server/follow');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } }
async function throws(fn, re, m) { try { await fn(); ok(false, m + ' (no error)'); } catch (e) { ok(re.test(String(e && e.message)), m + ' -> ' + (e && e.message)); } }
const pow = n => '0000000000000000' + crypto.createHash('sha256').update('b' + n).digest('hex').slice(16);
function row(i, b) { return { tx_index: i, tx_hash: 'tx' + i, block_index: b, source: 'bcA', asset: 'XCPETS', quantity: 1e8, tag: '7065743a6861746368', status: 'valid' }; }
/* 30 burns, newest first, blocks 1000..1029 */
const ALL = []; for (let i = 29; i >= 0; i--) ALL.push(row(i, 1000 + i));

(async () => {
  /* --- readRows: pages, result_count, 404 --- */
  const pages = (rows, n, size) => p => { const m = /cursor=(\d+)/.exec(p), at = m ? +m[1] : 0, res = rows.slice(at, at + size);
    return Promise.resolve({ result: res, next_cursor: at + size < rows.length ? at + size : null, result_count: n == null ? rows.length : n }); };
  ok((await F.readRows(pages(ALL, null, 7), 'XCPETS')).length === 30, 'readRows: 5 pages add up to result_count');
  await throws(() => F.readRows(pages(ALL, 31, 7), 'XCPETS'), /^burn list incomplete$/, 'readRows: a page short of result_count is refused');
  await throws(() => F.readRows(() => Promise.resolve({ result: [], notFound: true }), 'XCPETS'), /^burn read failed$/, 'readRows: a 404 answer is an error, not an empty list');
  const noCount = p => pages(ALL, null, 10)(p).then(j => { delete j.result_count; return j; });
  ok((await F.readRows(noCount, 'XCPETS')).length === 30, 'readRows: a node without result_count still reads');

  /* --- keepDeep / upTo --- */
  ok((() => { try { F.keepDeep(ALL, ALL.filter(r => r.block_index !== 1027), 1029); return true; } catch (e) { return false; } })(), 'keepDeep: a burn within 6 blocks of the old tip may go (reorg)');
  await throws(() => F.keepDeep(ALL, ALL.filter(r => r.block_index !== 1020), 1029), /^burn list shrank$/, 'keepDeep: a deep burn missing is refused');
  ok(F.upTo(ALL, 1025).length === 26 && F.upTo(ALL, 1025).every(r => r.block_index <= 1025), 'upTo: rows above the tip are dropped');

  /* --- tick with a fake io: state survives a bad read --- */
  function fakeIo(over) { const io = { asset: 'XCPETS', getJson: async p => { if (p === '/') return { result: { counterparty_height: 1029 } }; return over(p); },
    hashOf: async n => pow(n), seed: {}, mergeRows: null }; return io; }
  const st = F.blank(); st.rows = ALL.slice(); st.tip = 1029; st.ready = true; st.hashes = {}; ALL.forEach(r => { st.hashes[r.block_index] = pow(r.block_index); });
  const st2 = Object.assign(F.blank(), { rows: ALL.slice(), tip: 1028, ready: true, hashes: Object.assign({}, st.hashes) });
  await throws(() => F.tick(st2, fakeIo(() => ({ result: [], notFound: true }))), /^burn read failed$/, 'tick: a 404 burn list stops the step');
  ok(st2.rows.length === 30 && st2.tip === 1028, 'tick: after the 404 the saved burn list and tip are unchanged');
  const st3 = Object.assign(F.blank(), { rows: ALL.slice(), tip: 1028, ready: true, hashes: Object.assign({}, st.hashes) });
  await throws(() => F.tick(st3, fakeIo(() => ({ result: [], next_cursor: null }))), /^burn list shrank$/, 'tick: an empty 200 answer is refused (deep burns missing)');
  ok(st3.rows.length === 30, 'tick: after the empty answer the saved burn list is unchanged');
  const ahead = [row(30, 1030)].concat(ALL);
  const st4 = Object.assign(F.blank(), { rows: ALL.slice(), tip: 1028, ready: true, hashes: Object.assign({}, st.hashes) });
  await F.tick(st4, fakeIo(p => pages(ahead, null, 1000)(p)));
  ok(st4.tip === 1029 && st4.rows.length === 30 && !st4.rows.some(r => r.block_index > 1029), 'tick: a burn above the step tip waits for the next step');

  /* --- makeIo: 404 -> next base, one node per step, hashes need two sources --- */
  const S = require('./sync-server/index');
  const A = 'https://a.example/v2', B = 'https://b.example/v2', log = [];
  let mpHash = n => pow(n), cpHashF = n => pow(n), bsHash = n => pow(n);
  const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  global.fetch = async (u) => { u = String(u); log.push(u);
    let m = /block-height\/(\d+)$/.exec(u); if (m) { const h = (/mempool/.test(u) ? mpHash : bsHash)(+m[1]); return h ? new Response(h) : new Response('no', { status: 500 }); }
    if (u.startsWith(A + '/assets/')) return J({ error: 'Not found' }, 404);
    if (u.startsWith(A + '/blocks/')) return J({ result: { block_hash: cpHashF(+u.split('/').pop()) } });
    if (u === A + '/') return J({ result: { counterparty_height: 1029 } });
    if (u.startsWith(B + '/assets/')) return J({ result: ALL.slice(0, 2), next_cursor: null, result_count: 2 });
    if (u === B + '/') return J({ result: { counterparty_height: 1029 } });
    return J({}, 500); };
  const io = S.makeIo([A, B]);
  const j = await io.getJson('/assets/XCPETS/destructions?limit=1000', { need: true });
  ok(j && j.result.length === 2 && log.some(u => u.startsWith(B)), 'makeIo: a 404 on the burn list asks the next node');
  io.beginStep(); const j2 = await io.getJson('/assets/OTHER');
  ok(j2.notFound === true && j2.result.length === 0, 'makeIo: other reads keep "404 = empty", marked notFound');
  io.beginStep(); log.length = 0; await io.getJson('/assets/XCPETS/destructions?limit=1000', { need: true }); await io.getJson('/');
  ok(log[log.length - 1] === B + '/', 'makeIo: after B answered, the rest of the step asks B first');
  io.beginStep(); log.length = 0; await io.getJson('/');
  ok(log[0] === A + '/', 'makeIo: a new step starts from the first base again');
  ok(await io.hashOf(1005) === pow(1005), 'hashOf: mempool.space and the node agree');
  cpHashF = () => 'f'.repeat(64);
  ok(await io.hashOf(1006) === pow(1006), 'hashOf: a node hash without proof of work is outvoted (blockstream agrees with mempool.space)');
  mpHash = () => null; bsHash = () => null; cpHashF = n => pow(n);
  await throws(() => io.hashOf(1007), /^missing hash$/, 'hashOf: one source alone is not enough');
  mpHash = n => pow(n); bsHash = n => pow(n + 1); cpHashF = n => pow(n + 2);
  await throws(() => io.hashOf(1008), /^missing hash$/, 'hashOf: three disagreeing sources -> no hash');
  ok(S.errCode(new Error('burn list shrank')) === 'burn list shrank' && S.errCode(new Error('burn read failed')) === 'burn read failed', 'health shows the new error codes');

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
