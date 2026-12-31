/* fight-lists (Dec 31 2026, tap robot: any press on fight.html froze 1.0-1.2 s at 4x CPU on a 100,000-pet wallet). Two pick lists nobody sees
 * (#fMine / #fTheirs in the hidden #fOldRow) got one <option> per fighter on every redraw. They hold only the picked pair now; this proves the
 * Challenge button still asks to sign exactly the picked pair, and refuses a pet that can't fight.
 * Runs practice-fight.html (pretend chain, no network, nothing can be signed) in a headless browser.
 *   node tools/fight-lists-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('fight-lists: skipped (no playwright)'); process.exit(0); }
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await p.goto(base + '/practice-fight.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.XcpPractice && window.V2Rules, null, { timeout: 90000 });
  await p.evaluate(() => { for (let i = 0; i < 4; i++) { const L = XcpPractice.load(); if (L.stats) L.stats.hatched = 0; XcpPractice.burn({ tag: 'pet:hatch', amount: 69 }); } });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.UXB && UXB.setFace && window.V2UI && V2UI.world && V2UI.world() && document.querySelector('#ezFPick [data-pk2slot="A"]'), null, { timeout: 90000 });
  await p.waitForTimeout(1000);
  const s = await p.evaluate(() => {
    const w = V2UI.world(), me = V2UI.ME, $ = id => document.getElementById(id), n = id => $(id).options.length;
    const L = w.pets.filter(x => x.owner === me && !x.dead).slice(0, 4), out = { pets: L.length }; if (L.length < 4) return out;
    /* two of mine and two of a rival's, all old enough to fight */
    L.forEach((x, i) => { x.stage = 2; x.neglected = false; x.fightDays = {}; if (i > 1) x.owner = 'rival'; });
    const [A, A2, B, B2] = L; out.mine = V2UI.fighters(w, me).length; out.theirs = V2UI.fighters(w, me, true).length;
    V2UI.renderBattles(w); out.idle = [n('fMine'), n('fTheirs')];
    /* one answer for one pet = the list's answer */
    out.same = w.pets.every(x => V2UI.canFight(x.id) === V2UI.fighters(w, me).includes(x) && V2UI.canFight(x.id, true) === V2UI.fighters(w, me, true).includes(x));
    /* the rules' own check before the sheet is not what this tests (these pets are made up): note the burn it was asked about and let it pass */
    let asked = ''; V2Rules.battleBlock = () => null; V2Rules.sendBlock = (w2, q) => { asked = q.tag + '@' + q.amount; return null; };
    const text = () => asked && $('confirmBox').classList.contains('on') ? asked : '';
    const go = (a, b) => { asked = ''; $('confirmBox').classList.remove('on'); UXB.setFace(a, b); const g = $('foGo'); if (!g) return 'no button'; g.disabled = false; g.click(); return text(); };
    out.tag = 'pet:fight:' + A.id + ':' + B.id; out.first = go(A.id, B.id); out.held = [n('fMine'), n('fTheirs')];
    V2UI.renderBattles(w); out.kept = [$('fMine').value, $('fTheirs').value, String(A.id), String(B.id)];
    out.tag2 = 'pet:fight:' + A2.id + ':' + B2.id; out.second = go(A2.id, B2.id);
    B2.neglected = true; out.refused = go(A2.id, B2.id); V2UI.renderBattles(w); out.dropped = $('fTheirs').value;
    return out; });
  ok(s.pets === 4, 'practice wallet has 4 pets (' + s.pets + ')');
  ok(s.mine >= 2 && s.theirs >= 2, 'fighters on both sides (' + s.mine + ' / ' + s.theirs + ')');
  ok(String(s.idle) === '0,0', 'a redraw writes no fighter lists (' + s.idle + ')');
  ok(s.same, 'canFight says the same as the fighters list for every pet');
  ok((s.first || '').includes(s.tag), 'Challenge asks to sign the picked pair ' + s.tag + ' (' + (s.first || '').slice(0, 120) + ')');
  ok(String(s.held) === '1,1', 'the lists hold just the pair (' + s.held + ')');
  ok(s.kept && s.kept[0] === s.kept[2] && s.kept[1] === s.kept[3], 'a redraw keeps the picked pair (' + s.kept + ')');
  ok((s.second || '').includes(s.tag2), 'a new pair signs the new pair ' + s.tag2);
  ok(s.refused === '', 'a pet that can\'t fight opens no confirm sheet (' + (s.refused || '').slice(0, 80) + ')');
  ok(s.dropped === '', 'a picked pet that can\'t fight any more drops out');
  ok(!errs.length, 'no page errors (' + errs.slice(0, 2).join(' | ') + ')');
  await b.close(); server.close();
  console.log('fight-lists: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e && e.stack || e); process.exit(1); });
