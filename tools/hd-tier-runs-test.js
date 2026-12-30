#!/usr/bin/env node
/* DISCARD RUNS INSIDE RARITIES (Dec 1 2026, Arvik: "In order to use meat grinder, have to make discards permanent. Says 71 different tx").
 * A pet:hd runs tag names stretches of places in the signer's whole list, in 24 characters. 'Keep Rare & Legendary' leaves a kept pet every
 * few places, so Arvik's Commons + Uncommons needed 71 burns. From ACTIVATE_HD_TIER_RUNS_BLOCK, pet:hd:T:AA:BODY / pet:hd:TX:AA:BODY count
 * places in the list of only the rarities T (C, U, R, L), and hdPlan uses them only when that takes fewer burns.
 * Checks:
 *  1. parse: the new tags read as tier runs; T must be 1-3 rarities in order; before the gate they are unknown (replay + pre-sign check).
 *  2. small world: hdIdsOf counts places inside the rarities; X = all of them except the named places.
 *  4. cemetery runs (zombie meal, altar, seance, Resurrection pledge) count places in the discard list from the gate: a 500-pet meal of
 *     discarded pets is a few run burns instead of ~167 list burns, passes the pre-sign check and is eaten exactly as picked.
 *  3. real chain (api/boot.json, Arvik's wallet or the biggest mixed wallet), for 'keep Rare & Legendary', a 70%-reviewed version of it, a
 *     scattered pick and an add back: every plan passes the pre-sign check (picked = named), the plans name every picked pet exactly once,
 *     never more burns than before, and replaying the burns at the next block discards (adds back) exactly the picked pets, nothing else.
 *   node --max-old-space-size=9000 tools/hd-tier-runs-test.js [--boot FILE] */
'use strict';
const LP = require('./lib/live-pick'); /* pets that hold for the whole test, not just the tip (Dec 3 2026) */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const GATE = V.ACTIVATE_HD_TIER_RUNS_BLOCK;

/* 1. parse */
const P = s => V.parseTag(s);
ok(typeof GATE === 'number' && GATE > 978354, 'gate ACTIVATE_HD_TIER_RUNS_BLOCK = ' + GATE + ' (after block 978,354, when this was written)');
const t1 = P('pet:hd:CU:0A:0H4');
ok(t1.action === 'hd' && t1.mode === 0 && t1.a === 10 && t1.tiers.join() === '0,1' && t1.runs.join() === '0,20', 'pet:hd:CU:0A:0H4 = runs 0,20 in the Commons + Uncommons list');
const t2 = P('pet:hu:RLX:0A:12');
ok(t2.action === 'hu' && t2.mode === 1 && t2.tiers.join() === '2,3', 'pet:hu:RLX = add back every Rare + Legendary except the named places');
ok(['pet:hd:UC:0A:12', 'pet:hd:CURL:0A:12', 'pet:hd:X:0A:12', 'pet:hd:CC:0A:12', 'pet:hd:C:0A:1', 'pet:hd:C:0A:10'].every(s => P(s).action === 'invalid'),
  'out of order, all four, none, twice, odd or zero-length runs: invalid');
ok(P('pet:hd:0A:12').tiers === undefined && P('pet:hd:1:0A:12').mode === 1 && P('pet:hd:C').filter === 'c', 'the old discard tags read as before');

/* 2. small world */
const me = 'me', mk = (id, tier, o) => Object.assign({ id, owner: me, tier, hatchBlock: 1, lastFed: 1, stage: 1 }, o || {});
const sw = { tip: 100, pets: [mk(1, 0), mk(2, 2), mk(3, 1), mk(4, 3), mk(5, 0), mk(6, 2), mk(7, 1), mk(8, 0)] };
sw.byId = {}; sw.pets.forEach(p => { sw.byId[p.id] = p; });
V._setOnchainDiscardActivation(1); /* small world at block 101 */
const ids = (s, b) => V.hdIdsOf(sw, me, P(s), b).join(); /* anchor 34 = block 100 (base 32) */
ok(ids('pet:hd:CU:34:13', 101) === '3,5,7', 'Commons + Uncommons list (1,3,5,7,8): places 1-3 skip 1 = #3,#5,#7');
ok(ids('pet:hd:CUX:34:13', 101) === '1,8', 'CUX = the rest of that list (#1,#8), never a Rare or Legendary');
ok(ids('pet:hd:RL:34:02', 101) === '2,4', 'Rares + Legendaries list');
V._setOnchainDiscardActivation(V.ACTIVATE_ONCHAIN_DISCARD_BLOCK);

