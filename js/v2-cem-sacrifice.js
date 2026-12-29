/* XCPETS Pet Cemetery: feed a zombie or add halo points without leaving the cemetery (Nov 22 2026, cemetery step 4). Display + send only.
 * V2CemSacrifice.open({ kind: 'zfeed' | 'rpl', z, w, V, R, ME, b, send(plans, title) })
 * Lists your living pets from this browser's Discard pile that the rules would accept (V.cemOfferWhy; starred pets never listed), weakest first.
 * Nothing is pre-ticked. Halo points: Common 1, Uncommon 3, Rare 10, Legendary 33 (V.CEM.POINTS). The burns are the same ones My Pets sends:
 * the fewest of the run form (V.cemRunsPlan) or id lists packed into 34-byte tags (V.cemPlan), priced per pet (V.cemPetAmount), and they go
 * through the cemetery's own guarded sign sheet (send). A Legendary or Mythic pick asks once more before signing.
 *
 * Grinder-style picker (Dec 1 2026, Evan: "I can't select legendary sacrifices. It's going to make me wade through 37,000 common/uncommon/rare
 * before getting to legendaries"). The sheet listed every Discarded pet weakest first, 240 at a time, and its only quick button (FILL TO 25)
 * left Legendaries out, so a big pile had no way to reach them. It now works like the raise screen (js/v2-cemetery-altar.js qr*):
 * WHAT GOES IN (a chip per rarity, with counts), HOW MANY (a slider plus chips: "can try", each 10% of chance, best odds), what you get
 * (halo points, the chance, or the zombie's power) and one button. The slider only reaches pets that still add something: a halo pet that
 * would not move the Resurrection roll (V2Rules.cemResInfo, the rules' own odds) or a meal that adds under 1 power is left out, with the
 * rest of its kind. Single pets are in the "Pick by hand" fold, filtered by the same chip. Display only: the ids go to the same plans(). */
