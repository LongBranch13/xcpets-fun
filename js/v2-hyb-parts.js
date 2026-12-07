/* WHO GAVE WHAT (Dec 7 2026, Jake: "Lean Gooby's + hybrid looks": yes; inventory row I084 from the sprite-system audit:
 * "Tap a hybrid and see which parent gave which part; a gallery of every hybrid look"). DISPLAY ONLY: nothing here signs, burns or
 * changes the rules.
 *  - rows(p): the hybrid's plan as the rules wrote it (p.art.hybrid: body = shape, colours = color, each traded part = parts[] with the
 *    rules' own part names from V2Rules.partDef, plus the display-only White Rabbit ears from V2Rules.wrEarsFor, the same call the
 *    renderer makes). Never a second copy of the part assignment.
 *  - stripHtml(p): a small "Who gave what" strip: each part, with the parent's emoji + name, and a link to that mix on hybrids.html.
 *  - wire(box, p, w, pic): tapping a part outlines its pixels on the pet drawing for a moment. The region is read from the real
 *    renderer: the pet drawn with and without that part (V2Render.framesWith on a magenta key backdrop, no gear), the pixels that change
 *    are the part. Body / colours light the whole pet. The two pictures go through V2Render.lazy, so a hybrid (0.3-1.9 s to draw) is drawn
 *    by the picture worker, never in the tap.
 *  - region(full, without) / overlayFrame(mask) are plain pixel functions (tools/hyb-parts-test.js runs them with stubs).
 * Special-type crosses (Ophan, Lazarus...) are not live: TODO when their rules ship, give art.cross a row here. */