/* 3. real chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b) => ({ tx_index: tx++, tx_hash: ('e' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: 1, tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
/* the shared checkpoint first (the rule has been live since 978,412, so switching it off for the past gave this test its own replay of every block since,
 * 600 s on a slow CI machine Dec 28 2026), then the rule goes off for the test's own blocks */
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setHdTierRunsActivation(null);
if (!V.hdOn(nb)) { console.log('skip real chain: on-chain discard is not open at ' + nb); process.exit(fails ? 1 : 0); }
const ARVIK = '15dx2KbwKxppVjJYvXrK6pCwnQeqat71ZA';
const place = o => V.hdPlaceList(w0, o, tip, nb);
/* Dec 7 2026 (CI red: Arvik's wallet still had 20+ of each rarity not discarded, but almost all were starving, so the picks held 2 Commons
 * and no Uncommon to add back): count only pets that last through the add back (LP.lasts), the same filter the picks use below */
const lastsTo = LP.until(nb, 2);
const mixed = o => { const L = place(o), t = [0, 0, 0, 0]; L.forEach(p => { if (!p.hd && (p.tier | 0) < 4 && LP.lasts(V, w0.byId[p.id] || p, lastsTo)) t[p.tier | 0]++; }); return L.length >= 800 && t.every(n => n >= 20); };
let who = mixed(ARVIK) ? ARVIK : null;
if (!who) { const n = {}; w0.pets.forEach(p => { if (p.owner && !p.dead && !p.released && !p.community) n[p.owner] = (n[p.owner] || 0) + 1; });
  who = Object.keys(n).filter(o => n[o] >= 800 && n[o] <= 20000).sort((a, b) => n[a] - n[b]).find(mixed); }
if (!who) { console.log('skip real chain: no wallet with 800+ pets of every rarity'); process.exit(fails ? 1 : 0); }
const L = place(who), onSale = new Set(V.hdPlan(w0, who, L.map(p => p.id), nb).left.filter(x => x.why === 'listed for sale').map(x => x.id)); /* one plan, not one per pet (CI timeout) */
console.log('wallet ' + who.slice(0, 10) + '... at block ' + tip + ': ' + L.length + ' pets in its discard list, ' + L.filter(p => p.hd === who).length + ' already discarded on chain');
/* picks must stay usable through the add back at nb + 1 (Dec 4 2026: a picked pet that starved or changed between the tip and the
 * burns' blocks left the add back one pet off, 295 of 294); LP.lasts = alive and not starving by then */
const free = L.filter(p => p.hd !== who && !onSale.has(p.id) && LP.lasts(V, w0.byId[p.id] || p, lastsTo));
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const blocks = {}; free.forEach(p => { if (!(p.hatchBlock in blocks)) blocks[p.hatchBlock] = rnd() < 0.7; });
const picks = {
  'keep Rare & Legendary': free.filter(p => (p.tier | 0) < 2),
  'keep Rare & Legendary in 70% of hatches': free.filter(p => (p.tier | 0) < 2 && blocks[p.hatchBlock]),
  'scattered 60%': free.filter(() => rnd() < 0.6) };
const plan = (ids, gate, o, b) => { V._setHdTierRunsActivation(gate); const r = V.hdPlan(w0, who, ids, b || nb, o); V._setHdTierRunsActivation(null); return r; };
const want = ids => V.pickWant(ids);
function exact(name, ids, pl, restore) {
  const all = [].concat(...pl.plans.map(q => q.petIds)), why = pl.plans.map(q => { V._setHdTierRunsActivation(nb); const y = V.sendBlock(w0, q, tip, { me: who }); V._setHdTierRunsActivation(null); return y; }).filter(Boolean);
  ok(pl.ok && pl.exact, name + ': exact plan (' + (pl.why || 'no note') + ')');
  ok(!why.length, name + ': every burn passes the pre-sign check' + (why.length ? ' (' + why[0] + ')' : ''));
  ok(all.length === new Set(all).size && want(all) === want(ids), name + ': the burns name every picked pet exactly once (' + all.length + ' of ' + ids.length + ')'); }
