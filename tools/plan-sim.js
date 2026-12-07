#!/usr/bin/env node
/* Planner simulator (Dec 2 2026, place-by-place audit; dev tooling, not a test, not loaded by any page). Replays api/boot.json once, then for
 * each wallet of tools/wallet-ladder/ladder.json asks the game's own planners what a player would be asked to sign today, and plays those
 * burns, in order and in one block, through the real rules on a copy-on-write world (V2Rules.dryWorld). Reports per wallet and planner:
 *   refused  = the pre-sign check (sendBlock, my earlier planned burns pending) says no, so the button would not work
 *   rejected = the rules would reject the burn after signing (XCPETS for nothing: top severity)
 *   waste    = XCPETS paid above the meals of the pets the burn really fed
 *   ms       = time the planner took (a page runs it in a tap)
 * Planners: daily chores (dailyChoresPlan), Feed all hungry (feedQueue, by pet numbers), one-burn feeding (feedRunsQueue). More places add theirs here.
 *   node tools/feed-pull.js && node --max-old-space-size=9000 tools/plan-sim.js [--rungs owner,huge] [--json out.json] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
const SCRIPTS = ['js/species-registry.js', 'rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js', 'js/v2-sales.js', 'js/block-hashes.js'];
const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, URLSearchParams, URL, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')) };
win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, body: null, documentElement: { style: {} } };
win.addEventListener = () => {}; win.window = win; win.self = win;
const c = vm.createContext(win), EXP = 'sendBlock: sendBlock,';
for (const f of SCRIPTS) { if (f === '@LIVE') { vm.runInContext('window.LiveEngine={RealCore:window.RealCore,Chain:window.Chain&&window.Chain.Chain,CFG:window.XCPETS_CONFIG}', c); continue; }
  const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue; let s = fs.readFileSync(p, 'utf8');
  if (f === 'js/v2-rules.js') { if (s.split(EXP).length !== 2) throw new Error('plan-sim: export anchor not found once'); s = s.replace(EXP, () => EXP + ' __handle: function (w, r, t, a, bh, L) { return handle(w, r, t, a, bh, L); },'); }
  vm.runInContext(s, c, { filename: f }); }
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8')), V = c.V2Rules;
const H = Object.assign({}, c.XCPETS_BLOCK_HASHES, boot.hashes), dex = boot.dex && c.V2Sales && c.V2Sales.normalizeDex ? c.V2Sales.normalizeDex(boot.dex) : boot.dex || undefined;
const t0 = Date.now(), w = V.replay(boot.rows, H, [], { tip: boot.tip, live: c.LiveEngine.RealCore, dex }), tip = w.tip || boot.tip, nb = tip + 1;
console.log('replayed to ' + tip + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s, ' + w.pets.length + ' pets');
const ladder = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')).rungs, want = opt('--rungs') ? opt('--rungs').split(',') : Object.keys(ladder);
const PLANNERS = {
  chores: (me) => { const r = V.dailyChoresPlan(w, me, nb); return r ? r.plans : []; },
  feedQueue: (me) => V.feedQueue(w, me, null, nb) || [],
  feedRuns: (me) => V.feedRunsQueue(w, me, null, nb) || [],
  /* Cemetery: feed my first living zombie N of my on-chain discards, as the meal sheet does (fewest burns of count / runs / id lists) */
  zMeal30: (me) => zMeal(me, 30), zMeal500: (me) => zMeal(me, 500),
  /* Cemetery altar: seance on the easiest grave I can raise with N of my discards as the slider picks them (count order), and a hand pick
   * (every 3rd offerable pet, not count order) that falls back to runs / id lists, as js/v2-cemetery-altar.js plans() does */
  seance12: (me) => seance(me, 12, false), seance60: (me) => seance(me, 60, false), seanceHand: (me) => seance(me, 30, true),
  /* Resurrection pledges (pet:rr) on my first living zombie, ripe last */
  rpl20: (me) => zKind(me, 'rpl', 20),
  /* Meat Grinder: the page's grindPlan, all / 100 / keep Rare+ */
  grind: (me) => grindP(me, 0, null), grind100: (me) => grindP(me, 100, null), grindKeepR: (me) => grindP(me, 0, 1)
};
function cemPlans(me, kind, id, ids) { if (!ids.length) return []; const num = (a, z) => a - z;
  const chunks = list => { const res = []; let cur = []; list.forEach(x => { const t = cur.concat([x]); if (!cur.length || V.cemPlan(w, kind === 'seance' ? 'seance' : kind, id, t, nb).ok) cur = t; else { res.push(cur); cur = [x]; } }); if (cur.length) res.push(cur); return res; };
  const pc = chunks(ids.slice().sort(num)), cn = V.cemCountPlan(w, kind, id, ids, me, nb); if (cn && cn.length <= pc.length) return cn;
  const rn = V.cemRunsPlan(w, kind, id, ids, me, nb); if (rn && rn.length <= pc.length) return rn;
  return pc.map((ch, i) => V.cemPetAmount(w, V.cemPlan(w, kind === 'seance' && i < pc.length - 1 ? 'pledge' : kind, id, ch, nb), nb)); }
function seance(me, n, hand) { const gs = V.cemGraves(w, nb, { raisable: true, sort: 'easiest' }); let G = null;
  for (const g of gs) { if (!V.cemGraveWhy(w, w.byId[g.id], me, nb)) { G = g; break; } } if (!G) return [];
  const by = V.cemCountPick(w, me, G.id, nb, 'seance'); let ids = [];
  if (hand) { const all = [].concat(by[3], by[2], by[1], by[0]).filter((p, i) => i % 3 === 0); ids = all.slice(0, n).map(p => p.id); }
  else for (let k = 3; k >= 0 && ids.length < n; k--) by[k].slice(0, n - ids.length).forEach(p => ids.push(p.id));
  return cemPlans(me, 'seance', G.id, ids); }
