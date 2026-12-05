/* Pull card (Dec 3 2026, pet-type audit fun lens). DISPLAY ONLY: nothing is signed, nothing in the rules is read but what the page passes in.
 * A box / egg reveal can be shared as ONE picture: the box title, the rarity tally, the best pulls drawn big (pixel art, no smoothing) with their
 * tag and "1 in N", the meme caption and the luck line. 1200 x 630 (the link-preview size X and Telegram show whole).
 *   V2PullCard.canvas(o) -> <canvas>, V2PullCard.blob(o) -> Promise<Blob|null>
 *   o = { title, sub, tiers: [Common, Uncommon, Rare, Legendary counts], names: [4 tier names], colors: [4 css colours],
 *         best: [{ img: canvas (the pet's first frame), tag, name, odd }], cap, luck, dry, noTally (no rarity chips: a Mythic card) }   (text fields are plain text) */
(function (root) {
  'use strict';
  var W = 1200, H = 630, MEME = 'Bangers, Impact, "Arial Black", sans-serif', BODY = '600 22px system-ui, -apple-system, "Segoe UI", sans-serif';
  function plain(t) { return String(t == null ? '' : t).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).replace(/\s+/g, ' ').trim(); }
  function fit(c, t, max, font, size) { c.font = font.replace('{s}', size); while (size > 12 && c.measureText(t).width > max) { size -= 2; c.font = font.replace('{s}', size); } return size; }
  function outline(c, t, x, y) { c.lineWidth = 6; c.strokeStyle = '#000'; c.lineJoin = 'round'; c.strokeText(t, x, y); c.fillText(t, x, y); }
  function canvas(o) {
    o = o || {}; var cv = root.document.createElement('canvas'); cv.width = W; cv.height = H; var c = cv.getContext('2d');
    var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a1650'); g.addColorStop(1, '#0d0a18'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.04)'; for (var i = -H; i < W; i += 48) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + H, H); c.lineTo(i + H + 18, H); c.lineTo(i + 18, 0); c.fill(); }
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#ffd166';
    var title = plain(o.title) || 'Fresh pulls'; fit(c, title, W - 80, '{s}px ' + MEME, 64); outline(c, title, W / 2, 80);
    c.fillStyle = '#e6ddff'; c.font = BODY; var sub = plain(o.sub); if (sub) c.fillText(sub, W / 2, 118);
    /* tally: four chips */
    var T = o.tiers || [0, 0, 0, 0], N = o.names || ['Common', 'Uncommon', 'Rare', 'Legendary'], C = o.colors || ['#a9b8ad', '#3ddc84', '#5aa9ff', '#ffd166'], cw = 250, gap = 16, x0 = (W - (4 * cw + 3 * gap)) / 2;
    if (!o.noTally) [3, 2, 1, 0].forEach(function (t, k) { var x = x0 + k * (cw + gap), y = 140; c.fillStyle = '#000'; c.fillRect(x + 4, y + 4, cw, 60); c.fillStyle = '#140f24'; c.fillRect(x, y, cw, 60);
      c.strokeStyle = C[t]; c.lineWidth = 3; c.strokeRect(x + 1.5, y + 1.5, cw - 3, 57); c.fillStyle = C[t]; c.textAlign = 'left'; c.font = '700 20px system-ui, sans-serif'; c.fillText(N[t], x + 14, y + 37);
      c.textAlign = 'right'; c.font = '36px ' + MEME; c.fillText((T[t] || 0).toLocaleString('en-US'), x + cw - 14, y + 44); });
    /* best pulls */
    var best = (o.best || []).slice(0, 4), bw = 230, bg = 26, bx = (W - (best.length * bw + (best.length - 1) * bg)) / 2, by = 224;
    best.forEach(function (b, k) { var x = bx + k * (bw + bg), col = C[b.t] || '#fff';
      c.fillStyle = '#000'; c.fillRect(x + 5, by + 5, bw, 250); c.fillStyle = '#1b1430'; c.fillRect(x, by, bw, 250); c.strokeStyle = col; c.lineWidth = 4; c.strokeRect(x + 2, by + 2, bw - 4, 246);
      if (b.img) { c.imageSmoothingEnabled = false; try { c.drawImage(b.img, x + (bw - 160) / 2, by + 12, 160, 160); } catch (e) { } }
      c.textAlign = 'center'; c.fillStyle = col; var tag = plain(b.tag); fit(c, tag, bw - 16, '{s}px ' + MEME, 26); c.fillText(tag, x + bw / 2, by + 198);
      c.fillStyle = '#fff'; var nm = plain(b.name); fit(c, nm, bw - 16, '600 {s}px system-ui, sans-serif', 18); c.fillText(nm, x + bw / 2, by + 222);
      if (b.odd) { c.fillStyle = '#c99bff'; c.font = '700 17px system-ui, sans-serif'; c.fillText(plain(b.odd), x + bw / 2, by + 243); } });
    /* caption + luck */
    c.textAlign = 'center'; var cap = plain(o.cap); if (cap) { c.save(); c.translate(W / 2, 530); c.rotate(-0.025); c.fillStyle = '#fff'; fit(c, cap, W - 120, '{s}px ' + MEME, 44); outline(c, cap, 0, 0); c.restore(); }
    var luck = [plain(o.luck), plain(o.dry)].filter(Boolean).join('  \u00b7  '); if (luck) { c.fillStyle = '#e6ddff'; fit(c, luck, W - 60, '600 {s}px system-ui, sans-serif', 19); c.fillText(luck, W / 2, 572); }
    c.fillStyle = '#ffd166'; c.font = '30px ' + MEME; c.textAlign = 'right'; c.fillText('xcpets.fun', W - 28, H - 20);
    c.textAlign = 'left'; c.fillStyle = '#c99bff'; c.font = '600 18px system-ui, sans-serif'; c.fillText('@XCPets \u00b7 on-chain pets on Bitcoin', 28, H - 24);
    return cv; }
  function blob(o) { var ready = root.document.fonts && root.document.fonts.load ? root.document.fonts.load('40px Bangers').catch(function () { }) : Promise.resolve();
    return ready.then(function () { return new Promise(function (res) { try { canvas(o).toBlob(function (b) { res(b || null); }, 'image/png'); } catch (e) { res(null); } }); }); }
  /* 'Since your last rare find' (the box reveal's line): rec = { n: box pets since the last weird/special find, upto: highest pet number counted,
   * line } or null (never counted in this browser); pets = this reveal's box pets [{ id, find }]. Each pet counts once. Every egg rolls fresh
   * (no pity in the rules), and the line says so. -> { rec, line (HTML, '' = nothing to say) } */
  function dryStep(rec, pets, oneIn) {
    var box = (pets || []).slice().sort(function (a, b) { return a.id - b.id; }); if (!box.length) return { rec: rec || null, line: '' };
    var fresh = box.filter(function (x) { return !rec || x.id > rec.upto; }); if (!fresh.length) return { rec: rec, line: rec.line || '' };
    var before = rec ? rec.n : null, n = before || 0, firstAt = -1, f = function (k) { return Number(k).toLocaleString('en-US'); }, line = '';
    fresh.forEach(function (x) { if (x.find) { if (firstAt < 0) firstAt = n + 1; n = 0; } else n++; });
    if (firstAt > 1 && before != null) line = '🎯 Your first weird or special find in <b>' + f(firstAt) + '</b> box pets!' + (oneIn && firstAt > oneIn ? ' The wait paid off.' : ' Quick one.');
    else if (firstAt < 0 && before != null && n >= 50) line = '🔎 <b>' + f(n) + '</b> box pets since your last weird or special find' + (oneIn ? ' (about 1 in ' + f(oneIn) + ' per pet, every egg rolls fresh)' : '') + '.';
    return { rec: { n: n, upto: box[box.length - 1].id, line: line }, line: line }; }
  root.V2PullCard = { canvas: canvas, blob: blob, plain: plain, dryStep: dryStep, W: W, H: H };
})(typeof window !== 'undefined' ? window : this);
