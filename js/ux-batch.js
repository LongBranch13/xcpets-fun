/* XCPETS ux-batch (2026-10-16, Jake approved): UI-only layer for play.html. Battle face-off card, selection bar, controls row, origin badges,
 * inventory paper-doll + bag + collection log, gear-roll odds / crates / reveal flair. Reads the replayed world through window.V2UI (js/v2.js)
 * and V2Rules helpers; every burn still goes through the existing v2.js buttons / confirmPlans with the exact same tags and amounts. */
(function () {
  'use strict';
  function RK(p) { return window.XcFind ? XcFind.rank(p) : ((p && p.tier) || 0); } /* sort-filter audit (Dec 6 2026): the one rarity order, js/xc-find.js */
  /* power-tooltip-values (Oct 25 2026, display only): hovers show the pet's real numbers (js/v2-power-tip.js) */
  function ptA(p) { return window.V2PowerTip ? V2PowerTip.attr(V2PowerTip.power(p)) : ''; } 
  var V = window.V2Rules, U = window.V2UI, R = window.V2Render; if (!V || !U || !R) return;
  var $ = function (id) { return document.getElementById(id); }, ME = U.ME;
  var fmt = (function () { var F2 = null, F8 = null; try { F2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }); F8 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }); } catch (e) {} /* freeze-hunt: one formatter each, not a new one per number (was the top cost of drawing big pet lists) */
    return function (n) { n = Number(n); var two = Math.abs(n) >= 1 || n === 0; if (F2) return (two ? F2 : F8).format(n); return n.toLocaleString('en-US', { maximumFractionDigits: two ? 2 : 8 }); }; })(); /* >= 1: 2 decimals (hides float noise like 1,335,328.99999996) */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var TL = V.TIER_LABELS, TID = ['common', 'uncommon', 'rare', 'legendary'], SL = V.slotLabel, SLOTS = V.V2_SLOTS, STATS = ['vigor', 'spark', 'grit', 'zoom', 'luck'];
  var LSK = 'xcpets-ux-' + (ME || 'anon');
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(LSK + '-' + k)); return v == null ? d : v; } catch (e) { return d; } }
  function store(k, v) { try { localStorage.setItem(LSK + '-' + k, JSON.stringify(v)); } catch (e) { } }
  function pill(t, p) { if (p && p.resurrected) return '<span class="pill tier tier-god">God</span>'; return '<span class="pill tier tier-' + TID[t] + '">' + TL[t] + '</span>'; }
  function spL(id) { return id && typeof id === 'object' ? (V.petSpeciesLabel ? V.petSpeciesLabel(id) : V.speciesLabel(id.species)) : V.speciesLabel(id); } /* a pet object: its shown name (cross pets) */
  function power(p) { var s = p.stats || {}; return STATS.reduce(function (a, k) { return a + (s[k] || 0); }, 0); }
  function canvasFor(p, w, cls) { var c = document.createElement('canvas'); c.width = c.height = 32; c.className = cls || 'sprite'; R.lazy(c, function () { return R.petFrames(p, w); }, true); return c; }
  var lastW = null;

  // ================================================================ E. controls row (filters persist in this browser)
  var F = Object.assign({ q: '', sort: 'num', flip: false, min: 0, tier: 'all', origin: 'all', sp: 'all', sps: [] }, load('filters', {}));
  if (!Array.isArray(F.sps)) F.sps = []; /* mypets-species-filter (Oct 28 2026): ticked species (empty = All species) */
  function saveF() { store('filters', F); }
  function isHyb(p) { return !!(p.hybrid || (p.art && p.art.hybrid) || V.isHybrid(p.species)); }
  function originOf(p) { return isHyb(p) && p.parents ? 'hybrid' : p.parents && p.parents.length ? 'bred' : isHyb(p) ? 'hybrid' : 'hatched'; }
  function filtered() { return !!(F.q || F.min || F.tier !== 'all' || F.origin !== 'all' || (F.sp && F.sp !== 'all') || F.sps.length || F.flip || F.sort !== 'num'); }
  /* species-sort (2026-10-19, display only): species filter (13 hatchable species + Hybrids, owner's counts) and 'Species' sort; the community Bitcoin Wizard is never listed (he isn't an owned pet); owned player Wizards are (wiz-display-fix) */
  var SPF = ['bobo', 'chud', 'dodo', 'doge', 'kevin', 'lenny', 'mumu', 'nakamoto', 'peepo', 'pepe', 'sarutobi', 'snibby', 'wojak'];
  function spOf(p) { return isHyb(p) ? 'hybrid' : p.species; }
  function spName(id) { return id === 'hybrid' ? 'Hybrids' : id === 'kevin' ? 'Kevin' : spL(id); }
  function rosterOn() { var w = lastW; return w && w._roster && !w._full ? w._roster : null; }
  function paintSpecies(pets) { var sel = $('fSpecies'); if (!sel) return; var c = { all: pets.length }, r = rosterOn(), deadTab = U.cem && U.cem();
    var src = r && (deadTab ? r.deadSpecies : r.species);
    if (r && src && Object.keys(src).length) { c.all = deadTab ? r.dead : r.alive; Object.keys(src).forEach(function (k) { c[k] = src[k]; }); c.hybrid = deadTab ? (r.deadHybrid || 0) : (r.hybrid || 0); }
    else pets.forEach(function (p) { var k = spOf(p); c[k] = (c[k] || 0) + 1; });
    /* wiz-display-fix (Oct 20 2026, display only): player Bitcoin Wizards / Lord Kek / any other non-hybrid species the list doesn't know get an option when owned */
    var extra = Object.keys(c).filter(function (k) { return k !== 'all' && k !== 'hybrid' && SPF.indexOf(k) < 0; }), list = SPF.concat(extra).sort(function (a, b) { return spName(a).toLowerCase() < spName(b).toLowerCase() ? -1 : 1; });
    var h = '<option value="all">All (' + fmt(c.all) + ')</option>' + list.concat(['hybrid']).map(function (k) { return '<option value="' + k + '">' + esc(spName(k)) + ' (' + fmt(c[k] || 0) + ')</option>'; }).join('');
    if (sel.__h !== h) { sel.innerHTML = h; sel.__h = h; } sel.value = F.sp || 'all'; }
  /* mypets-species-filter (owner Oct 28 2026: "want show only certain species in the sorts"). DISPLAY ONLY, no burn, no rule change.
   * '🐾 All species ▾' sits next to ↕️ Sort. It opens a tick list: All species (clears it) + each species and Hybrids, each with how many
   * of your pets it has. Tick one or more: only those pets show (works with Find and Sort). Saved with the other filters (F.sps).
   * While it is on, Select all, the checked count, 🍖 Feed selected and the sticky Feed bar only use the checked pets that are shown. */
  function spsList(c) { var extra = Object.keys(c).filter(function (k) { return k !== 'all' && k !== 'hybrid' && SPF.indexOf(k) < 0; });
    return SPF.concat(extra).sort(function (a, b) { return spName(a).toLowerCase() < spName(b).toLowerCase() ? -1 : 1; }).concat(['hybrid']); }
  function spsLabel() { var n = F.sps.length; return '🐾 ' + (!n ? 'All species' : n <= 2 ? F.sps.map(spName).join(', ') : n + ' species') + ' ▾'; }
  function spsOpen(on) { var bx = $('fSpBox'), bt = $('fSpBtn'); if (!bx || !bt) return; bx.hidden = !on; bt.setAttribute('aria-expanded', String(!!on)); }
  function spsSet(list) { F.sps = list; saveF(); U.render(); }
  function spsMount() { if ($('fSpWrap')) return true; var ps = document.querySelector('#ctlRow .psort'); if (!ps) return false;
    var wr = document.createElement('span'); wr.id = 'fSpWrap'; wr.className = 'small psp';
    wr.innerHTML = '<button type="button" class="q" id="fSpBtn" aria-haspopup="true" aria-expanded="false" aria-controls="fSpBox" title="Show only the species you tick">' + esc(spsLabel()) + '</button>' +
      '<div class="psp-box" id="fSpBox" role="group" aria-label="Show only these species" hidden></div>';
    ps.parentNode.insertBefore(wr, ps.nextSibling);
    if (!$('fSpCss')) { var st = document.createElement('style'); st.id = 'fSpCss';
      st.textContent = '#petsPanel .psp{position:relative;display:inline-flex}#petsPanel .psp>.q{white-space:nowrap}' +
        '#petsPanel .psp-box{position:absolute;left:0;top:100%;margin-top:4px;z-index:40;background:#0a0f0b;border:2px solid #000;border-radius:8px;box-shadow:4px 4px 0 #000;padding:6px;min-width:220px;max-height:60vh;overflow:auto;display:flex;flex-direction:column;gap:2px}' +
        '#petsPanel .psp-box[hidden]{display:none}#petsPanel .psp-box label{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:6px;cursor:pointer;white-space:nowrap;min-height:32px}' +
        '#petsPanel .psp-box label:hover{background:#1f2d23}#petsPanel .psp-box label.zero{opacity:.5}#petsPanel .psp-box .psp-n{margin-left:auto;padding-left:12px}#petsPanel .psp-box .psp-all{border-bottom:1px solid #1f2d23;margin-bottom:2px}' +
        '#petsPanel .psp-box input{width:18px;height:18px;margin:0;flex:0 0 auto}#petsPanel .psp-box .psp-done{margin-top:4px;align-self:flex-end}' +
        '@media (max-width:640px){#petsPanel .ctlrow .psp{order:5;flex:1 1 100%;min-width:0}#petsPanel .ctlrow #fShowingSlot{order:6}#petsPanel .ctlrow .psp>.q{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis}#petsPanel .psp-box{right:0;min-width:0;max-height:55vh}}'; /* phone: own line under Sort, so Sort keeps its width */
      document.head.appendChild(st); }
    $('fSpBtn').onclick = function (e) { e.stopPropagation(); spsOpen($('fSpBox').hidden); };
    $('fSpBox').addEventListener('click', function (e) { e.stopPropagation(); if (e.target.closest('.psp-done')) spsOpen(false); });
    $('fSpBox').addEventListener('change', function (e) { var cb = e.target; if (!cb || !cb.matches('input[data-sp]')) return; var k = cb.getAttribute('data-sp');
      if (k === 'all') return spsSet([]);
      var L = F.sps.filter(function (x) { return x !== k; }); if (cb.checked) L.push(k); spsSet(L); });
    document.addEventListener('click', function (e) { var bx = $('fSpBox'); if (bx && !bx.hidden && !e.target.closest('#fSpWrap')) spsOpen(false); });
    document.addEventListener('keydown', function (e) { var bx = $('fSpBox'); if (e.key === 'Escape' && bx && !bx.hidden) { spsOpen(false); $('fSpBtn').focus(); } });
    return true; }
  function paintSps(pets) { if (!spsMount()) return; var c = { all: pets.length }, r = rosterOn(), deadTab = U.cem && U.cem();
    var src = r && (deadTab ? r.deadSpecies : r.species);
    if (r && src && Object.keys(src).length) { c.all = deadTab ? r.dead : r.alive; Object.keys(src).forEach(function (k) { c[k] = src[k]; }); c.hybrid = deadTab ? (r.deadHybrid || 0) : (r.hybrid || 0); }
    else pets.forEach(function (p) { var k = spOf(p); c[k] = (c[k] || 0) + 1; });
    var on = new Set(F.sps), h = '<label class="psp-all"><input type="checkbox" data-sp="all"' + (on.size ? '' : ' checked') + '> All species <span class="psp-n muted">' + fmt(c.all) + '</span></label>' +
      spsList(c).map(function (k) { var n = c[k] || 0; return '<label' + (n || on.has(k) ? '' : ' class="zero"') + '><input type="checkbox" data-sp="' + esc(k) + '"' + (on.has(k) ? ' checked' : '') + '> ' + esc(spName(k)) + ' <span class="psp-n muted">' + fmt(n) + '</span></label>'; }).join('') +
      '<button type="button" class="q psp-done">Done</button>';
    var bx = $('fSpBox'); if (bx.__h !== h) { var st = bx.scrollTop; bx.innerHTML = h; bx.__h = h; bx.scrollTop = st; }
    var bt = $('fSpBtn'), lb = spsLabel(); if (bt.textContent !== lb) bt.textContent = lb; bt.classList.toggle('on', !!F.sps.length); }
  /* rarity-filter-1107 (display only): the old 'Rarity' filter (F.tier / #fTier, hidden since mypets-top) comes back as 8-bit pill buttons
   * under the controls: All + Common, Uncommon, Rare, Legendary, each with how many of this player's pets it has. One tap = only that rarity
   * (works with Find, Sort, Species, Starred and paging; saved with the other filters; Reset clears it). Only the 4 public tiers are shown. */
  var RAR = [['all', 'All'], ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['legendary', 'Legendary']], RAR_ID = ['common', 'uncommon', 'rare', 'legendary'];
  function rarMount() { if ($('fRarRow')) return true; var row = $('ctlRow'); if (!row) return false;
    var d = document.createElement('div'); d.id = 'fRarRow'; d.className = 'rarpills'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Show only this rarity');
    row.parentNode.insertBefore(d, row.nextSibling);
    if (!$('fRarCss')) { var st = document.createElement('style'); st.id = 'fRarCss';
      st.textContent = '#petsPanel .rarpills{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}' +
        '#petsPanel .rarpill{font:inherit;font-size:12px;cursor:pointer;padding:5px 10px;min-height:32px;border:2px solid #000;border-radius:999px;box-shadow:2px 2px 0 #000;background:#16211a;color:#dfe;display:inline-flex;align-items:center;gap:6px}' +
        '#petsPanel .rarpill .n{opacity:.75}#petsPanel .rarpill:active{transform:translate(2px,2px);box-shadow:none}#petsPanel .rarpill.zero{opacity:.45}' +
        '#petsPanel .rarpill[data-r=common]{border-color:#000}#petsPanel .rarpill[data-r=uncommon] .dot{background:#5fd35f}#petsPanel .rarpill[data-r=rare] .dot{background:#4aa3ff}#petsPanel .rarpill[data-r=legendary] .dot{background:#ffcc33}#petsPanel .rarpill[data-r=common] .dot{background:#bbb}' +
        '#petsPanel .rarpill .dot{width:8px;height:8px;display:inline-block;border:1px solid #000}' +
        '#petsPanel .rarpill[aria-pressed=true]{background:#ffe066;color:#111}#petsPanel .rarpill[aria-pressed=true] .n{opacity:1}' +
        '@media (max-width:640px){#petsPanel .rarpills{gap:5px}#petsPanel .rarpill{padding:4px 8px;font-size:11px}}';
      document.head.appendChild(st); }
    d.addEventListener('click', function (e) { var b = e.target.closest('.rarpill'); if (!b) return; var r = b.getAttribute('data-r');
      F.tier = (r === F.tier && r !== 'all') ? 'all' : r; if ($('fTier')) $('fTier').value = F.tier; saveF(); U.render(); });
    return true; }
  function paintRar(pets) { if (!rarMount()) return; var c = { all: pets.length };
    pets.forEach(function (p) { var k = RAR_ID[p.tier]; if (k) c[k] = (c[k] || 0) + 1; });
    var cur = RAR_ID.indexOf(F.tier) >= 0 ? F.tier : 'all';
    var h = RAR.map(function (r) { var n = c[r[0]] || 0; return '<button type="button" class="rarpill' + (n || r[0] === cur ? '' : ' zero') + '" data-r="' + r[0] + '" aria-pressed="' + (r[0] === cur) + '">' + (r[0] === 'all' ? '' : '<span class="dot"></span>') + esc(r[1]) + ' <span class="n">' + fmt(n) + '</span></button>'; }).join('');
    var d = $('fRarRow'); if (d.__h !== h) { d.innerHTML = h; d.__h = h; } }
  /* the checked pets that are on the (filtered) list; with no species ticked this is every checked pet, as before */
  function spsShown(ids) { if (!F.sps.length) return ids; var w = lastW || U.world(), sh = new Set(U.petList(w).map(function (p) { return p.id; })); return ids.filter(function (id) { return sh.has(Number(id)); }); }
  window.UXB = {};
  /* pet-flow-smoother: after a hatch review, My Pets shows Rarest first unless the player already picked a sort (display only) */
  UXB.afterHatch = function () { if (F.sort === 'num' && !F.flip) { F.sort = 'tier'; saveF(); try { bindControls(); U.render(); } catch (e) { } } };
  UXB.spsOn = function () { return F.sps.length > 0; }; UXB.spsKey = function () { return F.sps.slice().sort().join(','); }; UXB.shownSel = function (ids) { return spsShown(ids); }; /* mypets-species-filter */
  UXB.power = power; /* My Pets 'Power' sort: same measure as the ranking Power board and the fighter picker */
  UXB.filterKey = function () { return JSON.stringify(F); }; /* everything UXB.filters() reads, for V2UI.petList's per-task memo */
  UXB.filters = function () { var q = String(F.q || '').trim().toLowerCase().replace(/^#/, ''), SM = window.V2PetSearch && String(F.q || '').trim() ? V2PetSearch.matcher(F.q, lastW || U.world()) : null; /* species-ranks-split: free-text AND search, or an exact id list (js/v2-pet-search.js) */
    return { flip: !!F.flip, spKey: function (p) { return isHyb(p) ? '~' + spL(p).toLowerCase() : spL(p).toLowerCase(); }, keep: function (p) { if (p.tier < (F.min || 0)) return false; if (F.origin !== 'all' && originOf(p) !== F.origin) return false; if (F.sp && F.sp !== 'all' && spOf(p) !== F.sp) return false; if (F.sps.length && F.sps.indexOf(spOf(p)) < 0) return false;
      if (SM) return SM(p);
      if (q) { if (/^\d+$/.test(q)) return Number(p.id) === parseInt(q, 10); return String(p.name || '').toLowerCase().indexOf(q) >= 0 || spL(p).toLowerCase().indexOf(q) >= 0; } return true; } }; };
  /* quick-chips (Dec 3 2026, Jake: "Will it still be easy or be even easier to sort them?"): one tap for the four lists players look for most.
   * A chip only fills the Find box with a whole-word search (js/v2-pet-search.js), so Sort, ⚙️ More filters and Select all keep working on it. */
  var CHIPS = [['egg', '🥚 Eggs'], ['hungry', '🍖 Hungry'], ['mythic', '🌕 Mythic'], ['starred', '★ Starred']];
  function quickChips(upd) { var row = $('ctlRow'); if (!row || !row.parentNode) return; var box = $('petChips');
    if (!box) { box = document.createElement('div'); box.id = 'petChips'; box.className = 'petchips'; box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', 'Quick filters'); row.parentNode.insertBefore(box, row);
      box.innerHTML = CHIPS.map(function (c) { return '<button type="button" class="petchip" data-chip="' + c[0] + '">' + c[1] + '</button>'; }).join('');
      box.onclick = function (e) { var b = e.target.closest && e.target.closest('.petchip'); if (!b) return; var q = b.getAttribute('data-chip'); $('fSearch').value = (F.q || '').trim().toLowerCase() === q && q ? '' : q; mark(); upd(); }; }
    function mark() { var cur = String($('fSearch').value || '').trim().toLowerCase(); Array.prototype.forEach.call(box.querySelectorAll('.petchip'), function (b) { var on = b.getAttribute('data-chip') === cur; b.classList.toggle('on', on); b.title = on ? 'Tap again to show every pet' : ''; b.setAttribute('aria-pressed', String(on)); }); }
    mark(); if (!box._m) { box._m = 1; $('fSearch').addEventListener('input', mark); } }
  function bindControls() {
    $('fSort').value = F.sort; $('fTier').value = F.tier; $('fMin').value = String(F.min); $('fOrigin').value = F.origin; $('fSearch').value = F.q; $('fHide').value = '-1'; if ($('fSpecies')) $('fSpecies').value = F.sp || 'all';
    function upd() { F.sort = $('fSort').value; F.tier = $('fTier').value; F.min = Number($('fMin').value) || 0; F.origin = $('fOrigin').value; F.q = $('fSearch').value; if ($('fSpecies')) F.sp = $('fSpecies').value; saveF(); (U.renderList || U.render)(); } /* filters only change the list: no full page render */
    ['fSort', 'fTier', 'fMin', 'fOrigin', 'fSpecies'].forEach(function (id) { $(id).onchange = upd; });
    var t; $('fSearch').oninput = function () { clearTimeout(t); t = setTimeout(upd, 200); }; if (window.V2PetSearch && V2PetSearch.bindPaste) V2PetSearch.bindPaste($('fSearch'));
    quickChips(upd);
    if ($('fSearch') && $('fSearch').placeholder.indexOf('paste') < 0) $('fSearch').placeholder = 'Find: name, species, weird, or paste pet #s';
    $('fDir').onclick = function () { F.flip = !F.flip; saveF(); (U.renderList || U.render)(); };
    $('fReset').onclick = function (e) { e.preventDefault(); F = { q: '', sort: 'num', flip: false, min: 0, tier: 'all', origin: 'all', sp: 'all', sps: [] }; saveF(); bindControls(); U.render(); };
    $('ctlToggle').onclick = function () { var o = $('ctlRow').classList.toggle('open'); this.setAttribute('aria-expanded', String(o)); };
  }
  function paintControls(w) {
    lastW = w;
    var asc = F.sort === 'num' ? !F.flip : F.flip; $('fDir').textContent = asc ? '🔼' : '🔽'; $('fDir').title = F.sort === 'num' ? (asc ? 'Lowest number first' : 'Highest number first') : (F.flip ? 'Reversed' : 'Normal order');
    var alive = U.mine(w).filter(function (p) { return !p.dead; }); paintSpecies(U.cem() ? U.mine(w).filter(function (p) { return p.dead; }) : alive); paintSps(U.cem() ? U.mine(w).filter(function (p) { return p.dead; }) : alive); paintRar(U.cem() ? U.mine(w).filter(function (p) { return p.dead; }) : alive); var shown = U.cem() ? null : U.petList(w);
    var iq = window.V2PetSearch && V2PetSearch.idQuery && V2PetSearch.idQuery(F.q), idLine = '';
    if (iq && iq.mode === 'bad') idLine = 'Those entries are not pet numbers. Nothing was selected.';
    else if (iq && iq.mode === 'ids' && shown) { var set = {}, hit = 0; iq.ids.forEach(function (id) { set[id] = 1; }); alive.forEach(function (p) { if (set[p.id]) hit++; });
      idLine = fmt(shown.length) + ' shown · ' + fmt(hit) + ' of ' + fmt(iq.pasted) + ' IDs in this list' + (iq.pasted - hit > 0 ? ' · ' + fmt(iq.pasted - hit) + ' not here' : '') + (iq.capped ? ' · first ' + fmt(V2PetSearch.ID_CAP) + ' only' : ''); }
    var rw = lastW, rr = rw && rw._roster && !rw._full ? rw._roster : null;
    $('fShowing').textContent = idLine || (rr ? fmt(alive.length) + ' of ' + fmt(rr.alive) + ' loaded' : (shown ? fmt(shown.length) + ' of ' + fmt(alive.length) + ' pets match' : '')); /* bigfix: the cards themselves page 150 at a time (see #petPager) */
    $('fReset').style.display = filtered() ? '' : 'none';
    $('ctlToggle').textContent = '⚙️ More filters' + ((F.origin !== 'all' || (F.sp && F.sp !== 'all') || F.flip) ? ' •' : ''); /* pet-flow-smoother: Sort and Show (minimum rarity) sit outside, so the dot only flags the hidden filters */
  }

  // ================================================================ F. origin badges
  UXB.origin = function (p, w) { var o = originOf(p), par = p.parents || [];
    function lk(id) { var q = w.byId[id]; return '<a href="pet.html?id=' + id + '" data-jump="' + id + '">#' + id + '</a>' + (o === 'hybrid' && q ? ' ' + esc(spL(q)) : ''); }
    /* glitch-display-1102: quest jackpot eggs, grant eggs and Electric Eggs get their own origin chip (they were 'Hybrid' or 'Hatched from an egg burn') */
    var og = window.V2Render && V2Render.originOf ? V2Render.originOf(w, p) : null;
    if (og && og.kind !== 'bred' && og.kind !== 'hybrid' && og.kind !== 'hatched' && og.kind !== 'live') return '<span class="chip origin" title="' + esc(og.title) + '">' + esc(og.chip) + (p.jackpot ? ' ' + lk(p.jackpot.from) : '') + '</span>';
    if (o === 'hatched') return '<span class="chip origin" title="' + esc(og ? og.title : 'Hatched from an egg burn') + '">🥚 Hatched</span>';
    var two = par.length >= 2, bonus = p.breedBonus ? ' <span title="Bred true: same-species bonus (' + esc(p.breedBonus.kind || 'bonus') + ')">✨</span>' : '', R = window.V2Render;
    var bf = two && R && R.bredFrom ? R.bredFrom(w, p, true) : '';
    if (o === 'hybrid') return '<span class="chip origin hybrid">🧬 ' + (two ? lk(par[0]) + ' × ' + lk(par[1]) : 'Hybrid') + bonus + '</span>' + bf;
    if (bf) return bf.replace(/<\/span>$/, bonus + '</span>');
    return '<span class="chip origin bred">💞 Bred' + bonus + '</span>'; };
  function jump(id) { var c = document.querySelector('#pets .pet.card[data-pid="' + id + '"]'); if (c && window.V2UI && V2UI.realCard) c = V2UI.realCard(c); /* on-screen cards: a shell becomes the real card first */ if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); setTimeout(function () { c.classList.remove('flash'); }, 1600); } else U.detail(Number(id)); }

  // ================================================================ D. selection: tri-state, tap/shift-range, sticky bar with costs
  var lastTap = null;
  UXB.cardTap = function (id, e) { var S = U.S(), w = U.world(), shift = !!(e && e.shiftKey && lastTap != null), list = shift ? U.petList(w).filter(function (p) { return !p.dead; }).map(function (p) { return p.id; }) : []; /* wallet-ladder: the sorted list only for a shift range (it sorted all 40,000 pets on every tap) */
    if (shift && list.indexOf(lastTap) >= 0 && list.indexOf(id) >= 0) { var a = list.indexOf(lastTap), b = list.indexOf(id), lo = Math.min(a, b), hi = Math.max(a, b), on = S.sel.indexOf(lastTap) >= 0;
      list.slice(lo, hi + 1).forEach(function (x) { var i = S.sel.indexOf(x); if (on && i < 0) S.sel.push(x); if (!on && i >= 0) S.sel.splice(i, 1); }); }
    else { var i = S.sel.indexOf(id); if (i >= 0) S.sel.splice(i, 1); else S.sel.push(id); }
    lastTap = id; U.save(); U.selUi(); };
  function sum(plans) { return plans.reduce(function (a, p) { return a + (Number(p.amount) || 0); }, 0); }
  /* smooth-select (Nov 26 2026, play-test robot: Select froze Evan's page): the "Feed all hungry" price on this bar planned a meal for every hungry
   * pet (40,000+) on every tick of a box. It does not depend on the ticks, so it is planned once per world, tip, hungry list, discards and unconfirmed
   * burns. Label only: the button still plans fresh when pressed. */
  var HQ = { w: null, k: null, q: null };
  function hqKey(w, hungry) { var u = window.V2UI || {}, pt = '', hd = '', dh = ''; try { pt = u.myPendingTags ? u.myPendingTags().join(',') : ''; hd = u.hiddenIds ? u.hiddenIds().join(',') : ''; dh = window.__demo && __demo.hiddenIds ? __demo.hiddenIds().join(',') : ''; } catch (e) { return Math.random(); }
    var h = 0; for (var i = 0; i < hungry.length; i++) h = (h * 31 + hungry[i].id + (Number(hungry[i].nextMeal) || 0) * 7) % 2147483647;
    return [w.tip, ME, hungry.length, h, (w.pets || []).length, pt, hd, dh].join('|'); }
  UXB.sel = function () { var w = lastW || U.world(), S = U.S(), alive = U.mine(w).filter(function (p) { return !p.dead; }), shown = U.petList(w).filter(function (p) { return !p.dead; });
    var selS0 = new Set(S.sel), onShown = shown.filter(function (p) { return selS0.has(p.id); }).length, cb = $('selAll');
    /* one-selected-set (Dec 7 2026): the count is the set every bulk action uses (V2UI.pickIds: checked, living, not discarded, and while species
     * are ticked only the shown ones), so the number on the bar is the number of pets Feed / Discard / Roll selected act on */
    var act = U.pickIds ? U.pickIds() : S.sel, n = act.length; /* the live world, as the buttons read it when pressed */
    cb.checked = shown.length > 0 && onShown === shown.length; cb.indeterminate = onShown > 0 && onShown < shown.length;
    if (F.sps.length) { var hidN = (U.pickIds ? U.pickIds(null, true).length : S.sel.length) - n; $('selCount').textContent = fmt(n) + ' of ' + fmt(shown.length) + ' shown selected' + (hidN > 0 ? ' (+' + fmt(hidN) + ' not shown, left out)' : ''); } else /* mypets-species-filter */
    $('selCount').textContent = fmt(n) + ' of ' + fmt(shown.length) + ' selected';
    var bar = $('selBar'); bar.hidden = !n; document.body.classList.toggle('has-sel', !!n); if (n && $('bFeedSel')) $('bFeedSel').disabled = false;
    /* wallet-ladder (Nov 28 2026): the count above follows each tap at once; the prices below (Feed all hungry, Roll gear, Auto-equip, Feed
     * selected) are planned once the taps stop. Planning them on every tap cost ~200 ms a tap at phone speed on a 40,000-pet wallet. Labels
     * only: every button plans fresh when pressed. */
    clearTimeout(selPT); selPT = setTimeout(function () { selPT = 0; try { selPrice(); } catch (e) { } }, 250);
  };
  var selPT = 0;
  UXB.selFlush = function () { if (selPT) { clearTimeout(selPT); selPT = 0; selPrice(); } };
  /* First Mythic hold (Dec 3 2026, js/v2-myth-hold.js): the Feed all hungry label prices the same pets the button feeds */
  function mhKeep(w, ids) { try { var m = window.V2MythHold && V2MythHold.split(w, ME, ids, (w.tip || 0) + 1); return m ? m.keep : ids; } catch (e) { return ids; } }
  function selPrice() { var w = lastW || U.world(), S = U.S(), alive = U.mine(w).filter(function (p) { return !p.dead; }), act = U.pickIds ? U.pickIds() : spsShown(S.sel.slice()), n = act.length; /* one-selected-set: the same set as the buttons */
    /* feed-all-pause (Oct 27 2026): window.XCPETS_FEED_ALL_PAUSED (js/v2.js) = Feed all hungry stays hidden, so skip its label */
    var FAP = window.XCPETS_FEED_ALL_PAUSED === true, FQ = window.V2UI && V2UI.feedSelQueue ? V2UI.feedSelQueue : FAP && window.V2UI && V2UI.feedQueue ? V2UI.feedQueue : V.feedQueue; /* feed-all-unpause: Feed selected label = its list-burn plan */
    var eo = V2Own.eatOpts ? V2Own.eatOpts(ME) : undefined, hungry = alive.filter(function (p) { return V2Own.canEat(p, ME, eo); }) /* discards-never-nag (Dec 4 2026): a pet being discarded is not hungry here either */, hqK = hqKey(w, hungry), hq = FAP ? [] : HQ.w === w && HQ.k === hqK ? HQ.q : (HQ = { w: w, k: hqK, q: (V.feedRunsOn && window.V2UI && V2UI.feedQueue && V.feedRunsOn(w.tip || 0) ? V2UI.feedQueue(w, ME, mhKeep(w, hungry.map(function (p) { return p.id; }).filter(function (id) { return !(window.__demo && __demo.hiddenIds && __demo.hiddenIds().indexOf(id) >= 0); }))) : V.feedQueue(w, ME, hungry.map(function (p) { return p.id; }))) }).q;
    if (V.feedRunsOn && V.feedRunsOn(w.tip || 0)) hungry = hq.reduce(function (a, q) { return a.concat(q.petIds || (q.petId != null ? [q.petId] : [])); }, []); /* feed-all-one-burn: count only the pets the burn feeds (Mythics never eat) */
    if (!FAP) $('bFeedHungry').innerHTML = 'Feed all hungry <span class="cost">(' + fmt(hungry.length) + ' pet' + (hungry.length === 1 ? '' : 's') + ' · ' + fmt(sum(hq)) + ' XCPETS · ' + fmt(hq.length) + ' burn' + (hq.length === 1 ? '' : 's') + ')</span>'; if (!FAP) $('bFeedHungry').disabled = !hungry.length;

    if ($('bRelease')) $('bRelease').hidden = !!(window.V2Rules && V2Rules.retiredUI && window.V2UI && V2UI.world && V2Rules.retiredUI(V2UI.world())); if ($('bRelease')) $('bRelease').disabled = !n; if ($('bRelease')) $('bRelease').title = n ? 'Release ' + n + ' selected pet' + (n === 1 ? '' : 's') + ' (a burn, final)' : 'Select pets first';
    if (window.V2LairQoL && V2LairQoL.mount && document.getElementById('lairQol')) { try { V2LairQoL.mount(w); if (window.V2Shop && V2Shop.refreshRoll) V2Shop.refreshRoll(); } catch (e) { } }
    /* mypets-checkbox (owner Oct 28 2026): Roll gear / Auto-equip (Rare Room) act on the checked pets again (was starred pets) */
    var sIds = U.pickIds ? U.pickIds(w) : S.sel.slice(), rn0 = Math.max(1, Math.min(10, Number($('rollN').value) || 1)), rq0 = V.rollQueue(w, ME, sIds, rn0), aePlan = window.V2LairQoL && V2LairQoL.autoEquipOps ? V2LairQoL.autoEquipOps : null, ae0 = aePlan ? aePlan(w, ME, sIds, S.tip) : null; /* Nov 25 2026 (Jake: Select all on 3,000 new pets froze the page): before the Rare Room code loads, this fell back to V2Rules.autoEquipOps, which walks every piece in the world for every open slot of every selected pet (2+ s per tick on a fast page). The label waits for the fast planner; the button still plans on click. */
    $('bRoll').innerHTML = 'Roll gear ' + rn0 + ' time' + (rn0 === 1 ? '' : 's') + ' <span class="cost">' + (rq0.length ? fmt(rq0.length) + ' roll' + (rq0.length === 1 ? '' : 's') + ' · ' + fmt(sum(rq0)) + ' XCPETS · ' + fmt(sIds.length) + ' selected' : fmt(V.COSTS.roll) + ' XCPETS per roll · select pets first') + '</span>'; $('bRoll').disabled = !rq0.length;
    $('bAuto').innerHTML = '✨ Auto-equip <span class="cost">' + (ae0 && ae0.length ? ae0.length + ' piece' + (ae0.length === 1 ? '' : 's') + ' · free' : '') + '</span>'; $('bAuto').disabled = ae0 ? !ae0.length : !sIds.length;
    if (!n) return;
    var ids = act.slice(), idS = new Set(ids), fq = ids.length > 200 ? V2Own.ownerPets(w, ME).filter(function (p) { return p.owner === ME && p.hungry && idS.has(p.id); }).map(function (p) { return { amount: p.nextMeal, petId: p.id }; }) : FQ(w, ME, ids), rn = Math.max(1, Math.min(10, Number($('rollN').value) || 1)), rq = V.rollQueue(w, ME, ids, rn);
    /* sticky-feed-bar: the bar is about feeding only (roll gear / auto-equip moved to the Lair, same #bRoll/#bAuto handlers). */
    var fedN = fq.reduce(function (t, x) { return t + ((x.petIds && x.petIds.length) || (x.petId != null ? 1 : 0) || 1); }, 0);
    $('selBarCount').innerHTML = '<b>' + fmt(n) + '</b> selected';
    var exact = ids.length <= 200; /* mypets-checkbox: the burn count is shown when the plan is exact (up to 200 checked); bigger plans show it in the confirm box */
    $('selMeal').innerHTML = fq.length ? '🍖 <b>' + fmt(fedN) + '</b> hungry · meal ' + (exact ? '' : 'up to ') + '<b>' + fmt(sum(fq)) + '</b> XCPETS' + (exact ? ' · <b>' + fmt(fq.length) + '</b> burn' + (fq.length === 1 ? '' : 's') : '') : '😋 all fed today';
    $('bFeedSel').innerHTML = 'Feed ' + (fq.length ? fmt(fedN) : '') + ' <span class="cost">' + (fq.length ? (exact ? '' : 'up to ') + fmt(sum(fq)) + ' XCPETS' : 'nothing to feed') + '</span>'; $('bFeedSel').disabled = !fq.length;
    $('selWhy').textContent = '';
  }
  function bindSel() {
    $('selAll').onchange = function () { var w = U.world(), S = U.S(), shown = U.petList(w).filter(function (p) { return !p.dead; }).map(function (p) { return p.id; });
      var selS = new Set(S.sel), shS = new Set(shown), all = shown.every(function (id) { return selS.has(id); });
      if (all) S.sel = S.sel.filter(function (id) { return !shS.has(id); }); else shown.forEach(function (id) { if (!selS.has(id)) { selS.add(id); S.sel.push(id); } });
      U.save(); U.selUi(); };
    $('rollN').oninput = function () { UXB.sel(); };
    $('pets').addEventListener('click', function (e) { var a = e.target.closest('[data-jump]'); if (!a) return; e.preventDefault(); e.stopPropagation(); jump(a.getAttribute('data-jump')); }, true);
  }

  // ================================================================ G. odds (computed from the live pool() + slot rules)
  function slotOdds(p, slot) { var P = V.pool(slot, p.species, p.tier), tot = P.reduce(function (a, e) { return a + e.w; }, 0), t = [0, 0, 0, 0], sig = 0, hat = 0;
    P.forEach(function (e) { t[e.it.tier] += e.w; if (e.it.exclusive) { sig += e.w; if (slot === 'head') hat += e.w; } });
    return { n: P.length, tot: tot, tier: t.map(function (x) { return tot ? x / tot : 0; }), sig: tot ? sig / tot : 0, hat: tot ? hat / tot : 0 }; }
  function oneIn(x) { return x > 0 ? '~1 in ' + fmt(Math.max(1, Math.round(1 / x))) : 'no chance'; }
  function oddsHtml(p, compact) { var open = p.openSlots || [], k = open.length || 1, sigHat = 0, sigAny = 0, rows = '';
    open.forEach(function (sl) { var o = slotOdds(p, sl); sigHat += o.hat / k; sigAny += o.sig / k;
      rows += '<tr><td>' + esc(SL(sl)) + '</td>' + o.tier.map(function (x, i) { return '<td class="num t' + i + '">' + (x ? (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%' : '–') + '</td>'; }).join('') + '<td class="num">' + o.n + '</td></tr>'; });
    var lead = p.tier === 3 ? 'Next roll: <b>' + oneIn(sigHat) + '</b> for your signature hat · ' + oneIn(sigAny) + ' for any ★ piece' : '★ signature pieces only roll on Legendary pets. This ' + TL[p.tier] + ' pet rolls gear up to ' + TL[p.tier] + '.';
    var locked = SLOTS.filter(function (s) { return open.indexOf(s) < 0; });
    return '<div class="oddsbox' + (compact ? ' compact' : '') + '"><div class="small">🎲 ' + lead + '</div>' + (compact ? '' : '<div class="small muted">Each roll picks one of the ' + k + ' open slot' + (k === 1 ? '' : 's') + ' at random (' + (100 / k).toFixed(0) + '% each), then a piece by weight. Owning copies makes repeats a bit rarer (×0.9 per copy).</div>') +
      '<div class="tw"><table class="odds small"><tr><th>Slot</th><th class="num">C</th><th class="num">U</th><th class="num">R</th><th class="num">L</th><th class="num">pieces</th></tr>' + rows + '</table></div>' + (locked.length && !compact ? '<div class="small muted">Locked: ' + locked.map(SL).join(', ') + '</div>' : '') + '</div>'; }
  UXB.petOdds = function (p, w) { return '<details class="oddsdet"><summary class="small">🎲 Gear roll odds for #' + p.id + '</summary>' + oddsHtml(p) + '</details>'; };
  UXB.confirmExtra = function (plans, w) { w = w || U.world(); var out = '';
    /* fight-owner-labels: whose pet is whose on the fight / accept confirm */
    var FT = window.V2FightTag; plans.forEach(function (x) { var m = /^pet:(?:fight:(\d+):(\d+)|accept:(\d+))$/.exec(x.tag), A, B; if (!m || !FT) return;
      if (m[3]) { var f = (w.fights || [])[m[3] - 1]; if (!f) return; A = w.byId[f.b]; B = w.byId[f.a]; } else { A = w.byId[m[2]]; B = w.byId[m[1]]; }
      if (A && B) out += '<div class="ftsum">' + FT.html(A, B) + ' <b>VS</b> ' + FT.html(B, A) + '</div>'; });
    /* Dec 3 2026 (play-through robot): a challenge or a breed request only happens if the other owner answers in time; say so before signing,
     * as plainly as the quest sheet says what happens when its check fails. */
    var TIPx = (U.S() && U.S().tip) || w.tip || 0, blocksTxt = function (n) { return fmt(n) + ' blocks (about ' + (n >= 140 && n <= 150 ? 'a day' : Math.round(n / 6) + ' hours') + ')'; };
    plans.forEach(function (x) { var m = /^pet:fight:(\d+):(\d+)$/.exec(x.tag || ''), b = /^pet:breed:(\d+):(\d+)$/.exec(x.tag || ''), q;
      if (m) { q = w.byId[m[2]]; if (q && q.owner === ME) return; out += '<div class="small warn ftwait">⏳ #' + m[2] + '’s owner has ' + blocksTxt(V.FIGHT_WINDOW) + ' to accept, until block ' + fmt(TIPx + 1 + V.FIGHT_WINDOW) + '. If they don’t, the challenge expires and this burn is not given back.</div>'; }
      else if (b && !x.accept) { q = w.byId[b[2]]; var mine = w.byId[b[1]]; if (!q || q.owner === ME || !mine || mine.owner !== ME) return;
        var mir = (w.breedReqs || []).some(function (r) { return r.a === +b[2] && r.b === +b[1] && !r.used && TIPx + 1 - r.block <= (V.reqWin ? V.reqWin(r) : 144); }); if (mir) return; /* this burn accepts their request */
        var bw = V.breedWinAt ? V.breedWinAt(TIPx + 1) : 144, bwP = V.breedAskOn && V.breedAskOn(TIPx + 1); out += '<div class="small warn ftwait">⏳ This sends a breed request. #' + b[2] + '’s owner has ' + blocksTxt(bw) + ' to accept it, until block ' + fmt(TIPx + 1 + bw) + '. ' + (bwP ? 'If they don’t, the request expires and what you paid goes into your Pantry to feed your pets.' : 'If they don’t, the request expires and this burn is not given back.') + '</div>'; } });
    var rolls = plans.filter(function (x) { return /^pet:(roll|fr|of):\d+$/.test(x.tag); });
    if (rolls.length) { var ids = []; rolls.forEach(function (x) { var id = Number(x.tag.split(':')[2]); if (ids.indexOf(id) < 0) ids.push(id); });
      out += '<div class="small grwhat"><b>🎲 What you get:</b> ' + (rolls.length === 1 ? 'one random gear piece' : rolls.length + ' random gear pieces, one per roll') + ', for the pet named in each burn. ' + (U.autoEquip && U.autoEquip() ? 'Auto-equip is on: a new piece is worn right away unless the pet already wears something better.' : 'New pieces go to your stash (Auto-equip is off); equip them in The Rare Room (free).') + '</div><div class="small muted">🎁 Your gear arrives once the burn confirms, usually in about 10 minutes.</div>' +
        '<div class="small"><b>🎲 Your odds</b> (per roll)</div>' + ids.slice(0, 3).map(function (id) { var p = w.byId[id]; return p ? '<div class="small">#' + id + ' ' + esc(p.name) + ' ' + pill(p.tier, p) + '</div>' + oddsHtml(p, true) : ''; }).join('') + (ids.length > 3 ? '<div class="small muted">… and ' + (ids.length - 3) + ' more pets</div>' : '') +
        ''; }
    var spins = plans.filter(function (x) { return x.tag === 'pet:spin'; }); if (spins.length) { var pool = V.wheelPool ? V.wheelPool(w, ME) : [], WW = V.WHEEL_W || [1, 2, 4, 8], tw = pool.reduce(function (t, q) { return t + WW[q.tier || 0]; }, 0), pc = function (k) { return tw ? (WW[k] / tw * 100).toPrecision(2) + '%' : '—'; }; out += '<div class="small grwhat"><b>🎡 Pepe Wheel:</b> ' + (spins.length === 1 ? 'one random gear piece' : spins.length + ' random gear pieces') + ' for a <b>random pet of yours</b> (' + pool.length.toLocaleString('en-US') + ' living pets with an open slot; rarer pets are likelier: Common 1 · Uncommon 2 · Rare 4 · Legendary 8, so each Common pet ' + pc(0) + ', each Legendary ' + pc(3) + ' per spin). The piece is rolled for that pet like a normal roll and worn right away. The wheel shows who got what once the burn confirms, usually in about 10 minutes.</div>'; }
    if (plans.some(function (x) { return /^pet:c:roll/.test(x.tag); })) out += '<div class="small grwhat"><b>🎲 What you get:</b> the community pet gets one random gear piece and wears it right away. A new piece replaces the one in that slot. It shows once the burn confirms, usually in about 10 minutes.</div>';
    var rel = plans.filter(function (x) { return /^pet:rel/.test(x.tag); });
    if (rel.length) { var S = U.S(), names = S.sel.map(function (id) { var p = w.byId[id]; return p ? '#' + id + ' ' + esc(p.name) + ' (' + (p && p.resurrected ? 'God' : TL[p.tier]) + ' ' + esc(spL(p)) + ')' : '#' + id; });
      out += '<div class="relwarn"><b>🔥 Releasing ' + names.length + ' pet' + (names.length === 1 ? '' : 's') + ':</b> ' + names.slice(0, 30).join(', ') + (names.length > 30 ? ' … +' + (names.length - 30) + ' more' : '') + '<br><b>Burns are final.</b> Released pets are gone for good and cannot be restored.</div>'; }
    return out; };

  // pending crates: our unconfirmed pet:roll burns (this browser's tracker + node mempool)
  /* speed1-1101: the confirmed-tx map is rebuilt only when the chain rows change (was rebuilt on every call: the shop asked once per owned pet per frame, 6-8 s of load CPU) */
  var confC = { rows: null, n: -1, m: null };
  function confMap(S) { var r = S.rows || []; if (confC.rows !== r || confC.n !== r.length) { var m = {}; r.forEach(function (x) { m[x.tx_hash] = 1; }); confC = { rows: r, n: r.length, m: m }; } return confC.m; }
  function pendingRolls() { var S = U.S(), conf = confMap(S), out = [], seen = {};
    function add(tx, tag, at) { var m = /^pet:(roll|fr|of):(\d+)$/.exec(String(tag)), c = /^pet:c:roll/.test(String(tag)), sp = String(tag) === 'pet:spin'; if (!tx || seen[tx] || conf[tx] || !(m || c || sp)) return; seen[tx] = 1; out.push({ tx: tx, id: m ? Number(m[2]) : null, community: c, spin: sp, kind: m ? m[1] : sp ? 'spin' : 'croll', at: at }); }
    (window.V2Mock && V2Mock.myPending ? V2Mock.myPending(ME) : []).forEach(function (e) { add(e.tx, e.tag, e.at); }); return out; } /* Dec 2 2026 audit (C2): the one pending list */
  function paintAeRow() { var inv = $('invPanel'); if (!inv || $('aeRow') || !U.aeToggleHtml) return; var d = document.createElement('div'); d.id = 'aeRow'; d.className = 'aerow'; d.innerHTML = U.aeToggleHtml();
    var lm = $('lairMore'), h = inv.querySelector('h2'); if (lm) lm.appendChild(d); else inv.insertBefore(d, h ? h.nextSibling : inv.firstChild); U.bindAeTogs(d); } /* rare-room-simple: inside the More fold */
  function paintCrates(w) { paintAeRow(); var box = $('crates'); if (!box) { box = document.createElement('div'); box.id = 'crates'; box.className = 'crates'; var inv = $('invPanel'); inv.insertBefore(box, inv.querySelector('.statline')); }
    var L = pendingRolls(); box.hidden = !L.length;
    box.innerHTML = L.length ? '<div class="small"><b>🎁 Gear on the way: ' + L.length + ' roll' + (L.length === 1 ? '' : 's') + '</b> · each piece arrives once its burn confirms, usually in about 10 minutes.</div><div class="cratelist">' + L.slice(0, 24).map(function (c) { var p = c.id != null ? w.byId[c.id] : null;
      return '<div class="crate" title="' + (c.community ? 'Community gear roll' : c.spin ? 'Pepe Wheel spin (random pet)' : 'Gear roll for #' + c.id) + ' · tx ' + esc(c.tx.slice(0, 10)) + '…"><span class="box8">📦</span><span class="small">' + (c.community ? 'Community pet' : c.spin ? '🎡 Wheel spin' : '#' + c.id + (p ? ' ' + esc(p.name) : '')) + '</span></div>'; }).join('') + '</div>' : ''; }
  /** pendingFor(petId): this pet's gear rolls still waiting to confirm (for the pet detail's pending line). */
  UXB.pendingSpins = function () { return pendingRolls().filter(function (c) { return c.spin; }).length; };
  /* speed1-1101: pending gear rolls for a set of pet ids in ONE pass (the shop's pendAll used pendingFor once per owned pet) */
  UXB.pendingForIds = function (ids) { var set = {}; (ids || []).forEach(function (i) { set[i] = 1; }); return pendingRolls().filter(function (c) { return c.id != null && set[c.id]; }).length; };
  UXB.pendingFor = function (petId) { return pendingRolls().filter(function (c) { return c.id === petId; }).length; };
  /* pendingMine(w) (Dec 4 2026, tap robot: the Rare Room's wheel asked pendingForIds(every pet in the wallet) on EVERY animation frame, 3.5 s
   * of a 100,000-pet wallet's main thread in one press window): the same count, from the other end. Walk the few waiting rolls and look each
   * pet up (w.byId), counting the ones V2UI.mine(w) would list (this wallet's, not released, not in the Discard pile). */
  UXB.pendingMine = function (w) { var L = pendingRolls(), n = 0, i, c, p; if (!L.length || !w || !w.byId) return 0;
    for (i = 0; i < L.length; i++) { c = L[i]; if (c.id == null) continue; p = w.byId[c.id]; if (!p || p.owner !== ME || p.released) continue;
      if (window.V2Own && V2Own.discarded) { var d = V2Own.discarded(p, ME, { pend: null }); if (d === 'chain' || d === 'browser') continue; } n++; }
    return n; };
  /* gear results (2026-10-19): cards only flash/glow by tier; the meme caption is ONE line for the whole batch (v2.js UXB_CAP, best piece),
   * never per card (per-card captions used the global .meme headline style: 34-64px Bangers with a 4px shadow, so they overlapped the cards). */
  UXB.revealCard = function (d, x, w) { var t = x.legendary ? 3 : x.tier || 0; d.classList.add('ux-flash', 'ux-t' + t); if (x.legendary) d.classList.add('ux-fanfare'); };

  UXB.revealDone = function () { }; /* the red "replaced your … / better piece in your stock" notice is gone (2026-10-19): the popup says where each piece went instead */

  // ================================================================ C. inventory: lucky drops, paper-doll, bag, collection log
  var IV = Object.assign({ view: 'bag', filter: 'all', slot: 'all', pet: null }, load('inv', {}));
  function saveIV() { store('inv', IV); }
  var COND = [['age', 2, '2 days old'], ['age', 5, '5 days old'], ['age', 10, '10 days old'], ['fed', 0.5, 'fed on 50% of its days'], ['fed', 0.8, 'fed on 80% of its days (min 3 fed days)']];
  function unmet(p) { var age = p.ageDays || 0, fd = p.fedDays || 0, ratio = fd / Math.max(1, age + 1);
    return COND.filter(function (c) { return c[0] === 'age' ? age < c[1] : c[1] === 0.5 ? !(ratio >= 0.5 && fd >= 1) : !(ratio >= 0.8 && fd >= 3); }).map(function (c) { return c[2]; }); }
  function srcLabel(g) { return { roll: '🎲 gear roll', token: '🎟️ lucky drop', live: '⛓️ v1 game', froll: '🎁 free roll', oroll: '🎁 overflow roll', founder: '🥇 founder kit', trophy: '🏆 trophy', fight: '⚔️ battle spoils' }[g.src] || (g.src ? esc(g.src) : 'unknown'); }
  function invPets(w) { return U.mine(w).filter(function (p) { return !p.dead; }); }
  /* stash pet cap fix (owner, Oct 20 2026): the pet dropdowns listed only the first 2,000 pets, so big owners (5,000+) could not reach new pets.
   * Now: a small '#ID / name / species' find box filters the dropdown over ALL the owner's pets; the list shows up to PET_OPT_MAX matches
   * (newest first when not filtering) and always keeps the selected pet. Display only. */
  var PET_OPT_MAX = 300;
  function petMatch(q, f) { if (!f) return true; var t = f.replace(/^#/, ''); if (/^\d+$/.test(t)) return String(q.id).indexOf(t) === 0;
    var k = t.toLowerCase(); return String(q.name || '').toLowerCase().indexOf(k) >= 0 || String(spL(q) || q.species || '').toLowerCase().indexOf(k) >= 0; }
  function petOpts(pets, sel, f, tierTxt) { f = String(f || '').trim(); var L = pets.filter(function (q) { return petMatch(q, f); }); if (f && window.XcFind) L = XcFind.exactFirst(L, f); /* Dec 6 2026 audit: typing 12 lists #12 first, then 120..., so it is never cut off by the 300 cap */
    if (!f && L.length > PET_OPT_MAX) L = L.slice().sort(function (a, b) { return b.id - a.id; });
    var out = L.slice(0, PET_OPT_MAX); if (sel != null && !out.some(function (q) { return q.id === sel; })) { var sp = pets.filter(function (q) { return q.id === sel; })[0]; if (sp) out.unshift(sp); }
    var o = out.map(function (q) { return '<option value="' + q.id + '"' + (q.id === sel ? ' selected' : '') + '>#' + q.id + ' ' + esc(q.name) + (tierTxt ? ' · ' + (q && q.resurrected ? 'God' : TL[q.tier]) : '') + '</option>'; }).join('');
    if (L.length > out.length) o += '<option value="" disabled>… ' + (L.length - PET_OPT_MAX).toLocaleString('en-US') + ' more: type #ID, name or species</option>';
    return o; }
  function findBox(id, f, n) { return n > PET_OPT_MAX ? ' <input type="search" id="' + id + '" class="pick petfind" placeholder="Find #ID / species" value="' + esc(f || '') + '" style="width:11em;max-width:45%" aria-label="Find a pet by #ID, name or species">' : ''; }
  function bindFind(inp, selId, pets, getSel, tierTxt, after) { var i = $(inp), sl = $(selId); if (!i || !sl) return; var t = null;
    i.oninput = function () { clearTimeout(t); var v = i.value; t = setTimeout(function () { var cur = getSel(); sl.innerHTML = petOpts(pets, cur, v, tierTxt);
      var first = pets.filter(function (q) { return petMatch(q, v.trim()); })[0]; if (v.trim() && first && sl.value !== String(first.id) && /^#?\d+$/.test(v.trim())) { sl.value = String(first.id); if (after) after(first.id, v); } }, 150); }; }
  function paintInv(w) {
    var box = $('inv'); if (!box) return; var fold = box.closest ? box.closest('details') : null;
    if (fold && !fold._lp) { fold._lp = 1; fold.addEventListener('toggle', function () { if (fold.open && fold._stale) { fold._stale = 0; paintInv(U.world()); } }); }
    if (fold && !fold.open) { fold._stale = 1; $('tokens').textContent = String(V.tokensOf(w, ME)); return; } /* lair-perf: a closed stash is painted when it opens */
    var items = w.itemList.filter(function (g) { return g.owner === ME; }), pets = invPets(w), S = U.S();
    $('tokens').textContent = String(V.tokensOf(w, ME));
    if (IV.pet == null || !w.byId[IV.pet] || w.byId[IV.pet].owner !== ME) IV.pet = (S.sel[0] != null && w.byId[S.sel[0]]) ? S.sel[0] : (pets[0] && pets[0].id);
    var p = w.byId[IV.pet], h = '';
    h += '<div class="pettabs invtabs" role="tablist"><button type="button" class="tab' + (IV.view === 'bag' ? ' on' : '') + '" data-iv="bag">📦 My stash</button><button type="button" class="tab' + (IV.view === 'log' ? ' on' : '') + '" data-iv="log">📖 Collection log</button></div>';
    if (IV.view === 'bag') {
      if (p) { var nm = p.capacity < 6 ? unmet(p) : [];
        h += '<div class="doll"><div class="dollhead"><label class="small">Pet <xc-select id="ivPet" class="pick">' + petOpts(pets, p.id, IV.q, true) + '</xc-select></label>' + findBox('ivFind', IV.q, pets.length) + ' <span class="small muted">' + V.wornOf(w, p.id).length + '/' + p.capacity + ' slots open</span></div><div class="dollrow"><canvas id="ivSprite" width="32" height="32" class="sprite big"></canvas><div class="dollslots">' +
          SLOTS.concat(p.species === 'wizard' ? ['weapon'] : []).map(function (sl, i) { var g = V.wornOf(w, p.id).filter(function (x) { return x.slot === sl; })[0], locked = V.slotOpen ? !V.slotOpen(p, sl) : p.openSlots.indexOf(sl) < 0; /* + Wizard-only Staff slot, Wizards only */
            var need = locked && sl === 'weapon' ? 'Opens with the Grip slot' : locked ? (i - p.capacity === 0 ? 'Unlocks at ' + (nm.length ? nm.join(' or ') : 'next milestone') : 'Needs ' + (i - p.capacity + 1) + ' more of: ' + nm.join(', ')) : '';
            return '<button type="button" class="dslot' + (locked ? ' locked' : '') + (g ? ' t' + (g.legendary ? 3 : g.tier) : '') + (IV.slot === sl ? ' on' : '') + '" data-dslot="' + sl + '" title="' + esc(locked ? need : g ? g.label : 'empty') + '"><span class="dl">' + esc(SL(sl)) + '</span>' + (g ? '<span class="gi" data-icon="' + esc(g.item) + '"></span><span class="small">' + esc(g.label) + (g.legendary ? ' ★' : '') + '</span>' : locked ? '<span class="small muted">🔒 ' + esc(need) + '</span>' : '<span class="small muted">empty</span>') + '</button>'; }).join('') + '</div></div></div>'; }
      h += '<div class="chips slotfilter">' + [['all', 'All'], ['worn', 'Worn'], ['bag', 'In stash'], ['star', '★']].map(function (f) { return '<button type="button" class="q' + (IV.filter === f[0] ? ' on' : '') + '" data-if="' + f[0] + '">' + f[1] + '</button>'; }).join('') + ' · <button type="button" class="q' + (IV.slot === 'all' ? ' on' : '') + '" data-is="all">All slots</button>' + SLOTS.map(function (sl) { return '<button type="button" class="q' + (IV.slot === sl ? ' on' : '') + '" data-is="' + sl + '">' + esc(SL(sl)) + '</button>'; }).join('') + '</div>';
      var groups = {}; items.forEach(function (g) { if (IV.slot !== 'all' && g.slot !== IV.slot) return; if (IV.filter === 'worn' && g.on == null) return; if (IV.filter === 'bag' && g.on != null) return; if (IV.filter === 'star' && !g.legendary) return;
        var k = g.item; (groups[k] = groups[k] || { item: g.item, label: g.label, slot: g.slot, tier: g.tier || 0, legendary: g.legendary, copies: [] }).copies.push(g); });
      var G = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) { return (b.legendary ? 4 : b.tier) - (a.legendary ? 4 : a.tier) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || (a.label < b.label ? -1 : 1); });
      var keyF = IV.filter + '|' + IV.slot; if (IV.pgKey !== keyF) { IV.pgKey = keyF; IV.pgN = 0; } var PGN = (window.matchMedia && matchMedia('(max-width:520px)').matches) ? 24 : 48, upto = Math.max(PGN, IV.pgN || 0), Gall = G; G = G.slice(0, upto); /* lair-perf: stash paged, filters/sort over ALL pieces first */
      h += G.length ? '<div class="baggrid">' + G.map(function (g) { var worn = g.copies.filter(function (c) { return c.on != null; }).length;
        return '<button type="button" class="bagitem t' + (g.legendary ? 3 : g.tier) + '" data-bag="' + esc(g.item) + '" title="' + esc(g.label) + ' · ' + esc(SL(g.slot)) + ' · ' + TL[g.tier] + (window.V2Rules && V2Rules.lockHint && V2Rules.lockHint(g.item) ? ' · ' + esc(V2Rules.lockHint(g.item)) : '') + '"><span class="gi" data-icon="' + esc(g.item) + '"></span><span class="bl">' + esc(g.label) + (g.legendary ? ' ★' : '') + '</span>' + (g.copies.length > 1 ? '<span class="cnt">×' + g.copies.length + '</span>' : '') + (worn ? '<span class="wn">' + worn + ' worn</span>' : '') + '</button>'; }).join('') + '</div>' + (Gall.length > G.length ? '<div class="row petmore" style="justify-content:center;margin:10px 0"><button type="button" class="q" id="ivMore">Show more (' + (Gall.length - G.length).toLocaleString('en-US') + ' left)</button></div>' : '') + (Gall.length > PGN ? '<p class="small muted" id="ivPager">Showing ' + G.length.toLocaleString('en-US') + ' of ' + Gall.length.toLocaleString('en-US') + ' kinds of gear</p>' : '')
        : '<p class="muted small">' + (items.length ? 'Nothing matches this filter.' : !pets.length ? 'No gear yet, and no pet to wear it. <a href="play.html#hatchBtn">🥚 Hatch a pet first</a>, then spin the Pepe Wheel or feed it: stage-ups and meals can bring a lucky drop.' /* empty state (Dec 4 2026): a wallet with no pet can\'t roll */ : 'No gear yet. Select a pet and Roll gear, or feed it: stage-ups and meals can bring a lucky drop.') + '</p>';
    } else {
      var cat = V.catalogBySlot(), own = {}; items.forEach(function (g) { own[g.item] = (own[g.item] || 0) + 1; }); var found = 0, total = 0;
      var body = SLOTS.map(function (sl) { var L = (cat[sl] || []).filter(function (it) { return !it.exclusive || !p || true; }); var f = L.filter(function (it) { return own[it.id]; }).length; found += f; total += L.length;
        return '<div class="invslot">' + esc(SL(sl)) + ' · ' + f + '/' + L.length + ' found</div><div class="loggrid">' + L.map(function (it) { var o = own[it.id];
          return '<span class="logitem' + (o ? ' t' + (it.exclusive ? 3 : it.tier || 0) : ' unfound') + '" title="' + esc(o ? it.label + ' · ' + TL[it.tier || 0] + (it.exclusive ? ' · ' + spL(it.origin) + ' ★' : '') + ' · ×' + o : (it.exclusive ? spL(it.origin) + ' ★ signature, ' : '') + TL[it.tier || 0] + ' · not found yet') + '"><span class="gi" data-icon="' + esc(it.id) + '"></span>' + (o ? '' : '<span class="q8">?</span>') + '</span>'; }).join('') + '</div>'; }).join('');
      h += '<p class="small"><b>' + found + ' / ' + total + '</b> pieces found (' + (100 * found / Math.max(1, total)).toFixed(1) + '%). ★ signature pieces only roll on Legendary pets of that species.</p>' + body;
    }
    box.innerHTML = h;
    box.querySelectorAll('.gi[data-icon]').forEach(function (s) { s.appendChild(R.iconCanvas(s.getAttribute('data-icon'), '')); });
    if ($('ivSprite') && p) { var fr = R.petFrames(p, w); R.paint($('ivSprite'), fr[0]); R.animate($('ivSprite'), fr); }
    box.querySelectorAll('[data-iv]').forEach(function (b) { b.onclick = function () { IV.view = b.dataset.iv; saveIV(); paintInv(U.world()); }; });
    box.querySelectorAll('[data-if]').forEach(function (b) { b.onclick = function () { IV.filter = b.dataset.if; saveIV(); paintInv(U.world()); }; });
    box.querySelectorAll('[data-is]').forEach(function (b) { b.onclick = function () { IV.slot = b.dataset.is; saveIV(); paintInv(U.world()); }; });
    box.querySelectorAll('[data-dslot]').forEach(function (b) { b.onclick = function () { IV.slot = IV.slot === b.dataset.dslot ? 'all' : b.dataset.dslot; saveIV(); paintInv(U.world()); }; });
    if ($('ivPet')) $('ivPet').onchange = function () { IV.pet = Number(this.value); saveIV(); paintInv(U.world()); };
    bindFind('ivFind', 'ivPet', invPets(U.world()), function () { return IV.pet; }, true, function (id, v) { IV.pet = id; IV.q = v; saveIV(); paintInv(U.world()); var f = $('ivFind'); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) {} } });
    if ($('ivFind')) $('ivFind').addEventListener('change', function () { IV.q = this.value; });
    box.querySelectorAll('[data-bag]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); popover(b, b.dataset.bag); }; });
    if ($('ivMore')) $('ivMore').onclick = function (e) { e.stopPropagation(); var y = window.scrollY, pg = (window.matchMedia && matchMedia('(max-width:520px)').matches) ? 24 : 48; IV.pgN = Math.max(pg, IV.pgN || 0) + pg; paintInv(U.world()); window.scrollTo(0, y); };
  }
  function equipOp(petId, slot, gid, msg) { var S = U.S(); S.ops.push({ kind: 'equip', owner: ME, petId: petId, slot: slot, gid: gid, block_index: S.tip }); U.save(); U.render(); U.toast(esc(msg) + ' (free)'); }
  function popover(anchor, itemId) { closePop(); var w = U.world(), it = V.GEAR_BY_ID[itemId] || {}, copies = w.itemList.filter(function (g) { return g.owner === ME && g.item === itemId; }), pets = invPets(w);
    var free = copies.filter(function (g) { return g.on == null; }), p0 = IV.pet != null ? IV.pet : pets[0] && pets[0].id;
    var d = document.createElement('div'); d.className = 'invpop'; d.id = 'invPop'; d.setAttribute('role', 'dialog');
    d.innerHTML = '<button type="button" class="q pclose" aria-label="Close">✕</button><div class="ph"><span class="gi"></span><div><b>' + esc(it.label || itemId) + (it.exclusive ? ' ★' : '') + '</b><div class="small">' + esc(SL(it.slot)) + ' · ' + pill(it.tier || 0) + (it.exclusive ? ' · ' + esc(spL(it.origin)) + '-only signature' : '') + (window.V2Rules && V2Rules.lockHint && V2Rules.lockHint(itemId) ? ' · ' + esc(V2Rules.lockHint(itemId)) : '') + '</div></div></div>' +
      '<div class="small"><b>You own ' + copies.length + '</b>: ' + copies.map(function (g) { return (g.on != null ? 'worn by <a href="#" data-pj="' + g.on + '">#' + g.on + '</a>' : 'in your stash') + ' · ' + srcLabel(g); }).join('<br>') + '</div>' +
      '<div class="row pact"><label class="small">Equip on <xc-select id="popPet" class="pick">' + petOpts(pets, p0, '', false) + '</xc-select></label>' + findBox('popFind', '', pets.length) + '<button type="button" class="btn" id="popEq">Equip</button></div><div class="small warn" id="popWhy"></div>' +
      (copies.some(function (g) { return g.on != null; }) ? '<div class="row">' + copies.filter(function (g) { return g.on != null; }).slice(0, 6).map(function (g) { return '<button type="button" class="q" data-off="' + g.gid + '" data-pid="' + g.on + '">Take off #' + g.on + '</button>'; }).join('') + '</div>' : '');
    document.body.appendChild(d); d.querySelector('.gi').appendChild(R.iconCanvas(itemId, ''));
    var r = anchor.getBoundingClientRect(); d.style.top = Math.min(window.innerHeight - 20, r.bottom + 6) + window.scrollY + 'px'; d.style.left = Math.max(8, Math.min(window.innerWidth - 330, r.left)) + window.scrollX + 'px';
    function check() { var pid = Number($('popPet').value), c = V.equipCheck(U.world(), ME, pid, itemId), why = c.ok ? (free.length || c.gid ? '' : '') : (c.worn ? 'Already wearing it.' : c.why);
      $('popWhy').textContent = why ? '✋ ' + why : ''; $('popEq').disabled = !c.ok; return c; }
    $('popPet').onchange = check; bindFind('popFind', 'popPet', pets, function () { return Number($('popPet').value); }, false, function () { check(); }); check();
    $('popEq').onclick = function () { var pid = Number($('popPet').value), c = check(); if (!c.ok) return; closePop(); equipOp(pid, it.slot, c.gid, 'Equipped ' + (it.label || itemId) + ' on #' + pid + (c.from ? ' (moved from #' + c.from + ')' : '')); };
    d.querySelectorAll('[data-off]').forEach(function (b) { b.onclick = function () { closePop(); equipOp(Number(b.dataset.pid), it.slot, null, 'Took ' + (it.label || itemId) + ' off #' + b.dataset.pid); }; });
    d.querySelectorAll('[data-pj]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); closePop(); U.detail(Number(a.dataset.pj)); }; });
    d.querySelector('.pclose').onclick = closePop; }
  function closePop() { var d = $('invPop'); if (d) d.remove(); }
  document.addEventListener('click', function (e) { var d = $('invPop'); if (d && !d.contains(e.target)) closePop(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  /* bigfix 2026-10-20: Lucky drops show every piece: newest first, 60 at a time with 'Show more (N left)' and a total count */
  function bindTokens() { var TN = 60; $('tokStat').onclick = function () { var L = $('tokList'), w = U.world(); if (!L.hidden) { L.hidden = true; return; }
    var T = w.itemList.filter(function (g) { return g.owner === ME && g.src === 'token'; }).reverse(); TN = 60;
    var card = function (g) { return '<span class="bagitem t' + (g.legendary ? 3 : g.tier || 0) + '"><span class="gi" data-icon="' + esc(g.item) + '"></span><span class="bl">' + esc(g.label) + (g.legendary ? ' ★' : '') + '</span><span class="wn">' + (g.on != null ? 'on #' + g.on : '🎒') + (g.rolledOn != null ? ' · from #' + g.rolledOn : '') + '</span></span>'; };
    var icons = function (el) { el.querySelectorAll('.gi[data-icon]').forEach(function (s) { if (!s.firstChild) s.appendChild(R.iconCanvas(s.getAttribute('data-icon'), '')); }); };
    L.innerHTML = T.length ? '<div class="small"><b>🎟️ Lucky drops: ' + fmt(T.length) + '</b> · newest first · each one was rolled and worn the moment it dropped:</div><div class="baggrid">' + T.slice(0, TN).map(card).join('') + '</div>' + (T.length > TN ? '<button type="button" class="q" id="tokMore">Show more (' + fmt(T.length - TN) + ' left)</button>' : '')
      : '<p class="small muted">' + (V.tokensOf(w, ME) ? 'Your lucky drops came from the v1 game; their pieces are mixed into your stash.' : 'No lucky drops yet. Each stage-up has a 25% chance and each meal 2%.') + '</p>';
    icons(L); L.hidden = false;
    var mb = $('tokMore'); if (mb) mb.onclick = function (e) { e.stopPropagation(); var g = L.querySelector('.baggrid'), a = TN; TN += 60; g.insertAdjacentHTML('beforeend', T.slice(a, TN).map(card).join('')); icons(g);
      if (T.length > TN) mb.textContent = 'Show more (' + fmt(T.length - TN) + ' left)'; else mb.remove(); }; }; }

  // ================================================================ A. battle face-off card
  var FO = { a: null, b: null }, IGN = load('ignored', []);
  function today(w) { return V.day(U.S().tip || w.tip || 0); }
  function whyNot(p, w) { var f = V.fightable ? V.fightable(p) : null; if (p.dead) return 'dead'; if (p.released) return 'released'; if (p.stage < 2) return 'not Juvenile yet'; if (p.neglected) return 'neglected'; if (p.fightDays && p.fightDays[today(w)]) return 'fought today'; return f; }
  function side(p, w, mine, other) { if (!p) return '<button type="button" class="fside empty" data-side="' + (mine ? 'a' : 'b') + '"><span class="big">＋</span><span>' + (mine ? 'Pick your pet' : 'Pick an opponent') + '</span></button>';
    var g = V.wornOf(w, p.id), why = whyNot(p, w);
    var FT = window.V2FightTag; /* fight-owner-labels */
    return '<button type="button" class="fside t' + p.tier + (why ? ' no' : '') + (FT && FT.mine(p) ? ' fme' : '') + '" data-side="' + (mine ? 'a' : 'b') + '" aria-label="' + (mine ? 'Change your pet' : 'Change opponent') + '">' + (FT ? FT.html(p, other) : '') + '<span class="fsp" data-fsp="' + p.id + '"></span><span class="fn"><b>' + esc(p.name) + '</b> <span class="muted">#' + p.id + '</span>' + (p.blackEye ? ' 🤕' : '') + '</span><span class="small">' + pill(p.tier, p) + ' ' + esc(spL(p)) + ' · ' + p.stageName + '</span><span class="fpow"' + ptA(p) + '>⚡ ' + power(p) + ' Power</span>' +
      '<span class="fstats">' + STATS.map(function (k) { var v = (p.stats || {})[k] || 0, o = other ? (other.stats || {})[k] || 0 : 0; return '<span class="fst"><span class="sk">' + k.slice(0, 3).toUpperCase() + '</span><span class="fb"><i class="' + (other && v > o ? 'up' : other && v < o ? 'dn' : '') + '" style="width:' + Math.min(100, 100 * v / 35).toFixed(0) + '%"></i></span><b>' + v + '</b></span>'; }).join('') + '</span>' +
      '<span class="fgear">' + (g.length ? g.map(function (x) { return '<span class="gi" data-icon="' + esc(x.item) + '" title="' + esc(x.label) + (x.legendary ? ' ★ (safe)' : '') + '"></span>'; }).join('') : '<span class="small muted">no gear worn</span>') + '</span>' + (why ? '<span class="small warn">✋ ' + esc(why) + '</span>' : '') + (mine ? '<span class="fchg">✎ Change</span>' : '') + '</button>'; }
  /* not drawn (a page that hides the Kekimus face-off, like the Motel): skip it; the next render after it shows paints it (Dec 6 2026, Motel pair pick) */
  /* picker-redraw (Dec 7 2026, Jake: "pick a fighter not working"): fight.html hides this old card under the pet picker (V2Easy.fight), and the
   * picker repaints from the end of this function, and its FIGHT button presses this card's #foGo. Skipping on the hidden card returned before
   * both, so a tap set the fighter but the picker never redrew (and FIGHT had no button to press). The skip now asks whether the whole battle
   * panel is drawn (the Motel hides it), never the card the picker covers. Test: node tools/picker-tap-test.js */
  var faceRO = null, faceWait = false;
  function paintFace(w) { var box = $('faceoff'); if (!box) return; var shown = box.closest('#battlePanel') || box; if (!shown.getClientRects().length) { faceWait = true; if (!faceRO && typeof ResizeObserver === 'function') { faceRO = new ResizeObserver(function () { if (faceWait && shown.getClientRects().length && lastW) paintFace(lastW); }); faceRO.observe(shown); } return; } faceWait = false; var mine = U.mine(w).filter(function (p) { return !p.dead; });
    if (FO.a && (!w.byId[FO.a] || w.byId[FO.a].owner !== ME)) FO.a = null; if (FO.b && (!w.byId[FO.b] || w.byId[FO.b].owner === ME)) FO.b = null;
    /* 2026-10-19: no default pet on your side. It used to auto-pick your first eligible fighter (lowest pet number), which hid that the card opens the picker.
     * Your side now starts empty ('Pick your pet') unless you arrived with a pet on purpose (UXB.battleWith / play.html#battle-ID). */
    if (FO.want != null) { var wp = w.byId[FO.want]; if (wp && V2Own.isLiving(wp, ME)) { FO.a = wp.id; FO.want = null; var bp = $('battlePanel'); if (bp) setTimeout(function () { bp.scrollIntoView(); }, 0); }
      /* fight-preselect (owner Oct 24 2026): fight.html#battle-ID for someone else's living pet puts it on the opponent side (you still pick yours) */
      else if (wp && ME && wp.owner !== ME && !wp.dead && !wp.released) { FO.b = wp.id; FO.want = null; } }
    var A = FO.a && w.byId[FO.a], B = FO.b && w.byId[FO.b], okA = A && !whyNot(A, w), okB = B && !whyNot(B, w), sw = okA && okB && window.V2UI && V2UI.sendWhy ? V2UI.sendWhy({ tag: 'pet:fight:' + A.id + ':' + B.id }) : null; if (sw) okA = false; /* wasted-burn guard: engine rules (open challenge, etc.) */
    var TIP = (window.V2UI && V2UI.S().tip) || w.tip || 0, inc = (w.fights || []).filter(function (f) { var q = w.byId[f.b]; return f.status === 'open' && (V.span ? V.span((TIP + 1), f.block) : (TIP + 1) - f.block) <= V.FIGHT_WINDOW && q && q.owner === ME && IGN.indexOf(f.id) < 0 && w.byId[f.a]; }); /* wasted-burn guard: expired challenges drop out; a challenger not loaded yet waits (js/v2-easy-flows.js loads it) */
    /* arena-sharp-text (owner 9:34 PM CT): one Challenge area with two tabs; the Incoming tab carries a count badge so incoming fights show at a glance */
    var tab = FO.tab || 'new', nInc = inc.length;
    var h = '<div class="ch-tabs" role="tablist"><button type="button" role="tab" class="ch-tab' + (tab === 'new' ? ' on' : '') + '" data-chtab="new" aria-selected="' + (tab === 'new') + '">⚔️ New challenge</button><button type="button" role="tab" class="ch-tab' + (tab === 'inc' ? ' on' : '') + (nInc ? ' hot' : '') + '" data-chtab="inc" aria-selected="' + (tab === 'inc') + '">📥 Incoming <span class="ch-badge">' + nInc + '</span></button></div>';
    if (tab === 'new') h += '<div class="fcard"><div class="fgrid">' + side(A, w, true, B) + '<div class="vs" aria-hidden="true">VS</div>' + side(B, w, false, A) + '</div>' +
      '<button type="button" class="btn ico-flame fgo" id="foGo"' + (okA && okB ? '' : ' disabled') + '>' + (!A ? 'Pick your pet first' : B ? 'Challenge #' + B.id + ' · burn ' + fmt(V.COSTS.fight) + ' XCPETS' : 'Pick an opponent to challenge') + '</button> <button type="button" class="q ar-qm" id="arQuick">🎲 Quick match</button><span class="small ar-qmsg" id="arQmsg" aria-live="polite"></span>' + (A && B && (!okA || !okB) ? '<div class="small warn">✋ ' + esc(sw ? sw : !okA ? 'Your pet: ' + whyNot(A, w) : 'Opponent: ' + whyNot(B, w)) + '</div>' : '') + '</div>';
    if (tab === 'inc') h += (nInc ? '' : '<p class="small muted">No incoming challenges right now. When someone challenges your pet it shows up here.</p>') + inc.slice(0, 10).map(function (f) { var X = w.byId[f.b], Y = w.byId[f.a];
      return '<div class="fcard inc"><div class="fgrid">' + side(X, w, true, Y).replace('data-side="a"', 'data-noside="1"').replace('<span class="fchg">✎ Change</span>', '') + '<div class="vs">VS</div>' + side(Y, w, false, X).replace('data-side="b"', 'data-noside="1"') + '</div><div class="small fstake">Fight ' + f.id + ' · accept by block ' + fmt(f.expires) + ' · loser gives 1 random worn piece, ★ safe</div><div class="row"><button type="button" class="btn ico-flame" data-facc="' + f.id + '"' + (function (y) { return y ? ' disabled title="' + esc(y) + '">Can\'t accept: ' + esc(y) : '>Accept (' + fmt(V.COSTS.accept) + ')'; })(window.V2UI && V2UI.sendWhy ? V2UI.sendWhy({ tag: 'pet:accept:' + f.id }) : null) + '</button><button type="button" class="q" data-fign="' + f.id + '">Ignore</button></div></div>'; }).join('');
    box.innerHTML = h;
    box.querySelectorAll('[data-chtab]').forEach(function (b) { b.onclick = function () { FO.tab = b.dataset.chtab; paintFace(U.world()); }; });
    if ($('arQuick')) $('arQuick').onclick = function () { var my = U.fighters(w, ME), th = U.fighters(w, ME, true), q = window.V2QuickMatch && V2QuickMatch(w, my, th, (U.S() && U.S().tip) || w.tip, FO.a ? String(FO.a) : '');
      if (!q) { $('arQmsg').textContent = '✋ No fair opponent free today'; return; } FO.a = q.a.id; FO.b = q.b.id; paintFace(U.world()); if ($('arQmsg')) $('arQmsg').textContent = '#' + q.a.id + ' ⚡' + power(q.a) + ' vs #' + q.b.id + ' ⚡' + power(q.b) + ' · tap Challenge to sign'; var g = $('foGo'); if (g) { g.classList.add('ar-flash'); setTimeout(function () { g.classList.remove('ar-flash'); }, 1600); } };
    box.querySelectorAll('[data-fsp]').forEach(function (s) { var p = w.byId[s.getAttribute('data-fsp')]; s.appendChild(canvasFor(p, w, 'sprite big')); });
    box.querySelectorAll('.gi[data-icon]').forEach(function (s) { s.appendChild(R.iconCanvas(s.getAttribute('data-icon'), '')); });
    box.querySelectorAll('[data-side]').forEach(function (b) { b.onclick = function () { picker(b.dataset.side); }; });
    if ($('foGo')) $('foGo').onclick = function () { var a = FO.a, b = FO.b; if (!a || !b) return; var sa = $('fMine'), sb = $('fTheirs');
      if (!Array.prototype.some.call(sa.options, function (o) { return o.value === String(a); }) || !Array.prototype.some.call(sb.options, function (o) { return o.value === String(b); })) return U.toast('That pair can’t fight right now');
      sa.value = String(a); sb.value = String(b); $('fGo').click(); };
    box.querySelectorAll('[data-facc]').forEach(function (b) { b.onclick = function () { var id = b.dataset.facc; U.confirmPlans('Accept fight ' + id, [{ tag: 'pet:accept:' + id, amount: (V2Rules.acceptCost ? V2Rules.acceptCost(V2Mock.world(), +(id)) : 690) }], function () { U.afterAccept(id); }); }; });
    box.querySelectorAll('[data-fign]').forEach(function (b) { b.onclick = function () { IGN.push(Number(b.dataset.fign)); store('ignored', IGN); paintFace(U.world()); U.toast('Ignored here. It expires on its own if nobody accepts.'); }; }); if (window.V2Easy) V2Easy.fight(w); /* easy-flows */ }
  /* P13 (2026-10-21): the fight picker is also the shared pet browser. picker(sideId, o) with o = { title, pets, why(p, w), okLabel, onPick(id) }
   * browses any list with the same search, sort, chips and thumbnails (motel breeding uses it); without o it is exactly the fight picker. */
  function picker(sideId, o) { o = o || null; var w = U.world(), mineSide = sideId === 'a', WN = o && o.why ? o.why : whyNot, L = o && o.pets ? o.pets : (mineSide && window.V2Own && V2Own.ownerPets ? V2Own.ownerPets(w, ME) : w.pets).filter(function (p) { return (mineSide ? p.owner === ME : p.owner !== ME) && !p.dead && !p.released; });
    var m = document.createElement('div'); m.className = 'fpick on'; m.id = 'fPick'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', o && o.title ? o.title : mineSide ? 'Pick your pet' : 'Pick an opponent');
    m.innerHTML = '<div class="box"><div class="row"><b>' + esc(o && o.title ? o.title : mineSide ? 'Pick your fighter' : 'Pick an opponent') + '</b><input type="search" id="fpQ" class="amt" placeholder="# or name" aria-label="Search"><xc-select id="fpS" class="pick" aria-label="Sort"><option value="score">⭐ Pet Score</option><option value="pow">⚡ Power</option><option value="tier">💎 Rarest</option><option value="num">Pet number</option><option value="stage">Stage</option></xc-select><button type="button" class="q" id="fpX">✕</button></div><div class="pk-chips fp-chips" id="fpC"></div><div class="fpgrid" id="fpG"></div></div>';
    document.body.appendChild(m);
    /* arena-sharp-text (owner 9:35 PM CT): search + short filter chips like the Lair strip: can fight now, species, rareness, Pet Score and power bands */
    var PF = FO.pf = FO.pf || {}, pf = PF[sideId] = PF[sideId] || { ok: true, sp: '', tier: -1, sc: 0, pw: 0 }, SCK = new Map(), scoreOf = function (p) { var v = SCK.get(p); if (v === undefined) { var r = window.PetScore && PetScore.of(w, p); v = r ? r.score : 0; SCK.set(p, v); } return v; }; /* grok-audit MP4: each pet's score once per picker, not inside every sort compare and keystroke */ var rbits = function (p) { return window.PetScore && PetScore.bitsOf ? PetScore.bitsOf(w, p) : -1; }; /* rarity-sort */
    var SPS = {}; L.forEach(function (p) { SPS[p.species] = 1; }); var pws = L.map(power).sort(function (a, b) { return a - b; }), q3 = function (f) { return pws.length ? pws[Math.floor((pws.length - 1) * f)] : 0; }, PB = [q3(.5), q3(.75)], scs = L.map(scoreOf).sort(function (a, b) { return a - b; }), SB = [0.5, 0.75].map(function (f) { return scs.length ? scs[Math.floor((scs.length - 1) * f)] : 0; });
    function chips() { var c = function (k, v, on, t) { return '<button type="button" class="pk-chip' + (on ? ' on' : '') + '" data-fk="' + k + '" data-fv="' + v + '" aria-pressed="' + !!on + '">' + t + '</button>'; };
      $('fpC').innerHTML = c('ok', 1, pf.ok, o && o.okLabel ? esc(o.okLabel) : '✅ Can fight now') + TL.map(function (t, i) { return c('tier', i, pf.tier === i, esc(t)); }).join('') + c('sc', SB[0], pf.sc === SB[0] && SB[0], '⭐ ' + SB[0] + '+') + c('sc', SB[1], pf.sc === SB[1] && SB[1], '⭐ ' + SB[1] + '+') + c('pw', PB[0], pf.pw === PB[0] && PB[0], '⚡ ' + PB[0] + '+') + c('pw', PB[1], pf.pw === PB[1] && PB[1], '⚡ ' + PB[1] + '+') +
        '<xc-select class="pick fp-sp" id="fpSp" aria-label="Species"><option value="">All species</option>' + Object.keys(SPS).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (pf.sp === k ? ' selected' : '') + '>' + esc(spL(k)) + '</option>'; }).join('') + '</xc-select>';
      $('fpC').querySelectorAll('[data-fk]').forEach(function (b) { b.onclick = function () { var k = b.dataset.fk, v = Number(b.dataset.fv); if (k === 'ok') pf.ok = !pf.ok; else pf[k] = pf[k] === v ? (k === 'tier' ? -1 : 0) : v; chips(); draw(); }; });
      $('fpSp').onchange = function () { pf.sp = this.value; draw(); }; }
    function draw() { var q = $('fpQ').value.trim().toLowerCase().replace(/^#/, ''), s = $('fpS').value, ok = pf.ok;
      var X = L.filter(function (p) { return (!q || String(p.id).indexOf(q) === 0 || String(p.name || '').toLowerCase().indexOf(q) >= 0) && (!ok || !WN(p, w)) && (!pf.sp || p.species === pf.sp) && (pf.tier < 0 || p.tier === pf.tier) && (!pf.sc || scoreOf(p) >= pf.sc) && (!pf.pw || power(p) >= pf.pw); });
      X.sort(function (a, b) { return (s === 'score' ? scoreOf(b) - scoreOf(a) || power(b) - power(a) : s === 'pow' ? power(b) - power(a) : s === 'tier' ? RK(b) - RK(a) || rbits(b) - rbits(a) || power(b) - power(a) : s === 'stage' ? b.stage - a.stage || power(b) - power(a) : a.id - b.id) || a.id - b.id; }); if (q && window.XcFind) X = XcFind.exactFirst(X, q); /* the pet with that exact number first, never past the 120 drawn */ /* Dec 6 2026 audit: one rarity order (XcFind.rank), every sort ends on the pet number */
      $('fpG').innerHTML = X.slice(0, 120).map(function (p) { var why = WN(p, w); return '<button type="button" class="fpc t' + p.tier + (why ? ' no' : '') + '" data-pk="' + p.id + '"' + (why ? ' aria-disabled="true"' : '') + '><span class="fsp" data-fsp="' + p.id + '"></span><b>#' + p.id + ' ' + esc(p.name) + '</b><span class="small">' + TL[p.tier] + ' ' + esc(spL(p)) + ' · ' + p.stageName + '</span><span class="small"><span' + ptA(p) + '>⚡ ' + power(p) + '</span>' + (window.PetScore ? ' · ⭐ ' + scoreOf(p) : '') + (p.blackEye ? ' · 🤕' : '') + '</span>' + (why ? '<span class="small warn">' + esc(why) + '</span>' : '') + '</button>'; }).join('') + (X.length > 120 ? '<p class="small muted">Showing 120 of ' + X.length + '. Search to narrow down.</p>' : '') + (X.length ? '' : '<p class="small muted">No pet matches.</p>');
      $('fpG').querySelectorAll('[data-fsp]').forEach(function (s2) { s2.appendChild(canvasFor(w.byId[s2.getAttribute('data-fsp')], w, 'sprite')); });
      $('fpG').querySelectorAll('[data-pk]').forEach(function (b) { b.onclick = function () { if (b.getAttribute('aria-disabled')) return; m.remove(); if (o && o.onPick) return o.onPick(Number(b.dataset.pk)); FO[sideId] = Number(b.dataset.pk); paintFace(U.world()); }; }); }
    var fpT = 0; $('fpQ').oninput = function () { clearTimeout(fpT); fpT = setTimeout(draw, 120); }; $('fpS').onchange = draw; chips(); $('fpX').onclick = function () { m.remove(); }; m.onclick = function (e) { if (e.target === m) m.remove(); }; draw(); $('fpQ').focus(); }
  /* easy-flows (2026-10-22, display only): the easy battle picker (js/v2-easy-flows.js) shares this face-off state, so deep links, Quick match and
   * the Challenge burn (#foGo -> #fMine/#fTheirs -> #fGo) stay exactly the same. */
  UXB.faceoff = function () { return FO; }; UXB.whyNot = whyNot;
  UXB.setFace = function (a, b) { if (a !== undefined) FO.a = a; if (b !== undefined) FO.b = b; FO.tab = 'new'; paintFace(U.world()); };
  UXB.fightIgnored = function () { return IGN.slice(); }; UXB.ignoreFight = function (id) { IGN.push(Number(id)); store('ignored', IGN); paintFace(U.world()); };
  window.UXB.browsePets = function (sideId, o) { return picker(sideId, o); }; /* P13: shared pet browser (motel breeding) */

  /* arrived with a pet on purpose (e.g. a future pet-page 'Battle' button linking to play.html#battle-ID): keep that pet on your side */
  UXB.battleWith = function (id) { FO.want = Number(id); var w = U.world(); if (w) paintFace(w); return true; };
  function battleRoute() { var m = /^#battle-(\d+)$/.exec(location.hash); if (m) UXB.battleWith(Number(m[1])); }
  window.addEventListener('hashchange', battleRoute);

  // ================================================================ wiring
  /* the My Pets controls and the Select bar live in #petsPanel: while it is not drawn (the Motel keeps it hidden) they wait; v2.js draws the list and them when it shows */
  UXB.after = function (w) { lastW = w; var pp = $('petsPanel'); if (!pp || pp.getClientRects().length) { paintControls(w); UXB.sel(); } if (!U.lairOn || U.lairOn()) paintInv(w); else { var ib = $('inv'); if (ib && ib.querySelector('.invgrid')) ib.innerHTML = ''; } paintFace(w); paintCrates(w); };
  UXB.paintInv = function (w) { paintInv(w || U.world()); };
  bindControls(); bindSel(); bindTokens();
  U.render(); battleRoute();
})();
