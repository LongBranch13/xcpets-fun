/* Look picker (owner 2026-10-24): choose which looks show on which pet. Memo pet:look:ID:CODE:on|off (QUEST_FREE_MIN, owner only, from block
 * ACTIVATE_LOOK_PICK_BLOCK). Every look a wallet owns can go on any pet it owns: flame looks (per-look pet limits), and quest / earned looks, which
 * are one wallet-held copy each (placing a copy on another pet moves it). Player names live ONLY in NAMES below (Flex Forge, owner 2026-10-24 9:37 PM CT). Three places: the pet page panel, the My Pets list, and
 * the Rare Room station (pet picker + batch). UI only: builds plans with V2Rules.lookPlans and hands them to the normal wallet send. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function M() { return window.V2Mock; }
  function world() { try { return M() && M().world && M().world(); } catch (e) { return null; } }
  function tip(w) { try { return (M().state && M().state().tip) || w.tip; } catch (e) { return w && w.tip; } }
  function me() { return M() && M().ME; }
  var TYPE_NAME = { crown: 'Head', aura: 'Aura', wings: 'Back', skin: 'Skin', trail: 'Trail', laurels: 'Head', halo: 'Head', foil: 'Skin' };
  var KIND = { flame: '🔥 Flame look', quest: '🗺️ Quest look', earn: '🏅 Earned look' };
  /* Player-facing names, all in one place (swap here). Internal code names and the pet:look memo stay unchanged. */
  var NAMES = { feature: 'Flex Forge', panel: 'Flex Forge', list: 'My Flex', station: 'Flex Forge Station', wear: 'Forge it on', off: 'Take off', move: 'Move it', send: 'Seal the card', cancel: 'Not yet', undo: 'Never mind' };
  /* Card look picker fonts (self-hosted, SIL OFL 1.1, fonts/looks/): Jersey 10 for headings and buttons, VT323 for body text. Scoped to the look picker
   * UI only (.lp panel/list, #lookStation, .lp-modal confirm window); the rest of the site keeps its fonts. */
  var DH = '"XcpLook Jersey","Press Start 2P",monospace', DB = '"XcpLook VT323",ui-monospace,monospace';
  function css() { if ($('lpCss')) return; var s = document.createElement('style'); s.id = 'lpCss';
    s.textContent = '@font-face{font-family:"XcpLook Jersey";src:url(fonts/looks/jersey10.woff2) format("woff2");font-weight:400;font-style:normal;font-display:swap}' +
      '@font-face{font-family:"XcpLook VT323";src:url(fonts/looks/vt323.woff2) format("woff2");font-weight:400;font-style:normal;font-display:swap}' +
      '.lp,.lp-modal [role=dialog],#lookStation{font-family:' + DB + ';font-size:17px;line-height:1.25}.lp h3,.lp summary b,#lookStation h2,.lp-modal h3{font-family:' + DH + ';font-weight:400;letter-spacing:.5px}' +
      '.lp h3,.lp-modal h3{font-size:24px}.lp summary b{font-size:22px;color:#ffd166}#lookStation h2{font-size:30px}.lp-card b{font-family:' + DH + ';font-weight:400;font-size:19px}.lp .btn,.lp .q,.lp-tg,.lp-modal .btn,.lp-modal .q{font-family:' + DH + ';font-weight:400;font-size:17px;letter-spacing:.5px}' +
      '.lp small,.lp .small,.lp-modal .small,#lookStation .small{font-size:15px}.lp-note{font-size:16px!important}.lp-mv select{font-family:' + DB + ';font-size:15px!important}.lp code,.lp-modal code{font-family:' + DB + ';font-size:16px}' +
      '.lp{border:2px solid #4b3f7a;background:#120e22;padding:8px;margin:8px 0}.lp h3{color:#ffd166;margin:4px 0 8px}' +
      '.lp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}.lp-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;background:#1b1530;border:2px solid #4b3f7a;padding:6px;color:#eee;font-size:12px;text-align:center;box-shadow:2px 2px 0 #000}' +
      '.lp-card canvas{width:96px;height:96px;image-rendering:pixelated;background:#0b0816}.lp-card b{color:#ffd166}.lp-card small{color:#9fe8ff}.lp-card.on{border-color:#ffd166}.lp-card.chg{outline:2px dashed #7CFF6B;outline-offset:1px}.lp-card.no{opacity:.55}' +
      '.lp-tg{font-size:12px;padding:4px 10px;border:2px solid #000;background:#2b2350;color:#ffd166;cursor:pointer}.lp-card.on .lp-tg{background:#ffd166;color:#140f24}.lp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}' +
      '.lp-list{margin:6px 0 0;padding:0;list-style:none}.lp-list li{position:relative;display:flex;gap:8px;align-items:center;padding:4px 0;border-bottom:1px solid #2b2350;font-size:13px}.lp-list canvas{width:40px;height:40px;image-rendering:pixelated;background:#0b0816;flex:0 0 40px}' +
      '.lp-mv{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;margin-top:3px}.lp-mv select{max-width:170px;font-size:12px;background:#1b1530;color:#eee;border:2px solid #4b3f7a}.lp-tg[disabled]{opacity:.5;cursor:not-allowed}.lp-note{font-size:12px;color:#9fe8ff;margin:6px 0}@media (max-width:520px){.lp-grid{grid-template-columns:repeat(2,1fr)}.lp-card canvas{width:80px;height:80px}}' +
      '.lp-pkspr{display:block;width:44px;height:44px;margin:0 auto 2px;image-rendering:pixelated}.lp-card .lp-st{color:#9fe8ff}' +
      '.lp-link{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:0}.lp-link .lp-lk-t{flex:1 1 220px}.lp-link .lp-lk-go{white-space:nowrap}' +
      '.lp-worn{flex:1 1 100%;margin:4px 0 0;padding:0;list-style:none}.lp-worn li{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:4px 0;border-top:1px solid #2b2350}.lp-link .lp-note{flex:1 1 100%;margin:2px 0 0}.lp-alloff{font-size:13px;padding:2px 8px;margin-top:2px}';
    /* collectible card feel: each look is a little trading card (foil frame, holo sheen when on); the confirm window is a card being sealed */
    s.textContent += '.lp-card{border-radius:8px;border:3px solid #6d5bd0;background:linear-gradient(160deg,#2a1f4d,#151027 60%,#22193f);box-shadow:3px 3px 0 #000,inset 0 0 0 2px #0b0816}' +
      '.lp-card canvas{border:2px solid #ffd166;border-radius:4px;background:radial-gradient(circle,#2b2350,#0b0816)}.lp-card.on{border-color:#ffd166;background:linear-gradient(135deg,#3a2a10,#1b1530 40%,#24304f 70%,#3a2a10)}' +
      '.lp-card.on::after{content:"";position:absolute;inset:0;border-radius:6px;pointer-events:none;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.18) 45%,rgba(159,232,255,.15) 55%,transparent 70%)}' +
      '.lp-modal [role=dialog]{border:4px solid #ffd166!important;border-radius:12px;background:linear-gradient(160deg,#2a1f4d,#120e22 70%)!important;color:#eee!important;box-shadow:0 0 0 3px #000,6px 6px 0 #000}.lp-modal p,.lp-modal .small{color:#eee!important}.lp-modal .muted{color:#b8b0d8!important}.lp-modal b{color:#ffd166}.lp-modal h3{color:#ffd166;text-align:center;border-bottom:2px dashed #6d5bd0;padding-bottom:6px}' +
      '@media (prefers-reduced-motion:no-preference){.lp-card.on::after{animation:lpSheen 3.5s linear infinite;background-size:250% 100%}@keyframes lpSheen{0%{background-position:100% 0}100%{background-position:-150% 0}}}';
    s.textContent += '.lp-mirror{display:flex;gap:14px;align-items:center;margin:8px 0 10px;padding:10px;border:3px solid #ffd166;border-radius:10px;background:radial-gradient(circle at 25% 50%,#3a2a6a,#120e22 70%);box-shadow:3px 3px 0 #000}' +
      '.lp-mirror .lp-big{width:160px;height:160px;flex:0 0 160px;image-rendering:pixelated;border:2px solid #000;border-radius:6px;background:#0b0816}.lp-steps{margin:0;padding-left:22px;font-size:16px;line-height:1.35}.lp-steps li{opacity:.7;margin:2px 0}.lp-steps li.now{opacity:1;color:#ffd166}' +
      '@media (max-width:520px){.lp-mirror{flex-direction:column;text-align:left}.lp-mirror .lp-big{width:200px;height:200px;flex-basis:auto}}';
    document.head.appendChild(s); }
  /* realistic preview: the pet's own sprite with just this look drawn by js/v2-looks.js */
  /* one card per look code: several earned copies of the same look are counted together */
  function grouped(V, w, ME) { var G = {}, out = []; V.ownedLooks(w, ME).forEach(function (L) { var g = G[L.code];
      if (!g) { g = G[L.code] = { code: L.code, kind: L.kind, id: L.id, name: L.name, type: L.type, cap: L.cap, on: [], n: 0, srcs: [] }; out.push(g); }
      g.n++; if (L.src) g.srcs.push(L.src); L.on.forEach(function (i) { if (g.on.indexOf(i) < 0) g.on.push(i); }); }); return out; }
  function copies(L) { return L.kind === 'flame' ? '' : L.n > 1 ? ' · ' + L.n + ' copies' : L.srcs.length ? ' · from #' + L.srcs[0] : ''; }
  /* Dec 28 2026 (tap robot: a filter press in the Rare Room froze 1.2 s at 4x CPU): each preview of a hybrid in gear drew the whole pet on the
   * page, several times over. The picture worker draws it now (R.petFramesThen), the card is painted when it comes back. Same pixels. */
  function draw(c, w, p, looks) { try { var R = window.V2Render, x = { looks: looks, noHunger: true }, put = function (fr) { if (fr && fr[0]) R.paint(c, fr[0]); };
      if (R.petFramesThen) R.petFramesThen(p, w, x, put); else put(R.petFrames(p, w, x)); } catch (e) { } }
  function preview(c, w, p, L) { draw(c, w, p, L ? [L] : []); }
  /* freeze-hunt (Nov 22 2026): My Looks drew every preview in one go each time the list changed (a 0.35 to 0.55 s freeze, measured, every few
   * seconds while a big wallet's pets were still arriving). Same previews, drawn a few at a time with a break for taps and scrolling in between. */
  var pq = [], pqT = 0;
  function pqDrain() { pqT = 0; var t0 = Date.now(); while (pq.length && Date.now() - t0 < 12) { var j = pq.shift(); if (j[0].isConnected) preview(j[0], j[1], j[2], j[3]); } if (pq.length) pqT = setTimeout(pqDrain, 0); }
  function previewSoon(c, w, p, L) { pq.push([c, w, p, L]); if (!pqT) pqT = setTimeout(pqDrain, 0); }
  function lookFx(L) { return { id: L.id, type: L.type, name: L.name, kind: L.kind }; }
  function gateText(w) { var V = window.V2Rules, b = tip(w) + 1; return V.lookPickOn(b) ? '' : NAMES.feature + ' opens at block ' + fmt(V.lookPickGate()) + ' (about ' + Math.max(1, V.lookPickGate() - b) + ' blocks from now). Until then, this is a sneak peek at the looks you own.'; }
  /* send(petId, ops, done) or send([{ id, ops }, ...], null, done): one confirm window for every burn (holo-foil-off, Dec 1 2026: "take it off
   * every pet" used to open one window per pet, stacked on top of each other). One pet:look burn per pet: the memo names one pet.
   * look-all-off (Dec 3 2026): an entry { all: CODE, n } is ONE pet:look:ALL:CODE:off burn that takes that look off all n pets (ACTIVATE_LOOK_ALL_BLOCK). */
  /* wallet audit (Dec 3 2026): from the safety-net block a refused game burn is Pantry credit, not community food */
  function netOn() { try { var R = window.V2Rules, S = window.V2Mock && V2Mock.state && V2Mock.state(); return !!(R && R.safetyNetOn && R.safetyNetOn(((S && S.tip) || 0) + 1)); } catch (e) { return false; } }
  function send(petId, ops, done) { var V = window.V2Rules, list = Array.isArray(petId) ? petId : [{ id: petId, ops: ops }], ME = me(), plans = [], nOps = 0, cards = 0;
    list.forEach(function (x) { if (x.all) { nOps += x.n; cards += x.n; plans.push(V.lookAllPlan(x.all)); return; } nOps += x.ops.length; cards++; plans = plans.concat(V.lookPlans(x.id, x.ops)); }); if (!plans.length) return;
    var head = list.length === 1 && !list[0].all ? 'card #' + list[0].id : cards + ' cards';
    var m = document.createElement('div'); m.className = 'qs-modal lp-modal'; m.innerHTML = '<div role="dialog" aria-modal="true"><h3>🃏 ' + esc(NAMES.feature) + ' for ' + head + '</h3><p class="small">' + nOps + ' card change' + (nOps === 1 ? '' : 's') + ' in ' + plans.length + ' burn' + (plans.length === 1 ? '' : 's') + ' of <b>' + Number(plans[0].amount).toLocaleString('en-US', { maximumFractionDigits: 8 }) + ' XCPETS</b> each:</p>' +
      plans.map(function (pl) { return '<p class="small"><code>' + esc(pl.tag) + '</code></p>'; }).join('') + '<p class="small muted">The game reads each burn from the chain. A change that fails its check when it confirms is skipped; if every change in a burn fails, ' + (netOn() ? 'that burn\'s XCPETS go into your Pantry to feed your pets.' : 'that burn becomes community food.') + '</p><div data-nfee="' + plans.length + '"></div><p><button class="q" data-x>' + NAMES.cancel + '</button> <button class="btn" data-go>✨ ' + NAMES.send + '</button></p></div>';
    document.body.appendChild(m); if (window.WalletLook) WalletLook.on(m.firstChild, { place: 'rare' }); if (window.V2Wallet && V2Wallet.mountFeeSlots) V2Wallet.mountFeeSlots(m); m.onclick = function (e) { if (e.target === m) m.remove(); }; m.querySelector('[data-x]').onclick = function () { m.remove(); };
    m.querySelector('[data-go]').onclick = function () { m.remove(); if (!window.V2Wallet || !ME) { alert('Connect the owner wallet first.'); return; }
      var run = function () { plans.reduce(function (pr, pl) { return pr.then(function () { return window.V2Wallet.send(pl, ME); }); }, Promise.resolve()).then(function () { try { if (V2Wallet.feeBatchEnd) V2Wallet.feeBatchEnd(); } catch (e) { } if (done) done(true); }, function (e) { try { if (V2Wallet.feeBatchEnd) V2Wallet.feeBatchEnd(); } catch (x) { } if (done) done(false, e); }); };
      if (V2Wallet.feeBatchBegin) V2Wallet.feeBatchBegin(true).then(run, run); else run(); }; return m; }
  /* panel(el, w, p, ME): every look the wallet owns, previewed on pet p, each with an on/off toggle; changes are batched */
  function panel(el, w, p, ME, opt) { var V = window.V2Rules; opt = opt || {}; css();
    var owned = grouped(V, w, ME), st = el.__lp && el.__lp.pid === p.id ? el.__lp : (el.__lp = { pid: p.id, want: {} });
    var isOn = function (L) { return L.on.indexOf(p.id) >= 0; }, want = function (L) { return st.want[L.code] == null ? isOn(L) : st.want[L.code]; };
    var ops = owned.filter(function (L) { return want(L) !== isOn(L); }).map(function (L) { return { code: L.code, on: want(L) }; });
    var where = function (L) { return L.on.length ? 'on ' + L.on.map(function (i) { return '#' + i; }).join(', ') : 'not on a pet'; };
    /* flex-mirror (owner Nov 23 2026: make forging clear and visual, display only): the Rare Room station shows a big mirror of the pet wearing
     * every look you have switched on (before you send), and the three steps in plain words */
    var mirror = opt.id === 'lpStation' && owned.length ? '<div class="lp-mirror"><canvas width="32" height="32" class="lp-big" aria-label="Card #' + p.id + ' with the looks you picked"></canvas><ol class="lp-steps">' +
      '<li' + (ops.length ? '' : ' class="now"') + '><b>Pick a pet</b> above.</li><li' + (ops.length ? '' : ' class="now"') + '><b>Tap ' + esc(NAMES.wear) + '</b> or <b>' + esc(NAMES.off) + '</b> on a look below. The mirror shows it at once, nothing is sent yet.</li>' +
      '<li' + (ops.length ? ' class="now"' : '') + '><b>' + esc(NAMES.send) + '</b>: ' + (ops.length ? ops.length + ' change' + (ops.length === 1 ? '' : 's') + ' ready, one burn per 6 changes.' : 'when it looks right.') + '</li></ol></div>' : '';
    var h = '<div class="lp" id="' + (opt.id || '') + '"><h3>🃏 ' + esc(NAMES.panel) + ' · card #' + p.id + ' ' + esc(p.name || '') + '</h3>' + (gateText(w) ? '<p class="lp-note">' + esc(gateText(w)) + '</p>' : '') + mirror +
      (owned.length ? '<div class="lp-grid">' + owned.map(function (L, i) { var on = want(L), cap = L.kind === 'flame' ? (L.cap ? ' · up to ' + L.cap + ' pet' + (L.cap === 1 ? '' : 's') : '') : L.n > 1 ? ' · one pet each' : '';
        var hint = !on || isOn(L) ? '' : L.kind === 'flame' ? (L.cap && L.on.length >= L.cap ? (L.cap === 1 ? 'moves here from #' + L.on[0] : 'already on ' + L.cap + ' pets; take it off one first') : '') : (L.on.length >= L.n ? 'moves here from #' + L.on[0] : '');
        return '<div class="lp-card' + (on ? ' on' : '') + (on !== isOn(L) ? ' chg' : '') + '"><canvas width="32" height="32" data-i="' + i + '"></canvas><b title="' + esc(KIND[L.kind] + copies(L) + cap) + '">' + esc(L.name) + '</b><small class="lp-st">' + (isOn(L) ? '✓ On this pet' : L.on.length ? 'On #' + L.on[0] + (L.on.length > 1 ? ' +' + (L.on.length - 1) : '') : 'Free to use') + '</small>' + /* one plain status line (Nov 26 2026); kind and limits sit in the name's hover */
          (hint ? '<small style="color:#7CFF6B">' + esc(hint) + '</small>' : '') + '<button type="button" class="lp-tg" data-code="' + L.code + '" aria-pressed="' + on + '">' + (on ? NAMES.off : NAMES.wear) + '</button>' +
          (L.on.length > 1 ? '<button type="button" class="q lp-alloff" data-alloff="' + L.code + '"' + (V.lookPickOn(tip(w) + 1) ? '' : ' disabled') + '>' + NAMES.off + ' all ' + L.on.length + '</button>' : '') + '</div>'; }).join('') /* holo-foil-off: one window for every pet a look is on (one burn each) */ + '</div>'
        : '<p class="lp-note">Your closet is empty. Burn for flame looks, go questing, or earn looks with your pets to decorate this card.</p>') +
      '<div class="lp-bar"><button type="button" class="btn" data-send' + (ops.length && V.lookPickOn(tip(w) + 1) ? '' : ' disabled') + '>' + (!ops.length ? '✨ Try a look on first' : (opt.id === 'lpStation' ? '✨ ' + esc(NAMES.send) + ': ' : 'Send ') + ops.length + ' card change' + (ops.length === 1 ? '' : 's')) + (ops.length ? ' (' + V.lookPlans(p.id, ops).length + ' burn' + (V.lookPlans(p.id, ops).length === 1 ? '' : 's') + ')' : '') + '</button>' +
      (ops.length ? '<button type="button" class="q" data-reset>' + NAMES.undo + '</button>' : '') + '<span class="small muted">One look per spot on each pet (head, back, skin, foil, aura): forging a new one on takes off the old one in that spot.</span></div></div>';
    var was = el.querySelector('canvas.lp-big'); if (was && was.getAttribute('data-pet') !== String(p.id)) was = null;
    el.innerHTML = h;
    var big = el.querySelector('canvas.lp-big'); if (big) { big.setAttribute('data-pet', p.id);
      if (was) try { big.width = was.width; big.height = was.height; big.getContext('2d').drawImage(was, 0, 0); } catch (e) { } /* the mirror keeps the last picture until the new one is drawn */
      draw(big, w, p, owned.filter(want).map(lookFx)); }
    /* card previews through the same few-at-a-time queue as My Looks (Nov 27 2026: drawn in one go they froze the Rare Room 1-2 s) */
    el.querySelectorAll('canvas[data-i]').forEach(function (c) { previewSoon(c, w, p, lookFx(owned[+c.dataset.i])); });
    el.querySelectorAll('.lp-tg').forEach(function (b) { b.onclick = function () { var L = owned.filter(function (x) { return x.code === b.dataset.code; })[0]; st.want[L.code] = !want(L); panel(el, w, p, ME, opt); }; });
    var r = el.querySelector('[data-reset]'); if (r) r.onclick = function () { st.want = {}; panel(el, w, p, ME, opt); };
    el.querySelectorAll('[data-alloff]').forEach(function (b) { b.onclick = function () { var L = owned.filter(function (x) { return x.code === b.dataset.alloff; })[0]; if (L) send(offAll(L, w)); }; });
    el.querySelector('[data-send]').onclick = function () { send(p.id, ops, function (ok) { if (ok) { st.want = {}; } }); };
    return { owned: owned.length, ops: ops }; }
  /* one-tap move row for My Looks: a pet menu (pets this look is not on) + Move, and Off when it is on a pet */
  function moveRow(w, ME, L, i) { var V = window.V2Rules, open = V.lookPickOn(tip(w) + 1), pets = V2Own.ownerPets(w, ME).filter(function (q) { return V2Own.isLiving(q, ME) && L.on.indexOf(q.id) < 0; }).sort(function (a, b) { return a.id - b.id; });
    if (!pets.length && !L.on.length) return '';
    var full = L.kind === 'flame' && L.cap > 1 && L.on.length >= L.cap;
    /* label only: the burn really moves the look only when it is on as many pets as it can be (flame limit 1, or every copy placed); otherwise it goes on as well */
    var moves = L.on.length > 0 && (L.kind === 'flame' ? !(L.cap > 1) : L.on.length >= L.n);
    return '<span class="lp-mv">' + (pets.length ? '<xc-select data-mvs="' + i + '" aria-label="Pick a pet for ' + esc(L.name) + '">' + pets.slice(0, 300).map(function (q) { return '<option value="' + q.id + '">#' + q.id + (q.name ? ' ' + esc(q.name) : '') + '</option>'; }).join('') + '</xc-select> <button type="button" class="lp-tg" data-mv="' + i + '"' + (open && !full ? '' : ' disabled') + '>' + (moves ? NAMES.move : NAMES.wear) + '</button>' : '') +
      (L.on.length ? ' <button type="button" class="lp-tg" data-off="' + i + '"' + (open ? '' : ' disabled') + '>' + NAMES.off + '</button>' : '') + (full ? ' <small class="muted">on ' + L.cap + ' pets: take it off one first</small>' : '') + '</span>'; }
  /* My Looks list: each owned look and where it is now */
  function myLooks(el, w, ME) { var V = window.V2Rules; css(); var owned = grouped(V, w, ME);
    el.innerHTML = '<details class="lp shop-fold" open><summary><b>🃏 ' + esc(NAMES.list) + ' (' + owned.length + ')</b> · who is wearing what</summary>' + (gateText(w) ? '<p class="lp-note">' + esc(gateText(w)) + '</p>' : '') +
      (owned.length ? '<ul class="lp-list">' + owned.map(function (L, i) { return '<li><canvas width="32" height="32" data-i="' + i + '"></canvas><span><b style="color:#ffd166">' + esc(L.name) + '</b> <small class="muted">' + KIND[L.kind] + copies(L) + '</small><br>' +
        (L.on.length ? 'On ' + L.on.slice(0, 6).map(function (id) { var q = w.byId[id]; return '<a href="pet.html?id=' + id + '#looks">#' + id + (q && q.name ? ' ' + esc(q.name) : '') + '</a>'; }).join(', ') + (L.on.length > 6 ? ' and ' + (L.on.length - 6) + ' more' : '') : '<span class="muted">Not on a card yet</span>') + (L.kind === 'flame' && L.cap ? ' <small class="muted">(up to ' + L.cap + ' pets)</small>' : '') + '<br>' + moveRow(w, ME, L, i) + '</span></li>'; }).join('') + '</ul>' +
        '<p class="lp-note">Pick a pet and tap ' + NAMES.wear + ' or ' + NAMES.move + ' (one burn). ' + NAMES.move + ' shows when the look is already on as many pets as it can be, so it comes off a pet it is on now. ' + NAMES.off + ' takes it off every card it is on (one burn per card). For several changes at once use a pet\'s ' + NAMES.panel + ' or the ' + NAMES.station + ' in The Rare Room.</p>' : '<p class="lp-note">No looks yet. Go earn some!</p>') + '</details>';
    el.querySelectorAll('[data-mv]').forEach(function (b) { b.onclick = function () { var L = owned[+b.dataset.mv], sel = el.querySelector('xc-select[data-mvs="' + b.dataset.mv + '"]'), to = sel && +sel.value; if (!to) return; send(to, [{ code: L.code, on: true }]); }; });
    el.querySelectorAll('[data-off]').forEach(function (b) { b.onclick = function () { var L = owned[+b.dataset.off]; send(offAll(L, w)); }; }); /* one window for every card it is on */
    var first = null; el.querySelectorAll('canvas[data-i]').forEach(function (c) { var L = owned[+c.dataset.i], p = w.byId[L.on[0]] || first || (first = V2Own.ownerPets(w, ME).filter(function (q) { return V2Own.isLiving(q, ME); })[0]); if (p) previewSoon(c, w, p, lookFx(L)); }); }
  /* shownLooks() asks copyList() to sort every look copy in the world. Doing that inside a sort of every living pet
   * (about 9k for the owner wallet, each comparison sorting the copies again) was one long task of tens of seconds
   * and Chrome's "Page Unresponsive" on the Rare Room: the room had already painted, so it showed up when you
   * clicked Dress, and again every time you left and came back. One pass, same pet: most looks, then Pet Score, then lowest #. */
  function flameType(id) { var V = window.V2Rules, T = V && V.FLAME_TIERS || [], i, j, L; for (i = 0; i < T.length; i++) { L = T[i].looks || []; for (j = 0; j < L.length; j++) if (L[j].id === id) return L[j].type; } return null; }
  function looksOn(w, live) { var V = window.V2Rules, n = {}, i, p, types, t, arr, j, c, buckets, C, k;
    for (i = 0; i < live.length; i++) n[live[i].id] = 0;
    if (!V) return n;
    if (w.lookCopies) { buckets = {}; C = w.lookCopies; for (k in C) { c = C[k]; if (c && c.at != null && n[c.at] != null) (buckets[c.at] = buckets[c.at] || []).push(c); }
      for (i = 0; i < live.length; i++) { p = live[i]; types = {}; arr = p.flameLooks || [];
        for (j = 0; j < arr.length; j++) { t = flameType(arr[j]); if (t && !types[t]) { types[t] = 1; n[p.id]++; } }
        arr = buckets[p.id] || []; for (j = 0; j < arr.length; j++) { c = arr[j]; if (c.holder !== p.owner) continue; t = V.lookDef ? (V.lookDef(c.kind, c.id) || {}).type : null; if (t && !types[t]) { types[t] = 1; n[p.id]++; } } }
      return n; }
    var codes = V.QUEST_CODES || [], Q = V.QUESTS || {};
    for (i = 0; i < live.length; i++) { p = live[i]; types = {}; arr = p.flameLooks || [];
      for (j = 0; j < arr.length; j++) { t = flameType(arr[j]); if (t && !types[t]) { types[t] = 1; n[p.id]++; } }
      arr = p.questLooks || []; for (j = 0; j < arr.length; j++) for (var ci = 0; ci < codes.length; ci++) { var L2 = Q[codes[ci]] && Q[codes[ci]].look; if (L2 && L2.id === arr[j] && !types[L2.type]) { types[L2.type] = 1; n[p.id]++; } }
      if (V.earnedLooks) { var E = V.earnedLooks(p); for (j = 0; j < E.length; j++) if (E[j] && E[j].type && !types[E[j].type]) { types[E[j].type] = 1; n[p.id]++; } } }
    return n; }
  function startPet(w, live) { var counts = looksOn(w, live), PS = window.PetScore, best = live[0], bn = -1, bs = -1, i, p, s, c;
    for (i = 0; i < live.length; i++) { p = live[i]; c = counts[p.id] || 0; s = PS && PS.of ? ((PS.of(w, p) || {}).score || 0) : 0;
      if (c > bn || (c === bn && s > bs) || (c === bn && s === bs && p.id < best.id)) { best = p; bn = c; bs = s; } }
    return best.id; }
  /* flexLink (Nov 26 2026, Jake: the Flex Forge "shouldn't be on the pet pages"): the pet page keeps one small row that says which looks this pet
   * wears and opens the Rare Room's Flex door on this pet. Forging itself happens only in the Rare Room. */
  function flexLink(el, w, p, ME) { var V = window.V2Rules; css(); var owned = grouped(V, w, ME), on = owned.filter(function (L) { return L.on.indexOf(p.id) >= 0; }), open = V.lookPickOn(tip(w) + 1);
    /* holo-foil-off (Dec 1 2026, Arvik: "can't get the holo foil off my viking crew"): tying a pet to a pet token earns the Holo foil look and it goes
     * straight on that pet, so a player who tokenizes every new hatch sees foil "from hatch". The only way off was Rare Room > FLEX > pick the pet >
     * Take off, and nothing said where the foil came from. Now each look this pet wears says where it came from and has its own Take off (one burn). */
    el.innerHTML = '<div class="lp lp-link" id="looks"><span class="lp-lk-t">🃏 <b>' + esc(NAMES.feature) + '</b> · ' + (on.length ? 'wearing ' + on.map(function (L) { return esc(L.name); }).join(', ') : owned.length ? 'no looks on this card yet' : 'decorate this card with looks you earn') + '</span>' +
      '<a class="btn lp-lk-go" href="rare-room.html#flex-' + p.id + '">Flex this pet →</a>' +
      (on.length ? '<ul class="lp-worn">' + on.map(function (L, i) { var why = lookWhy(w, p, L);
        return '<li><span><b>' + esc(L.name) + '</b>' + (why ? ' <small class="muted">' + esc(why) + '</small>' : '') + '</span> <span><button type="button" class="lp-tg" data-woff="' + i + '"' + (open ? '' : ' disabled') + '>' + NAMES.off + '</button>' +
          (L.on.length > 1 && L.kind !== 'flame' && V.lookAllOn && V.lookAllOn(tip(w) + 1) ? ' <button type="button" class="q lp-alloff" data-wall="' + i + '">' + NAMES.off + ' all ' + L.on.length + ' (1 burn)</button>' : '') + '</span></li>'; }).join('') + '</ul>' +
        '<p class="lp-note">' + NAMES.off + ' sends one small burn. The look stays yours: put it back on, or on another pet, in the Flex Forge.</p>' : '') + '</div>';
    el.querySelectorAll('[data-woff]').forEach(function (b) { b.onclick = function () { var L = on[+b.dataset.woff]; send(p.id, [{ code: L.code, on: false }]); }; });
    el.querySelectorAll('[data-wall]').forEach(function (b) { b.onclick = function () { send(offAll(on[+b.dataset.wall], w)); }; }); /* look-all-off: every pet wearing it, one burn */ }
  /* lookWhy(w, p, L): where a look on pet p came from, in plain words (display only) */
  function lookWhy(w, p, L) { if (L.kind === 'flame') return 'flame look: from XCPETS this wallet burned';
    if (L.kind === 'quest') return 'quest look';
    var src = L.srcs.filter(function (id) { var c = w.lookCopies && w.lookCopies['earn:' + L.id + ':' + id]; return c ? c.at === p.id : id === p.id; })[0] || p.id, sp = w.byId[src];
    var lg = sp && sp.earn && sp.earn.log ? sp.earn.log.filter(function (x) { return x.look === L.id; })[0] : null;
    var why = lg && lg.why ? lg.why : L.id === 'holo-foil' ? 'tied to a pet token (Proof of Pet)' : 'earned';
    return 'earned' + (src !== p.id ? ' by #' + src : '') + ': ' + why; }
  /* offAll(L, w): every pet this look is on, as one send() list. From ACTIVATE_LOOK_ALL_BLOCK a quest / earned look on 2+ pets goes as ONE burn
   * (pet:look:ALL:CODE:off); flame looks, and the time before the gate, one burn per pet. */
  function offAll(L, w) { var V = window.V2Rules; if (L.kind !== 'flame' && L.on.length > 1 && V && V.lookAllOn && V.lookAllOn(tip(w) + 1)) return [{ all: L.code, n: L.on.length }];
    return L.on.map(function (pid) { return { id: pid, ops: [{ code: L.code, on: false }] }; }); }
  /* Rare Room Looks station: pick one of your pets (shared picker + sort menu), then the panel for it */
  function station(el, w, ME) { css(); if (!el.__st) el.__st = { pid: 0 }; var S = el.__st, live = V2Own.living(w, ME);
    if (!S.pid && live[0]) S.pid = startPet(w, live); /* start on the pet already wearing the most looks, then the best Pet Score */
    /* flex-from-pet (Nov 26 2026, Jake: the Forge "shouldn't be on the pet pages"): a pet page's "Flex this pet" opens rare-room.html#flex-ID on that pet */
    var hm = /^#flex-(\d+)$/.exec(location.hash || ''); if (hm && S.hash !== hm[0]) { S.hash = hm[0]; var hp = w.byId[+hm[1]]; if (hp && live.indexOf(hp) >= 0) S.pid = hp.id; }
    el.innerHTML = '<h2 class="sec" data-ico="gear">🃏 ' + esc(NAMES.station) + '</h2><p class="small muted">Pick a pet, then decorate its card with any look you own. All its changes go out together (up to 6 changes per burn).</p><div id="lpPick"></div><div id="lpBody"></div>';
    if (window.V2Picker) V2Picker.mount($('lpPick'), { id: 'looks', w: w, me: ME, noWho: true, dir: true, sorts: ['score', 'rarity', 'power', 'newest'], selected: S.pid,
      records: function () { var chip = V2Picker.petChip(w); return live.map(function (p) { return { key: p.id, pets: [p], newest: p.hatchBlock || p.id, html: function (r, so) { return '<canvas class="lp-pkspr" width="32" height="32" data-spr="' + r.key + '" aria-hidden="true"></canvas>' + chip(r, so); } }; }); },
      after: function (box) { box.querySelectorAll('canvas[data-spr]').forEach(function (c) { var q = w.byId[+c.getAttribute('data-spr')]; if (q) previewSoon(c, w, q, null); }); }, /* pick a pet by its picture, not its number */
      onPick: function (r) { S.pid = r.key; station(el, w, ME); } });
    var p = w.byId[S.pid]; if (p) panel($('lpBody'), w, p, ME, { id: 'lpStation' }); else $('lpBody').innerHTML = '<p class="lp-note">No living pets to dress up in this wallet.</p>'; }
  var keys = {}, olMemo = { w: null, me: null, tip: null, s: '' };
  /* playfreeze-1113: the change key only moves when the world object, tip or wallet does */
  /* tap-robot-1203: a page that swaps in a rebuilt world at the same tip (fast load finishing, a sync) made this walk every pet in the game once per
   * flame look again (345 ms in a Breed tap for gmoney). Same tip, same wallet, same number of own pets and look copies = same looks. */
  /* Dec 6 2026 (Motel, 100k wallet): this tick asked V2Own.ownerPets (a fresh copy of the whole wallet) every few seconds just for its length,
   * ~190 ms at phone speed inside a pair pick. V2Own.stamp(w, ME) changes whenever the wallet's pets can, so the same stamp = the same looks. */
  function ownedSig(V, w, ME) { if (!ME) return ''; var st = window.V2Own && V2Own.stamp ? V2Own.stamp(w, ME) : ''; if (st && olMemo.st === st && olMemo.me === ME && olMemo.tip === w.tip) return olMemo.s;
    var n = window.V2Own && V2Own.ownerPets ? V2Own.ownerPets(w, ME).length : -1, lc = w.lookCopies ? Object.keys(w.lookCopies).length : -1;
    if ((olMemo.w === w || (n >= 0 && olMemo.n === n && olMemo.lc === lc)) && olMemo.me === ME && olMemo.tip === w.tip) return olMemo.s; var s = V.ownedLooks(w, ME).map(function (L) { return L.code + L.on.join('.'); }).join(); olMemo = { w: w, me: ME, tip: w.tip, n: n, lc: lc, s: s, st: st }; return s; }
  function tick() { var V = window.V2Rules, w = world(), ME = me(); if (!V || !V.ownedLooks || !w || !w.byId) return;
    var k = [w.tip, ME, w.lookCopies ? Object.keys(w.lookCopies).length : 0, !!window.V2Looks, ownedSig(V, w, ME)].join('|'), page = document.body.getAttribute('data-split'), id = Number(new URLSearchParams(location.search).get('id'));
    if (/pet\.html/.test(location.pathname) && id) { var p = w.byId[id], anchor = $('questCard') || $('starveWarn') || $('facts'), el = $('lookPanel');
      if (!p || !ME || p.owner !== ME || p.dead || p.released) { if (el) el.remove(); }
      else if (anchor && keys.pet !== k + id) { keys.pet = k + id; if (!el) { el = document.createElement('section'); el.id = 'lookPanel'; el.className = 'panel'; anchor.parentNode.insertBefore(el, anchor.nextSibling); } flexLink(el, w, p, ME); } }
    /* mypets-calm (owner Nov 23 2026: Flex Forge "never worked very intuitively or belonged here"): the My Flex list is no longer drawn under My Pets;
     * looks are put on and taken off in The Rare Room's Flex Forge Station (My Pets ⚙️ More links there). The old list code stays for MYFLEX_ON_PLAY = true. */
    var oldMl = $('myLooks'); if (oldMl && page === 'play' && !window.MYFLEX_ON_PLAY) oldMl.remove();
    var pp = $('petsPanel'); if (pp && ME && page === 'play' && window.MYFLEX_ON_PLAY && keys.my !== k) { keys.my = k; var ml = $('myLooks'); if (!ml) { ml = document.createElement('div'); ml.id = 'myLooks'; pp.appendChild(ml); } /* below the pet list (owner 2026-10-27: pets first) */ myLooks(ml, w, ME); }
    var inv = $('invPanel'); if (inv && ME && page === 'rare' && keys.rr !== k) { keys.rr = k; var s = $('lookStation'); if (!s) { s = document.createElement('section'); s.id = 'lookStation'; s.className = 'panel shop8 split-keep'; inv.parentNode.insertBefore(s, inv.nextSibling); } station(s, w, ME); } }
  if (typeof document !== 'undefined') { setInterval(tick, 3000); if (document.readyState !== 'loading') setTimeout(tick, 600); else document.addEventListener('DOMContentLoaded', function () { setTimeout(tick, 600); }); }
  window.V2LookPicker = { panel: panel, myLooks: myLooks, station: station, flexLink: flexLink, lookWhy: lookWhy, offAll: offAll, send: send, looksOn: looksOn, startPet: startPet, tick: function () { keys = {}; tick(); } };
})();
