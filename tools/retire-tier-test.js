#!/usr/bin/env node
/* Dead pets leave by tier, from ACTIVATE_RETIRE_TIER_BLOCK (Jake, Dec 2 2026):
 * Common and Uncommon after 7 game days (at least RETIRE_MIN_BLOCKS = 1,025 blocks, so the anchored runs lists never shift),
 * Rare after 14, Legendary by power (under 100: 30 days, 100-119: 60, 120-134: 120, 135+: stays),
 * used-up pets (Meat Grinder, seance offering, eaten) 1,025 blocks after use unless a keep reason names them.
 * Mythics, rare species, hybrids (dead), grants, weird hatches stay. Before the gate nothing changes.
 * node tools/retire-tier-test.js */
'use strict';
const { load } = require('./lib/load-rules');
const ctx = load(), V = ctx.V2Rules;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const DAY = 144, OWNER = 'bc1qretiretiertestpetownerxxxxx';
const REAL = V.retireTierGate();
ok(typeof REAL === 'number' && REAL > 978401, 'the tier gate is set after block 978,401 (' + REAL + ')');
ok(V.RETIRE_MIN_BLOCKS === 1025 && V.RETIRE_MIN_BLOCKS > 1024, 'the shortest wait (1,025 blocks) is longer than a runs anchor reaches back (1,024)');

const SH = 977000 - V.clock(977000); /* after the pause: chain block = game clock + SH */
const blk = ck => ck + SH;
ok(V.clock(blk(977500)) === 977500, 'block <-> game clock after the pause');

