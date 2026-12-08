/* front-v3 header (Jake, Nov 23 2026: "a cleaner header with one wallet chip"). DISPLAY ONLY: nothing here signs, burns or reads rules.
 * The top bar keeps three things in sight: Places ▾, Play, and ONE wallet chip. Everything else that used to crowd it (Ranking, the
 * Learn menu, Home's jump links, X / Telegram, the Simple menu switch) moves into one ☰ menu. The sound and glossary / receipt icons
 * sit beside the chip. Elements are moved, never copied, so every id and handler other scripts rely on keeps working.
 * Wallet chip: 🔌 Connect (uses the page's own connect: Casa bar, Play's button, or V2Wallet) / 🟢 bc1q…7q (opens My Pets) /
 * 👀 viewing bc1q…7q in view-only mode. On phones it replaces the big "Connect wallet" bar under the header; that bar's
 * help text (e.g. "Open in Casa Tookan") still shows when it has something to say. */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function short(a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 5) + '…' + a.slice(-4) : a; }
  function page() { return (location.pathname.split('/').pop() || 'index.html'); }
  var hdr, right, chip, menu, panel;

  function me() { try { var a = w.V2Wallet && V2Wallet.current && V2Wallet.current(); if (a) return a; } catch (e) { } return (w.V2UI && V2UI.ME) || ls('xcpets-v2-me') || null; }
  function viewOnly() { try { return !!(w.V2View && V2View.viewOnly && V2View.viewOnly()); } catch (e) { return false; } }
  function paintChip() {
    if (!chip) return; var a = me(), vo = viewOnly() || /[?&]addr=/.test(location.search), txt, cls, tip;
    if (a && vo) { txt = '👀 ' + short(a); cls = 'hd-view'; tip = 'Viewing ' + a + ' (view only). Tap for My Pets.'; }
    else if (a && w.XcpHandoff && XcpHandoff.on()) { txt = '📲 ' + short(a); cls = 'hd-view'; tip = 'Picking burns for ' + a + ' on this phone. You sign them on your computer. Tap for My Pets.'; } /* phone plan mode (js/handoff.js) */
    else if (a && need() === 'locked') { txt = '🔒 ' + short(a); cls = 'hd-re'; tip = 'Your wallet is locked. Tap to unlock it.'; }
    else if (a && need() === 'off') { txt = '↻ ' + short(a); cls = 'hd-re'; tip = 'Your wallet is not connected to this page. Tap to reconnect it.'; }
    else if (a) { txt = '🟢 ' + short(a); cls = 'hd-on'; tip = 'Connected: ' + a + '. Tap for My Pets.'; }
    else { txt = '🔌 Connect'; cls = 'hd-off'; tip = 'Connect your wallet (XCP Wallet on a computer, Casa Tookan on a phone)'; }
    if (chip.textContent !== txt) chip.textContent = txt; chip.className = 'hd-wallet ' + cls; chip.title = tip; chip.setAttribute('aria-label', tip);
  }
  function connect() {
    var b = d.getElementById('ccBtn') || d.getElementById('wconnect');
    if (b && !b.disabled) { b.click(); return; }
    if (w.V2Wallet && V2Wallet.connect) { V2Wallet.connect().then(function (a) { paintChip(); if (d.getElementById('hatchPanel') && a) location.reload(); }, function () { location.href = 'play.html?cc=1'; }); return; }
    location.href = 'play.html?cc=1';
  }
  /* one Wallet button (Dec 6 2026, wallet audit extra 3): the chip is the page's only Connect / Reconnect / Unlock button. need() says when the
   * remembered address is not actually connected here: 'locked' (wallet window locked) or 'off' (this browser connected it before, the wallet
   * did not answer this time). 'checking' (the quiet reconnect right after load) and pages with no wallet code keep the 🟢 address. */
  function need() { try { var V = w.V2Wallet, st = V && V.status && V.status(); if (st !== 'locked' && st !== 'off') return ''; if (st === 'off' && V.current && V.current()) return ''; /* a locked wallet still has its address */
      return ls('xcpets-xcpwallet-address') === me() ? st : ''; } catch (e) { return ''; } }
  function chipTap() { if (!me() || need()) return connect(); if (page() === 'play.html' && d.getElementById('petsPanel')) { location.hash = 'petsPanel'; return; } location.href = 'play.html#petsPanel'; }

  function add(group, node, label) { if (!node) return; if (label) { var s = d.createElement('span'); s.className = 'hd-lbl'; s.textContent = label; group.appendChild(s); } group.appendChild(node); }
  function group(title) { var g = d.createElement('div'); g.className = 'hd-grp'; if (title) { var h = d.createElement('div'); h.className = 'hd-gt'; h.textContent = title; g.appendChild(h); } panel.appendChild(g); return g; }
  function build() {
    hdr = d.querySelector('header.nav'); var nav = hdr && hdr.querySelector('nav'); if (!nav || d.getElementById('hdRight')) return;
    html.classList.add('hd3'); if (!w.XcpPractice) html.classList.add('hd-one'); /* practice pages keep their '✓ Practice wallet' button */
    right = d.createElement('div'); right.id = 'hdRight'; right.className = 'hd-right';
    chip = d.createElement('button'); chip.type = 'button'; chip.id = 'hdWallet'; chip.onclick = chipTap; right.appendChild(chip);
    menu = d.createElement('details'); menu.className = 'hd-menu'; menu.id = 'hdMenu';
    menu.innerHTML = '<summary aria-label="Menu" title="Menu"><span aria-hidden="true">☰</span></summary><div class="hd-panel" role="menu"></div>';
    panel = menu.querySelector('.hd-panel'); right.appendChild(menu);
    hdr.appendChild(right);
    topStrip();

    var go = group('Game');
    var rk = nav.querySelector('a.navrank'); if (rk) { rk.classList.add('hd-item'); if (!/🏆/.test(rk.textContent)) rk.insertAdjacentHTML('afterbegin', '<span aria-hidden="true">🏆 </span>'); go.appendChild(rk); }
    /* Home's old jump links (How It Works, The cast, Community pet, Gallery): the sections sit right under the hero now, and the cast and
     * How It Works are in Learn below, so the links go */
    Array.prototype.slice.call(nav.querySelectorAll(':scope > a')).forEach(function (a) { if (/^#/.test(a.getAttribute('href') || '')) a.remove(); });
    var ins = nav.querySelector('a[href="inscriptions.html"]'); if (ins) { ins.classList.add('hd-item'); go.appendChild(ins); }
    var learn = nav.querySelector('details.navlearn'); if (learn) { var lg = group('📚 Learn');
      Array.prototype.slice.call(learn.querySelectorAll('a')).forEach(function (a) { a.classList.add('hd-item'); lg.appendChild(a); }); learn.remove(); }
    var snd = d.createElement('button'); snd.type = 'button'; snd.className = 'hd-item hd-sound'; snd.textContent = '🔊 Sound and music';
    snd.onclick = function () { var m = d.getElementById('xc-music-btn'); menu.open = false; if (m) m.click(); }; var sg = group(''); sg.appendChild(snd);
    /* Pair my phone (Dec 6 2026): a computer shows the code that fills in its wallet's address on a phone (js/handoff.js pairSheet) */
    var touch = false; try { touch = !!(w.matchMedia && w.matchMedia('(pointer: coarse)').matches); } catch (e) { }
    if (!touch) { var pp = d.createElement('button'); pp.type = 'button'; pp.className = 'hd-item hd-pair'; pp.textContent = '📲 Pair my phone';
      pp.onclick = function () { menu.open = false; if (w.XcpHandoff && XcpHandoff.pairSheet) XcpHandoff.pairSheet(); else location.href = 'play.html#pairme'; }; sg.appendChild(pp); }
    var so = group('Say hi'); Array.prototype.slice.call(nav.querySelectorAll('a.navico')).forEach(function (a) { a.classList.add('hd-item');
      var lab = /t\.me/.test(a.href) ? ' Telegram chat' : ' @XCPets on X'; if (!a.querySelector('.hd-t')) a.insertAdjacentHTML('beforeend', '<span class="hd-t">' + lab + '</span>'); so.appendChild(a); });
    adopt(); paintChip();
    /* close the menu on an outside tap or Escape */
    d.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) menu.open = false; });
    new MutationObserver(adopt).observe(hdr, { childList: true, subtree: true });
    setInterval(paintChip, 2000); w.addEventListener('storage', paintChip);
  }
  /* top strip (Nov 26 2026, smooth load): the page's status bars (the published-world bar, the halving chip, the data-lag bar and the status
   * line) used to be inserted above the page one by one as their data arrived, each pushing everything down (play.html moved 4 times in its
   * first 3 s). They all go into this one strip now. It exists from the first paint (this file runs right after </header>) and keeps the
   * height it had the last time this page was open, so the bars fill a slot that is already there instead of shoving the page.
   * XcpTopStrip.mount(el) puts a bar in; a page without this header falls back to the old place (each caller checks). */
  var strip = null, stripIn = null, SKEY = 'xcpets-topstrip-h:' + page().replace(/\.html$/, '');
  function topStrip() {
    if (stripIn) return stripIn; hdr = hdr || d.querySelector('header.nav'); if (!hdr || !hdr.parentNode) return null;
    strip = d.createElement('div'); strip.id = 'topStrip'; stripIn = d.createElement('div'); stripIn.className = 'ts-in'; strip.appendChild(stripIn);
    var h = +ls(SKEY) || +ls('xcpets-topstrip-h:any') || 0; if (h > 0 && h < 260) strip.style.minHeight = h + 'px'; /* this page's last height, else any page's */
    hdr.parentNode.insertBefore(strip, hdr.nextSibling);
    statusChip();
    var save = function () { var ih = Math.round(stripIn.getBoundingClientRect().height); try { if (ih > 0) { localStorage.setItem(SKEY, String(ih)); localStorage.setItem('xcpets-topstrip-h:any', String(ih)); } else localStorage.removeItem(SKEY); } catch (e) { } };
    /* the reserved height is let go the moment the real bars fill it (or after 40 s, if they never come) */
    var release = function () { if (strip.style.minHeight) strip.style.minHeight = ''; };
    if (w.ResizeObserver) new ResizeObserver(function () { if (stripIn.getBoundingClientRect().height >= (parseFloat(strip.style.minHeight) || 0) - 1) release(); }).observe(stripIn);
    setTimeout(release, 40000);
    d.addEventListener('visibilitychange', function () { if (d.hidden) save(); }); w.addEventListener('pagehide', save);
    return stripIn;
  }
  /* one status chip (Dec 4 2026, Jake: the audits promised to clean the banners up; the flow audit's "one status chip instead of 5-6 phone
   * banners"). On a phone the strip stacked the no-wallet hint, the world bar, the season countdown, the halving ribbon, the Fire Sale and the
   * status line: ~200 px before the game. They fold into one tappable line now ("🟢 978,760 · ❄️ Season in ~2d · 👑 Halving 3 ▾"); a tap opens
   * them all. Warnings stay out of the fold and in full view: an old page (#v2stale), an update to load (#v2upd), slow data (#dataLagBar), and
   * the status line's own text whenever it is not plain "Up to date". Wider screens keep every bar (css/header.css, .ts-chip). Display only. */
  var FOLD = ['ccBar', 'statusLine', 'splitViewBar', 'fireSale', 'seasonBar', 'halvingRibbon'], chipEl = null, chipQ = 0;
  function txt(e) { return String((e && (e.innerText || e.textContent)) || '').replace(/\s+/g, ' ').trim(); }
  function off(e) { return !e || e.hidden || (e.style && e.style.display === 'none'); }
  function chipParts() { var out = [], e;
    e = d.getElementById('statusLine'); if (!off(e)) { var t = txt(e), m = /^(🟢|🟡|🟠|🔴|⚪)?\s*Up to date\s*·\s*block\s*([\d,]+)$/.exec(t); if (e.classList) e.classList.toggle('ts-warn', !m); if (m) out.push((m[1] || '🟢') + ' ' + m[2]); } /* anything but plain Up to date stays in full view (ts-warn) */
    e = d.getElementById('fireSale'); if (!off(e)) out.push('🔥 Fire Sale' + (e.dataset && e.dataset.live ? ' on' : ' soon'));
    e = d.getElementById('seasonBar'); if (!off(e)) { var sm = /\((~[^)]+)\)/.exec(txt(e)); out.push('❄️ Season' + (sm ? ' in ' + sm[1] : '')); }
    e = d.getElementById('halvingRibbon'); if (!off(e)) { var hm = /Halving\s*(\d+)/i.exec(txt(e)); out.push('👑 ' + (hm ? 'Halving ' + hm[1] : 'Halving')); }
    e = d.getElementById('ccBar'); if (!off(e)) out.push('📱 No wallet?');
    return out; }
  function chipPaint() { chipQ = 0; if (!chipEl) return; var parts = chipParts(), open = d.documentElement.classList.contains('ts-open');
    var t = parts.join(' · '), a = open ? '▴' : '▾'; if (chipEl._t !== t + a) { chipEl._t = t + a; chipEl.textContent = ''; var sp = d.createElement('span'); sp.className = 'ts-t'; sp.textContent = t; var ar = d.createElement('b'); ar.textContent = a; chipEl.appendChild(sp); chipEl.appendChild(ar); } chipEl.hidden = !parts.length;
    chipEl.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  function statusChip() { if (chipEl) return; chipEl = d.createElement('button'); chipEl.type = 'button'; chipEl.className = 'ts-chip'; chipEl.id = 'tsChip'; chipEl.hidden = true;
    chipEl.title = 'Game news and status: tap to show or hide'; strip.insertBefore(chipEl, stripIn);
    chipEl.addEventListener('click', function () { d.documentElement.classList.toggle('ts-open'); try { sessionStorage.setItem('xcpets-ts-open', d.documentElement.classList.contains('ts-open') ? '1' : ''); } catch (e) { } chipPaint(); });
    try { if (sessionStorage.getItem('xcpets-ts-open')) d.documentElement.classList.add('ts-open'); } catch (e) { }
    if (w.MutationObserver) new MutationObserver(function () { if (!chipQ) chipQ = setTimeout(chipPaint, 250); }).observe(stripIn, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'data-live'] });
    setInterval(chipPaint, 3000); chipPaint(); }
  function mount(el) { var t = topStrip(); if (!t) return false; if (el.parentNode !== t) t.appendChild(el); return true; }
  /* main top (Nov 26 2026, smooth load, round 2): the cards that late scripts put at the very top of the page body (Play's Today card, the
   * Pantry, the Town bar, the Doom sign, the phone quick links, the tutorial row) arrived one by one between 0.3 s and 2.4 s, each pushing the
   * whole page down (Play on a phone: layout shift 0.9, most of it the 845 px Today card landing at 2.3 s). Every page now has an empty
   * <div id="mainTop"> as the first thing in <main>; the cards go into it in a fixed order (data-mt), and it starts with last visit's layout.
   * Display only. XcpTopStrip.mountMain(el, order) returns false where the page has no <main> (callers keep their old place). */
  var MKEY = 'xcpets-maintop:' + page().replace(/\.html$/, ''), mt = null, ghosts = {}, plan = null;
  try { plan = JSON.parse(ls(MKEY) || 'null'); if (!plan || !plan.length || plan.length > 20) plan = null; } catch (e) { plan = null; }
  /* last visit's slots ([order, px] each) become empty spacers the moment #mainTop is parsed (before the first paint); each real card replaces
   * its own spacer in place, so a late card (Today at ~2 s) no longer pushes the cards under it either. Spacers left after 20 s go. */
  function ghost(t) { if (!plan) return; plan.forEach(function (x) { var o = +x[0] || 0, h = Math.round(+x[1] || 0); if (!(h > 0 && h < 2000) || ghosts[o]) return; for (var c = t.firstElementChild; c; c = c.nextElementSibling) { if (+(c.getAttribute('data-mt') || 0) === o) return; }
      var g = d.createElement('div'); g.className = 'mt-ghost'; g.setAttribute('aria-hidden', 'true'); g.setAttribute('data-mt', String(o)); g.style.height = h + 'px'; ghosts[o] = g; place(t, g, o); });
    plan = null; setTimeout(function () { Object.keys(ghosts).forEach(function (k) { var g = ghosts[k]; if (g && g.parentNode) g.parentNode.removeChild(g); }); ghosts = {}; }, 20000); }
  if (plan && w.MutationObserver) { var mo = new MutationObserver(function () { var t = d.getElementById('mainTop'); if (t) { mo.disconnect(); mainTop(); } }); mo.observe(d.documentElement, { childList: true, subtree: true });
    d.addEventListener('DOMContentLoaded', function () { mo.disconnect(); }); }
  function place(t, el, o) { var before = null; for (var c = t.firstElementChild; c; c = c.nextElementSibling) { if (c !== el && +(c.getAttribute('data-mt') || 0) > o) { before = c; break; } }
    if (el.parentNode !== t || el.nextElementSibling !== before) t.insertBefore(el, before); }
  function slots() { var out = [], kids = []; for (var c = mt.firstElementChild; c; c = c.nextElementSibling) { if (c.className !== 'mt-ghost' && c.getBoundingClientRect().height) kids.push(c); }
    kids.forEach(function (c, i) { var r = c.getBoundingClientRect(), nx = kids[i + 1], h = nx ? nx.getBoundingClientRect().top - r.top : r.height + (parseFloat(getComputedStyle(c).marginBottom) || 0); out.push([+(c.getAttribute('data-mt') || 0), Math.round(h)]); });
    return out; }
  function mainTop() { if (mt && mt.isConnected) return mt; var m = d.querySelector('main'); if (!m) return null;
    mt = d.getElementById('mainTop'); if (!mt) { mt = d.createElement('div'); mt.id = 'mainTop'; m.insertBefore(mt, m.firstChild); }
    ghost(mt);
    var save = function () { if (!mt.isConnected) return; try { var s2 = slots(); if (s2.length) localStorage.setItem(MKEY, JSON.stringify(s2)); else localStorage.removeItem(MKEY); } catch (e) { } };
    d.addEventListener('visibilitychange', function () { if (d.hidden) save(); }); w.addEventListener('pagehide', save);
    return mt; }
  function mountMain(el, order) { var t = mainTop(); if (!t) return false; var o = +order || 0; el.setAttribute('data-mt', String(o));
    var g = ghosts[o]; if (g) { delete ghosts[o]; if (g.parentNode === t) { t.replaceChild(el, g); return true; } }
    place(t, el, o); return true; }
  /* keep height (Nov 26 2026, smooth load): a page part that is filled late (the Petdex grid, the Rankings board) starts at last visit's
   * height, so the footer and everything under it do not jump when it fills. Mark it data-keep-h in the page. The reserve goes away the
   * moment the real content reaches it (checked when the part changes), or after 15 s. Display only. */
  var KKEY = 'xcpets-keeph:' + page().replace(/\.html$/, ''), kRes = null, kPlan = null;
  try { kPlan = JSON.parse(ls(KKEY) || 'null'); } catch (e) { kPlan = null; }
  if (kPlan && typeof kPlan === 'object') { var css = Object.keys(kPlan).filter(function (id) { return /^[\w-]+$/.test(id) && kPlan[id] > 0 && kPlan[id] < 20000; }).map(function (id) { return '#' + id + '{min-height:' + Math.round(kPlan[id]) + 'px}'; }).join('');
    if (css) { kRes = d.createElement('style'); kRes.id = 'keepHRes'; kRes.textContent = css; (d.head || d.documentElement).appendChild(kRes); setTimeout(kDrop, 15000); } }
  function kDrop() { if (kRes && kRes.parentNode) kRes.parentNode.removeChild(kRes); kRes = null; }
  function kFill(el) { var top = el.getBoundingClientRect().top, b = 0; for (var c = el.firstElementChild; c; c = c.nextElementSibling) { var r = c.getBoundingClientRect(); if (r.height) b = Math.max(b, r.bottom - top); } return b; }
  function kWatch() { var els = d.querySelectorAll('[data-keep-h][id]'); if (!els.length) return;
    if (kRes && w.MutationObserver) { var q = 0, chk = function () { q = 0; if (!kRes) return; for (var i = 0; i < els.length; i++) { var h = kPlan && kPlan[els[i].id]; if (h && kFill(els[i]) < h - 1) return; } kDrop(); mo2.disconnect(); };
      var mo2 = new MutationObserver(function () { if (!q) q = setTimeout(chk, 120); }); for (var i = 0; i < els.length; i++) mo2.observe(els[i], { childList: true, subtree: true }); }
    var save = function () { var o = {}; for (var i = 0; i < els.length; i++) { var h = Math.round(kFill(els[i])); if (h > 0) o[els[i].id] = h; } try { localStorage.setItem(KKEY, JSON.stringify(o)); } catch (e) { } };
    d.addEventListener('visibilitychange', function () { if (d.hidden) save(); }); w.addEventListener('pagehide', save); }
  var kGo = function () { try { kWatch(); } catch (e) { } }; if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', kGo); else kGo();
  w.XcpTopStrip = { mount: mount, mountMain: mountMain, chipParts: chipParts, FOLD: FOLD };
  /* other scripts' "Connect to burn" buttons go through the chip, so every page has one way in */
  w.XcpHeader = { connect: function () { if (chip) { try { chip.scrollIntoView({ block: 'nearest' }); } catch (e) { } } connect(); }, paint: function () { paintChip(); }, need: need };

  /* late arrivals: the Simple-menu switch (js/v2-simple.js), the glossary / receipt icons (#ipTools) and the sound button (#xc-music) */
  var busy = false;
  function adopt() { if (busy || !right) return; busy = true;
    try {
      var sm = hdr.querySelector('nav .xc-snav .xc-sm'); if (sm && !panel.contains(sm)) { var g = panel.querySelector('.hd-grp-mode') || group('Menu style'); g.classList.add('hd-grp-mode'); sm.classList.add('hd-item'); g.appendChild(sm); }
      var ip = d.getElementById('ipTools'); if (ip && ip.parentNode !== right) right.insertBefore(ip, chip);
      var mu = d.getElementById('xc-music'); if (mu && mu.parentNode !== right && hdr.contains(mu)) { mu.classList.remove('abs'); right.insertBefore(mu, right.firstChild); }
    } finally { busy = false; } }

  /* boot-look (Nov 26 2026): this file now loads right after </header> (not deferred at the end of the page), so the slim header is built
   * before the first paint. The full header used to paint first and then collapse, pushing the whole page up (the biggest jump on every page). */
  if (d.querySelector('header.nav nav')) build(); else if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', build); else build();
  /* One corner stack (Dec 7 2026, Jake's screenshot: the wallet bar sat on the "3 eggs are hatching" card in Spam City). Every module used to
   * pin its own floating piece to the bottom of the screen at its own spot (20+ of them), so two could land on the same corner. Now the
   * pieces in DOCK (or any body child with data-dock="bl|bc|br") are moved into one fixed #xcDock: one stack per corner on wide screens,
   * one column on narrow ones, so they push each other up instead of covering each other. Full-width bottom bars (BARS, or data-dock-bar)
   * are not moved: the stack rises above them. A new bottom-fixed piece goes in DOCK, BARS or tools/corner-dock-test.js's exempt list
   * (the test fails otherwise); the layout robots flag any two floating pieces that still cover each other ('floating-overlap').
   * Works with js/v2-dock.js (pinned bars -> --dock-h, screens.css rule 7 lifts loose floaters, rule 1 hides them under sheets): the stack
   * measures the same bars and rises as a whole, so pieces inside it turn rule 7's translate off (no double lift); rule 1 still hides them. */
  var DOCK = { bl: ['#xpInc', '#nfeePop', '#xwPill'], bc: ['#xhBar', '#xhPill', '#v2bigwait', '#riskNote', '#dexStaleNote', '#hatchTray', '.htray', '.ip-away', '.ip-tour', '.cl-flash', '.toasts', '.dz-toast', '.shtoast', '.sh-toast'], br: ['#toasts', '.ip-awayfix'] };
  var BARS = ['.mf-tray', '#ptDock', '#bulkRow'], dk = null, dkRO = null, dkWatch = [], dkQ = 0;
  var DK_CSS = '#xcDock{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px) + var(--xcd-lift,0px));z-index:9500;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:8px;pointer-events:none}' +
    '#xcDock>.xcd{display:flex;flex-direction:column;gap:8px;min-width:0;pointer-events:none}#xcDock>.xcd:empty{display:none}' +
    '#xcDock>.xcd-bl{grid-column:1;justify-self:start;align-items:flex-start}#xcDock>.xcd-bc{grid-column:2;justify-self:center;align-items:center}#xcDock>.xcd-br{grid-column:3;justify-self:end;align-items:flex-end}' +
    '#xcDock>.xcd>*{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;translate:none!important;margin:0!important;max-width:100%;box-sizing:border-box;pointer-events:auto}' +
    '#xcDock #xwPill{order:9}#xcDock #nfeePop{order:8}' +
    /* an open dialog wins: the dock drops under every modal (the lowest, .reveal, is z 50), so a toast never covers a sheet's Cancel */
    'body:has(.reveal.on) #xcDock,body:has([aria-modal="true"]:not(.reveal):not([hidden])) #xcDock{z-index:45}' +
    '@media (max-width:1100px){#xcDock{display:flex;flex-direction:column;align-items:stretch}#xcDock>.xcd-bc{order:1}#xcDock>.xcd-br{order:2}#xcDock>.xcd-bl{order:3}}';
  function dkSide(el) { var a = el.getAttribute && el.getAttribute('data-dock'); if (a && DOCK[a]) return a;
    for (var k in DOCK) for (var i = 0; i < DOCK[k].length; i++) { try { if (el.matches(DOCK[k][i])) return k; } catch (e) { } } return ''; }
  function dkBox() { if (dk && dk.isConnected) return dk; if (!d.body) return null;
    if (!d.getElementById('xcDockCss')) { var s = d.createElement('style'); s.id = 'xcDockCss'; s.textContent = DK_CSS; (d.head || d.documentElement).appendChild(s); }
    dk = d.createElement('div'); dk.id = 'xcDock'; ['bl', 'bc', 'br'].forEach(function (k) { var c = d.createElement('div'); c.className = 'xcd xcd-' + k; dk.appendChild(c); }); d.body.appendChild(dk); return dk; }
  function dkLift() { dkQ = 0; if (!dk) return; var H = w.innerHeight || 0, rs = [];
    BARS.concat('[data-dock-bar]', '[data-dock]:not([data-dock=bl]):not([data-dock=bc]):not([data-dock=br])').forEach(function (q) { var els = d.querySelectorAll(q); for (var i = 0; i < els.length; i++) { var e = els[i];
      if (dkWatch.indexOf(e) < 0 && dkRO) { dkWatch.push(e); dkRO.observe(e); }
      var cs = w.getComputedStyle(e); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
      var r = e.getBoundingClientRect(); if (r.height > 1 && r.top < H) rs.push(r); } });
    /* bars stack from the bottom edge up (Gooby's tray rides on the selection bar, lifted by v2-dock): each bar that reaches the one below counts */
    rs.sort(function (a, b) { return b.bottom - a.bottom; }); var floor = H; rs.forEach(function (r) { if (r.bottom >= floor - 40) floor = Math.min(floor, r.top); });
    dk.style.setProperty('--xcd-lift', Math.max(0, Math.round(H - floor)) + 'px'); }
  function dkSoon() { if (!dkQ) dkQ = (w.requestAnimationFrame || setTimeout)(dkLift); }
  function dkAdopt(el) { if (!el || el.nodeType !== 1 || el === dk || el.parentNode !== d.body) return; var k = dkSide(el); if (!k) return;
    var box = dkBox(); if (!box) return; box.querySelector('.xcd-' + k).appendChild(el); }
  function dkStart() { if (!d.body || w.__xcDock) return; w.__xcDock = 1;
    try { dkRO = typeof ResizeObserver === 'function' ? new ResizeObserver(dkSoon) : null; } catch (e) { dkRO = null; }
    Array.prototype.slice.call(d.body.children).forEach(dkAdopt);
    try { new MutationObserver(function (ms) { ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, dkAdopt); }); dkSoon(); }).observe(d.body, { childList: true }); } catch (e) { }
    w.addEventListener('resize', dkSoon); dkSoon(); }
  if (d.body) dkStart(); else d.addEventListener('DOMContentLoaded', dkStart);
  w.XcDock = { DOCK: DOCK, BARS: BARS, lift: function () { dkLift(); }, side: dkSide };
  w.V2Header = { paint: paintChip };
  /* freeze doctor (js/freeze-doctor.js): ?doctor=1 turns it on for this tab, ?doctor=0 off. Diagnostics only, nothing is sent. */
  try { var dq = /[?&]doctor=([01])(?:&|$)/.exec(location.search || ''); if (dq) { if (dq[1] === '1') sessionStorage.setItem('xcpets-doctor', '1'); else sessionStorage.removeItem('xcpets-doctor'); }
    if (sessionStorage.getItem('xcpets-doctor') === '1') { var ds = d.createElement('script'); ds.src = 'js/freeze-doctor.js?v=0000000000'; d.head.appendChild(ds); } } catch (e) {}
})();
