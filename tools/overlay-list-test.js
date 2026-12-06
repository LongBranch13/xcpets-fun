/* overlay-list-test (Dec 2 2026, play-test robot on Evan's wallet: a fight replay (#animBox) opened on top of the Gift picker and covered
 * Select all, Clear, the pet boxes and Cancel). Root cause: overlays with the same z-index stack by when they were first MADE, not when
 * they opened, and "is a sheet open?" (XcpDock.sheetUp) knew only 3 of the ~20 kinds of full-screen overlay. This test:
 *   1. finds every full-screen overlay the code makes (position:fixed + inset:0, not pointer-events:none) and fails if it is in neither
 *      XcpDock.SHEETS (player sheets) nor XcpDock.AUTO (scenes that open on their own): a new overlay can't be missed again;
 *   2. runs js/v2-dock.js: sheetUp counts every SHEETS kind and never an AUTO scene; stepAside closes a scene when a NEW sheet opens
 *      over it (a sheet already open when a replay was tapped inside it doesn't close it);
 *   3. checks the callers: a queued replay re-checks for a sheet right before it opens (pets may load first), and the fight / breed
 *      replay, cemetery and quest moments register with stepAside.
 * Static + stubs, no browser. node tools/overlay-list-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

/* not sheets and not scenes, on purpose */
const EXEMPT = { '#xcpMaint': 'the maintenance screen: nothing else may show', '.reveal': 'base class; .reveal.on is in SHEETS',
  '.cl-sheet': 'lean Cemetery only (cemetery-lean.html): that page loads no js/v2-dock.js and has no other overlay to stack with' };

function load() { const timers = []; const win = { document: { readyState: 'complete', documentElement: { clientHeight: 800, style: { setProperty() {} }, classList: { toggle() {} } }, body: {}, querySelectorAll: () => [], addEventListener() {} },
  innerHeight: 800, getComputedStyle: () => ({}), requestAnimationFrame: f => f(), addEventListener() {}, setInterval: (f) => { timers.push(f); return timers.length; }, clearInterval() {},
  ResizeObserver: function () { this.observe = () => {}; }, MutationObserver: function () { this.observe = () => {}; } };
  win.window = win; vm.runInNewContext(rd('js/v2-dock.js'), win); return win; }
