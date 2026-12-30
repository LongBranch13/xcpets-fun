'use strict';
/* Burn check service (Nov 23 2026, Jake approved "server check, device as backup"). A child process of xcpets-sync.
 * It does on the server what js/v2-verify-worker.js does in each browser: decode the published checkpoint, restore it, replay the
 * newest burns with the same rule files, then answer "would this burn be refused, and why?" with V2Rules.sendBlock.
 * The page asks it first (POST /xp/v1/check) and falls back to its own check when the answer is missing, slow or behind.
 * It decides nothing on chain: a wrong answer can only let a player send a burn the replay then ignores, as a stale page can today.
 * Messages from the parent (process.send IPC):
 *   { cmd: 'load', codeDir, worldDir, rsig, rows, hashes, tip, dex, notesFile }  drop the old world, load worldDir's checkpoint, replay to tip
 *                                                                  (notesFile: the live notes kept across processes, see liveRestore)
 *   { cmd: 'advance', rows, hashes, tip, dex }                     apply only the burns after the loaded world's tip (see advance())
 *   { cmd: 'check', id, plans, me, pending }                       answer { id, ok, tip, rsig, plans, skip }
 *   { cmd: 'place', id, name, q, me, pending }                answer { id, ok, tip, ... } (places.js: one lean page screen from this world)
 *   { cmd: 'shop', id }                                            answer { id, ok, tip, rsig, listings, pets, deeds, orders, open }
 *     Spam City's order book (Nov 23 2026): the same pack js/v2-orderbook-worker.js makes after a full replay in the browser.
 * It runs only between world builds (the parent stops it before a build starts), so the two never hold a world at once. */
