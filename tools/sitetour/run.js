/* Site tour robot (Nov 28 2026, Jake: "check everything in the whole site, every page, move, popup, screen, pet, all of it").
 * After every site deploy (and every few hours) it opens EVERY page of the live site like a player, on a phone and a desktop screen,
 * presses every button it can see (and every button inside the pop-ups those open), opens a pet page for every kind of pet, and
 * checks every link. It reports what a player would hit: script errors, freezes, slow pages, pages stuck on "Loading…", empty pages,
 * blank pictures, broken images or files, buttons that do nothing, pop-ups that will not close, burn sheets with no price, the Live
 * feed falling behind the chain.
 *
 * READ-ONLY. It never signs or burns anything:
 *   - view-only wallet (localStorage xcpets-v2-me) plus a pretend XCP Wallet that refuses every signature;
 *   - V2Wallet.send / sendDex are replaced by functions that only record what the page asked for and refuse it;
 *   - every network request that is not a plain read (GET/HEAD) is blocked, except the server's read-only pre-sign check
 *     (POST /xp/v1/check, which signs and stores nothing);
 *   - the "Sign & burn" button (#cfYes) and anything that says sign / broadcast is never pressed: a burn sheet that opens is
 *     checked (it has a title and a price) and then cancelled.
 *
 *   node tools/sitetour/run.js [--base https://xcpets.fun] [--sizes phone,desktop] [--pages index.html,live.html] [--shard 1/2]
 *                              [--wallet keen|evan|<addr>] [--out previews/sitetour] [--shots] [--max-press 70] [--sync <url>]
 * Writes <out>/report.json ({ problems, notes, pages }) and <out>/summary.md. Exit 1 when a problem is not in allow.txt. */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('../playtest/lib');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..');
const BASE = opt('--base', 'https://xcpets.fun').replace(/\/+$/, ''), SYNC = opt('--sync', '').replace(/\/+$/, '');
const OUT = path.resolve(ROOT, opt('--out', 'previews/sitetour')), SHOTS = A.includes('--shots');
/* --cpu N (Dec 3 2026, gmoney's "Page Unresponsive"): slow the CPU N times from the first byte, the way a phone plays. The tour ran the
 * biggest wallets at full desktop speed, so their freezes never crossed --freeze. The workflow uses 4 for the big wallets on phone. */
const CPU = +opt('--cpu', 1);
const MAXP = +opt('--max-press', 70), FREEZE = +opt('--freeze', 2000), FREEZE_LOAD = +opt('--freeze-load', 4000);
/* Every kind of player (Jake, Nov 28 2026: "it should work for new players and old, rich in xcpets and poor", small and very, very large
 * wallets). --as picks one; view-only for all of them. Counts from api/pets.json at block 977,987. */
const PLAYERS = {
  visitor: '',                                                                     /* a brand-new visitor: no wallet, tutorial and coach on */
  new: '12JSmc5R82YVdRQYRJXUfBT4XQLn4fG23g',                                       /* holds XCPETS, never burned, 0 pets (welcome-gift list) */
  gone: 'bc1p5gksv8dtsqydu548z2qmyyuv5gll3sufkzl0gsf3e0mhczs9y7sq0k98rn',          /* 0 living pets, 8 dead */
  empty: '1BitcoinEaterAddressDontSendf59kuE',                                     /* no pets and no XCPETS at all */
  small: '15e15ua6A3FJqjMevtrWcFSzKn9k6bMQeA',                                     /* 10 pets */
  hundred: 'bc1q3uk2gfxyyhxnkmvjs7nwqadknkvvqejgrk8nww',                           /* 108 living, 2,400 gone */
  keen: 'bc1pd8pantl2vmvdf5uvtvvn0r3xnnuxvp0wln8xmlxqmykxfnte3mwqmes2ut',          /* ~2,000 living pets, 12,000 graves */
  huge: 'bc1pfvkpmllr7mtn5uazqxumwp39h2ny3c8l6fmrgvjv2cqn5wlpt7hssf3gqd',          /* Evan: 40,000+ pets */
  biggest: 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q',                           /* G Money: 18,000 living, 51,000 gone */
};
/* the wallet-size work (tools/wallet-ladder/ladder.json) re-picks these as wallets grow: its rungs win when the file is there */
try { const lad = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')); const R = lad.rungs || lad;
  (Array.isArray(R) ? R.map(x => [x.name || x.rung, x]) : Object.entries(R)).forEach(([k, v]) => { const a = typeof v === 'string' ? v : v && (v.address || v.addr || v.wallet); if (k && k !== 'visitor' && typeof a === 'string' && a.length > 20) PLAYERS[k] = a; }); } catch (e) {}
PLAYERS.evan = PLAYERS.huge;
const AS = opt('--as', opt('--wallet', 'keen'));
let ME = Object.prototype.hasOwnProperty.call(PLAYERS, AS) ? PLAYERS[AS] : AS;
const SIZES = opt('--sizes', 'phone,desktop').split(',').filter(s => L.SIZES[s]);
/* every page of the site (404 and the old archive are pages too: a player can land on them) */
const ALL = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)).sort().concat(['tg/index.html']);
let PAGES = opt('--pages', '') ? opt('--pages').split(',').map(s => s.trim()).filter(Boolean) : ALL.slice();
const SHARD = opt('--shard', ''); if (SHARD) { const [k, n] = SHARD.split('/').map(Number); PAGES = PAGES.filter((_, i) => i % n === k - 1); }
const PETS = !A.includes('--no-pets') && (!SHARD || SHARD.startsWith('1/')); /* the pet pages run in shard 1 */
const LINKS = !A.includes('--no-links') && (!SHARD || SHARD.startsWith('1/'));
/* pages that load the game world (pets): they get 3 minutes to show pets */
const GAME = /^(index|play|fight|breed|rare-room|raid|cemetery|shop|pet|petdex|pets|pantheon|hybrids|ranking|hall-of-fame|live|watch|tokens|petcoin|inscriptions|practice[-a-z]*)\.html/;

