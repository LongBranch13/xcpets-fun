#!/usr/bin/env node
/* One chain moment = one HatchBot post (Dec 7 2026). No network, sends nothing.
 *   node tools/hatchbot-one-moment-test.js
 * Jake: "All those hatchbot posts came all together all 4. Seems wrong". The White Rabbit went into Cold Storage at block 979,100 and
 * HatchBot's next run posted FIVE posts 90 s apart: the Cold Storage, "Halving 4 is set", "Halving 4 in about a day" (wrong: it was 6
 * blocks), "Halving 4 in 6 blocks" and "Raiser prizes", every one ending in the same "342,839 pets born so far" line. This test replays
 * that block with a small made-up world through announce.js collect() and checks it now makes ONE post carrying all of it. */
process.env.TELEGRAM_BOT_TOKEN = ''; process.env.TELEGRAM_CHAT_ID = '';
const A = require('../hatchbot/announce.js');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };

const COLD = 979100, H4 = COLD + 6, tip = COLD;
const V = { HALVING_DELAY: 6, halvingBlocks: () => [973106, 976500, 978000, H4], speciesLabel: s => s };
const w = { tip, pets: [], byId: {}, raids: [], seasons: {}, community: { current: 'groyper', groyperFed: 0 }, kekMythic: { block: 973100 },
  log: [
    { block: COLD, tx: 'abc', kind: 'rabbitcold', msg: 'The White Rabbit reached Mythic (6906900 burned) and went into Cold Storage' },
    { block: COLD, tx: 'XCPETS:raisers:rabbit', kind: 'grant', msg: 'The White Rabbit raisers: 41 wallets got Golden Carrot, the top 3 also got Mad Hatter top hat' },
    { block: COLD, tx: 'def', kind: 'raise', msg: 'Pet #283191 rose (1.5 times its death power)' }] };

let ev = A.collect(V, w, tip, COLD - 1).filter(e => !/^HB-HALVING1-/.test(e.key)); /* halving 1 is history: always in the list, long since in memory */
const keys = ev.map(e => e.key);
ok('the hooks still see every part of the moment (cold, raiser prizes, 3 halving steps)', keys.some(k => /^rabbitcold-/.test(k)) && keys.some(k => /^grant-XCPETS:raisers/.test(k)) && ['SET', 'DAY', 'SOON'].every(s => keys.includes('HB-HALVING4-' + H4 + '-' + s)));
ev = A.mergeMoments(A.foldSeries(ev));
const big = ev.filter(e => !/^raise-/.test(e.key));
ok('one post for the whole moment (was 5)', big.length === 1);
const P = big[0] || { text: '', keys: [] };
ok('the post is the Cold Storage post with its picture', /^rabbitcold-/.test(P.key) && P.art && P.art.top === 'COLD STORAGE!');
ok('it names the halving and its block', /HALVING 4 IS SET: from block 979,106 \(6 blocks from now\)/.test(P.text));
ok('the vague "halve 6 blocks from now" line gave way to it', !/Burn costs halve 6 blocks from now/.test(P.text));
ok('it carries the raiser prizes', /Raiser prizes paid: The White Rabbit raisers: 41 wallets got Golden Carrot/.test(P.text));
ok('the link stays last', /\nxcpets\.fun$/.test(P.text));
ok('"in about a day" never shows (an auto-halving is always 6 blocks out)', !/ABOUT A DAY/.test(P.text));
ok('every folded part rides along as a key, so none posts later', ['SET', 'DAY', 'SOON'].every(s => P.keys.includes('HB-HALVING4-' + H4 + '-' + s)) && P.keys.some(k => /^grant-XCPETS:raisers/.test(k)));
ok('fits a picture caption with room for a FOMO line', P.text.length < 900);
ok('the zombie raise at the same block is still its own post (different moment)', ev.some(e => /^raise-/.test(e.key)));

/* fast lane: the Cloudflare bot already posted the Cold Storage. The rest of the moment still goes out, as one post. */
const rest = A.mergeMoments((P.parts || []).filter(x => x.key !== P.key));
ok('fast lane took the lead: halving + raiser prizes still post, together', rest.length === 1 && /HALVING 4 IN 6 BLOCKS/.test(rest[0].text) && /Raiser prizes paid/.test(rest[0].text));

/* step series on their own (a late run): only the newest step posts */
const fs = A.foldSeries([{ key: 'HB-FIRESALE-WARN-979000', at: 1, prio: 5, text: 'w' }, { key: 'HB-FIRESALE-START-979000', at: 1, prio: 5, text: 's' },
  { key: 'season-supply-1-50', at: 1, prio: 3, text: 'a' }, { key: 'season-supply-1-75', at: 1, prio: 3, text: 'b' }, { key: 'season-supply-1-soldout', at: 1, prio: 5, text: 'c' }]);
ok('Fire Sale warning + live in one run: only "live" posts', fs.filter(e => /^HB-FIRESALE/.test(e.key)).length === 1 && fs.some(e => e.key === 'HB-FIRESALE-START-979000' && e.keys.includes('HB-FIRESALE-WARN-979000')));
ok('Season eggs 50% + 75% + sold out in one run: only "sold out" posts', fs.filter(e => /^season-supply/.test(e.key)).length === 1 && fs.some(e => e.key === 'season-supply-1-soldout' && e.keys.length === 2));

/* FOMO: no two posts of one run carry the same line */
(async () => {
  const F = await import('../hatchbot/fomo.mjs'), s = { tip, cm: null, hatched: 342839 }, used = new Set();
  const t = ['a', 'b', 'c'].map(k => F.add('post ' + k, s, k, 1000, used));
  ok('the "pets born so far" line shows once, not under every post', t.filter(x => /pets born so far/.test(x)).length === 1);
  ok('without a used set, behaviour is unchanged', /pets born so far/.test(F.add('x', s, 'x', 1000)));
  if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
  console.log('\nall passed');
})();
