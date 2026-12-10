#!/usr/bin/env node
/* Tie probe (Dec 10 2026, temporary): why does tokenize step 2 still fail? Read-only: reads Counterparty and asks the game server's
 * burn check (POST /xp/v1/check, which never signs) about a pet:deed plan built exactly like V2Wallet.send's tieIss. Never signs. */
'use strict';
const { load } = require('./lib/load-rules'); const V = load().V2Rules;
const EV = process.argv[2], NODES = ['https://api.counterparty.io:4000/v2', 'https://api.unspendablelabs.com:4000/v2', 'https://node.xcpets.fun/v2'];
const j = (u, o) => fetch(u, Object.assign({ signal: AbortSignal.timeout(60000) }, o || {})).then(r => r.json());
async function core(p) { for (const b of NODES) { try { const x = await j(b + p); if (x && x.result) return { b, x }; } catch (e) { console.log('node fail', b, e.message); } } return null; }
(async () => {
  const L = await core('/addresses/' + EV + '/issuances?verbose=true&limit=40&sort=block_index:desc');
  const rows = (L && L.x.result || []).filter(x => /^A\d{17,20}$/.test(x.asset || '') && /xcpets/i.test(x.description || ''));
  console.log('recent pet-token issuances by wallet:', rows.length);
  const seen = {};
  for (const r of rows.slice(0, 6)) { if (seen[r.asset]) continue; seen[r.asset] = 1;
    const m = /\/t\/(\d+)\.json/.exec(r.description || ''); const id = m ? +m[1] : null;
    console.log('\n==', r.asset, 'block', r.block_index, 'pet', id, 'status', r.status, 'desc', JSON.stringify(r.description));
    for (const b of NODES) { try { const a = await j(b + '/assets/' + r.asset + '/issuances?verbose=true'); const i = (a.result || []).filter(x => x.status == null || x.status === 'valid').sort((p, q) => p.tx_index - q.tx_index)[0];
      console.log(' node', b.split('/')[2], 'iss', i ? JSON.stringify({ asset: i.asset, block_index: i.block_index, source: i.source, issuer: i.issuer, quantity: i.quantity, divisible: i.divisible, locked: i.locked, description: i.description, status: i.status }) : 'NONE'); } catch (e) { console.log(' node', b, 'fail', e.message); } }
    const a = await core('/assets/' + r.asset + '/issuances?verbose=true'); const i = a && (a.x.result || []).filter(x => x.status == null || x.status === 'valid').sort((p, q) => p.tx_index - q.tx_index)[0];
    if (id == null || !i) continue;
    const plain = V.deedPlan(id, r.asset), full = Object.assign({}, plain, V.deedIssFields(i));
    console.log(' local issue check:', V.deedIssueWhy ? V.deedIssueWhy(i, id, EV, 1e9) : '(n/a)', ' tag', plain.tag, ' keys', Object.keys(full).length);
    for (const [k, pl] of [['plain', plain], ['with issuance', full]]) {
      try { const c = await j('https://node.xcpets.fun/xp/v1/check', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ plans: [pl], me: EV, pending: [] }) });
        console.log(' server check (' + k + '):', JSON.stringify({ ok: c.ok, tip: c.tip, rsig: c.rsig, skip: c.skip, kept: (c.plans || []).length, error: c.error })); } catch (e) { console.log(' server check fail', e.message); } }
  }
})();