const problems = [], notes = [], pages = [];
let WHERE = '';
function problem(kind, detail) { problems.push({ where: WHERE, kind, detail: String(detail).replace(/\s+/g, ' ').slice(0, 600) }); console.log('   ✗ ' + kind + ': ' + String(detail).slice(0, 220)); }
function ok(msg) { console.log('   ✓ ' + msg); }
function note(msg) { notes.push(WHERE + ': ' + msg); console.log('   · ' + msg); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const host = u => { try { return new URL(u).host; } catch (e) { return ''; } };
const SITE = host(BASE), SERVER = SYNC ? host(SYNC) : 'node.xcpets.fun';
const ours = u => { const h = host(u); return h === SITE || h === 'www.' + SITE || h === SERVER; };

/* Runs in every page before its own scripts (after playtest/lib's INIT): the wallet refuses every signature. */
const NOSIGN = () => {
  const refuse = (what) => function (plan) {
    try { window.__pt.burns.push({ refused: true, what, tag: plan && plan.tag, amount: plan && plan.amount, kind: plan && plan.kind }); } catch (e) {}
    return Promise.reject(Object.assign(new Error('Site tour robot: signing is switched off (nothing was sent)'), { code: 4001 }));
  };
  let W;
  try { Object.defineProperty(window, 'V2Wallet', { configurable: true, get: () => W, set: (v) => { W = v; if (v && !v.__tour) { v.__tour = 1; v.send = refuse('send'); v.sendDex = refuse('sendDex'); } } }); } catch (e) {}
  /* a page change counter and DOM change counter: did a press do anything? */
  /* every DOM change, with the node it touched: a press "did something" when it changed a node the page was not already changing by
   * itself (clocks, tickers, animations) in the half second before the press */
  const T = window.__tour = { muts: 0, recs: [], snd: [] };
  /* Dec 13 2026 (studio.html: 29 sound buttons "changed nothing on screen"): a press that starts a sound did something a player hears.
   * Every WebAudio tone (oscillator / buffer start) and every <audio> play is noted with its time, like a DOM change. */
  try { const AS = window.AudioScheduledSourceNode && AudioScheduledSourceNode.prototype; if (AS && AS.start) { const s0 = AS.start; AS.start = function () { try { T.snd.push(performance.now()); if (T.snd.length > 400) T.snd.splice(0, 200); } catch (e) {} return s0.apply(this, arguments); }; } } catch (e) {}
  try { const MP = window.HTMLMediaElement && HTMLMediaElement.prototype; if (MP && MP.play) { const p0 = MP.play; MP.play = function () { try { T.snd.push(performance.now()); } catch (e) {} return p0.apply(this, arguments); }; } } catch (e) {}
  const start = () => { try { new MutationObserver(l => { T.muts += l.length; const t = performance.now(); for (const r of l) { T.recs.push([t, r.target]); } if (T.recs.length > 6000) T.recs.splice(0, T.recs.length - 4000); }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); } catch (e) {} };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
};

/* the only requests the robot lets through: plain reads, and the server's read-only pre-sign check (it signs and stores nothing) */
function readOnly(method, url) {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  try { const x = new URL(url); return method === 'POST' && x.host === SERVER && x.pathname === '/xp/v1/check'; } catch (e) { return false; }
}
async function context(browser, size) {
  const S = L.SIZES[size];
  const cx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: 1, isMobile: !!S.mobile, hasTouch: !!S.mobile });
  /* the playtest INIT sets the view wallet, skips the tutorial, records long tasks; its pretend wallet is replaced by NOSIGN's refusals */
  await cx.addInitScript(L.INIT, { me: ME || 'none', sync: SYNC || undefined, wallet: !!ME });
  /* a brand-new visitor: no wallet at all, and the tutorial / coach a first visit gets */
  if (!ME) await cx.addInitScript(() => { try { ['xcpets-v2-me', 'xcpets-xcpwallet-address', 'xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.removeItem(k)); } catch (e) {} });
  await cx.addInitScript(NOSIGN);
  cx.__blocked = [];
  await cx.route('**/*', r => { const q = r.request(), m = q.method(), u = q.url(); if (readOnly(m, u)) return r.continue(); cx.__blocked.push(m + ' ' + u.slice(0, 120)); return r.abort('blockedbyclient'); });
  return cx;
}

/* ---------------------------------------------------------------- one page */
async function watch(pg) {
  const log = { errors: [], bad: [] };
  if (CPU > 1) { try { const cd = await pg.context().newCDPSession(pg); await cd.send('Emulation.setCPUThrottlingRate', { rate: CPU }); } catch (e) { } }
  pg.on('pageerror', e => log.errors.push(String(e.message || e).slice(0, 200) + ' @ ' + String(e.stack || '').split('\n').slice(1, 4).map(x => x.trim().replace(/\?v=[^:]+/, '').replace(BASE + '/', '')).join(' < ')));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_|blockedbyclient|Site tour robot/.test(m.text())) log.errors.push('console: ' + m.text().slice(0, 200)); });
  /* a missing script, style, picture or page is broken; a data read the page handles itself (t/<id>.json exists only for tokenized pets)
   * is only broken when the server fails (5xx) */
  pg.on('response', r => { const u = r.url(), ty = r.request().resourceType(), hard = /^(document|script|stylesheet|image|font)$/.test(ty); if (ours(u) && r.status() >= (hard ? 400 : 500) && !/\/_t\//.test(u)) log.bad.push(r.status() + ' ' + u.replace(BASE + '/', '').replace(/\?.*$/, '')); });
  pg.on('requestfailed', r => { const u = r.url(), why = (r.failure() || {}).errorText || ''; if (ours(u) && !/ERR_ABORTED|blockedbyclient/.test(why)) log.bad.push('failed ' + u.replace(BASE + '/', '').replace(/\?.*$/, '') + ' (' + why + ')'); });
  pg.on('dialog', d => { pg.__dialog = d.message().slice(0, 120); d.dismiss().catch(() => {}); });
  pg.on('crash', () => problem('crash', 'the tab crashed'));
  return log;
}
function drain(log, what) {
  const e = log.errors.splice(0), b = log.bad.splice(0);
  [...new Set(e)].slice(0, 4).forEach(x => problem('script-error', what + ': ' + x));
  [...new Set(b)].slice(0, 4).forEach(x => problem('broken-file', what + ': ' + x));
}
async function freezes(pg, since, what, budget) {
  const ms = await L.responsive(pg, 10000);
  if (ms < 0) { problem('freeze', what + ': the page stopped answering for 10 s'); return true; }
  const long = (await L.longSince(pg, since)).filter(x => x.ms > (budget || FREEZE));
  if (long.length) { problem('freeze', what + ': the page froze for ' + Math.max(...long.map(x => x.ms)) + ' ms'); return true; }
  return false;
}
/* what a player sees right now: words, stuck "Loading…" lines, blank pictures, broken images */
const LOOK = () => {
  const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity !== 0; };
  const text = (document.body && document.body.innerText) || '';
  const loading = [];
  document.querySelectorAll('body *').forEach(e => { if (e.children.length > 2 || !vis(e)) return; const t = (e.innerText || '').trim();
    if (t.length < 90 && /^(loading|reading (xcpets|the chain|burns)|loading the latest|fetching|please wait|one moment)\b/i.test(t) && !/\b(failed|error)\b/i.test(t)) loading.push(t.slice(0, 60)); });
  let blank = 0, cv = 0;
  document.querySelectorAll('canvas').forEach(c => { if (!vis(c) || c.width < 24 || c.height < 24) return; const r = c.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    /* an overlay layer over another picture (speech bubbles, effects: V2Sharp.top) is empty most of the time */
    if (/absolute|fixed/.test(getComputedStyle(c).position) && c.parentElement && c.parentElement.querySelectorAll('canvas').length > 1) return; cv++;
    try { const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return; const d = g.getImageData(0, 0, c.width, c.height).data; let any = false; for (let i = 3; i < d.length; i += 4 * 7) if (d[i]) { any = true; break; } if (!any) blank++; } catch (e) {} });
  const imgs = [...document.images].filter(i => vis(i) && i.complete && !i.naturalWidth && i.src && !/^data:/.test(i.src)).map(i => i.src.replace(location.origin + '/', '').slice(0, 80));
  return { chars: text.length, head: text.slice(0, 200), loading: [...new Set(loading)].slice(0, 4), canvases: cv, blank, imgs: imgs.slice(0, 4), title: document.title };
};
const MODAL = '.reveal.on, [role=dialog], [aria-modal=true], dialog[open], #confirmBox.on, .sheet.on, .modal.on, .ov.on';
const MODALS = (sel) => [...document.querySelectorAll(sel + (window.XcpDock && XcpDock.SHEETS ? ', ' + XcpDock.SHEETS + ', ' + XcpDock.AUTO : ''))] /* Dec 2 2026: + the page's own overlay lists (js/v2-dock.js), e.g. the Flex Forge .qs-modal */.filter(e => !e.hasAttribute('data-tour-base')).filter(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden'; }).map(e => e.id || String(e.className).split(' ')[0] || e.tagName);
/* pop-ups open right now, minus what the page shows by itself (petdex.html's whole page is a dialog) */
async function modals(pg) { return pg.evaluate(MODALS, MODAL).catch(() => []); }
/* close what is open, like a player: Cancel on a burn sheet, then Escape, then the box's own close words. Never Sign & burn. */
/* Dec 13 2026 (cemetery-lean.html as Evan: "a pop-up stayed open (ca-ov) and would not close"): a wallet's first visit plays its recent
 * moments one after another (js/cem-lean.js, js/v2-cem-anim.js watch: the next one 0.4-0.9 s after the last closes), so the robot closed one
 * and saw "the same" pop-up again. Each round marks what is open; a round that closed one of those made progress and the robot goes on
 * (at most 24 rounds); three rounds in a row that close nothing = really stuck. */
const MARK = ([sel, k]) => { let n = 0; [...document.querySelectorAll(sel + (window.XcpDock && XcpDock.SHEETS ? ', ' + XcpDock.SHEETS + ', ' + XcpDock.AUTO : ''))].forEach(e => {
  if (e.hasAttribute('data-tour-base')) return; const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden') { e.setAttribute('data-tour-x', k); n++; } }); return n; };
const MARKED = (k) => [...document.querySelectorAll('[data-tour-x="' + k + '"]')].filter(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return e.isConnected && r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden'; }).length;
async function closeAll(pg) {
  let still0 = 0;
  for (let i = 0; i < 24 && still0 < 3; i++) {
    const open = await modals(pg); if (!open.length) return true;
    const k = 'c' + i + '-' + Date.now(), had = await pg.evaluate(MARK, [MODAL, k]).catch(() => 0);
    const hit = await pg.evaluate(([sel]) => {
      const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden'; };
      const no = document.getElementById('cfNo'); const cb = document.getElementById('confirmBox');
      if (cb && cb.classList.contains('on') && no && vis(no)) { no.click(); return 'cancel'; }
      const la = document.querySelector('.la-ov'); if (la) { la.click(); return 'scene'; }
      const W = /^\s*(✕|×|x|close|cancel|skip|got it|ok|later|not now|done|back|no thanks|maybe later|continue)\s*$/i;
      const boxes = [...document.querySelectorAll(sel)].filter(e => vis(e) && !e.hasAttribute('data-tour-base')).reverse();
      for (const b of boxes) { const btn = [...b.querySelectorAll('button, [role=button], a')].find(x => vis(x) && !x.disabled && x.id !== 'cfYes' && (W.test(x.textContent || '') || /close/i.test(x.getAttribute('aria-label') || ''))); if (btn) { btn.click(); return 'closed ' + (b.id || b.className); } }
      return '';
    }, [MODAL]).catch(() => '');
    if (!hit) { await pg.keyboard.press('Escape').catch(() => {}); await sleep(400); }
    await sleep(500);
    const left = await pg.evaluate(MARKED, k).catch(() => had);
    still0 = left < had ? 0 : still0 + 1;
  }
  return !(await modals(pg)).length;
}

/* the buttons on screen (or inside one pop-up): one per kind (same words + same class), never the signing ones */
const BUTTONS = ([inside, pre]) => {
  const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden' && c.pointerEvents !== 'none'; };
  const root = inside ? document.querySelector(inside) : document;
  if (!root) return [];
  const NEVER = /sign\s*(&|and)?\s*(burn|send)|^\s*sign\b|broadcast|connect (xcp|wallet)|disconnect|log ?out|delete my|reset (all|everything)/i;
  const els = [...root.querySelectorAll('button, [role=button], summary, a[href^="#"], a[href=""], a:not([href]), [onclick], [data-tap], input[type=checkbox], input[type=radio], select')];
  const seen = {}, out = [];
  els.forEach(e => {
    if (!vis(e) || e.disabled || e.getAttribute('aria-disabled') === 'true' || e.id === 'cfYes' || e.closest('#cfYes')) return;
    if (!inside && e.closest('.reveal.on, [role=dialog], [aria-modal=true]')) return; /* pop-up buttons are pressed when the pop-up is open */
    const words = (e.innerText || e.value || e.getAttribute('aria-label') || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 50);
    if (NEVER.test(words) || NEVER.test(e.getAttribute('aria-label') || '')) return;
    const kind = e.tagName + '|' + words.replace(/[0-9,.#]+/g, '9') + '|' + String(e.className).split(' ')[0];
    seen[kind] = (seen[kind] || 0) + 1; if (seen[kind] > 1) return;
    e.setAttribute('data-tour', pre + out.length);
    const on = e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' || e.getAttribute('aria-selected') === 'true' || /(^|\s)(on|active|sel|selected|cur)(\s|$)/.test(String(e.className));
    out.push({ kind, on, i: pre + out.length, words: words || '(' + (e.id || String(e.className).split(' ')[0] || e.tagName.toLowerCase()) + ')', id: e.id || '', tag: e.tagName.toLowerCase() });
  });
  return out;
};

async function press(pg, log, b, what, sel) {
  const loc = pg.locator((sel ? sel + ' ' : '') + '[data-tour="' + b.i + '"]').first();
  if (!(await loc.count().catch(() => 0))) return 'gone';
  /* a header drop-down (☰ menu, Places) left open by the last press closes on the player's next tap outside it (js/v2-header.js), but the
   * robot's click refuses a covered target first: close it the way that tap would (Dec 2 2026: the season bar's × read "covered by the menu") */
  await loc.evaluate(n => document.querySelectorAll('header details[open]').forEach(dt => { if (!dt.contains(n)) dt.open = false; })).catch(() => {});
  await loc.evaluate(n => n.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })).catch(() => {});
  await sleep(150);
  /* Dec 13 2026 (index / inscriptions / petcoin: "👀 Peek at any wallet" covered by "Groyper arrives Skip"; pantheon / cemetery-lean: the
   * header covered by a Mythic God or cemetery moment): a scene that plays by itself (an arrival once per player when its card scrolls into
   * view, a wallet's recent moments on a first visit) can come up while the robot scrolls to a button. The sweep closes every pop-up after each
   * press, so on the page itself (not inside a pop-up) anything open now came up on its own: a player closes it first, and so does the robot. */
  const selfUp = async () => { if (sel || !(await modals(pg)).length) return false; await closeAll(pg); await loc.evaluate(n => n.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })).catch(() => {}); await sleep(150); return true; };
  await selfUp();
  let before = null, tClick = 0, t = 0, mod0 = [];
  const mark = async () => { before = await pg.evaluate(() => ({ t: performance.now(), y: scrollY, burns: (window.__pt.burns || []).length })).catch(() => null);
    await sleep(600); /* the page's own ticking (timers, animations) in this stretch is not the press's doing */
    tClick = await L.now(pg); t = tClick; mod0 = await modals(pg); };
  await mark();
  const url0 = pg.url(); pg.__dialog = '';
  /* a button that opens a new tab (window.open: the Telegram mini app's "Open the full Live Feed") changes nothing on its own page */
  const tabs0 = pg.context().pages();
  await pg.evaluate(() => { window.__tourMark = 1; }).catch(() => {});
  if (process.env.TOUR_DEBUG) console.log('     at: ' + await loc.evaluate(n => { const r = n.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return JSON.stringify([Math.round(r.top), Math.round(r.height), scrollY]) + ' top=' + (t ? t.outerHTML.slice(0, 80) : '-'); }).catch(e => e.message));
  let e0 = null;
  try { await loc.click({ timeout: 3000 }); } catch (e) { e0 = e; if (process.env.TOUR_DEBUG) console.log('     click: ' + e.message.split('\n').slice(0, 12).join(' / ').slice(0, 600)); }
  if (e0 && /intercepts pointer events/.test(e0.message)) {
    /* covered in the middle: a finger taps another part of it that shows (5 spots), else it is really covered */
    const spot = await loc.evaluate(n => { const r = n.getBoundingClientRect(), w = (n.innerText || '').trim();
      for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.75], [0.8, 0.75]]) { const t = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        if (t && (t === n || n.contains(t) || (w && (t.innerText || '').trim() === w))) return { x: r.width * fx, y: r.height * fy }; } return null; }).catch(() => null);
    if (spot) { try { await loc.click({ timeout: 3000, position: spot, force: true }); e0 = null; } catch (e3) {} }
    /* a scene or pop-up came up on its own meanwhile (an arrival, the hatch reveal): a player closes it and taps again. On the page itself any
     * open pop-up came up on its own (selfUp); inside a pop-up only one that was not there before the tap */
    if (e0 && (!sel ? (await modals(pg)).length : (await modals(pg)).some(x => !mod0.includes(x)))) {
      if (!(await selfUp())) { await closeAll(pg); await loc.evaluate(n => n.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })).catch(() => {}); }
      if (!sel) await mark(); /* closing it changed the page: start the "did it do something" window again */
      try { await loc.click({ timeout: 3000 }); e0 = null; } catch (e4) { e0 = e4; } }
  }
  if (e0) {
    const e = e0;
    if (/intercepts pointer events/.test(e.message)) {
      const by = await loc.evaluate(n => { const r = n.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!t) return 'off screen'; const c = t.closest('[id]');
        return t.tagName.toLowerCase() + (t.className && typeof t.className === 'string' ? '.' + t.className.split(' ')[0] : '') + (c ? ' in #' + c.id : '') + ' "' + (t.innerText || '').replace(/\s+/g, ' ').slice(0, 40) + '"'; }).catch(() => '');
      if (!by) return 'gone';
      problem('button-covered', what + ': "' + b.words + '" is covered by ' + by + ' (a finger cannot press it)'); await shot(pg, 'covered'); return 'covered'; }
    /* never a forced tap at its spot: that presses whatever sits on top of it. A DOM click on the button itself instead (it moves or animates) */
    try { await loc.dispatchEvent('click'); } catch (e2) { return 'gone'; }
  }
  await sleep(1300);
  const tabs = pg.context().pages().filter(x => x !== pg && !tabs0.includes(x)); for (const x of tabs) await x.close().catch(() => {});
  if (pg.url().split('#')[0] !== url0.split('#')[0]) { await pg.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {}); return 'left'; }
  /* the press reloaded the page (Refresh, Reload chain): its buttons are new, tag them again */
  if (!(await pg.evaluate(() => window.__tourMark === 1).catch(() => false))) { await pg.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {}); return 'reloaded'; }
  const froze = await freezes(pg, t, what + ': "' + b.words + '"');
  drain(log, what + ': after "' + b.words + '"');
  const after = await pg.evaluate(([t0, t1]) => { const R = window.__tour.recs, noisy = new Set(); R.forEach(([t, n]) => { if (t >= t0 && t < t1) noisy.add(n); });
    let fresh = 0; R.forEach(([t, n]) => { if (t < t1) return; let x = n, k = 0; while (x && k < 4) { if (noisy.has(x)) return; x = x.parentNode; k++; } fresh++; });
    /* a sound started by the press (none playing by itself in the half second before it, e.g. music) */
    const S = window.__tour.snd || [], sound = S.some(t => t >= t1) && !S.some(t => t >= t0 && t < t1);
    return { fresh, sound, y: scrollY, burns: (window.__pt.burns || []).slice(-3) }; }, [before ? before.t : 0, tClick]).catch(() => null);
  const mod1 = await modals(pg); if (process.env.TOUR_DEBUG) console.log('     [' + b.i + '] ' + b.words + ' ' + JSON.stringify(mod0) + ' -> ' + JSON.stringify(mod1));
  if (!before || !after || froze) return 'frozen';
  if (after.burns.length > before.burns) problem('signing-asked', what + ': "' + b.words + '" asked the wallet to sign straight away (no confirm sheet): ' + JSON.stringify(after.burns.slice(-1)));
  const changed = after.fresh > 0 || after.sound || tabs.length > 0 || b.on || after.y !== before.y || pg.__dialog || mod1.join() !== mod0.join() || pg.url() !== url0;
  return { changed, opened: mod1.filter(x => !mod0.includes(x)) };
}

