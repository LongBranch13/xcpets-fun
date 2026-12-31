#!/usr/bin/env node
/* The Cemetery's place pack (tools/sync-server/places/cemetery.js, Dec 4 2026 lean Cemetery) on the real chain:
 *   1. home / grave / zombie / plan answer for a giant wallet (G Money), Evan's and a keen player's, quickly, in small answers
 *   2. the page's raise math (shares the server sends -> times = 1 + 2 x (1 - keep)) equals the rules' own cemPreview for the same pets
 *   3. a planned seance is a real count burn the rules' dry run accepts, and replayed at the next block it RAISES the grave as that
 *      wallet's zombie with the power the screen promised (no burn for nothing)
 *   4. a Mythic grave asks for a Legendary (Evan's 654.75 XCPETS, Dec 4 2026): need = Legendary on the screen
 *   5. halo points: best value first (rarest first), the chance curve only climbs, and the rules' plan for the picked counts is accepted
 *   6. moments: the old page's animation code finds a wallet's confirmed raises / rolls / meals on the server (small, quick)
 *   7. bad asks: unknown view, not a grave, no wallet -> a plain error, never a throw
 *   8. hunts (Dec 7 2026, off the classic page): the feral list holds only other players' feral zombies, the fighter list is strongest
 *      first and every pet on it passes the rules' own hunt check, and the planned pet:fight burn lands as a hunt at the next block
 *   9. the Road to Mythic God: the zombie / grave screens carry the old page's own road panel, and an unleash plan is the rules' mgPlan */
'use strict';
const WC = require('./lib/work-clock'); /* time caps grow with this machine's load (tools/time-cap-guard-test.js) */
const LP = require('./lib/live-pick');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const Places = require('../tools/sync-server/places');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('d' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amt || 0) * 1e8) || 1, tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
let w = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const ask = (me, q) => { const t0 = Date.now(), a = Places.run('cem', w, V, { me: me, q: q }); a._ms = Date.now() - t0; a._kb = Math.round(JSON.stringify(a).length / 1024); return a; };
const LAD = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')).rungs;
/* wallets: the ladder's giants + whoever has the most offerable discards now (fixtures age: pick from the live world) */
const offer = {}; w.pets.forEach(p => { if (p && p.hd && p.hd === p.owner && !p.dead && !p.released && !V.isZ(p)) offer[p.owner] = (offer[p.owner] || 0) + 1; });
const most = Object.keys(offer).sort((a, b) => offer[b] - offer[a])[0];
const WAL = [['biggest', LAD.biggest.addr], ['huge', LAD.huge.addr], ['keen', LAD.keen.addr], ['most discards', most]];

/* 1. every view answers, fast and small */
for (const [k, me] of WAL) {
  const h = ask(me, { view: 'home' });
  ok(h.ok && Array.isArray(h.zombies) && h.pile.length === 4 && h.costs.pledge > 0, k + ': home answers (' + h.zombies.length + ' zombies, pile ' + h.pile.join('/') + ') in ' + h._ms + ' ms, ' + h._kb + ' KB');
  ok(h._ms < WC.cap(3000) && h._kb < 400, k + ': home is quick and small');
}
const G0 = V.cemGraves(w, nb, { sort: 'easiest' }).find(g => g.raisable && !g.mythic && g.tier >= 1 && !(w.cem.altars[g.id] && w.cem.altars[g.id].status === 'open'));
ok(!!G0, 'a raisable grave to test on: #' + (G0 && G0.id));
const me = most, g = ask(me, { view: 'grave', id: String(G0.id) });
ok(g.ok && g.lists.length === 4 && g.lists.every(L => L.s.length === Math.min(L.n, 600)) && g._kb < 200, 'grave #' + G0.id + ' for the wallet with most discards (' + offer[me] + '): lists ' + g.lists.map(L => L.n).join('/') + ', ' + g._ms + ' ms, ' + g._kb + ' KB');
/* 2. page math = cemPreview */
function pageTimes(G, cnt) { let keep = 1; (G.held ? G.held.s : []).forEach(s => { keep *= 1 - s; }); (G.graveGear || []).forEach(s => { keep *= 1 - s; });
  for (let k = 0; k < 4; k++) for (let j = 0; j < cnt[k]; j++) keep *= 1 - G.lists[k].s[j]; if (G.flat) keep = 1; return Math.min(G.cap, 1 + 2 * (1 - keep)); }
