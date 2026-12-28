#!/usr/bin/env node
/* Tap robot (Dec 3 2026, Jake, after a day of big-wallet freezes on TAPS, not loads: the zombie hunt's pre-sign check walked every pet in the
 * game, the raise altar's Legendary chip froze, gmoney's Play "Page Unresponsive"). The wallet ladder loads pages; this one PRESSES them.
 *
 * As a giant wallet (the rig's made-up 100,000-pet wallet, rig.js --giant) and the biggest real wallets, at phone speed (4x CPU), with a
 * returning player's Discard pile, it opens each page and presses every chip, filter, tab, picker, toggle and action button it can see,
 * dialogs first (so a flow goes all the way to its Sign button), then closes the dialog and goes on. Each press is timed: the longest
 * main-thread task from the press until the page is quiet again. A press over the budget (--budget, default 1000 ms at 4x CPU, about
 * 250 ms on a normal phone) FAILS the run.
 *
 * Signing: a pretend XCP Wallet is connected, and V2Wallet.send / sendDex are replaced the moment the page creates V2Wallet: each burn the
 * page asks for is recorded and run through the SIGN GATE's dry run instead (the judge the real send uses: the game check
 * V2Split.checkPlans on a fast page, V2Wallet._pageJudge on a full page, then V2Wallet.signGate on the judge's answer), timed, and then
 * refused like a wallet Cancel. Nothing can be signed: there is no wallet, and every request outside the local rig is blocked.
 * A dry run whose check CRASHES or takes over --judge-ms fails the run; a rules refusal ("not enough XCPETS", "pet is busy") is normal.
 *
 * Signatures: buttons are grouped by what they say with numbers blanked, so the "Feed" button on 30,000 pet cards is pressed once.
 * Links to other pages are never followed (a page that navigates anyway is reopened).
 *
 *   node tools/layout-check/rig.js --giant 100000 --data /tmp/xcpets-giant &   (prints "ready")
 *   node tools/wallet-ladder/tap-check.js --rungs giant,biggest --cpu 4 --returning [--pages play.html,cemetery.html] [--json out.json] [--why]
 * --why samples the CPU during each press and names the busiest functions of every slow one (file:line, self time).
 * Known findings: tools/wallet-ladder/allow.txt (any part of "rung | page | tap-freeze | <button>"), each with an owner. */
'use strict';
const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 && A[i + 1] != null ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..');
const BASE = opt('--base', 'http://127.0.0.1:8080'), SYNC = opt('--sync', 'http://127.0.0.1:8125'); /* rig.js's own ports */
const CPU = +opt('--cpu', 4), BUDGET = +opt('--budget', 1000), JUDGE_MS = +opt('--judge-ms', 90000), MAX_TAPS = +opt('--max-taps', 60), PAGE_S = +opt('--page-secs', 300);
const RETURNING = A.includes('--returning'), JSON_OUT = opt('--json', ''), WHY = A.includes('--why');
/* --labels (Dec 3 2026, replay-every-audit thread; the Cemetery Difficulty box read "Any" while the list was really on Easy, hiding every Rare
 * and Legendary grave): after the presses, every filter box (select / xc-select) on the page is checked against what the list shows:
 *   label-lies  choosing the option the box already shows changes the list (the box is not showing the filter that is really on)
 *   any-hides   the "Any" / "All ..." option shows fewer items than another option of the same box
 *   empty-no-why an option empties the list and nothing on screen says why (no "no ... match", no way back)
 * Same action, same numbers (always on): see ACTIONS below.
 * --shots DIR saves a phone screenshot of each page after load, of each new dialog, and after the presses, for the look review. */
const WHY_DEPTH = +opt('--why-depth', 5); /* --why-depth N: longer caller chains */
const LABELS = A.includes('--labels'), SHOTS = opt('--shots', '');
const GIANT = '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD';
const PAGES = opt('--pages', 'play.html,cemetery.html,breed.html,fight.html,raid.html,shop.html,rare-room.html,pantheon.html,pet.html?id=MINE,index.html').split(',');
const GAME = /^(play|fight|breed|rare-room|raid|cemetery|shop|pantheon|petdex|pet)\.html/;
/* never pressed: leaves the wallet, wipes saved state, or reloads (the robot would measure the reload, not the tap) */
const SKIP = /disconnect|log ?out|sign ?out|switch wallet|reset|clear (all|cache|data|saved)|reload|forget|delete my|start over|download|export|copy (link|address)|share|tweet|telegram/i;

