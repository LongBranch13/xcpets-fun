/* XCPETS Fire Sale UI (fire-sales, owner approved Oct 22 2026; design/halving-schedule.md 6-7). DISPLAY ONLY: reads V2Rules.fireInfo from the replayed
 * world; burns are still built by the game's confirm flow (V2Rules.planAmount prices the next block) and signed in the player's wallet.
 * Banner + chaos look: pixel flames, panicked pets, a shopkeeper yelling, a siren. The siren is OFF until the player taps 🔈 (no autoplay; choice kept
 * in localStorage). Reduced motion: static banner. ?preview=firesale (live) / ?preview=firesale-warn (warning) fake the state, prices untouched.
 * Saved spins earned by full-price burns are recorded in the replay ledger only (w.fireSpins); nothing about them is shown here yet. */
(function () {
  'use strict';
  var V = window.V2Rules, M = window.V2Mock, R = function () { return window.V2Render; }; if (!V || !V.fireInfo || !M) return;
  var pv = /[?&]preview=firesale(-warn)?\b/.exec(location.search), SK = 'xcpets-firesale-siren', rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Captain Dan yells the sale (owner Oct 22 2026). Lines: data/dan-firesale-lines.json (same {text, added, expires?} schema as data/dan-lines.json). */
  var DL = { core: [{ text: 'FIRE! FIRE! Everything in the barn must burn!', added: '2026-10-22' }], warn: [{ text: 'I smell smoke... Fire Sale in a few blocks!', added: '2026-10-22' }] };
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function lines(g) { var t = today(); return (DL[g] || []).filter(function (l) { return l && l.text && (!l.added || l.added <= t) && (!l.expires || l.expires > t); }); }
  try { var v = ((document.currentScript && document.currentScript.src.split('?v=')[1]) || ''); fetch('data/dan-firesale-lines.json?v=' + v, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.groups && j.groups.core) DL = j.groups; }).catch(function () { }); } catch (e) { }
  function danDraw(f) { var c = document.getElementById('fsDan'); if (!c || !window.DanSprite) return; var x = c.getContext('2d'); if (!x) return; x.clearRect(0, 0, c.width, c.height); DanSprite.draw(x, 0, 1, f); }
  function fmt(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 8 }); }
  function info() { var w = M.world(), S = M.state(), tip = S.tip || w.tip || 0, f = V.fireInfo(w, tip); f.tip = tip; f.w = w;
    if (pv) { var s = pv[1] ? { arm: tip - 2, start: tip + 4, end: tip + 40 } : { arm: tip - 10, start: tip - 4, end: tip + 32 }; f.live = pv[1] ? null : s; f.warning = pv[1] ? s : null; }
    return f; }
  var el, ctx, osc, gain, yi = 0, pets = false;
  /* one-sound-switch (Dec 4 2026): the siren plays only while the game's one sound switch (V2Sfx) is on; turning the siren on turns game sound on */
  function sndOn() { return !window.V2Sfx || V2Sfx.on(); }
  function sirenOn() { try { return localStorage.getItem(SK) === 'on' && sndOn(); } catch (e) { return false; } }
  function siren(on) { try { if (!on) { if (osc) { osc.stop(); osc = null; } return; } if (osc) return; ctx = ctx || (window.V2Sfx && V2Sfx.ctx && V2Sfx.ctx()) || new (window.AudioContext || window.webkitAudioContext)();
      osc = ctx.createOscillator(); gain = ctx.createGain(); gain.gain.value = 0.04; osc.type = 'square'; osc.connect(gain); gain.connect(ctx.destination);
      var t = ctx.currentTime; for (var i = 0; i < 600; i++) { osc.frequency.setValueAtTime(i % 2 ? 660 : 880, t + i * 0.5); } osc.start(); } catch (e) { } }
  function sirenTxt(on) { return on ? '🔊<span class="fs-sl"> Siren on</span>' : '🔈<span class="fs-sl"> Siren off</span>'; } /* phones show the speaker only */
  function build() { el = document.createElement('div'); el.id = 'fireSale'; el.className = 'firesale' + (rm ? ' fs-still' : ''); el.setAttribute('role', 'status');
    var nav = document.querySelector('nav, .nav, header'); if (window.XcpTopStrip && XcpTopStrip.mount(el)) { } /* smooth load: the reserved strip */ else if (nav && nav.parentNode) nav.parentNode.insertBefore(el, nav.nextSibling); else document.body.insertBefore(el, document.body.firstChild);
    el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('#fsSiren'); if (!b) return; var on = !sirenOn(); try { localStorage.setItem(SK, on ? 'on' : 'off'); } catch (er) { } if (on && window.V2Sfx && !V2Sfx.on()) V2Sfx.set(true); b.innerHTML = sirenTxt(on); b.setAttribute('aria-pressed', String(on)); siren(on && !!el.dataset.live); }); }
  function drawPets(w) { if (pets || !R() || !R().animate || !R().petFrames) return; var cvs = el.querySelectorAll('.fs-pet'); if (!cvs.length) return; pets = true;
    var list = (w.pets || []).filter(function (p) { return !p.dead && !p.released && !p.community && p.stage >= 1; }).slice(-40);
    [].forEach.call(cvs, function (cv, i) { var p = list[(i * 13) % Math.max(1, list.length)]; if (!p) return; cv.setAttribute('data-pid', p.id) /* which pet this is: the play-test robot checks each pet picture on the page has one aura (Nov 29 2026) */; try { R().animate(cv, R().petFrames(p, w)); } catch (e) { } }); }
  function render(f) { var s = f.live || f.warning, H = document.documentElement; if (s) H.setAttribute('data-fire', f.live ? 'live' : 'warn'); else H.removeAttribute('data-fire'); if (!s) { if (el) { el.remove(); el = null; pets = false; siren(false); } return; } if (!el) build();
    var live = !!f.live, left = live ? s.end - f.nextBlock : s.start - f.nextBlock /* firesale-countdown-1104: blocks a burn sent now can still land in (live: nextBlock..end-1; warning: until start) */, key = (live ? 'L' : 'W') + s.arm;
    if (el.dataset.key !== key) { el.dataset.key = key; pets = false; var on = sirenOn();
      el.innerHTML = '<div class="fs-flames" aria-hidden="true">' + new Array(24).join('<i></i>') + '</div><div class="fs-body">' +
        (live ? '<b class="fs-title">🔥 FIRE SALE 🔥</b><span class="fs-txt"><span class="fs-txt-l">Every burn costs 31% of the usual amount, meals and community feeding too.</span><span class="fs-txt-s">69% off every burn and meal.</span> <b id="fsLeft"></b></span>' : '<b class="fs-title">🚨 FIRE SALE INCOMING</b><span class="fs-txt">Starts at block ' + fmt(s.start) + '. <b id="fsLeft"></b></span>') +
        (live ? '<div class="fs-pets" aria-hidden="true"><canvas class="fs-pet" width="32" height="32"></canvas><canvas class="fs-pet" width="32" height="32"></canvas><canvas class="fs-pet" width="32" height="32"></canvas></div>' : '') +
        '<span class="fs-dan"><canvas id="fsDan" class="fs-dancv" width="32" height="45" role="img" aria-label="Captain Dan"></canvas><span class="fs-yell" id="fsYell" aria-live="off"></span></span>' +
        '<button type="button" class="q fs-siren" id="fsSiren" aria-label="Fire Sale siren" aria-pressed="' + on + '">' + sirenTxt(on) + '</button></div>'; }
    el.dataset.live = live ? '1' : ''; var lf = document.getElementById('fsLeft'); if (lf) lf.textContent = left + ' block' + (left === 1 ? '' : 's') + (live ? ' left' : ' to go');
    var L = lines(live ? 'core' : 'warn'); if (!L.length) L = lines('core'); var y = document.getElementById('fsYell'); if (y && L.length) y.textContent = L[yi++ % L.length].text; danDraw(!rm && yi % 2);
    if (live) drawPets(f.w); siren(live && sirenOn()); }
  function tick() { if (!(M.ready ? M.ready() : !document.getElementById('v2boot') && (M.state().rows || []).length)) return; try { render(info()); } catch (e) { } }
  function start() { tick(); setInterval(tick, 3000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('xcpets-sound', function () { var on = sirenOn(), b = document.getElementById('fsSiren'); if (b) { b.innerHTML = sirenTxt(on); b.setAttribute('aria-pressed', String(on)); } siren(on && !!(el && el.dataset.live)); });
})();
