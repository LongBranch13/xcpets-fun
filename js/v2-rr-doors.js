/* XCPETS Rare Room doors (rare-room-rethink part 2, Jake Nov 23 2026: "maybe the rare room needs to change a lot"; picked "Both, one shared drawer").
 * Display only, no rule change, nothing is signed. Under the room picture three doors split the page into one simple screen each:
 *   🎡 SPIN   = the Pepe Wheel (spin, free spins, lucky drops): the existing #pepeWheel / statline, unchanged.
 *   👕 CLOSET = new: the mirror pet + "Best upgrades for you" across all your pets + your gear by slot with counts.
 *              Every Dress / Wear opens the shared drawer (js/v2-dress.js, V2Dress), the same one the My Pets cards use.
 *              The old "gear that fits" grid and the Dress up button are hidden (the drawer replaces them); More gear tools and the stash stay here.
 *   🔨 FORGE  = the Gear Forge on its own screen (Gear audit, Dec 3 2026): smash by a rarity bar, fuse, take off, dust roll with slot chips and the
 *              lucky meters as bars. Gear up for real moved to the top of the Closet as the "Your army" card (the one burn most players want).
 *   🃏 FLEX   = Flex Forge (#lookStation), unchanged.
 * Door from the address: #spin #closet #flex; #rare-room-ID (from a pet page or the drawer's Spin for gear) = Spin with that pet;
 * #dressing-room (the room's mirror and door) = Closet + the drawer; #lookStation = Flex. Last door is remembered (localStorage). */
