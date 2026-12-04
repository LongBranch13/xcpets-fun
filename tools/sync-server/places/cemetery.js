'use strict';
/* The Cemetery's place pack (Dec 4 2026, Jake: "the cemetery needs totally rebuilt ... nearly unplayable").
 * The old page loaded the whole game into the browser (every pet, every grave, the rules) and then walked it on every tap, so big
 * wallets froze. Now the check service's world (already at the newest block, see checker.js) answers the few things one screen shows:
 *   view=home                     my zombies, my discard pile (offerable pets by rarity), my held seances, prices
 *   view=grave&id=G               one grave: the grave, its altar, what I already hold on it, and my offerable pets in the exact order a
 *                                 count burn (pet:sr:G:R12L40) takes them, each with the share of power it adds
 *   view=zombie&id=Z              one of my zombies: hunger, power, halo chance, and my pets in meal / halo order
 *   view=moments                  my confirmed Cemetery moments of the last week, to animate with the old page's own scenes (cem-anim.js)
 *   view=plan&kind=K&id=X&cnt=C.U.R.L   the exact burn(s) for that many pets of each rarity (the rules' own cemCountPlan), priced, with the
 *                                 rules' own dry run (sendBlock) and preview. Kinds: seance, zfeed, rpl, resurrect, raise.
 * Display and planning only: it reads the world and never changes it. Every burn still passes the sign gate (js/v2-wallet.js), which asks
 * POST /xp/v1/check before the wallet window opens. Test: node tools/place-cem-test.js. */