async function sheetCheck(pg, what) {
  const s = await pg.evaluate(() => { const c = document.getElementById('confirmBox'); if (!c || !c.classList.contains('on')) return null;
    return { title: ((document.getElementById('cfTitle') || {}).textContent || '').trim(), amt: ((document.getElementById('cfAmt') || {}).textContent || '').trim(), body: ((document.getElementById('cfBody') || {}).innerText || '').slice(0, 300) }; }).catch(() => null);
  if (!s) return null;
  if (!s.title) problem('burn-sheet', what + ': the burn sheet opened with no title');
  if (!/\d/.test(s.amt) || /NaN|undefined|null|Infinity/.test(s.amt + s.body)) problem('burn-sheet', what + ': the burn sheet shows a broken price: "' + s.amt + '" ' + s.body.slice(0, 120));
  return s;
}

async function sweep(pg, log, what, depth, inside) {
  const list = await pg.evaluate(BUTTONS, [inside || null, inside ? 'p' + depth + '-' : 't']).catch(() => []);
  const res = { pressed: 0, nothing: [], sheets: [] };
  const page0 = pg.url();
  /* after the page is opened again its buttons are tagged afresh: find each by its kind, not its old number */
  const tagOf = new Map(list.map(b => [b.kind, b.i]));
  const retag = async () => { const l = await pg.evaluate(BUTTONS, [null, 't']).catch(() => []); tagOf.clear(); l.forEach(x => tagOf.set(x.kind, x.i)); };
  for (const b0 of list.slice(0, inside ? 14 : MAXP)) {
    if (pg.isClosed()) break;
    if (!tagOf.has(b0.kind)) continue;
    const b = Object.assign({}, b0, { i: tagOf.get(b0.kind) });
    const r = await press(pg, log, b, what, inside);
    if (typeof r === 'string') {
      if (r === 'left') { res.pressed++; drain(log, what + ': "' + b.words + '" (opened ' + pg.url().replace(BASE + '/', '') + ')'); if (!inside) { await pg.goto(page0, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {}); await settle(pg, what); await retag(); } else return res; }
      if (r === 'reloaded') { res.pressed++; await settle(pg, what); await retag(); if (inside) return res; continue; }
      if (r === 'frozen') { await pg.goto(page0, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {}); await settle(pg, what); await retag(); }
      continue;
    }
    res.pressed++;
    if (!r.changed) res.nothing.push(b.words);
    const s = await sheetCheck(pg, what + ': "' + b.words + '"');
    if (s) res.sheets.push(b.words + ' → ' + s.title + ' (' + s.amt + ')');
    /* a pop-up it opened: press the buttons inside it too (one level), then close it */
    if (!s && depth < 1 && r.opened.length) {
      const id = r.opened[r.opened.length - 1];
      const sel = /^[A-Za-z][\w-]*$/.test(id) ? (await pg.evaluate(i => !!document.getElementById(i), id).catch(() => false) ? '#' + id : '.' + id) : null;
      if (sel) { const inner = await sweep(pg, log, what + ' › ' + b.words, depth + 1, sel); res.pressed += inner.pressed; res.nothing.push(...inner.nothing.map(x => b.words + ' › ' + x)); res.sheets.push(...inner.sheets); }
    }
    if (inside) { if (!(await pg.evaluate((s) => !!document.querySelector(s), inside).catch(() => false))) return res; continue; }
    let shut = await closeAll(pg);
    if (!shut && r.opened.length) { /* a pop-over its own button opens and closes (the network fee picker): press that button again */
      const again = await press(pg, log, b, what, inside); shut = !(await modals(pg)).length || (await closeAll(pg));
      if (shut && typeof again !== 'string') note('"' + b.words + '" opens a pop-up (' + r.opened.join(', ') + ') that only closes by pressing "' + b.words + '" again (no ✕, Escape or Close)'); }
    if (!shut) { problem('stuck-popup', what + ': after "' + b.words + '" a pop-up stayed open (' + (await modals(pg)).join(', ') + ') and would not close'); await shot(pg, 'stuck'); await pg.goto(page0, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {}); await settle(pg, what); await retag(); }
    if (pg.url() !== page0 && pg.url().split('#')[0] === page0.split('#')[0]) { /* a #hash button: fine */ }
  }
  return res;
}