(function () {
  'use strict';
  var d = document, KEY = 'xcpets-rr-door', DOORS = [['spin', '🎡', 'SPIN'], ['closet', '👕', 'CLOSET'], ['forge', '🔨', 'FORGE'], ['flex', '🃏', 'FLEX']];
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function on() { return d.body && d.body.getAttribute('data-split') === 'rare'; }
  function U() { return window.V2UI; }
  function D() { return window.V2Dress; }
  function ok() { var u = U(), x = D(); return !!(u && x && x.ready && x.ready() && u.world && u.world()); }
  function lsGet() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function lsSet(v) { try { localStorage.setItem(KEY, v); } catch (e) { } }
  var fmt = (function () { var f = null; return function (n) { try { f = f || new Intl.NumberFormat('en-US'); return f.format(n); } catch (e) { return String(n); } }; })();
  var ST = { door: null, pet: null, slot: 'head', find: '', ups: null, upsKey: null, upsBusy: 0, more: false };

  /* ---- doors */
  function fromHash() { var h = (location.hash || '').slice(1); if (h === 'spin' || h === 'closet' || h === 'forge' || h === 'flex') return h; if (/^rare-room-\d+$/.test(h)) return 'spin'; if (h === 'lookStation' || /^flex-\d+$/.test(h)) return 'flex'; if (h === 'dressing-room') return 'closet'; return null; }
  function setDoor(k, push) { if (!k) return; ST.door = k; lsSet(k); var b = d.body; DOORS.forEach(function (x) { b.classList.toggle('rrd-' + x[0], x[0] === k); });
    var nav = $('rrDoors'); if (nav) nav.querySelectorAll('[data-door]').forEach(function (a) { var y = a.getAttribute('data-door') === k; a.classList.toggle('on', y); a.setAttribute('aria-selected', String(y)); });
    if (push) try { history.replaceState(history.state, '', '#' + k); } catch (e) { }
    if (k === 'closet' || k === 'forge') closet(); }
  function counts() { var nav = $('rrDoors'); if (!nav || !ok()) return; var u = U(), w = u.world(), V = window.V2Rules, ME = u.ME, sp = '', cl = '';
    try { var tip = (w.tip || 0) + 1; if (V.spinsLeft) { var n = V2Own.spinsLeft(w, ME, tip, (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []))) || 0; sp = n ? fmt(n) + ' free spin' + (n === 1 ? '' : 's') : 'new gear'; } } catch (e) { sp = 'new gear'; }
    try { var L = (w.itemList || []).filter(function (g) { return g.owner === ME; }), f = L.filter(function (g) { return g.on == null; }).length; cl = L.length ? fmt(f) + ' spare of ' + fmt(L.length) : 'your gear'; } catch (e) { cl = 'your gear'; }
    var fg = 'smash · fuse · roll'; try { if (V.dustOf && forgeLive()) fg = fmt(V.dustOf(w, ME) || 0) + ' Gear Dust'; } catch (e) { }
    var t = { spin: sp || 'new gear', closet: cl, forge: fg, flex: 'card looks' }; Object.keys(t).forEach(function (k) { var s = nav.querySelector('[data-door="' + k + '"] .rrd-sub'); if (s && s.textContent !== t[k]) s.textContent = t[k]; }); }
  function build() { var sc = $('shopScene'); if (!sc || $('rrDoors')) return !!$('rrDoors');
    var nav = d.createElement('nav'); nav.id = 'rrDoors'; nav.className = 'rrd-bar'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'The Rare Room: pick a door');
    nav.innerHTML = DOORS.map(function (x) { return '<a href="#' + x[0] + '" role="tab" class="rrd-door rrd-d-' + x[0] + '" data-door="' + x[0] + '" aria-selected="false"><span class="rrd-ic" aria-hidden="true">' + x[1] + '</span><span class="rrd-lab">' + x[2] + '</span><span class="rrd-sub">…</span></a>'; }).join('');
    sc.parentNode.insertBefore(nav, sc.nextSibling);
    var cl = d.createElement('div'); cl.id = 'rrCloset'; cl.className = 'rrc'; cl.setAttribute('role', 'tabpanel'); cl.setAttribute('aria-label', 'Closet'); nav.parentNode.insertBefore(cl, $('shopCounter') || nav.nextSibling);
    nav.addEventListener('click', function (e) { var a = e.target.closest('[data-door]'); if (!a) return; e.preventDefault(); setDoor(a.getAttribute('data-door'), true); var p = $('rrDoors'); if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView({ block: 'start' }); });
    cl.addEventListener('click', act); cl.addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.fg === 'slot') { try { localStorage.setItem('xcpets-roll-slot', e.target.value); } catch (er) { } } }); cl.addEventListener('input', function (e) { if (e.target.id === 'rrcFind') { ST.find = e.target.value; drawFind(); } });
    d.body.classList.add('rrd-on'); return true; }

  /* ---- closet */
  function mine(w) { return U().mine(w).filter(function (p) { return !p.dead && !p.released; }); }
  function mirrorPet(w) { var id = ST.pet; if (id == null) { try { var s = window.V2Shop && V2Shop._state && V2Shop._state(); id = s && (s.pet != null ? s.pet : s.rollPet); } catch (e) { } }
    var p = id != null && w.byId[id]; if (p && !p.dead && p.owner === U().ME) return p; if (ST.ups && ST.ups.length) return ST.ups[0].p; var L = mine(w); L.sort(function (a, b) { return (b.stage || 0) - (a.stage || 0) || (b.tier || 0) - (a.tier || 0) || a.id - b.id; }); return L[0] || null; }
  /* best upgrades across all your pets: V2Dress.plan per pet, worked out 400 pets per slice so a 9k-pet wallet never freezes the page */
  function ups(w, then) { var ix = D().index(w), pn = w.pets.length; if (ST.upsKey === ix && ST.upsN === pn && ST.ups) return then(ST.ups); if (ST.upsBusy) return; var L = mine(w), out = [], i = 0, tok = ST.upsBusy = (ST.upsBusy || 0) + 1;
    (function step() { if (ST.upsBusy !== tok) return; var end = Math.min(L.length, i + 400); for (; i < end; i++) { var pl = D().plan(w, L[i]); if (pl.gain > 0) out.push({ p: L[i], gain: pl.gain, n: pl.n, now: pl.now, by: pl.by }); }
      if (i < L.length) return setTimeout(step, 0); out.sort(function (a, b) { return b.gain - a.gain || (b.p.stage || 0) - (a.p.stage || 0) || a.p.id - b.p.id; }); ST.ups = out; ST.upsKey = ix; ST.upsN = pn; ST.upsBusy = 0; then(out); })(); }
  function sprite(cv, p, w) { try { var R = window.V2Render; R.lazy(cv, function () { return R.petFrames(p, w); }); } catch (e) { } }
  function closet() { var el = $('rrCloset'); if (!el || !on() || (ST.door !== 'closet' && ST.door !== 'forge')) return; if (!ok()) { el.innerHTML = '<p class="small muted">Reading your gear from the chain…</p>'; return; }
    var u = U(), w = u.world(); if (U().viewOnly && U().viewOnly()) { el.innerHTML = '<p class="small muted">View only: connect the wallet that owns these pets to dress them. Your gear is listed below.</p>' + gearHtml(w, null); bindSprites(el, w); return; }
    ups(w, function () { draw(w); }); if (!ST.ups || ST.upsKey !== D().index(w) || ST.upsN !== w.pets.length) draw(w); }
  /* YOUR ARMY (Gear audit, Dec 3 2026): the first thing in the Closet is the one burn most players want, Gear up for real (the gearup burn: every pet
   * in the best spare gear you own, saved on Bitcoin so fights count it). Same plan as before (V2Rules.forgePreview / forgePlan). */
  function armyHtml(w) { if (!window.V2Rules || !V2Rules.forgePreview || !forgeLive()) return ''; var f = forgeView(w), u = f.up, n = mine(w).length;
    return '<section class="rrc-army" aria-label="Your army"><div class="rrc-ah"><span class="rrc-acap">⚔ YOUR ARMY</span><span class="small">' + fmt(n) + ' living pet' + (n === 1 ? '' : 's') + '</span></div>' +
      (u.ok ? '<div class="rrc-abig"><b>' + fmt(u.pets) + '</b> pet' + (u.pets === 1 ? '' : 's') + ' can hit harder <span class="pos">+' + fmt(u.gain) + '</span> <small>with spare gear you already own</small></div>' : '<div class="rrc-abig">✓ <small>Every pet wears the best spare gear you own</small></div>') +
      '<button type="button" class="btn ico-flame rrc-fg-up" data-fg="up"' + (u.ok ? '' : ' disabled') + '>' + (u.ok ? 'Gear up for real: ' + fmt(u.n) + ' piece' + (u.n === 1 ? '' : 's') : 'Nothing to gear up') + ' <span class="cost">1 burn</span></button>' +
      '<p class="small">Saved on Bitcoin: battles count it and every phone shows it. Want to pick pieces yourself? Tap Dress on a pet below.</p></section>'; }
  function draw(w) { var el = $('rrCloset'); if (!el) return; var P = mirrorPet(w), X = D(), h = '';
    if (ST.door === 'forge') { el.innerHTML = (P ? '<div class="rrc-fpet"><canvas width="32" height="32" data-pid="' + P.id + '" aria-hidden="true"></canvas><span>Rolls and Take off are for <b>#' + P.id + ' ' + esc(P.name || '') + '</b></span><button type="button" class="q rrc-pet" data-rc="pick" aria-expanded="' + !!ST.picking + '">change pet ▾</button></div>' +
        '<div class="rrc-find"' + (ST.picking ? '' : ' hidden') + '><label class="small">Find a pet <input type="search" id="rrcFind" placeholder="#12 or a name" value="' + esc(ST.find) + '" autocomplete="off"></label><div class="rrc-chips" id="rrcChips"></div></div>' : '') +
        (forgeLive() ? forgeHtml(w, P) : '<p class="small">The Gear Forge is not open yet.</p>'); bindSprites(el, w); if (ST.picking) drawFind(); return; }
    if (!P) { el.innerHTML = '<p class="small">Hatch a pet first, then come back to dress it.</p>' + gearHtml(w, null); return; }
    h += armyHtml(w);
    var pl = X.plan(w, P), total = (ST.ups || []).reduce(function (s, x) { return s + x.gain; }, 0), nUp = (ST.ups || []).length;
    h += '<div class="rrc-mirror"><div class="rrc-glass"><canvas width="32" height="32" data-pid="' + P.id + '" role="img" aria-label="#' + P.id + ' in the mirror"></canvas></div><div class="rrc-mi">' +
      '<button type="button" class="q rrc-pet" data-rc="pick" aria-expanded="' + !!ST.picking + '">#' + P.id + ' ' + esc(P.name || '') + ' · change pet ▾</button>' +
      '<div class="rrc-pow">⚔ ' + pl.now + (pl.gain ? ' → <b class="pos">' + (pl.now + pl.gain) + '</b> <small>in its best gear</small>' : ' <small>wearing the best you own</small>') + '</div>' +
      '<button type="button" class="btn rrc-dress" data-dress="' + P.id + '">👕 Dress #' + P.id + (pl.gain ? ' · +' + pl.gain : '') + '</button></div></div>';
    h += '<div class="rrc-find"' + (ST.picking ? '' : ' hidden') + '><label class="small">Find a pet <input type="search" id="rrcFind" placeholder="#12 or a name" value="' + esc(ST.find) + '" autocomplete="off"></label><div class="rrc-chips" id="rrcChips"></div></div>';
    h += '<section class="rrc-ups" aria-label="Best upgrades for you"><div class="rrc-uh"><h3>Best upgrades for you</h3><span class="small">' + (ST.ups ? nUp ? 'Dress one pet and pick its pieces yourself' + (forgeLive() ? ' (each spare piece fits one pet; Gear up above shares them out)' : '') : 'every pet wears the best spare gear you own' : 'checking your pets…') + '</span></div>' +
      (ST.ups || []).slice(0, ST.more ? 30 : 5).map(function (x) { var sl = Object.keys(x.by), first = sl[0] && x.by[sl[0]];
        return '<div class="rrc-up"><canvas width="32" height="32" data-pid="' + x.p.id + '" aria-hidden="true"></canvas><div class="rrc-ut"><b>#' + x.p.id + ' ' + esc(x.p.name || '') + '</b><small>' + (first ? esc(X.label(first.g.item)) + ' in ' + esc(X.slotName(sl[0])) + (sl.length > 1 ? ' + ' + (sl.length - 1) + ' more' : '') : '') + '</small></div><span class="rrc-g">+' + x.gain + '</span><button type="button" class="btn rrc-go" data-dress="' + x.p.id + '">Dress</button></div>'; }).join('') +
      (nUp > 5 ? '<button type="button" class="q rrc-more" data-rc="more">' + (ST.more ? 'Show fewer' : 'Show ' + Math.min(25, nUp - 5) + ' more') + '</button>' : '') +
      (nUp && !forgeLive() ? '<button type="button" class="btn ico-flame rrc-all" data-rc="all">⚡ Dress all ' + fmt(nUp) + ' · +' + fmt(total) + ' gear power <span class="cost">free</span></button>' : '') + '</section>';
    h += gearHtml(w, P);
    el.innerHTML = h; bindSprites(el, w); if (ST.picking) drawFind(); }
  /* ---- GEAR FORGE (Jake Nov 26 2026, rules: V2Rules.forge*, from ACTIVATE_GEAR_FORGE_BLOCK). Every button builds the burn with V2Rules.forgePlan and
   * hands it to the normal confirm sheet (pre-sign checks, wallet approval). Nothing here signs. Before the gate the box is hidden. */
  function forgeLive() { var V = window.V2Rules, u = U(); return !!(V && V.forgeOn && u && u.world && V.forgeOn(((u.world() || {}).tip || 0) + 1)); }
  var FG = { key: null, v: null };
  function forgeView(w) { var V = window.V2Rules, ME = U().ME, b = (w.tip || 0) + 1, k = D().index(w) + '|' + b + '|' + w.pets.length; if (FG.key === k) return FG.v; /* pets count: a big wallet's pets arrive after the first draw (Evan: 95 pieces shown, 2,155 real) */
    var v = { up: V.forgePreview(w, ME, 'gearup', [], b), sm: [0, 1, 2, 3].map(function (t) { return V.forgePreview(w, ME, 'smash', t, b); }), fu: V.forgePreview(w, ME, 'fuse', null, b), dust: V.dustOf(w, ME) };
    if (V.stashOn && V.stashOn(b)) { v.off = V.stashPreview(w, ME, 'gearoff', null, b); var mp = mirrorPet(w); if (mp) v.offP = V.stashPreview(w, ME, 'gearoff', [mp.id], b); } /* GEAR STASH (from ACTIVATE_GEAR_STASH_BLOCK) */
    FG.key = k; FG.v = v; return v; }
  function forgeHtml(w, P) { var V = window.V2Rules; if (!V || !V.forgePreview || !forgeLive()) return ''; var f = forgeView(w), RAR = ['Commons', 'Uncommons', 'Rares', 'Legendaries'];
    return '<section class="rrc-forge" aria-label="Gear Forge"><div class="rrc-uh"><h3>🔨 Gear Forge</h3><span class="small">🪙 ' + fmt(f.dust) + ' Gear Dust</span></div>' +
      '<div class="rrc-fg-row rrc-smash"><b>💥 Smash spares into Dust</b> <span class="small">one copy of every piece is always kept</span>' + smashBar(f, RAR) + '</div>' +
      '<div class="rrc-fg-row"><b>Fuse</b> <span class="small">3 spare copies → 1 piece one rarity higher</span> <button type="button" class="q" data-fg="fu"' + (f.fu.ok ? '' : ' disabled') + '>' + (f.fu.ok ? '✨ Fuse ' + fmt(f.fu.used) + ' into ' + fmt(f.fu.n) : 'Nothing to fuse yet') + '</button></div>' +
      (f.off ? '<div class="rrc-fg-row"><b>Take gear off</b> <span class="small">pieces go back to your stash, nothing is lost</span> <button type="button" class="q" data-fg="off"' + (f.off.ok ? '' : ' disabled') + '>' + (f.off.ok ? '🧺 All pets: ' + fmt(f.off.n) + ' piece' + (f.off.n === 1 ? '' : 's') : 'Nothing worn') + '</button>' +
        (P && f.offP ? ' <button type="button" class="q" data-fg="offp" data-pid="' + P.id + '"' + (f.offP.ok ? '' : ' disabled') + '>' + (f.offP.ok ? '🧺 Only #' + P.id + ': ' + fmt(f.offP.n) : '#' + P.id + ' wears nothing') + '</button>' : '') + '</div>' : '') +
      (P ? '<div class="rrc-fg-row"><b>Dust roll</b> <span class="small">' + V.DUST_ROLL + ' Gear Dust = one gear roll for #' + P.id + '</span> <button type="button" class="q" data-fg="dr" data-pid="' + P.id + '"' + (f.dust >= V.DUST_ROLL ? '' : ' disabled') + '>🎲 Roll for #' + P.id + '</button>' + dropPick(w, P) + '</div>' : '') + '</section>'; }
  /* smash by a rarity bar: tap how far up to smash (Commons ... Legendaries), one button says what goes and the dust it makes */
  function smashBar(f, RAR) { var t = ST.smT == null ? 0 : ST.smT, x = f.sm[t] || {}, COL = ['#9aa3b5', '#3ddc84', '#7fd8ff', '#ffb35c'];
    return '<div class="rrc-sbar" role="radiogroup" aria-label="Smash up to which rarity">' + RAR.map(function (r, i) { var y = f.sm[i] || {}; return '<button type="button" role="radio" aria-checked="' + (i === t) + '" class="rrc-seg' + (i <= t ? ' on' : '') + '" data-smt="' + i + '" style="--c:' + COL[i] + '">' + r + '<small>' + fmt(y.n || 0) + '</small></button>'; }).join('') + '</div>' +
      '<button type="button" class="btn rrc-fg-smgo" data-fg="sm" data-t="' + t + '"' + (x.ok ? '' : ' disabled') + '>' + (x.ok ? 'Smash ' + fmt(x.n) + (t ? ' spare' + (x.n === 1 ? '' : 's') + ' up to ' + RAR[t] : ' spare Common' + (x.n === 1 ? '' : 's')) + ' → +' + fmt(x.dust) + ' Gear Dust' : 'No spare copies at that rarity') + ' <span class="cost">1 burn</span></button>'; }
  /* GEAR DROPS (from V2Rules.ACTIVATE_GEAR_DROPS_BLOCK): the dust roll can pick its slot (same choice as the Pepe Wheel, kept in xcpets-roll-slot),
   * and the lucky meters show here too. Lucky drops from meals and stage-ups now land as Gear Dust. */
  var DSLOT = [['', 'Any slot'], ['head', 'Headwear'], ['hand', 'Grip'], ['body', 'Armor'], ['back', 'Drip'], ['face', 'Guise'], ['feet', 'Ride']];
  function dropsLive(w) { var V = window.V2Rules; return !!(V && V.dropsOn && V.dropsOn(((w && w.tip) || 0) + 1)); }
  function rollSlot() { try { var v = localStorage.getItem('xcpets-roll-slot') || ''; return DSLOT.some(function (x) { return x[0] === v; }) ? v : ''; } catch (e) { return ''; } }
  /* place audit 6: a slot the pet can't roll in (e.g. no Ride fits its species) is greyed out; the rules would roll another slot (sendBlock refuses it too) */
  function slotNo(w, P, s) { var V = window.V2Rules; return !!(s && P && V.slotRollable && !V.slotRollable(P, s, ((w && w.tip) || 0) + 1)); }
  function dropPick(w, P) { var V = window.V2Rules; if (!dropsLive(w)) return ''; var cur = rollSlot(), L = V.luckInfo(w, U().ME); if (slotNo(w, P, cur)) cur = '';
    var bar = function (lab, n, at, done) { var pc = Math.max(0, Math.min(100, Math.round(100 * n / Math.max(1, at)))); return '<div class="rrc-luck"><span>' + lab + '</span><span class="rrc-lbar" role="progressbar" aria-valuemin="0" aria-valuemax="' + at + '" aria-valuenow="' + Math.min(n, at) + '"><i style="width:' + pc + '%"></i></span><b>' + (done ? 'next roll!' : 'in ' + fmt(at - n)) + '</b></div>'; };
    return '<div class="rrc-slots" role="radiogroup" aria-label="Roll in which slot">' + DSLOT.map(function (x) { var no = slotNo(w, P, x[0]); return '<button type="button" role="radio" class="q rrc-sc' + (x[0] === cur ? ' on' : '') + '" aria-checked="' + (x[0] === cur) + '" data-rs="' + x[0] + '"' + (no ? ' disabled title="No ' + esc(x[1]) + ' piece fits #' + P.id + '"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="rrc-lucks"><b class="small">🍀 Lucky meter</b>' + bar('Rare+', L.r, L.rareAt, L.nextRare) + bar('Legendary', L.l, L.legAt, L.nextLeg) + '<span class="small">Lucky drops from meals now give ' + V.LUCKY_DUST + ' Gear Dust</span></div>'; }
  function forgeGo(kind, arg) { var V = window.V2Rules, u = U(), w = u.world(), pl = kind === 'gearoff' ? V.stashPlan(w, u.ME, kind, arg, (w.tip || 0) + 1) : V.forgePlan(w, u.ME, kind, arg, (w.tip || 0) + 1);
    if (!pl.ok) return u.toast ? u.toast(pl.why) : null; FG.key = null;
    u.confirmPlans(pl.label, [{ tag: pl.tag, amount: pl.amount, label: pl.label }], function () { FG.key = null; ST.ups = null; setTimeout(closet, 800); }); }
  function bindSprites(el, w) { el.querySelectorAll('canvas[data-pid]').forEach(function (c) { var p = w.byId[+c.getAttribute('data-pid')]; if (p) sprite(c, p, w); }); }
  /* your gear by slot: a tab per slot with counts, then one tile per piece kind (copies, spare, who wears it, what it adds on the mirror pet) */
  function gearHtml(w, P) { var u = U(), X = D(), V = window.V2Rules, ME = u.ME, SL = (V.V2_SLOTS || ['head', 'hand', 'body', 'back', 'face', 'feet']).slice(), by = {}, tot = 0, spare = 0;
    (w.itemList || []).forEach(function (g) { if (g.owner !== ME) return; var it = (V.GEAR_BY_ID || {})[g.item]; if (!it) return; var s = it.slot; if (SL.indexOf(s) < 0) SL.push(s); var o = (by[s] = by[s] || {}), k = o[g.item] = o[g.item] || { id: g.item, n: 0, spare: 0, on: [], tier: it.tier || 0 }; k.n++; tot++; if (g.on == null) { k.spare++; spare++; } else k.on.push(g.on); });
    if (!tot) return '<section class="rrc-gear"><h3>Your gear</h3><p class="small">No gear yet. Open the 🎡 Spin door and spin the Pepe Wheel.</p></section>';
    if (!by[ST.slot]) ST.slot = SL.filter(function (s) { return by[s]; })[0];
    var cur = P ? (V.wornOf(w, P.id) || []).filter(function (g) { return (g.slot || ((V.GEAR_BY_ID || {})[g.item] || {}).slot) === ST.slot; })[0] : null, floor = cur ? X.dmg(cur.item) : 0, slotOpen = P ? X.slotsOf(P).indexOf(ST.slot) >= 0 : false;
    var h = '<section class="rrc-gear" aria-label="Your gear by slot"><div class="rrc-uh"><h3>Your gear</h3><span class="small">' + fmt(tot) + ' pieces · ' + fmt(spare) + ' spare</span></div><div class="rrc-tabs" role="tablist">' +
      SL.filter(function (s) { return by[s]; }).map(function (s) { var n = Object.keys(by[s]).reduce(function (a, k) { return a + by[s][k].n; }, 0); return '<button type="button" role="tab" class="rrc-tab' + (s === ST.slot ? ' on' : '') + '" aria-selected="' + (s === ST.slot) + '" data-slot="' + s + '">' + esc(X.slotName(s)) + ' <b>' + fmt(n) + '</b></button>'; }).join('') + '</div>';
    var L = Object.keys(by[ST.slot] || {}).map(function (k) { return by[ST.slot][k]; }).sort(function (a, b) { return b.tier - a.tier || b.spare - a.spare || (a.id < b.id ? -1 : 1); }), shown = L.slice(0, ST.allGear ? 400 : 48);
    h += (P ? '<p class="small rrc-hint">' + (slotOpen ? 'Green = makes #' + P.id + ' stronger. Tap a piece to try it on #' + P.id + '.' : esc(X.slotName(ST.slot)) + ' is still locked on #' + P.id + ': it opens as the pet grows.') + '</p>' : '') + '<div class="rrc-grid">' + shown.map(function (k) {
      var fit = P && slotOpen && k.spare && k.id !== (cur && cur.item) ? V.equipCheck(w, ME, P.id, k.id) : null, df = fit && fit.ok ? X.dmg(k.id) - floor : null, wearing = cur && cur.item === k.id;
      var where = wearing ? 'on #' + P.id : k.spare ? fmt(k.spare) + ' spare' + (k.on.length ? ' · ' + fmt(k.on.length) + ' worn' : '') : 'on ' + k.on.slice(0, 2).map(function (x) { return '#' + x; }).join(', ') + (k.on.length > 2 ? ' +' + (k.on.length - 2) : '');
      return '<button type="button" class="rrc-pc' + (df > 0 ? ' up' : '') + (wearing ? ' worn' : '') + '" data-pc="' + esc(k.id) + '"' + (P ? '' : ' disabled') + '>' + X.iconHtml(k.id, 28) + '<span class="rrc-pn">' + esc(X.label(k.id)) + (k.n > 1 ? ' ×' + k.n : '') + '</span><span class="rrc-ps">' + X.stars(k.id) + '</span>' +
        (df != null ? '<em class="' + (df > 0 ? 'pos' : df < 0 ? 'neg' : '') + '">' + (df > 0 ? '+' : '') + df + '</em>' : '') + '<small>' + esc(where) + '</small></button>'; }).join('') + '</div>' +
      (L.length > shown.length ? '<button type="button" class="q rrc-more" data-rc="allgear">Show all ' + fmt(L.length) + '</button>' : '') + '</section>';
    return h; }
  function drawFind() { var box = $('rrcChips'); if (!box || !ok()) return; var w = U().world(), q = ST.find.trim().toLowerCase().replace(/^#/, ''), L;
    if (!q) L = (ST.ups || []).slice(0, 8).map(function (x) { return x.p; }); else L = mine(w).filter(function (p) { return String(p.id).indexOf(q) === 0 || String(p.name || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 12);
    if (!L.length && !q) L = mine(w).sort(function (a, b) { return (b.stage || 0) - (a.stage || 0) || (b.tier || 0) - (a.tier || 0); }).slice(0, 8);
    box.innerHTML = L.length ? L.map(function (p) { return '<button type="button" class="q rrc-chip" data-pick="' + p.id + '"><canvas width="32" height="32" data-pid="' + p.id + '" aria-hidden="true"></canvas>#' + p.id + ' ' + esc(String(p.name || '').slice(0, 14)) + '</button>'; }).join('') : '<span class="small">No pet matches.</span>'; bindSprites(box, w); }
  function act(e) { var b = e.target.closest('button'); if (!b || !$('rrCloset').contains(b)) return; var w = U().world(), X = D(), ds = b.dataset;
    if (ds.dress) return X.open(+ds.dress);
    if (ds.pick) { ST.pet = +ds.pick; ST.picking = false; ST.find = ''; try { var s = V2Shop._state(); s.pet = ST.pet; } catch (er) { } return draw(w); }
    if (ds.slot) { ST.slot = ds.slot; ST.allGear = false; return draw(w); }
    if (ds.pc) { var P = mirrorPet(w); if (P) X.open(P.id, { slot: (window.V2Rules.GEAR_BY_ID[ds.pc] || {}).slot || ST.slot }); return; }
    if (ds.smt != null) { ST.smT = +ds.smt; return draw(w); }
    if (ds.rs != null) { try { localStorage.setItem('xcpets-roll-slot', ds.rs); } catch (er) { } return draw(w); }
    if (ds.rc === 'pick') { ST.picking = !ST.picking; draw(w); var f = $('rrcFind'); if (f && ST.picking) try { f.focus({ preventScroll: true }); } catch (er) { } return; }
    if (ds.rc === 'more') { ST.more = !ST.more; return draw(w); }
    if (ds.rc === 'allgear') { ST.allGear = true; return draw(w); }
    if (ds.rc === 'all') { X.dressAll(); ST.ups = null; setTimeout(closet, 600); }
    if (ds.fg === 'up') return forgeGo('gearup', []); if (ds.fg === 'sm') return forgeGo('smash', +ds.t); if (ds.fg === 'fu') return forgeGo('fuse', null); if (ds.fg === 'dr') { var dsl = dropsLive(U().world()) ? rollSlot() : ''; if (slotNo(U().world(), U().world().byId[+ds.pid], dsl)) dsl = ''; return forgeGo('dustroll', dsl ? { petId: +ds.pid, slot: dsl } : +ds.pid); } if (ds.fg === 'off') return forgeGo('gearoff', null); if (ds.fg === 'offp') return forgeGo('gearoff', [+ds.pid]); }

  /* ---- the room's mirror and door open the drawer here (they used to switch the page into #dressing-room) */
  function onHash() { var h = location.hash; if (h === '#dressing-room') { var pid = null; try { var s = V2Shop._state(); pid = s.pet != null ? s.pet : s.mpId; } catch (e) { }
      setDoor('closet', false); try { history.replaceState(null, '', '#closet'); window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) { }
      if (pid != null && D()) { ST.pet = +pid; try { V2Shop._state().pet = +pid; } catch (e) { } D().open(+pid); } return; }
    var k = fromHash(); if (k && k !== ST.door) setDoor(k, false); }
  var CSS = 'body.rrd-on #rrFits,body.rrd-on #drEnter{display:none!important}' +
    'body.rrd-on:not(.rrd-spin) #shopCounter,body.rrd-on:not(.rrd-spin) #pepeWheel,body.rrd-on:not(.rrd-spin) #invPanel .statline,body.rrd-on:not(.rrd-spin) #tokList,body.rrd-on:not(.rrd-spin) #crates,body.rrd-on:not(.rrd-spin) #shopClearance{display:none!important}' +
    'body.rrd-on:not(.rrd-closet):not(.rrd-forge) #rrCloset,body.rrd-on:not(.rrd-closet) #lairMore,body.rrd-on:not(.rrd-closet) #invPanel details.shop-fold{display:none!important}' +
    'body.rrd-on:not(.rrd-flex) #lookStation{display:none!important}body.rrd-on.rrd-flex #invPanel>*:not(h2):not(#shopScene):not(#rrDoors):not(.scene-anchor){display:none!important}' +
    '.rrd-bar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding:12px 12px 0;margin:8px 0 12px;background:repeating-linear-gradient(90deg,#3a1f66 0 22px,#331a5c 22px 44px);border-bottom:6px solid #ffd166;border-radius:8px 8px 0 0}' +
    '.rrd-door{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px 8px;min-height:64px;border:3px solid #000;border-bottom:0;border-radius:30px 30px 0 0;text-decoration:none;box-shadow:inset 0 0 0 2px rgba(255,255,255,.15)}' +
    '.rrd-d-spin{background:#1f3f5a;color:#bfeaff}.rrd-d-closet{background:#4a3a1a;color:#ffe28a}.rrd-d-flex{background:#4a1f4f;color:#ffc2f0}.rrd-door.on.rrd-d-spin{background:#7fd8ff;color:#10263a}.rrd-door.on.rrd-d-closet{background:#ffd166;color:#2a1530}.rrd-door.on.rrd-d-flex{background:#ff8ad8;color:#2a1030}.rrd-d-forge{background:#2a3a2e;color:#ffc93c}.rrd-door.on.rrd-d-forge{background:#ff9a3c;color:#2a1208}' +
    '.rrd-ic{font-size:20px;line-height:1}.rrd-lab{font-family:"Press Start 2P",monospace;font-size:10px}.rrd-sub{font-size:12px;font-weight:700;text-align:center}.rrd-door:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
    '.rrc{display:flex;flex-direction:column;gap:12px;margin-bottom:12px}.rrc h3{margin:0;font-family:Bangers,cursive;font-size:22px;letter-spacing:1px;font-weight:400}.rrc .pos{color:#3ddc84}.rrc .neg{color:#ff8a8a}' +
    '.rrc-mirror{display:flex;gap:12px;align-items:center;background:#160c28;border:3px solid #ffd166;border-radius:10px;padding:10px}.rrc-glass{flex:0 0 auto;width:120px;height:136px;border:5px solid #c08a2a;border-radius:60px 60px 8px 8px;background:radial-gradient(#bfeaff,#2c5f86 72%);display:flex;align-items:center;justify-content:center}' +
    '.rrc-glass canvas{width:104px;height:104px;image-rendering:pixelated}.rrc-mi{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}.rrc-pet{min-height:40px;text-align:left}.rrc-pow{font-family:Bangers,cursive;font-size:28px;letter-spacing:1px}.rrc-pow small{font-family:"Comic Neue",sans-serif;font-size:13px;letter-spacing:0;opacity:.8}.rrc-dress{min-height:46px}' +
    '.rrc-find[hidden]{display:none!important}.rrc-find{display:flex;flex-direction:column;gap:6px}.rrc-find input{min-height:40px;width:min(320px,100%)}.rrc-chips{display:flex;flex-wrap:wrap;gap:6px}.rrc-chip{display:inline-flex;align-items:center;gap:6px;min-height:44px}.rrc-chip canvas{width:28px;height:28px;image-rendering:pixelated}' +
    '.rrc-forge{background:#2a1208;border:2px solid #ff9a3c;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px}.rrc-forge h3{color:#ffb35c}.rrc-fg-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rrc-fg-pills{display:flex;flex-wrap:wrap;gap:6px;width:100%}.rrc-fg-sm{display:flex;flex-direction:column;align-items:center;min-width:120px}.rrc-fg-sm small{opacity:.8;font-size:11px}.rrc-fg-up{width:100%}' +
    '.rrc-ups,.rrc-gear{background:#1b1030;border:2px solid #3ddc84;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px}.rrc-gear{border-color:#6b5590}.rrc-uh{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:6px}.rrc-ups h3{color:#3ddc84}.rrc-gear h3{color:#ffd166}' +
    '.rrc-up{display:flex;align-items:center;gap:8px;min-height:48px}.rrc-up canvas{width:40px;height:40px;image-rendering:pixelated;border-radius:4px}.rrc-ut{flex:1;min-width:0;display:flex;flex-direction:column}.rrc-ut small{opacity:.8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rrc-g{font-family:Bangers,cursive;font-size:22px;color:#3ddc84}.rrc-go{min-height:40px}.rrc-all{min-height:48px;margin-top:4px}' +
    '.rrc-tabs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px}.rrc-tab{min-height:44px;font-family:"Press Start 2P",monospace;font-size:8px;background:#2a1748;color:#f3eaff;border:2px solid #6b5590;border-radius:6px;cursor:pointer}.rrc-tab b{color:#ffd166}.rrc-tab.on{background:#ffd166;color:#2a1530;border-color:#000}.rrc-tab.on b{color:#2a1530}' +
    '.rrc-hint{margin:2px 0}.rrc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}.rrc-pc{display:grid;grid-template-columns:30px 1fr auto;grid-template-rows:auto auto;column-gap:6px;align-items:center;text-align:left;min-height:56px;padding:6px;background:#2a1748;color:#f3eaff;border:2px solid #3a2560;border-radius:6px;cursor:pointer;font:inherit;font-size:13px}' +
    '.rrc-pc .dz-ic{grid-row:1/3}.rrc-pn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.rrc-ps{color:#ffd166;font-size:11px}.rrc-pc em{font-style:normal;font-family:Bangers,cursive;font-size:17px;grid-column:3;grid-row:2;justify-self:end}.rrc-pc small{grid-column:2;opacity:.8;font-size:11px}.rrc-pc.up{border-color:#3ddc84}.rrc-pc.worn{border-color:#ffd166}.rrc-pc:disabled{cursor:default}' +
    '.rrc-army{background:linear-gradient(135deg,#2a3a2e,#1b1030);border:3px solid #3ddc84;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}.rrc-ah{display:flex;justify-content:space-between;align-items:baseline}.rrc-acap{font-family:"Press Start 2P",monospace;font-size:10px;color:#3ddc84}' +
    '.rrc-abig{font-family:Bangers,cursive;font-size:26px;letter-spacing:1px;line-height:1.15}.rrc-abig b{font-size:34px;color:#ffd166;font-weight:400}.rrc-abig small{font-family:"Comic Neue",sans-serif;font-size:13px;letter-spacing:0;opacity:.85}.rrc-army .rrc-fg-up{min-height:52px;font-size:16px}' +
    '.rrc-fpet{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.rrc-fpet canvas{width:40px;height:40px;image-rendering:pixelated}.rrc-fpet span{flex:1;min-width:0}' +
    '.rrc-smash{flex-direction:column;align-items:stretch}.rrc-sbar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;margin-top:4px}.rrc-seg{min-height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:inherit;font-size:12px;font-weight:700;background:#111a14;color:var(--c);border:2px solid var(--c);border-radius:4px;cursor:pointer;opacity:.75}.rrc-seg small{font-size:11px;opacity:.85}.rrc-seg.on{background:var(--c);color:#111a14;opacity:1}.rrc-seg[aria-checked="true"]{box-shadow:0 0 0 2px #fff}.rrc-fg-smgo{min-height:46px}' +
    '.rrc-slots{display:flex;flex-wrap:wrap;gap:6px;width:100%}.rrc-sc{min-height:40px}.rrc-sc.on{background:#ffd166;color:#2a1530;border-color:#000}.rrc-sc:disabled{opacity:.4;text-decoration:line-through}' +
    '.rrc-lucks{width:100%;display:flex;flex-direction:column;gap:4px}.rrc-luck{display:grid;grid-template-columns:80px 1fr auto;gap:8px;align-items:center;font-size:13px}.rrc-lbar{height:12px;background:#111a14;border:2px solid #000;border-radius:6px;overflow:hidden}.rrc-lbar i{display:block;height:100%;background:linear-gradient(90deg,#3ddc84,#ffd166)}' +
    '.rrc-more{align-self:flex-start;min-height:40px}@media (max-width:520px){.rrc-glass{width:100px;height:116px}.rrc-glass canvas{width:88px;height:88px}.rrc-pow{font-size:24px}.rrd-sub{font-size:11px}}';
  function css() { if ($('rrdCss')) return; var s = d.createElement('style'); s.id = 'rrdCss'; s.textContent = CSS; (d.head || d.documentElement).appendChild(s); }
  var lastW = null, lastIx = null, lastN = -1, drawnN = -1;
  /* place audit 6 (Dec 3 2026): a big wallet's pets fill the same world after the first draw (Evan: 33 pets, then 39,125). The closet used to redraw only
   * on a new world or gear list, so Best upgrades and the Gear Forge kept the first batch's numbers. Now it redraws once the pet count has stopped growing
   * for one tick (not on every batch: Gear up over a whole wallet is real work). */
  function tick() { if (!on()) return; css(); if (!build()) return; if (!ST.door) { var k = fromHash() || lsGet() || 'closet'; if (location.hash === '#dressing-room') return onHash(); setDoor(k, false);
      /* a link from another page straight to the Flex Forge (My Pets, a pet's 'Flex this pet'): it sits below the scene, so go there */
      if (/^#(lookStation|flex-\d+)$/.test(location.hash) && $('rrDoors')) setTimeout(function () { if (window.scrollY > 40) return; window.__ipNoPin = 1; /* js/v2-intuitive.js undoes jumps to anything but the hash's own element */ $('rrDoors').scrollIntoView({ block: 'start' }); }, 1200); }
    counts(); if ((ST.door === 'closet' || ST.door === 'forge') && ok()) { var w = U().world(), ix = D().index(w), n = w.pets.length, grew = n !== lastN; lastN = n;
      if (w !== lastW || ix !== lastIx) { lastW = w; lastIx = ix; drawnN = n; closet(); } else if (!grew && n !== drawnN) { drawnN = n; closet(); } } }
  window.addEventListener('hashchange', function () { if (on()) onHash(); });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', tick); else tick();
  setInterval(tick, 1500);
  window.V2RRDoors = { door: function () { return ST.door; }, setDoor: setDoor, refresh: function () { ST.ups = null; closet(); } };
})();
