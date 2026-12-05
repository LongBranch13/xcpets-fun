#!/usr/bin/env node
/* ONE BURN, EVERY PET (ACTIVATE_LOOK_ALL_BLOCK, owner Dec 3 2026 after a player with 9 tied pets: "holofoil on his tokenized pets"):
 * pet:look:ALL:CODE:off takes that quest / earned look off every pet of the signer's in one burn (each copy to the Flex closet, still the wallet's).
 *  1. small worlds: lookAllOff / lookAllWhy / parseTag / sendBlock on plain objects.
 *  2. live chain (one replay, then forks): the wallet with the most foils on sends one burn; every one of its foils goes to the closet, no other
 *     wallet's copy moves, a second burn is rejected and refused before signing, and below the gate the tag is still community food.
 *   node tools/look-all-off-test.js [--boot FILE] [--quick] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const quick = A.includes('--quick');
const ctx = quick ? require('./lib/load-rules').load() : require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const G = V.lookAllGate();
ok(Number.isInteger(G) && G > V.foilClosetGate(), 'gate is a block after the foil closet gate (' + G + ')');
ok(V.parseTag('pet:look:ALL:EF:off').action === 'lookall' && V.parseTag('pet:look:ALL:EF:on').action === 'invalid' && V.parseTag('pet:look:ALL:SC:off').action === 'invalid' && V.parseTag('pet:look:ALL:ZZ:off').action === 'invalid',
  'tag: pet:look:ALL:CODE:off only, quest / earned codes only (flame looks keep the per-pet tag)');
ok(V.lookAllPlan('EF').tag === 'pet:look:ALL:EF:off' && V.lookAllPlan('EF').amount === 0.00000001, 'plan: one burn of 1 dander');
/* 1. small worlds */
{ const H = '1LookAllTestHolderxxxxxxxxxxxxxxx', O = '1LookAllTestOtherxxxxxxxxxxxxxxxx', early = V.foilClosetGate() - 50;
  const pet = (id, owner, looks, x) => Object.assign({ id, owner, species: 'pepe', stats: {}, earn: { looks: looks.map(l => l), log: looks.map(l => ({ look: l, block: early, why: 'test' })) } }, x || {});
  const pets = [pet(1, H, ['holo-foil']), pet(2, H, ['holo-foil', 'laurels']), pet(3, H, ['holo-foil'], { dead: true }), pet(4, O, ['holo-foil']), pet(5, H, [])];
  const w = { pets, byId: {}, tip: G, log: [] }; pets.forEach(p => { w.byId[p.id] = p; }); V._lookSweep(w, G);
  const at = k => w.lookCopies[k].at;
  ok(V.lookAllWhy(w, H, 'EF', G) === null && /not open yet/.test(V.lookAllWhy(w, H, 'EF', G - 1)), 'lookAllWhy: fine at the gate, not open before it');
  ok(/not on any of your pets/.test(V.lookAllWhy(w, H, 'EH', G)), 'lookAllWhy: a look the wallet wears nowhere is refused');
  const r = V._lookAllOff(w, H, 'EF');
  ok(r.n === 2 && r.ids.join() === '1,2', 'takes the foil off both living pets wearing it (#' + r.ids.join(', #') + ')');
  ok(at('earn:holo-foil:1') === 0 && at('earn:holo-foil:2') === 0 && w.lookCopies['earn:holo-foil:1'].holder === H, 'the copies are in the closet, still the wallet\'s');
  ok(at('earn:laurels:2') === 2 && at('earn:holo-foil:4') === 4 && at('earn:holo-foil:3') === 3, 'other looks, other wallets and the dead pet\'s copy untouched');
  ok(V._lookAllOff(w, H, 'EF').n === 0 && /not on any of your pets/.test(V.lookAllWhy(w, H, 'EF', G)), 'second time: nothing to take off, refused');
  const sb = V.sendBlock(w, V.lookAllPlan('EF'), G, { me: H }); ok(/not on any of your pets/.test(sb || ''), 'check before signing refuses it: ' + sb);
  ok(V._lookPick(w, w.byId[5], [{ code: 'EF', on: true }], G + 1).done.length === 1 && V.shownLooks(w, w.byId[5]).some(L => L.id === 'holo-foil'), 'a closet foil goes back on any pet with the per-pet tag'); }
