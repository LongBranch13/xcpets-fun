/* Event backdrops on the pet page (Dec 5 2026, Evan's idea, Jake chose "On-chain, everyone sees it").
 * A pet that was alive during a big moment (V2Rules.BACKDROPS: Doom Week, Pause Survivor, Halloween '26, Kekmas S1) earns that moment's backdrop.
 * This row lists them for the owner, previews each on the pet, and sends pet:bg:ID:CODE (or :off) with the smallest burn (V2Rules.backdropPlan)
 * through the normal wallet send (signGate checks it like every burn). The picture itself is drawn by V2Bg.backdrop inside V2Render.petFrames.
 * Shows nothing before ACTIVATE_BACKDROP_BLOCK. UI only. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function M() { return window.V2Mock; }
  function world() { try { return M() && M().world && M().world(); } catch (e) { return null; } }
  function tip(w) { try { return (M().state && M().state().tip) || w.tip; } catch (e) { return w && w.tip; } }
  function me() { return M() && M().ME; }
  function fmt(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 8 }); }
  var cssDone = false;
  function css() { if (cssDone) return; cssDone = true; var s = document.createElement('style');
    s.textContent = '#bdPanel .bd-row{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}#bdPanel .bd-c{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:88px;padding:6px;border:2px solid #2a3a2e;border-radius:8px;background:#1a1530;color:inherit;font:inherit;font-size:12px;cursor:pointer}' +
      '#bdPanel .bd-c.on{border-color:#ffd23f;background:#2a2140}#bdPanel .bd-c[disabled]{cursor:default}#bdPanel .bd-c[disabled]:not(.on){opacity:.45}#bdPanel .bd-c canvas{width:64px;height:64px;image-rendering:pixelated}#bdPanel .bd-note{font-size:12px;opacity:.85;margin:4px 0 0}' +
      '.bd-modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;overflow:auto;z-index:9999}.bd-modal>div{margin:auto;background:#1a1530;border:3px solid #000;border-radius:10px;padding:16px;max-width:420px;color:#e8f5ec}';
    document.head.appendChild(s); }
  /* rows(V, p, b): every backdrop with whether this pet has it */
  function rows(V, p, b) { return V.BACKDROP_CODES.map(function (c) { var D = V.BACKDROPS[c]; return { code: c, name: D.name, earned: V.backdropEarned(p, c, b), open: b >= D.from, from: D.from }; }); }
  function preview(cv, w, p, code) { try { var R = window.V2Render; if (!R || !R.petFrames) return; var fr = R.petFrames(Object.assign({}, p, { bg: code || null }), w), f = fr && fr[0]; if (!f) return;
    var x = cv.getContext('2d'), im = x.createImageData(32, 32); im.data.set(f.data); x.putImageData(im, 0, 0); } catch (e) { } }
  function confirmSend(plan, title) { var ME = me(), m = document.createElement('div'); m.className = 'bd-modal';
    m.innerHTML = '<div role="dialog" aria-modal="true"><h3>' + esc(title) + '</h3><p class="small">Burn <b>' + fmt(plan.amount) + ' XCPETS</b> with the memo<br><code>' + esc(plan.tag) + '</code></p>' +
      '<p class="small muted">Everyone sees the backdrop once this burn confirms. It stays with the pet, even if you sell or gift it.</p><p><button type="button" class="q" data-x>Cancel</button> <button type="button" class="btn" data-go>Send</button></p></div>';
    document.body.appendChild(m); if (window.WalletLook) window.WalletLook.on(m.firstChild, { tag: plan.tag }); m.onclick = function (e) { if (e.target === m) m.remove(); }; /** @type {HTMLElement} */ (m.querySelector('[data-x]')).onclick = function () { m.remove(); };
    /** @type {HTMLElement} */ (m.querySelector('[data-go]')).onclick = function () { m.remove(); if (!window.V2Wallet || !ME) { alert('Connect the owner wallet first.'); return; } window.V2Wallet.send(plan, ME).catch(function () { }); }; }
  function draw(el, w, p, b) { var V = window.V2Rules; css(); var L = rows(V, p, b), mine = L.filter(function (r) { return r.earned; });
    el.innerHTML = '<h3 class="sec" style="margin:0">🖼️ Backdrop</h3><div class="bd-row">' +
      '<button type="button" class="bd-c' + (!p.bg ? ' on' : '') + '" data-bd=""' + (!p.bg ? ' disabled' : '') + '><canvas width="32" height="32" data-pv=""></canvas>None</button>' +
      L.map(function (r) { var on = p.bg === r.code, why = r.earned ? (on ? 'showing now' : '') : !r.open ? 'opens at block ' + fmt(r.from) : 'hatched after it';
        return '<button type="button" class="bd-c' + (on ? ' on' : '') + '" data-bd="' + r.code + '"' + (!r.earned || on ? ' disabled' : '') + ' title="' + esc(why) + '"><canvas width="32" height="32" data-pv="' + r.code + '"></canvas>' + esc(r.name) + (why ? '<small>' + esc(why) + '</small>' : '') + '</button>'; }).join('') + '</div>' +
      '<p class="bd-note">' + (mine.length ? 'Earned by being alive during the event. Showing one is a tiny burn, and every player sees it.' : 'This pet hatched after every event so far. New events will add backdrops it can earn.') + '</p>';
    el.querySelectorAll('canvas[data-pv]').forEach(function (cv) { preview(cv, w, p, cv.getAttribute('data-pv')); });
    el.querySelectorAll('[data-bd]').forEach(function (bt) { bt.onclick = function () { if (bt.disabled) return; var c = bt.getAttribute('data-bd') || null, why = V.backdropWhy(w, p, me(), c, b);
      if (why) { alert('Not sent: ' + why); return; } confirmSend(V.backdropPlan(p.id, c), c ? 'Show the ' + V.BACKDROPS[c].name + ' backdrop on #' + p.id + '?' : 'Take the backdrop off #' + p.id + '?'); }; }); }
  var key = '';
  function tick() { var V = window.V2Rules, w = world(), ME = me(); if (!V || !V.backdropOn || !w || !w.byId || !/(^|\/)pet(\.html)?$/.test(location.pathname)) return;
    var id = Number(new URLSearchParams(location.search).get('id')), p = w.byId[id], b = (tip(w) || 0) + 1, el = $('bdPanel');
    if (!p || !ME || p.owner !== ME || p.dead || p.released || p.community || !V.backdropOn(b)) { if (el) el.remove(); key = ''; return; }
    var anchor = $('lookPanel') || $('questCard') || $('starveWarn') || $('facts'); if (!anchor) return;
    var k = [w.tip, ME, id, p.bg || '', p.stage].join('|'); if (el && key === k) return; key = k;
    if (!el) { el = document.createElement('section'); el.id = 'bdPanel'; el.className = 'panel'; anchor.parentNode.insertBefore(el, anchor.nextSibling); }
    draw(el, w, p, b); }
  if (typeof document !== 'undefined') { setInterval(tick, 3000); if (document.readyState !== 'loading') setTimeout(tick, 700); else document.addEventListener('DOMContentLoaded', function () { setTimeout(tick, 700); }); }
  window.V2Backdrop = { rows: rows, draw: draw, tick: function () { key = ''; tick(); } };
})();
