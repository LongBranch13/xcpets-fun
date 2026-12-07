/* Price truth robot (Dec 3 2026; G Money saw the Stentorian Shriek Ark at 500,000, its launch price, while the real price was 62,500).
 * A price a player sees, or a burn the confirm sheet would ask for, must be the real price at every moment of a page's life, not only
 * once it has finished loading. That bug lived in the loading window (a saved world priced at block 1 before the chain was read), which
 * no check looked at: every robot measured the page after it settled.
 *
 * This opens play.html VIEW-ONLY (nothing can be signed) on the local real-data rig (tools/layout-check/rig.js) in every way a page
 * gets its world, and samples it every 250 ms from the first paint:
 *   fast   the published world (the normal path)
 *   whole  ?split=0: every pet rebuilt in the browser
 *   down   the game server unreachable: the page reads the chain feed and replays itself
 *   saved  reopened with the server still down: the copy saved by 'down' shows first, then the re-read (G Money's path)
 * At each sample it reads the shop's price table (V2Rules.COSTS once it says it is set), every price label on screen (egg buttons,
 * Shock Box, Ark, [data-ck] amounts) and the amount the burn sheet would ask for each box (V2Rules.planAmount on the page's world at
 * the block the page prices at). Every number must equal the real price: a full replay of the same burns at the next block.
 * "(…)" (not known yet) is fine; a wrong number is not.
 *
 *   node tools/layout-check/rig.js &
 *   node tools/price-truth/run.js [--rungs keen,new] [--stages fast,whole,down,saved] [--secs 150] [--json out.json]
 * Exit 1 on any wrong price. */
'use strict';
const fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..');
const BASE = opt('--base', 'http://127.0.0.1:8080').replace(/\/+$/, ''), SYNC = opt('--sync', 'http://127.0.0.1:8125').replace(/\/+$/, '');
const RUNGS = opt('--rungs', 'keen,new').split(','), STAGES = opt('--stages', 'fast,whole,down,saved').split(','), SECS = +opt('--secs', 150);
/* the shop's amounts a player sees and burns (V2Rules.COSTS keys), and the burn each box's button sends */
const KEYS = ['hatch', 'hatch12', 'hatch144', 'hatchzap', 'hatchstentor', 'roll', 'croll', 'breed', 'feedMin', 'sd', 'fight', 'join'];
const BOXES = { hatch: 'pet:hatch', hatch12: 'pet:hatch12', hatch144: 'pet:hatch144', hatchzap: 'pet:hatchzap', hatchstentor: 'pet:hatchstentor' };
const LABELS = [['#hatchBtn', 'hatch'], ['#dozenBtn', 'hatch12'], ['#caseBtn', 'hatch144'], ['#zapBtn .zap-t', 'hatchzap'], ['#stentorBtn .stentor-t', 'hatchstentor']];

