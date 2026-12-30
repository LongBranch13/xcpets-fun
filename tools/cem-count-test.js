#!/usr/bin/env node
/* CEMETERY BY COUNT (Dec 2 2026, players: "usually it takes around 15 burns to max out" a seance, "the game attempts to consolidate all into
 * one burn and doesn't work", "doing like 30 burns to raise a Zombie is insane", "chewing through corn on fees").
 * Cause: cemetery run tags name pets by their place in the signer's whole discard list. The cemetery page never holds all of a big wallet's
 * pets, so the planner either fell back to id lists (3-4 pets a burn) or wrote a run over a half-loaded list that the check before signing
 * refused. From ACTIVATE_CEM_COUNT_BLOCK pet:sr / ar / zr / rr :TARGET:COUNTS names how many pets of each rarity, and the rules take them
 * ripe first, then lowest pet number.
 * Checks:
 *  1. parse: count tags read; bad counts / order / over CEM_COUNT_MAX are invalid; the old run tags read as before.
 *  2. a half-loaded wallet never gets a run plan (placesPartial), and still gets the one-burn count plan.
 *  3. real chain (api/boot.json, the wallet with the most discarded pets): a slider-style seance (Legendaries then Rares, ripe first) is one
 *     burn, passes the check before signing, and replayed at the next block raises the zombie with exactly those pets; a zombie meal and a
 *     Resurrection pledge by count likewise; a hand pick that is not the count order gets no count plan; a count above what the wallet has is
 *     refused before signing; with the gate off the count tags change nothing and are refused before signing.
 *   node --max-old-space-size=9000 tools/cem-count-test.js [--boot FILE] */
'use strict';
const LP = require('./lib/live-pick'); /* pets that hold for the whole test, not just the tip (Dec 3 2026) */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;

/* 1. parse */
const P = s => V.parseTag(s);
const t1 = P('pet:sr:23B:R20L34');
ok(t1.action === 'cemr' && t1.kind === 'seance' && t1.target === parseInt('23B', 32) && t1.cnt.join() === '0,0,20,34' && !t1.runs, 'pet:sr:23B:R20L34 = seance on #' + parseInt('23B', 32) + ', 20 Rares + 34 Legendaries');
ok(P('pet:zr:6KG1:C5').kind === 'zfeed' && P('pet:rr:6KG1:L1').kind === 'rpl' && P('pet:ar:6KG1:U3').kind === 'alt', 'zr / rr / ar count tags');
ok(['pet:sr:23B:L34R2', 'pet:sr:23B:L0', 'pet:sr:23B:L', 'pet:sr:23B:X3', 'pet:sr:23B:L01', 'pet:sr:23B:C2000L1', 'pet:sr:0:L1'].every(s => P(s).action !== 'cemr' || P(s).action === 'invalid'),
  'out of order, zero, no count, unknown letter, leading zero, over ' + V.CEM_COUNT_MAX + ' pets, pet 0: not a count tag');
ok(P('pet:sr:23B:I0:0ID').runs && P('pet:sr:23B:L:I0:0ID').tiers, 'the run tags read as before');

