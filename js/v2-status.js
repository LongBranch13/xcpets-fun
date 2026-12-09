/* Status line (Nov 22 2026, plan item "a status line"). Display only, one tiny extra read (status.json, every 5 minutes).
 * One slim line under the header on every game page: which block the page shows, whether that is current, and any known issue
 * the team posted in /status.json, so players don't hard-reset again and again when something is already known (Jacob did).
 *   🟢 Live · block 977,075          checked against the chain and at most 3 blocks behind the newest tip the page knows
 *   🟢 Live · block N                also: a published-world page whose own pets the server sent at the newest block (live pets, Nov 28 2026)
 *   🟢 Up to date · block N          the server's published world (rebuilt every 6 blocks), at most 8 behind; past 3 it adds 'updating…' (the count in the hover)
 *   📦 Saved copy · block N          the page still shows its saved or published copy while it reads the chain
 *   🟡 Catching up · block N         the data-lag bar (js/v2-datalag.js) or the chain line (#v2stale) already explains; this line stays short
 *   ⚠️ <known issue>                 from status.json { "issue": "text", "level": "warn" | "info" }; empty issue = nothing shown
 * Edit status.json in the repo (merge to main) to post or clear a notice. Practice pages are skipped (pretend chain). */
(function () {
  'use strict';
  if (/practice/.test(location.pathname)) return;
  var d = document, issue = null;
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css() {
    if (d.getElementById('stCss')) return; var s = d.createElement('style'); s.id = 'stCss';
    s.textContent = '#statusLine{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:12px;line-height:1.3;padding:4px 10px;margin:0 auto;opacity:.9}' +
      '#statusLine .st-dot{font:10px "Press Start 2P",monospace;letter-spacing:.5px}#statusLine .st-issue{padding:2px 8px;border-radius:6px;border:1px solid #e0a800;background:rgba(255,200,60,.14)}' +
      '#statusLine .st-issue.info{border-color:#3fa7ff;background:rgba(63,167,255,.12)}';
    d.head.appendChild(s);
  }
  function line() {
    var el = d.getElementById('statusLine'); if (el) return el;
    css(); el = d.createElement('div'); el.id = 'statusLine'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    var nav = d.querySelector('header.nav, header, nav'); if (window.XcpTopStrip && XcpTopStrip.mount(el)) { } /* smooth load: the reserved strip under the header */ else if (nav && nav.parentNode) nav.parentNode.insertBefore(el, nav.nextSibling); else d.body.insertBefore(el, d.body.firstChild);
    return el;
  }
  function loadIssue() {
    try {
      fetch('/status.json?cb=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        issue = j && j.issue ? { text: String(j.issue).slice(0, 240), level: j.level === 'info' ? 'info' : 'warn' } : null; paint();
      }, function () { });
    } catch (e) { }
  }
  var last = '', T0 = Date.now();
  function paint() {
    var M = window.V2Mock, S = null; try { S = M && M.state ? M.state() : null; } catch (e) { S = null; }
    var tip = S && S.tip, F = (window.V2Sales && V2Sales.feed) || {}, ref = Math.max((S && S.chainTip) || 0, (S && S.feedTip) || 0, F.tip || 0);
    /* the published world (S.view) is rebuilt every 6 blocks, so up to 8 behind the node's tip is its normal state, not 'catching up' */
    var view = !!(S && S.view && !S.verified), hTip = 0; try { hTip = view && window.V2Split && V2Split.healthTip ? +V2Split.healthTip() || 0 : 0; } catch (e) { hTip = 0; }
    if (hTip > ref) ref = hTip;
    /* live pets (Nov 28 2026): the server sent this wallet's pets at the newest block (js/v2-split.js liveFollow), so the page is live even
     * while the published world waits for its next build */
    var live = S && S.view && S.liveTip > 0 && S.liveTip >= ref ? S.liveTip : 0;
    var behind = tip && ref ? ref - Math.max(tip, live) : 0;
    /* Dec 9 2026 (soak: tabs followed every block for 1.5 h yet said 'Bitcoin not reachable · block 979,384', the block they opened at):
     * the block shown is the newest one this wallet's pets are at, live or not */
    var shown = Math.max(tip || 0, (S && S.view && S.liveTip) || 0);
    var lag = !!(d.getElementById('dataLagBar') || d.getElementById('v2stale') || behind > (view ? 8 : 3));
    /* Nov 23 2026: a page painted from the server's published world (S.view) is current once it is within 3 blocks of the newest tip the
     * page knows. It used to say 'Saved copy · checking the chain' until a burn or Verify ran the full check, which read as stuck. Burns still
     * get that full check before anything is signed (js/v2-split.js checkPlans); this line is display only. */
    /* Dec 3 2026 replay audit (truth check A2): with every Bitcoin read failing, ref was only the game server's own tip, so "Up to date"
     * compared the server with itself and stayed green while the server was stuck. After a minute with no Bitcoin height of its own the
     * line says so instead. */
    var noBtc = view && !(S.chainTip > 0) && Date.now() - T0 > 60000;
    var fresh = view && ref > 0 && !lag && !noBtc;
    var head = !(M && M.state) ? '' : !tip ? '<span class="st-dot">⏳ Loading</span>' : lag ? '<span class="st-dot">🟡 Catching up</span> · block ' + fmt(shown) : fresh && live ? '<span class="st-dot" title="Your pets are at the newest block, sent by the game server as each block lands. Burns get one more check before you sign.">🟢 Live</span> · block ' + fmt(live) : noBtc && !lag ? '<span class="st-dot" title="The game server says this is the newest block, but this page could not reach Bitcoin to check it. Burns still get the full check before you sign.">🟡 Bitcoin not reachable</span> · block ' + fmt(shown) : fresh ? '<span class="st-dot" title="Built by the game server from the chain. Burns get one more check before you sign.">🟢 Up to date</span> · block ' + fmt(shown) + (behind > 3 ? ' · <span title="' + behind + ' newer blocks come in the next update">updating…</span>' : '') /* plain words (Dec 6 2026 playthrough audit: "4/5 newer blocks in the next update" read as jargon); the count stays in the hover */ : !S.verified ? '<span class="st-dot">📦 Saved copy</span> · block ' + fmt(shown) + ' · checking the chain' : '<span class="st-dot">🟢 Live</span> · block ' + fmt(shown);
    var html = head + (update ? ' <button type="button" class="st-issue info" style="cursor:pointer;font:inherit;color:inherit" onclick="location.reload()" title="XCPETS was updated since this page was opened">🔄 Update ready · Reload</button>' : '') + (issue ? ' <span class="st-issue ' + issue.level + '">' + (issue.level === 'info' ? 'ℹ️ ' : '⚠️ ') + esc(issue.text) + '</span>' : '');
    if (html === last) return; last = html; var el = line(); el.innerHTML = html; el.hidden = !html;
  }
  /* Dec 9 2026 (soak: tabs left open across a deploy ran the old scripts for hours, with no word until a burn was refused with 'reload'):
   * every 10 minutes a visible tab reads its own page again and compares the version tokens of its scripts (stamped per file at deploy).
   * Different = an update is out: a small Reload button joins the status line. Never reloads by itself (a player may be mid-burn). */
  var update = false, UPD_MS = 10 * 60 * 1000;
  function tokens(html) { var o = {}; String(html || '').replace(/src="(js\/[^"?]+)\?v=([0-9A-Za-z]+)"/g, function (_, f, v) { o[f] = v; return _; }); return o; }
  function mine() { var o = {}, list = d.querySelectorAll('script[src]'); for (var i = 0; i < list.length; i++) { var m = /(js\/[^?]+)\?v=([0-9A-Za-z]+)/.exec(list[i].getAttribute('src') || ''); if (m) o[m[1]] = m[2]; } return o; }
  function checkUpdate() {
    if (update || d.hidden || typeof fetch !== 'function' || !/^https?:$/.test(location.protocol || '')) return;
    var have = mine(); if (!Object.keys(have).length) return;
    try {
      fetch(location.pathname + '?fresh=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
        var now = tokens(html), old = Object.keys(have).filter(function (f) { return now[f] && now[f] !== have[f] && !/^0+$/.test(now[f]); });
        if (old.length) { update = true; last = ''; paint(); }
      }, function () { });
    } catch (e) { }
  }
  /* a sign that an update is out (the game server's live answer is for other rules): look now, at most once a minute */
  var soonAt = 0;
  function checkSoon() { if (update || Date.now() - soonAt < 60000) return; soonAt = Date.now(); checkUpdate(); }
  function start() { paint(); setInterval(paint, 3000); loadIssue(); setInterval(loadIssue, 5 * 60 * 1000); setInterval(checkUpdate, UPD_MS); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  window.V2Status = { paint: paint, checkSoon: checkSoon };
})();
