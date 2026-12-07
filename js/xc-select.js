/* low-friction-1102 (owner, Nov 2 2026; PREVIEW, display only, no rule change): <xc-select> replaces every native dropdown (select element) on the site.
 * Same API as a one-choice native select element (value, selectedIndex, options, selectedOptions, length, disabled, focus(), 'input' + 'change'
 * events that bubble, <option>/<optgroup> children, selected attrs), so every existing handler, sort, filter and setting keeps working.
 *  - up to 6 short options -> tappable chips (a radio group: Tab in, arrow keys move + pick, Enter/Space pick)
 *  - more options -> one button that opens a searchable bottom sheet (slides up on phones; pet ids get their pet thumbnail).
 *    Keyboard: Enter / Space / Arrow Down opens, type to search, arrows move, Enter picks, Esc closes. No burns, no rules here. */
(function () {
  'use strict';
  if (!window.customElements || window.customElements.get('xc-select')) return;
  var CHIP_MAX = 6, CHIP_CHARS = 64, PAGE = 150, NONE = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function txt(o) { return String(o.textContent || '').replace(/\s+/g, ' ').trim(); }
  var SHADOW_CSS = ':host{display:inline-flex;vertical-align:middle;max-width:100%;font:inherit;color:inherit}:host([hidden]){display:none!important}' +
    '.chips{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center}' +
    'button{font:inherit;font-size:inherit;color:var(--ink,#e9fbe9);background:#1f2d23;border:2px solid #000;border-radius:8px;padding:5px 9px;min-height:32px;cursor:pointer;line-height:1.2;text-align:left}' +
    'button:hover{border-color:#3ddc84}button:focus-visible{outline:2px solid #ffc93c;outline-offset:1px}' +
    '.chip[aria-checked="true"]{background:#3ddc84;color:#04130a;font-weight:700}' +
    'button[disabled]{opacity:.5;cursor:not-allowed}.grp{font-size:.8em;opacity:.7;margin:0 2px 0 6px}' +
    '.open{display:inline-flex;align-items:center;gap:6px;max-width:100%}.open .lb{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:min(60vw,320px)}.open .ar{opacity:.8}';
  var SHEET_CSS = '.xcs-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99990;display:flex;align-items:flex-end;justify-content:center}' +
    '.xcs-sh{background:#101812;color:var(--ink,#e9fbe9);border:2px solid #3ddc84;border-bottom:0;border-radius:14px 14px 0 0;width:100%;max-width:560px;max-height:78vh;display:flex;flex-direction:column;box-shadow:0 -6px 24px rgba(0,0,0,.6);transform:translateY(0);transition:transform .22s ease-out;font-size:14px}' +
    '.xcs-ov.in .xcs-sh{transform:translateY(100%)}@media (prefers-reduced-motion:reduce){.xcs-sh{transition:none}}' +
    '.xcs-hd{display:flex;gap:8px;align-items:center;padding:10px 12px 6px}.xcs-hd b{flex:1;font-size:13px}.xcs-grab{width:44px;height:5px;border-radius:3px;background:#3ddc84;opacity:.6;margin:8px auto 0}' +
    '.xcs-x{background:#1f2d23;color:inherit;border:2px solid #000;border-radius:8px;min-width:40px;min-height:36px;font:inherit;cursor:pointer}' +
    '.xcs-q{margin:0 12px 6px;padding:9px 10px;background:#0a0f0b;color:inherit;border:1px solid #2c4a36;border-radius:8px;font:inherit}' +
    '.xcs-ls{overflow:auto;padding:0 8px 12px;overscroll-behavior:contain}.xcs-g{font-size:11px;opacity:.7;padding:8px 6px 2px;text-transform:uppercase;letter-spacing:.05em}' +
    '.xcs-o{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:none;color:inherit;border:2px solid transparent;border-radius:8px;padding:7px 8px;min-height:40px;font:inherit;cursor:pointer}' +
    '.xcs-o:hover,.xcs-o.act{border-color:#3ddc84;background:#16241a}.xcs-o[aria-selected="true"]{background:#3ddc84;color:#04130a;font-weight:700}.xcs-o[disabled]{opacity:.45;cursor:not-allowed}' +
    '.xcs-o canvas{width:32px;height:32px;image-rendering:pixelated;flex:none}.xcs-more{margin:6px auto;display:block}.xcs-none{padding:10px;opacity:.7}' +
    '@media (min-width:700px){.xcs-ov{align-items:center}.xcs-sh{border-radius:14px;border-bottom:2px solid #3ddc84;max-height:70vh}}';
  function sheetCss() { if (document.getElementById('xcsCss')) return; var s = document.createElement('style'); s.id = 'xcsCss'; s.textContent = SHEET_CSS; (document.head || document.documentElement).appendChild(s); }
  function petOf(v, label) { if (!/^\d+$/.test(v) || label.indexOf('#' + v) < 0) return null; var U = window.V2UI, w = null; try { w = U && U.world && U.world(); } catch (e) { w = null; } return w && w.byId ? w.byId[Number(v)] || null : null; }
  function thumb(p) { var U = window.V2UI; try { var d = U && U.cardFor && U.cardFor(p, U.world()), c = d && d.querySelector('canvas'); if (c) { c.removeAttribute('style'); c.className = ''; return c; } } catch (e) { } return null; }

  class XcSelect extends HTMLElement {
    constructor() { super(); this._sel = null; this._sr = this.attachShadow({ mode: 'open' }); this._sr.innerHTML = '<style>' + SHADOW_CSS + '</style><span class="root" part="root"></span>'; this._root = this._sr.querySelector('.root'); this._mo = null; this._t = 0; }
    static get observedAttributes() { return ['disabled', 'aria-label', 'title']; }
    attributeChangedCallback() { this._render(); }
    connectedCallback() { var self = this;
      ['value', 'selectedIndex', 'disabled'].forEach(function (k) { if (Object.prototype.hasOwnProperty.call(self, k)) { var v = self[k]; delete self[k]; self[k] = v; } });
      if (!this._mo) { this._mo = new MutationObserver(function () { self._render(); }); this._mo.observe(this, { childList: true, subtree: true, attributes: true, characterData: true }); }
      this._render(); }
    get type() { return 'select-one'; }
    get options() { var a = Array.prototype.slice.call(this.querySelectorAll('option')); a.item = function (i) { return a[i] || null; }; a.namedItem = function (n) { return a.filter(function (o) { return o.id === n || o.getAttribute('name') === n; })[0] || null; }; return a; }
    get length() { return this.querySelectorAll('option').length; }
    _cur() { var a = this.options; if (this._sel === NONE) return null; if (this._sel && a.indexOf(this._sel) >= 0) return this._sel;
      var s = null; a.forEach(function (o) { if (o.hasAttribute('selected')) s = o; }); if (s) return s;
      for (var i = 0; i < a.length; i++) if (!a[i].disabled && !(a[i].parentNode && a[i].parentNode.disabled)) return a[i]; return a[0] || null; }
    get value() { var o = this._cur(); return o ? o.value : ''; }
    set value(v) { v = String(v == null ? '' : v); var o = this.options.filter(function (x) { return x.value === v; })[0]; this._sel = o || NONE; this._render(); }
    get selectedIndex() { var o = this._cur(); return o ? this.options.indexOf(o) : -1; }
    set selectedIndex(i) { var o = this.options[Number(i)]; this._sel = o || NONE; this._render(); }
    get selectedOptions() { var o = this._cur(); return o ? [o] : []; }
    get disabled() { return this.hasAttribute('disabled'); }
    set disabled(b) { if (b) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }
    get name() { return this.getAttribute('name') || ''; }
    item(i) { return this.options[i] || null; }
    add(o, before) { if (before == null) this.appendChild(o); else this.insertBefore(o, typeof before === 'number' ? this.options[before] || null : before); }
    remove(i) { if (typeof i === 'number') { var o = this.options[i]; if (o) o.remove(); } else HTMLElement.prototype.remove.call(this); }
    checkValidity() { return true; }
    focus(opt) { var b = this._root.querySelector('[tabindex="0"]') || this._root.querySelector('button'); if (b) b.focus(opt); }
    blur() { var a = this._sr.activeElement; if (a) a.blur(); }
    showPicker() { this._open(); }
    _pick(o) { if (this.disabled || !o || o.disabled) return; var was = this._cur(); this._sel = o; this._render(); if (was !== o) { this.dispatchEvent(new Event('input', { bubbles: true, composed: true })); this.dispatchEvent(new Event('change', { bubbles: true })); } }
    _items() { var out = []; this.options.forEach(function (o) { var g = o.parentNode && o.parentNode.tagName === 'OPTGROUP' ? o.parentNode : null; out.push({ o: o, g: g ? g.getAttribute('label') || '' : '', dis: o.disabled || !!(g && g.disabled), label: txt(o) }); }); return out; }
    _chipMode(items) { if (this.hasAttribute('data-sheet')) return false; if (items.length > CHIP_MAX) return false; var n = 0; items.forEach(function (x) { n += x.label.length; }); if (n > CHIP_CHARS) return false; return !items.some(function (x) { return petOf(x.o.value, x.label); }); }
    _render() { var self = this, items = this._items(), cur = this._cur(), dis = this.disabled, al = this.getAttribute('aria-label') || this.getAttribute('title') || '';
      if (this._chipMode(items)) {
        var h = '<span class="chips" role="radiogroup"' + (al ? ' aria-label="' + esc(al) + '"' : '') + '>', lastG = null;
        items.forEach(function (x, i) { if (x.g && x.g !== lastG) h += '<span class="grp">' + esc(x.g) + '</span>'; lastG = x.g; var on = x.o === cur;
          h += '<button type="button" class="chip" role="radio" data-i="' + i + '" aria-checked="' + on + '" tabindex="' + (on || (!cur && i === 0) ? 0 : -1) + '"' + (dis || x.dis ? ' disabled' : '') + '>' + esc(x.label) + '</button>'; });
        this._root.innerHTML = h + '</span>';
        this._root.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { self._pick(items[+b.dataset.i].o); var n = self._root.querySelector('[data-i="' + b.dataset.i + '"]'); if (n) n.focus(); };
          b.onkeydown = function (e) { var k = e.key, en = items.map(function (x, i) { return x.dis ? -1 : i; }).filter(function (i) { return i >= 0; }), at = en.indexOf(+b.dataset.i), nx = null;
            if (k === 'ArrowRight' || k === 'ArrowDown') nx = en[(at + 1) % en.length]; else if (k === 'ArrowLeft' || k === 'ArrowUp') nx = en[(at - 1 + en.length) % en.length]; else if (k === 'Home') nx = en[0]; else if (k === 'End') nx = en[en.length - 1];
            if (nx == null) return; e.preventDefault(); self._pick(items[nx].o); var n = self._root.querySelector('[data-i="' + nx + '"]'); if (n) n.focus(); }; });
      } else {
        this._root.innerHTML = '<button type="button" class="open" aria-haspopup="listbox"' + (al ? ' aria-label="' + esc(al) + ': ' + esc(cur ? txt(cur) : '') + '"' : '') + ' tabindex="0"' + (dis ? ' disabled' : '') + '><span class="lb">' + esc(cur ? txt(cur) : '—') + '</span><span class="ar" aria-hidden="true">▾</span></button>';
        var b = this._root.querySelector('button'); b.onclick = function () { self._open(); }; b.onkeydown = function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); self._open(); } };
      } }
    _open() { if (this.disabled) return; sheetCss(); var self = this, items = this._items(), cur = this._cur(), opener = this._root.querySelector('button'), shown = PAGE, act = -1, al = this.getAttribute('aria-label') || this.getAttribute('title') || (this.closest('label') ? txt(this.closest('label')).replace(txt(this), '').trim() : '') || 'Choose';
      var ov = document.createElement('div'); ov.className = 'xcs-ov in'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', al);
      ov.innerHTML = '<div class="xcs-sh"><div class="xcs-grab" aria-hidden="true"></div><div class="xcs-hd"><b>' + esc(al) + '</b><button type="button" class="xcs-x" aria-label="Close">✕</button></div>' + (items.length > 8 ? '<input type="search" class="xcs-q" placeholder="Search ' + items.length.toLocaleString('en-US') + '…" aria-label="Search ' + esc(al) + '">' : '') + '<div class="xcs-ls" role="listbox" aria-label="' + esc(al) + '"></div></div>';
      document.body.appendChild(ov); requestAnimationFrame(function () { ov.classList.remove('in'); });
      var q = ov.querySelector('.xcs-q'), ls = ov.querySelector('.xcs-ls'), list = [];
      function close(back) { document.removeEventListener('keydown', key, true); ov.remove(); if (back !== false && self.isConnected) self.focus(); }
      function draw() { var s = q ? q.value.trim().toLowerCase().replace(/^#/, '') : ''; list = items.filter(function (x) { return !s || x.label.toLowerCase().indexOf(s) >= 0 || x.o.value.toLowerCase().indexOf(s) === 0 || (x.g && x.g.toLowerCase().indexOf(s) >= 0); });
        var h = '', lastG = null; list.slice(0, shown).forEach(function (x, i) { if (x.g !== lastG && x.g) h += '<div class="xcs-g" role="presentation">' + esc(x.g) + '</div>'; lastG = x.g;
          h += '<button type="button" class="xcs-o' + (i === act ? ' act' : '') + '" role="option" data-k="' + i + '" aria-selected="' + (x.o === cur) + '"' + (x.dis ? ' disabled' : '') + '><span>' + esc(x.label) + '</span></button>'; });
        if (!list.length) h = '<div class="xcs-none">No match</div>'; if (list.length > shown) h += '<button type="button" class="xcs-x xcs-more">Show ' + Math.min(PAGE, list.length - shown).toLocaleString('en-US') + ' more (' + (list.length - shown).toLocaleString('en-US') + ' left)</button>';
        ls.innerHTML = h; ls.querySelectorAll('.xcs-o').forEach(function (b) { var x = list[+b.dataset.k], p = petOf(x.o.value, x.label), c = p && thumb(p); if (c) b.insertBefore(c, b.firstChild); b.onclick = function () { if (x.dis) return; close(); self._pick(x.o); }; });
        var m = ls.querySelector('.xcs-more'); if (m) m.onclick = function () { shown += PAGE; draw(); }; }
      function move(d) { var n = Math.min(list.length, shown); if (!n) return; act = act < 0 ? (d > 0 ? 0 : n - 1) : (act + d + n) % n; ls.querySelectorAll('.xcs-o').forEach(function (b) { b.classList.toggle('act', +b.dataset.k === act); }); var a = ls.querySelector('.xcs-o.act'); if (a) { a.scrollIntoView({ block: 'nearest' }); if (!q) a.focus(); } }
      function key(e) { if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter' && act >= 0 && document.activeElement === q) { e.preventDefault(); var x = list[act]; if (x && !x.dis) { close(); self._pick(x.o); } } else if (e.key === 'Tab') { var f = ov.querySelectorAll('button:not([disabled]),input'); if (f.length && e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (f.length && !e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
        if (ov.isConnected && ov.contains(e.target)) e.stopPropagation(); /* the sheet is modal: page shortcuts (swipe arrows, hovercard keys) must not act behind it */ }
      document.addEventListener('keydown', key, true); ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); ov.querySelector('.xcs-x').onclick = function () { close(); };
      if (q) q.oninput = function () { shown = PAGE; act = -1; draw(); }; draw();
      var ci = list.indexOf(list.filter(function (x) { return x.o === cur; })[0]); if (ci >= 0 && ci < shown) { act = ci; var cb = ls.querySelector('[data-k="' + ci + '"]'); if (cb) { cb.classList.add('act'); cb.scrollIntoView({ block: 'center' }); } }
      setTimeout(function () { if (q) q.focus(); else { var a = ls.querySelector('.xcs-o.act') || ls.querySelector('.xcs-o'); if (a) a.focus(); } }, 30);
      void opener; }
  }
  window.customElements.define('xc-select', XcSelect);
  window.XcSelect = XcSelect;
})();

