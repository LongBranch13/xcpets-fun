#!/usr/bin/env node
/* GOD SEAL on the live chain (ACTIVATE_GOD_SEAL_BLOCK, Jake Dec 20 2026). god-seal-test.js checks the pure helpers; this one forks the real
 * chain at the tip with the gate at the next block and checks:
 *   the sweep marks exactly the pets bred from an ordinary God (one that was a God when the egg was bred) and their descendants, no stats change;
 *   before signing and in the replay: a God-born pet x a plain pet is refused, a Mythic God x a plain pet breeds (a normal egg),
 *   an ordinary God x a Mythic still breeds a Nephilim and that egg is God-born.
 * The gate value itself is the rules pin's business. Dev tooling only; never signs. */
'use strict';
const path = require('path'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = require(path.join(ROOT, 'api/boot.json'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const G0 = V.godSealGate();
ok(G0 == null || Number.isInteger(G0), 'gate in the code: ' + (G0 == null ? 'off' : G0));
if (G0 != null && G0 <= tip) { console.log('gate already mined (' + G0 + ' <= tip ' + tip + '): the forked checks below need it above the tip; skipped'); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
const nb = tip + 1;
V._setGodSealActivation(nb);
let w = V.replay(rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex, _forkSave: true });
/* expected God line, worked out here without the rules' sweep */
const by = w.byId, memo = {};
const line = p => { if (!p) return false; if (memo[p.id] != null) return memo[p.id]; memo[p.id] = false;
  const r = !V.isRes(p) && !!p.parents && p.parents.length === 2 && p.parents.some(id => { const q = by[id]; return !!q && ((q.resurrected && !q.mythicGod && q.resurrected.block <= p.hatchBlock) || line(q)); });
  return (memo[p.id] = r); };
const want = w.pets.filter(line).map(p => p.id).sort((a, b) => a - b);
ok(!w.pets.some(p => p.godBlood) && !w.godSeal, 'at the tip (gate above it) nothing is marked yet');
const nb1 = nb + 1;
const okPet = p => LP.lasts(V, p, LP.until(nb1)) && !V.breedable(p, nb1) && !V.giveLocks(w, p, nb1);
/* a wallet with a God-born-to-be pet + a plain pet, a Mythic God + a plain pet, an ordinary God + a non-God Mythic */
const wantSet = new Set(want), O = {};
const add = (k, p) => { const o = O[p.owner] = O[p.owner] || { s: [], mg: [], g: [], m: [], n: [] }; o[k].push(p); };
for (const p of w.pets) { if (!okPet(p) || V.isZ(p)) continue;
  if (wantSet.has(p.id)) add('s', p); else if (p.mythicGod && V.isRes(p)) add('mg', p); else if (V.isRes(p)) add('g', p); else if (V.isMythic(p)) add('m', p); else add('n', p); }
const pick = (A, list) => list.find(x => !V.kinWhy(A, x));
const own = k => Object.keys(O).sort().find(a => O[a][k[0]].length && O[a][k[1]].length && pick(O[a][k[0]][0], O[a][k[1]]));
const oS = own(['s', 'n']), oM = own(['mg', 'n']), oG = own(['g', 'm']);
ok(want.length > 0, want.length + ' pets carry an ordinary God line today');
ok(!!oS && !!oM && !!oG, 'wallets to test with: God-born + plain ' + (oS || '-').slice(0, 10) + ', Mythic God + plain ' + (oM || '-').slice(0, 10) + ', God + Mythic ' + (oG || '-').slice(0, 10));
if (!oS || !oM || !oG) { console.log(pass + ' passed, ' + fail + ' failed'); process.exit(1); }
const sA = O[oS].s[0], sB = pick(sA, O[oS].n), mA = O[oM].mg[0], mB = pick(mA, O[oM].n), gA = O[oG].g[0], gB = pick(gA, O[oG].m);
const cost = V.costsAt(w, nb1).breed;
const T = { sealPlain: { o: oS, tag: 'pet:breed:' + sA.id + ':' + sB.id }, mgPlain: { o: oM, tag: 'pet:breed:' + mA.id + ':' + mB.id }, neph: { o: oG, tag: 'pet:breed:' + gA.id + ':' + gB.id } };
const hex = s => Buffer.from(s).toString('hex'); let tx = rows[rows.length - 1].tx_index + 1;
const H = Object.assign({}, hashes); [nb, nb1].forEach(b => { H[b] = H[b] || '0'.repeat(56) + b.toString(16).padStart(8, '0'); });
/* one tiny burn at the gate block so the sweep runs there (a 'hi'), then the breeds one block later */
const mkRow = (o, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('gs' + tx).padStart(64, '0'), block_index: b, source: o, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
const hi = mkRow(oS, 'pet:hi', nb, 0.00000001), R = Object.fromEntries(Object.keys(T).map(k => [k, mkRow(T[k].o, T[k].tag, nb1, cost)]));
{ const W = V.replay(rows.concat([hi]), H, [], { tip: nb, live: E && E.RealCore, dex: boot.dex, _forkUse: tip });
  const got = W.pets.filter(p => p.godBlood).map(p => p.id).sort((a, b) => a - b);
  ok(W.godSeal === V.godSealGate() && JSON.stringify(got) === JSON.stringify(want), 'the gate sweep marks exactly the God line (' + got.length + ' pets, want ' + want.length + ')');
  ok(got.every(id => JSON.stringify(W.byId[id].stats) === JSON.stringify(w.byId[id].stats)), 'no marked pet\'s stats change');
  ok(!got.some(id => W.byId[id].mythicGod || V.isRes(W.byId[id])), 'no God is marked');
  const pre = k => V.sendBlock(W, { tag: T[k].tag, amount: cost }, nb, { me: T[k].o });
  const r1 = pre('sealPlain');
  ok(r1 && r1.indexOf(V.GOD_SEAL_WHY) >= 0, 'before signing: God-born #' + sA.id + ' x plain #' + sB.id + ' is refused (' + r1 + ')');
  ok(!pre('mgPlain'), 'before signing: Mythic God #' + mA.id + ' x plain #' + mB.id + ' may be sent (' + pre('mgPlain') + ')');
  ok(!pre('neph'), 'before signing: God #' + gA.id + ' x Mythic #' + gB.id + ' may be sent (' + pre('neph') + ')'); }
w = null;
{ const W = V.replay(rows.concat([hi], Object.values(R)), H, [], { tip: nb1, live: E && E.RealCore, dex: boot.dex, _forkUse: tip });
  const L = k => W.log.find(x => x.tx === R[k].tx_hash) || {}, kid = k => { const m = /-> Egg #(\d+)/.exec(L(k).msg || ''); return m ? W.byId[+m[1]] : null; };
  ok(L('sealPlain').kind === 'rejected' && (L('sealPlain').msg || '').indexOf(V.GOD_SEAL_WHY) >= 0, 'replay: God-born x plain is rejected (' + L('sealPlain').msg + ')');
  const k2 = kid('mgPlain'); ok(L('mgPlain').kind === 'breed' && k2 && !k2.godBlood, 'replay: Mythic God x plain breeds a normal egg #' + (k2 && k2.id) + ' (' + L('mgPlain').msg + ')');
  const k3 = kid('neph'); ok(L('neph').kind === 'breed' && k3 && k3.xcross === 'nephilim' && k3.godBlood === 1 && V.godBornOf(W, k3), 'replay: God x Mythic breeds a Nephilim #' + (k3 && k3.id) + ' that is God-born'); }
V._setGodSealActivation(G0);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
