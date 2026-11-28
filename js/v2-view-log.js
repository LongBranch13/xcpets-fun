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
    return fetch(root + '/xp/v1/sync?since=' + since, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      clearTimeout(timer);
      return r.ok ? r.json() : null;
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
      var from = pack ? pack.tip | 0 : (tip > 288 ? tip - 288 : 0);
      return rawSince(root, from).then(function (ans) {
        var raw = ans ? S.rowsToLog((ans.rows && ans.rows.list) || []).filter(function (l) { return l.block > from; }) : [];
        var lines = (pack ? pack.log : []).concat(raw);
        if (!lines.length) return;
        LINES = lines;
        put(LINES);
      });
    }).then(null, function () {});
  }
  function later() { setTimeout(fill, 0); }
  window.addEventListener('xcpets-world-fresh', later);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later);
})();
