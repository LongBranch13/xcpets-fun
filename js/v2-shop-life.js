/* v2-shop-life.js: Spam City Games feels alive (display only; it never composes, prices or signs a burn).
 * motel-spam-flow-1203 (Jake, Dec 3 2026: "audits should offer better UI and flow"):
 *  1. A sales ticker over the shop: the newest sales and new listings, read from w.listings.
 *  2. Badges on binder cards: NEW, time left before the order expires, and a warning when the pet starves
 *     before a buy could land (the buy check refuses those anyway; the badge says why before the tap).
 *  3. The empty binder becomes a front window with one button that opens "List my pet".
 *  4. One button row: the scene's chip row (Binder, List my pet, Gift wrap, Trade, Token Press) named the same five places as the
 *     Town bar stations above it (Buy, Sell, Trade, Gift Wrap, Token Press). The chips are hidden; the scene itself stays tappable.
 * It reads only V2Sales.scene.data() and the rules' own helpers, and redraws after the shop paints #shop. */
(function () {
  'use strict';
  if (window.V2ShopLife) return;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function SC() { return window.V2Sales && window.V2Sales.scene; }
  function V() { return window.V2Rules || {}; }
  /* ~10 minutes a block: "~3 h", "~2 d", "~40 min". */
  function ago(n) { n = Math.max(0, n | 0); var m = n * 10; return m < 60 ? (m < 10 ? 'just now' : '~' + m + ' min') : m < 2880 ? '~' + Math.round(m / 60) + ' h' : '~' + Math.round(m / 1440) + ' d'; }
  function name(p) { return (p && p.name) || 'Pet'; }
  function money(S) { var R = V(); try { return R.saleAmountText ? R.saleAmountText(S.asset, S.price) : S.price + ' ' + S.asset; } catch (e) { return ''; } }

  /** feed(d) -> newest shop events: { b, kind: 'sold'|'new', S, p } (at most 12). */
  function feed(d) { var L = (d && d.W && d.W.listings) || [], out = [];
    for (var i = L.length - 1; i >= 0 && out.length < 40; i--) { var S = L[i], p = d.W.byId[S.petId]; if (!p) continue;
      if (S.status === 'sold' && S.soldBlock != null) out.push({ b: S.soldBlock, kind: 'sold', S: S, p: p });
      if (S.block != null) out.push({ b: S.block, kind: 'new', S: S, p: p }); }
    return out.sort(function (a, b) { return b.b - a.b; }).slice(0, 12); }
  function tickerHtml(d) { var ev = feed(d), me = d.ME; if (!ev.length) return '';
    var items = ev.map(function (e) { var who = e.kind === 'sold' ? (e.S.buyer === me ? 'you bought' : e.S.seller === me ? 'you sold' : 'sold') : (e.S.seller === me ? 'you listed' : 'listed');
      return '<a class="sl-it sl-' + e.kind + '" href="pet.html?id=' + e.p.id + '">' + (e.kind === 'sold' ? '💸' : '🆕') + ' <b>' + esc(name(e.p)) + '</b> #' + e.p.id + ' ' + who + ' · ' + esc(money(e.S)) + ' · <i>' + ago(d.TIP - e.b) + '</i></a>'; }).join('');
    return '<div class="sl-tick" role="region" aria-label="Spam City sales"><span class="sl-lbl">📈 SPAM CITY WIRE</span><div class="sl-rail"><div class="sl-move">' + items + '<span class="sl-dup" aria-hidden="true" style="display:inline-flex;gap:22px">' + items.replace(/<a /g, '<a tabindex="-1" ') + '</span></div></div></div>'; }

  /** badges(d, S, p) -> html for one listing card. */
  function badges(d, S, p) { var R = V(), b = d.TIP + 1, out = [];
    if (S.block != null && d.TIP - S.block <= 6) out.push('<span class="sl-b sl-new">NEW</span>');
    if (S.expire != null) { var left = S.expire - d.TIP; if (left <= 144) out.push('<span class="sl-b sl-time" title="This order closes at block ' + S.expire + '">⏳ ' + (left <= 0 ? 'closing' : ago(left) + ' left') + '</span>'); }
    try { var land = b + (R.FEED_LAND_BLOCKS || 3); if (R.starvesBy && R.starvesBy(p, land)) out.push('<span class="sl-b sl-warn" title="It starves before a buy could land, so the shop will not sell it">⚠ starving</span>');
      else if (R.starvesBy && R.starvesBy(p, b + 144)) out.push('<span class="sl-b sl-hun" title="Feed it within a day of buying">🍖 hungry</span>'); } catch (e) { }
    return out.length ? '<div class="sl-badges">' + out.join('') + '</div>' : ''; }

  function frontHtml(d) { var can = !!d.ME && !d.preview;
    return '<div class="sl-front"><div class="sl-sign">🪟 FRONT WINDOW</div><p><b>The binder is empty.</b> The first pet listed sits right here in the front window, where every shopper walks past.</p>' +
      (can ? '<button type="button" class="sh-btn" data-slsell>List my pet</button>' : '<p class="sh-hint">Connect a wallet to list a pet.</p>') + '</div>'; }

  var busy = false;
  function decorate() { var sc = SC(), root = $('shop'); if (!sc || !sc.ready || !root || busy) return; busy = true;
    try { var d = sc.data(); if (!d || !d.on || !d.W) return;
      var tk = $('slTick'), html = tickerHtml(d);
      if (!tk) { tk = document.createElement('div'); tk.id = 'slTick'; root.parentNode.insertBefore(tk, root); }
      if (tk.getAttribute('data-k') !== String(d.TIP) + ':' + (d.W.listings || []).length) { tk.innerHTML = html; tk.setAttribute('data-k', String(d.TIP) + ':' + (d.W.listings || []).length); }
      var byN = {}; d.listings.forEach(function (x) { byN[x.S.n] = x; });
      root.querySelectorAll('.sh-card[data-n]').forEach(function (c) { var n = Number(c.getAttribute('data-n')), x = byN[n]; if (!x || c.querySelector('.sl-badges')) return;
        var h = badges(d, x.S, x.p); if (h) c.insertAdjacentHTML('afterbegin', h); });
      root.querySelectorAll('.sh-grid > p.sh-hint').forEach(function (p) { if (/binder is empty/i.test(p.textContent) && !d.listings.length) p.outerHTML = frontHtml(d); });
    } catch (e) { } finally { busy = false; } }

  var css = '#slTick .sl-tick{display:flex;align-items:center;gap:8px;margin:6px 0 10px;padding:6px 8px;border:2px solid #000;border-radius:10px;background:#111;color:#ffe14d;font:700 12px/1.3 system-ui,sans-serif;overflow:hidden}' +
    '#slTick .sl-lbl{flex:none;padding:2px 6px;border-radius:6px;background:#ffe14d;color:#111;letter-spacing:.04em}' +
    '#slTick .sl-rail{flex:1;min-width:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;mask-image:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent)}' +
    '#slTick .sl-move{display:inline-flex;gap:22px;white-space:nowrap;animation:slRun 60s linear infinite}#slTick .sl-rail::-webkit-scrollbar{display:none}#slTick .sl-rail:hover .sl-move,#slTick .sl-rail:focus-within .sl-move{animation-play-state:paused}' +
    '#slTick a.sl-it,#slTick a.sl-it:visited{color:#fff!important;background:none!important;border:0;box-shadow:none;padding:0;text-decoration:none;font:600 12px/1.3 system-ui,sans-serif}#slTick a.sl-it b{color:#ffe14d}#slTick .sl-it i{color:#9aa;font-style:normal}#slTick .sl-sold b{color:#7dff9a}' +
    '@keyframes slRun{from{transform:translateX(0)}to{transform:translateX(-50%)}}' +
    '@media (prefers-reduced-motion:reduce){#slTick .sl-move{animation:none}#slTick .sl-dup{display:none!important}}' +
    '.sh-card{position:relative}.sl-badges{position:absolute;top:30px;left:6px;right:6px;display:flex;flex-wrap:wrap;gap:4px;z-index:2;pointer-events:none}' +
    '.sl-b{padding:1px 6px;border:2px solid #000;border-radius:999px;font:800 10px/1.4 system-ui,sans-serif;background:#fff;color:#000}' +
    '.sl-new{background:#ffe14d}.sl-time{background:#cfe8ff}.sl-hun{background:#ffd7a8}.sl-warn{background:#ff6b6b;color:#fff}' +
    '.sl-front{grid-column:1/-1;text-align:center;padding:18px 12px;border:3px dashed #000;border-radius:14px;background:repeating-linear-gradient(45deg,#fff8,#fff8 10px,#ffe14d33 10px,#ffe14d33 20px)}' +
    '.sl-front .sl-sign{display:inline-block;margin-bottom:6px;padding:3px 10px;border:2px solid #000;border-radius:8px;background:#ff4fa3;color:#fff;font:900 13px/1.3 system-ui,sans-serif;letter-spacing:.06em}' +
    '.sl-front p{margin:6px 0 10px}#shScene.cs-on .cs-chips{display:none}';
  function addCss() { if ($('slCss')) return; var s = document.createElement('style'); s.id = 'slCss'; s.textContent = css; document.head.appendChild(s); }

  document.addEventListener('click', function (e) { var t = e.target; if (t && t.closest && t.closest('[data-slsell]')) { var sc = SC(); if (sc && sc.sellPick) sc.sellPick(); } });
  var mo = null;
  function watch() { var root = $('shop'); if (!root || mo) return; addCss(); decorate();
    mo = new MutationObserver(function () { if (!busy) setTimeout(decorate, 0); }); mo.observe(root, { childList: true }); }
  try { addCss(); } catch (e) { } /* at load: the chip row never flashes */
  document.addEventListener('v2sales:ready', watch);
  if (SC() && SC().ready) watch();
  window.V2ShopLife = { feed: feed, badges: badges, decorate: decorate, _ago: ago };
})();