/* 3. real chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('c' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amt || 0) * 1e8) || 1, tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
/* Dec 29 2026: the chain is replayed with the rules file's own gates (the run's shared checkpoint) and this test's gate moves only after it;
 * moved before, the chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setCemCountActivation(null);
if (!V.cemRunsOn(nb) || !V.hdOn(nb)) { console.log('skip real chain: cemetery runs or on-chain discard not open at ' + nb); process.exit(fails ? 1 : 0); }
const hdN = {}; w0.pets.forEach(p => { if (p.hd && p.hd === p.owner && !p.dead && !p.released && !V.isZ(p)) hdN[p.owner] = (hdN[p.owner] || 0) + 1; });
const who = Object.keys(hdN).sort((x, y) => hdN[y] - hdN[x])[0];
const grave = w0.pets.find(p => LP.graveLasts(V, w0, p, LP.until(nb)) && p.dead && !p.released && !p.community && !V.isZ(p) && !(w0.cem && w0.cem.altars && w0.cem.altars[p.id] && w0.cem.altars[p.id].status === 'open') && !V.cemGraveWhy(w0, p, who, nb));
const zomb = w0.pets.find(p => p.owner === who && V.isZ(p) && !p.dead && LP.lasts(V, p, LP.until(nb)) && p.zombie && !p.zombie.end && !p.zombie.mfed && !V.mgPending(w0, p.id) && !(V.isMythicZ && V.isMythicZ(p))); /* not unleashed: a waiting Mythic meal cures it (the check before signing refuses that) */
console.log('wallet ' + who.slice(0, 10) + '... ' + hdN[who] + ' discarded on chain; grave #' + (grave && grave.id) + '; zombie #' + (zomb && zomb.id));
const want = ids => V.pickWant(ids);
const by = V.cemCountPick(w0, who, grave.id, nb), slider = (k, n) => by[k].slice(0, n).map(p => p.id);
ok(by[3].length >= 10 && by[2].length >= 10, 'the wallet has 10+ offerable Legendaries and Rares (' + by.map(L => L.length).join(' / ') + ' by rarity)');
const pick = slider(3, 40).concat(slider(2, 12));

/* 2. half-loaded wallet */
V._setCemCountActivation(nb);
const wp = Object.create(w0); wp._pages = { got: 3, pages: 50, n: 1200 };
ok(V.placesPartial(wp) && !V.placesPartial(w0), 'placesPartial: a page holding 3 of 50 owner pages is partial, a full world is not');
ok(V.cemRunsPlan(wp, 'seance', grave.id, pick, who, nb) === null, 'a half-loaded wallet never gets a run plan (it named other pets and the check refused it)');
const cpart = V.cemCountPlan(wp, 'seance', grave.id, pick, who, nb);
ok(cpart && cpart.length === 1, 'a half-loaded wallet still gets the one-burn count plan');

/* 3a. seance by count */
V._setCemCountActivation(null);
ok(V.cemCountPlan(w0, 'seance', grave.id, pick, who, nb) === null, 'gate off: no count plan');
V._setCemCountActivation(nb);
const sp = V.cemCountPlan(w0, 'seance', grave.id, pick, who, nb), old = V.cemRunsPlan(w0, 'seance', grave.id, pick, who, nb);
console.log('     seance of ' + pick.length + ' pets: ' + (sp ? sp.map(q => q.tag + ' ' + q.amount).join(', ') : 'none') + ' (run form ' + (old ? old.length : '-') + ' burns)');
ok(sp && sp.length === 1 && /^pet:sr:[0-9A-V]+:R12L40$/.test(sp[0].tag), 'slider seance (40 Legendaries + 12 Rares) = one burn pet:sr:G:R12L40');
ok(sp && want(sp[0].ids) === want(pick), 'the count plan names exactly the picked pets');
ok(sp && sp[0].amount === V.cemRunsCost(w0, 'seance', pick.length, nb), 'priced per pet like every run burn (raise + 52 x pledge)');
ok(sp && !V.sendBlock(w0, sp[0], tip, { me: who }), 'passes the check before signing' + (sp ? ' (' + (V.sendBlock(w0, sp[0], tip, { me: who }) || 'ok') + ')' : ''));
const hand = pick.slice(1).concat([by[3][45].id]);
ok(V.cemCountPlan(w0, 'seance', grave.id, hand, who, nb) === null, 'a hand pick that is not the count order gets no count plan (picked = named)');
const few = Object.keys(hdN).map(o => [o, V.cemCountPick(w0, o, grave.id, nb)]).filter(x => x[1].some(L => L.length > 0 && L.length < 500))[0];
if (few) { const k = few[1].findIndex(L => L.length > 0 && L.length < 500), big = { tag: 'pet:sr:' + grave.id.toString(32).toUpperCase() + ':' + 'CURL'[k] + (few[1][k].length + 1), amount: 1e6 }, y = V.sendBlock(w0, big, tip, { me: few[0] }) || '';
  ok(/^only \d+ of the \d+ /.test(y), 'asking for more pets of a rarity than the wallet has is refused before signing: ' + y); }
