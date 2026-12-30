/* pet-tabs (Dec 3 2026, Jake chose redesign 3 "pet card tabs and action dock"): the pet page was one ~5,200 px column on a phone (card,
 * token box, quests, quest log, Flex Forge, gear, burn history, born traits, family tree). DISPLAY ONLY: the same boxes, made by the same
 * scripts, are moved under one row of tabs right below the card (Quests, Gear, Traits, Family, Token, History), one tab open at a time,
 * and phones get a dock at the bottom with the pet's main action. Dock buttons click the page's own buttons and links, so nothing new is
 * signed or priced here. ?tabs=0 or localStorage xcpets-pettabs=0 keeps the long page. */
(function () {
  'use strict';
  var d = document, $ = function (id) { return d.getElementById(id); };
  if (!/pet\.html$|\/pet\/\d+/.test(location.pathname) && !/[?&]id=\d+/.test(location.search)) return;
  try { if (/[?&]tabs=0\b/.test(location.search) || localStorage.getItem('xcpets-pettabs') === '0') return; } catch (e) { }
  var TABS = [
    { k: 'quests', label: '🗺️ Quests', ids: ['pcQuests', 'questCard'] },
    { k: 'gear', label: '🎒 Gear', ids: ['@gear', 'lookPanel'] },
    { k: 'traits', label: '🧬 Traits', ids: ['bornTraits'] },
    { k: 'family', label: '🌳 Family', ids: ['famTree'] },
    { k: 'token', label: '🎟 Token', ids: ['pcTok'] },
    { k: 'history', label: '🔥 History', ids: ['@hist'] }];
  var cur = null, bar = null, panes = {}, dock = null;
  /* the Token tab says what it holds: '🎟 Tokenize' while a step button waits in it (the steps sit a tab away from the card) */
  function label(t, pn) { return t.k === 'token' && pn.querySelector('#pcTokMint,#pcTokTie') ? '🎟 Tokenize' : t.label; }
  try { cur = sessionStorage.getItem('xcpets-pettab'); } catch (e) { }
  function css() { if ($('petTabsCss')) return; var s = d.createElement('style'); s.id = 'petTabsCss';
    s.textContent = '#ptTabs{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;scrollbar-width:none;margin:14px 0 0;padding:2px 2px 6px;position:sticky;top:0;z-index:5;background:var(--bg,#0e130f)}#ptTabs::-webkit-scrollbar{display:none}' +
      '#ptTabs button{flex:0 0 auto;font:700 14px/1 inherit;font-family:inherit;min-height:40px;padding:8px 13px;border:2px solid #000;border-radius:10px 10px 0 0;background:#1f2b22;color:#e9f3ea;cursor:pointer;white-space:nowrap}' +
      '#ptTabs button[aria-selected="true"]{background:#e9f3ea;color:#16141f;box-shadow:0 3px 0 #ffd23f}#ptTabs button:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}' +
      '.pt-pane{border:2px solid #000;border-radius:0 10px 10px 10px;padding:10px;background:rgba(20,28,22,.6);margin-bottom:12px}.pt-pane>.panel,.pt-pane>section{margin-top:0}' +
      '#ptDock{display:none}@media (max-width:640px){#ptTabs{flex-wrap:wrap;overflow-x:visible}#ptTabs button{flex:1 1 30%;padding:8px 6px;font-size:13px;border-radius:10px}' + /* tabs-wrap (Dec 11 2026, Jacob: "couldn't find the tokenize option"): on a phone the one-line tab row hid Family, Token and History past the right edge with no scrollbar; every tab now shows (two rows of three) */
      '#ptDock{display:flex;gap:8px;position:fixed;left:0;right:0;bottom:0;z-index:40;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:#141c16;border-top:3px solid #000}' +
      '#ptDock button{font:700 14px/1.1 inherit;font-family:inherit;min-height:48px;border:3px solid #000;border-radius:12px;box-shadow:3px 3px 0 #000;padding:8px 10px;background:#1f2b22;color:#e9f3ea;cursor:pointer}' +
      '#ptDock .pt-main{flex:1 1 auto;font-family:var(--meme,Impact,sans-serif);font-size:20px;letter-spacing:1px;background:#3ee08f;color:#0e130f}#ptDock .pt-main[aria-disabled="true"]{background:#2e4a36;color:#a9c2ad}' +
      'body.pt-docked{padding-bottom:84px}}';
    d.head.appendChild(s); }
  /* '@gear' = the Gear heading + #gear; '@hist' = the Burn history heading + its table box. Headings move with their box. */
  function nodes(id) { if (id.charAt(0) !== '@') { var e = $(id); return e ? [e] : []; }
    var box = $(id.slice(1)); if (!box) return []; if (id === '@hist') box = box.closest('.scrollx') || box;
    var h = box.previousElementSibling, out = [box]; if (h && /^H2$/.test(h.tagName)) out.unshift(h); return out; }
  function shown(el) { return !el.hidden && el.style.display !== 'none' && (el.textContent || '').trim().length > 0; }
  function select(k, focus) { cur = k; var tg = $('ptTokGo'); if (tg && k === 'token') tg.hidden = true; try { sessionStorage.setItem('xcpets-pettab', k); } catch (e) { }
    TABS.forEach(function (t) { var b = bar.querySelector('[data-pt="' + t.k + '"]'), on = t.k === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; panes[t.k].hidden = !on; if (on && focus) b.focus(); }); }
  function gather() { var page = $('page'), wrap = page && page.querySelector('.pcard-wrap'); if (!wrap || page.style.display === 'none') return;
    css(); if (!bar) { bar = d.createElement('div'); bar.id = 'ptTabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Pet details');
      TABS.forEach(function (t) { var b = d.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'ptTab-' + t.k; b.setAttribute('data-pt', t.k); b.setAttribute('aria-controls', 'ptPane-' + t.k); b.textContent = t.label; bar.appendChild(b);
        var pn = d.createElement('div'); pn.id = 'ptPane-' + t.k; pn.className = 'pt-pane'; pn.setAttribute('role', 'tabpanel'); pn.setAttribute('aria-labelledby', b.id); pn.hidden = true; panes[t.k] = pn; });
      bar.onclick = function (e) { var b = e.target.closest && e.target.closest('[data-pt]'); if (b) select(b.getAttribute('data-pt')); };
      bar.onkeydown = function (e) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; var vis = TABS.filter(function (t) { return !bar.querySelector('[data-pt="' + t.k + '"]').hidden; }), i = vis.map(function (t) { return t.k; }).indexOf(cur);
        var n = vis[(i + (e.key === 'ArrowRight' ? 1 : vis.length - 1)) % vis.length]; if (n) { e.preventDefault(); select(n.k, true); } };
      var after = $('starveWarn') || $('facts') || wrap; [bar].concat(TABS.map(function (t) { return panes[t.k]; })).forEach(function (el) { after.parentNode.insertBefore(el, after.nextSibling); after = el; }); }
    TABS.forEach(function (t) { var pn = panes[t.k]; t.ids.forEach(function (id) { nodes(id).forEach(function (el) { if (el.parentNode !== pn) pn.appendChild(el); }); });
      var has = [].some.call(pn.children, shown), tb = bar.querySelector('[data-pt="' + t.k + '"]'); tb.hidden = !has;
      var lab = label(t, pn); if (tb.textContent !== lab) tb.textContent = lab; });
    var ok = function (k) { var b = k && bar.querySelector('[data-pt="' + k + '"]'); return b && !b.hidden; };
    if (!ok(cur)) { var first = TABS.filter(function (t) { return ok(t.k); })[0]; if (first) select(first.k); } else if (panes[cur].hidden) select(cur);
    tokGo(); hashJump(); paintDock(); }
  /* tok-go (Dec 11 2026, Jacob on a computer couldn't find Tokenize): the steps used to sit right on the long pet page; since the tabs they
   * wait behind the Token tab while Quests or Gear opens first. When the owner can press step 1 or 2, one plain button above the tabs says so. */
  function tokGo() { var live = panes.token && panes.token.querySelector('#pcTokMint:not([disabled]),#pcTokTie:not([disabled])'), g = $('ptTokGo');
    if (!live || cur === 'token') { if (g) g.hidden = true; return; }
    if (!g) { var nb = d.createElement('button'); nb.type = 'button'; g = nb; g.id = 'ptTokGo'; g.className = 'btn';
      g.style.cssText = 'display:block;margin:12px 0 0;font:700 14px/1.2 inherit;font-family:inherit;min-height:40px;padding:8px 14px;border:2px solid #000;border-radius:10px;background:#ffd23f;color:#16141f;cursor:pointer';
      g.onclick = function () { select('token'); g.hidden = true; bar.scrollIntoView({ block: 'start', behavior: 'smooth' }); }; bar.parentNode.insertBefore(g, bar); }
    var t = live.id === 'pcTokTie' ? '🔗 Token ready: tie it (step 2 of 2) →' : '🎟 Tokenize this pet →'; if (g.textContent !== t) g.textContent = t; g.hidden = false; }
  /* links like pet.html?id=7#pcQuests (the quick sheet's Quest tile) open the tab that holds that box */
  var jumped = false;
  function hashJump() { if (jumped || !location.hash) return; var el = null; try { el = d.querySelector(location.hash); } catch (e) { } if (!el) return;
    var pn = el.closest && el.closest('.pt-pane'); if (!pn) return; jumped = true; select(pn.id.replace('ptPane-', '')); setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 50); }
  /* the dock: the page's own Feed link when it is live, else Quests for a Mythic, else Battle; plus Share. */
  function feedLink() { var a = d.querySelector('#petActs a[href*="#act-feed-"]'); return a && !a.classList.contains('disabled') ? a : null; }
  function paintDock() { if (!bar) return; /* a phone turned or resized before the tabs were built (page errors, a few a day) */ if (!window.matchMedia || !matchMedia('(max-width:640px)').matches) { if (dock) dock.hidden = true; d.body.classList.remove('pt-docked'); return; }
    if (!dock) { dock = d.createElement('div'); dock.id = 'ptDock'; dock.setAttribute('data-dock', ''); dock.setAttribute('role', 'toolbar'); dock.setAttribute('aria-label', 'Pet actions'); d.body.appendChild(dock);
      dock.onclick = function (e) { var b = e.target.closest && e.target.closest('button[data-do]'); if (!b || b.getAttribute('aria-disabled') === 'true') return; var k = b.getAttribute('data-do');
        if (k === 'feed') { var f = feedLink(); if (f) f.click(); } else if (k === 'quests') { select('quests'); bar.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
        else if (k === 'battle') { var bt = d.querySelector('#pcActs a[href*="battle"], #pcActs a[href*="fight"]'); if (bt) bt.click(); }
        else if (k === 'share') { var sh = d.querySelector('.petshare button, .petshare a'); if (sh) sh.click(); } }; }
    var main = feedLink() ? ['feed', '🍖 ' + (feedLink().textContent || 'Feed').trim().toUpperCase()] : !bar.querySelector('[data-pt="quests"]').hidden ? ['quests', '🗺️ QUESTS'] : null,
      bt = d.querySelector('#pcActs a[href*="battle"], #pcActs a[href*="fight"]'), sh = d.querySelector('.petshare button, .petshare a');
    var html = (main ? '<button type="button" class="pt-main" data-do="' + main[0] + '">' + main[1].replace(/[<>&]/g, '') + '</button>' : '') +
      (bt ? '<button type="button" data-do="battle"' + (main ? '' : ' class="pt-main"') + '>⚔️ Battle</button>' : '') + (sh ? '<button type="button" data-do="share">📣 Share</button>' : '');
    if (dock._h !== html) { dock._h = html; dock.innerHTML = html; } dock.hidden = !html; d.body.classList.toggle('pt-docked', !!html); }
  function start() { gather(); setInterval(gather, 1500); window.addEventListener('resize', paintDock); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  window.V2PetTabs = { TABS: TABS, select: function (k) { if (bar) select(k); } };
})();
