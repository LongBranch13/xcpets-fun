/* Temporary: why can't wallet bc1pd8pant... compose a burn? Read-only (GET) checks: its BTC outputs, mempool, Counterparty balances
 * on outputs, and compose with/without the flags the page sends. Nothing is signed or broadcast. */
'use strict';
const A = 'bc1pd8pantl2vmvdf5uvtvvn0r3xnnuxvp0wln8xmlxqmykxfnte3mwqmes2ut', N = 'https://api.counterparty.io:4000/v2';
const get = async (u) => { const t = Date.now(); try { const r = await fetch(u); const s = await r.text(); return r.status + ' ' + (Date.now() - t) + 'ms ' + s.slice(0, 1500); } catch (e) { return 'failed ' + e.message; } };
(async () => {
  console.log('addr', await get('https://mempool.space/api/address/' + A));
  console.log('utxo', await get('https://mempool.space/api/address/' + A + '/utxo'));
  console.log('mempool txs', (await get('https://mempool.space/api/address/' + A + '/txs/mempool')).slice(0, 600));
  console.log('chain txs', (await get('https://mempool.space/api/address/' + A + '/txs')).slice(0, 900));
  console.log('xcp utxo balances', await get(N + '/addresses/' + A + '/balances?type=utxo&limit=20'));
  console.log('xcp XCPETS', await get(N + '/addresses/' + A + '/balances/XCPETS'));
  const base = N + '/addresses/' + A + '/compose/destroy?asset=XCPETS&quantity=862500000&tag=pet%3Awagmi&encoding=opreturn&verbose=true&validate=true&sat_per_vbyte=3';
  console.log('compose page flags', await get(base + '&exclude_utxos_with_balances=true'));
  console.log('compose no exclude', (await get(base)).slice(0, 400));
  console.log('compose unconfirmed', (await get(base + '&exclude_utxos_with_balances=true&allow_unconfirmed_inputs=true')).slice(0, 400));
})();
