#!/usr/bin/env node
/* HatchBot fast lane (Dec 3 2026): the biggest moments reach the group even when GitHub keeps the announcer waiting. No network, sends nothing.
 *   node tools/hatchbot-fast-test.js            (check)
 *   node tools/hatchbot-fast-test.js --write    (rewrite hatchbot/fast-names.json from the rules: seat titles and raid boss names)
 * 1) hatchbot/fast-names.json matches the rules (every raid boss and all 21 seat titles), so a new boss is never "The raid boss".
 * 2) The fast lane finds each moment under the announcer's OWN key (Pantheon seat, God with no seat, seat battle, Cold Storage, raid kill),
 *    so a moment one side claimed is never posted by the other. announce.js keeps the same key list.
 * 3) First look posts nothing; a new moment waits FAST_WAIT_MIN; old moments (36+ blocks) never post; a claimed one is done.
 * 4) Claims: whoever claims first wins, the other side is told the key is taken.
 * 5) No wallet address ever reaches a post, and nothing says "new Mythic". */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), NAMES = path.join(ROOT, 'hatchbot/fast-names.json');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

function fromRules() {
  const c = require('./lib/load-rules').load(['js/v2-mythic-god.js']), V = c.V2Rules, bosses = {};
  V.RAID_BOSSES.concat([V.raidBossById('blockschild'), V.RAID_KRAMPUS]).filter(Boolean).forEach(b => { bosses[b.id] = b.name; });
  return { _note: 'Written by node tools/hatchbot-fast-test.js --write from the rules (raid boss names, Pantheon seat titles). The Cloudflare bot cannot load the rules.', bosses, seats: c.V2MythicGod.SEATS.map(s => s[0]) };
}

