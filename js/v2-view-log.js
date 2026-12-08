/* Burn lines for the player's own page. Rankings and the light board do not load this file,
 * so they never request the chain window. The published view stores an empty log. After the
 * first paint this puts lines on the view:
 *  - the replay's own lines of the last 432 blocks, published with the world (V2Split.recentLog, view/p/99903.json; Nov 28 2026:
 *    the raw tag text used before had no pet ids, gear ids or results, so the "while you were away" feed and cemetery animations,
 *    the gear "new" marks, the last Pepe Wheel spin and the burn log saw little or nothing);
 *  - raw tag lines (V2Split.rowsToLog) from /xp/v1/sync for blocks after that world (or the last 288 blocks when a world has none).
 * A newer world object (the page merges pets, follows blocks) gets the same lines back if it comes without any. */
(function () {
  'use strict';
  var started = false, LINES = null;
  function base() {
    var B = window.V2BootSync;
    if (B && B.localOnly && B.localOnly()) return '';
    if (B && B.base) return B.base();
    return '';
  }
  function world() {
    try { return window.V2Mock && V2Mock.world && V2Mock.world(); } catch (e) { return null; }
  }
  function render() { try { if (window.V2UI && V2UI.render) V2UI.render(); } catch (e) {} }
  function put(lines) {
    var cur = world();
    if (!cur || !cur._view || (cur.log && cur.log.length) || !lines || !lines.length) return;
    cur.log = lines.slice();
    render();
  }
  function rawSince(root, since) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} }, 12000);
    /* Dec 3 2026 (cheap-phone audit): '&dt=' too. Without it the server sent the whole Spam City market list (dex: ~690 KB of JSON,
     * ~130 KB on the wire) with every page load, and this file only reads the burn rows. With dt the market part is the few tokens
     * that changed since that block. Same rows. */
    return fetch(root + '/xp/v1/sync?since=' + since + '&dt=' + since, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) return null;
      timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} }, 30000); /* stalled body (Dec 7 2026, soak robot): the limit used to end when the headers arrived, so a reply whose body stopped mid-way never ended; the body now has its own limit */
      return r.json().then(function (v) { clearTimeout(timer); return v; }, function () { clearTimeout(timer); return null; });
    }, function () { clearTimeout(timer); return null; });
  }
  function fill() {
    var S = window.V2Split, w = world(), root, tip;
    if (LINES) { put(LINES); return; }
    if (started || !S || !S.rowsToLog) return;
    if (!w || !w._view) return;
    if (w.log && w.log.length) { started = true; return; }
    root = base();
    if (!root) return;
    started = true;
    tip = w.tip | 0;
    (S.recentLog ? S.recentLog() : Promise.resolve(null)).then(function (pack) {
      /* tip - 287, not 288: the server keeps the last 288 blocks (tip - 287 .. tip) for a short answer; one block older and it sent the
       * whole chain instead (~3.2 MB of JSON) */
      var from = pack ? pack.tip | 0 : (tip > 287 ? tip - 287 : 0);
      return rawSince(root, from).then(function (ans) {
        var raw = ans ? S.rowsToLog((ans.rows && ans.rows.list) || []).filter(function (l) { return l.block > from; }) : [];
        var lines = (pack ? pack.log : []).concat(raw);
        if (!lines.length) return;
        LINES = lines;
        put(LINES);
      });
    }).then(null, function () {});
  }
  /* G Money (Dec 1 2026, 89,000 pets after 18 Shock Boxes: 'the game is not smooth'). A big wallet's pets arrive in owner-page batches and
   * every batch is a new world object with no lines. put() then gave it the lines AND redrew the whole page (V2UI.render), on top of the
   * page's own throttled repaint of that world (js/v2.js freshRender: at most every 4 s while pages arrive). So every batch drew the whole
   * page twice, and each draw grew with the wallet: 8 of the 16 full redraws while his page loaded came from here (~7 s of freezes at
   * phone speed). Now V2Mock.setViewWorld (js/v2-chain.js) hands each new world the lines before anything draws it, so put() finds them and
   * draws nothing; the page's own repaint shows them. Only the first arrival of the lines still redraws (once). Display only. */
  function attach(w) {
    if (!LINES || !w || !w._view || (w.log && w.log.length)) return false;
    w.log = LINES.slice();
    return true;
  }
  window.V2ViewLog = { attach: attach };
  function later() { setTimeout(fill, 0); }
  window.addEventListener('xcpets-world-fresh', later);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later);
})();