async function shot(pg, name) { if (!SHOTS && name !== 'stuck' && name !== 'covered') return; try { await pg.screenshot({ path: path.join(OUT, (WHERE + '-' + name).replace(/[^a-z0-9.-]+/gi, '_') + '.png') }); } catch (e) {} }

/* the game is in: a world with pets, or (a small or empty wallet's world can hold under 20 pets) the page has finished its check */
async function ready(pg, ms) {
  /* a brand-new visitor (no wallet) gets a world with the chain tip and no pets of its own: that is ready too */
  try { await pg.waitForFunction((me) => { try { const w = V2Mock.world(), S = V2Mock.state ? V2Mock.state() : {}; return !!(w && w.pets && (w.pets.length > 20 || S.verified || S.viewChecked || (S.view && w.pets.length) || (!me && w.tip > 0))); } catch (e) { return false; } }, ME, { timeout: ms, polling: 1000 }); return true; } catch (e) { return false; }
}
/* wait like a player: pets in (game pages), "Loading…" gone, welcome scenes closed */
async function settle(pg, what) {
  const t0 = Date.now();
  await sleep(1500);
  if (GAME.test(what) && await pg.evaluate(() => !!(window.V2Mock && V2Mock.world)).catch(() => false)) {
    const okW = await ready(pg, 180000);
    if (!okW && /^(play|fight|breed|rare-room|raid|cemetery|shop|pet|petdex)\.html/.test(what)) { problem('no-world', what + ': the pets never loaded (3 min)'); return false; }
  }
  let look = null;
  for (let i = 0; i < 30; i++) { await sleep(2000); look = await pg.evaluate(LOOK).catch(() => null); if (look && !look.loading.length && (look.chars > 200 || i >= 2)) break; }
  await closeAll(pg);
  /* a player has touched the page by now: the page stops undoing scrolls it did not make (js/v2-intuitive.js pins a deep link for
   * 20 s until the first touch), so the robot's own scrolling to a button is not undone */
  await pg.mouse.wheel(0, 40).catch(() => {}); await pg.evaluate(() => { try { document.dispatchEvent(new WheelEvent('wheel', { bubbles: true })); } catch (e) {} }).catch(() => {}); await sleep(300);
  /* whatever stays up after closing is part of the page (petdex.html's whole page is a dialog): those exact elements, not their class */
  pg.__base = await pg.evaluate((sel) => { const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 2 && r.height > 2 && c.display !== 'none' && c.visibility !== 'hidden'; };
    return [...document.querySelectorAll(sel)].filter(vis).map(e => { e.setAttribute('data-tour-base', '1'); return e.id || e.className; }); }, MODAL).catch(() => []);
  return { secs: (Date.now() - t0) / 1000, look };
}

