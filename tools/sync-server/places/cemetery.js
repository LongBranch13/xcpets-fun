'use strict';
/* The Cemetery's place pack (Dec 4 2026, Jake: "the cemetery needs totally rebuilt ... nearly unplayable").
 * The old page loaded the whole game into the browser (every pet, every grave, the rules) and then walked it on every tap, so big
 * wallets froze. Now the check service's world (already at the newest block, see checker.js) answers the few things one screen shows:
 *   view=home                     my zombies, my discard pile (offerable pets by rarity), my held seances, prices
 *   view=grave&id=G               one grave: the grave, its altar, what I already hold on it, and my offerable pets in the exact order a
 *                                 count burn (pet:sr:G:R12L40) takes them, each with the share of power it adds
 *   view=zombie&id=Z              one of my zombies: hunger, power, halo chance, and my pets in meal / halo order
 *   view=hunt                     other players' FERAL zombies anyone can hunt now (Dec 7 2026: hunts moved off the classic page), the
 *                                 Zombie Hunters board and the hunt price
 *   view=hunters&id=Z&page=P      my pets that can hunt zombie Z, strongest first (grudge bonus included), 24 a page; the rules' own
 *                                 cemHuntWhy runs only for the pets on that page (the classic picker's hunt-fast rule)
 *   view=meals&id=Z&page=P        PICK THE MEAL (Evan, Dec 9 2026): my Mythics zombie Z can be told to eat (pet:unleash:Z:M), strongest
 *                                 first, 24 a page (safe-marked ones too: naming one is the choice)
 *   view=moments                  my confirmed Cemetery moments of the last week, to animate with the old page's own scenes (cem-anim.js)
 *   view=plan&kind=K&id=X&cnt=C.U.R.L   the exact burn(s) for that many pets of each rarity (the rules' own cemCountPlan), priced, with the
 *                                 rules' own dry run (sendBlock) and preview. Kinds: seance, zfeed, rpl, resurrect, raise, hunt (with=A:
 *                                 my pet A hunts zombie id), unleash (the Mythic God road's first burn; with=M names the Mythic it eats).
 * The zombie and grave screens also carry `road`: the Road to Mythic God panel, drawn by the old page's own js/v2-mg-road.js on the
 * server's world (one copy of the road's words and maths), and `unleash` when the wallet's zombie can be unleashed now.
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
  return { grave: card(V, G), road: road(env, G), view: v, whyMe: whyMe, need: need, needLabel: V.TIER_LABELS[need], held: held ? { n: held.n, pets: heldPets.map(p => ({ id: p.id, tier: tierOf(p.tier) })), gear: held.gear.length, s: heldS, closesAt: held.closesAt } : null,
    lists: lists, graveGear: graveGear, gf: r6(pv.gf), deathPower: pv.deathPower, cap: pv.deathPower ? r6(pv.ceiling / pv.deathPower) : (G.mgDead ? V.MG.ZCAP : 3), flat: rest, costs: costs(env), miles: ((V.CEM && V.CEM.MILESTONES) || []).map(m => [m.at, m.name]) };
}
function zombie(env, q) {
  const V = env.V, w = env.w, b = env.b, Z = w.byId[q.id];
  if (!Z || !V.isZ(Z)) return { error: 'not a zombie' };
  const v = slimView(V.cemView(w, Z, b)), mine = !!env.me && Z.owner === env.me;
  const feed = mine ? pickLists(env, Z.id, 'zfeed').map(x => ({ n: x.n, ripe: x.list.map(p => (p.neglected ? 1 : 0)), stage: x.list.map(p => p.stage | 0) })) : null;
  const hw = env.me && !mine ? V.cemHuntWhy(w, -1, Z.id, env.me, b) : 'connect a wallet first';
  return { zombie: card(V, Z), road: road(env, Z), unleash: unleashOf(env, Z), huntable: !hw || hw === 'hunter must be your pet', huntCost: V.cemCost(w, 'hunt', b), view: v, mine: mine, feed: feed, halo: mine && !(Z.zombie && Z.zombie.mfed) ? haloCurve(env, Z) : null, costs: costs(env) };
}
/* Halo points (Resurrection pledges, pet:rr:Z:L3R5): every pet costs the same XCPETS, but a Legendary is worth 33 points and a Common 1
 * (Evan, Dec 3 2026: 1,000 pets and 8,625 XCPETS for a chance a few Legendaries would nearly have reached). So the page offers pets best
 * value first: highest rarity first, and inside a rarity the order the count burn takes them. curve[n] = the Resurrection chance after the
 * first n of that order, worked out by the rules' own cemResInfo on a copy of the zombie (nothing in the world changes). */
