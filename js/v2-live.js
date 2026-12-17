/* XCPETS live activity ("what just happened"), live.html. Owner Nov 1 2026 12:23 AM CT [pt2539u]: "Yeah build one".
 * DISPLAY ONLY: reads the replayed world (w.log, pets, zombies) after V2Mock.boot; never touches rules, tags, burns, costs or the replay.
 * No wallet needed. Newest first: hatches, feeds, stage-ups, starvation, zombies, seances and raises, Gods and the Mythic God loop,
 * gear rolls, gifts and swaps, grants and 1-of-1 arrivals. Each row: time (CT), block, the pet's sprite, one plain line, a link to its pet page.
 * Stage-ups and starvation have no log line of their own: stage-ups are worked out by walking each fed pet's care back meal by meal
 * (V2Rules.mealFor / petThresholds, the same numbers the replay used), starvation from each dead pet's death block.
 * Block times: the game's Counterparty read cache first (node.xcpets.fun/v2, the config's read list), then the public Core nodes
 * (api.counterparty.io:4000, api.unspendablelabs.com:4000), cached per browser; until a block's time is read it shows an estimate (~, 10 minutes
 * a block). Never api.xcp.fun.
 * Tap a row to replay its pixel animation (js/v2-life-anim.js, js/v2-cem-anim.js, js/v2-mg-anim.js, loaded on the first tap). */