const sent = {};
Object.keys(picks).forEach(k => { const ids = picks[k].map(p => p.id), old = plan(ids, null), neu = plan(ids, nb);
  console.log('     ' + k + ': ' + ids.length + ' pets, ' + old.plans.length + ' burns before, ' + neu.plans.length + ' burns now');
  exact(k, ids, neu, false);
  ok(neu.plans.length <= old.plans.length, k + ': never more burns than before (' + neu.plans.length + ' <= ' + old.plans.length + ')');
  if (k !== 'scattered 60%') ok(neu.plans.length <= 3, k + ': at most 3 burns (' + neu.plans.length + ', was ' + old.plans.length + ')');
  if (k === 'scattered 60%' && neu.plans.length === old.plans.length) ok(neu.plans.every((q, i) => q.tag === old.plans[i].tag), k + ': no gain -> the very same burns as before');
  sent[k] = { ids, neu }; });
ok(Object.keys(sent).some(k => sent[k].neu.plans.some(q => P(q.tag).tiers)), 'the new tier-run tags are really used');
const hdOf = w => { const o = {}; w.pets.forEach(p => { if (p.hd) o[p.id] = p.hd; }); return o; };
/* Dec 4 2026 (CI at block 978,729): a later world can drop another wallet's released pet (#208438, released at 977,706, discarded) in a
 * time sweep. That is not a discard change: a pet the later world no longer holds counts only when it is the test wallet's. */
const diff = (a, b, wb) => { const s = new Set(Object.keys(a).concat(Object.keys(b))), d = []; s.forEach(id => { if (wb && !wb.byId[id] && !(w0.byId[id] && w0.byId[id].owner === who)) return; if (a[id] !== b[id]) d.push(+id); }); return d.sort((x, y) => x - y); };
const base = hdOf(w0);
/* gate off: the tier tags change nothing and the check refuses them */
const k1 = 'keep Rare & Legendary in 70% of hatches', tierQ = sent[k1].neu.plans.filter(q => P(q.tag).tiers);
if (tierQ.length) {
  ok(tierQ.every(q => /open at block|not open yet/.test(V.sendBlock(w0, q, tip, { me: who }) || '')), 'gate off: the pre-sign check refuses a tier-run tag');
  const wOff = run(tierQ.map(q => row(who, q.tag, nb)), nb); ok(diff(hdOf(run([], nb)), hdOf(wOff)).length === 0, 'gate off: replaying the tier-run tags changes no discard'); }
/* gate on: each pick replayed at the next block discards exactly the picked pets */
V._setHdTierRunsActivation(nb);
let wD = null; /* the 70% discard world is reused for the add back (one fork fewer) */
const baseN = hdOf(run([], nb)); /* the same blocks with none of our burns: a pet the chain itself changes at nb (dies, leaves by tier) is not ours (CI went red at 295 of 294, Dec 4 2026) */
['keep Rare & Legendary', k1].forEach(k => { const s = sent[k], wOn = run(s.neu.plans.map(q => row(who, q.tag, nb)), nb), d = diff(baseN, hdOf(wOn)); if (k === k1) wD = wOn;
  ok(want(d) === want(s.ids), k + ': replay at the next block discards exactly the ' + s.ids.length + ' picked pets (changed ' + d.length + ')'); });