const HALO_MAX = 400;
function haloCurve(env, Z) {
  const V = env.V, w = env.w, b = env.b, by = V.cemCountPick(w, env.me, Z.id, b, 'rpl'), order = [];
  for (let k = 3; k >= 0 && order.length < HALO_MAX; k--) for (const p of by[k]) { if (order.length >= HALO_MAX) break; order.push({ id: p.id, t: k }); }
  /* ONE SACRIFICE (Dec 8 2026, place-cem-test 'halo plan undefined'): once the halo bar is full and the zombie is at its power ceiling the rules
     refuse more pets (cemCountPlan null = 'these pets could not be packed'), so the slider stops at the most the burn can really take.
     Refusal only grows with more pets, so a binary search over cemCountPlan finds that count in ~9 tries. */
  const fits = n => !!V.cemCountPlan(w, 'rpl', Z.id, order.slice(0, n).map(e => e.id), env.me, b);
  if (order.length && fits(1) && !fits(order.length)) { let lo = 1, hi = order.length; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; } order.length = lo; }
  const z0 = Z.zombie, now = V.cemResInfo(w, Z, b), curve = [now.chance], tiers = [];
  const add = [];
  for (const e of order) { add.push({ id: e.id }); tiers.push(e.t);
    const fake = Object.assign({}, Z, { zombie: Object.assign({}, z0, { rpl: (z0.rpl || []).concat(add) }) });
    curve.push(V.cemResInfo(w, fake, b).chance); }
  /* the first few of each rarity in the order the burn takes them, so the halo scene (js/v2-halo-shrine.js) flies the real pets */
  const pics = by.map(L => L.slice(0, PICS).map(p => ({ id: p.id, tier: tierOf(p.tier), stage: p.stage | 0, art: p.art || null, name: p.name || null })));
  return { avail: by.map(L => L.length), tiers: tiers, curve: curve, points: now.points, chance: now.chance, pics: pics };
}

/* ---------- the Road to Mythic God (Dec 7 2026) ----------
 * js/v2-mg-road.js is display code the classic page runs in the browser on a world. Here it runs once per rules object in a small vm with
 * window.V2Rules = the check world's rules, so the lean page shows the very same panel (steps, honest one-try warning, odds ceiling). */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROAD_SRC = path.join(__dirname, '..', '..', '..', 'js', 'v2-mg-road.js'), ROADS = new WeakMap();