function chromium() { for (const p of [process.env.PW, 'playwright', 'playwright-core']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }
function giantPile() { try { return JSON.parse(fs.readFileSync(opt('--giant-pile', '/tmp/xcpets-giant/giant-pile.json'), 'utf8')); } catch (e) { return []; } }
function pileFor(addr) { try { const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/pets.json'), 'utf8')), C = p.cols, io = C.indexOf('owner'), is = C.indexOf('status'), D = p.dict.owner;
  const ids = p.pets.filter(r => D[r[io]] === addr && r[is] === 0).map(r => r[0]); return ids.slice(0, ids.length - Math.ceil(ids.length / 100)); } catch (e) { return []; } }

/* runs in every page before its own scripts */
const INIT = (o) => {
  try {
    localStorage.setItem('xcpets-v2-me', o.me); localStorage.setItem('xcpets-xcpwallet-address', o.me);
    if (o.pile && o.pile.length) localStorage.setItem('xcpets-hidden-mainnet-' + o.me, JSON.stringify(o.pile));
    ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1'));
    if (o.sync) localStorage.setItem('xcpets-sync', o.sync);
    /* Dec 28 2026: a regular player's browser holds every burn they ever sent. These wallets had sent none, so a pick that re-read that list once
     * per pet (4-5 s frozen for players on breed.html, most days for two weeks) took 0.1 s here and passed. */
    localStorage.setItem('xcpets-v2-pending-mainnet', JSON.stringify(Array.from({ length: 1600 }, (_, i) => ({ txid: ('5e47' + i).padStart(64, '0'), tag: 'pet:feed:' + (1000 + i), amount: 1, at: Date.now() - (i + 200) * 6e5, from: o.me, status: 'confirmed', block: 970000 }))));
  } catch (e) {}
  window.__longAt = []; window.__tap = { burns: [] };
  try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__longAt.push([e.startTime, Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); } catch (e) {}
  window.open = function () { return null; };
  const fake = { isPlaytest: true, request: (q) => { const m = q && q.method || q;
    if (m === 'xcp_requestAccounts' || m === 'xcp_accounts') return Promise.resolve({ accounts: [o.me], address: o.me });
    if (m === 'xcp_getNetwork') return Promise.resolve('mainnet');
    return Promise.reject(Object.assign(new Error('tap robot: not a real wallet'), { code: 4001 })); } };
  try { Object.defineProperty(window, 'xcpwallet', { value: fake, configurable: true }); } catch (e) {}
  const refuse = () => { const e = new Error('Cancelled. Nothing was signed or sent. (tap robot)'); e.cancelled = true; e.retry = true; e.code = 4001; return e; };
  const dry = (w, plan, viewed, dex) => {
    const rec = { tag: dex ? 'dex:' + (plan && plan.kind) : plan && plan.tag, amount: plan && plan.amount, t0: performance.now() };
    window.__tap.burns.push(rec);
    let VS = null; try { VS = window.V2Mock && V2Mock.state && V2Mock.state(); } catch (e) {}
    const me = viewed || o.me;
    let p;
    try {
      if (dex) p = Promise.resolve({ judge: null, by: 'dex' });
      else if (VS && VS.view && window.V2Split && V2Split.checkPlans) p = Promise.race([V2Split.checkPlans([plan]), new Promise(r => setTimeout(() => r({ timeout: true }), o.judgeMs))])
        .then(out => out && out.timeout ? { err: 'the check did not answer in ' + Math.round(o.judgeMs / 1000) + ' s' } : !out || out.ok === false ? { err: (out && out.skip && out.skip[0]) || 'the check did not finish' }
          : out.skip && out.skip.length ? { why: out.skip[0] } : { judge: { tip: Number(out.tip || out.server) || 0, by: out.server ? 'server' : 'device' } });
      else { const pj = w._pageJudge(plan, me); p = Promise.resolve(pj.err ? (pj.err.gate === 'rules' ? { why: pj.err.message } : { err: pj.err.message, code: pj.err.gate }) : { judge: pj.judge }); }
    } catch (e) { p = Promise.resolve({ err: 'the dry run threw: ' + String(e && e.message || e).slice(0, 160) }); }
    return p.then(r => {
      rec.ms = Math.round(performance.now() - rec.t0); rec.by = r.judge ? r.judge.by : r.by || ''; if (r.why) rec.why = String(r.why).slice(0, 160); if (r.err) { rec.err = String(r.err).slice(0, 200); rec.code = r.code || ''; }
      if (r.judge && w.signGate) { const no = w.signGate({ prod: true, kind: 'burn', tip: VS && VS.tip, chainTip: VS && VS.chainTip, judge: r.judge, rate: 5, tier: 'auto', raw: null }); if (no) rec.gate = no.code; }
      throw refuse();
    });
  };
  let W;
  const hook = (w) => { if (!w || w.__tap) return w; w.__tap = true;
    w.send = function (plan, viewed) { return dry(w, plan, viewed, false); };
    w.sendDex = function (plan) { return dry(w, plan, null, true); };
    w.current = function () { return o.me; }; w.connect = function () { return Promise.resolve(o.me); };
    return w; };
  try { Object.defineProperty(window, 'V2Wallet', { configurable: true, get: () => W, set: (v) => { W = hook(v); } }); } catch (e) {}
};

/* runs in the page: every visible thing a player can press, tagged data-tapi, newest dialog first */
const ENUM = (skipSrc) => {
  const SK = new RegExp(skipSrc, 'i'), out = [], seen = new Set();
  document.querySelectorAll('[data-tapi]').forEach(e => e.removeAttribute('data-tapi'));
  const vis = (el) => { const r = el.getBoundingClientRect(); if (!(r.width > 2 && r.height > 2)) return false; try { if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; } catch (e) {} return true; };
  const DLG = '[role=dialog],dialog[open],[aria-modal=true],.modal,.sheet,[class*="sheet"],[class*="modal"],[class*="drawer"],[class*="overlay"],[class*="popup"]';
  const Q = 'button,[role=button],[role=tab],[role=switch],[role=menuitem],[role=option],summary,label.chip,.chip,.pill,[data-act],[data-tab],[data-filter],[data-sort],[onclick],xc-select,select,input[type=checkbox],input[type=radio],a[href^="#"],a[href^="javascript"],a:not([href])[class]';
  const els = document.querySelectorAll(Q);
  for (let i = 0; i < els.length && out.length < 500; i++) {
    const el = els[i];
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[inert]')) continue;
    if (el.tagName === 'A' && el.getAttribute('href') && !/^(#|javascript)/.test(el.getAttribute('href'))) continue;
    /* a span or chip inside something pressable: the outer one is enough (a real button inside a pressable card still counts) */
    if (!/^(BUTTON|INPUT|SELECT|SUMMARY|XC-SELECT)$/.test(el.tagName) && el.getAttribute('role') !== 'button' && el.parentElement && el.parentElement.closest(Q)) continue;
    const text = ((el.getAttribute('aria-label') || '') + ' ' + (el.innerText || el.value || el.title || '')).replace(/\s+/g, ' ').trim().slice(0, 60);
    if (SK.test(text)) continue;
    const dlg = el.closest(DLG);
    const sig = [el.tagName.toLowerCase(), el.id || '', (typeof el.className === 'string' ? el.className.split(/\s+/)[0] : ''), el.getAttribute('data-act') || el.getAttribute('data-tab') || el.getAttribute('data-filter') || '', text.replace(/[\d,.]+/g, '#').slice(0, 40), dlg ? 'D' : ''].join('|');
    if (seen.has(sig)) continue;
    if (!vis(el)) continue;
    seen.add(sig); el.setAttribute('data-tapi', String(out.length));
    let z = 0; if (dlg) { const cs = getComputedStyle(dlg); z = 1 + (parseInt(cs.zIndex, 10) || 0); }
    out.push({ i: out.length, sig, text: text || el.tagName.toLowerCase(), dlg: z, kind: el.tagName === 'SELECT' ? 'select' : 'click' });
  }
  return out;
};

/* runs in the page: how much the list shows (rendered item cards + the biggest "N graves/pets/shown" number on screen) */
const COUNT = (i) => {
  const DL = '[role=dialog],dialog[open],[aria-modal=true],.sheet,[class*="sheet"],[class*="modal"],[class*="drawer"]';
  const box = i == null ? null : document.querySelector('[data-tapf="' + i + '"]'), scope = box && box.closest(DL);
  const root = scope || document.body;
  const items = Array.from(root.querySelectorAll('[data-id],[data-pid],[data-gid],[data-raise],[data-cpid],[data-rpid],[data-dpid],[data-wpid]')).filter(e => e.getClientRects().length && (scope || !e.closest(DL))).length;
  let said = -1; const t = root.innerText || ''; const re = /([\d][\d,]*)\s+(graves?|pets?|shown|results?|matches|zombies?|eggs?|items?|pieces?)\b/gi; let m; while ((m = re.exec(t))) said = Math.max(said, +m[1].replace(/,/g, ''));
  const why = /no (graves?|pets?|zombies?|results?|matches|items?|eggs?)\b|nothing (here|matches|to show)|show (every|all)|clear (the )?filters?|none match|0 (graves|pets) match|no .{0,30} match/i.test(t);
  return { items, said, why };
};
/* runs in the page: the filter boxes, tagged data-tapf */
const FILTERS = () => { const out = [];
  document.querySelectorAll('select,xc-select').forEach((s, i) => { if (!s.getClientRects().length || s.disabled) return; const o = Array.from(s.options || []); if (o.length < 2 || o.length > 40) return;
    /* settings boxes (page background, theme, sound, language) are not list filters: re-choosing one repaints or reloads the page */
    if (/background|theme|sound|music|language|fee/i.test((s.getAttribute('aria-label') || '') + ' ' + (s.closest('label') ? s.closest('label').innerText : '') + ' ' + (s.id || ''))) return;
    s.setAttribute('data-tapf', String(i)); const lab = (s.getAttribute('aria-label') || (s.closest('label') && s.closest('label').innerText.split('\n')[0]) || s.id || 'box').replace(/\s+/g, ' ').trim().slice(0, 30);
    out.push({ i, key: (s.id || '') + '|' + lab + '|' + o.length, lab, cur: s.value, opts: o.map(x => ({ v: x.value, t: (x.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30) })) }); });
  return out; };
const SETF = ([i, v]) => { const s = document.querySelector('[data-tapf="' + i + '"]'); if (!s) return false; s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return true; };
async function labelPass(pg, add, checked) {
  let boxes = []; try { boxes = await pg.evaluate(FILTERS); } catch (e) { return; }
  for (const b of boxes.filter(b => !checked.has(b.key)).slice(0, 10)) {
    checked.add(b.key);
    const tap = async (v) => { const t = await pg.evaluate(() => performance.now()).catch(() => 0); if (!(await pg.evaluate(SETF, [b.i, v]).catch(() => false))) return null; const ms = await settle(pg, t); const c = await pg.evaluate(COUNT, b.i).catch(() => null); if (c) c.ms = ms; return c; };
    const base = await pg.evaluate(COUNT, b.i).catch(() => null); if (!base) continue;
    const again = await tap(b.cur); if (!again) continue;
    const shown = (b.opts.find(o => o.v === b.cur) || {}).t || b.cur;
    if (again.items !== base.items || (base.said > 0 && again.said > 0 && again.said !== base.said)) add('label-lies', 'the ' + b.lab + ' box shows "' + shown + '" but choosing "' + shown + '" again changed the list (' + base.items + '/' + base.said + ' -> ' + again.items + '/' + again.said + ')', b.lab);
    const got = [];
    for (const o of b.opts.slice(0, 8)) { const c = await tap(o.v); if (!c) continue; got.push({ o, c });
      if (c.ms > BUDGET) add('tap-freeze', 'choosing "' + o.t + '" in ' + b.lab + ' froze the page ' + c.ms + ' ms', b.lab + ': ' + o.t);
      if (c.items === 0 && c.said <= 0 && !c.why && (base.items > 0 || base.said > 0)) add('empty-no-why', 'choosing "' + o.t + '" in ' + b.lab + ' empties the list and nothing says why or how to get back', b.lab + ': ' + o.t); }
    const any = got.find(g => /^(any|all\b|every)/i.test(g.o.t));
    if (any) { const best = got.filter(g => g !== any).sort((x, y) => Math.max(y.c.items, y.c.said) - Math.max(x.c.items, x.c.said))[0];
      if (best && Math.max(best.c.items, best.c.said) > Math.max(any.c.items, any.c.said) && /(graves?|pets?|zombies?|eggs?)/i.test(b.lab + ' ' + any.o.t) === /(graves?|pets?|zombies?|eggs?)/i.test(b.lab + ' ' + best.o.t))
        add('any-hides', '"' + any.o.t + '" in ' + b.lab + ' shows ' + Math.max(any.c.items, any.c.said) + ' but "' + best.o.t + '" shows ' + Math.max(best.c.items, best.c.said), b.lab); }
    await tap(b.cur);
  }
}
/* SAME ACTION, SAME NUMBERS (Dec 4 2026, Jake: Daily Loot's "Do it all in one burn" said 1,007 pets / ~11,739 XCPETS while My Pets'
 * Daily chores, the very same burn, said it feeds 8; "did all the audits look for these types of things?"). On every page, before the presses:
 *   numbers-differ  two places that show the same action (or the same count) show different pets or XCPETS
 *   cost-not-signed the XCPETS / pets on the button differ from the confirm sheet the button opens (the burn the wallet is asked to sign)
 * ACTIONS: each one-burn action with every place it is shown, and the button whose sheet is the truth. COUNTS: one fact shown in several
 * places. A new banner or button for an existing action goes in its row here, so the robot checks it with the others. */
const ACTIONS = [
  { name: 'Daily chores (one burn)', places: ['.td-chores i', '#dcRow .dc-note'], press: '#dcBtn' },
  { name: 'Feed all hungry', places: ['#bFeedHungry .cost'], press: '#bFeedHungry' }
];
const COUNTS = [{ name: 'hungry pets', re: '([\\d,]+)\\s+hungry\\b' }];
const NUMS = (sels) => sels.map(sel => { const el = document.querySelector(sel); if (!el || !el.offsetParent) return null; const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const num = (re) => { const m = t.match(re); return m ? Number(m[1].replace(/,/g, '')) : null; };
  return { sel, t: t.slice(0, 140), pets: num(/(?:feeds|feeding)?\s*([\d,]+) pets?\b/), xcp: num(/([\d,]+(?:\.\d+)?) XCPETS/), busy: /working out/i.test(t) }; });
const COUNT_AT = (re) => { const R = new RegExp(re, 'i'), out = []; document.querySelectorAll('body *').forEach(el => { if (!el.offsetParent || el.closest('[hidden],.reveal:not(.show)')) return;
  const t = (el.innerText || '').replace(/\s+/g, ' '); const m = t.match(R); if (!m || t.length > 200) return; if ([].some.call(el.children, c => R.test((c.innerText || '').replace(/\s+/g, ' ')))) return; /* the smallest element that says it */
  out.push({ n: Number(m[1].replace(/,/g, '')), t: t.trim().slice(0, 80), id: el.id || el.className || el.tagName }); }); return out; };
const near = (a, b) => a == null || b == null || Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005); /* "about 11,739" may round */
async function agreePass(pg, add) {
  for (const A of ACTIONS) {
    let got = []; for (let k = 0; k < 20; k++) { got = (await pg.evaluate(NUMS, A.places).catch(() => [])).filter(Boolean); if (!got.some(g => g.busy)) break; await pg.waitForTimeout(1000); }
    got = got.filter(g => g.pets != null || g.xcp != null); if (!got.length) continue;
    for (const g of got.slice(1)) if (!near(g.pets, got[0].pets) || !near(g.xcp, got[0].xcp))
      add('numbers-differ', A.name + ': "' + got[0].t + '" (' + got[0].sel + ') but "' + g.t + '" (' + g.sel + ')', A.name);
    const ok = await pg.evaluate((sel) => { const b = document.querySelector(sel); if (!b || b.disabled || !b.offsetParent) return false; b.click(); return true; }, A.press).catch(() => false); if (!ok) continue;
    let cf = null; for (let k = 0; k < 30 && !cf; k++) { await pg.waitForTimeout(500); cf = await pg.evaluate(() => { const a = document.getElementById('cfAmt'), box = document.getElementById('confirmBox'); if (!a || !box || !box.offsetParent) return null;
      const t = (document.getElementById('cfBody').innerText || '').replace(/\s+/g, ' '), m = t.match(/feeding ([\d,]+)/); return { xcp: Number(a.textContent.replace(/[^\d.]/g, '')), pets: m ? Number(m[1].replace(/,/g, '')) : null }; }).catch(() => null); }
    if (cf) { for (const g of got) if (!near(g.xcp, cf.xcp) || (cf.pets != null && !near(g.pets, cf.pets)))
        add('cost-not-signed', A.name + ': "' + g.t + '" (' + g.sel + ') but its confirm sheet asks to sign ' + cf.xcp.toLocaleString('en-US') + ' XCPETS' + (cf.pets != null ? ' feeding ' + cf.pets.toLocaleString('en-US') + ' pets' : ''), A.name);
      await pg.evaluate(() => { const n = document.getElementById('cfNo'); if (n) n.click(); }).catch(() => {}); await pg.waitForTimeout(500); }
  }
  for (const C of COUNTS) { const at = await pg.evaluate(COUNT_AT, C.re).catch(() => []), ns = [...new Set(at.map(x => x.n))];
    if (ns.length > 1) add('numbers-differ', C.name + ': ' + at.map(x => '"' + x.t + '"').join(' vs '), C.name); }
}
let shotN = 0;
async function shot(pg, rung, page, what) { if (!SHOTS) return; try { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, [rung, page.replace(/[^a-z0-9]+/gi, '_'), String(++shotN).padStart(3, '0'), what.replace(/[^a-z0-9]+/gi, '_').slice(0, 30)].join('-') + '.png') }); } catch (e) {} }