if (quick) { if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok (quick)'); process.exit(0); }
/* 2. live chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b) => ({ tx_index: tx++, tx_hash: ('e' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: 1, tag: hex(tag), status: 'valid' });
const Hs = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = 'e'.repeat(8) + require('crypto').createHash('sha256').update('look-all:' + b).digest('hex').slice(8); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), Hs(t), [], Object.assign(opts(t), { _forkUse: tip }));
V._setLookAllActivation(tip + 1);
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true })); /* the one full replay: every run() below forks from it (CI timed out at 600 s when each run replayed the chain) */ const C0 = w0.lookCopies, wearing = {};
Object.values(C0).forEach(c => { if (c.id === 'holo-foil' && c.at && w0.byId[c.at] && w0.byId[c.at].owner === c.holder && !w0.byId[c.at].dead && !w0.byId[c.at].released) wearing[c.holder] = (wearing[c.holder] || 0) + 1; });
const who = Object.keys(wearing).sort((a, b) => wearing[b] - wearing[a] || (a < b ? -1 : 1))[0], n = wearing[who];
ok(n > 1, 'live: a wallet wears ' + n + ' foils at ' + tip);
const snap = JSON.stringify(Object.values(C0).map(c => [c.key, c.at, c.holder]));
const w1 = run([row(who, 'pet:look:ALL:EF:off', tip + 1)], tip + 1);
const lg = w1.log.filter(e => e.block === tip + 1 && e.tx && /^0*e\d+$/.test(e.tx) /* our made-up tx only: a real hash can start with e too (Dec 5 2026: a zombie sweep log at that block) */);
ok(lg.length === 1 && lg[0].kind === 'look' && lg[0].petIds.length === n, 'one burn took the foil off all ' + n + ' pets: ' + (lg[0] && lg[0].msg.slice(0, 90)));
let moved = 0, other = 0; Object.values(w1.lookCopies).forEach(c => { const o = C0[c.key]; if (!o || o.at === c.at) return; if (c.holder === who && c.id === 'holo-foil' && c.at === 0) moved++; else other++; });
ok(moved === n && other === 0, 'only that wallet\'s foils moved (' + moved + '), nothing else (' + other + ')');
ok(JSON.stringify(Object.values(C0).map(c => [c.key, c.at, c.holder])) === snap, 'the fork did not touch the checkpoint');
ok(/not on any of your pets/.test(V.sendBlock(w1, V.lookAllPlan('EF'), tip + 1, { me: who }) || ''), 'check before signing refuses a second one');
const w2 = run([row(who, 'pet:look:ALL:EF:off', tip + 1), row(who, 'pet:look:ALL:EF:off', tip + 2)], tip + 2);
ok(w2.log.filter(e => e.block === tip + 2 && e.tx && /^0*e\d+$/.test(e.tx) /* our made-up tx only: a real hash can start with e too (Dec 5 2026: a zombie sweep log at that block) */)[0].kind === 'rejected', 'a second burn on chain is rejected');
V._setLookAllActivation(tip + 5);
const w3 = run([row(who, 'pet:look:ALL:EF:off', tip + 1)], tip + 1), l3 = w3.log.filter(e => e.block === tip + 1 && e.tx && /^0*e\d+$/.test(e.tx) /* our made-up tx only: a real hash can start with e too (Dec 5 2026: a zombie sweep log at that block) */)[0];
ok(l3 && l3.kind !== 'look' && Object.values(w3.lookCopies).every(c => !C0[c.key] || C0[c.key].at === c.at), 'below the gate: not a game action, nothing moves (' + (l3 && l3.kind) + ')');
V._setLookAllActivation(G);
if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
