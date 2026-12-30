/* 7-DAY BREED ASKS (ACTIVATE_BREED_ASK_BLOCK, Jake Dec 4 2026: "Yes, 7 days to Pantry").
 * A breed request to another wallet's pet made from the gate stays open 1,008 blocks (was 144), and an ask nobody answered puts what its
 * asker paid into the asker's Pantry when it runs out. Checked on the live chain, forked at the tip:
 *   gate off : the request is open 144 blocks; an accept after that only makes a new request; nothing goes to the Pantry
 *   gate on  : an accept 300 blocks later breeds; an unanswered ask credits the asker's Pantry once, after 1,008 blocks
 *   locks    : the asker's pet is locked against gifts while its ask is open, the asked pet is not
 *   pre-sign : 'you already asked' names the 7-day end block
 * The gate value itself is the rules pin's business (null = replay SAME). */
'use strict';
const path = require('path'), ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = require(path.join(ROOT, 'api/boot.json'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
const G0 = V.breedAskGate();
ok(G0 == null || Number.isInteger(G0), 'gate in the code: ' + (G0 == null ? 'off' : G0 + (G0 <= tip ? ' (live, feed tip ' + tip + ')' : ' (ahead of the feed tip ' + tip + ')')));
ok(V.BREED_ASK_WINDOW === 1008 && V.BREED_WINDOW === 144, 'windows: 1,008 blocks from the gate, 144 before');

/* Dec 29 2026: the chain is replayed with the rules file's own gate (the run's shared checkpoint); each scenario below sets the gate for its own
 * new burns (run()). Gate null before this replay made history from 978,985 this file's own: 485 s on CI of its 600 s. */
let w = V.replay(rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex, _forkSave: true });
const nb = tip + 1, ACC = nb + 300, END = nb + V.BREED_ASK_WINDOW + 2;
/* two wallets, each with a pet that can breed now and still at the accept block, not kin */
const byOwner = {};
for (const p of w.pets) if (p.owner && LP.lasts(V, p, LP.until(ACC)) && !V.breedable(p, nb) && !V.breedable(p, ACC) && !V.giveLocks(w, p, nb) && !V.saleListing(w, p.id, nb)) (byOwner[p.owner] = byOwner[p.owner] || []).push(p);
let A = null, B = null;
const owners = Object.keys(byOwner).sort();
outer: for (const oa of owners) for (const ob of owners) { if (oa === ob) continue; const a = byOwner[oa][0], b = byOwner[ob][0];
  if (!V.kinWhy(a, b) && !(V.resPairWhy && V.resPairWhy(a, b, nb)) && !(V.resPairWhy && V.resPairWhy(b, a, ACC))) { A = a; B = b; break outer; } }
const cost = V.costsAt(w, nb).breed, costAcc = V.costsAt(w, ACC).breed;
ok(!!A && !!B, 'two wallets with pets that can breed through block ' + ACC + ' (#' + (A && A.id) + ' asks #' + (B && B.id) + ', cost ' + cost + ')');
const pantry0 = w.pantry && w.pantry[A.owner] ? w.pantry[A.owner].bal : 0;
w = null;
const hex = s => Buffer.from(s).toString('hex'); let tx = rows[rows.length - 1].tx_index + 1;
const row = (b, src, tag, amt) => ({ tx_index: tx++, tx_hash: ('ba' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
const H = Object.assign({}, hashes); [nb, ACC, nb + 150, END].forEach(b => { H[b] = H[b] || '0'.repeat(56) + b.toString(16).padStart(8, '0'); });
const ask = row(nb, A.owner, 'pet:breed:' + A.id + ':' + B.id, cost + 0.5);
const accept = b => row(b, B.owner, 'pet:breed:' + B.id + ':' + A.id, costAcc + 0.01);
function run(gate, extra, until) { V._setBreedAskActivation(gate); const W = V.replay(rows.concat(extra), H, [], { tip: until, live: E && E.RealCore, dex: boot.dex, _forkUse: tip }); V._setBreedAskActivation(G0); return W; }
const logOf = (W, r) => W.log.filter(x => x.tx === r.tx_hash);
const askBack = W => W.log.filter(x => x.block > tip && x.breedAskBack != null && x.src === A.owner); /* the test's own asks: the chain's real ones paid back before the tip */

/* gate off: 144 blocks */
{ const late = accept(nb + 150), W = run(null, [ask, late], nb + 150), q = W.breedReqs.find(x => x.tx === ask.tx_hash), L = logOf(W, late)[0];
  ok(q && !q.win, 'gate off: the ask is a 144-block request (no window of its own)');
  ok(L && L.kind === 'breedReq', 'gate off: an accept 150 blocks later only makes a new request (' + (L && L.kind) + ')');
  ok(!askBack(W).length, 'gate off: nothing goes to the Pantry'); }

/* gate on: open a week, the accept at +300 breeds */
{ const acc = accept(ACC), W = run(nb, [ask, acc], ACC), q = W.breedReqs.find(x => x.tx === ask.tx_hash), L = logOf(W, acc)[0];
  ok(q && q.win === 1008 && q.paid === Math.round((cost + 0.5) * 1e8) / 1e8, 'gate on: the ask carries its 1,008-block window and what it paid (' + (q && q.win) + ', ' + (q && q.paid) + ')');
  ok(L && L.kind === 'breed', 'gate on: the partner accepts 300 blocks later and the pets breed (' + (L && L.kind + ': ' + L.msg) + ')');
  ok(!askBack(W).length && q.used, 'gate on: an answered ask pays nothing back'); }

/* gate on: unanswered for a week -> asker's Pantry, once */
{ const W = run(nb, [ask], END), q = W.breedReqs.find(x => x.tx === ask.tx_hash), back = askBack(W), P = W.pantry && W.pantry[A.owner];
  ok(back.length === 1 && back[0].breedAskBack === q.paid && q.back === q.paid, 'gate on: unanswered after 1,008 blocks, the ' + (q && q.paid) + ' XCPETS go into the asker\'s Pantry once (' + (back[0] && back[0].msg) + ')');
  ok(P && P.bal >= pantry0 + q.paid - 1e-8 && P.askBack >= q.paid - 1e-8, 'gate on: the Pantry balance holds it (' + pantry0 + ' -> ' + (P && P.bal) + ')');
  const Wm = run(nb, [ask], nb + 500), qm = Wm.breedReqs.find(x => x.tx === ask.tx_hash);
  ok(!askBack(Wm).length && V.reqOpen(qm, nb + 500), 'gate on: still open and not paid back at block +500');
  /* locks while open: the asker's pet, not the asked pet */
  ok(/pending breed request/.test(V.giveLocks(Wm, Wm.byId[A.id], nb + 500) || ''), 'gate on: the asker\'s pet is locked against gifts while the ask is open');
  ok(!/pending breed request/.test(V.giveLocks(Wm, Wm.byId[B.id], nb + 500) || ''), 'gate on: the asked pet is not locked (a stranger cannot freeze it for a week)');
  /* pre-sign: a second ask names the 7-day end */
  const why = V.sendBlock(Wm, { tag: 'pet:breed:' + A.id + ':' + B.id, amount: V.costsAt(Wm, nb + 500).breed + 1 }, nb + 499, { me: A.owner }); /* the price at that block: a Fire Sale at nb (Dec 6 2026) made cost the sale price */
  ok(/already asked/.test(why || '') && new RegExp(String(nb + 1008)).test(why || ''), 'pre-sign: a second ask is stopped and names block ' + (nb + 1008) + ' (' + why + ')'); }

console.log('breed-ask-test: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