const W = load(), D = W.XcpDock;
ok(typeof D.SHEETS === 'string' && typeof D.AUTO === 'string', 'XcpDock publishes its SHEETS and AUTO lists');
const toks = s => new Set((s || '').split(',').map(x => (x.trim().match(/^[#.][\w-]+/) || [''])[0]).filter(Boolean));
const SH = toks(D.SHEETS), AU = toks(D.AUTO);

/* 1 · every full-screen overlay in the code */
const found = new Map(), files = [];
for (const dir of ['js', 'css']) for (const f of fs.readdirSync(path.join(ROOT, dir))) if (/\.(js|css)$/.test(f) && !/\.min\.js$/.test(f)) files.push(dir + '/' + f);
for (const f of files) { const s = rd(f).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of s.matchAll(/([^{}'"]+)\{([^{}]*)\}/g)) { const b = m[2];
    if (!/position:\s*fixed/.test(b) || !/(^|[;\s])inset:\s*0(\s*;|\s*$|;)/.test(b) || /pointer-events:\s*none/.test(b)) continue;
    for (const sel of m[1].split(',')) { const t = (sel.trim().split(/\s+/).pop().match(/^[#.][\w-]+/) || [''])[0]; if (t && sel.trim().split(/\s+/).length === 1) found.set(t, f); } } }
ok(found.size >= 20, 'found the full-screen overlays (' + found.size + ')');
for (const [k, f] of found) ok(SH.has(k) || AU.has(k) || EXEMPT[k], k + ' (' + f + ') is a sheet or a scene in js/v2-dock.js' + (EXEMPT[k] ? ' (exempt: ' + EXEMPT[k] + ')' : ''));
for (const k of [...SH, ...AU]) ok(k === '#animBox' || found.has(k) || /^\.(reveal|la-ov|mgr-bg|csac-bg|cp-bg)$/.test(k) || files.some(f => rd(f).includes(k.slice(1))), 'list entry ' + k + ' still exists in the code');
ok(![...AU].some(k => SH.has(k)), 'no overlay is both a sheet and a scene');

/* 2 · sheetUp / stepAside with a pretend page */
function el(o) { o = Object.assign({ w: 300, m: [] }, o); const e = { id: o.id || '', isConnected: true, offsetWidth: o.w, offsetHeight: o.w, classList: { contains: () => false },
  matches: sel => sel.split(',').some(x => o.m.includes(x.trim())), contains: x => x === e, closest: () => null, show(on) { e.offsetWidth = e.offsetHeight = on ? 300 : 0; } }; return e; }
function page(list) { const w = load(); w.document.querySelectorAll = () => list; return w; }
const gift = el({ m: ['.reveal.on:not(#animBox)'] }), anim = el({ id: 'animBox', m: ['#animBox'] }), cem = el({ m: ['.ca-ov'] });
let w = page([gift, anim]); ok(w.XcpDock.sheetUp() === true, 'the Gift picker counts as a sheet');
w = page([anim]); ok(w.XcpDock.sheetUp() === false, 'an open fight replay is not a sheet (scenes never block each other)');
for (const s of ['.fpick', '.pn-dlg', '#petdex:not(.pdx-page)', '.sh-modal', '.qs-modal', '.dz-modal']) { w = page([el({ m: [s] })]); ok(w.XcpDock.sheetUp() === true, s + ' counts as a sheet'); }
/* a sheet opens over a replay -> the replay closes */
gift.show(false); let closed = 0; w = page([gift, anim]); w.XcpDock.stepAside(anim, () => closed++); w.XcpDock._watchAside(); ok(closed === 0, 'a replay with no sheet keeps playing');
gift.show(true); w.XcpDock._watchAside(); ok(closed === 1, 'the Gift picker opened over the replay: the replay steps aside');
/* a replay tapped inside an open sheet keeps playing */
closed = 0; w = page([gift, anim]); w.XcpDock.stepAside(anim, () => closed++); w.XcpDock._watchAside(); ok(closed === 0, 'a replay tapped while a sheet was already open keeps playing');
/* that sheet closed and opened again counts as new */
gift.show(false); w.XcpDock._watchAside(); gift.show(true); w.XcpDock._watchAside(); ok(closed === 1, 'the same sheet closed and opened again counts as a new sheet');
/* a cemetery moment, a new sheet */
gift.show(false); closed = 0; const pk = el({ m: ['.pk-modal'] }); pk.show(false); w = page([gift, pk, cem]); w.XcpDock.stepAside(cem, () => closed++); pk.show(true); w.XcpDock._watchAside(); ok(closed === 1, 'a cemetery moment steps aside for a new picker');

ok(/el\.className = 'pdx-page'; el\.setAttribute\('role', 'region'\); el\.removeAttribute\('aria-modal'\)/.test(rd('js/v2-petdex.js')), 'on petdex.html the Petdex is the page, not a dialog (it never closes, so it must not read as a sheet)');

/* 3 · callers */
const v2 = rd('js/v2.js');
ok(/function animOpen\(el, iv, onClose\) \{ var q = animM\.q;[\s\S]{0,900}if \(q && Date\.now\(\) - q\.at < 30000 && sheetOpen\(\)\) \{ clearInterval\(iv\); animQ\.unshift\(q\.fn\)/.test(v2), 'a queued replay re-checks for a sheet right before it opens and goes back in the queue');
ok(/animM\.q = \{ fn: fn, at: Date\.now\(\) \}; fn\(\);/.test(v2), 'nextAnim marks the replay it starts as queued');
ok(/box\.classList\.add\('on'\); if \(window\.XcpDock && XcpDock\.stepAside\) XcpDock\.stepAside\(box/.test(v2), 'the fight / breed replay steps aside for a new sheet');
ok(/XcpDock\.stepAside\(ov, end\)/.test(rd('js/v2-cem-anim.js')), 'cemetery moments step aside for a new sheet');
ok(/XcpDock\.stepAside\(ov, end\)/.test(rd('js/v2-quest-anim.js')), 'quest moments step aside for a new sheet');
/* Dec 2 2026 (play-test robot, Grinder): the hatch scene opened in the gap while the Grinder was closed and opened again, and stayed over it */
const la = rd('js/v2-life-anim.js');
ok(/if \(o\.aside && window\.XcpDock && XcpDock\.stepAside\) XcpDock\.stepAside\(ov,/.test(la), 'a life scene that opened on its own steps aside for a new sheet');
ok((la.match(/noQueue: true, aside: aside \}/g) || []).length === 3 && /reduced\(\) \|\| stopped\) return then0\(\)/.test(la), 'the hatch, rare-find and birth scenes step aside, and a stepped-aside hatch skips the scenes after it');
ok(/function openRev\(r\) \{ if \(rev !== r\) \{ wspinOn = false; return; \} if \(otherUp\(\)\) \{ setTimeout/.test(v2) && (v2.match(/openRev\(r[12]\)/g) || []).length === 2, 'the reveal after a scene waits while a sheet is up instead of opening over it');
gift.show(true); w = page([gift]); gift.style = { visibility: 'hidden' }; ok(w.XcpDock.sheetUp() === false, 'an overlay hidden with visibility:hidden (a clip being recorded) is not a sheet'); delete gift.style;

/* 3 · sceneUp (Dec 6 2026, Jake: pop-ups one at a time; Evan's Play opened a God cutscene, a hatch reveal and a breed request at once):
 * a pop-up that opens on its own waits for sheets AND scenes; the scene asking is left out with except */
const god = el({ m: ['.returnov'] }), irq = el({ id: 'inReqBox', m: ['#inReqBox.on'] });
anim.show(true); god.show(true); irq.show(true); gift.show(false);
w = page([anim]); ok(w.XcpDock.sceneUp() === true && w.XcpDock.sheetUp() === false, 'an open replay counts for sceneUp, not for sheetUp');
w = page([god]); ok(w.XcpDock.sceneUp() === true, 'an arrival / farewell cutscene (.returnov) counts for sceneUp');
w = page([irq]); ok(w.XcpDock.sceneUp() === true && w.XcpDock.sceneUp(irq) === false, 'a breed / fight request counts, but not for itself');
w = page([]); ok(w.XcpDock.sceneUp() === false, 'nothing up: sceneUp is false');
ok(/function sheetOpen\(\)[^\n]*XcpDock\.sceneUp\('#animBox'\)/.test(v2), 'replays wait for any pop-up (sheetOpen uses sceneUp)');
ok(/function irqNext\(\)[^\n]*XcpDock\.sceneUp\('#inReqBox'\)/.test(v2), 'a breed / fight request waits for any pop-up');
ok(/function otherUp\(\)[^\n]*XcpDock\.sceneUp\('#packBox'\)/.test(v2), 'the hatch reveal waits for any pop-up');
for (const f of ['js/v2-god-arrival.js', 'js/v2-groyper-arrival.js', 'js/v2-kek-arrival.js', 'js/v2-rabbit-arrival.js']) ok(/function sheetUp\(\)[^\n]*XcpDock\.sceneUp\(\)/.test(rd(f)), f + ' waits for any pop-up');
for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter(f => /farewell\.js$/.test(f))) ok(/XD\.whenFree\(function \(\) \{ play\(o\); \}\)/.test(rd('js/' + f)), 'js/' + f + ' waits for any pop-up before playing on its own');

console.log('overlay-list-test: ' + (fail ? fail + ' failure(s)' : 'all good'));
process.exit(fail ? 1 : 0);
