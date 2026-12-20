#!/usr/bin/env node
/* ONE SACRIFICE (Jake Dec 3 2026, zombie audit; ACTIVATE_ONE_SAC_BLOCK in js/v2-rules.js). Evan pledged 1,070 halo pets for 1.2 points more
 * chance and lost them on one roll; a zombie meal and a halo pledge were two buttons for one act. From the gate every pet a zombie eats resets
 * hunger, adds power and adds halo points at once; the halo bar stops at 100 with straight-line odds (5% to 65%, Mythic 3% to 40%); a burn
 * whose later pets add nothing (bar full, under 1 power) is rejected whole; a miss still turns to dust.
 * Real chain (api/boot.json, forked at the tip):
 *  1. gate off: nothing changes (no halo field, pledges kept).
 *  2. at the gate, held pledges become halo points rarest first up to 100, the rest go back; a cured zombie hands all of them back.
 *  3. a sacrifice by count (zr) and a halo pledge by count (rr) are the same act: hunger reset, halo + points, pets used up at once.
 *  4. a burn that would pay for pets adding nothing is rejected whole, and refused before signing.
 *  5. odds: 25 points = 20%, 100 = 65%; a Mythic zombie keeps today's curve: 66 points = 16.75%, 693 = 40%, its bar stops at 700 (694 from the odd-rules gate, 979,185) (Jake: keep God price as today).
 *   node --max-old-space-size=9000 tools/one-sacrifice-test.js */
'use strict';
const LP = require('./lib/live-pick');
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('d' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amt || 0) * 1e8) || 1, tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const b32 = n => n.toString(32).toUpperCase();
V._setOneSacActivation(null);
let wTip = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
/* Dec 13 2026 (red once on Dec 12 under the saleend price weather at 979,747): every meal here is priced once (cost at nb) and the burns land at
 * nb .. nb + 4, so a Fire Sale ending (or its grace, or a halving) inside them left the 5-pet meal "below cost" at the check before signing.
 * T0 = LP.calm: no sale, grace or halving from T0 to T0 + 6; the world is replayed to T0 and the scenario burns from T0 + 1. */
