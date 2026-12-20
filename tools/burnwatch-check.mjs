#!/usr/bin/env node
/* burnwatch (hatchbot/burnwatch.js): alert Jake's phone when players' burns are stuck in the mempool or burns stop confirming, from the
 * chain itself, whatever the cause. Dec 3 2026 morning (10 burns from 6 wallets stuck at ~0.2 sat/vB while Bitcoin needed 2-6) is replayed
 * here and must alert; a normal day must not. Fake fetch, fake KV, fake Telegram: nothing leaves this process. */
import { readBurns, judgeBurns, burnWatch, _resetMemory, STUCK_MIN, EVERY_MS } from '../hatchbot/burnwatch.js';
let pass = 0, fail = 0; const chk = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' — ' + JSON.stringify(x) : '')); } };
const NOW = Date.parse('2026-12-03T16:55:00Z'), TIP = 978647, MIN = 60000;
const BUSY = { fastestFee: 6, halfHourFee: 4, hourFee: 3, economyFee: 0.2, minimumFee: 0.1 };
const hex = s => Buffer.from(s).toString('hex');
function chain(o) { o = o || {};
  const mp = (o.waiting || []).map((w, i) => ({ timestamp: Math.floor((NOW - w.age * MIN) / 1000), tx_hash: w.tx || ('t' + i).padEnd(64, '0'), params: { asset: w.asset || 'XCPETS', source: w.src || 'bc1qwallet' + (i % (o.wallets || 6)), tag: hex('pet:feed:' + i), status: 'valid', tx_hash: w.tx || ('t' + i).padEnd(64, '0') } }));
  const rows = o.rows || []; const txs = {}; (o.waiting || []).forEach((w, i) => { txs[w.tx || ('t' + i).padEnd(64, '0')] = w; });
  const reads = [];
  const get = async (u) => { reads.push(u);
    if (o.cpDown && /node\.xcpets|counterparty/.test(u)) throw new Error('down');
    if (/mempool\/events/.test(u)) return { result: o.emptyNode && /node\.xcpets/.test(u) ? [] : mp };
    if (/destructions/.test(u)) return { result: rows.map(b => ({ block_index: b })) };
    if (/fees\/precise/.test(u)) return o.fees || BUSY;
    if (/tip\/height/.test(u)) return String(o.tip || TIP);
    const m = /\/tx\/([0-9a-z]+)/.exec(u); if (m) { const w = txs[m[1]]; if (!w || w.gone) return { __404: true }; return { fee: Math.round((w.rate || 0.2) * 154), weight: 616, status: { confirmed: !!w.confirmed } }; }
    throw new Error('unexpected ' + u); };
  return { get, reads };
}
const busyRows = (tip, gapTo) => { const r = []; for (let b = tip - 144; b <= (gapTo || tip); b++) if (b % 5 !== 0) r.push(b, b); return r; }; /* burns in 80% of blocks */
(async () => {
  /* the morning of Dec 3 2026 */
  let c = chain({ waiting: Array.from({ length: 10 }, (_, i) => ({ age: 90 + i * 25, rate: 0.2 + (i % 3) * 0.03 })), rows: busyRows(TIP, TIP - 3) });
  let d = await readBurns(c.get, NOW), bad = judgeBurns(d, NOW);
  chk('Dec 3 morning: 10 stuck burns -> "stuck"', bad && bad.code === 'stuck', bad);
  chk('the alert says the fee is too low and names both rates', bad && /fee is too low/.test(bad.text) && /0\.2 sat\/vB/.test(bad.text) && /3 sat\/vB/.test(bad.text), bad && bad.text);
  chk('the alert never names a wallet address or a tx', bad && !/bc1|t0000/.test(bad.text));
  chk('only a few txs are looked up (Cloudflare subrequest budget)', c.reads.filter(u => /\/tx\//.test(u)).length <= 5, c.reads.length);
  /* Dec 3 2026 evening: one node answered an empty mempool and the watch said "Nothing is waiting" over 15 burns stuck at 0.2 sat/vB */
  c = chain({ emptyNode: true, waiting: Array.from({ length: 13 }, (_, i) => ({ age: 80 + i * 45, rate: 0.21 })), rows: busyRows(TIP, TIP - 37) });
  bad = judgeBurns(await readBurns(c.get, NOW), NOW);
  chk('one node with an empty mempool does not hide stuck burns on the other', bad && bad.code === 'stuck', bad);
  c = chain({ cpDown: true, rows: busyRows(TIP, TIP - 37) });
  d = await readBurns(c.get, NOW);
  chk('no mempool answer is "could not be read", never "nothing is waiting"', d.waiting === null);
  c = chain({ waiting: [{ age: 95, rate: 4 }, { age: 100, rate: 3.5 }], rows: busyRows(TIP) });
  bad = judgeBurns(await readBurns(c.get, NOW), NOW);
  chk('stuck with a good fee says Bitcoin itself is slow', bad && bad.code === 'stuck' && /Bitcoin itself is slow/.test(bad.text), bad);
  c = chain({ waiting: [{ age: 20, rate: 0.2 }, { age: 30, rate: 0.2 }, { age: 85, rate: 3 }], rows: busyRows(TIP) });
  chk('a normal day (fresh burns, one 85 min old) -> no alert', judgeBurns(await readBurns(c.get, NOW), NOW) === null);
  c = chain({ waiting: [{ age: 200, rate: 0.15 }], rows: busyRows(TIP) });
  chk('one burn stuck 3+ hours -> alert', (judgeBurns(await readBurns(c.get, NOW), NOW) || {}).code === 'stuck');
  { const q = chain({ waiting: [], rows: busyRows(TIP, TIP - 12) }); const qd = await readBurns(q.get, NOW); qd.waiting = null; const qb = judgeBurns(qd, NOW);
    chk('quiet with the mempool unread never says "nothing is waiting"', qb && qb.code === 'quiet' && !/Nothing is waiting/.test(qb.text) && /could not be read/.test(qb.text), qb); }
  { let calls = 0; const pg = async (u) => { if (/mempool\/events/.test(u) && !/node\.xcpets/.test(u)) throw new Error('down'); /* count one node's pages */ if (/mempool\/events/.test(u)) { calls++; const n = calls; return { result: [{ timestamp: Math.floor((NOW - 200 * MIN) / 1000), tx_hash: 'p' + n, params: { asset: n === 3 ? 'XCPETS' : 'SPAM', source: 'x', tag: '', status: 'valid', tx_hash: ('p' + n).padEnd(64, '0') } }], next_cursor: n < 9 ? 'c' + n : null }; } return chain({ rows: busyRows(TIP) }).get(u); };
    const pd = await readBurns(pg, NOW); chk('a player burn on mempool page 3 behind spam is still seen (up to 5 pages)', pd.waiting && pd.waiting.length === 1 && calls === 5, { calls, w: pd.waiting }); }
  c = chain({ waiting: [{ age: 95, confirmed: true }, { age: 100, confirmed: true }], rows: busyRows(TIP) });
  chk('the node lagging (mempool.space says confirmed) is not "stuck"', judgeBurns(await readBurns(c.get, NOW), NOW) === null);
  c = chain({ waiting: [{ age: 95, gone: true }, { age: 100, gone: true }], rows: busyRows(TIP) });
  bad = judgeBurns(await readBurns(c.get, NOW), NOW);
  chk('burns dropped by mempool.space still count, and the alert says so', bad && bad.code === 'stuck' && /dropped out/.test(bad.text), bad);
  c = chain({ waiting: [{ age: 300, asset: 'OTHER' }, { age: 300, asset: 'OTHER' }], rows: busyRows(TIP) });
  chk('other tokens\' burns are ignored', judgeBurns(await readBurns(c.get, NOW), NOW) === null);
  /* burns stopped */
  c = chain({ rows: busyRows(TIP, TIP - 8) });
  bad = judgeBurns(await readBurns(c.get, NOW), NOW);
  chk('a busy game with no burn for 8 blocks -> "quiet"', bad && bad.code === 'quiet' && /8 blocks/.test(bad.text), bad);
  c = chain({ rows: busyRows(TIP, TIP - 3) });
  chk('3 empty blocks on a busy day is normal', judgeBurns(await readBurns(c.get, NOW), NOW) === null);
  const sparse = []; for (let b = TIP - 144; b <= TIP - 10; b += 6) sparse.push(b);
  c = chain({ rows: sparse });
  chk('a quiet night (burns in 1 of 6 blocks) with 10 empty blocks is normal', judgeBurns(await readBurns(c.get, NOW), NOW) === null);
  c = chain({ cpDown: true });
  chk('Counterparty unreadable -> no false alarm (the server watch covers nodes)', judgeBurns(await readBurns(c.get, NOW), NOW) === null);

  /* alerting: 2 checks in a row, one alert, KV written only on change, an all clear */
  _resetMemory();
  const kv = {}, writes = [], sent = []; const store = { get: async k => kv[k] || null, put: async (k, v) => { writes.push(k); kv[k] = v; } };
  const env = { TELEGRAM_ALERT_CHAT_ID: '42' }, tg = async (e, m, b) => { sent.push(b.text); return { ok: true }; };
  let stuck = chain({ waiting: Array.from({ length: 4 }, (_, i) => ({ age: 95 + i * 10, rate: 0.2 })), rows: busyRows(TIP) });
  let t = NOW, r = await burnWatch(env, tg, t, { store, get: stuck.get, force: true });
  chk('first sighting: no alert yet', r.bad === 'stuck' && !r.alert && sent.length === 0, r);
  r = await burnWatch(env, tg, t + 2 * MIN, { store, get: stuck.get });
  chk('the cron every 2 minutes reads nothing until 10 minutes have passed', r.skip === true);
  t += EVERY_MS; r = await burnWatch(env, tg, t, { store, get: stuck.get });
  chk('second sighting: one alert to the alert chat', r.alert && sent.length === 1 && /XCPETS burns/.test(sent[0]), sent);
  const w0 = writes.length; t += EVERY_MS; r = await burnWatch(env, tg, t, { store, get: stuck.get });
  chk('still stuck: no repeat alert, no false all clear', !r.alert && !r.clear && sent.length === 1, { r, sent });
  chk('the alert says it is told once', /Told once/.test(sent[0]), sent[0]);
  { const w2 = writes.length; for (let i = 0; i < 5; i++) { t += EVERY_MS; await burnWatch(env, tg, t, { store, get: stuck.get }); }
    chk('told burns still waiting: no KV write after going quiet', writes.length === w2, writes.length - w2); }
  /* Dec 3 2026 replay audit (B4): a failed read is never an all clear */
  const dark = { get: async () => { throw new Error('down'); } };
  t += EVERY_MS; r = await burnWatch(env, tg, t, { store, get: dark.get });
  chk('every read fails while stuck: no all clear', !r.clear && !sent.some(x => /normally again/.test(x)), { r, sent });
  const mpDown = { get: async (u) => { if (/mempool\/events/.test(u)) throw new Error('down'); return stuck.get(u); } };
  t += EVERY_MS; r = await burnWatch(env, tg, t, { store, get: mpDown.get });
  chk('mempool unread while stuck: no all clear', !r.clear && !sent.some(x => /normally again/.test(x)), { r, sent });
  for (let i = 0; i < 4; i++) { t += EVERY_MS; r = await burnWatch(env, tg, t, { store, get: dark.get }); }
  chk('blind for 30+ min: the watch says it is blind', sent.some(x => /could not read the chain/.test(x)), sent);
  const fine = chain({ waiting: [], rows: busyRows(TIP) }); t += EVERY_MS; r = await burnWatch(env, tg, t, { store, get: fine.get });
  chk('burns confirm again: an all clear', r.clear && /normally again/.test(sent[sent.length - 1]), sent);
  const w1 = writes.length; for (let i = 0; i < 20; i++) { t += EVERY_MS; await burnWatch(env, tg, t, { store, get: fine.get }); }
  chk('a quiet healthy day writes KV 0 times', writes.length === w1, writes.length - w1);

  /* Dec 16 2026 (Jake: "Can we forget about this 1 low fee transaction"): one burn at 0.11 sat/vB waited 290 h and the watch repeated it
   * every 3 hours for 61 hours. Told once, then never again; it must not hide a new problem. */
  { _resetMemory(); const kv2 = {}, sent2 = [], st2 = { get: async k => kv2[k] || null, put: async (k, v) => { kv2[k] = v; } };
    const tg2 = async (e, m, b) => { sent2.push(b.text); return { ok: true }; };
    const OLD = 'f'.repeat(64);
    const one = (extra, rows) => chain({ waiting: [{ tx: OLD, age: 266 * 60, rate: 0.11 }].concat(extra || []), rows: rows || busyRows(TIP) });
    let t2 = NOW; for (let i = 0; i < 2; i++, t2 += EVERY_MS) await burnWatch(env, tg2, t2, { store: st2, get: one().get, force: true });
    chk('one burn stuck 266 h: one alert', sent2.length === 1 && /1 player burn/.test(sent2[0]), sent2);
    for (let i = 0; i < 6 * 61; i++, t2 += EVERY_MS) await burnWatch(env, tg2, t2, { store: st2, get: one().get, force: true });
    chk('61 more hours of the same burn: no reminder, no all clear', sent2.length === 1, sent2.slice(1));
    let r2 = await burnWatch(env, tg2, t2, { store: st2, get: one([], busyRows(TIP, TIP - 9)).get, force: true }); t2 += EVERY_MS;
    r2 = await burnWatch(env, tg2, t2, { store: st2, get: one([], busyRows(TIP, TIP - 9)).get, force: true }); t2 += EVERY_MS;
    chk('a told burn never hides burns stopping ("quiet" still alerts)', r2.alert && /No XCPETS burn has confirmed/.test(sent2[sent2.length - 1]), { r2, sent2 });
    await burnWatch(env, tg2, t2, { store: st2, get: one().get, force: true }); t2 += EVERY_MS;
    const fresh = [{ tx: 'a'.repeat(64), age: 95, rate: 0.2 }, { tx: 'b'.repeat(64), age: 100, rate: 0.2 }], n0 = sent2.length;
    for (let i = 0; i < 2; i++, t2 += EVERY_MS) await burnWatch(env, tg2, t2, { store: st2, get: one(fresh).get, force: true });
    chk('two NEW stuck burns alert, counted without the told one', sent2.length === n0 + 1 && /2 player burns/.test(sent2[sent2.length - 1]), sent2.slice(n0));
    await burnWatch(env, tg2, t2, { store: st2, get: chain({ waiting: [], rows: busyRows(TIP) }).get, force: true }); t2 += EVERY_MS;
    chk('told burns leave the list once they leave the mempool', Object.keys(JSON.parse(kv2['bw:state']).known || {}).length === 0, kv2['bw:state']); }
  /* the alert already out when this shipped (state written by the old code, no 'known' list) goes quiet at once */
  { _resetMemory(); const OLD = 'e'.repeat(64), sent3 = [];
    const kv3 = { 'bw:state': JSON.stringify({ at: 0, bad: 'stuck', seen: 2, since: NOW - 61 * 3600000, alertedAt: NOW - 3600000, alerted: true }) };
    const st3 = { get: async k => kv3[k] || null, put: async (k, v) => { kv3[k] = v; } }, tg3 = async (e, m, b) => { sent3.push(b.text); return { ok: true }; };
    let t3 = NOW; for (let i = 0; i < 40; i++, t3 += EVERY_MS) await burnWatch(env, tg3, t3, { store: st3, get: chain({ waiting: [{ tx: OLD, age: 290 * 60, rate: 0.11 }], rows: busyRows(TIP) }).get, force: true });
    chk('the stuck alert already out when this shipped stops repeating, with no false all clear', sent3.length === 0, sent3); }

  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
