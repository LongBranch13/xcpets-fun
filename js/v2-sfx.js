/* XCPETS 8-bit sound blips (quick wins, 2026-10-19, DRAFT): WebAudio square/noise blips, no audio files, no network.
 * OFF by default. One shared setting with the X Circus Kekimus announcer speaker (#arVoice, localStorage xcpets-announcer-voice via V2Announcer);
 * the Lair and the motel get the same small 🔇/🔊 toggle. Sounds: coin clink when a burn is signed/sent (wraps V2Wallet.send's success),
 * punch thud on fight hits, door creak at the motel door, crowd roar on a win. Display/sound only; no rule change. */
/* Dec 4 2026 (one sound switch): the on/off, the audio engine and the volume come from window.V2Sound (js/xc-select.js, every page):
 * on() = V2Sound.on('fx'), one shared AudioContext, every tone goes through V2Sound.out() (the volume). Without V2Sound (an old cached
 * page) the old 'xcpets-announcer-voice' key still works. A Legendary or Mythic reveal also gives a short phone buzz when sound is on. */
(function () {
  'use strict';
  var KEY = 'xcpets-announcer-voice', ctx = null;
  function SND() { return window.V2Sound || null; }
  function on() { if (window.V2Clip && V2Clip.recording) return true; /* download-clips-1107: a clip being recorded gets its hit sounds */ try { return SND() ? SND().on('fx') : window.V2Announcer ? V2Announcer.voiceOn() : localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function ac() { if (SND()) return SND().ctx(); if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function dest(a) { var o = SND() && SND().out(); return o || a.destination; }
  /* buzz on Legendary and up (art/sound audit "a short phone buzz"): only with sound on, never with reduced motion */
  function buzz(t) { try { if (t < 3 || !navigator.vibrate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return; navigator.vibrate(t >= 4 ? [60, 40, 60, 40, 140] : [50, 30, 90]); } catch (e) { } }
  function tone(type, f0, f1, dur, vol, delay) { var a = ac(); if (!a) return; var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(dest(a)); o.start(t); o.stop(t + dur + 0.02); }
  function noise(dur, vol, lp, delay, swell) { var a = ac(); if (!a) return; var n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + (delay || 0); s.buffer = b; f.type = 'lowpass'; f.frequency.value = lp || 1200;
    if (swell) { g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + dur); } else { g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); }
    s.connect(f); f.connect(g); g.connect(dest(a)); s.start(t); }
  var CALL = { pepe: 'ribbit', peepo: 'ribbit', kek: 'ribbit', groyper: 'ribbit', homer: 'ribbit', djpepe: 'ribbit', doge: 'yap', dodo: 'squawk', rarepigeon: 'squawk', chud: 'grunt', chad: 'grunt', bobo: 'grunt', mumu: 'moo', wizard: 'hoot' };
  var S = {
    coin: function () { if (!on()) return; tone('square', 988, 0, 0.08, 0.12); tone('square', 1319, 0, 0.22, 0.12, 0.08); },
    punch: function (big) { if (!on()) return; tone('square', big ? 140 : 180, 50, big ? 0.16 : 0.1, big ? 0.3 : 0.2); noise(big ? 0.12 : 0.07, big ? 0.35 : 0.2, 900); },
    creak: function () { if (!on()) return; tone('sawtooth', 220, 330, 0.25, 0.06); tone('sawtooth', 300, 180, 0.35, 0.06, 0.22); },
    roar: function () { if (!on()) return; noise(1.4, 0.28, 1800, 0, true); tone('square', 523, 0, 0.12, 0.08, 0.1); tone('square', 659, 0, 0.12, 0.08, 0.22); tone('square', 784, 0, 0.3, 0.08, 0.34); },
    /* card-shop-scene: shop bell, cat meow, binder page flip, gift wrap rustle, a small click blip */
    bell: function () { if (!on()) return; tone('triangle', 1568, 0, 0.5, 0.1); tone('triangle', 2093, 0, 0.6, 0.07, 0.12); },
    meow: function () { if (!on()) return; tone('square', 700, 1100, 0.12, 0.05); tone('square', 1100, 520, 0.22, 0.05, 0.12); },
    flip: function () { if (!on()) return; noise(0.12, 0.12, 3000); },
    splash: function (big) { if (!on()) return; noise(big ? 0.7 : 0.3, big ? 0.3 : 0.14, big ? 1600 : 2400, big ? 0.05 : 0, true); tone('sine', big ? 520 : 760, big ? 140 : 300, big ? 0.25 : 0.12, 0.08); if (big) { tone('sine', 900, 1400, 0.06, 0.05, 0.45); tone('sine', 1100, 1700, 0.06, 0.05, 0.6); } }, /* POOL DIP: plop / cannonball + bubbles */
    wrap: function () { if (!on()) return; noise(0.35, 0.1, 2400, 0, true); tone('square', 784, 0, 0.08, 0.06, 0.32); tone('square', 1046, 0, 0.14, 0.06, 0.4); },
    blip: function () { if (!on()) return; tone('square', 660, 0, 0.05, 0.06); },
    /* reveal sounds (Nov 23 2026, "who does it best" #2: every hatch, spin and breed gets a rarity sound). Played by js/v2-life-anim.js on its frames. */
    knock: function () { if (!on()) return; tone('square', 300, 200, 0.05, 0.07); },
    crack: function () { if (!on()) return; noise(0.16, 0.3, 4200); tone('square', 1200, 400, 0.08, 0.06); },
    /** reveal(t): t 0 Common .. 3 Legendary, 4 Mythic / Legend find. Longer, higher arpeggio the rarer it is. */
    reveal: function (t) { if (!on()) return; t = Math.max(0, Math.min(4, t | 0)); var N = [[523, 659], [523, 659, 784], [523, 659, 784, 1047], [523, 659, 784, 1047, 1319, 1568], [392, 523, 659, 784, 1047, 1319, 1568, 2093]][t];
      N.forEach(function (f, i) { tone('square', f, 0, 0.1 + (i === N.length - 1 ? 0.25 : 0), 0.07, i * 0.07); });
      if (t >= 3) { noise(0.9, 0.12, 6000, N.length * 0.07, true); tone('triangle', N[N.length - 1] * 2, 0, 0.6, 0.05, N.length * 0.07 + 0.05); buzz(t); } },
    fanfare: function () { if (!on()) return; [[523, 0], [523, 0.12], [523, 0.24], [698, 0.36], [880, 0.62], [784, 0.82], [1047, 1.0]].forEach(function (n, i, a) { tone('square', n[0], 0, i === a.length - 1 ? 0.7 : 0.14, 0.08, n[1]); tone('triangle', n[0] / 2, 0, i === a.length - 1 ? 0.7 : 0.14, 0.06, n[1]); });
      noise(1.6, 0.14, 5000, 1.0, true); },
    munch: function () { if (!on()) return; noise(0.06, 0.16, 1400); tone('square', 240, 160, 0.06, 0.05, 0.02); },
    sad: function () { if (!on()) return; tone('triangle', 392, 0, 0.3, 0.08); tone('triangle', 370, 0, 0.3, 0.08, 0.32); tone('triangle', 349, 0, 0.3, 0.08, 0.64); tone('triangle', 330, 262, 0.8, 0.08, 0.96); },
    /* sound moments (Dec 6 2026, Jake tapped "Build all" on the art/sound audit). All go through on() = V2Sound.on('fx'). */
    /** call(species): the pet's own little voice when you pet it (pet page). Frogs ribbit, dogs yap, birds squawk; every other species
     * gets a chirp at its own pitch, so two species never sound the same. */
    call: function (sp) { if (!on()) return; sp = String(sp || '').replace(/^hyb3?:([a-z]+).*/, '$1'); var k = CALL[sp], h = 0, i;
      for (i = 0; i < sp.length; i++) h = (h * 31 + sp.charCodeAt(i)) >>> 0; var f = 380 + (h % 9) * 55;
      if (k === 'ribbit') { tone('square', 220, 140, 0.07, 0.07); tone('square', 260, 160, 0.09, 0.07, 0.1); }
      else if (k === 'yap') { tone('sawtooth', 620, 380, 0.08, 0.06); noise(0.05, 0.08, 2600); }
      else if (k === 'squawk') { tone('sawtooth', 900, 1400, 0.06, 0.05); tone('sawtooth', 1400, 700, 0.12, 0.05, 0.06); }
      else if (k === 'grunt') { tone('square', 140, 90, 0.16, 0.08); }
      else if (k === 'moo') { tone('sawtooth', 180, 140, 0.35, 0.05); }
      else if (k === 'hoot') { tone('triangle', 520, 0, 0.12, 0.08); tone('triangle', 440, 0, 0.2, 0.08, 0.16); }
      else { tone('square', f, f * 1.5, 0.06, 0.05); tone('square', f * 1.25, f * 1.9, 0.07, 0.05, 0.08); } },
    /** streak(n): a rising chime with one note per streak day (up to 7), played after the loot chest reveal. Day 7 rings out. */
    streak: function (n) { if (!on()) return; n = Math.max(1, Math.min(7, n | 0)); var N = [523, 587, 659, 784, 880, 988, 1047];
      for (var i = 0; i < n; i++) tone('triangle', N[i], 0, i === n - 1 ? 0.35 : 0.09, 0.07, i * 0.08); if (n === 7) tone('square', 2093, 0, 0.5, 0.04, n * 0.08); },
    /** shutter(): the camera click of a Fit check card. */
    shutter: function () { if (!on()) return; noise(0.03, 0.25, 5000); noise(0.05, 0.18, 3000, 0.07); tone('square', 1800, 0, 0.02, 0.03, 0.07); },
    /** jingle(): a pet back from a quest with something to show. */
    jingle: function () { if (!on()) return; [[659, 0], [784, 0.1], [988, 0.2], [1319, 0.32]].forEach(function (n, i, a) { tone('square', n[0], 0, i === a.length - 1 ? 0.3 : 0.09, 0.06, n[1]); }); noise(0.4, 0.06, 7000, 0.32, true); },
    on: on,
    ctx: ac, /* download-clips-1107: V2Clip records this context's sound */
    /** set(v): every 🔊 button: the whole game's sound on/off (V2Sound.speaker); repaints every speaker on the page */
    set: function (v) { if (SND()) SND().speaker(v); else if (window.V2Announcer) V2Announcer.setVoice(v); else try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { } paint(); },
    /** toggle(): a small speaker button for the Lair / motel, same saved setting as the arena announcer button */
    toggle: function (cls) { return '<button type="button" class="q sfx-tog ' + (cls || '') + '" data-sfx="1" aria-pressed="' + (on() ? 'true' : 'false') + '" title="Game sound (one switch for the whole site)">' + (on() ? '🔊' : '🔇') + '</button>'; }
  };
  function paint() { document.querySelectorAll('[data-sfx]').forEach(function (b) { b.textContent = on() ? '🔊' : '🔇'; b.setAttribute('aria-pressed', on() ? 'true' : 'false'); });
    var v = document.getElementById('arVoice'), vo = SND() ? SND().on('voice') : on(); if (v) { v.textContent = (vo ? '🔊' : '🔇') + ' Announcer'; v.setAttribute('aria-pressed', vo ? 'true' : 'false'); } }
  if (SND()) SND().sub(function () { paint(); });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-sfx]'); if (b) { e.preventDefault(); e.stopPropagation(); S.set(!on()); if (on()) S.coin(); return; }
    if (e.target.closest && e.target.closest('#arVoice')) setTimeout(paint, 0); }, true);
  /* the coin clink wraps V2Wallet.send; a page may load this file before v2-wallet.js, so try again once the page has loaded */
  function wrapSend() { if (window.V2Wallet && V2Wallet.send && !V2Wallet.send._sfx && !V2Wallet._sfx) { var orig = V2Wallet.send; V2Wallet.send = function () { var p = orig.apply(this, arguments); if (p && p.then) p.then(function (r) { if (r && r.txid) S.coin(); return r; }, function () { }); return p; }; V2Wallet.send._sfx = 1; V2Wallet._sfx = 1; } }
  wrapSend(); try { document.addEventListener('DOMContentLoaded', wrapSend); window.addEventListener('load', wrapSend); } catch (e) { }
  window.V2Sfx = S;
})();
