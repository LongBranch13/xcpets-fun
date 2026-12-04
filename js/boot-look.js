/* boot-look (Nov 26 2026, Jake: "when you open xcpets.fun you see the regular site then a glitch happens and the doom layer kicks in").
 * Loaded WITHOUT defer in <head>, right after js/maintenance.js, so it runs before the browser paints anything. It decides the page's
 * look once, up front, so the first frame the player sees is already the right one:
 *   - Doom: puts html.dw on and writes the Doom stylesheet as a normal <link> (render-blocking, like style.css), and starts fetching
 *     js/doom-week.js now instead of after the page has finished. Before this the Doom look waited for the deferred scripts and,
 *     on Play, for the chain tip (2.8 s), so the regular site painted first and then "glitched" into Doom.
 * DISPLAY ONLY. This is the ONE Doom switch for the pages (js/v2-events.js and js/doom-week.js read XcpBootLook.doom).
 * To stop Doom: set DOOM to false here and bump this file's ?v= on every page. ?doom=1 / ?doom=0 still force it on / off.
 * Practice pages never get Doom (same as before). Nothing here reads or writes pet state, rules or the wallet. */
(function () {
  'use strict';
  var DOOM = true; /* Doom 2 (owner Nov 23 2026: "On until I say stop"); doom-week.js still keeps its START block */
  /* Doom ends at Kekmas (block 979,058, owner Nov 30 2026). This file runs before the chain tip is known, so it skips Doom once doom-week.js
   * has seen the tip past its END block in this browser, and for everyone from Dec 8 2026 (a day or two after that block). */
  try { if (localStorage.getItem('xcpets-doom-over') || Date.now() >= Date.UTC(2026, 11, 8)) DOOM = false; } catch (e) { if (Date.now() >= Date.UTC(2026, 11, 8)) DOOM = false; }
  var d = document, root = d.documentElement;
  function flag(k) { var m = new RegExp('[?&]' + k + '=([01])\\b').exec(location.search); return m ? m[1] : null; }
  var practice = /practice/i.test(location.pathname || ''), df = flag('doom');
  var doom = !practice && df !== '0' && (df === '1' || DOOM);
  /* the Doom files carry their own tokens (bumped with the files; this file's token is bumped after them) */
  var DW_CSS = 'css/doom-week.css?v=0982146202', DW_JS = 'js/doom-week.js?v=00604a336a';
  if (doom) {
    root.classList.add('dw');
    /* document.write while <head> is still being parsed = a parser-inserted stylesheet: the browser holds the first paint until it is
     * loaded, exactly like the page's own CSS. appendChild would NOT block the paint (that is the flash we are removing). */
    var css = '<link rel="stylesheet" id="dwCss" href="' + DW_CSS + '">';
    try { if (d.readyState === 'loading') d.write(css); else throw 0; } catch (e) { var l = d.createElement('link'); l.rel = 'stylesheet'; l.id = 'dwCss'; l.href = DW_CSS; d.head.appendChild(l); }
    /* the Doom script (candles, signs, showcase art): fetched now, runs as soon as the page is parsed */
    var s = d.createElement('script'); s.src = DW_JS; s.async = true; (d.head || root).appendChild(s);
  }
  /* first-home (Dec 3 2026, new-player audit; Jake liked it): a brand-new visitor's Home (no wallet ever used here, first 3 visits) shows the
   * game and its button first. The chain status line and the Doom banner wait (css/front.css html.fv-new); they come back after 3 visits
   * or once a wallet is connected. Display only. */
  var fresh = false;
  try { var pth = location.pathname; if (/(^|\/)(index\.html)?$/.test(pth) && !localStorage.getItem('xcpets-v2-me')) { var hn = (+localStorage.getItem('xcpets-home-n') || 0) + 1; localStorage.setItem('xcpets-home-n', String(hn)); fresh = hn <= 3; } } catch (e) { }
  if (fresh) root.classList.add('fv-new');
  /* no-me (Dec 3 2026, fresh-eyes replay: 4-6 bars before any content for someone with no pets): a browser with no wallet set has no pets,
   * so "Your pets are updated" means nothing to it (css/screens.css html.no-me; the Verify bar goes only on a first-visit Home). */
  try { if (!localStorage.getItem('xcpets-v2-me')) root.classList.add('no-me'); } catch (e) { }
  window.XcpBootLook = { doom: doom, DOOM: DOOM, practice: practice, fresh: fresh };
})();
