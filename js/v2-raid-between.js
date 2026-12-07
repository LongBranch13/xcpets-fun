/* raid-between (Dec 4 2026; flow audit "Raids: nothing to do between raids", Jake approved the audit's ideas). Display only: no rule, price or burn change.
 * A raid lasts about 3 days and a new boss comes about every 7 days, so most of the week the raid page had nothing to do. Between raids
 * (no raid open) a card under the raid shows:
 *  - ⏳ the next boss: a live countdown (10 minutes a block, an estimate), the opening block, and 📅 a calendar reminder (.ics file, made here);
 *  - 🏅 your raid record: badges, trophies and relics your living pets hold, and your part in the last raid (damage, rank among wallets);
 *  - 💪 get ready: your three hardest hitters and what each hits for at the minimum burn when the boss opens;
 *  - 🥊 spar with the shadow boss: a FREE practice hit (your best hitter, the raid's own damage formula and crit odds), the number pops on the
 *    scene (V2RaidScene.spar). Your best spar is kept on this device. Nothing is burned or sent;
 *  - things to do meanwhile (X Circus, Gooby's, the Rare Room).
 * The raid scene turns to the next boss's shadow with the countdown at the same time (js/v2-raid.js scene()).
 * Test: node tools/raid-between-test.js */
(function (window) {
  'use strict';
  var STAGE = ['Egg', 'Hatchling', 'Juvenile', 'Adult', 'Elder', 'Mythic'], BEST_KEY = 'xcpets-raid-spar-v1';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  function V() { return window.V2Rules || null; }
  /* ---------- pure (tested) ---------- */
  /** eta(blocks) -> "2 days 5 hours" style text, 10 minutes a block */
  function eta(n) { var m = Math.max(0, n | 0) * 10, d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60;
    return d ? d + ' day' + (d === 1 ? '' : 's') + ' ' + h + ' hour' + (h === 1 ? '' : 's') : h ? h + ' hour' + (h === 1 ? '' : 's') + ' ' + mi + ' min' : mi + ' min'; }
  /** between(I, b) -> true when no raid takes hits at block b (none yet, or the last one is over) */
  function between(I, b) { var R = I && I.raid; if (!I || !I.on) return false; if (!R) return true; return !(R.live || (b <= R.end && R.killBlock == null)); }
  /** record(pets) -> { badges, top, kills, relics, pets } over a wallet's living pets */
  function record(pets) { var r = { badges: 0, top: 0, kills: 0, relics: 0, pets: 0 };
    (pets || []).forEach(function (p) { if (!p || p.dead || p.released) return; var b = (p.raidBadges || []).length, t = p.raidTrophies || [], rl = (p.raidRelics || []).length;
      if (b || t.length || rl) r.pets++; r.badges += b; r.relics += rl; t.forEach(function (x) { if (x.kind === 'kill') r.kills++; else r.top++; }); });
    return r; }
  /** mine(R, me) -> { dmg, hits, rank, wallets } for one wallet in one raid (direct hits by the signing wallet; rank among wallets by direct damage) */
  function mine(R, me) { if (!R || !me) return null; var by = {}; (R.hits || []).forEach(function (x) { if (x.owner) by[x.owner] = (by[x.owner] || 0) + (x.hit || 0); });
    var order = Object.keys(by).sort(function (a, b) { return by[b] - by[a] || (a < b ? -1 : 1); }), i = order.indexOf(me);
    return { dmg: by[me] || 0, hits: (R.hits || []).filter(function (x) { return x.owner === me; }).length, rank: i < 0 ? null : i + 1, wallets: order.length }; }
  /** hitters(pets, mult, n) -> the n hardest hitters: living, hatched, biggest raid multiplier, then total stats */
  function hitters(pets, mult, n) { var pw = function (p) { var s = p.stats || {}; return (s.vigor || 0) + (s.spark || 0) + (s.grit || 0) + (s.zoom || 0) + (s.luck || 0); };
    return (pets || []).filter(function (p) { return p && !p.dead && !p.released && !p.community && (p.stage || 0) >= 1; })
      .map(function (p) { return { p: p, m: mult(p), pw: pw(p) }; }).sort(function (a, b) { return b.m - a.m || b.pw - a.pw || a.p.id - b.p.id; }).slice(0, n); }
  /** sparHit(min, m, r1, r2) -> { hit, crit }: the raid's own damage (burn x multiplier / 100) and crit odds (20% 2x, 5% 3x), with two dice in [0,1) */
  function sparHit(min, m, r1, r2) { var crit = r1 < 0.05 ? 3 : r1 < 0.25 ? 2 : 1; return { hit: Math.floor(Number(min) * m * crit / 100), crit: crit, r2: r2 }; }
  /** ics(startMs, title, url) -> an .ics calendar file (one event, 30 minutes, a reminder 15 minutes before) */
  function ics(startMs, title, url) { var z = function (t) { return new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//XCPETS//raid//EN', 'BEGIN:VEVENT', 'UID:raid-' + startMs + '@xcpets.fun', 'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(startMs), 'DTEND:' + z(startMs + 1800000),
      'SUMMARY:' + title, 'DESCRIPTION:The next XCPETS raid boss opens (block times vary\\, so this is an estimate). ' + url, 'URL:' + url,
      'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'); }

  if (typeof module !== 'undefined' && module.exports) module.exports = { eta: eta, between: between, record: record, mine: mine, hitters: hitters, sparHit: sparHit, ics: ics };
  if (!window.document) return;
  var document = window.document, $ = function (id) { return document.getElementById(id); };
  function W() { try { return window.V2Mock && V2Mock.world ? V2Mock.world() : null; } catch (e) { return null; } }
  function tip() { try { var S = window.V2Mock && V2Mock.state && V2Mock.state(); return (S && S.tip) || 0; } catch (e) { return 0; } }
  function me() { return (window.V2Mock && V2Mock.ME) || (window.V2UI && V2UI.ME) || null; }
  function myPets(w, ME) { if (!w || !ME) return []; try { if (window.V2Own && V2Own.ownerPets) return V2Own.ownerPets(w, ME); } catch (e) { } return (w.pets || []).filter(function (p) { return p.owner === ME; }); }
  function best() { try { return JSON.parse(localStorage.getItem(BEST_KEY + ':' + me()) || 'null'); } catch (e) { return null; } }
  function setBest(o) { try { localStorage.setItem(BEST_KEY + ':' + me(), JSON.stringify(o)); } catch (e) { } }
  var K = { key: '', top: null, min: 0, next: 0 };
  function host() { var h = $('raidBetween'), box = $('raidBox'); if (!box) return null; if (!h) { h = document.createElement('div'); h.id = 'raidBetween'; h.className = 'rb-card'; box.parentNode.insertBefore(h, box.nextSibling); } return h; }
  function shown() { var p = $('raidPanel'); return !!(p && !p.hidden && p.getAttribute('aria-hidden') !== 'true' && !p.classList.contains('split-off')); }
  function draw() { var v = V(), w = W(), T = tip(), box = $('raidBox'); if (!v || !v.raidInfo || !w || !T || !box || !shown() || window.XCPETS_RAID_DEMO) return; var b = T + 1, ME = me();
    var RR = w.raids || [], LR = RR[RR.length - 1], key = [T, ME, RR.length, LR && LR.n, LR && LR.settled, LR && LR.killBlock, (w.pets || []).length].join('|');
    if (key === K.key) return tick(); K.key = key;
    var I = v.raidInfo(w, b), h = host(); if (!h) return;
    if (!between(I, b)) { h.hidden = true; document.body.classList.remove('rb-between'); return; }
    h.hidden = false; document.body.classList.add('rb-between');
    var R = I.raid, nx = I.nextOpen, min = v.raidPlan ? v.raidPlan(0, w, b, 0).amount : 69, pets = myPets(w, ME), rec = record(pets), my = R ? mine(R, ME) : null, top = ME ? hitters(pets, v.raidMult, 3) : [];
    K.top = top; K.min = min; K.next = nx;
    var html = '<div class="rb-cd"><div class="rb-h">⏳ NEXT BOSS IN</div><div class="rb-big" id="rbEta">' + (nx > b ? esc(eta(nx - b)) : 'ANY BLOCK NOW') + '</div>' +
      '<div class="small">Raid ' + (R ? R.n + 1 : 1) + ' opens at block <b>' + fmt(nx) + '</b>' + (nx > b ? ' (' + fmt(nx - b) + ' blocks, about ' + esc(new Date(Date.now() + (nx - b) * 600000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })) + ' your time)' : '') + '. The boss is picked by that block’s hash.</div>' +
      (nx > b ? '<button type="button" class="q rb-cal" id="rbCal">📅 Remind me</button>' : '') + '</div>';
    if (R) { html += '<div class="rb-last"><div class="rb-h2">LAST RAID: ' + esc(R.boss && R.boss.name || 'the boss') + ' ' + (R.result === 'won' || R.killBlock != null ? '🏆 DEFEATED' : '💨 ESCAPED') + '</div>' +
      (my && my.dmg ? '<p class="small">You hit for <b>' + fmt(my.dmg) + '</b> in ' + my.hits + ' hit' + (my.hits === 1 ? '' : 's') + ': #' + my.rank + ' of ' + my.wallets + ' wallet' + (my.wallets === 1 ? '' : 's') + '.</p>' : ME ? '<p class="small">You sat this one out. Next time every hit counts.</p>' : '') + '</div>'; }
    if (ME && !(rec.badges || rec.top || rec.kills || rec.relics)) html += '<div class="rb-rec"><div class="rb-h2">🏅 YOUR RAID RECORD</div><p class="small">No raid trophies yet. When a boss falls, every pet that hit it gets a badge, the top 3 get trophies and one lucky pet a relic.</p></div>';
    else if (ME) html += '<div class="rb-rec"><div class="rb-h2">🏅 YOUR RAID RECORD</div><div class="rb-chips"><span>🎖️ ' + fmt(rec.badges) + ' badge' + (rec.badges === 1 ? '' : 's') + '</span><span>🏆 ' + fmt(rec.top) + ' top-3 trophies</span><span>🗡️ ' + fmt(rec.kills) + ' killing blow' + (rec.kills === 1 ? '' : 's') + '</span><span>🍀 ' + fmt(rec.relics) + ' relic' + (rec.relics === 1 ? '' : 's') + '</span></div></div>';
    if (top.length) html += '<div class="rb-ready"><div class="rb-h2">💪 GET READY: YOUR HARDEST HITTERS</div><div class="rb-hit">' + top.map(function (x) { return '<a class="rb-pet" href="pet.html?id=' + x.p.id + '"><canvas width="32" height="32" class="sprite" data-rbp="' + x.p.id + '"></canvas><b>' + esc(x.p.name || 'Pet') + '</b><small>#' + x.p.id + ' · ' + STAGE[x.p.stage] + ' · ×' + (x.m / 100).toFixed(2) + '</small><small>hits ~' + fmt(Math.floor(min * x.m / 100)) + ' at ' + fmt(min) + '</small></a>'; }).join('') + '</div>' +
      '<div class="rb-spar"><button type="button" class="btn rb-sparb" id="rbSpar">🥊 Spar with the shadow boss</button><span class="small" id="rbSparOut">' + sparLine() + '</span></div><p class="small muted">Free practice: nothing is burned. Same damage and crit odds as a real hit at the minimum burn.</p></div>';
    else if (ME) html += '<p class="small">No hatched pets yet. <a href="play.html">Hatch one</a> so it can hit the next boss.</p>';
    html += '<div class="rb-do"><div class="rb-h2">MEANWHILE</div><a class="q" href="fight.html">⚔️ Win gear in X Circus</a><a class="q" href="breed.html">🛎️ Breed stronger hitters at Gooby’s</a><a class="q" href="rare-room.html">🎽 Gear up in the Rare Room</a></div>';
    h.innerHTML = html; paint(h, w); bind(); }
  function sparLine() { var B = best(); return B ? 'Your best spar: <b>' + fmt(B.hit) + '</b>' + (B.crit > 1 ? ' (' + B.crit + '× crit)' : '') + ' by #' + B.petId : 'Tap the shadow on the scene, or this button.'; }
  function paint(root, w) { var R = window.V2Render; if (!R) return; root.querySelectorAll('canvas[data-rbp]').forEach(function (c) { var p = w.byId[c.getAttribute('data-rbp')]; if (!p) return; try { if (R.lazy) R.lazy(c, function () { return R.petFrames(p, w); }, true); else R.paint(c, R.petFrames(p, w)[0]); } catch (e) { } }); }
  function bind() { var s = $('rbSpar'); if (s) s.onclick = spar; var c = $('rbCal'); if (c) c.onclick = function () { var start = Date.now() + Math.max(0, K.next - (tip() + 1)) * 600000, data = ics(start, 'XCPETS raid boss opens (block ' + K.next + ')', 'https://xcpets.fun/raid.html');
      try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar' })); a.download = 'xcpets-raid-' + K.next + '.ics'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); } catch (e) { } }; }
  /** spar(): one free practice hit by your hardest hitter (the next one each tap) on the shadow boss */
  var turn = 0;
  function spar() { var top = K.top || [], v = V(); if (!top.length || !v) { var c = $('raidBetween'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    var x = top[turn++ % top.length], r = sparHit(K.min, x.m, Math.random(), Math.random()), h = { petId: x.p.id, pet: x.p, sp: x.p.species, hit: r.hit, crit: r.crit, name: x.p.name };
    if (window.V2RaidScene && V2RaidScene.spar) V2RaidScene.spar(h); var B = best(); if (!B || r.hit > B.hit) setBest({ hit: r.hit, crit: r.crit, petId: x.p.id });
    var o = $('rbSparOut'); if (o) o.innerHTML = '#' + x.p.id + ' hit the shadow for <b>' + fmt(r.hit) + '</b>' + (r.crit > 1 ? ' · <b>' + r.crit + '× CRIT!</b>' : '') + ' · ' + sparLine(); }
  function tick() { var e = $('rbEta'); if (!e || !K.next) return; var n = K.next - (tip() + 1); e.textContent = n > 0 ? eta(n) : 'ANY BLOCK NOW'; }
  function css() { if ($('rbCss')) return; var st = document.createElement('style'); st.id = 'rbCss';
    st.textContent = '.rb-card{margin:12px 0;padding:12px;border:4px solid #1a0d1f;background:#1a0d1f;color:#fff4d6;box-shadow:5px 5px 0 #000;display:grid;gap:12px}.rb-card[hidden]{display:none}.rb-h{font-family:Bangers,Impact,sans-serif;font-size:20px;letter-spacing:1px;color:#ff9a8a}.rb-big{font-family:Bangers,Impact,sans-serif;font-size:clamp(34px,8vw,56px);line-height:1;color:#ffc93c;text-shadow:3px 3px 0 #000;letter-spacing:1px}' +
      '.rb-h2{font-family:Bangers,Impact,sans-serif;font-size:18px;letter-spacing:1px;color:#fff4d6;margin-bottom:4px}.rb-cal{margin-top:6px}.rb-chips{display:flex;flex-wrap:wrap;gap:6px}.rb-chips span{font-size:12px;font-weight:bold;padding:3px 7px;border:2px solid #000;background:#3a2d55;box-shadow:2px 2px 0 #000}' +
      '.rb-hit{display:flex;gap:8px;flex-wrap:wrap}.rb-pet{display:flex;flex-direction:column;align-items:center;min-width:104px;padding:6px;border:2px solid #000;background:#1a0d1f;color:#fff4d6;text-decoration:none;box-shadow:inset 0 -4px 0 #ff5a4a}.rb-pet canvas{width:56px;height:56px;image-rendering:pixelated}.rb-pet b{font-size:12px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rb-pet small{font-size:10px;color:#93a89a}' +
      '.rb-spar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}.rb-do{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rb-do .rb-h2{width:100%}.rb-card a{color:#ffc93c}.rb-card a.q,.rb-card a.rb-pet{color:#fff4d6}' +
      'body.rb-between #raidBox .rd-next{display:none}'; /* PR 447's short next-raid line: this card carries it */
    (document.head || document.documentElement).appendChild(st); }
  function boot() { if (!$('raidBox')) return; css(); draw(); setInterval(function () { if (!document.hidden) draw(); }, 3000); }
  window.V2RaidBetween = { draw: function () { K.key = ''; draw(); }, spar: spar };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
