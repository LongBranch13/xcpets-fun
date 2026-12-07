#!/usr/bin/env node
/* Drip of the Week (Dec 6 2026, Jake tapped "All three" on the HatchBot moments card). No network, sends nothing.
 *   node tools/hatchbot-drip-test.mjs
 * The best-dressed living pet each Saturday 5 PM CT: gear worth 2^tier per piece (+4 for a full fit), never a dead, community or game-wallet pet,
 * never last week's winner twice, named by pet (never by wallet), no price words, one post a week inside the routine limits. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as A from '../hatchbot/auto.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

const GAME = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4';
const cols = ['id', 'name', 'species', 'tier', 'rarityScore', 'rarityRank', 'stage', 'care', 'status', 'usedUp', 'community', 'owner', 'generation', 'parents', 'gear', 'stats', 'wins', 'losses', 'bornBlock', 'lastFedBlock', 'deathBlock', 'rareHatch'];
const g = (slot, tier) => [slot, 'it' + slot + tier, ['Cap', 'Gem', 'Mail', 'Sign', 'Mask', 'Boots'][slot] + ' T' + tier, tier];
const row = (id, o, gear, x) => Object.assign([id, 'Pet' + id, 0, 1, 100 + id, 1, 3, 1, 0, null, 0, o, 0, null, gear, [1, 1, 1, 1, 1], 0, 0, 1, 1, null, null], x || {});
const leg6 = [0, 1, 2, 3, 4, 5].map(s => g(s, 3));
const P = { tip: 979000, c: cols, d: { species: ['pepe'], speciesLabel: ['Pepe'], status: ['alive', 'dead'], owner: ['bc1qplayer', GAME, 'bc1qother'] },
  rows: [row(1, 0, [g(0, 1), g(1, 2)]), row(2, 1, leg6), row(3, 0, leg6, { 8: 1 }), row(4, 0, leg6, { 10: 1 }), row(5, 2, [g(0, 3), g(1, 3), g(2, 3), g(3, 3), g(4, 3)]), row(6, 0, [0, 1, 2, 3, 4, 5].map(s => g(s, 2)))] };

ok('score = 2^tier per piece, +4 for a full fit', A.dripScore(row(9, 0, leg6), 14) === 52 && A.dripScore(row(9, 0, [g(0, 0)]), 14) === 1 && A.dripScore(row(9, 0, []), 14) === 0);
let d = A.dripOfWeek(P, null);
ok('picks the best-dressed living player pet (not dead, community or the game wallet)', d && d.pet.id === 5 && d.score === 40 && d.legendary === 5);
ok('last week\'s winner can not win twice in a row', A.dripOfWeek(P, 5).pet.id === 6);
const tie = { ...P, rows: [row(7, 0, leg6, { 4: 50 }), row(8, 2, leg6, { 4: 90 })] };
ok('a tie goes to the higher Pet Score', A.dripOfWeek(tie, null).pet.id === 8);
ok('nobody dressed = no post', A.dripOfWeek({ ...P, rows: [row(1, 0, [])] }, null) === null);
const txt = A.dripText(A.dripOfWeek(P, 6));
ok('post names the pet and its best pieces, links the pet page', /DRIP OF THE WEEK/.test(txt) && /Pet5 #5 the Pepe/.test(txt) && /Cap T3/.test(txt) && /and 2 more/.test(txt) && /pet\.html\?id=5/.test(txt));
ok('post never shows a wallet', !/bc1q|bc1p/.test(txt));
ok('post passes the price-word guard', !A.violations || A.violations(txt).length === 0);
ok('fits a Telegram caption', txt.length < 1000);

/* the routine: Saturday 5 PM CT only, once, and remembered */
const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'hatchbot/auto-config.json'), 'utf8'));
ok('Drip of the Week is switched on in auto-config', C.routines && C.routines.drip === true);
const sat5 = Date.parse('2026-12-12T23:10:00Z'), sat6 = Date.parse('2026-12-13T00:10:00Z'), fri5 = Date.parse('2026-12-11T23:10:00Z');
const st = {};
let out = A.routinePosts(P, null, st, C, sat5, false, null).filter(x => x.routine === 'drip');
ok('posts on Saturday 5 PM CT', out.length === 1 && out[0].photoId === 5);
ok('remembers the winner for next week', st.rt.drip && st.rt.drip[0] === 5);
ok('not on Friday', A.routinePosts(P, null, {}, C, fri5, false, null).filter(x => x.routine === 'drip').length === 0);
ok('not at 6 PM', A.routinePosts(P, null, {}, C, sat6, false, null).filter(x => x.routine === 'drip').length === 0);

/* the real game, when the feed is here (node tools/feed-pull.js) */
const pf = path.join(ROOT, 'api/pets.json');
if (fs.existsSync(pf)) { const j = JSON.parse(fs.readFileSync(pf, 'utf8')), RP = { tip: j.blockHeight, d: j.dict, c: j.cols, rows: j.pets };
  const t0 = Date.now(), r = A.dripOfWeek(RP, null), ms = Date.now() - t0; console.log('real game: ' + (r ? r.pet.name + ' #' + r.pet.id + ' score ' + r.score + ' (' + r.pieces + ' pieces)' : 'none') + ' in ' + ms + ' ms');
  ok('real game: a winner, and its post passes the price-word guard', r && A.violations(A.dripText(r)).length === 0); }

console.log(fails.length ? '\n' + fails.length + ' failed' : '\nall passed'); process.exit(fails.length ? 1 : 0);