function truth() {
  const ctx = require(path.join(ROOT, 'tools/lib/fork-replay')).load(), V = ctx.V2Rules, E = ctx.LiveEngine;
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8')), tip = boot.tip;
  const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {});
  const w = V.replay(boot.rows, hashes, [], { tip, live: E && E.RealCore, dex: boot.dex });
  const c = V.costsAt(w, tip + 1), out = { tip, era: c.era, costs: {} };
  KEYS.forEach(k => { if (c[k] != null) out.costs[k] = c[k]; });
  return out;
}
const INIT = (o) => {
  try {
    localStorage.setItem('xcpets-v2-me', o.me);
    ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1'));
    if (o.sync) localStorage.setItem('xcpets-sync', o.sync);
  } catch (e) {}
};
/* runs in the page: what the player sees and what the burn sheet would ask, right now */
const SAMPLE = (a) => {
  const V = window.V2Rules, M = window.V2Mock, C = V && V.COSTS, out = { era: C ? C.era : null, costs: null, plan: {}, labels: {}, tip: 0 };
  try { out.tip = M && M.priceTip ? M.priceTip() : ((M && M.state && M.state().tip) || 0); } catch (e) {}
  if (C && C.era != null) { out.costs = {}; a.keys.forEach(k => { if (C[k] != null) out.costs[k] = C[k]; }); }
  /* the confirm sheet: planAmount(world, the button's plan, the block the page prices at) is the amount sent to the wallet */
  try {
    const w = !M ? null : (M.state && M.state().view && M.world) ? M.world() : M.peek ? M.peek() : null; /* a fast page's world is always there; elsewhere never force a replay */
    if (w && !w.pending && C && C.era != null && out.tip > 0 && V.planAmount) Object.keys(a.boxes).forEach(k => { const p = V.planAmount(w, { tag: a.boxes[k], amount: C[k] }, out.tip + 1); if (p) out.plan[k] = Number(p.amount); });
  } catch (e) { out.err = String(e && e.message || e); }
  a.labels.forEach(([sel, k]) => { const el = document.querySelector(sel); if (!el) return; /* hidden labels too: a tab or sheet shows them on a tap */ const m = /\(([\d,.]+)\)\s*$/.exec(el.textContent.trim()); if (m) out.labels[sel] = [k, Number(m[1].replace(/,/g, ''))]; });
  document.querySelectorAll('[data-ck]').forEach((el, i) => { const k = el.getAttribute('data-ck'), n = Number(el.textContent.replace(/,/g, '').trim()); if (el.textContent.trim() && isFinite(n)) out.labels['[data-ck=' + k + ']#' + i] = [k, n]; });
  return out;
};
function chromium() { for (const p of [process.env.PW, 'playwright', 'playwright-core']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }
const same = (a, b) => Math.abs(a - b) <= Math.max(1e-8, Math.abs(b) * 1e-9);

(async () => {
  const T = truth();
  console.log('real prices at block ' + (T.tip + 1) + ' (era ' + T.era + '): ' + KEYS.filter(k => T.costs[k] != null).map(k => k + ' ' + T.costs[k]).join(', '));
  const ladder = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')).rungs;
  const browser = await chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const findings = [], report = [];
  for (const rung of RUNGS) {
    const R = ladder[rung]; if (!R || !R.addr) { console.log('no rung ' + rung); continue; }
    const cx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await cx.addInitScript(INIT, { me: R.addr, sync: SYNC });
    let serverDown = false;
    await cx.route('**/*', r => { const u = r.request().url(); if (u.startsWith('data:') || u.startsWith('blob:') || u.startsWith(BASE)) return r.continue(); if (u.startsWith(SYNC)) return serverDown ? r.abort() : r.continue(); return r.abort(); });
    for (const stage of STAGES) {
      serverDown = stage === 'down' || stage === 'saved';
      const pg = await cx.newPage(), t0 = Date.now(), seen = { samples: 0, priced: null, labels: 0, plans: 0, wrong: 0 };
      pg.on('pageerror', e => { if (!seen.err) seen.err = String(e.message || e).slice(0, 160); });
      await pg.goto(BASE + '/play.html' + (stage === 'whole' ? '?split=0' : ''), { waitUntil: 'commit', timeout: 90000 }).catch(e => { seen.err = 'open: ' + e.message; });
      let settled = 0;
      while (Date.now() - t0 < SECS * 1000) {
        let s = null; try { s = await pg.evaluate(SAMPLE, { keys: KEYS, boxes: BOXES, labels: LABELS }); } catch (e) { await pg.waitForTimeout(250); continue; }
        const at = ((Date.now() - t0) / 1000).toFixed(1); seen.samples++;
        const bad = (what, k, v, shown) => { const t = T.costs[k]; if (t == null || same(v, t) || (shown && Math.abs(v - t) <= 0.005 + 1e-9)) return; /* a label may round to 2 decimals (8.625 -> 8.63); amounts must be exact */ seen.wrong++; if (findings.filter(f => f.rung === rung && f.stage === stage && f.what === what).length < 3) findings.push({ rung, stage, at, what, key: k, shown: v, real: t, era: s.era, tip: s.tip }); };
        if (s.costs) { if (seen.priced == null) seen.priced = at; Object.keys(s.costs).forEach(k => bad('price table V2Rules.COSTS.' + k, k, s.costs[k])); }
        Object.keys(s.plan).forEach(k => { seen.plans++; bad('burn sheet amount for ' + BOXES[k], k, s.plan[k]); });
        Object.keys(s.labels).forEach(sel => { seen.labels++; bad('label ' + sel, s.labels[sel][0], s.labels[sel][1], true); });
        /* a fully loaded page with a right price table for 10 s is done */
        if (s.costs && s.tip >= T.tip && !seen.wrong) { if (++settled >= 40) break; } else settled = 0;
        await pg.waitForTimeout(250);
      }
      const line = rung + ' / ' + stage + ': ' + seen.samples + ' samples, prices known from ' + (seen.priced == null ? 'never' : seen.priced + ' s') + ', ' + seen.labels + ' label reads, ' + seen.plans + ' burn amounts, ' + (seen.wrong ? seen.wrong + ' WRONG' : 'all right') + (seen.err ? ' (page error: ' + seen.err + ')' : '');
      console.log(line); report.push(Object.assign({ rung, stage }, seen));
      await pg.close();
    }
    await cx.close();
  }
  await browser.close();
  findings.forEach(f => console.log('WRONG ' + f.rung + ' / ' + f.stage + ' at ' + f.at + ' s: ' + f.what + ' = ' + f.shown + ', real ' + f.real + ' (page era ' + f.era + ', price block ' + f.tip + ')'));
  if (opt('--json')) fs.mkdirSync(path.dirname(path.resolve(opt('--json'))), { recursive: true });
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ truth: T, report, findings }, null, 1));
  if (report.some(r => r.priced == null)) console.log('note: a stage never showed prices (see above)');
  console.log('price-truth: ' + (findings.length ? findings.length + ' wrong price(s)' : 'every price right') + ' across ' + report.length + ' page loads');
  process.exit(findings.length ? 1 : 0);
})().catch(e => { console.log('FAIL error', e && e.stack); process.exit(1); });
