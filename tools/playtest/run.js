/* Play-test robot (Nov 25 2026, Jake: "I've tried and tried to find all the bugs but there are just too many, it's overwhelming").
 * Plays the game like a player, on a phone-sized and a desktop-sized screen, against the local rig (tools/playtest/rig.js: the real
 * world from api/boot.json + a pretend chain), with a pretend XCP Wallet that records burns and never signs anything:
 * opens the game, checks every price against a full replay of the rules (tools/playtest/oracle.js), hatches one egg and a pack,
 * lets the block land and waits for the eggs to show up like a player would, selects all + discards + cancels at scale, feeds,
 * opens the Grinder, a pet page, gifts, and walks the other places (Fight, Breed, Raid, Cemetery, Spam City, Pantheon, Rankings...).
 * Fails on: freezes (a main-thread task over --freeze ms, default 1000), script errors, a price that differs from the rules,
 * a pop-up that never opens, a button that does nothing, a burn result that never shows, and layout problems inside open sheets
 * (tools/layout-check/audit.js when present).
 *
 *   node tools/playtest/rig.js &          (prints "ready")
 *   node tools/playtest/run.js [--sizes phone,desktop] [--flows hatch,select] [--wallet addr|biggest] [--out previews/playtest] [--shots]
 *
 * Known, accepted findings: tools/playtest/allow.txt (any part of "flow | size | kind | detail"). Exit 1 on anything else. */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..');
const BASE = opt('--base', 'http://127.0.0.1:8080').replace(/\/+$/, ''), SYNC = opt('--sync', 'http://127.0.0.1:8125').replace(/\/+$/, '');
const OUT = path.resolve(ROOT, opt('--out', 'previews/playtest')), SHOTS = A.includes('--shots');
const FREEZE = +opt('--freeze', 1000);
/* the first paint of a page builds the whole wallet (2,000+ pets) once; it may hold the page up to 2 s. Every press after that: 1 s. */
const FREEZE_LOAD = +opt('--freeze-load', 2000);
/* The wallet the robot plays (--wallet): a real wallet with about 2,000 living pets and 12,000 graves, the size of a keen player.
 * Evan's wallet grew to 40,000+ living pets on Nov 25 2026 (Shock Boxes) and every step's timing became a coin toss; it runs as the
 * separate 'big wallet' job (--wallet evan), which reports but does not block a merge. */
const WALLETS = { keen: 'bc1pd8pantl2vmvdf5uvtvvn0r3xnnuxvp0wln8xmlxqmykxfnte3mwqmes2ut', evan: 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd' };
const EVAN = WALLETS.keen;
const sizes = opt('--sizes', 'phone,desktop').split(',').filter(s => L.SIZES[s]);
const only = opt('--flows', '') ? opt('--flows').split(',') : null;
const report = [];
let FLOW = '', SIZE = '';
function problem(kind, detail) { report.push({ flow: FLOW, size: SIZE, kind, detail: String(detail).slice(0, 3000) }); console.log('   ✗ ' + kind + ': ' + String(detail).slice(0, 200)); }
function ok(msg) { console.log('   ✓ ' + msg); }
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6 * Math.max(1, Math.abs(b));
const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 8 });
function getJson(u) { return new Promise((res) => require('http').get(u, r => { let s = ''; r.on('data', d => { s += d; }); r.on('end', () => { try { res(JSON.parse(s)); } catch (e) { res(null); } }); }).on('error', () => res(null))); }
async function truth(me) { const t = await getJson(SYNC + '/_t/truth?me=' + encodeURIComponent(me)); if (!t || t.error) throw new Error('referee failed: ' + (t && t.error)); return t; }

/* What froze? With --why-freeze (or PT_PROF=1) every page load is sampled (Chrome's profiler, 1 ms) and a freeze report names
 * the busiest functions during the long stretches of work, e.g. "draw v2-petdex.js:116 1200ms". */
const WHY = A.includes('--why-freeze') || !!process.env.PT_PROF;
function busiest(profile, budget) {
  const byId = {}, par = {}; profile.nodes.forEach(n => { byId[n.id] = n; (n.children || []).forEach(c => { par[c] = n.id; }); });
  const idle = id => byId[id].callFrame.functionName === '(idle)';
  const runs = []; let cur = null;
  profile.samples.forEach((id, i) => { const dt = (profile.timeDeltas[i] || 0) / 1000; if (idle(id)) { if (cur && cur.ms >= budget * 0.6) runs.push(cur); cur = null; return; } (cur = cur || { ms: 0, ids: [] }).ms += dt; cur.ids.push([id, dt]); });
  if (cur && cur.ms >= budget * 0.6) runs.push(cur);
  const incl = {};
  runs.forEach(r => r.ids.forEach(([id, dt]) => { const seen = new Set(); for (let x = byId[id]; x; x = byId[par[x.id]]) { const cf = x.callFrame; if (!cf.url && !/^\((program|garbage collector)\)$/.test(cf.functionName)) continue; const k = (cf.functionName || '(anon)') + ' ' + cf.url.split('/').pop().split('?')[0] + ':' + (cf.lineNumber + 1); if (!seen.has(k)) { seen.add(k); incl[k] = (incl[k] || 0) + dt; } } }));
  /* Nov 28 2026: plus the top self time (the line that is itself slow, not just on the stack), so a report says where the time really goes */
  const self = {}; runs.forEach(r => r.ids.forEach(([id, dt]) => { const cf = byId[id].callFrame; const k = (cf.functionName || '(anon)') + ' ' + (cf.url || '').split('/').pop().split('?')[0] + ':' + (cf.lineNumber + 1); self[k] = (self[k] || 0) + dt; }));
  return Object.entries(incl).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + Math.round(v) + 'ms').join(', ') +
    '\n       self: ' + Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + Math.round(v) + 'ms').join(', ');
}

