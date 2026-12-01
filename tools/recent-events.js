#!/usr/bin/env node
/* sale-cache-feed (2026-10-24): writes api/recent-events.json = the per-block Counterparty event lists for the last N blocks (default 60),
 * each stamped with its block hash, read from a full node (:4000). Only events that can change sale data are kept: any event naming a
 * numeric pet token (A + 17..20 digits) and every order / match / cancel / expiry event. The browser (js/v2-sales.js) uses a block's list
 * only if the stamped hash equals its own fresh chain read; anything else falls to a :4000 node, then the full read.
 * Usage: node tools/recent-events.js [--out api] [--blocks 60] [--node URL]... ; reuses entries of the existing file whose hash still matches.
 * Any failure: the old file is left alone and the exit code is 0 (the feed must never fail because of this optional file). */
'use strict';
/* api-reduction (2026-10-25): every Counterparty read here goes through the same gate as tools/api-feed.js (tools/lib/core-limiter.js: 1 in flight, 2/s per host, shared 429 cooldown). FEED_NO_LIMIT=1 turns it off. */
if (!process.env.FEED_NO_LIMIT && typeof globalThis.fetch === 'function' && !globalThis.fetch.__xcpLimited) { const RAWF = globalThis.fetch.bind(globalThis), LF = require('./lib/core-limiter.js').makeFetch(RAWF, { conc: 1, rps: 2 }); LF.__xcpLimited = true; globalThis.fetch = LF; }
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = opt('--out', 'api'), N = Math.min(200, Number(opt('--blocks', 60)) || 60);
const nodes = args.reduce((a, x, i) => (x === '--node' ? a.concat(args[i + 1]) : a), []);
const NODES = nodes.length ? nodes : ['https://api.counterparty.io:4000/v2', 'https://api.unspendablelabs.com:4000/v2'];
const KEEP_RE = /"A[1-9][0-9]{16,19}"/, KEEP_EV = /ORDER|MATCH|CANCEL|EXPIR|BTC_PAY/;
const keep = (e) => KEEP_EV.test(String(e.event || '')) || KEEP_RE.test(JSON.stringify(e));
/* Nov 24 2026: issuances of pet-number-like tokens with ~750 KB descriptions (inscribed data) made this file 114 MB. GitHub refuses
 * files over 100 MB, so every feed push was rejected and the feed (api/boot.json, meta.json) stopped at 977,257 for 16 hours. A pet
 * token's description is short (xcpets.fun/t/<id>.json or 'xcpets pet #<id>', see V.mintId/deedDescOk), so a long one can never
 * match: it is cut to its first 64 characters (description_trimmed = the original length). The browser reads the same answer. */
const DESC_MAX = 512;
const slimEv = (e) => { const d = e && e.params && e.params.description; if (typeof d !== 'string' || d.length <= DESC_MAX) return e;
  return Object.assign({}, e, { params: Object.assign({}, e.params, { description: d.slice(0, 64) + '\u2026', description_trimmed: d.length }) }); };