const cnt = [0, 1, 2, 3].map(k => Math.min(g.lists[k].n, [7, 5, 3, 1][k]));
if (g.need > 0 && !cnt.slice(g.need).some(Boolean)) { for (let k = g.need; k < 4; k++) if (g.lists[k].n) { cnt[k] = 1; break; } }
const byK = V.cemCountPick(w, me, G0.id, nb, 'seance'), ids = []; for (let k = 0; k < 4; k++) byK[k].slice(0, cnt[k]).forEach(p => ids.push(p.id));
const pv = V.cemPreview(w, w.byId[G0.id], ids.map(i => w.byId[i]), [], nb), pt = pageTimes(g, cnt);
ok(Math.abs(pt - pv.times) < 1e-4 && Math.round(g.deathPower * pt) === pv.power, 'the screen\'s power for ' + cnt.join('/') + ' = the rules\' preview: ' + Math.round(g.deathPower * pt) + ' vs ' + pv.power);
/* 3. plan -> dry run -> real replay raises it */
const P = ask(me, { view: 'plan', kind: 'seance', id: String(G0.id), cnt: cnt.join('.') });
ok(P.ok && P.plans.length === 1 && /^pet:sr:/.test(P.plans[0].tag) && P.why === null && P.preview.power === pv.power, 'plan: one count burn ' + (P.plans && P.plans[0] && P.plans[0].tag) + ', ' + P.total + ' XCPETS, dry run ok' + (P.why ? ' (refused: ' + P.why + ')' : ''));
ok(Math.abs(P.total - (g.costs.seance0 + P.n * g.costs.pledge)) < 1e-6, 'the screen\'s price (raise + pets x price) = the plan\'s price: ' + (g.costs.seance0 + P.n * g.costs.pledge) + ' vs ' + P.total);
if (P.ok && P.plans[0]) {
  const w2 = run([row(me, P.plans[0].tag, nb, P.total)], nb), Z = w2.byId[G0.id];
  ok(Z && V.isZ(Z) && Z.owner === me, 'replayed at block ' + nb + ': #' + G0.id + ' rose as this wallet\'s zombie');
  ok(Z && Math.abs(V.cemView(w2, Z, nb).power - P.preview.power) <= 1, 'it rose with the power the screen promised: ' + (Z && V.cemView(w2, Z, nb).power) + ' vs ' + P.preview.power);
}
/* 4. Mythic grave */
const MG = V.cemGraves(w, nb, { sort: 'rarest' }).find(x => x.mythic && x.raisable);
if (MG) { const m = ask(me, { view: 'grave', id: String(MG.id) }); ok(m.ok && m.need === 3 && m.needLabel === 'Legendary', 'a Mythic grave (#' + MG.id + ') asks for 1 Legendary+ on the screen (rules\' cemView said ' + (V.cemView(w, w.byId[MG.id], nb) || {}).need + ')'); }
else console.log('skip Mythic grave: none raisable at ' + tip);
/* 5. halo points */
/* Dec 7 2026: a zombie whose halo bar is full and that sits at its power ceiling is rightly offered no pledge (ONE SACRIFICE: the planner
 * never offers a burn that adds nothing). Evan's #12404 got there at 979,208 and the halo plan failed; pick a zombie the rules would
 * really plan a small pledge for (the same picks the server takes: rarest first, up to 3). */
