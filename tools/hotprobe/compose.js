/* Temporary: are players' burns stuck unconfirmed because of their fee rate? Read-only. For the wallets that burned lately, list
 * mempool txs with fee rate (sat/vB), first-seen time and the mempool's current fee levels. */
'use strict';
const W = (process.env.WALLETS || '').split(',').filter(Boolean);
const j = async (u) => { try { const r = await fetch(u); return await r.json(); } catch (e) { return { err: e.message }; } };
(async () => {
  console.log('fees', JSON.stringify(await j('https://mempool.space/api/v1/fees/recommended')), 'precise', JSON.stringify(await j('https://mempool.space/api/v1/fees/precise')));
  const mb = await j('https://mempool.space/api/v1/fees/mempool-blocks'); console.log('mempool blocks', JSON.stringify((mb || []).slice(0, 8).map(b => [b.nTx, b.medianFee && +b.medianFee.toFixed(2), b.feeRange && [+b.feeRange[0].toFixed(2), +b.feeRange[b.feeRange.length - 1].toFixed(2)]])));
  const tb = await j('https://mempool.space/api/v1/blocks'); console.log('recent blocks', JSON.stringify((tb || []).slice(0, 10).map(b => [b.height, new Date(b.timestamp * 1000).toISOString().slice(11, 16), b.extras && b.extras.feeRange && +b.extras.feeRange[0].toFixed(2), b.extras && b.extras.medianFee && +b.extras.medianFee.toFixed(2)])));
  for (const a of W) {
    const tx = await j('https://mempool.space/api/address/' + a + '/txs/mempool');
    if (!Array.isArray(tx)) { console.log(a.slice(0, 12), 'err', JSON.stringify(tx).slice(0, 200)); continue; }
    console.log(a.slice(0, 12), 'mempool', tx.length);
    for (const t of tx.slice(0, 12)) { const vs = t.weight / 4, op = (t.vout.find(o => o.scriptpubkey_type === 'op_return') || {});
      const s = await j('https://mempool.space/api/tx/' + t.txid + '/status'); const rbf = await j('https://mempool.space/api/v1/tx/' + t.txid + '/rbf');
      let seen = null; try { const tt = await j('https://mempool.space/api/v1/transaction-times?txId[]=' + t.txid); seen = tt && tt[0] ? new Date(tt[0] * 1000).toISOString() : null; } catch (e) {}
      console.log('  ', t.txid.slice(0, 12), 'fee', t.fee, 'vsize', vs, 'rate', (t.fee / vs).toFixed(2), 'seen', seen, 'ins', t.vin.length, 'parentUnconf', t.vin.map(v => v.txid.slice(0, 8)).join(','), 'seq', t.vin[0].sequence); }
  }
})();
