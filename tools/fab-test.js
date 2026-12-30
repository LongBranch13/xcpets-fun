#!/usr/bin/env node
/* The Fab: Fusion + Fission (pet:fusion:A:B:C / pet:fission:ID, ACTIVATE_FAB_BLOCK; Jake Dec 16 2026, "I like the idea of pet fusion",
 * "We could have fission too", tapped "Both, full ladder", "a place like elons terrafab with a particle accelerator").
 *  1. rules helpers on small pets: fuseWhy / fissionWhy refuse what they must, fusePreview takes the best stat of three + the tier step.
 *  2. live chain (forked replay): gate off = unknown tags; gate on = three same-species same-rarity pets of one wallet fuse into the first
 *     one a rarity up (best stats, B and C used up), another wallet / mixed rarity is refused, a Rare or Legendary splits into 3 eggs a
 *     rarity down (the pet used up), and nothing else in the world changes.
 *   node tools/fab-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine, LP = require('./lib/live-pick');
const K = ['vigor', 'spark', 'grit', 'zoom', 'luck'], pow = p => K.reduce((a, k) => a + (p.stats[k] || 0), 0);

/* 1. helpers */
const G0 = V.fabGate();
ok(G0 == null || typeof G0 === 'number', 'gate is null or a block (' + G0 + ')');
ok(V.FAB.COST === 69 && V.FAB.FUSE_N === 3 && V.FAB.FISSION_N === 3, 'one hatch (69 base) per burn, 3 pets in, 3 eggs out');
const st = (a, b, c, d, e) => ({ vigor: a, spark: b, grit: c, zoom: d, luck: e });
const mk = (id, x) => Object.assign({ id, owner: 'me', species: 'pepe', tier: 0, stage: 2, care: 100, stats: st(5, 5, 5, 5, 5), feedDays: {}, fightDays: {}, hatchBlock: 989000, lastFed: 989990, art: { tierIndex: 0, tier: 'common' } }, x || {});
const sw = () => { const w = { pets: [mk(1, { stats: st(20, 1, 1, 1, 1), care: 50 }), mk(2, { stats: st(1, 18, 1, 1, 1), care: 300, season: 1 }), mk(3, { stats: st(1, 1, 16, 9, 2) }),
  mk(4, { species: 'wojak' }), mk(5, { tier: 1 }), mk(6, { ascended: true }), mk(7, { owner: 'you' }), mk(8, { hybrid: { a: 'pepe', b: 'wojak' } }), mk(9, { tier: 3 }), mk(10, { tier: 2 }), mk(11, { deed: 'A1' }), mk(12, { hd: 'me' })],
  fights: [], log: [], byId: {}, cem: {} }; w.pets.forEach(p => { w.byId[p.id] = p; }); return w; };