/* Dec 31 2026: and one that is still there when the pledge lands (#331294 was picked at 982,491 and crumbled at 982,492) */
const zPlan = (a, p) => { if (!LP.lasts(V, p, LP.until(nb))) return false; const pk = V.cemCountPick(w, a, p.id, nb, 'rpl'), ids = [].concat(pk[0], pk[1], pk[2], pk[3]).slice(0, 3).map(x => x.id); return ids.length > 0 && !!V.cemCountPlan(w, 'rpl', p.id, ids, a, nb); };
const zw = WAL.map(x => x[1]).concat(Object.keys(offer)).find(a => (V.ownerPets ? [] : w.pets).some(p => p && p.owner === a && V.isZ(p) && !(p.zombie && p.zombie.mfed) && !V.mgPending(w, p.id) /* an unleashed zombie takes no meals or pledges until its Mythic meal (Dec 6 2026: #210442) */ && zPlan(a, p)) && offer[a]);
if (zw) {
  const zid = w.pets.find(p => p && p.owner === zw && V.isZ(p) && !(p.zombie && p.zombie.mfed) && !V.mgPending(w, p.id) /* an unleashed zombie takes no meals or pledges until its Mythic meal (Dec 6 2026: #210442) */ && zPlan(zw, p)).id, z = ask(zw, { view: 'zombie', id: String(zid) });
  ok(z.ok && z.mine && z.halo && z.halo.curve.length === z.halo.tiers.length + 1, 'zombie #' + zid + ': halo curve for ' + z.halo.tiers.length + ' pets, ' + z._ms + ' ms');
  ok(z.halo.tiers.every((t, i) => i === 0 || t <= z.halo.tiers[i - 1]), 'halo: rarest first (most points for the same price)');
  ok(z.halo.curve.every((c, i) => i === 0 || c >= z.halo.curve[i - 1] - 1e-9), 'halo: the chance only climbs');
  const n = Math.min(3, z.halo.tiers.length), c = [0, 0, 0, 0]; for (let i = 0; i < n; i++) c[z.halo.tiers[i]]++;
  /* One Sacrifice: once the halo bar fills, more pets add nothing. The plan says how many still count, and that many is accepted
   * (Dec 7 2026: Evan's #12404 had 3 picked, only the first filled the bar, and the answer was 'could not be packed'). */
  { const h0 = ask(zw, { view: 'plan', kind: 'rpl', id: String(zid), cnt: c.join('.') });
    if (!h0.ok && h0.useful) { ok(/only \d+ of these \d+ pets would add anything/.test(h0.error), 'a filling halo bar: ' + n + ' pets refused in plain words (' + h0.error + ')');
      const ids = []; for (let k = 0; k < 4; k++) for (let i = 0; i < c[k]; i++) ids.push(k); c.fill(0); ids.slice(0, h0.useful).forEach(k => c[k]++); } }
  if (n) { const hp = ask(zw, { view: 'plan', kind: 'rpl', id: String(zid), cnt: c.join('.') }); ok(hp.ok && /^pet:rr:/.test(hp.plans[0].tag) && hp.why === null, 'halo plan ' + (hp.plans && hp.plans[0] && hp.plans[0].tag) + ' accepted by the dry run' + (hp.why ? ' (refused: ' + hp.why + ')' : '')); }
} else console.log('skip halo: no wallet with a hungry-capable zombie and discards');
/* 6. moments (Dec 4 2026, Jake: "it was so fun. dont lose it in the re write!"): the old page's own animation code finds a wallet's
 * confirmed raises / rolls / meals / pledges on the server, with the pets they draw, small and quick */
{ const act = {}; w.log.forEach(l => { if (tip - l.block < 1008 && /^(raise|zfeed|resurrect|rpl)$/.test(l.kind)) { const p = w.byId[l.petId]; if (p && p.owner) act[p.owner] = (act[p.owner] || 0) + 1; } });
  const mw = Object.keys(act).sort((a, b) => act[b] - act[a])[0];
  if (mw) { const m = ask(mw, { view: 'moments' }), E = (m.anim && m.anim.events) || [];
    ok(m.ok && E.length > 0 && E.every(e => e.key && e.kind && m.anim.pets[e.id] && m.anim.pets[e.id].art), 'moments for the busiest Cemetery wallet: ' + E.length + ' (' + E.map(e => e.kind).slice(0, 8).join(', ') + '), every one with its pet\'s art, ' + m._ms + ' ms, ' + m._kb + ' KB');
    ok(m._ms < WC.cap(3000) && m._kb < 200 && E.length <= 16, 'moments are quick and small');
    ok(E.every(e => e.block == null || tip - e.block <= 1008), 'moments: only the last week'); }
  else console.log('skip moments: no Cemetery activity in the last week');
  ok(ask('', { view: 'moments' }).anim === null, 'moments with no wallet: none');
  ok(g.lists.every(L => Array.isArray(L.pics) && L.pics.length === Math.min(L.n, 8) && L.pics.every(p => p.art)), 'grave: the first 8 pets of each rarity carry their art for the altar'); }
