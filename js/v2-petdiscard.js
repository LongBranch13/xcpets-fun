/* Per-pet discard (2026-10-14, v2). A small 🗑️ button in the bottom-right of each living pet card on play.html.
 * Click -> confirm -> the SAME free local Discard as 'Discard all Commons' (hidden in this browser, Undo toast, restorable). No burn, nothing signed.
 * One capture-phase listener on #pets (event delegation, fine for 2,000 pets); it stops propagation so the card's selection/detail never toggles.
 * Buttons are added to cards as they are rendered (chunked) by one MutationObserver on #pets. */
(function () {
  'use strict';
  /* discard-words (Dec 3 2026, My Pets audit): every discard prompt said "free, only hidden in this browser, no burn", written before the owner's
   * Nov 22 2026 decision that Discard is permanent (one tiny on-chain pet:hd burn is offered right after). dw() is the one sentence for every
   * discard prompt (cards, Discard selected, Discard never fed, the pet pop-up and the pet page); the old words only while on-chain discard is off. */
  function hdOn() { try { var V = window.V2Rules, M = window.V2Mock, S = M && M.state && M.state(); return !!(V && V.hdOn && V.hdOn(((S && S.tip) || 0) + 1)); } catch (e) { return false; } }
  function dw(short) { return hdOn() ? (short ? 'Discard: one tiny burn (1 dander) makes it permanent' : 'Discard: hidden at once, then one tiny on-chain burn (1 dander plus the Bitcoin fee, however many pets) makes it permanent on every device. Cancel the burn and it stays only in this browser. Add back any time. Starred pets are never discarded.')
    : 'Discard: free, only hidden in this browser, Undo anytime, no burn. Starred pets are never discarded.'; }
  var CLS = 'pet-discard', DW = dw(), RW = 'Release: on-chain burn, permanent, you sign it in your wallet.', RC = 'pet-release', RT = 'Release: on-chain burn, permanent, signed in your wallet';
  function addBtn(d) {
    if (!d || !d.classList || !d.classList.contains('card') || !d.dataset || !d.dataset.pid || d.classList.contains('dead') || d.classList.contains('shell') /* on-screen cards: the real card gets it when it replaces the shell */ || d.querySelector('.' + CLS)) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = CLS; b.dataset.discard = d.dataset.pid; b.title = dw();
    b.setAttribute('aria-label', 'Discard #' + d.dataset.pid); b.textContent = '🗑️'; d.appendChild(b);
    if ((window.V2Rules && V2Rules.retiredUI && window.V2UI && V2UI.world && V2Rules.retiredUI(V2UI.world()))) return; /* pet:rel retired at ACTIVATE_RETIRE_TAGS_BLOCK: Discard only */
    var r = document.createElement('button'); r.type = 'button'; r.className = RC; r.dataset.release = d.dataset.pid; r.title = RT; r.setAttribute('aria-label', 'Release #' + d.dataset.pid + ' (on-chain burn)'); r.textContent = '🔥 Release'; d.appendChild(r);
  }
  function sLine(ids, w) { try { w = w || (window.V2UI && V2UI.world ? V2UI.world() : null); return window.V2SacGuard && V2SacGuard.seasonLine && w ? V2SacGuard.seasonLine(w, ids) : ''; } catch (e) { return ''; } } /* season pets named in the confirm (Dec 7 2026) */
  /* ask(o): the ONE discard confirm text (Dec 15 2026: 'Discard selected' grew to 630+ characters with the season warning, said 'starred pets are never
   * discarded' twice and failed the play robot's dialog-wall check). Every discard confirm (pet card 🗑️, Discard selected, the pet pop-up) builds its
   * words here: what goes, the starred pets skipped, where they go and the burn in one line, one season line for the pets that really go.
   * o = { what: 'pet #12' | '3 selected pets', ids: [ids that go], starred: [skipped ids], idList(ids)->text, world } */
  function ask(o) { var ids = o.ids || [], kk = o.starred || [], L = o.idList || function (a) { return '#' + a.join(', #'); }, n = ids.length;
    return 'Discard ' + o.what + '?' + (n > 1 ? ' (' + L(ids) + ')' : '') + (kk.length ? '\nSkipped: ' + kk.length.toLocaleString('en-US') + ' starred (' + L(kk) + ').' : '') +
      '\n\n' + (n > 1 ? 'They go' : 'It goes') + ' to the Discard pile at the bottom of My Pets. ' + (hdOn() ? 'One tiny burn (1 dander + the Bitcoin fee) makes it permanent; add back any time.' : 'Free, only in this browser; add back any time.') + sLine(ids, o.world); }
  function onClick(e, D) {
    var t = e.target, rb = t && t.closest ? t.closest('.' + RC) : null;
    if (rb) { e.stopPropagation(); e.preventDefault(); var rid = Number(rb.dataset.release); if (!rid || (window.V2Rules && V2Rules.retiredUI && window.V2UI && V2UI.world && V2Rules.retiredUI(V2UI.world()))) return;  /* the existing single-pet release path: same plans + burn confirmation as 'Release selected' */
      D.confirmPlans('Release #' + rid + ' (on-chain burn, permanent)', window.V2Rules.releaseBatches([rid])); return; }
    var b = t && t.closest ? t.closest('.' + CLS) : null; if (!b) return;
    e.stopPropagation(); e.preventDefault();
    var id = Number(b.dataset.discard); if (!id) return;
    if (D.isKept && D.isKept(id)) { D.discardIds([id]); return; } /* starred: discardIds skips it and says why (never discarded) */
    if (!window.confirm(ask({ what: 'pet #' + id, ids: [id] }))) return;
    D.discardIds([id]);
  }
  function init() {
    var D = window.__demo, box = document.getElementById('pets'); if (!D || !box || box.__petDiscard) return; box.__petDiscard = true;
    var st = document.createElement('style');
    st.textContent = '#pets .pet.card{position:relative}#pets .' + CLS + '{position:absolute;right:4px;bottom:4px;padding:1px 4px;font-size:12px;line-height:1;min-width:0;cursor:pointer;opacity:.7;background:transparent;border:1px solid rgba(255,255,255,.25);border-radius:4px}#pets .' + CLS + ':hover,#pets .' + CLS + ':focus{opacity:1}#pets .pet.card{padding-bottom:26px}#pets .' + RC + '{position:absolute;left:4px;bottom:4px;padding:1px 6px;font-size:11px;line-height:1.3;min-width:0;cursor:pointer;background:rgba(255,90,40,.12);border:1px solid rgba(255,120,60,.55);border-radius:4px;color:inherit}';
    document.head.appendChild(st);
    var rel = document.getElementById('bulkAnchor');  /* anchor for the bulk Discard buttons (Release is still a game action: owner decision 2026-10-19, the per-pet Release button stays; pet:rel replay untouched) */
    /* '🗑️ Discard selected' (bulk): confirm with the count -> the same free local discard (Undo toast) -> selection cleared. Disabled with 0 selected. */
    if (rel && !document.getElementById('bDiscSel')) { var ds = document.createElement('button'); ds.type = 'button'; ds.className = 'q'; ds.id = 'bDiscSel'; ds.textContent = '🗑️ Discard selected'; ds.title = dw();
      var hn = document.getElementById('relHint'); rel.parentNode.insertBefore(ds, (hn || rel).nextSibling);
      /* one-selected-set (Dec 7 2026): the button counts and discards the one selected set (V2UI.pickIds: checked, living, not already discarded,
       * only the shown ones while species are ticked), the same pets the Select bar counts. It used to take every raw tick. */
      var picked = function () { return D.pickIds ? D.pickIds() : D.S().sel.slice(); };
      var upd = function () { var n = picked().length; ds.disabled = !n; ds.textContent = '🗑️ Discard selected' + (n ? ' (' + n + ')' : ''); };
      ds.onclick = function () { var ids = picked(); if (!ids.length) return; var n = ids.length;
        var kk = D.isKept ? ids.filter(D.isKept) : [], go = n - kk.length; if (!go) { D.discardIds(ids); return; } /* favorite-star-restore: starred pets skipped (as before 8ef7007) */
        if (!window.confirm(ask({ what: go.toLocaleString('en-US') + ' selected pet' + (go > 1 ? 's' : ''), ids: ids.filter(function (id) { return kk.indexOf(id) < 0; }), starred: kk, idList: D.idList }))) return;
        D.discardIds(ids); var S = D.S(), gone = new Set(ids.map(Number)); S.sel = S.sel.filter(function (id) { return !gone.has(Number(id)); }); D.selUi(); upd(); }; /* only the pets it acted on leave the selection */
      var sc = document.getElementById('selCount'); if (sc && window.MutationObserver) new MutationObserver(upd).observe(sc, { childList: true, characterData: true, subtree: true }); upd();
      window.V2PetDiscard && (window.V2PetDiscard.updDiscSel = upd); }
    box.addEventListener('click', function (e) { onClick(e, D); }, true);
    box.querySelectorAll('.pet.card[data-pid]:not(.shell)').forEach(addBtn);
    if (window.MutationObserver) new MutationObserver(function (ms) { ms.forEach(function (m) { for (var i = 0; i < m.addedNodes.length; i++) addBtn(m.addedNodes[i]); }); }).observe(box, { childList: true });
  }
  window.V2PetDiscard = { DW: DW, dw: dw, ask: ask, RW: RW, init: init, addBtn: addBtn, onClick: onClick };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
