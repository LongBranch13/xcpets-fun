/* gear-tidy (Dec 4 2026, gear audit + never-built list #9 "Clean up my gear"; Jake: "Yes, after gear clean-up"). Page only: every burn is the
 * rules' own Gear Forge plan (V2Rules.forgePlan), the same ones the Forge door sends one at a time. No rule, price or burn change.
 * 🧹 Clean up my gear opens one sheet with the three forge jobs in the order that wastes nothing:
 *   1. 🎽 Gear up: the best spare pieces onto your pets (pet:gearup),
 *   2. ⚗️ Fuse: every 3 spare copies of a piece into 1 of the next rarity (pet:fuse),
 *   3. 🔨 Smash: the Common, Uncommon and Rare spares left into Gear Dust (pet:smash:R; one copy of every piece and every Legendary kept).
 * The older one-tap clean-up (V2GearCrate.cleanGo: smash only, in the Dress drawer and on the gear crate) now opens this sheet, so there is
 * one clean-up and it never smashes a spare that Gear up would have put on a pet.
 * Each is one burn of the forge price. A step waits while an earlier one is still on its way (V2Mock.myPending), because burns in the same
 * block may land in any order and smashing first could grind a piece Gear up wanted. The numbers are worked out only when the sheet opens,
 * in slices, never on page load. Test: node tools/gear-tidy-test.js */
