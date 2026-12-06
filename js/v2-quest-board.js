/* quest-board (Dec 3 2026, place audit, Jake: "offer better UI and flow ... quests"): 🗺️ The Quest Board, its own place (quests.html).
 * Before: a quest could only be started from each Mythic's own pet page, one at a time (Jake has ~200 Mythics, G Money ~380).
 * Here: every Mythic of the wallet in one board: Ready / Away (with homecoming) / Napping; pick a destination, the ready Mythics are
 * ranked by their own odds for it (V2Rules.questOdds), tick some (or "best 10"), and send them in one confirm sheet (V2UI.confirmPlans:
 * every burn is checked by the rules before signing, as everywhere). One burn per Mythic (pet:quest:ID:CODE): at most BATCH per round,
 * because Bitcoin takes about 20 unconfirmed burns in a row (V2Wallet CHAIN_CAP). Display + the existing quest tag only; no rules change.
 * Big wallets: the wallet's own pets only (V2Own.ownerPets), odds computed once per block and destination. */
(function () {
  'use strict';
  var BATCH = 20, SHOW = 60, st = { code: null, pick: {}, key: '', cache: null, all: false };
  try { st.code = localStorage.getItem('xcpets-qb-code') || null; } catch (e) { }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 8 }); }
  function hrs(n) { var h = n * 10 / 60; return h < 1.5 ? '~' + Math.max(1, Math.round(n * 10)) + ' min' : h < 48 ? '~' + Math.round(h) + ' h' : '~' + (h / 24).toFixed(1) + ' days'; }
  function R() { return window.V2Rules; }
  function world() { try { return window.V2Mock && V2Mock.world ? V2Mock.world() : null; } catch (e) { return null; } }
  function tip() { var S = window.V2Mock && V2Mock.state && V2Mock.state(); return (S && S.tip) || 0; }
  function me() { return (window.V2Mock && V2Mock.ME) || (window.V2UI && V2UI.ME) || ''; }
  function viewOnly() { try { return !!(window.V2View && V2View.viewOnly && V2View.viewOnly()); } catch (e) { return false; } }
  /* party quests (rules gate ACTIVATE_PARTY_QUEST_BLOCK): one pet:qp burn sends up to QP_MAX Mythics, so a round can hold PARTY_ROUND */
  var PARTY_ROUND = 200;
  function party(b) { var V = R(); return !!(V && V.qpOn && V.questPartyPlans && V.qpOn(b)); }
  function batch(b) { return party(b) ? PARTY_ROUND : BATCH; }
  function pendQuest(w, b) { var out = {}, V = R(); try { (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []).forEach(function (t) { var m = /^pet:quest:(\d+):/i.exec(String(t)); if (m) { out[m[1]] = 1; return; }
      if (/^pet:qp:/i.test(String(t)) && V && V.parseTag && V.qpIds && w) { var pt = V.parseTag(String(t)), ids = pt && pt.action === 'qparty' ? V.qpIds(w, me(), pt, b) : null; (ids || []).forEach(function (id) { out[id] = 1; }); } }); } catch (e) { } return out; }
  function badge(c) { return window.V2Quests && V2Quests.badgeImg ? V2Quests.badgeImg(c, 2) : ''; }
  /* Dec 5 2026: questInfo also lists the pet's looks; with no w.lookCopies table the rules rebuild and sort every look copy in the game
   * (~370 ms on 180,000 pets) per Mythic. The board reads only away / Nap Time / free quest, so it asks on a world view with an empty copy table. */
  var NL = typeof WeakMap === 'function' ? new WeakMap() : null;
  function noLooks(w) { if (!NL) return w; var v = NL.get(w); if (!v) { v = Object.create(w); v.lookCopies = {}; NL.set(w, v); } return v; }
  /* my Mythics in three groups, once per block (+ pending burns) */
  function sort(w, b, a) { var V = R(), pend = pendQuest(w, b), key = [w.tip, b, a, Object.keys(pend).join(','), (w.pets || []).length].join('|');
    if (st.cache && st.key === key && st.cache.w === w) return st.cache; var ready = [], away = [], nap = [], other = 0;
    (window.V2Own ? V2Own.ownerPets(w, a) : (w.pets || []).filter(function (p) { return p.owner === a; })).forEach(function (p) {
      if (!p || p.dead || p.released || p.community || (V.isZ && V.isZ(p)) || !V.isMythic(p)) return;
      var I = (window.V2Own && V2Own.questState ? V2Own.questState(p, b) : V.questInfo(w, p, b)) || {}; /* never questInfo per pet: it sorts every look copy */
      if (I.away) { away.push({ p: p, A: I.away }); return; }
      if (pend[p.id]) { away.push({ p: p, A: null, pend: true }); return; }
      if (I.napUntil && I.napUntil >= b) { nap.push({ p: p, until: I.napUntil }); return; }
      var why = V.questWhy(w, p, a, V.QUEST_CODES[0], 1e12, b); if (why) { other++; return; }
      ready.push({ p: p, free: !!I.freeQuest }); });
    away.sort(function (x, y) { return (x.A ? x.A.end : 0) - (y.A ? y.A.end : 0); }); nap.sort(function (x, y) { return x.until - y.until; });
    st.key = key; st.cache = { w: w, ready: ready, away: away, nap: nap, other: other, odds: {} }; return st.cache; }
  function oddsFor(C, w, code, b) { var V = R(); if (C.odds[code]) return C.odds[code];
    var list = C.ready.map(function (r) { return { p: r.p, free: r.free, o: V.questOdds(w, r.p, code, b) }; });
    list.sort(function (x, y) { return (y.o.haul - x.o.haul) || (x.o.empty - y.o.empty) || x.p.id - y.p.id; }); C.odds[code] = list; return list; }
  function bar(o) { return '<span class="qb-odds" title="Legendary Haul ' + Math.round(o.haul / 100) + '%, Solid Loot ' + Math.round(o.loot / 100) + '%, Came Home Empty ' + Math.round(o.empty / 100) + '%"><i class="qb-oh" style="width:' + o.haul / 100 + '%"></i><i class="qb-ol" style="width:' + o.loot / 100 + '%"></i><i class="qb-oe" style="width:' + o.empty / 100 + '%"></i></span>'; }
  function draw(force) { var host = $('questBoard'), V = R(); if (!host || !V || !V.questOn || !V.questOdds) return; var w = world(), T = tip(); if (!w || !w.byId || !T) return;
    var b = T + 1, a = me();
    if (!V.questOn(b)) { host.innerHTML = '<p class="small">Quests are not open yet.</p>'; return; }
    if (!a) { host.innerHTML = '<p class="small">Connect a wallet (or view an address) to see your Mythics on the board.</p>'; return; }
    var C = sort(w, b, a), code = st.code && V.QUESTS[st.code] ? st.code : null, k = [st.key, code, JSON.stringify(st.pick), st.all, viewOnly()].join('|');
    if (!force && host.dataset.k === k) return; host.dataset.k = k;
    var h = '<div class="qb-sum"><span class="qb-chip qb-r">🟢 <b>' + fmt(C.ready.length) + '</b> ready</span><span class="qb-chip qb-a">🗺️ <b>' + fmt(C.away.length) + '</b> away' + (C.away[0] && C.away[0].A ? ' · next home ' + hrs(Math.max(0, C.away[0].A.end - b + 1)) : '') + '</span><span class="qb-chip qb-n">💤 <b>' + fmt(C.nap.length) + '</b> napping</span></div>';
    if (!C.ready.length && !C.away.length && !C.nap.length) h += '<p class="small">No Mythics in this wallet yet. A pet becomes Mythic by growing up and being fed: <a href="pets.html">how pets grow</a>.</p>';
    h += '<h3 class="qb-h">1 · Pick a destination</h3><div class="qb-dest">' + V.QUEST_CODES.map(function (c) { var Q = V.QUESTS[c], pl = V.questPlan(0, c, w, b);
      return '<button type="button" class="qb-d' + (c === code ? ' on' : '') + '" data-qbd="' + c + '"><span class="qb-dart">' + badge(c) + '</span><b>' + esc(Q.name) + '</b><small>' + hrs(Q.len) + ' · ' + fmt(pl.amount) + ' XCPETS</small><small class="qb-dw">' + esc(Q.reward) + '</small></button>'; }).join('') + '</div>';
    if (code) { var Q = V.QUESTS[code], L = oddsFor(C, w, code, b), picked = L.filter(function (r) { return st.pick[r.p.id]; }), cost = 0;
      picked.forEach(function (r) { cost += V.questPlan(r.p.id, code, w, b).amount; });
      h += '<h3 class="qb-h">2 · Pick who goes to ' + esc(Q.name) + '</h3>';
      if (!L.length) h += '<p class="small">No Mythic is ready right now. ' + (C.away.length ? 'The next one is home ' + (C.away[0].A ? hrs(Math.max(0, C.away[0].A.end - b + 1)) : 'soon') + '.' : '') + '</p>';
      else { h += '<p class="small muted">Best odds first (stats and ' + esc(Q.slot) + ' gear raise a pet’s chance of a Legendary Haul). Bar: 🏆 haul · 🎒 loot · 🕳️ empty.</p><div class="row qb-tools"><button type="button" class="q" data-qbp="best">⭐ Best ' + Math.min(10, L.length) + '</button><button type="button" class="q" data-qbp="max">Pick ' + Math.min(batch(b), L.length) + '</button><button type="button" class="q" data-qbp="none">Clear</button></div>';
        var shown = st.all ? L : L.slice(0, SHOW);
        h += '<div class="qb-list">' + shown.map(function (r) { var p = r.p, on = !!st.pick[p.id];
          return '<label class="qb-pet' + (on ? ' on' : '') + '"><input type="checkbox" data-qbx="' + p.id + '"' + (on ? ' checked' : '') + '><span class="qb-pn"><b>#' + p.id + '</b> ' + esc(p.name || '') + (r.free ? ' <em class="qb-free">🎟️ free</em>' : '') + '</span>' + bar(r.o) + '<span class="qb-pc">🏆 ' + Math.round(r.o.haul / 100) + '%</span></label>'; }).join('') + '</div>' +
          (L.length > shown.length ? '<button type="button" class="q" id="qbMore">Show all ' + fmt(L.length) + '</button>' : '');
        h += '<div class="qb-go"><span>' + (picked.length ? '<b>' + picked.length + '</b> Mythic' + (picked.length === 1 ? '' : 's') + ' · <b>' + (cost >= 1 ? Number(cost).toLocaleString('en-US', { maximumFractionDigits: 2 }) : fmt(cost)) + '</b> XCPETS · back ' + hrs(Q.len) + ' after they confirm' : 'Tick the Mythics to send') + '</span><button type="button" class="btn" id="qbSend"' + (!picked.length || viewOnly() ? ' disabled title="' + (viewOnly() ? 'View only: connect the owner wallet' : 'Tick at least one Mythic') + '"' : '') + '>🗺️ Send ' + (picked.length || '') + '</button></div>' +
          (picked.length > batch(b) ? '<p class="small warn">Up to ' + batch(b) + ' per round (Bitcoin takes about 20 unconfirmed burns in a row): the first ' + batch(b) + ' go now, send the rest after the next block.</p>' : '') +
          '<p class="small muted">' + (party(b) ? 'One burn takes up to ' + (V.QP_MAX || 50) + ' Mythics (a party), checked by the rules before you sign: if one of them can’t go, that burn is refused before you sign.' : 'One burn per Mythic, each checked by the rules before you sign.') + ' While away: no battles, breeding, feeding, gifts or sales until Homecoming, then Nap Time for half the trip.</p>'; } }
    if (C.away.length) h += '<details class="qb-fold"' + (code ? '' : ' open') + '><summary>🗺️ Away (' + fmt(C.away.length) + ')</summary><div class="qb-away">' + C.away.slice(0, 40).map(function (r) { var A = r.A, Q = A && V.QUESTS[A.code], done = A ? Math.max(0, Math.min(1, (b - A.start) / ((A.end - A.start) || 1))) : 0;
      return '<a class="qb-aw" href="pet.html?id=' + r.p.id + '"><span class="qb-dart sm">' + (A ? badge(A.code) : '') + '</span><span><b>#' + r.p.id + '</b> ' + esc(r.p.name || '') + '<small>' + (A ? esc(Q ? Q.name : A.name) + ' · home ' + hrs(Math.max(0, A.end - b + 1)) : 'quest burn on its way') + '</small><span class="qb-prog"><i style="width:' + (done * 100).toFixed(1) + '%"></i></span></span></a>'; }).join('') + (C.away.length > 40 ? '<p class="small muted">+' + fmt(C.away.length - 40) + ' more</p>' : '') + '</div></details>';
    if (C.nap.length) h += '<details class="qb-fold"><summary>💤 Napping (' + fmt(C.nap.length) + ')</summary><p class="small">' + C.nap.slice(0, 40).map(function (r) { return '<a href="pet.html?id=' + r.p.id + '">#' + r.p.id + '</a> until ' + hrs(Math.max(0, r.until - b + 1)); }).join(' · ') + '</p></details>';
    host.innerHTML = h; bind(host, w, b, C, code); }
  function bind(host, w, b, C, code) { var V = R();
    host.querySelectorAll('[data-qbd]').forEach(function (x) { x.onclick = function () { st.code = x.getAttribute('data-qbd'); st.pick = {}; st.all = false; try { localStorage.setItem('xcpets-qb-code', st.code); } catch (e) { } draw(true); }; });
    host.querySelectorAll('[data-qbx]').forEach(function (x) { x.onchange = function () { var id = x.getAttribute('data-qbx'); if (x.checked) st.pick[id] = 1; else delete st.pick[id]; draw(true); }; });
    host.querySelectorAll('[data-qbp]').forEach(function (x) { x.onclick = function () { var L = code ? oddsFor(C, w, code, b) : [], m = x.getAttribute('data-qbp'); st.pick = {};
      if (m !== 'none') L.slice(0, m === 'best' ? 10 : batch(b)).forEach(function (r) { st.pick[r.p.id] = 1; }); draw(true); }; });
    var more = $('qbMore'); if (more) more.onclick = function () { st.all = true; draw(true); };
    var go = $('qbSend'); if (go) go.onclick = function () { if (!code || !window.V2UI || !V2UI.confirmPlans) return; var L = oddsFor(C, w, code, b).filter(function (r) { return st.pick[r.p.id]; }).slice(0, batch(b));
      if (!L.length) return; var plans = party(b) ? V.questPartyPlans(w, me(), code, L.map(function (r) { return r.p.id; }).sort(function (x, y) { return x - y; }), b) : null;
      if (!plans) plans = L.slice(0, BATCH).map(function (r) { return V.questPlan(r.p.id, code, w, b); }), L = L.slice(0, BATCH);
      V2UI.confirmPlans('Quest Board: ' + L.length + ' Mythic' + (L.length === 1 ? '' : 's') + ' to ' + V.QUESTS[code].name, plans, function () { L.forEach(function (r) { delete st.pick[r.p.id]; }); st.cache = null; draw(true); }); }; }
  function css() { if ($('qbCss')) return; var s = document.createElement('style'); s.id = 'qbCss'; s.textContent =
    '.qb-sum{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 10px}.qb-chip{padding:5px 9px;border:3px solid #000;background:#1d2029;box-shadow:2px 2px 0 #000;font-size:13px}.qb-r b{color:#3ddc84}.qb-a b{color:#ffd166}.qb-n b{color:#9aa4ff}' +
    '.qb-h{font-family:"Press Start 2P",monospace;font-size:11px;margin:14px 0 8px;color:#ffd166}' +
    '.qb-dest{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.qb-d{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto auto;column-gap:8px;text-align:left;padding:8px;background:#1d2029;color:inherit;border:3px solid #000;box-shadow:3px 3px 0 #000;cursor:pointer;font:inherit}' +
    '.qb-d .qb-dart{grid-row:1/4}.qb-d b{font-size:13px}.qb-d small{font-size:11px;opacity:.8}.qb-d.on{border-color:#ffd166;background:#2a2410;box-shadow:3px 3px 0 #000,0 0 0 2px #ffd16666}.qb-dw{font-style:italic}' +
    '.qb-dart{display:flex;align-items:center;justify-content:center;width:44px;height:44px;background:#11131a;border:2px solid #000;border-radius:6px}.qb-dart canvas,.qb-dart img{max-width:40px;max-height:40px;image-rendering:pixelated}.qb-dart.sm{width:30px;height:30px}.qb-dart.sm canvas,.qb-dart.sm img{max-width:26px;max-height:26px}' +
    '.qb-tools{gap:6px;margin:6px 0}.qb-list{display:flex;flex-direction:column;gap:4px}' +
    '.qb-pet{display:grid;grid-template-columns:auto 1fr 90px auto;gap:8px;align-items:center;padding:6px 8px;background:#1d2029;border:2px solid #000;border-radius:6px;cursor:pointer;font-size:13px}.qb-pet.on{border-color:#3ddc84;background:#16261d}.qb-pet input{width:20px;height:20px}' +
    '.qb-pn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.qb-free{font-style:normal;color:#ffd166;font-size:11px}.qb-pc{font-size:12px;white-space:nowrap}' +
    '.qb-odds{display:flex;height:9px;border:2px solid #000;border-radius:5px;overflow:hidden;background:#000}.qb-odds i{display:block;height:100%}.qb-oh{background:#ffd166}.qb-ol{background:#3ddc84}.qb-oe{background:#4a4f5c}' +
    '.qb-go{position:sticky;bottom:0;display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;padding:8px;background:#14101f;border:3px solid #000;box-shadow:3px 3px 0 #000;z-index:2}.qb-go .btn{white-space:nowrap}' +
    '.qb-fold{margin-top:12px}.qb-fold summary{cursor:pointer;font-weight:700}.qb-away{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;margin-top:6px}' +
    '.qb-aw{display:flex;gap:8px;align-items:center;padding:6px;background:#1d2029;border:2px solid #000;border-radius:6px;color:inherit;text-decoration:none;font-size:13px}.qb-aw small{display:block;opacity:.8;font-size:11px}.qb-prog{display:block;height:6px;background:#000;border-radius:3px;margin-top:3px;overflow:hidden}.qb-prog i{display:block;height:100%;background:#ffd166}' +
    '@media (max-width:520px){.qb-pet{grid-template-columns:auto 1fr 60px}.qb-pc{display:none}.qb-dest{grid-template-columns:1fr 1fr}}';
    document.head.appendChild(s); }
  function start() { if (!$('questBoard')) return; css(); draw(); setInterval(function () { var p = $('questPanel'); if (p && !p.hidden && p.offsetParent !== null) draw(); }, 3000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.V2QuestBoard = { draw: draw, BATCH: BATCH, PARTY_ROUND: PARTY_ROUND };
})();