(function (root) {
  'use strict';
  var WINDOW = 2016, PAGE = 60, NOPE = /crown|frame|fire|flame|aura/i;
  var CORE = ['https://node.xcpets.fun/v2', 'https://api.counterparty.io:4000/v2', 'https://api.unspendablelabs.com:4000/v2'];
  /* Dec 13 2026 (site tour: every Live filter that showed older rows logged "blocked by CORS policy" for api.counterparty.io:4000/v2/blocks/N,
   * then api.unspendablelabs.com): the page asked the public Core nodes straight away, up to 80 block reads at once, and their refusals carry
   * no CORS header. Block times now come from the read list every other page uses (rjs/config.js read: the game's HTTPS read cache first,
   * then the two public nodes), and at most about three reads a second, well under the cache's ~80 per 10 s for one visitor. */
  function readBases() { var C = (typeof window !== 'undefined' && window.XCPETS_CONFIG) || {}, list = C.read && C.read.length ? C.read : CORE, seen = {};
    return list.map(function (u) { u = String(u || '').replace(/\/+$/, ''); if (!u || /xcp\.fun/i.test(u)) return ''; return /\/v2$/.test(u) ? u : u + '/v2'; }).filter(function (u) { if (!u || seen[u]) return false; seen[u] = 1; return true; }); }

  /* ---------------- events (pure: also run by tools/live-activity-test.js in node) ---------------- */
  function nums(s) { return (String(s || '').match(/#(\d+)/g) || []).map(function (x) { return +x.slice(1); }); }
  function range(msg) { var m = /#(\d+)-#(\d+)/.exec(msg || ''); if (!m) return []; var a = +m[1], b = +m[2], o = []; for (var i = a; i <= b && o.length < 5000; i++) o.push(i); return o; }
  function tierOf(p) { return p ? (p.tier | 0) : 0; }
  function best(w, ids) { var by = w.byId || {}, L = ids.map(function (i) { return by[i]; }).filter(Boolean); L.sort(function (a, b) { return tierOf(b) - tierOf(a) || a.id - b.id; }); return L; }
  function tierCounts(V, L) { var c = {}; L.forEach(function (p) { var t = tierOf(p); if (t >= 2) c[t] = (c[t] || 0) + 1; }); var lab = (V && V.TIER_LABELS) || ['Common', 'Uncommon', 'Rare', 'Legendary'];
    return [3, 2].filter(function (t) { return c[t]; }).map(function (t) { return c[t] + ' ' + lab[t]; }).join(', '); }
  function fmtN(n) { return Number(n || 0).toLocaleString('en-US'); }
  function itemOf(msg) { var m = /: ([^:·]+?\([A-Za-z ]+\))/.exec(msg || ''); return m ? m[1].trim().replace(/^free roll /, '') : ''; }

  /* a rare hatch as the server sees it (no renderer there): hydrate() swaps in V2Render.rareInfo on the page */
  function rareMark(p) { var r = p && ((p.art && p.art.rareHatch) || p.rareHatch); return r && r.version === 1 && r.kind ? { kind: String(r.kind), mark: 1 } : null; }
  function rareWords(i) { return !i || !i.name ? ' hatched from a rare egg!' : ' hatched from ' + (i.legend ? 'a Legend egg: ' + i.name + '!' : 'a weird egg: ' + String(i.label || i.name).replace(/^Weird · /, '').toLowerCase() + '!'); }
  /* page side: word {rare} pieces and refresh e.rare / e.icon from the pet the page holds (published lists carry only the kind) */
  function hydrate(e, w) { if (!e || e._h) return e; e._h = 1; var RI = root.V2Render && root.V2Render.rareInfo, by = (w && w.byId) || {};
    if (e.rare && RI && e.pet != null && by[e.pet]) { var i = RI(by[e.pet]); if (i) { e.rare = i; if (i.icon) e.icon = i.icon; } }
    e.t = e.t.map(function (x) { if (!x || x.rare == null) return x; var p = by[x.rare], i = RI && p ? RI(p) : null; return rareWords(i || (e.pet === x.rare && e.rare && e.rare.name ? e.rare : null)); });
    if (root.XcpSlots && e._srv) e.t = e.t.map(function (s) { return typeof s === 'string' ? root.XcpSlots.text(s) : s; });
    return e; }
  /* stage-ups: a pet's care replayed meal by meal from its hatch (V2Rules.mealFor / petThresholds, the replay's own numbers). A pet whose
   * replayed care does not land exactly on its care now (a zombie, a God, anything else that moved its care) gets no stage-up rows. */
  function stageUps(V, w, feeds, from) { var out = {}, by = w.byId || {};
    Object.keys(feeds).forEach(function (id) { var p = by[id], F = feeds[id]; if (!p || p.community || p.zombie || p.resurrected || p.mythicGod || p.ascended || p.care == null) return;
      var starts = [0, 69], hit = null;
      try { var th0 = V.petThresholds(w, p, F[0].block); starts = [0, (th0.meal || th0)[1]]; } catch (e) {}
      for (var s = 0; s < starts.length && !hit; s++) { var c = starts[s], ups = [], ok = true;
        for (var i = 0; i < F.length; i++) { var b = F[i].block, th, m; try { th = V.petThresholds(w, p, b); m = V.mealFor(c, p.species, b, th); } catch (e) { ok = false; break; }
          var disp = Array.isArray(th) ? th : (th.stage || th), s0 = V.stageFor(c, disp); c += m || 0; var s1 = V.stageFor(c, disp);
          if (s1 > s0 && s1 >= 2 && b >= from) ups.push({ tx: F[i].tx, block: b, to: s1 }); }
        if (ok && c === p.care) hit = ups; }
      if (hit) hit.forEach(function (u) { out[u.tx + ':' + id] = u.to; }); });
    return out; }
  function events(w, V, opt) { opt = opt || {}; var tip = w.tip || 0, from = tip - (opt.window || WINDOW), by = w.byId || {}, out = [], log = w.log || [];
    function P(id) { return by[id]; }
    function add(e) { if (e.block == null || e.block < from || e.block > tip) return; if (root.XcpSlots && e.t) e.t = e.t.map(function (s) { return typeof s === 'string' ? root.XcpSlots.text(s) : s; }); out.push(e); } /* slot-names: Drip shows as Cape */
    var feeds = {}, fedIn = {};
    log.forEach(function (l) { if (l.kind !== 'feed' || l.block == null) return; var ids = l.petIds || (l.petId != null ? [l.petId] : []); ids.forEach(function (id) { (feeds[id] = feeds[id] || []).push(l); if (l.block >= from) fedIn[id] = 1; }); });
    Object.keys(feeds).forEach(function (id) { if (!fedIn[id]) delete feeds[id]; });
    var UP = stageUps(V, w, feeds, from);
    for (var i = log.length - 1; i >= 0; i--) { var l = log[i], b = l.block; if (b == null) continue; if (b < from) break; var k = l.kind, m, ids, p = P(l.petId);
      try {
        if (k === 'hatch') {
          if (/^XCPETS:/.test(l.tx || '') || /: egg #\d+/.test(l.msg || '')) { var ap = P(l.petId) || P(nums(l.msg)[0]); if (!ap) continue;
            var title = (ap.supreme && ap.supreme.title) || (ap.contest && ap.contest.title) || (ap.burnLord ? 'Burn Lord ' + ap.burnLord.n + ' of ' + ap.burnLord.of : '');
            add({ block: b, tx: l.tx, cat: 'birth', icon: '🌟', pet: ap.id, t: [title ? title + ': ' : '', { pet: ap.id }, ' arrived as an egg' + (ap.supreme || ap.contest ? ' (1 of 1)' : '')],
              anim: { lib: 'life', ev: { kind: 'arrival', ids: [ap.id], n: 1, ed: ap.burnLord ? 'BURN LORD ' + ap.burnLord.n + '/' + ap.burnLord.of : '1 OF 1!', title: title, gear: [], ng: 0, egg: true, block: b } } }); continue; }
          ids = /#\d+-#\d+/.test(l.msg || '') ? range(l.msg) : [l.petId || nums(l.msg)[0]]; var L = best(w, ids); if (!L.length) continue; var top = L[0], tc = tierCounts(V, L), elec = /Electric/.test(l.msg || ''), ark = /Stentorian/.test(l.msg || '');
          var tl = ((V && V.TIER_LABELS) || [])[tierOf(top)] || '', spl = V && V.petSpeciesLabel ? V.petSpeciesLabel(top) : top.species;
          /* rare-discover-1107: Legend / weird hatches (art.rareHatch, via V2Render.rareInfo) get a highlighted row and their own reveal; same share key as before */
          /* live-feed-1128: the rare line is a {rare} piece that hydrate() words from the pet (V2Render.rareInfo), so the server can
           * work out the list without the renderer and a page words it the same way */
          var RI = opt.rareInfo || (root.V2Render && root.V2Render.rareInfo) || rareMark, rares = L.filter(function (q) { return RI(q); }).slice(0, 12), ti = RI(top);
          if (ti && L.length === 1) { add({ block: b, tx: l.tx, cat: 'birth', icon: ti.icon || '🌀', pet: top.id, hot: true, rare: ti, ids: ids, t: [{ pet: top.id }, { rare: top.id }],
            anim: { lib: 'life', ev: { kind: 'rare', ids: [top.id], n: 1 } } }); continue; }
          rares.forEach(function (q) { if (q === top) return; var qi = RI(q); add({ block: b, tx: l.tx, cat: 'birth', icon: qi.icon || '🌀', pet: q.id, hot: true, rare: qi, ids: [q.id], t: [{ pet: q.id }, { rare: q.id }, (ark ? ' (in a Stentorian Shriek Ark)' : elec ? ' (in an Electric Egg case)' : ' (in a pack of ' + L.length + ')')],
            anim: { lib: 'life', ev: { kind: 'rare', ids: [q.id], n: 1 } } }); });
          add({ block: b, tx: l.tx, cat: 'birth', icon: tierOf(top) >= 3 ? '🌟' : tierOf(top) >= 2 ? '✨' : '🐣', pet: top.id, hot: tierOf(top) >= 2, ids: ids, rare: ti || null,
            t: L.length === 1 ? [{ pet: top.id }, ' hatched: a ' + tl + ' ' + spl] : [(ark ? 'A Stentorian Shriek Ark' : elec ? 'An Electric Egg case' : 'A pack of ' + L.length + ' eggs') + ' hatched' + (tc ? ' (' + tc + ')' : '') + '. Best: ', { pet: top.id }, ', ' + tl + ' ' + spl],
            anim: { lib: 'life', ev: { kind: L.length > 5 ? 'hatch-bulk' : 'hatch', ids: L.slice(0, 5).map(function (q) { return q.id; }), n: L.length } } }); continue; }
        if (k === 'breed') { ids = nums(l.msg); var kid = P(l.petId); if (!kid) continue; var rug = /^Rug Me/.test(l.msg || ''), par = kid.parents || [], tw = kid.twinOf && P(kid.twinOf);
          add({ block: b, tx: l.tx, cat: 'birth', icon: '🥚', pet: kid.id, t: rug ? ['Rug Me match: ', { pet: kid.id }, ' was laid'] : par.length === 2 ? [{ pet: par[0] }, ' and ', { pet: par[1] }, ' bred ', { pet: kid.id }].concat(tw ? [' and a twin, ', { pet: tw.id }] : []) : [{ pet: kid.id }, ' was bred'],
            anim: { lib: 'life', ev: { kind: 'hatch', ids: [kid.id].concat(tw ? [tw.id] : []), n: tw ? 2 : 1 } } }); continue; }
        if (k === 'feed') { ids = l.petIds || (l.petId != null ? [l.petId] : []); if (!ids.length) continue;
          add({ block: b, tx: l.tx, cat: 'feed', icon: '🍖', pet: ids[0], ids: ids, t: ids.length === 1 ? [{ pet: ids[0] }, ' was fed'] : [ids.length + ' pets were fed in one burn, from ', { pet: ids[0] }],
            anim: { lib: 'life', ev: { kind: 'feed', ids: ids.slice(0, 5), n: ids.length } } });
          ids.forEach(function (id) { var s1 = UP[l.tx + ':' + id]; if (s1) { var nm5 = s1 >= 5;
              add({ block: b, tx: l.tx, cat: nm5 ? 'mythic' : 'stage', icon: nm5 ? '🌕' : '⬆️', pet: id, hot: nm5, t: nm5 ? [{ pet: id }, ' reached Mythic and never starves now'] : [{ pet: id }, ' grew to ' + (((V && V.STAGE_NAMES) || [])[s1] || 'stage ' + s1)],
                anim: { lib: 'life', ev: nm5 ? { kind: 'mythic', ids: [id], n: 1 } : { kind: 'stage', ids: [id], to: Math.min(4, s1), n: 1 } } }); } }); continue; }
        if (k === 'raise') { if (!p) continue; m = /\(([\d.]+) times its death power\)/.exec(l.msg || ''); var mgz = !!p.mgDead;
          add({ block: b, tx: l.tx, cat: 'death', icon: mgz ? '💜' : '🧟', pet: p.id, t: [{ pet: p.id }, mgz ? ' rose from its violet grave as a Mythic zombie' : ' rose as a zombie' + (m ? ' (' + m[1] + ' times its death power)' : '')], anim: { lib: 'cem', ev: { kind: mgz ? 'mgraise' : 'raise', id: p.id, block: b } } }); continue; }
        if (k === 'zfeed') { if (!p) continue; m = /\((#[\d, #]+)\)/.exec(l.msg || ''); ids = m ? nums(m[1]) : [];
          add({ block: b, tx: l.tx, cat: 'death', icon: '🧟', pet: p.id, t: ['Zombie ', { pet: p.id }, ' ate ' + (ids.length === 1 ? '' : ids.length + ' pets: ')].concat(ids.slice(0, 3).reduce(function (a, id, j) { return a.concat(j ? [', '] : [], [{ pet: id }]); }, [])).concat(ids.length > 3 ? [' and ' + (ids.length - 3) + ' more'] : []),
            anim: { lib: 'cem', ev: { kind: 'zmeal', id: p.id, victims: ids, block: b } } }); continue; }
        if (k === 'crumble' && l.gone) { add({ block: b, tx: l.tx, cat: 'death', icon: '💨', t: ['Zombie #' + l.petId + (l.name ? ' ' + l.name : '') + ' went unfed and crumbled to dust: gone forever'] }); continue; } /* crumble = gone forever (rules ACTIVATE_CRUMBLE_GONE_BLOCK): the pet has left the world, so no pet link or animation */
        if (k === 'crumble') { if (!p) continue; add({ block: b, tx: l.tx, cat: 'death', icon: '🪦', pet: p.id, t: ['Zombie ', { pet: p.id }, ' went unfed and crumbled back into its grave'], anim: { lib: 'cem', ev: { kind: 'crumble', id: p.id, block: b } } }); continue; }
        if (k === 'hunt') { ids = nums(l.msg); var won = /laid to rest/.test(l.msg || ''); if (ids.length < 2) continue;
          add({ block: b, tx: l.tx, cat: 'death', icon: won ? '🏹' : '🤕', pet: ids[1], t: won ? [{ pet: ids[0] }, ' hunted zombie ', { pet: ids[1] }, ' and laid it to rest'] : [{ pet: ids[0] }, ' lost a hunt on zombie ', { pet: ids[1] }, ' (a black eye, nothing else)'],
            anim: won ? { lib: 'cem', ev: { kind: 'hunted', id: ids[1], block: b } } : { lib: 'life', ev: { kind: 'hunt-lost', ids: [ids[0], ids[1]], n: 1 } } }); continue; }
        if (k === 'rpl') { if (!p) continue; m = /pledged (\d+)/.exec(l.msg || ''); var pts = /\((\d+) points\)/.exec(l.msg || '');
          add({ block: b, tx: l.tx, cat: 'death', icon: '🕯️', pet: p.id, t: ['Seance: ' + (m ? m[1] : 'more') + ' pledged to the Resurrection of ', { pet: p.id }, pts ? ' (' + pts[1] + ' points)' : ''], anim: { lib: 'cem', ev: { kind: 'pledge', id: p.id, victims: [], pts1: pts ? +pts[1] : 0, block: b } } }); continue; }
        if (k === 'pledge') { if (!p) continue; m = /closes at block (\d+)/.exec(l.msg || '');
          add({ block: b, tx: l.tx, cat: 'death', icon: '🕯️', pet: p.id, t: ['A pledge to the Resurrection altar on ', { pet: p.id }], anim: { lib: 'life', ev: { kind: 'altar', ids: [p.id], np: 0, ng: 0, gear: [], n: 1, closes: m ? +m[1] : null } } }); continue; }
        if (k === 'resurrect') { if (!p) continue; m = /roll (\d+), needed under (\d+)/.exec(l.msg || ''); var ok = /ALIVE again/.test(l.msg || '');
          add({ block: b, tx: l.tx, cat: ok ? 'god' : 'death', icon: ok ? '😇' : '💨', pet: p.id, hot: ok, t: ok ? [{ pet: p.id }, ' is ALIVE again as a God' + (m ? ' (rolled ' + m[1] + ', needed under ' + m[2] + ')' : '')] : [{ pet: p.id }, ': the Resurrection failed and it turned to dust' + (m ? ' (rolled ' + m[1] + ', needed under ' + m[2] + ')' : '')],
            anim: ok ? { lib: 'life', ev: { kind: 'god', ids: [p.id], n: 1 } } : { lib: 'cem', ev: { kind: p.mgDead ? 'mgrise-fail' : 'resurrect-fail', id: p.id, roll: m ? +m[1] : 0, need: m ? +m[2] : 0, block: b } } }); continue; }
        if (k === 'unleash') { if (!p) continue; m = /at block (\d+)/.exec(l.msg || '');
          add({ block: b, tx: l.tx, cat: 'god', icon: '🩸', pet: p.id, hot: true, t: ['Zombie ', { pet: p.id }, ' was UNLEASHED: it eats one of its owner\u2019s Mythics' + (m ? ' at block ' + Number(m[1]).toLocaleString('en-US') : '')], anim: { lib: 'cem', ev: { kind: 'unleash', id: p.id, mealAt: m ? +m[1] : null, block: b } } }); continue; }
        if (k === 'mgmeal') { if (!p) continue;
          add({ block: b, tx: l.tx, cat: 'god', icon: '🌙', pet: p.id, hot: true, t: ['Zombie ', { pet: p.id }, ' ate the Mythic ', { pet: l.mythic }, ' and is Mythic-fed now'], anim: { lib: 'cem', ev: { kind: 'mgmeal', id: p.id, victims: [l.mythic], block: b } } }); continue; }
        if (k === 'mgcancel') { if (!p) continue; add({ block: b, tx: l.tx, cat: 'god', icon: '🛡️', pet: p.id, t: ['The unleash of ', { pet: p.id }, ' was called off. Nothing was eaten'], anim: { lib: 'cem', ev: { kind: 'mgcancel', id: p.id, victims: [], block: b } } }); continue; }
        if (k === 'mgseat') { if (!p) continue; add({ block: b, tx: l.tx, cat: 'god', icon: '👑', pet: p.id, hot: true, t: [{ pet: p.id }, ' took Seat ' + (l.seat || '?') + ' of 21 in the Pantheon (the one-seat-per-wallet rule is gone)'] }); continue; }
        if (k === 'mgrise') { if (!p) continue; m = /roll (\d+), needed under (\d+)/.exec(l.msg || '');
          add({ block: b, tx: l.tx, cat: 'god', icon: '🌕', pet: p.id, hot: true, t: [{ pet: p.id }, l.seat ? ' rose as a MYTHIC GOD: seat ' + l.seat + ' of 21 in the Pantheon' : ' rose as a MYTHIC GOD with no seat' + (/one seat per wallet/.test(l.msg || '') ? ' (its wallet already holds one)' : /are taken/.test(l.msg || '') ? ' (all 21 are taken)' : '')], anim: { lib: 'cem', ev: { kind: 'mgrise-win', id: p.id, seat: l.seat || 0, roll: m ? +m[1] : 0, need: m ? +m[2] : 0, block: b } } }); continue; }
        if (k === 'roll' || (k === 'token' && l.gid)) { if (l.spins && l.spins.length) { var sp = l.spins.length;
            add({ block: b, tx: l.tx, cat: 'gear', icon: '🎡', pet: l.petId, t: [sp + ' saved Pepe Wheel spin' + (sp === 1 ? ' was' : 's were') + ' used: ' + sp + ' new gear piece' + (sp === 1 ? '' : 's') + ', the first on ', { pet: l.petId }] }); continue; }
          if (!p) continue; var it = itemOf(l.msg), G = l.gid && w.items && w.items[l.gid], wheel = /^Pepe Wheel/.test(l.msg || ''), tok = k === 'token';
          add({ block: b, tx: l.tx, cat: 'gear', icon: wheel ? '🎡' : tok ? '🎁' : '🎲', pet: p.id, t: wheel ? ['The Pepe Wheel picked ', { pet: p.id }, it ? ': ' + it : ''] : tok ? [{ pet: p.id }, ' found a roll token' + (it ? ': ' + it : '')] : [{ pet: p.id }, (l.free ? ' got a free roll' : ' rolled gear') + (it ? ': ' + it : '')],
            anim: G && G.item && !NOPE.test(G.item) ? { lib: 'life', ev: { kind: 'gear', ids: [p.id], n: 1, item: G.item, label: it || 'a new piece', tier: G.legendary ? 3 : (G.tier | 0), slot: G.slot || '', bag: G.bag != null } } : null }); continue; }
        if (k === 'croll') { add({ block: b, tx: l.tx, cat: 'gear', icon: '🎲', t: ['Community roll: the community pet got ' + (/got (.+)$/.exec(l.msg || '') || [, 'a new piece'])[1]] }); continue; }
        if (k === 'founder') { add({ block: b, tx: l.tx, cat: 'gear', icon: '📦', t: ['A Founder kit grant landed: five gold pieces and 36 free rolls'], anim: { lib: 'life', ev: { kind: 'grant', src: 'founder', label: 'Founder kit', items: ['golden-sword', 'gold', 'goldcape', 'v2-gold-aviators'], n: 4, rolls: 36, free: true, block: b } } }); continue; }
        if (k === 'grant') { m = /(\d+) addresses/.exec(l.msg || ''); var fl = /Kekistan flag/.test(l.msg || '');
          add({ block: b, tx: l.tx, cat: 'gear', icon: fl ? '🚩' : '📦', t: [fl ? 'Kekistan flag grant: ' + (m ? m[1] + ' players' : 'players') + ' with a living pet got one flag each' : 'A grant landed'], anim: fl ? { lib: 'life', ev: { kind: 'grant', src: 'ft-flag-grant', label: 'Kekistan flag', items: ['ft-kek-flag'], n: 1, rolls: 0, free: false, block: b } } : null }); continue; }
        if (k === 'fightDone') { ids = nums(l.msg).filter(function (x) { return by[x]; }); m = /took (.+)$/.exec(l.msg || ''); if (ids.length < 2) continue;
          add({ block: b, tx: l.tx, cat: m ? 'gear' : 'other', icon: '⚔️', pet: ids[0], t: [{ pet: ids[0] }, ' beat ', { pet: ids[1] }, ' in a fight' + (m ? ' and took ' + m[1] : '')] }); continue; }
        if (k === 'gift') { ids = l.petIds || [l.petId]; add({ block: b, tx: l.tx, cat: 'other', icon: '🎁', pet: ids[0], t: ids.length === 1 ? [{ pet: ids[0] }, ' was gifted to a new owner'] : [ids.length + ' pets were gifted, from ', { pet: ids[0] }], anim: { lib: 'life', ev: { kind: 'gift-out', ids: ids.slice(0, 1), n: 1, amt: '', who: '' } } }); continue; }
        if (k === 'swap') { ids = l.petIds || []; if (ids.length < 2) continue; add({ block: b, tx: l.tx, cat: 'other', icon: '🔁', pet: ids[0], t: [{ pet: ids[0] }, ' and ', { pet: ids[1] }, ' swapped owners'], anim: { lib: 'life', ev: { kind: 'swap', ids: ids.slice(0, 2), n: 1, swap: 1 } } }); continue; }
        /* live-feed-1128: the newer places (Daily Loot, welcome gift, Meat Grinder, Pool Dip, Pantheon seat battles, Gear Forge) */
        if (k === 'loot') { var lw = /: (.+?)(?: #\d+| = | \+ |$)/.exec(l.msg || ''), ch = l.chest ? (l.chest === 'gold' ? ' Gold Chest' : ' Lucky Chest') : ' chest', big = l.prize === 'golden' || l.prize === 'lucky' || !!l.chest;
          add({ block: b, tx: l.tx, cat: p ? 'birth' : 'other', icon: big ? '🧰' : '🎁', pet: p ? p.id : undefined, hot: big, t: p ? ['A Daily Loot' + ch + ' gave ', { pet: p.id }, ' (' + (lw ? lw[1] : 'an egg') + (l.streak > 1 ? ', day ' + l.streak + ' of a streak' : '') + ')'] : ['A Daily Loot' + ch + ' gave ' + (lw ? lw[1] : 'a prize') + (l.streak > 1 ? ' (day ' + l.streak + ' of a streak)' : '')],
            anim: p ? { lib: 'life', ev: { kind: 'hatch', ids: [p.id], n: 1 } } : null }); continue; }
        if (k === 'welcome') { ids = (l.eggs || []).filter(function (x) { return by[x]; }); var wb = best(w, ids)[0];
          add({ block: b, tx: l.tx, cat: 'birth', icon: '🎁', pet: wb ? wb.id : undefined, hot: true, ids: ids, t: wb ? ['A new keeper opened their welcome gift: ' + ids.length + ' eggs and ' + (l.meals || 3) + ' meals. Best egg: ', { pet: wb.id }] : ['A new keeper opened their welcome gift'],
            anim: ids.length ? { lib: 'life', ev: { kind: 'hatch', ids: ids.slice(0, 5), n: ids.length } } : null }); continue; }
        if (k === 'grind') { ids = l.petIds || []; var gn = (l.newPets || []).filter(function (x) { return by[x]; });
          add({ block: b, tx: l.tx, cat: gn.length ? 'birth' : 'other', icon: l.golden ? '🌭' : '🥩', pet: gn[0], hot: !!l.golden, ids: ids,
            t: ['The Meat Grinder ground ' + fmtN(ids.length) + ' pet' + (ids.length === 1 ? '' : 's') + ' into ' + fmtN(l.meat || 0) + ' meat' + (l.spins ? ', +' + l.spins + ' spin' + (l.spins === 1 ? '' : 's') : '')].concat(gn.length ? [l.golden ? ' and out popped a GOLDEN SAUSAGE: ' : ' and out popped ', { pet: gn[0] }].concat(gn.length > 1 ? [' and ' + (gn.length - 1) + ' more'] : []) : []) }); continue; }
        if (k === 'dip') { if (!p) continue; add({ block: b, tx: l.tx, cat: 'other', icon: '🏊', pet: p.id, t: [{ pet: p.id }, ' cannonballed into Gooby\u2019s pool (breed cooldown cut' + (l.dip && l.dip.cut ? ' by ' + fmtN(l.dip.cut) + ' blocks' : '') + ')'] }); continue; }
        if (k === 'throne') { ids = nums(l.msg).filter(function (x) { return by[x]; }); var held = /held its throne/.test(l.msg || ''), seat = l.seat || '?';
          if (!ids.length) continue;
          add({ block: b, tx: l.tx, cat: 'god', icon: held ? '🛡️' : '👑', pet: ids[0], hot: true, t: held ? [{ pet: ids[0] }, ' held Seat ' + seat + ' of the Pantheon against '].concat(ids[1] ? [{ pet: ids[1] }] : ['a challenger']) : [{ pet: ids[0] }, ' won a seat battle and took Seat ' + seat + ' of the Pantheon'].concat(ids[1] ? [' from ', { pet: ids[1] }, ', now a Fallen God'] : []) }); continue; }
        if (k === 'gearup') { ids = l.petIds || []; if (!ids.length || !by[ids[0]]) continue; add({ block: b, tx: l.tx, cat: 'gear', icon: '🛠️', pet: ids[0], ids: ids, t: ids.length === 1 ? [{ pet: ids[0] }, ' geared up: ' + (l.n || 0) + ' piece' + (l.n === 1 ? '' : 's') + (l.gain ? ' (+' + l.gain + ' per hit)' : '')] : [fmtN(ids.length) + ' pets geared up at the Gear Forge (' + (l.n || 0) + ' pieces), starting with ', { pet: ids[0] }] }); continue; }
        if (k === 'wear') { if (!p) continue; m = /put on (.+)$/.exec(l.msg || ''); add({ block: b, tx: l.tx, cat: 'gear', icon: '👗', pet: p.id, t: [{ pet: p.id }, ' put on ' + (m ? m[1] : 'new gear')] }); continue; }
        if (k === 'smash') { add({ block: b, tx: l.tx, cat: 'gear', icon: '🔨', t: ['A keeper smashed ' + fmtN(l.n || 0) + ' spare piece' + (l.n === 1 ? '' : 's') + ' into ' + fmtN(l.dust || 0) + ' Gear Dust'] }); continue; }
        if (k === 'fuse') { var FG = l.gid && w.items && w.items[l.gid]; add({ block: b, tx: l.tx, cat: 'gear', icon: '⚗️', pet: FG && FG.on != null && by[FG.on] ? FG.on : undefined, hot: !!(FG && (FG.legendary || FG.tier >= 3)), t: ['A keeper fused spare gear into ' + (l.n || 1) + ' better piece' + (l.n > 1 ? 's' : '') + (FG && FG.label ? ': ' + FG.label : '')] }); continue; }
        /* place audit (Dec 3 2026): raid hits and kills, pet tokens (Proof Parade) had no row */
        if (k === 'raid') { var rkill = /KILLING BLOW|defeated|is beaten/.test(l.msg || ''), rhit = /^#(\d+) hit (.+?) for ([\d,]+)/.exec(l.msg || ''), rcrit = /MEGA CRIT|CRIT/.exec(l.msg || '');
          if (rhit) { if (!by[+rhit[1]]) continue; add({ block: b, tx: l.tx, cat: 'raid', icon: rcrit ? '💥' : '⚔️', pet: +rhit[1], hot: !!rcrit || rkill, t: [{ pet: +rhit[1] }, ' hit ' + rhit[2] + ' for ' + rhit[3] + (rcrit ? ' (' + rcrit[0] + '!)' : '') + (rkill ? ' and landed the KILLING BLOW' : '')] }); continue; }
          if (/^Raid \d+: .+ defeated/.test(l.msg || '') || /is beaten/.test(l.msg || '') || /KILLING BLOW/.test(l.msg || '')) { add({ block: b, tx: l.tx + ':' + (l.msg || '').length, cat: 'raid', icon: '🏆', hot: true, t: [String(l.msg || '').replace(/ · top #[\d, #]+/, '').replace(/^a /, 'A ')] }); continue; }
          if (/is weakened/.test(l.msg || '')) { add({ block: b, tx: l.tx, cat: 'raid', icon: '🩹', t: [String(l.msg || '')] }); continue; }
          continue; }
        if (k === 'deed') { if (!p) continue; add({ block: b, tx: l.tx, cat: 'other', icon: '🪪', pet: p.id, t: [{ pet: p.id }, ' got its own pet token (Proof Parade)'] }); continue; }
        if (k === 'quest' && l.party && l.ids && l.ids.length > 1) { var qpa = /set off on (.+?)(?: \(|:)/.exec(l.msg || ''); ids = l.ids.filter(function (x) { return by[x]; }); if (!ids.length) continue;
          add({ block: b, tx: l.tx, cat: 'other', icon: '🧭', pet: ids[0], ids: ids, t: [l.ids.length + ' Mythics set off together on ' + (qpa ? qpa[1] : 'a quest') + ', led by ', { pet: ids[0] }] }); continue; }
        if (k === 'quest') { if (!p) continue; var qa = /set off on (.+?)(?: \(|:)/.exec(l.msg || ''), qb = /came home from (.+?): (.+)$/.exec(l.msg || '');
          add({ block: b, tx: l.tx, cat: 'other', icon: '🧭', pet: p.id, t: qb ? [{ pet: p.id }, ' came home from ' + qb[1] + ': ' + qb[2]] : [{ pet: p.id }, ' set off on ' + (qa ? qa[1] : 'a quest')] }); continue; }
      } catch (e) { if (root.console) console.warn('[live] event', k, e); }
    }
    /* starvation: one row per death block */
    var dead = {}; (w.pets || []).forEach(function (q) { if (!q || q.released || q.community || q.mgDead) return; var d = q.zFirstDeath || (q.deathBlock != null && q.deathBlock <= tip && (q.dead || q.zombie || q.zPast) ? q.deathBlock : null);
      if (d == null || d < from || d > tip) return; (dead[d] = dead[d] || []).push(q); });
    Object.keys(dead).forEach(function (d) { var L = dead[d].sort(function (a, b) { return tierOf(b) - tierOf(a) || a.id - b.id; }), n = L.length;
      add({ block: +d, tx: 'starve:' + d, cat: 'death', icon: '🪦', pet: L[0].id, dead: true, ids: L.map(function (q) { return q.id; }),
        t: n === 1 ? [{ pet: L[0].id }, ' starved (never fed in time)'] : [n.toLocaleString('en-US') + ' pets starved when the day turned over, including '].concat(L.slice(0, 2).reduce(function (a, q, j) { return a.concat(j ? [' and '] : [], [{ pet: q.id }]); }, [])),
        anim: { lib: 'life', ev: { kind: 'starve', ids: [L[0].id], n: 1, block: +d } } }); });
    var ORD = { death: 0, birth: 1, god: 2, raid: 2, mythic: 3, stage: 4, gear: 5, feed: 6, other: 7 };
    out.forEach(function (e, j) { e.j = j; });
    out.sort(function (a, b) { return b.block - a.block || (ORD[a.cat] - ORD[b.cat]) || a.j - b.j; });
    /* the same line twice in one block (two pledges to one altar, say) shows once, with a count */
    var key = function (e) { return e.block + '|' + e.cat + '|' + JSON.stringify(e.t); }, res = [], last = null;
    out.forEach(function (e) { var k2 = key(e); if (last && last.k === k2) { last.e.n = (last.e.n || 1) + 1; return; } last = { k: k2, e: e }; res.push(e); });
    res.forEach(function (e) { if (e.n > 1) e.t = e.t.concat([' (' + e.n + ' times in this block)']); });
    return res; }
  var FILTERS = { all: null, rare: { _rare: 1 }, births: { birth: 1 }, deaths: { death: 1 }, gods: { god: 1 }, raid: { raid: 1 }, gear: { gear: 1 } };
  /* live-roll (Dec 3 2026 place audit: on a phone ~4 rows a screen and a third of them feeds): under All, the feeds of one block become one
   * row, and so do its stage-ups ("31 pets were fed in 6 burns this block, including #X"). The single rows stay for the permalinks. Pure. */
  function rollUp(L) { var out = [], i = 0;
    while (i < L.length) { var e = L[i], j = i;
      if (e.cat === 'feed' || e.cat === 'stage') { while (j < L.length && L[j].block === e.block && L[j].cat === e.cat) j++;
        if (j - i >= 2) { var G = L.slice(i, j), all = [], seen = {}; G.forEach(function (x) { (x.ids || [x.pet]).forEach(function (id) { if (id != null && !seen[id]) { seen[id] = 1; all.push(id); } }); });
          var lead = G[0], n = all.length;
          out.push({ block: e.block, tx: 'roll:' + e.block + ':' + e.cat, cat: e.cat, icon: e.icon, pet: lead.pet, ids: all, _roll: G.length,
            t: e.cat === 'feed' ? [fmtN(n) + ' pets were fed in ' + G.length + ' burns this block, including ', { pet: lead.pet }] : [fmtN(n) + ' pets grew up this block, including ', { pet: lead.pet }, ' (' + String(lead.t[1] || '').trim() + ')'],
            anim: lead.anim ? { lib: lead.anim.lib, ev: Object.assign({}, lead.anim.ev, e.cat === 'feed' ? { ids: all.slice(0, 5), n: n } : {}) } : null });
          i = j; continue; } }
      out.push(e); i++; }
    return out; }
  /* live-feed-1128 (Jake: "it supposed to show whats happening"; Live showed "0 events"): pages paint from the published fast world,
   * whose log is empty and which holds only some pets, so events() found nothing. The world builder now runs events() on the full world
   * (tools/sync-server/split.js liveOf, view/p/99902.json) and publishes the list with the pets it names. forServer() is that step. */
  function petsNamed(e) { var o = []; function one(i) { if (i != null && o.indexOf(+i) < 0) o.push(+i); }
    one(e.pet); (e.t || []).forEach(function (x) { if (x && x.pet != null) one(x.pet); if (x && x.rare != null) one(x.rare); });
    var a = e.anim && e.anim.ev; if (a) { (a.ids || []).slice(0, 5).forEach(one); one(a.id); (a.victims || []).slice(0, 5).forEach(one); }
    return o; }
  function forServer(w, V) { var ev = events(w, V, { rareInfo: rareMark }), ids = {};
    ev.forEach(function (e) { delete e.j; e._srv = 1; if (e.ids && e.ids.length > 300) e.ids = e.ids.slice(0, 300); petsNamed(e).forEach(function (i) { ids[i] = 1; }); });
    return { tip: w.tip || 0, window: WINDOW, ev: ev, ids: Object.keys(ids).map(Number) }; }
  /* the page's list: the published events, plus the ones from blocks this page read after that world (its own log), each worded */
  var PUB = null;
  function feedList(w, V, opt) { var pub = (opt && opt.pub) || PUB, local;
    if (!pub || !w || !w._view) return events(w, V, opt).map(function (e) { return hydrate(e, w); });
    var top = Math.max(w.tip || 0, pub.tip || 0), lo = top - WINDOW;
    local = (w.log && w.log.length) ? events(w, V, opt).filter(function (e) { return e.block > pub.tip; }) : [];
    return local.concat(pub.ev.filter(function (e) { return e.block >= lo && e.block <= top; })).map(function (e) { return hydrate(e, w); }); }
  var API = { events: events, list: feedList, rollUp: rollUp, forServer: forServer, hydrate: hydrate, petsNamed: petsNamed, rareMark: rareMark, FILTERS: FILTERS, WINDOW: WINDOW,
    setPub: function (p) { PUB = p || null; }, pub: function () { return PUB; } };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  root.V2Live = API;
  if (typeof document === 'undefined') return;

  /* ---------------- page ---------------- */
  var M = root.V2Mock, R = root.V2Render, V = root.V2Rules, $ = function (id) { return document.getElementById(id); };
  var BUILD = (function () { try { var m = /[?&]v=([0-9a-f]{6,})/.exec((document.currentScript && document.currentScript.src) || ''); return m ? m[1] : ''; } catch (e) { return ''; } })();
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  var W = null, EV = [], shown = PAGE, filt = 'all', seenTx = null, firstDraw = true;
  try { var h0 = /[#&]f=(\w+)/.exec(location.hash || ''); if (h0 && FILTERS.hasOwnProperty(h0[1])) filt = h0[1]; } catch (e) {}
  /* ---- block times (CT) ---- */
  var BT_KEY = 'xcpets-live-bt', BT = (function () { try { return JSON.parse(localStorage.getItem(BT_KEY)) || {}; } catch (e) { return {}; } })(), btBusy = {}, btQ = [], btRun = 0, btDirty = false;
  function btSave() { if (!btDirty) return; btDirty = false; try { var ks = Object.keys(BT).map(Number).sort(function (a, b) { return b - a; }).slice(0, 3000), o = {}; ks.forEach(function (k) { o[k] = BT[k]; }); BT = o; localStorage.setItem(BT_KEY, JSON.stringify(o)); } catch (e) {} }
  var BASES = null, paceAt = 0;
  function pace() { var now = Date.now(), at = Math.max(now, paceAt); paceAt = at + 300; return new Promise(function (r) { setTimeout(r, at - now); }); }
  function getJson(path) { var i = 0, B = BASES || (BASES = readBases()); return pace().then(function () { return new Promise(function (res, rej) { (function next() { if (i >= B.length) return rej(new Error('core')); var u = B[i++] + path, ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); }, 8000);
      fetch(u, ac ? { signal: ac.signal } : {}).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then(function (v) { clearTimeout(t); res(v); }, function () { clearTimeout(t); next(); }); /* stalled body (Dec 7 2026): the limit runs until the body is read */ })(); }); }); }
  function btPump() { while (btRun < 4 && btQ.length) { var b = btQ.shift(); btRun++; getJson('/blocks/' + b).then(function (b) { return function (j) { var t = j && j.result && j.result.block_time; if (t) { BT[b] = t; btDirty = true; } }; }(b), function () {}).then(function (b) { return function () { btRun--; delete btBusy[b]; if (!btQ.length && !btRun) { btSave(); paintTimes(); } btPump(); }; }(b)); } }
  function needTime(b) { if (BT[b] || btBusy[b] || b > Math.max(W && W.tip || 0, PUB && PUB.tip || 0)) return; btBusy[b] = 1; btQ.push(b); }
  function nearest(b) { var best = null, bd = 1e9; for (var k in BT) { var d = Math.abs(k - b); if (d < bd) { bd = d; best = +k; } } return best; }
  function timeOf(b) { if (BT[b]) return { t: BT[b], est: false }; var n = nearest(b); if (n == null) return null; return { t: BT[n] + (b - n) * 600, est: true }; }
  var CT = (function () { try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return null; } })();
  function timeTxt(b) { var x = timeOf(b); if (!x) return ''; var d = new Date(x.t * 1000); return (x.est ? '~' : '') + (CT ? CT.format(d) : d.toISOString().slice(0, 16).replace('T', ' ')) + ' CT'; }
  function ago(b) { var x = timeOf(b); if (!x) return ''; var s = Math.max(0, Date.now() / 1000 - x.t); return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; }
  function paintTimes() { Array.prototype.forEach.call(document.querySelectorAll('.lv-time[data-b]'), function (el) { var b = +el.getAttribute('data-b'); el.textContent = timeTxt(b); el.title = ago(b); }); }
  /* ---- thumbnails: the pet's own sprite and its gear, minus crowns, frames, fire, flames and auras ---- */
  /* rare-discover-1107: a weird look's expanded 64 px scene, cropped to the pet and scaled to fill the 32 px row thumbnail (centred, not tiny and low) */
  function fitThumb(f) { var rs = f && f.rareScene; if (!rs || !rs.data || rs.width !== 64) return f; var d = rs.data, S = 64, b0 = [d[0], d[1], d[2]], x0 = S, y0 = S, x1 = -1, y1 = -1;
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { var j = (y * S + x) * 4; if (d[j + 3] && (Math.abs(d[j] - b0[0]) + Math.abs(d[j + 1] - b0[1]) + Math.abs(d[j + 2] - b0[2]) > 24)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) return f; var side = Math.max(x1 - x0 + 1, y1 - y0 + 1, 32) + 4, cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, sx = Math.round(cx - side / 2), sy = Math.round(cy - side / 2), out = new Uint8ClampedArray(4096);
    for (var ty = 0; ty < 32; ty++) for (var tx = 0; tx < 32; tx++) { var X = sx + Math.floor(tx * side / 32), Y = sy + Math.floor(ty * side / 32), o = (ty * 32 + tx) * 4;
      if (X < 0 || Y < 0 || X >= S || Y >= S) { out[o] = b0[0]; out[o + 1] = b0[1]; out[o + 2] = b0[2]; out[o + 3] = 255; continue; } var k = (Y * S + X) * 4; out[o] = d[k]; out[o + 1] = d[k + 1]; out[o + 2] = d[k + 2]; out[o + 3] = d[k + 3]; }
    return { width: 32, height: 32, data: out }; }
  function frames(p) { if (p && p.art && p.art.rareHatch) { try { var rf = R.petFrames(p, W); if (rf && rf.length) return rf.map(fitThumb); } catch (e) {} } /* rare-discover-1107: weird looks */ var ids = []; try { ids = (R.worn(W, p.id) || []).map(function (g) { return g.item; }).filter(function (it) { return it && !NOPE.test(it); }); } catch (e) {}
    try { var f = R.framesWith(p.art, p.stage, ids, []); if (f && f.length && f[0] && f[0].data) return f; } catch (e) {}
    return R.petFrames(p, W); }
  function thumbs(box) { Array.prototype.forEach.call(box.querySelectorAll('canvas.lv-cv[data-id]:not([data-done])'), function (c) { var p = W.byId[c.getAttribute('data-id')]; c.setAttribute('data-done', '1'); if (!p || !p.art) return; R.lazy(c, function () { return frames(p); }, true); }); }
  /* ---- rows ---- */
  function nm(id) { var p = W.byId[id]; return '#' + id + (p && p.name ? ' ' + p.name : ''); }
  function line(e) { return e.t.map(function (x) { return typeof x === 'string' ? esc(x) : x && x.pet != null ? '<a href="pet.html?id=' + x.pet + '">' + esc(nm(x.pet)) + '</a>' : ''; }).join(''); }
  /* ---- feed-share-1107 (owner Nov 7 2026 9:30 AM CT [pt3065u] "lets make the individual things in the live feed sharable"): display only.
   * Every row gets a stable permalink live.html?ev=BLOCK-TX12-CAT-PET (block, first 12 chars of the tx id, row type, pet id) that opens
   * straight to that event, spotlit with its sprite, and replays its animation. Share = native share sheet on phones, copy link elsewhere;
   * plus a Telegram share link. The share text is the row's own line, nothing more. */
  function evKey(e) { return e.block + '-' + String(e.tx || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 12) + '-' + e.cat + '-' + (e.pet != null ? e.pet : 'x'); }
  function evUrl(e) { return location.origin + location.pathname + '?ev=' + encodeURIComponent(evKey(e)); }
  function plain(e) { return line(e).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }
  function shareText(e) { return e.icon + ' ' + plain(e) + ' (XCPETS, block ' + fmt(e.block) + ')'; }
  function tgUrl(e) { return 'https://t.me/share/url?url=' + encodeURIComponent(evUrl(e)) + '&text=' + encodeURIComponent(shareText(e)); }
  var WANT = (function () { try { var m = /[?&]ev=([^&#]+)/.exec(location.search || '') || /#ev=([^&]+)/.exec(location.hash || ''); return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } })(), wantDone = false;
  function toast(msg) { var t = $('lvToast'); if (!t) { t = document.createElement('div'); t.id = 'lvToast'; t.className = 'lv-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(function () { t.classList.remove('on'); }, msg.length > 30 ? 6000 : 2200); }
  function copy(txt) { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt); return new Promise(function (res, rej) { try { var a = document.createElement('textarea'); a.value = txt; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); var ok = document.execCommand('copy'); a.remove(); ok ? res() : rej(); } catch (x) { rej(x); } }); }
  function share(e) { var url = evUrl(e), touch = root.matchMedia && root.matchMedia('(pointer:coarse)').matches;
    if (touch && navigator.share) { navigator.share({ title: 'XCPETS Live Feed', text: shareText(e), url: url }).catch(function () {}); return; }
    copy(url).then(function () { toast('🔗 Link copied!'); }, function () { toast('Copy this link: ' + url); }); }
  function shareBar(e, i) { return '<span class="lv-share"><button type="button" class="lv-sh" data-sh="' + i + '" aria-label="Share this event">🔗 Share</button><a class="lv-tg" href="' + esc(tgUrl(e)) + '" target="_blank" rel="noopener" aria-label="Share on Telegram">✈️ Telegram</a></span>'; }
  function spotlight(e, i) { var box = $('lvSpot'); if (!box) return; var p = e.pet != null && W.byId[e.pet];
    box.innerHTML = '<div class="lv-spot-in lv-' + e.cat + '"><span class="lv-spot-tag">★ SHARED EVENT ★</span>' + (e.rare ? '<span class="lv-rtag">' + esc(e.rare.banner + ' ' + e.rare.label) + '</span>' : '') +
      (p && p.art ? '<canvas class="lv-spot-cv' + (e.dead || (p.dead && !p.zombie) ? ' lv-dead' : '') + (p.zombie ? ' lv-zom' : '') + '" width="32" height="32" data-sid="' + p.id + '"></canvas>' : '<span class="lv-spot-ico" aria-hidden="true">' + e.icon + '</span>') +
      '<p class="lv-spot-txt"><span aria-hidden="true">' + e.icon + '</span> ' + line(e) + '</p><p class="lv-meta"><span class="lv-time" data-b="' + e.block + '">' + esc(timeTxt(e.block)) + '</span> · block ' + fmt(e.block) + ' · <span class="lv-cat">' + CAT[e.cat] + '</span></p>' +
      '<p class="lv-spot-btns">' + (e.anim ? '<button type="button" class="btn lv-spot-play" data-sp="' + i + '">▶ Play it</button> ' : '') + '<span class="lv-spot-dl"></span>' + shareBar(e, i) + ' <button type="button" class="btn ghost lv-spot-x">✕ Back to the feed</button></p></div>';
    if (e.anim) loadAnims().then(function () { var d = box.querySelector('.lv-spot-dl'); if (!d || !root.V2Clip || d.firstChild) return; /* download-clips-1107: the shared moment as a video, recorded on this device */
      d.appendChild(V2Clip.button(function () { var A = e.anim.lib === 'cem' ? root.V2CemAnim : root.V2LifeAnim; if (!A || !A.play) return Promise.reject(new Error('Animation not loaded')); if (A.busy && A.busy()) return Promise.reject(new Error('An animation is already playing'));
        var ended = false, r = A.play(Object.assign({ block: e.block }, e.anim.ev), { w: W, noQueue: true, noClip: true, done: function () { ended = true; } }); if (!r || !r.canvas) return Promise.reject(new Error('Nothing to record'));
        return V2Clip.record({ source: r.canvas, caption: e.icon + ' ' + plain(e), until: function () { return ended; }, tailMs: 200 }); }, { name: e.cat + '-' + e.block + '-' + (e.pet != null ? e.pet : '') })); });
    box.hidden = false; var c = box.querySelector('canvas[data-sid]'); if (c) { try { R.lazy(c, function () { return frames(p); }, true); } catch (x) {} } }
  function missing(k) { var box = $('lvSpot'); if (!box) return; var m = /^(\d+)-[^-]*-(\w+)-(\d+|x)$/.exec(k || ''), pid = m && m[3] !== 'x' ? +m[3] : null;
    box.innerHTML = '<div class="lv-spot-in"><span class="lv-spot-tag">★ SHARED EVENT ★</span><p class="lv-spot-txt">That event' + (m ? ' (block ' + fmt(+m[1]) + ')' : '') + ' is no longer in the last ' + Math.round(WINDOW / 144) + ' days of the feed' + (m && +m[1] > W.tip ? ', or its block is not read yet. Try again in a minute' : '') + '.</p><p class="lv-spot-btns">' + (pid != null && W.byId[pid] ? '<a class="btn" href="pet.html?id=' + pid + '">See ' + esc(nm(pid)) + ' →</a> ' : '') + '<button type="button" class="btn ghost lv-spot-x">✕ Back to the feed</button></p></div>'; box.hidden = false; }
  function openWanted() { if (!WANT || wantDone || !W) return; var i = -1; for (var j = 0; j < EV.length; j++) if (evKey(EV[j]) === WANT) { i = j; break; }
    if (i < 0) { if (+(/^\d+/.exec(WANT) || [0])[0] > W.tip) return; wantDone = true; missing(WANT); return; } wantDone = true; var e = EV[i];
    if (FILTERS[filt] && !fmatch(FILTERS[filt], e)) filt = 'all'; var L = list(), pos = L.indexOf(e); if (pos >= shown) shown = Math.ceil((pos + 1) / PAGE) * PAGE; draw(); spotlight(e, i);
    var li = document.querySelector('.lv-row[data-i="' + i + '"]'); if (li) li.classList.add('lv-linked');
    var sp = $('lvSpot'); if (sp && sp.scrollIntoView) sp.scrollIntoView({ block: 'start' }); if (e.anim) setTimeout(function () { play(e); }, 1200); }
  var CAT = { birth: 'Birth', feed: 'Feed', stage: 'Stage-up', mythic: 'Mythic', death: 'Death', god: 'God', raid: 'Raid', gear: 'Gear', other: 'Game' };
  function rowHtml(e, i) { var p = e.pet != null && W.byId[e.pet], fresh = seenTx && !seenTx[e.tx + ':' + e.cat + ':' + e.pet];
    return '<li class="lv-row lv-' + e.cat + (e.hot ? ' lv-hot' : '') + (e.rare ? ' lv-rare' + (e.rare.legend ? '' : ' lv-weird') : '') + (fresh ? ' lv-new' : '') + (e.anim ? ' lv-can' : '') + '" data-i="' + i + '"' + (e.anim ? ' tabindex="0" role="button" aria-label="Play the animation: ' + esc(line(e).replace(/<[^>]+>/g, '')) + '"' : '') + '>' +
      '<span class="lv-th">' + (p && p.art ? '<a href="pet.html?id=' + p.id + '" tabindex="-1" aria-hidden="true"><canvas class="lv-cv' + (e.dead || (p.dead && !p.zombie) ? ' lv-dead' : '') + (p.zombie ? ' lv-zom' : '') + '" width="32" height="32" data-id="' + p.id + '"></canvas></a>' : '<span class="lv-ico" aria-hidden="true">' + e.icon + '</span>') + '</span>' +
      '<span class="lv-body"><span class="lv-txt">' + (e.rare ? '<span class="lv-rtag">' + esc(e.rare.banner) + '</span>' : '') + '<span aria-hidden="true">' + e.icon + '</span> ' + line(e) + '</span>' +
      '<span class="lv-meta"><span class="lv-time" data-b="' + e.block + '">' + esc(timeTxt(e.block)) + '</span><span class="lv-sep"> · </span>block ' + fmt(e.block) + ' · <span class="lv-cat">' + CAT[e.cat] + '</span>' + (e.anim ? ' · <span class="lv-play">▶ replay</span>' : '') + (p ? ' · <a href="pet.html?id=' + p.id + '">pet →</a>' : '') + (e._roll ? '' : ' <button type="button" class="lv-sh lv-shi" data-sh="' + i + '" aria-label="Share this event" title="Share this event">🔗</button>') + '</span></span></li>'; }
  /* PENDING NOW (Arvik's idea, Nov 22 2026): everyone's unconfirmed XCPETS burns from the node mempool, at the top of the feed, until a block
   * confirms them. Display only: read from M.state().mempool (the same read-only list the battles box uses); never passed to the replay. */
  function pnum(n) { return n == null ? '' : '#' + n; }
  function pids(L) { L = L || []; return L.length === 1 ? pnum(L[0]) : L.length ? fmt(L.length) + ' pets' : 'pets'; }
  function pendWhat(t) { if (!t || !t.action) return 'a burn'; var a = t.action;
    if (a === 'hatch' || a === 'hatchwiz') return 'hatching an egg';
    if (a === 'pack') return 'hatching ' + fmt(t.n || 0) + ' eggs';
    if (a === 'zap') return 'opening an Electric Egg box (' + fmt(t.n || 0) + ' eggs)';
    if (a === 'feed' || a === 'froll') return 'feeding ' + pnum(t.petId);
    if (a === 'feedm' || a === 'feedl') return 'feeding ' + pids(t.ids);
    if (a === 'feedr' || a === 'feeda' || a === 'chores' || a === 'feedk' || a === 'feedp') return a === 'chores' ? 'doing the daily chores' : 'feeding their pets';
    if (a === 'cfeed') return 'feeding the community pet';
    if (a === 'breed') return 'breeding ' + pnum(t.a) + ' × ' + pnum(t.b);
    if (a === 'fight') return 'challenging ' + pnum(t.b) + ' with ' + pnum(t.a);
    if (a === 'accept') return 'accepting fight ' + t.fightId;
    if (a === 'rumble') return 'joining the rumble with ' + pnum(t.petId);
    if (a === 'raid') return 'hitting the raid boss with ' + pnum(t.petId);
    if (a === 'quest') return 'sending ' + pnum(t.petId) + ' on a quest';
    if (a === 'roll' || a === 'spin' || a === 'croll' || a === 'usespin' || a === 'usespint') return 'spinning the Pepe Wheel';
    if (a === 'wagmi' || a === 'wsign') return 'checking in (WAGMI)';
    if (a === 'deed') return 'tying ' + pnum(t.petId) + ' to a token';
    if (a === 'look' || a === 'aura' || a === 'rewear') return 'changing looks';
    if (a === 'hd' || a === 'release') return 'discarding pets';
    if (a === 'seance' || a === 'alt' || a === 'altg' || a === 'raise' || a === 'cemr') return 'at the Cemetery altar' + (t.grave != null ? ' (grave ' + pnum(t.grave) + ')' : '');
    if (a === 'zfeed' || a === 'rpl' || a === 'rplg' || a === 'resurrect' || a === 'unleash') return 'tending zombie ' + pnum(t.zombie);
    if (a === 'ad' || a === 'rug') return 'at Rug Me';
    return 'a burn'; }
  function pendAgo(ms) { if (!ms) return 'waiting for a block'; var m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return 'sent ' + (m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'); }
  function pendingNow() { var s = M.state ? M.state() : {}, conf = {}, seen = {}, out = [];
    (s.rows || []).forEach(function (r) { if (r && r.tx_hash) conf[r.tx_hash] = 1; });
    (s.mempool || []).forEach(function (x) { if (!x || !x.tx_hash || conf[x.tx_hash] || seen[x.tx_hash]) return; seen[x.tx_hash] = 1; var t = null; try { t = V.parseTag(x.tag); } catch (e) {} out.push({ x: x, t: t }); });
    return out.sort(function (a, b) { return (b.x.at || 0) - (a.x.at || 0); }); }
  function drawPending() { var box = $('lvPend'); if (!box) { var list = $('lvList'); if (!list || !list.parentNode) return; box = document.createElement('div'); box.id = 'lvPend'; box.className = 'lv-pend'; box.setAttribute('aria-live', 'polite'); list.parentNode.insertBefore(box, list); }
    var L = pendingNow(); if (!L.length) { box.hidden = true; box.innerHTML = ''; return; }
    var short = function (a) { a = String(a || ''); return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a; }, shown = L.slice(0, 12);
    box.hidden = false;
    box.innerHTML = '<p class="lv-pend-h"><span class="lv-pend-dot" aria-hidden="true">⏳</span> <b>Pending now</b> · ' + fmt(L.length) + ' burn' + (L.length === 1 ? '' : 's') + ' waiting for the next block</p><ul class="lv-pend-l">' +
      shown.map(function (u) { var x = u.x; return '<li><span class="lv-pend-who" title="' + esc(x.source) + '">' + esc(short(x.source)) + '</span> is ' + esc(pendWhat(u.t)) +
        (x.amount ? ' · ' + fmt(Math.round(x.amount * 100) / 100) + ' XCPETS' : '') + ' · <span class="muted">' + esc(pendAgo(x.at)) + '</span> · <a href="https://mempool.space/tx/' + encodeURIComponent(x.tx_hash) + '" target="_blank" rel="noopener">tx ' + esc(String(x.tx_hash).slice(0, 8)) + '…</a></li>'; }).join('') +
      '</ul>' + (L.length > shown.length ? '<p class="small muted">and ' + fmt(L.length - shown.length) + ' more</p>' : '') + '<p class="small muted lv-pend-note">Not final until a block confirms it. The result shows up in the feed below.</p>'; }
  if (typeof document !== 'undefined' && !document.getElementById('lvPendCss')) { var pcs = document.createElement('style'); pcs.id = 'lvPendCss';
    pcs.textContent = '.lv-pend{border:2px dashed #f5b301;border-radius:8px;padding:6px 10px;margin:0 0 10px;background:rgba(245,179,1,.08)}.lv-pend-h{margin:0 0 4px}.lv-pend-l{list-style:none;margin:0;padding:0}.lv-pend-l li{padding:3px 0;border-top:1px dotted rgba(127,127,127,.35);overflow-wrap:anywhere}.lv-pend-l li:first-child{border-top:0}.lv-pend-who{font-family:monospace}.lv-pend-note{margin:4px 0 0}@media (prefers-reduced-motion:no-preference){.lv-pend-dot{display:inline-block;animation:lvPendPulse 1.6s ease-in-out infinite}}@keyframes lvPendPulse{50%{opacity:.35}}';
    (document.head || document.documentElement).appendChild(pcs); }
  function fmatch(F, e) { return F._rare ? !!e.rare : !!F[e.cat]; }
  var EVA = [];
  function list() { var F = FILTERS[filt]; return F ? EV.filter(function (e) { return !e._roll && fmatch(F, e); }) : EVA; }
  function draw() { var box = $('lvList'); if (!box || !W) return; var L = list(), vis = L.slice(0, shown);
    box.innerHTML = vis.length ? vis.map(function (e) { return rowHtml(e, EV.indexOf(e)); }).join('') : '<li class="lv-empty muted">' + (waitPub() ? 'Loading the latest events…' : 'Nothing in the last ' + Math.round(WINDOW / 144) + ' days for this filter.') + '</li>';
    $('lvMore').hidden = L.length <= shown; $('lvMore').style.display = L.length <= shown ? 'none' : ''; /* a .btn display rule beat [hidden]: 'Show more (-60 older)' on an empty filter */ $('lvMore').textContent = 'Show more (' + fmt(L.length - shown) + ' older)';
    Array.prototype.forEach.call(document.querySelectorAll('.lv-f'), function (b) { var on = b.getAttribute('data-f') === filt; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); });
    var bs = {}; vis.forEach(function (e) { bs[e.block] = 1; }); Object.keys(bs).slice(0, 80).forEach(function (b) { needTime(+b); }); btPump();
    thumbs(box); }
  function status() { var s = M.state ? M.state() : {}, el = $('lvStatus'); if (!el) return; var beh = M.behind ? M.behind() : 0;
    var tip = Math.max(W.tip || 0, (PUB && PUB.tip) || 0); beh = Math.max(0, beh - (tip - (W.tip || 0)));
    el.innerHTML = '<span class="lv-dot" aria-hidden="true"></span> Live at block <b>' + fmt(tip) + '</b>' + (timeTxt(tip) ? ' (' + esc(timeTxt(tip)) + ')' : '') + (beh ? ' · ' + fmt(beh) + ' block' + (beh === 1 ? '' : 's') + ' behind the chain, catching up' : '') + (s.provisional ? ' · updating to the latest block…' : '') + ' · checks for new blocks every minute · ' + (waitPub() ? 'reading the last ' + Math.round(WINDOW / 144) + ' days…' : fmt(EV.length) + ' events in the last ' + Math.round(WINDOW / 144) + ' days'); }
  /* a fast world whose published list has not arrived yet (or has none: an older server) */
  function waitPub() { var S = root.V2Split; return !!(W && W._view && !PUB && S && S.liveKey && S.liveKey()); }
  function build() { var w = M.world(); if (!w || !w.pets) return false; if (W && w === W && EV.length) return false; var old = EV; W = w;
    EV = feedList(w, V); EVA = rollUp(EV); EV = EV.concat(EVA.filter(function (e) { return e._roll; })); if (!firstDraw) { seenTx = {}; old.forEach(function (e) { seenTx[e.tx + ':' + e.cat + ':' + e.pet] = 1; }); } else seenTx = null; firstDraw = false; return true; }
  /* live-feed-1128: the published list (view/p/99902.json) for a fast world; asked again when a newer world is published */
  var pubAsk = '', pubNewAt = 0;
  function takePub(p) { if (!p || !p.ev || (PUB && p.tip <= PUB.tip)) return; PUB = p; W = null; refresh(); try { if (root.V2Watch) root.V2Watch.refresh(true); } catch (e) {} }
  function loadPub() { var S = root.V2Split, w = M.world(); if (!S || !S.liveFeed || !w || !w._view) return; var k = S.liveKey ? S.liveKey() : '';
    if (k && k !== pubAsk) { pubAsk = k; S.liveFeed().then(function (p) { if (!p) pubAsk = ''; takePub(p); }, function () { pubAsk = ''; }); return; }
    /* a newer published world (every 6 blocks): its list, while this page keeps the world it opened with */
    if (PUB && Date.now() - pubNewAt > 55e3) { pubNewAt = Date.now(); S.liveFeed(true).then(takePub, function () {}); } }
  function refresh() { try { loadPub(); } catch (e) {} try { if (build()) { needTime(Math.max(W.tip || 0, (PUB && PUB.tip) || 0)); draw(); } status(); openWanted(); } catch (e) { if (root.console) console.warn('[live] refresh', e); } try { drawPending(); } catch (e) { if (root.console) console.warn('[live] refresh', e); } }
  /* ---- animations: loaded on the first tap ---- */
  var animP = null;
  function loadAnims() { if (animP) return animP; var L = ['js/v2-clip.js', 'js/v2-life-anim.js', 'js/v2-cem-anim.js', 'js/v2-mg-anim.js']; /* download-clips-1107: + the ⬇️ Download recorder */
    animP = L.reduce(function (p, src) { return p.then(function () { return new Promise(function (res) { var t = document.createElement('script'); t.src = src + (BUILD ? '?v=' + BUILD : ''); t.async = false; t.onload = res; t.onerror = res; document.body.appendChild(t); }); }); }, Promise.resolve()); return animP; }
  function play(e) { if (!e || !e.anim) return; loadAnims().then(function () { var A = e.anim.lib === 'cem' ? root.V2CemAnim : root.V2LifeAnim; if (!A || !A.play) return; if (A.busy && A.busy()) return;
      try { A.play(Object.assign({ block: e.block }, e.anim.ev), { w: W, noQueue: true }); } catch (x) { if (root.console) console.warn('[live] anim', x); } }); }
  function wire() { $('lvFilters').addEventListener('click', function (ev) { var b = ev.target.closest('.lv-f'); if (!b) return; filt = b.getAttribute('data-f'); shown = PAGE; try { history.replaceState(null, '', filt === 'all' ? location.pathname + location.search : '#f=' + filt); } catch (e) {} draw(); });
    $('lvMore').addEventListener('click', function () { shown += PAGE; draw(); });
    var onShare = function (ev) { var b = ev.target.closest('.lv-sh'); if (b) { ev.preventDefault(); share(EV[+b.getAttribute('data-sh')]); return true; } if (ev.target.closest('.lv-tg')) return true; return false; };
    var sp = $('lvSpot'); if (sp) sp.addEventListener('click', function (ev) { if (onShare(ev)) return; var p = ev.target.closest('.lv-spot-play'); if (p) { play(EV[+p.getAttribute('data-sp')]); return; }
      if (ev.target.closest('.lv-spot-x')) { sp.hidden = true; sp.innerHTML = ''; try { history.replaceState(null, '', location.pathname + (filt === 'all' ? '' : '#f=' + filt)); } catch (x) {} } });
    var box = $('lvList'); box.addEventListener('click', function (ev) { if (onShare(ev)) return; if (ev.target.closest('a')) return; var li = ev.target.closest('.lv-row'); if (li) play(EV[+li.getAttribute('data-i')]); });
    box.addEventListener('keydown', function (ev) { if (ev.key !== 'Enter' && ev.key !== ' ') return; var li = ev.target.closest && ev.target.closest('.lv-row'); if (!li || ev.target !== li) return; ev.preventDefault(); play(EV[+li.getAttribute('data-i')]); }); }
  function start() { if (!M || !R || !V || !$('lvList')) return; wire(); /* watch.html loads this file for V2Live.events only */ refresh(); setInterval(paintTimes, 60e3);
    if (M.onFresh) M.onFresh(refresh);
    setInterval(function () { if (document.hidden) return; try { M.refresh(refresh); } catch (e) {} }, 60e3); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : this);