/* add back: after the 70% discard, add back its Uncommons (scattered among discarded Commons) */
const s1 = sent[k1];
const back = s1.ids.filter(id => (wD.byId[id].tier | 0) === 1), save = w0; w0 = wD;
const bo = plan(back, null, { restore: true }, nb + 1), bn = plan(back, nb, { restore: true }, nb + 1);
w0 = save;
console.log('     add back ' + back.length + ' Uncommons: ' + bo.plans.length + ' burns before, ' + bn.plans.length + ' burns now');
ok(bn.ok && bn.exact && bn.plans.length <= bo.plans.length && bn.plans.every(q => /^pet:hu:/.test(q.tag)), 'add back: exact pet:hu plan, never more burns than before');
V._setHdTierRunsActivation(nb);
const baseB = hdOf(run([], nb + 1)), wB = run(s1.neu.plans.map(q => row(who, q.tag, nb)).concat(bn.plans.map(q => row(who, q.tag, nb + 1))), nb + 1), dB = diff(baseB, hdOf(wB));
const left = s1.ids.filter(id => back.indexOf(id) < 0);
const extra = dB.filter(id => left.indexOf(id) < 0), miss = left.filter(id => dB.indexOf(id) < 0);
ok(want(dB) === want(left), 'add back: after both burns exactly the picked Commons stay discarded (' + dB.length + ' of ' + left.length + ')' +
  (extra.length || miss.length ? ' extra ' + extra.slice(0, 5).map(id => '#' + id + ' tier ' + (wB.byId[id] || {}).tier + ' hd ' + (wB.byId[id] || {}).hd + ' dead ' + !!(wB.byId[id] || {}).dead + ' was ' + base[id]).join(', ') + ' missing ' + miss.slice(0, 5).join(',') : ''));

/* 4. cemetery runs name discarded pets: before the gate no offering of discarded pets can be named by runs (the list form, 3-4 pets a burn);
 *    from the gate a big offering is a few run burns, passes the pre-sign check and is used up exactly as picked when replayed. */
/* Dec 29 2026 (CI red at 982,205: 'the 0 pets'): count only the discards a meal can really use (they last until it lands and the altar takes them), the same filter
 * the offering below uses. The biggest discard pile can be all starving. */
const hdN = {}; w0.pets.forEach(p => { if (p.hd && p.hd === p.owner && !p.dead && !p.released && !V.isZ(p) && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && !V.cemOfferWhy(w0, p, p.owner, nb)) hdN[p.owner] = (hdN[p.owner] || 0) + 1; });
const zAll = o => w0.pets.filter(p => p.owner === o && V.isZ(p) && !p.dead && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && !(p.zombie && p.zombie.end) && !p.zombie.mfed && !(V.isMythicZ && V.isMythicZ(p)));
/* Dec 5 2026: a zombie whose halo bar is full and who sits at its power ceiling refuses every meal ('would add nothing'), and the first
 * living zombie of the wallet had reached that, so two checks went red with no code change. Take the first zombie a small meal of the
 * wallet's discards can still feed (the rules' own pre-sign check decides; gate on for the probe, restored after). */
const zOf = o => { const L = zAll(o); if (L.length < 2) return L[0]; V._setHdTierRunsActivation(nb);
  const food = w0.pets.filter(p => p.owner === o && p.hd === o && !p.dead && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && !p.released && !V.isZ(p) && !V.cemOfferWhy(w0, p, o, nb)).slice(0, 3).map(p => p.id);
  const z = L.find(Z => { const q = V.cemRunsPlan(w0, 'zfeed', Z.id, food.filter(id => id !== Z.id), o, nb); return q && q.length && !V.sendBlock(w0, q[0], tip, { me: o }); }) || L[0];
  V._setHdTierRunsActivation(null); return z; };
/* the pre-sign check used to let a meal for a Mythic-fed (cured) zombie through; the rules reject it and the XCPETS are lost */
const cured = w0.pets.find(p => V.isZ(p) && !p.dead && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && p.zombie && !p.zombie.end && p.zombie.mfed && p.owner);
if (cured) { const food = w0.pets.find(p => p.owner === cured.owner && p.hd === cured.owner && !p.dead && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && !p.released && !V.isZ(p) && !V.cemOfferWhy(w0, p, cured.owner, nb));
  if (food) { const q = V.cemPlan(w0, 'zfeed', cured.id, [food.id], nb); ok(/cured forever/.test(V.sendBlock(w0, q, tip, { me: cured.owner }) || ''), 'a meal for Mythic-fed zombie #' + cured.id + ' is refused before signing'); } }