const w1 = sw(), b1 = 990000;
ok(V.fabFuseWhy(w1, 'me', [1, 2, 3], b1) === null, 'three of my Common Pepes fuse');
const pv = V.fabFusePreview(w1, [1, 2, 3]);
ok(pv.tier === 1 && pv.up === 3 && pv.stats.vigor === 23 && pv.stats.spark === 21 && pv.stats.grit === 19 && pv.stats.zoom === 12 && pv.stats.luck === 5, 'preview: best of each stat + 3 for Uncommon (' + JSON.stringify(pv.stats) + ')');
ok(pv.care === 300 && pv.season === 1 && pv.id === 1, 'preview: the most care of the three, Ice carries, the first pet stays');
const no = (ids, re, m) => { const why = V.fabFuseWhy(sw(), 'me', ids, b1); ok(why && re.test(why), m + ': ' + why); };
no([1, 2, 4], /same species/, 'a Wojak with two Pepes'); no([1, 2, 5], /same rarity/, 'an Uncommon with two Commons'); no([1, 2, 6], /Mythic/, 'a Mythic');
no([1, 2, 7], /not your pet/, 'someone else’s pet'); no([1, 2, 8], /hybrid/, 'a hybrid'); no([1, 2, 11], /tokenized/, 'a tokenized pet'); no([1, 1, 2], /different/, 'the same pet twice');
no([1, 2], /exactly 3/, 'two pets'); no([12, 1, 2], /discard pile/, 'a discarded pet as the one that stays');
ok(V.fabFuseWhy(sw(), 'me', [1, 2, 12], b1) === null, 'a discarded pet as fuel is fine');
const w9 = sw(); w9.pets.push(mk(13, { tier: 3 }), mk(14, { tier: 3 })); w9.byId[13] = w9.pets[w9.pets.length - 2]; w9.byId[14] = w9.pets[w9.pets.length - 1];
ok(/top rarity/.test(V.fabFuseWhy(w9, 'me', [9, 13, 14], b1) || ''), 'three Legendaries can’t fuse: ' + V.fabFuseWhy(w9, 'me', [9, 13, 14], b1));
ok(V.fabFissionWhy(sw(), 'me', 9, b1) === null && V.fabFissionWhy(sw(), 'me', 10, b1) === null, 'a Legendary and a Rare can split');
ok(/Commons can/.test(V.fabFissionWhy(sw(), 'me', 1, b1) || '') && /Mythic/.test(V.fabFissionWhy(sw(), 'me', 6, b1) || ''), 'a Common and a Mythic can’t split');
const gr = V.fabFuseGroups(sw(), 'me', b1, sw().pets);
ok(gr.length === 1 && gr[0].species === 'pepe' && gr[0].tier === 0 && gr[0].ids.indexOf(12) === gr[0].ids.length - 1, 'groups: one Common Pepe group, the discarded pet last (' + JSON.stringify(gr) + ')');
const fp = V.fabFusePlan(sw(), [1, 2, 3], b1), xp = V.fabFissionPlan(sw(), 9, b1);
ok(fp.tag === 'pet:fusion:1:2:3' && V.parseTag(fp.tag).action === 'fusion' && V.parseTag(fp.tag).ids.join() === '1,2,3', 'plan + parse: ' + fp.tag + ' (' + fp.label + ')');
ok(xp.tag === 'pet:fission:9' && V.parseTag(xp.tag).action === 'fission' && V.parseTag(xp.tag).petId === 9, 'plan + parse: ' + xp.tag + ' (' + xp.label + ')');
ok(V.parseTag('pet:fusion:1:2').action !== 'fusion' && V.parseTag('pet:fission:x').action !== 'fission', 'wrong shapes are not Fab tags');
ok(('PET:FUSE:999999:999998:999997').length <= V.MAX_TAG_BYTES || V.MAX_TAG_BYTES == null, 'a fuse tag with three 6-digit pets fits in a burn tag');

