/* THE ETERNAL WAR page (war.html). Jake Dec 4 2026: "holy war should be like its own place and just go on and on like an eternal war".
 * Light (Star-Lord Kek) vs Doom (Lord Kek), hosted by TECHNOPEPE, Keeper of the Eternal War. The rules live in js/v2-rules.js (warInfo, warPlans,
 * warRank, ...; gate ACTIVATE_WAR_BLOCK); this file only draws the battlefield and sends the burns the player picks. Every burn goes through
 * V2Rules.sendBlock (the same pre-sign check as the rest of the game) and then V2Wallet.send, whose signGate runs before the wallet window opens.
 * Every button shows its XCPETS cost (1 dander = 0.00000001 XCPETS) before anything is signed.
 * Big wallets: the player's own pets come from V2Own.ownerPets (one index per world); "enlist all" is one burn whatever the count; the pick list
 * shows the best 48 only; enemy Champions are the few ids the rules keep in w.war.cand (fetched with V2Split.ensurePet on a fast page).
 * Preview before the gate: war.html?preview=war fills in a made-up war so the page can be looked at. */
(function () {
  'use strict';
  var d = document, $ = function (id) { return d.getElementById(id); }, root = window;
  var LANDS = ["Heaven's Gate", 'Cloud Steps', 'Golden Fields', 'Holy Hill', "No Man's Land", 'Ash Hill', 'Burning Fields', 'Brimstone Steps', "Doom's Gate"];
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  var LINES = { first: ['I have watched every block since the first one, anon. Pick a side. The chain remembers.', 'Light or Doom. There is no third button. I checked.'],
    nosideL: ['No side is a side, anon. It’s just the losing one.'], enlist: ['Another soldier. The war thanks you.', 'Small pets win big wars. Ask Rome.'],
    clash: ['The Clash lands in {n} blocks. Feed your soldiers, anon. Hungry pets don’t march.'], won: ['The line moves. Somewhere, a Kek is furious.', 'Upset. I did not see that one coming. That is a lie, I see everything.'],
    duel: ['Two Keks. One block. No blinking.'], age: ['The gate falls. Write it in the chain.', 'An Age ends. The war does not.'], heal: ['The Light took one back from the grave.'], raise: ['The Doom does not let its dead rest.'] };
  var SEEN = 'xcpets-war-seen-age', FIRST = 'xcpets-war-first';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function roman(n) { return ROMAN[(n - 1) % ROMAN.length] + (n > ROMAN.length ? '+' : ''); }
  function pick(a, k) { return a[Math.abs(k | 0) % a.length]; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function n8(x) { x = Number(x) || 0; return (Math.round(x * 1e8) / 1e8).toFixed(8).replace(/0+$/, '').replace(/\.$/, ''); }
  function dander(x) { var n = Math.round((Number(x) || 0) * 1e8); return n + ' dander (' + n8(x) + ' XCPETS)'; }
  function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }

  /* ---------- TECHNOPEPE: 32x32 host sprite, 4 frames (port of holy-war-game/src/techno.py), crisp (alpha thresholded) ---------- */
  var HC = { K: '#0a120c', H: '#183420', h: '#2c603a', G: '#56a03c', g: '#3a7628', W: '#ffffff', w: '#beffc8', M: '#963428', m: '#cd6e46', R: '#102216', r: '#244a2e', L: '#96ff5a', l: '#50d232', E: '#142818' };
  function hostFrame(f) { var c = d.createElement('canvas'); c.width = c.height = 32; var x = c.getContext('2d'), bob = [0, -1, -1, 0][f];
    function poly(pts, col) { x.fillStyle = col; x.beginPath(); pts.forEach(function (p, i) { if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); x.fill(); }
    function ell(x0, y0, x1, y1, col) { x.fillStyle = col; x.beginPath(); x.ellipse((x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2, 0, 0, Math.PI * 2); x.fill(); }
    function rect(x0, y0, x1, y1, col) { x.fillStyle = col; x.fillRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1); }
    poly([[7, 32], [26, 32], [22, 17 + bob], [10, 17 + bob]], HC.R); poly([[14, 32], [19, 32], [17, 19 + bob], [15, 19 + bob]], HC.r);
    poly([[6, 24 + bob], [9, 6 + bob], [16, 1 + bob], [23, 6 + bob], [26, 24 + bob], [21, 22 + bob], [11, 22 + bob]], HC.H); poly([[9, 7 + bob], [16, 2 + bob], [15, 6 + bob], [11, 9 + bob]], HC.h);
    ell(9, 8 + bob, 23, 21 + bob, HC.E); ell(10, 10 + bob, 22, 21 + bob, HC.G); ell(10, 15 + bob, 22, 21 + bob, HC.g); rect(10, 15 + bob, 22, 16 + bob, HC.G);
    var ey = 13 + bob; [12, 17].forEach(function (ex) { rect(ex, ey, ex + 3, ey + 1, HC.W); if (f === 1 || f === 2) { rect(ex - 1, ey, ex - 1, ey, HC.w); rect(ex + 4, ey, ex + 4, ey, HC.w); } });
    rect(12, 18 + bob, 20, 18 + bob, HC.M); rect(13, 19 + bob, 19, 19 + bob, HC.m);
    var hx = 25, hy = 3 + bob + (f === 2 ? 1 : 0); rect(hx - 1, hy + 4, hx + 4, hy + 9, HC.l); [[hx - 1, 3], [hx + 1, 4], [hx + 3, 3], [hx + 5, 2]].forEach(function (q) { rect(q[0], hy + 4 - q[1], q[0], hy + 4, HC.L); });
    rect(hx + 4, hy + 6, hx + 5, hy + 7, HC.L); poly([[22, 22 + bob], [26, 13 + bob], [28, 13 + bob], [25, 24 + bob]], HC.H);
    var im = x.getImageData(0, 0, 32, 32), D = im.data, on = new Uint8Array(1024), i; for (i = 0; i < 1024; i++) { D[i * 4 + 3] = D[i * 4 + 3] > 110 ? 255 : 0; on[i] = D[i * 4 + 3] ? 1 : 0; }
    for (i = 0; i < 1024; i++) { if (on[i]) continue; var px = i % 32, py = (i / 32) | 0; if ((px > 0 && on[i - 1]) || (px < 31 && on[i + 1]) || (py > 0 && on[i - 32]) || (py < 31 && on[i + 32])) { D[i * 4] = 10; D[i * 4 + 1] = 18; D[i * 4 + 2] = 12; D[i * 4 + 3] = 255; } }
    x.putImageData(im, 0, 0); return c; }
  var HOST = null, hostT = null;
  function hostOn(cv) { if (!cv) return; if (!HOST) HOST = [0, 1, 2, 3].map(hostFrame); var x = cv.getContext('2d'), f = 0; x.imageSmoothingEnabled = false;
    var draw = function () { x.clearRect(0, 0, cv.width, cv.height); x.drawImage(HOST[f % 4], 0, 0, cv.width, cv.height); f++; }; draw();
    var reduced = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; if (!reduced) { if (cv._t) clearInterval(cv._t); cv._t = setInterval(function () { if (!d.body.contains(cv)) return clearInterval(cv._t); draw(); }, 260); } }

  /* ---------- war gear icons (the six pieces; pixel maps from the gear mockup) ---------- */
  var GP = { W: '#ffffff', w: '#f3e6c0', g: '#ffc93c', G: '#c98a00', Y: '#fff2a8', c: '#cfefff', R: '#e0182e', r: '#7a0a18', k: '#2a0a10', e: '#ff3030' };
  var GM = { L: { wings: ['...Wg', '..WWg', '.WWwg', '.WwWg', 'WWwWg', 'WwWg.', 'WwWg.', 'wWg..', 'wWg..', '.g...'], halo: ['.ggggggg.', 'gY.....Yg', '.ggggggg.'], sword: ['..c..', '.cWc.', '.cWc.', '.cWc.', '.cWc.', '.cWc.', '.cWc.', 'GgYgG', '..G..', '..g..'] },
    D: { wings: ['....e', '...kR', '..kRk', '.kRrk', 'kRRrk', 'kRrRk', 'kRkRk', 'kk.k.', 'k....', '.....'], horns: ['k.......k', 'Rk.....kR', 'RR.....RR', '.RR...RR.'], fork: ['R.R.R', 'R.R.R', 'RRRRR', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..'] } };
  function gearIcon(s, k, have) { var m = GM[s][k], c = d.createElement('canvas'), W = 12, H = 12; c.width = W; c.height = H; c.className = 'wr-gi' + (have ? '' : ' off'); var x = c.getContext('2d');
    var ox = Math.floor((W - m[0].length) / 2), oy = Math.floor((H - m.length) / 2); m.forEach(function (row, y) { for (var i = 0; i < row.length; i++) if (row[i] !== '.') { x.fillStyle = GP[row[i]]; x.fillRect(ox + i, oy + y, 1, 1); } }); return c; }

  /* ---------- style ---------- */
  function css() { if ($('wrCss')) return; var s = d.createElement('style'); s.id = 'wrCss'; s.textContent = [
    '.wr{--gold:#ffc93c;--doom:#e0182e;--ink:#0b0b10;--term:#96ff5a;color:#fafaf5;font-family:"Comic Neue",system-ui,sans-serif}',
    '.wr *{box-sizing:border-box}.wr h2,.wr h3{font-family:Bangers,Impact,sans-serif;letter-spacing:1px;margin:0}',
    '.wr-top{position:relative;display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center;padding:12px;border:3px solid #000;box-shadow:4px 4px 0 #000;background:linear-gradient(90deg,#4a3a10 0 50%,#4a0a14 50% 100%);overflow:hidden}',
    '.wr-top:after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.18) 0 1px,transparent 1px 3px);mix-blend-mode:multiply}',
    '.wr-host{width:96px;height:96px;image-rendering:pixelated;filter:drop-shadow(0 0 8px rgba(150,255,90,.7))}',
    '.wr-term{font:12px/1.5 "Press Start 2P",monospace;color:var(--term);background:#06100a;border:2px solid var(--term);border-radius:6px;padding:8px 10px;min-height:44px;text-shadow:0 0 6px rgba(150,255,90,.6)}',
    '.wr-term b{color:#fff}.wr-title{grid-column:1/-1;text-align:center}.wr-title h2{font-size:clamp(30px,7vw,54px);color:#fff4c0;text-shadow:3px 3px 0 #000,-2px 0 0 rgba(255,0,60,.6),2px 0 0 rgba(0,200,255,.6);animation:wrGl 4s steps(1) infinite}',
    '@keyframes wrGl{0%,92%{transform:none}93%{transform:translateX(3px) skewX(6deg)}95%{transform:translateX(-2px)}97%{transform:none}}',
    '.wr-age{font:13px "Press Start 2P",monospace;color:#fff;margin-top:4px}.wr-age i{color:var(--gold);font-style:normal}',
    '.wr-lands{display:grid;grid-template-columns:repeat(9,1fr);gap:3px;margin:12px 0 4px}',
    '.wr-land{font:8px/1.2 "Press Start 2P",monospace;text-align:center;padding:8px 2px;border:2px solid #000;min-height:42px;display:flex;align-items:center;justify-content:center;word-break:break-word}',
    '.wr-land.L{background:var(--gold);color:#2b1a00}.wr-land.D{background:var(--doom);color:#fff}.wr-land.F{background:repeating-linear-gradient(135deg,var(--gold) 0 6px,var(--doom) 6px 12px);color:#fff;text-shadow:1px 1px 0 #000;outline:3px solid #fff;animation:wrPulse 1s steps(2) infinite}',
    '@keyframes wrPulse{50%{outline-color:#96ff5a}}.wr-front{text-align:center;font:10px "Press Start 2P",monospace;color:#fff}',
    '.wr-sides{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.wr-side{border:3px solid #000;box-shadow:3px 3px 0 #000;padding:10px}',
    '.wr-side.L{background:linear-gradient(#5a4612,#2e2408)}.wr-side.D{background:linear-gradient(#5e0c18,#2a050b)}',
    '.wr-side h3{font-size:28px}.wr-side.L h3{color:var(--gold);text-shadow:2px 2px 0 #000}.wr-side.D h3{color:#ff5a6a;text-shadow:2px 2px 0 #000}',
    '.wr-big{font:18px "Press Start 2P",monospace;margin:6px 0}.wr-bar{height:14px;border:2px solid #000;background:#222;margin:4px 0}.wr-bar i{display:block;height:100%}',
    '.wr-ranks{font-size:14px;line-height:1.5}.wr-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}',
    '.wr-card{border:3px solid #fff;border-radius:10px;background:#0b0912;padding:10px}.wr-card h3{font-size:22px;color:#fff4c0}.wr-card p{margin:4px 0;font-size:14px}',
    '.wr-me{margin-top:12px;border:3px solid #000;box-shadow:4px 4px 0 #000;background:#14101f;padding:12px}.wr-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}',
    '.wr-btn{font:11px/1.4 "Press Start 2P",monospace;padding:10px 12px;border:3px solid #000;border-radius:8px;box-shadow:0 3px 0 #000;cursor:pointer;color:#111;background:#ddd;min-height:44px}',
    '.wr-btn.L{background:var(--gold)}.wr-btn.D{background:var(--doom);color:#fff}.wr-btn[disabled]{opacity:.5;cursor:not-allowed}.wr-btn small{display:block;font:11px "Comic Neue",sans-serif;font-weight:700}',
    '.wr-join{display:grid;grid-template-columns:1fr 1fr;gap:10px}.wr-join .wr-btn{font-size:14px;padding:16px 10px}',
    '.wr-pets{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:6px;margin-top:6px}',
    '.wr-pet{border:2px solid #000;background:#221a33;padding:4px;text-align:center;font-size:12px;cursor:pointer;border-radius:6px;position:relative}.wr-pet.on{outline:3px solid #96ff5a}.wr-pet canvas{width:56px;height:56px;image-rendering:pixelated;display:block;margin:0 auto}',
    '.wr-pet .rk{display:inline-block;font:8px "Press Start 2P",monospace;padding:2px 4px;border:1px solid #000;border-radius:4px;background:#fff;color:#000}.wr-pet .rk.champion{background:#ffc93c}.wr-pet .rk.hero,.wr-pet .rk.demon{background:#c9a8ff}',
    '.wr-gi{width:36px;height:36px;image-rendering:pixelated;border:2px solid #000;background:#2a2238;border-radius:6px}.wr-gi.off{opacity:.25;filter:grayscale(1)}',
    '.wr-log{font-size:14px;max-height:260px;overflow:auto;margin:6px 0 0;padding:0;list-style:none}.wr-log li{padding:4px 0;border-bottom:1px dashed #444}',
    '.wr-why{color:#ffb4b4;font-size:14px}.wr-fine{font-size:13px;opacity:.85}.wr-off{padding:10px;border:2px dashed #96ff5a;border-radius:8px;margin-top:10px;font-size:15px}',
    '#wrDlg{position:fixed;inset:0;z-index:100012;background:rgba(5,8,6,.88);display:flex;align-items:center;justify-content:center;padding:14px}',
    '#wrDlg .in{max-width:460px;width:100%;background:#0b0912;border:3px solid #96ff5a;border-radius:12px;padding:14px;box-shadow:6px 6px 0 #000}',
    '#wrDlg .amt{font:16px "Press Start 2P",monospace;color:#ffc93c;margin:8px 0}#wrDlg code{font-size:12px;word-break:break-all}',
    '#wrAge{position:fixed;inset:0;z-index:100013;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;text-align:center;cursor:pointer;background:#030806;color:#fff}',
    '#wrAge h2{font-family:Bangers,Impact,sans-serif;font-size:clamp(34px,9vw,72px);animation:wrIn .5s steps(5)}#wrAge.L h2{color:#ffc93c}#wrAge.D h2{color:#ff3040}@keyframes wrIn{from{transform:scale(3);opacity:0}}',
    '@media (max-width:640px){.wr-cards{grid-template-columns:1fr}.wr-land{font-size:6px;padding:6px 1px;min-height:36px}.wr-host{width:64px;height:64px}.wr-term{font-size:10px}.wr-side h3{font-size:22px}.wr-big{font-size:13px}}',
    '@media (prefers-reduced-motion:reduce){.wr-title h2,.wr-land.F,#wrAge h2{animation:none}}'].join(''); d.head.appendChild(s); }

  /* ---------- data ---------- */
  var ctx = null, lastKey = '', picked = {}, cache = { key: '', all: null, mine: null };
  function preview() { return /[?&]preview=war\b/.test(location.search); }
  function world() { var M = root.V2Mock; try { return M && M.world ? M.world() : null; } catch (e) { return null; } }
  function me() { var M = root.V2Mock; return (M && M.ME) || null; }
  function partial(w) { return !!(w && (w._view || w._split || w._fast)); }
  function myPets(w, a) { if (root.V2Own && V2Own.ownerPets) { try { return V2Own.ownerPets(w, a); } catch (e) { } } return (w.pets || []).filter(function (p) { return p.owner === a; }); }

  /* ---------- sending: the same pre-sign check as every burn, the cost shown, then V2Wallet.send (signGate inside) ---------- */
  function pendTags() { var M = root.V2Mock; try { return (M && M.myPending ? M.myPending(me()) : []).map(function (q) { return q.tag; }).filter(Boolean); } catch (e) { return []; } }
  function send(title, plans, line) { var V = root.V2Rules, w = world(), a = me(); if (preview() && !(V.warOn && V.warOn((w && w.tip || 0) + 1))) return dlg('<h3>Preview only</h3><p>The war is not open yet, so nothing can be signed. This is how the order will look: ' + esc(title) + ' \u00b7 ' + esc(dander(plans.reduce(function (t, p) { return t + Number(p.amount || 0); }, 0))) + '.</p>', null);
    if (!a) return dlg('<h3>Connect a wallet</h3><p>Every war order is a tiny burn you sign in your own wallet. Connect XCP Wallet (desktop Chrome) or open xcpets.fun in the Casa Tookan app.</p>', null);
    var pend = pendTags(), why = null; plans.forEach(function (p) { if (why) return; try { why = V.sendBlock(w, p, w.tip, { me: a, pending: pend }); } catch (e) { why = 'could not check this burn: ' + (e && e.message || e); } if (!why) pend.push(p.tag); });
    var tot = plans.reduce(function (t, p) { return t + Number(p.amount || 0); }, 0);
    dlg('<h3>' + esc(title) + '</h3><div class="amt">' + esc(dander(tot)) + '</div><p class="wr-fine">' + plans.length + ' burn' + (plans.length === 1 ? '' : 's') + ', each signed in your wallet, plus the Bitcoin fee. 1 dander = 0.00000001 XCPETS.</p>' +
      '<p>' + plans.map(function (p) { return '<code>' + esc(p.tag) + '</code> · ' + esc(n8(p.amount)); }).join('<br>') + '</p>' + (why ? '<p class="wr-why">Can’t send this: ' + esc(why) + '</p>' : ''),
      why ? null : function (box) { var i = 0; box.innerHTML = '<p>Opening your wallet…</p>';
        var next = function () { if (i >= plans.length) { box.innerHTML = '<h3>⚔️ Sent!</h3><p class="wr-term">' + esc(line || pick(LINES.enlist, Date.now() / 1000)) + '</p><p class="wr-fine">It counts once the next Bitcoin block confirms it (usually about 10 minutes). This page updates by itself.</p><div class="wr-row"><button class="wr-btn" data-x="close">OK</button></div>'; return; }
          var p = plans[i++]; root.V2Wallet.send({ tag: p.tag, amount: p.amount, label: p.label }, a).then(next, function (e) { box.innerHTML = '<h3>Not sent</h3><p class="wr-why">' + esc((e && e.message) || e || 'cancelled') + '</p><p class="wr-fine">' + (i - 1) + ' of ' + plans.length + ' burns went out. Nothing else was signed.</p><div class="wr-row"><button class="wr-btn" data-x="close">OK</button></div>'; }); };
        next(); }); }
  function dlg(html, onGo) { var old = $('wrDlg'); if (old) old.remove(); var o = d.createElement('div'); o.id = 'wrDlg'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="in">' + html + '<div class="wr-row">' + (onGo ? '<button class="wr-btn L" data-x="go">✍️ Sign &amp; burn</button>' : '') + '<button class="wr-btn" data-x="close">' + (onGo ? 'Cancel' : 'Close') + '</button></div></div>'; d.body.appendChild(o);
    o.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b && e.target === o) return o.remove(); if (!b) return; if (b.getAttribute('data-x') === 'close') return o.remove(); if (b.getAttribute('data-x') === 'go' && onGo) onGo(o.querySelector('.in')); }); }

  /* ---------- the page ---------- */
  function petTile(w, p, side, on) { var V = root.V2Rules, R = root.V2Rules && V.warRank ? V.warRank(w, p, side) : { k: 'soldier', label: 'Soldier', n: 1 }, nm = p.name || ('Pet #' + p.id);
    return '<div class="wr-pet' + (on ? ' on' : '') + '" data-pet="' + p.id + '" role="button" tabindex="0" aria-pressed="' + (on ? 'true' : 'false') + '"><canvas width="32" height="32" data-cv="' + p.id + '" aria-hidden="true"></canvas><div>' + esc(nm.length > 12 ? nm.slice(0, 11) + '…' : nm) + '</div><span class="rk ' + R.k + '">' + esc(R.label) + ' x' + R.n + '</span></div>'; }
  function drawPets(w, box) { var R = root.V2Render; if (!R || !R.petFrames) return; Array.prototype.forEach.call(box.querySelectorAll('canvas[data-cv]'), function (c) { var p = w.byId[+c.getAttribute('data-cv')]; if (!p) return; try { var fr = R.petFrames(p, w); if (fr && fr.length) (R.animate || R.paint)(c, R.animate ? fr : fr[0]); } catch (e) { } }); }
  function paint() { var V = root.V2Rules, el = $('war'); if (!el || !V) return; css(); var w = world(), a = me();
    if (!w || !V.warInfo) { el.innerHTML = '<p class="small muted">Reading the chain…</p>'; return; }
    var nb = (w.tip || 0) + 1, I = V.warInfo(w, a, nb), on = I.on || preview(), key = w.tip + '|' + a + '|' + JSON.stringify(Object.keys(picked));
    if (key === lastKey && el.firstChild) return; lastKey = key;
    var A = I.army || { L: { n: 0, pets: 0, wallets: {}, ranks: {} }, D: { n: 0, pets: 0, wallets: {}, ranks: {} } }, lc = I.clashes[I.clashes.length - 1], part = partial(w) && lc;
    var nL = part ? lc.L : A.L.n, nD = part ? lc.D : A.D.n, tot = nL + nD, pL = tot ? Math.round(V.warOddsL(nL, nD) / 100) : 50, sL = tot ? Math.round(nL * 100 / tot) : 50, inN = Math.max(0, I.nextClash - nb + 1), mine = I.me && I.me.side;
    var hostLine = !on ? 'The war is coming, anon. ' + (I.gate ? 'The gates open at block <b>' + I.gate + '</b>.' : 'The gates open soon.') : !mine ? pick(LINES.first, w.tip) : pick(LINES.clash, w.tip).replace('{n}', inN);
    var lands = LANDS.map(function (nm, i) { var c = i < I.line ? 'L' : i > I.line ? 'D' : 'F'; return '<div class="wr-land ' + c + '" title="' + esc(nm) + '">' + esc(nm) + '</div>'; }).join('');
    function side(s) { var X = A[s], wallets = Object.keys(X.wallets || {}).length, rk = Object.keys(X.ranks || {}).map(function (k) { return X.ranks[k] + ' ' + V.WAR.RANK_LABEL[k] + (X.ranks[k] === 1 ? '' : 's'); }).join(' · ');
      return '<div class="wr-side ' + s + '"><h3>THE ' + (s === 'L' ? 'LIGHT' : 'DOOM') + '</h3><div class="small">' + (s === 'L' ? 'Star-Lord Kek fell from the stars' : 'Lord Kek rose from the first sand') + '</div>' +
        '<div class="wr-big">' + (s === 'L' ? nL : nD).toLocaleString('en-US') + ' <small style="font-size:10px">soldiers</small></div><div class="wr-bar"><i style="width:' + (s === 'L' ? sL : 100 - sL) + '%;background:' + (s === 'L' ? '#ffc93c' : '#e0182e') + '"></i></div>' +
        '<div class="wr-ranks">' + (part ? 'at the last Clash' : X.pets.toLocaleString('en-US') + ' pets · ' + wallets + ' wallet' + (wallets === 1 ? '' : 's') + (rk ? '<br>' + esc(rk) : '')) + '<br>Ages won: <b>' + ((I.won || {})[s] || 0) + '</b></div></div>'; }
    var duelTxt = !on ? 'opens with the war' : I.duelToday && mine && I.duelToday[mine] ? 'the ' + (mine === 'L' ? 'Light' : 'Doom') + ' already dueled today' : 'one per side each game day';
    var h = '<section class="wr">' +
      '<div class="wr-top"><canvas class="wr-host" id="wrHost" width="96" height="96" role="img" aria-label="TECHNOPEPE, a hooded wizard Pepe with glowing white eyes and a raised green hand"></canvas><div class="wr-term" id="wrTerm">TECHNOPEPE: ' + hostLine + '</div>' +
      '<div class="wr-title"><h2>THE ETERNAL WAR</h2><div class="wr-age">AGE ' + roman(I.age) + ' · <i>' + esc(I.ageName.toUpperCase()) + '</i></div></div></div>' +
      '<div class="wr-lands" role="img" aria-label="The front line is at ' + esc(LANDS[I.line]) + ', land ' + (I.line + 1) + ' of 9">' + lands + '</div><div class="wr-front">▲ FRONT LINE: ' + esc(LANDS[I.line].toUpperCase()) + ' · the Light needs ' + (8 - I.line) + ' land' + (8 - I.line === 1 ? '' : 's') + ', the Doom ' + I.line + '</div>' +
      '<div class="wr-sides">' + side('L') + side('D') + '</div>' +
      '<div class="wr-cards"><div class="wr-card"><h3>⚔️ DAILY CLASH</h3><p><b>' + (on ? 'in ' + inN + ' block' + (inN === 1 ? '' : 's') : 'not yet') + '</b></p><p>Odds = army size, capped at 75/25: Light ' + pL + '% · Doom ' + (100 - pL) + '%. The winner takes a land and every wallet on that side gets 1 Pantry meal.</p></div>' +
      '<div class="wr-card"><h3>🥊 CHAMPION DUEL</h3><p><b>' + esc(duelTxt) + '</b></p><p>Champion vs Champion, fought in one block. The winner pushes the line 3 lands. Costs 1 dander.</p></div>' +
      '<div class="wr-card"><h3>🛡️ YOUR ARMY</h3>' + (I.me && mine ? '<p><b>' + I.me.enlisted.toLocaleString('en-US') + ' enlisted</b> · counts as ' + (I.me.army || 0).toLocaleString('en-US') + ' soldiers</p><p>' + I.me.meals + ' Pantry meal' + (I.me.meals === 1 ? '' : 's') + ' won' + (I.me.next ? ' · switching to the ' + (I.me.next === 'L' ? 'Light' : 'Doom') + ' next Age' : '') + '</p>' : '<p>' + (a ? 'No side yet.' : 'Connect a wallet to fight.') + '</p>') + '</div></div>' +
      '<div class="wr-me" id="wrMe"></div>' +
      '<div class="wr-me"><h3>📜 WAR CHRONICLE</h3><ul class="wr-log">' + chronicle(I) + '</ul></div>' +
      '<div class="wr-me"><h3>HOW THE WAR WORKS</h3><p class="wr-fine">One side per wallet, picked for free with your first order. Each pet you enlist costs <b>1 dander</b> (0.00000001 XCPETS) and counts by its rank. You can switch sides once per Age; it happens when the next Age begins and your pets follow you.</p>' +
      '<p class="wr-fine"><b>Light:</b> Star-Lord Kek = Champion x25 (duels) · Gods, healed pets, seated Mythic Gods, God-borns, Seraphs = Hero x5. <b>Doom:</b> Lord Kek and Fallen Gods = Champion x25 (duel) · Demons (Mythic zombies) x10 · Demon-borns and zombies x5. Every other living pet = Soldier x1. Enlisted pets must stay alive and yours to count.</p>' +
      '<p class="wr-fine">Every game day one <b>Clash</b> is rolled from the block hash: the bigger army has the better odds, but never more than <b>75%</b>, so the smaller side always has a real shot. The winner moves the front 1 land; a Champion Duel moves it 3.</p>' +
      '<p class="wr-fine">A God falls when it loses its Pantheon seat, or when its owner pledges it to the Doom: red eyes, a cracked black halo, horns. Each Age the Light wins, it redeems one Fallen God and heals one Light zombie into a God. Each Age the Doom wins, one Doom grave rises as a zombie. Then the line goes back to No Man’s Land and the next Age begins. Forever.</p>' +
      '<p class="wr-fine"><b>War gear</b> drops only here: Light = Angel Wings, Golden Halo, Sword of Light; Doom = Demon Wings, Demon Horns, Doom Pitchfork. A full set of your side gives your Champions +4 per hit in duels. It never changes normal fights.</p></div></section>';
    el.innerHTML = h; hostOn($('wrHost')); myPanel(w, a, I, on); ageScene(I);
  }
  function chronicle(I) { var ev = [];
    (I.ages || []).forEach(function (g) { ev.push({ b: g.block, t: '🏆 The ' + (g.winner === 'L' ? 'Light' : 'Doom') + ' won Age ' + roman(g.n) + ' (' + esc(g.name) + ')' + (g.healed ? ' · #' + g.healed + ' healed into a God' : '') + (g.redeemed ? ' · #' + g.redeemed + ' redeemed' : '') + (g.raised ? ' · #' + g.raised + ' rose as a zombie' : '') }); });
    (I.clashes || []).forEach(function (c) { ev.push({ b: c.block, t: '⚔️ Clash: the ' + (c.win === 'L' ? 'Light' : 'Doom') + ' won (' + c.L + ' vs ' + c.D + ')' + (c.drop ? ' · ' + esc(root.V2Rules.WAR.GEAR[c.drop.side][c.drop.k]) + ' dropped' : '') }); });
    (I.duels || []).forEach(function (u) { ev.push({ b: u.block, t: '🥊 Duel: #' + u.a + ' vs #' + u.b + ', #' + u.winPet + ' won for the ' + (u.win === 'L' ? 'Light' : 'Doom') }); });
    ev.sort(function (x, y) { return y.b - x.b; }); return ev.length ? ev.slice(0, 30).map(function (e) { return '<li><span class="wr-fine">' + e.b + '</span> ' + e.t + '</li>'; }).join('') : '<li>Nothing yet. The first Clash comes at the next game day.</li>'; }
  function myPanel(w, a, I, on) { var V = root.V2Rules, box = $('wrMe'); if (!box) return; var mine = I.me && I.me.side;
    if (!on) { box.innerHTML = '<h3>🔒 THE GATES ARE CLOSED</h3><div class="wr-off">The Eternal War opens at ' + (I.gate ? 'block <b>' + I.gate + '</b>' : 'a block set soon') + '. Nothing here can be signed before then.</div>'; return; }
    if (!a) { box.innerHTML = '<h3>PICK A SIDE</h3><p>Connect a wallet to join the war. Picking a side is free.</p>'; return; }
    if (!mine) { var aL = V.warPlans(w, 'all', { side: 'L', me: a }, (w.tip || 0) + 1)[0], aD = V.warPlans(w, 'all', { side: 'D', me: a }, (w.tip || 0) + 1)[0];
      box.innerHTML = '<h3>PICK A SIDE (one per wallet)</h3><p class="wr-fine">Joining is free with your first order. Enlisting costs 1 dander per pet. You can switch once per Age.</p><div class="wr-join">' +
        '<button class="wr-btn L" data-go="joinL">😇 JOIN THE LIGHT<small>enlist all ' + aL.n + ' pets · ' + esc(dander(aL.amount)) + '</small></button>' +
        '<button class="wr-btn D" data-go="joinD">😈 JOIN THE DOOM<small>enlist all ' + aD.n + ' pets · ' + esc(dander(aD.amount)) + '</small></button></div>';
      box.onclick = function (e) { var b = e.target.closest('[data-go]'); if (!b) return; var s = b.getAttribute('data-go') === 'joinL' ? 'L' : 'D', P = s === 'L' ? aL : aD; send('Join the ' + (s === 'L' ? 'Light' : 'Doom') + ' and enlist ' + P.n + ' pets', [P], pick(LINES.enlist, P.n)); };
      return; }
    var nb = (w.tip || 0) + 1, ck = w.tip + '|' + a; if (cache.key !== ck) { cache.key = ck; cache.all = V.warAllIds(w, a, mine, nb); }
    var free = cache.all, kit = (I.me && I.me.kit) || { L: {}, D: {} }, set = V.WAR.SET[mine];
    var tiles = free.slice(0, 48).map(function (id) { return w.byId[id]; }).filter(Boolean), nPick = Object.keys(picked).filter(function (k) { return picked[k]; }).length;
    var champs = myPets(w, a).filter(function (p) { return V.warFit(w, p, a, nb) && w.war && w.war.at[p.id] === a && V.warRank(w, p, mine).champ; });
    var gods = mine === 'D' ? myPets(w, a).filter(function (p) { return p.mythicGod && V.warFit(w, p, a, nb) && !V.warFallen(w, p); }) : [];
    var h = '<h3>' + (mine === 'L' ? '😇 YOU FIGHT FOR THE LIGHT' : '😈 YOU FIGHT FOR THE DOOM') + '</h3>' +
      '<div class="wr-row"><b>War gear:</b> <span id="wrKit"></span>' + (I.me.fullSet ? ' <b style="color:#96ff5a">FULL SET: +4 per hit in duels</b>' : ' <span class="wr-fine">drops for Clash and duel winners</span>') + '</div>' +
      '<h3 style="margin-top:10px">🛡️ ENLIST</h3>' + (free.length ? '<div class="wr-row"><button class="wr-btn ' + mine + '" data-go="all">ENLIST ALL ' + free.length.toLocaleString('en-US') + '<small>' + esc(dander(free.length * V.WAR.COST)) + ', one burn</small></button>' +
        (nPick ? '<button class="wr-btn" data-go="pick">ENLIST PICKED (' + nPick + ')<small>' + esc(dander(nPick * V.WAR.COST)) + '</small></button>' : '') + '</div><p class="wr-fine">Best ranks first' + (free.length > 48 ? ' (showing 48 of ' + free.length.toLocaleString('en-US') + ')' : '') + '. Tap pets to pick them.</p><div class="wr-pets" id="wrPick">' + tiles.map(function (p) { return petTile(w, p, mine, !!picked[p.id]); }).join('') + '</div>' : '<p class="wr-fine">Every pet of yours that can fight is enlisted. New pets can join any time.</p>') +
      '<h3 style="margin-top:10px">🥊 CHAMPION DUEL</h3>' + (champs.length ? '<p class="wr-fine">Your Champions: ' + champs.slice(0, 6).map(function (p) { return '#' + p.id; }).join(', ') + '. Pick an enemy Champion below.</p><div class="wr-pets" id="wrFoes"><p class="wr-fine">Looking for enemy Champions…</p></div>' : '<p class="wr-fine">You need an enlisted Champion (' + (mine === 'L' ? 'Star-Lord Kek' : 'Lord Kek or a Fallen God') + ') to duel.</p>') +
      (gods.length ? '<h3 style="margin-top:10px">😈 PLEDGE A GOD TO THE DOOM</h3><p class="wr-fine">It becomes a Fallen God: a Doom Champion x25 that can duel, with red eyes, a cracked black halo and horns. The Light can redeem it if it wins an Age. 1 dander.</p><div class="wr-row">' + gods.slice(0, 8).map(function (p) { return '<button class="wr-btn D" data-pledge="' + p.id + '">PLEDGE #' + p.id + '<small>1 dander</small></button>'; }).join('') + '</div>' : '') +
      '<h3 style="margin-top:10px">🔄 SWITCH SIDES</h3>' + (I.me.next ? '<p class="wr-fine">You switch to the ' + (I.me.next === 'L' ? 'Light' : 'Doom') + ' when Age ' + roman(I.age + 1) + ' begins.</p>' : '<div class="wr-row"><button class="wr-btn" data-go="switch">SWITCH NEXT AGE<small>1 dander · once per Age · your pets follow</small></button></div>');
    box.innerHTML = h; var kb = $('wrKit'); set.forEach(function (k) { var c = gearIcon(mine, k, (kit[mine] || {})[k] > 0); c.title = V.WAR.GEAR[mine][k] + ((kit[mine] || {})[k] > 0 ? ' x' + kit[mine][k] : ' (not found yet)'); kb.appendChild(c); });
    var pk = $('wrPick'); if (pk) drawPets(w, pk);
    box.onclick = function (e) { var t = e.target.closest('[data-pet]'), b = e.target.closest('[data-go]'), pl = e.target.closest('[data-pledge]'), foe = e.target.closest('[data-foe]');
      if (t && t.closest('#wrPick')) { var id = +t.getAttribute('data-pet'); picked[id] = !picked[id]; lastKey = ''; paint(); return; }
      if (foe) { var my = champs[0], fid = +foe.getAttribute('data-foe'); if (champs.length > 1) { var sel = $('wrMine'); if (sel) my = w.byId[+sel.value] || my; } return send('Champion Duel: #' + my.id + ' vs #' + fid, V.warPlans(w, 'duel', { mine: my.id, theirs: fid }, nb), pick(LINES.duel, fid)); }
      if (pl) return send('Pledge #' + pl.getAttribute('data-pledge') + ' to the Doom', V.warPlans(w, 'pledge', { god: +pl.getAttribute('data-pledge') }, nb), 'Every throne has a trapdoor, anon.');
      if (!b) return; var g = b.getAttribute('data-go');
      if (g === 'all') return send('Enlist all ' + free.length + ' pets', V.warPlans(w, 'all', { side: mine, me: a }, nb));
      if (g === 'pick') { var ids = Object.keys(picked).filter(function (k) { return picked[k] && free.indexOf(+k) >= 0; }).map(Number); picked = {}; return send('Enlist ' + ids.length + ' pets', V.warPlans(w, 'enlist', { side: mine, ids: ids }, nb)); }
      if (g === 'switch') return send('Switch sides when the next Age begins', V.warPlans(w, 'switch', {}, nb), 'A traitor? No. A strategist. The chain does not judge, anon.'); };
    if (champs.length) foes(w, a, mine, champs, nb); }
  function foes(w, a, mine, champs, nb) { var V = root.V2Rules, W = w.war || {}, so = mine === 'L' ? 'D' : 'L', ids = Object.keys(W.cand || {}).filter(function (id) { return W.side[W.cand[id]] === so; }).map(Number).slice(0, 60);
    var S = root.V2Split, need = ids.filter(function (id) { return !w.byId[id]; }), go = function () { var el = $('wrFoes'); if (!el) return; var ww = world() || w;
      var L = ids.map(function (id) { return ww.byId[id]; }).filter(function (p) { return p && W.at[p.id] === p.owner && W.side[p.owner] === so && V.warFit(ww, p, p.owner, nb) && V.warRank(ww, p, so).champ; });
      el.innerHTML = (champs.length > 1 ? '<div class="wr-row" style="grid-column:1/-1">Fight with <select id="wrMine">' + champs.map(function (p) { return '<option value="' + p.id + '">#' + p.id + ' ' + esc(p.name || '') + '</option>'; }).join('') + '</select></div>' : '') +
        (L.length ? L.map(function (p) { return petTile(ww, p, so, false).replace('data-pet=', 'data-foe=').replace('</span></div>', '</span><div class="wr-fine">DUEL · 1 dander</div></div>'); }).join('') : '<p class="wr-fine">No enemy Champion is enlisted yet.</p>');
      Array.prototype.forEach.call(el.querySelectorAll('[data-foe] canvas'), function (c) { c.setAttribute('data-cv', c.closest('[data-foe]').getAttribute('data-foe')); }); drawPets(ww, el); };
    if (need.length && S && S.ensurePet) Promise.all(need.map(function (id) { return S.ensurePet(id).catch(function () { return null; }); })).then(go); else go(); }
  /* the Age cutscene: once per browser for each Age won since the last visit */
  function ageScene(I) { var g = (I.ages || [])[(I.ages || []).length - 1]; if (!g) return; var seen = +(lsGet(SEEN) || 0); if (seen >= g.n) return; lsSet(SEEN, String(g.n)); if ($('wrAge')) return;
    var o = d.createElement('div'); o.id = 'wrAge'; o.className = g.winner; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Age won');
    o.innerHTML = '<canvas class="wr-host" id="wrAgeHost" width="96" height="96" aria-hidden="true"></canvas><h2>THE ' + (g.winner === 'L' ? 'LIGHT' : 'DOOM') + ' WINS AGE ' + roman(g.n) + '</h2><div class="wr-term">TECHNOPEPE: ' + esc(pick(LINES.age, g.block)) +
      (g.healed ? '<br>' + esc(LINES.heal[0]) + ' #' + g.healed : '') + (g.raised ? '<br>' + esc(LINES.raise[0]) + ' #' + g.raised : '') + '</div><div class="wr-age">AGE ' + roman(g.n + 1) + ' · <i>' + esc(root.V2Rules.warAgeName(g.n + 1).toUpperCase()) + '</i> BEGINS</div><p class="wr-fine">tap to continue</p>';
    d.body.appendChild(o); hostOn($('wrAgeHost')); o.addEventListener('click', function () { o.remove(); }); }
  function start() { css(); paint(); setInterval(function () { var w = world(); if (w && w.tip + '|' + me() !== lastKey.split('|').slice(0, 2).join('|')) { lastKey = ''; paint(); } }, 5000); }
  root.V2War = { paint: paint, LANDS: LANDS, _hostFrame: hostFrame };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})();
