/* XCPETS egg incubator + "Remind me to feed" (Dec 3 2026, new-player audit; Jake: "Yeah build.").
 * Incubator: after a player signs an egg burn (pet:hatch...) or the meal that hatches an egg, a small card shows the egg wobbling under a heat
 * lamp with a timer and "lands with the next Bitcoin block, usually under 10 minutes", instead of one toast and 10 quiet minutes. It reads the
 * ONE pending-burn list (w.V2Mock.myPending) and the world; it never builds its own copy, signs nothing and changes no rule. When the burn lands
 * the card says so (crack + fanfare when sounds are on) and points to the next step.
 * Remind me to feed: a daily calendar event at a time the player picks (.ics file for Apple / Outlook / any calendar, or Google Calendar).
 * Nothing is sent anywhere; the page only builds the file. Shown in the hatch review and on the incubator's "hatched" card.
 * Display only. Test: node tools/incubator-test.js */
(function (w, d) {
  'use strict';
  var KEY = 'xcpets-incubator-v1', RKEY = 'xcpets-feed-remind-v1', TICK = 4000, SHOW_LANDED = 45e3, SLOW_MS = 30 * 60e3, KEEP_MS = 6 * 3600e3, MISS_MS = 5 * 60e3; /* a sent burn can leave the waiting list a little before the burn list shows it */
  function get(k) { try { return JSON.parse(w.localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) w.localStorage.removeItem(k); else w.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* Which of my waiting burns put an egg in the incubator. 'buy' = a burn that buys eggs (pet:hatch, hatchwiz, hatchzap ...); 'hatch' = a meal
   * that names one of my Eggs (stage 0), the meal that hatches it. Pure: (pending list, world, me, next block, rules) -> [{ tx, kind, ids }]. */
  function classify(pend, world, me, nb, V) { var out = [];
    (pend || []).forEach(function (e) { var t = null; try { t = V && V.parseTag ? V.parseTag(e.tag) : null; } catch (x) { t = null; } if (!t || !e.tx) return;
      var at = Number(e.at) || null; if (at && at < 1e12) at *= 1000; /* seconds or ms */
      if (t.action === 'hatchfed') return out.push({ tx: e.tx, kind: 'hatch', ids: [], at: at }); /* Buy and hatch: the pet lands already hatched */
      if (/^hatch/.test(t.action)) return out.push({ tx: e.tx, kind: 'buy', ids: [], at: at });
      var ids = [];
      if (t.action === 'feed') ids = [t.petId]; else if (t.action === 'feedm' || t.action === 'feedl') ids = t.ids || [];
      else if (t.action === 'feedr' && V.feedRunsIds && world) { try { ids = V.feedRunsIds(world, me, t, nb); } catch (x) { ids = []; } }
      if (!ids.length || !world || !world.byId) return;
      var eggs = ids.filter(function (id) { var p = world.byId[id]; return p && (p.stage || 0) === 0 && (!w.V2Own || !w.V2Own.isLiving || w.V2Own.isLiving(p, me, { zombies: false })); });
      if (eggs.length) out.push({ tx: e.tx, kind: 'hatch', ids: eggs.slice(0, 50), at: at }); });
    return out; }

  /* Merge a tick's waiting list into the saved incubator. Returns { st, landed: [entries that just landed] }. A burn that left the waiting
   * list lands only if its tx is in the confirmed rows; otherwise (dropped, replaced) it leaves quietly. Pure. */
  function step(st, now, waiting, confirmed) { st = st && st.e ? st : { e: {} }; var seen = {}, landed = [];
    waiting.forEach(function (x) { seen[x.tx] = 1; var o = st.e[x.tx]; if (!o) st.e[x.tx] = { kind: x.kind, ids: x.ids, t0: x.at && x.at < now ? Math.max(x.at, now - KEEP_MS) : now }; else if (x.ids.length) o.ids = x.ids; });
    Object.keys(st.e).forEach(function (tx) { var o = st.e[tx]; if (seen[tx] || o.landed) return;
      if (confirmed && confirmed[tx]) { o.landed = now; landed.push(o); } else if (!o.miss) o.miss = now; else if (now - o.miss > MISS_MS) delete st.e[tx]; });
    Object.keys(st.e).forEach(function (tx) { var o = st.e[tx]; if (seen[tx]) delete o.miss; if (o.landed && now - o.landed > SHOW_LANDED) delete st.e[tx]; else if (!o.landed && now - o.t0 > KEEP_MS) delete st.e[tx]; });
    return { st: st, landed: landed }; }

  function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }

  /* What the card says for the saved incubator at time now. Pure, for the test. */
  function view(st, now) { var L = { buy: [], hatch: [], landedBuy: [], landedHatch: [] }; if (!st || !st.e) return null;
    Object.keys(st.e).forEach(function (tx) { var o = st.e[tx]; (o.landed ? (o.kind === 'buy' ? L.landedBuy : L.landedHatch) : (o.kind === 'buy' ? L.buy : L.hatch)).push(o); });
    var wait = L.buy.concat(L.hatch); if (!wait.length && !L.landedBuy.length && !L.landedHatch.length) return null;
    if (wait.length) { var t0 = Math.min.apply(null, wait.map(function (o) { return o.t0; })), nh = 0; L.hatch.forEach(function (o) { nh += o.ids.length || 1; });
      var title = L.buy.length && !L.hatch.length ? (L.buy.length === 1 ? 'Your egg is in the incubator' : L.buy.length + ' egg burns in the incubator') : !L.buy.length ? (nh === 1 ? 'Your egg is hatching' : nh + ' eggs are hatching') : 'Eggs in the incubator';
      var slow = now - t0 > SLOW_MS;
      return { state: 'wait', title: title, egg: L.hatch.length && !L.buy.length ? '🐣' : '🥚', timer: mmss(now - t0), slow: slow,
        line: slow ? 'Bitcoin is slow right now (a slow block or busy fees). Your burn is still waiting in line; nothing is lost.' : 'Lands with the next Bitcoin block, usually under 10 minutes. You can leave this page: it waits on the chain.' }; }
    if (L.landedHatch.length) { var ids = [], nn = 0; L.landedHatch.forEach(function (o) { ids = ids.concat(o.ids); nn += o.ids.length || 1; });
      return { state: 'hatched', title: nn === 1 ? 'Hatched! Meet your Hatchling' : nn + ' eggs hatched!', egg: '🐣', ids: ids, line: 'Pets get hungry every game day (about a day). Feed them and they grow, find gear and fight. Miss 7 days and a pet dies.' }; }
    return { state: 'arrived', title: L.landedBuy.length === 1 ? 'Your egg arrived!' : L.landedBuy.length + ' egg burns arrived!', egg: '🥚', line: 'One meal hatches an egg. An egg that is never fed dies in 7 days.' }; }

  // ------------------------------------------------------------------ Remind me to feed (calendar file / Google Calendar)
  var SITE = 'https://xcpets.fun/play.html';
  function pad(n) { return ('0' + n).slice(-2); }
  function firstAt(now, hhmm) { var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '') || [0, 19, 0], t = new Date(now); t.setHours(+m[1], +m[2], 0, 0); if (t.getTime() <= now + 60e3) t.setDate(t.getDate() + 1); return t; }
  function stamp(t) { return t.getFullYear() + pad(t.getMonth() + 1) + pad(t.getDate()) + 'T' + pad(t.getHours()) + pad(t.getMinutes()) + '00'; }
  function utc(t) { return t.getUTCFullYear() + pad(t.getUTCMonth() + 1) + pad(t.getUTCDate()) + 'T' + pad(t.getUTCHours()) + pad(t.getUTCMinutes()) + pad(t.getUTCSeconds()) + 'Z'; }
  var TXT = 'Your XCPETS pets get hungry every game day. One meal each keeps them growing; an egg needs one meal to hatch. Miss 7 days and a pet dies. ' + SITE;
  /* A daily event in the player's own time (floating local time, so it stays at the time they picked when they travel). */
  function ics(now, hhmm) { var s = firstAt(now, hhmm), e = new Date(s.getTime() + 15 * 60e3), uid = 'feed-' + now.toString(36) + '@xcpets.fun';
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//XCPETS//Feed reminder//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + utc(new Date(now)), 'DTSTART:' + stamp(s), 'DTEND:' + stamp(e),
      'RRULE:FREQ=DAILY', 'SUMMARY:🍖 Feed my XCPETS', 'DESCRIPTION:' + TXT.replace(/[,;]/g, '\\$&'), 'URL:' + SITE,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:🍖 Feed my XCPETS', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n'; }
  function gcal(now, hhmm, tz) { var s = firstAt(now, hhmm), e = new Date(s.getTime() + 15 * 60e3);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('🍖 Feed my XCPETS') + '&dates=' + stamp(s) + '/' + stamp(e) +
      '&recur=' + encodeURIComponent('RRULE:FREQ=DAILY') + '&details=' + encodeURIComponent(TXT) + (tz ? '&ctz=' + encodeURIComponent(tz) : ''); }
  function remindSet() { return !!get(RKEY); }
  function tzName() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }

  var CSS = '#xpInc{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9000;width:min(330px,calc(100vw - 24px));background:#141a16;color:#f2f7f3;border:3px solid #3ddc84;border-radius:16px;box-shadow:0 6px 0 #0b0f0c,0 10px 28px rgba(0,0,0,.45);padding:12px 14px 12px 12px;display:flex;gap:12px;align-items:flex-start;font-size:14px;line-height:1.35}' +
    '#xpInc.min{width:auto;padding:6px 12px;border-radius:999px;cursor:pointer}#xpInc.min .xi-body,#xpInc.min .xi-x{display:none}#xpInc.min .xi-lamp{width:34px;height:34px;font-size:22px}#xpInc.min .xi-mt{display:inline}' +
    '#xpInc .xi-mt{display:none;font-weight:700;align-self:center}' +
    '#xpInc .xi-lamp{flex:none;width:62px;height:62px;border-radius:50%;display:grid;place-items:center;font-size:40px;background:radial-gradient(circle at 50% 35%,#ffcf6b 0,#ff8a3d 38%,rgba(255,90,40,.15) 70%,transparent 72%)}' +
    '#xpInc .xi-egg{display:inline-block;transform-origin:50% 85%;animation:xiWob 1.6s ease-in-out infinite}' +
    '#xpInc.done .xi-egg{animation:xiPop .7s cubic-bezier(.3,1.6,.5,1) 1}' +
    '@keyframes xiWob{0%,100%{transform:rotate(0)}15%{transform:rotate(-9deg)}30%{transform:rotate(7deg)}45%{transform:rotate(-4deg)}60%{transform:rotate(0)}}' +
    '@keyframes xiPop{0%{transform:scale(.4)}100%{transform:scale(1)}}' +
    '#xpInc .xi-t{font-weight:800;font-size:16px;margin:0 22px 2px 0}#xpInc .xi-l{opacity:.88;margin:0}#xpInc .xi-tm{font-variant-numeric:tabular-nums;color:#3ddc84;font-weight:700}' +
    '#xpInc .xi-slow{color:#ffcf6b}#xpInc .xi-go{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}#xpInc .xi-go a,#xpInc .xi-go button{font:inherit;font-weight:700;font-size:13px;border-radius:10px;padding:6px 10px;border:2px solid #3ddc84;background:#3ddc84;color:#08130c;text-decoration:none;cursor:pointer}' +
    '#xpInc .xi-go .q{background:transparent;color:#f2f7f3}#xpInc .xi-x{position:absolute;top:6px;right:8px;background:none;border:0;color:#f2f7f3;font-size:18px;cursor:pointer;opacity:.7;padding:2px 6px}' +
    '@media (prefers-reduced-motion:reduce){#xpInc .xi-egg{animation:none}}' +
    '#xpRemind{position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.6);display:grid;place-items:center;overflow:auto;padding:16px}#xpRemind .xr-box{margin:auto;background:#141a16;color:#f2f7f3;border:3px solid #3ddc84;border-radius:16px;max-width:360px;width:100%;padding:16px;font-size:14px;line-height:1.4}' +
    '#xpRemind h3{margin:0 0 6px;font-size:18px}#xpRemind label{display:flex;align-items:center;gap:8px;margin:10px 0;font-weight:700}#xpRemind input{font:inherit;font-size:16px;padding:4px 6px;border-radius:8px;border:2px solid #3ddc84;background:#0b0f0c;color:#f2f7f3}' +
    '#xpRemind .xr-go{display:flex;flex-direction:column;gap:8px;margin-top:10px}#xpRemind .xr-go a,#xpRemind .xr-go button{font:inherit;font-weight:800;text-align:center;border-radius:10px;padding:9px 10px;border:2px solid #3ddc84;background:#3ddc84;color:#08130c;text-decoration:none;cursor:pointer}#xpRemind .xr-go .q{background:transparent;color:#f2f7f3}#xpRemind .xr-ok{color:#3ddc84;font-weight:700;min-height:1.2em;margin:8px 0 0}';
  function css() { if (d.getElementById('xpIncCss')) return; var s = d.createElement('style'); s.id = 'xpIncCss'; s.textContent = CSS; (d.head || d.documentElement).appendChild(s); }

  function remindSheet() { css(); var old = d.getElementById('xpRemind'); if (old) old.remove(); var saved = get(RKEY) || {}, tm = saved.t || '19:00';
    var o = d.createElement('div'); o.id = 'xpRemind'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Remind me to feed');
    o.innerHTML = '<div class="xr-box"><h3>⏰ Remind me to feed</h3><p style="margin:0">Pets get hungry every game day (about a day). One meal each keeps them growing; miss 7 days and a pet dies. Pick a time and add a daily reminder to your own calendar.</p>' +
      '<label>Every day at <input type="time" id="xrTime" value="' + esc(tm) + '"></label>' +
      '<div class="xr-go"><button type="button" id="xrIcs">📅 Add to my calendar</button><a id="xrG" class="q" href="#" target="_blank" rel="noopener">Google Calendar</a><button type="button" class="q" id="xrNo">Not now</button></div>' +
      '<p class="xr-ok" id="xrOk" aria-live="polite"></p><p class="small" style="opacity:.7;margin:6px 0 0">Works with Apple, Google and Outlook calendars. Nothing is sent anywhere: this page only makes the calendar file.</p></div>';
    d.body.appendChild(o);
    function t() { var v = (d.getElementById('xrTime') || {}).value; return /^\d{1,2}:\d{2}$/.test(v || '') ? v : '19:00'; }
    function done(how) { put(RKEY, { t: t(), how: how, at: Date.now() }); d.getElementById('xrOk').textContent = '✓ Reminder ready. Save it in your calendar app.'; paint(); }
    function sync() { d.getElementById('xrG').href = gcal(Date.now(), t(), tzName()); }
    sync(); d.getElementById('xrTime').addEventListener('input', sync);
    d.getElementById('xrG').addEventListener('click', function () { sync(); done('google'); });
    d.getElementById('xrIcs').onclick = function () { var b = new Blob([ics(Date.now(), t())], { type: 'text/calendar' }), u = URL.createObjectURL(b), a = d.createElement('a');
      a.href = u; a.download = 'xcpets-feed-reminder.ics'; d.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30e3); done('ics'); };
    d.getElementById('xrNo').onclick = function () { o.remove(); };
    o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
    d.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { o.remove(); d.removeEventListener('keydown', k); } }); }
  function remindBtn(cls) { var b = d.createElement('button'); b.type = 'button'; b.className = cls || 'btn q'; b.dataset.xpRemind = '1'; b.textContent = remindSet() ? '⏰ Feed reminder set' : '⏰ Remind me to feed'; b.onclick = function (e) { e.preventDefault(); remindSheet(); }; return b; }
  /* The hatch review's after-row: one "Remind me to feed" button (only until a reminder is set). */
  function remindInto(box) { if (!box || remindSet()) { var o = box && box.querySelector('[data-xp-remind]'); if (o) o.remove(); return; } if (box.querySelector('[data-xp-remind]')) return; box.appendChild(remindBtn('btn q')); }

  // ------------------------------------------------------------------ the card
  var ME = null, card = null, minimized = false, lastSt = null;
  function me() { try { return (w.V2Mock && w.V2Mock.ME) || w.localStorage.getItem('xcpets-v2-me') || null; } catch (e) { return null; } }
  function confirmedRows() { var c = {}; try { (w.V2Mock.state().rows || []).forEach(function (r) { if (r && r.tx_hash) c[r.tx_hash] = 1; }); } catch (e) { } return c; }
  function onPlay() { return /play\.html$/.test(w.location.pathname); }
  function dropLanded() { var s = get(KEY); if (s && s.e) { Object.keys(s.e).forEach(function (k) { if (s.e[k].landed) delete s.e[k]; }); put(KEY, s); } }
  function revealUp() { var t = d.getElementById('hatchTray'), b = d.getElementById('packBox'); return !!((t && t.offsetParent !== null && t.children.length) || (b && b.classList.contains('on'))); }
  function paint() { var st = get(KEY), v = view(st, Date.now()); if (v && v.state === 'arrived' && onPlay() && revealUp()) { dropLanded(); v = view(get(KEY), Date.now()); } /* the hatch review / tray takes over */ if (!v) { if (card) { card.remove(); card = null; } return; } css();
    if (!card) { card = d.createElement('div'); card.id = 'xpInc'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite'); d.body.appendChild(card);
      card.addEventListener('click', function (e) { if (card.classList.contains('min')) { minimized = false; card.classList.remove('min'); return; }
        var x = e.target.closest && e.target.closest('.xi-x'); if (!x) return; var s = get(KEY), vv = s && view(s, Date.now()); if (vv && vv.state !== 'wait') { dropLanded(); paint(); return; } minimized = true; card.classList.add('min'); }); }
    var go = '';
    if (v.state === 'arrived') go = onPlay() ? '<button type="button" class="xi-hatch">🥚 Open it</button>' : '<a href="play.html">🥚 Open it</a>';
    if (v.state === 'hatched') go = (v.ids.length === 1 && v.title.indexOf('Meet') >= 0 ? '<a href="pet.html?id=' + encodeURIComponent(v.ids[0]) + '">👀 Meet #' + esc(v.ids[0]) + '</a>' : '<a href="play.html">👀 My pets</a>') + (remindSet() ? '' : '<button type="button" class="q xi-rem">⏰ Remind me to feed</button>');
    card.className = (v.state === 'wait' ? '' : 'done') + (minimized && v.state === 'wait' ? ' min' : '');
    var html = '<div class="xi-lamp" aria-hidden="true"><span class="xi-egg">' + v.egg + '</span></div><span class="xi-mt">' + (v.timer ? '<span class="xi-tm">' + v.timer + '</span>' : esc(v.title)) + '</span>' +
      '<div class="xi-body"><p class="xi-t">' + esc(v.title) + '</p><p class="xi-l' + (v.slow ? ' xi-slow' : '') + '">' + esc(v.line) + '</p>' + (v.timer ? '<p class="xi-l">⏱ Waiting <span class="xi-tm">' + v.timer + '</span></p>' : '') + (go ? '<div class="xi-go">' + go + '</div>' : '') + '</div>' +
      '<button type="button" class="xi-x" aria-label="' + (v.state === 'wait' ? 'Make smaller' : 'Close') + '">' + (v.state === 'wait' ? '–' : '×') + '</button>';
    if (card._html === html) return; card._html = html; card.innerHTML = html; /* same text: leave the buttons alone so a tap is never lost to a repaint */
    var r = card.querySelector('.xi-rem'); if (r) r.onclick = function () { remindSheet(); };
    var h = card.querySelector('.xi-hatch'); if (h) h.onclick = function () { var g = d.querySelector('#hatchTray .htgo'); dropLanded(); paint(); if (g) g.click(); }; }
  function tick() { ME = me(); if (!ME || !w.V2Mock || !w.V2Mock.myPending || !w.V2Rules) return paint();
    var V = w.V2Rules, world = null, nb = 0; try { var S = w.V2Mock.state(); nb = (S.tip || 0) + 1; world = w.V2Mock.world ? w.V2Mock.world() : null; } catch (e) { world = null; }
    var waiting = classify(w.V2Mock.myPending(ME), world, ME, nb, V), st0 = get(KEY);
    if (!waiting.length && !(st0 && st0.e && Object.keys(st0.e).length)) return paint();
    var r = step(st0, Date.now(), waiting, confirmedRows()); put(KEY, r.st);
    if (r.landed.length) { try { if (w.V2Sfx) { w.V2Sfx.crack && w.V2Sfx.crack(); setTimeout(function () { w.V2Sfx.fanfare && w.V2Sfx.fanfare(); }, 250); } } catch (e) { } minimized = false; }
    paint(); }
  w.XcpIncubator = { classify: classify, step: step, view: view, ics: ics, gcal: gcal, remindInto: remindInto, remindSheet: remindSheet, remindSet: remindSet, tick: tick, KEY: KEY, RKEY: RKEY };
  if (w.XCPETS_PRACTICE || /practice/.test(w.location && w.location.pathname || '')) return; /* practice burns are pretend: no incubator there */
  function start() { tick(); setInterval(tick, TICK); w.addEventListener('storage', function (e) { if (e.key === KEY) paint(); }); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(window, document);
