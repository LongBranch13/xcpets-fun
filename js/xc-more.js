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
  var SEL = [], nSheets = -1, rows = [], T = 0;
  function css() { if (d.getElementById('xcMoreCss')) return; var s = d.createElement('style'); s.id = 'xcMoreCss';
    var R = 'linear-gradient(to right,#000 calc(100% - 44px),transparent)', L = 'linear-gradient(to left,#000 calc(100% - 44px),transparent)', B = 'linear-gradient(to right,transparent,#000 44px,#000 calc(100% - 44px),transparent)';
    s.textContent = '.xc-more-r{-webkit-mask-image:' + R + ';mask-image:' + R + '}.xc-more-l{-webkit-mask-image:' + L + ';mask-image:' + L + '}.xc-more-l.xc-more-r{-webkit-mask-image:' + B + ';mask-image:' + B + '}';
    (d.head || d.documentElement).appendChild(s); }
  /* every selector whose rule scrolls sideways; read again when a page adds a style sheet (many scripts inject their own) */
  function collect() { var ss = d.styleSheets, n = ss ? ss.length : 0; if (n === nSheets) return; nSheets = n; var out = {};
    function walk(list) { for (var i = 0; list && i < list.length; i++) { var r = list[i];
      if (r.cssRules && !r.selectorText) { try { walk(r.cssRules); } catch (e) { } continue; } /* @media and friends */
      var st = r.style; if (!st || !r.selectorText) continue; var ox = st.overflowX || '';
      if (/auto|scroll/.test(ox)) r.selectorText.split(',').forEach(function (s) { s = s.trim(); if (s && !/::?(?:before|after|-webkit-scrollbar)/.test(s)) out[s] = 1; }); } }
    for (var i = 0; i < n; i++) { var rl = null; try { rl = ss[i].cssRules; } catch (e) { rl = null; } walk(rl); }
    SEL = Object.keys(out).concat(['[style*="overflow-x:auto"]', '[style*="overflow-x: auto"]', '[style*="overflow-x:scroll"]', '[style*="overflow-x: scroll"]']); }
  function paint(el) { var max = el.scrollWidth - el.clientWidth, x = Math.abs(el.scrollLeft), rtl = el.scrollLeft < 0;
    var more = max > 4 && el.clientHeight <= 160 && !!el.querySelector('button,a,select,[role="tab"],label,[data-chip]');
    var r = more && x < max - 4, l = more && x > 4; if (rtl) { var t = r; r = l; l = t; }
    if (el.classList.contains('xc-more-r') !== r) el.classList.toggle('xc-more-r', r);
    if (el.classList.contains('xc-more-l') !== l) el.classList.toggle('xc-more-l', l); }
  function onScroll(e) { paint(e.currentTarget); }
  function scan() { T = 0; if (!d.body) return; collect(); var seen = [];
    SEL.forEach(function (s) { var L; try { L = d.querySelectorAll(s); } catch (e) { return; } for (var i = 0; i < L.length && i < 400; i++) if (seen.indexOf(L[i]) < 0) seen.push(L[i]); });
    seen.forEach(function (el) { if (!el._xcMore) { el._xcMore = 1; el.addEventListener('scroll', onScroll, { passive: true }); } paint(el); });
    rows.forEach(function (el) { if (seen.indexOf(el) < 0) { el.classList.remove('xc-more-r'); el.classList.remove('xc-more-l'); } }); rows = seen; }
  function sched() { if (!T) { T = 1; setTimeout(scan, 120); } }
  function boot() { css(); scan(); win.addEventListener('resize', sched); win.addEventListener('load', sched); setInterval(scan, 2500); }
  win.XcMore = { scan: scan, paint: paint, selectors: function () { collect(); return SEL.slice(); } };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : this);
