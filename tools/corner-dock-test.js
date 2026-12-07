#!/usr/bin/env node
/* corner-dock-test (Dec 7 2026, Jake's screenshot: the "XCP Wallet connected ... Fee" bar sat on top of the "3 eggs are hatching" card in
 * Spam City). Root cause: 20+ modules each pinned their own floating piece to the bottom of the screen at their own spot. js/v2-header.js
 * now moves them into one #xcDock (one stack per corner, one column on narrow screens, lifted above full-width bottom bars).
 *  1. guard: every bottom-fixed rule in js/ and css/ names a piece in XcDock's DOCK or BARS, or is in EXEMPT below with a reason.
 *  2. browser (Playwright, local copy of play.html, network cut): the wallet bar, the fee pop-up, the hatching card, toasts, a hatch tray
 *     note and a full-width bar, shown together at desktop, laptop and phone sizes, never cover each other, all stay on screen above the bar,
 *     and tools/layout-check/audit.js reports no 'floating-overlap' (and does report one for two plain pinned boxes, so the check works).
 *   NODE_PATH=/opt/node-tools/node_modules node tools/corner-dock-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, extra) => { if (c) pass++; else fail++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || !extra ? '' : '  [' + extra + ']')); };

/* pieces that stay out of the stack on purpose */
const EXEMPT = {
  '.tut-tip': 'the tutorial coach tip is meant to sit over everything while it points at a control',
  '.fs-edge': 'Fire Sale glow along the bottom edge: decoration, pointer-events none',
  'body': 'game.css body::before: full-page background layer',
  '#xcDock': 'the corner stack itself (js/v2-header.js)'
};

const H = rd('js/v2-header.js');
const DOCK = Function('return ' + /var DOCK = (\{[^;]*\});/.exec(H)[1])(), BARS = Function('return ' + /var BARS = (\[[^\]]*\])/.exec(H)[1])();
const known = new Set([].concat(DOCK.bl, DOCK.bc, DOCK.br, BARS, Object.keys(EXEMPT)));