/* ONE SOUND SWITCH (Dec 4 2026, art/words/sound audit item 2; Jake approved the audit's plan). Sound used to be four separate saved
 * switches (xcpets-announcer-voice for the 8-bit blips + announcer, xcpets-cem-sfx for the altar, xcpets-firesale-siren, xcpets.music)
 * and six audio engines: turning sound on in the Lair did nothing in the Cemetery, and on iPhones a second engine could stay silent.
 * window.V2Sound is now the one setting (localStorage 'xcpets-sound-v1'): a master on/off and a volume, then Effects, Music, Announcer and
 * the Fire Sale siren under it. on(kind) = master AND that part. One shared AudioContext (ctx()) with one volume knob (out()).
 * Old saved choices carry over the first time (migrate), and every change is also written back to the old keys, so an older cached
 * script or the Telegram mini app keeps agreeing. Every speaker button on the site reads and writes this; the header speaker opens it.
 * Sound still starts OFF for a new player and nothing plays without a tap. Test: tools/sound-switch-test.js. */
(function () {
  'use strict';
  if (window.V2Sound) return;
  var K = 'xcpets-sound-v1', OLD = { voice: 'xcpets-announcer-voice', cem: 'xcpets-cem-sfx', siren: 'xcpets-firesale-siren', music: 'xcpets.music', vol: 'xcpets.music.vol' };
  var PARTS = ['fx', 'music', 'voice', 'siren'], VOLS = { low: 0.45, med: 1, high: 1.5 };
  function g(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function s(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  /** migrate(get): the first state, from the four old switches. Pure (tools/sound-switch-test.js). */
  function migrate(get) { var voice = get(OLD.voice) === '1', cem = get(OLD.cem) === 'on', siren = get(OLD.siren) === 'on', music = get(OLD.music) === 'on', vol = get(OLD.vol);
    var none = !(voice || cem || siren || music); /* a player who never chose: the header speaker plays music + effects, as it always did */
    return { on: !none, fx: voice || cem || none, music: music || (none && get(OLD.music) == null), voice: voice, siren: siren, vol: VOLS[vol] ? vol : 'med' }; }
  function clean(o) { var d = migrate(function () { return null; }); o = o && typeof o === 'object' ? o : {}; var r = { on: !!o.on, vol: VOLS[o.vol] ? o.vol : 'med' };
    PARTS.forEach(function (p) { r[p] = typeof o[p] === 'boolean' ? o[p] : d[p]; }); return r; }
  function read() { var raw = g(K); if (raw) try { return clean(JSON.parse(raw)); } catch (e) { } return clean(migrate(g)); }
  var fresh = !g(K) && [OLD.voice, OLD.cem, OLD.siren, OLD.music].every(function (k) { return g(k) == null; });
  var st = read(), ctx = null, master = null, subs = [];
  function legacy() { s(OLD.voice, st.on && st.voice ? '1' : '0'); s(OLD.cem, st.on && st.fx ? 'on' : 'off'); s(OLD.siren, st.on && st.siren ? 'on' : 'off'); s(OLD.music, st.on && st.music ? 'on' : 'off'); s(OLD.vol, st.vol); }
  function emit(why) { if (master && ctx) try { master.gain.setTargetAtTime(VOLS[st.vol], ctx.currentTime, 0.05); } catch (e) { }
    subs.slice().forEach(function (f) { try { f(st, why); } catch (e) { } });
    try { window.dispatchEvent(new CustomEvent('xcpets-sound', { detail: { state: get(), why: why } })); } catch (e) { } }
  function save(why) { fresh = false; s(K, JSON.stringify(st)); legacy(); emit(why); }
  function get() { return clean(st); }
  /** on(kind): is this part audible now? on() = the master switch alone. */
  function on(kind) { if (!st.on) return false; return kind ? !!st[kind] : true; }
  /** set(kind, v): turning a part on also turns the master on (one tap from any speaker button is enough); set(null, v) = master. */
  function set(kind, v) { v = !!v; if (!kind || kind === 'master') st.on = v; else if (PARTS.indexOf(kind) >= 0) { st[kind] = v; if (v) st.on = true; } else return get(); save(kind || 'master'); return get(); }
  /** speaker(v): what every small 🔊 button means: the whole game's sound on or off. On = master + effects (music keeps its own choice). */
  function speaker(v) { if (v) { if (fresh) st.music = false; /* "Hear it?" on a hatch: effects, not a song out of nowhere */ st.on = true; st.fx = true; } else st.on = false; save('speaker'); return get(); }
  function volume(v) { if (v && VOLS[v]) { st.vol = v; save('vol'); } return st.vol; }
  function level() { return VOLS[st.vol]; }
  /** ctx(): the one AudioContext of the page (made on first use, woken if a phone put it to sleep) */
  function getCtx() { if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { ctx = new C(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') try { ctx.resume(); } catch (e) { } return ctx; }
  /** out(): effects connect here instead of ctx.destination, so the volume reaches them */
  function out() { var a = getCtx(); if (!a) return null; if (!master) { master = a.createGain(); master.gain.value = VOLS[st.vol]; master.connect(a.destination); } return master; }
  function sub(f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }
  window.addEventListener('storage', function (e) { if (e.key === K) { st = read(); emit('tab'); } });
  window.V2Sound = { KEY: K, OLD: OLD, VOLS: VOLS, on: on, set: set, speaker: speaker, volume: volume, level: level, state: get, ctx: getCtx, out: out, sub: sub, migrate: migrate, clean: clean };
})();

/* Speaker toggle on every page (music-playlist-1107). Same spot as before: header, just left of the glossary button,
 * or a fixed spot on the right edge when a page has no header.
 * Muted by default. No audio code loads until a tap: the first tap pulls js/xc-music.js (synth, no audio files).
 * Tap = on/off. While on, a small knob opens Volume (Low / Med / High), Style (8-bit / Chill) and Prev / Next.
 * One playlist plays on every page and moves to the next song by itself. The song and its position are kept in sessionStorage.
 * Saved in localStorage: 'xcpets.music' on|off, 'xcpets.music.vol' low|med|high (default med), 'xcpets.music.style' chip|chill (default chip).
 * Dec 4 2026 (one sound switch): this button is now the game's ONE sound switch (window.V2Sound above): tap = all sound on/off, and the
 * knob's panel holds Effects, Music, Announcer and Siren plus the one volume. Music plays when V2Sound.on('music'). */
(function () {
  'use strict';
  if (window.__xcMusicBtn) return; window.__xcMusicBtn = 1;
  var KEY = 'xcpets.music', cur = document.currentScript, ver = '';
  try { ver = (/[?&]v=([^&]+)/.exec(cur && cur.src) || [])[1] || ''; } catch (e) {}
  function get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var LV = { low: 0.18, med: 0.35, high: 0.55 };
  var loading = null;
  function load(cb) {
    if (window.XCMusic) return cb(window.XCMusic);
    if (!loading) { loading = []; var s = document.createElement('script'); s.src = 'js/xc-music.js' + (ver ? '?v=' + ver : ''); s.async = true;
      s.onload = function () { var q = loading; loading = null; q.forEach(function (f) { f(window.XCMusic); }); }; document.head.appendChild(s); }
    if (loading) loading.push(cb);
  }
  var SPK = '<rect x="1" y="5" width="3" height="6"/><rect x="4" y="4" width="2" height="8"/><rect x="6" y="2" width="2" height="12"/>';
  var WAVES = '<rect x="10" y="6" width="1" height="4"/><rect x="12" y="4" width="1" height="8"/><rect x="14" y="2" width="1" height="12"/>';
  var MUTE = '<rect x="10" y="5" width="1" height="1"/><rect x="11" y="6" width="1" height="1"/><rect x="12" y="7" width="2" height="2"/><rect x="14" y="10" width="1" height="1"/><rect x="15" y="11" width="1" height="1"/>' +
             '<rect x="15" y="5" width="1" height="1"/><rect x="14" y="6" width="1" height="1"/><rect x="11" y="9" width="1" height="1"/><rect x="10" y="10" width="1" height="1"/>';
  function init() {
    if (!document.body || document.getElementById('xc-music-btn')) return;
    var st = document.createElement('style');
    st.textContent = '#xc-music{position:fixed;right:6px;top:calc(50% + 60px);z-index:9000;display:flex;flex-direction:column;align-items:flex-end;gap:3px}' +
      '#xc-music.hdr{position:relative;right:auto;top:auto;z-index:2;flex-direction:row;align-items:center;margin-left:auto;margin-right:6px;flex:0 0 auto;height:30px}' +
      '#xc-music.hdr.abs{position:absolute;top:8px;margin:0}#xc-music.hdr #xc-music-btn{width:30px;height:30px}#xc-music.hdr #xc-music-knob{width:16px;height:30px}#xc-music.hdr #xc-music-pan{right:0;top:38px;z-index:9001}' +
      '#xc-music button{font:inherit;padding:0;display:flex;align-items:center;justify-content:center;background:#1f2d23;color:#e9fbe9;border:2px solid #000;border-radius:0;box-shadow:2px 2px 0 #000,inset -2px -2px 0 #14201a;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
      '#xc-music-btn{width:34px;height:34px;opacity:.82}#xc-music-btn:hover,#xc-music-btn[aria-pressed="true"]{opacity:1}#xc-music button:hover{border-color:#3ddc84}#xc-music button:focus-visible{outline:2px solid #ffc93c;outline-offset:1px}' +
      '#xc-music-btn[aria-pressed="true"]{color:#3ddc84}#xc-music-btn svg{width:20px;height:20px;shape-rendering:crispEdges;fill:currentColor}' +
      '#xc-music-knob{width:34px;height:16px;font-size:10px;line-height:1;letter-spacing:1px}#xc-music-knob[hidden]{display:none}' +
      '#xc-music-pan{position:absolute;right:42px;top:0;background:#14201a;color:#e9fbe9;border:2px solid #000;box-shadow:3px 3px 0 #000;padding:6px;display:grid;gap:5px;font-size:11px;white-space:nowrap}' +
      '#xc-music-pan[hidden]{display:none}#xc-music-pan .r{display:flex;gap:3px;align-items:center}#xc-music-pan .l{width:42px;opacity:.8}' +
      '#xc-music-pan .now{display:flex;flex-direction:column;gap:1px;padding:1px 2px 4px;border-bottom:2px solid #000;margin-bottom:1px;max-width:240px}' +
      '#xc-music-pan .now b{font-weight:700}#xc-music-pan .now span{opacity:.75;font-size:10px}' +
      '#xc-music-pan button{padding:4px 7px;min-height:26px;box-shadow:1px 1px 0 #000}#xc-music-pan button[aria-checked="true"],#xc-music-pan button[aria-pressed="true"]{background:#3ddc84;color:#04130a;font-weight:700}' +
      '#xc-music-pan .xs-parts{flex-wrap:wrap;max-width:250px;border-top:2px solid #000;padding-top:5px}#xc-music-pan button[aria-pressed="false"]{opacity:.7}' +
      '#xc-music-np{position:absolute;right:0;top:100%;margin-top:6px;background:#14201a;color:#e9fbe9;border:2px solid #000;box-shadow:3px 3px 0 #000;padding:5px 8px;font-size:11px;white-space:nowrap;max-width:min(70vw,260px);overflow:hidden;text-overflow:ellipsis;pointer-events:none;opacity:0;transform:translateY(-4px);transition:opacity .25s,transform .25s;z-index:5}' +
      '#xc-music-np.show{opacity:1;transform:none}#xc-music-np i{font-style:normal;opacity:.75}@media (prefers-reduced-motion:reduce){#xc-music-np{transition:none}}' +
      '@media print{#xc-music{display:none}}';
    document.head.appendChild(st);
    var wrap = document.createElement('div'); wrap.id = 'xc-music';
    var b = document.createElement('button'); b.id = 'xc-music-btn'; b.type = 'button';
    var k = document.createElement('button'); k.id = 'xc-music-knob'; k.type = 'button'; k.title = 'Sound settings: volume, music, effects'; k.setAttribute('aria-label', k.title); k.setAttribute('aria-expanded', 'false'); k.textContent = '\u2261';
    var pan = document.createElement('div'); pan.id = 'xc-music-pan'; pan.hidden = true; pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'Sound settings');
    var SND = window.V2Sound, on = SND ? SND.on('music') : get(KEY, 'off') === 'on', vol = SND ? SND.volume() : get(KEY + '.vol', 'med'), sty = get(KEY + '.style', 'chip');
    function all() { return SND ? SND.on() : on; } /* the button shows the master switch; `on` = music is playing */
    var PARTS = [['fx', '🔔 Effects'], ['music', '🎵 Music'], ['voice', '🎙️ Announcer'], ['siren', '🚨 Siren']];
    if (!LV[vol]) vol = 'med'; if (sty !== 'chill') sty = 'chip';
    var nowTitle = '', nowSub = 'Same songs on every page', places = get(KEY + '.places', 'on') === 'off' ? 'off' : 'on';
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function chips(lbl, name, opts, val) { return '<div class="r" role="radiogroup" aria-label="' + lbl + '"><span class="l">' + lbl + '</span>' + opts.map(function (o) {
      return '<button type="button" role="radio" data-' + name + '="' + o[0] + '" aria-checked="' + (o[0] === val) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
    /* now-playing chip (Dec 6 2026, art/sound audit, Jake approved Dec 3): when a new song starts, its name shows under the speaker for 4 s
     * (a place song says whose place it is). Once per song per page, never while the settings panel is open. */
    var np = null, npKey = '', npT = /** @type {any} */ (0);
    function chip(m) { var key = (m.key || m.title) + '|' + (m.genre || ''); if (!on || !m.title || key === npKey || !pan.hidden) { npKey = key; return; } npKey = key;
      if (!np) { np = document.createElement('div'); np.id = 'xc-music-np'; np.setAttribute('role', 'status'); np.setAttribute('aria-live', 'polite'); wrap.appendChild(np); }
      np.innerHTML = '\u266a ' + esc(m.title) + (m.genre ? ' <i>\u00b7 ' + esc(m.genre) + '</i>' : ''); clearTimeout(npT); void np.offsetWidth; np.classList.add('show'); npT = setTimeout(function () { np.classList.remove('show'); }, 4000); }
    function note(m) {
      if (!m) return; try { chip(m); } catch (e) { }
      nowTitle = m.title || '';
      nowSub = (m.genre || '') + (m.total ? ' · ' + (m.index + 1) + ' / ' + m.total : '');
      if (on && nowTitle) { var t = 'Music on: ' + nowTitle + (m.genre ? ' (' + m.genre + ')' : '') + '. Tap to mute, hold for settings'; b.title = t; b.setAttribute('aria-label', t); }
      var el = document.getElementById('xc-music-now'); if (el) el.innerHTML = '<b>' + esc(nowTitle || 'Playlist') + '</b><span>' + esc(nowSub) + '</span>';
    }
    function paint() {
      var A = all(); b.setAttribute('aria-pressed', A ? 'true' : 'false');
      if (!(on && nowTitle)) { var t = A ? 'Sound on (tap to mute everything, hold for settings)' : 'Sound off (tap for music and game sounds)'; b.title = t; b.setAttribute('aria-label', t); }
      b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true">' + SPK + (A ? WAVES : MUTE) + '</svg>';
      k.hidden = !A; if (!A) { pan.hidden = true; k.setAttribute('aria-expanded', 'false'); }
      pan.innerHTML = '<div class="now" id="xc-music-now"><b>' + esc(nowTitle || 'Playlist') + '</b><span>' + esc(nowSub) + '</span></div>' +
        '<div class="r"><span class="l">Track</span><button type="button" data-skip="-1" aria-label="Previous track">Prev</button><button type="button" data-skip="1" aria-label="Next track">Next</button></div>' +
        chips('Volume', 'vol', [['low', 'Low'], ['med', 'Med'], ['high', 'High']], vol) + chips('Style', 'sty', [['chip', '8-bit'], ['chill', 'Chill']], sty) +
        chips('Places', 'plc', [['on', 'Place songs'], ['off', 'Playlist only']], places) + /* Dec 6 2026: Cemetery / Raid / Circus / My Pets songs on top of the playlist (js/xc-music.js PLACES) */
        (SND ? '<div class="r xs-parts" aria-label="What makes sound">' + PARTS.map(function (q) { var v = SND.state()[q[0]]; return '<button type="button" data-part="' + q[0] + '" aria-pressed="' + v + '">' + q[1] + (v ? '' : ' off') + '</button>'; }).join('') + '</div>' : '');
    }
    function apply(M) { if (!M) return; M.style = sty; M.setVolume(LV[vol]); M.onTrack = note; M.placeSongs = places !== 'off'; }
    function play() { load(function (M) { if (M && on) { apply(M); M.start(); note(M.current()); } }); }
    paint();
    var held = false, ht = 0;
    function master(v) { if (SND) { if (v && !SND.state().fx && !SND.state().music && !SND.state().voice) { SND.set('fx', true); SND.set('music', true); } SND.set(null, v); return; } /* sync() follows */
      on = v; set(KEY, on ? 'on' : 'off'); paint(); if (on) play(); else if (window.XCMusic) window.XCMusic.stop(); }
    /* any speaker button anywhere (V2Sound) -> start / stop the music and repaint here */
    function sync() { var m = SND.on('music'), v = SND.volume(); if (v !== vol) { vol = v; if (window.XCMusic) window.XCMusic.setVolume(LV[vol]); }
      if (m !== on) { on = m; if (on) play(); else if (window.XCMusic) window.XCMusic.stop(); } var keep = !pan.hidden; paint(); if (keep && all()) pan.hidden = false; }
    if (SND) SND.sub(sync);
    b.addEventListener('pointerdown', function () { held = false; clearTimeout(ht); ht = setTimeout(function () { held = true; if (!all()) master(true); pan.hidden = false; k.setAttribute('aria-expanded', 'true'); }, 550); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, function () { clearTimeout(ht); }); });
    b.addEventListener('contextmenu', function (e) { if (held) e.preventDefault(); });
    b.addEventListener('click', function (e) {
      e.stopPropagation(); if (held) { held = false; return; }
      master(!all());
    });
    k.addEventListener('click', function (e) { e.stopPropagation(); pan.hidden = !pan.hidden; k.setAttribute('aria-expanded', String(!pan.hidden)); });
    pan.addEventListener('click', function (e) {
      e.stopPropagation(); var t = e.target.closest && e.target.closest('button'); if (!t) return;
      if (t.dataset.skip) { var dir = +t.dataset.skip; load(function (M) { if (!M) return; apply(M); M.skip(dir); note(M.current()); }); paint(); return; }
      if (t.dataset.part && SND) { SND.set(t.dataset.part, !SND.state()[t.dataset.part]); pan.hidden = false; if (t.dataset.part === 'fx' && SND.on('fx') && window.V2Sfx) window.V2Sfx.coin(); return; }
      if (t.dataset.vol) { vol = t.dataset.vol; if (SND) SND.volume(vol); else set(KEY + '.vol', vol); if (window.XCMusic) window.XCMusic.setVolume(LV[vol]); }
      if (t.dataset.plc && t.dataset.plc !== places) { places = t.dataset.plc; set(KEY + '.places', places); if (window.XCMusic) { window.XCMusic.placeSongs = places !== 'off'; if (places === 'off' && window.XCMusic.place && window.XCMusic.place()) window.XCMusic.skip(1); note(window.XCMusic.current()); } }
      if (t.dataset.sty && t.dataset.sty !== sty) { sty = t.dataset.sty; set(KEY + '.style', sty); if (window.XCMusic) window.XCMusic.setStyle(sty); if (window.XCMusic) note(window.XCMusic.current()); }
      paint(); pan.hidden = false;
    });
    document.addEventListener('click', function (e) { if (!pan.hidden && !wrap.contains(e.target)) { pan.hidden = true; k.setAttribute('aria-expanded', 'false'); } }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pan.hidden) { pan.hidden = true; k.setAttribute('aria-expanded', 'false'); k.focus(); } });
    wrap.appendChild(b); wrap.appendChild(k); wrap.appendChild(pan);
    function place() { // header slot when there is one; the book button may be added a moment later by other scripts
      var h = document.querySelector('header.nav'), tools = h && h.querySelector('#ipTools');
      if (!h) { if (wrap.parentNode !== document.body) { wrap.className = ''; document.body.appendChild(wrap); } return; }
      if (tools) { if (wrap.nextSibling !== tools) h.insertBefore(wrap, tools); } else if (wrap.parentNode !== h) h.appendChild(wrap);
      var abs = tools && getComputedStyle(tools).position === 'absolute'; // phones: book button is pinned top-right, sit just left of it
      wrap.className = 'hdr' + (abs ? ' abs' : '');
      wrap.style.right = abs ? (parseFloat(getComputedStyle(tools).right) + tools.offsetWidth + 6) + 'px' : '';
    }
    place(); setTimeout(place, 0); window.addEventListener('load', function () { place(); setTimeout(place, 1500); });
    var rz = 0; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(place, 150); });
    if (on) { // browsers need a gesture before sound: start on the first tap or key anywhere
      var go = function (e) { document.removeEventListener('pointerdown', go, true); document.removeEventListener('keydown', go, true);
        if (e && e.target && e.target.closest && e.target.closest('#xc-music')) return; if (on) play(); };
      document.addEventListener('pointerdown', go, true); document.addEventListener('keydown', go, true);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