(function (root) {
  'use strict';
  var KEY = { background: 'solid', bgColor: '#ff00ff', pattern: 'none' }, GROUND = 29;
  function Vr() { return root.V2Rules || {}; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function spName(sp) { var V = Vr(); try { if (V.speciesLabel) return V.speciesLabel(sp); } catch (e) { } return root.XcpSpecies ? root.XcpSpecies.name(sp) : String(sp || ''); }
  function spEmoji(sp) { return root.XcpSpecies && root.XcpSpecies.emoji ? root.XcpSpecies.emoji(sp) : ''; }
  function planOf(p) { var h = (p && p.art && p.art.hybrid) || (p && p.hybrid); return h && typeof h === 'object' && h.shape ? h : null; } /* a light world's pet carries the plan on p.hybrid */
  /** the parts the renderer draws (the plan + the display-only ears the rules add while drawing) */
  function drawnParts(h) { var V = Vr(), hp = h; try { if (V.wrEarsFor) hp = V.wrEarsFor(h) || h; } catch (e) { hp = h; } return (hp && hp.parts) || []; }
  function rows(p) { var h = planOf(p), V = Vr(); if (!h) return [];
    var out = [{ k: 'body', what: 'Body', sp: h.shape }];
    if (h.color && h.color !== h.shape) out.push({ k: 'color', what: 'Colours', sp: h.color });
    drawnParts(h).forEach(function (q) { var d = null; try { d = V.partDef ? V.partDef(q.sp, q.part) : null; } catch (e) { d = null; }
      var lb = d && d.label ? d.label : String(q.part || 'part'); out.push({ k: 'part', q: { sp: q.sp, part: q.part }, what: lb.charAt(0).toUpperCase() + lb.slice(1), sp: q.sp }); });
    /* a hybrid from before part trading (no parts list): its third parent / colour parent gave a small mark on the head or the side */
    if (!Array.isArray(h.parts) && (h.featSp || h.color)) out.push({ k: 'mark', what: (h.feature === 'side' ? 'Side' : 'Head') + ' mark', sp: h.featSp || h.color });
    return out; }
  function mixHref(p) { var h = planOf(p), key = (p && p.species) || (h && h.key) || ''; return 'hybrids.html#mix=' + encodeURIComponent(key) + (h ? '&body=' + encodeURIComponent(h.shape) : ''); }
  function stripHtml(p) { var R = rows(p); if (!R.length || !((p.stage | 0) >= 1)) return ''; /* an egg draws no parts yet */
    return '<div class="hp-strip" role="group" aria-label="Who gave what"><span class="hp-h">🧬 Who gave what <small>tap one to see it</small></span><span class="hp-rows">' +
      R.map(function (r, i) { var e = spEmoji(r.sp); return '<button type="button" class="hp-row" data-hp="' + i + '" aria-pressed="false" title="' + esc(spName(r.sp) + ' gave the ' + r.what.toLowerCase()) + '"><b>' + esc(r.what) + '</b> ' + (e ? '<span aria-hidden="true">' + e + '</span> ' : '') + esc(spName(r.sp)) + '</button>'; }).join('') +
      '</span><a class="hp-more" href="' + esc(mixHref(p)) + '">Every look of this mix →</a></div>'; }
  /* --- pixels --- */
  function isKey(d, j) { return d[j * 4] === 255 && d[j * 4 + 1] === 0 && d[j * 4 + 2] === 255; }
  function badge(j) { return (j & 31) > 25 && (j >> 5) < 6; } /* the hybrid DNA badge, top right: never a part */
  function drawn(fr) { var f = fr && fr[0]; return !!(f && f.data && f.data.length === 4096 && f.data[3] === 255); } /* a picture still in the worker is blank (alpha 0) */
  /** region(full, without): the pixel mask (1024 flags) of what `without` lacks. without = null: the whole pet (silhouette on the key). */
  function region(full, without) { var a = full && full.data, b = without && without.data, m = /** @type {any} */ (new Array(1024)), j, n = 0, k;
    for (j = 0; j < 1024; j++) { m[j] = false; if (!a || badge(j) || (j >> 5) >= GROUND) continue;
      if (!b) m[j] = !isKey(a, j);
      else for (k = 0; k < 3; k++) if (a[j * 4 + k] !== b[j * 4 + k]) { m[j] = !isKey(a, j) || !isKey(b, j); break; }
      if (m[j]) n++; }
    m.n = n; return m; }
  /** overlayFrame(mask, gold): a 32x32 RGBA picture: the part clear, a 1-pixel gold ring round it, the rest of the pet dimmed. */
  function overlayFrame(m, gold) { var d = new Uint8ClampedArray(4096), j, x, y, g = gold || [255, 201, 60];
    function on(x, y) { return x >= 0 && y >= 0 && x < 32 && y < 32 && m[y * 32 + x]; }
    for (j = 0; j < 1024; j++) { x = j & 31; y = j >> 5; if (m[j]) continue;
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) { d[j * 4] = g[0]; d[j * 4 + 1] = g[1]; d[j * 4 + 2] = g[2]; d[j * 4 + 3] = 255; }
      else d[j * 4 + 3] = 150; }
    return { data: d, width: 32, height: 32 }; }
  function keyArt(p, hybrid) { var a = Object.assign({}, p.art, KEY); if (hybrid) a.hybrid = hybrid; return a; }
  /** the two pictures a row needs: [full, without-or-null], drawn by the real renderer (no gear: only the body's own pixels) */
  function pics(p, r) { var R = root.V2Render, h = planOf(p), st = p.stage | 0, full = R.framesWith(keyArt(p), st, [], []);
    if (r.k === 'part') { var less = Object.assign({}, h, { parts: (h.parts || []).filter(function (q) { return !(q.sp === r.q.sp && q.part === r.q.part); }) }); return [full, R.framesWith(keyArt(p, less), st, [], [])]; }
    if (r.k === 'mark' && h.shape !== 'dodo') return [full, R.framesWith(keyArt(p, Object.assign({}, h, { parts: [] })), st, [], [])];
    return [full, null]; }
  function css() { var d = root.document; if (!d || d.getElementById('hpCss')) return; var s = d.createElement('style'); s.id = 'hpCss'; s.textContent =
    '.hp-strip{display:flex;flex-direction:column;gap:5px;font-size:13px;text-align:left}.hp-h{font-weight:700;color:#e8f5ec}.hp-h small{font-weight:400;color:#93a89a;margin-left:4px}' +
    '.hp-rows{display:flex;flex-wrap:wrap;gap:5px}.hp-row{font:inherit;color:#e8f5ec;background:#18221b;border:2px solid #000;border-radius:999px;padding:4px 10px;min-height:34px;cursor:pointer}' +
    '.hp-row b{color:#93a89a;font-weight:700}.hp-row[aria-pressed="true"]{border-color:#ffc93c;box-shadow:0 0 0 2px #ffc93c}.hp-more{color:#33d6ff;font-weight:700;font-size:13px}' +
    '.hp-ov{position:absolute;left:0;top:0;background:transparent!important;border:0!important;box-shadow:none!important;image-rendering:pixelated;pointer-events:none;opacity:0}.hp-ov.on{animation:hpGlow 2.8s steps(14) forwards}' +
    '@keyframes hpGlow{0%{opacity:0}8%{opacity:1}75%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion:reduce){.hp-ov.on{animation:none;opacity:1}}';
    d.head.appendChild(s); }
  /** overlay(pic): the highlight canvas laid exactly over the pet's drawing (pic = the pet's canvas), in the drawing's own box */
  function overlay(pic) { var host = pic && pic.parentNode; if (!host) return null; var c = host.querySelector('canvas.hp-ov'), d = root.document;
    if (!c) { c = d.createElement('canvas'); c.width = 32; c.height = 32; c.className = 'hp-ov'; c.setAttribute('aria-hidden', 'true'); host.appendChild(c); }
    if (root.getComputedStyle && getComputedStyle(host).position === 'static') host.style.position = 'relative';
    c.style.left = pic.offsetLeft + 'px'; c.style.top = pic.offsetTop + 'px'; c.style.width = pic.offsetWidth + 'px'; c.style.height = pic.offsetHeight + 'px'; return c; }
  function show(c, p, r) { var R = root.V2Render; if (!c || !R || !R.framesWith || !p || !p.art) return false;
    var make = function () { var P = pics(p, r); if (!drawn(P[0]) || (P[1] && !drawn(P[1]))) return [{ data: new Uint8ClampedArray(4096), width: 32, height: 32 }]; /* still drawing: nothing yet, painted again when the worker's pictures come back */
      var m = /** @type {any} */ (region(P[0][0], P[1] && P[1][0])); if (!m.n) m = region(P[0][0], null); /* a part the body hides (or drawn the same either way): the whole pet */
      c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); return [overlayFrame(m)]; };
    if (R.lazy) R.lazy(c, make, true); else R.paint(c, make()[0]); return true; }
  /** wire(box, p, w, pic): the strip's buttons light their part on the pet's drawing (pic = its canvas) */
  function wire(box, p, w, pic) { if (!box) return; var R0 = rows(p), strip = box.querySelector('.hp-strip'); if (!strip || !R0.length) return;
    strip.onclick = function (e) { var b = e.target.closest('[data-hp]'); if (!b) return; var r = R0[+b.getAttribute('data-hp')]; if (!r) return;
      Array.prototype.forEach.call(strip.querySelectorAll('[data-hp]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      show(overlay(pic), p, r); try { var bx = pic.getBoundingClientRect(); if (bx.top < 0 || bx.bottom > (root.innerHeight || 0)) pic.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { } }; } /* the drawing scrolled away (phone): bring it back to see the part */
  /** mount(box, p, w, pic): strip + wiring in one call (empty box for a pet that is not a hybrid) */
  function mount(box, p, w, pic) { if (!box) return false; var h = stripHtml(p); box.innerHTML = h; box.hidden = !h; if (!h) return false; css(); wire(box, p, w, pic); return true; }
  root.V2HybParts = { rows: rows, stripHtml: stripHtml, mixHref: mixHref, region: region, overlayFrame: overlayFrame, pics: pics, show: show, wire: wire, mount: mount, css: css };
})(typeof window !== 'undefined' ? window : this);
