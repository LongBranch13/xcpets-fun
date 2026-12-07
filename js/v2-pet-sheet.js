/* QUICK PET SHEET (Dec 3 2026, Jake: "All three, in that order", redesign 1 of 3 from the My Pets / pet card audit).
 * DISPLAY ONLY: nothing here signs, burns or changes the rules. Every button hands off to a path the game already has:
 *   Feed / Hatch  -> V2UI.feed(id)            (the same confirm sheet + checks before signing as the card's 🍼)
 *   Gear          -> rare-room.html#rare-room-ID
 *   Breed         -> breed.html#breed-ID      (greyed with the rules' own reason when it can't)
 *   Battle        -> fight.html#battle-ID     (V2Rules.fightable)
 *   Quest / Zombie care / Full card -> pet.html?id=ID (+ #pcQuests / #pcZombie)
 * Why: tapping a card on My Pets used to load the whole pet page (and feeding from there was 3 page loads). Now a tap opens this sheet over
 * My Pets: big moving sprite (tap it for a meme line), the pet's ONE need in plain words, the right big button for that need, then Gear /
 * Breed / Battle / Quest. ◀ ▶, swipe or arrow keys walk the same list as the cards (V2UI.petList: filters + sort). Esc, ✕, the backdrop or
 * the phone's Back button closes it. Ctrl/Cmd-click still opens the pet page in a new tab; ?sheet=0 or localStorage xcpets-petsheet=0 = old way. */
