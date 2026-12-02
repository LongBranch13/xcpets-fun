'use strict';
/* Rules-merge rehearsal (Dec 2 2026): loaded into every process of the rehearsed sync service (the service, its world builder and its
 * check service) with NODE_OPTIONS=--require. It sends every outside address the service uses to the rehearsal's fake world instead:
 * GitHub (main's commit and raw files), the Counterparty nodes, mempool.space and the game's own node. Nothing leaves this machine.
 * The service code itself is the real one, unchanged. */
const FAKE = process.env.XP_REHEARSAL_FAKE;
if (FAKE && typeof globalThis.fetch === 'function') {
  const real = globalThis.fetch;
  const map = u => {
    let s = String(u && u.url || u);
    s = s.replace(/^https:\/\/api\.github\.com\//, FAKE + '/gh/')
      .replace(/^https:\/\/raw\.githubusercontent\.com\//, FAKE + '/raw/')
      .replace(/^https:\/\/mempool\.space\/api\//, FAKE + '/mempool/')
      .replace(/^https:\/\/node\.xcpets\.fun\/v2/, FAKE + '/v2')
      .replace(/^https:\/\/api\.(counterparty\.io|unspendablelabs\.com)(:\d+)?\/v2/, FAKE + '/v2');
    if (/^https?:\/\//.test(s) && s.indexOf(FAKE) !== 0) throw new Error('rehearsal: outside address refused');
    return s;
  };
  globalThis.fetch = function (u, o) { let s; try { s = map(u); } catch (e) { return Promise.reject(e); } return real(s, o); };
}
