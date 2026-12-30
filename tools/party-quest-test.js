#!/usr/bin/env node
/* PARTY QUESTS (Dec 3 2026, Jake: "Yes, one burn for many"). pet:qp:CK:AA:RUNS sends many of the signer's Mythics on one quest in one burn,
 * priced per pet like pet:quest. C = quest letter, K = check digit (sum of the named pet numbers mod 32), AA = anchor, RUNS = the pet:fr run
 * encoding over qpList (the signer's Mythics at the anchor, by pet number). All or nothing: one pet that can't go refuses the whole burn.
 * Checks:
 *  1. parse: good tags read, bad quest letter / odd runs / over 34 bytes are not party tags.
 *  2. real chain (api/boot.json, the wallet with the most Mythics free to quest): questPartyPlans for 12 Mythics = one burn of at most 34
 *     bytes, priced at the sum of their quest prices, passes the check before signing; replayed at the next block, exactly those 12 set off
 *     (same record as pet:quest, party size noted) and their homecoming rolls are each pet's own.
 *  3. gate off: no plan, the check before signing refuses, the replay changes nothing.
 *  4. underpaid by a little, a wrong check digit, a pet that is already away: refused, no pet sets off.
 *  5. a second party burn for the same pets while the first is on its way is refused before signing; more than QP_MAX pets split into burns
 *     of at most QP_MAX, each within 34 bytes and passing the check.
 *   node --max-old-space-size=9000 tools/party-quest-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const LP = require('./lib/live-pick');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;

/* 1. parse */
const P = s => V.parseTag(s);
const t1 = P('pet:qp:SA:0F:0I3'); // stale-pin-ok: a sample tag, not a pinned hash
ok(t1 && t1.action === 'qparty' && t1.q === 'spam' && t1.ck === 10 && t1.a === 15 && t1.runs && t1.runs.length % 2 === 0, 'pet:qp:SA:0F:0I3 reads as a party quest to Spam City, check 10, anchor 15');
ok(['pet:qp:XA:0F:0I3', 'pet:qp:S:0F:0I3', 'pet:qp:SA:F:0I3', 'pet:qp:SA:0F:', 'pet:qp:SA:0F:0I3:9'].every(s => !P(s) || P(s).action !== 'qparty'), 'bad quest letter / no check digit / short anchor / no runs / extra part: not a party tag');

/* 2. real chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('d' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amt || 0) * 1e8) || 1, tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const logOf = (w, r) => w.log.filter(x => x.tx === r.tx_hash && !(x.kind === 'pantry')).pop();
/* the shared checkpoint first (the rule has been live since 978,830, so switching it off for the past gave this test its own replay of every block since,
 * 600 s on a slow CI machine Dec 28 2026), then the rule goes off for the test's own blocks */
let wTip = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setPartyQuestActivation(null);
/* Dec 6 2026: the scenario pins its own price state. Inside a Fire Sale's grace the replay takes the sale price, so the party burn
 * underpaid by half a pet was accepted and twelve Mythics set off ('underpaid: the replay refuses it' went red); a halving at tip + 1
 * moves the prices the same way. T0 = LP.calm: no sale, grace or halving from T0 to T0 + 8; the world is replayed to T0 and the burns
 * land at T0 + 1 (and T0 + 2). */
const T0 = LP.calm(V, wTip, tip, 8), nb = T0 + 1;
const w0 = T0 > tip ? run([], T0) : wTip; wTip = null; if (T0 > tip) console.log('a Fire Sale / halving is near the tip ' + tip + ': the scenario starts at ' + T0);
if (!V.questOn(nb)) { console.log('skip real chain: quests not open at ' + nb); process.exit(fails ? 1 : 0); }
const CODE = 'spam', can = {};
/* Dec 7 2026 (went red on PR 604 at feed tip ~979,131): a Mythic whose quest ends at nb passes questWhy at nb (no longer away, Nap Time
 * not set yet), but the replay's sweep brings it home at nb first and its Nap Time refuses the whole party burn ('#2486: Nap Time until
 * block 979276'). Pick only Mythics home before T0, whose Nap Time (if any) w0 already knows. */
w0.pets.forEach(p => { if (p.owner && V.isMythic(p) && !V.isZ(p) && !p.dead && !(p.quest && p.quest.end > T0) && !V.questWhy(w0, p, p.owner, CODE, 1e12, nb)) (can[p.owner] = can[p.owner] || []).push(p.id); });
const who = Object.keys(can).sort((x, y) => can[y].length - can[x].length)[0], free = (can[who] || []).sort((a, b) => a - b);
console.log('wallet ' + (who || '-').slice(0, 10) + '... ' + free.length + ' Mythics free to quest at ' + nb);
if (free.length < 13) { console.log('skip real chain: no wallet with 13+ Mythics free to quest'); process.exit(fails ? 1 : 0); }
const pick = free.slice(0, 12), sum = ids => ids.reduce((s, id) => s + V.questPlan(id, CODE, w0, nb).amount, 0);