const Anim = require('./cem-anim');
const PICS = 8; /* per rarity: pets the altar draws as they are thrown (lean-stage, js/v2-cemetery-altar.js) */
const LIST_MAX = 600; /* per rarity: far past where one more pet still adds power (shares shrink as keep falls) */
const KINDS = { seance: 'seance', zfeed: 'zfeed', rpl: 'rpl' };
function tierOf(x) { return Math.max(0, Math.min(3, x | 0)); }
function r6(x) { return Math.round(x * 1e6) / 1e6; }
function card(V, p) {
  if (!p) return null;
  const o = { id: p.id, name: p.name || null, species: p.species, spl: V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species, tier: tierOf(p.tier), stage: p.stage | 0,
    owner: typeof p.owner === 'string' ? p.owner : '', art: p.art || null };
  if (p.mgDead) o.mgDead = 1; if (p.hybrid) o.hybrid = 1; if (p.dead) o.dead = 1; if (V.isZ(p)) o.zombie = 1; if (p.feral) o.feral = 1;
  if (p.deathBlock != null) o.died = p.deathBlock; if (p.zCrumbles) o.crumbles = p.zCrumbles; if (p.graveState) o.graveState = p.graveState;
  return o;
}
/* the offerable pets of `me` for a target, in the order the count burn takes them, with each one's power share on grave G (seance) */
function pickLists(env, target, kind) {
  const by = env.V.cemCountPick(env.w, env.me, target, env.b, kind);
  return by.map(L => ({ n: L.length, list: L.slice(0, LIST_MAX) }));
}
function costs(env) {
  const V = env.V, w = env.w, b = env.b;
  return { pledge: V.cemCost(w, 'pledge', b), raise: V.cemCost(w, 'raise', b), zmeal: V.cemCost(w, 'zmeal', b), rpl: V.cemCost(w, 'rpl', b), resurrect: V.cemCost(w, 'resurrect', b),
    seance1: V.cemRunsCost(w, 'seance', 1, b), seance0: V.cemRunsCost(w, 'seance', 1, b) - V.cemRunsCost(w, 'alt', 1, b) };
}
function home(env) {
  const V = env.V, w = env.w, me = env.me, b = env.b, zombies = [], held = [];
  if (me) {
    for (const p of V.ownerPets ? V.ownerPets(w, me) : (w.pets || []).filter(x => x && x.owner === me)) {
      if (!p || p.owner !== me || !V.isZ(p)) continue;
      const c = card(V, p); c.view = slimView(V.cemView(w, p, b)); zombies.push(c);
    }
    const alt = (w.cem && w.cem.altars) || {};
    for (const gid of Object.keys(alt)) { const A = alt[gid]; if (!A || A.status !== 'open') continue; const h = V.cemHeld(w, +gid, me, b); if (h) held.push({ grave: card(V, w.byId[gid]), n: h.n, closesAt: h.closesAt }); }
  }
  const pile = me ? pickLists(env, -1, 'seance').map(x => x.n) : [0, 0, 0, 0];
  zombies.sort((a, c) => (a.view && a.view.hungerLeft != null ? a.view.hungerLeft : 1e9) - (c.view && c.view.hungerLeft != null ? c.view.hungerLeft : 1e9) || a.id - c.id);
  return { zombies: zombies, held: held, pile: pile, costs: costs(env) };
}
function slimView(v) {
  if (!v) return null; const o = {};
  for (const k of Object.keys(v)) { const x = v[k]; if (k === 'res' && x) { o.res = { points: x.points, chance: x.chance, bonus: x.bonus, pets: (x.pets || []).length, gear: (x.gear || []).length }; continue; }
    if (k === 'givers' && x && typeof x === 'object') { o.givers = Array.isArray(x) ? x.length : Object.keys(x).length; continue; }
    if (x == null || typeof x !== 'object') o[k] = x; else if (k === 'altar' || k === 'rest' || k === 'headStart' || k === 'unleash' || k === 'mfed') o[k] = JSON.parse(JSON.stringify(x)); }
  return o;
}
function grave(env, q) {
  const V = env.V, w = env.w, b = env.b, G = w.byId[q.id];
  if (G && V.isZ(G)) return { error: 'not a grave', risen: G.id }; /* it rose: the page opens its zombie screen */
  if (!G || !G.dead || G.community || G.released) return { error: 'not a grave' };
  const v = slimView(V.cemView(w, G, b)), need = G.mgDead ? V.MG.NEED_TIER : Math.max(0, tierOf(G.tier) - 1);
  const held = env.me ? V.cemHeld(w, G.id, env.me, b) : null;
  const L = env.me ? pickLists(env, G.id, 'seance') : [0, 1, 2, 3].map(() => ({ n: 0, list: [] }));
  const heldPets = held ? held.pets.map(id => w.byId[id]).filter(Boolean) : [];
  const flat = [].concat(heldPets, L[0].list, L[1].list, L[2].list, L[3].list);
  const pv = V.cemPreview(w, G, flat, [], b);
  let i = 0; const shares = e => r6(e.share);
  const heldS = heldPets.map(() => shares(pv.list[i++]));
  const lists = L.map(x => ({ n: x.n, s: x.list.map(() => shares(pv.list[i++])), ripe: x.list.map(p => (p.neglected ? 1 : 0)),
    pics: x.list.slice(0, PICS).map(p => ({ id: p.id, tier: tierOf(p.tier), stage: p.stage | 0, art: p.art || null, name: p.name || null })) })); /* the first few in burn order, so the altar can throw the real pets */
  const graveGear = pv.list.slice(i).map(shares); /* the grave's own gear always goes in (cemGraveGear) */
  const rest = !!(v && v.state === 'resting');
  /* cemView answers "can anyone raise it"; a head start or a rested zombie belongs to one wallet, so say it for the wallet asking */
  let whyMe = v && v.why ? v.why : null;
  if (!whyMe && v && v.headStart && v.headStart.owner !== env.me) whyMe = 'the last owner has a head start on this Mythic grave for ' + v.headStart.left + ' more block' + (v.headStart.left === 1 ? '' : 's') + ' (about ' + Math.max(1, Math.round(v.headStart.left / 6)) + ' h)';
  if (!whyMe && v && v.rest && v.rest.owner !== env.me) whyMe = 'only its owner can raise this rested zombie';
  return { grave: card(V, G), view: v, whyMe: whyMe, need: need, needLabel: V.TIER_LABELS[need], held: held ? { n: held.n, pets: heldPets.map(p => ({ id: p.id, tier: tierOf(p.tier) })), gear: held.gear.length, s: heldS, closesAt: held.closesAt } : null,
    lists: lists, graveGear: graveGear, gf: r6(pv.gf), deathPower: pv.deathPower, cap: pv.deathPower ? r6(pv.ceiling / pv.deathPower) : (G.mgDead ? V.MG.ZCAP : 3), flat: rest, costs: costs(env), miles: ((V.CEM && V.CEM.MILESTONES) || []).map(m => [m.at, m.name]) };
}
function zombie(env, q) {
  const V = env.V, w = env.w, b = env.b, Z = w.byId[q.id];
  if (!Z || !V.isZ(Z)) return { error: 'not a zombie' };
  const v = slimView(V.cemView(w, Z, b)), mine = !!env.me && Z.owner === env.me;
  const feed = mine ? pickLists(env, Z.id, 'zfeed').map(x => ({ n: x.n, ripe: x.list.map(p => (p.neglected ? 1 : 0)), stage: x.list.map(p => p.stage | 0) })) : null;
  return { zombie: card(V, Z), view: v, mine: mine, feed: feed, halo: mine && !(Z.zombie && Z.zombie.mfed) ? haloCurve(env, Z) : null, costs: costs(env) };
}
/* Halo points (Resurrection pledges, pet:rr:Z:L3R5): every pet costs the same XCPETS, but a Legendary is worth 33 points and a Common 1
 * (Evan, Dec 3 2026: 1,000 pets and 8,625 XCPETS for a chance a few Legendaries would nearly have reached). So the page offers pets best
 * value first: highest rarity first, and inside a rarity the order the count burn takes them. curve[n] = the Resurrection chance after the
 * first n of that order, worked out by the rules' own cemResInfo on a copy of the zombie (nothing in the world changes). */