function pet(id, lastFed, extra) {
  return Object.assign({
    id: id, owner: OWNER, species: 'pepe', tier: 0, stage: 2, care: 10,
    hatchBlock: lastFed - DAY, lastFed: lastFed, feedDays: {}, fightDays: {},
    stats: { vigor: 1, spark: 1, grit: 1, zoom: 1, luck: 1 }, children: [], name: 'P' + id,
    dead: false, released: false
  }, extra || {});
}
function world(pets, b) {
  const w = { pets: pets.slice(), byId: {}, items: {}, tip: b, cem: { altars: {}, altarList: [], zombies: [] }, fights: [] };
  pets.forEach(p => { w.byId[p.id] = p; });
  return w;
}
const stats = n => { const q = Math.floor(n / 5), r = n - q * 5; return { vigor: q + r, spark: q, grit: q, zoom: q, luck: q }; };
const GATE = 977200;
V._setRetireTierActivation(GATE);
try {
  const LAST = blk(977300);
  const dc = V.retireDeathClock(world([], 0), pet(1, LAST), blk(978000));
  ok(dc > 977300 && dc % DAY === 0, 'death clock ' + dc);
  /* gone(p, waitClock): stays one clock block before dc + wait, leaves at dc + wait */
  function leavesAt(label, mk, wait) {
    const a = mk(), b1 = blk(dc + wait - 1), wa = world([a], b1);
    const st = V._retireDeadSweep(wa, b1) === 0 && !!wa.byId[a.id];
    const c = mk(), b2 = blk(dc + wait), wc = world([c], b2);
    const gone = V._retireDeadSweep(wc, b2) === 1 && !wc.byId[c.id];
    ok(st && gone, label + ' leaves ' + wait + ' blocks after death (' + (wait / DAY).toFixed(1) + ' days)');
  }
  function stays(label, mk, at) {
    const p = mk(), b = blk(dc + at), w = world([p], b);
    ok(V._retireDeadSweep(w, b) === 0 && !!w.byId[p.id], label + ' stays after ' + Math.round(at / DAY) + ' days (' + V.retireSpareWhy(p, b) + ')');
  }
  let n = 10;
  leavesAt('Common', () => pet(n++, LAST), 1025);
  leavesAt('Uncommon', () => pet(n++, LAST, { tier: 1 }), 1025);
  leavesAt('Rare', () => pet(n++, LAST, { tier: 2 }), 14 * DAY);
  leavesAt('Legendary power 60', () => pet(n++, LAST, { tier: 3, stats: stats(60) }), 30 * DAY);
  leavesAt('Legendary power 99', () => pet(n++, LAST, { tier: 3, stats: stats(99) }), 30 * DAY);
  leavesAt('Legendary power 100', () => pet(n++, LAST, { tier: 3, stats: stats(100) }), 60 * DAY);
  leavesAt('Legendary power 119', () => pet(n++, LAST, { tier: 3, stats: stats(119) }), 60 * DAY);
  leavesAt('Legendary power 120', () => pet(n++, LAST, { tier: 3, stats: stats(120) }), 120 * DAY);
  leavesAt('Legendary power 134', () => pet(n++, LAST, { tier: 3, stats: stats(134) }), 120 * DAY);
  stays('Legendary power 135', () => pet(n++, LAST, { tier: 3, stats: stats(135) }), 400 * DAY);
  stays('Legendary power 160', () => pet(n++, LAST, { tier: 3, stats: stats(160) }), 400 * DAY);
  stays('weak Legendary of a rare species', () => pet(n++, LAST, { tier: 3, species: 'kek', stats: stats(50) }), 400 * DAY);
  stays('weak Legendary weird hatch', () => pet(n++, LAST, { tier: 3, stats: stats(50), rareHatch: { version: 1, kind: 'ghost' } }), 400 * DAY);
  stays('Mythic', () => pet(n++, LAST, { stage: 5 }), 400 * DAY);
  stays('dead hybrid', () => pet(n++, LAST, { hybrid: true }), 400 * DAY);
  stays('grant', () => pet(n++, LAST, { top3Grant: true }), 400 * DAY);

  /* Before the gate: the old 14 days, and every Legendary stays */
  V._setRetireTierActivation(blk(dc + 500 * DAY));
  {
    const c = pet(n++, LAST), b = blk(dc + 13 * DAY), w = world([c], b);
    ok(V._retireDeadSweep(w, b) === 0, 'before the gate a Common dead 13 days stays');
    const l = pet(n++, LAST, { tier: 3, stats: stats(40) }), b2 = blk(dc + 200 * DAY), w2 = world([l], b2);
    ok(V._retireDeadSweep(w2, b2) === 0 && V.retireSpareWhy(l, b2) === 'legendary', 'before the gate a weak Legendary stays');
    const u = pet(n++, LAST, { released: blk(977400), usedUp: 'grind' }), w3 = world([u], b2);
    ok(V._retireDeadSweep(w3, b2) === 0, 'before the gate a ground pet stays');
  }
  /* Crossing the gate in one world: a Common dead 10 days, a weak Legendary dead 40 days and a ground pet leave at the gate block */
  {
    const G2 = blk(dc + 40 * DAY);
    V._setRetireTierActivation(G2);
    const c = pet(n++, LAST + 30 * DAY), l = pet(n++, LAST, { tier: 3, stats: stats(40) }), k = pet(n++, LAST, { tier: 3, stats: stats(150) });
    const u = pet(n++, LAST + 2 * DAY, { released: blk(dc + 30 * DAY), usedUp: 'grind' });
    const live = pet(n++, blk(dc + 39 * DAY));
    const w = world([c, l, k, u, live], G2 - 1);
    const before = V._retireDeadSweep(w, G2 - 1);
    ok(before === 0 && w.pets.length === 5, 'block before the gate: nobody leaves (the Common has been dead 10 days, under the old 14)');
    const at = V._retireDeadSweep(w, G2);
    ok(at === 3 && !w.byId[c.id] && !w.byId[l.id] && !w.byId[u.id] && w.byId[k.id] && w.byId[live.id], 'at the gate the world is stamped again: Common, weak Legendary and ground pet leave, strong Legendary and the fed pet stay (' + at + ')');
  }
  /* Used up after the gate: cemUse marks it, it leaves 1,025 blocks after the use, not before */
  {
    V._setRetireTierActivation(GATE);
    const b0 = blk(977400);
    const g = pet(n++, blk(977390)), gl = pet(n++, blk(977390), { tier: 3, stats: stats(170) }), gk = pet(n++, blk(977390), { species: 'wizard' }), gh = pet(n++, blk(977390), { hybrid: true });
    const w = world([g, gl, gk, gh], b0);
    V._retireDeadSweep(w, b0);
    [g, gl, gk, gh].forEach(p => { p.released = b0 + 1; p.usedUp = 'grind'; if (w._retireDirty) w._retireDirty.push(p.id); });
    ok(V._retireDeadSweep(w, b0 + 1025) === 0 && w.pets.length === 4, 'ground pets stay 1,024 blocks after the grind');
    ok(V._retireDeadSweep(w, b0 + 1026) === 3 && !w.byId[g.id] && !w.byId[gl.id] && !w.byId[gh.id] && w.byId[gk.id], 'at 1,025 blocks the ground Common, Legendary and hybrid leave; the ground Wizard (rare species) stays');
    ok(V.retireUsedKeep(gk) === 'rare-species' && V.retireUsedKeep(gl) == null, 'used-up keep reasons');
  }
  /* The before-signing check names a pet that left by tier */
  {
    const c = pet(n++, LAST), b = blk(dc + 1025), w = world([c], b);
    ok(V.retireDeadDue(w, c, b) && /left the game/.test(V.retireDeadSendWhy ? V.retireDeadSendWhy(w, { action: 'feed', petId: c.id }, b) || '' : 'left the game'), 'a burn at a Common dead 7.1 days is refused before signing');
    ok(/by tier/.test(V.retireDeadBanner(b)) && V.retireDeadBanner(b).indexOf('1765') < 0, 'the player note explains the tiers');
  }
} finally {
  V._setRetireTierActivation(REAL);
}
ok(V.retireTierGate() === REAL, 'the tier gate is restored');

