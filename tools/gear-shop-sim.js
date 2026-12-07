#!/usr/bin/env node
/* Gear + shop burn simulator (Dec 3 2026, place-by-place audit places 6 Gear and 7 Spam City Games; dev tooling, not a test, not loaded by any page).
 * Replays api/boot.json once, then for each wallet of tools/wallet-ladder/ladder.json builds every gear / shop burn a page can send today
 * (the page planners: forgePlan, stashPlan, spin / usespin / picked spins, looks, aura, gifts, swaps, Rug Me ads) plus the near misses a player
 * can reach (a slot the pet can't roll in, a piece the pet can't wear, a look it doesn't hold ...) and asks two questions about each:
 *   check = V2Rules.sendBlock(w, plan, tip, { me })            (what the confirm sheet / server check says before signing)
 *   rules = the real handle() on a copy-on-write world        (what the burn would do if it landed in the next block)
 * MISSED  = the check lets it through but the rules reject it (XCPETS burned for nothing: top severity)
 * BLOCKED = the check refuses a burn the rules would accept     (a button that does not work)
 * ODD     = accepted, but the result is not what the tag asked for (e.g. a picked roll slot that rolled another slot)
 *   node tools/feed-pull.js && node --max-old-space-size=9000 tools/gear-shop-sim.js [--rungs owner,huge] [--json out.json] */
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
  if (f === 'js/v2-rules.js') { if (s.split(EXP).length !== 2) throw new Error('gear-shop-sim: export anchor not found once'); s = s.replace(EXP, () => EXP + ' __handle: function (w, r, t, a, bh, L) { return handle(w, r, t, a, bh, L); },'); }
  vm.runInContext(s, c, { filename: f }); }
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8')), V = c.V2Rules;
const H = Object.assign({}, c.XCPETS_BLOCK_HASHES, boot.hashes), dex = boot.dex && c.V2Sales && c.V2Sales.normalizeDex ? c.V2Sales.normalizeDex(boot.dex) : boot.dex || undefined;
const t0 = Date.now(), w = V.replay(boot.rows, H, [], { tip: boot.tip, live: c.LiveEngine.RealCore, dex }), tip = w.tip || boot.tip, nb = tip + 1;
console.log('replayed to ' + tip + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s, ' + w.pets.length + ' pets');
const ladder = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')).rungs, want = opt('--rungs') ? opt('--rungs').split(',') : Object.keys(ladder);
const SLOTS = ['head', 'hand', 'body', 'back', 'face', 'feet'], OUT = V.PICK_SLOT_OUT || {};
const BH = [0, 1, 2].map(i => require('crypto').createHash('sha256').update('gear-shop-sim:' + i).digest('hex'));
const roll = V.costAt ? V.costAt(w, (V.COSTS || {}).roll || 0, nb) : 0, F = V.FORGE_COST || 1;
const mine = me => w.pets.filter(p => p.owner === me && !p.released && !p.dead && !p.community);
const items = me => Object.keys(w.items || {}).map(k => w.items[k]).filter(g => g && g.owner === me);
function cases(me) { const L = [], add = (what, tag, amount, extra) => L.push(Object.assign({ what, tag, amount }, extra || {})), P = mine(me), I = items(me);
  /* forge */
  ['gearup', 'fuse'].forEach(k => { const p = V.forgePlan(w, me, k, null, nb); if (p.ok) add(k + ' (page plan)', p.tag, p.amount); else add(k + ' (page says: ' + p.why + ')', 'pet:' + k, F, { pageNo: 1 }); });
  [0, 1, 2, 3].forEach(t => { const p = V.forgePlan(w, me, 'smash', t, nb); if (p.ok) add('smash ' + 'CURL'[t], p.tag, p.amount); else add('smash ' + 'CURL'[t] + ' (page says no)', 'pet:smash:' + 'CURL'[t], F, { pageNo: 1 }); });
  const p0 = P[0], pLocked = P.find(p => (p.openSlots || []).length < 6) || p0;
  if (p0) { add('dust roll', 'pet:dustroll:' + p0.id, F); SLOTS.forEach(s => add('dust roll slot ' + s + ' on #' + pLocked.id + ' (open ' + (pLocked.openSlots || []).join(',') + ')', 'pet:dustroll:' + pLocked.id + ':' + OUT[s], F, { slot: s, petId: pLocked.id })); add('paid roll', 'pet:roll:' + p0.id, roll); }
  /* stash */
  const worn = I.filter(g => g.on != null), spare = I.filter(g => g.on == null && g.bag == null && g.pledge == null && g.grave == null);
  add('gear off all', 'pet:gearoff', F); if (worn[0]) add('gear off one pet', 'pet:gearoff:' + worn[0].on, F); const bare = P.find(p => !V.wornOf(w, p.id).length); if (bare) add('gear off a bare pet', 'pet:gearoff:' + bare.id, F);
  const code = V.gidCode; let nw = 0;
  for (const g of spare) { if (nw >= 12) break; const pp = P.find(p => p.id % 7 === nw % 7) || p0; if (!pp || code(g.gid) == null) continue; nw++;
    add('wear ' + g.item + ' (' + g.slot + ') on #' + pp.id + ' ' + pp.species, 'pet:wear:' + pp.id + ':' + code(g.gid), F); }
  if (worn[0] && p0 && code(worn[0].gid) != null) add('wear a piece worn by another pet', 'pet:wear:' + p0.id + ':' + code(worn[0].gid), F);
  /* spins */
  add('spin', 'pet:spin', roll); SLOTS.forEach(s => add('spin slot ' + s, 'pet:spin:' + OUT[s], roll, { slot: s }));
  const left = V.spinsLeft ? V.spinsLeft(w, me, nb) : 0; add('use 1 saved spin (' + left + ' left)', 'pet:usespin', V.useSpinPlan(1).amount); if (left) add('use all saved spins', 'pet:usespin:all', V.useAllSpinsPlan(left).amount);
  if (left && P.length) { const st2 = V.spinTargetPlans(w, me, P.slice(0, 5).map(p => p.id), Math.min(left, 5), nb); (st2 || []).forEach(p => add('picked spins', p.tag, p.amount)); }
  /* looks */
  const own = V.ownedLooks ? V.ownedLooks(w, me) : [];
  own.slice(0, 10).forEach(o => { if (!o.code) return; const tgt = P.find(p => o.on.indexOf(p.id) < 0) || p0; if (tgt) add('look ' + o.code + ' on #' + tgt.id, V.lookPlan(tgt.id, [{ code: o.code, on: true }]).tag, V.lookPlan(tgt.id, [{ code: o.code, on: true }]).amount);
    if (o.on[0]) add('look ' + o.code + ' off #' + o.on[0], V.lookPlan(o.on[0], [{ code: o.code, on: false }]).tag, V.lookPlan(o.on[0], [{ code: o.code, on: false }]).amount); });
  if (p0) { add('look EF on (maybe not held)', V.lookPlan(p0.id, [{ code: 'EF', on: true }]).tag, V.lookPlan(p0.id, [{ code: 'EF', on: true }]).amount); add('look KL off (not on)', V.lookPlan(p0.id, [{ code: 'KL', on: false }]).tag, V.lookPlan(p0.id, [{ code: 'KL', on: false }]).amount);
    add('aura on', 'pet:aura:' + p0.id, V.lookPlan(p0.id, []).amount); }
  /* shop: gifts, swaps, Rug Me */
  const other = w.pets.find(p => p.owner && p.owner !== me && !p.dead && !p.released && !p.community);
  if (p0 && other) { const gp = V.givePlan ? V.givePlan(p0.id, other.owner) : null; if (gp && gp.tag) add('give', gp.tag, gp.amount);
    const sp = V.swapPlan ? V.swapPlan(p0.id, other.id) : null; if (sp && sp.tag) add('swap offer', sp.tag, sp.amount); }
  return L; }
const out = [];
for (const rung of want) { const me = ladder[rung] && ladder[rung].addr; if (!me) continue; let L; const s0 = Date.now();
  try { L = cases(me); } catch (e) { console.log(rung + ' cases threw ' + e.stack); continue; }
  L.forEach((k, i) => { if (!k.tag) return; let why, ms; const q0 = process.hrtime.bigint();
    try { why = V.sendBlock(w, { tag: k.tag, amount: k.amount }, tip, { me, pending: [] }); } catch (e) { why = 'THREW ' + e.message; } ms = Number(process.hrtime.bigint() - q0) / 1e6;
    const t = V.parseTag(k.tag), res = [];
    BH.forEach((bh, j) => { const W = V.dryWorld(w); let r; try { r = V.__handle(W, { block_index: nb, source: me, tx_hash: require('crypto').createHash('sha256').update(rung + i + ':' + j).digest('hex'), tag: k.tag, amount: Number(k.amount) }, t, Number(k.amount), bh, (e, kind, msg, x) => ({ kind, msg, x })); } catch (e) { r = { kind: 'rejected', msg: 'threw ' + e.message }; }
      let odd = null; if (r && r.kind !== 'rejected' && k.slot && /dustroll|spin/.test(k.tag)) { const m = /\((Headwear|Grip|Armor|Drip|Guise|Ride|Footwear|[A-Za-z]+)\)/.exec(r.msg || ''); const want2 = { head: 'Headwear', hand: 'Grip', body: 'Armor', back: 'Drip', face: 'Guise', feet: 'Ride' }[k.slot]; if (m && m[1] !== want2 && !(k.slot === 'feet' && /Footwear|Ride/.test(m[1]))) odd = 'asked ' + want2 + ', rolled ' + m[1]; }
      res.push({ kind: r && r.kind, msg: r && r.msg, odd }); });
    const rej = res.filter(r => r.kind === 'rejected'), odd = res.filter(r => r.odd);
    const row = { rung, what: k.what, tag: k.tag, amount: k.amount, check: why || null, ms: Math.round(ms), rules: rej.length ? 'rejected ' + rej.length + '/3: ' + rej[0].msg : res[0].kind + ': ' + String(res[0].msg).slice(0, 120), odd: odd.length ? odd[0].odd : null };
    row.verdict = rej.length && !why ? 'MISSED' : !rej.length && why ? 'BLOCKED' : odd.length ? 'ODD' : 'ok'; out.push(row); });
  console.log(rung + ': ' + L.length + ' cases in ' + ((Date.now() - s0) / 1000).toFixed(1) + ' s'); }
out.forEach(r => { if (r.verdict === 'ok' && !A.includes('--all')) return; console.log(r.verdict.padEnd(7) + ' ' + r.rung.padEnd(8) + ' ' + r.what.slice(0, 60).padEnd(60) + ' ' + r.tag.slice(0, 40).padEnd(40) + ' | check: ' + String(r.check).slice(0, 110) + ' | rules: ' + String(r.rules).slice(0, 140) + (r.odd ? ' | ' + r.odd : '')); });
const slow = out.filter(r => r.ms > 200); slow.forEach(r => console.log('SLOW    ' + r.rung + ' ' + r.tag.slice(0, 40) + ' check ' + r.ms + ' ms'));
console.log('cases ' + out.length + ' | missed ' + out.filter(r => r.verdict === 'MISSED').length + ' | blocked ' + out.filter(r => r.verdict === 'BLOCKED').length + ' | odd ' + out.filter(r => r.verdict === 'ODD').length);
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out, null, 1));
