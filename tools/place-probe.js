#!/usr/bin/env node
/* Place probe (Dec 3 2026, place-by-place audit: fights, raids, Pantheon, quests; dev tooling, not a test, not loaded by any page).
 * Replays api/boot.json once, builds the fast world a page builds from the published view (like tools/fast-world-audit.js), then for each
 * picked wallet tries every burn these places can send today and asks:
 *   full / fast  = V2Rules.sendBlock on the full world and on the fast world (a difference = a page checks a burn differently)
 *   land         = the real rules (dryRunWhy) when the burn lands 1 and LATE blocks after the tip (a pass at the tip that is
 *                  rejected later = a burn that can burn XCPETS for nothing if the block is slow)
 *   ms           = time of the check (a page runs it in a tap)
 *   node tools/feed-pull.js && node --max-old-space-size=12000 tools/place-probe.js [--rungs owner,huge,biggest] [--late 3] [--json out.json] */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const S = require('./sync-server/snapshot'), split = require('./sync-server/split');
const A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
const LATE = Number(opt('--late') || 3);
function knownHashes() { const ctx = { window: {} }; ctx.window.window = ctx.window; ctx.self = ctx.window; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/block-hashes.js'), 'utf8'), ctx); return ctx.window.XCPETS_BLOCK_HASHES || {}; }
(async () => {
  const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8'));
  const ctx = S.workerFns(), tip = boot.tip, t0 = Date.now();
  const FULL = S.replayWorld(ctx, boot.rows.slice(), Object.assign({}, knownHashes(), boot.hashes), tip, boot.dex || null), V = ctx.V2Rules;
  console.log('replayed to ' + tip + ' in ' + ((Date.now() - t0) / 1000 | 0) + ' s, ' + FULL.pets.length + ' pets');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'place-probe-'));
  await split.write(out, JSON.parse(JSON.stringify(Object.assign({}, FULL, { byId: null }))), { tip, rsig: 'r' + 'ab'.repeat(16), ctx });
  const summary = JSON.parse(fs.readFileSync(path.join(out, 'summary.json'), 'utf8'));
  const sx = { console, setTimeout, clearTimeout, crypto, URL, URLSearchParams, TextEncoder, TextDecoder, fetch: () => Promise.reject(new Error('offline')), document: { scripts: [], getElementById: () => null, body: { insertBefore: () => {} } }, location: { search: '', href: 'https://xcpets.fun/play.html' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  sx.window = sx; sx.self = sx; sx.V2Rules = V; vm.createContext(sx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-art.js'), 'utf8'), sx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8'), sx);
  fs.readdirSync(path.join(out, 'own')).filter(f => /^[0-9a-f]{64}\.json$/.test(f)).forEach(f => { const pg = JSON.parse(fs.readFileSync(path.join(out, 'own', f), 'utf8')); if (pg.looks) sx.V2Split.openOwnerPets({ v: 3, looks: pg.looks }, pg.owner); });
  const worn = {}, owners = {}; Object.keys(FULL.items).forEach(k => { const g = FULL.items[k]; if (g && g.on != null) (worn[g.on] = worn[g.on] || []).push(split.itemRec(g)); });
  FULL.pets.forEach(p => { const r = JSON.parse(JSON.stringify(p)); r.worn = worn[p.id] || []; (owners[p.owner || ''] = owners[p.owner || ''] || []).push(r); });
  const F = sx.V2Split.assemble(summary, { owners, mythicOwners: {}, keepArt: true });
  const ladder = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')).rungs, want = (opt('--rungs') || 'owner,huge,biggest').split(',');
  const nb = tip + 1, alive = p => p && !p.dead && !p.released && !p.community, rows = [], slow = [];
  const others = FULL.pets.filter(p => alive(p) && p.stage >= 1 && !p.zombie).filter((p, i) => i % 997 === 0).slice(0, 12);
  const tm = fn => { const t = process.hrtime.bigint(); let r; try { r = fn(); } catch (e) { r = 'THREW ' + (e && e.message); } return [r, Number(process.hrtime.bigint() - t) / 1e6]; };
  const s = v => v == null ? 'OK' : String(v);
  for (const k of want) { const me = ladder[k] && ladder[k].addr; if (!me) continue; const mine = FULL.pets.filter(p => p.owner === me && alive(p)), plans = [];
    const pick = (arr, n) => arr.filter((p, i) => i % Math.max(1, Math.floor(arr.length / n)) === 0).slice(0, n);
    const grown = mine.filter(p => p.stage >= 1), myth = mine.filter(p => V.isMythic(p)), gods = mine.filter(p => p.mythicGod);
    pick(grown, 25).forEach(p => others.slice(0, 3).forEach(o => plans.push({ place: 'fight', tag: 'pet:fight:' + p.id + ':' + o.id, amount: V.planAmount(FULL, { tag: 'pet:fight:' + p.id + ':' + o.id, amount: V.costAt(FULL, V.COSTS.fight, nb) }, nb).amount })));
    (FULL.fights || []).filter(f => f.status === 'open' && FULL.byId[f.b] && FULL.byId[f.b].owner === me).forEach(f => plans.push({ place: 'accept', tag: 'pet:accept:' + f.id, amount: V.planAmount(FULL, { tag: 'pet:accept:' + f.id, amount: 1 }, nb).amount }));
    pick(grown, 40).forEach(p => plans.push(Object.assign({ place: 'raid' }, V.raidPlan(p.id, FULL, nb, 0))));
    pick(myth, 15).forEach(p => V.QUEST_CODES.forEach(c => plans.push(Object.assign({ place: 'quest' }, V.questPlan(p.id, c, FULL, nb)))));
    gods.forEach(g => { for (let seat = 1; seat <= 21; seat++) plans.push(Object.assign({ place: 'throne' }, V.mgThronePlan ? V.mgThronePlan(FULL, g.id, seat, nb) : { tag: 'pet:throne:' + g.id + ':' + seat, amount: 1 })); });
    let n = 0;
    for (const pl of plans) { n++;
      const [full, msF] = tm(() => V.sendBlock(FULL, pl, tip, { me, pending: [] })), [fast, msS] = tm(() => V.sendBlock(F, pl, tip, { me, pending: [] }));
      const [late] = full == null ? tm(() => V.dryRunWhy(FULL, pl, tip + LATE, { me })) : [null];
      const r = { rung: k, place: pl.place, tag: pl.tag, amount: pl.amount, full: s(full), fast: s(fast), late: s(late), msF: +msF.toFixed(1), msS: +msS.toFixed(1) }; rows.push(r);
      if (Math.max(msF, msS) > 150) slow.push(r); }
    const by = {}; rows.filter(r => r.rung === k).forEach(r => { const q = by[r.place] || (by[r.place] = { n: 0, ok: 0, diff: 0, late: 0, max: 0 }); q.n++; if (r.full === 'OK') q.ok++; if (r.full !== r.fast) q.diff++; if (r.full === 'OK' && r.late !== 'OK') q.late++; q.max = Math.max(q.max, r.msF, r.msS); });
    console.log(k + ' (' + mine.length + ' living, ' + myth.length + ' Mythic, ' + gods.length + ' Gods): ' + Object.keys(by).map(p => p + ' ' + by[p].n + ' tried, ' + by[p].ok + ' ok, fast-diff ' + by[p].diff + ', late-reject ' + by[p].late + ', max ' + by[p].max.toFixed(0) + ' ms').join(' | ')); }
  rows.filter(r => r.full !== r.fast).slice(0, 25).forEach(r => console.log('FASTDIFF ' + r.rung + ' ' + r.tag + ' | full ' + r.full.slice(0, 90) + ' | fast ' + r.fast.slice(0, 90)));
  rows.filter(r => r.full === 'OK' && r.late !== 'OK').slice(0, 25).forEach(r => console.log('LATE     ' + r.rung + ' ' + r.tag + ' | +' + LATE + ': ' + r.late.slice(0, 120)));
  slow.slice(0, 15).forEach(r => console.log('SLOW     ' + r.rung + ' ' + r.tag + ' full ' + r.msF + ' ms fast ' + r.msS + ' ms'));
  const why = {}; rows.forEach(r => { const key = r.place + ': ' + r.full.replace(/#\d+/g, '#N').replace(/\d{3,}/g, 'N').slice(0, 80); why[key] = (why[key] || 0) + 1; });
  Object.keys(why).sort().forEach(x => console.log('WHY ' + String(why[x]).padStart(4) + '  ' + x));
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ tip, rows }, null, 1));
  try { fs.rmSync(out, { recursive: true, force: true }); } catch (e) {}
})().catch(e => { console.error(e.stack || e); process.exit(2); });
