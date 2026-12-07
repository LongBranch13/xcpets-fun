'use strict';
/* Place packs (Dec 4 2026, lean pages). A lean page (cemetery.html first; the Motel, Spam City, the Rare Room and Play can follow) never
 * loads the whole game. It asks GET /xp/v1/place/<name>?view=...&me=... and the check service answers from its world, which is already at
 * the newest block, with exactly what one screen shows. Each place is a module in places/ with views (env, q) -> plain JSON.
 * env = { w: the check world, V: its V2Rules, b: the next block, me: the wallet asking, pending: that wallet's burns in the mempool }.
 * Display and planning only: nothing here changes the world. Every burn a lean page makes still passes the sign gate (POST /xp/v1/check).
 * Answers are cached per world (tip + load), wallet and query, so a page asking twice in one block costs nothing. */
const PLACES = { cem: require('./places/cemetery') };
const CACHE = new Map(), CACHE_MAX = 200;
const Q_KEYS = /^(view|id|kind|cnt|page|with)$/;
/* only short plain values travel (the server already limits names and values; this is the second fence) */
function cleanQuery(q) {
  const o = {};
  for (const k of Object.keys(q || {})) { if (!Q_KEYS.test(k)) continue; const v = String(q[k]); if (v.length > 40 || !/^[0-9A-Za-z._-]*$/.test(v)) continue; o[k] = v; }
  return o;
}
function run(name, world, V, opts) {
  opts = opts || {};
  const P = PLACES[name]; if (!P) return { ok: false, error: 'no such place' };
  const q = cleanQuery(opts.q), view = q.view || 'home', fn = P.views[view];
  if (!fn) return { ok: false, error: 'no such view' };
  if (!world || !V) return { ok: false, error: 'not ready' };
  const me = typeof opts.me === 'string' && opts.me.length <= 100 ? opts.me : '';
  const pending = Array.isArray(opts.pending) ? opts.pending.filter(t => typeof t === 'string').slice(0, 200) : [];
  const key = [name, world.tip, opts.gen || 0, me, pending.join('|'), JSON.stringify(q)].join('#');
  const hit = CACHE.get(key); if (hit) return hit;
  let body;
  try { body = fn({ w: world, V: V, b: (world.tip || 0) + 1, me: me, pending: pending }, q); }
  catch (e) { return { ok: false, error: 'place failed' }; }
  const out = Object.assign({ ok: !(body && body.error), place: name, view: view, tip: world.tip, me: me }, body);
  CACHE.set(key, out); while (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
  return out;
}
function clear() { CACHE.clear(); }
module.exports = { run, clear, cleanQuery, PLACES };
