#!/usr/bin/env node
/* Gear Drops (Jake Nov 28 2026, "everyone is overloaded in gear": Better Gear Drops options 1 + 2 + 3). Dev tooling only.
 *  1. Lucky drops from meals / stage-ups give LUCKY_DUST Gear Dust instead of a saved spin (same drops, same seed).
 *  2. pet:spin:SLOT and pet:dustroll:ID:SLOT roll in the picked slot; before the gate they are unknown tags and the page refuses them.
 *  3. Lucky meters: every paid roll below Rare fills r; at LUCKY_RARE_AT the next paid roll is Rare or better; Legendary fills l to LUCKY_LEG_AT.
 * Each replayed world is ~570 MB at 215k pets: a world is set to null once its checks are done.
 *   node tools/gear-drops-test.js [--boot FILE] */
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
let tx = rows.reduce((m, r) => Math.max(m, r.tx_index), 0) + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: ('d' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amount == null ? 0.00000001 : amount) * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const { last } = require('./lib/last-burn'); /* the burn's own row, never a Pantry note on the same burn (refused-burn credit, Fire Sale grace, halving keep) */
const gate0 = V.dropsGate();
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setGearDrops(null);
/* living pets each wallet has not discarded (pet:hd) */
const cnt = {}; w0.pets.forEach(p => { if (p.owner && !p.dead && !p.released && !p.community && !p.hd) cnt[p.owner] = (cnt[p.owner] || 0) + 1; });
/* Dec 6 2026: the biggest wallet no longer had a Common pet that lasts the test, and part 3 (lucky meters) needs one (living, not discarded, stage 1-4,
 * lasts until nb + 20).
 * Dec 13 2026 (main red, no code change): the one wallet picked for every part (the biggest with a Common pet, bc1qs88hlk…) had grown its pets up:
 * 1,590 of its 1,599 were adults, so 0-12 hungry pets were left to feed (part 1 wants 100+), and it held 878 Gear Dust after a smash, 8 dust rolls
 * where part 3 needs LUCKY_RARE_AT + 1. No wallet had both, so each part picks the wallet it needs: parts 1 + 2 the biggest wallet with 100+ pets to
 * feed at nb; part 3 the wallet with a Common pet and the most Gear Dust after smashing every spare piece (V.forgePreview, read before the burn). */
const dayNb = V.day(nb), hungryOf = (w, who) => w.pets.filter(p => p.owner === who && !p.dead && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && !p.released && !p.community && p.stage < 5 && !p.hd && !p.feedDays[dayNb] && V.burnMeal(p, nb));
const commonOf = (w, who) => w.pets.filter(p => p.owner === who && !p.dead && LP.lasts(V, p, LP.until(nb, 20)) && !p.released && !p.community && p.tier === 0 && p.stage >= 1 && p.stage < 5).sort((a, b) => b.lastFed - a.lastFed)[0];
const dustAfterSmash = (w, who) => { const f = V.forgePreview(w, who, 'smash', 3, nb); return f && f.ok ? f.after : V.dustOf(w, who); };
const big = Object.keys(cnt).filter(a => cnt[a] > 50).sort((a, b) => cnt[b] - cnt[a]);
const me = big.find(a => hungryOf(w0, a).length >= 100), rollAmt = V.costAt(w0, V.BASE_COSTS.roll, nb), dust0 = (w0.dust && w0.dust[me]) || 0;
const me3 = big.filter(a => commonOf(w0, a)).map(a => ({ a, d: dustAfterSmash(w0, a) })).sort((x, y) => y.d - x.d).map(x => x.a)[0];
const earned = w => (w.spins && w.spins[me] ? w.spins[me].earned - w.spins[me].used : 0), spins0 = earned(w0), pet0 = w0.pets.find(p => p.owner === me && !p.dead && LP.lasts(V, p, LP.until(nb, 20)) && !p.released && !p.community && !p.hd && p.stage < 5);
ok(!!me && cnt[me] > 50 && !!pet0, 'test wallet ' + (me || '?').slice(0, 10) + '… has ' + cnt[me] + ' living pets');
ok(!!me3, 'lucky-meter wallet ' + (me3 || '?').slice(0, 10) + '… has a Common pet and ' + (me3 ? dustAfterSmash(w0, me3) : 0) + ' Gear Dust after a smash');

