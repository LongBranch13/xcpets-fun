'use strict';
/* The Cemetery's moments for a lean page (Dec 4 2026, Jake after playing the old page: "it was so fun. dont lose it in the re write!").
 * The old page found a wallet's confirmed raises, Resurrection rolls, zombie meals, halo pledges, hunts, feral turns and Mythic God
 * moments by running js/v2-cem-anim.js (+ js/v2-mg-anim.js) over the whole world in the browser. A lean page has no world, so the game
 * server runs THE SAME two files here over its check world and sends the events plus the few pets they draw. The page then plays them
 * with the same animation code (V2CemAnim.play), once per browser, keyed as the old page keys them (so a moment seen there is not shown
 * again). Display only: nothing here changes the world. Without the files (an older server install) it answers null and the page
 * simply shows no moment. Test: node tools/place-cem-test.js. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const JS = path.resolve(__dirname, '..', '..', '..', 'js');
const WINDOW = 1008; /* a week of blocks: older moments are not sent (the page shows a first visit only the last 432, as the old page) */
const MAX_EV = 16, MAX_VICTIMS = 40, DRAWN = 4; /* the scenes draw at most 4 victims (zmeal 3, pledge 4); the caption counts the rest by id */
const BIG = { rpl: 1, eaten: 1, log: 1, shares: 1, givers: 1, death: 1 }; /* lists the scenes never draw */
let lib = null;
function load(V) {
  if (lib && lib.V === V) return lib.api;
  lib = { V: V, api: null };
  try {
    const store = {};
    const win = { V2Rules: V, console: { log() {}, warn() {}, error() {} }, matchMedia: () => ({ matches: false }),
      localStorage: { getItem: k => (k in store ? store[k] : '{}'), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      location: { search: '' }, URLSearchParams: URLSearchParams };
    win.window = win; win.self = win;
    vm.createContext(win);
    for (const f of ['v2-cem-anim.js', 'v2-mg-anim.js']) { const src = fs.readFileSync(path.join(JS, f), 'utf8'); vm.runInContext(src, win, { filename: 'js/' + f, timeout: 5000 }); }
    lib.api = win.V2CemAnim && win.V2CemAnim.collect ? { collect: win.V2CemAnim.collect, store: store } : null;
  } catch (e) { lib.api = null; }
  return lib.api;
}
function mini(V, p) {
  if (!p) return null;
  const o = { id: p.id, name: p.name || null, species: p.species, tier: Math.max(0, Math.min(3, p.tier | 0)), stage: p.stage | 0, owner: typeof p.owner === 'string' ? p.owner : '', art: p.art || null };
  if (p.zombie) { const z = {}; for (const k of Object.keys(p.zombie)) if (!BIG[k]) z[k] = p.zombie[k]; o.zombie = z; }
  if (p.mythicCare) o.mythicCare = p.mythicCare; if (p.mgDead) o.mgDead = 1; if (p.dead) o.dead = 1;
  return o;
}
/** events(w, V, me, tip) -> { events: [...], pets: { id: mini pet } } | null */
const MEMO = new Map();
function events(w, V, me, tip) {
  if (!me || !w || !w.log) return null;
  const key = me + '#' + tip + '#' + w.log.length, hit = MEMO.get(key); if (hit !== undefined) return hit;
  const out = events0(w, V, me, tip); MEMO.set(key, out); while (MEMO.size > 100) MEMO.delete(MEMO.keys().next().value);
  return out;
}
function events0(w, V, me, tip) {
  const A = load(V); if (!A) return null;
  for (const k of Object.keys(A.store)) delete A.store[k]; /* every ask starts with nothing seen (the page keeps its own seen list) */
  let all; try { all = A.collect(w, me, tip); } catch (e) { return null; }
  const evs = (all || []).filter(e => e && (e.block == null || tip - e.block <= WINDOW)).slice(-MAX_EV);
  const pets = {};
  for (const e of evs) {
    if (Array.isArray(e.victims) && e.victims.length > MAX_VICTIMS) e.victims = e.victims.slice(0, MAX_VICTIMS);
    [e.id].concat((e.victims || []).slice(0, DRAWN)).forEach(id => { if (id != null && !pets[id] && w.byId[id]) pets[id] = mini(V, w.byId[id]); });
  }
  return { events: JSON.parse(JSON.stringify(evs)), pets: pets };
}
module.exports = { events, WINDOW, _load: load };
