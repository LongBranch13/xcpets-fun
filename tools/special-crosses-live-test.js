/* SPECIAL CROSSES on the live chain (ACTIVATE_CROSSES_BLOCK, Jake Dec 5 2026). special-crosses-test.js checks the pure helpers and breed();
 * this one sends real pet:breed burns through the replay and the check before signing, forked at the tip with the gate at the next block:
 *   Lazarus   : a God x its owner's own zombie breeds (either order). Every risen zombie stays stage 2, so the age check must let it through
 *               (Dec 7 2026: breedable() said 'needs Adult+' for every zombie, and no Lazarus could ever have been bred).
 *   Nephilim  : a God x the owner's own non-God Mythic breeds.
 *   refusals  : a God x a non-Mythic, a zombie x a plain pet, and (gate off) a God x a zombie are refused, before signing and in the replay.
 * The gate value itself is the rules pin's business. */
'use strict';
const path = require('path'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = require(path.join(ROOT, 'api/boot.json'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const G0 = V.crossesGate();
ok(G0 == null || Number.isInteger(G0), 'gate in the code: ' + (G0 == null ? 'off' : G0));
const nb = tip + 1;
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
let w = V.replay(rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex, _forkSave: true });
V._setCrossesActivation(nb);
const okPet = p => LP.lasts(V, p, LP.until(nb)) && !V.breedable(p, nb) && !V.giveLocks(w, p, nb);
const zs = w.pets.filter(p => V.isZ(p) && !V.breedable(p, nb) && !V.giveLocks(w, p, nb));
const gods = w.pets.filter(p => V.isRes(p) && okPet(p));
ok(zs.length > 0, 'risen zombies pass the breed checks from the gate (' + zs.length + ' of ' + w.pets.filter(p => V.isZ(p)).length + '; stage ' + (zs[0] && zs[0].stage) + ')');
/* one wallet with two Gods, two zombies, a non-God Mythic and a plain (non-Mythic) pet */
const by = {}; const add = (k, p) => { const o = by[p.owner] = by[p.owner] || { g: [], z: [], m: [], n: [] }; o[k].push(p); };
gods.forEach(p => add('g', p)); zs.forEach(p => add('z', p));
for (const p of w.pets) if (by[p.owner] && !V.isRes(p) && !V.isZ(p) && okPet(p)) add(V.isMythic(p) ? 'm' : 'n', p);
const own = Object.keys(by).sort().find(a => { const o = by[a]; return o.g.length >= 3 && o.g.some(p => !p.mythicGod) && o.z.length >= 2 && o.m.length && o.n.length; }); /* a Mythic God breeds with any never-died pet from the God seal (#715), so the 'God x plain pet' refusal needs a God that is not one */
ok(!!own, 'a wallet holds Gods, zombies, a Mythic and a plain pet (' + (own || '').slice(0, 10) + '...)');
if (!own) { console.log(pass + ' passed, ' + fail + ' failed'); process.exit(1); }
const O = by[own], cost = V.costsAt(w, nb).breed;
const pick = (g, x) => { for (const a of g) if (!V.kinWhy(a, x)) return a; return null; };
const g1 = pick(O.g, O.z[0]), g2 = pick(O.g.filter(p => p !== g1), O.z[1]), g3 = pick(O.g.filter(p => p !== g1 && p !== g2), O.m[0]);
const zz = O.z[0], z2 = O.z[1], my = O.m[0], pl = O.n[0];
ok(g1 && g2 && g3, 'three Gods to breed (#' + (g1 && g1.id) + ', #' + (g2 && g2.id) + ', #' + (g3 && g3.id) + ')');
const plan = tag => ({ tag, amount: cost });
const pre = (W, tag) => V.sendBlock(W, plan(tag), tip, { me: own });
const T = { laz: 'pet:breed:' + g1.id + ':' + zz.id, laz2: 'pet:breed:' + z2.id + ':' + g2.id, neph: 'pet:breed:' + g3.id + ':' + my.id,
  plainGod: 'pet:breed:' + (O.g.find(p => !p.mythicGod) || O.g[0]).id + ':' + pl.id, plainZ: 'pet:breed:' + zz.id + ':' + pl.id };
ok(!pre(w, T.laz), 'before signing: God #' + g1.id + ' x zombie #' + zz.id + ' may be sent (' + pre(w, T.laz) + ')');
ok(!pre(w, T.laz2), 'before signing: zombie first, #' + z2.id + ' x God #' + g2.id + ' may be sent (' + pre(w, T.laz2) + ')');
ok(!pre(w, T.neph), 'before signing: God #' + g3.id + ' x Mythic #' + my.id + ' may be sent (' + pre(w, T.neph) + ')');
const r1 = pre(w, T.plainGod), r2 = pre(w, T.plainZ);
ok(r1 && /God/.test(r1), 'before signing: a God x a plain pet is refused (' + r1 + ')');
ok(r2 && /zombie/.test(r2), 'before signing: a zombie x a plain pet is refused (' + r2 + ')');
w = null;
const hex = s => Buffer.from(s).toString('hex'); let tx = rows[rows.length - 1].tx_index + 1;
const row = tag => ({ tx_index: tx++, tx_hash: ('cx' + tx).padStart(64, '0'), block_index: nb, source: own, asset: 'XCPETS', quantity: Math.round(cost * 1e8), tag: hex(tag), status: 'valid' });
const H = Object.assign({}, hashes); H[nb] = H[nb] || '0'.repeat(56) + nb.toString(16).padStart(8, '0');
const R = Object.fromEntries(Object.keys(T).map(k => [k, row(T[k])]));
function run(gate, keys) { V._setCrossesActivation(gate); const W = V.replay(rows.concat((keys || ['laz', 'laz2', 'neph']).map(k => R[k])), H, [], { tip: nb, live: E && E.RealCore, dex: boot.dex, _forkUse: tip }); return W; }
const L = (W, k) => W.log.find(x => x.tx === R[k].tx_hash) || {};
const kid = (W, k) => { const m = /-> Egg #(\d+)/.exec(L(W, k).msg || ''); return m ? W.byId[+m[1]] : null; };
{ const W = run(nb);
  ok(L(W, 'laz').kind === 'breed', 'replay: God x zombie breeds (' + L(W, 'laz').kind + ': ' + L(W, 'laz').msg + ')');
  const k1 = kid(W, 'laz'); ok(k1 && k1.xcross === 'lazarus' && (W.lazarus || []).indexOf(k1.id) >= 0, 'its egg #' + (k1 && k1.id) + ' is a Lazarus on the rise list');
  ok(L(W, 'laz2').kind === 'breed', 'replay: zombie first breeds too (' + L(W, 'laz2').kind + ': ' + L(W, 'laz2').msg + ')');
  const k2 = kid(W, 'laz2'); ok(k2 && k2.xcross === 'lazarus', 'its egg #' + (k2 && k2.id) + ' is a Lazarus');
  ok(L(W, 'neph').kind === 'breed', 'replay: God x Mythic breeds (' + L(W, 'neph').kind + ': ' + L(W, 'neph').msg + ')');
  const k3 = kid(W, 'neph'); ok(k3 && k3.xcross === 'nephilim', 'its egg #' + (k3 && k3.id) + ' is a Nephilim');
}
{ const W = run(nb, ['plainGod']), W2 = run(nb, ['plainZ']);
  ok(L(W, 'plainGod').kind === 'rejected' && /God/.test(L(W, 'plainGod').msg), 'replay: a God x a plain pet is rejected (' + L(W, 'plainGod').msg + ')');
  ok(L(W2, 'plainZ').kind === 'rejected' && /zombie/.test(L(W2, 'plainZ').msg), 'replay: a zombie x a plain pet is rejected (' + L(W2, 'plainZ').msg + ')'); }
{ const W = run(null);
  ok(L(W, 'laz').kind === 'rejected' && L(W, 'laz2').kind === 'rejected' && L(W, 'neph').kind === 'rejected', 'gate off: God x zombie and God x Mythic are rejected (' + L(W, 'laz').msg + ' / ' + L(W, 'neph').msg + ')'); }
V._setCrossesActivation(G0);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
