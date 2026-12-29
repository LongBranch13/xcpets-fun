#!/usr/bin/env node
/* HatchBot quiet limits (Nov 25 2026, Jake: "HatchBot is posting too many things"). No network, no replay, sends nothing.
 *   node tools/hatchbot-quiet-test.mjs
 * Checks: breeding waits for one Motel roundup every ~6 h, small news has a daily/hourly cap, big moments always post,
 * tokenized pets go out as one roundup every 6 h, and the Worker's limits are the quiet ones. */
import fs from 'fs';
import { createRequire } from 'module';
import * as W from '../hatchbot/auto.js';
const require = createRequire(import.meta.url);
const A = Object.assign({}, require('../hatchbot/announce.js')); A.motelRoundup36 = (ev, S, w, V, tip, seen) => A.motelRoundup(ev, S, w, V, tip, seen, 36);
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

/* a tiny fake world: pets 1-4 parents, 10 a plain egg, 11 a hybrid egg */
const pet = (id, species) => ({ id, name: 'P' + id, species });
const w = { byId: { 1: pet(1, 'pepe'), 2: pet(2, 'doge'), 3: pet(3, 'pepe'), 4: pet(4, 'dodo'), 10: pet(10, 'pepe'), 11: pet(11, 'hybpepedoge') } };
const V = { petSpeciesLabel: p => p.species };
const breed = (k, at, ids, egg) => ({ key: k, at, prio: 2, text: '', motel: { ids, egg } });