(function () {
  'use strict';
  var TL = ['Common', 'Uncommon', 'Rare', 'Legendary'], TID = ['common', 'uncommon', 'rare', 'legendary'], MAXB = 34;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function net() { return (window.LiveEngine && LiveEngine.CFG && LiveEngine.CFG.network) || 'mainnet'; }
  function ls(k) { try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v.map(Number) : []; } catch (e) { return []; } }
  var NF = null; function fmt(n) { if (!NF) { try { NF = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }); } catch (e) { NF = { format: String }; } } return NF.format(Number(n)); }
  function tierOf(p) { return Math.max(0, Math.min(3, (p && p.tier) | 0)); }
  function myth(p) { return !!(p && (p.mythicCare || p.stage >= 5)); }
  /** candidates(o): living Discarded pets of o.ME the rules accept for this zombie, weakest first. */
  /* ONE WALK PER BLOCK (Dec 3 2026, Evan: "your server is sifting through 39000 pets i discarded ... rather than just knowing I have 70,000 meat"):
   * the list was rebuilt from every pet in the page (the whole game on a full page) on each open and each pick. It now reads only the wallet's
   * own pets (V2Own.ownerPets, one index per world) and keeps the answer for the same world, tip, pet count, wallet, zombie, kind and block. */
  var CAND = null;
  function candidates(o) { var w = o.w, k = [o.ME, o.z, o.kind, o.b, w && w.tip, w && w.pets ? w.pets.length : 0, (function () { try { return localStorage.getItem('xcpets-keep-' + net() + '-' + o.ME) || ''; } catch (e) { return ''; } })().length].join('|');
    if (CAND && CAND.w === w && CAND.k === k) return CAND.L.slice(); var L = candidates0(o); CAND = { w: w, k: k, L: L }; return L.slice(); }
  function candidates0(o) { var w = o.w, V = o.V, me = o.ME, b = o.b, hid = {}, kept = {}, n = net();
    /* the rules' own count pick (memoized per world, block and wallet; the same walk a count burn's plan already made) is the list: one walk
     * of the Discard pile per block for the sheet, its slider and its burn plan together, instead of three */
    if (V.cemCountPickUI) { ls('xcpets-keep-' + n + '-' + me).forEach(function (id) { kept[id] = 1; }); var by = V.cemCountPickUI(w, me, o.z, b, o.kind === 'rpl' ? 'rpl' : 'zfeed'), out = [];
      by.forEach(function (L) { L.forEach(function (a) { if (!kept[a.id] && !(V.isZ && V.isZ(a))) out.push(a); }); });
      return out.sort(function (a, c) { return tierOf(a) - tierOf(c) || (a.stage | 0) - (c.stage | 0) || a.id - c.id; }); }
    var mine = V2Own.ownerPets ? V2Own.ownerPets(w, me) : (w.pets || []);
    ls('xcpets-keep-' + n + '-' + me).forEach(function (id) { kept[id] = 1; });
    /* Nov 25 2026 (G Money discarded ~17,000 pets on chain and this sheet said "No pets in your Discard pile"): pets discarded ON CHAIN are in the
     * pile on every device. The rules accept only those (cemOfferWhy 'only a discarded pet can be offered'); the browser list alone was never enough.
     * Nov 26 2026: the pile is V2Own.discardSet (browser list + on-chain), the one answer every screen uses. */
    hid = V2Own.discardSet(w, me); var rh = V.cemRplHeld ? V.cemRplHeld(w) : {}; /* never quietly take a pet from a Resurrection */
    if (!(V.retiredUI && V.retiredUI(w))) mine.forEach(function (a) { if (a.skipBy === me) hid[a.id] = 1; });
    return mine.filter(function (a) { return a.owner === me && hid[a.id] && !kept[a.id] && !a.dead && !a.released && !(V.isZ && V.isZ(a)) && a.id !== o.z && !rh[a.id] && !(V.cemOfferWhy && V.cemOfferWhy(w, a, me, b)); })
      .sort(function (a, c) { return tierOf(a) - tierOf(c) || (a.stage | 0) - (c.stage | 0) || a.id - c.id; }); }
  /** browserOnly(o): pets only in this browser's Discard pile (not discarded on chain). The rules refuse them, so the sheet says how to fix it. */
  function browserOnly(o) { var w = o.w, me = o.ME, n = 0, set = V2Own.pileIds(me); Object.keys(set).forEach(function (id) { var a = w.byId && w.byId[id]; if (a && V2Own.isLiving(a, me, { zombies: false }) && V2Own.discarded(a, me, { set: set, pend: null }) === 'browser') n++; }); return n; }
  /** plans(o, ids): the fewest burns for these pets (run form or packed id lists), each priced per pet. */
  function plans(o, ids) { var w = o.w, V = o.V, b = o.b, kind = o.kind, z = o.z, s = ids.slice().sort(function (a, c) { return a - c; }), list = [], cur = [];
    /* COUNT FIRST (Dec 3 2026, place audit 4: Evan's feed sheet froze ~0.8-1.3 s per chip at 4x CPU building all three forms): a slider pick is
     * one count burn, and no form has fewer than one burn, so the id lists and the run form (both walk the wallet) are only built when it is not. */
    var c1 = s.length && V.cemCountPlan ? V.cemCountPlan(w, kind, z, s, o.ME, b) : null; if (c1 && c1.length === 1) return c1.map(function (p) { return V.cemPetAmount ? V.cemPetAmount(w, p, b) : p; });
    var fits = function (g) { var p = V.cemPlan(w, kind, z, g, b); return p && p.tag && p.tag.length <= MAXB ? p : null; };
    s.forEach(function (id) { var g = cur.concat([id]); if (cur.length && !fits(g)) { list.push(fits(cur)); cur = [id]; } else cur = g; }); if (cur.length) list.push(fits(cur));
    if (list.some(function (p) { return !p; })) list = null;
    var cn = c1; if (cn && cn.length && (!list || cn.length <= list.length)) list = cn; /* CEMETERY BY COUNT: what the slider picked = one burn (pet:zr:Z:C30U5) */
    var runs = V.cemRunsPlan ? V.cemRunsPlan(w, kind, z, s, o.ME, b) : null, pick = runs && runs.length && (!list || runs.length < list.length) ? runs : list;
    return (pick || []).map(function (p) { return V.cemPetAmount ? V.cemPetAmount(w, p, b) : p; }); }
  function css() { if (document.getElementById('cemSacCss')) return; var s = document.createElement('style'); s.id = 'cemSacCss';
    s.textContent = '.csac-bg{position:fixed;inset:0;z-index:9000;background:rgba(5,4,12,.78);display:flex;align-items:flex-end;justify-content:center;padding:max(8px,env(safe-area-inset-top,0px)) max(8px,env(safe-area-inset-right,0px)) 0 max(8px,env(safe-area-inset-left,0px))}' +
      '.csac{width:100%;max-width:640px;max-height:92vh;display:flex;flex-direction:column;background:#1c1830;color:#f3ecd8;border:3px solid #000;box-shadow:0 -4px 0 #000;font-family:"Comic Neue","Comic Sans MS",sans-serif}' +
      '.csac-h{display:flex;gap:10px;align-items:center;padding:12px 14px 6px}.csac-h b{font-family:Bangers,Impact,sans-serif;font-weight:400;font-size:26px;letter-spacing:.05em;color:#ffc93c;text-shadow:2px 2px 0 #000;line-height:1.05;flex:1}' +
      '.csac-x{background:#2f2a4a;color:#f3ecd8;border:3px solid #000;font:16px/1 "Press Start 2P",monospace;padding:6px 8px;cursor:pointer}' +
      '.csac-p{margin:0 14px 8px;font-size:15px;line-height:1.4}.csac-p b{color:#7dff6a}' +
      '.csac-q{display:flex;flex-wrap:wrap;gap:6px;margin:0 14px 8px}.csac-q button{font:9px "Press Start 2P",monospace;background:#f3ecd8;color:#111;border:2px solid #000;box-shadow:2px 2px 0 #000;padding:6px 8px;cursor:pointer}' +
      '.csac-l{overflow:auto;padding:0 14px 10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));grid-auto-rows:max-content;align-content:start;gap:8px;flex:1;min-height:120px}' +
      '.csac-t{display:grid;grid-template-columns:40px 1fr;gap:6px;align-items:center;background:#2f2a4a;border:3px solid #000;padding:5px;cursor:pointer;text-align:left;color:inherit;font:inherit;min-width:0}' +
      '.csac-t canvas{width:40px;height:40px;image-rendering:pixelated;background:#0f0d1e}.csac-t[aria-pressed=true]{background:#3c2a12;box-shadow:inset 0 0 0 3px #ff4d4d}' +
      '.csac-t span{min-width:0;font-size:13px;line-height:1.2;overflow-wrap:anywhere}.csac-t i{font:normal 7px/1.3 "Press Start 2P",monospace;display:inline-block;border:2px solid #000;padding:1px 3px;margin-top:2px}' +
      '.csac-t i.common{background:#c8ccd4;color:#111}.csac-t i.uncommon{background:#7dff6a;color:#0b1a08}.csac-t i.rare{background:#6ac8ff;color:#041826}.csac-t i.legendary{background:#ffc93c;color:#221400}.csac-t i.mythic{background:#b07cff;color:#14052a}' +
      '.csac-t em{display:block;font:normal 7px/1.4 "Press Start 2P",monospace;color:#fff3b0}' +
      '.csac-more{grid-column:1/-1;font:9px "Press Start 2P",monospace;background:#f3ecd8;color:#111;border:2px solid #000;box-shadow:2px 2px 0 #000;padding:10px;cursor:pointer}' +
      '.csac-e{margin:0 14px 12px;border:3px dashed #b9b4d0;padding:10px;background:#0f0d1e;font-size:15px}.csac-e a{color:#9fe8ff}' +
      '.csac-f{border-top:3px solid #000;padding:10px 14px max(12px,env(safe-area-inset-bottom,0px));display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;background:#141126}' +
      '.csac-f p{margin:0;font-size:14px;line-height:1.35;flex:1 1 200px}.csac-f p b{color:#ffc93c}.csac-warn{color:#ff8a8a}' +
      '.csac-go{font-family:Bangers,Impact,sans-serif;font-size:22px;letter-spacing:.05em;background:#7dff6a;color:#0b1a08;border:3px solid #000;box-shadow:3px 3px 0 #000;padding:6px 14px;cursor:pointer}.csac-go[disabled]{opacity:.5;cursor:not-allowed}.csac-go.warn{background:#ff4d4d;color:#1a0000}' +
      '.csac-b{overflow:auto;flex:1;min-height:0}.csac-k{display:flex;flex-wrap:wrap;gap:6px;margin:0 14px 8px}.csac-k button{font:9px/1.3 "Press Start 2P",monospace;background:#2f2a4a;color:#f3ecd8;border:2px solid #000;box-shadow:2px 2px 0 #000;padding:7px 8px;cursor:pointer;min-height:34px}' +
      '.csac-k button[aria-pressed=true]{background:#ffc93c;color:#221400}.csac-k button small{display:block;font:inherit;font-size:8px;opacity:.85;margin-top:2px}.csac-k button[disabled]{opacity:.4;cursor:not-allowed}' +
      '.csac-kh{margin:2px 14px 6px;font:10px "Press Start 2P",monospace;color:#ffd166}' +
      '.csac-qr{margin:0 14px 10px;background:#141126;border:3px solid #000;box-shadow:3px 3px 0 #000;padding:10px}.csac-qr h4{margin:0 0 4px;font:10px "Press Start 2P",monospace;color:#ffd166;display:flex;justify-content:space-between;align-items:center;gap:6px}' +
      '.csac-qr h4 output{font:400 28px Bangers,Impact,sans-serif;letter-spacing:1px;color:#fff;text-shadow:2px 2px 0 #000}.csac-qr input[type=range]{width:100%;margin:6px 0;accent-color:#d8283a;height:28px;cursor:pointer}' +
      '.csac-qc{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 6px}.csac-qc button{font:9px "Press Start 2P",monospace;background:#f3ecd8;color:#111;border:2px solid #000;box-shadow:2px 2px 0 #000;padding:6px 8px;cursor:pointer}.csac-qc button[aria-pressed=true]{background:#7dff6a}.csac-qc small{font:inherit;opacity:.7}' +
      '.csac-qt{display:flex;flex-wrap:wrap;gap:4px;min-height:14px;margin-bottom:6px}.csac-qt span{font:8px/1.4 "Press Start 2P",monospace;border:2px solid #000;padding:1px 4px;background:#2f2a4a}.csac-qt .t0{background:#c8ccd4;color:#111}.csac-qt .t1{background:#7dff6a;color:#0b1a08}.csac-qt .t2{background:#6ac8ff;color:#041826}.csac-qt .t3{background:#ffc93c;color:#221400}' +
      '.csac-qg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}.csac-qg div{background:#2f2a4a;border:2px solid #000;padding:6px 2px}.csac-qg b{display:block;font:400 22px Bangers,Impact,sans-serif;letter-spacing:1px;color:#7dff6a}.csac-qg small{font-size:12px;color:#d8d2ee}' +
      '.csac-qn{margin:6px 0 0;font-size:13px;line-height:1.35;color:#d8d2ee}.csac-hand{margin:0 14px 10px}.csac-hand>summary{cursor:pointer;font-size:15px;padding:6px 0}.csac-hand .csac-l{padding:0;max-height:52vh}.csac-hand .csac-q{margin:6px 0}' +
      '.csac-shrine{margin:0 14px 10px}.csac-shrine:empty{display:none}.csac-shrine .hs-wrap{max-width:min(420px,40vh)!important}' +
      '.csac-t:focus-visible,.csac-k button:focus-visible,.csac-qc button:focus-visible,.csac-go:focus-visible,.csac-x:focus-visible,.csac-q button:focus-visible{outline:3px solid #fff3b0;outline-offset:2px}';
    document.head.appendChild(s); }
  /* the halo scene over the slider (Dec 29 2026, Jake: "Adding halo points should be more fun"): the picked pets fly up and light the halo */
  var SHR = null;
  function shrineJs(cb) { var me = document.querySelector('script[src*="v2-cem-sacrifice.js"]'), v = me ? (me.getAttribute('src').split('?')[1] || '') : '';
    var add = function (have, src, next) { if (have) return next(); var sc = document.createElement('script'); sc.src = src + (v ? '?' + v : ''); sc.onload = next; document.head.appendChild(sc); };
    if (!me) return; add(window.V2CemAnim, 'js/v2-cem-anim.js', function () { add(window.V2HaloShrine, 'js/v2-halo-shrine.js', cb); }); }
  function close() { if (SHR) { SHR.api.stop(); SHR = null; } var el = document.getElementById('cemSac'); if (el) el.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  var LAST = null, KINDS = [['all', 'All'], ['ripe', '🍂 Ripe'], ['0', 'Common'], ['1', 'Uncommon'], ['2', 'Rare'], ['3', 'Legendary']], QMAX = { rpl: 1000, zfeed: 500 };
  function inKind(p, f) { return f === 'all' || (f === 'ripe' ? !!p.neglected : tierOf(p) === +f); }
  /** order(halo): which pets go in first. Lowest rarity first (the valuable ones stay). A meal takes ripe (starving) pets first: they count
   * 1.5 times and would die anyway. The halo does the same (Dec 29 2026): since ONE SACRIFICE
   * (978,830) a halo pet is eaten on the spot, nothing waits to die, and since ODD RULES (979,185) the rules' count burn takes ripe ones first. */
  /* VALUE FIRST (Dec 3 2026, Jake: "Why would 1000 go in at once. No reason for that"): every pet costs the same XCPETS (cemCost per pet) but a
   * Legendary gives 33 halo points and a Common 1, so lowest-rarity-first spent the most XCPETS per point: Evan pledged 1,000 pets for 8,625 XCPETS
   * where ~30 Legendaries from the same Discard pile gave the same chance. The slider now takes the most points (halo) or the biggest meal share
   * per pet first. Inside one rarity the order is unchanged (ripe first, then lowest stage, then lowest number),
   * the same order the rules' count burns use (cemCountPick), so one count burn still carries the whole pick. Only Discard pile pets are listed. */
  function order(halo) { return function (a, c) { var ra = a.neglected ? 1 : 0, rc = c.neglected ? 1 : 0;
    if (halo) return tierOf(c) - tierOf(a) || rc - ra || (a.stage | 0) - (c.stage | 0) || a.id - c.id; /* sort-filter audit (Dec 6 2026): ripeness came before rarity here, so every non-ripe Common went in before a ripe Legendary (1 point vs 33 for the same XCPETS). Rarity first, then ripe first, as the comment above says. */
    return (MS ? MS[tierOf(c)] * (rc ? 1.5 : 1) - MS[tierOf(a)] * (ra ? 1.5 : 1) : 0) || tierOf(c) - tierOf(a) || rc - ra || (a.stage | 0) - (c.stage | 0) || a.id - c.id; }; }
  var MS = null; /* V2Rules.CEM.MEAL_SHARE, set by open() */
  /* a pet goes on the halo slider only if it adds at least this much chance (0.05 points of a percent: one more percent never costs more than
   * 20 pets' XCPETS). It used to be 'anything above 0', so Best odds crept along the top of the curve for thousands of XCPETS. */
  var HALO_MIN_GAIN = 0.0005;
  var BIG_X = 1000; /* XCPETS: a pledge or meal at or above this asks 'Yes, burn N XCPETS' once more before signing */
  /** chanceFn(o, Z): the Resurrection chance at P halo points, from the rules' own V2Rules.cemResInfo (never a copy of the odds). Points depend
   * only on rarity (cemPts reads CEM.POINTS for pets and gear alike), so the rules are asked about a stand-in zombie whose pledges are P points
   * of stand-in gear in a scratch world. Memoised per P. Returns null when the rules can't be asked (the slider then stops only at its size). */
  function chanceFn(o, Z) { var V = o.V, P = (V.CEM && V.CEM.POINTS) || [1, 3, 10, 33], memo = {}, items = {}, Fw = { byId: {}, items: items, pets: [], itemList: [], cem: { altars: {} } }, made = {};
    function g(t, i) { var k = 'g' + t + 'x' + i; if (!made[k]) { made[k] = 1; items[k] = { gid: k, owner: Z.owner, tier: t }; } return { gid: k }; }
    return function (pts) { if (!V.cemResInfo) return null; pts = Math.max(0, pts | 0); if (memo[pts] !== undefined) return memo[pts];
      var rpl = [], r = pts; for (var t = 3; t >= 0; t--) { var n = Math.floor(r / P[t]); for (var i = 0; i < n; i++) rpl.push(g(t, i)); r -= n * P[t]; }
      var c = null; try { var I = V.cemResInfo(Fw, { id: Z.id, owner: Z.owner, tier: Z.tier, mgDead: Z.mgDead, zombie: { rpl: rpl } }, o.b); c = I && (I.raw != null ? I.raw : I.points) === pts && typeof I.chance === 'number' ? I.chance : null; /* ONE SACRIFICE: points stop at 100 (I.points), the pieces still add up (I.raw) */ } catch (e) { c = null; }
      memo[pts] = c; return c; }; }
  /** powerFn(o, Z): the zombie's power after it eats these meals: the zfeed keep step of cemHandle (s = min(0.95, MEAL_SHARE[tier] × (ripe ? 1.5 : 1)
   * × GRAVE_FACTOR[zombie tier]); keep = round6(keep × (1 − s))), then V2Rules.cemExact per stat. Same maths as the My Pets zombie card (zMealGain). */
  function powerFn(o, Z) { var V = o.V, C = V.CEM || {}, z = Z && Z.zombie, ok = !!(z && z.death && z.keep != null && V.cemExact && C.MEAL_SHARE && C.GRAVE_FACTOR), gf = ok ? C.GRAVE_FACTOR[tierOf(Z)] : 0;
    function at(keep) { if (!ok) return 0; var c = Object.assign({}, z, { keep: keep }); return Object.keys(z.death).reduce(function (s, k) { return s + V.cemExact(c, k); }, 0); }
    return { ok: ok, keep0: ok ? z.keep : 1, at: at, step: function (keep, p) { if (!ok) return keep; var s = Math.min(0.95, C.MEAL_SHARE[tierOf(p)] * (p.neglected ? 1.5 : 1) * gf); return Math.round(keep * (1 - s) * 1e6) / 1e6; } }; }
  function open(o) { close(); css(); var w = o.w, V = o.V, R = o.R, Z = w.byId && w.byId[o.z]; if (!Z) return; var halo = o.kind === 'rpl', C = V.CEM || {}, P = C.POINTS || [1, 3, 10, 33]; if (Z.zombie && Z.zombie.mfed) return; MS = C.MEAL_SHARE || null; /* cured (Mythic-fed): no meals, halo points or Resurrection (place audit 4) */
    var L = candidates(o), bo = browserOnly(o), sel = o.sel || {}, confirm = false, bigOk = false, nm = esc(Z.name || '#' + Z.id), res = V.cemResInfo ? V.cemResInfo(w, Z, o.b) : { points: 0, min: C.RES_MIN || 25 }, min = res.min || C.RES_MIN || 25;
    var filt = o.filt || 'all', fresh = !o.sel;
    var bg = document.createElement('div'); bg.className = 'csac-bg'; bg.id = 'cemSac'; bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    var intro = halo ? 'Every pet you sacrifice adds <b>halo points</b>: Common ' + P[0] + ', Uncommon ' + P[1] + ', Rare ' + P[2] + ', Legendary ' + P[3] + '. More points, better odds. ' + nm + ' has <b>' + fmt(res.points) + '</b> (it needs ' + min + ' to try). ' + (V.oneSacOn && V.oneSacOn(o.b) ? 'Each pet is eaten now: hunger full, more power and its halo points. The bar stops at ' + (res.full || 100) + ' (the best odds), so the slider stops there too.' : 'The pets are used up when the Resurrection is tried, win or lose.')
      : 'Every pet you sacrifice is <b>eaten for good</b>. One meal resets its hunger, so it is safe from hunters for another ' + (window.V2CemGuide ? V2CemGuide.time(C.FERAL || 432) : '3 days') + '. Rarer pets make it stronger; a starving (ripe) pet counts 1.5 times.';
    var kinds = KINDS.filter(function (k) { return !(halo && k[0] === 'ripe'); });
    bg.innerHTML = '<div class="csac" role="dialog" aria-modal="true" aria-labelledby="csacH"><div class="csac-h"><b id="csacH">' + (halo ? '😇 Add halo points to ' : '🍖 Feed ') + nm + '</b><button type="button" class="csac-x" aria-label="Close">✕</button></div><div class="csac-b">' +
      (halo ? '<div class="csac-shrine" id="csacShrine"></div>' : '<p class="csac-p">' + intro + '</p>') + (L.length ? '<div class="csac-kh">☠️ WHAT GOES IN?</div><div class="csac-k" role="group" aria-label="Which pets go in">' + kinds.map(function (k) { return '<button type="button" data-k="' + k[0] + '" aria-pressed="' + (filt === k[0]) + '">' + k[1] + '<small data-kn="' + k[0] + '"></small></button>'; }).join('') + '</div>' +
        '<div class="csac-qr"><h4><label for="csacN">HOW MANY?</label><output id="csacOut">0</output></h4><input type="range" id="csacN" min="0" max="1" step="1" value="0" aria-describedby="csacNote">' +
        '<div class="csac-qc" id="csacChips"></div><div class="csac-qt" id="csacTiers"></div>' +
        '<div class="csac-qg">' + (halo ? '<div><b id="csacG1">0</b><small>halo points</small></div><div><b id="csacG2">-</b><small>chance</small></div><div><b id="csacG3">+0</b><small>points added</small></div>'
          : '<div><b id="csacG1">0</b><small>zombie power</small></div><div><b id="csacG2">-</b><small>hunger</small></div><div><b id="csacG3">+0</b><small>power added</small></div>') + '</div>' +
        '<p class="csac-qn" id="csacNote"></p></div>' +
        '<details class="csac-hand"><summary><b>✋ Pick by hand</b> <span class="muted">tap single pets in or out</span></summary><div class="csac-q"><button type="button" data-q="none">CLEAR ALL TICKS</button></div><div class="csac-l" role="group" aria-label="Your Discarded pets"></div></details>'
        : '<p class="csac-e">No pets in your Discard pile that can be sacrificed. Discard unwanted pets in <a href="play.html#petsPanel">My Pets</a> (🗑️) first. Starred and tokenized pets can’t be sacrificed.</p>') +
      (halo ? '<p class="csac-p">' + intro + '</p>' : '') + (bo ? '<p class="csac-p csac-bo">' + fmt(bo) + ' pet' + (bo === 1 ? ' is' : 's are') + ' only hidden in this browser. Zombies eat only pets discarded on chain: open <a href="play.html#petsPanel">My Pets</a> and tap <b>Make my browser discards permanent</b> (1 dander).</p>' : '') +
      '</div><div class="csac-f"><p id="csacSum">Pick how many with the slider.</p><button type="button" class="csac-go" id="csacGo" disabled>' + (halo ? '😇 Sacrifice' : '🍖 Feed') + '</button></div></div>';
    document.body.appendChild(bg); document.addEventListener('keydown', onKey);
    var list = bg.querySelector('.csac-l');
    /* HOW MANY: Q.list = the pets the slider reaches, in order; Q.v[n] = points (halo) or power (meal) with the first n; Q.c[n] = the chance */
    var chance = halo ? chanceFn(o, Z) : null, pow = halo ? null : powerFn(o, Z), Q = { key: '' };
    function pool() { return L.filter(function (p) { return !myth(p) && inKind(p, filt); }).sort(order(halo)); }
    function build() { var k = filt + '|' + L.length; if (Q.key === k) return Q; var pl = pool(), lst = [], dead = {}, full = false, mx = QMAX[halo ? 'rpl' : 'zfeed'];
      if (halo) { var v = [res.points], c = [chance(res.points)];
        for (var i = 0; i < pl.length; i++) { var q = pl[i], kd = tierOf(q) + (q.neglected ? 'r' : ''); if (dead[kd]) continue; if (lst.length >= mx) { full = true; break; }
          var np = v[v.length - 1] + P[tierOf(q)], nc = chance(np); if (nc != null && c[c.length - 1] != null && nc - c[c.length - 1] < HALO_MIN_GAIN) { dead[kd] = 1; continue; } lst.push(q); v.push(np); c.push(nc); }
        Q = { key: k, list: lst, v: v, c: c, pool: pl.length, full: full }; }
      else { var keep = pow.keep0, pw = [pow.at(keep)];
        for (var j = 0; j < pl.length; j++) { var m = pl[j], kd2 = tierOf(m) + (m.neglected ? 'r' : ''); if (dead[kd2]) continue; if (lst.length >= mx) { full = true; break; }
          var k2 = pow.step(keep, m), p2 = pow.at(k2); if (lst.length && p2 - pw[pw.length - 1] < 1) { dead[kd2] = 1; continue; } keep = k2; lst.push(m); pw.push(p2); }
        Q = { key: k, list: lst, v: pw, pool: pl.length, full: full }; }
      return Q; }
    /* what n pets cost (the rules' own price for one burn of n, V2Rules.cemRunsCost); shown on every chip so the price of the last few percent is in sight */
    function costOf(n) { if (!(n > 0) || !V.cemRunsCost) return null; try { var x = V.cemRunsCost(w, halo ? 'rpl' : 'zfeed', n, o.b); return x > 0 ? x : null; } catch (e) { return null; } }
    function fmtX(x) { return x >= 100 ? fmt(Math.round(x)) : String(Math.round(x * 100) / 100); }
    function pct(x) { return x == null ? '-' : (Math.round(x * 1000) / 10) + '%'; }
    /* the chips: halo = the fewest pets that can try, that reach each 10% of chance, and the most that still help; meal = 1 meal and max power */
    function chips() { var out = [], seen = {}, mx = Q.list.length, add = function (n, t) { if (n > 0 && !seen[n]) { seen[n] = 1; out.push([n, t]); } };
      if (halo) { if (res.points < min) for (var n = 1; n <= mx; n++) if (Q.v[n] >= min) { add(n, 'Can try'); break; }
        if (Q.c[0] != null) for (var t = 1; t <= 9; t++) { var tt = t / 10; if (Q.c[0] >= tt) continue; for (var n2 = 1; n2 <= mx; n2++) if (Q.c[n2] != null && Q.c[n2] >= tt) { add(n2, 'To ' + (t * 10) + '%'); break; } } }
      else add(1, '1 meal');
      add(mx, Q.full ? 'Max' : halo ? 'Best odds' : 'Max power'); return out.sort(function (a, b) { return a[0] - b[0]; }); }
    function tickedIds() { return Object.keys(sel).map(Number); }
    function isPrefix() { var I = tickedIds(); if (I.length > Q.list.length) return false; for (var i = 0; i < I.length; i++) if (!sel[Q.list[i].id]) return false; return true; }
    function paint(n) { var rng = bg.querySelector('#csacN'); if (!rng) return; build(); var mx = Q.list.length; n = Math.max(0, Math.min(mx, n | 0));
      rng.max = Math.max(1, mx); rng.disabled = !mx; if (+rng.value !== n) rng.value = n;
      var hand = !isPrefix() && tickedIds().length, out = bg.querySelector('#csacOut'); out.textContent = hand ? fmt(tickedIds().length) + ' picked' : fmt(n);
      bg.querySelector('#csacChips').innerHTML = chips().map(function (c) { var x = costOf(c[0]); return '<button type="button" data-qn="' + c[0] + '" aria-pressed="' + (!hand && c[0] === n) + '">' + esc(c[1]) + ' <small>' + fmt(c[0]) + (x != null ? ' · ' + fmtX(x) + ' XCPETS' : '') + '</small></button>'; }).join('');
      var by = [0, 0, 0, 0], rp = 0; Q.list.slice(0, n).forEach(function (p) { by[tierOf(p)]++; if (p.neglected) rp++; });
      bg.querySelector('#csacTiers').innerHTML = by.map(function (c, i) { return c ? '<span class="t' + i + '">' + fmt(c) + ' ' + TL[i] + '</span>' : ''; }).join('') + (rp ? '<span>🍂 ' + fmt(rp) + ' ripe</span>' : '');
      var g1 = bg.querySelector('#csacG1'), g2 = bg.querySelector('#csacG2'), g3 = bg.querySelector('#csacG3');
      if (halo) { g1.textContent = fmt(Q.v[n]) + (Q.v[n] < min ? ' / ' + min : ''); g2.textContent = pct(Q.c[n]); g3.textContent = '+' + fmt(Q.v[n] - Q.v[0]); }
      else { g1.textContent = fmt(Math.round(Q.v[n] || 0)); g2.textContent = n ? 'FULL' : '-'; g3.textContent = '+' + fmt(Math.max(0, Math.round(Q.v[n] || 0) - Math.round(Q.v[0] || 0))); }
      var all = Q.pool, why = !mx ? (all ? (halo ? 'More pets would not raise the chance any more. Keep them.' : 'No pet here adds anything.') : 'No pets of this kind in your Discard pile.') :
        (filt === 'all' ? (halo ? 'The most halo points per XCPETS go in first (Legendary 33, Common 1, same price). ' : 'The biggest meals per XCPETS go in first. ') : '') + (halo ? (filt === 'all' ? 'Ripe 🍂 pets go first: they would starve soon anyway. ' : '') : (filt === 'all' ? 'Ripe 🍂 pets go first: they count 1.5 times. ' : '') + 'One pet refills its hunger; more pets add power. ') +
        (Q.full ? 'Up to ' + fmt(QMAX[halo ? 'rpl' : 'zfeed']) + ' pets at a time.' : mx < all ? fmt(all - mx) + ' more would ' + (halo ? 'add under 0.05% chance each (one more percent would cost over 20 pets)' : 'add under 1 power each') + ', so they stay out (no pets burned for nothing).' : '');
      if (halo && window.V2MgRoad && Z.mgDead) { var cl = ''; try { cl = V2MgRoad.capLine(w, Z, o.b); } catch (e) { cl = ''; } if (cl) why += ' ' + cl; }
      bg.querySelector('#csacNote').textContent = why; }
    /* the scene follows whatever is picked (slider, chips or by hand): new pets fly (at most 5), pets taken out go home */
    function shrineSync() { if (!SHR || SHR.bg !== bg) return; var I = ids(), was = SHR.sel, now = {}, fresh2 = [], pts = 0; I.forEach(function (id) { var p = w.byId[id]; if (!p) return; now[id] = 1; pts += P[tierOf(p)]; if (!was[id] && fresh2.length < 5) fresh2.push(p); });
      var gone = Object.keys(was).filter(function (id) { return !now[id]; }).length; SHR.sel = now; SHR.api.picked(pts); if (gone) SHR.api.back(gone); fresh2.forEach(function (p) { SHR.api.give(p, P[tierOf(p)]); }); }
    if (halo) shrineJs(function () { var host = bg.querySelector('#csacShrine'); if (!host || !bg.isConnected || SHR || !window.V2HaloShrine) return; var api = V2HaloShrine.mount(host, { zombie: Z, points: res.points, min: min, full: res.full || 100 }); if (api) { SHR = { bg: bg, api: api, sel: {} }; shrineSync(); } });
    function counts() { var c = { all: 0, ripe: 0, 0: 0, 1: 0, 2: 0, 3: 0 }; L.forEach(function (p) { if (myth(p)) return; c.all++; if (p.neglected) c.ripe++; c[tierOf(p)]++; });
      bg.querySelectorAll('[data-kn]').forEach(function (e) { var k = e.getAttribute('data-kn'), b = e.parentNode; e.textContent = fmt(c[k]) + (halo && k !== 'all' && k !== 'ripe' ? ' · +' + P[+k] : ''); if (b) b.disabled = !c[k] && k !== 'all'; }); }
    function setN(n) { build(); n = Math.max(0, Math.min(Q.list.length, n | 0)); sel = {}; Q.list.slice(0, n).forEach(function (p) { sel[p.id] = 1; }); paint(n); sum(); }
    /* Nov 25 2026: a big wallet can have 15,000+ discarded pets. Draw them a page at a time (the old one-shot list built every tile and then
     * searched the whole list once per pet, which froze the page). Dec 1 2026: the hand list follows the WHAT GOES IN chip. */
    var shown = 0, PAGE = 240, FL = [];
    function tile(p) { var t = tierOf(p), m = myth(p); return '<button type="button" class="csac-t" data-id="' + p.id + '" aria-pressed="false"><canvas width="32" height="32" data-p="' + p.id + '" aria-hidden="true"></canvas><span>' + esc(p.name || '#' + p.id) + ' <span class="muted">#' + p.id + '</span><br><i class="' + (m ? 'mythic' : TID[t]) + '">' + (m ? 'MYTHIC' : TL[t].toUpperCase()) + '</i>' + (halo ? '<em>+' + P[t] + ' HALO</em>' : p.neglected ? '<em>RIPE ×1.5</em>' : '') + '</span></button>'; }
    function more() { if (!list) return; var old = list.querySelector('.csac-more'); if (old) old.remove(); var part = FL.slice(shown, shown + PAGE), box = document.createElement('div');
      box.innerHTML = part.map(tile).join(''); var cs = box.querySelectorAll('canvas[data-p]');
      for (var i = 0; i < cs.length; i++) (function (c, p) { if (c && p && p.art && R && R.lazy) R.lazy(c, function () { return R.framesWith(p.art, p.stage, []); }, true); })(cs[i], part[i]);
      while (box.firstChild) list.appendChild(box.firstChild); shown += part.length;
      if (shown < FL.length) { var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'csac-more'; mb.textContent = 'Show ' + fmt(Math.min(PAGE, FL.length - shown)) + ' more (' + fmt(FL.length - shown) + ' left)'; list.appendChild(mb); }
      bg.querySelectorAll('.csac-t').forEach(function (t) { t.setAttribute('aria-pressed', sel[+t.getAttribute('data-id')] ? 'true' : 'false'); }); }
    function handList() { if (!list) return; FL = L.filter(function (p) { return inKind(p, filt); }).sort(order(halo)); list.innerHTML = ''; shown = 0; more(); }
    function setKind(k) { filt = k; o.filt = k; bg.querySelectorAll('[data-k]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-k') === k)); }); handList(); build(); setN(halo ? 0 : Math.min(1, Q.list.length)); }
    /* Nov 27 2026 (G Money: "I discarded some pets by burning but they don't show up in the cemetery"). A big wallet's pets arrive page by page
     * (G Money: 679 owner pages). The cemetery's Feed / halo buttons opened this sheet at once with the pets loaded SO FAR, and it never grew:
     * on a local copy, a tap a few seconds after load listed 1,500 of his 14,952 Discarded pets; an earlier tap can list none ("No pets in your
     * Discard pile"). While pages are still loading the sheet now says so and adds the Discarded pets that arrive. Display only. */
    function loadState() { var cw = (window.V2Mock && V2Mock.world && V2Mock.world()) || o.w, pg = cw && cw._pages; return { w: cw, on: !!(pg && !cw._full && (pg.got || 1) < (pg.pages || 1)), got: pg ? (pg.got || 1) : 0, pages: pg ? pg.pages || 0 : 0 }; }
    var t0 = Date.now(), seen = {}; L.forEach(function (p) { seen[p.id] = 1; });
    function refreshMore() { if (!list) return; FL = L.filter(function (p) { return inKind(p, filt); }).sort(order(halo)); var mb = list.querySelector('.csac-more'); if (shown >= FL.length) { if (mb) mb.remove(); return; }
      if (!mb) { mb = document.createElement('button'); mb.type = 'button'; mb.className = 'csac-more'; list.appendChild(mb); } mb.textContent = 'Show ' + fmt(Math.min(PAGE, FL.length - shown)) + ' more (' + fmt(FL.length - shown) + ' left)'; }
    function note(ls) { var el = bg.querySelector('.csac-load'); if (!ls.on) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('p'); el.className = 'csac-p csac-load'; el.setAttribute('role', 'status'); var at = bg.querySelector('.csac-kh') || bg.querySelector('.csac-e') || bg.querySelector('.csac-f'); at.parentNode.insertBefore(el, at); }
      el.textContent = '⏳ Still loading your pets (' + fmt(ls.got) + ' of ' + fmt(ls.pages) + ' pages). More Discarded pets show up here as they load.'; }
    function poll() { if (document.getElementById('cemSac') !== bg) return; var ls = loadState(); if (ls.w && ls.w !== w) { w = ls.w; o.w = ls.w; }
      var add = candidates(o).filter(function (p) { return !seen[p.id]; });
      if (add.length) { if (!L.length) { o.sel = sel; o.filt = filt; return open(o); } add.forEach(function (p) { seen[p.id] = 1; L.push(p); }); refreshMore(); counts(); var keepN = isPrefix() ? tickedIds().length : -1; build(); if (keepN >= 0) paint(keepN); else paint(+(bg.querySelector('#csacN') || {}).value || 0); }
      note(ls); if (ls.on && Date.now() - t0 < 600000) setTimeout(poll, 2500); else note({ on: false }); }
    var costT = 0; function ids() { return Object.keys(sel).map(Number); }
    function sum() { var I = ids(), n = I.length, go = bg.querySelector('#csacGo'), s = bg.querySelector('#csacSum'); confirm = false; bigOk = false; go.classList.remove('warn'); shrineSync();
      bg.querySelectorAll('.csac-t').forEach(function (t) { t.setAttribute('aria-pressed', sel[+t.getAttribute('data-id')] ? 'true' : 'false'); });
      if (!n) { go.disabled = true; go.textContent = halo ? '😇 Sacrifice' : '🍖 Feed'; s.textContent = 'Pick how many with the slider.'; return; }
      var pts = I.reduce(function (a, id) { return a + P[tierOf(w.byId[id])]; }, 0), big = I.filter(function (id) { var p = w.byId[id]; return tierOf(p) >= 3 || myth(p); }).length;
      go.disabled = false; go.textContent = (halo ? '😇 Sacrifice ' : '🍖 Feed ') + fmt(n) + ' pet' + (n === 1 ? '' : 's');
      /* tap-freeze (Nov 28 2026): the burn plan (cemRunsPlan walks the whole wallet) is priced 300 ms after the last tap, not on every tap; the
       * button always signs from a fresh plans() */
      var head = '<b>' + fmt(n) + ' pet' + (n === 1 ? '' : 's') + '</b> gone for good · ' + (halo ? '+' + fmt(pts) + ' halo points' + (res.points ? ' (' + fmt(res.points + pts) + ' in all)' : '') + (res.points + pts < min ? ', ' + fmt(min - res.points - pts) + ' short of ' + min : '') + ' · ' : ''), tail = big ? '<br><span class="csac-warn">⚠ ' + fmt(big) + ' Legendary or Mythic pet' + (big === 1 ? '' : 's') + ' ticked.</span>' : '';
      s.innerHTML = head + '<span class="muted">counting the cost…</span>' + tail; clearTimeout(costT);
      costT = setTimeout(function () { if (document.getElementById('cemSac') !== bg || ids().join() !== I.join()) return; var PL = plans(o, I), amt = PL.reduce(function (a, p) { return a + Number(p.amount || 0); }, 0);
        go.disabled = !PL.length; s.innerHTML = head + fmt(Math.round(amt * 1e8) / 1e8) + ' XCPETS · ' + PL.length + ' burn' + (PL.length === 1 ? '' : 's') + tail; }, 300); }
    if (L.length) { counts(); handList(); build(); if (fresh) setN(halo ? 0 : Math.min(1, Q.list.length)); else { paint(isPrefix() ? tickedIds().length : 0); sum(); }
      var rng = bg.querySelector('#csacN'), raf = 0;
      rng.addEventListener('input', function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; sel = {}; paint(+rng.value); }); });
      rng.addEventListener('change', function () { setN(+rng.value); }); }
    var ls0 = loadState(); note(ls0); if (ls0.on) { if (window.xcpLivingRest) { try { window.xcpLivingRest(); } catch (e) { } } setTimeout(poll, 2500); }
    bg.addEventListener('click', function (e) { var t = e.target.closest('.csac-t'), q = e.target.closest('[data-q]'), k = e.target.closest('[data-k]'), qn = e.target.closest('[data-qn]');
      if (e.target.closest('.csac-x')) return close();
      if (e.target.closest('.csac-more')) return more();
      if (k) { if (!k.disabled) setKind(k.getAttribute('data-k')); return; }
      if (qn) { setN(+qn.getAttribute('data-qn')); return; }
      if (t) { var id = +t.getAttribute('data-id'); if (sel[id]) delete sel[id]; else sel[id] = 1; sum(); paint(isPrefix() ? tickedIds().length : +bg.querySelector('#csacN').value); return; }
      if (q) { if (q.getAttribute('data-q') === 'none') setN(0); return; } });
    function sendIds(I) { var PL = plans(o, I); if (!PL.length) return; if (bigOk) PL = PL.map(function (p) { return Object.assign({}, p, { bigOk: true }); }); /* the sheet already asked 'Yes, burn N XCPETS' */ close(); o.send(PL, (halo ? '😇 Halo points for ' : '🍖 Zombie meal for ') + (Z.name || '') + ' #' + Z.id + ' (' + I.length + ' pet' + (I.length === 1 ? '' : 's') + ')'); }
    bg.querySelector('#csacGo').addEventListener('click', function () { var I = ids(); if (!I.length) return;
      /* a big burn asks once more, with the price on the button (Dec 3 2026: a 1,000-pet pledge went out at 8,625 XCPETS in one tap) */
      if (!bigOk) { var PX = plans(o, I), ax = PX.reduce(function (a, p) { return a + Number(p.amount || 0); }, 0); if (ax >= BIG_X) { bigOk = true; this.classList.add('warn'); this.textContent = '⚠ Yes, burn ' + fmtX(ax) + ' XCPETS for ' + fmt(I.length) + ' pet' + (I.length === 1 ? '' : 's'); return; } }
      if (window.V2SacGuard) return V2SacGuard.check({ w: w, ids: I, me: o.ME, verb: halo ? 'give them as halo points to ' + (Z.name || '#' + Z.id) : 'feed them to ' + (Z.name || 'the zombie'), onGo: function (keep) { /* sac-guard (Nov 23 2026): special pets named, the easy way leaves them out */
        I.forEach(function (id) { if (keep.indexOf(id) < 0) delete sel[id]; }); sum(); if (keep.length) sendIds(keep); } });
      var big = I.filter(function (id) { var p = w.byId[id]; return tierOf(p) >= 3 || myth(p); });
      if (big.length && !confirm) { confirm = true; this.classList.add('warn'); this.textContent = '⚠ Yes, sacrifice ' + (big.length === 1 ? 'the Legendary' : 'all ' + fmt(big.length) + ' Legendary/Mythic'); return; }
      sendIds(I); });
    LAST = { build: build, setN: setN, kind: setKind, ids: ids }; /* for tools/cem-halo-picker-test.js */
    var first = bg.querySelector('.csac-k button,.csac-x'); if (first) first.focus(); }
  window.V2CemSacrifice = { open: open, close: close, _candidates: candidates, _plans: plans, _chance: chanceFn, _power: powerFn, _sheet: function () { return LAST; } };
})();
