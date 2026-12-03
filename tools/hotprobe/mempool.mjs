// Temporary (Dec 3 2026): every XCPETS burn waiting in the Counterparty mempool, with its Bitcoin fee rate and age.
const j = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const tip = await (await fetch('https://mempool.space/api/blocks/tip/height')).text();
console.log('tip', tip, 'fees', JSON.stringify(await j('https://mempool.space/api/v1/fees/precise')));
const seen = new Map();
for (let off = 0; off < 2000; off += 100) {
  const m = await j(`https://api.counterparty.io:4000/v2/mempool/events?event_name=ASSET_DESTRUCTION&limit=100&offset=${off}`);
  for (const e of m.result || []) if (e.params && e.params.asset === 'XCPETS') seen.set(e.tx_hash, { src: e.params.source, q: e.params.quantity / 1e8, tag: Buffer.from(e.params.tag || '', 'hex').toString(), ts: e.timestamp });
  if (!m.result || m.result.length < 100) break;
}
console.log('XCPETS burns in the Counterparty mempool:', seen.size);
const rows = [];
for (const [tx, v] of seen) {
  let t = null, cp = null; try { t = await j('https://mempool.space/api/tx/' + tx); } catch (e) { t = { err: e.message }; }
  try { cp = await j('https://mempool.space/api/v1/cpfp/' + tx); } catch (e) {}
  const vsize = t.weight ? t.weight / 4 : 0;
  rows.push({ tx: tx.slice(0, 12), src: v.src.slice(0, 14), tag: v.tag.slice(0, 30), xcpets: v.q, age_min: Math.round((Date.now() / 1000 - v.ts) / 60), rate: vsize ? +(t.fee / vsize).toFixed(2) : null, eff: cp && cp.effectiveFeePerVsize ? +cp.effectiveFeePerVsize.toFixed(2) : null, confirmed: t.status ? t.status.confirmed : t.err, inputsUnconf: (t.vin || []).length });
}
rows.sort((a, b) => b.age_min - a.age_min);
for (const r of rows) console.log(JSON.stringify(r));