async function steady(pg, page) {
  if (GAME.test(page)) { try { await pg.waitForFunction(() => { try { const w = V2Mock.world(), n = w && w.tip > 0 && w.pets ? w.pets.length : -1; const s = window.__tapSteady || (window.__tapSteady = { n: -2, k: 0 }); s.k = n >= 0 && n === s.n ? s.k + 1 : 0; s.n = n; return s.k >= 3; } catch (e) { return false; } }, null, { timeout: 180000, polling: 1000 }); } catch (e) { return false; } }
  await pg.waitForTimeout(4000); return true;
}
/* quiet = no long task in the last 600 ms (or 8 s passed); returns the longest task since t */
async function settle(pg, t) {
  const end = Date.now() + 8000; await pg.waitForTimeout(400);
  while (Date.now() < end) { const q = await pg.evaluate(() => { const L = window.__longAt, now = performance.now(); return !L.length || L[L.length - 1][0] + L[L.length - 1][1] < now - 600; }).catch(() => true); if (q) break; await pg.waitForTimeout(250); }
  return pg.evaluate((t) => Math.max(0, ...window.__longAt.filter(x => x[0] + x[1] >= t).map(x => x[1])), t).catch(() => -1);
}

function topSelf(profile, n) { const dt = {}, self = {}, from = {}, par = {}, nm = {};
  profile.nodes.forEach(nd => { const f = nd.callFrame; nm[nd.id] = (f.functionName || '(anon)') + ' ' + (f.url.split('/').pop().split('?')[0] || '-') + ':' + (f.lineNumber + 1); (nd.children || []).forEach(c => { par[c] = nd.id; }); });
  profile.samples.forEach((id, i) => { dt[id] = (dt[id] || 0) + (profile.timeDeltas[i] || 0); });
  profile.nodes.forEach(nd => { const k = nm[nd.id]; if (/^\((idle|program|garbage collector|root)\)/.test(k)) return; const t = dt[nd.id] || 0; self[k] = (self[k] || 0) + t;
    /* the caller that spent the most in it (one level up, skipping anonymous wrappers) */ let p = par[nd.id], c = '', hop = 0; while (p && hop < WHY_DEPTH * 3) { if (!/^(\(anon\)|wrapped0?|render|orig|apply|call) /.test(nm[p]) || !par[p]) { c += (c ? ' <- ' : '') + nm[p]; if (c.split(' <- ').length >= WHY_DEPTH) break; } p = par[p]; hop++; } (from[k] || (from[k] = {}))[c] = (from[k][c] || 0) + t; });
  return Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => { const c = Object.entries(from[k] || {}).sort((a, b) => b[1] - a[1])[0]; return Math.round(v / 1000) + ' ms ' + k + (c && c[0] ? '  <- ' + c[0] : ''); }); }