V._setCemCountActivation(null);
ok(/open at block|not open yet/.test(V.sendBlock(w0, sp[0], tip, { me: who }) || ''), 'gate off: the check before signing refuses a count tag');
const wOff = run([row(who, sp[0].tag, nb, sp[0].amount)], nb);
ok(pick.every(id => !wOff.byId[id].released) && !(wOff.byId[grave.id].zombie), 'gate off: replaying the count tag changes nothing (no pet used, no zombie)');
V._setCemCountActivation(nb);
const sr = row(who, sp[0].tag, nb, sp[0].amount), wOn = run([sr], nb + 1), e = wOn.log.find(x => x.tx === sr.tx_hash);
/* the chain itself can retire a pet of this wallet in these blocks (gone from the world; TypeError at tip 981,932, Dec 28 2026): compare with the same blocks without our burn */
const gone = (w, id) => !w.byId[id] || !!w.byId[id].released, wNone = run([], nb + 1);
const used = w0.pets.filter(p => p.owner === who && !p.released && gone(wOn, p.id) && !gone(wNone, p.id)).map(p => p.id);
ok(e && e.kind === 'raise' && V.isZ(wOn.byId[grave.id]), 'gate on: replayed at the next block, #' + grave.id + ' rises (' + (e && e.msg) + ')');
ok(want(used) === want(pick), 'gate on: exactly the ' + pick.length + ' picked pets are used up (' + used.length + ')');

