/* wallet-look (Dec 29 2026, Jake: "can we make all our wallet windows cool like this one? maybe the windows are themed according to the place").
 * ONE look for every window that asks the player to burn or order (display only: nothing here reads a price, builds a burn or signs).
 * Each place has its colours (THEMES) and a small pixel scene of itself across the top (js/wallet-scenes.js, pixel art). A window is themed by what the burn does
 * (pet:breed is the Motel wherever it was pressed), else by the page it opens on, else the Swamp.
 *   WalletLook.on(box, { plans | tag | place, pet | pets, kind })   dress a window's box; calling it again on the same box changes the place
 *   WalletLook.mood('sign' | 'sent' | 'idle', plan)   js/v2-wallet.js says it for every burn and order: the scene plays along (Dec 29 2026, Jake
 *     tapped "Pets that react"). The pets come from the burns themselves; a page without a world (the lean Cemetery) passes pet. If the window closes
 *     the moment the burn is out, the ending plays on where the scene was for its last seconds (glow), so nothing in the burn flow waits for it.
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

  var W = 180, H = 44; /* the scenes' own size (js/wallet-scenes.js) */

  var CSS =
    /* the window */
    '.ww{background:linear-gradient(180deg,var(--ww-bg),var(--ww-bg2))!important;color:var(--ww-ink)!important;border:3px solid var(--ww-edge)!important;border-radius:16px!important;box-shadow:0 0 0 3px #000,0 0 26px -4px var(--ww-edge)!important;scrollbar-width:thin;scrollbar-color:var(--ww-edge) transparent;overflow-x:hidden}' +
    '.ww::-webkit-scrollbar{width:10px}.ww::-webkit-scrollbar-track{background:transparent}.ww::-webkit-scrollbar-thumb{background:var(--ww-edge);border-radius:6px}' +
    '.ww-ban{position:relative;flex:none;box-sizing:content-box;aspect-ratio:180/44;max-height:156px;overflow:hidden;border-bottom:3px solid var(--ww-edge);background:#000;border-radius:12px 12px 0 0}' +
    '.ww-ban canvas{display:block;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;margin:0;border:0;background:none;border-radius:0}' +
    '.ww-ban span{position:absolute;left:8px;bottom:6px;background:#000c;color:#fff;font:700 12px/1 "Comic Neue",system-ui,sans-serif;padding:4px 8px;border-radius:8px}' +
    '.ww-ban span[hidden]{display:none}@media (max-height:620px){.ww-ban{max-height:58px}}' +
    '.ww-glow{position:fixed;z-index:2147483000;pointer-events:none;overflow:hidden;border:3px solid;border-radius:14px;box-shadow:0 0 0 3px #000,0 8px 30px #000c;transition:opacity .4s}.ww-glow canvas{display:block;width:100%;height:100%;object-fit:cover;image-rendering:pixelated}.ww-glow.out{opacity:0}' +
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

  /* ---------- whose burn it is: the pets in the scene ---------- */
  var FAKE_W = { pets: [], byId: {}, items: {}, deeds: {}, cem: { altars: {} }, tip: 0 };
  function world() { try { var M = root.V2Mock; return (M && M.world && M.world()) || null; } catch (e) { return null; } }
  function parsed(p) { try { return root.V2Rules && root.V2Rules.parseTag && p && typeof p.tag === 'string' ? root.V2Rules.parseTag(p.tag) : null; } catch (e) { return null; } }
  function idsOf(p) { var t = parsed(p), R = root.V2Rules, k = null; try { k = R && R.pickedIds ? R.pickedIds(p) : null; } catch (e) { } if (!t) return k || [];
    var a = t.action; if (a === 'cemr') return [t.target]; if (a === 'breed' || a === 'fight' || a === 'sd') return [t.a, t.b]; if (a === 'tt') return [t.a[0], t.b[0]]; if (a === 'swap') return [t.mine, t.theirs]; if (a === 'unleash') return [t.zombie]; if (a === 'throne') return [t.god];
    return t.petId ? [t.petId] : k && k.length ? k : Array.isArray(t.ids) ? t.ids : []; }
  function kindOf(p, id) { var t = parsed(p), a = t ? t.action : ''; if (id === 'cemetery') return a === 'unleash' || (t && t.kind === 'zfeed') ? 'zombie' : ''; if (id !== 'home') return '';
    return /^(s?hatch|pack|zap|welcome)/.test(a) ? 'hatch' : /^(feed|chores|cfeed|pantry)/.test(a) ? 'feed' : a === 'hd' || a === 'release' ? 'bye' : ''; }
  /* a burn that names no pet (an egg, a feed-all) shows the player's best one. Never where the pet would seem to be spent, sold or sent away */
  function mascot(id, kind) { if ((id !== 'home' || kind === 'bye') && id !== 'rare') return []; try { var w = world(), U = root.V2UI, L = w && U && U.mine ? U.mine(w) : [], b = null; /* My Pets' own list, kept by js/v2.js */
      for (var i = 0; i < L.length && i < 3000; i++) { var p = L[i]; if (p && !p.dead && p.stage > 0 && p.art && (!b || (p.tier || 0) > (b.tier || 0))) b = p; } return b ? [b] : []; } catch (e) { return []; } }
  function cast(c, o, plan) { var id = c.id, max = (root.WalletScenes && root.WalletScenes[id] && root.WalletScenes[id].pets) || 1, p = plan || (o.plans || [])[0] || (o.tag ? { tag: o.tag } : null), w = world(), L = o.pets || (o.pet ? [o.pet] : null);
    c.kind = o.kind || kindOf(p, id); if (!L) { L = idsOf(p).concat(p || !o.id ? [] : [o.id]).slice(0, 3).map(function (n) { return w && w.byId ? w.byId[n] : null; }).filter(Boolean); if (!L.length) L = mascot(id, c.kind); }
    c.pets = L.slice(0, max); if (id === 'cemetery' && !c.kind && c.pets[0] && c.pets[0].zombie && !c.pets[0].dead) c.kind = 'zombie'; c.name = c.pets[0] ? c.pets[0].name || '#' + c.pets[0].id : ''; }
  /* one pet as small pictures: alone (no backdrop, no aura), kept per pet and look */
  var pics = {}, picN = 0, want = /** @type {any[]} */ ([]), wantT = /** @type {any} */ (0), sync = false;
  /* drawing a pet takes ~40 ms, so the window opens first and its pets step in right after, one at a time */
  function build() { wantT = 0; var j = want[0]; want = []; if (!j) return; sync = true; try { frames(j[0], j[1], j[2]); } finally { sync = false; } live.forEach(function (c) { if (shown(c)) draw(c); }); }
  function blank(d) { var c = d.createElement('canvas'); c.width = c.height = 32; return c; }
  function frames(d, p, ghost) { var key = p.id + (ghost ? 'g' : ''), h = pics[key], R = root.V2Render; if (h && h.p === p && (h.L || Date.now() - h.at < 1500)) return h.L; if (!sync) { want.push([d, p, ghost]); if (!wantT) wantT = setTimeout(build, 30); return undefined; } if (++picN > 60) { pics = {}; picN = 0; } h = pics[key] = { p: p, at: Date.now(), L: null };
    if (!p.art) return null; if (!R || !R.petFrames) { delete pics[key]; return undefined; } /* the lean Cemetery loads the drawing code late */ try { var q = Object.assign({}, p, { stage: Math.min(p.stage == null ? 4 : p.stage, 4), art: Object.assign({}, p.art, { background: 'keyed', bgColor: root.WalletScenes.frog.key, pattern: 'none' }) }); delete q.bg; if (ghost) { delete q.zombie; q.dead = false; }
      var F = R.petFrames(q, world() || FAKE_W, { noHunger: true }); if (!F || !F.length) return null;
      h.L = F.slice(0, 4).map(function (f) { if (R.nativeFrame) f = R.nativeFrame(f); var w = f.width || 32, hh = f.height || 32, c = d.createElement('canvas'), x, m, D, j; c.width = w; c.height = hh; x = c.getContext('2d'); m = x.createImageData(w, hh); m.data.set(f.data); D = m.data;
        for (j = 0; j < D.length; j += 4) if (D[j + 1] < 8 && Math.abs(D[j] - D[j + 2]) < 4 && D[j] > 140) D[j + 3] = 0; x.putImageData(m, 0, 0); c._m = {}; for (j = 3; j < D.length && !D[j]; j += 4); c._top = Math.floor((j >> 2) / w * 32 / hh); return c; }); } catch (e) { } return h.L; }
  /* no pet of its own: the swamp's frog */
  var frog = /** @type {any} */ (null);
  function frogs(d) { if (frog) return frog; var c = blank(d), x = c.getContext('2d'), A = root.WalletScenes.frog, C = A.pal; A.rows.forEach(function (s, j) { for (var i = 0; i < s.length; i++) if (C[s[i]]) { x.fillStyle = C[s[i]]; x.fillRect(5 + i * 2, 8 + j * 2, 2, 2); } }); c._m = {}; return (frog = [c]); }
  function tinted(d, c, mod) { if (!mod) return c; if (c._m[mod]) return c._m[mod]; var o = d.createElement('canvas'), x, m, D, j, g; o.width = c.width; o.height = c.height; x = o.getContext('2d'); m = c.getContext('2d').getImageData(0, 0, c.width, c.height); D = m.data;
    for (j = 0; j < D.length; j += 4) { if (mod === 'ghost') { g = 0.3 * D[j] + 0.59 * D[j + 1] + 0.11 * D[j + 2]; D[j] = 90 + g * 0.6; D[j + 1] = 140 + g * 0.45; D[j + 2] = 190 + g * 0.3; D[j + 3] = D[j + 3] * 0.8; }
      else if (D[j] > 200 && D[j + 1] > 200 && D[j + 2] > 200 && j < D.length * 0.45) { D[j] = 200; D[j + 1] = 255; D[j + 2] = 60; } else { D[j] *= 0.18; D[j + 1] *= 0.3; D[j + 2] *= 0.22; } } x.putImageData(m, 0, 0); return (c._m[mod] = o); }

  /* ---------- drawing: only while the window is open, 8 frames a second, one still picture per moment with reduced motion ---------- */
  var live = /** @type {any[]} */ ([]), timer = /** @type {any} */ (0), frame = 14, MS = 125, END = 30, now = 'idle', from = 0, his = false, glow = /** @type {any} */ (null), last = /** @type {any} */ (null);
  function still() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function draw(c) { var x = c.cv.getContext && c.cv.getContext('2d'), S = root.WalletScenes && root.WalletScenes[c.id], d = c.cv.ownerDocument; if (!x || !S) return; var t = still() ? (now === 'sent' ? END : 4) : frame - from; x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = false; x.clearRect(0, 0, W, H);
    var P0 = c.pets[0], F0 = P0 && frames(d, P0, c.id === 'cemetery' && c.kind !== 'zombie'), top = F0 ? Math.min.apply(null, F0.map(function (g) { return g._top || 0; })) : 0;
    try { S(function (a, b, w, h, col) { x.fillStyle = col; x.fillRect(a, b, w, h); }, frame, { s: now, t: t, n: c.pets.length, kind: c.kind, name: c.name, top: top, move: function (dx) { x.setTransform(1, 0, 0, 1, dx, 0); },
      pet: function (i, px, py, q) { q = q || {}; var p = c.pets[i], F = p ? frames(d, p, q.mod === 'ghost' || q.mod === 'dark') : null; if (F === undefined) return; F = F || frogs(d); var g = tinted(d, F[(frame >> 3) % F.length], q.mod), z = Math.round(32 * (q.scale || 1)); x.save(); if (q.clip) { x.beginPath(); x.rect(q.clip[0], q.clip[1], q.clip[2], q.clip[3]); x.clip(); } if (q.alpha != null) x.globalAlpha = Math.max(0, q.alpha);
        if (q.flip) { x.translate(px + z, py); x.scale(-1, 1); x.drawImage(g, 0, 0, z, z); } else x.drawImage(g, px, py, z, z); x.restore(); } }); } catch (e) { } }
  function shown(c) { return c.cv.isConnected && c.cv.getClientRects().length > 0; }
  function endGlow() { if (glow) { try { glow.el.remove(); } catch (e) { } glow = null; } }
  /* the window closed right after the burn went out: its scene finishes where it stood */
  function startGlow(c) { var r = c.rect, d = c.cv.ownerDocument; if (glow || !r || !(r.width > 40) || still() || !d.body || root.document.hidden) return; var el = d.createElement('div'); el.className = 'ww-glow'; el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'left:' + r.left + 'px;top:' + Math.max(4, r.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-color:' + THEMES[c.id].edge; var cv = d.createElement('canvas'); cv.width = W; cv.height = H; el.appendChild(cv); d.body.appendChild(el);
    glow = { el: el, c: Object.assign({}, c, { cv: cv }) }; draw(glow.c); }
  function tick() { try { live = live.filter(function (c) { return c.cv.isConnected; }); if (!live.length && !glow) { clearInterval(timer); timer = 0; return; }
      frame++; if (root.document.hidden) return; live.forEach(function (c) { if (shown(c)) { c.rect = c.cv.getBoundingClientRect(); draw(c); } }); var any = !!last && shown(last); /* last = the window opened last: the burn is its */
      if (now === 'sent' && his && !any && !glow && last && frame - from < END - 6) startGlow(last);
      if (glow) { var left = END - (frame - from); if (now !== 'sent' || any || left < 0) endGlow(); else { draw(glow.c); if (left < 4) glow.el.classList.add('out'); } } } catch (e) { clearInterval(timer); timer = 0; endGlow(); } }
  function run() { if (!timer && !still()) timer = setInterval(tick, MS); }
  /* is this burn the one of the window opened last? A window that named no burn counts for 10 minutes */
  function ours(c, plan) { if (Date.now() - c.at > 600000) return false; var L = (c.o.plans || []).map(function (p) { return p && p.tag; }).concat(c.o.tag || []); return !L.length || !(plan && plan.tag) || L.indexOf(plan.tag) >= 0; }
  /** mood(s, plan): 'sign' the wallet is asking, 'sent' the burn is out, 'idle' stopped or refused. Display only; never throws into the burn. */
  function mood(s, plan) { try { if (s === 'idle' && now === 'idle') return; now = s; from = frame; live.forEach(function (c) { if (plan && plan.tag && !c.o.pets && !c.o.pet) { var was = c.pets; if (place({ plans: [plan] }) === c.id || !was.length) cast(c, c.o, plan); if (!c.pets.length) c.pets = was; } if (shown(c)) draw(c); });
      his = s === 'sent' && !!last && ours(last, plan); if (his && !shown(last)) startGlow(last); if (his) run(); } catch (e) { } }
  function on(box, o) { try { if (!box || !box.classList) return null; o = o || {}; var d = box.ownerDocument, id = place(o), T = THEMES[id], ban = null, k; css(d);
      for (k = box.firstElementChild; k; k = k.nextElementSibling) if (k.classList.contains('ww-ban')) { ban = k; break; }
      if (!ban) { ban = d.createElement('div'); ban.className = 'ww-ban'; ban.setAttribute('aria-hidden', 'true'); ban.innerHTML = '<canvas width="' + W + '" height="' + H + '"></canvas><span></span>'; box.insertBefore(ban, box.firstChild); }
      box.classList.add('ww'); box.setAttribute('data-ww', id);
      ['bg', 'bg2', 'ink', 'edge', 'title', 'num', 'go', 'goInk', 'well'].forEach(function (n) { box.style.setProperty('--ww-' + n.toLowerCase(), T[n]); });
      /* the scene reaches the window's edges whatever its padding */
      var cs = root.getComputedStyle ? root.getComputedStyle(box) : null; if (cs) ban.style.margin = '-' + (cs.paddingTop || '0px') + ' -' + (cs.paddingRight || '0px') + ' 12px -' + (cs.paddingLeft || '0px');
      var cv = ban.firstChild; ban.lastChild.textContent = T.name; ban.lastChild.hidden = !!T.sign; /* the scene already has its name on a sign */
      var c = live.filter(function (y) { return y.cv === cv; })[0]; if (!c) live.push(c = { cv: cv }); c.o = { plans: o.plans, tag: o.tag, pet: o.pet, pets: o.pets, kind: o.kind, id: o.id }; c.id = id; c.at = Date.now(); c.pets = []; c.kind = ''; c.name = ''; now = 'idle'; from = frame; endGlow(); cast(c, c.o); c.rect = cv.getBoundingClientRect ? cv.getBoundingClientRect() : null; last = c; draw(c);
      if (!still()) { run(); box.classList.remove('ww-in'); void box.offsetWidth; box.classList.add('ww-in'); }
      return id; } catch (e) { return null; } } /* a look must never stop a burn window from opening */
  /** auto(el): el sits inside a window (a fee picker's host): dress that window once, unless it is dressed already or is not a window */
  function auto(el) { try { if (!el || !el.closest) return; var sh = el.closest('.sh-modal .box'); /* Spam City's pop-up: js/v2-sales.js is a rule file, so it is dressed from here */
      if (sh) { if (!sh.classList.contains('ww')) { var m = /#(\d{1,7})\b/.exec(sh.textContent || ''); on(sh, { place: 'spam', id: m ? +m[1] : 0 }); } return; } var w = el.closest('[role="dialog"]'); if (!w || w.id === 'nfeePop' || el.closest('.ww')) return;
      var box = w; if (w.classList.contains('reveal')) box = w.querySelector('.box'); on(box); } catch (e) { } }
  root.WalletLook = { on: on, auto: auto, mood: mood, place: place, THEMES: THEMES, PAGES: PAGES, TAGS: TAGS, _css: CSS, _to: function (s, n) { now = s; from = frame - n; sync = true; live.forEach(draw); sync = false; } };
})(typeof window !== 'undefined' ? window : globalThis);
