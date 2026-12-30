/* play-tabs (Dec 6 2026, Jake chose "Yes, build it as shown": "a problem is too many banners"). Display only: no rules, prices or burns.
 * Play had 14 banners, bars and panels around the pets (Evan's phone: first pet 1,828 px down, the Today card alone 848 px tall).
 * Now Play has three tabs under the header and the status chip:
 *   🐾 Pets  (default) the egg boxes (#hatchPanel) right above My Pets.
 *   📅 Today  the Today card, Pantry, Keeper Quests, the tutorial row, the Doom sign, the community pet, the burn counter, Places.
 *   🔥 Burns  your burns (pending + recent), the burn log, the tag check, the wallet bar (balance, view by address).
 * Nothing is deleted, every panel is only moved under a tab, and anything this list doesn't name shows on every tab.
 * A visitor with no wallet sees the wallet bar on every tab (Connect wallet must never hide). A link, hash or scroll into a panel on
 * another tab opens that tab first. ?tabs=0 turns it off; the chosen tab is kept for the visit (sessionStorage).
 * Test: node tools/play-tabs-test.js */
(function (win) {
  'use strict';
  var d = win.document, html = d.documentElement, KEY = 'xcpets-play-tab';
  var TABS = [['pets', '🐾 Pets'], ['today', '📅 Today'], ['burns', '🔥 Burns']];
  /* which tab each panel lives on. Order inside a tab is the page's own order (main is a flex column: tabs, Today things, eggs, pets, the rest). */
  var PLACE = {
    pets: ['#hatchPanel', '#app>#status', '#reviewBox', '#petsPanel'],
    today: ['#todayCard', '#pantryCard', '#mainTop>.dw-sign-page', '#mainTop>.tut-entry-row', '#tutQuests', '#communityPanel', '#counter', '#splitGo'],
    burns: ['#app>.split-keep', '#tagCheck', 'html.pl-me #topBar']
  };
  function on() { try { if (!d.body || d.body.getAttribute('data-split') !== 'play') return false; if (/[?&]tabs=0(&|$)/.test(win.location.search)) return false; } catch (e) { return false; } return true; }
  function css() {
    var out = ['html.pl-tabs main{display:flex;flex-direction:column}', 'html.pl-tabs main>*{order:5}', 'html.pl-tabs main>#plTabs{order:0}',
      'html.pl-tabs main>#mainTop{order:1}', 'html.pl-tabs main>#communityPanel,html.pl-tabs main>#counter{order:2}', 'html.pl-tabs main>#hatchPanel{order:3}', 'html.pl-tabs main>#app{order:4}',
      'html.pl-tabs .uxp-quick{display:none!important}', /* the Connect / Hatch / My Pets jump row (js/ux-polish.js): the tabs do that job now */
      '#plTabs{display:flex;gap:6px;margin:8px 0 10px;position:relative}',
      '#plTabs button{flex:1;font:800 15px/1.2 inherit;padding:10px 4px;border:3px solid #000;border-radius:12px;background:var(--panel,#1f2b22);color:inherit;cursor:pointer;box-shadow:3px 3px 0 #000;min-height:44px}',
      '#plTabs button[aria-selected="true"]{background:#e9f3ea;color:#16141f;box-shadow:3px 3px 0 #ffd23f}',
      '#plTabs button:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}',
      '#plTabs .plt-n{display:inline-block;min-width:1.4em;margin-left:4px;padding:0 5px;border-radius:9px;background:#ff6b6b;color:#16141f;font-size:12px;line-height:1.5}',
      '#plTabs .plt-n:empty{display:none}',
      '@media(max-width:520px){#plTabs button{font-size:13px;padding:9px 2px}}'];
    /* hide what belongs to another tab. #app>section:has(>#log) (the burn log) has its own rule: an older browser without :has drops only that rule */
    TABS.forEach(function (t) { var sel = []; Object.keys(PLACE).forEach(function (k) { if (k === t[0]) return; PLACE[k].forEach(function (s) { sel.push(/^html/.test(s) ? s.replace(/^html\.pl-me /, 'html.pl-tabs.pl-me[data-plt="' + t[0] + '"] ') : 'html.pl-tabs[data-plt="' + t[0] + '"] ' + s); }); });
      out.push(sel.join(',') + '{display:none!important}');
      if (t[0] !== 'burns') out.push('html.pl-tabs[data-plt="' + t[0] + '"] #app>section.panel:has(>#log){display:none!important}'); });
    var st = d.createElement('style'); st.id = 'playTabsCss'; st.textContent = out.join('\n'); (d.head || html).appendChild(st); }
  function tabOf(el) { if (!el || !el.closest) return ''; for (var k in PLACE) { for (var i = 0; i < PLACE[k].length; i++) { var s = PLACE[k][i].replace(/^html\.pl-me /, ''); try { if (el.closest(s)) return k; } catch (e) { } } }
    try { if (el.closest('#app>section.panel') && el.closest('#app>section.panel').querySelector(':scope>#log')) return 'burns'; } catch (e) { }
    return ''; }
  var cur = 'pets', bar = null;
  function setTab(k, keep) { if (!PLACE[k]) k = 'pets'; cur = k; html.setAttribute('data-plt', k);
    if (bar) [].forEach.call(bar.querySelectorAll('button'), function (b) { var y = b.getAttribute('data-plt') === k; b.setAttribute('aria-selected', y ? 'true' : 'false'); b.tabIndex = y ? 0 : -1; });
    if (keep !== false) try { sessionStorage.setItem(KEY, k); } catch (e) { }
    try { win.dispatchEvent(new Event('resize')); } catch (e) { } /* lazy sprites and docks measure on resize */ }
  /* a jump into a panel on another tab (a #hash link, a script's scrollIntoView) opens that tab first */
  function follow(id) { if (!id) return; var el = null; try { el = d.getElementById(decodeURIComponent(id)); } catch (e) { el = null; } var k = tabOf(el) || (el ? '' : tabOfId(id)); if (k && k !== cur) setTab(k); }
  /* a panel its own script adds later (the Pantry, the Today card) is not on the page yet when a link to it opens: the list above still says its tab */
  function tabOfId(id) { for (var k in PLACE) if (PLACE[k].indexOf('#' + id) >= 0) return k; return ''; }
  /* ... and the browser had nothing to scroll to, so scroll there once it is drawn (links-audit, Dec 26 2026: What's fixed -> The Pantry landed on
   * the egg boxes). Gives up after 30 s, or as soon as the player scrolls, taps or types. */
  function late(id) { if (!tabOfId(id) || shown(id)) return; var n = 0, stop = false, t = setInterval(function () { if (stop || ++n > 60 || win.location.hash.slice(1) !== id) return end(); if (shown(id)) { end(); d.getElementById(id).scrollIntoView({ block: 'start' }); } }, 500);
    var EV = ['wheel', 'touchstart', 'mousedown', 'keydown'], mine = function () { stop = true; }; EV.forEach(function (e) { win.addEventListener(e, mine, { passive: true }); });
    function end() { clearInterval(t); EV.forEach(function (e) { win.removeEventListener(e, mine); }); } }
  function shown(id) { var el = d.getElementById(id); return !!(el && el.getBoundingClientRect && el.getBoundingClientRect().height > 0); }
  function wrapScroll() { var P = win.Element && win.Element.prototype, orig = P && P.scrollIntoView; if (!orig || orig._plt) return;
    var w = function () { try { if (html.classList.contains('pl-tabs')) { var k = tabOf(this); if (k && k !== cur) setTab(k); } } catch (e) { } return orig.apply(this, arguments); };
    w._plt = 1; P.scrollIntoView = w; }
  function meNow() { var me = ''; try { me = (win.V2Mock && win.V2Mock.ME) || localStorage.getItem('xcpets-v2-me') || ''; } catch (e) { me = ''; } html.classList.toggle('pl-me', !!me); }
  /* the Burns tab counts burns still on their way: the one pending list (V2Mock.myPending, js/v2-chain.js), never a count of its own */
  function badge() { if (!bar) return; var n = bar.querySelector('[data-plt="burns"] .plt-n'), c = 0;
    try { var me = win.V2Mock && win.V2Mock.ME; c = me && win.V2Mock.myPending ? (win.V2Mock.myPending(me) || []).length : 0; } catch (e) { c = 0; }
    if (n) { n.textContent = c > 0 ? String(c) : ''; n.setAttribute('aria-label', c + ' burn' + (c === 1 ? '' : 's') + ' on the way'); }
    /* the Today tab says when the Pantry (on that tab) needs the player: starving pets it won't feed because they aren't on its list, or picks
     * not saved (Dec 20 2026: a player's Pantry XCPETS sat unused while his pets starved, and the Pantry card was out of sight on this tab) */
    var t = bar.querySelector('[data-plt="today"] .plt-n'), k = 0; try { k = win.V2Pantry && win.V2Pantry.needs ? win.V2Pantry.needs() : 0; } catch (e) { k = 0; }
    if (t) { t.textContent = k > 0 ? '!' : ''; t.setAttribute('aria-label', k > 0 ? 'the Pantry needs you' : ''); } }
  function mount() { if (bar || !on()) return; var main = d.querySelector('main'); if (!main) return;
    css(); html.classList.add('pl-tabs'); meNow();
    bar = d.createElement('div'); bar.id = 'plTabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Play');
    bar.innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-plt="' + t[0] + '">' + t[1] + (t[0] === 'burns' ? '<span class="plt-n" aria-label="waiting"></span>' : t[0] === 'today' ? '<span class="plt-n" aria-label=""></span>' : '') + '</button>'; }).join('');
    main.insertBefore(bar, main.firstChild);
    bar.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button[data-plt]'); if (!b) return; setTab(b.getAttribute('data-plt')); var r = bar.getBoundingClientRect(); if (r.top < 0) win.scrollBy(0, r.top - 70); });
    bar.addEventListener('keydown', function (e) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; var i = TABS.map(function (t) { return t[0]; }).indexOf(cur), n = TABS.length; i = (i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n; setTab(TABS[i][0]); var b = bar.querySelector('[data-plt="' + TABS[i][0] + '"]'); if (b) b.focus(); e.preventDefault(); });
    var saved = ''; try { saved = sessionStorage.getItem(KEY) || ''; } catch (e) { }
    setTab(saved || 'pets', false);
    if (win.location.hash) { follow(win.location.hash.slice(1)); late(win.location.hash.slice(1)); }
    win.addEventListener('hashchange', function () { var h = win.location.hash.slice(1); follow(h); late(h); });
    d.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a) follow(a.getAttribute('href').slice(1)); }, true);
    wrapScroll();
    setInterval(function () { meNow(); badge(); }, 3000); }
  win.V2PlayTabs = { set: setTab, cur: function () { return cur; }, tabOf: tabOf, PLACE: PLACE, TABS: TABS };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount); else mount();
})(window);