function zKind(me, kind, n) { const z = w.pets.find(p => p.owner === me && V.isZ(p) && !p.dead && !p.released && !(V.isMythicFed && V.isMythicFed(p))); if (!z) return [];
  const by = V.cemCountPick(w, me, z.id, nb, kind), ids = []; for (let k = 0; k < 4 && ids.length < n; k++) by[k].slice(0, n - ids.length).forEach(p => ids.push(p.id));
  return cemPlans(me, kind, z.id, ids); }
function grindP(me, n, keep) { const v = V.grindPlan(w, me, nb, n || undefined, keep == null ? undefined : keep); return v && v.ok ? [{ tag: v.tag, amount: v.amount, petIds: v.ids }] : []; }
function zMeal(me, n) { const z = w.pets.find(p => p.owner === me && V.isZ(p) && !p.dead && !p.released && !(V.isMythicFed && V.isMythicFed(p))); if (!z) return [];
  const rh = V.cemRplHeld ? V.cemRplHeld(w) : {}, tierOf = p => p.tier | 0;
  const cand = w.pets.filter(a => a.owner === me && a.hd === me && !a.dead && !a.released && !V.isZ(a) && a.id !== z.id && !rh[a.id] && !V.cemOfferWhy(w, a, me, nb))
    .sort((a, c) => tierOf(a) - tierOf(c) || (a.stage | 0) - (c.stage | 0) || a.id - c.id).slice(0, n).map(a => a.id).sort((a, c) => a - c);
  if (!cand.length) return []; const fits = g => { const p = V.cemPlan(w, 'zfeed', z.id, g, nb); return p && p.tag && p.tag.length <= 34 ? p : null; };
  let list = [], cur = []; cand.forEach(id => { const g = cur.concat([id]); if (cur.length && !fits(g)) { list.push(fits(cur)); cur = [id]; } else cur = g; }); if (cur.length) list.push(fits(cur)); if (list.some(p => !p)) list = null;
  const cn = V.cemCountPlan(w, 'zfeed', z.id, cand, me, nb); if (cn && cn.length && (!list || cn.length <= list.length)) list = cn;
  const runs = V.cemRunsPlan(w, 'zfeed', z.id, cand, me, nb), pick = runs && runs.length && (!list || runs.length < list.length) ? runs : list;
  return (pick || []).map(p => V.cemPetAmount(w, p, nb)); }
const out = [];
for (const rung of want) { const me = ladder[rung] && ladder[rung].addr; if (!me) continue;
  for (const name of Object.keys(PLANNERS)) { let plans, ms; const s0 = process.hrtime.bigint();
    try { plans = PLANNERS[name](me) || []; } catch (e) { out.push({ rung, name, error: 'planner threw: ' + e.message }); continue; } ms = Number(process.hrtime.bigint() - s0) / 1e6;
    const W = V.dryWorld(w), bh = 'd'.repeat(64), res = { rung, name, burns: plans.length, ms: Math.round(ms), paid: 0, refused: [], rejected: [], waste: 0, fed: 0 }, pend = [];
    plans.forEach((p, i) => { res.paid += Number(p.amount) || 0;
      const why = V.sendBlock(w, p, tip, { me, pending: pend.slice() }); if (why) res.refused.push('#' + (i + 1) + ' ' + p.tag.slice(0, 30) + ': ' + why);
      const t = V.parseTag(p.tag), ids = p.petIds || (p.petId != null ? [p.petId] : t && t.petId != null ? [t.petId] : []), before = {};
      ids.forEach(id => { const q = W.byId[id]; if (q) before[id] = { care: q.care, meal: q.nextMeal }; });
      let r; try { r = V.__handle(W, { block_index: nb, source: me, tx_hash: 'f'.repeat(56) + String(i).padStart(8, '0'), tag: p.tag, amount: p.amount }, t, Number(p.amount), bh, (e, kind, msg) => ({ kind, msg })); } catch (e) { r = { kind: 'rejected', msg: 'threw ' + e.message }; }
      if (r && r.kind === 'rejected') res.rejected.push('#' + (i + 1) + ' ' + p.tag.slice(0, 30) + ': ' + r.msg);
      let meals = 0; ids.forEach(id => { const q = W.byId[id]; if (q && before[id] && q.care > before[id].care) { res.fed++; meals += before[id].meal || 0; } });
      const isFeed = t && /^(feed|feedm|feedl|feedr|chores)$/.test(t.action); if (isFeed && !(r && r.kind === 'rejected')) { const extra = Number(p.amount) - meals - (t.action === 'chores' && t.wagmi ? V.COSTS.wagmi : 0); if (extra > 1e-6) res.waste += extra; }
      pend.push(p.tag); });
    res.paid = +res.paid.toFixed(8); res.waste = +res.waste.toFixed(8); out.push(res); } }
out.forEach(r => { if (r.error) { console.log(r.rung.padEnd(8) + ' ' + r.name.padEnd(8) + ' ' + r.error); return; }
  console.log(r.rung.padEnd(8) + ' ' + r.name.padEnd(8) + ' burns ' + String(r.burns).padStart(4) + ' paid ' + String(r.paid).padStart(12) + ' fed ' + String(r.fed).padStart(6) + ' waste ' + String(r.waste).padStart(10) + ' plan ' + String(r.ms).padStart(6) + ' ms refused ' + r.refused.length + ' rejected ' + r.rejected.length);
  r.refused.slice(0, 5).forEach(x => console.log('    refused  ' + x.slice(0, 200))); r.rejected.slice(0, 5).forEach(x => console.log('    REJECTED ' + x.slice(0, 200))); });
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out, null, 1));