const T0 = LP.calm(V, wTip, tip, 6), nb = T0 + 1;
let w0 = T0 > tip ? run([], T0) : wTip; wTip = null;
const live = p => p && V.isZ(p) && !p.dead && LP.lasts(V, p, LP.until(nb + 1));
const zs = w0.pets.filter(p => live(p) && !p.zombie.mfed && !V.isMythicZ(p) && !V.mgPending(w0, p.id)); /* Dec 5 2026: Evan's #156431 was unleashed and ate a Mythic at 978,897 (cured) */
const held = zs.filter(p => p.zombie.rpl && p.zombie.rpl.length).sort((a, b) => b.zombie.rpl.length - a.zombie.rpl.length)[0];
const cured = w0.pets.find(p => live(p) && p.zombie.mfed && p.zombie.rpl && p.zombie.rpl.length);
const fresh = zs.find(p => !(p.zombie.rpl && p.zombie.rpl.length) && V.cemCountPick(w0, p.owner, p.id, nb).every((L, i) => i === 0 || L.length >= 10 || true) && V.cemCountPick(w0, p.owner, p.id, nb)[3].length >= 12);
console.log('zombie with pledges #' + (held && held.id) + ' (' + (held && held.zombie.rpl.length) + '), cured with pledges #' + (cured && cured.id) + ', zombie to feed #' + (fresh && fresh.id));
if (!fresh) { console.log('skip: no living zombie whose owner has 12+ offerable Legendaries'); process.exit(fails ? 1 : 0); }
const zid = fresh.id, me = fresh.owner, cost = V.cemCost(w0, 'zmeal', nb);
const heldIds = held ? held.zombie.rpl.filter(e => e.id != null).map(e => e.id) : [], curedIds = cured ? cured.zombie.rpl.filter(e => e.id != null && w0.byId[e.id] && !w0.byId[e.id].released).map(e => e.id) : []; /* Dec 4 2026: a pledge another zombie's Resurrection already used up (#166732 at 978,433) is gone before the gate, nothing to hand back */
const heldPts = held ? V.cemResInfo(w0, held, nb).points : 0, heldOk = held ? V.cemResInfo(w0, held, nb).pets.length + V.cemResInfo(w0, held, nb).gear.length : 0;
const feedTag = (k, c) => 'pet:' + k + ':' + b32(zid) + ':' + c;
/* UNLEASHED (Dec 5 2026, the real case: #156431's meal passed the check at the tip, then the Mythic meal sweep cured it before the meal
 * landed): while an unleash waits, the check before signing refuses meals, pledges and the Resurrection. A real waiting unleash if the chain
 * has one, else one added to this world for the check. */
{ V._setOneSacActivation(nb); const real = w0.pets.find(p => live(p) && V.mgPending(w0, p.id)), uz = real || fresh, M = w0.cem.mg, fake = !real && M ? { n: M.unleash.length + 1, block: T0, src: uz.owner, zombie: uz.id, mealAt: nb + 5, status: 'waiting', pool: [] } : null;
  if (fake) M.unleash.push(fake);
  const y = V.sendBlock(w0, { tag: 'pet:zr:' + b32(uz.id) + ':L1', amount: cost }, T0, { me: uz.owner }) || '', yr = V.sendBlock(w0, { tag: 'pet:rr:' + b32(uz.id) + ':L1', amount: cost }, T0, { me: uz.owner }) || '';
  ok(/is unleashed/.test(y) && /is unleashed/.test(yr), 'an unleashed zombie' + (real ? ' (#' + uz.id + ', on the chain)' : ' (#' + uz.id + ', unleash added here)') + ': meals and pledges are refused before signing (' + y + ')');
  if (fake) M.unleash.pop(); V._setOneSacActivation(null); }
w0 = null;

/* 1. gate off */
let w = run([row(me, feedTag('zr', 'L2'), nb, 2 * cost)], nb + 1), Z = w.byId[zid];
ok(Z.zombie.halo == null, 'gate off: a meal adds no halo points (replay unchanged)');
if (held) ok(w.byId[held.id].zombie.rpl.length === held.zombie.rpl.length, 'gate off: pledges stay held');
w = null;

/* 2-4. gate on */
V._setOneSacActivation(nb);
w = run([row(me, feedTag('zr', 'L2'), nb, 2 * cost), row(me, feedTag('rr', 'L1'), nb + 1, cost)], nb + 2); Z = w.byId[zid];
const ev = w.log.filter(e => e.block >= nb && e.petId === zid);
ok(ev.length >= 2 && ev.every(e => e.kind === 'zfeed'), 'zr and rr by count are the same sacrifice: ' + ev.map(e => e.msg).join(' | '));
ok(Z.zombie.halo === 99, 'halo bar = 3 Legendaries = 99 points (' + Z.zombie.halo + ')');
ok(Z.zombie.fedAt === nb + 1, 'the halo sacrifice refilled hunger too');
ok(V.cemResInfo(w, Z, nb + 2).points === 99 && Math.abs(V.cemResInfo(w, Z, nb + 2).chance - (0.05 + 0.6 * 0.99)) < 1e-4, 'odds in a straight line: 99 points = ' + V.cemResInfo(w, Z, nb + 2).chance);
/* Dec 20 2026: by 980,9xx all 4 of #218469's pledges are still valid, so nothing was lost while held and haloLost is 0. The rule still
 * holds (halo = held points + lost points, at most 100); lost points must be counted exactly when some pledge is no longer valid. */
