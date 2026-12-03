#!/usr/bin/env node
/* MYTHIC NEVER EATS (Nov 29 2026, Jacob: tokenized Mythics sent to his other wallet showed up "hungry and not Mythic"). Dev tooling only.
 * A Mythic stays Mythic for good when it moves (MYTHIC KEEP, p.ascended), but its meal was worked out on the NEW owner's ladder: raised on the
 * 21,000 shortcut and sent to a wallet without it, it sits at 21,000 of 69,069, so it looked hungry and Feed All would have paid for it.
 *  1. the live chain has such pets (moved Mythics below their owner's Mythic line); before the gate the replay is unchanged for them.
 *  2. from now on (no gate needed): feed plans leave them out and the check before signing refuses a feed that names one.
 *  3. gate on: finish() gives them no meal (not hungry) and pet:feed / pet:fm refuse them ('Mythic (does not eat)').
 *   node tools/mythic-full-test.js [--boot FILE]   (one live replay, then forks) */
'use strict';
const LP = require('./lib/live-pick'); /* pets that hold for the whole test, not just the tip (Dec 3 2026) */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: ('e' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const logOf = (w, r) => w.log.filter(l => l.tx === r.tx_hash && !l.rejectBack).pop() || { kind: 'none', msg: 'no log for the burn' };

const G0 = V.ACTIVATE_MYTHIC_FULL_BLOCK; ok(G0 === 978100, 'ACTIVATE_MYTHIC_FULL_BLOCK is 978100');
V._setMythicFullActivation(null); /* fixtures age past the real gate: the "before" checks run with the gate cleared */
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
/* 1. moved Mythics below their owner's line: Mythic (stage 5, ascended), but a meal on the owner's ladder */
const moved = w0.pets.filter(p => !p.dead && LP.lasts(V, p, LP.until(nb)) && !p.released && !p.community && p.ascended && p.stage === 5 && p.nextMeal > 0);
console.log('     moved Mythics below their owner\'s Mythic line at ' + tip + ': ' + moved.length + ' (' + moved.slice(0, 8).map(p => '#' + p.id).join(' ') + ')');
if (!moved.length) { console.log('     none left on the live chain: the live checks are skipped'); process.exit(fails ? 1 : 0); }
const home = moved.filter(p => !V.questAway(p, nb)); /* a pet away on a quest is refused for that reason first */
const P = home[0] || moved[0], me = P.owner, meal = P.nextMeal;
ok(moved.every(p => p.hungry), 'gate off: they read hungry (the bug)');
ok(V.mythicNoMeal(P) && !V.mythicNoMeal({ stage: 4, care: 15249 }) && !V.mythicNoMeal({ community: true, stage: 5 }), 'mythicNoMeal: a Mythic of its own, not a Juvenile or the community pet');
/* 2. planner + check before signing, with no gate */
const fq = V.feedQueue(w0, me, null, nb), fqIds = [].concat(...(Array.isArray(fq) ? fq : (fq && fq.plans) || []).map(x => x.petIds || [x.petId]));
ok(fqIds.indexOf(P.id) < 0, 'Feed All plan for its owner leaves #' + P.id + ' out');
ok(/Mythic \(does not eat\)/.test(V.feedSendWhy(w0, { action: 'feed', petId: P.id }, me, nb, meal, []) || ''), 'check before signing refuses pet:feed:' + P.id);
ok(/Mythic \(does not eat\)/.test(V.feedSendWhy(w0, { action: 'feedm', ids: [P.id] }, me, nb, meal, []) || ''), 'check before signing refuses pet:fm naming #' + P.id);
/* gate off: the rules still take the meal (old behaviour, replay SAME) */
const r1 = row(me, 'pet:feed:' + P.id, nb, meal); let w1 = run([r1], nb), l1 = w1.log.filter(l => l.tx === r1.tx_hash).find(l => l.kind === 'feed') || logOf(w1, r1); /* a meal can also log a lucky drop after the feed (main-red #421: '#2480 found a lucky drop'): look for the feed itself */
ok(l1.kind === 'feed', 'gate off: pet:feed is still accepted by the rules (' + l1.kind + ': ' + l1.msg + ')'); w1 = null;
/* 3. gate on at nb */
V._setMythicFullActivation(nb);
const r2 = row(me, 'pet:feed:' + P.id, nb, meal); let w2 = run([r2], nb), l2 = logOf(w2, r2);
ok(l2.kind === 'rejected' && /Mythic \(does not eat\)/.test(l2.msg), 'gate on: pet:feed is refused (' + l2.msg + ')');
ok(w2.byId[P.id].care === P.care && w2.byId[P.id].stage === 5, 'gate on: care and Mythic unchanged');
ok(moved.every(p => { const q = w2.byId[p.id]; return q && !q.hungry && q.nextMeal === 0 && q.stage === 5; }), 'gate on: every moved Mythic is Mythic, not hungry, no next meal');
ok(w2.pets.filter(p => p.hungry).every(p => !V.mythicNoMeal(p)), 'gate on: no Mythic anywhere reads hungry'); w2 = null;
if (home.length > 1) { const Q = home[1]; const r3 = row(Q.owner, 'pet:fm:' + Q.id + ':1', nb, Q.nextMeal * 2); let w3 = run([r3], nb), l3 = logOf(w3, r3);
  ok(l3.kind === 'rejected' && /Mythic \(does not eat\)/.test(l3.msg), 'gate on: pet:fm naming #' + Q.id + ' is refused (' + l3.msg + ')'); w3 = null; }
V._setMythicFullActivation(G0); w0 = null;
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
