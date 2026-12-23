/* v2-dock.js (Nov 26 2026, Jake: the "gm! Say WAGMI" pop-up sat on top of the Select / Feed selected bar). Display only, every page.
 *
 * Why pop-ups kept covering action bars: every floating thing at the bottom of the screen (news toasts, the hatch tray, Coach Peepo,
 * the wallet pill, the phone hand-off pill...) picks its own spot and its own z-index, and none of them knew a bar was pinned there.
 * Each collision got its own one-off patch (PR 290, PR 297). Now there is one rule for all of them:
 *
 *   1. A pinned action bar (My Pets' selection bar #bulkRow, or anything marked data-dock) is measured here. Its height goes into the
 *      CSS variable --dock-h on <html>, with the class "docked" while it is up.
 *   2. css/screens.css (rule 7) lifts every bottom floater by --dock-h, so it sits just above the bar instead of on it.
 *   3. css/screens.css (rule 1) hides the bars and floaters while a sheet (Sign & burn, Grinder...) is open: nothing covers a burn sheet.
 *
 * A new bottom floater goes in the rule 7 list; tools/dock-test.js fails if one is missing. A new pinned bar gets data-dock (or BARS).
 *
 * XcpDock.busy() (Nov 26 2026, play-test robot: the "13 eggs hatched" box reveal opened a few seconds after load, right as the player
 * tapped "Open" on a pet, and swallowed the tap): true while the player is touching the page (a tap, key, wheel or touch in the last
 * 6 s; not 'scroll', which pages also fire on their own) or picking pets. Every pop-up that opens ON ITS OWN (box reveal, fight replay, community pet arrivals) waits until it is false;
 * pop-ups the player asked for (a tap on the pill, Last hatch, Replay) open at once. One answer, so a new pop-up does not need its own. */
