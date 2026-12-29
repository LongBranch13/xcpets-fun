/* XCPETS Dress drawer (rare-room-rethink, Jake Nov 23 2026: "there are so much gear and pets its hard to make sense of it with the rare room",
 * "dressing pets on the cards may be better"; he picked "Both, one shared drawer"). Display + the SAME free local equip op the Rare Room uses
 * (an 'equip' entry in V2UI.S().ops, V2UI.save(), V2UI.refreshGear). No burns, no rule change, nothing is signed.
 *  1) The pet's own page (pet.html) shows "👕 Dress" for your living pet, "👕 Dress +N" when spare gear you own would make it stronger
 *     (gear power: 1 + 2 x tier per worn piece, the same number Equip Best and the fight math use). Since card-tidy (Jake, Nov 23 2026) the
 *     My Pets cards have no Dress button: tap the card, dress it on its page.
 *  2) V2Dress.open(id): one drawer (a bottom sheet on phones) with a mirror, the six slots (what it wears, the best spare piece, +N, Wear or
 *     Take off, and every other spare piece that fits, tap = try it on in the mirror), "Wear all best" and Undo.
 *  3) ⚙️ More on My Pets gets "Dress every pet in its best gear" (one pass over your spare gear, strongest pets first, each piece used once).
 * wear-for-real (Jake Dec 3 2026, Gear audit: "Yes, Wear for real is main"): the drawer's main button is now ⚡ Wear best for real, the
 *    pet:gearup:ID burn (1 dander + fee, V2Rules.forgePlan) that saves the pieces on Bitcoin, so fights count them and every phone shows them.
 *    Tapping a piece only tries it on in the mirror (nothing saved); "Wear these for real" sends pet:wear:ID:G.. (V2Rules.stashPlan) for the
 *    pieces you tried. The old free browser-only Dress is "👀 Just try it on" (mirror only). Every burn is built by the rules (no tag here)
 *    and goes through confirmPlans (the game pages' sheet, or a small sheet on pet.html that runs the same sendBlock check first).
 * View-only (someone else's address): the buttons are hidden. Big wallets: no pass over every pet until you ask for Dress every pet. */