/* and a hard size cap: the oldest blocks go first (a block missing from the file is read from a node, as before) */
const MAX_BYTES = Math.max(1, +(process.env.RECENT_MAX_MB || 40)) * 1e6;
function capSize(j) { let s = JSON.stringify(j); const bs = Object.keys(j.blocks).map(Number).sort((a, b) => a - b); let dropped = 0;
  while (s.length > MAX_BYTES && bs.length > 1) { delete j.blocks[bs.shift()]; dropped++; j.from = bs[0]; s = JSON.stringify(j); }
  return { s, dropped }; }
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function getJ(u, tries = 7) {
  for (let n = 0; ; n++) {
    let ra = null;
    try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (r.status === 429 || r.status >= 500) { ra = Number(r.headers.get('retry-after')); throw new Error('HTTP ' + r.status); }
      if (!r.ok) { const e = new Error('HTTP ' + r.status); e.fatal = 1; e.http = r.status; throw e; } return await r.json(); }
    catch (e) { if (e.fatal || n + 1 >= tries) throw e; await wait(ra > 0 ? Math.min(ra, 30) * 1000 : 2000 * (n + 1)); }
  }
}
/* hashes of the newest N blocks in ONE request (/blocks is newest first), read before AND after the event lists: any change = reorg -> fail */
async function hashes(base) { const j = await getJ(base + '/blocks?limit=' + N), m = {}; (j.result || []).forEach((x) => { if (/^[0-9a-f]{64}$/.test(x.block_hash || '')) m[x.block_index] = x.block_hash; }); return m; }
async function onNode(base, prev) {
  const H = await hashes(base), tip = Math.max(...Object.keys(H).map(Number)); if (!(tip > 0)) throw new Error('no tip');
  const blocks = {}, list = []; for (let b = tip - N + 1; b <= tip; b++) { if (!H[b]) throw new Error('no hash for block ' + b); list.push(b); }
  let k = 0, reused = 0;
  async function one(b) {
    const h = H[b], p = prev && prev.blocks && prev.blocks[b];
    if (p && p.hash === h && p.complete === true && Array.isArray(p.events)) { blocks[b] = Object.assign({}, p, { events: p.events.map(slimEv) }); reused++; return; }
    /* Dec 1 2026: the nodes answer 422 (response_too_large, over 8 MB) for a page of huge token descriptions: ask the same cursor
     * again at a tenth of the size (1,000, 100, 10, 1 rows); the page cap counts rows in units of 1,000 */
    let out = [], cur = null, pg = 0, lim = 1000;
    for (;;) { let j; try { j = await getJ(base + '/blocks/' + b + '/events?limit=' + lim + (cur ? '&cursor=' + encodeURIComponent(cur) : '')); }
      catch (e) { if ((e.http === 422 || e.http === 413) && lim > 1) { lim = Math.max(1, Math.floor(lim / 10)); continue; } throw e; }
      if (!Array.isArray(j.result)) throw new Error('bad events ' + b);
      out = out.concat(j.result); cur = j.next_cursor; pg += lim / 1000; if (pg > 50) throw new Error('too many event pages ' + b); if (!cur) break; }
    blocks[b] = { hash: h, complete: true, total: out.length, events: out.filter(keep).map(slimEv) };
    await wait(250); /* gentle: the public nodes answer 429 to bursts */
  }
  async function worker() { while (k < list.length) await one(list[k++]); }
  await Promise.all([worker(), worker()]);
  const H2 = await hashes(base); for (const b of list) if (H2[b] !== H[b]) throw new Error('block ' + b + ' changed while reading (reorg)');
  return { v: 1, generatedAt: new Date().toISOString(), node: base.replace(/^https?:\/\//, ''), from: tip - N + 1, tip, hash: H[tip], blocks, reused };
}
(async () => {
  const file = path.join(OUT, 'recent-events.json'); let prev = null; try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { }
  for (const base of NODES) {
    try { const t0 = Date.now(), j = await onNode(base.replace(/\/+$/, ''), prev), reused = j.reused; delete j.reused;
      const c = capSize(j);
      if (OUT === '-') { process.stdout.write(c.s + '\n'); return; }
      fs.writeFileSync(file, c.s + '\n'); console.log('recent-events: ' + j.from + '..' + j.tip + ' from ' + j.node + ' (' + reused + ' reused' + (c.dropped ? ', ' + c.dropped + ' oldest blocks left out to stay under ' + (MAX_BYTES / 1e6) + ' MB' : '') + ', ' + (c.s.length / 1e6).toFixed(1) + ' MB) in ' + (Date.now() - t0) + ' ms'); return; }
    catch (e) { console.error('recent-events: ' + base + ' failed: ' + e.message); }
  }
  console.log('recent-events: every node failed; file left unchanged');
})();