{ /* Motel roundup */
  const S = {}, seen = new Set();
  let out = A.motelRoundup36([breed('b1', 100, [1, 2], 10)], S, w, V, 100, seen);
  ok('first breed is held, not posted', out.length === 0 && S.motel.length === 1 && seen.has('b1'));
  out = A.motelRoundup36([breed('b2', 120, [3, 4], 11)], S, w, V, 120, seen);
  ok('still held before 36 blocks', out.length === 0 && S.motel.length === 2);
  out = A.motelRoundup36([], S, w, V, 136, seen);
  ok('one roundup after 36 blocks', out.length === 1 && /MOTEL ROUNDUP! 2 couples/.test(out[0].text) && S.motel.length === 0);
  ok('roundup names the new hybrid and shows its parents', /New hybrid: P11/.test(out[0].text) && /Hottest match: P3 #3/.test(out[0].text));
  ok('roundup has the breed GIF', out[0].art && out[0].art.kind === 'breed' && out[0].art.egg === 11);
  ok('roundup caption fits Telegram', out[0].text.length < 1000);
  out = A.motelRoundup36([breed('b3', 140, [1, 2], 10)], S, w, V, 140, seen);
  ok('next breed waits for the next 6 hours', out.length === 0);
  out = A.motelRoundup36([], S, w, V, 172, seen);
  ok('a lone breed still gets the IT\'S A MATCH text', out.length === 1 && /IT'S A MATCH/.test(out[0].text));
}
{ /* breed-ask ping (Dec 6 2026, Jake chose "All three"): asks ride in the Motel roundup, never their own post */
  const ask = (k, at, ids) => ({ key: k, at, prio: 1, text: '', motel: { ask: true, ids } });
  const S = {}, seen = new Set(), wa = Object.assign({}, w, { breedReqs: [{ a: 3, b: 4, used: true }] });
  let out = A.motelRoundup36([ask('a1', 100, [1, 2])], S, wa, V, 100, seen);
  ok('a breed ask is held for the roundup', out.length === 0 && S.motel.length === 1 && seen.has('a1'));
  out = A.motelRoundup36([], S, wa, V, 136, seen);
  ok('asks alone make one small 💌 roundup', out.length === 1 && /Waiting at Gooby's: P2 #2.*got an ask from P1 #1/.test(out[0].text) && !/MOTEL ROUNDUP/.test(out[0].text) && out[0].capFree);
  out = A.motelRoundup36([ask('a2', 140, [3, 4]), breed('b9', 141, [1, 2], 10)], S, wa, V, 140, seen);
  out = A.motelRoundup36([], S, wa, V, 176, seen);
  ok('an answered ask is left out, the breed still posts', out.length === 1 && /IT'S A MATCH/.test(out[0].text) && !/Waiting at Gooby/.test(out[0].text));
  const many = [5, 6, 7, 8, 9].map(i => ask('m' + i, 180, [1, 2]));
  out = A.motelRoundup36(many.concat([breed('b10', 181, [3, 4], 11)]), S, w, V, 180, seen); out = A.motelRoundup36([], S, w, V, 216, seen);
  ok('asks join a breed roundup, at most 3 named', out.length === 1 && /IT'S A MATCH/.test(out[0].text) && /Waiting at Gooby's/.test(out[0].text) && /\(\+2 more\)/.test(out[0].text));
  ok('a dead pet\'s ask is dropped', (() => { const S2 = {}, wd = { byId: Object.assign({}, w.byId, { 2: Object.assign(pet(2, 'doge'), { dead: true }) }) };
    A.motelRoundup36([ask('d1', 100, [1, 2])], S2, wd, V, 100, new Set()); return A.motelRoundup36([], S2, wd, V, 136, new Set()).length === 0; })());
}
{ /* feral zombies: one small post per turn, read from the rules' own zombie clocks */
  const Z = { id: 5, name: 'Rot', species: 'pepe', owner: 'x', zombie: { feralAt: 150 } };
  const wz = { byId: Object.assign({}, w.byId, { 5: Z }), pets: [], log: [], cem: { zombies: [5, 5] } };
  const Vz = Object.assign({}, V, { _liveAt: (ww, p, b) => { p.feral = b >= p.zombie.feralAt; } });
  const fer = (from, tip) => A.collect(Vz, wz, tip, from).filter(e => /^feral-/.test(e.key));
  ok('no post before it turns feral', fer(100, 149).length === 0);
  const f = fer(149, 160);
  ok('one feral post when it turns', f.length === 1 && f[0].key === 'feral-5-150' && /FERAL|OPEN SEASON/.test(f[0].text) && f[0].prio < 4);
  ok('never posted again on later runs', fer(160, 170).length === 0);
  Z.zombie.end = { kind: 'crumble' };
  ok('a crumbled zombie is not feral news', fer(149, 160).length === 0);
}
{ /* caps (from auto-config.json "announcer"; Dec 16 2026 Lean: 4 a day, 2 an hour) */
  const S = {}, seen = new Set(), H = 36e5, small = (k) => ({ key: k, at: 1, prio: 3, text: k }), big = (k) => ({ key: k, at: 1, prio: 5, text: k });
  ok('announcer limits come from auto-config.json (Dec 29 2026: no separate Graveyard / Motel posts)', A.CAP_DAY === 4 && A.CAP_HOUR === 2 && A.GRAVE_BLOCKS === 0 && A.MOTEL_BLOCKS === 0 && A.KIND_DAY === 3);
  const many = []; for (let i = 0; i <= A.CAP_HOUR; i++) many.push(small('s' + i));
  let out = A.capSmall(many.concat([big('M1')]), S, seen, 0);
  ok('at most CAP_HOUR small posts an hour', out.filter(e => e.prio < 4).length === A.CAP_HOUR && seen.has('s' + A.CAP_HOUR));
  ok('big moments post', out.some(e => e.key === 'M1'));
  for (let h = 1; h < 6; h++) A.capSmall([small('x' + h), small('y' + h)], S, seen, h * H);
  out = A.capSmall([small('late'), big('M2')], S, seen, 6 * H);
  ok('at most CAP_DAY small posts a day', S.cap.length === A.CAP_DAY && !out.some(e => e.key === 'late') && out.some(e => e.key === 'M2'));
  out = A.capSmall([small('tomorrow')], S, seen, 30 * H);
  ok('the day cap resets after 24 hours', out.length === 1);
}
{ /* root fix: a moment that turns routine (one player farming it) can't flood the chat, but history always posts */
  const S = {}, seen = new Set(), H = 36e5, ev = (k, prio) => ({ key: k, at: 1, prio, text: k });
  let sent = 0; for (let i = 0; i < 10; i++) sent += A.capSmall([ev('bmut-' + i, 4)], S, seen, i * H).length;
  ok('a big kind posts alone at most KIND_DAY times a day', sent === A.KIND_DAY && seen.has('bmut-9'));
  ok('the kind cap resets after 24 hours', A.capSmall([ev('bmut-x', 4)], S, seen, 40 * H).length === 1);
  let hist = 0; for (let i = 0; i < 10; i++) hist += A.capSmall([ev('HB-HALVING5-' + i + '-SET', 5), ev('raid-kill-' + i, 5), ev('pantheon-' + i, A.TOP), ev('season-legend-' + i, 5)], S, seen, i * 60e3).length;
  ok('history never folds (halvings, raids, Gods, seasons)', hist === 40);
}
{ /* graveyard roundup: every zombie / grave moment rides in one post every GRAVE_BLOCKS blocks */
  const S = {}, seen = new Set();
  const g = (k, at, kind, extra) => Object.assign({ key: k, at, prio: kind === 'devour' ? 5 : 4, text: k + ' line\nlink', art: { kind, id: 1 } }, extra || {});
  let out = A.graveRoundup([g('unleash-a-100-1', 100, 'rage'), g('mgmeal-a-106-1', 106, 'devour', { art: { kind: 'devour', ids: [1, 3] } }), { key: 'other-1', at: 100, prio: 2, text: 'x' }], S, w, V, 100, seen, 36);
  ok('zombie moments wait, other news goes on', out.length === 1 && out[0].key === 'other-1' && seen.has('unleash-a-100-1') && S.grave.length === 2);
  out = A.graveRoundup([g('raise-b-120-2', 120, 'rise'), g('resurrect-c-121-3', 121, 'dust'), g('feral-4-122', 122, 'rage')], S, w, V, 120, seen, 36);
  ok('nothing posts before GRAVE_BLOCKS', out.length === 0 && S.grave.length === 5);
  out = A.graveRoundup([], S, w, V, 136, seen, 36);
  const r = out[0] || {};
  ok('one GRAVEYARD REPORT with every count', out.length === 1 && /GRAVEYARD REPORT/.test(r.text) && /1 zombie went off the leash/.test(r.text) && /1 Mythic got eaten \(latest: P1/.test(r.text) && /1 zombie clawed/.test(r.text) && /1 resurrection failed/.test(r.text) && /1 zombie went FERAL/.test(r.text));
  ok('its picture is the biggest moment (a Mythic eaten)', r.art && r.art.kind === 'devour' && r.capFree === true && r.prio < 4);
  ok('the list is emptied', S.grave.length === 0);
  out = A.graveRoundup([g('unleash-z-200-9', 200, 'rage')], S, w, V, 236, seen, 36);
  ok('a lone moment posts as itself, not as a report', out.length === 1 && out[0].text === 'unleash-z-200-9 line\nlink' && !/GRAVEYARD/.test(out[0].text));
  ok('passes the kind cap (roundups never fold)', A.capSmall(out, { kc: { grave: [1, 2, 3, 4] } }, seen, 5).length === 1);
}
{ /* Dec 29 2026: with grave_blocks / motel_blocks 0 the news only rides in the Swamp Report */
  const S = {}, seen = new Set();
  const out = A.graveRoundup([{ key: 'unleash-q-1-1', at: 1, prio: 4, text: 'x', art: { kind: 'rage' } }, { key: 'news-1', at: 1, prio: 2, text: 'y' }], S, w, V, 5000, seen);
  ok('no Graveyard Report: zombie news marked seen, never posted', out.length === 1 && out[0].key === 'news-1' && seen.has('unleash-q-1-1') && !S.grave.length);
  const out2 = A.motelRoundup([{ key: 'breed-q-1-1', at: 1, prio: 2, text: '', motel: { ids: [1, 2], egg: 10 } }], S, w, V, 5000, seen);
  ok('no Motel roundup: breeds marked seen, never posted', out2.length === 0 && seen.has('breed-q-1-1') && !S.motel.length);
}
{ /* Worker: Swamp Report slots */
  const CF = JSON.parse(fs.readFileSync(new URL('../hatchbot/auto-config.json', import.meta.url), 'utf8'));
  ok('Swamp Report 3 times a day: 9 AM, 3 PM, 9 PM CT', JSON.stringify(W.swampSlots(CF.swamp_hours_ct)) === '[9,15,21]' && CF.routines.pet_of_day === false && CF.routines.fight_night === false);
  const due = (iso) => W.swampDue({}, Date.parse(iso), [8, 11, 14, 17, 20, 23]);
  ok('a slot hour is due and adds up 3 hours', (due('2026-12-16T17:05:00Z') || {}).gapH === 3); /* 11 AM CT */
  ok('an hour between slots is not due', due('2026-12-16T18:05:00Z') === null); /* noon CT */
  ok('no list = every hour 8 AM-11 PM (old behaviour)', W.swampSlots(null).length === 16);
  const sr = W.swampReport({ lo: 0, hi: 10, rows: [{ status: 'valid', block_index: 5, quantity: '100000000', source: 'a' }], log: [{ kind: 'breed', block: 3 }, { kind: 'breed', block: 4 }, { kind: 'unleash', block: 4 }, { kind: 'crumble', block: 6 }], raids: [], label: '9 AM CT' });
  ok('Swamp Report carries the breeding and graveyard news', /2 couples made eggs at Gooby's/.test(sr.text) && /1 went off the leash/.test(sr.text) && /1 crumbled to nothing/.test(sr.text));
  ok('8 AM adds up the night', (due('2026-12-16T14:05:00Z') || {}).gapH === 9);
}
{ /* Legendary posts are gone */
  const src = fs.readFileSync(new URL('../hatchbot/announce.js', import.meta.url), 'utf8');
  ok('no Legendary hatch or haul posts', !/LEGENDARY HAUL|LEGENDARY HATCH/.test(src));
}
{ /* Worker: tokenized pets roundup + quiet limits */
  const T = (id) => ({ id, name: 'T' + id, asset: 'A' + id, tiedBlock: 900 + id, rarity: 'Rare', species: 'pepe' });
  const st = {}, H = 36e5;
  W.tiePosts({ ties: [T(1)] }, st, false, 0, 6); /* baseline */
  let r = W.tiePosts({ ties: [T(1), T(2), T(3)] }, st, false, 0, 6);
  ok('first tokenized batch posts as one roundup', r.posts.length === 1 && /2 PETS TOKENIZED/.test(r.posts[0].text) && r.posts[0].keys.length === 2);
  r = W.tiePosts({ ties: [T(1), T(2), T(3), T(4)] }, st, false, 1 * H, 6);
  ok('next tokenized pet waits for 6 hours', r.posts.length === 0 && st.tieQ.length === 1);
  r = W.tiePosts({ ties: [T(1), T(2), T(3), T(4), T(5)] }, st, false, 6 * H, 6);
  ok('roundup after 6 hours', r.posts.length === 1 && r.posts[0].keys.length === 2 && !W.violations(r.posts[0].text).length);
  const C = JSON.parse(fs.readFileSync(new URL('../hatchbot/auto-config.json', import.meta.url), 'utf8'));
  ok('Worker posts at most 4 a day, 2 an hour, 10 min apart', C.limits.max_per_day <= 4 && C.limits.max_per_hour <= 2 && C.limits.min_gap_s >= 600);
  ok('breeding news only from the Motel roundup', C.chain.hybrids === false && C.routines.motel_alert === false);
  ok('slash commands untouched (/rate stays off)', C.commands.rate === false);
}
console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nall passed');
process.exit(fails.length ? 1 : 0);