async function tourPage(browser, size, page) {
  WHERE = page + ' (' + size + ', ' + AS + ')'; console.log('\n▶ ' + WHERE);
  const cx = await context(browser, size), pg = await cx.newPage(), log = await watch(pg);
  const rec = { page, size };
  try {
    const t0 = Date.now();
    await pg.goto(BASE + '/' + page, { waitUntil: 'domcontentloaded', timeout: 90000 });
    const s = await settle(pg, page); if (!s) { drain(log, 'loading'); return rec; }
    rec.secs = Math.round((Date.now() - t0) / 100) / 10;
    const look = await pg.evaluate(LOOK).catch(() => null);
    if (rec.secs > 60) problem('slow-load', page + ' took ' + rec.secs.toFixed(0) + ' s to be ready'); else ok('ready in ' + rec.secs + ' s');
    if (look) {
      if (look.loading.length) problem('stuck-loading', 'still says "' + look.loading.join('", "') + '" after a minute');
      if (look.chars < 250 && page !== '404.html') problem('empty-page', 'shows almost nothing (' + look.chars + ' characters: "' + look.head + '")');
      if (look.blank) problem('blank-picture', look.blank + ' of ' + look.canvases + ' pictures on screen are blank');
      if (look.imgs.length) problem('broken-image', look.imgs.join(', '));
      rec.canvases = look.canvases;
    }
    await freezes(pg, 0, 'first load', FREEZE_LOAD);
    drain(log, 'loading');
    const lay = (await L.audit(pg)).filter(x => /wider|off-screen/.test(x.kind)).slice(0, 2);
    lay.forEach(x => problem('layout', x.kind + ' ' + x.where + ' ' + x.detail));
    await shot(pg, 'loaded');
    if (CHECKS[page.split('?')[0]]) { try { await CHECKS[page.split('?')[0]](pg, log, rec); } catch (e) { problem('robot-error', 'check: ' + e.message.split('\n')[0]); } }
    const sw = await sweep(pg, log, page, 0, null);
    rec.pressed = sw.pressed; rec.sheets = sw.sheets.length;
    ok('pressed ' + sw.pressed + ' buttons, ' + sw.sheets.length + ' burn sheets opened and cancelled');
    sw.sheets.slice(0, 8).forEach(x => note('burn sheet: ' + x));
    if (sw.nothing.length) problem('did-nothing', sw.nothing.length + ' button(s) changed nothing on screen: "' + sw.nothing.slice(0, 12).join('", "') + '"');
    drain(log, 'pressing buttons');
    if (cx.__blocked.length) note('blocked (read-only): ' + [...new Set(cx.__blocked)].slice(0, 4).join(', '));
  } catch (e) { problem('robot-error', e.message.split('\n')[0]); }
  finally { pages.push(rec); await cx.close().catch(() => {}); }
  return rec;
}

