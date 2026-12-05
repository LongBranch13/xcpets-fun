#!/usr/bin/env node
/* big-moments-test (Dec 4 2026, ideas inventory #3, #7, #8, #10). Display only, no browser: the real rules + js/v2-intuitive.js + js/v2-moments.js
 * with stubs for the page.
 *   1. days to Mythic on a pet (IPQ.mythicDays): meals to the pet's own Mythic line, one a day, today's meal and an egg's free hatching meal counted.
 *   2. the rules really starve an unfed egg after 7 chain days (what the box note tells the player), and the box note gives the rules' own prices.
 *   3. the Common-to-Mythic line: Commons past Hatchling in a feed burn, never Legendaries, hidden for good with one tap.
 *   4. results when the block lands: a watched burn that leaves myPending and sits in a confirmed row at or below the shown tip shows ONE card
 *      with what changed for the wallet (ate, hatched, grew, Mythic, days to Mythic), never twice, and only the wallet's own pets are read.
 *   5. js/v2.js wiring: the sign sheet shows the notes, a small Legendary / rare-find hatch opens on the reveal (Share pull), and a stage-up
 *      on a fast page (no replay log) wakes the life scenes.
 *   node tools/big-moments-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const REPO = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const st = {}, ls = { getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, getAttribute: () => null, addEventListener() {}, appendChild() {}, insertAdjacentHTML() {}, querySelector: () => null, querySelectorAll: () => [], dataset: {} });
const toasts = [], idleQ = [];
const win = { console, localStorage: ls, sessionStorage: ls, location: { search: '', pathname: '/play.html', hostname: 'xcpets.fun', href: 'https://xcpets.fun/play.html' }, navigator: { userAgent: 'node' },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, V2MomentsNoBoot: true };
win.document = Object.assign(el(), { readyState: 'loading', getElementById: () => null, createElement: el, documentElement: el(), body: el(), head: el() });
win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win;
const ctx = vm.createContext(win); for (const f of ['js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js']) vm.runInContext(rd(f), ctx, { filename: f });
const V = ctx.V2Rules;
ctx.V2Render = { careTarget(w, p, tip) { const th = V.petThresholds(w, p, tip); return { th, mythic: th[5] }; } };
vm.runInContext(rd('js/v2-intuitive.js'), ctx, { filename: 'js/v2-intuitive.js' });
vm.runInContext(rd('js/v2-moments.js'), ctx, { filename: 'js/v2-moments.js' });
const I = ctx.IPQ, M = ctx.V2Moments;

/* ---------- 1 · days to Mythic */
const TIP = 978800, SC = 'bc1qshort', NO = 'bc1qnormal';
const w = { tip: TIP, pets: [], byId: {}, mythicOwners: { [SC]: 972723 } };
const add = (id, o) => { const p = Object.assign({ id, species: 'mumu', owner: NO, stage: 2, care: 8349, fedToday: true, nextMeal: 1725, nextCare: 6900, dead: false, released: false, art: { tierIndex: 3 } }, o); w.pets.push(p); w.byId[id] = p; return p; };
const juvNo = add(1, {}), juvSc = add(2, { owner: SC }), elder = add(3, { stage: 4, care: 41469 }), myth = add(4, { stage: 5, ascended: true, care: 69069 });
const egg = add(5, { stage: 0, care: 0, fedToday: false }), hungry = add(6, { fedToday: false });
const meals = (p) => { const th = V.petThresholds(w, p, TIP); let c = p.care, n = 0; while (c < th[5] && n < 99) { const m = V.mealFor(c, p.species, TIP + 1, th); if (!(m > 0)) break; c += m; n++; } return n; };
let m = I.mythicDays(w, juvNo);
ok(m && m.meals === meals(juvNo) && m.days === m.meals, 'Juvenile fed today: days = meals to 69,069 (' + (m && m.meals) + ')');
ok(/Mythic in ~\d+ days/.test(m.text), 'card text says days to Mythic: ' + (m && m.text));
m = I.mythicDays(w, hungry); ok(m && m.days === m.meals - 1, 'not fed today: today\'s meal counts (days = meals - 1)');
m = I.mythicDays(w, juvSc); ok(m && m.meals === meals(juvSc) && m.meals < meals(juvNo), 'a wallet with a Mythic is on the short road (' + (m && m.meals) + ' meals)');
ok(I.mythicShort(w, elder) === '' && /Mythic in N|→ Mythic/.test('→ Mythic' + I.careShort(w, elder)), 'when Mythic is the next stage the card already says "→ Mythic in N meals": no second line');
ok(I.mythicDays(w, myth) === null && I.mythicDays(w, Object.assign({}, juvNo, { dead: true })) === null, 'no line for a Mythic or a dead pet');
m = I.mythicDays(w, egg); ok(m && m.days === m.meals - 2, 'an egg: its hatching meal is free of the day (days = meals - 2 when not fed today)');
ok(I.mythicShort(w, elder) === '', 'Elder: Mythic is next, careShort covers it');