const cw = Object.keys(hdN).filter(o => hdN[o] >= 30 && zOf(o)).sort((x, y) => hdN[y] - hdN[x])[0];
if (!cw) console.log('skip cemetery: no wallet with 30+ usable discarded pets and a living zombie');
else { const z = zOf(cw), tier = p => p.tier | 0;
  const offer = w0.pets.filter(p => p.owner === cw && p.hd === cw && !p.dead && LP.lasts(V, p, LP.until(nb, V.FEED_LAND_BLOCKS)) && !p.released && !V.isZ(p) && p.id !== z.id && !V.cemOfferWhy(w0, p, cw, nb))
    .sort((x, y) => tier(x) - tier(y) || (x.stage | 0) - (y.stage | 0) || x.id - y.id); /* the sacrifice sheet's order (js/v2-cem-sacrifice.js) */
  /* Dec 5 2026: a zombie near its halo cap and power ceiling refuses a meal that would overfill it ('would add nothing ... pick fewer pets'),
   * so the meal steps down from 500 until the rules' own pre-sign check takes every run burn (gate on for the probe only) */
  const fits = ids => { V._setHdTierRunsActivation(nb); const q = V.cemRunsPlan(w0, 'zfeed', z.id, ids, cw, nb), pend = [];
    const okAll = !!(q && q.length) && q.every(b => { const y = V.sendBlock(w0, b, tip, { me: cw, pending: pend.slice() }); pend.push(b.tag); return !y; }); V._setHdTierRunsActivation(null); return okAll; };
  let pick = []; for (const n of [500, 250, 120, 60, 30]) { pick = offer.slice(0, n).map(p => p.id).sort((x, y) => x - y); if (fits(pick)) break; }
  console.log('cemetery: wallet ' + cw.slice(0, 10) + '... ' + hdN[cw] + ' usable discards, zombie #' + z.id + ', meal of ' + pick.length + ' (the ' + pick.length + ' lowest-rarity discards)');
  V._setHdTierRunsActivation(null); const before = V.cemRunsPlan(w0, 'zfeed', z.id, pick, cw, nb);
  ok(before === null, 'gate off: no run burn can name discarded pets (the list form is used)');
  V._setHdTierRunsActivation(nb); const cp = V.cemRunsPlan(w0, 'zfeed', z.id, pick, cw, nb);
  ok(cp && cp.length >= 1 && cp.length <= 6, 'gate on: ' + (cp ? cp.length : 0) + ' run burns for the ' + pick.length + ' pets (at most 6)');
  if (cp) { const all = [].concat(...cp.map(q => q.ids)); ok(all.length === new Set(all).size && want(all) === want(pick), 'gate on: the run burns name every picked pet exactly once');
    const pend = [], why = cp.map(q => { const y = V.sendBlock(w0, q, tip, { me: cw, pending: pend.slice() }); pend.push(q.tag); return y; }).filter(Boolean);
    ok(!why.length, 'gate on: every run burn passes the pre-sign check' + (why.length ? ' (' + why[0] + ')' : ''));
    const zr = cp.map(q => Object.assign(row(cw, q.tag, nb), { quantity: Math.round(q.amount * 1e8) })), hs = new Set(zr.map(r => r.tx_hash));
    const wz = run(zr, nb), used = pick.filter(id => wz.byId[id].released), rej = wz.log.filter(e => hs.has(e.tx) && e.kind === 'rejected');
    ok(!rej.length && used.length === pick.length, 'gate on: replayed, the zombie eats exactly the ' + pick.length + ' picked pets (' + used.length + ' used up' + (rej.length ? ', rejected: ' + rej[0].msg : '') + ')');
    /* Dec 4 2026: the chain itself can retire a pet at nb (gone from the world): compare with the same block replayed without our burns */
    const gone = (w, id) => !w.byId[id] || !!w.byId[id].released, wz0 = run([], nb);
    const other = w0.pets.filter(p => p.owner === cw && !p.released && gone(wz, p.id) && !gone(wz0, p.id) && pick.indexOf(p.id) < 0).length;
    ok(other === 0, 'gate on: no other pet is used up (' + other + ')'); } }
V._setHdTierRunsActivation(null);
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