const fs = require('fs'), path = require('path'), vm = require('vm');
let world = null, ownerTable = null, ctx = null, Art = null, Card = null, orders = [], shopPack = null, loaded = { tip: 0, rsig: '', ms: 0 }, seenKeys = null;
function send(m) { try { if (process.send) process.send(m); } catch (e) { } }
function mem() { const u = process.memoryUsage(); return { rssMB: u.rss >> 20, heapMB: u.heapUsed >> 20 }; }
function load(m) {
  const t0 = Date.now();
  world = null; ownerTable = null; ctx = null; orders = []; shopPack = null; seenKeys = null; if (global.gc) global.gc();
  const code = m.codeDir && fs.existsSync(path.join(m.codeDir, 'tools', 'sync-server', 'snapshot.js')) ? m.codeDir : path.resolve(__dirname, '..', '..');
  const S = require(path.join(code, 'tools', 'sync-server', 'snapshot.js'));
  const C = require(path.join(code, 'tools', 'sync-server', 'client.js')).bootSync();
  const R = require(path.join(code, 'js', 'v2-resume.js'));
  Art = require(path.join(code, 'js', 'v2-art.js'));
  /* pet share cards (card.js, hatchbot/art.js and the sprite scripts are installed with this service by server-repair, not by the rules
   * follower: v2-render.js changes often and every followed-file change restarts the service) */
  Card = { file: path.join(__dirname, 'card.js'), mod: null };
  /* the world must have been built from these exact rule files */
  const rsig = S.rulesSig(S.loadBytes(code));
  if (m.rsig && rsig !== m.rsig) throw new Error('rules differ');
  const man = JSON.parse(fs.readFileSync(path.join(m.worldDir, 'manifest.json'), 'utf8')), cp = man.checkpoint;
  if (!cp || !cp.root || !cp.meta) throw new Error('no checkpoint');
  const read = f => C.unmarkValue(JSON.parse(fs.readFileSync(path.join(m.worldDir, f.url), 'utf8')));
  let root = read(cp.root); let parts = (cp.files || []).map(read); const meta = read(cp.meta);
  /* a fresh engine per load: the rules keep some switches in memory during a replay (pools, eras), as the builder's fresh process does */
  ctx = S.workerFns(); S.replayWorld(ctx, [], {}, meta.tip, null);
  const w = R.wsDecode(root, parts); root = null; parts = null;
  ownerTable = w._owners || null;
  if (w._owners || w._hashes) Art.restore(w, ctx.PetCore, { ftLook: ctx.V2Rules.ftLookOfTier ? t => ctx.V2Rules.ftLookOfTier(t) : null });
  if (m.notesFile) { liveFile = m.notesFile; try { liveRestore(liveFile, rsig); } catch (e) { LIVE.m = new Map(); } }
  liveBase(w, meta.tip, rsig);
  const seen = {}; (meta.seen || []).forEach(k => { seen[k] = 1; });
  ctx.__rows = m.rows || []; ctx.__hashes = m.hashes || {}; ctx.__tip = m.tip || meta.tip; ctx.__dex = m.dex || undefined;
  ctx.__res = { w: w, seen: seen, dexPos: meta.dexPos || 0, grand: meta.grand ? 1 : 0, tip: meta.tip };
  vm.runInContext('if (__dex && self.V2Sales && self.V2Sales.normalizeDex) __dex = self.V2Sales.normalizeDex(__dex);' +
    '__world = self.V2Rules.replay(__rows, __hashes, [], { tip: __tip, live: self.LiveEngine.RealCore, dex: __dex, _resume: __res });', ctx);
  orders = (m.dex && m.dex.orders) || [];
  world = ctx.__world; ctx.__world = null; ctx.__rows = null; ctx.__hashes = null; ctx.__dex = null; ctx.__res = null; seenKeys = seen;
  loaded = { tip: world.tip, rsig: rsig, ms: Date.now() - t0 }; placeGen++;
  liveNote(world, world.tip, rsig);
  try { liveSave(true); } catch (e) { }
  if (global.gc) global.gc();
  return Object.assign({ tip: world.tip, from: meta.tip, pets: (world.pets || []).length, ms: loaded.ms }, mem());
}
/* Nov 25 2026 (Jake: "the xcp wallet is not opening"): every new block used to drop this world and load the whole checkpoint again
 * (tens of seconds with no answers), so burns pressed then fell back to the slow check on the player's own device. Now a new block
 * only resumes the replay on the world already in memory with the burns after its tip, the same resume the catch-up worker runs
 * from a checkpoint. Checked with real burns: resuming 1, 3 and 5 blocks at a time gives the same world as a full replay
 * (tools/server-check-test.js), in about 1.5 s. Any error drops the world, and the manager then does a full load as before. */