function roadApi(V) {
  if (ROADS.has(V)) return ROADS.get(V);
  let api = null;
  try { const win = { V2Rules: V }; const c = vm.createContext({ window: win, document: { getElementById: () => null, createElement: () => ({}), head: null, documentElement: null } });
    vm.runInContext(fs.readFileSync(ROAD_SRC, 'utf8'), c, { filename: 'v2-mg-road.js' }); api = win.V2MgRoad || null; } catch (e) { api = null; }
  ROADS.set(V, api); return api;
}
function road(env, p) { if (!p) return null; const R = roadApi(env.V); if (!R) return null; try { return R.html(env.w, p, env.me || null, env.b) || null; } catch (e) { return null; } }
/* unleash: the wallet's own feral zombie, when the rules would take it now (mgView.unleashWhy null and a Mythic to eat) */
function unleashOf(env, Z) {
  const V = env.V; if (!env.me || !Z || Z.owner !== env.me || !V.mgView || !V.mgPlan) return null;
  let v = null; try { v = V.mgView(env.w, Z, env.b); } catch (e) { v = null; }
  if (!v || !v.on || v.fed || v.mythicZombie || v.unleash || v.unleashWhy || !((v.edible && v.edible.length) || (v.pickable && v.pickable.length))) return null;
  return { cost: V.mgPlan(env.w, Z.id, env.b).amount, edible: (v.edible || []).length, pick: !!(V.mgPickOn && V.mgPickOn(env.b)), pickable: (v.pickable || []).length };
}
/* PICK THE MEAL: my Mythics this zombie can be told to eat, strongest first (a God rises from the eaten Mythic's stats) */
const MEAL_PAGE = 24;
function meals(env, q) {
  const V = env.V, w = env.w, b = env.b, Z = w.byId[q.id], u = unleashOf(env, Z);
  if (!u) return { error: 'this zombie can\'t be unleashed now' };
  if (!u.pick) return { error: 'picking the Mythic opens at a later block: for now the block hash picks' };
  const page = Math.max(0, Math.min(400, q.page | 0)), ids = V.mgPickable(w, env.me, b);
  const rows = ids.map(id => w.byId[id]).filter(Boolean).map(p => ({ p: p, power: V.petPower(p) })).sort((a, c) => c.power - a.power || a.p.id - c.p.id);
  const out = rows.slice(page * MEAL_PAGE, (page + 1) * MEAL_PAGE).map(r => { const c = card(V, r.p); c.power = Math.round(r.power * 100) / 100; if (r.p.mgSafe === env.me) c.safe = 1; return c; });
  return { zombie: card(V, Z), rows: out, page: page, more: rows.length > (page + 1) * MEAL_PAGE, total: rows.length, cost: u.cost };
}
/* ---------- hunts (Dec 7 2026: off the classic page) ---------- */
const ZIDX = new WeakMap(); /* world -> { tip, ids }: every zombie, found once per block (the check world moves in place) */
function zombieIds(env) { const w = env.w, V = env.V, k = ZIDX.get(w); if (k && k.tip === w.tip && k.n === w.pets.length) return k.ids;
  const ids = []; for (const p of w.pets) if (p && V.isZ(p)) ids.push(p.id); ZIDX.set(w, { tip: w.tip, n: w.pets.length, ids: ids }); return ids; }
