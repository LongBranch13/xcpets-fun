/* breed-endgame (Dec 4 2026, Jake approved the players doc idea 6 "lean into breeding as the endgame"; display only, no rule, price or burn change).
 * Evan, Jacob and Arvik play breeding as the real game (spreadsheets, purebred lines, carrier stats). Three pieces live here:
 *  1. 🌳 BLOODLINE SHEET: from the Family tree on the pet page / pet pop-up, the whole family of a pet: 4 generations of ancestors, every
 *     descendant (kids, grandkids ...), "Generation N", "Purebred xK" (K generations of the same species on every side) and a brag link.
 *     A fast page holds only the player's own pets, so missing ancestors and kids are read from the published pet files (V2Split.ensurePet),
 *     at most CAP_FETCH pets per sheet. Nothing is drawn from a guess: a pet that can't be read shows as "?".
 *  2. 👶 GOOBY'S DREAM (breed preview): under the Motel check-in, three babies this exact pair could make, drawn with the real pet art.
 *     Each one runs the rules' own baby roll (V2Rules.breedChild + hybridPlan, the parents' carried floors) on a made-up block hash; the real
 *     egg is rolled from the block hash when the burn confirms. Pairs with a special 1 of 1 parent show Gooby's special note instead
 *     (their babies follow other rules), so a preview never shows a baby the pair can't make.
 *  3. 👑 BEST LEGENDARIES sort (js/v2-pet-sort.js 'bestleg'): Legendaries first, strongest first. This file adds it to the My Pets sort list.
 * The 🧬 Breeders board (best bred pets and top breeders, per species) lives with the other boards in js/v2-pages.js.
 * Test: node tools/breed-endgame-test.js */