/* 1. guard */
const files = ['css', 'js'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.(css|js)$/.test(f) && !/\.min\.js$/.test(f) && f !== 'v2-rules.js').map(f => d + '/' + f));
const found = [];
files.forEach(f => { const t = rd(f); const re = /position\s*:\s*fixed/g; let m;
  while ((m = re.exec(t))) {
    const lineStart = t.lastIndexOf('\n', m.index) + 1, lineEnd = t.indexOf('\n', m.index), line = t.slice(lineStart, lineEnd < 0 ? t.length : lineEnd);
    const after = t.slice(m.index, t.indexOf('}', m.index) > 0 ? Math.min(t.indexOf('}', m.index), m.index + 600) : m.index + 600);
    const decl = after.split(/['"]/)[0];
    if (!/(^|[;{\s])bottom\s*:/.test(decl)) continue;
    if (/top\s*:\s*0[^.\d]/.test(decl) && /bottom\s*:\s*0[^.\d]/.test(decl)) continue; /* full-height layer */
    const before = t.slice(Math.max(0, m.index - 700), m.index);
    let sel = null;
    if (/cssText\s*=\s*['"]$/.test(before.trimEnd().slice(-40)) || /cssText\s*=\s*['"][^'"]*$/.test(before)) {
      const ids = [...before.matchAll(/\.id\s*=\s*['"]([\w-]+)['"]/g)], cls = [...before.matchAll(/className\s*=\s*['"]([\w-]+)/g)];
      const li = ids.length ? ids[ids.length - 1] : null, lc = cls.length ? cls[cls.length - 1] : null;
      sel = li && (!lc || li.index > lc.index) ? '#' + li[1] : lc ? '.' + lc[1] : null;
    } else {
      const open = before.lastIndexOf('{'), cut = Math.max(before.lastIndexOf('}', open), before.lastIndexOf("'", open), before.lastIndexOf('"', open), before.lastIndexOf('\n', open));
      sel = open >= 0 ? before.slice(cut + 1, open).trim() : null;
    }
    const parts = String(sel || '').split(',').map(x => x.trim()).filter(Boolean);
    const named = parts.map(p => { const last = p.split(/\s+|>/).filter(Boolean).pop() || ''; const toks = last.match(/[#.][\w-]+/g) || [];
      return toks.find(k => known.has(k)) || (last.startsWith('body') || p.startsWith('body::') ? 'body' : null); });
    found.push({ f, line: t.slice(0, m.index).split('\n').length, sel, ok: parts.length > 0 && named.every(Boolean), named });
  } });
ok(found.length >= 20, 'the guard finds the bottom-fixed pieces (' + found.length + ')');
const bad = found.filter(x => !x.ok);
ok(!bad.length, 'every bottom-fixed piece is in the corner stack (js/v2-header.js DOCK), a lifted bar (BARS) or exempt with a reason', bad.map(x => x.f + ':' + x.line + ' ' + x.sel).join(' | '));
ok(['#xwPill', '#xpInc', '#nfeePop'].every(k => DOCK.bl.includes(k)), 'the wallet bar, its fee pop-up and the hatching card share the bottom-left stack');

/* 2. browser */
let chromium = null; for (const m of [process.env.PW, 'playwright-core', 'playwright']) { if (!m || chromium) continue; try { chromium = require(m).chromium; } catch (e) { } }
if (!chromium) { ok(false, 'playwright is available (run with NODE_PATH=/opt/node-tools/node_modules)'); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(1); }
const AUDIT = rd('tools/layout-check/audit.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port, b = await chromium.launch(require('./lib/chrome').launchOpts());
  try {
    for (const [label, vp] of [['desktop', { width: 1280, height: 800 }], ['laptop', { width: 1024, height: 700 }], ['phone', { width: 390, height: 844 }]]) {
      const ctx = await b.newContext({ viewport: vp }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      const p = await ctx.newPage(); await p.goto('http://127.0.0.1:' + port + '/play.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
      const res = await p.evaluate(() => {
        const add = (tag, attrs, css, text) => { const e = document.createElement(tag); Object.assign(e, attrs); e.style.cssText = css; e.textContent = text || ''; document.body.appendChild(e); return e; };
        ['xwPill', 'xpInc', 'nfeePop', 'zzBar', 'zzA', 'zzB'].forEach(id => { const o = document.getElementById(id); if (o) o.remove(); });
        add('div', { id: 'xwPill' }, 'position:fixed;left:8px;bottom:8px;z-index:9000;width:300px;height:32px;background:#123', 'XCP Wallet connected bc1ps9…m3s4 Fee');
        add('div', { id: 'nfeePop' }, 'position:fixed;left:8px;bottom:52px;z-index:9001;width:min(360px,calc(100vw - 16px));height:120px;background:#321', 'fee picker');
        add('div', { id: 'xpInc' }, 'position:fixed;left:12px;bottom:12px;z-index:9000;width:min(330px,calc(100vw - 24px));height:150px;background:#141a16', '3 eggs are hatching');
        add('div', { className: 'shtoast' }, 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);width:420px;height:40px;background:#18221b', 'Copied');
        add('div', { id: 'riskNote' }, 'position:fixed;left:8px;right:8px;bottom:8px;max-width:760px;margin:0 auto;height:44px;background:#300', 'risk note');
        const t = document.getElementById('toasts') || add('div', { id: 'toasts' }, 'position:fixed;right:16px;bottom:16px;max-width:360px'); const tt = document.createElement('div'); tt.className = 'toast'; tt.style.cssText = 'width:300px;height:48px;background:#222'; tt.textContent = 'Fed 8 pets'; t.appendChild(tt);
        add('div', { className: 'mf-tray', id: 'zzBar' }, 'position:fixed;left:0;right:0;bottom:0;height:64px;background:#1b1030', 'Gooby\'s tray');
        return new Promise(r => setTimeout(() => r(true), 400)); });
      const geo = await p.evaluate(() => { const R = id => { const e = typeof id === 'string' ? document.querySelector(id) : id; if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, docked: !!e.closest('#xcDock') }; };
        return { H: innerHeight, W: innerWidth, pill: R('#xwPill'), pop: R('#nfeePop'), inc: R('#xpInc'), sh: R('.shtoast'), risk: R('#riskNote'), toasts: R('#toasts'), bar: R('#zzBar') }; });
      const pieces = ['pill', 'pop', 'inc', 'sh', 'risk', 'toasts'];
      ok(pieces.every(k => geo[k] && geo[k].docked), label + ': every floating piece was moved into the corner stack', JSON.stringify(pieces.filter(k => !(geo[k] && geo[k].docked))));
      const hit = []; for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) { const a = geo[pieces[i]], c = geo[pieces[j]];
        if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) hit.push(pieces[i] + '/' + pieces[j]); }
      ok(!hit.length, label + ': no two floating pieces cover each other (wallet bar, fee pop-up, hatching card, toast, note, toasts)', hit.join(' '));
      ok(pieces.every(k => geo[k].t >= 0 && geo[k].l >= -1 && geo[k].r <= geo.W + 1), label + ': all on screen');
      ok(pieces.every(k => geo[k].b <= geo.bar.t + 1), label + ': all sit above the full-width bottom bar', 'bar top ' + Math.round(geo.bar.t) + ' / ' + pieces.map(k => k + ' ' + Math.round(geo[k].b)).join(' '));
      ok(geo.pill.b >= geo.inc.b && geo.pill.b >= geo.pop.b, label + ': the wallet bar stays lowest in its corner');
      { /* with js/v2-dock.js's pinned-bar lift on (html.docked, --dock-h), the stack rises once, not twice (screens.css rule 7 is off inside it) */
        const gap = await p.evaluate(() => new Promise(r => { const h = document.documentElement, sel = document.createElement('div'); sel.setAttribute('data-dock', ''); sel.id = 'zzSel';
          sel.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:64px;background:#203'; document.body.appendChild(sel);
          setTimeout(() => { window.XcDock.lift(); requestAnimationFrame(() => { const bar = document.getElementById('zzBar').getBoundingClientRect(), pill = document.getElementById('xwPill').getBoundingClientRect();
            const docked = h.classList.contains('docked'); sel.remove(); setTimeout(() => { window.XcDock.lift(); r(docked ? Math.round(bar.top - pill.bottom) : -999); }, 150); }); }, 300); }));
        ok(gap >= 0 && gap < 40, label + ': with a selection bar pinned under Gooby\'s tray (v2-dock lifts the tray) the wallet bar sits just above it, not lifted twice (gap ' + gap + 'px)'); }
      const probs = await p.evaluate(AUDIT);
      const fo = probs.filter(x => x.kind === 'floating-overlap');
      ok(!fo.length, label + ': layout audit reports no floating-overlap', fo.map(x => x.where + ' ' + x.detail).join(' | '));
      { /* an open dialog wins: with the confirm sheet open, a toast in the dock never covers its buttons (play robot, Dec 7: Cancel under '⏳ Broadcast') */
        const cv = await p.evaluate(() => { const box = document.getElementById('confirmBox'); if (!box) return 'no confirmBox';
          box.classList.add('on'); return new Promise(r => requestAnimationFrame(() => { const out = [];
            box.querySelectorAll('button').forEach(bt => { const q = bt.getBoundingClientRect(); if (!q.width) return; const x = q.left + q.width / 2, y = q.top + q.height / 2, top = document.elementFromPoint(x, y);
              if (top && !bt.contains(top) && !top.contains(bt)) out.push((bt.id || bt.textContent) + ' under ' + (top.id || top.className || top.tagName)); });
            box.classList.remove('on'); r(out.join(' | ')); })); });
        ok(!cv, label + ': with a sheet open the corner stack sits under it (no sheet button covered)', cv); }
      if (label === 'desktop') {
        await p.evaluate(() => { const a = document.createElement('div'); a.id = 'zzA'; a.style.cssText = 'position:fixed;left:400px;top:300px;width:200px;height:80px;background:#f00'; a.textContent = 'A';
          const c = document.createElement('div'); c.id = 'zzB'; c.style.cssText = 'position:fixed;left:450px;top:320px;width:200px;height:80px;background:#0f0'; c.textContent = 'B'; document.body.append(a, c); });
        const probs2 = await p.evaluate(AUDIT);
        ok(probs2.some(x => x.kind === 'floating-overlap' && /zzA|zzB/.test(x.where + x.detail)), 'the audit does flag two pinned boxes that cover each other (the robot check works)');
      }
      await ctx.close();
    }
  } catch (e) { ok(false, 'browser part ran', e && e.message); }
  await b.close(); srv.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
});
