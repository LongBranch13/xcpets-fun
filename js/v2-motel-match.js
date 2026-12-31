/* GENE POOL MATCHMAKER (places round two, Nov 23 2026; DISPLAY ONLY, no burns, no rule changes).
 * Tap Gooby's pool with no pair picked: Gooby looks through MY pets that can breed right now (V2Rules.breedPicker, the same list as
 * the desk) and suggests up to three pairs, each with the same odds the desk card shows (V2Motel.odds):
 *   RAREST EGG      the pair with the best expected egg tier (tier up chance counts most)
 *   NEW HYBRID      two different pure species whose hybrid I don't own yet (hybrid chance = HYBRID_RATE)
 *   PUREBRED PAIR   two pets of the same species (100% that species), highest tier
 * Pairs that the rules would refuse (relatives: kinWhy; reserved pairs: resPairWhy) are skipped. "Check in this pair" only fills #bA/#bB and
 * re-renders the motel, so the player still confirms the burn with the usual bell. One representative pet per (species, tier) keeps the
 * search small for wallets with thousands of pets. */
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var TL = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic'];
  function name(p) { return '#' + p.id + (p.name ? ' ' + p.name : ''); }
  function roots(V, s) { return V.isHybrid(s) ? s.replace(/^hyb3?:/, '').split(':').sort().join(':') : s; }
  /* one kind = species + tier + who it may date: a zombie, a God and a God-born pet have their own partners in the rules, so one of them must never
   * stand in for the plain pets of its species and tier (zombie-dates, Dec 31 2026) */
  function kindOf(V, p) { return p.species + '|' + p.tier + (V.isZ && V.isZ(p) ? '|z' : V.isRes && V.isRes(p) ? (p.mythicGod ? '|m' : '|g') : V.godSealed && V.godSealed(p) ? '|s' : ''); }
  /* the pets I could check in right now, one per (species, tier), best tier first */
  function ready(w, V, ME, tip) { var L = V.breedPicker(w, ME, tip, null, window.V2UI && V2UI.pendingBreedIds ? V2UI.pendingBreedIds() : null), seen = {}, out = [];
    var eo = window.V2Own && V2Own.eatOpts ? V2Own.eatOpts(ME) : null; /* Dec 10 2026: Gooby never suggests a pet the player discarded (any kind: V2Own.discarded) */
    L.mine.forEach(function (x) { var p = x.p; if (x.why || (eo && V2Own.discarded(p, ME, eo))) return; var k = kindOf(V, p); if (seen[k]) { seen[k].n++; return; } seen[k] = { p: p, n: 1 }; out.push(seen[k]); });
    out.sort(function (a, b) { return (b.p.tier - a.p.tier) || (a.p.id - b.p.id); }); return out.slice(0, 80); }
  function okPair(V, A, B, b) { if (A.id === B.id) return false; try { if (V.breedV2On && V.breedV2On(b) && V.kinWhy && V.kinWhy(A, B)) return false; if (V.resPairWhy && V.resPairWhy(A, B, b)) return false; } catch (e) { return false; } return true; }
  /* another ready pet of the same species and tier (the list keeps one per kind) */
  /* giant wallets (Dec 3 2026, tap robot: every Breed repaint walked the wallet once per suggested kind, 2 s at phone speed on 100,000 pets):
   * twins come from one index per suggest (species|tier -> ready pets), and suggest is kept while the world, tip, wallet and pile are the same */
  function twins(w, ME, b) { var V = window.V2Rules, P = V2Own.ownerPets(w, ME), T = {}, i, q, k, eo = window.V2Own && V2Own.eatOpts ? V2Own.eatOpts(ME) : null; for (i = 0; i < P.length; i++) { q = P[i]; if (q.owner !== ME || V.breedable(q, b) || (eo && V2Own.discarded(q, ME, eo))) continue; k = kindOf(V, q); (T[k] || (T[k] = [])).push(q); } return T; }
  function twin(T, A) { var L = T[kindOf(window.V2Rules, A)] || []; for (var i = 0; i < L.length; i++) if (L[i].id !== A.id) return L[i]; return null; }
  var SUG = null;
  function suggest(w, ME, tip) { var key = null; try { var pb = window.V2UI && V2UI.pendingBreedIds ? V2UI.pendingBreedIds() : null; key = (V2Own.stamp ? V2Own.stamp(w, ME) : '') + '|' + tip + '|' + (pb ? Object.keys(pb).join(',') : ''); } catch (e) { key = null; } if (key && SUG && SUG.w === w && SUG.k === key) return SUG.out;
    var out = suggest0(w, ME, tip); if (key) SUG = { w: w, k: key, out: out }; return out; }
  function suggest0(w, ME, tip) { var V = window.V2Rules, M = window.V2Motel; if (!V || !M || !M.odds || !w || !ME) return { picks: [], n: 0 };
    var b = (tip || w.tip || 0) + 1, TW = null, R = ready(w, V, ME, tip), mine = (window.V2UI && V2UI.mine ? V2UI.mine(w) : V2Own.ownerPets(w, ME)), own = {};
    mine.forEach(function (p) { if (V.isHybrid(p.species)) own[roots(V, p.species)] = 1; });
    var all = [];
    for (var i = 0; i < R.length; i++) for (var j = i; j < R.length; j++) { var A = R[i].p, B = j === i ? (R[i].n > 1 ? twin(TW || (TW = twins(w, ME, b)), A) : null) : R[j].p;
      if (!B || !okPair(V, A, B, b)) continue; var od = M.odds(V, A, B), T = od.tier;
      all.push({ A: A, B: B, od: od, ex: (T.up * (od.hiT + 1) + T.hi * od.hiT + T.lo * od.loT) / 100,
        nh: A.species !== B.species && !V.isHybrid(A.species) && !V.isHybrid(B.species) && !own[[A.species, B.species].sort().join(':')], pure: A.species === B.species }); }
    all.sort(function (x, y) { return y.ex - x.ex || (x.A.id + x.B.id) - (y.A.id + y.B.id); });
    var picks = [], used = {}, pet = {}; /* prefer pairs with pets not already suggested, so the three cards show different guests */
    function add(k, f) { for (var pass = 0; pass < 2; pass++) for (var q = 0; q < all.length; q++) { var x = all[q], key = [x.A.id, x.B.id].sort().join(':'); if (used[key] || !f(x) || (!pass && (pet[x.A.id] || pet[x.B.id]))) continue; used[key] = 1; pet[x.A.id] = pet[x.B.id] = 1; x.goal = k; picks.push(x); return; } }
    add('rare', function () { return true; }); add('hyb', function (x) { return x.nh; }); add('pure', function (x) { return x.pure; });
    return { picks: picks, n: R.reduce(function (s, x) { return s + x.n; }, 0) }; }
  var GOAL = { rare: ['RAREST EGG', 'Best shot at a rarer egg'], hyb: ['NEW HYBRID FOR YOU', 'A hybrid you don’t own yet'], pure: ['PUREBRED PAIR', 'Same species, 100% that species'] };
  function bar(od) { var T = od.tier, seg = [[T.up, '#ff6fb5', TL[od.hiT + 1] || TL[od.hiT]], [T.hi, '#ffd24a', TL[od.hiT]], [T.lo, '#8a7be0', TL[od.loT]]].filter(function (s) { return s[0] > 0.05; });
    return '<div class="mm-bar" aria-hidden="true">' + seg.map(function (s) { return '<i style="width:' + s[0].toFixed(1) + '%;background:' + s[1] + '"></i>'; }).join('') + '</div>' +
      '<div class="mm-odds">' + seg.map(function (s) { return Math.round(s[0]) + '% ' + esc(s[2]); }).join(' · ') + ' egg</div>'; }
  function spLine(od) { return od.sp.map(function (q) { return esc(q[0]) + ' ' + (q[1] === 100 ? '100' : q[1] < 10 ? q[1].toFixed(1) : Math.round(q[1])) + '%'; }).join(', '); }
  /* resting-pets-fast (Dec 7 2026, "Show all 100 resting pets" froze 8 s at phone speed on a 100,000-pet wallet): each picture is drawn when its
   * canvas scrolls near the screen, a few per task, and hybrids in the picture worker (V2Render.lazy). Same animated pictures. */
  function sprite(c, p, w) { try { var R = window.V2Render; if (!R || !R.petFrames) return; var make = function () { return R.petFrames(p, w, { noHunger: true }); };
    if (R.lazy) R.lazy(c, make); else if (R.animate) R.animate(c, make()); } catch (e) { } }
  function css() { if (document.getElementById('mmCss')) return; var s = document.createElement('style'); s.id = 'mmCss'; s.textContent =
    '#mmSheet{background:#1b1430;border:3px solid #000;border-radius:12px;box-shadow:4px 4px 0 #000,0 0 0 2px #2aa8e0 inset;padding:12px;margin:10px 0;color:#fff;display:grid;gap:10px}' +
    '#mmSheet h3{font-family:"Press Start 2P",monospace;font-size:12px;line-height:1.6;color:#7fd8ff;margin:0;display:flex;justify-content:space-between;gap:8px;align-items:center}' +
    '#mmSheet .mm-x{background:none;border:0;color:#cfc6e8;font-size:18px;cursor:pointer;min-width:32px;min-height:32px}' +
    '#mmSheet .mm-say{font-family:"Comic Neue",cursive;font-size:15px;color:#cfc6e8}' +
    '.mm-pick{background:#251a42;border:2px solid #000;border-radius:10px;padding:10px;display:grid;gap:6px}' +
    '.mm-goal{font-family:"Press Start 2P",monospace;font-size:9px;color:#ff6fb5}.mm-sub{font-size:13px;color:#cfc6e8}' +
    '.mm-pair{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-weight:700}.mm-pair canvas{width:40px;height:40px;image-rendering:pixelated;background:#3a2b66;border:2px solid #000;border-radius:6px}' +
    '.mm-pair a{color:#fff}.mm-bar{display:flex;height:10px;border:2px solid #000;border-radius:4px;overflow:hidden;background:#120c24}.mm-bar i{display:block}' +
    '.mm-odds,.mm-sp{font-size:14px;color:#cfc6e8}.mm-go{font-family:"Press Start 2P",monospace;font-size:9px;background:#3ddc84;color:#06210f;border:3px solid #000;border-radius:8px;box-shadow:3px 3px 0 #000;padding:9px 10px;cursor:pointer;justify-self:start;min-height:40px}' +
    '.mm-go:focus-visible,.mm-x:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
    '#pdSheet{background:#102238;border:3px solid #000;border-radius:12px;box-shadow:4px 4px 0 #000,0 0 0 2px #4fe0ff inset;padding:12px;margin:10px 0;color:#fff;display:grid;gap:8px}' +
    '#pdSheet h3{font-family:"Press Start 2P",monospace;font-size:12px;line-height:1.6;color:#4fe0ff;margin:0;display:flex;justify-content:space-between;gap:8px;align-items:center}' +
    '#pdSheet .mm-x{background:none;border:0;color:#cfe8f5;font-size:18px;cursor:pointer;min-width:32px;min-height:32px}#pdSheet .mm-say{font-family:"Comic Neue",cursive;font-size:15px;color:#cfe8f5}' +
    '.pd-row{display:flex;align-items:center;gap:10px;background:#16304d;border:2px solid #000;border-radius:10px;padding:8px}' +
    '.pd-row canvas{width:40px;height:40px;flex:0 0 40px;image-rendering:pixelated;background:#1e90c8;border:2px solid #000;border-radius:6px}' +
    '.pd-txt{flex:1 1 auto;min-width:0;display:grid;gap:2px}.pd-txt a{color:#fff;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pd-cd{font-size:13px;color:#cfe8f5}.pd-cd b{color:#7dff6a}.pd-cd small{opacity:.75}' +
    '.pd-go{flex:0 0 auto;font-family:"Press Start 2P",monospace;font-size:9px;background:#4fe0ff;color:#06202a;border:3px solid #000;border-radius:8px;box-shadow:3px 3px 0 #000;padding:8px;cursor:pointer;min-height:44px}' +
    '.pd-go:active{transform:translate(1px,1px);box-shadow:2px 2px 0 #000}.pd-st{flex:0 0 auto;max-width:40%;font-size:12px;color:#9fd8f0;text-align:right}' +
    '.pd-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#pdSheet .mm-go{background:#4fe0ff;color:#06202a}' +
    '.mm-more{background:#251a42;color:#fff;border:2px solid #000;border-radius:8px;padding:8px 10px;cursor:pointer;min-height:40px;font-weight:700}' +
    '.pd-go:focus-visible,.mm-more:focus-visible{outline:3px solid #fff;outline-offset:2px}';
    document.head.appendChild(s); }
  function close() { var e = document.getElementById('mmSheet'); if (e) e.remove(); }
  function use(x) { var a = document.getElementById('bA'), b = document.getElementById('bB'); if (!a || !b) return; a.value = String(x.A.id); b.value = String(x.B.id);
    try { var st = window.V2Motel && V2Motel._state && V2Motel._state(); if (st) { st.fresh = null; st.pickSide = null; st.bubble = 'Room #' + x.A.id + ' + #' + x.B.id + '. Gooby approves.'; st.lt = performance.now(); } } catch (e) { }
    try { a.dispatchEvent(new Event('change', { bubbles: true })); b.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { }
    close(); if (window.V2UI && V2UI.render) V2UI.render(); var bell = document.getElementById('bGo') || document.getElementById('motelDesk'); if (bell && bell.scrollIntoView) bell.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  /* open the sheet under the motel scene. Returns Gooby's line for the speech bubble. */
  function open(w) { var U = window.V2UI, ME = U && U.ME, box = document.getElementById('motelScene'); if (!box) return null; css(); close(); dipClose();
    if (!ME) return 'Connect a wallet and Gooby finds your best pairs.';
    var tip = (U.S && U.S().tip) || w.tip, r = suggest(w, ME, tip), el = document.createElement('section'); el.id = 'mmSheet'; el.setAttribute('aria-label', 'Gene Pool Matchmaker');
    var h = '<h3><span>GENE POOL MATCHMAKER</span><button type="button" class="mm-x" aria-label="Close">✕</button></h3>';
    if (!r.picks.length) h += '<div class="mm-say">' + (r.n ? 'Gooby sees ' + r.n + ' ready guest' + (r.n === 1 ? '' : 's') + ' but no pair that can share a room. Pick a partner from Other Pets below.' : 'None of your pets can check in right now. Adults only, and no breed cooldown. "My cooldowns" below says when.') + '</div>';
    else { h += '<div class="mm-say">Gooby: “' + r.picks.length + ' good room' + (r.picks.length === 1 ? '' : 's') + ' for you tonight. No questions asked.”</div>';
      r.picks.forEach(function (x, i) { h += '<div class="mm-pick"><span class="mm-goal">' + GOAL[x.goal][0] + '</span><span class="mm-sub">' + GOAL[x.goal][1] + '</span>' +
        '<div class="mm-pair"><canvas width="32" height="32" data-mm="' + i + 'a"></canvas>+<canvas width="32" height="32" data-mm="' + i + 'b"></canvas><span><a href="pet.html?id=' + x.A.id + '">' + esc(name(x.A)) + '</a> + <a href="pet.html?id=' + x.B.id + '">' + esc(name(x.B)) + '</a></span></div>' +
        bar(x.od) + '<div class="mm-sp">Egg: ' + spLine(x.od) + '</div><button type="button" class="mm-go" data-mm-go="' + i + '">CHECK IN THIS PAIR</button></div>'; }); }
    el.innerHTML = h; box.parentNode.insertBefore(el, box.nextSibling);
    el.querySelector('.mm-x').onclick = close;
    el.querySelectorAll('[data-mm-go]').forEach(function (bt) { bt.onclick = function () { use(r.picks[+bt.getAttribute('data-mm-go')]); }; });
    el.querySelectorAll('canvas[data-mm]').forEach(function (c) { var k = c.getAttribute('data-mm'), x = r.picks[+k.slice(0, -1)]; if (x) sprite(c, k.slice(-1) === 'a' ? x.A : x.B, w); });
    if (el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return r.picks.length ? 'Gooby found ' + r.picks.length + ' good pair' + (r.picks.length === 1 ? '' : 's') + '. Look below.' : 'No pair ready tonight. Gooby checked.'; }
  /* POOL DIP SHEET (Nov 28 2026, Jake: "Can you click the swimming pool"). Tap Gooby's pool while some of MY pets rest after a breed: a sheet of
   * those pets, each with its cooldown now → after a dip (V2Rules.dipInfo at the next block, the same numbers as "My cooldowns"). DIP / Dip all go
   * through V2QuestClarity.dipGo → V2UI.confirmPlans, so sendBlock checks every burn before the wallet opens. Returns Gooby's line, or null when no
   * pet of mine is on a breed cooldown (the pool then opens the Matchmaker as before). Display only: no rule changes. */
  var DIP = { all: false };
  function hrs(n) { var h = n / 6; return h < 1 ? 'under an hour' : h < 48 ? '~' + Math.round(h) + 'h' : '~' + (h < 240 ? (h / 24).toFixed(1) : Math.round(h / 24)) + ' days'; }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function dipRows(w) { var U = window.V2UI, V = window.V2Rules, ME = U && U.ME; if (!V || !V.dipInfo || !V.dipOn || !w || !w.pets || !ME) return null;
    var tip = (U.S && U.S().tip) || w.tip || 0, b = tip + 1; if (!V.dipOn(b)) return null;
    var pd = window.V2QuestClarity && V2QuestClarity.dipPending ? V2QuestClarity.dipPending() : {};
    /* pair-pick-fast (Dec 7 2026): every Motel repaint asked dipInfo for each of my pets (~0.1 s at phone speed on 100,000 pets); the rows are
     * kept per V2Own.stamp (owner, discards, pets changed in place), block and waiting dips. Callers get their own copy of the list. */
    if (window.V2Own && V2Own.memo) return V2Own.memo(w, ME, 'dipRows|' + b + '|' + Object.keys(pd || {}).sort().join(','), function () { return dipRows0(w, U, V, ME, b, pd); }).slice();
    return dipRows0(w, U, V, ME, b, pd); }
  function dipRows0(w, U, V, ME, b, pd) { var rows = [], eo = window.V2Own && V2Own.eatOpts ? V2Own.eatOpts(ME) : null;
    /* Dec 10 2026 (Evan: discards in My cooldowns): U.mine leaves out the Discard pile but not a discard burn still confirming, so DIP ALL could
     * pay to dip a pet the player just threw away. Every kind of discard is left out (V2Own.discarded, the same test as V2Own.kept). */
    (U.mine ? U.mine(w) : V2Own.ownerPets(w, ME)).forEach(function (p) { if (p.released || p.dead || p.lastBreed == null || (eo && V2Own.discarded(p, ME, eo))) return;
      var I; try { I = V.dipInfo(w, p, b); } catch (e) { return; } if (!I || !(I.left > 0)) return; if (!I.why && !I.dipped && V.breedsLeft) { var BL = V.breedsLeft(p, b); if (BL && BL.on && !(BL.left > 0)) I = Object.assign({}, I, { why: 'breeding cap reached, a dip can\u2019t help' }); } /* dip-cap (Dec 3 2026 flow audit): a dip only shortens the breed cooldown, so DIP ALL paid for pets that can never breed again */
      rows.push({ p: p, I: I, st: pd[p.id] ? 'wait' : I.dipped ? 'dipped' : I.why ? 'no' : 'go' }); });
    var O = { go: 0, wait: 1, dipped: 2, no: 3 }; rows.sort(function (x, y) { return O[x.st] - O[y.st] || y.I.cut - x.I.cut || x.p.id - y.p.id; });
    return rows; }
  function dipClose() { var e = document.getElementById('pdSheet'); if (e) e.remove(); }
  function dip(w) { var box = document.getElementById('motelScene'), rows = box && dipRows(w); if (!rows || !rows.length) return null; css(); close(); dipClose();
    var go = rows.filter(function (r) { return r.st === 'go'; }), cost = go.length ? go[0].I.cost : 0, show = DIP.all ? rows : rows.slice(0, 8), el = document.createElement('section');
    el.id = 'pdSheet'; el.setAttribute('aria-label', 'Pool Dip');
    var h = '<h3><span>🛁 POOL DIP</span><button type="button" class="mm-x" aria-label="Close">✕</button></h3>' +
      '<div class="mm-say">Gooby: “' + (go.length ? 'Cannonball! A dip cuts the cooldown left in half. One dip per cooldown, ' + cost + ' XCPETS each.' : 'Everyone already had their dip. The water remembers.') + '”</div>';
    show.forEach(function (r, i) { var p = r.p, I = r.I;
      h += '<div class="pd-row"><canvas width="32" height="32" data-pd="' + i + '"></canvas><div class="pd-txt"><a href="pet.html?id=' + p.id + '">' + esc(name(p)) + '</a>' +
        '<span class="pd-cd">' + (r.st === 'go' ? '⏱️ ' + fmt(I.left) + ' → <b>' + fmt(I.after) + '</b> blocks <small>(' + hrs(I.left) + ' → ' + hrs(I.after) + ')</small>' : '⏱️ ' + fmt(I.left) + ' blocks left <small>(' + hrs(I.left) + ')</small>') + '</span></div>' +
        (r.st === 'go' ? '<button type="button" class="pd-go" data-pd-go="' + p.id + '" title="Burn ' + I.cost + ' XCPETS">🛁 DIP ' + I.cost + '</button>' :
          '<span class="pd-st">' + (r.st === 'wait' ? '💦 waiting to confirm' : r.st === 'dipped' ? '💦 dipped (−' + fmt(p.dipCut || 0) + ')' : esc(I.why)) + '</span>') + '</div>'; });
    if (rows.length > 8) h += '<button type="button" class="mm-more" data-pd-all="1">' + (DIP.all ? 'Show fewer' : 'Show all ' + rows.length + ' resting pets') + '</button>';
    h += '<div class="pd-foot">' + (go.length > 1 ? '<button type="button" class="mm-go" data-pd-every="1">🛁 DIP ALL ' + go.length + ' · ' + fmt(Math.round(cost * go.length * 1000) / 1000) + ' XCPETS</button>' : '') +
      (window.V2Matchmaker ? '<button type="button" class="mm-more" data-pd-mm="1">💞 Find breeding pairs instead</button>' : '') + '</div>';
    el.innerHTML = h; box.parentNode.insertBefore(el, box.nextSibling);
    el.querySelector('.mm-x').onclick = dipClose;
    var Q = window.V2QuestClarity, back = function () { dipClose(); var sc = document.getElementById('motelScene'); if (sc && sc.scrollIntoView) sc.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    el.querySelectorAll('[data-pd-go]').forEach(function (bt) { bt.onclick = function () { if (Q && Q.dipGo) Q.dipGo([+bt.getAttribute('data-pd-go')], back); }; });
    var ev = el.querySelector('[data-pd-every]'); if (ev) ev.onclick = function () { if (Q && Q.dipGo) Q.dipGo(go.map(function (r) { return r.p.id; }), back); };
    var al = el.querySelector('[data-pd-all]'); if (al) al.onclick = function () { DIP.all = !DIP.all; dip(w); };
    var mm = el.querySelector('[data-pd-mm]'); if (mm) mm.onclick = function () { dipClose(); var l = open(w); try { var st = window.V2Motel && V2Motel._state && V2Motel._state(); if (st && l) { st.bubble = l; st.lt = performance.now(); } } catch (e) { } };
    el.querySelectorAll('canvas[data-pd]').forEach(function (c) { var r = show[+c.getAttribute('data-pd')]; if (r) sprite(c, r.p, w); });
    if (el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return go.length ? go.length + (go.length === 1 ? ' guest' : ' guests') + ' can dip. Look below.' : 'No dips left this cooldown. Gooby checked.'; }
  window.V2Matchmaker = { open: open, close: close, suggest: suggest, use: use, GOAL: GOAL, sprite: sprite, dip: dip, dipRows: dipRows, dipClose: dipClose };
})();
