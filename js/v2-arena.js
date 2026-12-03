/* XCPETS X Circus Kekimus battle arena (DRAFT 2026-10-19, battle-arena branch; NOT LIVE). Display + burn-composer only, on top of the EXISTING on-chain fight flow:
 * pet:fight:A:B (690, opens a challenge to pet B, 144-block window) and pet:accept:ID (690, only B's owner; loser gives one gear piece, black eye).
 * No new rules, tags or amounts. "Post challenge" fills the existing #fMine/#fTheirs and clicks #fGo (the same path the face-off button uses);
 * "Accept" calls the same confirmPlans('Accept fight N', [{ tag: 'pet:accept:N', amount: 690 }]) as the current Battles panel. The site never signs:
 * the wallet does. Random pairing is a documented later idea (PROJECT_BRIEF), not built. */
(function () {
  'use strict';
  /* power-tooltip-values (Oct 25 2026, display only): hovers show the pet's real numbers (js/v2-power-tip.js) */
  function ptA(p) { return window.V2PowerTip ? V2PowerTip.attr(V2PowerTip.power(p)) : ''; } 
  var V = window.V2Rules, $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function pow(p) { return window.UXB && UXB.power ? UXB.power(p) : Object.keys(p.stats || {}).reduce(function (a, k) { return a + (p.stats[k] || 0); }, 0); }
  function score(w, p) { var s = window.PetScore && PetScore.of(w, p); return s ? s.score : null; }
  function left(n) { return n <= 0 ? 'expiring' : n >= 12 ? '~' + Math.round(n / 6) + ' h (' + n + ' blk)' : '~' + n * 10 + ' min (' + n + ' blk)'; }
  function lbl(w, id) { var p = w.byId[id]; return (p ? esc(p.name) + ' ' : '') + '<span class="muted">#' + id + '</span>'; }
  function card(w, p, o) { if (!p) return '<div class="ar-pet">?</div>'; var s = p.stats || {}, sc = score(w, p), FT = window.V2FightTag; /* fight-owner-labels */
    return '<div class="ar-pet' + (FT && FT.mine(p) ? ' fme' : '') + '">' + (FT ? FT.html(p, o) + '<br>' : '') + '<b>' + lbl(w, p.id) + '</b><div class="ar-sub">' + esc(V.petSpeciesLabel ? V.petSpeciesLabel(p) : p.species) + ' · ' + esc(p.stageName || '') + (p.blackEye ? ' · 🤕' : '') + '</div>' +
      '<div class="ar-st"><span' + ptA(p) + '>⚡' + pow(p) + '</span> <span' + (window.V2PowerTip ? V2PowerTip.attr(V2PowerTip.stats(p)) : ' title="Vigor/Spark/Grit/Zoom/Luck"') + '>V' + (s.vigor | 0) + ' S' + (s.spark | 0) + ' G' + (s.grit | 0) + ' Z' + (s.zoom | 0) + ' L' + (s.luck | 0) + '</span>' + (sc != null ? ' · ⭐' + sc : '') + '</div></div>'; }
  /** pure data, testable in Node: open challenges, recent results, leaderboard */
  var DC = { w: null, tip: -1, n: -1, r: null }; /* place audit Dec 3 2026: the leaderboard walks every pet; once per world and block, not per render */
  function data(w, tip) { tip = tip || w.tip || 0; var nf = (w.fights || []).length + ':' + (w.fights || []).filter(function (f) { return f.status !== 'open'; }).length; if (DC.w === w && DC.tip === tip && DC.n === nf && DC.r) return DC.r; var r = data0(w, tip); DC = { w: w, tip: tip, n: nf, r: r }; return r; }
  function data0(w, tip) {
    var open = w.fights.filter(function (f) { return f.status === 'open' && (V.span ? V.span((tip + 1), f.block) : (tip + 1) - f.block) <= V.FIGHT_WINDOW; }).map(function (f) { return { f: f, left: f.expires - tip }; }).sort(function (a, b) { return a.left - b.left; });
    var done = w.fights.filter(function (f) { return f.status === 'done'; }).sort(function (a, b) { return b.acceptBlock - a.acceptBlock || b.id - a.id; });
    var lb = w.pets.filter(function (p) { return (p.wins || 0) + (p.losses || 0) > 0 && !p.released; }).map(function (p) { var f = p.wins + p.losses, s = window.PetScore && PetScore.of(w, p);
      return { p: p, wins: p.wins || 0, losses: p.losses || 0, rate: f ? p.wins / f : 0, bpts: s ? s.breakdown.battles.points : null }; })
      .sort(function (a, b) { return b.wins - a.wins || b.rate - a.rate || a.p.id - b.p.id; });
    return { open: open, done: done, lb: lb }; }
  var shown = { res: 8, lb: 10 };
  /* arena-replay (owner Oct 19 2026 11 PM CT): '▶ Replay' on the sand next to the Announcer. Target = the fight the scene last showed, else the newest finished fight.
   * When a newer fight lands, the target jumps to it with 'New fight! ▶ Replay #N' (older fights stay in More fights). Unlimited replays: no once-flags; a tap mid-fight restarts. */
  var RP = { pin: 0, known: 0, fresh: false, LS: 'xcpets-arena-seen' };
  RP.seen = function () { try { return +localStorage.getItem(RP.LS) || 0; } catch (e) { return 0; } };
  RP.mark = function (id) { try { if (id > RP.seen()) localStorage.setItem(RP.LS, String(id)); } catch (e) { } };
  RP.paint = function (done) { var b = $('arReplay'), w = window.V2UI && V2UI.world(); if (!b || !w) return; var top = done[0]; if (!top) { b.hidden = true; return; }
    if (RP.known && top.id > RP.known) { RP.pin = 0; RP.fresh = true; } else if (!RP.known && top.id > RP.seen() && RP.seen()) RP.fresh = true;
    RP.known = Math.max(RP.known, top.id); var f = (RP.pin && w.fights[RP.pin - 1]) || top; RP.cur = f.id; var nw = RP.fresh && f.id === top.id;
    b.hidden = false; b.textContent = (nw ? 'New fight! ' : '') + '▶ Replay #' + f.id; b.classList.toggle('ar-rp-new', nw); b.setAttribute('aria-label', 'Replay fight ' + f.id);
    b.onclick = function () { var g = V2UI.world().fights[RP.cur - 1]; if (!g || !window.V2ArenaScene) return; RP.fresh = false; RP.mark(RP.known); V2ArenaScene.sequence(g, { restart: true }); };
    if (!$('arClip')) clipLib(function () { if ($('arClip') || !b.parentNode) return; var d = V2Clip.arenaButton(function () { return V2UI.world().fights[RP.cur - 1]; }); d.id = 'arClip'; d.className = 'q ar-ann ar-ann-sand'; d.style.top = '6px'; d.style.right = '6px'; d.style.bottom = 'auto'; /* top-right over the stands: never over the fighters */ b.parentNode.insertBefore(d, b.nextSibling); try { if (getComputedStyle(d).position !== 'absolute') d.style.top = d.style.right = d.style.bottom = ''; } catch (e) { } }); else $('arClip').hidden = b.hidden; };
  /* download-clips-1107: ⬇️ Download (js/v2-clip.js, loaded on first use with this file's own ?v=) */
  function clipLib(cb) { if (window.V2Clip) return cb(); var P = window.__clipP; if (!P) { P = window.__clipP = new Promise(function (res) { var me = document.querySelector('script[src*="js/v2-arena.js"]'), v = me && /[?&]v=([0-9a-z]+)/.exec(me.src), t = document.createElement('script'); t.src = 'js/v2-clip.js' + (v ? '?v=' + v[1] : ''); t.onload = t.onerror = function () { res(); }; document.head.appendChild(t); }); } P.then(function () { if (window.V2Clip) cb(); }); }
  RP.onShow = function (f) { if (!f) return; RP.pin = f.id; if (f.id === RP.known) { RP.fresh = false; RP.mark(f.id); } var w = window.V2UI && V2UI.world(); if (w) RP.paint(data(w).done); };
  window.V2ArenaReplay = RP;
  function render(w) { var box = $('arenaBody'), U = window.V2UI; if (!box || !U || !w) return; var ME = U.ME, tip = (U.S && U.S().tip) || w.tip, d = data(w, tip);
    var my = U.fighters(w, ME), th = U.fighters(w, ME, true);
    if (window.V2Lookup) V2Lookup.mount($('battlePanel') || box, { id: 'fightLook', mode: 'fight', onReady: function () { if (U.render) U.render(); } });
    var o = function (p) { return '<option value="' + p.id + '">' + esc(p.name) + ' #' + p.id + ' · ⚡' + pow(p) + '</option>'; };
    var SP = window.V2Sponsor, st = SP ? SP.state : null; if (SP) { SP.load(tip); st = SP.state; } /* fixed rotating sponsor, no reads */
    
    var CH = window.V2ArenaScene ? V2ArenaScene.champion(w) : null;
    var h = '<div class="ar-scene"><canvas id="arScene" width="320" height="180" role="img" aria-label="X Circus Kekimus arena: crowd in the stands, a tunnel, and ' + (CH ? 'the champion statue of ' + esc(CH.p.name) + ' #' + CH.p.id + ' (' + CH.streak + '-win streak)' : 'an empty plinth awaiting a champion') + '"></canvas><div class="ar-sandbtns"><button type="button" class="q ar-ann ar-ann-sand ar-rp-sand" id="arReplay" hidden>▶ Replay</button><button type="button" class="q ar-ann ar-ann-sand" id="arVoice" aria-pressed="' + (window.V2Announcer && V2Announcer.voiceOn() ? 'true' : 'false') + '">' + (window.V2Announcer && V2Announcer.voiceOn() ? '🔊' : '🔇') + ' Announcer</button></div></div>' + '<div class="ar-hist"><h3 class="ar-h">📜 More fights <span class="muted small">· tap ▶ Replay</span></h3><div id="arHist"></div></div>' + (SP ? '<div class="ar-wallwrap">' + SP.billboard(st || SP.compute([], tip)) + '</div>' : '') + '<div id="arChalSlot"></div><div class="ar-post ar-post-help">' +
      '<div class="small ar-hint">Juvenile+ pets · 1 battle per pet per day · winner takes a gear piece</div><details class="small muted ar-help"><summary>How fights work</summary>Burns <code>pet:fight:YOURS:THEIRS</code>, ' + fmt(V.COSTS.fight) + ' XCPETS. The owner of the other pet has ' + V.FIGHT_WINDOW + ' blocks to accept (' + fmt(V.COSTS.accept) + '). Loser hands over one gear piece and gets a black eye. You sign in your wallet.' + (V.ACTIVATE_FIGHT_GEAR_BLOCK != null ? ' From block ' + fmt(V.ACTIVATE_FIGHT_GEAR_BLOCK) + ', fights use only the gear your pet wears on chain: gear you put on in Play on this device shows on your pet but does not fight.' : '') + '</details></div>';
    h += '<h3 class="ar-h">📯 Open challenges (' + d.open.length + ')</h3>' + (d.open.length ? '<div class="ar-list">' + d.open.map(function (x) { var f = x.f, B = w.byId[f.b], mineB = B && B.owner === ME;
      return '<div class="ar-row' + (mineB ? ' ar-mine' : '') + '"><div class="ar-vs">' + card(w, w.byId[f.a], B) + '<span class="ar-x">VS</span>' + card(w, B, w.byId[f.a]) + '</div><div class="ar-meta">fight ' + f.id + ' · ⏳ ' + left(x.left) + ' · accept by block ' + fmt(f.expires) +
        (mineB ? (function (y) { return y ? ' <span class="small mr-no">🚫 Can\'t accept: ' + esc(y) + '</span>' : ' <button type="button" class="btn ico-flame" data-aracc="' + f.id + '">Accept · ' + fmt(V.COSTS.accept * V.acceptCost(w, f.id) / V.acceptCost(null, 0)) + '</button>'; })(window.V2UI && V2UI.sendWhy ? V2UI.sendWhy({ tag: 'pet:accept:' + f.id }) : null) : ' <span class="muted small">waiting for #' + f.b + '’s owner</span>') + '</div></div>'; }).join('') + '</div>'
      : '<p class="muted small">No open challenges right now. Post one above.</p>');
    h += '<div class="ar-cols"><div hidden><h3 class="ar-h">📜 Recent results</h3>' + (d.done.slice(0, shown.res).map(function (f) {
      return '<div class="ar-res">🏆 ' + lbl(w, f.winner) + ' beat ' + lbl(w, f.loser) + (f.spoils ? ' · took ' + esc(f.spoils.label) : '') + ' <span class="muted small">blk ' + fmt(f.acceptBlock) + '</span>' + (function (sl) { return sl ? ' <span class="sp-card small">· ' + esc(sl) + '</span>' : ''; })(SP && st ? SP.line(st, f.acceptBlock) : '') + ' <button type="button" class="q" data-arview="' + f.id + '">▶</button></div>'; }).join('') || '<p class="muted small">No fights yet.</p>') + '</div>';
    h += '<div><h3 class="ar-h">🥇 Arena leaderboard</h3>' + (d.lb.length ? '<table class="ar-lb"><tr><th>#</th><th>Pet</th><th>W</th><th>L</th><th>Win %</th><th title="Pet Score battles points (max 100)">⭐ Btl</th></tr>' + d.lb.slice(0, shown.lb).map(function (x, i) {
      return '<tr' + (x.p.owner === ME ? ' class="ar-mine"' : '') + '><td>' + (i + 1) + '</td><td>' + lbl(w, x.p.id) + '</td><td>' + x.wins + '</td><td>' + x.losses + '</td><td>' + Math.round(100 * x.rate) + '%</td><td>' + (x.bpts == null ? '–' : x.bpts) + '</td></tr>'; }).join('') + '</table>' : '<p class="muted small">No battles yet.</p>') + '</div></div>';
    /* arena-sharp-text (owner 9:34 PM CT): ONE Challenge area. The old 'Post a challenge' dropdowns are gone; the Face-off card (#battlePanel, js/ux-batch.js) moves in here
     * under the sand. Same burns: Challenge fills #fMine/#fTheirs and clicks #fGo (pet:fight:A:B), Accept = pet:accept:N. #battlePanel is parked outside before the re-render so it survives. */
    var bp = $('battlePanel'); if (bp && box.contains(bp)) box.parentNode.insertBefore(bp, box.nextSibling);
    box.innerHTML = h; var stg = $('arStage'), nsc = box.querySelector('.ar-scene'); if (stg && nsc) { stg.innerHTML = ''; stg.appendChild(nsc); } /* living-scenes: the arena sits first, above the title */ var slot = $('arChalSlot'); if (bp && slot) slot.appendChild(bp); var dl = /^#battle-(\d+)$/.exec(location.hash || ''); if (dl && !render._dl) { render._dl = 1; if (window.UXB && UXB.battleWith) UXB.battleWith(Number(dl[1])); setTimeout(function () { var ap = $('battlePanel') || $('arenaPanel'); if (ap) ap.scrollIntoView({ block: 'start' }); }, 300); } if (window.V2ArenaScene) V2ArenaScene.mount($('arScene'), w);
    var RV = window.V2Rivals ? V2Rivals.rivals(w) : {};
    if (window.V2Picker && $('arHist')) V2Picker.mount($('arHist'), { w: w, me: ME, per: 8, sorts: ['newest', 'score', 'power'], records: function () { return d.done.map(function (f) { var A = w.byId[f.a], B = w.byId[f.b], k = f.a < f.b ? f.a + ':' + f.b : f.b + ':' + f.a, r = RV[k];
        return { key: String(f.id), f: f, pets: [A, B].filter(Boolean), newest: f.acceptBlock * 1e4 + f.id, html: function (rr, sort) { var sl = SP && st ? SP.line(st, f.acceptBlock) : '', top = (sort === 'score' || sort === 'power') && window.V2Picker && V2Picker.stat ? [A, B].filter(Boolean).map(function (p) { return V2Picker.stat(w, p, sort); }).join(' vs ') + ' · ' : ''; /* fix-display-mismatch: show the sorted-by number */
          return '<b>#' + f.a + ' vs #' + f.b + '</b><span>🏆 ' + esc(String((w.byId[f.winner] || {}).name || '#' + f.winner).slice(0, 10)) + '</span><small>' + top + (r && r.n >= 2 ? '⚔️ rivals · ' : '') + 'blk ' + fmt(f.acceptBlock) + '</small><em class="ar-rp-tag">▶ Replay #' + f.id + '</em>'; } }; }); },
      onPick: function (r) { if (window.V2ArenaScene) V2ArenaScene.sequence(r.f, { restart: true }); else U.playFight(r.f); } });
    var rp = /^#replay-(\d+)$/.exec(location.hash || ''); if (rp && !render._rp && w.fights[rp[1] - 1]) { render._rp = 1; setTimeout(function () { if (window.V2ArenaScene) V2ArenaScene.sequence(w.fights[rp[1] - 1]); }, 600); }
    RP.paint(d.done);
    if ($('arVoice')) $('arVoice').onclick = function () { var on = !V2Announcer.voiceOn(); V2Announcer.setVoice(on); this.textContent = (on ? '🔊' : '🔇') + ' Announcer'; this.setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) V2Announcer.speak('Announcer on'); };
    /* Quick match + Post now live in the Challenge card (js/ux-batch.js paintFace) */
    box.querySelectorAll('[data-aracc]').forEach(function (x) { x.onclick = function () { var id = x.dataset.aracc; U.confirmPlans('Accept fight ' + id, [{ tag: 'pet:accept:' + id, amount: (V2Rules.acceptCost ? V2Rules.acceptCost(V2Mock.world(), +(id)) : 690) }], function () { U.afterAccept(id); }); }; });
    box.querySelectorAll('[data-arview]').forEach(function (x) { x.onclick = function () { var fv = w.fights[x.dataset.arview - 1]; if (window.V2ArenaScene) V2ArenaScene.sequence(fv, { restart: true }); else U.playFight(fv); }; }); }
  window.V2Arena = { render: render, data: data };
})();