/* ---------------------------------------------------------------- page-specific checks */
const CHECKS = {};
/* Live feed: the newest event is close to the chain tip (it fell behind / sat on "Loading" before) */
CHECKS['live.html'] = async (pg) => {
  const r = await pg.evaluate(() => { const t = (document.getElementById('lvList') || {}).innerText || '', b = [...t.matchAll(/\b9[0-9]{2},?[0-9]{3}\b/g)].map(m => +m[0].replace(',', ''));
    let tip = 0; try { tip = V2Mock.state().tip || V2Mock.world().tip || 0; } catch (e) {} return { n: (document.querySelectorAll('#lvList > li:not(.lv-empty)') || []).length, newest: b.length ? Math.max(...b) : 0, tip, text: t.slice(0, 160) }; }).catch(() => null);
  if (!r) return;
  if (!r.n) problem('live-feed', 'the Live list shows no events: "' + r.text + '"');
  else if (r.tip && r.newest && r.tip - r.newest > 24) problem('live-feed', 'the newest Live event is block ' + r.newest + ' but the game is at ' + r.tip + ' (' + (r.tip - r.newest) + ' blocks behind)');
  else ok('Live feed: ' + r.n + ' events, newest block ' + (r.newest || '?') + ', tip ' + (r.tip || '?'));
};
CHECKS['pantheon.html'] = async (pg) => { const n = await pg.evaluate(() => document.querySelectorAll('canvas').length).catch(() => 0); if (n < 1) problem('empty-page', 'the Pantheon draws no pets'); };

