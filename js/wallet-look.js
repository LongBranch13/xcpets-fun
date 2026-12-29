/* wallet-look (Dec 29 2026, Jake: "can we make all our wallet windows cool like this one? maybe the windows are themed according to the place").
 * ONE look for every window that asks the player to burn or order (display only: nothing here reads a price, builds a burn or signs).
 * Each place has its colours (THEMES) and a small pixel scene of itself across the top (js/wallet-scenes.js, pixel art). A window is themed by what the burn does
 * (pet:breed is the Motel wherever it was pressed), else by the page it opens on, else the Swamp.
 *   WalletLook.on(box, { plans | tag | place })   dress a window's box; calling it again on the same box changes the place
 *   WalletLook.place({ plans | tag | place })     which place that is
 * New window: js/v2-wallet.js mountFeePicker / mountFeeSlots dress the dialog around any fee picker by themselves; a window with no fee
 * picker calls on(). New place: add it to THEMES + PAGES here and draw it in js/wallet-scenes.js. Test: node tools/wallet-look-test.js */
(function (root) {
  'use strict';
  /* bg / bg2 the window, ink the words, edge the frame, title, num the XCPETS number, go / goInk the main button, well the dark boxes */
  var THEMES = {
    home:     { name: '\ud83d\udc38 The Swamp',             bg: '#132a1c', bg2: '#0b1a10', ink: '#e8f5e9', edge: '#3ddc84', title: '#7dff9a', num: '#ffd24a', go: '#3ddc84', goInk: '#04140a', well: '#08130c' },
    motel:    { name: '\ud83c\udfe8 Gooby\u2019s No-Tail Motel', sign: 1, bg: '#2a1030', bg2: '#140a22', ink: '#ffe0fb', edge: '#ff4fd8', title: '#ff7ad9', num: '#4ff0ff', go: '#ff5ad1', goInk: '#24101a', well: '#0d0718' },
    circus:   { name: '\u2694\ufe0f X Circus Kekimus',        bg: '#2e2610', bg2: '#1a1006', ink: '#fff1d6', edge: '#e0a040', title: '#ffcb4d', num: '#ffe27a', go: '#ff7a2e', goInk: '#1a0a00', well: '#120b06' },
    rare:     { name: '\ud83d\uddbc\ufe0f The Rare Room',     bg: '#2a0f4a', bg2: '#140a26', ink: '#f6eeff', edge: '#e8b33a', title: '#ffd166', num: '#ffd166', go: '#ffc93c', goInk: '#221400', well: '#0b0820' },
    spam:     { name: '\ud83d\uded2 Spam City Games', sign: 1, bg: '#16121f', bg2: '#0b0912', ink: '#fafaf5', edge: '#ff4040', title: '#ff5d5d', num: '#ffd24a', go: '#ffd24a', goInk: '#1a1200', well: '#05030a' },
    raid:     { name: '\ud83d\udc09 Raid Boss',               bg: '#2a1208', bg2: '#170900', ink: '#ffe9d6', edge: '#ff6b35', title: '#ff8a3d', num: '#ffd24a', go: '#ff6b35', goInk: '#1a0a00', well: '#120304' },
    quests:   { name: '\ud83d\uddfa\ufe0f The Quest Board',   bg: '#10263a', bg2: '#0e1324', ink: '#eaf7ff', edge: '#e0b060', title: '#ffe29a', num: '#ffe27a', go: '#6ad8ff', goInk: '#041826', well: '#0a1019' },
    cemetery: { name: '\ud83e\udea6 Pet Cemetery',            bg: '#1d1622', bg2: '#120c16', ink: '#efe6d2', edge: '#c3122f', title: '#ff4a5a', num: '#ffcf4a', go: '#c3122f', goInk: '#ffffff', well: '#0b0510' },
    grinder:  { name: '\ud83e\udd69 The Meat Grinder',        bg: '#311519', bg2: '#1a0b0b', ink: '#fff3e6', edge: '#ff8a8a', title: '#ff8fa8', num: '#ffd24a', go: '#ff8a8a', goInk: '#2a050b', well: '#120304' },
    fab:      { name: '\u269b\ufe0f The Kekafab',             bg: '#102238', bg2: '#0b1220', ink: '#e6fbff', edge: '#3cd6ff', title: '#7af0ff', num: '#b6ff4f', go: '#3cd6ff', goInk: '#04202a', well: '#090b13' },
    pantheon: { name: '\ud83c\udf15 The Pantheon',            bg: '#1c1840', bg2: '#0e0c25', ink: '#f3eefe', edge: '#f3dfa0', title: '#ffeab0', num: '#ffe27a', go: '#f3dfa0', goInk: '#221400', well: '#0b0816' }
  };
  var PAGES = { 'breed': 'motel', 'practice-breed': 'motel', 'fight': 'circus', 'practice-fight': 'circus', 'rare-room': 'rare', 'practice-rare': 'rare', 'shop': 'spam', 'tokens': 'spam',
    'raid': 'raid', 'quests': 'quests', 'cemetery': 'cemetery', 'cemetery-lean': 'cemetery', 'pantheon': 'pantheon' };
  /* what a burn does -> its place. Anything else (hatch, feed, discard...) belongs to the page it was pressed on. */
  var TAGS = { BREED: 'motel', ACCEPT: 'motel', DIP: 'motel', FIGHT: 'circus', RUMBLE: 'circus', SD: 'circus', TT: 'circus', RAID: 'raid', QUEST: 'quests', QP: 'quests', GRIND: 'grinder',
    FUSION: 'fab', FISSION: 'fab', THRONE: 'pantheon', RAISE: 'cemetery', RESURRECT: 'cemetery', UNLEASH: 'cemetery', ALTM: 'cemetery', ZFM: 'cemetery', GRAVE: 'cemetery',
    ROLL: 'rare', SPIN: 'rare', USESPIN: 'rare', OF: 'rare', RW: 'rare', WEAR: 'rare', GEAROFF: 'rare', GEARUP: 'rare', SMASH: 'rare', FUSE: 'rare', LOOK: 'rare', AURA: 'rare', BG: 'rare',
    GIVE: 'spam', GIVES: 'spam', SWAP: 'spam', SWAPOK: 'spam', SWAPNO: 'spam', UNSELL: 'spam', DEED: 'spam' };
  function ofTag(tag) { var p = String(tag || '').toUpperCase().split(':'); if (p[0] !== 'PET') return null;
    if (p[1] === 'FR') return p.length === 3 ? 'rare' : null; /* pet:fr:ID = a face roll, pet:fr:XX:... = a feed run */
    return Object.prototype.hasOwnProperty.call(TAGS, p[1]) ? TAGS[p[1]] : null; }
  function page() { var f = ''; try { f = String(root.location.pathname || '').split('/').pop().replace(/\.html$/, ''); } catch (e) { } return Object.prototype.hasOwnProperty.call(PAGES, f) ? PAGES[f] : 'home'; }
  function place(o) { o = o || {}; if (o.place && THEMES[o.place]) return o.place;
    var tags = (o.plans || []).map(function (p) { return p && p.tag; }); if (o.tag) tags.push(o.tag);
    var hit = tags.length ? ofTag(tags[0]) : null; if (hit && tags.every(function (t) { return ofTag(t) === hit; })) return hit; /* a mixed run keeps the page's own look */
    return page(); }

  var W = 180, H = 30; /* the scenes' own size (js/wallet-scenes.js) */

  var CSS =
    /* the window */
    '.ww{background:linear-gradient(180deg,var(--ww-bg),var(--ww-bg2))!important;color:var(--ww-ink)!important;border:3px solid var(--ww-edge)!important;border-radius:16px!important;box-shadow:0 0 0 3px #000,0 0 26px -4px var(--ww-edge)!important;scrollbar-width:thin;scrollbar-color:var(--ww-edge) transparent;overflow-x:hidden}' +
    '.ww::-webkit-scrollbar{width:10px}.ww::-webkit-scrollbar-track{background:transparent}.ww::-webkit-scrollbar-thumb{background:var(--ww-edge);border-radius:6px}' +
    '.ww-ban{position:relative;flex:none;height:76px;overflow:hidden;border-bottom:3px solid var(--ww-edge);background:#000;border-radius:12px 12px 0 0}' +
    '.ww-ban canvas{display:block;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;margin:0;border:0;background:none;border-radius:0}' +
    '.ww-ban span{position:absolute;left:8px;bottom:6px;background:#000c;color:#fff;font:700 12px/1 "Comic Neue",system-ui,sans-serif;padding:4px 8px;border-radius:8px}' +
    '.ww-ban span[hidden]{display:none}@media (max-height:620px){.ww-ban{height:48px!important}}' +
    /* words */
    '.ww h2:not(#_),.ww h3:not(#_),.ww .ww-t:not(#_){font-family:Bangers,Impact,system-ui,sans-serif;font-weight:400;font-size:30px;line-height:1.12;letter-spacing:1.5px;color:var(--ww-title);text-shadow:2px 2px 0 #000,3px 3px 0 #000;border:0;background:none;overflow-wrap:anywhere}' +
    '.ww h2.cf-long:not(#_){font-size:21px;letter-spacing:1px}@media (max-width:600px){.ww h2:not(#_),.ww h3:not(#_),.ww .ww-t:not(#_){font-size:26px}.ww h2.cf-long:not(#_){font-size:19px}}' +
    '.ww p,.ww .small,.ww label{color:var(--ww-ink)}.ww .muted{color:var(--ww-ink)!important;opacity:.72}.ww code{background:var(--ww-well);color:var(--ww-num);padding:1px 6px;border-radius:6px;overflow-wrap:anywhere}' +
    /* the price */
    '.ww .bigamt{background:var(--ww-well);border-radius:12px;padding:10px;margin:10px 0;color:var(--ww-num);font-family:Bangers,Impact,system-ui,sans-serif;font-weight:400;font-size:34px;line-height:1.15;letter-spacing:1px;text-align:center;text-shadow:2px 2px 0 #000}' +
    '.ww .bigamt::before{content:"You burn";display:block;font:700 15px/1.5 "Comic Neue",system-ui,sans-serif;letter-spacing:0;color:var(--ww-ink);text-shadow:none}' +
    '.ww .cl-cost{background:var(--ww-well)}.ww .cl-cost b,.ww .dz-num b{color:var(--ww-num)}.ww .logbox{background:var(--ww-well);border-color:#000;color:var(--ww-ink)}' +
    /* the network fee: every choice readable, the picked one in the place's colour */
    '.ww .nfee{background:var(--ww-well);border:2px solid color-mix(in srgb,var(--ww-edge) 45%,transparent);border-radius:12px;box-shadow:none;color:var(--ww-ink)}.ww .nfee-h{color:var(--ww-title)}' +
    '.ww .nfee .nfee-seg .q{background:var(--ww-bg);color:var(--ww-ink);opacity:1}.ww .nfee .nfee-seg .q.on{background:var(--ww-go);color:var(--ww-goink);box-shadow:inset 0 0 0 2px #000}' +
    /* the buttons */
    '.ww .btn:not(.ghost),.ww .sh-btn:not(.sh-ghost),.ww .pn-yes{background:var(--ww-go)!important;color:var(--ww-goink)!important}.ww .btn.ghost{background:var(--ww-bg);color:var(--ww-ink);border:3px solid #000}' +
    '.ww .q:not(.on){background:var(--ww-bg);color:var(--ww-ink)}.ww .btn:disabled{opacity:.55;filter:grayscale(.4)}.ww .btn:focus-visible,.ww .q:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
    '.ww .pn-dlg-btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.ww .bar{background:var(--ww-well)}.ww .bar i{background:var(--ww-go)}html body .reveal .ww.box .gf-bar,html body .reveal .ww.box>.row:last-child{background:var(--ww-bg2)!important;border-top-color:var(--ww-edge)!important}#confirmBox .ww #cfTitle:not(.cf-long){font-size:30px}#confirmBox .ww #cfTitle.cf-long{font-size:20px}@media (max-width:600px){#confirmBox .ww #cfTitle:not(.cf-long){font-size:26px}#confirmBox .ww #cfTitle.cf-long{font-size:18px}}.ww .dz-head h3:not(#_){border:0}' +
    '@media (prefers-reduced-motion:no-preference){.ww.ww-in{animation:wwIn .22s ease-out}}@keyframes wwIn{from{transform:translateY(14px) scale(.97);opacity:.4}}';
  function css(d) { if (d.getElementById('ww-css') || !d.head) return; var s = d.createElement('style'); s.id = 'ww-css'; s.textContent = CSS; d.head.appendChild(s); }

  /* ---------- drawing: only while the window is open, 4 frames a second, one still picture with reduced motion ---------- */
  var live = [], timer = /** @type {any} */ (0), frame = 7;
  function still() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function draw(c, id, f) { var x = c.getContext && c.getContext('2d'); if (!x) return; var S = root.WalletScenes && root.WalletScenes[id]; if (S) S(function (a, b, w, h, col) { x.fillStyle = col; x.fillRect(a, b, w, h); }, f); }
  function tick() { live = live.filter(function (c) { return c.isConnected; }); if (!live.length) { clearInterval(timer); timer = 0; return; }
    frame++; if (root.document.hidden) return; live.forEach(function (c) { if (c.offsetParent !== null || c.getClientRects().length) draw(c, c.getAttribute('data-ww-scene'), frame); }); }
  function on(box, o) { try { if (!box || !box.classList) return null; var d = box.ownerDocument, id = place(o), T = THEMES[id], ban = null, k; css(d);
      for (k = box.firstElementChild; k; k = k.nextElementSibling) if (k.classList.contains('ww-ban')) { ban = k; break; }
      if (!ban) { ban = d.createElement('div'); ban.className = 'ww-ban'; ban.setAttribute('aria-hidden', 'true'); ban.innerHTML = '<canvas width="' + W + '" height="' + H + '"></canvas><span></span>'; box.insertBefore(ban, box.firstChild); }
      box.classList.add('ww'); box.setAttribute('data-ww', id);
      ['bg', 'bg2', 'ink', 'edge', 'title', 'num', 'go', 'goInk', 'well'].forEach(function (n) { box.style.setProperty('--ww-' + n.toLowerCase(), T[n]); });
      /* the scene reaches the window's edges whatever its padding */
      var cs = root.getComputedStyle ? root.getComputedStyle(box) : null; if (cs) ban.style.margin = '-' + (cs.paddingTop || '0px') + ' -' + (cs.paddingRight || '0px') + ' 12px -' + (cs.paddingLeft || '0px');
      ban.style.height = box.clientWidth > 600 ? '110px' : ''; /* a wide window shows the whole scene, not a slice */
      var c = ban.firstChild; c.setAttribute('data-ww-scene', id); ban.lastChild.textContent = T.name; ban.lastChild.hidden = !!T.sign; /* the scene already has its name on a sign */ draw(c, id, frame);
      if (!still()) { if (live.indexOf(c) < 0) live.push(c); if (!timer) timer = setInterval(tick, 250); box.classList.remove('ww-in'); void box.offsetWidth; box.classList.add('ww-in'); }
      return id; } catch (e) { return null; } } /* a look must never stop a burn window from opening */
  /** auto(el): el sits inside a window (a fee picker's host): dress that window once, unless it is dressed already or is not a window */
  function auto(el) { try { if (!el || !el.closest) return; var sh = el.closest('.sh-modal .box'); /* Spam City's pop-up: js/v2-sales.js is a rule file, so it is dressed from here */
      if (sh) { if (!sh.classList.contains('ww')) on(sh, { place: 'spam' }); return; } var w = el.closest('[role="dialog"]'); if (!w || w.id === 'nfeePop' || el.closest('.ww')) return;
      var box = w; if (w.classList.contains('reveal')) box = w.querySelector('.box'); on(box); } catch (e) { } }
  root.WalletLook = { on: on, auto: auto, place: place, THEMES: THEMES, PAGES: PAGES, TAGS: TAGS, _css: CSS };
})(typeof window !== 'undefined' ? window : globalThis);