(async () => {
  const L = JSON.parse(fs.readFileSync(path.join(__dirname, 'ladder.json'), 'utf8'));
  L.rungs.giant = { addr: GIANT, alive: 100000, gone: 0, first: 0, why: 'made-up: 100,000 pets (rig.js --giant)' };
  const rungs = opt('--rungs', 'giant,biggest').split(',').filter(r => L.rungs[r]);
  let allow = []; try { allow = fs.readFileSync(path.join(__dirname, 'allow.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#'); } catch (e) {}
  const browser = await chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const origins = [BASE, SYNC].map(u => new URL(u).origin), report = [], taps = [], burns = [];
  for (const rung of rungs) {
    const R = L.rungs[rung]; console.log('\n== ' + rung + ': ' + R.addr.slice(0, 12) + '… (' + R.why + ')');
    const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await cx.addInitScript(INIT, { me: R.addr, sync: SYNC, judgeMs: JUDGE_MS, pile: !RETURNING ? null : rung === 'giant' ? giantPile() : pileFor(R.addr) });
    await cx.route('**/*', r => { const u = r.request().url(); if (u.startsWith('data:') || u.startsWith('blob:') || origins.some(o => u.startsWith(o))) return r.continue(); return r.abort(); });
    /* a shared CI machine can stall one press now and then: a page with a slow press gets a second look (fresh page, same presses in the same
     * order); only presses slow BOTH times fail. Other findings (script errors, a failed dry run, a page that never loads) count the first time. */
    for (const page0 of PAGES) { const r0 = report.length; let first = null;
     for (let look = 0; look < 2; look++) {
      if (look === 1) { first = report.splice(r0); const fz = first.filter(f => f.kind === 'tap-freeze'); if (!fz.length) { report.push(...first); first = null; break; } console.log('  (second look: ' + fz.length + ' slow press' + (fz.length > 1 ? 'es' : '') + ')'); }
      const page = page0.replace('MINE', String(R.first || 42)), url = BASE + '/' + page, add = (kind, detail, btn) => report.push({ rung, page, kind, btn: btn || '', detail });
      const pg = await cx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e.message || e).split('\n')[0].slice(0, 160))); pg.on('dialog', d => d.dismiss().catch(() => {}));
      let cdp = null; try { cdp = await cx.newCDPSession(pg); if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); if (WHY) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); } } catch (e) {}
      const open = async () => { await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 }); return steady(pg, page); };
      try { if (!(await open())) { add('never-loaded', 'the world never arrived (180 s)'); await pg.close(); continue; } } catch (e) { add('load-failed', String(e.message || e).slice(0, 160)); await pg.close(); continue; }
      const done = new Set(), t0 = Date.now(); let n = 0, worst = { ms: 0 }, escapes = 0; const dlgSeen = new Set(), checked = new Set();
      if (look === 0) await agreePass(pg, add); /* same action, same numbers (counts the first look only) */
      if (LABELS) await labelPass(pg, add, checked);
      await shot(pg, rung, page, 'loaded');
      while (n < MAX_TAPS && Date.now() - t0 < PAGE_S * 1000) {
        let list = []; try { list = await pg.evaluate(ENUM, SKIP.source); } catch (e) { break; }
        const fresh = list.filter(c => !done.has(c.sig)), top = Math.max(0, ...fresh.map(c => c.dlg));
        const next = fresh.filter(c => c.dlg === top)[0] || fresh[0];
        if (!next) { if (list.some(c => c.dlg) && escapes < 3) { escapes++; await pg.keyboard.press('Escape').catch(() => {}); await pg.waitForTimeout(500); continue; } break; }
        done.add(next.sig); n++;
        if (next.dlg && !dlgSeen.has(top) && dlgSeen.size < 6) { dlgSeen.add(top); await shot(pg, rung, page, 'dialog ' + next.text); }
        const b0 = await pg.evaluate(() => window.__tap.burns.length).catch(() => 0);
        if (WHY && cdp) await cdp.send('Profiler.start').catch(() => {});
        const t = await pg.evaluate(() => performance.now()).catch(() => 0), w0 = Date.now();
        try {
          const loc = pg.locator('[data-tapi="' + next.i + '"]').first();
          if (next.kind === 'select') { const vals = await loc.evaluate(s => Array.from(s.options).map(o => o.value)); if (vals.length > 1) await loc.selectOption(vals[vals.length - 1], { timeout: 3000 }); }
          else await loc.click({ timeout: 3000 });
        } catch (e) { try { await pg.evaluate((i) => { const el = document.querySelector('[data-tapi="' + i + '"]'); if (el) el.click(); }, next.i); } catch (e2) { continue; } }
        let ms = await settle(pg, t);
        /* a burn: wait for its dry run (the check can build a world on this device first) */
        const nb = await pg.evaluate(() => window.__tap.burns.length).catch(() => b0);
        if (nb > b0) { const until = Date.now() + JUDGE_MS + 5000; while (Date.now() < until && !(await pg.evaluate((b0) => window.__tap.burns.slice(b0).every(x => x.ms != null), b0).catch(() => true))) await pg.waitForTimeout(500);
          ms = Math.max(ms, await pg.evaluate((t) => Math.max(0, ...window.__longAt.filter(x => x[0] + x[1] >= t).map(x => x[1])), t).catch(() => 0));
          const got = await pg.evaluate((b0) => window.__tap.burns.slice(b0), b0).catch(() => []);
          got.forEach(b => { burns.push(Object.assign({ rung, page, btn: next.text }, b)); console.log('      burn ' + String(b.tag).slice(0, 48) + ' -> ' + (b.err ? 'CHECK FAILED: ' + b.err : b.why ? 'refused by the rules: ' + b.why : 'approved by ' + b.by + (b.gate ? ', gate ' + b.gate : '')) + ' (' + b.ms + ' ms)');
            if (b.err) add('dry-run', 'the pre-sign check failed on ' + b.tag + ': ' + b.err, next.text); }); }
        let why = null; if (WHY && cdp) { try { const pr = (await cdp.send('Profiler.stop')).profile; if (ms > BUDGET / 2) why = topSelf(pr, 6); } catch (e) {} }
        taps.push({ rung, page, btn: next.text, sig: next.sig, ms, wall: Date.now() - w0, why });
        if (ms > worst.ms) worst = { ms, btn: next.text };
        if (ms > BUDGET) add('tap-freeze', 'pressing "' + next.text + '" froze the page ' + ms + ' ms (budget ' + BUDGET + ' ms at ' + CPU + 'x CPU)' + (why ? '; busiest: ' + why.slice(0, 3).join(', ') : ''), next.text);
        if (ms > BUDGET / 2) console.log('    ' + String(ms).padStart(5) + ' ms  ' + next.text + (why ? '\n             ' + why.join('\n             ') : ''));
        if (pg.url().split('#')[0] !== url.split('#')[0]) { try { await open(); } catch (e) { break; } }
        else if (LABELS) await labelPass(pg, add, checked);
      }
      await shot(pg, rung, page, 'after');
      errs.slice(0, 4).forEach(e => add('script-error', e));
      console.log('  ' + page.padEnd(22) + String(n).padStart(3) + ' presses, worst ' + worst.ms + ' ms' + (worst.btn ? ' ("' + worst.btn + '")' : ''));
      await pg.close();
     }
     if (first) { const again = report.splice(r0), slow2 = new Set(again.filter(f => f.kind === 'tap-freeze').map(f => f.btn)); report.push(...first.filter(f => f.kind !== 'tap-freeze' || slow2.has(f.btn))); }
    }
    await cx.close();
  }
  await browser.close();
  const keyOf = r => [r.rung, r.page, r.kind, r.btn].join(' | '), fresh = report.filter(r => !allow.some(a => keyOf(r).includes(a)));
  if (JSON_OUT) { fs.mkdirSync(path.dirname(path.resolve(JSON_OUT)), { recursive: true }); fs.writeFileSync(JSON_OUT, JSON.stringify({ budget: BUDGET, cpu: CPU, taps, burns, findings: report }, null, 1)); }
  console.log('');
  report.forEach(r => console.log((fresh.includes(r) ? 'FAIL ' : 'known ') + keyOf(r) + ' :: ' + r.detail));
  console.log('tap-check: ' + taps.length + ' presses, ' + burns.length + ' burns dry-run, ' + report.length + ' finding(s), ' + fresh.length + ' not on the known list');
  process.exit(fresh.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