function hunt(env) {
  const V = env.V, w = env.w, b = env.b, prey = []; let calm = 0;
  for (const id of zombieIds(env)) { const Z = w.byId[id]; if (!Z || !V.isZ(Z) || (env.me && Z.owner === env.me)) continue;
    const v = /** @type {any} */ (slimView(V.cemView(w, Z, b)) || {}); if (v.mfed) continue;
    if (!v.feral || V.mgPending(w, Z.id)) { calm++; continue; }
    const c = card(V, Z); c.view = { power: v.power, crumbleIn: v.crumbleIn, feral: 1 }; prey.push(c); }
  prey.sort((a, c) => (a.view.crumbleIn || 0) - (c.view.crumbleIn || 0) || a.id - c.id);
  const HB = (w.cem && w.cem.huntedBy) || {}, top = Object.keys(HB).sort((a, c) => HB[c] - HB[a]).slice(0, 5).map(a => ({ addr: a, n: HB[a] }));
  return { prey: prey.slice(0, 60), more: Math.max(0, prey.length - 60), calm: calm, top: top, cost: V.cemCost(w, 'hunt', b), revised: !!(V.huntRulesOn && V.huntRulesOn(b)) };
}
const HUNT_PAGE = 24;
function hunters(env, q) {
  const V = env.V, w = env.w, b = env.b, Z = w.byId[q.id];
  if (!Z || !V.isZ(Z)) return { error: 'not a zombie' };
  if (!env.me) return { error: 'connect a wallet first' };
  const zw = V.cemHuntWhy(w, -1, Z.id, env.me, b); /* the zombie's own reasons first (not feral, unleashed, yours); -1 = no hunter yet */
  if (zw && zw !== 'hunter must be your pet') return { error: zw };
  if (Z.owner === env.me) return { error: 'you cannot hunt your own zombie' };
  const revised = !!(V.huntRulesOn && V.huntRulesOn(b)), G = (w.cem && w.cem.grudges) || {}, page = Math.max(0, Math.min(400, q.page | 0));
  const mine = (V.ownerPets ? V.ownerPets(w, env.me) : w.pets.filter(p => p && p.owner === env.me)).filter(p => p && p.owner === env.me && !p.dead && !p.released && !V.isZ(p) && p.id !== Z.id);
  const rows = mine.map(p => ({ p: p, power: V.petPower(p) * (revised && G[p.id + ':' + Z.id] ? 1 + V.huntQuote(w, p.id, Z.id, b).bonus / 100 : 1) }));
  rows.sort((a, c) => c.power - a.power || a.p.id - c.p.id);
  const want = (page + 1) * HUNT_PAGE, ready = []; let scanned = 0, skipped = 0;
  while (ready.length < want && scanned < rows.length) { const r = rows[scanned++]; if (V.cemHuntWhy(w, r.p.id, Z.id, env.me, b)) { skipped++; continue; } ready.push(r); }
  const out = ready.slice(page * HUNT_PAGE, want).map(r => { const q2 = V.huntQuote(w, r.p.id, Z.id, b), c = card(V, r.p); c.power = Math.round(r.power * 100) / 100; c.cost = q2.amount; c.credit = q2.credit || 0; c.grudge = q2.bonus || 0; return c; });
  return { zombie: card(V, Z), zpower: Math.round(V.petPower(Z) * (revised ? 0.9 : 1) * 100) / 100, revised: revised, rows: out, page: page,
    more: scanned < rows.length || ready.length > want, total: rows.length, busy: skipped, cost: V.cemCost(w, 'hunt', b) };
}
/* why the rules' planner gave no burn: the ONE answer for a refused plan (Dec 8 2026: the page said only "these pets could not be packed
 * into a burn" even when the rules knew why).
 * 1. One Sacrifice (Dec 7 2026, Evan's #12404: 3 picked, only the first filled the bar): once the halo bar is full and the zombie is at its
 *    power ceiling more pets add nothing, so say how many still count ({ useful: m }). The rules' own planner on the first m pets of the
 *    count pick; more pets never waste less, so the largest accepted m is found by halving.
 * 2. Otherwise ask the rules' own check before signing about the same pets as a plain list burn (number order, waiting burns counted; the
 *    check reads the list even when it is too long for one real tag, it is never signed): the shortest refused start names the pet. */