/* ------------------------------------------------------------------ a player's hands */
function hands(pg) {
  let cdp = null;
  const H = {
    pg,
    async open(page) {
      const t0 = Date.now();
      if (WHY) { try { if (!cdp) { cdp = await pg.context().newCDPSession(pg); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); } await cdp.send('Profiler.stop').catch(() => {}); await cdp.send('Profiler.start'); } catch (e) { cdp = null; } }
      pg.__robotNav = Date.now(); /* the robot's own page change: a script it cuts off mid-load is not the page's fault (see 'pageerror' below) */
      await pg.goto(BASE + '/' + page, { waitUntil: 'domcontentloaded', timeout: 90000 });
      /* petdex.html paints once the wallet's pets are in (js/v2-petdex.js waits for them): on a 40,000-pet wallet a busy runner took longer than
       * the 2 s + pop-up wait and the robot read the empty frame (Nov 27 2026, '542 characters') */
      const game = /^(play|fight|breed|rare-room|raid|cemetery|shop|pet|petdex)\.html/.test(page);
      if (game && !(await L.worldReady(pg, 180000))) { problem('no-world', page + ': the pets never loaded (3 min)'); return false; }
      await pg.waitForTimeout(game ? 3500 : 2000);
      const s = (Date.now() - t0) / 1000; if (s > 30) problem('slow-load', page + ' took ' + s.toFixed(0) + ' s to show pets'); else ok(page + ' loaded in ' + s.toFixed(1) + ' s');
      return true;
    },
    /* close what a player would close first: the welcome / arrival / farewell scenes, life scenes ("tap to skip"), the "while you
     * were away" box reveal (Later keeps the eggs in the pill) and Coach Peepo's tips. Pop-ups open one after another on a
     * returning wallet, so it keeps going until nothing new shows for a moment. Never touches the Sign & burn sheet. */
    async dismiss(ms, keep) { /* keep: a css selector for the sheet the flow came to test (the Grinder): never closed */
      const until = Date.now() + (ms || 0);
      for (let i = 0; i < 24; i++) {
        const hit = await pg.evaluate((keep) => {
          const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden'; };
          const la = document.querySelector('.la-ov'); if (la) { la.click(); return 'life scene'; }
          const WORDS = /^\s*(Skip|Got it|Close|✕|×|OK|Later|Not now|Continue)\s*$/i;
          const boxes = [...document.querySelectorAll('.reveal.on, .tut-tip, [role=dialog]')].filter(e => e.id !== 'confirmBox' && !e.closest('#confirmBox') && !(keep && e.closest(keep)) && vis(e));
          for (const box of boxes) { const btn = [...box.querySelectorAll('button')].find(x => WORDS.test(x.textContent || '') && vis(x) && !x.disabled); if (btn) { btn.click(); return (box.id || box.className) + ': ' + btn.textContent.trim(); } }
          return '';
        }, keep || '').catch(() => '');
        if (!hit) { if (Date.now() >= until) break; await pg.waitForTimeout(1000); continue; }
        await pg.waitForTimeout(600);
      }
    },
    /* is a scene, box reveal or dialog (never the Sign & burn sheet) on screen right now? */
    async scene() { return pg.evaluate(() => [...document.querySelectorAll('.reveal.on, .la-ov, .tut-tip, [role=dialog]')].some(e => e.id !== 'confirmBox' && !e.closest('#confirmBox') && e.getBoundingClientRect().width > 2 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden')).catch(() => false); },
    /* press a visible button by its words (regex) or css, like a finger would. Returns false (and reports) when there is none. */
    async press(what, why, opts) {
      opts = opts || {};
      const loc = typeof what === 'string' && /^[#.\[]/.test(what) ? pg.locator(what) : pg.locator('button, a, [role=button], summary, label').filter({ hasText: what });
      const el = loc.filter({ visible: true }).first();
      if (!(await el.count())) { if (!opts.quiet) problem('missing-button', (why || String(what)) + ': no visible button'); return false; }
      await el.evaluate(n => n.scrollIntoView({ block: 'center', inline: 'center' })).catch(() => {}); /* a thumb brings a button to the middle of the screen */
      const t = await now(pg); H.from = pg.url();
      /* heartbeat: the page writes the time every 200 ms, so if the press opens another page the robot can still tell whether the old one
       * froze before it left (sessionStorage outlives the page change in the same tab) */
      await pg.evaluate(() => { clearInterval(window.__ptBeat); try { sessionStorage.setItem('pt-beatmax', '0'); } catch (e) {} let last = 0; const b = () => { const t = Date.now(); try { if (last && t - last > +sessionStorage.getItem('pt-beatmax')) sessionStorage.setItem('pt-beatmax', String(t - last)); sessionStorage.setItem('pt-beat', String(t)); } catch (e) {} last = t; }; b(); window.__ptBeat = setInterval(b, 200); }).catch(() => {});
      /* something popped up in front (a fight replay, Coach Peepo)? a player closes it first, then presses again */
      let pressed = false;
      /* did the tap land? The browser robot's click also waits for the page it opens, so a slow page change (or a page busy after the
       * tap) makes click() time out although the tap went through. A capture listener notes each tap in sessionStorage: a tap that
       * landed, a page that changed, or a page too busy to answer right after the tap counts as pressed (freezes() then judges the wait). */
      const t0tap = Date.now();
      /* Nov 26 2026: only a real tap (isTrusted: the robot's own finger, never a page's or dismiss()'s el.click()) on THIS button counts.
       * Any click used to count, so a Close pressed by dismiss() could pass for the button's tap and hide a button that really was blocked. */
      await el.evaluate(n => { document.querySelectorAll('[data-pt-press]').forEach(x => x.removeAttribute('data-pt-press')); n.setAttribute('data-pt-press', '1'); }).catch(() => {});
      await pg.evaluate(() => { if (window.__ptTap) return; window.__ptTap = 1; document.addEventListener('click', (e) => { try { if (e.isTrusted && e.target && e.target.closest && e.target.closest('[data-pt-press]')) sessionStorage.setItem('pt-tap', String(Date.now())); } catch (x) {} }, true); }).catch(() => {});
      const landed = async () => { if (pg.url() !== H.from) return true; const v = await Promise.race([pg.evaluate(() => +sessionStorage.getItem('pt-tap') || 0).catch(() => 0), new Promise(r => setTimeout(() => r(-1), 1500))]); return v === -1 || v >= t0tap; };
      /* a tap that is reported 'covered' can still have landed earlier: on a 40,000-pet page an earlier tap is handled seconds late and opens
       * its own sheet over the button (Gift several pets: 'covered by #gfBox', the very picker it opened). Only a recorded real tap on this
       * button counts then; a busy page alone does not. */
      const tapped = async () => { const v = await Promise.race([pg.evaluate(() => +sessionStorage.getItem('pt-tap') || 0).catch(() => 0), new Promise(r => setTimeout(() => r(0), 1500))]); return v >= t0tap; };
      const tap = async (o) => { try { await el.click(o); return true; } catch (e) { if (/intercepts pointer events/.test(e.message) ? await tapped() : await landed()) return true; throw e; } };
      const onTop = () => el.evaluate(n => { const r = n.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === n || n.contains(t)); }).catch(() => false);
      try { await tap({ timeout: 2500 }); pressed = true; } catch (e0) { await H.dismiss(2500); await pg.waitForTimeout(400); }
      /* a button that wobbles (the hatch buttons wiggle) never counts as 'stable' to the browser robot, but a finger taps it fine:
       * if nothing covers its middle, tap it there */
      if (!pressed && await onTop()) { try { await tap({ force: true, timeout: 2500 }); pressed = true; } catch (e1) {} }
      /* scenes can come one after another (a life scene after an arrival): close again and look once more */
      if (!pressed) { await H.dismiss(3000); if (await onTop()) { try { await tap({ force: true, timeout: 2500 }); pressed = true; } catch (e2) {} } }
      /* a big wallet can put scenes up one after another (fight replays, a hatch box, an arrival) while the list redraws under them:
       * close them again and tap once more, up to 3 times, before calling the button blocked (a player would keep closing them too) */
      for (let k = 0; k < 3 && !pressed; k++) { if (!(await H.scene())) break; await H.dismiss(4000); await el.evaluate(n => n.scrollIntoView({ block: 'center', inline: 'center' })).catch(() => {});
        if (await onTop()) { try { await tap({ force: true, timeout: 2500 }); pressed = true; } catch (e3) {} } }
      /* a scene can also arrive late (the hatch scene plays when a 40,000-pet page notices new eggs, ~30 s in): one more close and tap */
      if (!pressed) { try { await tap({ timeout: 5000 }); pressed = true; } catch (e4) { if (await H.scene()) { await H.dismiss(4000); await el.evaluate(n => n.scrollIntoView({ block: 'center', inline: 'center' })).catch(() => {}); } } }
      try { if (!pressed) await tap({ timeout: 5000 }); } catch (e) { const by = (e.message.match(/<[^>]+>(?: from <[^>]+> subtree)? intercepts pointer events/g) || []).pop(); await H.shot('blocked');
        const top = await el.evaluate(n => { const r = n.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!t) return ''; const c = t.closest('[id]'); return (t.tagName + '.' + String(t.className).slice(0, 40) + (c ? ' in #' + c.id : '') + ' "' + (t.innerText || '').replace(/\s+/g, ' ').slice(0, 50) + '"'); }).catch(() => '');
        problem('button-blocked', (why || String(what)) + ': ' + (by ? 'covered by ' + (top || by) : e.message.split('\n')[0])); return false; }
      await pg.waitForTimeout(opts.wait || 900);
      await H.freezes(t, why || String(what));
      return true;
    },
    async freezes(since, what, budget) {
      let ms = await L.responsive(pg, 10000);
      /* the press opened another page (Open ▸ -> pet.html): the old page stops answering while the browser swaps pages, which on a slow
       * machine with a 40,000-pet wallet can take longer than 10 s. That is a page change, not a freeze: wait for the new page (30 s) and
       * ask it instead. A page that never leaves, or a new page that does not answer within 10 s, is still a freeze. */
      if (ms < 0 && H.from) { const t1 = Date.now(); while (Date.now() - t1 < 30000 && pg.url() === H.from) await pg.waitForTimeout(500);
        if (pg.url() !== H.from) { await pg.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {}); ms = await L.responsive(pg, 10000); if (ms >= 0) ok(what + ': opened ' + pg.url().replace(/^.*\//, '') + ' (the page change took over 10 s)'); } }
      /* the heartbeat's longest gap (and, if the press opened another page, the old page's last beat vs the moment the new page started):
       * over 10 s means the page froze, even if it then answered or left */
      const beat = () => pg.evaluate(() => ({ last: +sessionStorage.getItem('pt-beat') || 0, max: +sessionStorage.getItem('pt-beatmax') || 0, t0: performance.timeOrigin, now: Date.now() })).catch(() => null);
      if (H.from) { let hb = await beat(); if (!hb) { await pg.waitForTimeout(1000); await pg.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {}); hb = await beat(); } /* the page was swapped under the question: ask the new one */
        const moved = pg.url() !== H.from;
        const gap = hb && hb.last ? Math.round(Math.max(hb.max, (moved ? hb.t0 : hb.now) - hb.last)) : 0;
        if (gap > 10000) { problem('freeze', what + ': the page froze for ' + (gap / 1000).toFixed(1) + ' s' + (moved ? ' before the next page opened' : '')); return; } }
      if (ms < 0) { problem('freeze', what + ': the page stopped answering for 10 s'); return; }
      const long = (await L.longSince(pg, since)).filter(x => x.ms > (budget || FREEZE));
      if (long.length) problem('freeze', what + ': page froze for ' + Math.max(...long.map(x => x.ms)) + ' ms');
      if (long.length && cdp) { try { const { profile } = await cdp.send('Profiler.stop'); console.log('     busiest while frozen: ' + busiest(profile, budget || FREEZE)); await cdp.send('Profiler.start'); } catch (e) {} }
    },
    /* a player's page finishes its background check (the newest blocks + this wallet's pets) within a few seconds of opening */
    async settled() { const t0 = Date.now(); for (let i = 0; i < 30; i++) { if (await pg.evaluate(() => { const S = V2Mock.state(); return !!(S.verified || S.viewChecked || !S.view); }).catch(() => true)) break; await pg.waitForTimeout(2000); }
      const s = (Date.now() - t0) / 1000; if (s > 45) problem('slow-check', 'the page took ' + s.toFixed(0) + ' s to finish checking the newest blocks'); },
    /* calm(): wait like a player for a big wallet to finish arriving before touching it (Nov 26 2026). On Evan's 40,000-pet wallet My Pets
     * keeps growing for a while after the first paint (owner pages arrive in batches: 40,190 -> 40,366), and a press in that stretch
     * measured the loading, not the button (Select 'froze' 1.3 s, Cancel 'lost' pets that had only just arrived). Waits until the list
     * size holds still for 3 looks in a row and the page ran no long task for 1.5 s (up to 90 s), then closes any scene that came up
     * meanwhile. A list that never stops changing is reported, so a real loading loop is still caught. */
    async calm(what) { const t0 = Date.now(); let last = -1, same = 0, n = -1;
      while (Date.now() - t0 < 90000) { await pg.waitForTimeout(1500);
        const s = await pg.evaluate(() => { let n = -1; try { n = V2UI.mine(V2Mock.world()).length; } catch (e) {} const L = (window.__pt && window.__pt.long) || [], end = L.length ? Math.max(...L.map(x => x.at + x.ms)) : 0; return { n, quiet: performance.now() - end > 1500 }; }).catch(() => null);
        if (!s) { same = 0; continue; } n = s.n; same = (s.n === last && s.quiet) ? same + 1 : 0; last = s.n; if (same >= 2) break; }
      const secs = (Date.now() - t0) / 1000; if (same < 2) problem('never-settles', (what || 'My Pets') + ': the pet list kept changing or the page kept working for 90 s (' + n + ' pets)'); else if (secs > 6) ok((what || 'My Pets') + ': list settled at ' + n + ' pets after ' + secs.toFixed(0) + ' s');
      if (await H.scene()) await H.dismiss(3000); return n; },
    async sheet() { return pg.evaluate(() => { const c = document.getElementById('confirmBox'); return c && c.classList.contains('on') ? { title: (document.getElementById('cfTitle') || {}).textContent || '', amt: (document.getElementById('cfAmt') || {}).textContent || '', body: (document.getElementById('cfBody') || {}).innerText || '' } : null; }); },
    async openSheets() { return pg.evaluate(() => [...document.querySelectorAll('.reveal.on, [aria-modal=true], [role=dialog]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; }).map(e => e.id || String(e.className).split(' ')[0])); },
    /* a small floating pill (wallet, new pets) over the page is fine while the page scrolls under it, like a pinned bar (the audit's sticky rule) */
    async layout(where) { const a = await L.audit(pg); const scrolls = await pg.evaluate(() => document.scrollingElement.scrollHeight > innerHeight + 80).catch(() => false);
      a.filter(x => !(scrolls && x.kind === 'control-covered' && /#(xwPill|hatchTray)\b/.test(x.detail || '')) && /off-screen|out-of-view|too-tall|covered|wider/.test(x.kind)).slice(0, 4).forEach(x => problem('layout', where + ': ' + x.kind + ' ' + x.where + ' ' + x.detail)); },
    async cancel() { await pg.keyboard.press('Escape').catch(() => {}); await pg.waitForTimeout(300); const s = await H.sheet(); if (s) await pg.click('#cfNo', { timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(300);
      await pg.evaluate(() => { document.querySelectorAll('.reveal.on').forEach(e => e.classList.remove('on')); }).catch(() => {}); },
    async shot(name) { if (SHOTS || name === 'blocked') await pg.screenshot({ path: path.join(OUT, FLOW + '-' + SIZE + '-' + name + '.png') }).catch(() => {}); },
    /* auras(where) (Nov 27 2026, "mythic aura glitched out. How do you not see that?"): every Mythic electric outline on screen must sit on its own
     * sprite. Two looks: geometry (the outline's box is the sprite's box grown 1.28x about the SAME centre; it was pushed 14% down-right for a day
     * and nothing noticed) and pixels (a screenshot: the gold rim pixels under the line must read electric blue-white, not bare gold). A pet with
     * its own signature aura (FUNTRUMP gold shine, Homer donut...) must carry no electric outline on top (owner: one aura per pet). */
    async auras(where, opts) { opts = opts || {};
      const got = await pg.evaluate(() => { const out = { n: 0, bad: [], sig: [], rims: [] };
        document.querySelectorAll('canvas.mfx-cv').forEach(o => { const c = o._c; if (!c || !c.isConnected || o.style.display === 'none' || o.style.visibility === 'hidden') return; const a0 = c.style.animation; c.style.animation = 'none'; const cr = c.getBoundingClientRect(), orr = o.getBoundingClientRect(); c.style.animation = a0; /* measured between breaths: the pet-tap breathing scales the sprite 1% */
          if (!cr.width || cr.bottom < 0 || cr.top > innerHeight || cr.right < 0 || cr.left > innerWidth) return; out.n++;
          const dx = (orr.left + orr.width / 2) - (cr.left + cr.width / 2), dy = (orr.top + orr.height / 2) - (cr.top + cr.height / 2), k = orr.width / cr.width;
          if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5 || Math.abs(k - 1.28) > 0.02) out.bad.push('off by ' + dx.toFixed(1) + ',' + dy.toFixed(1) + ' px, size x' + k.toFixed(2) + ' (sprite ' + Math.round(cr.width) + ' px)');
          if (out.rims.length < 3 && o._rim && cr.width >= 96 && cr.top >= 0 && cr.bottom <= innerHeight && cr.left >= 0 && cr.right <= innerWidth) { const pts = []; for (let q = 0; q < 1024; q++) if (o._rim[q]) pts.push([cr.left + ((q & 31) + 0.5) * cr.width / 32, cr.top + ((q >> 5) + 0.5) * cr.height / 32]); out.rims.push(pts); } });
        try { const w = V2Mock.world(), S = window.MythSig; if (S) document.querySelectorAll('canvas').forEach(c => { if (!c._mfx || !c._mfx.isConnected) return; const id = +(c.closest('[data-id],[data-pid]') || {}).dataset?.id || +(c.closest('[data-pid]') || {}).dataset?.pid || 0; const p = id && (w.byId ? w.byId[id] : (w.pets || []).find(x => x.id === id)); if (p && S.kind(p)) out.sig.push('#' + id); });
          /* the pet page's own pet: only an outline on the big sprite counts (Nov 29 2026: the Fire Sale banner's three panicked pets carry
           * their own outlines, and any outline anywhere on the page was read as this pet's second aura) */
          if (S && /pet\.html/.test(location.pathname)) { const id = +new URLSearchParams(location.search).get('id'), p = id && (w.byId ? w.byId[id] : (w.pets || []).find(x => x.id === id)); if (p && S.kind(p) && [...document.querySelectorAll('canvas.mfx-cv')].some(o => o._c && o._c.closest('#pcFront'))) out.sig.push('#' + id + ' (pet page)'); } } catch (e) {}
        return out; }).catch(() => null);
      if (!got) return;
      got.bad.slice(0, 3).forEach(b => problem('aura', where + ': a Mythic outline is not on its pet: ' + b));
      if (got.sig.length) problem('aura', where + ': two auras on one pet (signature aura + electric outline): ' + got.sig.slice(0, 5).join(', '));
      /* the pixels: wait for the first flash to pass, then most rim pixels must be electric (blue-white), not the bare gold rim the line should cover */
      /* the sprite bobs a pixel between frames and the outline follows it: read the rims again right before the screenshot, and count a rim pixel
       * as covered when it or the pixel one row above / below reads electric (the bug moved the line 4+ rows) */
      if (got.rims.length) { await pg.waitForTimeout(1200); got.rims = await pg.evaluate(() => { const out = []; document.querySelectorAll('canvas.mfx-cv').forEach(o => { const c = o._c; if (out.length >= 3 || !c || !c.isConnected || !o._rim || o.style.display === 'none' || o.style.visibility === 'hidden') return; const cr = c.getBoundingClientRect();
          if (cr.width < 96 || cr.top < 0 || cr.bottom > innerHeight || cr.left < 0 || cr.right > innerWidth) return; const pts = []; for (let q = 0; q < 1024; q++) if (o._rim[q]) pts.push([cr.left + ((q & 31) + 0.5) * cr.width / 32, cr.top + ((q >> 5) + 0.5) * cr.height / 32, cr.height / 32, cr.width * 0.14]); out.push(pts); }); return out; }).catch(() => got.rims);
        const png = await pg.screenshot().catch(() => null);
        const fr = png ? await pg.evaluate(async ([b64, rims]) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
          const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data, sc = im.width / innerWidth;
          return rims.map(pts => { let el = 0; const hit = (x, y) => { const j = (Math.round(y * sc) * im.width + Math.round(x * sc)) * 4, r = d[j], gg = d[j + 1], b = d[j + 2]; return b >= 170 && b + 20 >= r && gg >= 150; }; let off = 0; pts.forEach(([x, y, cell, sh]) => { if (hit(x, y) || hit(x, y - (cell || 0)) || hit(x, y + (cell || 0))) el++; if (sh && hit(x + sh, y + sh)) off++; });
            return pts.length ? [el / pts.length, off / pts.length] : [1, 0]; }); }, [png.toString('base64'), got.rims]).catch(() => []) : [];
        /* relative, not a fixed bar: the rim pixels must read electric more often than the same pixels moved 14% down-right (where the Nov 26 bug drew
         * the line). Software rendering on CI dims parts of the glow, so a right outline can read 39%; a misplaced one reads 0-22% on the rim and more off it. */
        fr.forEach(([f, g], i) => { if (f < 0.25 || f <= g) problem('aura', where + ': Mythic outline ' + (i + 1) + ' covers only ' + Math.round(f * 100) + '% of its gold rim (' + Math.round(g * 100) + '% 14% down-right of it): the line is not on the pet'); }); }
      if (got.n && !opts.quiet) ok(where + ': ' + got.n + ' Mythic outline(s) on their pets'); return got.n; },
    async burns() { return L.burns(pg); },
    async sign(why) { const t = await now(pg); await L.clearBurns(pg); if (!(await H.press('#cfYes', why + ': Sign & burn', { wait: 1500 }))) return []; let b = [];
      if (await pg.evaluate(() => /^\W*Yes, burn/.test((document.getElementById('cfYes') || {}).textContent || ''))) { ok(why + ': big burn asks a second tap'); if (!(await H.press('#cfYes', why + ': Yes, burn (second tap)', { wait: 1500 }))) return []; } /* big-burn (Dec 3 2026): 1,000+ XCPETS and 10%+ of the wallet signs on the second tap */
      for (let i = 0; i < 20; i++) { b = await H.burns(); const done = await pg.evaluate(() => /sent from|✓/.test((document.getElementById('pgt') || {}).textContent || '')); if (done) break; await pg.waitForTimeout(500); }
      await H.freezes(t, why + ' signing'); return b; },
  };
  return H;
}
async function now(pg) { return L.now(pg); }

/* ------------------------------------------------------------------ the flows */
/* in the page: did the hatch reveal of the new eggs start? the egg-crack scene, the box reveal, or a new count on the pill */
const NEW_REVEAL = `window.newReveal = function (tb) {
  if (document.querySelector('.la-ov[data-anim^="hatch"]')) return 'egg-crack scene';
  var pk = document.getElementById('packBox'); if (pk && pk.classList.contains('on')) return 'box reveal';
  var t = document.querySelector('#hatchTray .htn'); if (t && t.textContent !== tb) return 'pill: ' + t.textContent;
  return null; };`;
const FLOWS = {};

/* the game opens, the numbers match a full replay, the Fire Sale / prices are right */
FLOWS.open = async (H, T) => {
  if (!(await H.open('play.html'))) return;
  const away = await H.pg.evaluate(() => !!document.querySelector('#ipAway, .ip-away, #returnBox.on, .returnov'));
  ok('away card or bell: ' + away);
  await H.dismiss(8000); await H.settled(); await H.calm('before counting'); await H.shot('open');
  const s = await H.pg.evaluate(() => { const w = V2Mock.world(); const t = (id) => ((document.getElementById(id) || {}).textContent || '');
    return { mine: V2UI.mine(w).length, alive: V2UI.mine(w).filter(p => !p.dead).length, sale: (() => { const f = document.getElementById('fireSale'); return f ? (f.dataset.live ? 'live' : 'warn') : ''; })(),
      hatch: t('hatchBtn'), dozen: t('dozenBtn'), kase: t('caseBtn'), zap: t('zapBtn'), feed: t('cfeedBtn'), tip: V2Mock.state().tip, wtip: w.tip }; });
  const listed = T.me.alive - (T.me.hdAlive || 0);
  /* pets that starve at the next block may already show dead (the page looks at the next block); either count is right */
  if (T.me.listed != null && s.alive !== T.me.listed && s.alive !== T.me.listedNext) problem('wrong-count', 'My Pets shows ' + s.alive + ' living pets, the full replay has ' + T.me.listed + (T.me.listedNext !== T.me.listed ? ' (' + T.me.listedNext + ' at the next block)' : ''));
  else ok('My Pets count ' + s.alive);
  /* the banner has two faces: the live sale and 'FIRE SALE INCOMING' (the 6 blocks between the arm and the start). Nov 29 2026: the robot read any
   * 'FIRE SALE' text as a live sale, so the warning at block 978,086 (sale armed at 978,085) was reported as 'off in the rules but the page shows it'. */
  const want = T.sale ? 'live' : (T.fire && T.fire.warning ? 'warn' : ''), say = { live: 'the Fire Sale', warn: 'FIRE SALE INCOMING', '': 'no Fire Sale' };
  if (want !== s.sale) problem('fire-sale', 'the rules say ' + say[want] + ' but the page shows ' + say[s.sale]);
  else ok('Fire Sale banner: ' + say[s.sale] + ' (rules agree)');
  const num = (txt) => { const m = String(txt).match(/\(([\d,.]+)\)?\s*$/) || String(txt).match(/([\d,]+(?:\.\d+)?)\s*\)?\s*$/); return m ? Number(m[1].replace(/,/g, '')) : NaN; };
  [['hatch', s.hatch, T.costs.hatch], ['dozen', s.dozen, T.costs.hatch12], ['case', s.kase, T.costs.hatch144], ['zap', s.zap, T.costs.hatchzap]].forEach(([k, txt, want]) => {
    if (!txt) return problem('missing-button', k + ' button not on the page');
    const got = num(txt), dp = ((String(txt).match(/\.(\d+)\D*$/) || [])[1] || '').length; /* a short label may round (2.67 for 2.67375) */
    if (!near(got, want) && !(dp && dp < 8 && near(got, Math.round(want * Math.pow(10, dp)) / Math.pow(10, dp)))) problem('wrong-price', k + ' button says ' + txt.trim() + ', the rules charge ' + fmt(want) + ' at the next block'); else ok(k + ' price ' + fmt(got));
  });
  void listed;
};

/* hatch one egg and a pack: the sheet opens, the burn is the rules' price, then the block lands and the eggs show up without a reload */
FLOWS.hatch = async (H, T, ctx) => {
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000);
  const got = [];
  for (const [btn, tag, want] of [['#hatchBtn', 'pet:hatch', T.costs.hatch], ['#dozenBtn', 'pet:hatch12', T.costs.hatch12]]) {
    if (!(await H.press(btn, 'hatch ' + tag))) continue;
    const sh = await H.sheet(); if (!sh) { problem('no-sheet', btn + ' did not open the Sign & burn sheet'); continue; }
    await H.layout('hatch sheet');
    const b = await H.sign('hatch ' + tag);
    const x = b.find(q => q.tag === tag);
    if (!x) { problem('no-burn', 'pressing Sign for ' + tag + ' sent nothing to the wallet (' + JSON.stringify(b).slice(0, 120) + ')'); continue; }
    if (!near(x.amount, want)) problem('wrong-price', tag + ' burned ' + fmt(x.amount) + ', the rules charge ' + fmt(want)); else ok(tag + ' asked the wallet for ' + fmt(x.amount) + ' (rules agree)');
    got.push(x);
    await H.pg.waitForTimeout(2500); await H.cancel();
  }
  if (!got.length || ctx.size !== ctx.first) return; /* the pretend chain moves once per run */
  /* a player sits on the page: let it finish its own background work first (the burn check), so the block below is news to it */
  for (let i = 0; i < 24; i++) { if (await H.pg.evaluate(() => !!(V2Mock.state().verified || V2Mock.state().viewChecked))) break; await H.pg.waitForTimeout(5000); }
  /* the egg reveal of THIS block must be new: close what is already up (the away reveal goes to the pill) and note the pill */
  await H.dismiss(8000);
  await H.pg.evaluate(NEW_REVEAL);
  const trayBefore = await H.pg.evaluate(() => ((document.querySelector('#hatchTray .htn') || {}).textContent || ''));
  /* the block lands with both burns in it (same block, like a player double-pressing) */
  const blk = await L.post(SYNC, '/_t/block', { burns: got.map(x => ({ source: ctx.me, tag: x.tag, qty: x.amount })) });
  ctx.mined.push(blk.tip); ok('mined block ' + blk.tip + ' with ' + got.length + ' hatch burns (' + 13 * got.length / 2 + ' eggs expected)');
  const want = got.reduce((a, x) => a + (x.tag === 'pet:hatch12' ? 12 : 1), 0);
  const t0 = Date.now(); let seen = 0, pop = null;
  for (let i = 0; i < 36; i++) { /* a player waits ~3 minutes on the page */
    await H.pg.waitForTimeout(5000);
    /* count the eggs of THIS block (hatchBlock = the mined block), not 'my pets now minus before': a 40,000-pet wallet's list can still be
     * growing when 'before' is read (Nov 27 2026, CI: +163 at 5 s while the eggs came at 31-37 s), which ended the wait early */
    const s = await H.pg.evaluate(([tb, b]) => ({ n: V2UI.mine(V2Mock.world()).filter(p => !p.dead && p.hatchBlock === b).length, pop: newReveal(tb) }), [trayBefore, blk.tip]).catch(() => ({ n: 0, pop: null }));
    seen = s.n; if (s.pop) pop = s.pop;
    if (process.env.PLAYTEST_TRACE) console.log('     t+' + Math.round((Date.now() - t0) / 1000) + ' s: ' + s.n + ' eggs, ' + JSON.stringify(await H.pg.evaluate(() => window.V2Held && V2Held.why ? V2Held.why() : null).catch(() => null)));
    if (seen >= want) break;
  }
  /* the eggs crack open first (a few seconds of animation), then the box reveal opens */
  for (let i = 0; i < 12 && seen >= want && !pop; i++) { await H.pg.waitForTimeout(2500); pop = await H.pg.evaluate(newRevealSrc => newReveal(newRevealSrc), trayBefore).catch(() => null);
    if (process.env.PLAYTEST_TRACE) console.log('     t+' + Math.round((Date.now() - t0) / 1000) + ' s: ' + JSON.stringify(await H.pg.evaluate(() => window.V2Held && V2Held.why ? V2Held.why() : null).catch(() => null))); }
  const secs = Math.round((Date.now() - t0) / 1000);
  if (seen < want) problem('result-never-shows', 'hatched ' + want + ' eggs; after the block landed the page still showed ' + Math.max(0, seen) + ' of them after ' + secs + ' s on the page (no reload)');
  else ok(want + ' new eggs showed up ' + secs + ' s after the block' + (pop ? ' (' + pop + ')' : ''));
  if (!pop) { const why = await H.pg.evaluate(() => ({ open: [...document.querySelectorAll('.reveal.on, .la-ov, .tut-tip')].map(e => e.id || e.className), tray: (document.querySelector('#hatchTray') || {}).innerText || '', held: window.V2Held ? V2Held.list() : null, why: window.V2Held && V2Held.why ? V2Held.why() : null })).catch(() => ({}));
    problem('no-reveal', 'no hatch reveal pop-up or pill appeared for the new eggs (' + JSON.stringify(why).slice(0, 900) + ')');
    /* late or never? keep watching a minute more and say which */
    let late = null; for (let i = 0; i < 12 && !late; i++) { await H.pg.waitForTimeout(5000); late = await H.pg.evaluate(src => newReveal(src), trayBefore).catch(() => null); if (late) ok('the reveal came late: ' + late + ' ' + (secs + 5 * (i + 1)) + ' s after the block'); }
    if (!late) { const w2 = await H.pg.evaluate(() => window.V2Held && V2Held.why ? V2Held.why() : null).catch(() => null); ok('still no reveal a minute later: ' + JSON.stringify(w2).slice(0, 900)); } }
  await H.shot('landed');
  /* and after a reload */
  await H.pg.reload({ waitUntil: 'domcontentloaded' }); await L.worldReady(H.pg, 180000);
  let n2 = 0; const t1 = Date.now();
  for (let i = 0; i < 24; i++) { await H.pg.waitForTimeout(5000); n2 = await H.pg.evaluate((b) => V2UI.mine(V2Mock.world()).filter(p => !p.dead && p.hatchBlock === b).length, blk.tip); if (n2 >= want) break; }
  ok('after reload: ' + Math.round((Date.now() - t1) / 1000) + ' s to settle');
  if (n2 < want) problem('result-never-shows', 'even after a reload the page shows ' + n2 + ' of the ' + want + ' new eggs'); else ok('after a reload: all ' + want + ' new eggs listed');
};

/* A wallet with 0 XCPETS (Nov 28 2026, Jake: "rich in XCPETS and poor"). Balances come from Counterparty, which the rig never reaches, so this
 * flow alone answers the page's balance read with 0. Pressing Hatch must open the Sign & burn sheet with the "Not enough XCPETS" note and a
 * Sign button that does nothing: no burn may reach the wallet (it used to show "balance after -50" and let the player sign). */
FLOWS.poor = async (H, T) => {
  await H.pg.context().route(/\/addresses\/[^/]+\/balances\//, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: [{ quantity: 0 }] }) }));
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000);
  let bal = null; for (let i = 0; i < 20 && bal === null; i++) { bal = await H.pg.evaluate(() => { const s = V2Mock.state(); return s.balanceAt ? s.balance : null; }).catch(() => null); if (bal === null) await H.pg.waitForTimeout(1000); }
  if (bal !== 0) { problem('robot-error', 'the pretend 0 XCPETS balance never reached the page (balance ' + bal + ')'); return; }
  ok('the page reads the wallet as 0 XCPETS');
  if (!(await H.press('#hatchBtn', 'hatch with 0 XCPETS'))) return;
  const sh = await H.sheet(); if (!sh) { problem('no-sheet', '#hatchBtn did not open the Sign & burn sheet'); return; }
  await H.layout('hatch sheet, 0 XCPETS');
  const s = await H.pg.evaluate(() => { const n = document.querySelector('#confirmBox .cf-short'), y = document.getElementById('cfYes'); return { note: n ? n.textContent : '', shown: !!(n && n.getClientRects().length), off: !!(y && y.disabled), text: (document.getElementById('confirmBox') || {}).innerText || '' }; });
  if (!s.shown) problem('no-short-note', 'a wallet with 0 XCPETS opened the hatch sheet with no "Not enough XCPETS" note');
  else ok('short note: ' + s.note.slice(0, 120));
  if (/-\s?\d/.test((s.text.match(/balance after[^\n]*/i) || [''])[0])) problem('negative-balance', 'the sheet shows a negative balance after: ' + (s.text.match(/balance after[^\n]*/i) || [''])[0]);
  if (!s.off) problem('sign-not-held', 'Sign & burn is pressable with 0 XCPETS');
  await L.clearBurns(H.pg);
  await H.pg.evaluate(() => { const y = document.getElementById('cfYes'); if (y) y.click(); }); /* a stubborn tap on the held button */
  await H.pg.waitForTimeout(1500);
  const b = await L.burns(H.pg);
  if (b.length) problem('burned-while-short', 'pressing Sign with 0 XCPETS sent ' + b.length + ' burn(s) to the wallet: ' + JSON.stringify(b).slice(0, 160));
  else ok('pressing the held Sign sent nothing to the wallet');
  await H.shot('poor');
  await H.cancel();
};

/* Select all -> Discard selected -> Cancel: no freeze at thousands of pets, nothing lost */
FLOWS.select = async (H) => {
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000); await H.settled();
  const n0 = await H.calm('before Select');
  if (!(await H.press('#mpcSelBtn', 'Select button', { quiet: true })) && !(await H.press(/☑️ Select|^Select$/, 'Select button'))) return;
  if (!(await H.press('#selAll', 'Select all'))) return;
  const sel = await H.pg.evaluate(() => V2UI.S().sel.length);
  if (!sel) problem('select-all', 'Select all selected nothing'); else ok('Select all picked ' + sel + ' of ' + n0 + ' pets');
  await H.shot('selected');
  const t0 = Date.now();
  if (await H.press(/Discard selected/, 'Discard selected', { wait: 2500 })) {
    const sheets = await H.openSheets(); const sh = await H.sheet(), dlg = H.pg.__lastDialog && H.pg.__lastDialog.at >= t0 ? H.pg.__lastDialog : null;
    /* starred pets are never discarded (owner): when every picked pet is starred the game says so in a toast instead of asking */
    const note = await H.pg.evaluate(() => [...document.querySelectorAll('#toasts > *')].map(e => e.innerText).filter(t => /Skipped|never discarded|Discarded|Undo/i.test(t)).pop() || '').catch(() => '');
    if (dlg) ok('discard asks first (browser box)');
    else if (!sheets.length && !sh && note) ok('discard answered: ' + note.replace(/\s+/g, ' ').slice(0, 100));
    else if (!sheets.length && !sh) problem('no-sheet', 'Discard selected opened nothing');
    else { ok('discard asks first: ' + (sh ? sh.title.slice(0, 80) : sheets.join(','))); await H.layout('discard sheet'); }
    if (sh && !/forever|permanent|cannot come back|can't come back/i.test(sh.title + sh.body)) problem('discard-warning', 'the discard sheet does not say it is permanent');
    await H.shot('discard');
    await H.cancel();
  }
  await H.press(/Select none/, 'Select none', { quiet: true });
  const n1 = await H.pg.evaluate(() => V2UI.mine(V2Mock.world()).length);
  /* fewer = lost; more = pets that arrived meanwhile (a block landed, a late owner page), not a loss */
  if (n1 < n0) problem('pets-lost', 'after Cancel My Pets went from ' + n0 + ' to ' + n1); else ok('Cancel kept all ' + n0 + ' pets' + (n1 > n0 ? ' (' + (n1 - n0) + ' more arrived meanwhile)' : ''));
  const burnt = await H.burns(); if (burnt.length) problem('unexpected-burn', 'a burn was sent without pressing Sign: ' + burnt.map(b => b.tag).join(','));
};

/* feeding: the one-burn "Do it all" (Daily chores), then Feed selected; the chores burn lands and the referee counts who really ate */
FLOWS.feed = async (H, T, ctx) => {
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000); await H.settled(); await H.calm('before feeding');
  let land = null;
  for (const [what, why] of [[/Do it all in one burn|Daily chores/i, 'Do it all in one burn'], [/Feed hungry|Feed all hungry/i, 'Feed the hungry pets']]) {
    if (!(await H.press(what, why, { wait: 2500, quiet: true }))) { ok(why + ': button not offered right now'); continue; }
    let sh = await H.sheet();
    if (!sh) { const sheets = await H.openSheets(); if (sheets.length) { /* a chooser first: press its main button */ await H.press(/Feed|Burn|Go|Do it/i, why + ' (inside ' + sheets[0] + ')', { wait: 2000, quiet: true }); sh = await H.sheet(); } }
    if (!sh) { problem('no-sheet', why + ' did not reach the Sign & burn sheet'); await H.cancel(); continue; }
    await H.layout(why + ' sheet');
    const says = Number(((sh.body.match(/feeding ([\d,]+) pets/) || sh.body.match(/feed ([\d,]+) pets?/) || [])[1] || '0').replace(/,/g, ''));
    const b = await H.sign(why);
    /* Nov 25 2026: a big wallet's chores are more burns than the wallet sends unconfirmed at once (Evan: 8 burns, 6 sent, the last 2 after
     * the first confirm). The sheet's total covers all 8; the promise for THIS landing is the pets the sent burns name. */
    const named = b.length ? await H.pg.evaluate(({ tags, me }) => { try { const V = window.V2Rules, w = V2Mock.world(), nb = (w.tip || 0) + 1; let n = 0;
      for (const g of tags) { const fr = /^pet:dc:\d+:/.test(g) ? 'pet:fr:' + g.split(':').slice(3).join(':') : g, t = V.parseTag(fr); if (!t) return null;
        if (t.action === 'feedr') n += V.feedRunsIds(w, me, t, nb).length; else if (t.action === 'feed') n += 1; else if (t.action === 'feedm' || t.action === 'feedl') n += t.ids.length; else if (!/^pet:dc:\d+$/.test(g)) return null; }
      return n; } catch (e) { return null; } }, { tags: b.map(x => x.tag), me: ctx.me }) : null;
    if (b.length && says && !land) land = { b, says: named != null && named < says ? named : says, why: why + (named != null && named < says ? ' (' + b.length + ' burns sent now, naming ' + fmt(named) + ' of the ' + fmt(says) + ' pets)' : '') };
    if (!b.length) problem('no-burn', why + ': Sign sent nothing'); else {
      const bad = b.filter(x => !(x.amount > 0) || !/^pet:/.test(x.tag)); if (bad.length) problem('bad-burn', why + ': ' + JSON.stringify(bad[0]));
      ok(why + ': ' + b.length + ' burn(s), ' + fmt(b.reduce((a, x) => a + x.amount, 0)) + ' XCPETS: ' + b.slice(0, 3).map(x => x.tag).join(' '));
    }
    await H.pg.waitForTimeout(2000); await H.cancel();
  }
  /* the burn lands: every pet the sheet promised must really eat (the rules refuse discarded pets, zombies...) */
  if (land && ctx.size === ctx.first) {
    const blk = await L.post(SYNC, '/_t/block', { burns: land.b.map(x => ({ source: ctx.me, tag: x.tag, qty: x.amount })) }); ctx.mined.push(blk.tip);
    const T2 = await truth(ctx.me); ctx.T = T2;
    const paid = land.b.reduce((a, x) => a + x.amount, 0), burnt = T2.me.burned - T.me.burned;
    if (T2.me.fedAtTip < land.says) problem('paid-for-nothing', land.why + ': the sheet said it feeds ' + fmt(land.says) + ' pets for ' + fmt(paid) + ' XCPETS, but when the burn landed the rules fed only ' + fmt(T2.me.fedAtTip));
    else ok(land.why + ' landed: ' + fmt(T2.me.fedAtTip) + ' pets ate, ' + fmt(burnt) + ' XCPETS burned');
  }
};

/* Places -> The Kekafab opens the Kekafab (Dec 26 2026: the link opened nothing for six days, its
 * script had fallen out of the page and no check pressed it) */
FLOWS.kekafab = async (H) => {
  if (!(await H.open('play.html'))) return; await H.settled();
  await H.pg.evaluate(() => { const a = document.querySelector('header a.np-fab'); if (a) a.click(); });
  const st = () => H.pg.evaluate(() => { const b = document.querySelector('.fab-bg .fab'), g = b && b.querySelector('.fab-go'); return b && b.offsetHeight ? { off: g.disabled, groups: b.querySelectorAll('[data-gk]').length, top: Math.round(b.getBoundingClientRect().top) } : null; });
  let on = null; for (let i = 0; i < 60 && !(on = await st()); i++) await H.pg.waitForTimeout(1000);
  if (!on) return problem('no-sheet', 'Places -> The Kekafab opened nothing');
  if (on.top > 900 || on.top < -50) problem('off-screen', 'the Kekafab opened ' + on.top + ' px down the page'); else ok('Kekafab open from the Places menu, ' + on.groups + ' groups' + (on.off ? ', FUSE is off for this wallet' : ''));
  await H.layout('Kekafab'); await H.shot('kekafab');
};

/* the Grinder opens on screen, its filter works, GRIND reaches the sheet */
FLOWS.grinder = async (H, T, ctx) => {
  /* Nov 28 2026: a real GRIND needs pets discarded ON CHAIN, and the test wallets have none at the fixture. On the first screen size the
   * robot mines one pet:hd burn for 30 plain Commons (the rules' own hdPlan) so the Grinder has something to grind. */
  if (ctx && ctx.size === ctx.first && !ctx.hdForGrind) {
    if (!(await H.open('play.html'))) return; await H.settled();
    const hd = await H.pg.evaluate((me) => { try { const V = window.V2Rules, w = V2Mock.world(), nb = (w.tip || 0) + 1, star = new Set(((window.V2UI && V2UI.starIds && V2UI.starIds()) || []).map(Number));
      if (!V.grindOn || !V.grindOn(nb) || !V.hdPlan) return { why: 'the Grinder or on-chain discards are not open at block ' + nb };
      const ids = w.pets.filter(p => p.owner === me && !p.dead && !p.released && !p.hd && (p.tier | 0) === 0 && p.stage < 5 && !p.mythicGod && !p.ascended && !(p.zombie && !p.zombie.end) && !p.token && !star.has(p.id) && !(V.starvesBy && V.starvesBy(p, nb + 10)) /* Dec 31 2026: 24 of the 30 picks starved at the day line one block before the burn, so the robot waited for discards that could never land */).map(p => p.id).sort((a, b) => a - b).slice(0, 30);
      if (!ids.length) return { why: 'no plain Common to discard' };
      const pl = V.hdPlan(w, me, ids, nb); if (!pl || !pl.ok) return { why: (pl && pl.why) || 'no exact pet:hd burn' };
      /* Dec 9 2026 (nightly keen + evan: 'the page never caught up'): the plan may leave pets out (pl.left, e.g. ones the rules count
       * out of the living list at the anchor), and the robot then waited for pets the burn never named. Wait for the pets the plan names. */
      const named = [].concat(...pl.plans.map(q => q.petIds || [])); return { ids: named.length ? named : ids, left: (pl.left || []).length, burns: pl.plans.map(q => ({ tag: q.tag, amount: q.amount })) }; } catch (e) { return { why: String(e) }; } }, ctx.me);
    if (hd.burns) { const blk = await L.post(SYNC, '/_t/block', { burns: hd.burns.map(x => ({ source: ctx.me, tag: x.tag, qty: x.amount })) }); ctx.mined.push(blk.tip); ctx.hdForGrind = hd.ids.length; ctx.hdIds = hd.ids;
      ctx.hdBlock = blk.tip; ok('mined block ' + blk.tip + ': ' + hd.ids.length + ' plain pets discarded on chain' + (hd.left ? ' (' + hd.left + ' left out by the plan)' : '') + ' ('  + hd.burns.map(x => x.tag).join(' ').slice(0, 60) + ')'); }
    else ok('no discard for the Grinder: ' + hd.why);
  }
  if (!(await H.open('play.html#grinder'))) return;
  await H.dismiss(8000, '.mgr-bg'); /* it used to close the Grinder it came to test (✕ is a dismiss word) */
  /* Nov 28 2026: play.html#grinder opens the Grinder once My Pets has finished loading (every discard in the hopper), ~20 s on 40,000 pets.
   * The robot used to look 8 s, match any element with "grind" in its class (the Today card) and press the Today card's "🥩 Grind them for
   * spins" button instead of GRIND: the flow never tested the Grinder. Wait for the real sheet (.mgr-bg), then press its own GRIND button. */
  const where = () => H.pg.evaluate(() => { const g = document.querySelector('.mgr-bg .mgr'); if (!g || !(g.offsetWidth || g.offsetHeight)) return null; const r = g.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height) }; });
  let on = null; for (let i = 0; i < 60 && !(on = await where()); i++) await H.pg.waitForTimeout(1000);
  if (!on) { await H.pg.evaluate(() => window.V2Grinder && V2Grinder.open()); await H.pg.waitForTimeout(1500); on = await where(); if (on) problem('slow-open', 'play.html#grinder did not open the Grinder within 60 s'); }
  if (!on) return problem('no-sheet', 'the Grinder never opened');
  if (ctx && ctx.hdBlock && ctx.size === ctx.first) { /* the page catches up to the block with the discards (a few seconds), then the Grinder is opened again */
    let caught = false; for (let i = 0; i < 90 && !caught; i++) { caught = await H.pg.evaluate(([ids, me]) => { try { const w = V2Mock.world(); return ids.every(id => w.byId[id] && w.byId[id].hd === me); } catch (e) { return false; } }, [ctx.hdIds, ctx.me]); if (!caught) await H.pg.waitForTimeout(1000); }
    if (!caught) problem('slow-block', 'the page never caught up to block ' + ctx.hdBlock + ' (the discards for the Grinder)');
    else { await H.pg.evaluate(() => { const x = document.querySelector('.mgr-bg .mgr-x'); if (x) x.click(); }); await H.pg.waitForTimeout(800); await H.pg.evaluate(() => window.V2Grinder && V2Grinder.open()); await H.pg.waitForTimeout(1500); }
  }
  if (on.top > 900 || on.top < -50) problem('off-screen', 'the Grinder opened ' + on.top + ' px down the page');
  else ok('Grinder open on screen');
  await H.layout('Grinder'); await H.shot('grinder');
  const t = await now(H.pg);
  const st = await H.pg.evaluate(() => { const b = document.querySelector('.mgr-bg button.mgr-go'); return b ? { dis: b.disabled, why: (document.querySelector('.mgr-bg .mgr-box') || {}).textContent || '' } : null; });
  if (st && st.dis) { if (ctx && ctx.hdForGrind && ctx.size === ctx.first) problem('grind-off', 'GRIND is off after ' + ctx.hdForGrind + ' pets were discarded on chain: ' + st.why.slice(0, 120)); else ok('GRIND is off: ' + st.why.slice(0, 120)); return; }
const go = H.pg.locator('.mgr-bg button.mgr-go').first();
  if (await go.count()) { await go.click({ timeout: 5000 }).catch(e => problem('button-blocked', 'GRIND: ' + e.message.split('\n')[0])); await H.pg.waitForTimeout(1500);
    /* special pets in the grind get the safety sheet first (V2SacGuard), then the ~3 s wind-up, then Sign & burn */
    /* Dec 5 2026: the sheet's buttons are 'Leave them out · go on with N pets' / 'Cancel' / 'Include them too' (disabled until ticked);
     * a page-wide /Yes|Continue/ press hit a button UNDER the sheet. Press the sheet's own safe choice, as a careful player would. */
    if (!(await H.sheet())) { const sg = await H.pg.evaluate(() => { let b = document.querySelector('.sg-bg .sg-ok') || document.querySelector('.sg-bg .sg-yes:not([disabled])'); /* a whole-pile grind has no 'Leave them out': tick 'I'm sure' like a player, then go on (Dec 6 2026) */ const sure = document.querySelector('.sg-bg #sgSure'); if (!b && sure) { sure.checked = true; sure.dispatchEvent(new Event('change', { bubbles: true })); b = document.querySelector('.sg-bg .sg-yes:not([disabled])'); } if (!b) return document.querySelector('.sg-bg') ? 'stuck' : ''; b.click(); return b.textContent.trim().slice(0, 60); });
      if (sg === 'stuck') problem('button-blocked', 'GRIND safety sheet has no button that goes on'); else if (sg) { ok('GRIND safety sheet: ' + sg); await H.pg.waitForTimeout(500); } }
    for (let i = 0; i < 10 && !(await H.sheet()); i++) await H.pg.waitForTimeout(500); await H.freezes(t, 'GRIND');
    const sh = await H.sheet();
    if (sh) {
      /* the sheet shows 2 decimals: what the wallet is asked for is the real check (nothing is mined) */
      const sent = await H.sign('GRIND'), g = sent.find(x => /^pet:grind/.test(x.tag));
      const want = g ? await H.pg.evaluate(([me, tag]) => { try { const V = window.V2Rules, w = V2Mock.world(), b = (w.tip || 0) + 1, t = tag.split(':'), n = /^\d+$/.test(t[2] || '') ? +t[2] : 0, keep = { C: 0, U: 1, R: 2 }[t[3] || t[2]];
          const pl = V.grindPlan(w, me, b, n, keep); return pl && pl.ok !== false ? { tag: pl.tag, amount: pl.amount } : null; } catch (e) { return null; } }, [ctx && ctx.me, g.tag]) : null;
      if (!g) problem('no-burn', 'GRIND: Sign sent no pet:grind burn (' + sent.map(x => x.tag).join(' ') + ')');
      else if (want && (g.tag !== want.tag || Math.abs(g.amount - want.amount) > 1e-8)) problem('price', 'GRIND asked the wallet for ' + g.amount + ' (' + g.tag + '), the rules want ' + want.amount + ' (' + want.tag + ')');
      else ok('GRIND asked the wallet for ' + g.amount + ' (' + g.tag + (want ? ', rules agree' : '') + ')'); } else ok('GRIND pressed (no sheet: ' + (await H.openSheets()).join(',') + ')'); }
  else ok('no GRIND button (no pets to grind)');
  await H.cancel();
};

/* a pet page opens and its buttons answer */
FLOWS.petpage = async (H) => {
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000); await H.calm('before Open');
  if (!(await H.press(/Open ▸/, 'Open a pet', { wait: 2000 }))) return;
  const sheets = await H.openSheets(); if (!sheets.length && !/pet\.html/.test(H.pg.url())) problem('no-sheet', 'Open ▸ on a pet card opened nothing'); else ok('pet page: ' + (sheets.join(',') || H.pg.url()));
  await H.layout('pet page'); await H.shot('pet');
  await H.auras('pet page', { quiet: true });
  await H.cancel();
};

/* Mythic auras (Nov 27 2026): a plain Mythic's electric outline sits on its gold rim (pet page and My Pets cards), and a signature
 * pet (FUNTRUMP, Homer, Lord Kek...) shows only its own aura. Pets are picked from the world, so the check outlives any one pet. */
FLOWS.aura = async (H) => {
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000);
  /* measure a still page: once the burn check is ready, the page takes in the pets that changed since the published world (after the feed flow
   * that is every pet that ate, ~40,000 on Evan's wallet, Nov 27 2026) and redraws My Pets. Outlines read in the middle of that redraw were
   * reported as off their pets. Wait for the check, then for the list to settle. */
  for (let i = 0; i < 24; i++) { if (await H.pg.evaluate(() => !!(V2Mock.state().verified || V2Mock.state().viewChecked)).catch(() => false)) break; await H.pg.waitForTimeout(5000); }
  await H.calm('before auras');
  const pick = await H.pg.evaluate(() => { const w = V2Mock.world(), S = window.MythSig, ok = p => p && p.stage === 5 && !p.dead && !p.released && p.art && !(p.art.rareHatch);
    const all = (w.pets || []).filter(ok); return { plain: (all.find(p => !(S && S.kind(p))) || {}).id, sig: (all.find(p => S && S.kind(p)) || {}).id }; }).catch(() => ({}));
  /* My Pets: scroll the list once, checking the outlines on screen as they come in */
  let seen = 0; for (let i = 0; i < 6; i++) { seen += (await H.auras('My Pets', { quiet: true })) || 0; await H.pg.mouse.wheel(0, 700); await H.pg.waitForTimeout(700); }
  ok('My Pets: ' + seen + ' Mythic outline(s) looked at');
  for (const [k, id] of [['plain Mythic', pick.plain], ['signature Mythic', pick.sig]]) {
    if (!id) { ok('no ' + k + ' alive in this world'); continue; }
    if (!(await H.open('pet.html?id=' + id))) continue; await H.dismiss(6000); await H.pg.waitForTimeout(2500);
    /* look at the pet itself: on a phone the Fire Sale / season banners can push the big sprite below the fold, and an outline off screen is not
     * measured (Nov 29 2026: 'drew no Mythic outline' while the outline was there, 980 px down a 844 px screen). Only the pet's own outline counts:
     * the banner's pets have theirs too. */
    await H.pg.evaluate(() => { const a = document.querySelector('#pcFront .pc-art'); if (a) a.scrollIntoView({ block: 'center' }); }).catch(() => {}); await H.pg.waitForTimeout(1500);
    await H.auras(k + ' #' + id + ' pet page', { quiet: true });
    const n = await H.pg.evaluate(() => [...document.querySelectorAll('canvas.mfx-cv')].filter(o => o._c && o._c.isConnected && o._c.closest('#pcFront') && o.style.display !== 'none' && o.style.visibility !== 'hidden').length).catch(() => 0);
    if (k === 'plain Mythic' && !n) problem('aura', k + ' #' + id + ': the pet page drew no Mythic outline'); else ok(k + ' #' + id + ': ' + (n ? n + ' outline(s) on the pet' : 'its own aura only'));
    await H.shot('aura-' + id);
  }
};

/* gifts: the picker opens */
FLOWS.gift = async (H) => {
  if (!(await H.open('play.html'))) return;
  await H.dismiss(8000); await H.calm('before Gift');
  if (!(await H.press('#gfMany', 'Gift several pets', { wait: 2000, quiet: true }))) return ok('gift button not on this screen');
  const sheets = await H.openSheets(); if (!sheets.length) problem('no-sheet', 'Gift several pets opened nothing'); else ok('gift picker: ' + sheets.join(','));
  await H.layout('gift picker'); await H.cancel();
};

/* every other place: opens, shows its main content, no errors, no freeze */
const PLACES = [
  ['index.html', /hatch|play|pets/i], ['fight.html', /fight|battle|arena/i], ['breed.html', /breed|motel/i], ['raid.html', /raid|boss|attack/i],
  ['cemetery.html', /grave|zombie|cemetery/i], ['shop.html', /shop|spam city|listing/i], ['pantheon.html', /god|pantheon|mythic/i], ['ranking.html', /rank|top|score/i],
  ['rare-room.html', /rare|gear|roll/i], ['petdex.html', /petdex|species/i], ['pet.html?id=42', /#42|pet/i], ['live.html', /live|burn|hatch/i],
];
FLOWS.places = async (H) => {
  for (const [page, want] of PLACES) {
    const t0 = Date.now();
    if (!(await H.open(page))) continue;
    await H.dismiss(8000);
    const s = await H.pg.evaluate(() => ({ text: document.body.innerText.length, words: document.body.innerText.slice(0, 40000) }));
    if (s.text < 400 || !want.test(s.words)) { problem('empty-page', page + ' shows almost nothing (' + s.text + ' characters: ' + JSON.stringify(s.words.slice(0, 300)) + ')');
      /* late or never? look again for 30 s and say which */
      let n = 0, t1 = Date.now(); for (let i = 0; i < 15; i++) { await H.pg.waitForTimeout(2000); const s2 = await H.pg.evaluate(() => ({ text: document.body.innerText.length, words: document.body.innerText.slice(0, 40000) })).catch(() => null); if (s2 && s2.text >= 400 && want.test(s2.words)) { n = s2.text; break; } }
      ok(n ? page + ' filled in late: ' + n + ' characters ' + ((Date.now() - t1) / 1000).toFixed(0) + ' s after the first look' : page + ' still empty 30 s later'); } else ok(page + ' content ok (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
    await H.freezes(0, page + ' load', FREEZE_LOAD);
    /* the status bars and banners under the header (#topStrip: Fire Sale, Season, halving, world bar...) must leave the page its screen. Nov 29 2026:
     * during a Fire Sale they took 562 px of a 844 px phone on every page and the pet you tapped sat below the fold. Budget: 40% of the screen. */
    const strip = await H.pg.evaluate(() => { const t = document.getElementById('topStrip'); if (!t) return null; const h = Math.round(t.getBoundingClientRect().height);
      return { h, H: innerHeight, what: [...t.querySelectorAll('.ts-in > *')].map(e => (e.id || String(e.className).split(' ')[0]) + ' ' + Math.round(e.getBoundingClientRect().height)).filter(x => !/ 0$/.test(x)).join(', ') }; }).catch(() => null);
    if (strip && strip.h > strip.H * 0.4) problem('layout', page + ': the banners at the top take ' + strip.h + ' px of a ' + strip.H + ' px screen (' + strip.what + '): the page itself starts below the fold');
  }
};

/* PET ART DRAWS (Dec 7 2026, Jake: "cant see any pet art in pantheon"). A fast page holds only the viewer's own pets, so a page that shows other
 * wallets' pets has to load them first (V2Split.ensurePet + dress). The Pantheon never did: every seat card and throne drew empty, and the old
 * check here only counted <canvas> tags, which were there, blank. This flow opens every page that shows pets, scrolls it like a player and fails
 * on any pet picture still blank once it has been on screen for a few seconds; the Pantheon also has to put each seated God on its throne. */
const ART_PAGES = process.env.ART_PAGES ? process.env.ART_PAGES.split(',') : ['pantheon.html', 'index.html', 'play.html', 'hall-of-fame.html', 'hybrids.html', 'ranking.html', 'live.html', 'watch.html', 'petdex.html',
  'archive.html', 'inscriptions.html', 'breed.html', 'fight.html', 'raid.html', 'rare-room.html', 'cemetery.html', 'shop.html', 'quests.html'];
/* in the page: the pet pictures on screen (a 32 x 32 canvas, or one the renderer animates / draws lazily) and which of them are still blank */
const ART_SCAN = () => { const out = { n: 0, blank: [] };
  for (const c of document.querySelectorAll('canvas')) { const b = c.getBoundingClientRect(); if (b.width < 16 || b.height < 16 || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) continue;
    if (!((c.width === 32 && c.height === 32) || c._fr || c._lazyMake)) continue;
    let e = c, gone = false; for (; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) { gone = true; break; } } if (gone) continue;
    out.n++; let lit = false; try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) { lit = true; break; } } catch (x) { lit = true; }
    if (!lit) { const k = c.closest('[id]'), a = c.closest('[class]'); out.blank.push((k ? '#' + k.id : '') + (a ? ' .' + String(a.className).split(' ')[0] : '') + ' ' + c.width + 'x' + c.height + (c.getAttribute('aria-label') ? ' "' + c.getAttribute('aria-label').slice(0, 40) + '"' : '')); } }
  return out; };
FLOWS.art = async (H) => {
  for (const page of ART_PAGES) {
    if (!(await H.open(page))) continue;
    await H.dismiss(6000); await H.pg.waitForTimeout(4000);
    let seen = 0; const blank = new Set(); const tall = await H.pg.evaluate(() => document.documentElement.scrollHeight).catch(() => 0);
    for (let y = 0; y < Math.min(tall, 8000); y += 700) {
      await H.pg.evaluate(y => scrollTo(0, y), y).catch(() => {}); await H.pg.waitForTimeout(1200);
      let r = await H.pg.evaluate(ART_SCAN).catch(() => ({ n: 0, blank: [] }));
      if (r.blank.length) { await H.pg.waitForTimeout(3000); r = await H.pg.evaluate(ART_SCAN).catch(() => r); } /* a picture still on its way gets 3 s more */
      seen += r.n; r.blank.forEach(b => blank.add(b));
    }
    if (blank.size) { problem('blank-pet-art', page + ': ' + blank.size + ' pet picture(s) stayed empty: ' + [...blank].slice(0, 6).join(' | ')); await H.shot('blank-art-' + page.replace(/\W+/g, '-')); }
    else ok(page + ': ' + seen + ' pet picture(s) on screen, all drawn');
    if (page === 'pantheon.html') {
      const g = await H.pg.evaluate(() => { const w = V2Mock.world(), P = V2Rules.mgPantheon ? V2Rules.mgPantheon(w) : { seats: [] }, S = window.V2PantheonScene && V2PantheonScene._state ? V2PantheonScene._state() : null;
        const cards = [...document.querySelectorAll('canvas[data-seat]')];
        return { seats: P.seats.length, cards: cards.length, ready: !window.V2MgRoad || V2MgRoad.mgReady(w), noThrone: S ? (S.seats || []).filter(s => !(s.pet && s.pet.art)).map(s => s.n) : [] }; }).catch(e => ({ err: e.message }));
      if (g.err) problem('blank-pet-art', 'Pantheon: could not read the seats (' + g.err.slice(0, 120) + ')');
      else if (!g.ready) ok('Pantheon: the seats are still being read (no Mythic God table on this world)');
      else if (g.cards !== g.seats) problem('blank-pet-art', 'Pantheon: ' + g.seats + ' seated Gods but ' + g.cards + ' seat pictures');
      else if (g.noThrone.length) problem('blank-pet-art', 'Pantheon: seat(s) ' + g.noThrone.join(', ') + ' have no God picture on the thrones scene (the God was never loaded)');
      else ok('Pantheon: ' + g.seats + ' God(s) on their thrones and seat cards');
    }
  }
};

/* ------------------------------------------------------------------ main */
/* tools/playtest-hands-test.js loads this file for hands() alone (a player's hands on small made-up pages, no rig) */
if (require.main !== module) module.exports = { hands, report };
else (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let allow = []; try { allow = fs.readFileSync(path.join(__dirname, 'allow.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#'); } catch (e) {}
  let me = opt('--wallet', EVAN); if (WALLETS[me]) me = WALLETS[me];
  console.log('referee: replaying the whole chain with the rules (about a minute)…');
  let T = await truth(me);
  console.log('referee: block ' + T.tip + ', ' + T.pets + ' pets, wallet ' + me.slice(0, 10) + '… has ' + T.me.alive + ' living, ' + T.me.dead + ' dead, ' + T.me.zombies + ' zombies; Fire Sale ' + (T.sale ? 'ON' : 'off'));
  const browser = await L.chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const ctx = { me, mined: [], first: sizes[0] };
  for (const size of sizes) {
    SIZE = size; ctx.size = size;
    for (const name of Object.keys(FLOWS)) {
      if (only && !only.includes(name)) continue;
      FLOW = name; console.log('\n▶ ' + name + ' (' + size + ')');
      const cx = await L.newContext(browser, size, { me, sync: SYNC, base: BASE, wallet: true });
      const pg = await cx.newPage();
      /* Nov 26 2026: 'Cannot read properties of undefined (reading 'esc') @ v2-pages.js:9' on one CI run: v2-pages.js ran without
       * js/v2-render.js. A game script whose download is cut off (ERR_ABORTED: the page is being left or reloaded) lets the scripts after
       * it run without it. The robot used to ignore cut-off downloads and report only the confusing error that followed. Now every game
       * script that did not arrive is remembered, and an error right after one names it: when the robot itself was opening the next page
       * it is noted (the page was going away), otherwise (the page reloaded itself while loading, or a download really failed) it fails. */
      const cut = []; pg.on('requestfailed', r => { const u = r.url(); if (/\.js(\?|$)/.test(u) && u.startsWith(BASE)) cut.push({ at: Date.now(), u: u.replace(BASE + '/', '').replace(/\?.*$/, ''), why: (r.failure() || {}).errorText || '' }); });
      pg.on('pageerror', e => { const f = FLOW, z = SIZE, at = Date.now(), msg = String(e.message || e).slice(0, 160) + ' @ ' + String(e.stack || '').split('\n').slice(1, 30).map(x => x.trim().replace(/\?v=[^:]+/, '').replace(BASE + '/', '')).join(' < ');
        setTimeout(() => { const gone = cut.filter(c => c.at >= at - 8000 && c.at <= at + 500), F0 = FLOW, Z0 = SIZE; FLOW = f; SIZE = z;
          const robot = pg.__robotNav && Math.abs(pg.__robotNav - at) < 4000 && gone.length && gone.every(c => /ERR_ABORTED/.test(c.why));
          if (robot) ok('a script error while the robot opened the next page (' + gone.map(c => c.u).join(', ') + ' cut off): ' + msg.slice(0, 100));
          else problem('script-error', msg + (gone.length ? ' (after ' + gone.map(c => c.u + ' ' + c.why).join(', ') + ')' : ''));
          FLOW = F0; SIZE = Z0; }, 1500); });
      pg.on('crash', () => problem('crash', 'the tab crashed'));
      /* a game script that never arrived explains the 'X is not defined' that follows it */
      pg.on('requestfailed', r => { const u = r.url(), why = (r.failure() || {}).errorText || ''; if (/\.js(\?|$)/.test(u) && u.startsWith(BASE) && !/ERR_ABORTED/.test(why)) problem('script-load-failed', u.replace(BASE + '/', '') + ' did not load (' + why + ')'); });
      pg.on('response', r => { const u = r.url(); if (/\.js(\?|$)/.test(u) && u.startsWith(BASE) && r.status() >= 400) problem('script-load-failed', u.replace(BASE + '/', '') + ' answered ' + r.status()); });
      /* native confirm()/alert(): a player reads it and presses Cancel (the robot never confirms a native dialog); long ones are reported */
      pg.on('dialog', d => { const m = d.message(); pg.__lastDialog = { at: Date.now(), m }; ok('browser dialog (' + d.type() + '): ' + m.slice(0, 100).replace(/\s+/g, ' ')); if (m.length > 600) problem('dialog-wall', 'a ' + d.type() + ' box with ' + m.length + ' characters of text: ' + m.slice(0, 120).replace(/\s+/g, ' ')); d.dismiss().catch(() => {}); });
      const t0 = Date.now();
      try { await FLOWS[name](hands(pg), T, ctx); } catch (e) { problem('robot-error', e.message.split('\n')[0]); }
      console.log('   (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
      await cx.close();
      if (ctx.mined.length && T.tip < ctx.mined[ctx.mined.length - 1]) { T = ctx.T && ctx.T.tip === ctx.mined[ctx.mined.length - 1] ? ctx.T : await truth(me); }
    }
  }
  await new Promise(r => setTimeout(r, 1800)); /* a script error is judged 1.5 s after it happens (see 'pageerror') */
  await browser.close();
  const keyOf = r => [r.flow, r.size, r.kind, r.detail].join(' | ');
  const fresh = report.filter(r => !allow.some(a => keyOf(r).includes(a)));
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  console.log('\n' + report.map(r => (fresh.includes(r) ? 'FAIL  ' : 'known ') + keyOf(r)).join('\n'));
  console.log('playtest: ' + report.length + ' problem(s), ' + fresh.length + ' not on the known list');
  process.exit(fresh.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