function advance(m) {
  if (!world || !ctx || !seenKeys) throw new Error('not loaded');
  const t0 = Date.now(), from = world.tip;
  if (!(m.tip > from)) return Object.assign({ tip: from, from: from, ms: 0 }, mem());
  const w = world; world = null; shopPack = null; /* half-applied state must never answer */
  ctx.__rows = m.rows || []; ctx.__hashes = m.hashes || {}; ctx.__tip = m.tip; ctx.__dex = m.dex || undefined;
  ctx.__res = { w: w, seen: seenKeys, dexPos: w._dexPos || 0, grand: w._grand ? 1 : 0, tip: from };
  try {
    vm.runInContext('if (__dex && self.V2Sales && self.V2Sales.normalizeDex) __dex = self.V2Sales.normalizeDex(__dex);' +
      '__world = self.V2Rules.replay(__rows, __hashes, [], { tip: __tip, live: self.LiveEngine.RealCore, dex: __dex, _resume: __res });', ctx);
    world = ctx.__world;
  } finally { ctx.__world = null; ctx.__rows = null; ctx.__hashes = null; ctx.__dex = null; ctx.__res = null; }
  if (!world || world.tip !== m.tip) { world = null; throw new Error('advance missed the tip'); }
  orders = (m.dex && m.dex.orders) || orders;
  loaded.tip = world.tip; placeGen++;
  liveNote(world, world.tip, loaded.rsig);
  try { liveSave(false); } catch (e) { }
  return Object.assign({ tip: world.tip, from: from, ms: Date.now() - t0 }, mem());
}
/* Same as resolveChecked in js/v2-verify-worker.js: fill a checkpoint owner marker before the owner checks read it. */
function resolveChecked(plan) {
  if (!world || !world.byId || !Art || !Art.resolvePetOwner) return;
  const t = ctx.V2Rules.parseTag ? ctx.V2Rules.parseTag(plan && plan.tag) : null; if (!t) return;
  const ids = Art.tagPetIds ? Art.tagPetIds(t) : [], list = world.pets || [];
  for (const id of ids) {
    const p = world.byId[id]; if (!p) continue;
    if (!(typeof p.owner === 'string' && p.owner)) { for (const sib of list) { if (sib && sib.id === p.id && sib !== p && typeof sib.owner === 'string' && sib.owner) { p.owner = sib.owner; break; } } }
    Art.resolvePetOwner(p, { checkpoint: ownerTable });
  }
}
function check(m) {
  if (!world || !ctx || !ctx.V2Rules || !ctx.V2Rules.sendBlock) return { id: m.id, ok: false, error: 'not ready' };
  const plans = m.plans || [], pending = (m.pending || []).slice(), kept = [], skip = [];
  for (const plan of plans) {
    resolveChecked(plan);
    const why = ctx.V2Rules.sendBlock(world, plan, world.tip, { me: m.me || '', pending: pending });
    if (why) skip.push(why); else { kept.push(plan); if (plan && plan.tag) pending.push(plan.tag); }
  }
  return { id: m.id, ok: true, tip: world.tip, rsig: loaded.rsig, plans: kept, skip: skip };
}
/* Same as plainPet in js/v2-orderbook-worker.js: a pet's plain fields, gear as a count-sized empty list. */
function plainPet(p) {
  const o = {};
  for (const k of Object.keys(p)) {
    const v = p[k];
    if (v == null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') { o[k] = v; continue; }
    if (k === 'gear') { o.gear = new Array((v && v.length) || 0); continue; }
    if (Array.isArray(v)) { if (v.every(x => !(x && typeof x === 'object'))) o[k] = v.slice(); continue; }
    if (typeof v === 'object') { const c = {}; let ok = true; for (const kk of Object.keys(v)) { const vv = v[kk]; if (vv && typeof vv === 'object') { ok = false; break; } c[kk] = vv; } if (ok) o[k] = c; }
  }
  return o;
}
/* Spam City's pack, the same fields js/v2-orderbook-worker.js posts. Built once per world tip (a load or an advance clears it). */
function shop(m) {
  if (!world || !ctx || !ctx.V2Rules) return { id: m.id, ok: false, error: 'not ready' };
  if (!shopPack) {
    const w = world, V = ctx.V2Rules, listings = w.listings || [], ids = {}, pets = [], deeds = {};
    listings.forEach(S => { if (S && S.petId != null) ids[S.petId] = 1; });
    Object.keys(ids).forEach(id => { const p = w.byId[id]; if (p) pets.push(plainPet(p)); });
    pets.forEach(pet => { if (pet.deed && w.deeds && w.deeds[pet.deed]) deeds[pet.deed] = w.deeds[pet.deed]; });
    listings.forEach(S => { if (S && S.give && w.deeds && w.deeds[S.give]) deeds[S.give] = w.deeds[S.give]; });
    let open = 0; listings.forEach(S => { try { if (V.saleState(w, S, (w.tip || 0) + 1) === 'open') open++; } catch (e) { } });
    shopPack = JSON.parse(JSON.stringify({ tip: w.tip, rsig: loaded.rsig, listings: listings, pets: pets, deeds: deeds, orders: orders, n: (w.pets || []).length, open: open }));
  }
  return Object.assign({ id: m.id, ok: true }, shopPack);
}
/* Pet share card (share.js asks through the parent): { id, ok, tip, png (base64), meta } or { id, ok, none } for no such pet. */
function card(m) {
  if (!world || !ctx || !Card) return { id: m.id, ok: false, error: 'not ready' };
  if (!Card.mod) Card.mod = require(Card.file);
  const r = Card.mod.draw(ctx, world, m.pet);
  if (!r) return { id: m.id, ok: true, none: 1, tip: world.tip };
  return { id: m.id, ok: true, tip: world.tip, png: r.png.toString('base64'), meta: r.meta };
}
/* Live pets (Nov 28 2026, Jake: "why can't the game always be on the latest block?"). The published world is rebuilt every 6 blocks,
 * so an open page showed "5 newer blocks in the next update", and its own new hatches, feeds and gear showed only after the next
 * build or a full catch-up on the player's own device ("Getting burns ready…"). This world is already at the newest block (advance),
 * so after every block it notes, per pet, the block its state last changed (LIVE.m: id -> [state text, changed at, first seen, owner,
 * owner changed at]). GET /xp/v1/mine?me=&since= then answers a wallet's pets that changed after block `since` in the same shape the
 * device's check worker posts ('mine', mode 'diff'), so the page merges them the same way, in about a second, with nothing replayed on
 * the device. The notes outlive a world reload in this process (a reload compares against them), so a page painted from an older
 * published world is still answered; `floor` is the oldest block they cover. Display only: nothing here decides a burn. */
const LIVE = { m: new Map(), floor: 0, tip: 0, rsig: '' }, MINE_MAX = Math.max(100, +(process.env.XP_MINE_MAX || 5000));
/* the same fields as petSig in js/v2-split.js and js/v2-verify-worker.js, plus the pet's worn gear (pet:wear, gearoff, gearup move only items) */
function petSig(p) {
  const z = p && p.zombie;
  if (!p) return '';
  return [p.care | 0, p.owner || '', p.dead ? 1 : 0, p.released ? 1 : 0, p.stage | 0, p.deed || '', (z && !z.end) ? (z.fedAt | 0) : 0, p.feral ? 1 : 0,
    p.hd || '', p.hdH ? p.hdH.length : 0, p.lastFed | 0, p.deathBlock | 0, p.name || '', p.tier | 0, p.wins | 0, p.losses | 0, p.breeds | 0, p.quest ? 1 : 0, p.usedUp || '', p.bg || ''].join(':'); /* bg: EVENT BACKDROPS (pet:bg) */
}
function wornOf(w) {
  const by = new Map(), items = (w && w.items) || {};
  for (const k of Object.keys(items)) { const g = items[k]; if (g && g.on != null) { const k2 = String(g.on); let a = by.get(k2); if (!a) { a = []; by.set(k2, a); } a.push(g); } }
  return by;
}
/* id -> [state text, owner]: the pet's sig and worn gear as one string (kept as text: comparing ~200k short strings per block takes
 * ~0.3 s, hashing them char by char took ~3 s on the real world) */
function liveHashes(w) {
  const out = new Map(), worn = wornOf(w), pets = (w && w.pets) || [];
  for (const p of pets) {
    if (!p || p.id == null) continue;
    let h = petSig(p);
    const g = worn.get(String(p.id)); if (g) for (const x of g) h += '|' + (x.gid || '') + '/' + (x.item || '') + '/' + (x.tier || '');
    const prev = out.get(p.id); if (prev) h = prev[0] + '||' + h;
    out.set(p.id, [h, String(p.owner || '')]);
  }
  return out;
}
/* the published world, before its newest burns: the first world of this process sets the floor */
function liveBase(w, tip, rsig) {
  if (LIVE.m.size && LIVE.rsig === rsig) return;
  LIVE.m = new Map(); LIVE.rsig = rsig;
  for (const [id, v] of liveHashes(w)) LIVE.m.set(id, [v[0], tip, tip, v[1], tip]);
  LIVE.floor = tip; LIVE.tip = tip;
}
/* Notes outlive the check process (Dec 7 2026, soak robot: every open tab stayed on the block it loaded for hours, "Catching up").
 * A new check process (a restart, a crash, a stop for a build's memory, a service restart after a merge) used to start its notes at the
 * world it loaded, so /xp/v1/mine told every page painted from an older published world 'too old', and a page keeps its published world
 * until it is 48 blocks old (js/v2-split.js STALE): no live pets for hours on every open tab. The notes are now kept on disk
 * (notesFile, one line per pet) and a new process with the same rules starts from them. That is always safe: the first liveNote after a
 * load marks every pet whose state differs from the saved notes as changed at the new tip, so a page is sent at worst a pet more than it
 * needs, never one less. Saved at most every LIVE_SAVE_MS after a block, written to a temp file and renamed. */
const LIVE_SAVE_MS = Math.max(10e3, +(process.env.XP_LIVE_SAVE_MS || 300e3)), LIVE_FILE_V = 1;
let liveFile = '', liveSavedAt = 0;
function liveRestore(file, rsig) {
  if (!file || LIVE.m.size) return false;
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return false; }
  const lines = text.split('\n'); text = null;
  let head; try { head = JSON.parse(lines[0]); } catch (e) { return false; }
  if (!head || head.v !== LIVE_FILE_V || head.rsig !== rsig || !(head.floor > 0) || !(head.tip >= head.floor)) return false;
  /* the last line marks a whole file: a cut file (a crash mid-write before the rename, a full disk) is never half read */
  let end = lines.length - 1; while (end > 0 && !lines[end]) end--;
  if (lines[end] !== '#end\t' + head.n) return false;
  const m = new Map();
  for (let i = 1; i < end; i++) {
    const ln = lines[i]; if (!ln) continue;
    const t = ln.split('\t'); if (t.length !== 6) return false;
    let h = t[5]; if (h.charAt(0) === '"') { try { h = JSON.parse(h); } catch (e) { return false; } }
    m.set(+t[0], [h, +t[1], +t[2], t[4], +t[3]]);
  }
  if (m.size !== head.n) return false;
  LIVE.m = m; LIVE.rsig = rsig; LIVE.floor = head.floor; LIVE.tip = head.tip;
  return true;
}
function liveSave(force) {
  if (!liveFile || !LIVE.m.size || !LIVE.rsig) return false;
  const now = Date.now(); if (!force && now - liveSavedAt < LIVE_SAVE_MS) return false;
  liveSavedAt = now;
  const tmp = liveFile + '.tmp', fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, JSON.stringify({ v: LIVE_FILE_V, rsig: LIVE.rsig, floor: LIVE.floor, tip: LIVE.tip, n: LIVE.m.size }) + '\n');
    let buf = [];
    /* id, changed at, first seen, owner changed at, owner, state text (JSON-quoted when a pet's name holds a tab, a line break or starts with a quote) */
    for (const [id, r] of LIVE.m) { const h = /[\t\n\r]|^"/.test(r[0]) ? JSON.stringify(r[0]) : r[0]; buf.push(id + '\t' + r[1] + '\t' + r[2] + '\t' + r[4] + '\t' + r[3] + '\t' + h); if (buf.length >= 20000) { fs.writeSync(fd, buf.join('\n') + '\n'); buf = []; } }
    buf.push('#end\t' + LIVE.m.size); fs.writeSync(fd, buf.join('\n') + '\n');
  } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, liveFile);
  return true;
}
function liveNote(w, tip, rsig) {
  if (LIVE.rsig !== rsig || !LIVE.m.size) { liveBase(w, tip, rsig); return; }
  for (const [id, v] of liveHashes(w)) {
    const r = LIVE.m.get(id);
    if (!r) { LIVE.m.set(id, [v[0], tip, tip, v[1], tip]); continue; }
    if (r[0] !== v[0]) { r[0] = v[0]; r[1] = tip; }
    if (r[3] !== v[1]) { r[3] = v[1]; r[4] = tip; }
  }
  if (tip > LIVE.tip) LIVE.tip = tip;
}
/* LIVE WALLET STATE (Dec 3 2026 flow audit: a Daily Loot chest sat on OPENING, gear rolls, Fire Sale spins, Pantry money and the community
 * pet's totals stayed as they were until the next world build, so most burns landed with no result on screen). Every top-level world table
 * keyed by address (loot, spins, dust, pantry, grind, seasons, wagmi...) sends this wallet's entry, plus the community pet's record; the page
 * puts them over its published world (js/v2-split.js walInto). Tables the split never sends (STATE_SKIP) stay out, spins without its log,
 * and an entry over WAL_KEY_MAX is left to the next world build. Display only: burns keep their own check before signing. */