/* 8. hunts */
{ const LADW = WAL.map(x => x[1]);
  const h = ask(LADW[2], { view: 'hunt' });
  ok(h.ok && Array.isArray(h.prey) && h.cost > 0 && h._kb < 120, 'hunt: ' + (h.prey || []).length + ' feral zombies (+' + h.more + '), ' + h.calm + ' fed, ' + h._ms + ' ms, ' + h._kb + ' KB');
  ok((h.prey || []).every(z => { const Z = w.byId[z.id]; return Z && V.isZ(Z) && Z.feral && Z.owner !== LADW[2] && !V.mgPending(w, Z.id); }), 'hunt: every listed zombie is feral, someone else\'s and not waiting for a Mythic meal');
  ok((h.prey || []).every((z, i, a) => i === 0 || (a[i - 1].view.crumbleIn || 0) <= (z.view.crumbleIn || 0)), 'hunt: the most urgent first (crumbles soonest)');
  const Z = (h.prey || [])[0];
  if (Z) {
    const hw = LADW.find(a => a !== Z.owner), f = ask(hw, { view: 'hunters', id: String(Z.id) });
    ok(f.ok && f.rows.length > 0 && f.rows.length <= 24 && f._kb < 60, 'hunters for #' + Z.id + ': ' + f.rows.length + ' of ' + f.total + ' pets, ' + f._ms + ' ms, ' + f._kb + ' KB');
    ok(f.rows.every(r => V.cemHuntWhy(w, r.id, Z.id, hw, nb) === null), 'hunters: every pet listed can hunt it now (the rules\' own check)');
    ok(f.rows.every((r, i, a) => i === 0 || a[i - 1].power >= r.power), 'hunters: strongest first');
    ok(ask(Z.owner, { view: 'hunters', id: String(Z.id) }).error === 'you cannot hunt your own zombie', 'hunters: the owner cannot hunt their own zombie');
    if (f.rows[0]) {
      const a = f.rows[0].id, hp = ask(hw, { view: 'plan', kind: 'hunt', id: String(Z.id), with: String(a) });
      ok(hp.ok && hp.plans.length === 1 && hp.plans[0].tag === 'pet:fight:' + a + ':' + Z.id && hp.why === null && Math.abs(hp.total - f.rows[0].cost) < 1e-9, 'hunt plan ' + (hp.plans && hp.plans[0] && hp.plans[0].tag) + ' at ' + hp.total + ' XCPETS = the price on the fighter card, dry run ok' + (hp.why ? ' (refused: ' + hp.why + ')' : ''));
      if (hp.ok && hp.plans[0]) { const w2 = run([row(hw, hp.plans[0].tag, nb, hp.total)], nb);
        const H = ((w2.cem && w2.cem.hunts) || []).filter(x => x.block === nb && x.hunter === a && x.zombie === Z.id)[0];
        ok(!!H, 'replayed at block ' + nb + ': the hunt happened (#' + a + ' vs #' + Z.id + ', ' + (H ? (H.won ? 'won' : 'lost') : 'no hunt') + ')'); }
      ok(ask(hw, { view: 'plan', kind: 'hunt', id: String(Z.id), with: String(Z.id) }).ok === false, 'hunt plan with the zombie as its own hunter: plain error');
    }
    const zo = ask(LADW.find(a => a !== Z.owner), { view: 'zombie', id: String(Z.id) });
    ok(zo.ok && zo.huntable === true && zo.huntCost > 0 && !zo.unleash, 'a feral zombie seen by another wallet: huntable, no unleash');
  } else console.log('skip hunters: no feral zombie at ' + tip);
}
/* 9. the Road to Mythic God */
{ const can = w.pets.filter(p => p && V.isZ(p) && p.feral && !(p.zombie && p.zombie.mfed) && !V.isMythicZ(p) /* a Mythic zombie never unleashes (#12404, Dec 11 2026) */ && !V.mgPending(w, p.id) && V.mgView(w, p, nb) && !V.mgView(w, p, nb).unleashWhy);
  /* Dec 28 2026: since PICK THE MEAL a zombie can also be unleashable only by NAMING a Mythic (its owner's others are 1 of 1, tokenized,
   * marked safe or held under 30 days). #52854 became the only one and turned this red: the hash pick is then rightly not offered. */
  const hashy = p => (V.mgView(w, p, nb).edible || []).length > 0, fz = can.find(hashy), pz = can.find(p => !hashy(p));
  if (pz) { const z = ask(pz.owner, { view: 'zombie', id: String(pz.id) }), m = V.mgPickable(w, pz.owner, nb)[0], mid = m && m.id != null ? m.id : m;
    ok(z.ok && z.unleash && z.unleash.pick && z.unleash.pickable > 0 && z.unleash.edible === 0, 'a feral zombie that can only eat a named Mythic (#' + pz.id + '): the pick is offered (' + (z.unleash && z.unleash.pickable) + '), the hash pick is not');
    const u = ask(pz.owner, { view: 'plan', kind: 'unleash', id: String(pz.id), with: String(mid) });
    ok(u.ok && u.plans.length === 1 && u.plans[0].tag === 'pet:unleash:' + pz.id + ':' + mid && u.why === null, 'naming #' + mid + ' plans one burn, dry run ok' + (u.why || u.error ? ' (refused: ' + (u.why || u.error) + ')' : '')); }
  if (fz) { const z = ask(fz.owner, { view: 'zombie', id: String(fz.id) });
    ok(z.ok && /Road to Mythic God/.test(z.road || '') && z.unleash && z.unleash.edible > 0, 'a feral zombie with Mythics to eat (#' + fz.id + '): road panel + unleash (' + (z.unleash && z.unleash.edible) + ' Mythics)');
    const u = ask(fz.owner, { view: 'plan', kind: 'unleash', id: String(fz.id) });
    ok(u.ok && u.plans[0].tag === 'pet:unleash:' + fz.id && u.plans[0].amount === V.mgPlan(w, fz.id, nb).amount && u.why === null, 'unleash plan = the rules\' mgPlan, dry run ok' + (u.why ? ' (refused: ' + u.why + ')' : ''));
    ok(ask(WAL.map(x => x[1]).find(a => a !== fz.owner), { view: 'plan', kind: 'unleash', id: String(fz.id) }).ok === false, 'unleash someone else\'s zombie: plain error'); }
  else console.log('skip unleash: no feral zombie with Mythics to eat at ' + tip);
  /* a feral MYTHIC zombie (Evan's #12404, Dec 11 2026): the road panel says why, and no Unleash is offered or planned */
  const mz = w.pets.find(p => p && V.isZ(p) && p.feral && V.isMythicZ(p)); // fixture-ok: asked at the same world tip, no later block
  if (mz) { const z = ask(mz.owner, { view: 'zombie', id: String(mz.id) }), u = ask(mz.owner, { view: 'plan', kind: 'unleash', id: String(mz.id) });
    ok(z.ok && !z.unleash && /never unleashes/.test(z.road || '') && /can hunt it/.test(z.road || ''), 'a feral Mythic zombie (#' + mz.id + '): no Unleash, the road says why and warns it can be hunted');
    ok((u.ok === false || !(u.plans && u.plans.length)) && /never unleashes|never eats/.test(u.error || ''), 'a feral Mythic zombie: no unleash plan, the rules say why (' + (u.error || u.why || '') + ')'); }
  else console.log('skip Mythic zombie: no feral Mythic zombie at ' + tip);
  const mgG = w.pets.find(p => p && p.dead && p.mgDead && !p.mgDead.over && !V.isZ(p)); // fixture-ok: asked at the same world tip, no later block
  if (mgG) { const gg = ask(mgG.owner, { view: 'grave', id: String(mgG.id) }); ok(!gg.ok || /Road to Mythic God/.test(gg.road || ''), 'a violet (Mythic) grave carries the road panel (#' + mgG.id + ')'); }
  const plain = ask(me, { view: 'grave', id: String(G0.id) }); ok(plain.road === null, 'a plain grave carries no road panel');
}
/* 7. bad asks */
ok(ask(me, { view: 'nope' }).ok === false, 'unknown view: plain error');
ok(ask(me, { view: 'grave', id: '1' }).ok === false || ask(me, { view: 'grave', id: '1' }).error, 'not a grave: plain error');
ok(ask('', { view: 'plan', kind: 'seance', id: String(G0.id), cnt: '1.0.0.0' }).error === 'connect a wallet first', 'plan with no wallet: asks to connect');
ok(ask(me, { view: 'plan', kind: 'seance', id: String(G0.id), cnt: '0.0.0.0' }).ok === false, 'plan with no pets: plain error');
ok(ask(me, { view: 'plan', kind: 'seance', id: String(G0.id), cnt: '999999.0.0.0' }).ok === false, 'plan for more pets than the pile holds: plain error');
/* a refused plan says the rules' own reason (Dec 8 2026: it said only "these pets could not be packed into a burn"): a meal of up to 30 of
 * each rarity on a living zombie is usually past its full halo bar (ONE SACRIFICE): the answer says how many still count, or names the pet */
{ let seen = 0, named = 0, generic = [];
  for (const zid of (w.cem.zombies || [])) { const Z = w.byId[zid]; if (!Z || !V.isZ(Z) || !Z.zombie || Z.zombie.end || Z.zombie.mfed) continue;
    const by = V.cemCountPick(w, Z.owner, zid, nb, 'zfeed'), c = by.map(L => Math.min(L.length, 30)); if (!c.some(Boolean)) continue;
    const a = ask(Z.owner, { view: 'plan', kind: 'zfeed', id: String(zid), cnt: c.join('.') }); if (a.ok !== false) continue;
    seen++; if (/^#\d+ would add nothing|only \d+ of these \d+ pets would add anything/.test(a.error)) named++; else if (/could not be|changed since/.test(a.error)) generic.push('#' + zid + ': ' + a.error);
    if (seen >= 5) break; }
  if (!seen) console.log('skip: no living zombie refuses a 30-of-each meal now');
  else ok(named > 0 && !generic.length, 'refused meals say why: ' + named + ' of ' + seen + ' say why (how many still count, or the pet that adds nothing)' + (generic.length ? '; generic: ' + generic.join(' | ') : '')); }
w = null;
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