/* ---------- 2 · eggs starve; the box note */
{ const eg = { id: 9, species: 'pepe', owner: NO, care: 0, stage: 0, hatchBlock: TIP - 10, lastFed: null, feedDays: {}, art: { tierIndex: 0 } }, ww = { tip: TIP, pets: [eg], byId: { 9: eg }, mythicOwners: {} };
  let threw = null; try { V._liveAt(ww, eg, TIP + 5 * 144); } catch (e) { threw = e; }
  ok(!threw && eg.dead === false, 'an unfed egg is alive 5 days after its box' + (threw ? ' (' + threw.message + ')' : ''));
  try { V._liveAt(ww, eg, TIP + 9 * 144); } catch (e) { threw = e; }
  ok(!threw && eg.dead === true, 'and dead 9 days after: the 7-day starve clock runs on eggs too (the box note says so)'); }
const zap = [{ tag: 'pet:hatchzap', amount: 12500 }];
const note = M.boxNote(zap, w, NO, TIP), c = M.eggCosts(w, NO, TIP + 1);
ok(/1,000 eggs/.test(note) && /within 7 days/.test(note), 'Shock Box sheet: "1,000 eggs ... within 7 days"');
ok(c && c.hatch > 0 && c.day > c.hatch, 'egg costs from the rules: hatch ' + (c && c.hatch) + ', then ' + (c && c.day) + ' a meal');
ok(note.indexOf(Math.round(1000 * c.day).toLocaleString('en-US')) >= 0, 'it says what feeding all of them costs a day (' + Math.round(1000 * c.day) + ')');
ok(/Keep the best/.test(note), 'and how to keep only the best');
ok(/144 eggs/.test(M.boxNote([{ tag: 'pet:hatch144', amount: 1 }], w, NO, TIP)) && /12 eggs/.test(M.boxNote([{ tag: 'pet:hatch12', amount: 1 }], w, NO, TIP)), 'packs of 144 and 12 get it too');
ok(M.boxNote([{ tag: 'pet:hatch', amount: 1 }], w, NO, TIP) === '' && M.boxNote([{ tag: 'pet:feed:1', amount: 1 }], w, NO, TIP) === '', 'one egg or a meal: no note');

/* ---------- 3 · Common-to-Mythic line */
const cj = add(20, { art: { tierIndex: 0 }, nextMeal: 100 }), ch = add(21, { art: { tierIndex: 0 }, stage: 1, care: 69 }), leg = add(22, { art: { tierIndex: 3 } });
let cn = M.commonNote([{ tag: 'pet:feed:20', amount: 100 }], w);
ok(/1 Common in this burn is on the road to Mythic/.test(cn) && /about 100 XCPETS/.test(cn), 'a Common Juvenile in a meal: one line with its XCPETS');
ok(M.commonNote([{ tag: 'pet:fm:x', amount: 1, petIds: [20, 21, 22] }], w).indexOf('1 Common') >= 0, 'a multi-pet burn counts Commons past Hatchling only (not the Hatchling, not the Legendary)');
ok(M.commonNote([{ tag: 'pet:feed:22', amount: 1 }], w) === '' && M.commonNote([{ tag: 'pet:feed:21', amount: 1 }], w) === '', 'Legendary or a Common Hatchling: no line');
ls.setItem('xcpets-common-myth-ok', '1'); ok(M.commonNote([{ tag: 'pet:feed:20', amount: 100 }], w) === '', '"don\'t show again" hides it'); ls.removeItem('xcpets-common-myth-ok');
ok(M.cfNotes(zap, w, NO, TIP) === note, 'cfNotes = box note + Common line');

