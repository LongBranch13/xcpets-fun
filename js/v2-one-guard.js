/* 1-of-1 starving warning (Dec 3 2026, pet-type audit; Jake chose "page warning only"). Display only: no rules, nothing signed by itself.
 * A one-of-a-kind pet (rules p.supreme with of: 1 = granted 1 of 1s like Jacob's five and Santa; a three-way hybrid, whose species string
 * "hyb3:..." no other pet shares) starves like any pet. Once a day before it would starve, every game page shows a red bar above everything:
 * "🚨 Your 1 of 1 <name> #id starves in Xh. Nobody can ever get it back." with a Feed button (the normal one-pet feed sheet, V2UI.feed).
 * Within 2 days it shows in amber. "Later" hides that pet's bar for 3 hours (per device). Mythics never starve, so they never show. */
(function () {
  'use strict';
  var BPD = 144, RED = BPD, AMBER = 2 * BPD, SNOOZE_MS = 3 * 3600e3, KEY = 'xcpets-one-guard-snooze', d = document;
  function ui() { return window.V2UI || null; }
  function isOne(p) { return !!p && ((p.supreme && p.supreme.of === 1) || /^hyb3:/.test(String(p.species || ''))); }
  function name(p) { var V = window.V2Rules, sp = ''; try { sp = V && V.petSpeciesLabel ? V.petSpeciesLabel(p) : V && V.speciesLabel ? V.speciesLabel(p.species) : p.species; } catch (e) { sp = p.species; }
    return (p.name && p.name !== sp ? p.name + ' the ' : '') + sp; }
  function snoozed() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function snooze(id) { var s = snoozed(), now = Date.now(); Object.keys(s).forEach(function (k) { if (s[k] < now) delete s[k]; }); s[id] = now + SNOOZE_MS; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }
  function left(blocks) { var m = Math.max(0, blocks) * 10, h = Math.floor(m / 60); return h >= 24 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : h ? h + 'h' : Math.max(1, m) + ' min'; }
  /** danger(w, me, tip) -> [{ p, left }] the wallet's living, non-Mythic one-of-a-kind pets that starve within 2 days, soonest first. */
  function danger(w, me, tip) { if (!w || !w.pets || !me || tip == null) return [];
    /* Dec 3 2026 replay audit: this ran every 3 s over every pet in the world (250k on a whole-game page); the wallet index is enough */
    /* Dec 6 2026 (Motel, 100k wallet: ~100 ms at phone speed every 3 s, inside taps): one answer per wallet stamp and block (V2Own.memo) */
    if (window.V2Own && V2Own.memo) return V2Own.memo(w, me, 'oneGuard|' + tip, function () { return dangerOf(w, me, tip); }).slice();
    return dangerOf(w, me, tip); }
  function dangerOf(w, me, tip) { var P = window.V2Own && V2Own.ownerPets ? V2Own.ownerPets(w, me) : w.pets;
    var out = []; for (var i = 0; i < P.length; i++) { var p = P[i]; if (p.owner !== me || !isOne(p) || p.dead || p.released || p.community || p.mythicCare || p.stage === 5 || p.ascended || p.zombie || p.deathBlock == null) continue;
      var l = p.deathBlock - tip; if (l <= AMBER) out.push({ p: p, left: l }); }
    return out.sort(function (a, b) { return a.left - b.left; }); }
  var last = '';
  function paint() { var u = ui(); if (!u || !u.ME || !u.world) return; var w; try { w = u.world(); } catch (e) { return; } if (!w) return;
    var tip = (u.S && u.S().tip) || w.tip, s = snoozed(), now = Date.now(), list = danger(w, u.ME, tip).filter(function (x) { return !(s[x.p.id] > now); });
    var key = list.map(function (x) { return x.p.id + ':' + Math.round(x.left / 6); }).join(','); if (key === last) return; last = key;
    var bar = d.getElementById('oneGuard'); if (!list.length) { if (bar) bar.remove(); return; }
    if (!bar) { bar = d.createElement('div'); bar.id = 'oneGuard'; bar.setAttribute('role', 'alert'); d.body.insertBefore(bar, d.body.firstChild); }
    var x = list[0], red = x.left <= RED, more = list.length - 1;
    /* Dec 3 2026 replay audit (fresh-eyes player, Pixel): a sticky bar at z-index 9999 sat over the header's ☰ menu and the page on every
     * scroll for big wallets. It is now a normal strip at the top of the page: seen on arrival, scrolls away, covers nothing. */
    bar.style.cssText = 'position:relative;z-index:5;padding:10px 14px;font:600 14px/1.35 system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;text-align:center;color:#fff;background:' + (red ? '#b3141c' : '#a35a00');
    bar.innerHTML = '<span>' + (red ? '🚨' : '⚠️') + ' Your 1 of 1 <b>' + esc(name(x.p)) + ' #' + x.p.id + '</b> starves in <b>' + left(x.left) + '</b>. Nobody can ever get it back.' +
      (more ? ' (+' + more + ' more one-of-a-kind pet' + (more === 1 ? '' : 's') + ' hungry)' : '') + '</span>' +
      '<button type="button" data-og="feed" style="font:inherit;padding:4px 12px;border-radius:8px;border:0;background:#fff;color:#111;cursor:pointer">🍖 Feed it</button>' +
      '<button type="button" data-og="later" style="font:inherit;padding:4px 10px;border-radius:8px;border:1px solid #fff8;background:transparent;color:#fff;cursor:pointer">Later</button>';
    bar.querySelector('[data-og=feed]').onclick = function () { var v = ui(); if (v && v.feed) v.feed(x.p.id); };
    /* "Later" means later for all of them: a wallet with many one-of-a-kind hybrids got the next pet's bar after every tap */
    bar.querySelector('[data-og=later]').onclick = function () { list.forEach(function (y) { snooze(y.p.id); }); last = ''; paint(); }; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  window.V2OneGuard = { isOne: isOne, danger: danger, RED: RED, AMBER: AMBER };
  if (typeof document === 'undefined' || !d.body || /practice/.test(location.pathname)) return;
  setInterval(function () { try { paint(); } catch (e) { } }, 3000);
})();
