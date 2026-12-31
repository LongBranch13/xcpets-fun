/* PET CARD (branch pet-card-page, owner 2026-10-24 5:08 AM CT): pet.html shows the pet as a physical 8-bit trading card.
 * Display only: never signs, never changes rules or replay. Paints the card's tier edge/foil, name/number banner, card back,
 * the three hub buttons (Rare Room / Breed at Gooby's Hotel / Battle in the arena, deep links to play.html with this pet preselected:
 * #rare-room-ID, #breed-ID, #battle-ID; handled on play.html by js/v2-preselect.js and the existing #battle-ID route) and a Quests area.
 * Quests: uses the Mythic quest module only if it is present (V2Rules.questInfo/questOn + V2Quests.start); otherwise 'Quests open soon'. */
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.body || document.body.getAttribute('data-v2page') !== 'pet') return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var TIERS = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  function world() { var M = window.V2Mock; try { return M && M.world ? M.world() : null; } catch (e) { return null; } }
  function tip() { var M = window.V2Mock, S = M && M.state && M.state(); return S && S.tip ? S.tip : 0; }
  function me() { return (window.V2Mock && V2Mock.ME) || ''; }
  function viewOnly() { return !!(window.V2View && V2View.viewOnly && V2View.viewOnly()); }
  function isMythic(p) { return !!p && (p.stage >= 5 || !!p.mythicCare); }
  /* nezu-card-fix (2026-10-30): a risen zombie (the engine's p.zombie record, same test as js/v2-zombies.js) is labelled and offered as a zombie, not a Mythic */
  function isZ(p) { return !!(p && p.zombie && !p.zombie.end); }
  function routeId() { var q = +(new URLSearchParams(location.search).get('id') || 0); if (q >= 1) return q; var m = String(location.pathname || '').match(/\/pet\/(\d+)\/?$/); if (m) return +m[1]; return window.__XCPETS_PET_ID >= 1 ? +window.__XCPETS_PET_ID : 0; }
  function zh(p, w) { try { return window.V2Zombies && V2Zombies.hunger ? V2Zombies.hunger(p, w) : null; } catch (e) { return null; } }
  function hrs(n) { var h = n * 10 / 60; return h < 48 ? '~' + Math.round(h) + ' h' : '~' + (h / 24).toFixed(1) + ' days'; }
  /* offer-discards-only-1105 (owner Nov 5 2026): seance offerings read as Sacrificed, not "used up". usedUp field unchanged. */
  function sacLine(u) { u = String(u == null ? '' : u); var m = /^offered to #(\d+)$/i.exec(u); if (m) return 'Sacrificed to #' + m[1]; if (/^offered to\b/i.test(u) || !u) return 'Sacrificed'; m = /#(\d+)/.exec(u); if (m && (/^eaten by\b/i.test(u) || /^Resurrection of\b/i.test(u))) return 'Sacrificed to #' + m[1]; return 'Sacrificed'; }

  function acts(p, mine, known) {
    if (p.dead || p.released || p.burnedTo) { var gone = p.dead ? '🪦 Resting in the Pet Cemetery.' : (p.usedUp ? sacLine(p.usedUp) : 'Out of play.');
      /* mg-road (Nov 25 2026): a violet grave (a Mythic eaten by its owner's zombie) is a step on the road to Mythic God, not a dead end. */
      var gr = ''; try { if (window.V2MgRoad && p.mgDead) gr = V2MgRoad.html(window.V2Mock.world(), p, me()); } catch (e) { gr = ''; }
      return '<p class="small muted pc-none">' + gone + '</p>' + gr; }
    var own = mine && !viewOnly(), passRr = !known || !!mine; /* rare room keeps the id when this pet is yours, or the wallet is not known yet */
    if (isZ(p)) { /* zombies: breed only with a God (special crosses), no quests, raids or XCPETS meals (engine rejects them); they eat pets and hunt.
       * pet-page-zombies (Nov 23 2026): feeding, halo points, Resurrect and Hunt all happen on this page now (🧟 Zombie care, below the card) */
      var cured = !!(p.zombie && p.zombie.mfed); /* a Mythic-fed zombie never eats again */
      var RZ = window.V2Rules, zBr = !!(RZ && RZ.crossesOn && RZ.crossesOn(tip() + 1));
      return '<div class="pc-actrow"><a class="pc-act pc-zb" href="#pcZombie" data-pcz="' + (own && !cured ? 'zfeed' : '') + '"><span class="pc-ico" aria-hidden="true">🧟</span><b>' + (own && !cured ? 'Feed it pets' : 'Zombie care') + '</b><small>' + (own ? (cured ? 'Cured: never hungry' : 'From your Discard pile') : mine ? 'Connect the owner wallet' : 'Hunger, halo, hunting') + '</small></a>' +
        (zBr ? '<a class="pc-act pc-br" href="breed.html#' + (own ? 'breed-' + p.id : 'gooby-inn') + '"><span class="pc-ico" aria-hidden="true">🏨</span><b>Breed</b><small>Only with a God</small></a>' : '') +
        '<a class="pc-act pc-bt" href="fight.html#' + (own ? 'battle-' + p.id : 'kekimus') + '"><span class="pc-ico" aria-hidden="true">⚔️</span><b>Battle</b><small>The arena</small></a></div>' +
        '<p class="small muted pc-note">🧟 Risen zombie: ' + (zBr ? 'breeds only with a God, no' : 'no breeding,') + ' quests or XCPETS meals. It eats pets from your Discard pile, wins hunts, and can be resurrected.' + (own ? '' : mine ? ' View only: connect the owner wallet to act.' : '') + '</p>'; }
    var PAGE = function (h) { return /^(battle|kekimus)/.test(h) ? 'fight.html' : /^(breed|gooby|no-tail)/.test(h) ? 'breed.html' : /^rare-room/.test(h) ? 'rare-room.html' : 'play.html'; }; /* species-ranks-split: straight to the place's own page */
    var b = function (href, ico, label, sub, cls) { return '<a class="pc-act ' + cls + '" href="' + PAGE(href) + '#' + href + '"><span class="pc-ico" aria-hidden="true">' + ico + '</span><b>' + label + '</b><small>' + sub + '</small></a>'; };
    /* card-acts-why (Dec 3 2026, pet card audit): Breed and Battle opened the place with an Egg, a neglected pet or a pet away questing picked,
     * and the place then showed nothing or refused at send. For your own pet they now say why right on the button (the rules' own reasons). */
    var V = window.V2Rules, nb = tip() + 1, why = function (f) { try { return f(); } catch (e) { return null; } };
    var bWhy = own ? why(function () { return (V && V.questBusyWhy && V.questBusyWhy(p, nb)) || (p.community ? 'community pets never breed' : p.stage < 3 ? 'breeds from Adult (stage 3)' : p.neglected ? 'neglected: feed it first' : null); }) : null;
    var fWhy = own ? why(function () { return (V && V.fightable ? V.fightable(p, nb) : null) || (p.community ? 'community pets never fight' : null); }) : null;
    var off = function (ico, label, sub, cls) { return '<span class="pc-act ' + cls + ' pc-off" aria-disabled="true" title="' + esc(sub) + '" style="opacity:.55;cursor:not-allowed"><span class="pc-ico" aria-hidden="true">' + ico + '</span><b>' + label + '</b><small>' + esc(sub) + '</small></span>'; };
    return '<div class="pc-actrow">' + b(passRr ? 'rare-room-' + p.id : 'rare-room', '💎', 'Rare Room', passRr ? 'Gear for #' + p.id : 'Gear & spins', 'pc-rr') +
      (bWhy ? off('🏨', 'Breed', bWhy, 'pc-br') : b(own ? 'breed-' + p.id : 'gooby-inn', '🏨', 'Breed', "Gooby's Hotel", 'pc-br')) + (fWhy ? off('⚔️', 'Battle', fWhy, 'pc-bt') : b(own ? 'battle-' + p.id : 'kekimus', '⚔️', 'Battle', 'The arena', 'pc-bt')) + '</div>' +
      (own ? '' : '<p class="small muted pc-note">' + (mine ? 'View only: connect the owner wallet on Play to act.' : 'Opens the place on Play. Only the owner can pick this pet there.') + '</p>');
  }

  /* Quests: real module when present (branch mythic-quests); here only read-only V2Rules calls + V2Quests.start(p, code) for the click */
  function questsOn() { var V = window.V2Rules; return !!(V && V.questInfo && V.questOn && V.QUEST_CODES && V.QUESTS && V.questOn(tip() + 1)); }
  function quests(w, p, mine) {
    var h = '<h3 class="pc-qh">🗺️ Quests</h3>';
    if (isZ(p)) return ''; /* pet-page-zombies: the 🧟 Zombie care box takes this spot */
    if (!questsOn()) return h + '<p class="pc-soon">Quests open soon. Mythic pets will go on quests to Spam City, Cold Storage, Lord Kek\'s Swamp, the Wizard\'s Tower and the Burning Mines.</p>';
    var V = window.V2Rules, b = tip() + 1, I = V.questInfo(w, p, b) || {};
    if (I.away) { var A = I.away, Q = V.QUESTS[A.code] || {}, done = Math.max(0, Math.min(1, (b - A.start) / ((A.end - A.start) || 1)));
      return h + '<div class="pc-away" id="pcAway"><b>🗺️ Gone Questing: ' + esc(A.name) + '</b><span>Set off at block ' + fmt(A.start) + (A.free ? ' (free first quest)' : '') + '. Homecoming at block <b>' + fmt(A.end) + '</b>, in ' + fmt(A.left) + ' blocks (' + hrs(A.left) + ').</span>' +
        '<span class="pc-bar" role="progressbar" aria-valuenow="' + Math.round(done * 100) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + (done * 100).toFixed(1) + '%"></i></span>' +
        '<span class="small">While away: no battles, breeding, feeding, gifts, sales or swaps.' + (Q.reward ? ' Looking for: ' + esc(Q.reward) + '.' : '') + '</span></div>'; }
    var why = null;
    if (p.dead) why = 'it rests in the Pet Cemetery';
    else if (p.community) why = 'community pets never quest';
    else if (!isMythic(p) && !I.mythic) why = 'not Mythic yet (quests are for Mythics)';
    if (why) return h + '<p class="pc-noq">No quests for this pet: ' + esc(why) + '.</p>';
    var own = !!mine && !viewOnly(), can = own && window.V2Quests && typeof V2Quests.start === 'function', busy = V.questWhy ? V.questWhy(w, p, me() || p.owner, V.QUEST_CODES[0], 1e12, b) : null;
    if (window.V2QuestClarity) h += V2QuestClarity.lastLine(w, p); /* quest-clarity-1103 */
    if (I.napUntil) h += '<p class="small">💤 Nap Time until block ' + fmt(I.napUntil) + '.</p>';
    var best = null, bs = 0; if (V.questOdds) V.QUEST_CODES.forEach(function (c) { var o = V.questOdds(w, p, c, b); if (o && o.shift > bs) { bs = o.shift; best = c; } });
    h += (I.freeQuest ? '<p class="small"><b>🎟️ Free first quest</b> (0.00000001 XCPETS burn).</p>' : '') + '<div class="pc-qlist">' + V.QUEST_CODES.map(function (c) {
      var Q = V.QUESTS[c], pl = V.questPlan ? V.questPlan(p.id, c, w, b) : null, cost = I.freeQuest ? 'free' : pl ? fmt(pl.amount) + ' XCPETS' : '', dis = !can || !!busy;
      /* quest cards (place audit Dec 3 2026, Jake: better UI and flow): the quest's badge, time in hours, price, this pet's odds as one bar
       * and what a good trip brings, on the card itself (it hid behind 'What it can bring home'); the pet's best fit is starred. */
      var od = V.questOdds ? V.questOdds(w, p, c, b) : null, hd = window.V2QuestClarity && V2QuestClarity.headline ? V2QuestClarity.headline(c, b) : null, pc = function (x) { return Math.round(x / 100) + '%'; };
      var art = window.V2Quests && V2Quests.badgeImg ? V2Quests.badgeImg(c, 2) : '';
      return '<div class="pc-q pc-q2' + (c === best ? ' pc-qbest' : '') + '">' + (art ? '<span class="pc-qart" aria-hidden="true">' + art + '</span>' : '') + '<span class="pc-qmid"><b>' + esc(Q.name) + (c === best ? ' <em class="pc-qstar" title="This pet\u2019s stats or gear raise its odds most here">\u2b50 best fit</em>' : '') + '</b><small>' + hrs(Q.len) + ' away · ' + cost + '</small>' +
        (od ? '<span class="pc-odds" title="Chances for this pet: Legendary Haul ' + pc(od.haul) + ', Solid Loot ' + pc(od.loot) + ', Came Home Empty ' + pc(od.empty) + '"><i class="pc-oh" style="width:' + od.haul / 100 + '%"></i><i class="pc-ol" style="width:' + od.loot / 100 + '%"></i><i class="pc-oe" style="width:' + od.empty / 100 + '%"></i></span>' +
          '<small class="pc-qwin"><span>\ud83c\udfc6 <b>' + pc(od.haul) + '</b>' + (hd ? ' ' + esc(hd.haul) : '') + '</span><span>\ud83c\udf92 <b>' + pc(od.loot) + '</b>' + (hd ? ' ' + esc(hd.loot) : '') + '</span></small>' : '') + '</span>' +
        '<button type="button" class="btn pc-qgo" data-pcq="' + esc(c) + '"' + (dis ? ' disabled title="' + esc(!own ? 'Only the owner wallet can send this pet' : busy || 'Quest module not loaded') + '"' : '') + '>Go</button>' + (window.V2QuestClarity ? V2QuestClarity.outcomes(w, p, c, b) : '') + '</div>'; }).join('') + '</div>' +
      (busy ? '<p class="small muted">Can\'t start a quest now: ' + esc(busy) + '.</p>' : !own ? '<p class="small muted">Only the owner wallet can send this pet.</p>' : '');
    return h;
  }


  /* Tokenize (owner 2026-10-24 5:26 AM CT): the Spam City Sell flow's token steps, minus the DEX order. Same code paths as shop.html:
   * V2Sales.tok.freeDeed + V2Rules.mintPlan -> V2Wallet.sendDex (step 1, free token, Bitcoin fee only), V2Sales.tok.pend (same
   * 'xcpets-deed-pending' store as the shop), wait 1 block, V2Sales.tok.tokenAt check + V2Rules.deedPlan -> V2Wallet.send (step 2, 1 dander pet:deed).
   * Tied = V2Rules.deedOf(w, p).ok (the replay). ?tokPreview=none|made|ready|tied shows a state without any wallet window (screenshots). */
  var TPV = (/[?&]tokPreview=(none|made|ready|tied)\b/.exec(location.search) || [])[1] || null, tpv = TPV, tokMsg = '', tokLast = '';
  function tokTools() { return window.V2Sales && V2Sales.tok && window.V2Rules && V2Rules.mintPlan && V2Rules.deedPlan ? V2Sales.tok : null; }
  /* spam-city-tokenized-fix: one chain look-up per pet per page load (V2Sales.tok.chainPend).
   * tokenize-69321 (Nov 2 2026, a player made 3 tokens for #69321 and never saw step 2): the box showed a live step 1 button while the look was
   * still running, and again when the look FAILED (chainPend resolved null on any read error, once per page load, never retried), so a token made
   * in another browser / wallet app / cleared store looked like "not tokenized". Now chk[id] = {s: 'run'|'ok'|'err', at}: while it runs the box
   * says it is checking (no button); a failed look pauses step 1 (disabled, with the reason) and tries again every CHK_RETRY ms. */
  var chk = {}, CHK_RETRY = 30e3;
  function tokLook(w, p, T) { var c = chk[p.id] = { s: 'run', at: Date.now() };
    T.chainPend(p.id, me(), w).then(function () { if (chk[p.id] === c) chk[p.id] = { s: 'ok', at: Date.now() }; tokPaint(true); },
      function (e) { if (chk[p.id] === c) chk[p.id] = { s: 'err', at: Date.now(), e: (e && e.message) || String(e) }; tokPaint(true); }); }
  function tokState(w, p) { var V = window.V2Rules, T = tokTools();
    if (tpv) return { s: tpv, pd: tpv === 'none' ? null : { asset: 'A12345678901234567890', at: tip() - (tpv === 'made' ? 0 : 2) }, d: tpv === 'tied' ? { asset: 'A12345678901234567890', ok: true } : null };
    var d = V && V.deedOf ? V.deedOf(w, p) : null; if (d && d.ok) { if (T && T.pend(p.id)) T.pend(p.id, null); return { s: 'tied', d: d }; }
    var pd = T ? T.pend(p.id) : null, c = chk[p.id], look = !!(T && T.chainPend && !tpv && me() && p.owner === me());
    if (look && (!pd || !pd.tieTx) && (!c || (c.s === 'err' && Date.now() - c.at >= CHK_RETRY))) { tokLook(w, p, T); c = chk[p.id]; pd = T.pend(p.id); }
    if (!pd && look && c && c.s === 'run') return { s: 'checking', d: d };
    if (!pd) return { s: 'none', d: d, err: look && c && c.s === 'err' ? c.e : null };
    return { s: tip() >= (Number(pd.at) || 0) + 1 ? 'ready' : 'made', pd: pd, d: d }; }
  function shortA(A) { A = String(A || ''); return A.length > 12 ? A.slice(0, 6) + '…' + A.slice(-4) : A; }
  function tokHtml(w, p, mine) {
    if (p.dead || p.released || p.burnedTo || p.community) return '';
    var S = tokState(w, p), own = (!!mine && !viewOnly()) || !!tpv, V = window.V2Rules;
    if (S.s === 'tied') return '<div class="pc-tok pc-tok-tied"><b>🎟 Tied!</b> <span>#' + p.id + ' has its own pet token ' + esc(shortA(S.d.asset)) + '. Whoever holds the token holds the pet.</span></div>';
    var why = !own ? (mine ? 'connect the owner wallet on Play to tokenize' : 'only the owner can tokenize this pet') : !tpv && !tokTools() ? 'the token tools did not load' : !tpv && V.deedWhy ? V.deedWhy(w, { petId: p.id }, me(), tip() + 1) : null;
    if (S.s === 'none' && S.err && !why) why = 'could not check the chain for a token you already made, so step 1 waits (no second token by mistake). It tries again every 30 seconds; if this network blocks port 4000, try another network';
    var dots = ['none', 'made', 'ready'].map(function (k, i) { var at = ['none', 'made', 'ready'].indexOf(S.s === 'checking' ? 'none' : S.s); return '<li class="' + (i < at ? 'done' : i === at ? 'now' : '') + '">' + ['Not tokenized', 'Token made', 'Tie ready'][i] + '</li>'; }).join('') + '<li>Tied</li>';
    var body;
    if (S.s === 'checking') body = '<p>🔎 Looking on the chain for a token you already made for #' + p.id + '…</p>';
    else if (S.s === 'none') body = '<p>Give #' + p.id + ' its very own 🎟 pet token! Step 1 makes it for free (you only pay the tiny Bitcoin fee).' + (S.d && !S.d.ok ? ' The old token ' + esc(shortA(S.d.asset)) + ' sits in another wallet, so a fresh one replaces it.' : '') + '</p>' +
      (V.earnOn && V.earnOn(tip() + 1) ? '<p class="small muted">' + (V.foilClosetOn && V.foilClosetOn(tip() + 1) ? 'Tying also earns you a 🏅 Holo foil look. It goes in your Flex Forge closet, off: put it on this pet or any other when you want it.' : 'Tying also gives #' + p.id + ' the 🏅 Holo foil look. Don\'t want it? Take it off any time in Flex Forge on this page (one small burn).') + '</p>' : '') + /* holo-foil-off (Dec 1 2026): the foil came as a surprise; from the foil-closet gate it starts off */
      '<button type="button" class="btn pc-tokgo" id="pcTokMint"' + (why ? ' disabled title="' + esc(why) + '"' : '') + '>🎟 Tokenize: step 1 of 2</button>';
    else if (S.s === 'made') body = '<p>⏳ Token ' + esc(shortA(S.pd.asset)) + ' is on its way! Wait 1 block (about 10 minutes) for it to confirm, then come back for step 2.</p>';
    else body = (S.pd.tieTx ? '<p>💌 Tie burn sent' + (S.pd.tieBlock ? ' and confirmed in block ' + S.pd.tieBlock.toLocaleString('en-US') : '') + '! #' + p.id + ' shows as tied (here and in Spam City) once the game data reaches it. No need to send anything again.</p>' : '<p>✨ Token ' + esc(shortA(S.pd.asset)) + ' is ready. Step 2 ties it to #' + p.id + ' with a 1-dander burn (<code>pet:deed</code>).</p>') +
      '<button type="button" class="btn pc-tokgo" id="pcTokTie"' + (why ? ' disabled title="' + esc(why) + '"' : '') + '>' + (S.pd.tieTx ? '🔗 Send the tie again' : '🔗 Tie it: step 2 of 2') + '</button>';
    return '<div class="pc-tok"><h3 class="pc-qh">🎟 Pet token</h3><ol class="pc-tsteps">' + dots + '</ol>' + body +
      (why && S.s !== 'made' ? '<p class="small muted">Can\'t tokenize right now: ' + esc(why) + '.</p>' : '') + '<p class="small pc-tokmsg" id="pcTokMsg">' + esc(tokMsg) + '</p></div>'; }
  function tokSay(t) { tokMsg = t; var m = $('pcTokMsg'); if (m) m.textContent = t; }
  function tokBind(w, p) { var T = tokTools(), V = window.V2Rules, a = $('pcTokMint'), b = $('pcTokTie');
    if (a) a.onclick = function () { if (a.disabled) return; if (tpv) { tpv = 'made'; tokSay('Preview: no wallet window, nothing was sent.'); tokPaint(true); return; }
      tokSay('Finding a free token name…'); a.disabled = true;
      /* tokenize-69321: last look right before a new token, past the 5 min memo; a token already made for this pet = go to step 2, no second mint */
      tokSay('Checking for a token you already made…');
      T.chainPend(p.id, me(), w, { fresh: true }).then(function (x) { if (x) { a.disabled = false; tokSay('You already made token ' + shortA(x.asset) + ' for #' + p.id + '. No new token needed: step 2 is ready.'); tokPaint(true); return; }
      return T.freeDeed().then(function (A) { tokSay('Checking the Proof of Pet…'); return (T.mintCheck ? T.mintCheck(p.id, A, tip()) : Promise.reject(new Error('the Proof of Pet check did not load, reload the page'))).then(function (plan) { return window.V2Wallet.sendDex(plan, me()); }).then(function (r) { T.pend(p.id, { petId: p.id, asset: A, mintTx: r && r.txid, at: tip() }); tokSay('Step 1 sent! Your token is being made.'); tokPaint(true); }); }); })
        .catch(function (e) { a.disabled = false; tokSay('Not sent: ' + (e && e.message || e)); }); };
    if (b) b.onclick = function () { if (b.disabled) return; if (tpv) { tpv = 'tied'; tokSay('Preview: no wallet window, nothing was sent.'); tokPaint(true); return; }
      var pd = T.pend(p.id); if (!pd) return tokPaint(true); b.disabled = true; tokSay('Checking the token…');
      /* tie-stuck (Dec 20 2026): one shared step-2 check (V2Sales.tok.tieReady) tells 'still in the mempool' from 'dropped / refused' (back to step 1) */
      T.tieReady(p.id, me(), w, tip()).then(function (R) {
        if (!R.ok) { b.disabled = false; if (R.cleared) chk[p.id] = null; tokPaint(true); tokSay(R.msg); return; }
        pd = R.pd; return window.V2Wallet.send(V.deedPlan(p.id, pd.asset), me()).then(function (r) { pd.tieTx = (r && r.txid) || 'sent'; T.pend(p.id, pd); tokSay('Step 2 sent! Almost there.'); tokPaint(true); });
      }).catch(function (e) { b.disabled = false; tokSay('Not sent: ' + (e && e.message || e)); }); }; }
  function tokPaint(force) { var w = world(), id = routeId(), box = $('pcTok'); if (!w || !w.byId || !box) return;
    var p = w.byId[id]; if (!p) return; var ME = me(), h = tokHtml(w, p, !!ME && p.owner === ME); if (!force && h === tokLast) return; tokLast = h; box.innerHTML = h; box.hidden = !h; tokBind(w, p); }
  var last = '';
  function paint() {
    var w = world(), id = routeId(), card = $('petCard'); if (!w || !w.byId || !card) return;
    var p = w.byId[id]; if (!p) return; var ME = me(), known = !!ME, mine = known && p.owner === ME, zb = isZ(p), myth = !zb && isMythic(p), H = zb ? zh(p, w) : null;
    var I = questsOn() ? (window.V2Rules.questInfo(w, p, tip() + 1) || {}) : {};
    var key = [w.tip, id, ME, p.owner, !!p.released, !!p.burnedTo, !!p.neglected, !!p.resurrected, (window.V2Rules && V2Rules.godBornOf && V2Rules.godBornOf(w, p)) ? 1 : 0, viewOnly(), p.stage, p.tier, p.dead, questsOn(), I.away && I.away.end, I.napUntil, I.freeQuest, !!(window.V2Quests && V2Quests.start), zb, H && H.pct, H && H.feral].join('|'); if (key === last) return; last = key;
    card.setAttribute('data-tier', String(p.tier || 0)); card.classList.toggle('pc-myth', myth); card.classList.toggle('pc-dead', !!p.dead && p.id !== 1765); card.classList.toggle('pc-zombie', zb); card.classList.toggle('pc-away', !!I.away); /* Sabo #1765 is never shown dead */
    var sp = window.V2Rules && V2Rules.petSpeciesLabel ? V2Rules.petSpeciesLabel(p) : p.species;
    $('pcNum').textContent = '#' + p.id; $('pcType').innerHTML = '<span>' + esc(zb ? (H && H.feral ? 'Feral zombie' : 'Zombie') + (H && H.times ? ' · ' + (H.milestone ? H.milestone + ' ' : '') + Number(H.times).toFixed(2) + ' times' : '') : p.resurrected ? 'God' : myth ? 'Mythic' : TIERS[p.tier] || '') + (window.V2Render && V2Render.godBornChip ? ' ' + V2Render.godBornChip(w, p, 'pc-gb') : '') + '</span><span>' + esc(sp) + (function (st) { return st && !(myth && !zb && !p.resurrected && /^mythic$/i.test(st)) ? ' · ' + esc(st) : ''; })((window.V2Rules && V2Rules.stageLabelOf ? V2Rules.stageLabelOf(p) : p.stageName) || '') + '</span>'; /* card-banner: 'MYTHIC ... DODO · MYTHIC' said Mythic twice */
    $('pcFoot').textContent = 'No. ' + String(p.id).padStart(5, '0') + (p.hatchBlock ? ' · blk ' + fmt(p.hatchBlock) : ''); /* no 'blk 0' for pets with no hatch block (community pet, grants) */
    $('pcBackTxt').innerHTML = 'Pet #' + p.id + (p.hatchBlock ? '<br>hatched in block ' + fmt(p.hatchBlock) : '') + '<br><span class="muted">burn-to-play on Bitcoin</span>';
    $('pcActs').innerHTML = acts(p, mine, known);
    if (window.V2Places && V2Places.stampRare) V2Places.stampRare(p.id, !known || mine);
    $('pcQuests').innerHTML = quests(w, p, mine); $('pcQuests').hidden = zb;
    zombieCare(p, zb);
    if (!$('pcTok')) { var tb = document.createElement('div'); tb.id = 'pcTok'; tb.className = 'pc-tokbox'; $('pcQuests').parentNode.insertBefore(tb, $('pcQuests')); }
    $('pcQuests').querySelectorAll('[data-pcq]').forEach(function (x) { x.onclick = function () { if (x.disabled || !window.V2Quests || !V2Quests.start) return; V2Quests.start(p.id, x.getAttribute('data-pcq')); }; });
  }
  /* pet-page-zombies (Nov 23 2026, Jake: one pet page for every pet): a risen zombie gets the Pet Cemetery's zombie card right here
   * (js/v2-cemetery-scene.js zombieBox: food and halo bars, Feed / Add halo points / Resurrect for the owner, Hunt for other players when it
   * is feral). It signs on this page with the cemetery's own sheets; play.html#pet-ID for a zombie now forwards here. UI only. */
  var zLoad = 0;
  function zombieCare(p, zb) { var box = $('pcZombie');
    if (!zb) { if (box) { box.innerHTML = ''; box.hidden = true; } return; }
    if (!window.V2Render || !window.V2Rules || !window.V2Mock) { last = ''; return; } /* v2-render.js loads after the first paint: try again on the next tick */
    if (!box) { box = document.createElement('div'); box.id = 'pcZombie'; box.className = 'pc-zcare'; $('pcQuests').parentNode.insertBefore(box, $('pcQuests')); }
    var ctx = { M: window.V2Mock, R: window.V2Render, V: window.V2Rules, ME: me(), fmt: function (n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 8 }); }, shortAddr: shortA };
    if (window.V2CemeteryScene && V2CemeteryScene.zombieBox) { try { V2CemeteryScene.zombieBox(box, p.id, ctx); } catch (e) { if (window.console) console.error(e); } return; }
    if (!box.innerHTML) box.innerHTML = '<h3 class="pc-qh">🧟 Zombie care</h3><p class="small muted">Loading the zombie\'s hunger and halo…</p>';
    if (zLoad) return; zLoad = 1; var me0 = document.querySelector('script[src*="v2-pet-card.js"]'), v = me0 ? (me0.getAttribute('src').split('?')[1] || '') : '', sc = document.createElement('script');
    sc.src = 'js/v2-cemetery-scene.js' + (v ? '?' + v : ''); sc.onload = function () { last = ''; paint(); }; sc.onerror = function () { zLoad = 0; }; document.head.appendChild(sc); }
  document.addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('a[data-pcz]'); if (!a) return; var box = $('pcZombie'); if (!box) return; e.preventDefault();
    box.scrollIntoView({ block: 'start', behavior: 'smooth' }); var k = a.getAttribute('data-pcz'), b = k && box.querySelector('[data-zsac="' + k + '"]'); if (b && !b.disabled) b.click(); });
  function flip(on) { var f = $('pcFront'), bk = $('pcBack'), c = $('petCard'); if (!f || !bk) return; c.classList.toggle('pc-flipped', on); bk.hidden = !on; f.style.visibility = on ? 'hidden' : ''; $('pcFlip').setAttribute('aria-pressed', String(on)); }
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest; if (!t) return; if (e.target.closest('#pcFlip')) flip(true); else if (e.target.closest('#pcFlip2')) flip(false); });
  var n = 0; (function tick() { n++; try { paint(); tokPaint(); } catch (e) { } setTimeout(tick, n < 60 ? 500 : 3000); })();
  window.V2PetCard = { paint: function () { last = ''; paint(); tokPaint(true); } };
})();
