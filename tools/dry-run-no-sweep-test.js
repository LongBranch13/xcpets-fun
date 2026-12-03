#!/usr/bin/env node
/* dry-run-no-sweep-test (Dec 3 2026, Jake: "I tried hunting a zombie. game froze, unresponsive"). The check before signing runs the burn on a
 * copy-on-write dry world (V2Rules.dryWorld). A hunt or a raise calls lookSweep, whose "which pets changed" memo is keyed by the world object,
 * and every dry world is a new proxy: each check walked EVERY pet of the page through the proxy (1.4 s on a fast machine on the real world,
 * the browser's "page unresponsive" box on Jake's laptop). Look copies are cosmetic and never decide whether a burn is accepted, so lookSweep
 * does nothing on a dry world. This test counts how many pets a sweep reads: the real world is swept, a dry world is not touched. */
'use strict';
const { load } = require('./lib/load-rules');
const V = load().V2Rules; let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const B = 978700, mk = n => Array.from({ length: n }, (_, i) => ({ id: i + 1, owner: 'bcA', questLooks: i % 3 ? [] : ['q1'], earn: { looks: [] } }));
function counted(pets) { let reads = 0; const P = new Proxy(pets, { get(t, k) { if (/^\d+$/.test(String(k))) reads++; return t[k]; } }); return { P, n: () => reads }; }
const a = counted(mk(3000)), w1 = { pets: a.P, byId: {} }; V._lookSweep(w1, B);
ok(a.n() >= 3000 && Object.keys(w1.lookCopies || {}).length === 1000, 'the real world is swept (' + a.n() + ' pet reads, ' + Object.keys(w1.lookCopies || {}).length + ' look copies)');
const b2 = counted(mk(3000)), w2 = { pets: b2.P, byId: {} }, D = V.dryWorld(w2); V._lookSweep(D, B);
ok(b2.n() === 0 && !w2.lookCopies, 'a dry world (the check before signing) is never swept (' + b2.n() + ' pet reads)');
console.log(fails ? fails + ' failed' : 'dry-run-no-sweep: all passed'); process.exit(fails ? 1 : 0);