const WAL_KEY_MAX = 64 * 1024, WAL_NOT = { pets: 1, byId: 1, items: 1, itemList: 1, log: 1, fights: 1, deeds: 1, mythicOwners: 1, breedReqs: 1, lookCopies: 1, cem: 1, tokens: 1 };
let splitKinds = null;
function walOf(w, me) {
  const wal = {}; let community = null;
  if (!splitKinds) { try { splitKinds = require('./split').stateKind; } catch (e) { splitKinds = () => 'carry'; } }
  for (const k of Object.keys(w)) {
    if (WAL_NOT[k] || k.charAt(0) === '_' || splitKinds(k) === 'skip') continue;
    const v = w[k]; if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.prototype.hasOwnProperty.call(v, me)) continue;
    let e = v[me]; if (k === 'spins' && e && typeof e === 'object') { e = Object.assign({}, e); delete e.log; }
    let n = 0; try { n = JSON.stringify(e === undefined ? null : e).length; } catch (x) { continue; }
    if (n <= WAL_KEY_MAX) wal[k] = e === undefined ? null : e;
  }
  try { if (w.community && JSON.stringify(w.community).length <= WAL_KEY_MAX) community = w.community; } catch (x) { community = null; }
  return { wal: wal, community: community };
}
/* { id, me, since } -> the 'mine' diff the check worker sends (js/v2-verify-worker.js syncMine), for pets changed after `since` */
function mine(m) {
  if (!world || !ctx) return { id: m.id, ok: false, error: 'not ready' };
  const since = +m.since || 0, me = String(m.me || '');
  if (!me) return { id: m.id, ok: false, error: 'no wallet' };
  if (!(since >= LIVE.floor)) return { id: m.id, ok: false, error: 'too old', floor: LIVE.floor, tip: world.tip };
  const pets = world.pets || [], out = [], ids = {}, deeds = {}, mythicOwners = {};
  let worn = null, alive = 0;
  for (const p of pets) {
    if (!p) continue;
    if (!p.dead && !p.released) alive++;
    if (p.owner !== me) continue;
    ids[p.id] = 1;
    /* every deed of the wallet's pets, not only the changed ones: the page replaces its whole deed table with this (takeMine) */
    if (p.deed && world.deeds && world.deeds[p.deed]) deeds[p.deed] = world.deeds[p.deed];
    const r = LIVE.m.get(p.id); if (r && !(r[1] > since)) continue;
    const gone = p.dead || p.released;
    if (gone && !(r && r[2] <= since)) continue; /* a pet that was born and died after the page's world: the page never had it */
    /* a pet is ~2 KB of JSON: a burn that changed more than XP_MINE_MAX (5,000) pets of one wallet (a huge feed) is left to the next
     * world build or the device's own catch-up, so one answer never holds tens of MB in this service */
    if (out.length >= MINE_MAX) return { id: m.id, ok: false, error: 'too many', tip: world.tip };
    if (!worn) worn = wornOf(world);
    /* art rides only with pets the page cannot have yet: new since its world, or new to this wallet (the worker's needArt) */
    const needArt = !r || r[2] > since || r[4] > since;
    const c = {}; for (const k of Object.keys(p)) if (k !== 'art' || needArt) c[k] = p[k];
    c.worn = worn.get(String(p.id)) || [];
    out.push(c);
  }
  if (world.mythicOwners && world.mythicOwners[me] != null) mythicOwners[me] = world.mythicOwners[me];
  const fights = []; for (const f of world.fights || []) if (f && (ids[f.a] || ids[f.b] || f.challenger === me)) fights.push(f);
  const reqs = []; for (const r0 of world.breedReqs || []) if (r0 && !r0.used && world.tip - (r0.block | 0) <= 192) reqs.push({ a: r0.a, b: r0.b, block: r0.block, tx: r0.tx || null, owner: r0.owner || null });
  const w2 = walOf(world, me);
  return { id: m.id, ok: true, tip: world.tip, since: since, floor: LIVE.floor, rsig: loaded.rsig, pets: out, fights: fights, deeds: deeds, mythicOwners: mythicOwners, breedReqs: reqs, n: pets.length, alive: alive, wal: w2.wal, community: w2.community };
}
/* Lean pages (Dec 4 2026, places.js): one screen's data from this world, so the page never loads the whole game */
let Places = null, placeGen = 0;
function place(m) {
  if (!world || !ctx || !ctx.V2Rules) return { id: m.id, ok: false, error: 'not ready' };
  if (!Places) Places = require('./places');
  return Object.assign({}, Places.run(m.name, world, ctx.V2Rules, { q: m.q, me: m.me, pending: m.pending, gen: placeGen }), { id: m.id, rsig: loaded.rsig });
}
process.on('message', m => {
  if (!m || typeof m !== 'object') return;
  if (m.cmd === 'place') { let out; try { out = place(m); } catch (e) { out = { id: m.id, ok: false, error: 'place failed' }; } send(Object.assign({ cmd: 'placed' }, out)); return; }
  if (m.cmd === 'mine') { let out; try { out = mine(m); } catch (e) { out = { id: m.id, ok: false, error: 'mine failed' }; } send(Object.assign({ cmd: 'mined' }, out)); return; }
  if (m.cmd === 'check') { let out; try { out = check(m); } catch (e) { out = { id: m.id, ok: false, error: 'check failed' }; } send(Object.assign({ cmd: 'checked' }, out)); return; }
  if (m.cmd === 'load') {
    let out; try { out = Object.assign({ cmd: 'loaded', ok: true }, load(m)); } catch (e) { world = null; out = Object.assign({ cmd: 'loaded', ok: false, error: String(e && (e.code || e.message) || e).replace(/[\/][^ ]*/g, '[path]').slice(0, 80) }, mem()); }
    send(out); return;
  }
  if (m.cmd === 'advance') {
    let out; try { out = Object.assign({ cmd: 'advanced', ok: true }, advance(m)); } catch (e) { world = null; seenKeys = null; out = Object.assign({ cmd: 'advanced', ok: false, error: String(e && (e.code || e.message) || e).replace(/[\/][^ ]*/g, '[path]').slice(0, 80) }, mem()); }
    send(out); return;
  }
  if (m.cmd === 'shop') { let out; try { out = shop(m); } catch (e) { out = { id: m.id, ok: false, error: 'shop failed' }; } send(Object.assign({ cmd: 'shopped' }, out)); return; }
  if (m.cmd === 'card') { let out; try { out = card(m); } catch (e) { out = { id: m.id, ok: false, error: 'card failed' }; } send(Object.assign({ cmd: 'carded' }, out)); return; }
  if (m.cmd === 'mem') send(Object.assign({ cmd: 'mem', tip: world ? world.tip : 0 }, mem()));
});
process.on('disconnect', () => process.exit(0));
module.exports = { load, advance, check, shop, card, mine, petSig, _LIVE: LIVE, _liveRestore: liveRestore, _liveSave: liveSave, _liveFile: f => { liveFile = f; liveSavedAt = 0; } };