if (held) { const h = w.byId[held.id]; const hl = w.log.filter(e => e.kind === 'halo' && e.petId === held.id).map(e => e.msg).join(' | '); console.log('     ' + hl);
  ok(h.zombie.rpl.length === 0 && h.zombie.halo === Math.min(100, heldPts + (h.zombie.haloLost || 0)) && ((h.zombie.haloLost || 0) > 0) === (heldOk < heldIds.length), 'pets lost while held (starved, taken by another Resurrection) count: ' + (h.zombie.haloLost || 0) + ' points; ' + 'gate: #' + held.id + ' pledges (' + heldOk + ' of ' + heldIds.length + ' still valid, ' + heldPts + ' points) became ' + h.zombie.halo + ' halo points');
  const used = heldIds.filter(id => w.byId[id] && w.byId[id].usedUp === 'halo of #' + held.id).length; ok(used <= heldOk, 'gate: ' + used + ' still-valid pledged pets used up (rarest first, only up to the bar)'); }
if (cured) { const c = w.byId[cured.id]; ok(c.zombie.rpl.length === 0 && curedIds.every(id => w.byId[id] && !w.byId[id].released), 'gate: cured #' + cured.id + ' handed all ' + curedIds.length + ' pledges back' + (function () { const bad = curedIds.filter(id => !(w.byId[id] && !w.byId[id].released)); return bad.length ? ' (not back: ' + bad.map(id => '#' + id + (w.byId[id] ? ' released ' + w.byId[id].released + ' used ' + w.byId[id].usedUp + ' dead ' + w.byId[id].dead : ' gone')).join(', ') + ')' : ''; })()); }
const nb2 = nb + 2, fill = { tag: feedTag('zr', 'L1'), amount: cost }, waste = { tag: feedTag('zr', 'L5'), amount: 5 * cost };
const fwhy = V.sendBlock(w, fill, nb + 1, { me });
ok(!fwhy, 'one more pet (fills the bar) passes the check before signing (' + (fwhy || 'ok') + ')');
/* SHARED BAR (Dec 5 2026): a meal and a pledge fill the same halo bar. A pledge sent while my meal to the same zombie still waits to confirm
 * used to pass the check on its own and be refused on chain. The check counts my waiting meals and pledges first, and agrees with the chain. */
{ const wa = run([row(me, feedTag('zr', 'L2'), nb, 2 * cost)], nb + 1), meal = feedTag('zr', 'L2'), pl = n => ({ tag: feedTag('rr', 'L' + n), amount: n * cost }); let gapN = 0;
  for (let n = 2; n <= 12 && !gapN; n++) if (!V.sendBlock(wa, pl(n), nb, { me }) && V.sendBlock(wa, pl(n), nb, { me, pending: [meal] })) gapN = n;
  ok(gapN > 0, 'halo ' + wa.byId[zid].zombie.halo + ' on #' + zid + ': a pledge that passes alone is refused while my meal of 2 Legendaries waits' + (gapN ? ' (' + gapN + ' Legendaries: ' + V.sendBlock(wa, pl(gapN), nb, { me, pending: [meal] }) + ')' : ''));
  if (gapN) { const base = [row(me, feedTag('zr', 'L2'), nb, 2 * cost), row(me, meal, nb + 1, 2 * cost)];
    const wr = run(base.concat([row(me, pl(gapN).tag, nb + 1, pl(gapN).amount)]), nb + 2), rr = wr.log.filter(e => e.block === nb + 1 && e.kind === 'rejected');
    ok(rr.length === 1 && /would add nothing/.test(rr[0].msg), 'and the chain refuses it when both land in one block: ' + (rr[0] ? rr[0].msg : 'not refused'));
    const r1 = row(me, pl(gapN - 1).tag, nb + 1, pl(gapN - 1).amount), wo = run(base.concat([r1]), nb + 2), ro = wo.log.filter(e => e.block === nb + 1 && e.kind === 'rejected');
    /* one pet fewer: the chain always takes a burn's first pet, even when the waiting meal already filled the bar ('halo +0'). The check
     * refuses a pledge whose every pet adds nothing after my waiting meals (paying for nothing), and lets through one that still adds.
     * 'halo +0' alone is not 'nothing': below its power ceiling the zombie still grows, so then the check may pass it. It must never
     * refuse a pledge the chain grows the halo with, and may only refuse a 'halo +0' one as adding nothing. */
    { const w1 = V.sendBlock(wa, pl(gapN - 1), nb, { me, pending: [meal] }), e1 = wo.log.find(e => e.tx === r1.tx_hash && e.kind !== 'rejected'), none = !!(e1 && /halo \+0\b/.test(e1.msg));
      ok(!ro.length && (none ? (!w1 || /would add nothing/.test(w1)) : !w1), 'one pet fewer: the chain takes it (' + (e1 ? e1.msg.slice(0, 80) : 'no row') + ') and the check ' + (none ? 'passes it or refuses it as adding nothing' : 'passes it') + ' (' + (w1 || 'ok') + ')'); } } }
