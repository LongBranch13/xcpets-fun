/* Temporary: can a burn be composed right now? Read-only GET compose/destroy on both public Core nodes for a few real wallets
 * (no signing, no broadcast), plus mempool.space fee rates. Prints status, time and the node's error text. */
'use strict';
const W = ['bc1pd8pantl2vmvdf5uvtvvn0r3xnnuxvp0wln8xmlxqmykxfnte3mwqmes2ut', 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd', 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', '15e15ua6A3FJqjMevtrWcFSzKn9k6bMQeA', 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4'];
const N = ['https://api.counterparty.io:4000/v2', 'https://api.unspendablelabs.com:4000/v2'];
(async () => {
  try { const r = await fetch('https://mempool.space/api/v1/fees/recommended'); console.log('fees', await r.text()); } catch (e) { console.log('fees failed', e.message); }
  for (const n of N) { try { const t = Date.now(), r = await fetch(n + '/'); const j = await r.json().catch(() => ({})); console.log('node', n, r.status, Date.now() - t + 'ms', JSON.stringify(j.result || j).slice(0, 300)); } catch (e) { console.log('node', n, 'failed', e.message); } }
  for (const n of N) for (const a of W) {
    const q = ['asset=XCPETS', 'quantity=862500000', 'tag=' + encodeURIComponent('pet:wagmi'), 'encoding=opreturn', 'verbose=true', 'validate=true', 'exclude_utxos_with_balances=true', 'sat_per_vbyte=3'];
    const u = n + '/addresses/' + a + '/compose/destroy?' + q.join('&'), t = Date.now();
    try { const r = await fetch(u), s = await r.text(); let j = {}; try { j = JSON.parse(s); } catch (e) {}
      console.log('compose', n.split('/')[2], a.slice(0, 10), r.status, (Date.now() - t) + 'ms', j.result ? 'OK fee=' + j.result.btc_fee + ' size=' + JSON.stringify(j.result.signed_tx_estimated_size || '') : s.slice(0, 300)); }
    catch (e) { console.log('compose', n.split('/')[2], a.slice(0, 10), 'failed', (Date.now() - t) + 'ms', e.message, e.cause && e.cause.code); }
  }
})();