(function () {
  'use strict';
  var d = document;
  function UI() { return window.V2UI || petUI(); }
  function RL() { return window.V2Rules; }
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ready() { var U = UI(), V = RL(); return !!(U && V && U.ME && U.world && V.equipCheck && V.wornOf && V.GEAR_BY_ID); }
  function viewOnly() { var U = UI(); try { return !!(U && U.viewOnly && U.viewOnly()); } catch (e) { return false; } }
  /* the piece as the rules see it NOW (V2Rules.itemView: the Gear Audit's tier / slot changes, e.g. Red-candle dagger is ★★ since the Gear Audit),
   * not the original list: the raw tier made the drawer offer "+2" swaps that Gear up (and fights) count as +0. */
  var IV = { t: 0, b: 0, c: {} }; /* the next block, read at most once a second (world() is not free), and each piece's view per block */
  function item(id) { var V = RL(), n = Date.now(); if (n - IV.t > 1000) { IV.t = n; var b = 0; try { var w = UI().world(); b = ((w && w.tip) || 0) + 1; } catch (e) { b = 0; } if (b !== IV.b) { IV.b = b; IV.c = {}; } }
    if (Object.prototype.hasOwnProperty.call(IV.c, id)) return IV.c[id]; var v = null; try { v = V.itemView && IV.b ? V.itemView(id, IV.b) : null; } catch (e) { v = null; } return (IV.c[id] = v || (V.GEAR_BY_ID || {})[id] || null); }
  function dmg(id) { var it = item(id); return it ? 1 + 2 * (it.tier || 0) : 0; }
  function label(id) { var it = item(id), s = it ? it.label || id : id; return window.XcpSlots ? XcpSlots.text(s) : s; }
  function slotName(sl) { try { if (window.XcpSlots) return XcpSlots.label(sl); return RL().slotLabel(sl); } catch (e) { return sl; } }
  function stars(id) { var it = item(id), t = it ? it.tier || 0 : 0; return t ? new Array(t + 1).join('★') : '☆'; }
  var TIERS = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  function slotsOf(p) { var V = RL(), s = (p.openSlots || []).slice(); if (p.species === 'wizard' && V.slotOpen && V.slotOpen(p, 'weapon') && s.indexOf('weapon') < 0) s.push('weapon'); return s; }
  function allSlots(p) { var V = RL(), s = (V.V2_SLOTS || ['head', 'hand', 'body', 'back', 'face', 'feet']).slice(); if (slotsOf(p).indexOf('weapon') >= 0) s.push('weapon'); return s; }
  function icon(id) { var c = icon.c || (icon.c = {}); if (c[id] != null) return c[id]; var src = ''; try { src = window.V2Render && V2Render.iconCanvas ? V2Render.iconCanvas(id).toDataURL() : ''; } catch (e) { src = ''; } c[id] = src; return src; }
  function iconHtml(id, n) { var s = id ? icon(id) : ''; return s ? '<img class="dz-ic" src="' + s + '" alt="" width="' + (n || 28) + '" height="' + (n || 28) + '">' : '<span class="dz-ic dz-ic0" aria-hidden="true"></span>'; }

  /* ---- the stash index: your spare (not worn) pieces per slot, strongest first. Rebuilt when the world or your local ops change. */
  var IX = null, VER = 0;
  function opsN() { try { return (UI().S().ops || []).length; } catch (e) { return 0; } }
  /* who wears what, as one number: the world can be updated in place after an equip, so object identity and counts alone are not enough */
  function wornMark(list) { var m = list.length | 0; for (var i = 0; i < list.length; i++) { var on = list[i].on; if (on != null) m = (Math.imul(m, 31) + (on | 0) + i) | 0; } return m; }
  function index(w) { var U = UI(), ME = U.ME, list = w.itemList || [], n = list.length, o = opsN(), mk = wornMark(list);
    if (IX && IX.w === w && IX.n === n && IX.o === o && IX.me === ME && IX.mk === mk) return IX;
    var free = {};
    for (var i = 0; i < list.length; i++) { var g = list[i]; if (g.owner !== ME || g.on != null) continue; var it = item(g.item); if (!it) continue; (free[it.slot] = free[it.slot] || []).push({ g: g, i: i, d: 1 + 2 * (it.tier || 0) }); }
    Object.keys(free).forEach(function (s) { free[s].sort(function (a, b) { return b.d - a.d || a.i - b.i; }); });
    IX = { w: w, n: n, o: o, me: ME, mk: mk, free: free, can: {}, gain: {} }; VER++; return IX; }
  /* can this pet wear this piece? (equipCheck, cached per species / tier / body / one-of-one / piece like Auto-equip) */
  function can(w, ix, p, id) { var V = RL(), one = V.isOneOfOne && V.isOneOfOne(p) ? 1 : 0, body = V.bodyOf ? V.bodyOf(p) : p.species, k = p.species + '\0' + p.tier + '\0' + body + '\0' + one + '\0' + id + '\0' + slotsOf(p).join(',');
    var hit = ix.can[k]; if (hit != null) return hit; var c = V.equipCheck(w, UI().ME, p.id, id); hit = !!(c && (c.ok || c.worn)); ix.can[k] = hit; return hit; }
  function wornBySlot(w, p) { var o = {}; (RL().wornOf(w, p.id) || []).forEach(function (g) { var s = g.slot || (item(g.item) || {}).slot; if (s) o[s] = g; }); return o; }
  /* plan(w, p): for each open slot the strongest spare piece that beats what it wears now. { gain, by: { slot: {g, d} }, now } */
  function plan(w, p) { var ix = index(w), hit = ix.gain[p.id]; if (hit) return hit;
    var worn = wornBySlot(w, p), out = { gain: 0, by: {}, now: 0, n: 0 };
    Object.keys(worn).forEach(function (s) { out.now += dmg(worn[s].item); });
    slotsOf(p).forEach(function (sl) { var cur = worn[sl], floor = cur ? dmg(cur.item) : 0, arr = ix.free[sl] || [];
      for (var j = 0; j < arr.length; j++) { var x = arr[j]; if (x.d <= floor) break; if (cur && x.g.item === cur.item) continue; if (!can(w, ix, p, x.g.item)) continue; out.by[sl] = { g: x.g, d: x.d - floor }; out.gain += x.d - floor; out.n++; break; } });
    ix.gain[p.id] = out; return out; }
  /* every spare piece of a slot this pet can wear, one row per piece kind (copies counted), strongest first */
  function choices(w, p, sl) { var ix = index(w), arr = ix.free[sl] || [], seen = {}, out = [];
    for (var j = 0; j < arr.length; j++) { var g = arr[j].g; if (seen[g.item]) { seen[g.item].n++; continue; } if (!can(w, ix, p, g.item)) continue; seen[g.item] = { id: g.item, d: arr[j].d, n: 1 }; out.push(seen[g.item]); }
    return out; }

  /* ---- the equip op (same as the Rare Room's) */
  function push(pid, list) { var U = UI(), St = U.S(); list.forEach(function (o) { St.ops.push({ kind: 'equip', owner: U.ME, petId: pid, slot: o.sl, gid: o.gid, block_index: St.tip }); }); U.save();
    IX = null; try { if (U.refreshGear) U.refreshGear(pid); else U.render(); } catch (e) { if (window.console) console.error(e); } }
  function blocked() { var U = UI(); if (!viewOnly()) return false; try { U.confirmPlans('Equip', [{}]); } catch (e) { } return true; }
  /* ---- wear for real (on chain). realPlan: pet:gearup:ID, what it would do now (forgePlan; leaves out pieces a this-device Dress moved).
   * tryPlan: pet:wear:ID:G.. for the pieces in the mirror (one spare copy each, up to 3). Both are cached per world / ops / pet / try-on. */
  function tipB(w) { return ((w && w.tip) || 0) + 1; }
  var RP = { k: null, v: null };
  function realPlan(w, p) { var V = RL(), b = tipB(w), k = [VER, p.id, b, opsN()].join(':'); if (RP.k === k && RP.w === w) return RP.v; var v;
    if (!V.forgePlan || !V.forgeOn || !V.forgeOn(b)) v = { ok: false, why: 'Wearing for real opens with the Gear Forge' };
    else try { v = V.forgePlan(w, UI().ME, 'gearup', [p.id], b); } catch (e) { v = { ok: false, why: 'The gear check did not load: reload the page' }; }
    RP.k = k; RP.w = w; RP.v = v; return v; }
  function spareGid(w, id) { var ix = index(w), it = item(id), arr = it ? ix.free[it.slot] || [] : [], T = w._opT || {};
    /* a copy with a gear number first: a first-game copy (gid 'Lt:...') can't be named in pet:wear, so picking it refused a piece the player
     * also owns numbered copies of (Jeweled crown x14 on the owner's wallet, Dec 7 2026) */
    var old = null; for (var j = 0; j < arr.length; j++) { var g = arr[j].g; if (g.item !== id || T[g.gid]) continue; if (/^g[0-9]+$/.test(g.gid)) return g.gid; if (!old) old = g.gid; } return old; }
  /* DR.tryOn[slot] = a piece id (swap / put on) or '-' (take it off, leave the slot empty) */
  function swaps() { return Object.keys(DR.tryOn).filter(function (k) { return DR.tryOn[k] && DR.tryOn[k] !== '-'; }); }
  function offs() { return Object.keys(DR.tryOn).filter(function (k) { return DR.tryOn[k] === '-'; }); }
  /* ONE PIECE OFF (Jake Dec 7 2026): pet:gearoff:ID:CODES takes off just the picked slots; pet:gearoff:ID takes everything off. 1 dander each. */
  function pieceOffOpen(w) { var V = RL(); return !!(V.pieceOffOn && V.pieceOffOn(tipB(w))); }
  function offPlan(w, p, slots) { var V = RL(); if (!pieceOffOpen(w)) return { ok: false, why: 'Taking one piece off opens with the next rules update. For now: swap it for another piece, or Take all gear off.' };
    try { return V.stashPlan(w, UI().ME, 'pieceoff', { petId: p.id, slots: slots }, tipB(w)); } catch (e) { return { ok: false, why: 'The gear check did not load: reload the page' }; } }
  function allOffPlan(w, p) { var V = RL(); if (!V.stashPlan) return { ok: false, why: 'Taking gear off did not load: reload the page' };
    try { var v = V.stashPlan(w, UI().ME, 'gearoff', [p.id], tipB(w)); if (v.ok) v.label = 'Take all gear off #' + p.id + ' (' + v.n + ' piece' + (v.n === 1 ? '' : 's') + ' to your stash)'; return v; } catch (e) { return { ok: false, why: 'The gear check did not load: reload the page' }; } }
  var COST = '<span class="cost" title="1 dander = 0.00000001 XCPETS, plus the Bitcoin fee">1 dander + fee</span>';
  function tryPlan(w, p) { var V = RL(), gids = [], sl, pa = plan(w, p), ks = swaps();
    if (ks.length && ks.length === Object.keys(pa.by).length && ks.every(function (k) { return pa.by[k] && pa.by[k].g.item === DR.tryOn[k]; })) return realPlan(w, p); /* the best set = Gear up (any number of pieces) */ if (!V.stashPlan) return { ok: false, why: 'Wearing for real did not load: reload the page' };
    for (sl in DR.tryOn) { if (DR.tryOn[sl] === '-') continue; var g = spareGid(w, DR.tryOn[sl]); if (!g) return { ok: false, why: label(DR.tryOn[sl]) + ' has no spare copy saved on Bitcoin' }; gids.push(g); }
    if (!gids.length) return { ok: false, why: 'Tap a piece to try it on first' }; if (gids.length > 3) return { ok: false, why: 'Up to 3 pieces per burn: take one off the mirror' };
    try { return V.stashPlan(w, UI().ME, 'wear', { petId: p.id, gids: gids }, tipB(w)); } catch (e) { return { ok: false, why: 'The gear check did not load: reload the page' }; } }
  function sendReal(pl, msg) { var U = UI(); if (!pl || !pl.ok) { U.toast(esc((pl && pl.why) || 'Nothing to wear')); return; }
    U.confirmPlans(pl.label, [{ tag: pl.tag, amount: pl.amount, label: pl.label }], function () { DR.tryOn = {}; RP.k = null; try { U.toast(msg); } catch (e) { } if (DR.pid != null && $('dzModal')) draw(); }); }
  function realOpen(w) { var V = RL(), b = tipB(w); return !!(V.stashOn && V.stashOn(b) && V.forgeOn && V.forgeOn(b)); }
  function localOn(pid) { try { return (UI().S().ops || []).some(function (o) { return o && o.kind === 'equip' && o.owner === UI().ME && o.petId === pid; }); } catch (e) { return false; } }

  /* ---- the drawer */
  var DR = { pid: null, tryOn: {}, exp: null, undo: null, back: null, tab: 'power' };
  function CL() { return window.V2Closet && window.V2Render && V2Render.wardrobe ? window.V2Closet : null; }
  function open(pid, opt) { if (!ready()) return; var w = UI().world(), p = w && w.byId[pid]; if (!p || p.dead || p.released || p.owner !== UI().ME) { UI().toast('Only your own living pets can be dressed here.'); return; }
    if (DR.pid !== +pid) { DR.tryOn = {}; DR.exp = null; DR.undo = null; } if (opt && opt.tab && CL()) DR.tab = opt.tab; DR.pid = +pid; if (opt && opt.slot) DR.exp = opt.slot; DR.back = d.activeElement; draw(true); }
  function close() { var m = $('dzModal'); if (m) m.remove(); d.documentElement.classList.remove('dz-open'); DR.pid = null; DR.tryOn = {}; DR.exp = null; var b = DR.back; DR.back = null; if (b && b.focus && d.contains(b)) try { b.focus({ preventScroll: true }); } catch (e) { } }
  /* easy swap / take off (Jake Dec 7 2026: "easier and more clear ... take any particular piece of gear off and replace it or replace it with
   * nothing"): every slot says what it wears and has two plain buttons, ⇄ Swap (or ＋ Put on) and ✕ Take off. A pick shows in the mirror first;
   * the foot then has the one burn that saves it (Wear for real = pet:wear, Take off for real = pet:gearoff:ID:CODES). */
  function rowReal(w, p, sl, worn, pl) {
    var nm = esc(slotName(sl)), cur = worn[sl], best = pl.by[sl], ch = choices(w, p, sl), t = DR.tryOn[sl], gone = t === '-', ex = DR.exp === sl && !t, txt;
    var dw = cur ? ' data-worn="' + esc(cur.item) + '"' : '';
    if (gone) txt = '<b>Nothing</b><small>taking off ' + esc(label(cur.item)) + '</small>';
    else if (t) txt = '<b>' + esc(label(t)) + ' <i>' + stars(t) + '</i></b><small>instead of ' + (cur ? esc(label(cur.item)) : 'nothing') + '</small>';
    else if (cur) txt = '<b>' + esc(label(cur.item)) + ' <i>' + stars(cur.item) + '</i></b><small>' + (best ? '⬆ ' + esc(label(best.g.item)) + ' would add <b class="pos">+' + best.d + '</b>' : 'wearing it') + '</small>';
    else txt = '<b>Empty</b><small>' + (ch.length ? ch.length + ' spare piece' + (ch.length === 1 ? '' : 's') + ' fit' : 'no spare piece fits: spin the Pepe Wheel') + '</small>';
    var h = '<div class="dz-row' + (t ? ' chg' : best ? ' up' : cur ? ' ok' : ' none') + '" data-sl="' + sl + '"' + dw + '><span class="dz-sl">' + nm + '</span>' + iconHtml(gone ? null : t || (cur && cur.item)) + '<div class="dz-txt">' + txt + '</div><div class="dz-btns">';
    if (t) h += '<button type="button" class="q dz-b" data-untry="' + sl + '">↩ Undo</button>';
    else { if (ch.length) h += '<button type="button" class="q dz-b dz-swap' + (best ? ' up' : '') + '" data-exp="' + sl + '" aria-expanded="' + ex + '">' + (cur ? '⇄ Swap' : '＋ Put on') + '</button>';
      if (cur) h += '<button type="button" class="q dz-b dz-offb" data-offr="' + sl + '">✕ Take off</button>'; }
    h += '</div></div>';
    if (ex) { var floor = cur ? dmg(cur.item) : 0;
      h += '<div class="dz-list" role="group" aria-label="Pick a ' + nm + ' for #' + p.id + '">' + ch.slice(0, 40).map(function (c) { var df = c.d - floor, top = best && best.g.item === c.id;
        return '<button type="button" class="dz-pc' + (top ? ' top' : '') + '" data-try="' + sl + '|' + esc(c.id) + '" title="' + esc((TIERS[(item(c.id) || {}).tier || 0] || '') + (top ? ' · the best you own for this slot' : '')) + '">' + iconHtml(c.id, 24) + '<span>' + esc(label(c.id)) + (c.n > 1 ? ' ×' + c.n : '') + '</span><em class="' + (df > 0 ? 'pos' : df < 0 ? 'neg' : '') + '">' + (df > 0 ? '+' : '') + df + '</em></button>'; }).join('') +
        (cur ? '<button type="button" class="dz-pc dz-offpc" data-offr="' + sl + '">∅ Nothing (take it off)</button>' : '') + '</div>'; }
    return h; }
  function row(w, p, sl, worn, pl) {
    var on = slotsOf(p).indexOf(sl) >= 0, nm = esc(slotName(sl));
    if (on && realOpen(w)) return rowReal(w, p, sl, worn, pl);
    if (!on) return '<div class="dz-row lock" data-sl="' + sl + '"><span class="dz-sl">' + nm + '</span><span class="dz-ic dz-ic0" aria-hidden="true"></span><div class="dz-txt"><b>Locked</b><small>Opens as #' + p.id + ' grows and gets care</small></div></div>';
    var cur = worn[sl], best = pl.by[sl], ch = choices(w, p, sl), more = ch.filter(function (c) { return !best || c.id !== best.g.item; }).length, t = DR.tryOn[sl], h;
    var dw = cur ? ' data-worn="' + esc(cur.item) + '"' : '';
    if (best) h = '<div class="dz-row up" data-sl="' + sl + '"' + dw + '><span class="dz-sl">' + nm + '</span>' + iconHtml(best.g.item) + '<div class="dz-txt"><b>' + esc(label(best.g.item)) + ' <i>' + stars(best.g.item) + '</i></b><small>now: ' + (cur ? esc(label(cur.item)) : 'empty') + '</small></div><span class="dz-gain">+' + best.d + '</span><button type="button" class="btn dz-wear" data-tryb="' + sl + '|' + esc(best.g.item) + '" aria-pressed="' + (t === best.g.item) + '">' + (t === best.g.item ? '✓ On' : 'Try on') + '</button>';
    else if (cur) h = '<div class="dz-row ok" data-sl="' + sl + '"' + dw + '><span class="dz-sl">' + nm + '</span>' + iconHtml(cur.item) + '<div class="dz-txt"><b>' + esc(label(cur.item)) + ' <i>' + stars(cur.item) + '</i></b><small>✓ the best you own for #' + p.id + '</small></div><button type="button" class="q dz-off" data-off="' + sl + '" title="Looks only, on this device: fights still count it">Take off</button>';
    else h = '<div class="dz-row none" data-sl="' + sl + '"><span class="dz-sl">' + nm + '</span><span class="dz-ic dz-ic0" aria-hidden="true"></span><div class="dz-txt"><b>Empty</b><small>' + (ch.length ? 'pick a piece below' : 'no spare piece fits. Spin the Pepe Wheel for one') + '</small></div>';
    if (more || (best && cur)) h += '<button type="button" class="q dz-more" data-exp="' + sl + '" aria-expanded="' + (DR.exp === sl) + '" title="Every spare piece that fits">' + (DR.exp === sl ? '▴' : '▾') + ' ' + ch.length + '</button>';
    h += '</div>';
    if (DR.exp === sl) { var floor = cur ? dmg(cur.item) : 0;
      h += '<div class="dz-list" role="group" aria-label="' + nm + ' pieces that fit #' + p.id + '">' + (ch.length ? ch.slice(0, 40).map(function (c) { var df = c.d - floor, sel = t === c.id;
        return '<button type="button" class="dz-pc' + (sel ? ' on' : '') + '" data-try="' + sl + '|' + esc(c.id) + '" aria-pressed="' + sel + '" title="' + esc(TIERS[(item(c.id) || {}).tier || 0] || '') + '">' + iconHtml(c.id, 24) + '<span>' + esc(label(c.id)) + (c.n > 1 ? ' ×' + c.n : '') + '</span><em class="' + (df > 0 ? 'pos' : df < 0 ? 'neg' : '') + '">' + (df > 0 ? '+' : '') + df + '</em></button>'; }).join('') : '<p class="small">No spare piece fits this slot.</p>') +
        (cur ? '<button type="button" class="q dz-pc dz-offpc" data-off="' + sl + '">Take off ' + esc(label(cur.item)) + '</button>' : '') + '</div>';
      if (t) h += '<div class="dz-tryrow"><span>Trying on <b>' + esc(label(t)) + '</b></span>' + (realOpen(w) ? '<small>tap ⚡ Wear for real below to keep it</small>' : '<button type="button" class="btn dz-wear" data-wear="' + sl + '|' + esc(t) + '">Wear it</button>') + '<button type="button" class="q" data-untry="' + sl + '">Never mind</button></div>'; }
    return h; }
  function mirror(cv, w, p, worn) { try { var ids = [], sl, C = CL(), sh = worn; if (C && DR.tab !== 'power') sh = C.shownBySlot(w, p); /* Looks / Outfits tabs: the look; Power tab: the real pieces + try-on */
      for (sl in sh) if (!DR.tryOn[sl] || DR.tab !== 'power') ids.push(sh[sl].item); if (DR.tab === 'power') for (sl in DR.tryOn) if (DR.tryOn[sl] !== '-') ids.push(DR.tryOn[sl]);
      var fr = V2Render.framesWith(p.art, p.stage, ids, []); if (fr && fr.length) V2Render.animate(cv, fr); } catch (e) { if (window.console) console.warn('dress mirror', e); } }
  /* gear-closet (Nov 28 2026): ⚔ Power = the real pieces (above), 🪞 Looks = the Wardrobe, 👗 Outfits = saved looks (js/v2-closet.js) */
  function tabOn() { return DR.tab !== 'power' && !!CL(); }
  function tabs() { if (!CL()) return ''; return '<div class="dz-tabs" role="group" aria-label="Dress">' + [['power', '⚔ Power'], ['looks', '🪞 Looks'], ['fits', '👗 Outfits']].map(function (t) { return '<button type="button" class="dz-tab" data-tab="' + t[0] + '" aria-pressed="' + (DR.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>'; }
  function draw(first) { if (DR.pid == null) return; var U = UI(), w = U.world(), p = w && w.byId[DR.pid];
    if (!p || p.dead || p.released || p.owner !== U.ME) return close();
    var worn = wornBySlot(w, p), pl = plan(w, p), rp = tabOn() ? { ok: false } : realPlan(w, p), tryD = 0, sl, nTry = swaps().length, tp = nTry ? tryPlan(w, p) : null, nOff = offs().length;
    for (sl in DR.tryOn) tryD += (DR.tryOn[sl] === '-' ? 0 : dmg(DR.tryOn[sl])) - (worn[sl] ? dmg(worn[sl].item) : 0);
    var m = $('dzModal'), keep = m && m.querySelector('.dz-body') ? m.querySelector('.dz-body').scrollTop : 0;
    if (!m) { m = d.createElement('div'); m.id = 'dzModal'; m.className = 'dz-modal'; d.body.appendChild(m);
      m.addEventListener('click', function (e) { if (e.target === m) return close(); act(e); });
      m.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }); }
    d.documentElement.classList.add('dz-open');
    var power = tabOn() ? '⚔ <b>' + pl.now + '</b> <small>same in any look</small>' : Object.keys(DR.tryOn).length ? '⚔ ' + pl.now + ' → <b class="' + (tryD >= 0 ? 'pos' : 'neg') + '">' + (pl.now + tryD) + '</b> <small>trying on</small>' : rp.ok && rp.gain ? 'Fights now ⚔ ' + pl.now + ' → <b class="pos">' + (pl.now + rp.gain) + '</b> <small>after Wear for real</small>' : '⚔ <b>' + pl.now + '</b> <small>' + (rp.ok || pl.gain ? 'fights now' : 'wearing the best you own') + '</small>';
    m.innerHTML = '<div class="dz-box" role="dialog" aria-modal="true" aria-labelledby="dzTitle"><div class="dz-grab" aria-hidden="true"></div>' +
      '<div class="dz-head"><h3 id="dzTitle">👕 Dress #' + p.id + ' ' + esc(p.name || '') + '</h3><button type="button" class="q dz-x" data-x="1" aria-label="Close">✕</button></div>' + tabs() +
      '<div class="dz-body"><div class="dz-mirror"><div class="dz-glass"><canvas width="32" height="32" role="img" aria-label="#' + p.id + ' in the mirror"></canvas></div><div class="dz-pow"><span class="dz-cap">GEAR POWER</span><span class="dz-num">' + power + '</span><span class="small">' + (DR.tab === 'looks' ? 'The mirror shows the look. Fights count the real pieces (⚔ Power tab).' : DR.tab === 'fits' ? 'The mirror shows the look it wears now.' : (localOn(p.id) ? '👀 Some pieces here are looks only, on this device. ' : '') + (realOpen(w) ? 'Tap ⇄ Swap or ✕ Take off on any slot: the mirror shows it first, then one burn saves it on Bitcoin.' : 'Tap a piece to try it on. Wear for real saves it on Bitcoin (1 burn): fights count it and every phone shows it.')) + '</span></div></div>' +
      (tabOn() ? '<div class="dz-rows">' + CL().body(DR.tab, w, U.ME, p) + '</div></div><div class="dz-foot">' + CL().foot(DR.tab, w, U.ME, p) + '</div></div>' :
      '<div class="dz-rows">' + allSlots(p).map(function (s) { return row(w, p, s, worn, pl); }).join('') + '</div></div>' +
      '<div class="dz-foot">' + (realOpen(w) ? footReal(w, p, worn, pl, rp, tp, nTry, nOff, tryD) : tp ? '<button type="button" class="btn ico-flame dz-all dz-real" data-realtry="1"' + (tp.ok ? '' : ' disabled title="' + esc(tp.why || '') + '"') + '>Wear ' + (nTry === 1 ? 'it' : 'these ' + nTry) + ' for real' + (tryD ? ' · ' + (tryD > 0 ? '+' : '') + tryD : '') + ' <span class="cost">1 burn</span></button><button type="button" class="q" data-untryall="1">Never mind</button>' + (tp.ok ? '' : '<small class="dz-why">' + esc(tp.why || '') + '</small>') :
        (!realOpen(w) ? '<button type="button" class="btn ico-flame dz-all" data-all="1"' + (pl.gain ? '' : ' disabled') + '>Wear all best' + (pl.gain ? ' · +' + pl.gain : '') + ' <span class="cost">free</span></button>' : '') + (!realOpen(w) ? '' : '<button type="button" class="btn ico-flame dz-all dz-real" data-real="1"' + (rp.ok ? '' : ' disabled') + '>Wear best for real' + (rp.ok ? ' · +' + rp.gain : '') + ' <span class="cost">1 burn</span></button>' + (pl.gain ? '<button type="button" class="q dz-tryall" data-tryall="1">👀 Just try it on <small>looks only, free</small></button>' : '') + (rp.ok ? '' : '<small class="dz-why">' + esc(rp.why || '') + '</small>'))) + (DR.undo ? '<button type="button" class="q" data-undo="1">↩ Undo</button>' : '') +
      (CL() ? '<button type="button" class="q" data-cl="fit">📸 Fit check</button>' : '') + '<a class="q dz-spin" href="rare-room.html#rare-room-' + p.id + '">🎡 Spin for gear</a></div></div>');
    mirror(m.querySelector('canvas'), w, p, worn); if (tabOn()) CL().paint(m, w, U.ME, p);
    m.classList.toggle('dz-ex', !!DR.exp && !tabOn()); /* a slot's piece list is open: phones fold the foot's extras so the list has room */
    if (keep) m.querySelector('.dz-body').scrollTop = keep;
    if (DR.exp && DR.exp !== DR.shown && !tabOn()) { var lst = m.querySelector('.dz-row[data-sl="' + DR.exp + '"]'); if (lst && lst.scrollIntoView) try { lst.scrollIntoView({ block: 'start' }); } catch (e) { } } DR.shown = DR.exp;
    if (DR.focus) { var fr = m.querySelector('.dz-row[data-sl="' + DR.focus + '"]'); DR.focus = null; if (fr && fr.scrollIntoView) try { fr.scrollIntoView({ block: 'nearest' }); } catch (e) { } } /* the slot just changed stays in sight */
    if (first) { var x = m.querySelector('.dz-x'); if (x) try { x.focus({ preventScroll: true }); } catch (e) { } } }
  /* the foot once wearing for real is open: the one burn for what the mirror shows, else Wear best / Take all gear off */
  function footReal(w, p, worn, pl, rp, tp, nTry, nOff, tryD) { var h = '', dd = tryD ? ' · ' + (tryD > 0 ? '+' : '') + tryD : '';
    if (nTry) { h += '<button type="button" class="btn ico-flame dz-all dz-real" data-realtry="1"' + (tp.ok ? '' : ' disabled') + '>Wear ' + (nTry === 1 ? 'it' : 'these ' + nTry) + ' for real' + (nOff ? '' : dd) + ' ' + COST + '</button><button type="button" class="q" data-untryall="1">Never mind</button>';
      if (!tp.ok) h += '<small class="dz-why">' + esc(tp.why || '') + '</small>';
      if (nOff) h += '<small class="dz-why">Taking off ' + offs().map(function (s) { return esc(label(worn[s].item)); }).join(', ') + ' is its own burn: send it once this one confirms.</small>';
      return h; }
    if (nOff) { var op = offPlan(w, p, offs()), nm = nOff === 1 ? esc(label(worn[offs()[0]].item)) : nOff + ' pieces';
      h += '<button type="button" class="btn ico-flame dz-all dz-real" data-realoff="1"' + (op.ok ? '' : ' disabled') + '>Take off ' + nm + ' for real' + dd + ' ' + COST + '</button><button type="button" class="q" data-untryall="1">Never mind</button>';
      if (!op.ok) h += '<small class="dz-why">' + esc(op.why || '') + '</small>'; else h += '<small class="dz-why">It goes back to your stash: wear it again any time.</small>';
      return h; }
    if (rp.ok) h += '<button type="button" class="btn ico-flame dz-all dz-real" data-real="1">Wear best for real · +' + rp.gain + ' ' + COST + '</button>';
    var nw = Object.keys(worn).length; if (nw) h += '<button type="button" class="btn dz-all dz-alloff" data-alloff="1">🧺 Take all gear off <small>(' + nw + ')</small> ' + COST + '</button>';
    if (pl.gain) h += '<button type="button" class="q dz-tryall" data-tryall="1">👀 Just try it on <small>looks only, free</small></button>';
    if (!rp.ok && !nw) h += '<small class="dz-why">' + esc(rp.why || 'Tap ＋ Put on to dress #' + p.id) + '</small>';
    return h; }
  function act(e) { var b = e.target.closest('button'); if (!b) return; var U = UI(), V = RL(), w = U.world(), p = w.byId[DR.pid], ds = b.dataset; if (!p) return close();
    if (ds.x) return close();
    if (ds.tab) { DR.tab = ds.tab; DR.tryOn = {}; return draw(); }
    if (ds.cl && CL()) { if (ds.cl !== 'fit' && blocked()) return; if (CL().act(b, w, U.ME, p)) return draw(); return; }
    if (ds.exp) { DR.exp = DR.exp === ds.exp ? null : ds.exp; return draw(); }
    if (ds.untry) { delete DR.tryOn[ds.untry]; return draw(); }
    if (ds.untryall) { DR.tryOn = {}; return draw(); }
    if (ds.tryall) { var pa = plan(w, p); DR.tryOn = {}; Object.keys(pa.by).forEach(function (s) { DR.tryOn[s] = pa.by[s].g.item; }); return draw(); } /* mirror only, nothing saved */
    if (ds.real) { if (blocked()) return; var rp = realPlan(w, p); return sendReal(rp, '⚡ Sent: #' + p.id + ' wears its best gear for real once the burn confirms'); }
    if (ds.realtry) { if (blocked()) return; return sendReal(tryPlan(w, p), '⚡ Sent: #' + p.id + ' wears it for real once the burn confirms'); }
    if (ds.offr) { if (!wornBySlot(w, p)[ds.offr]) return; DR.tryOn[ds.offr] = '-'; DR.exp = null; DR.focus = ds.offr; return draw(); } /* mirror first; the foot sends it */
    if (ds.realoff) { if (blocked()) return; return sendReal(offPlan(w, p, offs()), '✕ Sent: it comes off #' + p.id + ' (back to your stash) once the burn confirms'); }
    if (ds.alloff) { if (blocked()) return; return sendReal(allOffPlan(w, p), '🧺 Sent: #' + p.id + ' takes all its gear off (to your stash) once the burn confirms'); }
    if (ds.try || ds.tryb) { var q = (ds.try || ds.tryb).split('|'); if (DR.tryOn[q[0]] === q[1]) { DR.tryOn[q[0]] = null; delete DR.tryOn[q[0]]; } else { DR.tryOn[q[0]] = q[1]; if (realOpen(w)) { DR.exp = null; DR.focus = q[0]; } } return draw(); }
    if (blocked()) return;
    var worn = wornBySlot(w, p);
    if (ds.wear) { /* before the Gear Stash gate (practice ledgers, old blocks): the free local Wear is the only way to dress */ var r = ds.wear.split('|'), c = V.equipCheck(w, U.ME, p.id, r[1]); if (!c || !c.ok || !c.gid) { U.toast(esc((c && c.why) || 'Cannot wear that piece')); return; }
      DR.undo = [{ sl: r[0], gid: worn[r[0]] ? worn[r[0]].gid : null }]; delete DR.tryOn[r[0]]; push(p.id, [{ sl: r[0], gid: c.gid }]);
      U.toast('👕 #' + p.id + ' wears ' + esc(label(r[1])) + ' (free)'); return draw(); }
    if (ds.off) { if (!worn[ds.off]) return; DR.undo = [{ sl: ds.off, gid: worn[ds.off].gid }]; delete DR.tryOn[ds.off]; push(p.id, [{ sl: ds.off, gid: null }]); U.toast('#' + p.id + ' took off ' + esc(label(worn[ds.off].item)) + ' (free)'); return draw(); }
    if (ds.all) { var pl = plan(w, p), L = Object.keys(pl.by).map(function (s) { return { sl: s, gid: pl.by[s].g.gid }; }); if (!L.length) return;
      DR.undo = L.map(function (o) { return { sl: o.sl, gid: worn[o.sl] ? worn[o.sl].gid : null }; }); DR.tryOn = {}; push(p.id, L); U.toast('⚡ #' + p.id + ' in its best gear: ⚔ ' + pl.now + ' → ' + (pl.now + pl.gain) + ' (free)'); return draw(); }
    if (ds.undo && DR.undo) { var u = DR.undo; DR.undo = null; push(p.id, u); U.toast('↩ Outfit restored on #' + p.id + ' (free)'); return draw(); } }

  /* ---- the Dress button on the pet's own page (pet.html). card-tidy (Jake Nov 23 2026: "I dont like the dress buttons here, I want to click the pet,
   * go to its pet card and see it there"): My Pets cards carry no Dress button any more; the pet page shows "👕 Dress +N" under the card's hub
   * buttons for your own living pet, and it opens the same drawer. pet.html has no V2UI, so a small stand-in (petUI) uses V2Mock directly:
   * the same 'equip' op in V2Mock.state().ops and V2Mock.save(), exactly what V2UI.S() / V2UI.save() do on the game pages. */
  function petPage() { return !!(d.body && d.body.getAttribute('data-v2page') === 'pet'); }
  function petId() { var q = +(new URLSearchParams(location.search).get('id') || 0); if (q >= 1) return q; var m = String(location.pathname || '').match(/\/pet\/(\d+)\/?$/); return m ? +m[1] : (window.__XCPETS_PET_ID >= 1 ? +window.__XCPETS_PET_ID : 0); }
  var PUI = null;
  function petUI() { var M = window.V2Mock; if (!petPage() || !M || !M.state || !M.world) return null; if (PUI) { PUI.ME = M.ME || ''; return PUI; }
    PUI = { ME: M.ME || '', S: function () { return M.state(); }, world: function () { var w = M.world(); return w && !w.pending ? w : null; }, save: function () { M.save(); },
      mine: function (w) { var me = PUI.ME; return (w && w.pets || []).filter(function (p) { return p.owner === me; }); },
      viewOnly: function () { try { return !!(window.V2View && V2View.viewOnly && V2View.viewOnly()); } catch (e) { return false; } },
      refreshGear: function () { try { if (window.__xcPetRedraw) window.__xcPetRedraw(); } catch (e) { } try { if (window.V2PetCard) V2PetCard.paint(); } catch (e) { } petBtn(true); },
      render: function () { PUI.refreshGear(); },
      confirmPlans: function (title, plans, after) { if (PUI.viewOnly() || !PUI.ME || !plans || !plans[0] || !plans[0].tag) return PUI.toast('View only: connect your wallet to dress your pets.'); cfSheet(title, plans[0], after); },
      toast: function (t) { var b = $('dzToast'); if (!b) { b = d.createElement('div'); b.id = 'dzToast'; b.className = 'dz-toast'; b.setAttribute('role', 'status'); d.body.appendChild(b); }
        b.innerHTML = t; b.hidden = false; clearTimeout(b._t); b._t = setTimeout(function () { b.hidden = true; }, 3200); } };
    return PUI; }
  /* pet.html has no game confirm sheet: a small one for the drawer's one burn. Same sendBlock check as the game pages (the one pending list,
   * V2Mock.myPending) before anything is signed; V2Wallet.send signs it in the player's own wallet. */
  function cfSheet(title, pl, after) { var M = window.V2Mock, w = PUI.world(), me = PUI.ME, why = null;
    try { if (w && !w._view && RL().sendBlock) why = RL().sendBlock(w, pl, w.tip, { me: me, pending: (M && M.myPending ? M.myPending(me) : []).map(function (e) { return e.tag; }) }); } catch (e) { why = null; }
    if (why) return PUI.toast('🚫 Not sent: ' + esc(why));
    var old = $('dzCf'); if (old) old.remove(); var m = d.createElement('div'); m.id = 'dzCf'; m.className = 'dz-modal dz-cf';
    m.innerHTML = '<div class="dz-box" role="dialog" aria-modal="true" aria-labelledby="dzCfT"><div class="dz-head"><h3 id="dzCfT">⚡ ' + esc(title) + '</h3></div><div class="dz-body"><p class="dz-num"><b>' + Number(pl.amount).toLocaleString('en-US', { maximumFractionDigits: 8 }) + ' XCPETS</b> + the Bitcoin fee</p><p class="small"><code>' + esc(pl.tag) + '</code></p><p class="small">Saved on Bitcoin when it confirms: fights count it and every phone shows it.</p><div data-nfee="1"></div></div>' +
      '<div class="dz-foot lp-cfrow"><button type="button" class="q" data-cfx="1">Cancel</button><button type="button" class="btn ico-flame" data-cfgo="1">Sign in my wallet</button></div></div>';
    d.body.appendChild(m); if (window.WalletLook) WalletLook.on(m.querySelector('.dz-box'), { tag: pl.tag }); try { if (window.V2Wallet && V2Wallet.mountFeeSlots) V2Wallet.mountFeeSlots(m); } catch (e) { }
    m.addEventListener('click', function (e) { var t = e.target; if (t === m || (t.closest && t.closest('[data-cfx]'))) return m.remove(); if (!(t.closest && t.closest('[data-cfgo]'))) return; m.remove();
      if (!window.V2Wallet || !V2Wallet.send) return PUI.toast('Connect your wallet first.');
      var run = function () { V2Wallet.send(pl, me).then(function () { try { if (V2Wallet.feeBatchEnd) V2Wallet.feeBatchEnd(); } catch (x) { } if (after) after(); }, function (er) { try { if (V2Wallet.feeBatchEnd) V2Wallet.feeBatchEnd(); } catch (x) { } PUI.toast('Not sent: ' + esc((er && er.message) || er || 'cancelled')); }); };
      if (V2Wallet.feeBatchBegin) V2Wallet.feeBatchBegin(true).then(run, run); else run(); }); }
  function petBtn(force) { if (!petPage() || !ready()) return; var anchor = $('pcActs'); if (!anchor) return; var b = $('pcDress');
    if (!b) { b = d.createElement('button'); b.type = 'button'; b.id = 'pcDress'; b.className = 'btn dressbtn'; b.hidden = true; b.onclick = function () { open(petId()); }; anchor.parentNode.insertBefore(b, anchor.nextSibling); }
    var U = UI(), w = U.world(), p = w && w.byId[petId()];
    if (!p || p.dead || p.released || !U.ME || p.owner !== U.ME || viewOnly()) { b.hidden = true; return; }
    if (!force && b._v === VER && b._p === p) return; b._v = VER; b._p = p;
    var pl = plan(w, p); b.hidden = false; b.classList.toggle('up', pl.gain > 0);
    b.innerHTML = '👕 Dress' + (pl.gain > 0 ? ' <b>+' + pl.gain + '</b>' : '') + ' <small>' + (pl.gain > 0 ? 'gear power from spare gear you own · wear it for real' : 'see and change its gear') + '</small>';
    b.title = pl.gain > 0 ? 'Spare gear you own would add ' + pl.gain + ' gear power to #' + p.id + '. Wear it for real (1 burn) so fights count it.' : 'Change #' + p.id + '’s gear'; }
  function decorate() { petBtn(true); } /* kept for callers; My Pets cards get no button */

  /* ---- ⚙️ More on My Pets: dress every pet in its best gear (Auto-equip's pieces, one pass over your stash) */
  /* one pass: strongest pets first (stage, then tier), each open slot gets the strongest spare piece it can wear that beats its current one; a piece is used once */
  function allOps() { var U = UI(), w = U.world(); if (!w) return []; var ix = index(w), used = {}, ops = [], St = U.S();
    U.mine(w).filter(function (p) { return !p.dead && !p.released; }).sort(function (a, b) { return (b.stage || 0) - (a.stage || 0) || (b.tier || 0) - (a.tier || 0) || a.id - b.id; }).forEach(function (p) { var worn = null;
      slotsOf(p).forEach(function (sl) { var arr = ix.free[sl]; if (!arr || !arr.length) return; worn = worn || wornBySlot(w, p); var cur = worn[sl], floor = cur ? dmg(cur.item) : 0;
        for (var j = 0; j < arr.length; j++) { var x = arr[j]; if (x.d <= floor) break; if (used[x.g.gid] || (cur && x.g.item === cur.item) || !can(w, ix, p, x.g.item)) continue; used[x.g.gid] = 1; ops.push({ kind: 'equip', owner: U.ME, petId: p.id, slot: sl, gid: x.g.gid, block_index: St.tip }); break; } }); });
    return ops; }
  function dressAll() { if (!ready() || blocked()) return; var U = UI(), w = U.world(), ops = allOps(); if (!ops.length) return U.toast('Every pet already wears the best spare gear you own.');
    var gain = 0, pets = {}; ops.forEach(function (o) { var g = w.items[o.gid], cur = (wornBySlot(w, w.byId[o.petId]) || {})[o.slot]; gain += (g ? dmg(g.item) : 0) - (cur ? dmg(cur.item) : 0); pets[o.petId] = 1; });
    var St = U.S(); ops.forEach(function (o) { St.ops.push(o); }); U.save(); IX = null; U.render();
    U.toast('\u26a1 ' + Object.keys(pets).length + ' pets dressed: +' + gain + ' gear power (' + ops.length + ' pieces, free)'); }
  /* ---- gear-fun quick win (Jake Nov 28 2026: "all my pets are covered with gear i didnt put on. I probably just hit put on all gear but it would take
   * ages to get it all off. gear is not fun"). Display + local ops only, no burn, nothing signed.
   *  - "Dress every pet" now asks first and says what it is: browser-only looks (fights count only gear saved on Bitcoin).
   *  - "Undress every pet": one tap removes every browser-only Dress / Take off you made with this wallet on this device (the 'equip' ops),
   *    so each pet shows exactly the gear saved on Bitcoin again. The page reloads to rebuild the pets without them.
   *  - "Gear you see": hide any gear slot (or all gear) from view on this device; V2Render.gearShow keeps the choice. Pieces stay worn. */
  var OPS_KEY = 'xcpets-v2-prod';
  function localOps() { var U = UI(), me = U && U.ME; try { return (U.S().ops || []).filter(function (o) { return o && o.kind === 'equip' && o.owner === me; }); } catch (e) { return []; } }
  function localPets() { var n = {}; localOps().forEach(function (o) { n[o.petId] = 1; }); return Object.keys(n).length; }
  function dressAsk() { if (!ready() || blocked()) return; var ops = allOps(); if (!ops.length) return UI().toast('Every pet already wears the best spare gear you own.');
    var pets = {}; ops.forEach(function (o) { pets[o.petId] = 1; });
    var ok = true; try { ok = window.confirm('Dress ' + Object.keys(pets).length + ' pets in ' + ops.length + ' spare pieces?\n\nThis is looks only, on this device. Fights count only gear saved on Bitcoin (Gear up for real in the Rare Room).\nYou can undo it any time with "Undress every pet".'); } catch (e) { }
    if (ok) dressAll(); }
  function undressAll() { if (!ready() || blocked()) return; var U = UI(), me = U.ME, mine = function (o) { return o && o.kind === 'equip' && o.owner === me; }, n = localOps().length, np = localPets();
    if (!n) return U.toast('Nothing to undress: every piece your pets wear is saved on Bitcoin. Hide it from view with "Gear you see".');
    var ok = true; try { ok = window.confirm('Take off all ' + n.toLocaleString('en-US') + ' browser-only gear changes on ' + np.toLocaleString('en-US') + ' pets?\n\nYour pets go back to the gear saved on Bitcoin. Free, no burn. The page reloads.'); } catch (e) { }
    if (!ok) return; var St = U.S(); St.ops = (St.ops || []).filter(function (o) { return !mine(o); });
    try { var v = JSON.parse(localStorage.getItem(OPS_KEY) || 'null'); if (v && Array.isArray(v.ops)) { v.ops = v.ops.filter(function (o) { return !mine(o); }); localStorage.setItem(OPS_KEY, JSON.stringify(v)); } } catch (e) { }
    U.toast('🧺 ' + np.toLocaleString('en-US') + ' pets undressed. Reloading…'); setTimeout(function () { try { location.reload(); } catch (e) { } }, 700); }
  function GS() { return window.V2Render && V2Render.gearShow; }
  function showRow() { var G = GS(), V = RL(); if (!G || !V) return ''; var all = G.hidden('all');
    return '<span class="dz-gsl">👁 Gear you see:</span>' + V.V2_SLOTS.map(function (sl) { var on = !all && !G.hidden(sl); return '<button type="button" class="q dz-gs' + (on ? ' on' : '') + '" data-gs="' + sl + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(slotName(sl)) + '</button>'; }).join('') +
      '<button type="button" class="q dz-gs' + (all ? ' on' : '') + '" data-gs="all" aria-pressed="' + all + '">' + (all ? '✓ ' : '') + 'Hide all gear</button>' +
      '<small class="dz-gsn">Looks only, this device. Hidden pieces still count in fights and other players still see them.</small>'; }
  function gsClick(e) { var b = e.target.closest('[data-gs]'), G = GS(); if (!b || !G) return; var sl = b.dataset.gs;
    if (sl === 'all') G.set('all', !G.hidden('all')); else { if (G.hidden('all')) { G.set('all', false); RL().V2_SLOTS.forEach(function (s2) { G.set(s2, s2 !== sl); }); } G.set(sl, !G.hidden(sl)); }
    paintGear(); try { UI().render(); } catch (e2) { } }
  function paintGear() { var r = $('dzGsRow'); if (r) r.innerHTML = showRow(); paintUndress(); }
  var cleanAt = 0, cleanV = null;
  function cleanAsk() { var U = UI(); if (!U || !U.confirmPlans || !U.world) return; var v = V2GearCrate.cleanGo(U.world(), U.ME, U.confirmPlans, function () { cleanAt = 0; cleanV = null; paintClean(); });
    if (!v || !v.ok) { var why = v ? v.why : 'The Gear Forge is not open yet'; if (U.toast) U.toast(why); else { var c = $('dzClean'); if (c) c.title = why; } } }
  function paintClean() { var c = $('dzClean'), U = UI(); if (!c || !window.V2GearCrate || !U || !U.world) return; if (Date.now() - cleanAt > 30000) { cleanAt = Date.now(); try { cleanV = V2GearCrate.cleanView(U.world(), U.ME); } catch (e) { cleanV = null; } }
    c.hidden = !cleanV; if (!cleanV) return; c.disabled = !cleanV.ok; var t = cleanV.ok ? V2GearCrate.cleanText(cleanV) : '🔨 Clean up my gear: no spare copies'; if (c.textContent !== t) c.textContent = t;
    c.title = cleanV.ok ? 'One tiny burn (1 dander + the Bitcoin fee): smashes every spare copy up to Rare into Gear Dust. Keeps one of every piece and every Legendary.' + (cleanV.nNew ? ' Includes ' + cleanV.nNew + ' new pieces.' : '') : ''; }
  function paintUndress() { paintClean(); var u = $('dzUndress'); if (u) { var n = localPets(); var t = '🧺 Undress every pet' + (n ? ' (' + n.toLocaleString('en-US') + ')' : ''); if (u.textContent !== t) u.textContent = t; u.title = n ? 'Take off every browser-only Dress / Take off on ' + n + ' pets: they go back to the gear saved on Bitcoin. Free.' : 'No browser-only gear changes on this device'; } }
  function hookMore() { var more = $('mpcMore'), care = $('mpcCare'); if ((!more && !care) || $('dzAllBtn') || !ready() || viewOnly()) return;
    var box = d.createElement('div'); box.id = 'dzGearSec'; box.innerHTML = '<h4>GEAR</h4><div class="mpc-sec"></div><div class="mpc-sec dz-gsrow" id="dzGsRow"></div>'; var sec = box.querySelector('.mpc-sec');
    var b = d.createElement('button'); b.type = 'button'; b.className = 'q'; b.id = 'dzAllBtn'; b.textContent = '👕 Dress every pet in its best gear'; b.title = 'Looks only, on this device: puts the strongest spare piece you own into every open slot it beats, on all your pets. Free, no burn. Fights count only gear saved on Bitcoin.';
    b.onclick = dressAsk; sec.appendChild(b);
    var u = d.createElement('button'); u.type = 'button'; u.className = 'q'; u.id = 'dzUndress'; u.onclick = undressAll; sec.appendChild(u);
    /* gear-crate cleanup (Jake Nov 28 2026): one burn smashes every spare copy up to Rare into Gear Dust (js/v2-gear-crate.js cleanGo; confirm sheet checks it again) */
    if (window.V2GearCrate && V2GearCrate.cleanGo) { var cl = d.createElement('button'); cl.type = 'button'; cl.className = 'q'; cl.id = 'dzClean'; cl.onclick = cleanAsk; sec.appendChild(cl); }
    if (more) more.appendChild(box); else { care.insertBefore(b, care.firstChild); care.insertBefore(u, b.nextSibling); care.appendChild(box.querySelector('#dzGsRow')); }
    var gs = $('dzGsRow'); if (gs) gs.addEventListener('click', gsClick); paintGear(); }

  var CSS = '#pcDress{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:2px 8px;width:100%;margin:10px 0 4px;min-height:48px;font-family:"Press Start 2P",monospace;font-size:11px}#pcDress b{color:inherit}#pcDress small{font-family:"Comic Neue",sans-serif;font-size:12px;font-weight:700;opacity:.85}#pcDress.up{background:#ffd166;color:#2a1530;border-color:#000;box-shadow:3px 3px 0 #000}#pcDress[hidden]{display:none}' +
    '.dz-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483001;max-width:90vw;background:#160c28;color:#f3eaff;border:2px solid #3ddc84;border-radius:8px;padding:8px 14px;font:700 14px "Comic Neue",sans-serif;box-shadow:3px 3px 0 #000}.dz-toast[hidden]{display:none}' +
    'html.dz-open .dz-toast{bottom:auto;top:calc(12px + env(safe-area-inset-top))}html.viewonly #pcDress,html.viewonly #dzAllBtn,html.viewonly #dzUndress,html.viewonly #dzClean{display:none!important}.dz-gsrow{align-items:center}.dz-gsl{font-family:"Press Start 2P",monospace;font-size:8px;color:#ffd166}.dz-gs{min-height:36px}.dz-gs.on{border-color:#3ddc84}.dz-gsn{flex-basis:100%;font-size:12px;opacity:.8}' +
    '.dz-modal{position:fixed;inset:0;z-index:2147483000;background:rgba(8,4,16,.66);display:flex;align-items:flex-end;justify-content:center}html.dz-open{overflow:hidden}' +
    '.dz-box{width:100%;max-width:560px;max-height:92vh;display:flex;flex-direction:column;background:#221238;color:#f3eaff;border:3px solid #ffd166;border-bottom:0;border-radius:16px 16px 0 0;box-shadow:0 -6px 0 #000;font-family:"Comic Neue",sans-serif}' +
    '@media (min-width:700px){.dz-modal{align-items:center}.dz-box{border-bottom:3px solid #ffd166;border-radius:14px;max-height:88vh}}' +
    '.dz-grab{width:48px;height:5px;border-radius:3px;background:#6b5590;margin:8px auto 0}.dz-head{display:flex;align-items:center;gap:8px;padding:6px 14px 4px}.dz-head h3{flex:1;margin:0;font-family:Bangers,cursive;font-size:24px;letter-spacing:1px;color:#ffd166;font-weight:400}.dz-x{min-width:44px;min-height:44px}' +
    '.dz-body{overflow-y:auto;padding:4px 14px 10px;-webkit-overflow-scrolling:touch}.dz-mirror{display:flex;gap:12px;align-items:center;background:#160c28;border:2px solid #3a2560;border-radius:8px;padding:10px;margin-bottom:8px}' +
    '.dz-glass{flex:0 0 auto;width:104px;height:104px;border:4px solid #c08a2a;border-radius:50px 50px 6px 6px;background:radial-gradient(#bfeaff,#2c5f86 72%);display:flex;align-items:center;justify-content:center}.dz-glass canvas{width:88px;height:88px;image-rendering:pixelated}' +
    '.dz-pow{display:flex;flex-direction:column;gap:4px}.dz-cap{font-family:"Press Start 2P",monospace;font-size:8px;color:#c3b4e0}.dz-num{font-family:Bangers,cursive;font-size:28px;letter-spacing:1px}.dz-num small{font-family:"Comic Neue",sans-serif;font-size:13px;color:#c3b4e0;letter-spacing:0}.dz-pow .small{color:#c3b4e0}' +
    '.pos{color:#3ddc84}.neg{color:#ff8a8a}.dz-rows{display:flex;flex-direction:column;gap:6px}' +
    '.dz-row{display:flex;align-items:center;gap:8px;min-height:52px;padding:6px 8px;background:#2a1748;border:2px solid #3a2560;border-radius:6px}.dz-row.up{border-color:#ffd166}.dz-row.lock{opacity:.6}' +
    '.dz-sl{flex:0 0 66px;font-family:"Press Start 2P",monospace;font-size:7px;color:#ffd166;text-transform:uppercase;line-height:1.4}.dz-ic{flex:0 0 auto;image-rendering:pixelated;background:#140a22;border-radius:4px}.dz-ic0{width:28px;height:28px;display:inline-block}' +
    '.dz-txt{flex:1;min-width:0;display:flex;flex-direction:column}.dz-txt b{font-size:14px;overflow:hidden;text-overflow:ellipsis}.dz-txt b i{font-style:normal;color:#ffd166;font-size:11px}.dz-txt small{font-size:12px;color:#c3b4e0}' +
    '.dz-btns{display:flex;gap:6px;flex:0 0 auto}.dz-b{min-height:40px;padding:6px 10px;font-size:13px;white-space:nowrap}.dz-swap.up{border-color:#ffd166;color:#ffd166}.dz-offb{color:#ffb0b0}.dz-row.chg{border-color:#7fd8ff}.dz-pc.top{border-color:#ffd166}.dz-pc.top span::before{content:"\\2B50  "}.dz-alloff{background:#3a2560;color:#f3eaff}.dz-all .cost{font-size:11px;opacity:.85}' +
    '@media (max-width:480px){.dz-row{flex-wrap:wrap}.dz-btns{flex:1 1 100%;justify-content:flex-end}.dz-sl{flex-basis:58px}.dz-all{flex:1 1 140px;min-height:44px;font-size:14px}.dz-foot{gap:6px;padding-top:8px}.dz-ex .dz-foot>.q,.dz-ex .dz-foot>a,.dz-ex .dz-foot>.dz-alloff{display:none}}' +
    '.dz-gain{font-family:Bangers,cursive;font-size:20px;color:#3ddc84}.dz-wear{min-height:38px;padding:6px 10px!important;font-size:12px!important}.dz-off,.dz-more{min-height:38px}' +
    '.dz-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;padding:4px 2px 2px 14px}.dz-pc{display:flex;align-items:center;gap:6px;min-height:44px;padding:4px 6px;background:#160c28;color:#f3eaff;border:2px solid #3a2560;border-radius:6px;cursor:pointer;text-align:left;font:inherit;font-size:13px}' +
    '.dz-pc span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.dz-pc em{font-style:normal;font-family:Bangers,cursive;font-size:16px;color:#c3b4e0}.dz-pc.on{border-color:#7fd8ff;box-shadow:0 0 0 2px #7fd8ff inset}.dz-offpc{justify-content:center}' +
    '.dz-tryrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 2px 2px 14px;font-size:13px}' +
    '.dz-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 14px calc(12px + env(safe-area-inset-bottom));border-top:2px solid #3a2560}.dz-all{flex:1 1 200px;min-height:48px}.dz-all:disabled{opacity:.5;filter:grayscale(1)}.dz-why{flex:1 1 100%;color:#c3b4e0}.dz-tryall small{opacity:.75}.dz-cf .lp-cfrow{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}.dz-spin{min-height:44px;display:inline-flex;align-items:center;text-decoration:none}';
  function css() { if ($('dzCss')) return; var s = d.createElement('style'); s.id = 'dzCss'; s.textContent = CSS; (d.head || d.documentElement).appendChild(s); }
  function boot() { css(); hookMore(); petBtn(); }
  /* a fresh world (new block, fast-load page batch) or ops from another tab: rebuild the index, refresh the open drawer and the visible buttons */
  function tick() { try { boot(); paintUndress(); var w = ready() && UI().world(); if (w && (!IX || IX.w !== w || IX.o !== opsN() || IX.mk !== wornMark(w.itemList || []))) { index(w); if (DR.pid != null && $('dzModal')) draw(); soon(); } } catch (e) { } }
  if (typeof window !== 'undefined') { boot(); setInterval(tick, 1500); }
  window.V2Dress = { item: item, open: open, close: close, dressAll: dressAll, ui: function () { return UI(); }, index: function (w) { return index(w); }, ready: ready, label: label, stars: stars, slotName: slotName, slotsOf: slotsOf, dmg: dmg, iconHtml: iconHtml, plan: function (w, p) { return plan(w, p); }, decorate: decorate, _reset: function () { IX = null; } };
})();