/* 1 + 2: parse and the gate */
ok(V.parseTag('pet:spin:RIDE').slot === 'feet' && V.parseTag('pet:spin:ARMOR').slot === 'body' && V.parseTag('pet:spin:OUTFITS').slot === 'body' && V.parseTag('pet:spin:GRIP').slot === 'hand' && V.parseTag('pet:spin').slot == null && V.parseTag('pet:spin:HAT').action === 'invalid', 'parseTag: pet:spin:SLOT (HEADWEAR GRIP ARMOR DRIP GUISE RIDE + old OUTFITS FOOTWEAR)');
ok(V.parseTag('pet:dustroll:12:DRIP').petId === 12 && V.parseTag('pet:dustroll:12:DRIP').slot === 'back' && V.parseTag('pet:dustroll:12').slot == null, 'parseTag: pet:dustroll:ID:SLOT');
{ let w = run([row(me, 'pet:spin:RIDE', nb, rollAmt)], nb);
  ok(last(w).kind === 'rejected' && /unknown pet: tag/.test(last(w).msg), 'gate off: pet:spin:RIDE is an unknown tag (' + last(w).msg + ')'); w = null; }
ok(/later block/.test(V.sendBlock(w0, { tag: 'pet:spin:RIDE', amount: rollAmt }, tip, { me: me }) || ''), 'gate off: the page refuses to sign pet:spin:RIDE');
ok(/later block/.test(V.sendBlock(w0, { tag: 'pet:dustroll:' + pet0.id + ':GRIP', amount: 0.00000001 }, tip, { me: me }) || ''), 'gate off: the page refuses to sign pet:dustroll:ID:SLOT');

/* gate off: a lucky drop still gives a saved spin (replay SAME); gate on: Dust instead */
/* not discarded (pet:hd): a discarded pet is refused a meal, and the biggest wallets discard thousands (Evan 977,999+) */
const hungry = hungryOf(w0, me).slice(0, 400);
/* each meal at its real price: a 100,000 XCPETS overpay per meal (40M in all) finished the White Rabbit and the raid boss in the test block (Nov 29 2026),
 * and their prizes moved the wallet's spin total. Saved spins are counted as the rule writes them (w.spins[me].earned / .used), not spinsLeft,
 * which also counts raid / community prizes (fireSpins) and Mythic overflow. isZombie was never exported (isZ is): zombies used to be picked and refused. */
const FEEDS = hungry.map(p => row(me, 'pet:feed:' + p.id, nb, p.nextMeal)), feedRows = () => FEEDS; /* same rows (same tx hashes = same drops) either side of the gate */
ok(hungry.length >= 100, hungry.length + ' hungry pets to feed one by one');
let wf0 = run(feedRows(nb), nb);
const tok0 = wf0.log.filter(e => e.kind === 'token' && e.block === nb), spinsF0 = earned(wf0), dustF0 = (wf0.dust && wf0.dust[me]) || 0; wf0 = null;
ok(tok0.length > 0 && tok0.every(e => e.spin) && spinsF0 === spins0 + tok0.length && dustF0 === dust0, 'gate off: feeding them found ' + tok0.length + ' lucky drops, each a saved spin (' + spins0 + ' -> ' + spinsF0 + ')');
V._setGearDrops(nb);
let wf1 = run(feedRows(nb), nb);
const tok1 = wf1.log.filter(e => e.kind === 'token' && e.block === nb), spinsF1 = earned(wf1), dustF1 = (wf1.dust && wf1.dust[me]) || 0; wf1 = null;
ok(tok1.length === tok0.length && tok1.every(e => e.dust === V.LUCKY_DUST && !e.spin), 'gate on: the same ' + tok1.length + ' lucky drops each give ' + V.LUCKY_DUST + ' Gear Dust (' + (tok1[0] && tok1[0].msg) + ')');
ok(spinsF1 === spins0 && dustF1 === dust0 + V.LUCKY_DUST * tok1.length, 'no new saved spins; Dust ' + dust0 + ' -> ' + dustF1 + '; spins already saved still there (' + spinsF1 + ')');