(function (win) {
  'use strict';
  var d = win.document; if (!d || win.XcpDock) return;
  var BARS = '#bulkRow, [data-dock]', root = d.documentElement, last = -1, q = 0;
  var ro = win.ResizeObserver ? new win.ResizeObserver(sched) : null, lastIn = 0, QUIET = 6000;
  function touched() { lastIn = Date.now(); }
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'touchmove'].forEach(function (ev) { try { win.addEventListener(ev, touched, { capture: true, passive: true }); } catch (e) { } });
  /** the player is busy: touched the page in the last ms (default 6 s; a hidden tab is busy too) or is picking pets (My Pets select mode) */
  /* Dec 4 2026 (flow audit: a White Rabbit arrival and Coach "Lucky drop!" tips opened on top of the pet card 15-50 s after load; ideas inventory #3):
   * 2.5 s of quiet was too short (a player reading a card does not tap for a few seconds), and a hidden tab counted as idle, so a scene
   * "played" and was marked seen while nobody looked. Now 6 s of quiet, and a hidden tab is busy. */
  function busy(ms) { var b = d.body; return !!d.hidden || Date.now() - lastIn < (ms || QUIET) || !!(b && b.classList && (b.classList.contains('selmode') || b.classList.contains('mpc-sel'))); }
  /** idle(ms): nothing the player is doing would be covered: not busy (above) and no sheet up. The one test for a pop-up that opens on its own. */
  function idle(ms) { return !busy(ms) && !sheetUp(); }
  /** whenIdle(fn, o): run fn once the page is idle (o.quiet ms of no input, default 6 s; o.every ms between looks, default 1.2 s;
   *  o.max ms: run anyway after this long, but never over an open sheet; o.cancel(): stop waiting when true). Every pop-up that
   *  opens ON ITS OWN goes through this (tools/idle-popups-test.js lists them); one the player asked for opens at once. */
  function whenIdle(fn, o) { o = o || {}; var t0 = Date.now();
    (function look() { try { if (o.cancel && o.cancel()) return; } catch (e) { return; }
      if (idle(o.quiet) || (o.max && Date.now() - t0 > o.max && !sheetUp())) { try { fn(); } catch (e) { if (win.console) win.console.warn('whenIdle', e); } return; }
      setTimeout(look, o.every || 1200); })(); }
  /** height (px) of the pinned bars covering the bottom of the screen; 0 when none */
  function dockHeight() {
    var vh = win.innerHeight || root.clientHeight || 0, h = 0;
    [].forEach.call(d.querySelectorAll(BARS), function (b) {
      if (ro && !b.__xcDock) { b.__xcDock = 1; ro.observe(b); }
      var cs = win.getComputedStyle(b); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return;
      var r = b.getBoundingClientRect(); if (!r.height || r.bottom < vh - 80) return; /* only a bar that sits at the bottom edge */
      h = Math.max(h, vh - r.top);
    });
    return Math.max(0, Math.ceil(h));
  }
  function measure() { q = 0; var h = dockHeight(); if (h === last) return; last = h;
    root.style.setProperty('--dock-h', h + 'px'); root.classList.toggle('docked', h > 0); }
  function sched() { if (q) return; q = 1; (win.requestAnimationFrame || win.setTimeout)(measure); }
  function boot() {
    measure();
    /* body only, never the whole subtree (a subtree observer once froze the cemetery): select mode is a class on <body>, and a new bar is
     * added to <body>. A bar that changes size or hides (display:none) is followed by the ResizeObserver. */
    if (win.MutationObserver && d.body) new win.MutationObserver(sched).observe(d.body, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
    win.addEventListener('resize', sched);
  }
  /** sheetUp(except): a sheet or full-screen scene the player is looking at is open (Nov 28 2026, play-test robot: an egg-crack scene opened over
   * the Grinder and covered GRIND). One answer for every "wait until no sheet is open" check: a .reveal.on sheet, any aria-modal dialog
   * (Grinder, cemetery and gear dialogs, the Sign & burn sheet) or a life scene (.la-ov). Hidden ones (calm mode) and the away card don't count. */
  /* Dec 2 2026 (five-area audit + play-test robot: a fight replay #animBox opened over the Gift picker and covered Select all, Clear,
   * the pet boxes and Cancel). Two lists, the one answer for every page:
   *  SHEETS = what the player opened and is using (sheets, dialogs, pickers, the Grinder, the Dress drawer, life scenes). Every class
   *           a page script gives a full-screen overlay is in SHEETS or AUTO (tools/overlay-list-test.js fails otherwise).
   *  AUTO   = scenes that open on their own (fight / breed replays, cemetery and quest moments, the wheel spin, egg pops, Daily Loot).
   *           They never count as a sheet, queued ones wait for sheetUp() before opening, and an open one steps aside (its own close)
   *           the moment a new sheet opens over it: same z-index overlays stack by when they were first made, not when they opened, so a replay made
   *           later in the page's life sat on top of every sheet opened after it. */
  var SHEETS = '.reveal.on:not(#animBox), [aria-modal="true"]:not(#animBox), .la-ov, .mgr-bg, .fab-bg, .dz-modal, .ip-sheet:not([hidden]), .pk-modal, .qs-modal, .bd-modal, .sg-bg, .cp-bg, .csac-bg, .sh-modal, .sh-ov, .mg-dlg-wrap, .xcs-ov, .cs-ov.on, .fpick, .pn-dlg, .ftg-ov, #petdex:not(.pdx-page), #xhOv, #psOv:not([hidden]), #xpRemind, #wrDlg, #cbOv, .bl-ov, .gt-ov';
  var AUTO = '#animBox, .ca-ov, .qa-ov, .wspin, .eggpop, #dlOv, #wrAge';
  function shown(e) { return !!(e && (e.offsetWidth || e.offsetHeight) && !(e.style && e.style.visibility === 'hidden')); } /* a clip being recorded plays in a hidden copy of its scene: not a sheet */
  function upList(except) { var L = d.querySelectorAll(SHEETS), out = [], i, e;
    for (i = 0; i < L.length; i++) { e = L[i]; if (e.classList.contains('returnov')) continue; if (e.matches && e.matches(AUTO)) continue; if (except && (except === e || (except.contains && except.contains(e)) || (typeof except === 'string' && e.closest && e.closest(except)))) continue; if (shown(e)) out.push(e); }
    return out; }
  function sheetUp(except) { return upList(except).length > 0; }
  /** sceneUp(except) (Dec 6 2026, Jake chose "pop-ups one at a time, never stacked"; Evan's Play at load had a God cutscene, the hatch reveal and
   *  a breed request open at once). sheetUp() leaves out the scenes that open on their own (AUTO), the arrival / farewell cutscenes (.returnov)
   *  and the incoming fight / breed request, so each of those opened over the others. sceneUp() is the one answer for "may a pop-up that opens
   *  ON ITS OWN show now": anything the player is looking at counts, sheets and scenes alike. A pop-up the player asked for still uses sheetUp. */
  var SCENES = AUTO + ', .returnov, #inReqBox.on, #eggPop';
  function sceneUp(except) { if (sheetUp(except)) return true; var L = d.querySelectorAll(SCENES), i, e;
    for (i = 0; i < L.length; i++) { e = L[i]; if (except && (except === e || (except.contains && except.contains(e)) || (typeof except === 'string' && e.closest && e.closest(except)))) continue; if (shown(e)) return true; }
    return false; }
  /** whenFree(fn): run fn once no sheet or scene is up and the player is not tapping or scrolling (the arrival and farewell cutscenes). */
  function whenFree(fn) { (function t() { var b = false; try { b = sceneUp() || busy(); } catch (e) { b = false; } if (b) { setTimeout(t, 1500); return; } fn(); })(); }
  /** stepAside(el, close): a scene that opened on its own (AUTO) calls this when it shows; close() runs once a NEW sheet opens over it.
   *  Sheets already up when it opened don't count (a replay tapped inside a sheet keeps playing). */
  var asides = [], asideT = 0;
  function stepAside(el, close) { if (!el || typeof close !== 'function') return; asides.push({ el: el, close: close, had: upList(el) }); if (!asideT) asideT = setInterval(watchAside, 400); }
  function watchAside() { asides = asides.filter(function (a) { if (!a.el.isConnected || !shown(a.el)) return false; a.had = a.had.filter(shown); /* a sheet closed and opened again is new */
      if (upList(a.el).some(function (e) { return a.had.indexOf(e) < 0; })) { try { a.close(); } catch (x) { } return false; } return true; });
    if (!asides.length) { clearInterval(asideT); asideT = 0; } }
  win.XcpDock = { BARS: BARS, SHEETS: SHEETS, AUTO: AUTO, refresh: sched, height: dockHeight, busy: busy, idle: idle, whenIdle: whenIdle, QUIET: QUIET, sheetUp: sheetUp, sceneUp: sceneUp, SCENES: SCENES, whenFree: whenFree, stepAside: stepAside, _watchAside: watchAside };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
