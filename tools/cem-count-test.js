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
V._setCemCountActivation(null);
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
if (!V.cemRunsOn(nb) || !V.hdOn(nb)) { console.log('skip real chain: cemetery runs or on-chain discard not open at ' + nb); process.exit(fails ? 1 : 0); }
const hdN = {}; w0.pets.forEach(p => { if (p.hd && p.hd === p.owner && !p.dead && !p.released && !V.isZ(p)) hdN[p.owner] = (hdN[p.owner] || 0) + 1; });
const who = Object.keys(hdN).sort((x, y) => hdN[y] - hdN[x])[0];
const grave = w0.pets.find(p => LP.graveLasts(V, w0, p, LP.until(nb)) && p.dead && !p.released && !p.community && !V.isZ(p) && !(w0.cem && w0.cem.altars && w0.cem.altars[p.id] && w0.cem.altars[p.id].status === 'open') && !V.cemGraveWhy(w0, p, who, nb));
/* a zombie a 20-Legendary Resurrection pledge still adds to (Dec 5 2026, main-red 547: the first zombie found had reached its halo bar and
 * power ceiling, so the check rightly refused the pledge: 'would add nothing') */
V._setCemCountActivation(nb);
const rplFor = z => V.cemCountPlan(w0, 'rpl', z.id, V.cemCountPick(w0, who, z.id, nb, 'rpl')[3].slice(0, 20).map(p => p.id), who, nb);
const zomb = w0.pets.find(p => p.owner === who && V.isZ(p) && !p.dead && LP.lasts(V, p, LP.until(nb)) && p.zombie && !p.zombie.end && !p.zombie.mfed && !(V.isMythicZ && V.isMythicZ(p)) && (() => { const q = rplFor(p); return q && q.length === 1 && !V.sendBlock(w0, q[0], tip, { me: who }); })());
V._setCemCountActivation(null);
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
const used = w0.pets.filter(p => p.owner === who && !p.released && wOn.byId[p.id].released).map(p => p.id);
ok(e && e.kind === 'raise' && V.isZ(wOn.byId[grave.id]), 'gate on: replayed at the next block, #' + grave.id + ' rises (' + (e && e.msg) + ')');
ok(want(used) === want(pick), 'gate on: exactly the ' + pick.length + ' picked pets are used up (' + used.length + ')');

/* 3b. zombie meal + Resurrection pledge by count. On the wallet's own living zombie a 20-Legendary pledge still adds to; when it has none
 * (Dec 5 2026, main-red 547: its zombies had reached their halo bar and power ceiling, so the check rightly refused the pledge), on the
 * zombie that 3a just raised (#grave), one block later. Never skipped. */
{ const fresh = !zomb, WB = fresh ? wOn : w0, BB = fresh ? nb + 2 : nb, TB = fresh ? nb + 1 : tip, zid = fresh ? grave.id : zomb.id, pre = fresh ? [sr] : [];
  console.log('     zombie for the meal + pledge: #' + zid + (fresh ? ' (raised by 3a; the wallet has no zombie a pledge still adds to)' : ''));
  const bz = V.cemCountPick(WB, who, zid, BB), meal = bz[0].slice(0, 30).map(p => p.id).concat(bz[1].slice(0, 5).map(p => p.id));
  const zp = V.cemCountPlan(WB, 'zfeed', zid, meal, who, BB);
  /* the pledge's own order (ripe LAST); as many Legendaries (up to 20) as still add to the halo bar: past it the check rightly says 'pick fewer' */
  const legs = V.cemCountPick(WB, who, zid, BB, 'rpl')[3], rplN = n => V.cemCountPlan(WB, 'rpl', zid, legs.slice(0, n).map(p => p.id), who, BB);
  let nL = Math.min(20, legs.length); while (nL > 2) { const q = rplN(nL); if (q && q[0] && !V.sendBlock(WB, q[0], TB, { me: who })) break; nL--; }
  const rp = rplN(nL), zy = zp && zp[0] && V.sendBlock(WB, zp[0], TB, { me: who }), ry = rp && rp[0] && V.sendBlock(WB, rp[0], TB, { me: who });
  ok(zp && zp.length === 1 && /:C30U5$/.test(zp[0].tag) && !zy, 'zombie meal of 30 Commons + 5 Uncommons = one burn ' + (zp && zp[0].tag) + ', passes the check' + (zy ? ' (' + zy + ')' : ''));
  ok(rp && rp.length === 1 && new RegExp('^pet:rr:.*:L' + nL + '$').test(rp[0].tag) && !ry, 'Resurrection pledge of ' + nL + ' Legendaries = one burn ' + (rp && rp[0].tag) + ', passes the check' + (ry ? ' (' + ry + ')' : ''));
  if (zp && rp) {
    /* each on its own replay: both add halo points, and either one can fill a fresh zombie's bar, after which the other rightly adds nothing */
    const zr = row(who, zp[0].tag, BB, zp[0].amount), rr = row(who, rp[0].tag, BB, rp[0].amount), wm = run(pre.concat([zr]), BB + 1), wz = run(pre.concat([rr]), BB + 1);
    const ez = wm.log.find(x => x.tx === zr.tx_hash), er = wz.log.find(x => x.tx === rr.tx_hash), eaten = meal.filter(id => wm.byId[id].released);
    ok(ez && ez.kind === 'zfeed' && eaten.length === meal.length, 'replayed: the zombie eats exactly the 35 pets (' + (ez && ez.msg.slice(0, 60)) + ')');
    /* from ACTIVATE_ONE_SAC_BLOCK (978,830) a pledge is the one Sacrifice: the zombie eats the pets at once (no held list); before it they wait in zombie.rpl */
    const one = V.oneSacOn(BB), took = one ? rp[0].ids.every(id => wz.byId[id].released) : want(wz.byId[zid].zombie.rpl.slice(-nL).map(x => x.id)) === want(rp[0].ids);
    ok(er && er.kind === (one ? 'zfeed' : 'rpl') && took, 'replayed: the ' + nL + ' Legendaries ' + (one ? 'are sacrificed to' : 'are pledged to the Resurrection of') + ' the zombie (' + (er && er.msg) + ')');
    const g2 = wz.pets.find(p => p.dead && !p.released && !p.community && !V.isZ(p) && p.id !== grave.id && !V.cemGraveWhy(wz, p, who, BB + 1)) || grave;
    const after = V.cemCountPick(wz, who, g2.id, BB + 1)[3].map(p => p.id);
    ok(rp[0].ids.every(id => after.indexOf(id) < 0), 'a pet given to a zombie (held for its Resurrection, or eaten) is never taken by a later count burn'); } }
V._setCemCountActivation(null);
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
