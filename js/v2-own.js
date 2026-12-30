/* V2Own: the one answer to "which pets are this wallet's living pets" (Nov 24 2026, root-cause cleanup).
 * Before this, about a dozen files each wrote their own filter (owner, not dead, not released, not the community pet, and
 * sometimes not a zombie), and a fix in one never reached the others. Display only: the rules decide what a burn may do.
 *   V2Own.living(w, me)                  this wallet's pets that are alive, not released and not the community pet
 *   V2Own.living(w, me, { zombies: false })  the same without risen zombies
 *   V2Own.isLiving(p, me[, o])           the same test for one pet
 *   V2Own.kept(w, me)                    living() minus every kind of discard: the one pet count My Pets shows (Dec 4 2026)
 *   V2Own.canEat(p, me[, o])             hungry AND a feed would name it: living, not a risen zombie (zombies eat pets) and NOT
 *                                        discarded in any way (on chain, a discard burn confirming, this browser's Discard pile; Dec 4 2026).
 *                                        o = V2Own.eatOpts(me), read once outside a loop. Nov 25 2026, play-test
 *                                        robot: Daily chores asked a 2,050-pet wallet for 294,249 XCPETS to feed 1,844 pets; 1,698 of them
 *                                        were discarded, so the rules fed 146 and the rest of the XCPETS fed nobody. */