/* 2. live chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, amount, b) => ({ tx_index: tx++, tx_hash: ('b' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const last = w => { for (let i = w.log.length - 1; i >= 0; i--) if (!w.log[i].rejectBack && /^0+b\d+$/.test(w.log[i].tx || '')) return w.log[i]; };
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setFabActivation(null);
const nb = LP.calm(V, w0, tip + 1, 12), end = LP.until(nb, 10), cost = V.fabCost(w0, nb);
/* pick: a wallet with 3 fusable Commons (or Uncommons) of one species, and a pet that can split; both must outlive the test */
const by = {}; w0.pets.forEach(p => { if (p.owner && LP.lasts(V, p, end)) (by[p.owner] = by[p.owner] || []).push(p); });
let F = null, S = null;
Object.keys(by).some(a => { const g = V.fabFuseGroups(w0, a, nb, by[a]).filter(x => x.tier <= 1)[0]; if (g) F = { a, ids: g.ids.slice(0, 3).filter(id => !w0.byId[id].hd), tier: g.tier }; return F && F.ids.length === 3; });
Object.keys(by).some(a => { const L = V.fabFissionList(w0, a, nb, by[a]); if (L.length) S = { a, id: L[0], tier: w0.byId[L[0]].tier }; return !!S; });
ok(F && F.ids.length === 3, 'picked a fusion: ' + (F && F.ids.map(id => '#' + id).join(' + ')) + ' (tier ' + (F && F.tier) + ')');
ok(!!S, 'picked a pet to split: #' + (S && S.id) + ' (tier ' + (S && S.tier) + ')');
const want = F && V.fabFusePreview(w0, F.ids), other = Object.keys(by).find(a => F && a !== F.a), born = w0.nextPet;
w0 = null;
const run = list => V.replay(rows.concat(list), H(end), [], Object.assign(opts(end), { _forkUse: tip }));
const ftag = 'pet:fusion:' + F.ids.join(':'), stag = 'pet:fission:' + S.id;
let w = run([row(F.a, ftag, cost, nb)]);
ok(last(w).kind === 'rejected' && /unknown pet: tag/.test(last(w).msg) && w.byId[F.ids[0]].tier === F.tier, 'gate off: pet:fuse is an unknown tag (' + last(w).msg + ')');
w = run([row(S.a, stag, cost, nb)]);
ok(last(w).kind === 'rejected' && /unknown pet: tag/.test(last(w).msg) && !w.byId[S.id].released, 'gate off: pet:fission is an unknown tag');
V._setFabActivation(nb);
const before = run([]);
w = run([row(F.a, ftag, cost, nb)]);
const FA = w.byId[F.ids[0]];
ok(last(w).kind === 'fusion' && FA.tier === F.tier + 1 && K.every(k => FA.stats[k] === want.stats[k]) && pow(FA) === want.power, 'fusion: ' + last(w).msg);
ok(F.ids.slice(1).every(id => w.byId[id].released && w.byId[id].usedUp === 'fusion' && w.byId[id].fusedInto === F.ids[0]), 'B and C are used up into #' + F.ids[0]);
ok(FA.fused && FA.fused[0].block === nb && FA.art.tierIndex === F.tier + 1, 'the pet that stays carries a fused record and its art says the new rarity');
w = run([row(other, ftag, cost, nb)]);
ok(last(w).kind === 'rejected' && /not your pet/.test(last(w).msg), 'another wallet: refused (' + last(w).msg + ')');
w = run([row(F.a, ftag, cost / 4, nb)]);
ok(last(w).kind === 'rejected' && /below cost/.test(last(w).msg) && w.byId[F.ids[0]].tier === F.tier, 'too little burned: refused (' + last(w).msg + ')');
w = run([row(F.a, ftag, cost, nb), row(F.a, ftag, cost, nb + 1)]);
ok(last(w).kind === 'rejected' && /used up/.test(last(w).msg), 'the same fusion twice: refused (' + last(w).msg + ')');
w = run([row(S.a, stag, cost, nb)]);
const SP = w.byId[S.id], eg = SP.fissionInto ? [SP.fissionInto[0], SP.fissionInto[0] + 1, SP.fissionInto[0] + 2].map(id => w.byId[id]) : [];
ok(last(w).kind === 'fission' && SP.released && SP.usedUp === 'fission', 'fission: ' + last(w).msg);
ok(eg.length === 3 && eg.every(p => p && p.owner === S.a && p.fissionOf === S.id && p.hatchBlock === nb && !p.dead && (p.tier === S.tier - 1 || p.supreme || p.rareHatch)), '3 fresh eggs a rarity down: ' + eg.map(p => p && '#' + p.id + ' ' + p.species + ' t' + p.tier).join(', '));
/* pets alive before the burn are compared one by one. A pet hatched inside the test's own blocks (a quest's Jackpot Egg) gets a later number after a
   fission's 3 eggs, so those are compared by owner and block, never by number (Dec 28 2026) */
const late = ww => JSON.stringify(ww.pets.filter(p => p.id >= born && p.fissionOf !== S.id).map(p => [p.owner, p.hatchBlock]));
const sig = (ww, skip) => JSON.stringify(ww.pets.filter(p => skip.indexOf(p.id) < 0 && p.id < born).map(p => [p.id, p.owner, p.care, p.tier, p.dead ? 1 : 0, p.released || 0]));
const fz = run([row(F.a, ftag, cost, nb)]), fs2 = run([row(S.a, stag, cost, nb)]);
ok(sig(before, F.ids) === sig(fz, F.ids) && late(before) === late(fz), 'a fusion changes no other pet');
ok(sig(before, [S.id]) === sig(fs2, [S.id]) && late(before) === late(fs2), 'a fission changes no other pet (only new eggs are added)');
V._setFabActivation(G0);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
