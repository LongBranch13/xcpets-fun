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
    '.wr-btn.L{background:var(--gold)}.wr-btn.D{background:var(--doom);color:#fff}.wr-btn.X{background:#120304;color:#ff6b6b;border-color:#ff4d4d}.wr-btn[disabled]{opacity:.5;cursor:not-allowed}.wr-btn small{display:block;font:11px "Comic Neue",sans-serif;font-weight:700}',
    '.wr-join{display:grid;grid-template-columns:1fr 1fr;gap:10px}.wr-join .wr-btn{font-size:14px;padding:16px 10px}',
    '.wr-pets{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:6px;margin-top:6px}',
    '.wr-pet{border:2px solid #000;background:#221a33;padding:4px;text-align:center;font-size:12px;cursor:pointer;border-radius:6px;position:relative}.wr-pet.on{outline:3px solid #96ff5a}.wr-pet canvas{width:56px;height:56px;image-rendering:pixelated;display:block;margin:0 auto}',
    '.wr-pet .rk{display:inline-block;max-width:100%;box-sizing:border-box;font:6px/1.5 "Press Start 2P",monospace;padding:2px 3px;border:1px solid #000;border-radius:4px;background:#fff;color:#000}.wr-pet .rk.champion{background:#ffc93c}.wr-pet .rk.veteran{background:#96ff5a}.wr-pet .rk.hero,.wr-pet .rk.demon{background:#c9a8ff}.wr-pet .rk.archangel{background:#fff6b0}.wr-pet .rk.butcher{background:#ff8f8f}.wr-pet{position:relative}.wr-wd{position:absolute;top:2px;left:4px;font-size:14px}',
    '.wr-gi{width:36px;height:36px;image-rendering:pixelated;border:2px solid #000;background:#2a2238;border-radius:6px}.wr-gi.off{opacity:.25;filter:grayscale(1)}',
    '.wr-log{font-size:14px;max-height:260px;overflow:auto;margin:6px 0 0;padding:0;list-style:none}.wr-log li{padding:4px 0;border-bottom:1px dashed #444}',
    '.wr-why{color:#ffb4b4;font-size:14px}.wr-fine{font-size:13px;opacity:.85}.wr-off{padding:10px;border:2px dashed #96ff5a;border-radius:8px;margin-top:10px;font-size:15px}',
    '#wrDlg{position:fixed;inset:0;z-index:100012;background:rgba(5,8,6,.88);display:flex;align-items:center;justify-content:center;padding:14px}',
    '#wrDlg .in{max-width:460px;width:100%;background:#0b0912;border:3px solid #96ff5a;border-radius:12px;padding:14px;box-shadow:6px 6px 0 #000}',
    '.wr-death{border:2px solid #ff4d4d;background:#2a0708;border-radius:8px;padding:8px;margin:8px 0;color:#ffd6d6}.wr-death b{color:#ff6b6b}.wr-death label{display:block;margin-top:6px;font-weight:700;cursor:pointer}.wr-death.shake{animation:wrShake .3s}@keyframes wrShake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}',
    '.wr-ecl{margin:8px 0;padding:8px 10px;border:2px solid #000;border-radius:8px;font-weight:700;box-shadow:3px 3px 0 #000}.wr-ecl.L{background:radial-gradient(circle at 12% 50%,#fff6b0,#ffc93c 30%,#3a2a00);color:#1a1200}.wr-ecl.D{background:radial-gradient(circle at 12% 50%,#ff6b6b,#7a0a14 35%,#0b0306);color:#ffd6d6}',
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
  function send(title, plans, line, death) { var V = root.V2Rules, w = world(), a = me(); if (preview() && !(V.warOn && V.warOn((w && w.tip || 0) + 1))) return dlg('<h3>Preview only</h3><p>The war is not open yet, so nothing can be signed. This is how the order will look: ' + esc(title) + ' \u00b7 ' + esc(dander(plans.reduce(function (t, p) { return t + Number(p.amount || 0); }, 0))) + '.</p>', null);
    if (!a) return dlg('<h3>Connect a wallet</h3><p>Every war order is a tiny burn you sign in your own wallet. Connect XCP Wallet (desktop Chrome) or open xcpets.fun in the Casa Tookan app.</p>', null);
    var pend = pendTags(), why = null; plans.forEach(function (p) { if (why) return; try { why = V.sendBlock(w, p, w.tip, { me: a, pending: pend }); } catch (e) { why = 'could not check this burn: ' + (e && e.message || e); } if (!why) pend.push(p.tag); });
    var tot = plans.reduce(function (t, p) { return t + Number(p.amount || 0); }, 0);
    dlg('<h3>' + esc(title) + '</h3><div class="amt">' + esc(dander(tot)) + '</div><p class="wr-fine">' + plans.length + ' burn' + (plans.length === 1 ? '' : 's') + ', each signed in your wallet, plus the Bitcoin fee. 1 dander = 0.00000001 XCPETS.</p>' +
      (death && !why ? '<div class="wr-death"><b>☠️ THESE PETS CAN DIE</b><p>' + death.map(function (p) { return '#' + p.id + (p.name ? ' ' + esc(p.name) : ''); }).join(', ') + '</p><p>When their side loses a Clash, ' + V.WAR.KILL_PCT + '% of the death line falls (at least 1, at most ' + V.WAR.KILL_MAX + '). A fallen pet is dead: a grave in the Cemetery that you would have to raise or resurrect. The enemy gets Gear Dust for each kill. A death can’t be undone. To take a pet off the line, send it home before the Clash.</p><label><input type="checkbox" id="wrDeathOk"> I understand these pets can die</label></div>' : '') +
      '<p>' + plans.map(function (p) { return '<code>' + esc(p.tag) + '</code> · ' + esc(n8(p.amount)); }).join('<br>') + '</p>' + (why ? '<p class="wr-why">Can’t send this: ' + esc(why) + '</p>' : ''),
      why ? null : function (box) { if (death && !(box.querySelector('#wrDeathOk') || {}).checked) { var lb = box.querySelector('.wr-death'); if (lb) lb.classList.add('shake'); return; } var i = 0; box.innerHTML = '<p>Opening your wallet…</p>';
        var next = function () { if (i >= plans.length) { box.innerHTML = '<h3>⚔️ Sent!</h3><p class="wr-term">' + esc(line || pick(LINES.enlist, Date.now() / 1000)) + '</p><p class="wr-fine">It counts once the next Bitcoin block confirms it (usually about 10 minutes). This page updates by itself.</p><div class="wr-row"><button class="wr-btn" data-x="close">OK</button></div>'; return; }
          var p = plans[i++]; root.V2Wallet.send({ tag: p.tag, amount: p.amount, label: p.label }, a).then(next, function (e) { box.innerHTML = '<h3>Not sent</h3><p class="wr-why">' + esc((e && e.message) || e || 'cancelled') + '</p><p class="wr-fine">' + (i - 1) + ' of ' + plans.length + ' burns went out. Nothing else was signed.</p><div class="wr-row"><button class="wr-btn" data-x="close">OK</button></div>'; }); };
        next(); }); }
  function dlg(html, onGo) { var old = $('wrDlg'); if (old) old.remove(); var o = d.createElement('div'); o.id = 'wrDlg'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.innerHTML = '<div class="in">' + html + '<div class="wr-row">' + (onGo ? '<button class="wr-btn L" data-x="go">✍️ Sign &amp; burn</button>' : '') + '<button class="wr-btn" data-x="close">' + (onGo ? 'Cancel' : 'Close') + '</button></div></div>'; d.body.appendChild(o);
    o.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b && e.target === o) return o.remove(); if (!b) return; if (b.getAttribute('data-x') === 'close') return o.remove(); if (b.getAttribute('data-x') === 'go' && onGo) onGo(o.querySelector('.in')); }); }

  /* ---------- the page ---------- */
  function petTile(w, p, on) { var V = root.V2Rules, R = root.V2Rules && V.warRank ? V.warRank(w, p) : { k: 'soldier', label: 'Soldier', n: 1 }, nm = p.name || ('Pet #' + p.id);
    return '<div class="wr-pet' + (on ? ' on' : '') + '" data-pet="' + p.id + '" role="button" tabindex="0" aria-pressed="' + (on ? 'true' : 'false') + '"><canvas width="32" height="32" data-cv="' + p.id + '" aria-hidden="true"></canvas><div>' + esc(nm.length > 12 ? nm.slice(0, 11) + '…' : nm) + '</div>' + (WEIRD_ICON[(root.V2Rules.warWeird && V2Rules.warWeird(p)) || ''] ? '<span class="wr-wd" title="weird war power">' + WEIRD_ICON[V2Rules.warWeird(p)] + '</span>' : '') + '<span class="rk ' + R.k + '">' + esc(rkName(R.k, R.label, V && V.warSideOf ? V.warSideOf(w, p, (w.tip || 0) + 1) : null)) + '<br>x' + R.n + '</span></div>'; }
  function drawPets(w, box) { var R = root.V2Render; if (!R || !R.petFrames) return; Array.prototype.forEach.call(box.querySelectorAll('canvas[data-cv]'), function (c) { var p = w.byId[+c.getAttribute('data-cv')]; if (!p) return; try { var fr = R.petFrames(p, w); if (fr && fr.length) (R.animate || R.paint)(c, R.animate ? fr : fr[0]); } catch (e) { } }); }
  function paint() { var V = root.V2Rules, el = $('war'); if (!el || !V) return; css(); var w = world(), a = me();
    if (!w || !V.warInfo) { el.innerHTML = '<p class="small muted">Reading the chain…</p>'; return; }
    var nb = (w.tip || 0) + 1, I = V.warInfo(w, a, nb), on = I.on || preview(), key = w.tip + '|' + a + '|' + JSON.stringify(Object.keys(picked));
    if (key === lastKey && el.firstChild) return; lastKey = key;
    var A = I.army || { L: { n: 0, pets: 0, wallets: {}, ranks: {} }, D: { n: 0, pets: 0, wallets: {}, ranks: {} } }, lc = I.clashes[I.clashes.length - 1], part = partial(w) && lc;
    var nL = part ? lc.L : A.L.n, nD = part ? lc.D : A.D.n, tot = nL + nD, pL = tot ? Math.round(V.warOddsL(nL, nD) / 100) : 50, sL = tot ? Math.round(nL * 100 / tot) : 50, inN = Math.max(0, I.nextClash - nb + 1), mine = I.me && I.me.joined;
    var hostLine = !on ? 'The war is coming, anon. ' + (I.gate ? 'The gates open at block <b>' + I.gate + '</b>.' : 'The gates open soon.') : !mine ? pick(LINES.first, w.tip) : pick(LINES.clash, w.tip).replace('{n}', inN);
    var lands = LANDS.map(function (nm, i) { var c = i < I.line ? 'L' : i > I.line ? 'D' : 'F'; return '<div class="wr-land ' + c + '" title="' + esc(nm) + '">' + esc(nm) + '</div>'; }).join('');
    function side(s) { var X = A[s], wallets = Object.keys(X.wallets || {}).length, rk = Object.keys(X.ranks || {}).map(function (k) { return X.ranks[k] + ' ' + plural(rkName(k, V.WAR.RANK_LABEL[k], s), X.ranks[k]); }).join(' · ');
      return '<div class="wr-side ' + s + '"><h3>THE ' + (s === 'L' ? 'LIGHT' : 'DOOM') + '</h3><div class="small">' + (s === 'L' ? 'Star-Lord Kek fell from the stars' : 'Lord Kek rose from the first sand') + '</div>' +
        '<div class="wr-big">' + (s === 'L' ? nL : nD).toLocaleString('en-US') + ' <small style="font-size:10px">soldiers</small></div><div class="wr-bar"><i style="width:' + (s === 'L' ? sL : 100 - sL) + '%;background:' + (s === 'L' ? '#ffc93c' : '#e0182e') + '"></i></div>' +
        '<div class="wr-ranks">' + (part ? 'at the last Clash' : X.pets.toLocaleString('en-US') + ' pets · ' + wallets + ' wallet' + (wallets === 1 ? '' : 's') + (rk ? '<br>' + esc(rk) : '')) + '<br>Ages won: <b>' + ((I.won || {})[s] || 0) + '</b></div></div>'; }
    var duelTxt = !on ? 'opens with the war' : I.duelToday && I.duelToday.L && I.duelToday.D ? 'both sides dueled today' : I.duelToday && (I.duelToday.L || I.duelToday.D) ? 'the ' + (I.duelToday.L ? 'Light' : 'Doom') + ' already dueled today' : 'one per side each game day';
    var h = '<section class="wr">' +
      '<div class="wr-top"><canvas class="wr-host" id="wrHost" width="96" height="96" role="img" aria-label="TECHNOPEPE, a hooded wizard Pepe with glowing white eyes and a raised green hand"></canvas><div class="wr-term" id="wrTerm">TECHNOPEPE: ' + hostLine + '</div>' +
      '<div class="wr-title"><h2>THE ETERNAL WAR</h2><div class="wr-age">AGE ' + roman(I.age) + ' · <i>' + esc(I.ageName.toUpperCase()) + '</i></div></div></div>' +
      '<div class="wr-lands" role="img" aria-label="The front line is at ' + esc(LANDS[I.line]) + ', land ' + (I.line + 1) + ' of 9">' + lands + '</div><div class="wr-front">▲ FRONT LINE: ' + esc(LANDS[I.line].toUpperCase()) + ' · the Light needs ' + (8 - I.line) + ' land' + (8 - I.line === 1 ? '' : 's') + ', the Doom ' + I.line + '</div>' +
      (I.eclipse ? '<div class="wr-ecl ' + I.eclipse.side + '" role="status">' + (I.eclipse.side === 'L' ? '☀️' : '🌕') + ' A <b>' + esc(I.eclipse.label.toUpperCase()) + '</b> ' + (I.nextClash >= I.eclipse.block && I.nextClash - 144 < I.eclipse.block ? 'darkens the next Clash' : 'is coming at block ' + I.eclipse.block.toLocaleString('en-US')) + ': the ' + (I.eclipse.side === 'L' ? 'Light' : 'Doom') + '’s army counts x1.5 in that Clash.</div>' : '') +
      '<div class="wr-sides">' + side('L') + side('D') + '</div>' +
      '<div class="wr-cards"><div class="wr-card"><h3>⚔️ DAILY CLASH</h3><p><b>' + (on ? 'in ' + inN + ' block' + (inN === 1 ? '' : 's') : 'not yet') + '</b></p><p>Odds = army size, capped at 75/25: Light ' + pL + '% · Doom ' + (100 - pL) + '%. The winner takes a land; every wallet whose bigger half fought for it gets 1 Pantry meal.</p></div>' +
      '<div class="wr-card"><h3>🥊 CHAMPION DUEL</h3><p><b>' + esc(duelTxt) + '</b></p><p>Champion vs Champion, fought in one block. The winner pushes the line 3 lands. Costs 1 dander.</p></div>' +
      '<div class="wr-card"><h3>🛡️ YOUR ARMY</h3>' + (I.me && mine ? '<p>😇 Light <b>' + I.me.army.L.toLocaleString('en-US') + '</b> · 😈 Doom <b>' + I.me.army.D.toLocaleString('en-US') + '</b> soldiers</p><p>' + (I.me.half ? 'Prizes when the ' + (I.me.half === 'L' ? 'Light' : 'Doom') + ' wins (your bigger half)' : 'Both halves are even: no prizes until one is bigger') + ' · ' + I.me.meals + ' Pantry meal' + (I.me.meals === 1 ? '' : 's') + ' won</p>' : '<p>' + (a ? 'Not in the war yet.' : 'Connect a wallet to fight.') + '</p>') + '</div></div>' +
      '<div class="wr-me" id="wrMe"></div>' +
      '<div class="wr-me"><h3>📜 WAR CHRONICLE</h3><ul class="wr-log">' + chronicle(I) + '</ul></div>' +
      '<div class="wr-me"><h3>HOW THE WAR WORKS</h3><p class="wr-fine">Your pets pick sides, so one wallet can field two armies. Powerful pets are <b>locked</b> to their side and always fight once you join (1 dander). Every other living pet is a free <b>Soldier</b>: enlist it for the Light or the Doom for <b>1 dander</b> (0.00000001 XCPETS), or leave it home. An enlisted Soldier can move once per Age; the move happens when the next Age begins.</p>' +
      '<p class="wr-fine"><b>Light:</b> Star-Lord Kek = Champion x25 (duels) · Mythic Gods = Archangel x10 · Gods, healed pets, God-borns, Seraphs = Hero x5. <b>Doom:</b> Lord Kek and Fallen Gods = Champion x25 (duel) · Demons (Mythic zombies) x10 · Butchers (Meat Zombies) x10 · Demon-borns and zombies x5. Every other living pet is a Soldier x1: a <b>Hopiumite</b> for the Light, a <b>Doomegarius</b> for the Doom. Pets must stay alive and yours to count.</p>' +
      '<p class="wr-fine"><b>🔪 Butchers:</b> each Butcher in the fight adds 1 kill when the Doom wins a Clash. When the Doom loses, each one has a 1 in ' + V.WAR.BUTCHER_ODDS + ' chance to crumble to dust, and its owner gets ' + V.WAR.BUTCHER_MEAT + ' spare meat back.</p>' +
      '<p class="wr-fine"><b>🧬 Weird pets fight weird</b> (your first ' + V.WAR.WEIRD_MAX + ' weird hatches in the war): 🐜 Tiny is too small to hit on the death line · 🦣 Giant counts x3 · 🐲 Two-headed counts x2, and a Clash its side loses by a hair is rolled again · 🙃 Inverted flips to the other side every second Age · 👻 Ghost never dies on the death line, and when its side loses it takes back one kill’s Gear Dust · ⏪ Backwards joins the smaller army at each Clash · 🥚 Wrong egg’s side is picked by the block hash at each Clash.</p>' +
      '<p class="wr-fine"><b>🌗 Eclipses:</b> once per Age, the first Clash announces an eclipse 1-3 days ahead. A ☀️ <b>Solar eclipse</b> powers the Light, a 🌕 <b>Lunar eclipse</b> powers the Doom: that day the powered army counts x1.5 (odds still capped at 75/25).</p>' +
      '<p class="wr-fine"><b>☠️ The death line:</b> you can send free Soldiers to the death line for the glory. When their side loses a Clash, <b>' + V.WAR.KILL_PCT + '% of that death line falls</b> (at least 1, at most ' + V.WAR.KILL_MAX + '). A fallen pet is a normal Cemetery grave: you can raise or resurrect it like any other. Each kill gives the winners ' + V.WAR.KILL_DUST + ' Gear Dust. Gods, Mythics, Veterans and locked pets never die. Pets that are only enlisted never die. Sending a Soldier home takes it off the death line at once.</p>' +
      '<p class="wr-fine"><b>🎪 Circus Kekimus trains warriors:</b> a free pet with <b>3 arena wins</b> is a <b>Veteran x3</b>. An egg bred from two Veterans is <b>War-born</b> and starts as a Veteran. Fight at <a href="fight.html">X Circus Kekimus</a>.</p>' +
      '<p class="wr-fine">Every game day one <b>Clash</b> is rolled from the block hash: the bigger army has the better odds, but never more than <b>75%</b>, so the smaller side always has a real shot. The winner moves the front 1 land; a Champion Duel moves it 3. Meals, war gear and Age prizes go to the wallets whose <b>bigger half</b> fought for the winner, so playing both sides never pays twice.</p>' +
      '<p class="wr-fine">A God falls when it loses its Pantheon seat, or when its owner pledges it to the Doom: red eyes, a cracked black halo, horns. Each Age the Light wins, it redeems one Fallen God and heals one zombie into a God. Each Age the Doom wins, one Doom grave rises as a zombie. Then the line goes back to No Man’s Land and the next Age begins. Forever.</p>' +
      '<p class="wr-fine"><b>War gear</b> drops only here: Light = Angel Wings, Golden Halo, Sword of Light; Doom = Demon Wings, Demon Horns, Doom Pitchfork. A full set of a side gives your Champions on that side +4 per hit in duels. It never changes normal fights.</p></div></section>';
    el.innerHTML = h; hostOn($('wrHost')); myPanel(w, a, I, on); ageScene(I);
  }
  function chronicle(I) { var ev = [];
    (I.ages || []).forEach(function (g) { ev.push({ b: g.block, t: '🏆 The ' + (g.winner === 'L' ? 'Light' : 'Doom') + ' won Age ' + roman(g.n) + ' (' + esc(g.name) + ')' + (g.healed ? ' · #' + g.healed + ' healed into a God' : '') + (g.redeemed ? ' · #' + g.redeemed + ' redeemed' : '') + (g.raised ? ' · #' + g.raised + ' rose as a zombie' : '') }); });
    (I.clashes || []).forEach(function (c) { ev.push({ b: c.block, t: '⚔️ Clash: the ' + (c.win === 'L' ? 'Light' : 'Doom') + ' won (' + c.L + ' vs ' + c.D + ')' + (c.drop ? ' · ' + esc(root.V2Rules.WAR.GEAR[c.drop.side][c.drop.k]) + ' dropped' : '') + (c.ecl ? ' · ' + (c.ecl === 'L' ? '☀️ Solar' : '🌕 Lunar') + ' eclipse' : '') + (c.crumbled && c.crumbled.length ? ' · 🔪 ' + c.crumbled.length + ' Butcher' + (c.crumbled.length === 1 ? '' : 's') + ' crumbled' : '') + (c.killed && c.killed.length ? ' · ☠️ ' + c.killed.length + ' fell on the ' + (c.win === 'L' ? 'Doom' : 'Light') + ' death line' : '') }); });
    (I.duels || []).forEach(function (u) { ev.push({ b: u.block, t: '🥊 Duel: #' + u.a + ' vs #' + u.b + ', #' + u.winPet + ' won for the ' + (u.win === 'L' ? 'Light' : 'Doom') }); });
    ev.sort(function (x, y) { return y.b - x.b; }); return ev.length ? ev.slice(0, 30).map(function (e) { return '<li><span class="wr-fine">' + e.b + '</span> ' + e.t + '</li>'; }).join('') : '<li>Nothing yet. The first Clash comes at the next game day.</li>'; }
  /* Soldier names by side (Jake Dec 5 2026: "Hopiumites and Doomegarius"); display only, the rules still say Soldier */
  var SOLDIER = { L: 'Hopiumite', D: 'Doomegarius' }, WEIRD_ICON = { tiny: '🐜', giant: '🦣', 'two-headed': '🐲', inverted: '🙃', ghost: '👻', backwards: '⏪', 'wrong-egg': '🥚' };
  function rkName(k, lb, s) { return k === 'soldier' && SOLDIER[s] ? SOLDIER[s] : lb; }
  function plural(lb, n) { return n === 1 ? lb : lb === 'Hero' ? 'Heroes' : lb === 'Doomegarius' ? lb : lb + 's'; }
  function myPanel(w, a, I, on) { var V = root.V2Rules, box = $('wrMe'); if (!box) return;
    if (!on) { box.innerHTML = '<h3>🔒 THE GATES ARE CLOSED</h3><div class="wr-off">The Eternal War opens at ' + (I.gate ? 'block <b>' + I.gate + '</b>' : 'a block set soon') + '. Nothing here can be signed before then.</div>'; return; }
    if (!a) { box.innerHTML = '<h3>JOIN THE WAR</h3><p>Connect a wallet to join the war.</p>'; return; }
    var nb = (w.tip || 0) + 1, W = w.war || { at: {}, ps: {}, next: {} }, joined = I.me && I.me.joined, ck = w.tip + '|' + a + '|' + (W.nClash || 0);
    if (cache.key !== ck) { cache.key = ck; var mp = myPets(w, a).filter(function (p) { return V.warFit(w, p, a, nb); }), lk = { L: [], D: [] }, en = [];
      mp.forEach(function (p) { var s = V.warLock(w, p); if (s) lk[s].push(p); else if (W.at[p.id] === a && W.ps[p.id]) en.push(p); });
      cache.lock = lk; var rk = function (p) { return (W.dl || {})[p.id] ? 0 : V.warDeathOk(w, p) ? 1 : 2; }; cache.en = en.sort(function (x, y) { return rk(x) - rk(y) || x.id - y.id; }); /* the death line first, then Soldiers that could join it */ cache.all = V.warAllIds(w, a, 'L', nb); }
    var lock = cache.lock, free = cache.all, enl = cache.en, kit = (I.me && I.me.kit) || { L: {}, D: {} }, nPick = Object.keys(picked).filter(function (k) { return picked[k]; }).length;
    var lockTxt = function (s) { var L = lock[s]; if (!L.length) return ''; var rk = {}; L.forEach(function (p) { var R = V.warRank(w, p); rk[R.label] = (rk[R.label] || 0) + 1; });
      return '<p class="wr-fine">' + (s === 'L' ? '😇' : '😈') + ' Locked to the ' + (s === 'L' ? 'Light' : 'Doom') + ': ' + Object.keys(rk).map(function (k) { return rk[k] + ' ' + plural(k, rk[k]); }).join(' · ') + '</p>'; };
    var champs = lock.L.concat(lock.D).filter(function (p) { return V.warRank(w, p).champ; });
    var gods = myPets(w, a).filter(function (p) { return p.mythicGod && V.warFit(w, p, a, nb) && !V.warFallen(w, p); });
    var tiles = free.slice(0, 48).map(function (id) { return w.byId[id]; }).filter(Boolean), etiles = enl.slice(0, 48);
    var h = '<h3>' + (joined ? '⚔️ YOUR TWO ARMIES' : '⚔️ JOIN THE WAR') + '</h3>' + lockTxt('L') + lockTxt('D') +
      (!lock.L.length && !lock.D.length ? '<p class="wr-fine">None of your pets is locked to a side. All of them are free Soldiers.</p>' : '<p class="wr-fine">Locked pets always fight for their side once you join, and can’t sit out.</p>') +
      (!joined ? '<div class="wr-row"><button class="wr-btn L" data-go="join">JOIN THE WAR<small>1 dander · enlisting Soldiers joins too</small></button></div>' : '') +
      (joined ? '<div class="wr-row"><b>War gear:</b> 😇 <span id="wrKitL"></span> 😈 <span id="wrKitD"></span>' + (I.me.fullSet.L || I.me.fullSet.D ? ' <b style="color:#96ff5a">FULL SET: +4 per hit in duels</b>' : ' <span class="wr-fine">drops for Clash and duel winners</span>') + '</div>' : '') +
      '<h3 style="margin-top:10px">🛡️ FREE SOLDIERS</h3>' + (free.length ? '<div class="wr-row"><button class="wr-btn L" data-go="allL">ALL ' + free.length.toLocaleString('en-US') + ' TO THE LIGHT<small>' + esc(dander(free.length * V.WAR.COST)) + ', one burn</small></button>' +
        '<button class="wr-btn D" data-go="allD">ALL ' + free.length.toLocaleString('en-US') + ' TO THE DOOM<small>' + esc(dander(free.length * V.WAR.COST)) + ', one burn</small></button></div>' +
        (nPick ? '<div class="wr-row"><button class="wr-btn L" data-go="pickL">PICKED (' + nPick + ') TO THE LIGHT<small>' + esc(dander(nPick * V.WAR.COST)) + '</small></button><button class="wr-btn D" data-go="pickD">PICKED (' + nPick + ') TO THE DOOM<small>' + esc(dander(nPick * V.WAR.COST)) + '</small></button></div>' : '') +
        '<p class="wr-fine">Tap Soldiers to split them between your armies. Leave the rest at home' + (free.length > 48 ? ' (showing 48 of ' + free.length.toLocaleString('en-US') + ')' : '') + '.</p><div class="wr-pets" id="wrPick">' + tiles.map(function (p) { return petTile(w, p, !!picked[p.id]); }).join('') + '</div>' : '<p class="wr-fine">' + (enl.length || lock.L.length || lock.D.length ? 'No free Soldier waits at home. New pets can join any time.' : 'You have no living pet that can fight yet. Hatch or feed one, then come back, anon.') + '</p>') +
      (etiles.length ? '<h3 style="margin-top:10px">🔄 MOVE ENLISTED SOLDIERS</h3><p class="wr-fine">' + I.me.enlisted.L + ' for the Light · ' + I.me.enlisted.D + ' for the Doom' + (I.me.moving ? ' · ' + I.me.moving + ' moving next Age' : '') + ((I.me.deathLine.L + I.me.deathLine.D) ? ' · ☠️ ' + (I.me.deathLine.L + I.me.deathLine.D) + ' on the death line' : '') + '. Each can move once per Age; the move happens when Age ' + roman(I.age + 1) + ' begins. Send home takes a pet off the death line at once.</p>' +
        '<div class="wr-pets" id="wrEn">' + etiles.map(function (p) { var s = W.ps[p.id], nx = W.next[p.id]; return petTile(w, p, !!picked['e' + p.id]).replace('data-pet=', 'data-en=').replace('</span></div>', '</span><div class="wr-fine">' + ((W.dl || {})[p.id] ? '☠️ ' : '') + (s === 'L' ? '😇 Light' : '😈 Doom') + (nx ? ' → ' + (nx === 'H' ? 'home' : nx === 'L' ? 'Light' : 'Doom') : '') + '</div></div>'); }).join('') + '</div>' +
        (Object.keys(picked).some(function (k) { return k[0] === 'e' && picked[k]; }) ? '<div class="wr-row"><button class="wr-btn L" data-go="mvL">MOVE TO THE LIGHT</button><button class="wr-btn D" data-go="mvD">MOVE TO THE DOOM</button><button class="wr-btn" data-go="mvH">SEND HOME</button><button class="wr-btn X" data-go="dl">☠️ TO THE DEATH LINE<small>they can die · 1 dander each</small></button></div>' : '') : '') +
      '<h3 style="margin-top:10px">🥊 CHAMPION DUEL</h3>' + (champs.length && joined ? '<p class="wr-fine">Your Champions: ' + champs.slice(0, 6).map(function (p) { return '#' + p.id + ' (' + (V.warLock(w, p) === 'L' ? 'Light' : 'Doom') + ')'; }).join(', ') + '. Pick an enemy Champion below.</p><div class="wr-pets" id="wrFoes"><p class="wr-fine">Looking for enemy Champions…</p></div>' : '<p class="wr-fine">' + (champs.length ? 'Join the war to duel with your Champions.' : 'You need a Champion to duel: Star-Lord Kek for the Light, Lord Kek or a Fallen God for the Doom.') + '</p>') +
      (gods.length ? '<h3 style="margin-top:10px">😈 PLEDGE A GOD TO THE DOOM</h3><p class="wr-fine">It becomes a Fallen God: a Doom Champion x25 that can duel, with red eyes, a cracked black halo and horns. The Light can redeem it if it wins an Age. 1 dander.</p><div class="wr-row">' + gods.slice(0, 8).map(function (p) { return '<button class="wr-btn D" data-pledge="' + p.id + '">PLEDGE #' + p.id + '<small>1 dander</small></button>'; }).join('') + '</div>' : '');
    box.innerHTML = h;
    ['L', 'D'].forEach(function (s) { var kb = $('wrKit' + s); if (!kb) return; V.WAR.SET[s].forEach(function (k) { var c = gearIcon(s, k, (kit[s] || {})[k] > 0); c.title = V.WAR.GEAR[s][k] + ((kit[s] || {})[k] > 0 ? ' x' + kit[s][k] : ' (not found yet)'); kb.appendChild(c); }); });
    var pk = $('wrPick'); if (pk) drawPets(w, pk); var ek = $('wrEn'); if (ek) { Array.prototype.forEach.call(ek.querySelectorAll('[data-en] canvas'), function (c) { c.setAttribute('data-cv', c.closest('[data-en]').getAttribute('data-en')); }); drawPets(w, ek); }
    var pickedIds = function (pre) { return Object.keys(picked).filter(function (k) { return picked[k] && (pre ? k[0] === 'e' : k[0] !== 'e'); }).map(function (k) { return +(pre ? k.slice(1) : k); }); };
    box.onclick = function (e) { var t = e.target.closest('[data-pet]'), en = e.target.closest('[data-en]'), b = e.target.closest('[data-go]'), pl = e.target.closest('[data-pledge]'), foe = e.target.closest('[data-foe]');
      if (t && t.closest('#wrPick')) { var id = +t.getAttribute('data-pet'); picked[id] = !picked[id]; lastKey = ''; paint(); return; }
      if (en) { var k = 'e' + en.getAttribute('data-en'); picked[k] = !picked[k]; lastKey = ''; paint(); return; }
      if (foe) { var my = champs[0], fid = +foe.getAttribute('data-foe'); var sel = $('wrMine'); if (sel) my = w.byId[+sel.value] || my; return send('Champion Duel: #' + my.id + ' vs #' + fid, V.warPlans(w, 'duel', { mine: my.id, theirs: fid }, nb), pick(LINES.duel, fid)); }
      if (pl) return send('Pledge #' + pl.getAttribute('data-pledge') + ' to the Doom', V.warPlans(w, 'pledge', { god: +pl.getAttribute('data-pledge') }, nb), 'Every throne has a trapdoor, anon.');
      if (!b) return; var g = b.getAttribute('data-go'), SN = { L: 'Light', D: 'Doom', H: 'home' };
      if (g === 'join') return send('Join the Eternal War', V.warPlans(w, 'join', {}, nb), pick(LINES.first, nb));
      if (g === 'allL' || g === 'allD') { var s1 = g.slice(-1); return send('Enlist all ' + free.length + ' free Soldiers for the ' + SN[s1], V.warPlans(w, 'all', { side: s1, me: a }, nb), pick(LINES.enlist, free.length)); }
      if (g === 'pickL' || g === 'pickD') { var s2 = g.slice(-1), ids = pickedIds(false).filter(function (x) { return free.indexOf(x) >= 0; }); ids.forEach(function (x) { delete picked[x]; }); return send('Enlist ' + ids.length + ' Soldiers for the ' + SN[s2], V.warPlans(w, 'enlist', { side: s2, ids: ids }, nb)); }
      if (g === 'dl') { var dl = pickedIds(true).map(function (x) { return w.byId[x]; }).filter(function (p) { return p && W.ps[p.id] && !W.next[p.id] && !(W.dl || {})[p.id] && V.warDeathOk(w, p); }), skip = pickedIds(true).length - dl.length;
        if (!dl.length) return dlg('<h3>☠️ Death line</h3><p>None of the picked Soldiers can go to the death line. Only free Soldiers that are enlisted, not moving and not on it already can go. Gods, Mythics and Veterans never die.</p>', null);
        dl.forEach(function (p) { delete picked['e' + p.id]; }); var plans = [];
        ['L', 'D'].forEach(function (s4) { var ids = dl.filter(function (p) { return W.ps[p.id] === s4; }).map(function (p) { return p.id; }); if (ids.length) plans = plans.concat(V.warPlans(w, 'enlist', { side: s4, ids: ids, death: true }, nb)); });
        return send('Send ' + dl.length + ' Soldier' + (dl.length === 1 ? '' : 's') + ' to the DEATH LINE' + (skip ? ' (' + skip + ' picked can’t go)' : ''), plans, 'Glory is loud. Graves are quiet. Choose, anon.', dl); }
      if (g === 'mvL' || g === 'mvD' || g === 'mvH') { var s3 = g.slice(-1), mv = pickedIds(true).filter(function (x) { return W.ps[x] !== s3 || s3 === 'H'; }); mv.forEach(function (x) { delete picked['e' + x]; });
        return send((s3 === 'H' ? 'Send ' + mv.length + ' Soldiers home' : 'Move ' + mv.length + ' Soldiers to the ' + SN[s3]) + ' when the next Age begins', V.warPlans(w, 'enlist', { side: s3, ids: mv }, nb), 'Armies march at the turn of the Age, anon.'); } };
    if (champs.length && joined) foes(w, a, champs, nb); }
  function foes(w, a, champs, nb) { var V = root.V2Rules, W = w.war || {}, ids = Object.keys(W.cand || {}).map(Number).slice(0, 120);
    var S = root.V2Split, need = ids.filter(function (id) { return !w.byId[id]; }), go = function () { var el = $('wrFoes'); if (!el) return; var ww = world() || w, sel = $('wrMine'), my = (sel && ww.byId[+sel.value]) || champs[0], ms = V.warLock(ww, my), so = ms === 'L' ? 'D' : 'L';
      var L = ids.map(function (id) { return ww.byId[id]; }).filter(function (p) { return p && V.warSideOf(ww, p, nb) === so && V.warRank(ww, p).champ; }).slice(0, 60);
      el.innerHTML = (champs.length > 1 ? '<div class="wr-row" style="grid-column:1/-1">Fight with <select id="wrMine">' + champs.map(function (p) { return '<option value="' + p.id + '"' + (p === my ? ' selected' : '') + '>#' + p.id + ' ' + esc(p.name || '') + ' (' + (V.warLock(ww, p) === 'L' ? 'Light' : 'Doom') + ')</option>'; }).join('') + '</select></div>' : '') +
        (L.length ? L.map(function (p) { return petTile(ww, p, false).replace('data-pet=', 'data-foe=').replace('</span></div>', '</span><div class="wr-fine">DUEL · 1 dander</div></div>'); }).join('') : '<p class="wr-fine">No ' + (so === 'L' ? 'Light' : 'Doom') + ' Champion is in the war yet.</p>');
      var s2 = $('wrMine'); if (s2) s2.onchange = go;
      Array.prototype.forEach.call(el.querySelectorAll('[data-foe] canvas'), function (c) { c.setAttribute('data-cv', c.closest('[data-foe]').getAttribute('data-foe')); }); drawPets(ww, el); };
    if (need.length && S && S.ensurePet) Promise.all(need.map(function (id) { return S.ensurePet(id).catch(function () { return null; }); })).then(go); else go(); }
  /* the Age cutscene: once per browser for each Age won since the last visit */
  function ageScene(I) { var g = (I.ages || [])[(I.ages || []).length - 1]; if (!g) return; var seen = +(lsGet(SEEN) || 0); if (seen >= g.n) return; lsSet(SEEN, String(g.n)); if ($('wrAge')) return;
    var o = d.createElement('div'); o.id = 'wrAge'; o.className = g.winner; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Age won');
    o.innerHTML = '<canvas class="wr-host" id="wrAgeHost" width="96" height="96" aria-hidden="true"></canvas><h2>THE ' + (g.winner === 'L' ? 'LIGHT' : 'DOOM') + ' WINS AGE ' + roman(g.n) + '</h2><div class="wr-term">TECHNOPEPE: ' + esc(pick(LINES.age, g.block)) +
      (g.healed ? '<br>' + esc(LINES.heal[0]) + ' #' + g.healed : '') + (g.raised ? '<br>' + esc(LINES.raise[0]) + ' #' + g.raised : '') + '</div><div class="wr-age">AGE ' + roman(g.n + 1) + ' · <i>' + esc(root.V2Rules.warAgeName(g.n + 1).toUpperCase()) + '</i> BEGINS</div><p class="wr-fine">tap to continue</p>';
    d.body.appendChild(o); hostOn($('wrAgeHost')); o.addEventListener('click', function () { o.remove(); }); if (root.XcpDock && XcpDock.stepAside) XcpDock.stepAside(o, function () { o.remove(); }); /* steps aside when the player opens a sheet over it */ }
  function start() { css(); paint(); setInterval(function () { var w = world(); if (w && w.tip + '|' + me() !== lastKey.split('|').slice(0, 2).join('|')) { lastKey = ''; paint(); } }, 5000); }
  root.V2War = { paint: paint, LANDS: LANDS, _hostFrame: hostFrame };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})();