(function (root) {
  'use strict';
  function isZ(p) { return !!(p && p.zombie && !p.zombie.end); }
  function isLiving(p, me, o) { if (!p || !me || p.owner !== me || p.dead || p.released || p.community) return false; if (o && o.zombies === false && isZ(p)) return false; return true; }
  /* ONE OWNER INDEX (Nov 28 2026, wallet-ladder, Jake: "it should work for small and very very large wallets"). Every "my pets" question
   * scanned the whole world (216,000 pets) and most screens ask several times per tap: on Evan's 40,000-pet wallet one Select tick on My
   * Pets cost ~1 s at phone speed, 60% of it re-finding the wallet's pets. Files grew their own memos (myLive, LQ...). ownerPets(w, me) is
   * the one index: the world's pets owned by `me`, in world order. It is rebuilt when the world object, its pets array, its length or its tip
   * changes (new pets, new block, a new page batch), and every read re-checks p.owner, so a pet given away in place drops out at once.
   * A pet that becomes yours always comes with a new block or a new pet, so it rebuilds. Returns a fresh array (callers may sort it). */
  var OWN = typeof WeakMap === 'function' ? new WeakMap() : null;
  function ownerPets(w, me) { var P = w && w.pets; if (!P || !me) return []; var c = OWN && OWN.get(w), i, o, out = [];
    if (!c || c.P !== P || c.n !== P.length || c.tip !== w.tip || !c.by[me]) { if (!c || c.P !== P || c.n !== P.length || c.tip !== w.tip) { c = { P: P, n: P.length, tip: w.tip, by: {} }; if (OWN) OWN.set(w, c); }
      o = []; for (i = 0; i < P.length; i++) if (P[i] && P[i].owner === me) o.push(P[i]); c.by[me] = o; }
    o = c.by[me]; for (i = 0; i < o.length; i++) if (o[i].owner === me) out.push(o[i]); return out; }
  function living(w, me, o) { if (!w || !me) return []; return ownerPets(w, me).filter(function (p) { return isLiving(p, me, o); }); }
  /* ONE "HUNGRY" (Dec 4 2026, Jake's Today card: "Do it all in one burn: 1,007 pets · about 11,739 XCPETS" while Daily chores said "feeds 8 pets").
   * canEat left out only on-chain discards, while Daily chores and Feed all also leave out this browser's Discard pile and discard burns still
   * confirming (999 of Jake's 1,007 "hungry" pets). Every kind of discard counts now, the same answer as discarded() and the chores plan.
   * o = eatOpts(me) read once outside a loop; left out, a copy kept for a moment is used (pendingHd walks the waiting burns). */
  var EO = { k: null, at: 0, o: null };
  function eatOpts(me) { var k = me + '|' + pileVer(me), now = Date.now(); if (EO.o && EO.k === k && now - EO.at < 1000) return EO.o; EO = { k: k, at: now, o: { set: pileSet(me), pend: pendingHd() } }; return EO.o; }
  function canEat(p, me, o) { return isLiving(p, me, { zombies: false }) && !!p.hungry && !discarded(p, me, o || eatOpts(me)); }
  /* The Discard pile (Nov 25 2026, G Money: "I burned like 10 times to discard pets officially and it still won't let me feed them to zombies").
   * A wallet's Discard pile is BOTH lists: pets discarded ON CHAIN (pet:hd, p.hd === me, every device) and this browser's free Discard pile
   * (localStorage xcpets-hidden-NET-ME). The zombie meal picker, the cemetery sacrifice sheet and the altar each read only the browser list,
   * so a player who discarded on chain (the default since the owner made Discard permanent) saw "no Discarded pets", while the rules accept
   * exactly the on-chain ones (cemOfferWhy: 'only a discarded pet can be offered'). A risen zombie is never in the pile (inPile in v2.js).
   *   V2Own.pileIds(me)          this browser's Discard pile, as { id: 1 }
   *   V2Own.discardSet(w, me)    the whole pile: browser list + on-chain discards of this wallet's pets, as { id: 1 }
   *   V2Own.inPile(p, me, set)   one pet: not a risen zombie, and on chain or in the given browser set */
  /* ONE ANSWER TO "IS THIS PET DISCARDED?" (Nov 26 2026, root-cause pass). Four bugs on Nov 25 (PRs 284, 288, 289, 295) were screens that each
   * decided this on their own: some read only this browser's list, some only the chain flag, some counted a discard still waiting to confirm,
   * some treated a pet an OLD owner discarded as discarded. About fifteen copies in eleven files. Now every screen asks this one function:
   *   V2Own.discarded(p, me, o) -> null | 'chain' | 'pending' | 'browser'
   *     'chain'    this wallet discarded it on chain (p.hd === me, the rules' hdHidden): every device; the rules never feed it, zombies may eat it
   *     'pending'  one of this wallet's pet:hd burns still waiting to confirm names it (o.pend, as { id: 1 }; see pendingHd)
   *     'browser'  only in this browser's free Discard pile (o.set, as { id: 1 } or a Set): hidden here, the rules do not know about it
   *   A risen zombie is never discarded. A pet whose p.hd is another address (a former owner) is NOT discarded for me, as in the rules.
   *   o.set / o.pend: pass null to leave that kind out, leave undefined to read it now (pileIds / pendingHd). Read them once outside a loop. */
  function has(set, id) { return !!(set && (typeof set.has === 'function' ? set.has(id) || set.has(String(id)) : set[id])); }
  /* Nov 28 2026 (40,000-pet freeze): kept while the stored text is unchanged; screens ask once per pet card */
  var poC = { k: null, s: null, out: [] };
  /* Dec 7 2026 (tap robot, 100,000-pet wallet: pressing the status chip froze breed / raid 1.1-1.3 s, 560 ms in pileOrder + 370 ms in
   * localStorage.getItem): canEat(p, me) without o asks eatOpts per pet, and its key (pileVer) read the whole stored pile, a big string, on
   * EVERY call. The stored text is now read once per task (the memo clears itself on the next microtask) and whenever this page writes the
   * pile (V2Own.pileTouched, from v2.js setHidden), so a loop over every pet reads it once. */
  var poRead = { k: null, s: null }, poFlush = false;
  function pileTouched() { poRead = { k: null, s: null }; }
  function storedPile(ls, k) { if (poRead.k === k) return poRead.s; var s = ls ? ls.getItem(k) || '[]' : '[]'; poRead = { k: k, s: s };
    if (!poFlush) { poFlush = true; var f = function () { poFlush = false; poRead = { k: null, s: null }; }; try { Promise.resolve().then(f); } catch (e) { setTimeout(f, 0); } } return s; }
  function pileOrder(me) { var out = [], seen = {}; if (!me) return out; try { var net = (root.LiveEngine && root.LiveEngine.CFG && root.LiveEngine.CFG.network) || 'mainnet', ls = root.localStorage;
      var k = 'xcpets-hidden-' + net + '-' + me, s = storedPile(ls, k); if (poC.k === k && poC.s === s) return poC.out.slice();
      var raw = JSON.parse(s); if (raw && raw.forEach) raw.forEach(function (id) { id = +id; if (id > 0 && !seen[id]) { seen[id] = 1; out.push(id); } }); poC = { k: k, s: s, out: out.slice(), v: (poC.v || 0) + 1 }; } catch (e) {}
    return out; }
  /* giant wallets (Dec 3 2026, gmoney: 30,000-pet Discard pile, Play "Page Unresponsive"): the { id: 1 } set was rebuilt from the whole pile on
   * every call (the urgency badge asks every 1.2 s: ~0.5 s a call at phone speed). It is now built once per pile version (pileSet, shared inside
   * this file, read only); pileIds hands callers a copy. pileVer(me) = a short key that changes whenever the pile does, for memo keys. */
  var piC = { v: -1, k: null, h: null };
  function pileVer(me) { pileOrder(me); return poC.k + '#' + (poC.v || 0); }
  function pileSet(me) { var key = pileVer(me); if (piC.k === key && piC.h) return piC.h; var h = {}; pileOrder(me).forEach(function (id) { h[id] = 1; }); piC = { k: key, h: h }; return h; }
  function pileIds(me) { return Object.assign({}, pileSet(me)); } /* callers get their own copy (they may change it); this file reads the shared one */
  function pendingHd() { try { var u = root.V2UI, o = u && u.pendingFeedIds && u.pendingFeedIds(); return (o && o.hd) || {}; } catch (e) { return {}; } }
  function discarded(p, me, o) { if (!p || !me || isZ(p)) return null; if (p.hd === me) return 'chain'; o = o || {};
    var pd = o.pend === undefined ? pendingHd() : o.pend; if (pd && has(pd, p.id)) return 'pending';
    var st = o.set === undefined ? pileSet(me) : o.set; if (st && has(st, p.id)) return 'browser'; return null; }
  function onChain(p, me) { return discarded(p, me, { set: null, pend: null }) === 'chain'; }
  function inPile(p, me, set) { var d = p && me ? discarded(p, me, { set: set || null, pend: null }) : null; return d === 'chain' || d === 'browser'; }
  function discardSet(w, me) { var h = pileIds(me), P = ownerPets(w, me), i, p; if (!me) return h;
    for (i = 0; i < P.length; i++) { p = P[i]; if (p && p.owner === me && onChain(p, me)) h[p.id] = 1; }
    return h; }
  /* pileList(w, me, set, dead) (Nov 25 2026, Evan: "they are said to be in discard pile but they aren't"): the pets the Discard pile box SHOWS.
   * It has to be inPile's whole answer, or a pet hidden from My Pets lands nowhere: My Pets hid every on-chain discard, the box listed only
   * this browser's list (set, as { id: 1 } or a Set). dead = the Pet Cemetery tab (browser list only: a dead pet can't be added back on chain). */
  function pileList(w, me, set, dead) { var P = ownerPets(w, me), out = [], i, p, has = set ? (typeof set.has === 'function' ? function (id) { return set.has(id); } : function (id) { return !!set[id]; }) : function () { return false; };
    if (!me) return out;
    for (i = 0; i < P.length; i++) { p = P[i]; if (!p || p.owner !== me || p.released || isZ(p) || !!p.dead !== !!dead) continue; if (has(p.id) || (!dead && onChain(p, me))) out.push(p); }
    return out; }
  /* IN DANGER (Nov 28 2026, Jake: "I don't want my discards, that's why I discarded them"). The "in danger" test (neglected, not Mythic-cared,
   * death block still ahead) was copied into Today, the My Pets line and the urgency badge, and none of them left discarded pets out: Jake's
   * Today card said 2,990 in danger, 1,388 of them pets he had discarded on chain. Every screen asks these two now:
   *   V2Own.atRisk(p, me, tip, o)   this wallet's living pet (not a risen zombie) that starves at p.deathBlock unless fed, and is NOT discarded
   *                                 (o as in discarded(): pass { set, pend } read once outside a loop)
   *   V2Own.riskList(w, me)         every such pet of the wallet, the pile read once */
  function starving(p, me, tip) { return isLiving(p, me, { zombies: false }) && !!p.neglected && !p.mythicCare && p.deathBlock != null && p.deathBlock > tip; } /* discards included: only to say how many were left out */
  function atRisk(p, me, tip, o) { return starving(p, me, tip) && !discarded(p, me, o || {}); }
  /* asked by the urgency badge and the next-step line every 1.2 s and by the My Pets line after every tap: kept while the world, tip, pet count,
   * Discard pile and waiting discards are the same (wallet-ladder, Nov 28 2026: ~100 ms a call at phone speed on 40,000 pets) */
  var RISK = null;
  function riskList(w, me) { if (!w || !me) return []; var o = { set: pileSet(me), pend: pendingHd() }, ks = pileVer(me) + '|' + Object.keys(o.pend || {}).join(','), P0 = w.pets;
    if (RISK && RISK.w === w && RISK.P === P0 && RISK.n === P0.length && RISK.tip === w.tip && RISK.me === me && RISK.ks === ks) return RISK.out.filter(function (p) { return p.owner === me && !p.dead && p.hd !== me; });
    var P = ownerPets(w, me), out = [], i;
    for (i = 0; i < P.length; i++) if (P[i] && P[i].owner === me && atRisk(P[i], me, w.tip, o)) out.push(P[i]);
    RISK = { w: w, P: P0, n: P0.length, tip: w.tip, me: me, ks: ks, out: out }; return out.slice(); }
  /* stamp(w, me): one short text that changes whenever this wallet's answers can (new world object or pets array, pet count, block, this
   * browser's Discard pile, discards waiting to confirm). Timers that recount a wallet every few seconds skip the work while it is the same
   * (wallet-ladder, Nov 28 2026: the next-step line and the spins badge recounted 40,000 pets every 1.2-3 s, ~100 ms each at phone speed). */
  var SW = typeof WeakMap === 'function' ? new WeakMap() : null, swN = 0;
  function stamp(w, me) { if (!w || !me) return ''; var P = w.pets || [], wi = SW && SW.get(w), pi = SW && SW.get(P); if (SW && !wi) { wi = ++swN; SW.set(w, wi); } if (SW && !pi) { pi = ++swN; SW.set(P, pi); }
    pileOrder(me); var pd = pendingHd(); return [wi, pi, P.length, w.tip, me, poC.k + '#' + (poC.v || 0), Object.keys(pd || {}).join(','), w._rev || 0].join('|'); }
  /* w._rev (Dec 4 2026): bumped when the world's pets are changed in place (a block's changed pets, js/v2-split.js diffInPlace / sideOnly): same
   * world object, same list, same count, so the stamp could not see it and every answer kept per stamp stayed old. */
  function touch(w) { if (w) w._rev = (w._rev || 0) + 1; }
  /* kept(w, me): THE living-pet count (Dec 4 2026, shared with the My Pets audit, PR 523: G Money's My Pets line said 30,271 pets while the
   * All chip and the pager said 19,348, the gap was 10,923 on-chain discards). The pets a wallet still has to deal with: living, minus every
   * kind of discard (on chain, a discard burn confirming, this browser's Discard pile), the same test as canEat. Every count next to the list
   * asks this, so they all say one number. Kept while the wallet's answers are the same (stamp). */
  var KEPT = { k: null, out: [] };
  function kept(w, me) { if (!w || !me) return []; var k = stamp(w, me); if (KEPT.k === k) return KEPT.out.slice(); var eo = eatOpts(me), out = living(w, me).filter(function (p) { return !discarded(p, me, eo); }); KEPT = { k: k, out: out }; return out.slice(); }
  /* memo(w, me, key, fn) (Dec 3 2026, tap robot): a whole-wallet answer kept until the world, its pets, the block, the wallet, the pile or the
   * waiting discards change (stamp). For rules answers that walk every pet (spinsLeft walks the whole game), asked on every repaint. */
  var MM = typeof WeakMap === 'function' ? new WeakMap() : null;
  function memo(w, me, key, fn) { if (!w || !MM) return fn(); var st = stamp(w, me), c = MM.get(w); if (!c || c.st !== st) { c = { st: st, v: {} }; MM.set(w, c); }
    if (Object.prototype.hasOwnProperty.call(c.v, key)) return c.v[key]; return (c.v[key] = fn()); }
  function spinsLeft(w, me, tip, pend) { var R = root.V2Rules; pend = pend || []; return memo(w, me, 'spins|' + tip + '|' + pend.join(','), function () { return R.spinsLeft(w, me, tip, pend); }); }
  /* questState(p, b): the away / Nap Time / free-first-quest part of V2Rules.questInfo, without its looks. questInfo also asks shownLooks,
   * which sorts every look copy in the world (copyList): once per Mythic in a list, that froze Gooby's Motel "My cooldowns" and the
   * quest board for 13 s on a big Mythic wallet (Dec 5 2026, places-perf stress world). Same answers (tools/tap-roots-test.js). */
  function questState(p, b) { var R = root.V2Rules; if (!p || !R || !R.questAway) return {}; var q = R.questAway(p, b) ? p.quest : null, Q = q && R.QUESTS && R.QUESTS[q.code];
    return { away: q ? { code: q.code, name: Q ? Q.name : q.code, start: q.start, end: q.end, left: q.end - b, free: !!q.free } : null, napUntil: R.questNapUntil ? R.questNapUntil(p, b) : (R.questNap && R.questNap(p, b) ? p.napUntil : null),
      freeQuest: !!(p.freeQuest && !(p.questHist && p.questHist.length) && !q) }; }
  /* DAY-START PANTRY (Dec 29 2026, found by feed-kind-test on PR 757 at block 982,205): at a game day's first block the Pantry feeds its lists
   * BEFORE any burn of that block (the rules' pantrySweep), but a page's world is swept only to its tip. So for that one block every feed
   * button (Feed my list now, Feed all, Daily chores, Feed selected) offered listed pets the Pantry was about to feed, and the check before
   * signing (it sweeps first: V2Rules.sweptView) refused the burn. dayView(w, me, nb) = the world as a burn landing at nb sees it (that same
   * swept view; the world itself when nb starts no game day or the sweeps change nothing). pantryFed(w, me, nb) = { id: 1 } for each of me's
   * pets the Pantry feeds at nb. Both kept per world and block (memo). */
  var NONE = {};
  function dayView(w, me, nb) { var R = root.V2Rules; if (!w || !me || nb == null || !R || !R.sweptView || !R.day || !R.dayStart || R.dayStart(R.day(nb)) !== nb || (R.pantryOn && !R.pantryOn(nb))) return w;
    return memo(w, me, 'dayView|' + nb, function () { try { return R.sweptView(w, { amount: 1 }, nb - 1, { me: me }) || w; } catch (e) { return w; } }); }
  function pantryFed(w, me, nb) { var W = dayView(w, me, nb); if (W === w) return NONE;
    return memo(w, me, 'pantryFed|' + nb, function () { var o = {}, L = W.pantryLog || [], i, r, add = function (id) { o[id] = 1; };
      for (i = L.length - 1; i >= 0; i--) { r = L[i]; if (!r || r.block < nb) break; if (r.block === nb && r.owner === me) { (r.petIds || []).forEach(add); (r.saved || []).forEach(add); } } return o; }); }
  var api = root.V2Own = { dayView: dayView, pantryFed: pantryFed, pileTouched: pileTouched, kept: kept, questState: questState, touch: touch, eatOpts: eatOpts, memo: memo, spinsLeft: spinsLeft, stamp: stamp, ownerPets: ownerPets, living: living, isLiving: isLiving, isZ: isZ, canEat: canEat, discarded: discarded, onChain: onChain, pendingHd: pendingHd, pileOrder: pileOrder, pileIds: pileIds, pileVer: pileVer, inPile: inPile, discardSet: discardSet, pileList: pileList, atRisk: atRisk, riskList: riskList, starving: starving };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; api.V2Own = api; } /* require(..).V2Own as before; node tools can require it (v2-habits under node) */
})(typeof self !== 'undefined' ? self : this);