/* ---------------------------------------------------------------- every kind of pet */
async function tourPets(browser, size) {
  WHERE = 'pet pages (' + size + ', ' + AS + ')'; console.log('\n▶ ' + WHERE);
  const cx = await context(browser, size), pg = await cx.newPage(), log = await watch(pg);
  let ids = [];
  try {
    /* the whole game's pet list (api/pets.json, columnar): one pet of every species and of every kind (each rarity, each stage, an Egg,
     * dead, released, a hybrid, geared, a rare hatch, the community pet, the newest hatch, this player's own) */
    const r = await cx.request.get(BASE + '/api/pets.json?cb=' + Date.now(), { timeout: 120000 }), j = await r.json(), C = j.cols, col = k => C.indexOf(k);
    const val = (row, k) => { const v = row[col(k)]; return j.dict[k] && typeof v === 'number' ? j.dict[k][v] : v; };
    const out = new Map(), add = (k, row) => { if (!out.has(k)) out.set(k, row[col('id')]); };
    let newest = null;
    for (const row of j.pets) {
      const sp = String(val(row, 'species')), st = val(row, 'status');
      add(/^hyb:/.test(sp) ? 'hybrid' : 'species ' + sp, row);
      add(st + ' ' + val(row, 'tier'), row); add('stage ' + val(row, 'stage'), row);
      if (st !== 'alive') add(st, row);
      if (st === 'alive' && !row[col('care')]) add('egg', row);
      if (row[col('gear')] && row[col('gear')].length >= 4) add('geared', row);
      if (row[col('rareHatch')]) add('rare hatch', row);
      if (row[col('community')]) add('community', row);
      if (ME && val(row, 'owner') === ME) add('mine', row);
      if (!newest || row[col('bornBlock')] > newest[col('bornBlock')]) newest = row;
    }
    if (newest) add('newest', newest);
    ids = [...out.entries()].slice(0, 70);
  } catch (e) { problem('robot-error', 'reading api/pets.json: ' + e.message.split('\n')[0]); }
  ok(ids.length + ' kinds of pet to open');
  for (const [kind, id] of ids) {
    WHERE = 'pet.html?id=' + id + ' [' + kind + '] (' + size + ', ' + AS + ')';
    const t = await L.now(pg);
    try {
      await pg.goto(BASE + '/pet.html?id=' + id, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await ready(pg, 120000); await sleep(2500); await closeAll(pg);
      const look = await pg.evaluate(LOOK).catch(() => null);
      if (look && look.chars < 250) problem('empty-page', 'the pet page shows almost nothing');
      if (look && !look.canvases) problem('blank-picture', 'the pet page draws no picture of the pet');
      else if (look && look.blank) problem('blank-picture', look.blank + ' of ' + look.canvases + ' pictures are blank');
      if (look && look.loading.length) problem('stuck-loading', 'still says "' + look.loading.join('", "') + '"');
      await freezes(pg, t, 'opening the pet', FREEZE_LOAD);
      drain(log, 'pet page');
    } catch (e) { problem('robot-error', e.message.split('\n')[0]); }
  }
  WHERE = 'pet pages (' + size + ', ' + AS + ')';
  /* and a full button sweep on one pet page of the wallet (feed, dress, gear, share...) */
  const mine = ids.find(([k]) => k === 'mine');
  if (mine) { await cx.close().catch(() => {}); await tourPage(browser, size, 'pet.html?id=' + mine[1]); return; }
  await cx.close().catch(() => {});
}

/* ---------------------------------------------------------------- every link */
async function tourLinks(browser) {
  WHERE = 'links'; console.log('\n▶ links');
  const cx = await context(browser, 'desktop'), found = new Map();
  for (const f of ALL) { const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of html.matchAll(/\b(?:href|src)="([^"#]+)/g)) { const u = m[1]; if (/^(https?:|mailto:|data:|javascript:|\/\/)/.test(u) || u.includes('${') || u.includes("'")) continue;
      const full = new URL(u, BASE + '/' + f).href.replace(/\?.*$/, ''); if (!found.has(full)) found.set(full, f); } }
  let bad = 0;
  for (const [u, from] of found) { try { const r = await cx.request.get(u, { timeout: 30000, maxRedirects: 3 }); if (r.status() >= 400) { bad++; problem('broken-link', from + ' links to ' + u.replace(BASE + '/', '') + ' (' + r.status() + ')'); } } catch (e) { bad++; problem('broken-link', from + ' links to ' + u.replace(BASE + '/', '') + ' (' + e.message.split('\n')[0].slice(0, 60) + ')'); } }
  ok(found.size + ' links and files checked, ' + bad + ' broken');
  await cx.close();
}

/* ---------------------------------------------------------------- main */
/* an allow.txt line matches when it is part of "where | kind | detail", or (Dec 13 2026) "page.html | kind | words": that page on any screen
 * as any player, that kind of finding, its detail holding those words (optional), so a finding can be allowed on one page without allowing the same words on every page */
const keyOf = r => [r.where, r.kind, r.detail].join(' | ');
function allowed(r, a) { if (keyOf(r).includes(a)) return true; const m = /^([\w./-]+\.html) \| ([a-z-]+)(?: \| (.+))?$/.exec(a);
  return !!m && r.where.startsWith(m[1] + ' (') && r.kind === m[2] && (!m[3] || r.detail.includes(m[3])); }
/* tools/sitetour-test.js loads this file for its pure parts (no browser) */
if (require.main !== module) module.exports = { readOnly, BUTTONS, PLAYERS, NOSIGN, allowed };
else (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const allow = (() => { try { return fs.readFileSync(path.join(__dirname, 'allow.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#'); } catch (e) { return []; } })();
  const browser = await L.chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const t0 = Date.now();
  for (const size of SIZES) {
    for (const p of PAGES) await tourPage(browser, size, p);
    if (PETS) await tourPets(browser, size);
  }
  if (LINKS) await tourLinks(browser);
  await browser.close();
  problems.forEach(r => { r.known = allow.some(a => allowed(r, a)); });
  const fresh = problems.filter(r => !r.known);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, as: AS, wallet: ME, at: new Date().toISOString(), mins: Math.round((Date.now() - t0) / 60000), problems, notes, pages }, null, 1));
  const md = '# Site tour (' + BASE + ', as ' + AS + ' player, ' + new Date().toISOString().slice(0, 16) + ' UTC)\n\n' + pages.length + ' pages, ' + pages.reduce((a, p) => a + (p.pressed || 0), 0) + ' buttons pressed. ' +
    (fresh.length ? fresh.length + ' problem(s):\n\n' + fresh.map(r => '- **' + r.where + '**: ' + r.kind + ': ' + r.detail).join('\n') : 'No problems.') + '\n' +
    (problems.length > fresh.length ? '\nKnown (allow.txt): ' + (problems.length - fresh.length) + '\n' : '');
  fs.writeFileSync(path.join(OUT, 'summary.md'), md);
  console.log('\n' + problems.map(r => (r.known ? 'known ' : 'FAIL  ') + keyOf(r)).join('\n'));
  console.log('site tour: ' + problems.length + ' problem(s), ' + fresh.length + ' not on the known list, ' + Math.round((Date.now() - t0) / 60000) + ' min');
  process.exit(fresh.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
