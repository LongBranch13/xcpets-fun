#!/usr/bin/env node
/* GROK FIXES (Dec 3 2026, "Fix everything Grok built"; Jake chose the Top four; ACTIVATE_GROK_FIXES_BLOCK in js/v2-rules.js).
 * Real chain (api/boot.json, forked once at the tip), gate at tip + 1:
 *  1. FEED LEFTOVERS: a feed that pays more than its meals (single pet:feed, a pet:fr runs feed) puts the rest into the signer's Pantry;
 *  2. OVERPAYS: a hatch paid above the price puts the extra into the Pantry; a burn at the price keeps nothing;
 *  3. OLD ANCHORS: a runs tag whose anchor is more than 900 blocks old is refused (and the safety net puts its amount in the Pantry);
 *     900 blocks old is still read;
 *  4. QUEST ODDS AT LAUNCH: a quest's odds are fixed when it sets off and are the odds it rolls with at home;
 *  5. gate off (null): none of it (replay unchanged).
 *   node --max-old-space-size=9000 tools/grok-fixes-test.js [--boot FILE] */
'use strict';
const LP = require('./lib/live-pick');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: crypto.createHash('sha256').update('gf' + tx).digest('hex'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = crypto.createHash('sha256').update('gf-block-' + b).digest('hex'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const near = (a, b) => Math.abs(a - b) < 1e-7;
const code = a => (((a % 1024) + 1024) % 1024).toString(32).toUpperCase().padStart(2, '0');
/* Dec 29 2026: the chain is replayed with the rules file's own gate (live since 979,185: the run's shared checkpoint) and the gate moves only
 * after it. Gate null before the replay made the whole chain this file's own (its gate is stored in the world, so no era fits): 518 s on CI. */
const w0 = V.replay(rows, H(tip), [], Object.assign(opts(tip), { _forkSave: true }));
V._setGrokFixes(null);
/* calm prices from here on: in a Fire Sale, its grace or right after a halving another rule settles overpays (GRACE KEEP, HALVING KEEP) */
const nb = LP.calm(V, w0, tip + 1, 4);

/* the wallet: the owner of the most living, hungry, feedable pets (a big real wallet) */
const feedable = p => !p.dead && !p.released && !p.community && !V.isZ(p) && !V.isMythic(p) && !p.hd && p.hungry && p.nextMeal > 0 && p.stage >= 1 && !p.quest
  && LP.lasts(V, p, LP.until(nb + 1, V.FEED_LAND_BLOCKS)); // fixture-ok: live-pick checks the pet lasts to the meal's block
const cnt = {}; w0.pets.forEach(p => { if (feedable(p)) cnt[p.owner] = (cnt[p.owner] || 0) + 1; });
const who = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (a < b ? -1 : 1))[0];
const mine = V2Own(w0, who).filter(feedable).sort((a, b) => a.id - b.id);
function V2Own(w, a) { return (ctx.V2Own && ctx.V2Own.ownerPets) ? ctx.V2Own.ownerPets(w, a) : w.pets.filter(p => p.owner === a); }
console.log('tip ' + tip + ', wallet ' + who.slice(0, 10) + '... with ' + mine.length + ' hungry pets');
/* Dec 30 2026 (red on main at 982,313): nextMeal is the price at tip + 1, and the tip sat in a Fire Sale, while the burns land at nb,
 * after the sale and its grace (LP.calm). Price every meal at nb, the block the burn lands in. */
const careOf = p => p.nextCare !== undefined ? p.nextCare : p.nextMeal, mealAt = p => V.mealCost(w0, p, careOf(p), nb);
const p1 = mine[0], meal1 = mealAt(p1), hatch = V.costAt(w0, 69, nb);

/* runs feed for two other pets (pet:fr); its plan pays exactly their meals */
const fr = V.feedRunsPlan(w0, who, mine.slice(1, 3), nb), frp = fr && fr[0];
if (frp) frp.amount = Math.round(frp.petIds.reduce((t, id) => t + mealAt(w0.byId[id]), 0) * 1e8) / 1e8; /* the plan prices at tip + 1 (see meal1) */
/* a runs tag planned 1,000 blocks ago (its anchor wraps onto a block 24 blocks later) and one 900 blocks old */
const oldTag = t => t.replace(/^(pet:fr:)[0-9A-V]{2}/, '$1' + code(nb + 1 - 1000)), okTag = t => t.replace(/^(pet:fr:)[0-9A-V]{2}/, '$1' + code(nb + 1 - 900));

/* a quest: the first of the wallet's pets that can go */
const qp = w0.pets.filter(p => p.owner && !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(nb + 150))) // fixture-ok: live-pick
  .find(p => !V.questWhy(w0, p, p.owner, 'spam', V.questPlan(p.id, 'spam', w0, nb).amount, nb)), qplan = qp && V.questPlan(qp.id, 'spam', w0, nb);
console.log('pets: feed #' + p1.id + ' (meal ' + meal1 + '), runs ' + (frp ? frp.tag + ' ' + frp.amount : 'none') + ', quest #' + (qp && qp.id));