(function (window) {
  'use strict';
  var STEPS = [
    { kind: 'gearup', arg: null, icon: '🎽', name: 'Gear up', what: 'Puts your best spare pieces on the pets that gain the most.' },
    { kind: 'fuse', arg: null, icon: '⚗️', name: 'Fuse', what: 'Every 3 spare copies of a piece become 1 piece of the next rarity.' },
    { kind: 'smash', arg: 2, icon: '🔨', name: 'Smash spares', what: 'Turns the Common, Uncommon and Rare spares left into Gear Dust. One copy of every piece and every Legendary is always kept.' }]; /* arg 2 = up to Rare, the same as the one-tap clean-up it replaces (V2GearCrate.CLEAN_TOP) */
  var TAG = { gearup: /^pet:gearup\b/i, fuse: /^pet:fuse\b/i, smash: /^pet:smash:/i };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 8 }); };
  /* ---------- pure (tested) ---------- */
  /** waitFor(i, pendTags) -> the index of an earlier step still on its way (so step i must wait), or -1 */
  function waitFor(i, pendTags) { for (var k = 0; k <= i; k++) { var re = TAG[STEPS[k].kind]; if ((pendTags || []).some(function (t) { return re.test(String(t)); })) return k; } return -1; }
  /** nextStep(res, pendTags) -> the one step to do now: the first with something to do, unless a step up to it is still on its way (-1).
   * Only that step gets a button, so the order (gear up, fuse, smash) can never be skipped. */
  function nextStep(res, pendTags) { for (var i = 0; i < (res || []).length; i++) { if (waitFor(i, pendTags) >= 0) return -1; if (res[i].v && res[i].v.ok) return i; } return -1; }
  /** line(kind, v) -> what the step will do, in words, from the rules' preview */
  function line(kind, v) { if (!v || !v.ok) return (v && v.why) || 'Nothing to do.';
    if (kind === 'gearup') return fmt(v.n) + ' piece' + (v.n === 1 ? '' : 's') + ' onto ' + fmt(v.pets) + ' pet' + (v.pets === 1 ? '' : 's') + (v.gain ? ', +' + fmt(v.gain) + ' gear power' : '');
    if (kind === 'fuse') return fmt(v.used) + ' spare pieces fuse into ' + fmt(v.n) + ' better one' + (v.n === 1 ? '' : 's') + ([1, 2, 3].filter(function (t) { return v.upTo && v.upTo[t]; }).map(function (t) { return ' · ' + fmt(v.upTo[t]) + ' ' + ['', 'Uncommon', 'Rare', 'Legendary'][t]; }).join(''));
    if (kind === 'smash') return fmt(v.n) + ' spare piece' + (v.n === 1 ? '' : 's') + ' into ' + fmt(v.dust) + ' Gear Dust (you have ' + fmt(v.before) + ')';
    return ''; }
  /** plans(V, w, me, b) -> [{ step, v }] the rules' forge plans for the three steps (pure: the rules decide everything) */
  function plans(V, w, me, b) { return STEPS.map(function (s) { var v; try { v = V.forgePlan(w, me, s.kind, s.arg, b); } catch (e) { v = { ok: false, why: 'could not be checked: ' + (e && e.message || e) }; } return { step: s, v: v }; }); }
  if (typeof module !== 'undefined' && module.exports) module.exports = { STEPS: STEPS, nextStep: nextStep, waitFor: waitFor, line: line, plans: plans };
  if (!window.document) return;
  var document = window.document, $ = function (id) { return document.getElementById(id); };
  function U() { return window.V2UI || null; }
  function W() { try { return U() && U().world ? U().world() : null; } catch (e) { return null; } }
  function ME() { return (U() && U().ME) || (window.V2Mock && V2Mock.ME) || null; }
  function pend(me) { try { return (window.V2Mock && V2Mock.myPending ? V2Mock.myPending(me) : []).map(function (x) { return x.tag; }); } catch (e) { return []; } }
  var T = { open: false, res: null, tip: 0, after: null };
  function sheet() { var o = $('gtSheet'); if (o) return o; o = document.createElement('div'); o.id = 'gtSheet'; o.className = 'gt-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Clean up my gear');
    o.addEventListener('click', function (e) { var tg = /** @type {Element} */ (e.target); if (tg === o || tg.closest('[data-gtclose]')) close(); var g = tg.closest('[data-gtgo]'); if (g) go(+g.getAttribute('data-gtgo')); });
    document.body.appendChild(o); return o; }
  function close() { var o = $('gtSheet'); if (o) o.remove(); T.open = false; document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  /* work the three previews out one per tick, so a huge stash never freezes a tap */
  function compute(cb) { var V = window.V2Rules, w = W(), me = ME(); if (!V || !V.forgePlan || !w || !me) return cb(null); var b = (w.tip || 0) + 1, out = [], i = 0;
    (function next() { if (i >= STEPS.length) return cb(out); var s = STEPS[i++], v; try { v = V.forgePlan(w, me, s.kind, s.arg, b); } catch (e) { v = { ok: false, why: 'could not be checked' }; } out.push({ step: s, v: v }); setTimeout(next, 0); })(); }
  function paint() { var o = sheet(), me = ME(), view = !!(U() && U().viewOnly && U().viewOnly()), P = pend(me), R = T.res;
    var h = '<div class="gt-box"><h3>🧹 Clean up my gear</h3><p class="small">Three Gear Forge jobs, in the order that wastes nothing. Each is one burn of ' + fmt(R && R[0] && R[0].v && R[0].v.amount || 0.00000001) + ' XCPETS. Do them one at a time: the next waits until the last one lands.</p>';
    if (!R) h += '<p class="gt-wait">Sorting through your gear…</p>';
    else { var act = nextStep(R, P); h += '<ol class="gt-steps">' + R.map(function (r, i) { var wait = waitFor(i, P), on = r.v && r.v.ok, earlier = i > 0 && waitFor(i - 1, P) >= 0;
      var st = wait === i ? '<span class="gt-st">⏳ On its way, waiting for the block</span>' : earlier ? '<span class="gt-st">⏳ Waits for step ' + (waitFor(i - 1, P) + 1) + ' to land</span>' : on && act >= 0 && i > act ? '<span class="gt-st">Next, after step ' + (act + 1) + '</span>' : '';
      return '<li class="gt-step' + (on ? '' : ' gt-off') + '"><div class="gt-h"><b>' + r.step.icon + ' ' + (i + 1) + '. ' + esc(r.step.name) + '</b></div><div class="small muted">' + esc(r.step.what) + '</div>' +
        '<div class="gt-do">' + esc(line(r.step.kind, r.v)) + '</div>' + st +
        (on && i === act ? '<button type="button" class="btn gt-go" data-gtgo="' + i + '"' + (view ? ' disabled' : '') + '>' + r.step.icon + ' ' + esc(r.v.label || r.step.name) + '</button>' : '') + '</li>'; }).join('') + '</ol>' +
        (R.every(function (r) { return !r.v || !r.v.ok; }) ? '<p class="gt-done">✨ Spotless. Every pet wears its best and nothing is left to fuse or smash.</p>' : ''); }
    if (view) h += '<p class="small">👀 View only: connect the wallet that owns this gear to burn.</p>';
    h += '<div class="gt-row"><button type="button" class="q" data-gtclose>Close</button></div></div>';
    o.innerHTML = h; }
  function go(i) { var R = T.res, r = R && R[i], u = U(); if (!r || !r.v || !r.v.ok || !u || !u.confirmPlans) return;
    close(); /* the confirm sheet comes next and must be on top; this sheet opens again once the burn is sent (the next step then waits for it) */
    u.confirmPlans('🧹 ' + r.v.label, [{ tag: r.v.tag, amount: r.v.amount, label: r.v.label }], function () { if (T.after) { try { T.after(); } catch (e) { } T.after = null; } setTimeout(open, 400); }); }
  /** open(): the clean-up sheet */
  function open() { T.open = true; T.res = null; T.tip = (W() || {}).tip || 0; paint(); document.addEventListener('keydown', onKey); compute(function (x) { T.res = x; if (T.open) paint(); }); }
  /* a new block: pending burns may have landed, so work it out again (only while the sheet is open) */
  setInterval(function () { if (!T.open) return; var w = W(); if (w && w.tip !== T.tip) { T.tip = w.tip; compute(function (x) { T.res = x; if (T.open) paint(); }); } else if (T.res) paint(); }, 5000);
  function button() { var P = $('invPanel'), h = P && P.querySelector('h2'); if (!h || $('gtOpen') || !window.V2Rules || !V2Rules.forgePlan) return; if (V2Rules.forgeOn && !V2Rules.forgeOn((((W() || {}).tip) || 0) + 1)) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'gtOpen'; b.className = 'btn gt-open'; b.textContent = '🧹 Clean up my gear'; b.title = 'Gear up, fuse and smash spares, one step at a time';
    b.onclick = open; h.parentNode.insertBefore(b, h.nextSibling); }
  function css() { if ($('gtCss')) return; var st = document.createElement('style'); st.id = 'gtCss';
    st.textContent = '.gt-open{margin:6px 0 10px}.gt-ov{position:fixed;inset:0;z-index:2147483001;background:rgba(10,5,20,.78);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px}' +
      '.gt-box{width:min(520px,100%);background:#1a0d1f;color:#fff4d6;border:4px solid #000;box-shadow:6px 6px 0 #000;padding:14px;display:flex;flex-direction:column;gap:10px}.gt-box h3{font-family:Bangers,Impact,sans-serif;font-size:26px;letter-spacing:1px;color:#ffc93c;margin:0;text-shadow:2px 2px 0 #000}' +
      '.gt-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.gt-step{border:2px solid #000;background:#1a0d1f;padding:8px;box-shadow:inset 4px 0 0 #3ddc84;display:flex;flex-direction:column;gap:4px}.gt-step.gt-off{box-shadow:inset 4px 0 0 #555;opacity:.75}' +
      '.gt-do{font-weight:bold}.gt-st{font-size:12px;color:#ffc93c}.gt-go{align-self:flex-start}.gt-done{font-weight:bold;color:#3ddc84}.gt-wait{opacity:.8}.gt-row{display:flex;justify-content:flex-end}';
    (document.head || document.documentElement).appendChild(st); }
  window.V2GearTidy = { open: open, close: close };
  /* one clean-up: the Dress drawer's and the gear crate's 🔨 Clean up buttons open this sheet (their label still shows the smash count) */
  function adopt() { var C = window.V2GearCrate; if (!C || C.__tidy || !C.cleanGo) return !!(C && C.__tidy); C.__tidy = 1; var o = C.cleanGo;
    C.cleanGo = function (w, me, confirm, after) { var v = C.cleanView(w, me); if (!v || !v.ok) return v; open(); if (typeof after === 'function') T.after = after; return v; }; C.cleanGo.__old = o; return true; }
  function boot() { css(); var k = 0, ta = setInterval(function () { if (adopt() || ++k > 240) clearInterval(ta); }, 500); var n = 0, t = setInterval(function () { button(); if ($('gtOpen') || ++n > 240) clearInterval(t); }, 500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