/* 2: pick the slot */
ok(!V.sendBlock(w0, { tag: 'pet:spin:RIDE', amount: rollAmt }, nb, { me: me }), 'gate on: the page signs pet:spin:RIDE');
{ const sl = ['HEADWEAR', 'GRIP', 'ARMOR', 'DRIP', 'GUISE', 'RIDE'], want = { HEADWEAR: 'head', GRIP: 'hand', ARMOR: 'body', DRIP: 'back', GUISE: 'face', RIDE: 'feet' };
  let w = run(sl.map(s => row(me, 'pet:spin:' + s, nb, rollAmt)), nb);
  const rl = w.log.filter(e => e.block === nb && e.kind === 'roll'), got = rl.map(e => w.items[e.gid] && w.items[e.gid].slot);
  const hit = got.filter((s, i) => s === want[sl[i]]).length;
  ok(rl.length === 6 && hit >= 5, 'six paid spins, one per picked slot: ' + hit + ' of 6 landed in the picked slot [' + got.join(' ') + ']');
  ok(rl.every(e => w.items[e.gid].stashed === 1 && w.items[e.gid].on == null), 'picked-slot pieces go to the stash (Gear Stash rule)');
  w = null; }

/* 3: lucky meters. Smash spare pieces into Dust, then dust-roll a Common pet again and again (its rolls are Common, so the Rare meter must come due);
 * the meter is replayed by hand from each piece's tier and every promised roll is checked */
{ const P = commonOf(w0, me3);
  let ws = run([row(me3, 'pet:smash:L', nb)], nb); const dust = (ws.dust && ws.dust[me3]) || 0, smsg = last(ws).msg; ws = null;
  const N = Math.min(45, Math.floor(dust / 100)), ex = [row(me3, 'pet:smash:L', nb)]; for (let i = 0; i < N; i++) ex.push(row(me3, 'pet:dustroll:' + P.id, nb + 1 + Math.floor(i / 5), 0.00000001));
  ok(!!P && N >= V.LUCKY_RARE_AT + 1, 'Common pet #' + (P && P.id) + '; ' + smsg + ' -> ' + N + ' dust rolls');
  let w = run(ex, nb + 1 + Math.ceil(N / 5));
  const rl = w.log.filter(e => e.block > nb && e.kind === 'roll' && e.dust), T = rl.map(e => w.items[e.gid].tier | 0);
  let r = 0, l = 0, bad = [], due = 0, luckyN = 0;
  rl.forEach((e, i) => { const t = T[i], fl = l >= V.LUCKY_LEG_AT ? 3 : r >= V.LUCKY_RARE_AT ? 2 : 0;
    if (fl) due++; if (e.lucky) luckyN++;
    if (fl && e.lucky && (fl === 3 ? t !== 3 : t < 2)) bad.push('#' + i + ' promised ' + fl + ' got ' + t);
    if (!fl && e.lucky) bad.push('#' + i + ' lucky without a full meter');
    if (t >= 3) { r = 0; l = 0; } else if (t >= 2) { r = 0; l++; } else { r++; l++; } });
  const L = V.luckInfo(w, me3), first = rl.findIndex(e => e.lucky);
  ok(rl.length === N, N + ' dust rolls rolled (' + T.filter(t => t < 2).length + ' Common/Uncommon, ' + T.filter(t => t === 2).length + ' Rare, ' + T.filter(t => t === 3).length + ' Legendary)');
  ok(!bad.length, 'every roll follows the meter rules' + (bad.length ? ': ' + bad.slice(0, 5).join(', ') : ''));
  ok(first === V.LUCKY_RARE_AT && T.slice(0, first).every(t => t < 2) && T[first] >= 2, 'roll ' + (first + 1) + ' (after ' + V.LUCKY_RARE_AT + ' Commons) is the guaranteed Rare+: ' + (rl[first] && rl[first].msg));
  ok(due >= 1 && luckyN === due, 'the meter came due ' + due + ' times and paid out every time');
  ok(L.r === r && L.l === l, 'luckInfo matches the meters replayed by hand (Rare ' + L.r + '/' + L.rareAt + ', Legendary ' + L.l + '/' + L.legAt + ')');
  ok(!V.sendBlock(w, { tag: 'pet:dustroll:' + P.id + ':GRIP', amount: 0.00000001 }, nb + 2 + Math.ceil(N / 5), { me: me3 }) || (w.dust[me3] || 0) < 100, 'the page signs a picked-slot dust roll');
  w = null; }

w0 = null;
V._setGearDrops(gate0);
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