w = null;
const w2 = run([row(me, feedTag('zr', 'L2'), nb, 2 * cost), row(me, feedTag('rr', 'L1'), nb + 1, cost), row(me, feedTag('zr', 'L1'), nb2, cost), row(me, feedTag('zr', 'L5'), nb2 + 1, 5 * cost)], nb2 + 2);
const Z2 = w2.byId[zid], rj = w2.log.filter(e => e.block === nb2 + 1 && e.kind === 'rejected');
ok(Z2.zombie.halo === 100, 'the bar stops at 100 (' + Z2.zombie.halo + ')');
/* Dec 6 2026 (PR 522 CI): the check before signing is asked about the SAME moment the chain judged: the world just before nb2 + 1, with the
 * bar-filling meal at nb2 already landed. It used to ask at nb + 1 (bar at 99), where the first of the 5 pets still adds a point, so it passed
 * while the chain (bar at 100) refused the burn once the zombie had no power left to gain. */
const wF = run([row(me, feedTag('zr', 'L2'), nb, 2 * cost), row(me, feedTag('rr', 'L1'), nb + 1, cost), row(me, feedTag('zr', 'L1'), nb2, cost)], nb2 + 1);
const wwhy2 = V.sendBlock(wF, waste, nb2, { me }); ok((wF.byId[zid].zombie || {}).halo === 100, 'before the 5 pets the bar is full (' + (wF.byId[zid].zombie || {}).halo + ')');
if (rj.length) { ok(/would add nothing/.test(rj[0].msg), 'a burn paying for pets that add nothing is rejected whole: ' + rj[0].msg); ok(!!wwhy2, 'and refused before signing (' + wwhy2 + ')'); }
else ok(!wwhy2, 'the zombie still had room to grow, so 5 more pets were accepted as power (keep ' + Z2.zombie.keep + '), and the check before signing let them through too (' + (wwhy2 || 'ok') + ')');

/* 5. odds */
const fake = (pts, mg) => V.cemResInfo({ byId: {}, items: {} }, { id: 1, owner: 'x', mgDead: mg ? {} : null, zombie: { halo: pts, rpl: [] } }, nb);
ok(fake(25).chance === 0.2 && fake(100).chance === 0.65 && fake(250).chance === 0.65 && fake(250).points === 100, 'odds: 25 = 20%, 100 = 65%, the bar never passes 100');
/* Dec 8 2026: from the odd-rules gate (979,185) a Mythic zombie's bar stops where its odds reach the top (V.haloTopPts(), 694), not at 700 */
const mTop = V.haloTopOn && V.haloTopOn(nb) ? V.haloTopPts() : 700;
ok(fake(66, 1).chance === 0.1675 && fake(mTop, 1).chance === 0.4 && fake(2000, 1).chance === 0.4 && fake(2000, 1).points === mTop && fake(2000, 1).full === mTop && fake(66, 1).min === 66, 'Mythic zombie keeps today\'s price: 66 = 16.75% (its minimum), ' + mTop + ' = 40%, the bar stops at ' + mTop);
console.log(fails ? fails + ' failed' : 'one-sacrifice: all passed'); process.exit(fails ? 1 : 0);