function noPlanWhy(env, kind, id, ids) {
  const V = env.V, w = env.w, b = env.b;
  if (KINDS[kind] && V.cemCountOn && !V.cemCountOn(b)) return { error: 'burns by count are not open yet: use cemetery.html?classic=1' };
  if ((kind === 'zfeed' || kind === 'rpl') && ids.length > 1) {
    const okN = n => !!V.cemCountPlan(w, kind, id, ids.slice(0, n), env.me, b);
    if (okN(1)) { let lo = 1, hi = ids.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (okN(m)) lo = m; else hi = m; }
      return { error: 'the halo bar fills and this zombie is at its power ceiling: only ' + lo + ' of these ' + ids.length + ' pets would add anything, so pick ' + lo, useful: lo }; }
  }
  if (ids && ids.length) {
    const s = ids.map(Number).sort((x, y) => x - y), pend = env.pending || [];
    const ask = n => { try { const lp = V.cemPlan(w, kind, id, s.slice(0, n), b); return !lp || !lp.tag ? undefined : (V.sendBlock(w, { tag: lp.tag, amount: lp.amount }, w.tip, { me: env.me, pending: pend.slice() }) || null); } catch (e) { return undefined; } };
    let why = ask(s.length);
    if (!why) { let lo = 0, hi = s.length, best = null; while (hi - lo > 1) { const m = (lo + hi) >> 1, r = ask(m); if (r) { best = r; hi = m; } else if (r === undefined) hi = m; else lo = m; } why = best; }
    if (why) return { error: why };
    if (KINDS[kind]) return { error: 'your discards changed since this screen loaded: refresh and pick again' };
  }
  return { error: 'this burn could not be built right now: refresh and try again' };
}
/* the exact burns for cnt pets of each rarity (or a plain resurrect / raise), each with the rules' dry run */
function plan(env, q) {
  const V = env.V, w = env.w, b = env.b, id = +q.id, kind = String(q.kind || '');
  if (!env.me) return { error: 'connect a wallet first' };
  let plans = null, ids = [];
  if (kind === 'resurrect' || kind === 'raise') plans = [V.cemPlan(w, kind, id, null, b)];
  else if (kind === 'hunt') { const a = q.with | 0, hw = V.cemHuntWhy(w, a, id, env.me, b); if (hw) return { error: hw };
    const h = V.cemHuntPlan(w, a, id, b), A = w.byId[a], Z = w.byId[id]; h.label = 'Hunt ' + ((Z && Z.name) || 'Zombie') + ' #' + id + ' with ' + ((A && A.name) || 'Pet') + ' #' + a; plans = [h]; }
  else if (kind === 'unleash') { const Z = w.byId[id], u = unleashOf(env, Z); if (!u) { let v = null; try { v = Z && V.mgView(w, Z, b); } catch (e) { v = null; } let r = null; if (!(v && v.unleashWhy) && Z && Z.owner === env.me) { try { r = V.mgUnleashWhy(w, Z, Z.owner, b); } catch (e) { r = null; } } /* a Mythic zombie's view has no unleashWhy */ return { error: (v && v.unleashWhy) || r || 'this zombie can\'t be unleashed now' }; }
    const m = q.with != null && q.with !== '' ? Number(q.with) : null; /* PICK THE MEAL */
    if (m != null) { if (!u.pick) return { error: 'picking the Mythic opens at a later block: for now the block hash picks' }; if (!(m > 0) || m !== Math.floor(m)) return { error: 'pick a Mythic' };
      const pw = V.mgPickWhy(w, m, env.me, b); if (pw) return { error: pw }; }
    const M = m != null ? w.byId[m] : null;
    plans = [Object.assign(V.mgPlan(w, id, b, m), { label: 'Unleash ' + ((Z && Z.name) || 'Zombie') + ' #' + id + (M ? ' to eat ' + (M.name || 'Mythic') + ' #' + m : '') })]; }
  else if (KINDS[kind]) {
    const cnt = String(q.cnt || '').split('.').map(x => Math.max(0, Math.min(V.CEM_COUNT_MAX * 10, x | 0)));
    if (cnt.length !== 4 || !(cnt[0] + cnt[1] + cnt[2] + cnt[3] > 0)) return { error: 'pick at least one pet' };
    const by = V.cemCountPick(w, env.me, id, b, kind);
    for (let k = 0; k < 4; k++) { if (cnt[k] > by[k].length) return { error: 'only ' + by[k].length + ' ' + V.TIER_LABELS[k] + ' pets can go in' }; by[k].slice(0, cnt[k]).forEach(p => ids.push(p.id)); }
    plans = V.cemCountPlan(w, kind, id, ids, env.me, b);
  } else return { error: 'unknown burn' };
  if (!plans || !plans.length || plans.some(p => !p || !p.tag || p.ok === false)) return noPlanWhy(env, kind, id, ids);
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
module.exports = { views: { home, grave, zombie, plan, moments, hunt, hunters, meals }, LIST_MAX, _card: card };