/* ---------- 4 · results when the block lands */
const ME = 'bc1qlander', L = { tip: 1000, pets: [], byId: {}, mythicOwners: {}, community: { current: 'rabbit', rabbitFed: 500 } };
const mk = (id, o) => { const p = Object.assign({ id, species: 'pepe', owner: ME, stage: 2, care: 3000, fedToday: false, nextMeal: 10, dead: false, art: { tierIndex: 2 } }, o); L.pets.push(p); L.byId[id] = p; return p; };
const a = mk(1, {}), b = mk(2, { stage: 0, care: 0 }), cc = mk(3, { stage: 4, care: 20000, art: { tierIndex: 3 } }), other = mk(4, { owner: 'someoneelse' });
let pend = [{ tx: 'T1', tag: 'pet:fm:abc', from: 'tracker' }], rows = [], walked = 0;
ctx.V2Own = { ownerPets: (ww, me) => { walked++; return ww.pets.filter(p => p.owner === me); } };
ctx.V2Mock = { ME, world: () => L, myPending: () => pend, state: () => ({ rows }) };
ctx.V2UI = { ME, toast: (h, ms) => toasts.push({ h, ms }) };
ctx.XcpDock = { whenIdle: (fn) => { idleQ.push(fn); fn(); } };
ok(M.tick() === null && toasts.length === 0, 'a burn on its way: watched, nothing shown');
/* the block lands: pets change in place and the tip moves (as the live follow does) */
a.care = 9000; a.stage = 3; a.fedToday = true; b.care = 69; b.stage = 1; cc.care = 69069; cc.stage = 5; cc.ascended = true; other.care = 99999; L.tip = 1001;
pend = []; rows = [{ tx_hash: 'T1', block_index: 1001, status: 'valid' }];
let res = M.tick();
ok(res && toasts.length === 1, 'the block landed: one card');
const h = toasts[0] && toasts[0].h;
ok(/landed · block 1,001/.test(h), 'it says the burn landed and the block');
ok(/MYTHIC! #3/.test(h) && /data-mo-share/.test(h) === !!ctx.V2PullCard, 'the new Mythic leads the card');
ok(/2 pets ate/.test(h) && /1 egg hatched/.test(h), 'pets that ate and eggs that hatched (' + (h || '').replace(/<[^>]+>/g, ' ').slice(0, 160) + ')');
ok(/#1 .* grew to <b>Adult<\/b>/.test(h), 'the stage-up');
ok(/Mythic in ~\d+ day/.test(h), 'the nearest pet\'s days to Mythic');
ok(res.feed && res.feed.kind === 'feed' && res.feed.n === 3 && res.feed.care, 'a feed scene ready (▶ Watch) with real care progress');
ok(!/someoneelse|#4/.test(h), 'another wallet\'s pet is never in my card');
ok(M.tick() === null && toasts.length === 1, 'never shown twice');
/* a refused burn */
pend = [{ tx: 'T2', tag: 'pet:feed:1', from: 'tracker' }]; M.tick(); L.tip = 1002; pend = []; rows.unshift({ tx_hash: 'T2', block_index: 1002, status: 'invalid: cooldown' }); M.tick();
ok(toasts.length === 2 && /not accepted/.test(toasts[1].h), 'a refused burn says so: ' + (toasts[1] && toasts[1].h.replace(/<[^>]+>/g, ' ').slice(0, 90)));
/* a confirmed burn the shown world has not reached yet waits */
pend = [{ tx: 'T3', tag: 'pet:feed', from: 'tracker' }]; M.tick(); pend = []; rows.unshift({ tx_hash: 'T3', block_index: 1005, status: 'valid' }); M.tick();
ok(toasts.length === 2, 'a burn in a block above the shown tip waits'); L.tip = 1005; L.community.rabbitFed = 600; M.tick();
ok(toasts.length === 3 && /community pet ate your meal \(\+100 care\)/.test(toasts[2].h), 'a community meal: thanks + its care');
ok(walked > 0 && !/w\.pets\.(forEach|filter|some|map)/.test(rd('js/v2-moments.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/V2Own\.ownerPets\(w, me\) : \(w\.pets \|\| \[\]\)/, '')), 'only the wallet\'s own pets are read (V2Own index)');
ok(Object.keys(JSON.parse(st['xcpets-landed-v1-' + ME]).w).length === 0, 'nothing left on the watch list');

/* ---------- 5 · js/v2.js wiring */
const v2 = rd('js/v2.js');
ok(/\$\('cfBody'\)\.innerHTML = [^\n]*V2Moments\.cfNotes\(plans, bw, ME, priceTip\(\)\)/.test(v2), 'the sign sheet shows the box and Common notes');
ok(/rev\.intro = rev\.eggs\.length >= INTRO_MIN \|\| bigPull\(rev\.eggs\)/.test(v2), 'a small hatch with a Legendary or a rare find opens on the reveal (📸 Share)');
ok(/function lifeNeeded[\s\S]{0,3000}if \(lifeGrew\(w\)\) return true/.test(v2), 'a stage-up wakes the life scenes on a fast page (no replay log)');
ok(/window\.V2LifeShow = /.test(v2) && /window\.V2PetPic = /.test(v2), 'v2.js gives the result card its scene and pet picture');
for (const pg of ['play.html', 'breed.html', 'fight.html', 'rare-room.html', 'raid.html', 'quests.html', 'practice.html'])
  ok(/<script src="js\/v2-moments\.js\?v=[^"]+" defer><\/script>/.test(rd(pg)), pg + ' loads js/v2-moments.js');

console.log('big-moments: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