(async () => {
  const want = fromRules();
  if (process.argv.includes('--write')) { fs.writeFileSync(NAMES, JSON.stringify(want, null, 1) + '\n'); console.log('wrote ' + NAMES); }
  const names = JSON.parse(fs.readFileSync(NAMES, 'utf8'));
  ok('fast-names.json has every raid boss the rules know (run --write after adding a boss)', JSON.stringify(names.bosses) === JSON.stringify(want.bosses));
  ok('fast-names.json has all 21 seat titles', names.seats.length === 21 && JSON.stringify(names.seats) === JSON.stringify(want.seats));

  const F = await import(path.join(ROOT, 'hatchbot/fast.mjs'));
  const A = require('../hatchbot/announce.js');
  ok('announce.js claims the same moments the fast lane posts', String(A.FAST_KEY) === String(F.FAST_KEY));

  /* 2) keys match the announcer's for the same world */
  const pets = { 11: { name: 'Zeus', label: 'Pepe' }, 12: { name: 'Hera', label: 'Wojak' }, 13: { name: 'bc1qexampleexampleexampleexample', label: 'Dodo' } };
  const seat = { n: 3, petId: 11, name: 'Zeus', species: 'pepe', block: 980000, tx: 'aa' };
  const battle = { n: 2, seat: 1, challenger: 12, holder: 11, winner: 12, loser: 11, block: 980010, tx: 'bb' };
  const log = [{ kind: 'mgrise', seat: 0, petId: 13, tx: 'cc', block: 980005, msg: '#13 rose' }, { kind: 'groypcold', tx: 'dd', block: 980006, msg: 'Groyper #500 went into Cold Storage (6906900 burned)' },
    { kind: 'raise', tx: 'ee', block: 980007, msg: 'raised #5' }, { kind: 'mgrise', seat: 4, petId: 11, tx: 'ff', block: 980000 }];
  const summary = { state: { cem: { mg: { seats: [seat], battles: [battle] } } }, raids: [{ n: 7, boss: 'moloch', killBlock: 980008, killPet: 12 }, { n: 8, boss: 'titan', killBlock: null }] };
  const evs = F.events({ summary, log, pet: id => pets[id] || null, names });
  const keys = evs.map(e => e.key).sort();
  const pan = require('./hatchbot-pantheon.js').events({ byId: { 11: { id: 11, name: 'Zeus' }, 12: { id: 12, name: 'Hera' }, 13: { id: 13, name: 'X' } }, cem: { mg: { seats: [seat], battles: [battle] } }, log },
    { verse: () => [], usurp: () => [], fall: () => [], title: n => names.seats[n - 1], species: s => s }).map(e => e.key);
  ok('Pantheon keys are the announcer\'s keys (' + pan.join(', ') + ')', pan.every(k => keys.includes(k)) && pan.length === 3);
  const V = { raidBossById: id => ({ name: names.bosses[id] }), RAID: { CHIP_PCT: 2 }, speciesLabel: s => s };
  const ann = A.collect(V, { log, pets: [], byId: {}, seasons: {}, raids: [{ n: 7, boss: 'moloch', hp: 900000, left: 0, open: 979000, end: 981000, killBlock: 980008, killPet: 12, order: [], chipTotal: 0 }], community: { current: 'kek' } }, 980010, 979990)
    .map(e => e.key).filter(k => /cold-|raid-kill-/.test(k));
  ok('Cold Storage and raid kill keys are the announcer\'s keys (' + ann.join(', ') + ')', ann.length === 2 && ann.every(k => keys.includes(k)));
  ok('only big moments: a zombie rise or a God that got a seat line is not a fast post', keys.length === 5 && !keys.some(k => /^raise|^mgrise0-ff/.test(k)));
  ok('raid kill names the boss from the rules', evs.find(e => e.key === 'raid-kill-7').text.includes('MOLOCH IS DEFEATED') && evs.find(e => e.key === 'raid-kill-7').text.includes('Hera #12'));
  ok('no wallet address in any post (a pet named like an address shows as "Pet")', evs.every(e => !/bc1q/.test(e.text)) && evs.find(e => /^mgrise0/.test(e.key)).text.includes('Pet #13'));
  ok('no "new Mythic" posts', evs.every(e => !/NEW MYTHIC/i.test(e.text)));

  /* 3) the wait */
  const S = {}, T0 = 1e12, tip = 980010;
  let r = F.step(S, evs, tip, T0);
  ok('first look: records everything, posts nothing', r.first && r.due.length === 0 && Object.values(S.seen).every(v => v === 0));
  const fresh = { key: 'raid-kill-9', block: 980011, text: 'x' };
  r = F.step(S, evs.concat([fresh]), 980012, T0 + 60e3);
  ok('a new moment is not posted at once (the announcer gets first go)', r.due.length === 0 && S.seen['raid-kill-9'] === T0 + 60e3);
  r = F.step(S, evs.concat([fresh]), 980013, T0 + 60e3 + (F.FAST_WAIT_MIN - 1) * 60e3);
  ok('...still waiting a minute before FAST_WAIT_MIN', r.due.length === 0);
  r = F.step(S, evs.concat([fresh]), 980013, T0 + 60e3 + F.FAST_WAIT_MIN * 60e3);
  ok('...due after FAST_WAIT_MIN', r.due.length === 1 && r.due[0].key === 'raid-kill-9');
  F.done(S, 'raid-kill-9');
  r = F.step(S, evs.concat([fresh]), 980014, T0 + 60e3 + 2 * F.FAST_WAIT_MIN * 60e3);
  ok('once done (posted or claimed by the announcer) it never comes back', r.due.length === 0);
  r = F.step(S, evs.concat([{ key: 'raid-kill-3', block: 980014 - 40, text: 'old' }]), 980014, T0 + 1e9);
  ok('a moment 36+ blocks old is history, never posted', r.due.length === 0 && S.seen['raid-kill-3'] === 0);
  ok('late posts say so', F.lateLine(980000, 980010) === '\n⏱️ Went down at block 980,000, 10 blocks ago.' && F.lateLine(980000, 980001) === '');

  /* 4) claims */
  const all = {};
  ok('the announcer claims first: nothing taken', F.claim(all, ['raid-kill-9'], 'gh', T0).length === 0 && all['raid-kill-9'].by === 'gh');
  ok('the Worker then finds it taken', F.claim(all, ['raid-kill-9', 'throne-2-bb'], 'cf', T0 + 1).join() === 'raid-kill-9' && all['throne-2-bb'].by === 'cf');
  ok('the announcer asking again for its own key is fine (a retry run)', F.claim(all, ['raid-kill-9'], 'gh', T0 + 2).length === 0);
  ok('old claims are forgotten after 30 days', (F.claim(all, [], 'gh', T0 + 31 * 864e5), Object.keys(all).length === 0));

  /* 5b) the announcer's side of the claim */
  let asked = null;
  const tk = await A.claimFast(['raid-kill-9', 'pantheon-3-aa'], { url: 'https://hb.example/', token: 't0k', fetch: async (u, o) => { asked = { u, o }; return { ok: true, json: async () => ({ taken: ['raid-kill-9'] }) }; } });
  ok('announcer: asks the bot with the private key (never the bot token itself)', asked.u === 'https://hb.example/claim' && asked.o.headers['X-HB-Test'].length === 40 && !asked.o.body.includes('t0k') && asked.o.headers['X-HB-Test'] !== 't0k');
  ok('announcer: skips what the bot already posted', tk.join() === 'raid-kill-9');
  const l0 = console.log; console.log = () => {};
  const down = await A.claimFast(['raid-kill-9'], { url: 'https://hb.example', token: 't', fetch: async () => { throw new Error('offline'); } });
  const no = await A.claimFast(['raid-kill-9'], { url: '', token: 't' }); console.log = l0;
  ok('announcer: bot unreachable or unknown = post anyway (never lose a God)', down.length === 0 && no.length === 0);

  /* 6) the Cloudflare bot end to end (stubbed feeds, KV and Telegram): baseline, wait, post once, the announcer's claim wins */
  const AU = await import(path.join(ROOT, 'hatchbot/auto.js'));
  const files = { tip: 980010, raids: [] };
  const NODE = 'https://node.xcpets.fun/xp/v1/world/';
  global.fetch = async (u) => { u = String(u).replace(/\?.*/, ''); const j = x => ({ ok: true, status: 200, json: async () => x });
    if (u.endsWith('/latest.json')) return j({ manifest: '/xp/v1/world/w1/manifest.json' });
    if (u.endsWith('/w1/root.json')) return j({ tip: files.tip, community: { current: 'groyper' }, fights: [], everMythic: {}, mythicOwners: {} });
    if (u.endsWith('/w1/view/summary.json')) return j({ tip: files.tip, state: { cem: { mg: { seats: [], battles: [] } } }, raids: files.raids });
    if (u.endsWith('/w1/view/p/99903.json')) return j({ v: 1, from: files.tip - 432, tip: files.tip, log: [] });
    if (u.endsWith('/api/meta.json')) return j({ blockHeight: files.tip, burnedXCPETS: 5, totalPets: 10 });
    if (/\.png$/.test(u)) return { ok: false, status: 404 };
    return { ok: false, status: 404, json: async () => ({}) }; };
  const store = {}; let writes = 0; const KV = { get: async k => (k in store ? store[k] : null), put: async (k, v) => { writes++; store[k] = v; } };
  const env = { BUGS: KV, TELEGRAM_CHAT_ID: '-1' }, sentTg = [], tgStub = async (e, m, b) => { sentTg.push(b.text || b.caption); return { ok: true }; };
  const C = { announce: true, fast: true, limits: { max_per_day: 8, max_per_hour: 3, min_gap_s: 600, expire_hours: 6, stale_blocks: 36, watch_every_min: 10, fast_wait_min: 15 }, fomo: false };
  const P = { tip: files.tip, d: { species: ['pepe'], speciesLabel: ['Pepe'], status: ['alive'], owner: ['x'] }, rows: [[12, 'Hera', 0, 3, 50, 1, 3, 0, 0, 0, 0, 0]], maxId: 12 };
  const tick = async (ms) => { const r = await quietly(() => AU.autoTick(env, C, tgStub, ms, { pets: async () => P, fastNames: names })); if (process.env.DBG) console.log(JSON.stringify(r)); return r; };
  const quietly = async fn => { const l = console.log; console.log = process.env.DBG ? l : () => {}; try { return await fn(); } finally { console.log = l; } };
  AU._resetMemory(); let t = T0;
  await tick(t);
  ok('bot: first look posts nothing', sentTg.length === 0 && JSON.parse(store['hb:auto:state']).fast);
  files.tip = 980012; files.raids = [{ n: 7, boss: 'moloch', killBlock: 980011, killPet: 12 }]; P.tip = 980012;
  AU._resetMemory(); t += 10 * 60e3; await tick(t);
  ok('bot: a raid kill is seen but not posted yet', sentTg.length === 0);
  AU._resetMemory(); t += 10 * 60e3; await tick(t);
  ok('bot: 10 min later, still giving the announcer its turn', sentTg.length === 0);
  AU._resetMemory(); t += 10 * 60e3; await tick(t);
  ok('bot: 20 min later, no claim from the announcer: the bot posts it, once', sentTg.length === 1 && /MOLOCH IS DEFEATED/.test(sentTg[0]) && /Hera #12/.test(sentTg[0]));
  ok('bot: its claim is saved, so the announcer will skip it', JSON.parse(store['hb:fast'])['raid-kill-7'].by === 'cf' && (await AU.claimKeys(env, ['raid-kill-7'], 'gh', t)).join() === 'raid-kill-7');
  AU._resetMemory(); t += 10 * 60e3; await tick(t);
  ok('bot: never posts it again', sentTg.length === 1);
  files.raids.push({ n: 8, boss: 'titan', killBlock: 980013, killPet: null }); files.tip = 980014; P.tip = 980014;
  AU._resetMemory(); t += 10 * 60e3; await tick(t);
  ok('announcer claims the next kill first', (await AU.claimKeys(env, ['raid-kill-8'], 'gh', t)).length === 0);
  const w0 = writes; AU._resetMemory(); t += 20 * 60e3; await tick(t);
  ok('bot: the announcer had it, so the bot stays quiet', sentTg.length === 1);
  AU._resetMemory(); t += 10 * 60e3; await tick(t); AU._resetMemory(); t += 10 * 60e3; await tick(t);
  ok('bot: quiet looks write nothing to KV (free plan budget)', writes - w0 <= 1);

  /* 8) /status game lines (no new commands: Jake Dec 3 2026) */
  const SL = F.statusLines({ tip: 980100, cm: { name: 'Groyper', stageName: 'Adult', pct: 61.4, next: 1932000, nextName: 'Elder' }, bosses: names.bosses,
    raids: [{ n: 6, boss: 'titan', open: 979000, end: 979431, killBlock: 979200 }, { n: 7, boss: 'moloch', open: 980000, end: 980431, hp: 900000, left: 306000, killBlock: null }],
    soon: [{ block: 979058, text: 'Season 1 opens' }, { block: 983090, text: 'Season 1 ends' }] });
  ok('/status: the live raid with HP and blocks left', SL[0] === '⚔️ Raid: Moloch has 34% HP left (306,000), 332 blocks to put it down. xcpets.fun/raid.html');
  ok('/status: the community pet and its next stage', SL[1] === '👑 Groyper (community pet) is an Adult, 1,932,000 XCPETS of snacks to Elder (61% there).');
  ok('/status: what comes next (past dates skipped)', /^⏭️ Next: Season 1 ends in 2,990 blocks \(about 21 days\)\.$/.test(SL[2]));
  ok('/status: no boss = says so, never a dead boss', F.statusLines({ tip: 979300, raids: [{ n: 6, boss: 'titan', open: 979000, end: 979431, killBlock: 979200 }] })[0].includes('no boss right now'));

  /* 9) Swamp Report (Jake Dec 3 2026: "hatch bot doesnt post enough"; one roundup an hour, 8 AM to 11 PM CT) */
  const SP = { tip: 980012, d: { species: ['pepe', 'dodo'], speciesLabel: ['Pepe', 'Dodo'], status: ['alive', 'dead'], owner: ['a', 'b'] },
    rows: [[40, 'Old', 0, 3, 99, 1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 979000], [41, 'Plain', 0, 0, 10, 9, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 980008], [42, 'Shiny', 1, 3, 70, 2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 980010]] };
  const SW = { tip: 980012, everMythic: { 40: 980009, 7: 979000 }, fights: [{ winner: 42, loser: 41, block: 980011 }], cm: { current: 'groyper', stage: 3, fed: 2000000 } };
  const srow = (src, q, blk) => ({ source: src, quantity: String(q * 1e8), block_index: blk, status: 'valid' });
  const srows = [srow('bc1qa', 100, 980007), srow('bc1qb', 2500, 980008), srow('bc1qa', 50, 980011), srow('bc1qa', 99999, 979000)];
  const slog = [{ kind: 'raise', block: 980009, msg: 'raised #5' }, { kind: 'zfeed', block: 980010, msg: 'ate 3 pets' }, { kind: 'raid', block: 980010 }, { kind: 'grind', block: 980011, petIds: [1, 2, 3, 4] }];
  const rep = AU.swampReport({ lo: 980006, hi: 980012, rows: srows, P: SP, W: SW, log: slog, raids: [{ n: 7, boss: 'moloch', open: 980000, end: 980431, hp: 900000, left: 306000, killBlock: null }], bosses: names.bosses, label: '3 PM CT', cmName: 'Groyper' });
  ok('swamp: counts the hour\'s burns, burners and biggest burn (older burns left out)', /2,650 XCPETS burned in 3 burns by 2 burners\. Biggest single burn: 2,500 XCPETS/.test(rep.text));
  ok('swamp: new pets with the best of the batch', /2 new pets\. Best of the batch: Shiny #42, a Legendary Dodo/.test(rep.text) && rep.photoId === 42);
  ok('swamp: Mythics are a count, never a "new Mythic" post', /1 pet went Mythic/.test(rep.text) && !/NEW MYTHIC/i.test(rep.text));
  ok('swamp: fight, raid, graveyard, grinder, community pet', /1 fight: Shiny #42 beat Plain #41/.test(rep.text) && /Moloch: 34% HP left after 1 hit this hour, 420 blocks to kill it/.test(rep.text) && /1 rose as a zombie, 3 got eaten/.test(rep.text) && /4 pets ground/.test(rep.text) && /Groyper: 2,146,900 XCPETS of snacks to Elder/.test(rep.text));
  ok('swamp: no wallet, no price words, fits a caption', !/bc1/.test(rep.text) && AU.violations(rep.text).length === 0 && rep.text.length <= 1000);
  ok('swamp: a dead hour (no burns) posts nothing', AU.swampReport({ lo: 980012, hi: 980018, rows: srows, P: SP, W: SW, log: [], raids: [], label: 'x' }) === null);

  /* 7) Keeper of the Week */
  const GAME = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', a = 'bc1qaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', b = 'bc1qbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', c0 = 'bc1qcccccccccccccccccccccccccccccccccccccc';
  const KP = { tip: 980000, d: { species: ['pepe', 'dodo'], speciesLabel: ['Pepe', 'Dodo'], status: ['alive', 'dead'], owner: [GAME, a, b, c0] },
    rows: [[1, 'Boss', 0, 3, 99, 1, 3, 0, 0, 0, 0, 0], [2, 'Small', 0, 0, 10, 9, 1, 0, 0, 0, 0, 1], [3, 'Big', 1, 2, 70, 2, 3, 0, 0, 0, 0, 1], [4, 'Ghost', 0, 1, 80, 3, 3, 0, 1, 0, 0, 2]] };
  const row = (src, q, blk) => ({ source: src, quantity: String(q * 1e8), block_index: blk, status: 'valid' });
  const rows = [row(GAME, 62500, 979900), row(b, 9000, 979950), row(a, 3000, 979500), row(a, 2000, 979990), row(c0, 999999, 978000), Object.assign(row(c0, 50000, 979999), { status: 'invalid: x' })];
  const k = AU.keeperOfWeek(rows, KP, 980000);
  ok('keeper: the game\'s own wallet and a wallet with no living pet never win; old and refused burns do not count', k && k.pet.id === 3 && Number(k.sats / 100000000n) === 5000 && k.burns === 2);
  const kt = AU.keeperText(k);
  ok('keeper: named by their best pet, no wallet', /KEEPER OF THE WEEK/.test(kt) && /Big #3 the Dodo/.test(kt) && /5,000 XCPETS/.test(kt) && !/bc1/.test(kt) && AU.violations(kt).length === 0);
  ok('keeper: posts Sunday 5 PM CT through the normal queue (quiet limits apply)', (() => { const sun5 = Date.parse('2026-12-06T23:10:00Z'); const r = AU.routinePosts(KP, null, {}, { routines: { keeper: true } }, sun5, false, { rows, tip: 980000 });
    const mon = AU.routinePosts(KP, null, {}, { routines: { keeper: true } }, sun5 + 864e5, false, { rows, tip: 980000 }); return r.length === 1 && r[0].keys[0] === 'keeper:2026-12-06' && r[0].prio === 2 && mon.length === 0; })());

  console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  if (fails.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
