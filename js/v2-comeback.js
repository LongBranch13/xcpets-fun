/* WELCOME BACK + "YOUR WALLET CAN PLAY" (Dec 4 2026, win-back plan ideas 2 and 3, ranked #1 on the ideas inventory; Jake approved the plan).
 * Two one-time screens on Play, for a connected wallet, once the page knows the wallet's burns:
 *   WELCOME BACK       the wallet has burned before and its last burn is 7+ days (1,008 blocks) old: pets still alive, hungry ones,
 *                      pets that passed while it was away (Cemetery link), its best pet, what is new since its last burn (js/xcp-news.js),
 *                      and one big next step (Daily Loot, or feed the hungry ones).
 *   YOUR WALLET CAN PLAY  the wallet holds XCPETS (or is on the rules' holder gift list) and has never burned: what its balance buys at
 *                      today's egg price, the free Holder Welcome Gift when it can claim it (the gift card's own Claim button), and the
 *                      3 steps: claim / hatch, feed once, Daily Loot.
 * Each shows once per wallet per comeback (localStorage 'xcpets-comeback-v1': wallet -> block it was shown at). It waits until no other
 * sheet or reveal is up and the player is not mid-tap (XcpDock.busy). Discarded pets are never counted. DISPLAY ONLY: nothing here burns
 * or signs; its buttons open the page's own Daily Loot, feed sheet, gift card or hatch button, which go through the normal confirm sheet
 * and sign gate. Test: tools/comeback-test.js. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.XcpComeback = api;
  if (root && root.document) api.start();
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';
  var d = root && root.document, KEY = 'xcpets-comeback-v1', AWAY = 1008 /* 7 days of blocks */, BPD = 144;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function seenMap() { try { var o = JSON.parse(ls(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function n0(x) { return Number(x).toLocaleString('en-US', { maximumFractionDigits: 0 }); }
  function n2(x) { return Number(x).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /** decide(f): which screen, or null. Pure (tools/comeback-test.js). f = { me, tip, played, last, seen, balance, gift, alive, hungry, passed, best, egg, news }
   *   played  the wallet has any burn (rows) or owns any pet;  last  block of its newest burn (null when unknown);  seen  block this screen was last shown at
   *   gift    V2Rules.welcomeInfo answer;  balance  XCPETS (null = not read yet). */
  function decide(f) {
    if (!f || !f.me || !(f.tip > 0)) return null;
    if (f.played) {
      /* no pet, grave or loot left that says when: every pet died and was laid to rest (14+ days ago), so the player has been away a while */
      var unknown = !(f.last > 0) && !(f.alive > 0);
      if (!unknown && (!(f.last > 0) || f.tip - f.last < AWAY)) return null;
      if (f.seen && (unknown || f.seen >= f.last)) return null; /* already welcomed back for this absence */
      var days = unknown ? 0 : Math.max(7, Math.round((f.tip - f.last) / BPD));
      return { k: 'back', days: days, alive: f.alive | 0, hungry: f.hungry | 0, passed: f.passed | 0, best: f.best || null, news: f.news || [] };
    }
    if (f.seen) return null;
    var G = f.gift, claim = !!(G && G.listed && !G.claimed && G.on && G.open), soon = !!(G && G.listed && !G.claimed && !G.on && G.gate);
    if (!(f.balance > 0) && !claim && !soon) return null; /* no XCPETS and no gift: the start-for-real card on Play covers it */
    var each = f.egg > 0 ? f.egg * 2 : 0; /* an egg + the one meal that hatches it */
    return { k: 'holder', balance: f.balance > 0 ? f.balance : 0, pets: each && f.balance > 0 ? Math.floor(f.balance / each) : 0, egg: f.egg || 0, claim: claim, soon: soon, gift: G || null, fed: !!f.fed };
  }

  /* ------------------------------------------------------------ the page's facts ------------------------------------------------------------ */
  function eggPrice() { try { var b = d.getElementById('hatchBtn'), m = b && /\(([\d.,]+)\)\s*$/.exec(b.textContent || ''), v = m ? Number(m[1].replace(/,/g, '')) : NaN; return v > 0 ? v : 0; } catch (e) { return 0; } }
  function tier(p) { return (p.mythic ? 5 : 0) + (p.tier | 0); }
  /** facts(): what decide() needs, read once (never per tap). null while the page is still loading the wallet. */
  function facts() {
    var U = root.V2UI, M = root.V2Mock, O = root.V2Own, V = root.V2Rules; if (!U || !U.world || !U.ME || !M || !M.state || !O) return null;
    var me = U.ME, w; try { w = U.world(); } catch (e) { return null; } var S = M.state();
    if (!w || !(w.tip > 0) || !S) return null;
    if (M.updating && M.updating()) return null;
    if (w._view && w._pages && !w._full) return null; /* a fast page: wait until every page of this wallet's pets is in */
    if (w._view && !w._pages && w.players && w.players[me] != null && tries < 10) return null; /* a player whose pet pages haven't come yet: give them ~20 s */
    /* the burn rows when the page has them (a full replay); a fast page has none, so its pets and the rules' player table answer */
    var last = 0, i, r, R = S.rows || []; for (i = 0; i < R.length; i++) { r = R[i]; if (r && r.source === me && r.block_index > last) last = r.block_index; }
    var P = O.ownerPets(w, me), disc = O.discardSet ? O.discardSet(w, me) : {}, alive = 0, passed = 0, best = null, petLast = 0, p;
    for (i = 0; i < P.length; i++) { p = P[i]; if (!p) continue; petLast = Math.max(petLast, p.lastFed || 0, p.hatchBlock || 0);
      if (disc[p.id] || p.released || p.community) continue;
      if (p.dead) { if (last && (p.deathBlock || 0) > last) passed++; continue; }
      alive++; if (!best || tier(p) > tier(best) || (tier(p) === tier(best) && (p.stage | 0) > (best.stage | 0))) best = p; }
    var played = last > 0 || P.length > 0 || !!(w.players && w.players[me] != null); if (petLast > last) last = petLast;
    try { var LI = V && V.lootInfo ? V.lootInfo(w, me, w.tip + 1) : null, lb = LI && LI.last && LI.last.block; if (lb > last) last = lb; } catch (e) { }
    var hungry = 0; try { hungry = O.riskList ? O.riskList(w, me).length : 0; } catch (e) { }
    var gift = null; try { gift = V && V.welcomeInfo ? V.welcomeInfo(w, me, w.tip + 1) : null; } catch (e) { }
    var news = root.XcpNews ? root.XcpNews.since(last, 4) : [];
    return { me: me, w: w, tip: w.tip, played: played, last: last || null, seen: +seenMap()[me] || 0, balance: S.balanceAt ? Number(S.balance) : null,
      gift: gift, alive: alive, hungry: hungry, passed: passed, best: best, egg: eggPrice(), news: news,
      /* "first pet arrives already hatched" (pet:hatchfed, new-player thread): only once its switch-on block is reached */
      fed: !!(V && V.hatchFedGate && V.hatchFedGate() != null && V.hatchFedGate() <= w.tip + 1) };
  }

  /* ------------------------------------------------------------ the screen ------------------------------------------------------------ */
  var CSS = '#cbOv{position:fixed;inset:0;z-index:100010;-webkit-text-size-adjust:100%;text-size-adjust:100%;background:rgba(8,6,20,.82);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:18px 12px;box-sizing:border-box}' +
    '#cbOv .cb-card{position:relative;width:100%;max-width:560px;background:linear-gradient(180deg,#2a1f4a,#161229);color:#f4f1ff;border:4px solid #000;border-radius:16px;box-shadow:0 0 0 3px #ffd23f inset,6px 6px 0 #000;padding:16px 16px 14px;box-sizing:border-box}' +
    '#cbOv .cb-x{position:absolute;top:8px;right:10px;background:none;border:0;color:#fff;font-size:22px;cursor:pointer;min-width:40px;min-height:40px}' +
    '#cbOv .cb-host{display:flex;gap:10px;align-items:center}#cbOv .cb-host img{width:64px;height:64px;image-rendering:pixelated;flex:0 0 auto;animation:cbBob 1.2s steps(2) infinite}' +
    '@keyframes cbBob{50%{transform:translateY(-3px)}}' +
    '#cbOv h2{font:34px/1 Bangers,Impact,sans-serif;letter-spacing:1px;margin:0;color:#ffd23f;text-shadow:3px 3px 0 #000}#cbOv h2 sup{font-size:.45em}' +
    '#cbOv .cb-sub{font-size:15px;line-height:1.4;margin:4px 0 0}' +
    '#cbOv .cb-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0 6px}#cbOv .cb-tile{background:rgba(0,0,0,.3);border:2px solid #000;border-radius:10px;padding:8px 4px;text-align:center}' +
    '#cbOv .cb-tile b{display:block;font:26px/1 Bangers,Impact,sans-serif;letter-spacing:1px;color:#3ddc84}#cbOv .cb-tile.warn b{color:#ff9f43}#cbOv .cb-tile.sad b{color:#c9b8ff}#cbOv .cb-tile span{font-size:12px;opacity:.9}' +
    '#cbOv .cb-best{display:flex;gap:10px;align-items:center;margin:8px 0;padding:8px;background:rgba(0,0,0,.25);border:2px solid #000;border-radius:10px}#cbOv .cb-best canvas{width:64px;height:64px;image-rendering:pixelated}#cbOv .cb-best .pet{width:72px;flex:0 0 auto;overflow:hidden}' +
    '#cbOv h3{font:20px Bangers,Impact,sans-serif;letter-spacing:1px;margin:12px 0 6px;color:#7cd4ff}' +
    '#cbOv .cb-news{list-style:none;margin:0;padding:0;display:grid;gap:6px}#cbOv .cb-news li{display:grid;grid-template-columns:28px 1fr;gap:6px;font-size:14px!important;line-height:1.35}#cbOv .cb-news li *{font-size:inherit}#cbOv .cb-news .cb-i{font-size:20px!important;line-height:1}' +
    '#cbOv .cb-news b{color:#fff}#cbOv a{color:#7cd4ff}' +
    '#cbOv .cb-go{display:block;width:100%;margin:14px 0 6px;font:22px Bangers,Impact,sans-serif;letter-spacing:1px;padding:12px;border:3px solid #000;border-radius:12px;background:#55c35a;color:#fff;text-shadow:2px 2px 0 #000;box-shadow:0 4px 0 #000;cursor:pointer}' +
    '#cbOv .cb-gift{margin:12px 0 4px;padding:10px 12px;border:3px solid #000;border-radius:12px;background:linear-gradient(135deg,#fff3b0,#ffcf40);color:#2b2b2b}#cbOv .cb-gift b{color:#7a3cff}' +
    '#cbOv .cb-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#cbOv .cb-row .q,#cbOv .cb-row a{min-height:40px;display:inline-flex;align-items:center}' +
    '#cbOv .cb-fine{font-size:12px;opacity:.8;text-align:center;margin:8px 0 0}' +
    '@media (max-width:420px){#cbOv h2{font-size:28px}#cbOv .cb-host img{width:48px;height:48px}#cbOv .cb-tile b{font-size:22px}}' +
    '@media (prefers-reduced-motion:reduce){#cbOv .cb-host img{animation:none}}';
  function css() { if (d.getElementById('cbCss')) return; var s = d.createElement('style'); s.id = 'cbCss'; s.textContent = CSS; d.head.appendChild(s); }
  function newsHtml(L) { return L.length ? '<h3>🆕 New since you left</h3><ul class="cb-news">' + L.map(function (r) { return '<li><span class="cb-i" aria-hidden="true">' + r.icon + '</span><span><b>' + esc(r.title) + '.</b> ' + esc(r.line) + '</span></li>'; }).join('') + '</ul>' +
    '<p class="cb-fine"><a href="fixed.html">🛠️ Everything we fixed →</a></p>' : ''; }
  /** html(v): the screen's markup for a decide() answer. Pure enough for node (tools/comeback-test.js). */
  function html(v, opts) {
    opts = opts || {}; var h = '<div class="cb-card" role="document"><button type="button" class="cb-x" data-cb="close" aria-label="Close">✕</button>';
    if (v.k === 'back') {
      var lootUp = !!opts.loot, empty = !v.alive, first = empty ? 'hatch' : v.hungry > 0 && !lootUp ? 'feed' : 'loot';
      h += '<div class="cb-host"><img src="img/theme/sp-peepo.png" alt="" width="64" height="64"><div><h2 id="cbT">WELCOME BACK<sup>®</sup></h2><p class="cb-sub">' + (v.days ? 'You were away about ' + v.days + ' days.' : 'You were away a while.') + ' Your swamp missed you.</p></div></div>' +
        (empty && !v.passed ? '<p class="cb-sub">🪦 Your old pets did not make it while you were gone. Your wallet and your XCPETS are still yours: start a new swamp with one egg, and one meal a day keeps it alive.</p>' :
        '<div class="cb-tiles"><div class="cb-tile"><b>' + n0(v.alive) + '</b><span>still alive</span></div><div class="cb-tile' + (v.hungry ? ' warn' : '') + '"><b>' + n0(v.hungry) + '</b><span>hungry now</span></div><div class="cb-tile sad"><b>' + n0(v.passed) + '</b><span>passed while away</span></div></div>') +
        (v.best ? '<div class="cb-best" data-cb-best="' + v.best.id + '"><div class="pet" id="cbBestPet"></div><div><b>Your best: ' + esc(v.best.name || ('#' + v.best.id)) + '</b> <span class="small">#' + v.best.id + '</span><br><span class="small">' + (v.hungry ? 'Feed the hungry ones today: a pet that misses meals for too long is gone for good.' : 'Everyone is fed. Nice.') + '</span></div></div>' : '') +
        (v.passed ? '<p class="cb-sub">🪦 ' + n0(v.passed) + ' pet' + (v.passed === 1 ? '' : 's') + ' passed while you were away. The best can come back as a zombie in the <a href="cemetery.html">Pet Cemetery</a>.</p>' : '') +
        (first === 'hatch' ? '<button type="button" class="cb-go" data-cb="hatch">🥚 START A NEW SWAMP</button>' : first === 'feed' ? '<button type="button" class="cb-go" data-cb="feed">🍖 FEED MY ' + n0(v.hungry) + ' HUNGRY PET' + (v.hungry === 1 ? '' : 'S') + '</button>' : '<button type="button" class="cb-go" data-cb="loot">🎁 CLAIM TODAY\'S LOOT</button>') +
        '<div class="cb-row">' + (first === 'loot' && v.hungry ? '<button type="button" class="q" data-cb="feed">🍖 Feed ' + n0(v.hungry) + ' hungry</button>' : '') + (first !== 'loot' ? '<button type="button" class="q" data-cb="loot">🎁 Daily Loot</button>' : '') +
        (v.passed ? '<a class="q" href="cemetery.html">🪦 Pet Cemetery</a>' : '') + '<button type="button" class="q" data-cb="close">Let me play</button></div>' + newsHtml(v.news.slice(0, 3));
    } else {
      var G = v.gift || {};
      h += '<div class="cb-host"><img src="img/theme/sp-peepo.png" alt="" width="64" height="64"><div><h2 id="cbT">YOUR WALLET CAN PLAY<sup>®</sup></h2>' +
        '<p class="cb-sub">' + (v.balance > 0 ? 'You hold <b>' + n2(v.balance) + ' XCPETS</b>.' + (v.pets > 1 ? ' At today\'s price that hatches and feeds about <b>' + n0(v.pets) + ' pets</b>.' : '') : 'You held XCPETS before the game opened, so your wallet can play right now.') + '</p></div></div>' +
        (v.claim ? '<div class="cb-gift">🎁 <b>A free starter pack is waiting for you:</b> ' + (G.eggs || 3) + ' Eggs (the last one Golden) + ' + (G.meals || 3) + ' meals in your Pantry to hatch them. Claiming signs one tiny burn: 1 dander of XCPETS plus the Bitcoin fee.' + (G.daysLeft ? ' ' + G.daysLeft + ' day' + (G.daysLeft === 1 ? '' : 's') + ' left.' : '') + '</div>'
          : v.soon ? '<div class="cb-gift">🎁 <b>A free starter pack unlocks for your wallet soon.</b> It shows at the top of Play when it opens.</div>' : '') +
        '<h3>Three steps to your first pet</h3><ul class="cb-news">' +
        (v.claim ? '<li><span class="cb-i" aria-hidden="true">1️⃣</span><span><b>Claim your starter pack.</b> Your 3 eggs land with the next Bitcoin block (about 10 minutes).</span></li>'
          : v.fed ? '<li><span class="cb-i" aria-hidden="true">1️⃣</span><span><b>Get your first pet.</b> It arrives already hatched: one burn pays for the egg and its first meal' + (v.egg ? ' (' + n2(v.egg * 2) + ' XCPETS right now)' : '') + '. It lands with the next Bitcoin block (about 10 minutes).</span></li>'
          : '<li><span class="cb-i" aria-hidden="true">1️⃣</span><span><b>Crack an egg.</b> ' + (v.egg ? 'One egg is ' + n2(v.egg) + ' XCPETS right now.' : 'An egg is a small XCPETS burn.') + ' It lands with the next Bitcoin block (about 10 minutes).</span></li>') +
        (v.fed && !v.claim ? '<li><span class="cb-i" aria-hidden="true">2️⃣</span><span><b>Feed it once a day.</b> One meal a day keeps a pet alive and growing.</span></li>'
          : '<li><span class="cb-i" aria-hidden="true">2️⃣</span><span><b>Feed it once.</b> One meal hatches an egg' + (v.claim ? ', and your Pantry already holds the meals' : '') + '. Then one meal a day keeps a pet alive and growing.</span></li>') +
        '<li><span class="cb-i" aria-hidden="true">3️⃣</span><span><b>Open Daily Loot every day.</b> A free chest with meals or eggs for a 1-dander claim.</span></li></ul>' +
        '<button type="button" class="cb-go" data-cb="' + (v.claim ? 'gift' : 'hatch') + '">' + (v.claim ? '🎁 CLAIM MY STARTER PACK' : v.fed ? '🐣 GET MY FIRST PET' : '🥚 CRACK MY FIRST EGG') + '</button>' +
        '<div class="cb-row"><a class="q" href="practice.html">🎮 Practice free first</a><button type="button" class="q" data-cb="close">Later</button></div>' +
        '<p class="cb-fine">Every burn also pays a small Bitcoin network fee, so keep a little BTC in the same wallet. You see every burn before you sign it.</p>';
    }
    return h + '</div>';
  }
  var shown = false;
  function mark(f) { var m = seenMap(); m[f.me] = f.tip; var k = Object.keys(m); if (k.length > 20) delete m[k[0]]; ls(KEY, JSON.stringify(m)); }
  function busy() { var D = root.XcpDock; if (D && D.busy && D.busy()) return true; if (D && D.sheetUp && D.sheetUp()) return true;
    if (root.V2LifeAnim && root.V2LifeAnim.busy && root.V2LifeAnim.busy()) return true; return !!d.querySelector('.reveal.on, #fvCard, #gaOv, #dlOv'); }
  function close() { var o = d.getElementById('cbOv'); if (o) o.remove(); try { d.body.style.overflow = ''; } catch (e) { } }
  function go(el) { if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (el.focus) try { el.focus({ preventScroll: true }); } catch (e) { } }
  function act(k) {
    if (k === 'close') return close();
    close();
    if (k === 'loot') { var t = d.getElementById('todayCard'); if (t) { go(t); var b = t.querySelector('[data-dl], .dl-chest, button'); if (b) b.focus && b.focus({ preventScroll: true }); } else if (root.V2Loot && root.V2Loot.open) root.V2Loot.open(); return; }
    if (k === 'feed') { var f = d.getElementById('bFeedHungry'); if (f) { go(d.getElementById('bulkRow') || f); f.click(); } return; }
    if (k === 'gift') { var g = d.querySelector('#welcomeGift [data-wg="claim"]'); if (g) { go(d.getElementById('welcomeGift')); g.click(); } else go(d.getElementById('welcomeGift')); return; }
    if (k === 'hatch') { go(d.getElementById('hatchFedBtn') || d.getElementById('hatchBtn')); }
  }
  function show(v, f) {
    shown = true; mark(f); css();
    var ov = d.createElement('div'); ov.id = 'cbOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'cbT');
    ov.innerHTML = html(v, { loot: !!d.getElementById('todayCard') }); d.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) return close(); var b = e.target.closest && e.target.closest('[data-cb]'); if (b) { e.preventDefault(); act(b.getAttribute('data-cb')); } });
    d.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); d.removeEventListener('keydown', esc); } });
    if (v.best && root.V2UI && root.V2UI.cardFor) try { var c = root.V2UI.cardFor(v.best, f.w), slot = d.getElementById('cbBestPet'); if (c && slot) { var cv = c.querySelector('canvas'); slot.appendChild(cv || c); } } catch (e) { }
    var g = ov.querySelector('.cb-go'); if (g) try { g.focus({ preventScroll: true }); } catch (e) { }
  }
  var tries = 0, tm = 0, balAsk = false;
  function tick() {
    if (shown || tries++ > 120) return stop(); /* about 4 minutes of looking, then never again on this load */
    if (busy()) return;
    var f = facts(); if (!f) return;
    if (!f.played && f.balance == null && !balAsk && root.V2Mock && root.V2Mock.readBalance) { balAsk = true; try { root.V2Mock.readBalance({ force: false }); } catch (e) { } return; }
    if (!f.played && f.balance == null && tries < 15) return; /* give the balance a few seconds */
    var v = decide(f); if (v) show(v, f); else stop();
  }
  function stop() { if (tm) clearInterval(tm); tm = 0; }
  function start() {
    if (!d || /practice/.test(location.pathname) || /[?&](comeback=0|fresh)\b/.test(location.search)) return;
    var run = function () { if (!d.body || d.body.getAttribute('data-split') !== 'play') return; tm = setInterval(tick, 2000); };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', run); else run();
  }
  return { decide: decide, html: html, facts: facts, start: start, KEY: KEY, AWAY: AWAY };
});