/* 3b. zombie meal + Resurrection pledge by count */
if (!zomb) console.log('skip zombie meal: the wallet has no living zombie');
else { const bz = V.cemCountPick(w0, who, zomb.id, nb), nC = Math.min(30, bz[0].length), nU = Math.min(5, bz[1].length), meal = bz[0].slice(0, nC).map(p => p.id).concat(bz[1].slice(0, nU).map(p => p.id)); /* up to 30 Commons + 5 Uncommons: the wallet's own count burns on the chain eat its Commons */
  /* ONE SACRIFICE (ACTIVATE_ONE_SAC_BLOCK 978,830, live): a Resurrection pledge (rr) is a sacrifice like a meal and the halo bar stops at
   * oneSacFull (100 points; a Legendary is 33), so 20 Legendaries would be refused as paying for nothing. From that gate the count burn
   * pledges just enough Legendaries to fill the bar. Before it, the old held-pledge rule (20 Legendaries held for the Resurrection). */
  const sac = V.oneSacOn(nb), h0 = (zomb.zombie && zomb.zombie.halo) || 0, nL = sac ? Math.max(1, Math.ceil((V.oneSacFull(zomb) - h0) / 33)) : 20;
  const zp = V.cemCountPlan(w0, 'zfeed', zomb.id, meal, who, nb), bzr = V.cemCountPick(w0, who, zomb.id, nb, 'rpl'), rp = V.cemCountPlan(w0, 'rpl', zomb.id, bzr[3].slice(0, nL).map(p => p.id), who, nb); /* the pledge's own order (ripe pets last) */
  ok(nC + nU >= 2 && zp && zp.length === 1 && new RegExp(':' + (nC ? 'C' + nC : '') + (nU ? 'U' + nU : '') + '$').test(zp[0].tag) && !V.sendBlock(w0, zp[0], tip, { me: who }), 'zombie meal of ' + nC + ' Commons + ' + nU + ' Uncommons = one burn ' + (zp && zp[0].tag) + ', passes the check');
  ok(rp && rp.length === 1 && new RegExp('^pet:rr:.*:L' + nL + '$').test(rp[0].tag) && !V.sendBlock(w0, rp[0], tip, { me: who }), 'Resurrection pledge of ' + nL + ' Legendaries' + (sac ? ' (fills the halo bar from ' + h0 + ')' : '') + ' = one burn ' + (rp && rp[0].tag) + ', passes the check');
  if (sac) { const r20 = V.cemCountPlan(w0, 'rpl', zomb.id, bzr[3].slice(0, 20).map(p => p.id), who, nb), y20 = r20 && r20[0] ? V.sendBlock(w0, r20[0], tip, { me: who }) : 'no plan';
    ok(nL >= 20 || !!y20, '20 Legendaries past a full halo bar are refused before signing (' + y20 + ')');
    /* the planners and the check before signing agree (Dec 5 2026, Ark thread: the planner offered L5 / L10 / L20 that the check refused) */
    const agree = [nL + 1, 10, 20].filter(k => k <= bzr[3].length).map(k => { const ids = bzr[3].slice(0, k).map(p => p.id), cp = V.cemCountPlan(w0, 'rpl', zomb.id, ids, who, nb), rp2 = V.cemRunsPlan(w0, 'rpl', zomb.id, ids, who, nb);
      const y = cp ? V.sendBlock(w0, cp[0], tip, { me: who }) : null, yr = rp2 ? rp2.map(q => V.sendBlock(w0, q, tip, { me: who })).filter(Boolean)[0] || null : null;
      return { k, cp: !!cp, rp: !!rp2, ok: !y && !yr }; });
    ok(agree.every(a => a.ok), 'every Legendary pledge the planners offer passes the check before signing: ' + agree.map(a => 'L' + a.k + (a.cp ? ' offered' : ' not offered')).join(', ')); }
  const zr = row(who, zp[0].tag, nb, zp[0].amount), rr = row(who, rp[0].tag, nb, rp[0].amount), wz = run(sac ? [rr] : [zr, rr], nb);
  if (sac) { const wm = run([zr], nb), em = wm.log.find(x => x.tx === zr.tx_hash), eaten = meal.filter(id => wm.byId[id].released);
    ok(em && em.kind === 'zfeed' && eaten.length === meal.length, 'replayed: the zombie eats exactly the ' + meal.length + ' pets (' + (em && em.msg.slice(0, 60)) + ')'); }
  else { const ez = wz.log.find(x => x.tx === zr.tx_hash), eaten = meal.filter(id => wz.byId[id].released);
    ok(ez && ez.kind === 'zfeed' && eaten.length === meal.length, 'replayed: the zombie eats exactly the ' + meal.length + ' pets (' + (ez && ez.msg.slice(0, 60)) + ')'); }
  const er = wz.log.find(x => x.tx === rr.tx_hash);
  if (sac) ok(er && er.kind === 'zfeed' && rp[0].ids.every(id => wz.byId[id].released) && wz.byId[zomb.id].zombie.halo === Math.min(V.oneSacFull(zomb), h0 + 33 * nL), 'replayed: the ' + nL + ' Legendaries are sacrificed and the halo bar reads ' + (wz.byId[zomb.id].zombie.halo) + ' (' + (er && er.msg) + ')');
  else ok(er && er.kind === 'rpl' && want(wz.byId[zomb.id].zombie.rpl.slice(-20).map(x => x.id)) === want(rp[0].ids), 'replayed: the 20 Legendaries are pledged to the Resurrection (' + (er && er.msg) + ')');
  const after = V.cemCountPick(wz, who, grave.id, nb + 1)[3].map(p => p.id);
  ok(rp[0].ids.every(id => after.indexOf(id) < 0), 'a pet ' + (sac ? 'sacrificed' : 'held for a Resurrection') + ' is never taken by a later count burn'); }
V._setCemCountActivation(null);
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