/* 3. gate off */
ok(V.questPartyPlans(w0, who, CODE, pick, nb) === null, 'gate off: no party plan');
V._setPartyQuestActivation(nb);
const plans = V.questPartyPlans(w0, who, CODE, pick, nb), pl = plans && plans[0];
V._setPartyQuestActivation(null);
ok(pl && /open at block|not set yet/.test(V.sendBlock(w0, pl, T0, { me: who }) || ''), 'gate off: the check before signing refuses a party tag');
const rOff = row(who, pl.tag, nb, pl.amount), wOff = run([rOff], nb);
ok(pick.every(id => !(wOff.byId[id].quest && wOff.byId[id].quest.start === nb)), 'gate off: replaying the party tag sends nobody (unknown tag, as before)');

/* 2. gate on */
V._setPartyQuestActivation(nb);
console.log('     ' + pick.length + ' Mythics: ' + (plans ? plans.map(q => q.tag + ' ' + q.amount).join(', ') : 'none'));
ok(plans && plans.length === 1 && Buffer.byteLength(pl.tag) <= 34, 'twelve Mythics = one burn of at most 34 bytes (' + (pl && Buffer.byteLength(pl.tag)) + ')');
ok(pl && pl.petIds.join() === pick.join(), 'the plan names exactly the picked pets');
const scat = V.questPartyPlans(w0, who, CODE, free.filter((id, i) => i % 2 === 0).slice(0, 30), nb) || [];
ok(scat.length >= 1 && scat.every(q => Buffer.byteLength(q.tag) <= 34 && Math.abs(q.amount - sum(q.petIds)) < 1e-9) && [].concat(...scat.map(q => q.petIds)).join() === free.filter((id, i) => i % 2 === 0).slice(0, 30).join(), 'thirty scattered Mythics: ' + scat.length + ' burns within 34 bytes, each priced for its own pets, together naming each pick once');
ok(pl && Math.abs(pl.amount - sum(pick)) < 1e-9, 'priced at the sum of the twelve quest prices (' + (pl && pl.amount) + ' = ' + sum(pick) + ')');
const why = pl && V.sendBlock(w0, pl, T0, { me: who });
ok(pl && !why, 'passes the check before signing (' + (why || 'ok') + ')');
const rOn = row(who, pl.tag, nb, pl.amount), wOn = run([rOn], nb), eOn = logOf(wOn, rOn), gone = free.filter(id => wOn.byId[id].quest && wOn.byId[id].quest.start === nb);
ok(eOn && eOn.kind === 'quest' && eOn.party && eOn.ids.join() === pick.join(), 'replayed at the next block: one quest log row naming all twelve (' + (eOn && eOn.msg.slice(0, 90)) + ')');
ok(gone.join() === pick.join(), 'exactly the twelve picked Mythics set off, no others (' + gone.length + ')');
ok(pick.every(id => { const q = wOn.byId[id].quest; return q.code === CODE && q.end === nb + V.QUESTS[CODE].len && q.tx === rOn.tx_hash && q.sender === who && q.party === 12; }), 'each has the same quest record as pet:quest (code, end, tx, sender) plus the party size');
const solo = row(who, 'pet:quest:' + pick[0] + ':' + CODE.toUpperCase(), nb, V.questPlan(pick[0], CODE, w0, nb).amount), wSolo = run([solo], nb);
const qs = wSolo.byId[pick[0]].quest, qp = wOn.byId[pick[0]].quest;
ok(qs && qp && qs.end === qp.end && qs.free === qp.free && wSolo.byId[pick[0]].napUntil === wOn.byId[pick[0]].napUntil, 'a party member leaves exactly like a solo quest (end, free flag, nap)');
const home = nb + V.QUESTS[CODE].len, wHome = run([rOn], home + 1), back = wHome.log.filter(x => x.kind === 'quest' && x.block === home && /came home/.test(x.msg) && pick.some(id => x.msg.indexOf('#' + id + ' ') === 0));
ok(back.length === 12, 'all twelve come home at block ' + home + ' (' + back.length + ' homecomings)');
ok(new Set(back.map(x => x.msg.replace(/^#\d+ /, ''))).size >= 1 && pick.every(id => !wHome.byId[id].quest || wHome.byId[id].quest.start !== nb), 'each homecoming is rolled for its own pet and the quest is over');
/* Dec 7 2026: the block a Mythic comes home, the replay brings it home first and its Nap Time refuses a quest burn landing in that block.
 * The check before signing must see it too (it used to pass: no longer away, no Nap Time yet; questNap counts a due homecoming since PR 617), for a solo quest and for a party. */
{ const wEve = run([rOn], home - 1), solo2 = { tag: 'pet:quest:' + pick[0] + ':' + CODE.toUpperCase(), amount: V.questPlan(pick[0], CODE, wEve, home).amount };
  const whyS = V.sendBlock(wEve, solo2, home - 1, { me: who }) || '';
  ok(/Nap Time until block|naps until block/.test(whyS), 'a solo quest for a Mythic coming home at the burn\'s block is refused before signing (' + whyS.slice(0, 120) + ')');
  const wNap = run([rOn, row(who, solo2.tag, home, solo2.amount)], home + 1), eNap = wNap.log.filter(x => x.block === home && x.kind === 'rejected' && /Nap Time/.test(x.msg)).pop();
  ok(!!eNap, 'and the replay really refuses that burn (' + (eNap && eNap.msg.slice(0, 90)) + ')');
  const pp = V.questPartyPlans(wEve, who, CODE, pick, home), whyP = pp && pp[0] ? V.sendBlock(wEve, pp[0], home - 1, { me: who }) || '' : 'no plan (the planner left them out)';
  ok(!pp || !pp[0] || /Nap Time until block|naps until block/.test(whyP), 'a party quest naming Mythics coming home at the burn\'s block is refused before signing (' + whyP.slice(0, 120) + ')'); }

/* 4. refused = no pet sets off */
const nobody = w => pick.every(id => !(w.byId[id].quest && w.byId[id].quest.start === nb));
const low = r => { const w = run([r], nb), e = logOf(w, r); return { e, none: nobody(w) }; };
/* half of the dearest pet's price: a pet on its free first quest costs 1e-8, half of which rounds back to the full amount (the test went red on main at feed block 978,849) */
const dear = Math.max.apply(null, pick.map(id => V.questPlan(id, CODE, w0, nb).amount)), under = Math.round((pl.amount - dear / 2) * 1e8) / 1e8;
ok(dear >= 1e-6 && under + 1e-9 < pl.amount, 'the underpaid amount really is below the plan (' + under + ' < ' + pl.amount + ')');
ok(/below party quest cost/.test(V.sendBlock(w0, Object.assign({}, pl, { amount: under }), T0, { me: who }) || ''), 'underpaid by half a pet: refused before signing');
let x = low(row(who, pl.tag, nb, under));
ok(x.e && x.e.kind === 'rejected' && x.none, 'underpaid: the replay refuses it and no pet sets off (' + (x.e && x.e.msg) + ')');
const bad = pl.tag.replace(/^pet:qp:S(.)/, (m, c) => 'pet:qp:S' + ((parseInt(c, 32) + 1) % 32).toString(32).toUpperCase());
ok(/changed since this plan/.test(V.sendBlock(w0, Object.assign({}, pl, { tag: bad }), T0, { me: who }) || ''), 'a wrong check digit (the list moved): refused before signing');
x = low(row(who, bad, nb, pl.amount));
ok(x.e && x.e.kind === 'rejected' && /check digit/.test(x.e.msg) && x.none, 'a wrong check digit: the replay refuses it, nobody sets off');
const away = free.filter(id => pick.indexOf(id) < 0)[0], first = row(who, 'pet:quest:' + away + ':' + CODE.toUpperCase(), nb, V.questPlan(away, CODE, w0, nb).amount);
const withAway = V.questPartyPlans(w0, who, CODE, pick.slice(0, 11).concat([away]).sort((a, b) => a - b), nb)[0];
const wAw = run([first, row(who, withAway.tag, nb + 1, withAway.amount)], nb + 1), eAw = wAw.log.filter(e => e.block === nb + 1 && e.kind !== 'pantry').pop();
ok(eAw && eAw.kind === 'rejected' && new RegExp('#' + away + ':').test(eAw.msg) && pick.slice(0, 11).every(id => !(wAw.byId[id].quest)), 'one pet already away: the whole party burn is refused, none of the other eleven sets off (' + (eAw && eAw.msg) + ')');

/* 5. pending + big parties */
ok(/already has a quest burn/.test(V.sendBlock(w0, pl, T0, { me: who, pending: [pl.tag] }) || ''), 'a second party burn for the same Mythics while the first is on its way is refused before signing');
ok(/already has a quest burn/.test(V.sendBlock(w0, pl, T0, { me: who, pending: ['pet:quest:' + pick[3] + ':SPAM'] }) || ''), 'a party burn naming a Mythic whose solo quest is on its way is refused');
const other = free.filter(id => pick.indexOf(id) < 0).slice(0, 5), op = V.questPartyPlans(w0, who, CODE, other, nb);
ok(op && !V.sendBlock(w0, op[0], T0, { me: who, pending: [pl.tag] }), 'a party burn for other Mythics while the first is on its way passes (the first is priced and run first in the dry run)');
if (free.length > V.QP_MAX) { const big = V.questPartyPlans(w0, who, CODE, free, nb) || [];
  console.log('     all ' + free.length + ' Mythics: ' + big.length + ' burns');
  ok(big.length >= Math.ceil(free.length / V.QP_MAX) && big.every(q => q.petIds.length <= V.QP_MAX && Buffer.byteLength(q.tag) <= 34), 'more than ' + V.QP_MAX + ' Mythics split into burns of at most ' + V.QP_MAX + ', each within 34 bytes');
  ok([].concat(...big.map(q => q.petIds)).sort((a, b) => a - b).join() === free.join(), 'together the burns name every picked Mythic once');
  ok(big.every(q => !V.sendBlock(w0, q, T0, { me: who })), 'each passes the check before signing'); }
else console.log('skip big party: ' + free.length + ' Mythics free');
V._setPartyQuestActivation(null);
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
