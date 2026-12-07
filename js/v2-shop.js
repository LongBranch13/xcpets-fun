/* XCPETS shop "The XCPETS Lair of Locks, Leverage, Layers, Luster, Looks, and Leathers" (owner's final name 8:01 PM CT) (UI-only mockup, owner 7:18 PM CT; branch pet-shop, NOT LIVE). No rule change, no new burns.
 * Now the Rare Room (remove-dan, Oct 21 2026: Captain Dan only stands at the Pepe Wheel; copies of his sprite + lines for memes in memes/captain-dan/, not loaded): your owned gear sits on the shelves (real item icons). Tap a shelf item -> the existing racks below jump to
 * that slot (same gear actions as before: pick a pet, tap a slot, equip/unequip). prefers-reduced-motion: static scene. */
(function () {
  'use strict';
  var W = 320, H = 150, RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var S = { c: null, x: null, items: [], icons: {}, raf: 0, hits: [], ang: 0, spinUntil: 0, line: 0 };
  /* THE PEPE WHEEL (remove-dan, owner Oct 21 2026 10:29-10:31 PM CT): a freestanding Pepe prize wheel on the Rare Room floor (between the vending machines and the mirror) is the roll spot.
   * Tap it = jump to the Pepe Wheel roll panel. It spins briefly (display only) when a roll is sent or when gear lands, then holds
   * still while that burn waits for a block. prefers-reduced-motion: no spin. Same burns; no rule change.
   * wheel-wait (Nov 10 2026): do not keep turning for the whole mempool wait. A slow burn looked stuck: the canvas kept rotating
   * while a counted roll was pending, and a saved-spin burn (pet:ut / pet:usespin) was not marked in flight at all. */
  var WH = { x: 250, y: 119, r: 17 }; /* right side of the floor (the old doorway spot), clear of the card walls, the mirror and the rose window; the desktop price-tag sign moved to the left */
  /* Captain Dan's lines live in data/dan-lines.json (groups core / dank / cpnews / mined; each line {text, added, expires?}).
   * Lines show from 'added' and hide automatically from 'expires' (local date, YYYY-MM-DD), so news lines rotate without code changes.
   * Slot rule (same as before for core + dank): line n = core[n % core.length], unless a slot group claims n (n % every === at) and has active lines. */
  var POOL = { slots: { dank: { every: 12, at: 11 } }, groups: { core: [{ text: 'gm from the farm!', added: '2026-10-19' }] } }, LINES = [], DANK = [], ACT = {};
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function active(g, day) { return (POOL.groups[g] || []).filter(function (l) { return l && l.text && (!l.added || l.added <= day) && (!l.expires || day < l.expires); }).map(function (l) { return l.text; }); }
  function setPool(j, day) { if (j && j.groups) POOL = j; day = day || today(); ACT = {}; Object.keys(POOL.groups).forEach(function (g) { ACT[g] = active(g, day); }); LINES = ACT.core || []; DANK = ACT.dank || []; if (window.V2Shop) { V2Shop.LINES = LINES; V2Shop.DANK = DANK; } }
  setPool(null);
  try { fetch('data/dan-lines.json?v=' + ((document.currentScript && (document.currentScript.src.split('?v=')[1] || '')) || ''), { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) setPool(j); }).catch(function () {}); } catch (e) {}
  function lineAt(n) { var sl = POOL.slots || {}, ks = Object.keys(sl); for (var i = 0; i < ks.length; i++) { var k = ks[i], c = sl[k], a = ACT[k]; if (a && a.length && c.every && n % c.every === c.at) return a[Math.floor(n / c.every) % a.length]; } return LINES[n % LINES.length]; }

  /* Captain Dan, traced from the CAPTAINDAN token art (xcp.fun/full/CAPTAINDAN, 226 px pixel art) downsampled to 32x32 with the token's own colours; '.' = transparent. Faces left like the token. */
  var DAN_PAL = {'b': '#064884', 'g': '#ffcb4d', 'h': '#c6846f', 'k': '#141618', 'l': '#9fa2a3', 'o': '#d79b37', 'w': '#e6e9ef'}, DAN_MAP = [
    '................................',
    '........lwwwwwww................',
    '.......wwwwwwwwwwww.............',
    '......wwwwkkkwwwwwwwww..........',
    '.....wwwwkkokkwwwwwwwww.........',
    '......wwwkkkkkwwwwwwwwwww.......',
    '......wwwkoookkwwwwwwwwwwww.....',
    '.......wkkkokkkkkkkwwwwwwwww....',
    '.......oooooogkkkkkkkwwwwwww....',
    '......kkkkkkkkkkoookkkkkwwww....',
    '.....kkkkkkkkkkkkkkkgokkkwww....',
    '.....kkkkkkkkkkkkkkkkkokkw......',
    '.......kkhhhhhhhhhhkkkkkk.......',
    '.........hhhhhhhhhhkkkkkk.......',
    '......llllhhllllhhhkkkkkk.......',
    '......lhhlhhlhhlhhhkkkkkk.......',
    '..........hhhhhhhhhhhhkk........',
    '........hhhhhhhhhhhhhhkk........',
    '........hhhhhhhhhhhhhhkk........',
    '.........kkkhhhhhhhhhhkk........',
    '.........kkkkhhhhhhkhhh.........',
    '.........hhkkhhhhhhkhhh.........',
    '.........hhhhhhhhhkkhhh.........',
    '.........kkkkkkkkkkkhhw.........',
    '.........kkkkkkkkkkhhwwk........',
    '..........kkkkkkkkhwwwkkkk......',
    '..........kkwkbkwwwwwkkkkkk.....',
    '.......ookkkwbbbwwwwkkkkkkooo...',
    '......ookkkkwbbbwwwkkkkkkkkooo..',
    '.....kkkkkkkwbbbwwkkkkokkkkkkkk.',
    '.....kkkkkkkwbbbwwkkkkkkkkkkkkk.',
    '.....kkkkkkkwbbbwwkkkkkkkkkkkkk.'];
  /* Captain Dan BACK at the wheel (owner 10:33 PM CT): full body (token-traced 32x32 head + torso, plus trousers and boots), faces left toward the wheel.
   * Idle: blink + a slow breathing bob. Pull: when the wheel spins (roll sent / landing) his near arm reaches the rim and yanks it down. Reduced motion: still. */
  var DAN = { x: 270, y: 97, w: 32, h: 44 };
  function danBody(x, ox, oy, t) { var rm = reduced(), bob = !rm && Math.floor(t / 1400) % 2 ? 1 : 0, blink = !rm && Math.floor(t / 2200) % 6 === 0, r, q, ch;
    px(x, 'rgba(0,0,0,.35)', ox + 6, oy + 42, 22, 2); /* floor shadow */
    px(x, '#1c2a4a', ox + 10, oy + 31, 6, 9); px(x, '#1c2a4a', ox + 17, oy + 31, 6, 9); px(x, '#ffcb4d', ox + 10, oy + 32, 1, 7); px(x, '#ffcb4d', ox + 22, oy + 32, 1, 7); /* trousers with gold seam */
    px(x, '#000', ox + 7, oy + 40, 9, 3); px(x, '#000', ox + 17, oy + 40, 8, 3); px(x, '#5a5e66', ox + 8, oy + 40, 3, 1); px(x, '#5a5e66', ox + 18, oy + 40, 3, 1); /* boots, toes left */
    for (r = 0; r < 32; r++) for (q = 0; q < 32; q++) { ch = DAN_MAP[r][q]; if (ch !== '.') px(x, DAN_PAL[ch], ox + q, oy + r - bob, 1, 1); }
    px(x, blink ? DAN_PAL.l : '#e8eef4', ox + 7, oy + 15 - bob, 1, 1); px(x, blink ? DAN_PAL.l : '#e8eef4', ox + 13, oy + 15 - bob, 1, 1);
    px(x, '#c6846f', ox + 28, oy + 30 - bob, 2, 2); /* far hand at his side */
    var ph = (t - (S.spinStart || 0)) % 900, pull = !rm && t < (S.spinUntil || 0) ? (ph < 300 ? 1 : ph < 600 ? 2 : 3) : 0; /* one pull every 0.9 s while it spins */
    if (!pull) { px(x, '#c6846f', ox + 5, oy + 30 - bob, 2, 2); return; }
    var hy = pull === 1 ? oy + 10 : pull === 2 ? oy + 17 : oy + 24; /* reach the rim, grab, yank down */
    px(x, '#141618', ox - 1, Math.min(hy, oy + 18), 5, Math.abs(oy + 18 - hy) + 3); px(x, '#141618', ox - 4, hy, 6, 3); px(x, '#c6846f', ox - 6, hy, 3, 3); }
  function bubbleTxt(x, s, cx, by) { x.font = '6px "Press Start 2P", monospace'; var words = String(s || '').split(' '), lines = [''], i;
    for (i = 0; i < words.length; i++) { var tl = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + words[i] : words[i]; if (x.measureText(tl).width > 118 && lines[lines.length - 1]) lines.push(words[i]); else lines[lines.length - 1] = tl; }
    lines = lines.slice(0, 2); var w = Math.ceil(Math.max.apply(null, lines.map(function (l) { return x.measureText(l).width; }))) + 8, h = lines.length * 9 + 4, bx = Math.round(Math.max(186, Math.min(W - w - 2, cx - w / 2))), y0 = Math.round(by - h);
    px(x, '#000', bx + 1, y0 + 1, w, h); px(x, '#fff8e1', bx, y0, w, h); px(x, '#fff8e1', Math.round(cx) - 2, y0 + h, 4, 3); x.fillStyle = '#1b1b1b'; lines.forEach(function (l, n) { x.fillText(l, bx + 4, y0 + 9 + n * 9); }); return { x: bx, y: y0, w: w + 1, h: h + 3 }; }
  /* AMBIENT PETS (display only): up to 3 small pets hang around the room, drawn with the site renderer (V2Render.petFrames). The player's own living pets
   * when connected, otherwise 3 real pets picked by a fixed seed from the chain world. Frames are cached once per pet; reduced motion: no bob. */
  var AMB = [{ x: 66, y: 112, s: 18 }, { x: 92, y: 116, s: 18 }, { x: 118, y: 120, s: 16 }];
  function ambPets(w) { var U = window.V2UI, R = window.V2Render; if (!U || !R || !w) return; var mine = U.mine(w).filter(function (p) { return !p.dead && !p.released && p.stage >= 1; }), L;
    if (mine.length) L = mine.slice(0, 3); else { var all = (w.pets || []).filter(function (p) { return !p.dead && p.stage >= 2 && !p.community; }); L = []; for (var i = 0; i < 3 && all.length; i++) L.push(all[(i * 7919 + 1337) % all.length]); }
    var key = L.map(function (p) { return p.id; }).join(','); if (key === S.ambKey) return; S.ambKey = key;
    S.amb = L.map(function (p) { var c = null; try { var V = window.V2Rules, f = R.framesWith(Object.assign({}, p.art, { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }), p.stage, V.wornOf(w, p.id).map(function (x) { return x.item; }), [])[0]; c = toCv([f]); var g0 = c.getContext('2d'), id = g0.getImageData(0, 0, c.width, c.height), d = id.data, r0 = d[0], g1 = d[1], b0 = d[2];
      for (var i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g1) + Math.abs(d[i + 2] - b0) < 12 || (d[i] > 200 && d[i + 1] < 70 && d[i + 2] > 200)) d[i + 3] = 0; g0.putImageData(id, 0, 0); } catch (e) { c = null; } return c ? { id: p.id, c: c } : null; }).filter(Boolean); } /* backdrop keyed out like the motel guests */
  function drawAmb(x, t) { (S.amb || []).forEach(function (a, n) { var sp = AMB[n]; if (!sp) return; var b = !reduced() && Math.floor(t / 600 + n) % 2 ? 1 : 0; px(x, 'rgba(0,0,0,.3)', sp.x + 3, sp.y + sp.s - 1, sp.s - 6, 2); V2Render.drawSprite(x,a.c,sp.x,sp.y-b,sp.s,false,{x:0,y:40,w:W,h:H-40}); }); }
  function spinNow(ms) { if (reduced()) return; S.spinStart = performance.now(); S.spinUntil = Math.max(S.spinUntil || 0, performance.now() + (ms || 2400)); }
  /* wheel-wait: rate is only the short send/land spin. A burn sitting in the mempool does not add speed. */
  function wheelRateAt(t, until, reduce) { return reduce || !(t < until) ? 0 : 0.012; }
  function wheelPhaseAt(t, until, flight, reduce) { if (!reduce && t < until) return 'spin'; return flight > 0 ? 'wait' : 'idle'; }
  function wheelCaptionAt(on, phase) {
    if (phase === 'wait') return 'PEPE WHEEL \u00b7 WAITING';
    if (phase === 'spin') return on ? 'PEPE WHEEL \u00b7 SPINNING' : 'PEPE WHEEL \u00b7 ROLLING';
    return on ? 'PEPE WHEEL \u00b7 TAP TO SPIN' : 'PEPE WHEEL \u00b7 TAP TO ROLL';
  }
  /* same saved-spin tag already unconfirmed: the Nov 10 double send (pet:ut plan twice, ~30s apart). Paid pet:spin is a different purchase and is not blocked here. */
  function savedDupPlans(plans, tags) {
    if (!plans || !plans.length) return false;
    var have = {}; (tags || []).forEach(function (t) { if (t) have[String(t)] = 1; });
    var saved = plans.filter(function (p) { return p && /^pet:(usespin\b|ut:)/.test(String(p.tag)); });
    return saved.length === plans.length && saved.every(function (p) { return have[p.tag]; });
  }
  function rollPending() { return pendAll() + (window.UXB && UXB.pendingSpins ? UXB.pendingSpins() : 0); }
  /* saved-spin burns are not in pendingSpins (that counts pet:spin only). Scan the tracker + mempool, and cache the confirmed-tx map so the draw loop does not rescan the chain. */
  function savedPending() { try { var U = window.V2UI, V = window.V2Rules; if (!U || !V || !V.parseTag || !U.S) return 0; var st = U.S() || {}, rows = st.rows || [], conf = S.conf;
    if (!conf || conf.rows !== rows || conf.n !== rows.length) { var m = {}; rows.forEach(function (r) { if (r && r.tx_hash) m[r.tx_hash] = 1; }); conf = S.conf = { rows: rows, n: rows.length, m: m }; }
    var n = 0, seen = {}; function add(tx, tag) { if (!tag || !tx || seen[tx] || conf.m[tx]) return; var t; try { t = V.parseTag(tag); } catch (e) { return; } if (!t || (t.action !== 'usespin' && t.action !== 'usespint')) return; seen[tx] = 1; n++; }
    (window.V2Mock && V2Mock.myPending ? V2Mock.myPending(U.ME) : []).forEach(function (e) { add(e.tx, e.tag); }); return n; } /* Dec 2 2026 audit (C2): the one pending list */ catch (e) { return 0; } }
  function flightCount() { S.pnC = rollPending(); S.svC = savedPending(); S.pT = (window.performance && performance.now) ? performance.now() : null; S.flight = S.pnC + S.svC; return S.flight; }
  function tickWheel(t) { if (S.pT == null || t - S.pT > 500 || t < S.pT) { S.pT = t; S.pnC = rollPending(); S.svC = savedPending(); } var pn = S.pnC; /* grok-audit (Dec 3 2026): the waiting-burn counts read the sent-burn tracker (localStorage JSON) and every pet of the wallet; read twice a second, not on every animation frame */ if (S.doorT || S.doorCT) { var dt0 = t - Math.max(S.doorT || 0, S.doorCT || 0); if (dt0 > DOOR_MS + 50) { S.doorT = S.doorT && drMode() ? S.doorT : 0; S.doorCT = 0; } }
    if (S.pend0 != null && pn > S.pend0) spinNow(2400); if (S.tot0 != null && S.total > S.tot0) spinNow(2400); S.pend0 = pn; S.tot0 = S.total; S.flight = pn + S.svC;
    var dt = Math.min(100, Math.max(0, t - (S.wt || t))); S.wt = t; var reduce = reduced(); if (!reduce) S.ang += dt * wheelRateAt(t, S.spinUntil || 0, reduce);
    var phase = wheelPhaseAt(t, S.spinUntil || 0, S.flight, reduce); return { phase: phase, caption: wheelCaptionAt(wheelOnNow(), phase), flight: S.flight, ang: S.ang }; }
  function waitToast(msg) { var box = document.getElementById('toasts'); if (!box) return; var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg || 'That roll is already waiting for the next block. Nothing else was sent.'; box.appendChild(d); setTimeout(function () { d.remove(); }, 6000); }
  function holdDup(plans) { var tags = []; try { tags = (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []); } catch (e) { tags = []; } if (!savedDupPlans(plans, tags)) return false; waitToast('That saved-spin burn is already waiting for the next block. Nothing else was sent.'); return true; }
  function waitNote() { if (!(flightCount() > 0)) return ''; return '<p class="wh-wait" role="status">Waiting for the next block. Your roll is in flight and lands when it confirms. You can keep using the shop.</p>'; }
  function onWheel(c, e) { var r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height; return Math.abs(mx - WH.x) <= WH.r + 6 && my >= WH.y - WH.r - 12 && my <= WH.y + WH.r + 12; }
  function wheel(x, cx, cy, R0, ang, pepe) { var J = ['#d0284f', '#1fb5a5', '#7b3fe4', '#2f6fe0'], i, a;
    px(x, '#000', cx - 4, cy + R0 - 2, 8, 14); px(x, '#e8b84a', cx - 3, cy + R0 - 2, 6, 13); px(x, '#000', cx - 12, cy + R0 + 10, 24, 5); px(x, '#efe8f6', cx - 11, cy + R0 + 11, 22, 3); px(x, '#e8b84a', cx - 11, cy + R0 + 10, 22, 1); /* gilded stand on a marble plinth */
    x.fillStyle = '#000'; x.beginPath(); x.arc(cx, cy, R0 + 2, 0, 7); x.fill(); x.fillStyle = '#e8b84a'; x.beginPath(); x.arc(cx, cy, R0 + 1, 0, 7); x.fill();
    for (i = 0; i < 8; i++) { a = ang + i * Math.PI / 4; x.fillStyle = i % 2 ? '#4fa83a' : J[(i >> 1) % 4]; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R0 - 1, a, a + Math.PI / 4); x.fill();
      var mx = Math.round(cx + Math.cos(a + Math.PI / 8) * (R0 - 6)), my = Math.round(cy + Math.sin(a + Math.PI / 8) * (R0 - 6)); px(x, i % 2 ? '#fff1a8' : '#4fa83a', mx - 1, my - 1, 2, 2); } /* Pepe-green wedges with gold pips */
    for (i = 0; i < 16; i++) { a = i * Math.PI / 8; px(x, '#fff1a8', Math.round(cx + Math.cos(a) * (R0 + 1)), Math.round(cy + Math.sin(a) * (R0 + 1)), 1, 1); } /* rim bulbs */
    x.fillStyle = '#000'; x.beginPath(); x.arc(cx, cy, 7, 0, 7); x.fill(); x.fillStyle = '#bfe9d6'; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill(); if (pepe) x.drawImage(pepe, cx - 6, cy - 7, 12, 12);
    px(x, '#000', cx - 3, cy - R0 - 5, 7, 3); px(x, '#000', cx - 2, cy - R0 - 2, 5, 2); px(x, '#fff1a8', cx - 2, cy - R0 - 4, 5, 1); px(x, '#e8b84a', cx - 1, cy - R0 - 3, 3, 2); } /* pointer */

  function reduced() { return !!RM.matches || !!window.__shopReduced; }
  function px(x, c, a, b, w, h) { x.fillStyle = c; x.fillRect(a, b, w, h); }
  /* THE RARE ROOM (owner Oct 21 2026, palette A 'Royal Vault'; design/rare-room.md): the gear place is a legendary vault-gallery. Display only:
   * the same stash pieces (S.items, same hits, same tap/hover/double-tap), and the same counter text.
   * Rarity frames keep the site colours (common #9aa3b5, uncommon #4fd18b, rare #4f9dff, legendary #ffc93c); rare + legendary get holo + sparkles. */
  /* RARE-ROOM-LAYOUT (design branch, owner Oct 21 2026 10:50 PM CT 'so much gear that having it on the walls like that doesnt work' + 'also redo the window').
   * Three player-toggled views (see rare-room-v2 note below).
   *  A 'Slot walls + binder': 6 big frames (one per slot: best piece + count), full collection in a paged binder under the panel.
   *  B 'Featured + card rack': 8 featured frames (worn on the mirror pet first, then rarest), every piece in a scrollable rack right under the scene.
   *  C 'Drawers': 4 featured frames, a cabinet of 6 slot drawers (count + rarity bar) that open to the cards. Display only. */
  var QS = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  /* rare-room-v2 (owner Oct 21 2026 11:33 PM CT): players toggle Binder (a, default) / Rack (b) / Drawers (c); choice in localStorage 'xcpets-v2-rr-view'. ?rrl= is a test override only.
   * Window by the visitor's local hour: day 08:00-16:59 = stained-glass triptych (1), dawn 06:00-07:59 + dusk 17:00-19:59 = skylight (2), night 20:00-05:59 = night window (3). ?rrw=1|2|3 = test override. */
  var DPKEY = 'xcpets-v2-dr-pet', VKEY = 'xcpets-v2-rr-view'; function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  var LAY = /^[abc]$/.test(QS.get('rrl') || '') ? QS.get('rrl') : /^[abc]$/.test(lsGet(VKEY) || '') ? lsGet(VKEY) : 'a', WOV = +(QS.get('rrw') || 0);
  function winNow() { if (WOV >= 1 && WOV <= 3) return WOV; var h = new Date().getHours(); return h >= 8 && h < 17 ? 1 : (h >= 6 && h < 8) || (h >= 17 && h < 20) ? 2 : 3; }
  function setView(v) { if (!/^[abc]$/.test(v) || v === LAY) return; LAY = v; try { localStorage.setItem(VKEY, v); } catch (e) { } S.bp = 0; S.dr = null; var b = document.querySelector('#shopScene .rr-rackw'); if (b && v !== 'b') b.remove(); var U = window.V2UI; if (U) render(U.world()); }
  function viewBar() { return '<div class="rr-views" role="group" aria-label="Gear view">' + [['a', '📒 Binder'], ['b', '🃏 Rack'], ['c', '🗄️ Drawers']].map(function (q) { return '<button type="button" class="q' + (LAY === q[0] ? ' on' : '') + '" data-rrv="' + q[0] + '" aria-pressed="' + (LAY === q[0]) + '">' + q[1] + '</button>'; }).join('') + '</div>'; }
  function slotOfG(g) { var V = window.V2Rules, it = V && (V.GEAR_BY_ID || {})[g.item], sl = (it && it.slot) || g.slot; return sl === 'weapon' ? 'hand' : sl; }
  /* rare-room-simple (owner Nov 22 2026 picked the meme slot names everywhere): short forms of the slot names (Headwear, Grip, Armor = body, Drip = back, Guise, Footwear).
   * The old plates had body/back swapped (body said DRIP, back said OUTFIT). */
  var SLOT_SHORT = { head: 'HEAD', hand: 'GRIP', body: 'ARMOR', back: 'DRIP', face: 'GUISE', feet: 'RIDE' }; /* slot-names: body shows as Armor, back keeps Drip (owner Nov 22 2026) */
  function featured(n) { var w = window.V2UI && V2UI.world(), pid = S.pet != null ? S.pet : S.rollPet, L = S.all || [], a = L.filter(function (g) { return pid != null && g.on === pid; }), b = L.filter(function (g) { return a.indexOf(g) < 0; }).sort(function (p, q) { return tierOfG(q) - tierOfG(p); }); return a.concat(b).slice(0, n); }
  function bySlot() { var by = {}; (S.all || []).forEach(function (g) { var sl = slotOfG(g); (by[sl] = by[sl] || []).push(g); }); SLOT_ORDER.forEach(function (sl) { (by[sl] = by[sl] || []).sort(function (a, b) { return tierOfG(b) - tierOfG(a) || (a.on == null ? 1 : -1); }); }); return by; }
  var RR = { wall: '#2a0f4a', wall2: '#3b1766', velvet: '#9b1035', velvetHi: '#d0284f', velvetLo: '#5a0820', gold: '#e8b84a', goldHi: '#fff1a8', goldLo: '#8a5a12', teal: '#1fb5a5', emerald: '#0f6b55', floorA: '#efe8f6', floorB: '#1c0f33', vein: '#c9b8e0', sky: '#8fe3ff', jewel: ['#d0284f', '#1fb5a5', '#e8b84a', '#7b3fe4', '#2f6fe0'] };
  var TIER_COL = ['#9aa3b5', '#4fd18b', '#4f9dff', '#ffc93c'];
  function tierOfG(g) { var V = window.V2Rules, it = V && (V.GEAR_BY_ID || {})[g.item]; return g.tier != null ? g.tier : it ? it.tier || 0 : 0; }
  function gild(x, a, b, w, h) { px(x, '#000', a - 2, b - 2, w + 4, h + 4); px(x, RR.goldLo, a - 1, b - 1, w + 2, h + 2); px(x, RR.gold, a - 1, b - 1, w + 1, h + 1); px(x, RR.goldHi, a - 1, b - 1, w + 1, 1); }
  function frameCard(x, it, ix, iy, lift, t) { var tr = tierOfG(it), tc = TIER_COL[tr] || TIER_COL[0], y = iy - lift; gild(x, ix - 1, y - 1, 18, 20); px(x, tc, ix - 1, y - 1, 18, 20); px(x, '#1c0f33', ix, y, 16, 16); px(x, tc, ix, y + 16, 16, 2);
    if (tr >= 2) { var ph = reduced() ? 0 : Math.floor(t / 120) % 24; for (var i = 0; i < 3; i++) { var hx = ((ph + i * 8) % 24) - 4; if (hx >= 0 && hx < 16) px(x, tr === 3 ? 'rgba(255,241,168,.30)' : 'rgba(191,227,255,.28)', ix + hx, y, 2, 16); } }
    var ic = S.icons[it.item]; if (ic) x.drawImage(ic, ix, y, 16, 16);
    if (tr >= 2 && (reduced() || Math.floor(t / 500 + ix) % 3 !== 0)) { var sc = tr === 3 ? RR.goldHi : '#ffffff'; px(x, sc, ix + 14, y - 3, 1, 3); px(x, sc, ix + 13, y - 2, 3, 1); } }
  function plate(x, s, cx, y, sz) { x.font = sz + 'px "Press Start 2P", monospace'; var tw = Math.ceil(x.measureText(s).width); px(x, '#000', Math.round(cx - tw / 2) - 2, y - sz - 1, tw + 4, sz + 3); px(x, RR.velvetLo, Math.round(cx - tw / 2) - 1, y - sz, tw + 2, sz + 1); x.textAlign = 'center'; x.fillStyle = RR.goldHi; x.fillText(s, cx, y); x.textAlign = 'left'; }
  function roomBg(x, t) { var i, j;
    px(x, RR.wall, 0, 0, W, 96); for (i = 0; i < W; i += 12) for (j = 12; j < 90; j += 14) { px(x, RR.wall2, i + 5, j, 2, 6); px(x, RR.wall2, i + 3, j + 2, 6, 2); }
    px(x, '#000', 0, 0, W, 4); px(x, RR.goldLo, 0, 0, W, 3); px(x, RR.gold, 0, 0, W, 2); px(x, RR.velvet, 0, 3, W, 1); /* gold-leaf cornice */
    [100, 214].forEach(function (cx) { px(x, '#000', cx - 1, 4, 8, 92); px(x, RR.floorA, cx, 4, 6, 92); px(x, RR.vein, cx + 2, 4, 1, 92); px(x, RR.gold, cx - 2, 4, 10, 3); px(x, RR.gold, cx - 2, 90, 10, 3); });
    for (i = 0; i < 6; i++) { px(x, i % 3 < 2 ? RR.velvet : RR.velvetHi, i, 4, 1, 70 - i * 4); px(x, i % 3 < 2 ? RR.velvet : RR.velvetHi, W - 1 - i, 4, 1, 70 - i * 4); } /* curtains */
    if (winNow()) winDraw(x, t, winNow()); else {
    /* stained-glass rose window with a Rare Pepe in the roundel */
    var cx = 160, cy = 23, R0 = 18; x.fillStyle = '#000'; x.beginPath(); x.arc(cx, cy, R0 + 2, 0, 7); x.fill(); x.fillStyle = RR.gold; x.beginPath(); x.arc(cx, cy, R0 + 1, 0, 7); x.fill();
    for (i = 0; i < 12; i++) { x.fillStyle = RR.jewel[i % 5]; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R0, i * Math.PI / 6, (i + 1) * Math.PI / 6); x.fill(); }
    x.fillStyle = '#000'; x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fill(); x.fillStyle = '#bfe9d6'; x.beginPath(); x.arc(cx, cy, 10, 0, 7); x.fill(); if (S.pepe) x.drawImage(S.pepe, cx - 10, cy - 11, 20, 20);
    x.fillStyle = 'rgba(255,240,180,.08)'; x.beginPath(); x.moveTo(cx - 14, cy + 14); x.lineTo(cx - 36, 96); x.lineTo(cx + 36, 96); x.lineTo(cx + 14, cy + 14); x.fill();
    }
    px(x, '#000', 118, 43, 84, 11); px(x, RR.velvet, 119, 44, 82, 9); px(x, RR.velvetHi, 119, 44, 82, 1); x.font = '6px "Press Start 2P", monospace'; x.textAlign = 'center'; x.fillStyle = RR.goldHi; x.fillText('THE RARE ROOM', 160, 51); x.textAlign = 'left';
    px(x, '#000', 0, 92, W, 5); px(x, RR.velvetLo, 0, 93, W, 3); px(x, RR.gold, 0, 92, W, 1); /* wainscot */
    for (j = 96, i = 0; j < H; j += 8, i++) for (var k2 = 0; k2 < W; k2 += 16) px(x, ((k2 / 16 + i) % 2) ? RR.floorA : RR.floorB, k2, j, 16, 8); /* marble checkerboard */
    px(x, 'rgba(0,0,0,.25)', 0, 96, W, 3);
    door(x, t); /* door-pass: the dressing-room door between the left pillar and the mirror */
    /* try-on mirror on a dais, showing the pet you are dressing */
    px(x, '#000', 138, 98, 44, 7); px(x, RR.floorA, 139, 99, 42, 5); px(x, RR.gold, 139, 98, 42, 1);
    gild(x, 147, 59, 26, 38); px(x, RR.sky, 147, 59, 26, 38); px(x, '#d8f6ff', 149, 61, 2, 26); if (S.mirror) V2Render.drawSprite(x,S.mirror,144,64,32,false,{x:144,y:48,w:64,h:64});
    /* rare-room-simple (owner Nov 22 2026 'vending machines ... haven't found a reason for them'): the two machines now do real, free things.
     * BEST-O-MATIC (red) = Equip Best on the pet in the mirror (the same free local op as the Equip Best button). SPIN-O-MATIC (green) = your saved spins:
     * its window shows the count and a tap opens Pick pets for your spins with the mirror pet ticked (the same pet:ut burns, the game's confirm, no rule change).
     * The SOON sale rack is gone (nothing to buy there). */
    plate(x, 'TAP TO DRESS UP', 160, 114, 4);
    var sv = savedN(), hot = !reduced() && Math.floor(t / 450) % 2;
    [[VM.best, RR.velvet, 'BEST', true], [VM.spin, RR.emerald, 'SPINS', sv > 0]].forEach(function (m) { var a = m[0].x, b = m[0].y, on = m[3], hv = S.vmHov === m[0];
      px(x, '#000', a - 1, b - 1, 24, 34); px(x, m[1], a, b, 22, 32); px(x, hv ? RR.goldHi : RR.gold, a, b, 22, 2); px(x, '#bfe9ff', a + 3, b + 5, 11, 16);
      if (m[0] === VM.spin) { x.font = '8px "Press Start 2P", monospace'; x.textAlign = 'center'; x.fillStyle = sv ? '#0f6b55' : '#7f8aa0'; x.fillText(sv > 99 ? '99' : String(sv), a + 9, b + 17); x.textAlign = 'left'; }
      else { px(x, '#4fd18b', a + 5, b + 7, 7, 3); px(x, '#4f9dff', a + 5, b + 12, 7, 3); px(x, '#ffc93c', a + 5, b + 17, 7, 3); }
      px(x, on && hot ? RR.goldHi : RR.gold, a + 16, b + 7, 3, 10); px(x, '#111', a + 3, b + 25, 16, 4); if (on && hot) px(x, RR.goldHi, a + 5, b + 26, 12, 2);
      plate(x, m[2], a + 11, b - 2, 4); });
    [[60, 8], [250, 10], [128, 40], [192, 38]].forEach(function (q, n) { if (!reduced() && Math.floor(t / 700 + n) % 3 === 0) return; px(x, RR.goldHi, q[0], q[1] - 1, 1, 3); px(x, RR.goldHi, q[0] - 1, q[1], 3, 1); }); }
  /* three window concepts (no radial wedges, no hub: they must read as windows, not as a second wheel). Area x 118-202, y 4-42. */
  function lead(x, a, b, w, h) { px(x, '#000', a, b, w, h); }
  function winDraw(x, t, n) { var i, j, tw = !reduced() && Math.floor(t / 900) % 2;
    if (n === 1) { /* arched lancet stained-glass triptych: three pointed-arch lights, leaded rectangular panes, Rare Pepe in the tall middle light */
      [[126, 14, 16], [146, 6, 28], [178, 14, 16]].forEach(function (L, k) { var a = L[0], b = L[1], w = L[2], h = 40 - b;
        px(x, '#000', a - 2, b - 1, w + 4, h + 3); px(x, RR.gold, a - 1, b, w + 2, h + 1);
        for (j = 0; j < h; j += 6) for (i = 0; i < w; i += (k === 1 ? 7 : 8)) px(x, RR.jewel[(i / 7 + j / 6 + k) % 5 | 0], a + i, b + j, k === 1 ? 7 : 8, 6);
        for (j = 0; j < h; j += 6) lead(x, a, b + j, w, 1); for (i = 0; i <= w; i += (k === 1 ? 7 : 8)) lead(x, a + i, b, 1, h);
        for (i = 0; i < w / 2; i++) { var cut = Math.max(0, Math.round(w / 2 - 1 - i - (w / 2) * 0.0)); px(x, RR.wall, a + i, b - 1, 1, Math.max(0, Math.round((w / 2 - i) * 0.6))); px(x, RR.wall, a + w - 1 - i, b - 1, 1, Math.max(0, Math.round((w / 2 - i) * 0.6))); }
        px(x, RR.goldHi, a, b + h, w, 1); });
      px(x, '#000', 150, 15, 20, 20); px(x, '#bfe9d6', 151, 16, 18, 18); if (S.pepe) x.drawImage(S.pepe, 150, 15, 20, 20);
      x.fillStyle = 'rgba(255,240,180,.07)'; x.beginPath(); x.moveTo(140, 41); x.lineTo(118, 96); x.lineTo(202, 96); x.lineTo(180, 41); x.fill(); return; }
    if (n === 2) { /* tall gallery skylight: square-paned roof light, daylight sky + drifting cloud, gold sash bars, light shaft */
      px(x, '#000', 128, 4, 64, 38); px(x, RR.gold, 129, 4, 62, 37); px(x, RR.sky, 131, 5, 58, 34); px(x, '#c9f2ff', 131, 5, 58, 8);
      var cx2 = reduced() ? 150 : 131 + Math.floor(t / 300) % 70; px(x, '#ffffff', cx2, 15, 12, 3); px(x, '#ffffff', cx2 + 3, 13, 6, 2);
      for (i = 131; i < 189; i += 14) px(x, RR.goldLo, i + 13, 5, 2, 34); px(x, RR.goldLo, 131, 21, 58, 2);
      px(x, RR.goldHi, 129, 4, 62, 1); px(x, 'rgba(255,255,255,.35)', 133, 7, 2, 10); px(x, 'rgba(255,255,255,.35)', 147, 7, 2, 10);
      x.fillStyle = 'rgba(220,245,255,.09)'; x.beginPath(); x.moveTo(131, 41); x.lineTo(112, 96); x.lineTo(208, 96); x.lineTo(189, 41); x.fill(); return; }
    /* 3: paned night window: four sashes, moon, stars, pixel skyline with a lit orange B tower, velvet tie-backs */
    px(x, '#000', 126, 5, 68, 37); px(x, RR.gold, 127, 6, 66, 35); px(x, '#0d0b2a', 129, 7, 62, 32); px(x, '#1d1850', 129, 25, 62, 14);
    px(x, '#fff1a8', 176, 10, 7, 7); px(x, '#0d0b2a', 179, 10, 4, 5);
    [[134, 11], [146, 9], [162, 13], [140, 19], [170, 20], [154, 17]].forEach(function (q, k) { if (tw && k % 2) return; px(x, '#ffffff', q[0], q[1], 1, 1); });
    [[129, 30, 8], [137, 27, 6], [143, 32, 9], [152, 22, 7], [159, 29, 8], [167, 26, 6], [173, 31, 9], [182, 28, 9]].forEach(function (b, k) { px(x, k === 3 ? '#3a2a10' : '#05040f', b[0], b[1], b[2], 39 - b[1]); for (j = b[1] + 2; j < 38; j += 3) if ((j + k) % 2) px(x, k === 3 ? '#f7931a' : '#ffd36a', b[0] + 2, j, 1, 1); });
    px(x, '#f7931a', 154, 19, 3, 3);
    px(x, RR.gold, 159, 7, 2, 32); px(x, RR.gold, 129, 22, 62, 2); px(x, RR.goldHi, 127, 6, 66, 1); px(x, RR.goldLo, 125, 41, 70, 2);
    px(x, RR.velvet, 122, 5, 5, 34); px(x, RR.velvet, 193, 5, 5, 34); px(x, RR.velvetHi, 123, 5, 1, 34); px(x, RR.gold, 121, 26, 7, 2); px(x, RR.gold, 192, 26, 7, 2); }
  function draw(t) { var x = S.x; if (!x) return; if (window.V2Sharp) V2Sharp.begin(x, S.k); else x.imageSmoothingEnabled = false; /* scene-sharp: logical units at k x */
    roomBg(x, t);
    S.hits = []; if (LAY) wallsLayout(x, t); else { var walls = [[8, 14], [8, 52], [222, 14], [222, 52]], k = 0; /* 4 gallery walls x 5 framed cards = the same 20 stash pieces as the old shelves */
    walls.forEach(function (s) { for (var i = 0; i < 5; i++) { var it = S.items[k++], ix = s[0] + 2 + i * 18, iy = s[1]; if (!it) continue; var sel = S.sel && S.sel.gid === it.gid, hov = S.hov && S.hov.gid === it.gid, lift = sel || hov ? (reduced() ? 3 : 3 + (Math.floor(t / 200) % 2)) : 0;
        if (!reduced() && !lift) { x.fillStyle = 'rgba(255,236,170,.07)'; x.fillRect(ix - 2, iy - 6, 20, 30); } /* spotlight */
        frameCard(x, it, ix, iy, lift, t);
        if (it.on != null) { px(x, '#000', ix + 11, iy + 12 - lift, 6, 6); px(x, '#3ddc84', ix + 12, iy + 13 - lift, 4, 4); } /* worn = green dot (the old EQP tag) */
        if (sel) { x.strokeStyle = RR.goldHi; x.lineWidth = 1; x.strokeRect(ix - 3.5, iy - lift - 3.5, 23, 25); }
        S.hits.push({ x: ix - 1, y: iy - 4, w: 18, h: 26, it: it }); } }); }
    if (LAY !== 'a' && !(LAY ? (S.all || []) : S.items).length) plate(x, 'EMPTY WALLS: SPIN THE PEPE WHEEL', 160, 76, 5);
    if (S.more > 0 && !LAY) plate(x, '+' + S.more + ' MORE', 290, 46, 5);
    var st = tickWheel(t); /* short spin on send/land only; a mempool wait holds the wheel still and the plate says WAITING. V2WheelAnim still reveals the piece once it confirms. */
    var wl = st.phase === 'idle' && wheelOnNow(); if (wl) wheelGlow(x, WH.x, WH.y, WH.r, t); tapState(S.c && S.c.parentNode && S.c.parentNode.querySelector('.wh-tap'), st.phase); wheel(x, WH.x, WH.y, WH.r, S.ang, S.pepe); plate(x, st.caption, WH.x + 8, 148, 4);
    if (S.c && S.c._ph !== st.phase) { S.c._ph = st.phase; S.c.setAttribute('aria-label', st.phase === 'wait' ? 'The Rare Room. The Pepe Wheel is waiting for the next block. Your roll is in flight.' : st.phase === 'spin' ? 'The Rare Room. The Pepe Wheel is doing a short spin.' : 'The Rare Room: your gear framed on the gallery walls, the try-on mirror, and Captain Dan at the Pepe Wheel (tap the wheel to roll for gear)'); }
    drawAmb(x, t); danBody(x, DAN.x, DAN.y, t);
    var said = bubbleTxt(x, S.say || lineAt(S.line), DAN.x + 6, 92); /* rare-room-v2: tail ends 3px above Dan's hat (was touching at 95) */
    if (window.V2Sharp && V2Sharp.top) V2Sharp.top(S.c, W, [said]); /* scene-top: Captain Dan's words stay above the decoration layers */
    if (!reduced() && !S.off) S.raf = requestAnimationFrame(function (n) { if (n - (S.lt || 0) > 3200) { S.lt = n; S.line++; S.say = null; } draw(n); }); else S.raf = 0; }
  function hang(x, t, it, ix, iy, slot) { var sel = S.sel && S.sel.gid === it.gid, hov = S.hov && S.hov.gid === it.gid, lift = sel || hov ? (reduced() ? 3 : 3 + (Math.floor(t / 200) % 2)) : 0;
    if (!reduced() && !lift) { x.fillStyle = 'rgba(255,236,170,.07)'; x.fillRect(ix - 2, iy - 6, 20, 30); }
    frameCard(x, it, ix, iy, lift, t); if (it.on != null) { px(x, '#000', ix + 11, iy + 12 - lift, 6, 6); px(x, '#3ddc84', ix + 12, iy + 13 - lift, 4, 4); }
    if (sel) { x.strokeStyle = RR.goldHi; x.lineWidth = 1; x.strokeRect(ix - 3.5, iy - lift - 3.5, 23, 25); }
    S.hits.push({ x: ix - 1, y: iy - 4, w: 18, h: 26, it: it, slot: slot }); }
  function wallsLayout(x, t) { var i;
    if (LAY === 'a') { var wp = S.mpId, by = {}; (S.all || []).forEach(function (g) { if (wp != null && g.on === wp) by[slotOfG(g)] = g; }); /* rare-room-simple: the six frames are what the pet in the mirror wears; tap one to change it */
      SLOT_ORDER.forEach(function (sl, n) { var g = by[sl], ix = (n < 3 ? 12 : 224) + (n % 3) * 32, iy = 22; plate(x, SLOT_SHORT[sl], ix + 8, 13, 4);
        if (g) { if (!S.icons[g.item]) try { S.icons[g.item] = V2Render.iconCanvas(g.item); } catch (e) { } hang(x, t, g, ix, iy, sl); } else { px(x, '#000', ix - 1, iy - 1, 18, 20); px(x, '#1c0f33', ix, iy, 16, 18); px(x, RR.goldLo, ix + 7, iy + 5, 2, 8); px(x, RR.goldLo, ix + 4, iy + 8, 8, 2); S.hits.push({ x: ix - 1, y: iy - 4, w: 18, h: 26, it: null, slot: sl }); } });
      if (wp != null) { plate(x, '#' + wp + ' IS WEARING', 53, 56, 4); plate(x, 'TAP A FRAME TO CHANGE', 267, 56, 4); } else { plate(x, 'YOUR PET WEARS', 53, 56, 4); plate(x, 'SIX SLOTS', 267, 56, 4); } return; }
    var F = featured(LAY === 'b' ? 8 : 4), pos = LAY === 'b' ? [[12, 18], [34, 18], [56, 18], [78, 18], [226, 18], [248, 18], [270, 18], [292, 18]] : [[26, 26], [62, 26], [240, 26], [276, 26]];
    F.forEach(function (g, n) { hang(x, t, g, pos[n][0], pos[n][1]); });
    plate(x, LAY === 'b' ? 'FEATURED' : 'ON SHOW', 53, 58, 5); plate(x, LAY === 'b' ? 'ALL GEAR: RACK \u25bc' : 'ALL GEAR: DRAWERS \u25bc', 267, 58, 4); }
  /* stacked gear cards (owner: don't show every copy as its own tiny card). One card per item id, official catalog name, count "Gold aviators ×44".
   * Drag one card onto the pet preview wears one copy through the same equipCheck + free equip op as Wear. Tap / Wear stay. */
  function stackPieces(list) { var by = {}, out = [], cat = (window.V2Rules && V2Rules.GEAR_BY_ID) || {};
    (list || []).forEach(function (g) { if (!g || g.item == null) return; var k = String(g.item), s = by[k], it = cat[g.item];
      if (!s) { s = by[k] = { item: g.item, label: (it && it.label) || g.label || g.item, slot: (it && it.slot) || g.slot, tier: tierOfG(g), copies: [], n: 0, worn: 0, free: 0, onIds: [], rep: null }; out.push(s); }
      s.copies.push(g); s.n++; if (g.on == null) { s.free++; if (!s.rep) s.rep = g; } else { s.worn++; if (s.onIds.indexOf(g.on) < 0) s.onIds.push(g.on); } });
    out.forEach(function (s) { if (!s.rep) s.rep = s.copies[0]; s.gid = s.rep.gid; }); return out; }
  function stackCard(s, opt) { opt = opt || {}; var g = s.rep, name = String(s.label || s.item), count = '\u00d7' + s.n, label = name + ' ' + count, onThis = opt.petId != null && s.onIds.indexOf(opt.petId) >= 0, note = '';
    if (opt.showWorn) note = onThis ? '<span class="dr-wb me">ON THIS PET</span>' : (s.worn ? '<span class="dr-wb">' + s.worn + ' worn</span>' : '');
    return '<button type="button" class="rr-card t' + s.tier + (S.sel && S.sel.item === s.item ? ' sel' : '') + '" draggable="false" data-ggid="' + esc(g.gid) + '" data-dgid="' + esc(g.gid) + '" data-ditem="' + esc(s.item) + '" data-n="' + s.n + '" title="' + esc(label) + '" aria-label="' + esc(label) + '. Drag onto the pet to wear one copy."><span class="rr-nm">' + esc(name) + ' <b class="rr-ct">' + count + '</b></span><canvas width="16" height="16" data-gic="' + esc(s.item) + '"></canvas>' + note + (s.worn ? '<i class="rr-on"></i>' : '') + '</button>'; }
  function cardBtn(s) { return stackCard(s && s.copies ? s : stackPieces([s])[0], { petId: S.pet, showWorn: true }); }
  function wearOne(g, P) { var U = window.V2UI, V = window.V2Rules, ME = U.ME; if (!g || !P) return;
    if (U.viewOnly && U.viewOnly()) return U.confirmPlans('Equip', [{}]);
    var w = U.world(), it = (V.GEAR_BY_ID || {})[g.item] || {}, sl = it.slot || g.slot, c2 = V.equipCheck(w, ME, P.id, g.item);
    if (!c2.ok) { S.sel = w.items[g.gid] || g; S.dropWhy = c2.why || ''; clearTimeout(S.dropWhyTimer); S.dropWhyTimer = setTimeout(function () { S.dropWhy = ''; var n = document.querySelector('.dr-dropwhy'); if (n) n.remove(); }, 4500); counter(); return; }
    S.dropWhy = ''; var cur = V.wornOf(w, P.id).filter(function (x) { return x.slot === sl; })[0];
    if (window.V2LairQoL && V2LairQoL.remember) V2LairQoL.remember(P.id, [{ sl: sl, gid: c2.gid, prev: cur ? cur.gid : null }]);
    op(P.id, sl, c2.gid, 'Equipped ' + (g.label || it.label || '') + ' on #' + P.id); }
  var DG = { el: null, pid: 0, sx: 0, sy: 0, on: false, far: false, ate: false, hold: 0, touch: false, ghost: null, dock: null, block: null };
  function petTargets() { return [].slice.call(document.querySelectorAll('#rrDress .dr-prev, .dr-dock')); }
  function targetAt(x, y) { var list = petTargets(), i, r; for (i = 0; i < list.length; i++) { r = list[i].getBoundingClientRect(); if (r.width > 0 && r.height > 0 && x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12) return list[i]; } return null; }
  function markHot(node) { petTargets().forEach(function (n) { n.classList.toggle('dr-hot', n === node); }); }
  function showDock() { var prev = document.querySelector('#rrDress .dr-prev'); if (!prev) return; var r = prev.getBoundingClientRect(), vis = r.top >= 0 && r.bottom <= window.innerHeight - 4 && r.width > 20;
    if (vis && !DG.touch) return; var d = document.createElement('div'); d.className = 'dr-dock'; var cv = document.createElement('canvas'), src = prev.querySelector('canvas'), lab = document.createElement('span'), nm = prev.querySelector('b');
    if (src) { cv.width = src.width; cv.height = src.height; try { cv.getContext('2d').drawImage(src, 0, 0); } catch (err) { } } lab.textContent = 'Drop on ' + (nm ? nm.textContent : 'the pet') + ' to wear one'; d.appendChild(cv); d.appendChild(lab); document.body.appendChild(d); DG.dock = d; }
  function dgGhost(x, y) { if (!DG.ghost) return; DG.ghost.style.left = x + 'px'; DG.ghost.style.top = y + 'px'; }
  function dgArm(x, y) { if (DG.on || !DG.el) return; DG.on = true; try { DG.el.setPointerCapture(DG.pid); } catch (err) { } DG.el.classList.add('rr-lifting'); document.body.classList.add('rr-dragging');
    var g = document.createElement('div'); g.className = 'rr-ghost ' + DG.el.className; g.innerHTML = DG.el.innerHTML; document.body.appendChild(g); DG.ghost = g;
    var a = DG.el.querySelector('canvas'), b = g.querySelector('canvas'); if (a && b) try { b.getContext('2d').drawImage(a, 0, 0); } catch (err2) { } dgGhost(x, y);
    var prev = document.querySelector('#rrDress .dr-prev'); if (prev) prev.classList.add('dr-arm'); showDock();
    if (!DG.block) { DG.block = function (ev) { if (DG.on) ev.preventDefault(); }; document.addEventListener('touchmove', DG.block, { passive: false }); } }
  function dgMove(e) { if (!DG.el || e.pointerId !== DG.pid) return; var dx = e.clientX - DG.sx, dy = e.clientY - DG.sy, dist = Math.sqrt(dx * dx + dy * dy);
    if (!DG.on) { if (DG.touch) { if (dist > 14) { clearTimeout(DG.hold); dgClear(); } return; } if (dist > 6) dgArm(e.clientX, e.clientY); else return; }
    if (Math.sqrt(Math.pow(e.clientX - DG.sx, 2) + Math.pow(e.clientY - DG.sy, 2)) > 8) DG.far = true; if (e.cancelable) e.preventDefault(); dgGhost(e.clientX, e.clientY); markHot(targetAt(e.clientX, e.clientY)); }
  function dgClear() { clearTimeout(DG.hold); window.removeEventListener('pointermove', dgMove); window.removeEventListener('pointerup', dgUp); window.removeEventListener('pointercancel', dgUp);
    if (DG.block) { document.removeEventListener('touchmove', DG.block); DG.block = null; } if (DG.ghost) { DG.ghost.remove(); DG.ghost = null; } if (DG.dock) { DG.dock.remove(); DG.dock = null; }
    if (DG.el) DG.el.classList.remove('rr-lifting'); document.body.classList.remove('rr-dragging'); petTargets().forEach(function (n) { n.classList.remove('dr-hot', 'dr-arm'); }); DG.el = null; DG.on = false; DG.far = false; }
  function dgUp(e) { if (!DG.el || (e && e.pointerId != null && e.pointerId !== DG.pid)) return; var was = DG.on, far = DG.far || (was && Math.sqrt(Math.pow(e.clientX - DG.sx, 2) + Math.pow(e.clientY - DG.sy, 2)) > 8), el = DG.el, hit = was && targetAt(e.clientX, e.clientY);
    dgClear(); if (was && far) { DG.ate = true; setTimeout(function () { DG.ate = false; }, 700); }
    if (hit && el) { var w = window.V2UI && V2UI.world(), g = w && w.items[el.getAttribute('data-ggid')], P = w && w.byId[S.pet]; if (g && P) wearOne(g, P); } }
  function dgDown(e) { if (e.button != null && e.button !== 0) return; DG.el = e.currentTarget; DG.pid = e.pointerId; DG.sx = e.clientX; DG.sy = e.clientY; DG.on = false; DG.far = false; DG.touch = e.pointerType !== 'mouse';
    clearTimeout(DG.hold); if (DG.touch) DG.hold = setTimeout(function () { dgArm(DG.sx, DG.sy); }, 180); window.addEventListener('pointermove', dgMove); window.addEventListener('pointerup', dgUp); window.addEventListener('pointercancel', dgUp); }
  function bindDrag(root) { if (!root) return; root.querySelectorAll('.rr-card[data-ditem]').forEach(function (b) { if (b._dg) return; b._dg = 1; b.addEventListener('pointerdown', dgDown); }); }
  function rackHtml() { var raw = S.all || [], L = stackPieces(raw), n = Math.min(L.length, S.rn || 60); if (!raw.length) return '';
    return '<div class="rr-rackh small">🃏 Card rack · ' + raw.length + ' piece' + (raw.length === 1 ? '' : 's') + ' · swipe ▸ (filters above narrow it)</div><div class="rr-rack" id="rrRack">' + L.slice(0, n).map(cardBtn).join('') + (n < L.length ? '<button type="button" class="q rr-rmore" id="rrRmore">+' + (L.length - n) + ' more ▸</button>' : '') + '</div>'; }
  function rack(box) { var el = box.querySelector('.rr-rackw'); if (!el) { box.insertAdjacentHTML('beforeend', '<div class="rr-rackw"></div>'); el = box.querySelector('.rr-rackw'); } var sx = el.querySelector('.rr-rack'); sx = sx ? sx.scrollLeft : 0; el.innerHTML = rackHtml(); var r = el.querySelector('.rr-rack'); if (r) r.scrollLeft = sx; bindGallery(el);
    var m = el.querySelector('#rrRmore'); if (m) m.onclick = function () { S.rn = (S.rn || 60) + 120; rack(box); }; }
  function render(w) { var U = window.V2UI, R = window.V2Render, box = document.getElementById('shopScene'); if (!box || !U || !R || !w) return;
    var ME = U.ME, items = (w.itemList || []).filter(function (g) { return g.owner === ME; }).sort(function (a, b) { return (b.tier || 0) - (a.tier || 0) || (String(a.gid) < String(b.gid) ? -1 : 1); });
    S.total = items.length; S.free = items.filter(function (g) { return g.on == null; }).length; var SL = (window.V2LairQoL ? V2LairQoL.apply(items) : items.filter(function (g) { return g.on == null; }).concat(items.filter(function (g) { return g.on != null; }))); S.all = SL; S.items = LAY ? [] : SL.slice(0, 20); S.more = Math.max(0, SL.length - 20); /* tonight bundle: Lair chip strip narrows/sorts the shelves */
    (LAY ? (LAY === 'a' ? SLOT_ORDER.map(function (sl) { return bySlot()[sl][0]; }).filter(Boolean) : featured(8)) : S.items).forEach(function (g) { if (!S.icons[g.item]) try { S.icons[g.item] = R.iconCanvas(g.item); } catch (e) { } });
    var c = box.querySelector('canvas'); if (!c) { box.innerHTML = '<canvas width="' + W + '" height="' + H + '" role="img" aria-label="The Rare Room: your gear framed on the gallery walls, the try-on mirror, and Captain Dan at the Pepe Wheel (tap the wheel to roll for gear)"></canvas><div class="shop-hint small">👆 Wheel = new gear · mirror = dress up · Best-o-Matic = best outfit · Spin-o-Matic = your free spins</div><button type="button" class="wh-tap" aria-label="Tap to spin"></button>'; c = box.querySelector('canvas'); var wt = box.querySelector('.wh-tap'); wt.onclick = function (e) { e.preventDefault(); wheelClick(); }; window.addEventListener('resize', function () { placeTap(S.c); });
      if (window.IntersectionObserver) { new IntersectionObserver(function (es) { var off = !es[0].isIntersecting; if (off === S.off) return; S.off = off; if (!off && !S.raf) draw(performance.now()); else if (off) { cancelAnimationFrame(S.raf); S.raf = 0; } }, { threshold: 0 }).observe(c); } /* lair speed (owner Oct 20 2026): no redraw loop while the scene is off screen */
      c.addEventListener('mousemove', function (e) { var vh = onVM(c, e); if (vh !== (S.vmHov || null)) { S.vmHov = vh; if (reduced()) draw(performance.now()); } var dh = onDoor(c, e); if (dh !== !!S.doorHov) { S.doorHov = dh; if (reduced()) draw(performance.now()); } c.style.cursor = dh || vh || onMirror(c, e) || onWheel(c, e) || hitAt(c, e) ? 'pointer' : 'default'; var h = hitAt(c, e); var g = h ? h.it : null; if ((g && g.gid) !== (S.hov && S.hov.gid)) { S.hov = g; if (g) say(g); if (reduced()) draw(performance.now()); } });
      c.addEventListener('dblclick', function () { var wb = document.getElementById('scWear'); if (wb && !wb.disabled) wb.click(); }); /* quick wins: double-tap a shelf piece to wear it (same free equip op) */
      c.addEventListener('mouseleave', function () { S.hov = null; S.doorHov = false; S.vmHov = null; if (reduced()) draw(performance.now()); });
      c.addEventListener('click', function (e) { var r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
        if (onDoor(c, e) || onMirror(c, e)) { enterDress(S.mpId); return; } var vm = onVM(c, e); if (vm) { vmTap(vm); return; } if (onWheel(c, e)) { wheelClick(); return; } var h = S.hits.filter(function (q) { return mx >= q.x && mx < q.x + q.w && my >= q.y && my < q.y + q.h; })[0]; if (!h) return;
        if (LAY === 'a' && h.slot) { S.dslot = h.slot; enterDress(S.mpId); return; }
        if (h.slot) { S.bs = h.slot; S.bp = 0; S.dslot = h.slot; } (function (g) { var U = window.V2UI, w = U.world(), P = w.byId[S.pet]; if (!P || !fitsP(P, g)) { var f = g.on != null ? w.byId[g.on] : drPets(w).filter(function (p) { return fitsP(p, g); })[0]; if (f) S.pet = f.id; } })(h.it); S.sel = h.it; say(h.it); mirrorPet(window.V2UI.world()); counter(); draw(performance.now()); if (window.V2LairQoL) V2LairQoL.viewed(h.it); }); }
    var ovb = box.querySelector('.rr-vw'); if (ovb) ovb.remove(); var ork = box.querySelector('.rr-rackw'); if (ork) ork.remove(); /* equip pass: view toggle + rack live in the 'More ways to browse' fold */ var mo = box.querySelector('.shop-more'); if (S.more > 0 && !LAY) { if (!mo) { box.insertAdjacentHTML('beforeend', '<a href="#" class="shop-more small"></a>'); mo = box.querySelector('.shop-more'); mo.onclick = function (e) { e.preventDefault(); var d = document.querySelector('details.shop-all'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }; } mo.textContent = '+' + S.more + ' more in your stash: see them all ▸'; } else if (mo) mo.remove();
    (function () { var lm = document.getElementById('lairMore'), sc = document.getElementById('shopClearance'), ae = document.getElementById('aeRow'); if (lm && sc && sc.nextElementSibling !== lm) sc.parentNode.insertBefore(lm, sc.nextSibling); if (lm && ae && ae.parentNode !== lm) lm.appendChild(ae); })(); /* rare-room-simple: the More fold and the auto-wear switch sit under the room, not above it */
    mirrorPet(w); ambPets(w); counter(); clearance(w); if (window.V2LairQoL) V2LairQoL.mount(w);
    S.c = c; S.x = c.getContext('2d'); cancelAnimationFrame(S.fitRaf); S.fitRaf = requestAnimationFrame(function () { S.fitRaf = 0; fitDraw(c); }); } /* lair-perf: measure + first draw on the next frame, so a render never forces a full-page layout */
  /* Rare Room mirror: the pet you are dressing (S.pet / roll pet / first living pet), wearing the tapped piece as a live try-on (same framesWith as the Wear panel) */
  function toCv(fr){return fr&&fr[0]?V2Render.spriteCanvas(fr[0],false):null;}
  function rrPendId() {
    var id = 0;
    try { if (window.V2Preselect && V2Preselect.pending) id = +V2Preselect.pending() || 0; } catch (e) { }
    if (!(id >= 1)) { try { id = +window.__XCPETS_RR_PET || 0; } catch (e2) { } }
    if (!(id >= 1)) { var hm = /^#rare-room-(\d+)$/.exec(location.hash || ''); if (hm) id = +hm[1]; }
    try { if (id && window.V2Preselect && V2Preselect.used && V2Preselect.used(id)) id = 0; } catch (e3) { }
    return id >= 1 ? id : 0;
  }
  function rrClear(id) { try { if (window.V2Preselect && V2Preselect.clear) V2Preselect.clear(id); } catch (e) { } try { if (!window.__XCPETS_RR_PET || window.__XCPETS_RR_PET === id) window.__XCPETS_RR_PET = 0; } catch (e2) { } }
  function rrOwned(w, id, me) { var p = w && w.byId && w.byId[id]; return p && me && V2Own.isLiving(p, me) ? p : null; }
  /* This visit's URL pet wins over the saved key and over the top of the strip. While it is still loading, do not set S.dpInit or lock S.pet. */
  function rrTake(w, U) {
    var id = rrPendId();
    if (!id) return null;
    if (!U.ME) return 'later';
    var p = w.byId && w.byId[id];
    if (p) { rrClear(id); return rrOwned(w, id, U.ME) || false; }
    if (S.rrMiss === id) { rrClear(id); return false; }
    if (S.rrWait === id) return 'wait';
    if (window.V2Split && V2Split.ensurePet) {
      S.rrWait = id;
      V2Split.ensurePet(id).then(function (got) {
        if (S.rrWait === id) S.rrWait = 0;
        var w2 = U.world() || w, row = (w2.byId && w2.byId[id]) || got;
        if (!row || row.owner !== U.ME || row.dead || row.released) S.rrMiss = id;
        else if (w2.byId && !w2.byId[id]) { w2.byId[id] = row; if (w2.pets && w2.pets.indexOf(row) < 0) w2.pets.push(row); }
        counter();
      }, function () { if (S.rrWait === id) S.rrWait = 0; S.rrMiss = id; counter(); });
      return 'wait';
    }
    S.rrMiss = id; rrClear(id); return false;
  }
  function mirrorPet(w) { var U = window.V2UI, V = window.V2Rules, R = window.V2Render; if (!U || !V || !R || !w) return; var pend = rrPendId(), P = w.byId[S.pet != null ? S.pet : S.rollPet];
    if (pend && U.ME && !rrOwned(w, pend, U.ME) && S.rrMiss !== pend) { S.mirror = null; S.mirrorKey = null; return; }
    if (!P) P = U.mine(w).filter(function (p) { return !p.dead && !p.released; })[0]; /* Dec 4 2026: the wallet is walked only when no pet is picked */
    if (!S.pepe) { var pp = (w.pets || []).filter(function (q) { return q.species === 'pepe' && q.stage >= 3; })[0]; if (pp) try { S.pepe = toCv(R.framesWith(Object.assign({}, pp.art, { background: 'solid', bgColor: '#bfe9d6', pattern: 'none' }), pp.stage, [], [])); } catch (e) { } }
    S.mpId = P ? P.id : null; if (!P) { S.mirror = null; return; } var worn = V.wornOf(w, P.id), ids = worn.map(function (x) { return x.item; }), g = S.sel;
    if (g && g.item) { var it = (V.GEAR_BY_ID || {})[g.item] || g, sl = it.slot || g.slot; if ((P.openSlots || []).indexOf(sl) >= 0 || (V.slotOpen && V.slotOpen(P, sl))) ids = worn.filter(function (x) { return x.slot !== sl; }).map(function (x) { return x.item; }).concat([g.item]); }
    var key = P.id + ':' + ids.join(','); if (S.mirrorKey === key) return; S.mirrorKey = key;
    try { S.mirror = toCv(R.framesWith(Object.assign({}, P.art, { background: 'solid', bgColor: RR.sky, pattern: 'none' }), P.stage, ids, P.blackEye ? ['v2-black-eye'] : [])); } catch (e) { S.mirror = null; } }
  function fitDraw(c) { setTimeout(function () { placeTap(c); }, 0); if (window.V2Sharp) { S.k = V2Sharp.fit(c, W, H); if (!S.rs) { S.rs = 1; V2Sharp.watch(function () { if (!S.c) return; var k0 = S.k; S.k = V2Sharp.fit(S.c, W, H); if (S.k !== k0 && !S.raf) draw(performance.now()); }); } } cancelAnimationFrame(S.raf); draw(performance.now()); }
  /* CLEARANCE RACK (PREVIEW, NOT ACTIVE; owner idea, rules undecided): 4 pieces that rotate once per 144-block chain day, picked from the
   * existing gear catalog (no signature/legendary-exclusive or retired pieces) by sha256(first-block-of-the-day hash + ':clearance:' + i).
   * Display only: no price, no button that burns, nothing changes in the replay. */
  function rackPick(V, G, hash, n) { var pool = (G.ITEMS || []).filter(function (it) { return !it.exclusive && !it.legendary && !(G.RETIRED && G.RETIRED[it.id]) && !(G.REMOVED && G.REMOVED[it.id]) && !it.alias; }), out = [], seen = {};
    for (var i = 0; out.length < n && i < 64 && pool.length; i++) { var h = V.sha(hash + ':clearance:' + i), it = pool[parseInt(h.slice(0, 8), 16) % pool.length]; if (!seen[it.id]) { seen[it.id] = 1; out.push(it); } } return out; }
  function clearance(w) { var el = document.getElementById('shopClearance'), U = window.V2UI, V = window.V2Rules, G = window.V2Gear, R = window.V2Render; if (!el || el.hidden || !U || !V || !G) return;
    var st = U.S ? U.S() : {}, tip = st.tip || w.tip || 0, d = V.day(tip), b0 = d * V.BLOCKS_PER_DAY, H = st.hashes || {}, hb = null;
    for (var b = b0; b <= tip; b++) if (H[b]) { hb = b; break; }
    if (hb == null) { el.innerHTML = '<div class="cr"><b class="cr-h">🏷️ CLEARANCE RACK</b> <span class="cr-pv">Preview, not active</span><div class="cr-none">Restocks when block ' + b0 + '’s hash is in</div></div>'; return; }
    var L = rackPick(V, G, H[hb], 4), T = ['Common', 'Uncommon', 'Rare', 'Legendary'], left = b0 + V.BLOCKS_PER_DAY - tip;
    el.innerHTML = '<div class="cr"><div class="cr-top"><b class="cr-h">🏷️ CLEARANCE RACK</b> <span class="cr-pv">Preview, not active</span></div>' +
      '<div class="cr-row">' + L.map(function (it) { var src = ''; try { src = R.iconCanvas(it.id).toDataURL(); } catch (e) { } return '<div class="cr-it t' + it.tier + '"><span class="cr-tag">SALE</span>' + (src ? '<img alt="" src="' + src + '">' : '') + '<b>' + esc(it.label) + '</b><small>' + esc(lword(it.slot) + ' · ' + (T[it.tier] || '')) + '</small><button type="button" class="q" disabled>Not for sale yet</button></div>'; }).join('') + '</div>' +
      '<div class="cr-hint small">New rack in ' + left + ' blocks · picked from block ' + hb + '’s hash</div><details class="small muted"><summary>How the rack is picked</summary>Each chain day (144 blocks) the hash of the day’s first block picks 4 pieces from the gear catalog (no signature pieces). Anyone can check it. Buying isn’t wired yet: what each piece costs and the rules are still the owner’s call.</details></div>'; }
  var LW = { Headwear: 'Locks', Grip: 'Leverage', Outfits: 'Layers', Armor: 'Layers', Drip: 'Luster', Guise: 'Looks', Footwear: 'Leathers', Ride: 'Rollers' }; /* rides (Nov 28 2026): feet shows as Ride */
  function lword(sl) { var V = window.V2Rules, l = V && V.slotLabel ? V.slotLabel(sl) : sl; return LW[l] ? LW[l] + ' \u00b7 ' + l : l; }
  function hitAt(c, e) { var r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height; return S.hits.filter(function (q) { return mx >= q.x && mx < q.x + q.w && my >= q.y && my < q.y + q.h; })[0]; }
  function say(g) { } /* Dan keeps his own lines at the wheel; the price-tag sign shows the piece */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dmg(itemId) { var V = window.V2Rules, it = window.V2Dress && V2Dress.item ? V2Dress.item(itemId) : V && (V.GEAR_BY_ID || {})[itemId]; return it ? 1 + 2 * (it.tier || 0) : 0; } /* the tier the rules count now (V2Rules.itemView at the next block): the Gear Audit re-tiered some pieces */
  /* the counter: in place under the shelves (no pop-up). Pick a pet chip -> gear-damage delta vs what it wears in that slot -> Wear / Take off / Roll. */
  /* DRESSING ROOM (owner Oct 22 2026 12:22 AM CT 'I want it to be easy to see and do'; replaces the brown V2Picker pet boxes in the Rare Room only):
   * pick a pet from a portrait strip (search over all your pets), its big preview + six slots (Take off per slot) sit right next to the gear that fits it.
   * Tap a card = try it on the preview (no scroll), big Wear button (or tap the card again), Equip Best + Undo in the same bar. Same free local equip ops. */
  var DR_N = 24;
  /* Dec 4 2026 (tap robot, 100,000 pets: 275 ms per repaint): sorted once per V2Own.stamp (world, its pets, block, wallet, Discard pile, pets
   * changed in place); each caller gets its own copy, re-checked for what can change on a pet object without a new stamp. */
  function drPets(w) { var U = window.V2UI, me = U.ME; if (window.V2Own && V2Own.memo) return V2Own.memo(w, me, 'shop.drPets', function () { return drPets0(w); }).filter(function (p) { return V2Own.isLiving(p, me); }); return drPets0(w); }
  function drPets0(w) { var U = window.V2UI; return U.mine(w).filter(function (p) { return !p.dead && !p.released; }).sort(function (a, b) { return (b.stage || 0) - (a.stage || 0) || (b.tier || 0) - (a.tier || 0) || a.id - b.id; }); }

  /* DOOR PASS (owner Oct 22 2026 12:50 AM CT): a door in the Rare Room wall. Tap it = enter the dressing room (its own view, #dressing-room). Wood + gold like the room;
   * the transom glass follows the time-of-day window (day sky / dusk orange / night stars) and at night warm light leaks under it. Opens on enter, closes on return; still with reduced motion. */
  var DR = { x: 112, y: 60, w: 20, h: 36 }, DOOR_MS = 420;
  function doorOpen(t) { if (reduced()) return 0; var a = S.doorT ? (t - S.doorT) / DOOR_MS : 9, c = S.doorCT ? (t - S.doorCT) / DOOR_MS : 9; if (a < 1) return Math.max(0, a); if (c < 1) return 1 - Math.max(0, c); return 0; }
  function door(x, t) { var a = DR.x, b = DR.y, w = DR.w, h = DR.h, wn = winNow() || 1, o = doorOpen(t), hov = S.doorHov && !reduced() ? 1 : 0;
    px(x, '#000', a - 3, b - 3, w + 6, h + 3); px(x, RR.goldLo, a - 2, b - 2, w + 4, h + 2); px(x, hov ? RR.goldHi : RR.gold, a - 2, b - 2, w + 3, 1); px(x, hov ? RR.goldHi : RR.gold, a - 2, b - 2, 1, h + 2); /* gold frame */
    px(x, '#000', a, b, w, 6); px(x, wn === 1 ? RR.sky : wn === 2 ? '#ff9a52' : '#1b1f4a', a + 1, b + 1, w - 2, 4); if (wn === 2) px(x, '#ffd36a', a + 1, b + 4, w - 2, 1); if (wn === 3) { px(x, '#fff', a + 5, b + 2, 1, 1); px(x, '#fff', a + 13, b + 3, 1, 1); px(x, '#fff1a8', a + 9, b + 2, 1, 1); } px(x, RR.gold, a + 6, b + 1, 1, 4); px(x, RR.gold, a + 13, b + 1, 1, 4); /* transom glass */
    var ly = b + 6, lh = h - 6; px(x, '#140a22', a, ly, w, lh); /* the dark room behind */
    if (o > 0) { px(x, 'rgba(255,211,106,' + (0.25 + o * 0.5) + ')', a + 1, ly + 1, w - 2, lh - 1); x.fillStyle = 'rgba(255,211,106,' + (o * 0.25) + ')'; x.beginPath(); x.moveTo(a, 96); x.lineTo(a + w, 96); x.lineTo(a + w + 10 * o, 112); x.lineTo(a - 10 * o, 112); x.fill(); }
    var lw = Math.max(3, Math.round(w * (1 - o * 0.82))); /* the leaf swings in on its left hinge */
    px(x, '#5a2e12', a, ly, lw, lh); px(x, '#3a1c0a', a + lw - 1, ly, 1, lh); if (lw > 10) { px(x, '#8a5a12', a + 3, ly + 3, lw - 6, 10); px(x, '#8a5a12', a + 3, ly + 16, lw - 6, 12); px(x, '#5a2e12', a + 4, ly + 4, lw - 8, 8); px(x, '#5a2e12', a + 4, ly + 17, lw - 8, 10); }
    if (lw > 12) { px(x, '#000', a + lw - 5, ly + 14, 3, 3); px(x, RR.gold, a + lw - 5, ly + 14, 2, 2); if (!reduced() && Math.floor(t / 900) % 4 === 0) px(x, RR.goldHi, a + lw - 6, ly + 13, 1, 1); } /* gold knob, a glint now and then */
    if (wn === 3 && o === 0) px(x, 'rgba(255,211,106,.55)', a + 1, 95, w - 2, 1); /* night: light under the door */
    if (lw > 12) { x.font = '4px "Press Start 2P", monospace'; var tw = Math.ceil(x.measureText('DRESS').width); px(x, '#000', a + 1, ly + 6, tw + 3, 7); px(x, RR.velvet, a + 2, ly + 7, tw + 1, 5); x.fillStyle = RR.goldHi; x.fillText('DRESS', a + 2, ly + 11); }
    px(x, '#000', a - 3, 95, w + 6, 1); }
  function onDoor(c, e) { var r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height; return mx >= DR.x - 3 && mx <= DR.x + DR.w + 3 && my >= DR.y - 3 && my <= DR.y + DR.h + 1; }
  var VM = { best: { x: 8, y: 102 }, spin: { x: 38, y: 102 } };
  function savedN() { try { var V = window.V2Rules, U = window.V2UI, M = window.V2Mock; if (!V || !V.spinsLeft || !U || !M || !M.ME) return 0; var tip = (M.state().tip || 0) + 1; if (V.spinsOn && !V.spinsOn(tip)) return 0; return V2Own.spinsLeft(U.world(), M.ME, tip, (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []))) || 0; } catch (e) { return 0; } }
  function onVM(c, e) { var r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height; return [VM.best, VM.spin].filter(function (m) { return mx >= m.x - 2 && mx <= m.x + 23 && my >= m.y - 8 && my <= m.y + 33; })[0] || null; }
  function vmToast(s) { var t = document.getElementById('toasts'); if (!t) return; var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = s; t.appendChild(d); setTimeout(function () { d.remove(); }, 5000); }
  function vmTap(m) { var U = window.V2UI, V = window.V2Rules, w = U && U.world && U.world(); if (!w) return;
    if (m === VM.best) { var Q = window.V2LairQoL; if (S.mpId == null) return vmToast('Hatch a pet first: the Best-o-Matic dresses the pet in the mirror.'); S.pet = S.mpId; if (Q && Q.equipBest) { Q.equipBest(); counter(); } return; }
    var n = savedN(); if (!n) return vmToast('No free spins yet. Lucky drops (growing a stage, some meals), Fire Sales and raids fill the Spin-o-Matic.');
    if (V.spinTargetOn && V.spinTargetOn(((U.S() || {}).tip || 0) + 1)) { pkOpen('ut'); if (S.mpId != null) { PK.ids = new Set([S.mpId]); pkDraw(); } return; }
    var b = document.querySelector('#whSaved button'); if (b) b.click(); }
  function onMirror(c, e) { var r = c.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height; return mx >= 140 && mx <= 180 && my >= 56 && my <= 118; } /* rare-room-simple: the mirror (and its TAP TO DRESS UP plate) opens the dressing room too */
  function drMode() { return location.hash === '#dressing-room'; }
  function enterDress(pid, gid) { var U = window.V2UI, w = U && U.world(); if (pid != null && pid !== '') { S.pet = +pid; try { localStorage.setItem(DPKEY, String(S.pet)); } catch (e) { } } if (gid && w && w.items[gid]) S.sel = w.items[gid]; S.pushed = 1;
    if (reduced() || !S.c || S.off) { location.hash = 'dressing-room'; return; } S.doorT = performance.now(); S.doorCT = 0; if (!S.raf) draw(S.doorT); setTimeout(function () { location.hash = 'dressing-room'; }, DOOR_MS); }
  function leaveDress() { if (S.pushed && history.length > 1) { S.pushed = 0; history.back(); } else location.hash = 'rare-room'; }
  function applyMode() { var on = drMode(), inv = document.getElementById('invPanel'); if (!inv) return; var was = inv.classList.contains('dr-mode'); inv.classList.toggle('dr-mode', on); S.enterAnim = on && !was && !reduced();
    if (!on && was) { S.doorT = 0; S.doorCT = reduced() ? 0 : performance.now(); if (S.c) requestAnimationFrame(function () { fitDraw(S.c); }); } }
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () { var inv = document.getElementById('invPanel'); if (!inv) return; var was = inv.classList.contains('dr-mode'); applyMode(); if (was !== drMode()) { counter(); var a = document.getElementById(drMode() ? 'dressing-room' : 'rare-room'); if (a) a.scrollIntoView({ block: 'start' }); } });
  /* WHEEL RANDOM (rule gated by V2Rules.ACTIVATE_WHEEL_RANDOM_BLOCK, design/wheel-random.md): from the gate, tap the wheel = one 'pet:spin' burn (345); the piece goes to a random pet of yours. */
  /* similar-bugs-fix: the spin cost shown is the engine's current one (V2Rules.COSTS.roll = base after halvings / Fire Sale), never a hardcoded base */
  function spinCost() { var C = window.V2Rules && V2Rules.COSTS; return Number(C ? C.roll : 345).toLocaleString('en-US', { maximumFractionDigits: 8 }); }
  function wheelOnNow() { var V = window.V2Rules, U = window.V2UI; return !!(V && V.wheelOn && U && V.wheelOn(((U.S() || {}).tip || 0) + 1)); }
  function spinFx() { spinNow(3200); S.lt = performance.now(); S.line++; S.say = null; if (S.c && !S.raf) draw(performance.now()); }
  /* SAVED SPINS (saved-spins branch): counter on the wheel + 'Use N' (one 1-sat pet:usespin burn, up to 10 spins; only the Bitcoin fee). Tap Use -> the
   * game's confirm -> the player's wallet signs. ?preview=spins shows a fake count (nothing can be sent from a preview without spins).
   * use-all-spins (owner Oct 27 2026 'use all spins 1 tx'): from ACTIVATE_USE_ALL_SPINS_BLOCK, 2+ spins -> '🎁 Use all N spins · 1 burn · only the Bitcoin fee'
   * (one 1-sat pet:usespin:all burn spends every saved spin, no cap); Use 10 / Use 1 stay. Before the gate: the Use 10 / Use 1 buttons as before. */
  /* PICKED-PET SPINS UI (gear-target-fix-1102 [pt2652u], PREVIEW). Before V2Rules.ACTIVATE_SPIN_TARGET_BLOCK: a plain warning next to the saved-spin
   * buttons (every saved spin goes to a random living pet, never-fed and discarded pets included). From the gate: one '🎯 Pick pets for your spins'
   * button opens this picker; the burns are pet:ut:N:AA:RUNS (V.spinTargetPlans). A wallet with a re-wear grant (V.rewearGrant) also gets
   * '♻️ Re-wear N pieces', same picker, burns pet:rw:AA:RUNS (V.rewearPlans). Nothing is sent from here: the game's confirm -> the wallet signs. */
  var PK = { mode: null, ids: null, q: '', page: 120, n: 'all' };
  function pkPets() { var V = window.V2Rules, U = window.V2UI, w = U.world(), tip = (w.tip || 0) + 1; return V.spinList(w, window.V2Mock.ME, w.tip, tip).filter(function (p) { return !p.dead && !p.released; }); }
  function pkFed(L) { var me = window.V2Mock.ME, dz = { set: V2Own.pileIds(me), pend: null }; return L.filter(function (p) { return p.lastFed != null && !V2Own.discarded(p, me, dz); }).map(function (p) { return p.id; }); }
  function pkPlans() { var V = window.V2Rules, U = window.V2UI, w = U.world(), tip = (w.tip || 0) + 1, ids = Array.from(PK.ids);
    if (!ids.length) return null; return PK.mode === 'rw' ? V.rewearPlans(w, window.V2Mock.ME, ids, tip) : V.spinTargetPlans(w, window.V2Mock.ME, ids, PK.n === 'all' ? 'all' : +PK.n, tip); }
  function pkOpen(mode) { var L = pkPets(); PK.mode = mode; PK.q = ''; PK.page = 120; PK.n = 'all'; PK.ids = new Set(pkFed(L)); pkDraw(); }
  function pkClose() { var m = document.getElementById('pkModal'); if (m) m.remove(); PK.mode = null; }
  function pkDraw() { var V = window.V2Rules, U = window.V2UI, w = U.world(), tip = (w.tip || 0) + 1, L = pkPets(), dz = { set: V2Own.pileIds(window.V2Mock.ME), pend: null }, TN = ['Common', 'Uncommon', 'Rare', 'Legendary'];
    var have = V2Own.spinsLeft(w, window.V2Mock.ME, tip, (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []))), G = V.rewearGrant ? V.rewearGrant(w, window.V2Mock.ME) : null, rw = PK.mode === 'rw';
    var q = PK.q.toLowerCase().replace(/^#/, ''), M = L.filter(function (p) { return !q || String(p.id).indexOf(q) === 0 || String(p.name || '').toLowerCase().indexOf(q) >= 0; }), sh = M.slice(0, PK.page);
    var plans = pkPlans(), k = PK.ids.size, nb = plans ? plans.length : 0, fed = pkFed(L).length;
    var head = rw ? '<h3>♻️ Re-wear ' + Number(G ? G.n : 0).toLocaleString('en-US') + ' pieces (one time)</h3><p class="small">' + (G && G.used ? 'You already started your re-wear. These are the pieces still in your stash: pick more pets to put them on.' : 'Your Use all burn of block ' + Number(G ? G.block : 0).toLocaleString('en-US') + ' put ' + Number(G ? G.total : 0).toLocaleString('en-US') + ' pieces on pets you had never fed. This takes them all off and puts them back on the pets you pick here, best pieces first (Legendary, then Rare, Uncommon, Common), one piece per slot, never over a better piece.') + ' A piece no picked pet can wear stays in your stash, still yours, free to wear in the Dressing room. 1 sat per burn, only the Bitcoin fee.</p>'
      : '<h3>🎯 Pick pets for your ' + Number(have).toLocaleString('en-US') + ' saved spins</h3><p class="small">Every spin lands on <b>one of the pets you tick</b>, never on any other pet. Rarer pets are likelier (Common 1 · Uncommon 2 · Rare 4 · Legendary 8). Tick the pets that should get them. 1 sat per burn, only the Bitcoin fee.</p>' +
        '<p class="small pk-n">Spins to use: <label><input type="radio" name="pkN" value="all"' + (PK.n === 'all' ? ' checked' : '') + '> all ' + Number(have).toLocaleString('en-US') + '</label> <label><input type="radio" name="pkN" value="k"' + (PK.n !== 'all' ? ' checked' : '') + '> <input type="number" class="pk-k" min="1" max="' + have + '" value="' + (PK.n !== 'all' ? PK.n : Math.min(10, have)) + '" aria-label="How many spins"></label></p>';
    var rows = sh.map(function (p) { var on = PK.ids.has(p.id); return '<label class="pk-row' + (on ? ' on' : '') + '"><input type="checkbox" data-pk="' + p.id + '"' + (on ? ' checked' : '') + '> <b>#' + p.id + '</b> ' + esc(String(p.name || '')).slice(0, 18) + ' <span class="muted">' + (TN[p.tier || 0] || '') + (p.lastFed == null ? ' · never fed' : '') + (V2Own.discarded(p, window.V2Mock.ME, dz) ? ' · discarded' : '') + '</span></label>'; }).join('');
    var foot = '<p class="small pk-sum"><b>' + k.toLocaleString('en-US') + ' pet' + (k === 1 ? '' : 's') + ' picked</b> · ' + (plans ? nb + ' burn' + (nb === 1 ? '' : 's') : k ? 'cannot pack these picks, pick fewer or nearer pets' : 'tick at least one pet') + '</p>' +
      '<div class="pk-act"><button type="button" class="btn' + (rw ? '' : ' ico-flame') + '" id="pkGo"' + (plans ? '' : ' disabled') + '>' + (rw ? '♻️ Re-wear on ' + k.toLocaleString('en-US') + ' pets' : '🎁 Use ' + (PK.n === 'all' ? 'all ' + Number(have).toLocaleString('en-US') : PK.n) + ' spins on ' + k.toLocaleString('en-US') + ' pets') + '</button><button type="button" class="btn ghost" id="pkX">Cancel</button></div>';
    var html = '<div class="pk-box" role="dialog" aria-modal="true" aria-label="' + (rw ? 'Re-wear pieces' : 'Pick pets for your spins') + '">' + head +
      '<div class="pk-tools"><button type="button" class="btn ghost" data-pks="fed">Fed pets (' + fed.toLocaleString('en-US') + ')</button><button type="button" class="btn ghost" data-pks="none">None</button><input type="search" class="pk-q" placeholder="Name or #id" value="' + esc(PK.q) + '" aria-label="Search your pets"></div>' +
      '<div class="pk-list">' + rows + (M.length > sh.length ? '<button type="button" class="btn ghost pk-more">Show more (' + (M.length - sh.length).toLocaleString('en-US') + ')</button>' : '') + (!M.length ? '<p class="small">No pet matches.</p>' : '') + '</div>' + foot + '</div>';
    var m = document.getElementById('pkModal'); if (!m) { m = document.createElement('div'); m.id = 'pkModal'; m.className = 'pk-modal'; document.body.appendChild(m); m.addEventListener('click', function (e) { if (e.target === m) pkClose(); }); }
    var sc = m.querySelector('.pk-list'), st = sc ? sc.scrollTop : 0; m.innerHTML = html; if (st) m.querySelector('.pk-list').scrollTop = st;
    m.querySelectorAll('[data-pk]').forEach(function (c) { c.onchange = function () { var id = +c.dataset.pk; if (c.checked) PK.ids.add(id); else PK.ids.delete(id); pkDraw(); }; });
    m.querySelectorAll('[data-pks]').forEach(function (b) { b.onclick = function () { PK.ids = new Set(b.dataset.pks === 'fed' ? pkFed(L) : []); pkDraw(); }; });
    var qi = m.querySelector('.pk-q'); qi.oninput = function () { PK.q = qi.value; PK.page = 120; pkDraw(); var f = document.querySelector('#pkModal .pk-q'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } };
    var mo = m.querySelector('.pk-more'); if (mo) mo.onclick = function () { PK.page += 240; pkDraw(); };
    m.querySelectorAll('[name="pkN"]').forEach(function (r) { r.onchange = function () { PK.n = r.value === 'all' ? 'all' : Math.max(1, Math.min(have, +m.querySelector('.pk-k').value || 1)); pkDraw(); }; });
    var kk = m.querySelector('.pk-k'); if (kk) kk.onchange = function () { PK.n = Math.max(1, Math.min(have, +kk.value || 1)); pkDraw(); };
    m.querySelector('#pkX').onclick = pkClose;
    m.querySelector('#pkGo').onclick = function () { var P = pkPlans(); if (!P) return; if (PK.mode !== 'rw' && holdDup(P)) return; var t = rw ? 'Re-wear ' + Number(G ? G.n : 0).toLocaleString('en-US') + ' pieces on ' + PK.ids.size + ' picked pets' : 'Use ' + (PK.n === 'all' ? 'all ' + Number(have).toLocaleString('en-US') : PK.n) + ' saved spins on ' + PK.ids.size + ' picked pets'; pkClose(); spinNow(700); U.confirmPlans(t, P, spinFx); }; }
  function warnHtml() { return '<p class="small wh-warn" role="note">⚠️ <b>Saved spins land on a random living pet of yours</b>, pets you never fed and pets you discarded included (Discard only hides a pet in this browser; the chain still counts it). <b>Use all</b> does this for every spin in 1 burn, so hundreds of pieces can end up on pets you don\'t play with.</p>'; }
  function savedHtml() { var V = window.V2Rules, U = window.V2UI, M = window.V2Mock, tip = (M.state().tip || 0) + 1, pv = /[?&]preview=spins\b/.test(location.search);
    if (!V.spinsLeft || (!pv && (!V.spinsOn(tip) || !M.ME))) return ''; var n = pv ? 7 : V2Own.spinsLeft(U.world(), M.ME, tip, (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : (window.V2Mock && V2Mock.myPendingTags ? V2Mock.myPendingTags() : window.V2UI && V2UI.myPendingTags ? V2UI.myPendingTags() : []))), k = Math.min(V.SPINS_MAX_PER_BURN, n);
    var all = n > 1 && V.useAllOn && V.useAllOn(tip), nf = Number(n).toLocaleString('en-US'), tg = V.spinTargetOn && V.spinTargetOn(tip), rg = tg && V.rewearGrant && M.ME ? V.rewearGrant(U.world(), M.ME) : null;
    if (tg) return '<div class="wh-saved" id="whSaved"><span class="wh-count" aria-label="' + n + ' saved spins">🎡 ' + nf + '</span><small>saved spin' + (n === 1 ? '' : 's') + ' · never expire · free, only the Bitcoin fee · <b>land only on pets you pick</b></small>' +
      (n ? '<span class="wh-use wh-all"><button type="button" class="btn ico-flame" data-pickspins="' + n + '">🎯 Pick pets for your ' + nf + ' spin' + (n === 1 ? '' : 's') + '</button></span>' : '') +
      (rg && rg.n ? '<span class="wh-use wh-all wh-rw"><button type="button" class="btn" data-rewear="' + rg.n + '">♻️ Re-wear ' + Number(rg.n).toLocaleString('en-US') + ' pieces from your Use all burn (one time)</button></span>' : '') + '</div>';
    return '<div class="wh-saved" id="whSaved"><span class="wh-count" aria-label="' + n + ' saved spins">🎡 ' + nf + '</span><small>saved spin' + (n === 1 ? '' : 's') + ' · never expire · free, only the Bitcoin fee</small>' +
      (!n ? '' : all ? '<span class="wh-use wh-all"><button type="button" class="btn ico-flame" data-useall="' + n + '">🎁 Use all ' + nf + ' spins · 1 burn · only the Bitcoin fee</button>' + (k < n && k > 1 ? '<button type="button" class="btn ghost" data-usespin="' + k + '">Use ' + k + '</button>' : '') + '<button type="button" class="btn ghost" data-usespin="1">Use 1</button></span>' :
        '<span class="wh-use"><button type="button" class="btn ico-flame" data-usespin="' + k + '">🎁 Use ' + k + ' spin' + (k === 1 ? '' : 's') + '</button>' + (k > 1 ? '<button type="button" class="btn ghost" data-usespin="1">Use 1</button>' : '') + '</span>') + (n ? warnHtml() : '') + '</div>'; }
  /* GEAR DROPS (rules: V2Rules.dropsOn / spinTag / luckInfo, from ACTIVATE_GEAR_DROPS_BLOCK): pick the slot a paid spin rolls in (pet:spin:RIDE ...)
   * and see the lucky meters. The picked slot is kept on this device (xcpets-roll-slot) and shared with the Gear Forge dust roll. */
  var SLOT_PICK = [['', 'Any'], ['head', 'Headwear'], ['hand', 'Grip'], ['body', 'Armor'], ['back', 'Drip'], ['face', 'Guise'], ['feet', 'Ride']];
  function rollSlot() { try { var v = localStorage.getItem('xcpets-roll-slot') || ''; return SLOT_PICK.some(function (x) { return x[0] === v; }) ? v : ''; } catch (e) { return ''; } }
  function dropsNow() { var V = window.V2Rules, U = window.V2UI; return !!(V && V.dropsOn && U && V.dropsOn(((U.S() || {}).tip || 0) + 1)); }
  function luckLine(w) { var V = window.V2Rules, U = window.V2UI; if (!dropsNow() || !V.luckInfo || !U.ME) return ''; var L = V.luckInfo(w, U.ME);
    return '<p class="small wh-luck">🍀 Lucky meter: ' + (L.nextLeg ? '<b>next roll is Legendary!</b>' : L.nextRare ? '<b>next roll is Rare or better!</b>' : 'Rare+ in ' + (L.rareAt - L.r) + ' roll' + (L.rareAt - L.r === 1 ? '' : 's') + ' · Legendary in ' + (L.legAt - L.l)) + '</p>'; }
  function slotChips() { if (!dropsNow()) return ''; var cur = rollSlot();
    return '<div class="wh-slots" role="group" aria-label="Roll in which slot">' + SLOT_PICK.map(function (x) { return '<button type="button" class="q wh-slot' + (x[0] === cur ? ' on' : '') + '" data-rslot="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function spinBurn() { var U = window.V2UI, V = window.V2Rules, b = ((U.S() || {}).tip || 0) + 1, sl = dropsNow() ? rollSlot() : '', tag = V.spinTag ? V.spinTag(sl, b) : V.buildTag('spin'); spinNow(700); U.confirmPlans('Spin the Pepe Wheel' + (tag !== 'pet:spin' ? ' (' + SLOT_PICK.filter(function (x) { return x[0] === sl; })[0][1] + ')' : ''), [{ tag: tag, amount: V.COSTS.roll }], spinFx); }
  /* wheel-click-spin (owner Oct 24 2026): the drawn wheel is a real control. A tap/click/Enter does exactly what the 'Spin the wheel' button does (spinBurn ->
   * the same wallet confirm; view-only / no wallet get confirmPlans' own message). No eligible pet: the same note the panel shows instead of the button. */
  function wheelClick() { var U = window.V2UI, V = window.V2Rules; if (wheelWaiting()) { openWheel(true); waitToast('Your roll is already waiting for the next block. Nothing else was sent.'); return; } if (!wheelOnNow()) { openWheel(); return; }
    var w = U && U.world && U.world(), n = w && U.ME && V.wheelPool ? V.wheelPool(w, U.ME).length : 1;
    if (U.ME && !n && !(U.viewOnly && U.viewOnly())) { spinNow(700); openWheel(); var t = document.getElementById('toasts'); if (t) { var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = V.allSlotsNow && V.allSlotsNow(w) ? 'You have no living pet for the wheel to pick yet.' : 'None of your living pets has an open gear slot yet. Slots open as pets grow (age and days fed).'; t.appendChild(d); setTimeout(function () { d.remove(); }, 5000); } return; }
    spinBurn(); }
  function placeTap(c) { var b = c && c.parentNode && c.parentNode.querySelector('.wh-tap'); if (!b) return; var L = (WH.x - WH.r - 6) / W, T = (WH.y - WH.r - 8) / H;
    b.style.left = (c.offsetLeft + L * c.offsetWidth) + 'px'; b.style.top = (c.offsetTop + T * c.offsetHeight) + 'px'; b.style.width = ((2 * WH.r + 12) / W * c.offsetWidth) + 'px'; b.style.height = ((2 * WH.r + 16) / H * c.offsetHeight) + 'px';
    tapState(b); }
  /* shop-spin-overlap: the 'Tap to spin' pill is gone (it sat on Captain Dan's bubble); the wheel itself glows while it can be spun.
   * wheel-wait: "busy" is only the short spin. A mempool wait is a waiting label, not a lock on the rest of the shop. */
  function wheelBusy() { return wheelPhaseAt(performance.now(), S.spinUntil || 0, 0, reduced()) === 'spin'; }
  function wheelWaiting() { return wheelPhaseAt(performance.now(), S.spinUntil || 0, flightCount(), reduced()) === 'wait'; }
  function wheelLive() { return wheelOnNow() && wheelPhaseAt(performance.now(), S.spinUntil || 0, flightCount(), reduced()) === 'idle'; }
  function tapState(b, phase) { if (!b) return; if (phase !== 'spin' && phase !== 'wait' && phase !== 'idle') phase = wheelPhaseAt(performance.now(), S.spinUntil || 0, flightCount(), reduced());
    var on = wheelOnNow(), live = on && phase === 'idle', k = live ? 'L' : phase === 'wait' ? 'W' : on ? 'B' : 'O'; if (b._k === k) return; b._k = k; b.classList.toggle('wh-live', !!live);
    b.setAttribute('aria-label', live ? 'Tap to spin' : phase === 'wait' ? 'Waiting for the next block' : on ? 'Pepe Wheel spinning' : 'Open the Pepe Wheel');
    b.title = live ? 'Spin the Pepe Wheel (' + spinCost() + ' XCPETS, same as the Spin the wheel button)' : phase === 'wait' ? 'Your roll is in flight. It lands when the burn confirms. The shop stays open.' : ''; }
  function wheelGlow(x, cx, cy, R, t) { /* pixel ring just outside the gold rim: 1px black + 1px rare-blue, outer pixels pulse in 2 steps (static with reduced motion) */
    var ph = reduced() ? 0 : Math.floor(t / 600) % 2, ring = function (r, col) { var seen = {}, a, px, py; x.fillStyle = col; for (a = 0; a < 360; a += 2) { px = Math.round(cx + r * Math.cos(a * Math.PI / 180)); py = Math.round(cy + r * Math.sin(a * Math.PI / 180)); if (seen[px + ',' + py]) continue; seen[px + ',' + py] = 1; x.fillRect(px, py, 1, 1); } };
    x.save(); ring(R + 2, '#000'); ring(R + 3, '#4f9dff'); x.globalAlpha = ph ? 0.85 : 0.35; ring(R + 4, '#ece6ff'); x.restore(); }
  function lastSpin(w) { var U = window.V2UI, L = w.log || []; for (var i = L.length - 1; i >= 0; i--) { var l = L[i]; if (l.kind === 'roll' && l.wheel && l.gid && w.items[l.gid] && w.items[l.gid].owner === U.ME) return { item: w.items[l.gid], pet: l.petId != null ? w.byId[l.petId] : null, n: l.wheel, block: l.block }; } return null; }
  function wheelPanel2(w) { var V = window.V2Rules, U = window.V2UI, pool = V.wheelPool(w, U.ME), n = pool.length, bp = null, pend = window.UXB && UXB.pendingSpins ? UXB.pendingSpins() : 0, note = waitNote(), flight = S.flight || 0, ls = lastSpin(w), TN = ['Common', 'Uncommon', 'Rare', 'Legendary'];
    /* rare-room-simple (owner Nov 22 2026): two big buttons (Spin / Free spins), the weights tucked in a fold, and a last-spin line that never says
     * "put straight on" next to a Wear button. Same burns: spinBurn (pet:spin) and the pick-pets modal (pet:ut); before the picked-pet gate the old saved-spin row shows. */
    var sv = savedN(), tip = ((U.S() || {}).tip || 0) + 1, tg = V.spinTargetOn && V.spinTargetOn(tip), rg = tg && V.rewearGrant && U.ME ? V.rewearGrant(w, U.ME) : null, mp = S.mpId;
    var spinB = '<button type="button" class="btn rr-best rr-big" id="whSpin"><b class="rr-bt">🎡 Spin · <span data-ck="roll">' + spinCost() + '</span></b><span class="cost">' + (flight ? 'Waiting for the next block' + (pend ? ' · ' + pend + ' paid spin' + (pend === 1 ? '' : 's') + ' in flight' : '') : '1 new piece for one of your pets') + '</span></button>';
    var freeB = tg ? (sv ? '<button type="button" class="btn rr-big rr-free" data-pickspins="' + sv + '"><b class="rr-bt">🎁 Free spins · ' + Number(sv).toLocaleString('en-US') + '</b><span class="cost">' + (mp != null ? 'use them on #' + mp + ' or pick pets' : 'pick the pets they land on') + ' · only the Bitcoin fee</span></button>'
      : '<button type="button" class="btn ghost rr-big rr-free" id="whFree0"><b class="rr-bt">🎁 Free spins · 0</b><span class="cost">' + (dropsNow() ? 'WAGMI, Fire Sales and raids give them' : 'lucky drops, Fire Sales and raids give them') + '</span></button>') : '';
    var head = '<div class="rr-door" id="pepeWheel"><div class="rr-dh">🎡 The Pepe Wheel</div>' + note + (tg ? '' : savedHtml());
    /* empty-why (Dec 6 2026, playthrough audit): the wheel picks one of your living pets (V2Rules.wheelPool); with none it says why and the next step */
    if (!n) { var gone = U.mine ? U.mine(w).length : 0; return head + '<p class="small">' + (gone ? (gone === 1 ? 'Your only pet is gone' : 'All ' + gone.toLocaleString('en-US') + ' of your pets are gone') + ' (dead, released or discarded), and the wheel only rolls for a living pet.' : V.allSlotsNow && V.allSlotsNow(w) ? 'You have no living pet for the wheel to pick yet.' : 'None of your living pets has an open gear slot yet. Slots open as pets grow (age and days fed).') + ' <a href="play.html">🥚 Hatch a pet on Play</a>, then come back to spin.</p>' + (freeB ? '<div class="rr-acts">' + freeB + '</div>' : '') + '</div>'; }
    var res = '';
    if (ls) { var on = ls.item.on != null, lp = ls.pet; res = '<div class="wh-res"><canvas class="wh-pc" width="32" height="32" data-cpid="' + (lp ? lp.id : '') + '"></canvas><div class="wh-rt"><small>Last spin</small><b>' + (lp ? '#' + lp.id + ' ' + esc(String(lp.name || '')).slice(0, 14) : '?') + ' got</b><span><canvas width="16" height="16" data-gic="' + esc(ls.item.item) + '"></canvas> ' + esc(ls.item.label || ls.item.item) + ' · ' + (TN[tierOfG(ls.item)] || '') + '</span><small>' + (on ? '✅ wearing it now' : '📦 in your stash') + '</small></div>' +
      (on ? '' : '<button type="button" class="btn wh-wear" data-wpid="' + (lp ? lp.id : (bp ? bp.id : '')) + '" data-wgid="' + esc(ls.item.gid) + '">👕 Wear it</button>') + '</div>'; }
    return head + slotChips() + '<div class="rr-acts">' + spinB + freeB + '</div>' + luckLine(w) + (rg && rg.n ? '<p class="small"><button type="button" class="q" data-rewear="' + rg.n + '">♻️ Re-wear ' + Number(rg.n).toLocaleString('en-US') + ' pieces from your Use all burn (one time)</button></p>' : '') + res +
      '<details class="small muted rr-why"><summary>Which pet does a spin land on?</summary>A paid spin picks one of your living pets with an open slot. Rarer pets are likelier: Common 1 · Uncommon 2 · Rare 4 · Legendary 8. Free spins land only on the pets you pick.</details></div>'; }
  function bindWheel2(el) { var U = window.V2UI, V = window.V2Rules, w = U.world(), b = el.querySelector('#whSpin'); if (b) b.onclick = spinBurn;
    el.querySelectorAll('[data-rslot]').forEach(function (c) { c.onclick = function () { try { localStorage.setItem('xcpets-roll-slot', c.dataset.rslot); } catch (e) { } el.querySelectorAll('[data-rslot]').forEach(function (d) { var on = d === c; d.classList.toggle('on', on); d.setAttribute('aria-pressed', String(on)); }); }; });
    var us = el.querySelectorAll('[data-usespin]'); [].forEach.call(us, function (q) { q.onclick = function () { var n = +q.dataset.usespin, P = [V.useSpinPlan(n)]; if (holdDup(P)) return; spinNow(700); U.confirmPlans('Use ' + n + ' saved spin' + (n === 1 ? '' : 's'), P, spinFx); }; });
    [].forEach.call(el.querySelectorAll('[data-useall]'), function (q) { q.onclick = function () { var n = +q.dataset.useall, P = [V.useAllSpinsPlan(n)]; if (holdDup(P)) return; spinNow(700); U.confirmPlans('Use all ' + n.toLocaleString('en-US') + ' saved spins', P, spinFx); }; });
    [].forEach.call(el.querySelectorAll('[data-pickspins]'), function (q) { q.onclick = function () { pkOpen('ut'); if (S.mpId != null) { PK.ids = new Set([S.mpId]); pkDraw(); } }; });
    var f0 = el.querySelector('#whFree0'); if (f0) f0.onclick = function () { vmToast('No free spins yet. Lucky drops (growing a stage, some meals), Fire Sales and raids give them.'); };
    [].forEach.call(el.querySelectorAll('[data-rewear]'), function (q) { q.onclick = function () { pkOpen('rw'); }; });
    el.querySelectorAll('[data-wgid]').forEach(function (q) { q.onclick = function () { enterDress(q.dataset.wpid, q.dataset.wgid); }; });
    el.querySelectorAll('.wh-res canvas[data-gic]').forEach(function (c) { try { var ic = window.V2Render.iconCanvas(c.dataset.gic); c.getContext('2d').drawImage(ic, 0, 0, 16, 16); } catch (e) { } }); }
  function drMatch(V, p, q) { if (!q) return true; q = q.toLowerCase().replace(/^#/, ''); return String(p.id) === q || String(p.id).indexOf(q) === 0 || String(p.name || '').toLowerCase().indexOf(q) >= 0 || String((V.petSpeciesLabel ? V.petSpeciesLabel(p) : V.speciesLabel(p.species)) || '').toLowerCase().indexOf(q) >= 0; }
  function drStrip(w, P) { var V = window.V2Rules, L = drPets(w), q = S.dq || '', M = L.filter(function (p) { return drMatch(V, p, q); }), sh = M.slice(0, 40);
    if (P && sh.indexOf(P) < 0 && drMatch(V, P, q)) sh.unshift(P);
    return sh.map(function (p) { var on = P && p.id === P.id, n = V.wornOf(w, p.id).length; return '<button type="button" class="dr-pt' + (on ? ' on' : '') + '" data-dpid="' + p.id + '" aria-pressed="' + !!on + '" title="#' + p.id + ' ' + esc(String(p.name || '')) + '"><canvas width="32" height="32" data-dpc="' + p.id + '"></canvas><b>#' + p.id + '</b><small>' + esc(String(p.name || '')).slice(0, 9) + '</small><i>' + n + '/' + (p.openSlots || []).length + '</i></button>'; }).join('') +
      (M.length > sh.length ? '<span class="dr-left small">+' + fmtN(M.length - sh.length) + ' more · search to find them</span>' : '') + (!M.length ? '<span class="dr-left small">No pet matches “' + esc(q) + '”</span>' : ''); }
  function drPaintStrip(root, w) { var cs = root.querySelectorAll('canvas[data-dpc]'), i = 0; function one() { var c = cs[i++]; if (!c) return; var P = w.byId[c.dataset.dpc]; if (P) { var ids = window.V2Rules.wornOf(w, P.id).map(function (x) { return x.item; }), k = P.id + ':' + ids.join(','); S.pc = S.pc || {}; if (!S.pc[k]) S.pc[k] = framesFor(w, P, ids); put(c, S.pc[k]); } if (i < cs.length) setTimeout(one, 0); } one(); }
  function fitsP(P, g) { var V = window.V2Rules, it = (V.GEAR_BY_ID || {})[g.item], sl = (it && it.slot) || g.slot; return (P.openSlots || []).indexOf(sl) >= 0 || (sl === 'weapon' && V.slotOpen && V.slotOpen(P, 'weapon')); }
  function dress(w, P, g) { var V = window.V2Rules, U = window.V2UI, ME = U.ME; if (!P) return '<div class="dr" id="rrDress"><div class="dr-h"><b>👕 Dressing room</b></div><p class="small">No living pet to dress yet. Hatch one first.</p></div>';
    var worn = V.wornOf(w, P.id), fit = (S.all || []).filter(function (x) { return fitsP(P, x); }), sl = g ? (((V.GEAR_BY_ID || {})[g.item] || {}).slot || g.slot) : null, cur = g ? worn.filter(function (x) { return x.slot === sl; })[0] : null, wearing = g && g.on === P.id;
    var c = g ? V.equipCheck(w, ME, P.id, g.item) : null, tot0 = worn.reduce(function (s, x) { return s + dmg(x.item); }, 0), tot1 = g && !wearing ? tot0 + dmg(g.item) - (cur ? dmg(cur.item) : 0) : tot0, dd = tot1 - tot0;
    var slots = SLOT_ORDER.concat(P.species === 'wizard' ? ['weapon'] : []).map(function (q) { var x = worn.filter(function (y) { return y.slot === q; })[0], open = V.slotOpen ? V.slotOpen(P, q) : (P.openSlots || []).indexOf(q) >= 0, hot = g && q === sl;
      return '<li class="' + (x ? 'on' : open ? 'open' : 'lock') + (hot ? ' hot' : '') + '"><span class="dr-sn">' + esc(lword(q).split(' · ').pop()) + '</span>' + (x ? '<canvas width="16" height="16" data-gic="' + esc(x.item) + '"></canvas><span class="dr-in">' + esc(x.label || x.item) + '</span><button type="button" class="q dr-off" data-droff="' + q + '" data-gid="' + esc(x.gid) + '">Take off</button>' : '<span class="dr-in muted">' + (open ? 'empty' : '🔒 locked') + '</span>') + '</li>'; }).join('');
    var WI = {}; worn.forEach(function (x) { WI[x.item] = 1; });
    var chips = {}; fit.forEach(function (x) { var q = slotOfG(x); chips[q] = (chips[q] || 0) + 1; }); var fs = S.dslot && chips[S.dslot] ? S.dslot : null, G = fit.filter(function (x) { return !fs || slotOfG(x) === fs; }).sort(function (a, b) { return (a.on == null ? 0 : 1) - (b.on == null ? 0 : 1) || (WI[a.item] ? 1 : 0) - (WI[b.item] ? 1 : 0) || tierOfG(b) - tierOfG(a); }), stacks = stackPieces(G), n = S.dn2 || DR_N, shown = stacks.slice(0, n); /* unworn first, then pieces it doesn't already wear a copy of, rarest first; one card per piece */
    var TN = ['Common', 'Uncommon', 'Rare', 'Legendary'];
    var act = g ? '<div class="dr-sel"><canvas width="16" height="16" data-gic="' + esc(g.item) + '"></canvas><div><b>' + esc(g.label || g.item) + '</b><small>' + esc(lword(sl).split(' · ').pop()) + ' · ' + (TN[tierOfG(g)] || '') + (g.on != null ? ' · worn by #' + g.on : ' · unworn') + '</small></div></div>' +
        (wearing ? '<span class="dr-ok">✓ #' + P.id + ' is wearing this</span>' : c && c.worn ? '<span class="dr-ok">✓ #' + P.id + ' already wears a ' + esc(g.label || g.item) + '</span>' : '<button type="button" class="btn dr-wear" id="scWear"' + (c && c.ok ? '' : ' disabled') + '>👕 Wear on #' + P.id + '</button>') + (g.on != null ? '<button type="button" class="q" id="scOff">Take off' + (g.on !== P.id ? ' #' + g.on : '') + '</button>' : '') +
        (!wearing && c && !c.ok && !c.worn ? '<div class="sc-why">✋ ' + esc(c.worn ? 'Already wearing it' : c.why) + '</div>' : '')
      : '<div class="dr-tip">👇 Tap a card to try it on #' + P.id + ', or drag it onto the pet to wear one</div>';
    var dropWhy = S.dropWhy ? '<div class="sc-why dr-dropwhy" role="alert">✋ ' + esc(S.dropWhy) + '</div>' : '';
    return '<div class="dr" id="rrDress">' + (window.V2Pick ? '<div class="dr-h"><b>👕 Dressing room</b></div><div id="drPk"></div>' : '<div class="dr-h"><b>👕 Dressing room</b><input type="search" id="drQ" class="dr-q" placeholder="Find a pet: #ID, name or species" value="' + esc(S.dq || '') + '" aria-label="Find a pet to dress"></div>' +
      '<div class="dr-strip" id="drStrip" role="listbox" aria-label="Pick the pet to dress">' + drStrip(w, P) + '</div>') +
      '<div class="dr-main"><div class="dr-prev' + (S.poofT && performance.now() - S.poofT < 900 ? ' poof' : '') + '">' + dropWhy + '<canvas class="dr-big" width="32" height="32"></canvas><b>#' + P.id + ' ' + esc(String(P.name || '')) + '</b><small>' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(P) : V.speciesLabel(P.species))) + (g && !wearing ? ' · TRY-ON' : '') + '</small><span class="dr-pow ' + (dd > 0 ? 'up' : dd < 0 ? 'dn' : '') + '">⚔ ' + tot0 + (g && !wearing ? ' → ' + tot1 + ' (' + (dd > 0 ? '+' : '') + dd + ')' : '') + '</span></div><ul class="dr-slots">' + slots + '</ul></div>' +
      '<div class="dr-chips" role="toolbar" aria-label="Show gear for a slot"><button type="button" class="q' + (!fs ? ' on' : '') + '" data-dslot="">Fits #' + P.id + ' <b>' + fit.length + '</b></button>' + SLOT_ORDER.concat(['weapon']).filter(function (q) { return chips[q]; }).map(function (q) { return '<button type="button" class="q' + (fs === q ? ' on' : '') + '" data-dslot="' + q + '">' + esc(lword(q).split(' · ').pop()) + ' <b>' + chips[q] + '</b></button>'; }).join('') + '</div>' +
      '<div class="dr-grid">' + (shown.length ? shown.map(function (s) { return stackCard(s, { petId: P.id, showWorn: true }); }).join('') : '<span class="small muted">No gear fits #' + P.id + '’s open slots yet. <a href="#rare-room">Spin the Pepe Wheel ▸</a></span>') + '</div>' +
      (n < stacks.length ? '<button type="button" class="q dr-more" data-drmore2="1">Show more (' + fmtN(stacks.length - n) + ' left)</button>' : '') +
      '<div class="dr-act">' + act + bestBar() + '</div></div>'; } /* phone pass: the action bar sits after the grid and sticks to the bottom of the screen */
  function bindDress(el, w, P, g) { var U = window.V2UI, V = window.V2Rules, ME = U.ME, root = el.querySelector('#rrDress'); if (!root) return; drPaintStrip(root, w);
    if (P) put(root.querySelector('.dr-big'), framesFor(w, P, g && g.on !== P.id ? V.wornOf(w, P.id).filter(function (x) { return x.slot !== (((V.GEAR_BY_ID || {})[g.item] || {}).slot || g.slot); }).map(function (x) { return x.item; }).concat([g.item]) : V.wornOf(w, P.id).map(function (x) { return x.item; })));
    var q = root.querySelector('#drQ'); if (q) q.oninput = function () { S.dq = q.value; var st = root.querySelector('#drStrip'); st.innerHTML = drStrip(U.world(), P); drPaintStrip(st, U.world()); bindStrip(st); };
    function bindStrip(r) { r.querySelectorAll('[data-dpid]').forEach(function (b) { b.onclick = function () { S.pet = +b.dataset.dpid; S.rollPet = S.pet; try { localStorage.setItem(DPKEY, String(S.pet)); } catch (e) { } var NP = U.world().byId[S.pet]; if (NP) S.rollSp = NP.species; if (S.sel && NP && !fitsP(NP, S.sel)) S.sel = null; S.dn2 = DR_N; var sx = root.querySelector('#drStrip').scrollLeft; counter(); var ns = document.getElementById('drStrip'); if (ns) ns.scrollLeft = sx; draw(performance.now()); }; }); }
    bindStrip(root); drPick(root, w, P);
    root.querySelectorAll('[data-dgid]').forEach(function (b) { b.onclick = function () { if (DG.ate) return; var x = U.world().items[b.dataset.dgid]; if (!x) return; if (S.sel && S.sel.item === x.item) { var wb = document.getElementById('scWear'); if (wb && !wb.disabled) wb.click(); return; } S.dropWhy = ''; S.sel = x; say(x); if (window.V2LairQoL) V2LairQoL.viewed(x); counter(); draw(performance.now()); }; });
    root.querySelectorAll('[data-dslot]').forEach(function (b) { b.onclick = function () { S.dslot = b.dataset.dslot || null; S.dn2 = DR_N; counter(); }; });
    root.querySelectorAll('[data-drmore2]').forEach(function (b) { b.onclick = function () { S.dn2 = (S.dn2 || DR_N) + 48; counter(); }; });
    root.querySelectorAll('[data-droff]').forEach(function (b) { b.onclick = function () { if (U.viewOnly && U.viewOnly()) return U.confirmPlans('Equip', [{}]); var x = U.world().items[b.dataset.gid]; if (!x || !P) return; if (window.V2LairQoL && V2LairQoL.remember) V2LairQoL.remember(P.id, [{ sl: b.dataset.droff, gid: null, prev: x.gid }]); op(P.id, b.dataset.droff, null, 'Took ' + (x.label || '') + ' off #' + P.id); }; });
    var wb = document.getElementById('scWear'); if (wb && g && P) wb.onclick = function () { wearOne(g, P); };
    var ob = document.getElementById('scOff'); if (ob && g && g.on != null) ob.onclick = function () { if (U.viewOnly && U.viewOnly()) return U.confirmPlans('Equip', [{}]); var sl = ((V.GEAR_BY_ID || {})[g.item] || {}).slot || g.slot; if (window.V2LairQoL && V2LairQoL.remember) V2LairQoL.remember(g.on, [{ sl: sl, gid: null, prev: g.gid }]); op(g.on, sl, null, 'Took ' + (g.label || '') + ' off #' + g.on); }; bindDrag(root); }
  /* pet-picker (owner Jake Nov 22 2026, 'easy to see or pick which pet you are ... putting gear on'): the pet strip is the shared picker (js/v2-pick.js),
   * folded under one big 'Change pet' bar so the try-on preview stays on screen. Shelves: Can wear more (an empty slot your spare gear fits), Favorites,
   * Recent, Strongest gear, All. Picking does exactly what the old strip did (S.pet, saved pet, roll species); the buddy follows you to other places. */
  var DRP = { open: false, shelf: '', st: {} }, DRM = { w: null, n: -1, rows: null };
  function drRows(w) { var V = window.V2Rules; if (DRM.w === w && DRM.n === (S.all || []).length) return DRM.rows;
    var spare = {}; (S.all || []).forEach(function (g) { if (g.on == null) spare[slotOfG(g)] = (spare[slotOfG(g)] || 0) + 1; });
    var rows = drPets(w).map(function (p) { var worn = V.wornOf(w, p.id), has = {}, gp = 0; worn.forEach(function (x) { has[x.slot] = 1; gp += dmg(x.item); });
      var open = (p.openSlots || []).slice(); if (open.indexOf('weapon') < 0 && V.slotOpen && V.slotOpen(p, 'weapon')) open.push('weapon');
      var can = open.filter(function (q) { return !has[q] && spare[q]; }).length; return { p: p, worn: worn.length, open: open.length, can: can, gp: gp }; });
    DRM = { w: w, n: (S.all || []).length, rows: rows }; return rows; }
  function drPick(root, w, P) { var PK = window.V2Pick, box = root.querySelector('#drPk'); if (!box || !PK) return; var rows = drRows(w);
    if (!DRP.open) { box.innerHTML = '<button type="button" class="dr-chg" id="drChg" aria-expanded="false"><span>Dressing <b>#' + (P ? P.id + ' ' + esc(String(P.name || '')) : '?') + '</b></span><span class="dr-chg-go">🔄 Change pet · ' + fmtN(rows.length) + '</span></button>';
      box.querySelector('#drChg').onclick = function () { DRP.open = true; drPick(root, U2().world(), P); }; return; }
    var card = function (r) { return { p: r.p, why: null, stat: '👕 ' + r.worn + '/' + r.open + (r.gp ? ' · ⚔ ' + r.gp : ''), line: r.can ? '+' + r.can + ' slot' + (r.can === 1 ? '' : 's') + ' to fill' : '' }; };
    var more = rows.filter(function (r) { return r.can; }).sort(function (a, b) { return b.can - a.can || a.p.id - b.p.id; }), strong = rows.slice().sort(function (a, b) { return b.gp - a.gp || a.p.id - b.p.id; });
    var shelves = [{ id: 'more', label: '👕 Can wear more', list: more.map(card), why: 'Pets with an empty slot that your spare gear fits. Most to fill first.', empty: 'Every pet already wears what fits. Spin the wheel for more gear!' }]
      .concat(PK.canFav() ? [{ id: 'fav', label: '★ Favorites', list: PK.favOf(rows).map(card), why: 'Your ★ pets.', empty: 'No favorites yet. Star a pet in My Pets.' }] : [])
      .concat([{ id: 'recent', label: '🕘 Recent', list: PK.recentOf(rows).map(card), why: 'Pets you picked lately, here and in other places.', empty: 'Nothing picked yet.' },
        { id: 'strong', label: '⚔ Most gear', list: strong.map(card), why: 'Pets with the strongest gear on.', empty: 'No pets yet.' },
        { id: 'all', label: '📋 All', list: rows.map(card), why: 'Every living pet, oldest stage first.', empty: 'No pets yet.' }]);
    if (!DRP.shelf) DRP.shelf = more.length ? 'more' : 'all';
    PK.render(box, { id: 'dress', w: w, slots: [], prompt: 'Pick the pet to dress', shelf: DRP.shelf, shelves: shelves, selected: P ? P.id : '', searchList: rows.map(card),
      searchPh: 'Search ' + fmtN(rows.length) + ' pets: name, #number or species', extra: '<button type="button" class="q dr-done" id="drDone">✓ Done</button>',
      onRedraw: function () { drPick(root, U2().world(), P); }, onShelf: function (id) { DRP.shelf = id; drPick(root, U2().world(), P); },
      onPick: function (c) { var U = U2(), NP = U.world().byId[c.p.id]; if (!NP) return; S.pet = NP.id; S.rollPet = S.pet; try { localStorage.setItem(DPKEY, String(S.pet)); } catch (e) { } S.rollSp = NP.species; if (S.sel && !fitsP(NP, S.sel)) S.sel = null; S.dn2 = DR_N;
        PK.used(NP.id, true); DRP.open = false; DRP.st.q = ''; counter(); var d = document.getElementById('rrDress'); if (d && d.scrollIntoView) d.scrollIntoView({ block: 'start', behavior: 'smooth' }); draw(performance.now()); } }, DRP.st);
    var dn = box.querySelector('#drDone'); if (dn) dn.onclick = function () { DRP.open = false; drPick(root, U2().world(), P); }; }
  function U2() { return window.V2UI; }
  function secondary() { return '<details class="rr-browse"' + (S.brOpen ? ' open' : '') + '><summary>🖼️ More ways to browse all your gear: Binder · Rack · Drawers</summary>' + viewBar() + gallery(window.V2UI.world()) + '</details>'; }
  function counter() { var U = window.V2UI, V = window.V2Rules, el = document.getElementById('shopCounter'); if (!el || !U) return; var w = U.world(); mirrorPet(w);
    var pets = U.mine(w).filter(function (p) { return !p.dead; }), live = drPets(w), P = w.byId[S.pet != null ? S.pet : S.rollPet];
    var own = (w.itemList || []).filter(function (x) { return x.owner === U.ME; }).sort(function (a, b) { return (b.tier || 0) - (a.tier || 0) || (String(a.gid) < String(b.gid) ? -1 : 1); }); S.all = window.V2LairQoL ? V2LairQoL.apply(own) : own; /* same list as render(); counter can run before the scene paints */
    var hold = rrTake(w, U);
    if (hold === 'wait') { applyMode(); el.innerHTML = '<p class="small" id="rrHold">Opening #' + rrPendId() + ' in the Rare Room…</p>'; return; }
    var opened = false;
    if (hold && hold !== 'later') { P = hold; opened = true; }
    else if (hold !== 'later' && !P && !S.dpInit) { S.dpInit = 1; var lp = +(lsGet(DPKEY) || 0); if (lp && w.byId[lp] && V2Own.isLiving(w.byId[lp], U.ME)) P = w.byId[lp]; } /* saved key only when no URL pet is still pending */
    if (hold !== 'later') { if (!P || P.dead || P.released || P.owner !== U.ME) P = live[0]; if (P) S.pet = P.id; if (opened && P) { S.dpInit = 1; try { localStorage.setItem(DPKEY, String(P.id)); } catch (e) { } } }
    var g = S.sel ? (w.items[S.sel.gid] || S.sel) : null; if (g && P && !fitsP(P, g)) g = null; S.sel = g;
    var oS = document.querySelector('#shopScene .sc-sign'); if (oS) oS.remove();
    applyMode(); var DM = drMode(), WO = wheelOnNow();
    if (DM) el.innerHTML = '<div class="dr-top"><button type="button" class="btn dr-back" id="drBack">← Back to the Rare Room</button><span class="small dr-where">🚪 You are in the dressing room · wearing gear is free</span></div>' + dress(w, P, g) + secondary();
    else el.innerHTML = (WO ? wheelPanel2(w) : rollRow(w, pets)) + fitsHtml(w) + '<button type="button" class="btn dr-enter" id="drEnter">👕 Dress up' + (S.mpId != null ? ' #' + S.mpId : '') + ' <span class="cost">every slot, take off, all your gear · free, no burn</span></button>'; /* rare-room-simple: the two wheel buttons, gear that fits the mirror pet, then Dress up */
    if (DM) { bindDress(el, w, P, g); var bb = el.querySelector('#drBack'); if (bb) bb.onclick = leaveDress; if (S.enterAnim) { var rd = el.querySelector('#rrDress'); if (rd) rd.classList.add('dr-in'); S.enterAnim = false; } }
    else { var eb = el.querySelector('#drEnter'); if (eb) eb.onclick = function () { enterDress(); }; if (WO) bindWheel2(el); else bindRoll(el); bindFits(el, w); }
    rrBind(el); if (DM) bindDress(el, w, P, g);
    var d = el.querySelector('.rr-browse'); if (d) d.ontoggle = function () { S.brOpen = d.open; };
    el.querySelectorAll('[data-rrv]').forEach(function (b) { b.onclick = function () { S.brOpen = true; setView(b.dataset.rrv); }; }); }
  /* GEAR THAT FITS (rare-room-simple, owner Nov 22 2026 mockup): right under the wheel buttons, the best spare pieces the mirror pet can wear.
   * Tap a card = try it on in the mirror (S.sel, same as tapping a wall card); tap Wear = the same free local equip op as the dressing room (wearOne).
   * One card per item, rarest first, checked with V2Rules.equipCheck so a card never offers a piece the pet cannot wear. Display + free local ops only. */
  var FIT_N = 6;
  function fitList(w) { var U = window.V2UI, V = window.V2Rules, P = w && w.byId[S.mpId]; if (!P || !U || !U.ME || !V.equipCheck) return { P: P, L: [], more: 0 };
    var seen = {}, cand = []; (S.all || []).forEach(function (g) { if (g.on != null || seen[g.item]) return; seen[g.item] = 1; cand.push(g); });
    cand.sort(function (a, b) { return tierOfG(b) - tierOfG(a) || (b.legendary ? 1 : 0) - (a.legendary ? 1 : 0); });
    var L = [], n = 0; for (var i = 0; i < cand.length; i++) { var ok = false; try { ok = V.equipCheck(w, U.ME, P.id, cand[i].item).ok; } catch (e) { } if (ok) { n++; if (L.length < FIT_N) L.push(cand[i]); else if (n > 60) break; } }
    return { P: P, L: L, more: Math.max(0, n - L.length) }; }
  function fitsHtml(w) { var F = fitList(w), P = F.P, TN = ['Common', 'Uncommon', 'Rare', 'Legendary']; if (!P) return '';
    var V = window.V2Rules, sl = function (g) { var it = (V.GEAR_BY_ID || {})[g.item] || g; return V.slotLabel ? V.slotLabel(it.slot || g.slot) : (it.slot || g.slot); };
    var cards = F.L.map(function (g) { var on = S.sel && S.sel.item === g.item, t = tierOfG(g);
      return '<div class="rr-fit t' + t + (on ? ' on' : '') + '"><button type="button" class="rr-fitb" data-fgid="' + esc(g.gid) + '" aria-pressed="' + on + '" title="Try it on #' + P.id + '"><canvas width="16" height="16" data-gic="' + esc(g.item) + '"></canvas><b>' + esc(String(g.label || g.item)) + (g.legendary ? ' ★' : '') + '</b><small>' + esc(sl(g)) + ' · ' + (TN[t] || '') + '</small></button>' +
        (on ? '<button type="button" class="btn rr-fitw" data-fwear="' + esc(g.gid) + '">👕 Wear</button>' : '') + '</div>'; }).join('');
    return '<div class="rr-fits" id="rrFits"><div class="rr-fh"><span>👕 Gear that fits #' + P.id + '</span><button type="button" class="q" id="rrFitBest">⚡ Equip Best</button></div>' +
      (F.L.length ? '<p class="small muted">Tap a card to try it on in the mirror. Wear keeps it on. Free, no burn.</p><div class="rr-fitg">' + cards + (F.more ? '<button type="button" class="rr-fit rr-fitm" id="rrFitMore">+' + F.more + ' more</button>' : '') + '</div>'
        : '<p class="small muted">No spare gear fits #' + P.id + ' right now. Spin the wheel for some!</p>') + '</div>'; }
  function bindFits(el, w) { var box = el.querySelector('#rrFits'); if (!box) return; var U = window.V2UI, R = window.V2Render;
    box.querySelectorAll('canvas[data-gic]').forEach(function (c) { var ic = S.icons[c.dataset.gic]; if (!ic) try { ic = S.icons[c.dataset.gic] = R.iconCanvas(c.dataset.gic); } catch (e) { } if (ic) try { var x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(ic, 0, 0, 16, 16); } catch (e) { } });
    box.querySelectorAll('[data-fgid]').forEach(function (b) { b.onclick = function () { var g = w.items[b.dataset.fgid]; if (!g) return; S.sel = (S.sel && S.sel.gid === g.gid) ? null : g; mirrorPet(U.world()); counter(); if (S.c) draw(performance.now()); }; });
    box.querySelectorAll('[data-fwear]').forEach(function (b) { b.onclick = function () { var ww = U.world(), g = ww.items[b.dataset.fwear], P = ww.byId[S.mpId]; if (g && P) { S.pet = P.id; wearOne(g, P); S.sel = null; } }; });
    var be = box.querySelector('#rrFitBest'); if (be) be.onclick = function () { var Q = window.V2LairQoL; if (S.mpId != null) S.pet = S.mpId; if (Q && Q.equipBest) { Q.equipBest(); counter(); } };
    var mo = box.querySelector('#rrFitMore'); if (mo) mo.onclick = function () { enterDress(S.mpId); }; }
  function counter0() { /* pre-dressing-room counter kept out of the flow (rare-room-v2 equip pass) */ }
  function rrBind(el) { bindDoor(el); bindGallery(el); bindBar(el); }
  /* LAIR UX (quick wins 2026-10-19, display + the same free local equip op; no rule change): live try-on (the chosen pet now -> wearing the piece),
   * a big gear-damage readout (⚔ 12 -> 15 +3), WEARING NOW tag on what it has on, 'Wear best' per slot, double-tap to wear, a poof when gear changes,
   */
  function tryOn(w, P, g, cur, sl, wearing, tot0, tot1) { var dd = tot1 - tot0;
    return '<div class="sc-try' + (S.poofT && performance.now() - S.poofT < 900 ? ' poof' : '') + '"><div class="sc-tp"><canvas class="sc-now" width="32" height="32"></canvas><small>NOW</small></div><span class="sc-arrow">\u2192</span><div class="sc-tp"><canvas class="sc-after" width="32" height="32"></canvas><small>' + (wearing ? 'WEARING' : 'TRY-ON') + '</small></div>' +
      (cur ? '<div class="sc-wearing">WEARING NOW: ' + esc(cur.label || '') + '</div>' : '<div class="sc-wearing empty">' + esc(lword(sl)) + ' slot empty</div>') + '</div>'; }
  /* sticky-feed-bar 2026-10-19 (owner 9:27 PM CT 'can't see my pet'): the Lair pet shown big next to its six slots (worn piece / empty / locked). Display only. */
  function hero(w, P) { var V = window.V2Rules, worn = V.wornOf(w, P.id), open = P.openSlots || [];
    var rows = SLOT_ORDER.concat(P.species === 'wizard' ? ['weapon'] : []).map(function (sl) { var x = worn.filter(function (q) { return q.slot === sl; })[0], on = V.slotOpen ? V.slotOpen(P, sl) : open.indexOf(sl) >= 0; /* + Wizard-only Staff slot (Bitcoin staff), Wizards only */
      return '<li class="' + (x ? 'on' : on ? 'open' : 'lock') + '"><span>' + esc(lword(sl)) + '</span> ' + (x ? esc(x.label || '') : on ? 'empty' : '🔒') + '</li>'; }).join('');
    return '<div class="sc-hero"><div class="sc-hp"><canvas class="sc-hc" width="32" height="32"></canvas><b>#' + P.id + ' ' + esc(String(P.name || '')) + '</b><small>' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(P) : V.speciesLabel(P.species))) + '</small></div><ul class="sc-slots">' + rows + '</ul></div>'; }
  function paintHero(el, w, P) { put(el.querySelector('.sc-hc'), framesFor(w, P, window.V2Rules.wornOf(w, P.id).map(function (x) { return x.item; }))); }
  var SLOT_ORDER = ['head', 'hand', 'body', 'back', 'face', 'feet'];
  function framesFor(w, P, ids) { var R = window.V2Render; try { return R.framesWith(P.art, P.stage, ids, P.blackEye ? ['v2-black-eye'] : []); } catch (e) { return null; } }
  function put(c, fr) { if (!c || !fr || !fr[0]) return; try { if(window.V2Render) V2Render.paint(c,fr[0]); else c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(fr[0].data),32,32),0,0); } catch (e) { } }
  function paintTry(el, w, P, g, sl, wearing) { var V = window.V2Rules, worn = V.wornOf(w, P.id), now = worn.map(function (x) { return x.item; }), aft = worn.filter(function (x) { return x.slot !== sl; }).map(function (x) { return x.item; }).concat([g.item]);
    put(el.querySelector('.sc-now'), framesFor(w, P, now)); put(el.querySelector('.sc-after'), framesFor(w, P, wearing ? now : aft)); }
  function bindBest(el, w, P) { var U = window.V2UI, V = window.V2Rules, ME = U.ME; if (!P) return; var free = (w.itemList || []).filter(function (x) { return x.owner === ME && x.on == null; }), worn = V.wornOf(w, P.id), out = [];
    (P.openSlots || []).forEach(function (sl) { var cur = worn.filter(function (x) { return x.slot === sl; })[0], c0 = cur ? dmg(cur.item) : 0;
      var best = free.filter(function (x) { var it = (V.GEAR_BY_ID || {})[x.item]; return it && it.slot === sl && V.equipCheck(w, ME, P.id, x.item).ok; }).sort(function (a, b) { return dmg(b.item) - dmg(a.item); })[0];
      if (best && dmg(best.item) > c0) out.push({ sl: sl, g: best, d: dmg(best.item) - c0 }); });
    if (!out.length) return; var row = document.createElement('div'); row.className = 'sc-best'; row.innerHTML = '<span class="sc-best-h">\u26a1 Wear best on #' + P.id + ':</span> ' + out.map(function (o, i) { return '<button type="button" class="q" data-best="' + i + '">' + esc(lword(o.sl).split(' ')[0]) + ' +' + o.d + '</button>'; }).join(' ');
    var act = el.querySelector('.sc-act'); (act || el).parentNode.insertBefore(row, act ? act.nextSibling : null);
    row.querySelectorAll('[data-best]').forEach(function (b) { b.onclick = function () { if (U.viewOnly && U.viewOnly()) return U.confirmPlans('Equip', [{}]); var o = out[+b.dataset.best], c2 = V.equipCheck(U.world(), ME, P.id, o.g.item); if (!c2.ok) return; S.sel = o.g; op(P.id, o.sl, c2.gid, 'Equipped ' + ((V.GEAR_BY_ID || {})[o.g.item] || {}).label + ' on #' + P.id); }; }); }
  /* ROLL BY SPECIES (sticky-feed-bar 2026-10-19, owner 9:24 PM CT; cosmetic, SAME burn): pick a species with the shared picker, the roll goes to the
   * same pet:roll:ID tag (345 XCPETS) for ONE of your living pets of that species (the Lair pet if it is that species, else the one with the most open
   * slots, then lowest #). The rule rolls into a random OPEN slot of that pet from its species' pool, and the piece is worn by that pet.
   * Target 'sel' (board selection, the old sticky-bar Roll gear ×N) clicks the same #bRoll handler as before. */
  function rollPick(w, pets, sp) { var L = pets.filter(function (q) { return q.species === sp; }); if (!L.length) return null; var lp = S.pet != null ? S.pet : S.rollPet;
    return L.filter(function (q) { return q.id === lp; })[0] || L.slice().sort(function (a, b) { return (b.openSlots || []).length - (a.openSlots || []).length || a.id - b.id; })[0]; }
  function slotWords(P) { return (P.openSlots || []).map(function (sl) { return lword(sl).split(' ')[0]; }); }
  function rollRow(w, pets) { if (!pets.length) return ''; var V = window.V2Rules, U = window.V2UI, cur = pets.filter(function (q) { return q.id === (S.pet != null ? S.pet : S.rollPet); })[0] || pets[0];
    if (!S.rollSp || !pets.some(function (q) { return q.species === S.rollSp; })) S.rollSp = cur.species;
    var P = rollPick(w, pets, S.rollSp), tgt = (window.V2LairQoL && V2LairQoL.target()) || 'pet', sIds = U.pickIds ? U.pickIds(w) : U.S().sel.slice(), nSel = sIds.length; /* mypets-checkbox (owner Oct 28 2026): multi-pet roll = your checked pets (was starred) */
    if (tgt === 'sel' && nSel) { var rn = Math.max(1, Math.min(10, Number((document.getElementById('rollN') || {}).value) || 1)), rq = V.rollQueue(w, U.ME, sIds, rn);
      return '<div class="sc-roll"><div class="sc-rh">🎲 Roll gear · your ' + nSel + ' selected pet' + (nSel === 1 ? '' : 's') + '</div><label class="small sc-rn">Rolls per pet <input class="amt small" id="scRollN" type="number" min="1" max="10" value="' + rn + '" aria-label="Rolls per pet"></label>' +
        '<button type="button" class="btn ico-flame" id="scRollSel"' + (rq.length ? '' : ' disabled') + '>🎲 Roll ' + rq.length + ' time' + (rq.length === 1 ? '' : 's') + ' <span class="cost">' + fmtN(rq.length * V.COSTS.roll) + ' XCPETS</span></button>' + (rq.length ? '' : '<div class="sc-why">✋ No living pet of yours selected</div>') + '</div>'; }
    S.rollPet = P.id; var lg = (V.legendaryOf && V.legendaryOf(P.species) || [])[0] || null, sw = slotWords(P);
    var species = '<details class="rr-fold"><summary>🎲 Roll by species (the old picker)</summary><div class="sc-roll"><div class="sc-pets" id="scSpPick"></div>' +
      '<div class="sc-rinfo"><b>' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(P) : V.speciesLabel(P.species))) + '</b> → rolls on <b>#' + P.id + '</b> ' + esc(String(P.name || '')) + '<br>Can land in: ' + (sw.length ? sw.map(function (x) { return '<span class="sc-tag">' + esc(x) + '</span>'; }).join(' ') : '—') +
      (lg ? '<br><small>★ ' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(P) : V.speciesLabel(P.species))) + ' signature hat: ' + esc(lg.label) + ' (Legendary pets)</small>' : '') + '</div>' +
      '<button type="button" class="btn ico-flame" id="scRoll" data-pid="' + P.id + '">🎲 Roll for ' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(P) : V.speciesLabel(P.species))) + ' <span class="cost">' + spinCost() + ' XCPETS</span></button></div></details>';
    return wheelPanel(w, pets) + species; }
  /* THE PEPE WHEEL panel (Rare Room; was the doorway panel until remove-dan, Oct 21 2026): roll gear pet-first. The crew list shows every living pet's six slots (open / locked) and the real odds
   * (the rule picks one of the pet's OPEN slots from block hash + tx, so each open slot is 1 in N). 'Roll my best pet' = most open slots, ties to the
   * lowest #. Every button builds the SAME pet:roll:ID tag at the SAME 345 XCPETS through the same confirm + wasted-burn guard. No rule change. */
  var CREW_N = 8;
  function crewSort(pets) { return pets.filter(function (p) { return !p.released && (p.openSlots || []).length; }).sort(function (a, b) { return (b.openSlots || []).length - (a.openSlots || []).length || a.id - b.id; }); }
  function pendAll() { var U = window.V2UI, f = window.UXB && UXB.pendingFor; if (!U || !f) return 0; if (UXB.pendingMine) try { return UXB.pendingMine(U.world()); } catch (e) { return 0; } /* Dec 4 2026: the waiting rolls, not the wallet (asked every frame) */ if (UXB.pendingForIds) try { return UXB.pendingForIds(U.mine(U.world()).map(function (p) { return p.id; })); } catch (e) { return 0; } /* speed1-1101: one pass */ try { return U.mine(U.world()).reduce(function (s, p) { return s + (+f(p.id) || 0); }, 0); } catch (e) { return 0; } }
  function openWheel(still) { var d = document.getElementById('pepeWheel'); if (!d) return; d.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); d.classList.remove('rr-flash'); void d.offsetWidth; d.classList.add('rr-flash'); if (!still) spinNow(900); }
  function wheelPanel(w, pets) { var V = window.V2Rules, L = crewSort(pets), best = L[0], pend = window.UXB && UXB.pendingFor ? UXB.pendingFor : null, n = S.crewN || CREW_N;
    if (!L.length) return '<div class="rr-door"><div class="rr-dh">🎡 The Pepe Wheel · Roll for gear</div><p class="small">' + (V.allSlotsNow && V.allSlotsNow(w) ? 'No living pet to roll for yet.' : 'No living pet with an open slot yet. Slots open as pets grow (age and days fed).') + '</p></div>';
    var row = function (p) { var os = p.openSlots || [], k = os.length, pn = pend ? pend(p.id) : 0;
      return '<div class="rr-crew"><canvas class="rr-cc" width="32" height="32" data-cpid="' + p.id + '"></canvas><div class="rr-cm"><b>#' + p.id + ' ' + esc(String(p.name || '')).slice(0, 16) + '</b> <small>' + esc((V.petSpeciesLabel ? V.petSpeciesLabel(p) : V.speciesLabel(p.species))) + '</small><div class="rr-chips">' +
        SLOT_ORDER.map(function (sl) { var op = os.indexOf(sl) >= 0; return '<span class="rr-chip' + (op ? ' op' : '') + '" title="' + (op ? 'open' : 'locked') + '">' + esc(lword(sl).split(' \u00b7 ')[1] || lword(sl)) + (op ? '' : ' 🔒') + '</span>'; }).join('') +
        '</div><small class="rr-odds">Each open slot: 1 in ' + k + ' (' + Math.round(100 / k) + '%)' + (pn ? ' · 🎁 ' + pn + ' on the way' : '') + '</small></div><button type="button" class="btn ico-flame rr-roll" data-rpid="' + p.id + '">🎲 ' + spinCost() + '</button></div>'; };
    return '<div class="rr-door" id="pepeWheel"><div class="rr-dh">🎡 The Pepe Wheel · Roll for gear</div><p class="small rr-dsub">One roll = ' + spinCost() + ' XCPETS = one random piece in a random <b>open</b> slot of the pet you pick. Same burn as always.</p>' +
      '<button type="button" class="btn ico-flame rr-best" data-rpid="' + best.id + '">🎲 Roll my best pet · ' + spinCost() + ' <span class="cost">#' + best.id + ' ' + esc(String(best.name || '')).slice(0, 14) + ' has the most open slots (' + best.openSlots.length + ')</span></button>' +
      '<div class="rr-ch">Or pick from your crew</div>' + L.slice(0, n).map(row).join('') + (L.length > n ? '<button type="button" class="q rr-more" id="rrMore">Show ' + Math.min(CREW_N, L.length - n) + ' more (' + (L.length - n) + ' left)</button>' : '') + '</div>'; }
  function bindDoor(el) { var U = window.V2UI, V = window.V2Rules, w = U.world(); el.querySelectorAll('[data-rpid]').forEach(function (b) { b.onclick = function () { var id = +b.dataset.rpid; U.confirmPlans('Gear roll for #' + id, [{ tag: V.retiredUI && V.retiredUI(U.world()) ? V.buildTag('spin') : V.buildTag('roll', { petId: id }), amount: V.COSTS.roll }]); /* pet:roll:ID retired at ACTIVATE_RETIRE_TAGS_BLOCK: same Pepe Wheel spin via pet:spin */ }; });
    var m = el.querySelector('#rrMore'); if (m) m.onclick = function () { S.crewN = (S.crewN || CREW_N) + CREW_N; counter(); };
    el.querySelectorAll('canvas[data-cpid]').forEach(function (c) { var P = w.byId[+c.dataset.cpid]; if (P) put(c, framesFor(w, P, V.wornOf(w, P.id).map(function (x) { return x.item; }))); }); }
  /* RARE ROOM GALLERY: your gear as framed cards grouped by the six slots (rarest first, 12 per slot; the full list stays in 'Your stash · all your gear').
   * Tap a card = the same select/try-on as tapping it on the wall. */
  var GAL_N = 12;
  function gallery(w) { if (LAY === 'a') return binder(); if (LAY === 'c') return drawers(); if (LAY === 'b') return '<div class="rr-rackw">' + rackHtml() + '</div>'; return gallery0(w); }
  function legend() { return '<div class="rr-leg small"><i class="t0"></i>Common <i class="t1"></i>Uncommon <i class="t2"></i>Rare <i class="t3"></i>Legendary · green dot = worn</div>'; }
  function binder() { var by = bySlot(), L = S.all || []; if (!L.length) return ''; var sl = S.bs || SLOT_ORDER.filter(function (q) { return by[q].length; })[0], raw = by[sl] || [], G = stackPieces(raw), per = window.innerWidth < 500 ? 9 : 12, pages = Math.max(1, Math.ceil(G.length / per)), pg = Math.min(S.bp || 0, pages - 1);
    return '<div class="rr-gal rr-binder" id="rrGallery"><div class="rr-dh">📒 Your Binder · ' + L.length + ' pieces</div>' + legend() + '<div class="rr-tabs">' + SLOT_ORDER.map(function (q) { return '<button type="button" class="q rr-tab' + (q === sl ? ' on' : '') + '" data-bslot="' + q + '">' + esc(lword(q).split(' · ').pop()) + ' <b>' + by[q].length + '</b></button>'; }).join('') + '</div>' +
      '<div class="rr-page">' + (G.length ? G.slice(pg * per, pg * per + per).map(cardBtn).join('') : '<span class="small muted">Empty page. Spin the Pepe Wheel: 🎲</span>') + '</div>' +
      '<div class="rr-pager"><button type="button" class="q" data-bpg="-1"' + (pg ? '' : ' disabled') + '>◀ Flip</button><span class="small">Page ' + (pg + 1) + ' of ' + pages + '</span><button type="button" class="q" data-bpg="1"' + (pg < pages - 1 ? '' : ' disabled') + '>Flip ▶</button></div></div>'; }
  function drawers() { var by = bySlot(), L = S.all || []; if (!L.length) return ''; var h = '<div class="rr-gal rr-drawers" id="rrGallery"><div class="rr-dh">🗄️ Gear cabinet · ' + L.length + ' pieces</div>' + legend() + '<div class="rr-cab">';
    SLOT_ORDER.forEach(function (q) { var G = by[q], tc = [0, 0, 0, 0]; G.forEach(function (g) { tc[tierOfG(g)]++; }); h += '<button type="button" class="rr-drw' + (S.dr === q ? ' on' : '') + '" data-drw="' + q + '"><span class="rr-knob"></span><span class="rr-dl">' + esc(lword(q).split(' · ').pop()) + '</span><b>' + G.length + '</b><span class="rr-tb">' + tc.map(function (c, k) { return c ? '<i class="t' + k + '" style="flex:' + c + '"></i>' : ''; }).join('') + '</span></button>'; });
    h += '</div>'; if (S.dr) { var raw = by[S.dr], G = stackPieces(raw), n = S.dn || 24; h += '<div class="rr-open"><div class="rr-rh">' + esc(lword(S.dr)) + ' · ' + raw.length + ' · drawer open</div><div class="rr-cards">' + (G.length ? G.slice(0, n).map(cardBtn).join('') : '<span class="small muted">Empty drawer. Spin the Pepe Wheel: 🎲</span>') + '</div>' + (n < G.length ? '<button type="button" class="q" data-drmore="1">Show more (' + (G.length - n) + ' left)</button>' : '') + '</div>'; }
    return h + '</div>'; }
  function gallery0(w) { var V = window.V2Rules, ME = window.V2UI.ME, L = (w.itemList || []).filter(function (g) { return g.owner === ME; }); if (!L.length) return '';
    var by = {}; L.forEach(function (g) { var it = (V.GEAR_BY_ID || {})[g.item], sl = (it && it.slot) || g.slot; if (sl === 'weapon') sl = 'hand'; (by[sl] = by[sl] || []).push(g); });
    var h = '<div class="rr-gal" id="rrGallery"><div class="rr-dh">🖼️ Your Gallery · ' + L.length + ' piece' + (L.length === 1 ? '' : 's') + '</div><div class="rr-leg small"><i class="t0"></i>Common <i class="t1"></i>Uncommon <i class="t2"></i>Rare <i class="t3"></i>Legendary · green dot = worn</div>';
    SLOT_ORDER.forEach(function (sl) { var raw = (by[sl] || []).sort(function (a, b) { return tierOfG(b) - tierOfG(a) || (a.on == null ? -1 : 1); }), G = stackPieces(raw);
      h += '<div class="rr-row"><div class="rr-rh">' + esc(lword(sl)) + ' · ' + raw.length + (G.length > GAL_N ? ' <a href="#" class="rr-all" data-all="1">See all ▸</a>' : '') + '</div><div class="rr-cards">' +
        (G.length ? G.slice(0, GAL_N).map(cardBtn).join('') : '<span class="small muted">Empty wall. Spin the Pepe Wheel: 🎲</span>') + '</div></div>'; });
    return h + '</div>'; }
  function bindGallery(el) { var U = window.V2UI, R = window.V2Render, w = U.world(); el.querySelectorAll('canvas[data-gic]').forEach(function (c) { var ic = S.icons[c.dataset.gic]; if (!ic) try { ic = S.icons[c.dataset.gic] = R.iconCanvas(c.dataset.gic); } catch (e) { } if (ic) c.getContext('2d').drawImage(ic, 0, 0, 16, 16); });
    el.querySelectorAll('[data-ggid]').forEach(function (b) { b.onclick = function () { if (DG.ate) return; var g = w.items[b.dataset.ggid]; if (!g) return; S.dropWhy = ''; S.sel = g; say(g); if (window.V2LairQoL) V2LairQoL.viewed(g); mirrorPet(w); counter(); draw(performance.now()); var dr = document.getElementById('rrDress'); if (dr && b.closest && !b.closest('#rrDress')) { var r = dr.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) dr.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); } }; });
    var rm = el.querySelector('#rrRmore'); if (rm) rm.onclick = function () { S.rn = (S.rn || 60) + 120; counter(); };
    el.querySelectorAll('[data-bslot]').forEach(function (b) { b.onclick = function () { S.bs = b.dataset.bslot; S.bp = 0; counter(); }; });
    el.querySelectorAll('[data-bpg]').forEach(function (b) { b.onclick = function () { S.bp = Math.max(0, (S.bp || 0) + +b.dataset.bpg); counter(); }; });
    el.querySelectorAll('[data-drw]').forEach(function (b) { b.onclick = function () { S.dr = S.dr === b.dataset.drw ? null : b.dataset.drw; S.dn = 24; counter(); }; });
    el.querySelectorAll('[data-drmore]').forEach(function (b) { b.onclick = function () { S.dn = (S.dn || 24) + 48; counter(); }; });
    el.querySelectorAll('[data-all]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); var d = document.querySelector('details.shop-all'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }; }); bindDrag(el); }
  /* Equip Best + one-tap Undo right under the mirror (the same V2LairQoL.equipBest / undo as the More fold) */
  function bestBar() { var Q = window.V2LairQoL; if (!Q || !Q.equipBest) return ''; return '<div class="rr-bar"><button type="button" class="btn ico-flame" id="rrBest">⚡ Equip Best <span class="cost">free · your best pieces</span></button>' + (Q.hasUndo && Q.hasUndo() ? '<button type="button" class="q" id="rrUndo">↩ Undo</button>' : '') + '</div>'; }
  function bindBar(el) { var Q = window.V2LairQoL, b = el.querySelector('#rrBest'); if (b) b.onclick = function () { Q.equipBest(); counter(); }; b = el.querySelector('#rrUndo'); if (b) b.onclick = function () { Q.undo(); counter(); }; }
  /* gear-clarity (owner Oct 20 2026: 'which pet am I dressing / where is my gear / where do I click'): step labels, a current-pet chip with a
   * 'Change pet' link that scrolls to the EXISTING picker, and an empty state. Display only; the pickers themselves are unchanged. */
  function stepPet(P, itemOn) { return '<div class="gc-step"><b>Step 1: Pick your pet</b> <span class="gc-chip">Dressing #' + P.id + ' ' + esc(String(P.name || '')) + '</span> <a href="#" class="gc-change" data-gc="' + (itemOn ? 'scPick' : 'scPetPick') + '">✎ Change pet ▾</a></div>'; }
  function stepGear(w) { var ME = window.V2UI.ME, L = (w.itemList || []).filter(function (g) { return g.owner === ME; }), n = L.length, f = L.filter(function (g) { return g.on == null; }).length;
    return '<div class="gc-step"><b>Step 2: Your gear (' + n + ' piece' + (n === 1 ? '' : 's') + ' · ' + f + ' unworn)</b> ' + (n ? '<span class="gc-cue">⬆ Tap an item on the walls above to equip it</span>' : '<span class="gc-cue">No gear yet. Roll gear below (🎲 ' + spinCost() + ' XCPETS) and it lands on the walls.</span>') + '</div>'; }
  if (typeof document !== 'undefined') { document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('.gc-change'); if (!a) return; e.preventDefault(); var t = document.getElementById(a.dataset.gc) || document.getElementById('scSpPick'); if (!t) return; t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.classList.remove('gc-glow'); void t.offsetWidth; t.classList.add('gc-glow'); });
    if (!document.getElementById('gcCss')) { var gs = document.createElement('style'); gs.id = 'gcCss'; gs.textContent = '.gc-step{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:8px 0 4px;font-size:12px}.gc-step b{font-family:"Press Start 2P",monospace;font-size:9px;color:#ffd166}.gc-sub{font-size:11px;color:#9fe8ff}.gc-chip{background:#140f24;border:2px solid #4fd18b;color:#4fd18b;padding:4px 8px;font-weight:700}.gc-change{color:#9fe8ff;font-weight:700;min-height:32px;display:inline-flex;align-items:center}.gc-cue{color:#cfc6e8}#shopCounter .pk-key.sel{position:relative;outline:3px solid #ffd166;outline-offset:1px}#shopCounter .pk-key.sel::before{content:\'▼\';position:absolute;top:-13px;left:50%;transform:translateX(-50%);color:#ffd166;font-size:11px;line-height:1;text-shadow:1px 1px 0 #000}.lair-more>summary{min-height:40px;display:flex;align-items:center;cursor:pointer}.gc-glow{animation:gcG 1.6s ease-out 1}@keyframes gcG{0%,60%{box-shadow:0 0 0 3px #ffd166}100%{box-shadow:none}}@media (prefers-reduced-motion:reduce){.gc-glow{animation:none;outline:3px solid #ffd166}}'; (document.head || document.documentElement).appendChild(gs); } }
  /* lair batch 2 (owner Oct 20 2026): direct pet picker (same V2Picker + petChip as the Wear picker) to choose exactly which pet you dress */
  function petPick(HP) { var U = window.V2UI, el = document.getElementById('scPetPick'); if (!el || !window.V2Picker || !HP) return; var w = U.world(), L = U.mine(w).filter(function (p) { return !p.dead && !p.released; });
    V2Picker.mount(el, { w: w, me: U.ME, selected: String(HP.id), per: 8, sorts: ['score', 'power', 'newest'], records: function () { return L.map(function (p) { return { key: String(p.id), pets: [p], newest: p.hatchBlock, html: V2Picker.petChip(w) }; }); },
      onPick: function (r) { S.pet = +r.key; S.rollPet = S.pet; var P = w.byId[S.pet]; if (P) S.rollSp = P.species; counter(); } }); }
  function fmtN(n) { return Number(n).toLocaleString('en-US'); }
  function bindRoll(el) { var U = window.V2UI, V = window.V2Rules, rb = document.getElementById('scRoll');
    if (rb) rb.onclick = function () { var id = +rb.dataset.pid; U.confirmPlans('Gear roll for #' + id, [{ tag: V.retiredUI && V.retiredUI(U.world()) ? V.buildTag('spin') : V.buildTag('roll', { petId: id }), amount: V.COSTS.roll }]); /* pet:roll:ID retired at ACTIVATE_RETIRE_TAGS_BLOCK: same Pepe Wheel spin via pet:spin */ };
    var rs = document.getElementById('scRollSel'); if (rs) rs.onclick = function () { var b = document.getElementById('bRoll'); if (b) b.click(); };
    var rn = document.getElementById('scRollN'); if (rn) rn.oninput = function () { var h = document.getElementById('rollN'); if (h) { h.value = rn.value; h.dispatchEvent(new Event('input')); } var w = U.world(), pets = U.mine(w).filter(function (p) { return !p.dead; }), q = V.rollQueue(w, U.ME, U.pickIds ? U.pickIds(w) : U.S().sel, Math.max(1, Math.min(10, Number(rn.value) || 1))); if (rs) { rs.disabled = !q.length; rs.innerHTML = '🎲 Roll ' + q.length + ' time' + (q.length === 1 ? '' : 's') + ' <span class="cost">' + fmtN(q.length * V.COSTS.roll) + ' XCPETS</span>'; } };
    var pk = document.getElementById('scSpPick'); if (pk && window.V2Picker) { var w = U.world(), pets = U.mine(w).filter(function (p) { return !p.dead && !p.released; }), by = {};
      pets.forEach(function (p) { (by[p.species] = by[p.species] || []).push(p); });
      V2Picker.mount(pk, { w: w, me: U.ME, selected: String(S.rollSp), per: 8, sorts: ['score', 'power', 'newest'], records: function () { return Object.keys(by).map(function (sp) { var L = by[sp]; return { key: sp, pets: L, newest: Math.max.apply(null, L.map(function (p) { return p.hatchBlock || 0; })),
        html: function () { var b = rollPick(w, pets, sp); return '<b>' + esc(V.speciesLabel(sp)).slice(0, 14) + '</b><span>' + L.length + ' pet' + (L.length === 1 ? '' : 's') + '</span><small>#' + b.id + ' · ' + (b.openSlots || []).length + ' slot' + ((b.openSlots || []).length === 1 ? '' : 's') + '</small>'; } }; }); },
        onPick: function (r) { S.rollSp = r.key; var b = rollPick(w, pets, r.key); if (b) { S.rollPet = b.id; S.pet = b.id; } counter(); } }); } } /* gear-clarity: the species pick also moves the Lair pet (it used to change only the roll target while S.pet kept the old pet in the big panel) */
  function refreshRoll() { counter(); }
  /* phone pass: a free equip re-renders the whole page (pet lists above can change height); keep the dressing room exactly where it was on screen */
  function pinScroll(fn) { var el = document.getElementById('shopCounter'), t0 = el ? el.getBoundingClientRect().top : null; fn(); if (t0 == null) return;
    var fix = function () { var e2 = document.getElementById('shopCounter'); if (!e2) return; var d = e2.getBoundingClientRect().top - t0; if (Math.abs(d) > 1) window.scrollTo({ top: window.scrollY + d, behavior: 'instant' }); }, end = performance.now() + 1500, stop = false, quit = function () { stop = true; };
    ['wheel', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, quit, { once: true, passive: true }); }); fix(); (function loop() { if (stop || performance.now() > end) return; fix(); requestAnimationFrame(loop); })(); } /* holds for 1.5 s (late layout), stops as soon as the player scrolls */
  function op(pid, slot, gid, msg) { var U = window.V2UI, St = U.S(); St.ops.push({ kind: 'equip', owner: U.ME, petId: pid, slot: slot, gid: gid, block_index: St.tip }); U.save(); S.poofT = performance.now(); S.moodFor = null; S.mirrorKey = null; if (U.refreshGear) U.refreshGear(pid); else pinScroll(function () { U.render(); }); U.toast(esc(msg) + ' (free)'); }
  /* rare-room-unequip: redraw the dressing room from the world already in memory. No full-page render, no replay. */
  function afterGear(w, pid) { S.poofT = performance.now(); S.mirrorKey = null; if (pid != null && w && w.byId && w.byId[pid]) S.pet = pid; counter(); }

  /* Rare Room theme (palette A 'Royal Vault'). Only the gear-place panels; pickers (.sc-pets / V2Picker), selection boxes and site fonts untouched. */
  if (typeof document !== 'undefined' && !document.getElementById('rrCss')) { var rs = document.createElement('style'); rs.id = 'rrCss'; rs.textContent =
    '.shop8{background:linear-gradient(180deg,#22103d,#170a2b);border-color:#e8b84a!important;box-shadow:0 0 0 3px #000,0 0 0 5px #8a5a12,6px 6px 0 5px #000}' +
    '.shop8 .shop-scene{background:#2a0f4a;border:3px solid #e8b84a;box-shadow:0 0 0 3px #000,4px 4px 0 3px #000}.shop8 .shop-hint{background:#170a2b;color:#fff1a8}' +
    '.shop8 .lair-h{color:#fff1a8}.shop8 .sc-hero{background:#1c0f33;border:3px solid #e8b84a;box-shadow:3px 3px 0 #000}.shop8 .sc-hp canvas{background:#8fe3ff;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000}' +
    '.shop8 .sc-slots li.on{color:#fff1a8}.shop8 .sc-slots li.open{color:#4fd18b}.rr-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 10px}' +
    '.rr-door,.rr-gal{margin:12px 0;padding:10px;background:#1c0f33;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000,4px 4px 0 2px #000}.rr-dh{font-family:"Press Start 2P",monospace;font-size:10px;color:#fff1a8;margin-bottom:6px;line-height:1.5}' +
    '.rr-dsub{color:#cdbbe8;margin:0 0 8px}.rr-best{display:flex;flex-direction:column;align-items:center;width:100%;min-height:52px}.rr-best .cost{font-size:12px}.rr-ch{font-family:"Press Start 2P",monospace;font-size:8px;color:#8fe3ff;margin:10px 0 4px}' +
    '.rr-crew{display:flex;gap:8px;align-items:center;padding:6px;margin:4px 0;background:#22103d;border:2px solid #000}.rr-cc{width:48px;height:48px;image-rendering:pixelated;flex:0 0 auto;background:#2a0f4a}.rr-cm{flex:1;min-width:0}.rr-cm b{color:#f6eeff}.rr-cm small{color:#cdbbe8}' +
    '.rr-chips{display:flex;flex-wrap:wrap;gap:3px;margin:3px 0}.rr-chip{font-size:11px;font-weight:700;padding:1px 5px;background:#3a3450;color:#8a84a0;border:1px solid #000}.rr-chip.op{background:#4fd18b;color:#140f24}.rr-odds{color:#e8b84a!important;font-weight:700}' +
    '.rr-roll{flex:0 0 auto;min-height:40px}.rr-more{margin-top:6px}.rr-fold{margin:6px 0}.rr-fold>summary{cursor:pointer;min-height:40px;display:flex;align-items:center;color:#8fe3ff;font-weight:700}' +
    '.rr-leg i{display:inline-block;width:10px;height:10px;border:1px solid #000;margin:0 3px 0 8px;vertical-align:middle}.rr-leg .t0{background:#9aa3b5}.rr-leg .t1{background:#4fd18b}.rr-leg .t2{background:#4f9dff}.rr-leg .t3{background:#ffc93c}' +
    '.rr-row{margin:8px 0}.rr-rh{font-family:"Press Start 2P",monospace;font-size:8px;color:#e8b84a;background:#2a0f4a;padding:5px 6px;margin-bottom:6px}.rr-all{color:#8fe3ff;margin-left:8px}' +
    '.rr-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:10px}.rr-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 4px 6px;background:#f6efdc;border:4px solid #9aa3b5;outline:3px solid #e8b84a;box-shadow:0 0 0 5px #000,4px 4px 0 5px #000;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none;min-height:96px;height:auto;margin:4px}' +
    '.rr-card.t1{border-color:#4fd18b}.rr-card.t2{border-color:#4f9dff}.rr-card.t3{border-color:#ffc93c}.rr-card canvas{width:48px;height:48px;image-rendering:pixelated;background:#2a0f4a}.rr-card.sel{outline-color:#fff1a8;outline-style:dashed}' +
    '.rr-card.t2 canvas,.rr-card.t3 canvas{background:linear-gradient(115deg,#2a0f4a 20%,#7b3fe4 40%,#1fb5a5 55%,#2a0f4a 75%);background-size:300% 100%;animation:rrHolo 3s linear infinite}.rr-card.t3::after{content:"\\2726";position:absolute;top:-8px;right:-4px;color:#fff1a8;text-shadow:1px 1px 0 #000;font-size:14px}' +
    '@keyframes rrHolo{to{background-position:300% 0}}@media (prefers-reduced-motion:reduce){.rr-card canvas{animation:none!important}}.rr-nm{font-size:11px;font-weight:700;color:#140f24;line-height:1.15;text-align:center;max-width:100%;white-space:normal;overflow-wrap:break-word}.rr-ct{white-space:nowrap;font-weight:800}.rr-on{position:absolute;right:4px;bottom:4px;width:10px;height:10px;background:#3ddc84;border:2px solid #000}' +
    '#shopScene{position:relative}.wh-tap{position:absolute;z-index:2;background:transparent;border:0;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}.wh-tap:focus-visible{outline:3px solid #ffd166;outline-offset:2px}.wh-tap{border-radius:50%}.wh-wait{margin:8px 0;padding:8px 10px;border:3px solid #e8b84a;background:#3a2a10;color:#fff1a8;font-weight:700;line-height:1.45} /* shop-spin-overlap: no pill; the canvas draws a pulsing pixel ring round the wheel while it can be spun. wheel-wait: the note is in the panel, not a lock over the shop */' +
    '.rr-flash{animation:rrFlash 1.2s ease-out 1}@keyframes rrFlash{0%{box-shadow:0 0 0 2px #000,0 0 0 8px #fff1a8}100%{box-shadow:0 0 0 2px #000,4px 4px 0 2px #000}}@media (prefers-reduced-motion:reduce){.rr-flash{animation:none}}' +
    '.rr-rackw{margin:8px 0 0;padding:8px;background:#1c0f33;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000}.rr-rackh{color:#fff1a8;font-weight:700;margin:0 0 4px}.rr-rack{display:flex;gap:10px;overflow-x:auto;padding:8px 6px 12px;scroll-snap-type:x proximity}.rr-rack .rr-card{flex:0 0 82px;scroll-snap-align:start}.rr-rmore{flex:0 0 auto;align-self:center}' +
    '.shop8 .shop-scene .sfx-scene{position:relative;right:auto;top:auto;display:block;margin:4px 6px 4px auto;min-width:44px;min-height:44px}' + /* rare-room-v2: sound button under the scene at every width, never over the FEET frame */
    '#invPanel .shop8 #shopCounter,.shop8 #shopCounter{background:#1c0f33;border-color:#e8b84a}' + /* equip pass: the brown counter panel -> Rare Room vault purple + gold */
    '.dr{margin:6px 0 12px;padding:10px;background:#2a0f4a;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000,4px 4px 0 2px #000}.dr-h{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.dr-h b{font-family:"Press Start 2P",monospace;font-size:11px;color:#fff1a8}.dr-q{flex:1 1 180px;min-height:40px;max-width:340px;padding:6px 10px;font-size:15px;background:#140f24;color:#fff;border:2px solid #8fe3ff}' +
    '.dr-chg{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;width:100%;margin:6px 0;padding:10px 12px;min-height:48px;background:#140f24;border:3px solid #4fd18b;box-shadow:3px 3px 0 #000;color:#f3eefe;font:inherit;font-size:14px;cursor:pointer;text-align:left}.dr-chg b{color:#4fd18b}.dr-chg-go{font-weight:700;color:#ffd166}.dr-chg:hover{border-color:#ffd166}.dr-done{margin-top:8px;min-height:40px}' +
    '.dr-strip{display:flex;gap:8px;overflow-x:auto;padding:8px 2px 10px;margin:6px 0;scroll-snap-type:x proximity}.dr-pt{flex:0 0 72px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;gap:1px;padding:4px 2px 5px;background:#140f24;border:3px solid #3b1766;color:#fff;cursor:pointer;position:relative}.dr-pt canvas{width:56px;height:56px;image-rendering:pixelated;background:#3b1766}.dr-pt b{font-size:12px;color:#fff1a8}.dr-pt small{font-size:11px;color:#cdbbe8;white-space:nowrap;overflow:hidden;max-width:66px}.dr-pt i{position:absolute;top:2px;right:3px;font-style:normal;font-size:10px;color:#4fd18b}.dr-pt.on{border-color:#4fd18b;box-shadow:0 0 0 2px #fff1a8}.dr-left{align-self:center;flex:0 0 120px;color:#cdbbe8}' +
    '.dr-main{display:flex;gap:12px;align-items:stretch;flex-wrap:wrap}.dr-prev{flex:0 0 160px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px;background:#8fe3ff;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000}.dr-prev canvas{width:128px;height:128px;image-rendering:pixelated}.dr-prev b{color:#140f24;font-size:13px}.dr-prev small{color:#2a0f4a;font-weight:700}.dr-pow{font-family:"Press Start 2P",monospace;font-size:9px;color:#140f24;background:#fff1a8;padding:3px 5px;border:2px solid #000}.dr-pow.up{background:#4fd18b}.dr-pow.dn{background:#ff8a8a}.dr-prev.poof canvas{animation:drP .5s ease-out 1}@keyframes drP{50%{transform:scale(1.08)}}@media (prefers-reduced-motion:reduce){.dr-prev.poof canvas{animation:none}}' +
    '.dr-slots{flex:1 1 220px;list-style:none;margin:0;padding:0;display:grid;gap:4px}.dr-slots li{display:flex;align-items:center;gap:6px;min-height:36px;padding:3px 6px;background:#140f24;border:2px solid #3b1766;color:#fff;font-size:13px}.dr-slots li.on{border-color:#4fd18b}.dr-slots li.lock{opacity:.6}.dr-slots li.hot{border-color:#fff1a8;box-shadow:0 0 0 2px #fff1a8}.dr-sn{flex:0 0 74px;font-weight:700;color:#e8b84a;font-size:12px}.dr-slots canvas{width:24px;height:24px;image-rendering:pixelated;background:#2a0f4a}.dr-in{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dr-off{min-height:32px;padding:2px 8px}' +
    '.dr-act .rr-bar{margin:0;display:contents}.dr-act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0 4px;min-height:52px}.dr-sel{display:flex;gap:8px;align-items:center;flex:1 1 200px;min-width:0}.dr-sel canvas{width:40px;height:40px;image-rendering:pixelated;background:#140f24;border:2px solid #e8b84a}.dr-sel b{display:block;color:#fff1a8}.dr-sel small{color:#cdbbe8}.dr-wear{min-height:52px;font-size:16px;padding:8px 18px}.dr-ok{color:#4fd18b;font-weight:700}.dr-tip{color:#fff1a8;font-weight:700;font-size:14px}' +
    '.dr-chips{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px}.dr-chips .q{flex:0 0 auto;min-height:38px}.dr-chips .q.on{background:#e8b84a;color:#140f24}.dr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:10px;max-height:460px;overflow-y:auto;padding:6px 4px}.dr-grid .rr-card{min-height:104px}.dr-wb{font-size:10px;font-weight:700;color:#5a0820;line-height:1.15;display:block;max-width:100%;padding:0 14px 0 2px;box-sizing:border-box;text-align:center}.dr-wb.me{color:#0f6b55}.dr-more{margin-top:6px}' +
    '.rr-browse{margin:14px 0 4px}.rr-browse>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:#8fe3ff;font-weight:700}.rr-browse .rr-views{margin:6px 0}' +
    '@media (max-width:520px){.dr{padding:8px}.dr-main{gap:8px;flex-wrap:nowrap}.dr-prev{flex:0 0 112px;padding:4px}.dr-prev canvas{width:96px;height:96px}.dr-slots{flex:1 1 auto}.dr-slots li{min-height:30px;font-size:11px;gap:4px;padding:2px 4px}.dr-sn{flex:0 0 52px;font-size:10px}.dr-slots canvas{width:18px;height:18px}.dr-off{min-height:28px;padding:1px 5px;font-size:11px}.dr-grid{grid-template-columns:repeat(4,1fr);gap:6px;max-height:300px}.dr-slots li{min-height:26px}.dr-off{min-height:24px;padding:0 4px;font-size:10px}.dr-prev canvas{width:88px;height:88px}.dr-act{margin:6px 0 2px;gap:6px}.dr-act .rr-bar{margin:0}.dr-act .rr-bar .cost{display:none}.dr-act .rr-bar .btn{min-height:44px}.dr-sel{flex-basis:100%}.dr-strip{padding:4px 2px 6px;margin:4px 0}.dr-h b{font-size:10px}.dr-q{min-height:36px}.dr-grid .rr-card{min-height:84px;padding:2px;margin:3px}.dr-grid .rr-card canvas{width:36px;height:36px}.dr-pt{flex-basis:60px}.dr-pt canvas{width:44px;height:44px}.dr-wear{min-height:48px;font-size:15px}}' +
    '#shopCounter{overflow-anchor:none}' +
    '.dr-act{position:sticky;bottom:0;z-index:6;background:#2a0f4a;border-top:3px solid #e8b84a;box-shadow:0 -4px 0 #000;padding:6px 4px;margin:8px -4px 0}' +
    '@media (max-width:520px){#invPanel.dr-mode>h2{display:none!important}.dr-top{margin:0 0 4px}.dr-back{min-height:40px;padding:4px 10px;font-size:13px}.dr-where{display:none}' +
    '.dr-h{flex-wrap:nowrap;gap:6px}.dr-h b{font-size:9px;white-space:nowrap}.dr-q{flex:1 1 auto;min-width:0;min-height:34px;font-size:14px;padding:4px 8px}.dr-strip{padding:2px 2px 4px;margin:4px 0;gap:6px}.dr-pt{flex-basis:54px;padding:2px 1px 3px}.dr-pt canvas{width:40px;height:40px}.dr-pt small{display:none}.dr-pt b{font-size:11px}' +
    '.dr-main{gap:6px;align-items:flex-start}.dr-prev{flex:0 0 96px;padding:3px}.dr-prev canvas{width:72px;height:72px}.dr-prev b{font-size:11px;text-align:center;line-height:1.1}.dr-prev small{font-size:10px}.dr-pow{font-size:8px;padding:2px 3px}' +
    '.dr-slots{grid-template-columns:1fr 1fr;grid-auto-rows:30px;align-content:start;gap:3px}#rrDress .dr-off{font-size:0!important;line-height:1;min-height:24px;height:24px;min-width:24px;padding:0 3px;box-shadow:none}#rrDress .dr-slots li{min-height:0;height:30px}.dr-slots li{min-height:28px;padding:1px 3px;gap:3px}.dr-sn{flex:1 1 auto;font-size:10px}.dr-in{display:none}.dr-slots canvas{width:18px;height:18px}.dr-off{min-height:26px;min-width:26px;padding:0 4px;font-size:0}.dr-off::after{content:"\\2715";font-size:12px}' +
    '.dr-chips{padding:2px 0 4px}.dr-chips .q{min-height:34px;font-size:12px}.dr-grid{max-height:none;overflow:visible;gap:4px;padding:2px}.dr-grid .rr-card{min-height:78px;margin:3px}' +
    '.dr-act{gap:6px;min-height:0;padding:5px 4px;flex-wrap:nowrap;justify-content:center}.dr-act .dr-sel{display:none}.dr-act .dr-ok{font-size:12px}.dr-sel canvas{width:32px;height:32px}.dr-sel b{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dr-sel small{font-size:10px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dr-wear{min-height:46px;font-size:14px;padding:6px 10px}.dr-tip{flex:1 1 100%;font-size:12px}.dr-act .rr-bar .btn,.dr-act #rrUndo{min-height:40px;padding:4px 8px;font-size:12px}.sc-why{flex-basis:100%;font-size:11px}}' +
    '#invPanel.dr-mode>:not(h2):not(#shopCounter){display:none!important}.dr-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 6px}.dr-back{min-height:48px}.dr-where{color:#cdbbe8}' +
    '.dr-enter{display:flex;flex-direction:column;align-items:center;width:100%;min-height:52px;margin:6px 0}.dr-enter .cost{font-size:12px}' +
    '.rr-fits{margin:12px 0;padding:10px;background:#1c0f33;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000}.rr-fh{display:flex;justify-content:space-between;align-items:center;gap:8px;font-family:"Press Start 2P",monospace;font-size:11px;color:#8fe3ff}.rr-fitg{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin-top:6px}.rr-fit{display:flex;flex-direction:column;gap:4px;background:#fff8e1;border:3px solid #9aa3b5;color:#2a0f4a}.rr-fit.t1{border-color:#4fd18b}.rr-fit.t2{border-color:#4f9dff}.rr-fit.t3{border-color:#ffc93c}.rr-fit.on{box-shadow:0 0 0 3px #fff1a8}.rr-fitb{all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;text-align:center;min-height:44px}.rr-fitb:focus-visible{outline:3px solid #8fe3ff}.rr-fitb canvas{width:48px;height:48px;image-rendering:pixelated;background:#1c0f33}.rr-fitb b{font-size:13px;line-height:1.2}.rr-fitb small{font-size:11px;color:#6b4a12}.rr-fitw{margin:0 6px 6px;min-height:40px}.rr-fh .q{white-space:nowrap;flex:none}.rr-fitm{justify-content:center;align-items:center;background:#2a0f4a;color:#fff1a8;border:3px dashed #e8b84a;font-family:"Press Start 2P",monospace;font-size:10px;cursor:pointer;min-height:90px}' + /* rare-room-simple: gear that fits */
    '.wh-slots{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.wh-slot{min-height:36px}.wh-slot.on{background:#ffd166;color:#111;border-color:#1a0d1f}.wh-luck{margin:6px 0}' +
    '.rr-acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:8px 0}.rr-big{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:76px;width:100%;margin:0;font-size:17px}.rr-big .cost{font-size:12px;font-weight:700;opacity:.9}.rr-bt{white-space:nowrap;font-size:18px}.rr-free:not(.ghost){background:#0f6b55;color:#eafff6}.rr-why{margin-top:8px}.wh-rt small{display:block}' + /* rare-room-simple */
    '.dr-in{animation:drIn .38s ease-out 1;transform-origin:20% 0}@keyframes drIn{0%{opacity:0;transform:perspective(600px) rotateY(-28deg) scale(.94)}100%{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.dr-in{animation:none}}' +
    '.wh-res{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px;padding:8px;background:#22103d;border:2px solid #000}.wh-pc{width:56px;height:56px;image-rendering:pixelated;background:#3b1766}.wh-rt{flex:1 1 140px;display:flex;flex-direction:column;color:#f6eeff}.wh-rt small{color:#cdbbe8}.wh-rt b{color:#fff1a8}.wh-rt canvas{width:20px;height:20px;image-rendering:pixelated;vertical-align:middle}.wh-wear{min-height:48px}' + /* re-rendering the dressing room never nudges the page */
    '#invPanel .pk-key{background:#140f24;border-color:#e8b84a;color:#fff1a8}#invPanel .pk-key.sel{border-color:#4fd18b}' + /* equip pass: the last brown picker boxes in the Rare Room (Roll by species) -> vault purple + gold */
    '.rr-vw{margin:6px 0 0}.rr-views{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rr-views .q{min-height:40px}.rr-views .q.on{background:#e8b84a;color:#140f24}' +
    '.rr-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.rr-tab{min-height:36px}.rr-tab.on{background:#e8b84a;color:#140f24}.rr-page{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:10px;background:#f6efdc22;border:3px dashed #8a5a12;min-height:240px}.rr-pager{display:flex;justify-content:space-between;align-items:center;margin-top:6px}' +
    '.rr-cab{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.rr-drw{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;background:#5a2e12;border:3px solid #000;box-shadow:inset 0 0 0 2px #8a5a12;color:#fff1a8;cursor:pointer;min-height:64px}.rr-drw.on{background:#8a5a12}.rr-drw b{font-size:15px}.rr-knob{width:14px;height:5px;background:#e8b84a;border:1px solid #000}.rr-dl{font-size:11px;font-weight:700}.rr-tb{display:flex;width:90%;height:5px;border:1px solid #000}.rr-tb i{display:block}.rr-tb .t0{background:#9aa3b5}.rr-tb .t1{background:#4fd18b}.rr-tb .t2{background:#4f9dff}.rr-tb .t3{background:#ffc93c}.rr-open{margin-top:8px}' +
    '@media (max-width:520px){.rr-page{grid-template-columns:repeat(3,1fr);gap:8px;padding:6px}.rr-cab{grid-template-columns:repeat(2,1fr)}}' +
    '@media (max-width:520px){.rr-cards{grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px}.rr-chip{font-size:10px}.rr-crew{flex-wrap:wrap}.rr-roll{width:100%}.rr-nm{font-size:10px}}' +
    '.rr-card.rr-lifting{opacity:.5}.rr-ghost{position:fixed;z-index:90;pointer-events:none;margin:0;width:96px;opacity:.96;transform:translate(-50%,-62%)}.dr-prev.dr-arm{box-shadow:0 0 0 3px #fff1a8,0 0 0 6px #000}.dr-prev.dr-hot,.dr-dock.dr-hot{box-shadow:0 0 0 3px #4fd18b,0 0 0 6px #000;background:#c8f7d4}.dr-dropwhy{margin:0 0 2px;padding:2px 4px;background:#fff1a8;color:#5a0820;border:2px solid #000;font-size:11px;line-height:1.25;text-align:center;font-weight:700}.dr-dock{position:fixed;z-index:80;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;max-width:calc(100% - 16px);padding:6px 10px;background:#8fe3ff;border:3px solid #e8b84a;box-shadow:0 0 0 2px #000,4px 4px 0 #000;color:#140f24;font-weight:700;font-size:13px}.dr-dock canvas{width:64px;height:64px;image-rendering:pixelated;background:#8fe3ff;flex:0 0 auto}body.rr-dragging{cursor:grabbing}body.rr-dragging .rr-card{cursor:grabbing}';
    (document.head || document.documentElement).appendChild(rs); }
  window.V2Shop = { _spinFx: function () { spinFx(); }, _wheel: { rate: wheelRateAt, phase: wheelPhaseAt, caption: wheelCaptionAt, savedDup: savedDupPlans, tick: tickWheel, note: waitNote, hold: holdDup, click: wheelClick, burn: spinBurn }, enterDress: enterDress, drawWheel: wheel, LINES: LINES, DANK: DANK, lineAt: lineAt, setPool: setPool, active: function (g) { return (ACT[g] || []).slice(); }, spin: spinNow, openWheel: openWheel, rackPick: rackPick, clearance: clearance, render: render, afterGear: afterGear, stackPieces: stackPieces, select: function (g) { S.sel = g; say(g); mirrorPet(window.V2UI.world()); counter(); draw(performance.now()); }, hover: function (g) { S.hov = g; if (g) say(g); draw(performance.now()); }, _state: function () { return S; }, refreshRoll: refreshRoll, dmg: dmg, op: op };
})();