const ex = [row(who, 'pet:feed:' + p1.id, nb, meal1 + 3), row(who, 'pet:hatch', nb, hatch + 5), row(who, 'pet:hatch', nb, hatch)];
if (frp) ex.push(row(who, frp.tag, nb, frp.amount + 2));
const xOld = frp && row(who, oldTag(frp.tag), nb + 1, frp.amount), xOk = frp && row(who, okTag(frp.tag), nb + 1, frp.amount);
if (frp) ex.push(xOld, xOk);
const xq = qplan && row(qp.owner, qplan.tag, nb, qplan.amount); if (xq) ex.push(xq);
const T = nb + 146, lg = (w, x) => w.log.filter(l => l.tx === x.tx_hash);

V._setGrokFixes(nb);
let w = run(ex, T);
const rest = x => lg(w, x).filter(l => l.restKeep != null).map(l => l.restKeep)[0];
/* 1. feed leftovers */
ok(lg(w, ex[0]).some(l => l.kind === 'feed') && near(rest(ex[0]), 3), 'single feed paid 3 above the meal: fed, and 3 went into the Pantry (' + rest(ex[0]) + ')');
if (frp) ok(lg(w, ex[3]).some(l => l.kind !== 'rejected' && l.kind !== 'pantry') && near(rest(ex[3]), 2), 'runs feed paid 2 above its meals: fed, and 2 went into the Pantry (' + rest(ex[3]) + ')');
else console.log('skip runs-feed checks: no pet:fr plan for this wallet');
/* 2. overpays */
ok(lg(w, ex[1]).some(l => l.kind === 'hatch') && near(rest(ex[1]), 5), 'hatch paid 5 above the price: hatched, and 5 went into the Pantry (' + rest(ex[1]) + ')');
ok(lg(w, ex[2]).some(l => l.kind === 'hatch') && rest(ex[2]) == null, 'hatch at the price keeps nothing');
const P = w.pantry && w.pantry[who], rest0 = (w0.pantry && w0.pantry[who] && w0.pantry[who].rest) || 0; /* change the wallet already had on the chain */
ok(P && near((P.rest || 0) - rest0, 3 + 5 + (frp ? 2 + (rest(xOk) || 0) : 0)), /* the 900-block-old tag names other pets, so it can leave change of its own */ 'Pantry .rest = ' + (P && P.rest) + ' for the wallet (' + rest0 + ' before)');
/* 3. old anchors */
if (frp) {
  const lo = lg(w, xOld), lk = lg(w, xOk);
  ok(lo.some(l => l.kind === 'rejected' && /planned 1000 blocks ago/.test(l.msg)) && lo.some(l => l.rejectBack != null && near(l.rejectBack, frp.amount)), 'a runs tag 1,000 blocks old is refused and its ' + frp.amount + ' XCPETS go into the Pantry (' + lo.map(l => l.kind + ': ' + l.msg.slice(0, 70)).join(' | ') + ')');
  ok(!lk.some(l => /planned .* blocks ago/.test(l.msg || '')), 'a runs tag 900 blocks old is still read (' + lk.map(l => l.kind + ': ' + (l.msg || '').slice(0, 60)).join(' | ') + ')');
  ok(V.runsAnchorWhy(V.parseTag(oldTag(frp.tag)), nb + 1) && !V.runsAnchorWhy(V.parseTag(okTag(frp.tag)), nb + 1), 'runsAnchorWhy says the same');
}
/* 4. quest odds at launch */
if (xq) {
  const q = w.byId[qp.id], h = (q.questHist || []).find(r => r.tx === xq.tx_hash);
  const wS = run(ex, nb), od = wS.byId[qp.id].quest && wS.byId[qp.id].quest.od;
  ok(od && od.haul > 0 && JSON.stringify(od) === JSON.stringify(V.questOdds(wS, wS.byId[qp.id], 'spam', nb)), 'the quest\'s odds are fixed when it sets off (haul ' + (od && od.haul) + ' bp)');
  ok(h && JSON.stringify(h.odds) === JSON.stringify(od), 'it rolls with those odds at home (' + (h && h.tier) + ')');
} else console.log('skip quest checks: no pet of this wallet can go on a quest');
w = null;

/* 5. gate off */
V._setGrokFixes(null);
const wOff = run(ex, T);
ok(!wOff.log.some(l => l.block > tip && l.restKeep != null), 'gate off: nothing goes to the Pantry for leftovers or overpays');
if (frp) ok(!lg(wOff, xOld).some(l => /planned .* blocks ago/.test(l.msg || '')), 'gate off: an old anchor is not refused for its age');
if (xq) { const h0 = (wOff.byId[qp.id].questHist || []).find(r => r.tx === xq.tx_hash); const qS = run(ex, nb).byId[qp.id].quest; ok(h0 && !h0.od && qS && !qS.od, 'gate off: no odds are stored at launch'); } /* this quest's own record: the pet's earlier quests on the chain launched with the gate on */
console.log(fails ? fails + ' FAILED' : 'grok-fixes-test: all ok');
process.exit(fails ? 1 : 0);