(function (window) {
  'use strict';
  var TL = ['Common', 'Uncommon', 'Rare', 'Legendary'], TC = ['#9aa3b5', '#4fd18b', '#4f9dff', '#ffc93c'], STAT = ['vigor', 'spark', 'grit', 'zoom', 'luck'];
  var CAP_FETCH = 60, DEPTH = 4, KIDS_MAX = 400;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  function V() { return window.V2Rules || null; }
  function W() { try { return window.V2Mock && V2Mock.world ? V2Mock.world() : null; } catch (e) { return null; } }
  function tip() { try { var S = window.V2Mock && V2Mock.state && V2Mock.state(); return (S && S.tip) || 0; } catch (e) { return 0; } }
  function power(p) { var v = V(); return v && v.petPower ? v.petPower(p) : STAT.reduce(function (a, k) { return a + ((p && p.stats && p.stats[k]) || 0); }, 0); }
  function spName(p) { var v = V(); try { return v && v.petSpeciesLabel ? v.petSpeciesLabel(p) : v && v.speciesLabel ? v.speciesLabel(p.species) : p.species; } catch (e) { return p ? p.species : ''; } }
  function isHyb(sp) { var v = V(); return !!(v && v.isHybrid && v.isHybrid(sp)); }

  /* ---------- pure family maths (tested) ---------- */
  /** ancestors(w, id, depth) -> levels[0..depth]: levels[0] = [id], levels[k] = 2^k slots (pet id, 0 = hatched from a mint / no parent, null = not read) */
  function ancestors(w, id, depth) { var L = [[id]];
    for (var k = 1; k <= depth; k++) { var row = []; L[k - 1].forEach(function (x) { var p = x && w.byId[x];
      if (!x) { row.push(0, 0); return; } if (!p) { row.push(null, null); return; } var par = p.parents || [];
      if (!par.length) row.push(0, 0); else row.push(par[0] || 0, par.length > 1 ? par[1] || 0 : par[0] || 0); }); L.push(row); }
    return L; }
  /** purebred(w, levels) -> K = how many full generations back every ancestor is the pet's own (non-hybrid) species. 0 = first generation is mixed or wild. */
  function purebred(w, L) { var me = w.byId[L[0][0]]; if (!me || isHyb(me.species)) return 0; var k;
    for (k = 1; k < L.length; k++) { var ok = L[k].every(function (x) { var p = x && w.byId[x]; return !!p && p.species === me.species && !isHyb(p.species); }); if (!ok) break; }
    return k - 1; }
  /** descendants(w, id, max) -> { gens: [[ids of kids], [grandkids] ...], n, best: pet|null, missing } over the loaded pets */
  function descendants(w, id, max) { var seen = {}, gens = [], cur = [id], n = 0, best = null, missing = 0; seen[id] = 1;
    while (cur.length && n < max) { var next = [];
      cur.forEach(function (x) { var p = w.byId[x]; if (!p) return; (p.children || []).forEach(function (c) { if (seen[c] || n >= max) return; seen[c] = 1; n++; next.push(c); var q = w.byId[c];
        if (!q) { missing++; return; } if (!q.dead && !q.released && (!best || power(q) > power(best))) best = q; }); });
      if (next.length) gens.push(next); cur = next; }
    return { gens: gens, n: n, best: best, missing: missing }; }
  /** dream(A, B, b, hex) -> the baby the rules' own roll gives this pair for one made-up hash, or null for a special 1 of 1 pair. */
  function dream(A, B, b, hex) { var v = V(); if (!v || !v.breedChild || !A || !B) return null;
    if (v.isContestSp && (v.isContestSp(A.species) || v.isContestSp(B.species))) return null;
    var sh = v.shardsOn && v.shardView && v.shardsOn(b), A0 = sh ? v.shardView(A, 0) : A, B0 = sh ? v.shardView(B, 0) : B;
    var c = v.breedChild(hex, A0, B0, b), stats = Object.assign({}, c.stats);
    [A, B].forEach(function (P) { (P.carried || []).forEach(function (cr) { if (stats[cr.stat] != null && stats[cr.stat] < cr.value) stats[cr.stat] = cr.value; }); }); /* carried stat floor (rules: breedOne) */
    var plan = c.hybrid && v.hybridPlan ? v.hybridPlan(hex, c.species, b) : null;
    return { species: c.species, tier: c.tier, stats: stats, hybrid: !!c.hybrid, plan: plan, power: STAT.reduce(function (a, k) { return a + (stats[k] || 0); }, 0) }; }
  function randHex() { var a = new Uint8Array(32), s = ''; try { (window.crypto || window.msCrypto).getRandomValues(a); } catch (e) { for (var i = 0; i < 32; i++) a[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < 32; j++) s += ('0' + a[j].toString(16)).slice(-2); return s; }

  /* ---------- sprites ---------- */
  function paintPet(c, p, w) { var R = window.V2Render; if (!R || !p) return; try { if (R.lazy && R.petFrames) R.lazy(c, function () { return R.petFrames(p, w); }, true); else R.paint(c, R.petFrames(p, w)[0]); } catch (e) { } }
  function babyPet(d, hex, b, i) { var PC = window.PetCore; if (!PC || !PC.generate) return null; var art = PC.generate({ blockHash: hex, petId: 'dream:' + i, blockHeight: b });
    if (d.plan) { art.species = d.plan.shape; art.hybrid = d.plan; } else art.species = d.species;
    return { id: -101 - i, name: 'Dream baby', species: d.species, tier: d.tier, stage: 3, stageName: 'Adult', stats: d.stats, art: art, care: 0, hatchBlock: b, children: [], parents: [] }; }

  /* ---------- 👶 Gooby's dream (breed preview) ---------- */
  var DR = { key: '', seeds: null };
  function dreamHtml(A, B, b) { if (!A || !B || !V() || !V().breedChild) return '';
    var v = V(); if (v.isContestSp && (v.isContestSp(A.species) || v.isContestSp(B.species))) return '';
    var k = A.id + ':' + B.id; if (DR.key !== k || !DR.seeds) { DR.key = k; DR.seeds = [randHex(), randHex(), randHex()]; }
    var cards = DR.seeds.map(function (hx, i) { var d = dream(A, B, b, hx); if (!d) return ''; var nm = d.hybrid ? (v.speciesLabel ? v.speciesLabel(d.species) : d.species) : (v.speciesLabel ? v.speciesLabel(d.species) : d.species);
      return '<div class="bd-baby" style="--tc:' + TC[d.tier] + '"><canvas width="32" height="32" class="sprite" data-bdream="' + i + '"></canvas><b>' + esc(TL[d.tier]) + '</b><span>' + esc(nm) + '</span><span class="bd-pw">⚡ ' + d.power + '</span></div>'; }).join('');
    if (!cards) return '';
    return '<div class="bd-dream" role="group" aria-label="Babies this pair could make"><div class="bd-h">💭 GOOBY’S DREAM <small>3 babies this pair could make</small></div><div class="bd-row">' + cards + '</div>' +
      '<div class="bd-foot"><button type="button" class="q bd-again" data-bdagain>🎲 Dream again</button><span class="small muted">Made with the game’s own baby roll. Your real egg is rolled from the block hash when the burn confirms.</span></div></div>'; }
  function dreamPaint(root, A, B, b) { if (!root || !DR.seeds) return; var w = W();
    /* pair-pick-fast (Dec 7 2026): the three dream babies are drawn one per task after the pair shows (~0.1 s each at phone speed, hybrids more),
     * so "PICK THIS PAIR" answers at once. Same pictures; a canvas that a newer paint replaced is skipped. */
    var cs = [].slice.call(root.querySelectorAll('canvas[data-bdream]')), seeds = DR.seeds;
    function one() { var c = cs.shift(); if (!c) return; if (c.isConnected !== false && DR.seeds === seeds) { var i = +c.getAttribute('data-bdream'), d = dream(A, B, b, seeds[i]), p = d && babyPet(d, seeds[i], b, i), R = window.V2Render;
      if (p && R) try { var f = (R.petFramesRaw || R.petFrames)(p, w); R.paint(c, f[0]); } catch (e) { } } if (cs.length) setTimeout(one, 0); }
    setTimeout(one, 0);
    var ag = root.querySelector('[data-bdagain]'); if (ag) ag.onclick = function () { DR.seeds = [randHex(), randHex(), randHex()]; var box = ag.closest('.bd-dream'); if (!box) return; var t = document.createElement('div'); t.innerHTML = dreamHtml(A, B, b); var nb = t.firstChild; if (!nb) return; box.parentNode.replaceChild(nb, box); dreamPaint(nb, A, B, b); }; }

  /* ---------- 🌳 Bloodline sheet ---------- */
  var BL = { id: null, busy: false };
  function close() { var o = $('bdSheet'); if (o) o.remove(); BL.id = null; document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function nodeHtml(w, x, self) { if (x === 0) return '<div class="bl-n bl-wild"><span>🥚</span><b>Hatched</b><small>from a mint</small></div>';
    var p = x != null && w.byId[x]; if (!p) return '<div class="bl-n bl-miss"><span>?</span><b>' + (x ? '#' + x : '') + '</b><small>not read</small></div>';
    var gone = p.dead || p.released;
    return '<a class="bl-n' + (self ? ' bl-self' : '') + (gone ? ' bl-gone' : '') + '" href="pet.html?id=' + p.id + '" style="--tc:' + (TC[p.tier] || '#9aa3b5') + '" title="' + esc(spName(p)) + '"><canvas width="32" height="32" class="sprite" data-blp="' + p.id + '"></canvas><b>' + esc(p.name || 'Pet') + '</b><small>#' + p.id + ' · ' + esc(TL[p.tier] || '') + '</small><small>⚡ ' + power(p) + (gone ? ' · 🪦' : '') + '</small></a>'; }
  function sheetHtml(w, id, note) { var p = w.byId[id]; if (!p) return '<p>Pet #' + id + ' could not be read.</p>';
    var L = ancestors(w, id, DEPTH), pure = purebred(w, L), D = descendants(w, id, KIDS_MAX), v = V(), R2 = window.V2Render, gen = R2 && R2.genOf ? R2.genOf(w, p) : v && v.genOf ? v.genOf(w, p) : null;
    var known = 0, total = 0; L.slice(1).forEach(function (r) { r.forEach(function (x) { if (x) { total++; if (w.byId[x]) known++; } }); });
    var chips = [];
    if (gen != null) chips.push('🧬 Generation ' + gen);
    if (pure > 0) chips.push('🏅 Purebred ×' + pure + (pure >= DEPTH ? '+' : ''));
    chips.push('👶 ' + fmt(D.n) + ' descendant' + (D.n === 1 ? '' : 's'));
    if (D.best) chips.push('💪 Strongest: #' + D.best.id + ' ⚡ ' + power(D.best));
    var h = '<div class="bl-top"><canvas width="32" height="32" class="sprite bl-big" data-blp="' + p.id + '"></canvas><div><h2>' + esc(p.name || 'Pet') + ' <small>#' + p.id + '</small></h2><p class="small">' + esc(TL[p.tier] || '') + ' ' + esc(spName(p)) + ' · ⚡ ' + power(p) + '</p><div class="bl-chips">' + chips.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div></div></div>';
    h += '<h3>🌳 Ancestors</h3>';
    if (L[1].every(function (x) { return x === 0; })) h += '<p class="small muted">No parents: hatched from a mint. Every family starts somewhere.</p>';
    else h += '<div class="bl-anc">' + L.map(function (row, k) { /* a slot shows only when its child slot is a real pet (no 'hatched from a mint' under a minted pet), a column only when something shows */
        var cells = row.map(function (x, i) { if (k > 1 && !L[k - 1][i >> 1]) return ''; return k > 0 && i % 2 && row[i] === row[i - 1] ? '' : nodeHtml(w, x, k === 0); }).join('');
        return cells ? '<div class="bl-col"><div class="bl-ch">' + (k === 0 ? 'Pet' : k === 1 ? 'Parents' : k === 2 ? 'Grandparents' : k === 3 ? 'Great-grandparents' : 'Great-great-grandparents') + '</div>' + cells + '</div>' : ''; }).join('') + '</div>';
    h += '<h3>👶 Descendants</h3>';
    if (!D.n) h += '<p class="small muted">No babies yet. Check in at Gooby’s No-Tail Motel to start a line.</p>';
    else h += D.gens.map(function (g, k) { var shown = g.slice(0, 24); return '<div class="bl-gen"><div class="bl-ch">' + (k === 0 ? 'Kids' : k === 1 ? 'Grandkids' : 'Generation +' + (k + 1)) + ' · ' + fmt(g.length) + '</div><div class="bl-kids">' + shown.map(function (x) { return nodeHtml(w, x); }).join('') + (g.length > shown.length ? '<span class="bl-more">+' + fmt(g.length - shown.length) + ' more</span>' : '') + '</div></div>'; }).join('');
    if (note) h += '<p class="small muted">' + esc(note) + '</p>';
    var brag = (p.name || 'My pet') + ' #' + p.id + ' on XCPETS: ' + chips.join(' · ');
    h += '<div class="bl-foot"><a class="btn" target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent('https://xcpets.fun/pet.html?id=' + p.id) + '&text=' + encodeURIComponent(brag) + '">📣 Brag about this bloodline</a><button type="button" class="q" data-blclose>Close</button></div>';
    return h; }
  function paintSheet(root, w) { root.querySelectorAll('canvas[data-blp]').forEach(function (c) { var p = w.byId[c.getAttribute('data-blp')]; if (p) paintPet(c, p, w); }); }
  /** wanted(w, id): pet ids the sheet needs that this page has not loaded (ancestors 4 deep, kids and grandkids), capped */
  function wanted(w, id) { var out = [], seen = {}; function add(x) { if (x && !w.byId[x] && !seen[x] && out.length < CAP_FETCH) { seen[x] = 1; out.push(x); } }
    ancestors(w, id, DEPTH).slice(1).forEach(function (r) { r.forEach(add); });
    var p = w.byId[id]; (p && p.children || []).forEach(function (c) { add(c); var q = w.byId[c]; (q && q.children || []).forEach(add); });
    return out; }
  function draw(id, note) { var o = $('bdSheet'), w = W(); if (!o || !w || BL.id !== id) return; var box = o.querySelector('.bl-box'); box.innerHTML = sheetHtml(w, id, note); paintSheet(box, w);
    var c = box.querySelector('[data-blclose]'); if (c) c.onclick = close; }
  /** open(id): the whole bloodline of pet #id in a sheet. Reads missing family from the published files in rounds (each round can reveal older ancestors). */
  function open(id) { id = +id; if (!id) return; css(); close(); BL.id = id;
    var o = document.createElement('div'); o.id = 'bdSheet'; o.className = 'bl-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Bloodline');
    o.innerHTML = '<div class="bl-box"><p>Reading the family…</p></div>'; o.onclick = function (e) { if (e.target === o) close(); }; document.body.appendChild(o); document.addEventListener('keydown', onKey);
    draw(id); var S = window.V2Split, rounds = 0, got = 0;
    (function more() { var w = W(); if (!w || BL.id !== id) return; var need = S && S.ensurePet ? wanted(w, id).slice(0, CAP_FETCH - got) : [];
      if (!need.length || rounds++ >= DEPTH + 1) { draw(id, got >= CAP_FETCH ? 'Showing the closest ' + CAP_FETCH + ' relatives this page could read.' : ''); return; }
      got += need.length; draw(id, 'Reading ' + need.length + ' more relative' + (need.length === 1 ? '' : 's') + '…');
      Promise.all(need.map(function (x) { return S.ensurePet(x).catch(function () { return null; }); })).then(function () { var w2 = W(); return S.dress && w2 ? S.dress(need.filter(function (x) { return w2.byId[x]; })) : 0; }).catch(function () { }).then(more); })(); }
  /* the button: under the Family tree on the pet page (#famTree) and the pet pop-up (#dInfo) */
  function addButtons() { [$('famTree'), $('dInfo')].forEach(function (host) { if (!host) return; var h = host.id === 'famTree' ? host.querySelector('h2') : [].filter.call(host.querySelectorAll('h3'), function (x) { return /Family tree/.test(x.textContent); })[0];
      if (!h || h.querySelector('.bl-open')) return; var m = /[?&]id=(\d+)/.exec(location.search), id = host.id === 'famTree' ? (m && m[1]) : null;
      if (!id) { var t = host.querySelector('.ftself a, ul.tree li, .ftnode a'); var mm = t && /#?(\d+)/.exec(t.getAttribute('href') || t.textContent); id = mm && mm[1]; }
      if (!id) return; var b = document.createElement('button'); b.type = 'button'; b.className = 'q bl-open'; b.textContent = '🌳 Whole bloodline'; b.setAttribute('data-blid', id); b.onclick = function () { open(b.getAttribute('data-blid')); }; h.appendChild(document.createTextNode(' ')); h.appendChild(b); }); }

  /* ---------- 👑 Best Legendaries in the My Pets sort list ---------- */
  function addSort() { var s = $('fSort'); if (!s || s.querySelector('option[value="bestleg"]')) return !!s; var t = s.querySelector('option[value="tier"]'); if (!t) return false;
    var o = document.createElement('option'); o.value = 'bestleg'; o.textContent = '👑 Best Legendaries'; t.parentNode.insertBefore(o, t.nextSibling); return true; }

  function css() { if ($('bdCss')) return; var st = document.createElement('style'); st.id = 'bdCss';
    st.textContent = '.bd-dream{margin:8px 0;padding:8px;border:3px solid #1a0d1f;background:#1a0d1f;color:#fff4d6;box-shadow:3px 3px 0 #000}.bd-h{font-family:Bangers,Impact,sans-serif;font-size:20px;letter-spacing:1px;color:#ffc93c;text-shadow:2px 2px 0 #000}.bd-h small{font-family:inherit;font-size:13px;color:#93a89a;margin-left:6px;text-shadow:none}' +
      '.bd-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:6px 0}.bd-baby{display:flex;flex-direction:column;align-items:center;min-width:84px;padding:4px 6px;border:2px solid #000;background:#1a0d1f;box-shadow:inset 0 -4px 0 var(--tc)}.bd-baby canvas{width:64px;height:64px;image-rendering:pixelated}.bd-baby b{color:var(--tc);font-size:12px}.bd-baby span{font-size:11px}.bd-pw{color:#ffc93c}.bd-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
      '.bl-ov{position:fixed;inset:0;z-index:9000;background:rgba(10,6,18,.72);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px}.bl-box{background:#1a0d1f;color:#f4ecd8;border:4px solid #000;box-shadow:6px 6px 0 #000;max-width:900px;width:100%;padding:14px;box-sizing:border-box}' +
      '.bl-box h2{font-family:Bangers,Impact,sans-serif;font-size:30px;letter-spacing:1px;margin:0;color:#ffc93c;text-shadow:3px 3px 0 #000}.bl-box h2 small{font-size:18px;color:#93a89a}.bl-box h3{font-family:Bangers,Impact,sans-serif;letter-spacing:1px;font-size:22px;margin:14px 0 6px;color:#fff4d6}' +
      '.bl-top{display:flex;gap:12px;align-items:center}.bl-big{width:96px;height:96px;image-rendering:pixelated;border:3px solid #000;background:#1a0d1f}.bl-chips{display:flex;flex-wrap:wrap;gap:6px}.bl-chips span{font-size:12px;font-weight:bold;padding:3px 7px;border:2px solid #000;background:#3ddc84;color:#06210f;box-shadow:2px 2px 0 #000}' +
      '.bl-anc{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px}.bl-col{display:flex;flex-direction:column;justify-content:space-around;gap:4px;min-width:104px}.bl-ch{font-size:11px;font-weight:bold;color:#b9aed0;text-transform:uppercase;letter-spacing:.5px}' +
      '.bl-n{display:flex;flex-direction:column;align-items:center;text-align:center;padding:4px;border:2px solid #000;background:#1a0d1f;color:#f4ecd8;text-decoration:none;box-shadow:inset 0 -4px 0 var(--tc,#555);min-width:96px}.bl-n canvas{width:48px;height:48px;image-rendering:pixelated}.bl-n b{font-size:12px;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bl-n small{font-size:10px;color:#93a89a}.bl-self{outline:3px solid #ffc93c}.bl-gone{opacity:.6;filter:grayscale(.7)}.bl-wild,.bl-miss{opacity:.7}.bl-wild span,.bl-miss span{font-size:28px}' +
      '.bl-gen{margin:6px 0}.bl-kids{display:flex;flex-wrap:wrap;gap:6px}.bl-more{align-self:center;font-weight:bold;color:#ffc93c}.bl-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}.bl-open{margin-left:8px;font-size:13px;vertical-align:middle}' +
      '@media(max-width:560px){.bl-ov{padding:8px}.bl-box{padding:10px}.bl-col{min-width:88px}.bl-n{min-width:84px}.bl-n canvas{width:40px;height:40px}.bl-box h2{font-size:24px}}';
    (document.head || document.documentElement).appendChild(st); }

  /* the family section is drawn after the world loads and redrawn on new worlds: a cheap look every 1.5 s (two id lookups) adds the button */
  function boot() { css(); var n = 0; (function wait() { if (!addSort() && n++ < 120) setTimeout(wait, 250); })();
    addButtons(); setInterval(function () { if (!document.hidden) addButtons(); }, 1500); }
  var api = { open: open, dreamHtml: dreamHtml, dreamPaint: dreamPaint, ancestors: ancestors, purebred: purebred, descendants: descendants, dream: dream, wanted: wanted, addButtons: addButtons };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || !window.document) return;
  window.V2BreedEnd = api;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