(function (root) {
  'use strict';
  var d = root.document; if (!d) return;
  var $ = function (id) { return d.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var NF = root.Intl ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }) : null, fmt = function (n) { return NF ? NF.format(Number(n) || 0) : String(n); };
  var TIERS = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  var st = { open: false, id: null, ids: [], w: null, pushed: false, t: null };
  function U() { return root.V2UI; }
  function V() { return root.V2Rules || {}; }
  function on() { try { if (/[?&]sheet=0\b/.test(location.search)) return false; return localStorage.getItem('xcpets-petsheet') !== '0'; } catch (e) { return true; } }
  function me() { return (root.V2Mock && V2Mock.ME) || (U() && U().ME) || ''; }
  function tipNow() { var u = U(), w = u && u.world && u.world(); return ((u && u.S && u.S().tip) || (w && w.tip) || 0); }
  function viewOnly() { try { return !!(U() && U().viewOnly && U().viewOnly()); } catch (e) { return false; } }
  function css() { if ($('petSheetCss')) return; var s = d.createElement('style'); s.id = 'petSheetCss'; s.textContent =
    '#psOv{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}' +
    '#psOv[hidden]{display:none}' +
    '#psSheet{width:100%;max-width:460px;max-height:92vh;overflow:auto;box-sizing:border-box;background:#17201a;color:#e9f3ea;border:3px solid #000;border-bottom:0;border-radius:20px 20px 0 0;padding:8px 16px calc(16px + env(safe-area-inset-bottom));font-family:"Comic Neue",var(--comic,sans-serif);display:flex;flex-direction:column;gap:10px;animation:psUp .22s steps(4)}' +
    '@media (min-width:700px){#psOv{align-items:center}#psSheet{border-bottom:3px solid #000;border-radius:20px;box-shadow:6px 6px 0 #000}}' +
    '@keyframes psUp{from{transform:translateY(40%)}to{transform:none}}' +
    '.ps-grab{align-self:center;width:52px;height:5px;border-radius:3px;background:#4b5d4f}' +
    '.ps-top{display:flex;align-items:center;gap:6px}.ps-top .ps-nav{font:700 20px "Press Start 2P",monospace;background:transparent;color:#a9c2ad;border:0;padding:8px;min-width:44px;min-height:44px;cursor:pointer}.ps-top .ps-nav:disabled{opacity:.25}' +
    '.ps-name{flex:1;text-align:center;min-width:0}.ps-name b{display:block;font:30px/1 Bangers,Impact,sans-serif;letter-spacing:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ps-name span{font-size:13px;color:#a9c2ad}' +
    '.ps-x{position:absolute;right:10px;top:8px;background:transparent;border:0;color:#a9c2ad;font-size:20px;min-width:44px;min-height:44px;cursor:pointer}' +
    '.ps-art{position:relative;align-self:center;width:220px;height:220px;border:4px solid #000;border-radius:14px;overflow:hidden;box-shadow:0 0 0 3px var(--ps-rim,#3ee08f),5px 5px 0 3px #000;cursor:pointer;touch-action:pan-y}' +
    '.ps-art canvas{width:100%;height:100%;image-rendering:pixelated;display:block}' +
    '.ps-say{position:absolute;left:50%;top:8px;transform:translateX(-50%);max-width:90%;background:#fff;color:#16141f;border:3px solid #000;border-radius:10px;padding:4px 9px;font-weight:700;font-size:14px;text-align:center;pointer-events:none}' +
    '.ps-hop{animation:psHop .4s steps(5)}@keyframes psHop{35%{transform:translateY(-8%) scale(.96,1.05)}70%{transform:scale(1.05,.94)}}' +
    '.ps-chips{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;font-size:12px;font-weight:700}.ps-chips span{background:#232f26;border:2px solid #000;border-radius:999px;padding:3px 9px}' +
    '.ps-need{border:3px solid var(--ps-need,#3ee08f);background:#121a14;border-radius:12px;padding:9px 12px;font-size:14px}.ps-need b{color:var(--ps-need,#3ee08f);font-family:"Press Start 2P",monospace;font-size:10px;margin-right:6px}' +
    '.ps-main{display:block;text-align:center;text-decoration:none;font:26px/1.1 Bangers,Impact,sans-serif;letter-spacing:1px;background:var(--ps-need,#3ee08f);color:#0e130f;border:3px solid #000;border-radius:12px;box-shadow:4px 4px 0 #000;padding:12px;cursor:pointer;width:100%}' +
    '.ps-main:active{transform:translate(2px,2px);box-shadow:2px 2px 0 #000}.ps-main[disabled]{opacity:.5;cursor:not-allowed}' +
    '.ps-tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.ps-tiles>*{display:block;text-decoration:none;color:#e9f3ea;background:#232f26;border:3px solid #000;border-radius:12px;padding:8px 2px;text-align:center;font-weight:700;font-size:13px;min-height:44px}' +
    '.ps-tiles small{display:block;font-size:11px;color:#a9c2ad;font-weight:400}.ps-tiles .ps-off{color:#7d8c80;background:#1b231d;cursor:not-allowed}' +
    '.ps-foot{display:flex;justify-content:space-between;gap:8px;font-size:14px}.ps-foot a,.ps-foot button{background:transparent;border:0;color:#7fe8b5;font:700 14px "Comic Neue",sans-serif;cursor:pointer;padding:8px 0;min-height:44px}.ps-foot .ps-disc{color:#ff9a9a}' +
    '.ps-stats{font-size:12px}.ps-stats summary{cursor:pointer;color:#a9c2ad}' +
    '@media (prefers-reduced-motion:reduce){#psSheet,.ps-hop{animation:none}}';
    d.head.appendChild(s); }
  function build() { if ($('psOv')) return; css();
    var ov = d.createElement('div'); ov.id = 'psOv'; ov.hidden = true;
    ov.innerHTML = '<div id="psSheet" role="dialog" aria-modal="true" aria-labelledby="psName" tabindex="-1" style="position:relative"></div>';
    d.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowLeft' && !/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) { e.preventDefault(); step(-1); } else if (e.key === 'ArrowRight' && !/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) { e.preventDefault(); step(1); } });
    swipe($('psSheet'));
    /* Escape (Dec 7 2026, My Pets leftovers): the key above only reached the sheet while focus was inside it; after a tap on the backdrop's
     * edge, the sprite canvas or a scroll, focus sat on the page and Esc did nothing. Now Esc closes it from anywhere, unless a sheet that
     * opened on top of it (the confirm sheet, a dialog) is the one Esc is for. */
    d.addEventListener('keydown', function (e) { if (!st.open || e.defaultPrevented || (e.key !== 'Escape' && e.key !== 'Esc')) return; var cb = $('confirmBox');
      if ((cb && cb.classList.contains('on')) || d.querySelector('dialog[open]')) return; e.preventDefault(); close(); });
    root.addEventListener('popstate', function () { if (st.open) { st.pushed = false; close(true); } }); }
  function swipe(el) { var x0 = null, y0 = 0; el.addEventListener('pointerdown', function (e) { if (e.target.closest('a,button,summary,input')) return; x0 = e.clientX; y0 = e.clientY; });
    el.addEventListener('pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0, dy = e.clientY - y0; x0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1); });
    el.addEventListener('pointercancel', function () { x0 = null; }); }
  /* the pet's one need, the big button and the five tiles, from the same rules answers the cards and places use */
  function plan(w, p) { var Vr = V(), nb = tipNow() + 1, ME = me(), mine = !!ME && p.owner === ME, own = mine && !viewOnly() && !!(root.V2Own ? V2Own.isLiving(p, ME) : (!p.dead && !p.released));
    var zb = !!(p.zombie && !p.zombie.end), egg = root.PetSort && PetSort.isEgg ? PetSort.isEgg(p) : (!p.dead && (p.stage || 0) === 0), myth = !zb && (p.stage >= 5 || !!p.mythicCare);
    var away = null; try { away = !p.dead && Vr.questBusyWhy ? Vr.questBusyWhy(p, nb) : null; } catch (e) { away = null; }
    var pend = {}; try { pend = (U().pendingFeedIds && U().pendingFeedIds()) || {}; } catch (e) { pend = {}; }
    var meal = p.nextMeal ? fmt(p.nextMeal) : '', page = 'pet.html?id=' + p.id, P = { need: '', color: '#3ee08f', main: null };
    var why = function (f) { try { return f(); } catch (e) { return null; } };
    if (p.dead) { P.need = '<b>R.I.P.</b>Resting in the Pet Cemetery.'; P.color = '#a9c2ad'; P.main = { href: 'cemetery.html#tomb-' + p.id, label: 'VISIT THE GRAVE' }; }
    else if (p.released || p.burnedTo) { P.need = '<b>GONE</b>Out of play.'; P.color = '#a9c2ad'; P.main = { href: page, label: 'OPEN FULL CARD' }; }
    else if (away) { P.need = '<b>QUESTING</b>' + esc(away) + '.'; P.color = '#c9a7ff'; P.main = { href: page + '#pcQuests', label: 'SEE THE QUEST' }; }
    else if (zb) { var cured = !!(p.zombie && p.zombie.mfed); P.need = '<b>ZOMBIE</b>' + (cured ? 'Cured by a Mythic: never hungry again.' : 'It eats pets from your Discard pile, never XCPETS meals.'); P.color = '#9be36b'; P.main = { href: page + '#pcZombie', label: own && !cured ? 'FEED IT PETS' : 'ZOMBIE CARE' }; }
    else if (pend[p.id]) { P.need = '<b>ON ITS WAY</b>Your meal burn is confirming (about 10 minutes).'; P.color = '#7fd3ff'; P.main = { href: page, label: 'OPEN FULL CARD' }; }
    else if (egg) { P.need = '<b>EGG</b>One meal hatches it.' + (p.neglected ? ' It has waited 3+ days: hatch it soon or it starves.' : ''); P.color = '#ffd34d'; P.main = own && p.hungry ? { feed: 1, label: 'HATCH IT · ' + meal } : { href: page, label: 'OPEN FULL CARD' }; }
    else if (myth) { var qOn = why(function () { return Vr.questOn && Vr.questOn(nb); }); P.need = '<b>MYTHIC</b>Never eats again.' + (qOn ? ' Send it on a quest for loot.' : ''); P.color = '#c9a7ff'; P.main = { href: page + (qOn ? '#pcQuests' : ''), label: qOn && own ? 'SEND ON A QUEST' : 'OPEN FULL CARD' }; }
    else if (p.hungry) { P.need = '<b>HUNGRY</b>' + (p.neglected ? 'Neglected: no meal for 3+ days. Feed it before it starves.' : 'One meal this chain day keeps it growing.'); P.color = p.neglected ? '#ff6b6b' : '#ff8a5b'; P.main = own ? { feed: 1, label: 'FEED · ' + meal + ' XCPETS' } : { href: page, label: 'OPEN FULL CARD' }; }
    else { P.need = '<b>FED</b>' + (p.fedToday ? 'Fed this chain day. Back tomorrow for the next meal.' : 'Full for now.'); P.color = '#3ee08f'; P.main = { href: page, label: 'OPEN FULL CARD' }; }
    if (!own && !p.dead && mine && viewOnly()) P.need += ' <span style="color:#a9c2ad">View only: connect the owner wallet to act.</span>';
    else if (!own && !p.dead && !mine) P.need += ' <span style="color:#a9c2ad">Not your pet.</span>';
    /* tiles: greyed with the rules' own reason, links where they can go (same tests as the pet card, js/v2-pet-card.js) */
    var bWhy = own ? why(function () { return (Vr.questBusyWhy && Vr.questBusyWhy(p, nb)) || (zb ? 'zombies never breed' : p.community ? 'community pets never breed' : p.stage < 3 ? 'from Adult (stage 3)' : p.neglected ? 'feed it first' : null); }) : 'owner only';
    var fWhy = own ? why(function () { return (Vr.fightable ? Vr.fightable(p, nb) : null) || (p.community ? 'community pets never fight' : null); }) : 'owner only';
    var qWhy = own ? (zb ? 'not for zombies' : !myth ? 'Mythic only' : null) : 'owner only';
    var gWhy = own ? (zb ? 'not for zombies' : null) : 'owner only';
    var t = function (href, label, sub, off) { return off ? '<span class="ps-off" aria-disabled="true" title="' + esc(off) + '">' + label + '<small>' + esc(off) + '</small></span>' : '<a href="' + href + '">' + label + '<small>' + esc(sub) + '</small></a>'; };
    var gear = root.V2Render && V2Render.worn ? V2Render.worn(w, p.id).length : null;
    P.tiles = t('rare-room.html#rare-room-' + p.id, 'Gear', gear != null ? gear + '/' + (p.capacity || 0) + ' worn' : 'Dress · spin', gWhy) + t('breed.html#breed-' + p.id, 'Breed', coolWhy(p, nb) || "Gooby's", bWhy) + t('fight.html#battle-' + p.id, 'Battle', 'The arena', fWhy) + t(page + '#pcQuests', 'Quest', 'Loot runs', qWhy) + tokTile(w, p, own, mine, nb, page, t, why);
    P.own = own; P.mine = mine; return P; }
  /* breed cooldown in plain words on the Breed tile (Evan, Dec 4 2026): the tile stays a link (the Motel's Pool Dip can shorten a cooldown),
   * its small line says 'ready in about 3 hours' instead of "Gooby's" */
  function coolWhy(p, nb) { var c = root.V2Render && V2Render.breedCool ? V2Render.breedCool(p, nb - 1) : null; return c ? 'ready in ' + c.text : null; }
  /* Token tile (Dec 5 2026, Jacob via Jake: "I don't see the tokenize buttons anymore"). Tapping a pet on My Pets used to open the full pet
   * page, where the Tokenize box sits; the quick sheet (PR 510) had only Gear / Breed / Battle / Quest, so the token steps looked gone.
   * The tile opens the pet page's Token tab (#pcTok) and says where the pet is: Tied, Step 2 ready, Step 1 sent, or Tokenize. */
  function tokTile(w, p, own, mine, nb, page, t, why) { var Vr = V(), T = root.V2Sales && V2Sales.tok, d = why(function () { return Vr.deedOf ? Vr.deedOf(w, p) : null; });
    if (p.dead || p.released || p.burnedTo || p.community) return t(page, 'Token', '', 'not for this pet');
    if (d && d.ok) return t(page + '#pcTok', '🎟 Token', 'Tied ✓', null);
    var pd = why(function () { return T && T.pend ? T.pend(p.id) : null; }), sub = pd ? (pd.tieTx ? 'Tie sent' : tipNow() >= (Number(pd.at) || 0) + 1 ? 'Step 2 ready' : 'Step 1 sent') : 'Tokenize';
    var off = !mine ? 'owner only' : own ? why(function () { return Vr.deedWhy ? Vr.deedWhy(w, { petId: p.id }, me(), nb) : null; }) : null; /* view only: the tile still opens the card, which says how to connect */
    return t(page + '#pcTok', '🎟 Token', sub, off); }
  function chips(w, p) { var h = [], pw = null; try { pw = root.UXB && UXB.power ? UXB.power(p) : null; } catch (e) { pw = null; }
    var sc = null; try { sc = root.PetScore && PetScore.peek ? PetScore.peek(w, p) : null; } catch (e) { sc = null; }
    if (pw != null && isFinite(pw)) h.push('Power ' + fmt(Math.round(pw)));
    if (sc && sc.score != null) h.push('Score ' + fmt(sc.score) + (sc.top != null ? ' · top ' + sc.top + '%' : ''));
    if (p.wins != null || p.losses != null) h.push('W' + (p.wins || 0) + '/L' + (p.losses || 0));
    if (p.breeds != null) h.push('Bred ' + (p.breeds || 0));
    return h.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join(''); }
  function say(box, p) { var T = root.V2PetTap && V2PetTap.SAY, L = T ? T.any : ['gm', 'wagmi']; if (T && p) { if (p.dead) L = ['F. Press F to pay respects.']; else if (p.stage >= 5 || p.mythicCare) L = T.mythic.concat(L); else if (p.hungry) L = T.hungry.concat(T.hungry, L); var sp = String(p.species || '').replace(/^hyb3?:([a-z]+).*/, '$1'); if (T[sp]) L = T[sp].concat(L); }
    var b = box.querySelector('.ps-say'); if (!b) { b = d.createElement('div'); b.className = 'ps-say'; box.appendChild(b); } b.textContent = L[Math.floor(Math.random() * L.length)];
    clearTimeout(say.t); say.t = setTimeout(function () { if (b.parentNode) b.remove(); }, 2200); }
  function draw() { var u = U(), sh = $('psSheet'); if (!u || !sh) return; var w = u.world(), p = w && w.byId && w.byId[st.id]; st.w = w;
    if (!p) { close(); return; }
    var i = st.ids.indexOf(st.id), n = st.ids.length, P = plan(w, p), Vr = V();
    var sp = Vr.petSpeciesLabel ? Vr.petSpeciesLabel(p) : p.species, stage = (Vr.stageLabelOf ? Vr.stageLabelOf(p) : p.stageName) || '';
    var tier = p.resurrected ? 'God' : TIERS[p.tier] || '';
    sh.style.setProperty('--ps-need', P.color); sh.style.setProperty('--ps-rim', ['#9aa59c', '#5fd18a', '#6fb8ff', '#ffd34d'][p.tier | 0] || '#3ee08f');
    var main = P.main ? (P.main.feed ? '<button type="button" class="ps-main" data-ps="feed">' + esc(P.main.label) + '</button>' : '<a class="ps-main" href="' + P.main.href + '">' + esc(P.main.label) + '</a>') : '';
    var kept = u.isKept ? u.isKept(p.id) : false, canDiscard = P.own && !(p.zombie && !p.zombie.end) && root.__demo && __demo.discardIds;
    sh.innerHTML = '<div class="ps-grab" aria-hidden="true"></div><button type="button" class="ps-x" data-ps="close" aria-label="Close">✕</button>' +
      '<div class="ps-top"><button type="button" class="ps-nav" data-ps="prev" aria-label="Previous pet"' + (n < 2 || i < 0 ? ' disabled' : '') + '>‹</button>' +
      '<div class="ps-name"><b id="psName">' + esc(p.name) + '</b><span>#' + p.id + ' · ' + esc([tier, sp, stage].filter(Boolean).join(' · ')) + (i >= 0 && n > 1 ? ' · ' + fmt(i + 1) + ' of ' + fmt(n) : '') + '</span></div>' +
      '<button type="button" class="ps-nav" data-ps="next" aria-label="Next pet"' + (n < 2 || i < 0 ? ' disabled' : '') + '>›</button></div>' +
      '<div class="ps-art" id="psArt" role="button" tabindex="0" aria-label="Pet ' + esc(p.name) + '"><canvas width="32" height="32" id="psCv"></canvas></div>' +
      '<div class="ps-chips">' + chips(w, p) + '</div>' +
      '<div class="ps-need" role="status">' + P.need + '</div>' + main +
      '<div class="ps-tiles">' + P.tiles + '</div>' +
      (root.V2HybParts && p.art && p.art.hybrid ? '<div class="ps-hyb" id="psHyb"></div>' : '') + /* who gave what (I084, Dec 7 2026): a hybrid's parts by parent, under the buttons (js/v2-hyb-parts.js) */
      (u.statBars ? '<details class="ps-stats"><summary>Stats</summary><div class="statbox">' + u.statBars(p) + '</div></details>' : '') +
      '<div class="ps-foot"><a href="pet.html?id=' + p.id + '" data-ps="page">Full card →</a>' + (P.mine && u.toggleKeep ? '<button type="button" data-ps="keep" aria-pressed="' + kept + '">' + (kept ? '★ Kept' : '☆ Keep') + '</button>' : '') + (canDiscard ? '<button type="button" class="ps-disc" data-ps="discard">Discard</button>' : '') + '</div>';
    var cv = $('psCv'), R = root.V2Render; if (cv && R && R.lazy && R.petFrames) R.lazy(cv, function () { return R.petFrames(p, w); });
    if ($('psHyb')) try { V2HybParts.mount($('psHyb'), p, w, $('psCv')); } catch (eH) { $('psHyb').hidden = true; }
    var art = $('psArt'); if (art) { var hop = function () { cv.classList.remove('ps-hop'); void cv.offsetWidth; cv.classList.add('ps-hop'); say(art, p); try { if (root.V2Sfx && V2Sfx.blip) V2Sfx.blip(); } catch (e) { } };
      art.onclick = hop; art.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hop(); } }; }
    sh.onclick = function (e) { var b = e.target.closest('[data-ps]'); if (!b) return; var k = b.getAttribute('data-ps');
      if (k === 'close') return close(); if (k === 'prev') return step(-1); if (k === 'next') return step(1);
      if (k === 'feed') { var id = p.id; close(); return u.feed(id); }
      if (k === 'keep') { u.toggleKeep(p.id); return draw(); }
      if (k === 'discard') { var dw = root.V2PetDiscard && V2PetDiscard.dw ? V2PetDiscard.dw() : ''; if (!root.confirm('Discard #' + p.id + ' ' + p.name + '?\n\nIt moves to the Discard pile at the bottom of My Pets.\n' + dw + (root.V2SacGuard && V2SacGuard.seasonLine && u.world ? V2SacGuard.seasonLine(u.world(), [p.id]) : ''))) return; var did = p.id; step(1, true); __demo.discardIds([did]); if (st.id === did) close(); return; }
      if (k === 'page' && u.goPet && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); close(true); return u.goPet(p.id, e); } }; }
  function step(dir, quiet) { var n = st.ids.length, i = st.ids.indexOf(st.id); if (n < 2 || i < 0) return; st.id = st.ids[(i + dir + n) % n]; draw(); if (!quiet) { var s = $('psSheet'); if (s) s.focus({ preventScroll: true }); } }
  function open(id, e) { if (!on() || !U() || !U().world) return false; if (e && (e.ctrlKey || e.metaKey || e.button === 1 || e.shiftKey)) return false;
    var u = U(), w = u.world(); if (!w || !w.byId || !w.byId[id]) return false; build();
    try { st.ids = (u.petList ? u.petList(w) : []).map(function (p) { return p.id; }); } catch (x) { st.ids = []; } if (st.ids.indexOf(id) < 0) st.ids = [id];
    st.id = id; st.back = d.activeElement; st.open = true; $('psOv').hidden = false; d.body.style.overflow = 'hidden'; draw();
    if (!st.pushed) { try { history.pushState({ psheet: 1 }, ''); st.pushed = true; } catch (x) { } }
    clearInterval(st.t); st.t = setInterval(function () { if (!st.open) return clearInterval(st.t); var nw = U().world(); if (nw !== st.w && !(d.activeElement && d.activeElement.closest && d.activeElement.closest('.ps-stats'))) draw(); }, 2000); /* a new block / world: redraw in place */
    var s = $('psSheet'); if (s) s.focus({ preventScroll: true }); return true; }
  function close(fromPop) { if (!st.open) return; st.open = false; clearInterval(st.t); var ov = $('psOv'); if (ov) ov.hidden = true; d.body.style.overflow = '';
    if (st.pushed && fromPop !== true) { st.pushed = false; try { history.back(); } catch (x) { } }
    /* bring the card into view (the sheet may have walked to another pet) and give focus back */
    var c = d.querySelector('#pets .pet.card[data-pid="' + st.id + '"]'); if (c && window.V2UI && V2UI.realCard) c = V2UI.realCard(c); /* on-screen cards: build a shell first */ if (c) { try { c.scrollIntoView({ block: 'nearest' }); c.focus && c.focus({ preventScroll: true }); } catch (x) { } } else if (st.back && st.back.focus) try { st.back.focus({ preventScroll: true }); } catch (x) { } }
  root.V2PetSheet = { open: open, close: close, plan: plan, isOpen: function () { return st.open; }, on: on };
})(typeof window !== 'undefined' ? window : this);
