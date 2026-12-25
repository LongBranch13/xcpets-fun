/* xc-more.js (Dec 11 2026, Jacob via Jake: "I wasn't able to find the tokenize option ... Did it get moved?"). Display only, every page.
 *
 * Why: phones draw no scrollbar on a sideways-scrolling row, so a row of tabs, chips or filters that ends exactly at a button edge looks
 * complete. The pet page's tab row hid Family, Token and History that way, and Play's quick chips, Gooby's tabs, the Live filters and the
 * Guide's jump row hid buttons the same way. Each row was styled on its own, so the fix is one rule for all of them:
 *
 *   Any row that scrolls sideways (overflow-x auto/scroll in a style sheet or inline) and has buttons or links past its edge fades out on
 *   that side (class xc-more-r / xc-more-l), so the cut-off reads as "more this way". The fade goes once the row is scrolled to that end.
 *
 * Rows are found from the style sheets' own rules, never by walking every element (giant wallets: tools/whole-world-walk-guard-test.js).
 * Test: node tools/xc-more-test.js */
(function (win) {
  'use strict';
  var d = win.document; if (!d || win.XcMore) return;
  /* cheap-scan (Dec 13 2026, wallet ladder giant: pet.html?id=42 load blocked 395 -> 575 / 717 ms once this file was on every page). A scan
   * runs every 2.5 s for the life of the page; it walked every rule of every style sheet again whenever a script added one, ran one
   * querySelectorAll per selector (a whole-page walk each) and kept its rows with indexOf (rows x rows). Now each sheet's rules are read
   * once (SHEETS), the selectors go into ONE querySelectorAll (each checked once on an empty fragment, so a bad one can't break the rest),
   * every size is read before any class is written (one layout), and a hidden tab skips the timer's scan. */
  var SEL = [], ONE = '', nSheets = -1, rows = [], T = 0, SHEETS = typeof WeakMap === 'function' ? new WeakMap() : null, FRAG = /** @type {any} */ (null);
  function css() { if (d.getElementById('xcMoreCss')) return; var s = d.createElement('style'); s.id = 'xcMoreCss';
    var R = 'linear-gradient(to right,#000 calc(100% - 44px),transparent)', L = 'linear-gradient(to left,#000 calc(100% - 44px),transparent)', B = 'linear-gradient(to right,transparent,#000 44px,#000 calc(100% - 44px),transparent)';
    s.textContent = '.xc-more-r{-webkit-mask-image:' + R + ';mask-image:' + R + '}.xc-more-l{-webkit-mask-image:' + L + ';mask-image:' + L + '}.xc-more-l.xc-more-r{-webkit-mask-image:' + B + ';mask-image:' + B + '}';
    (d.head || d.documentElement).appendChild(s); }
  /* every selector whose rule scrolls sideways; read again when a page adds a style sheet (many scripts inject their own) */
  /** @param {string} s */
  function valid(s) { try { (FRAG || (FRAG = d.createDocumentFragment())).querySelector(s); return true; } catch (e) { return false; } }
  function collect() { var ss = d.styleSheets, n = ss ? ss.length : 0; if (n === nSheets) return; nSheets = n; var out = /** @type {Object<string, number>} */ ({});
    /** @param {any} list @param {string[]} acc */
    function walk(list, acc) { for (var i = 0; list && i < list.length; i++) { var r = list[i];
      if (r.cssRules && !r.selectorText) { try { walk(r.cssRules, acc); } catch (e) { } continue; } /* @media and friends */
      var st = r.style; if (!st || !r.selectorText) continue; var ox = st.overflowX || '';
      if (/auto|scroll/.test(ox)) r.selectorText.split(',').forEach(function (s) { s = s.trim(); if (s && !/::?(?:before|after|-webkit-scrollbar)/.test(s)) acc.push(s); }); } }
    for (var i = 0; i < n; i++) { var sh = ss[i], rl = null; try { rl = sh.cssRules; } catch (e) { rl = null; }
      var c = SHEETS && SHEETS.get(sh), len = rl ? rl.length : -1; /* a sheet is read again only when its rule count changes */
      if (!c || c.len !== len) { c = { len: len, sel: [] }; walk(rl, c.sel); if (SHEETS) SHEETS.set(sh, c); }
      c.sel.forEach(/** @param {string} s */ function (s) { out[s] = 1; }); }
    SEL = Object.keys(out).concat(['[style*="overflow-x:auto"]', '[style*="overflow-x: auto"]', '[style*="overflow-x:scroll"]', '[style*="overflow-x: scroll"]']);
    ONE = SEL.filter(valid).join(','); }
  /* measure (layout reads only) then mark (class writes only): a scan reads every row first, so the page lays out once */
  /** @param {any} el @returns {boolean[]} */
  function measure(el) { var max = el.scrollWidth - el.clientWidth, x = Math.abs(el.scrollLeft), rtl = el.scrollLeft < 0;
    var more = max > 4 && el.clientHeight <= 160 && !!el.querySelector('button,a,select,[role="tab"],label,[data-chip]');
    var r = more && x < max - 4, l = more && x > 4; if (rtl) { var t = r; r = l; l = t; } return [r, l]; }
  /** @param {any} el @param {boolean[]} m */
  function mark(el, m) { if (el.classList.contains('xc-more-r') !== m[0]) el.classList.toggle('xc-more-r', m[0]);
    if (el.classList.contains('xc-more-l') !== m[1]) el.classList.toggle('xc-more-l', m[1]); }
  function paint(el) { mark(el, measure(el)); }
  function onScroll(e) { paint(e.currentTarget); }
  var SID = 0;
  function scan() { T = 0; if (!d.body) return; collect(); var seen = [], id = ++SID, L = null;
    try { L = ONE ? d.querySelectorAll(ONE) : []; } catch (e) { L = []; } /* one walk of the page, in page order, each row once */
    for (var i = 0; i < L.length && i < 400; i++) seen.push(L[i]);
    var m = seen.map(function (el) { el._xcSeen = id; if (!el._xcMore) { el._xcMore = 1; el.addEventListener('scroll', onScroll, { passive: true }); } return measure(el); });
    seen.forEach(function (el, k) { mark(el, m[k]); });
    rows.forEach(function (el) { if (el._xcSeen !== id) { el.classList.remove('xc-more-r'); el.classList.remove('xc-more-l'); } }); rows = seen; }
  function sched() { if (!T) { T = 1; setTimeout(scan, 120); } }
  function tick() { if (!d.hidden) scan(); } /* a hidden tab shows nothing; the next visible tick (or visibilitychange) catches up */
  function boot() { css(); scan(); win.addEventListener('resize', sched); win.addEventListener('load', sched); d.addEventListener('visibilitychange', function () { if (!d.hidden) sched(); }); setInterval(tick, 2500); }
  win.XcMore = { scan: scan, paint: paint, selectors: function () { collect(); return SEL.slice(); } };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : this);