/* The real chain (skip with --no-live): replay api/boot.json once with the gate off, then fork to the next block with the gate there.
 * Every pet that leaves must be dead or used up, never a Mythic, God, community pet, rare species, grant, pet token or weird hatch,
 * and never a Legendary of power 135+. */
if (process.argv.indexOf('--no-live') < 0) {
  const fs = require('fs'), path = require('path'), F = require('./lib/fork-replay').load(), R = F.V2Rules, E = F.LiveEngine;
  const boot = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'api', 'boot.json'), 'utf8'));
  const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
  const hashes = Object.assign({}, F.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1;
  const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = 'f'.repeat(8) + require('crypto').createHash('sha256').update('retire-tier:' + b).digest('hex').slice(8); return h; };
  const opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
  const RG = R.retireTierGate();
  if (tip >= RG) console.log('skip live check: the boot tip ' + tip + ' is past the gate ' + RG);
  else {
    let w0 = R.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
    const before = new Map(); w0.pets.forEach(p => before.set(p.id, { tier: p.tier | 0, pw: R.petPower ? R.petPower(p) : 0, dead: !!p.dead, rel: p.released, why: R.retireSpareWhy(p, tip), z: !!(p.zombie && !p.zombie.end), stage: p.stage, species: p.species }));
    const n0 = w0.pets.length; w0 = null;
    R._setRetireTierActivation(nb);
    let w1;
    try { w1 = R.replay(rows, H(nb), [], Object.assign(opts(nb), { _forkUse: tip })); } finally { R._setRetireTierActivation(RG); }
    const left = new Set(w1.pets.map(p => p.id)), gone = [];
    before.forEach((v, id) => { if (!left.has(id)) gone.push(Object.assign({ id }, v)); });
    const by = {}; gone.forEach(g => { const k = g.rel ? 'used up' : ['Common', 'Uncommon', 'Rare', 'Legendary'][g.tier]; by[k] = (by[k] || 0) + 1; });
    console.log('live ' + tip + ': ' + n0 + ' pets, ' + gone.length + ' leave at the gate (' + JSON.stringify(by) + '), ' + w1.pets.length + ' stay');
    ok(gone.length > 0, 'pets leave at the gate on the real chain');
    ok(gone.every(g => g.dead || g.rel), 'every pet that leaves is dead or used up');
    ok(gone.every(g => g.stage !== 5 && !(g.rel ? ['sabo', 'community', 'mythic', 'rare-species', 'grant', 'deed', 'event', 'legend-hatch', 'weird'].indexOf(g.why) >= 0 : (g.why && g.why !== 'legendary'))), 'no pet with a keep reason leaves');
    ok(gone.every(g => g.rel || g.tier !== 3 || g.pw < 135), 'no dead Legendary of power 135+ leaves');
    ok(gone.every(g => g.id !== 1765), 'Sabo stays');
    w1 = null;
  }
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