const HALO_MAX = 400;
function haloCurve(env, Z) {
  const V = env.V, w = env.w, b = env.b, by = V.cemCountPick(w, env.me, Z.id, b, 'rpl'), order = [];
  for (let k = 3; k >= 0 && order.length < HALO_MAX; k--) for (const p of by[k]) { if (order.length >= HALO_MAX) break; order.push({ id: p.id, t: k }); }
  const z0 = Z.zombie, now = V.cemResInfo(w, Z, b), curve = [now.chance], tiers = [];
  const add = [];
  for (const e of order) { add.push({ id: e.id }); tiers.push(e.t);
    const fake = Object.assign({}, Z, { zombie: Object.assign({}, z0, { rpl: (z0.rpl || []).concat(add) }) });
    curve.push(V.cemResInfo(w, fake, b).chance); }
  return { avail: by.map(L => L.length), tiers: tiers, curve: curve, points: now.points, chance: now.chance };
}
/* the exact burns for cnt pets of each rarity (or a plain resurrect / raise), each with the rules' dry run */
function plan(env, q) {
  const V = env.V, w = env.w, b = env.b, id = +q.id, kind = String(q.kind || '');
  if (!env.me) return { error: 'connect a wallet first' };
  let plans = null, ids = [];
  if (kind === 'resurrect' || kind === 'raise') plans = [V.cemPlan(w, kind, id, null, b)];
  else if (KINDS[kind]) {
    const cnt = String(q.cnt || '').split('.').map(x => Math.max(0, Math.min(V.CEM_COUNT_MAX * 10, x | 0)));
    if (cnt.length !== 4 || !(cnt[0] + cnt[1] + cnt[2] + cnt[3] > 0)) return { error: 'pick at least one pet' };
    const by = V.cemCountPick(w, env.me, id, b, kind);
    for (let k = 0; k < 4; k++) { if (cnt[k] > by[k].length) return { error: 'only ' + by[k].length + ' ' + V.TIER_LABELS[k] + ' pets can go in' }; by[k].slice(0, cnt[k]).forEach(p => ids.push(p.id)); }
    plans = V.cemCountPlan(w, kind, id, ids, env.me, b);
  } else return { error: 'unknown burn' };
  if (!plans || !plans.length || plans.some(p => !p || !p.tag)) return { error: 'these pets could not be packed into a burn' };
  const pending = (env.pending || []).slice(), out = [];
  let why = null;
  for (const p of plans) {
    const o = { tag: p.tag, amount: p.amount, label: p.label || p.tag, count: p.count || null };
    if (!why) { why = V.sendBlock(w, o, w.tip, { me: env.me, pending: pending }) || null; if (!why) pending.push(o.tag); }
    out.push(o);
  }
  let preview = null;
  if (kind === 'seance') { const G = w.byId[id], h = V.cemHeld(w, id, env.me, b), pets = ids.concat(h ? h.pets : []).map(x => w.byId[x]).filter(Boolean); const pv = V.cemPreview(w, G, pets, [], b); preview = { times: pv.times, power: pv.power, milestone: pv.milestone, deathPower: pv.deathPower }; }
  return { plans: out, why: why, total: out.reduce((a, p) => a + (+p.amount || 0), 0), n: ids.length, preview: preview };
}
/* view=moments: my confirmed Cemetery moments (raises, rolls, meals, pledges, hunts, feral, Mythic God) for the page to animate (cem-anim.js) */
function moments(env) { return { anim: env.me ? Anim.events(env.w, env.V, env.me, env.w.tip) : null }; }
module.exports = { views: { home, grave, zombie, plan, moments }, LIST_MAX, _card: card };
